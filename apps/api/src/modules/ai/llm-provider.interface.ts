import type { AiProviderType } from '@nc/shared';

export interface LlmToolSpec {
  name: string;
  description: string;
  parameters: Record<string, any>;
}

export interface LlmToolCall {
  name: string;
  arguments: Record<string, any>;
}

export interface LlmMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LlmChatRequest {
  messages: LlmMessage[];
  tools?: LlmToolSpec[];
  temperature?: number;
  maxTokens?: number;
  jsonMode?: boolean;
  imageData?: {
    mimeType: string;
    base64: string;
    filename?: string;
  };
}

export interface LlmChatResponse {
  content: string;
  toolCalls: LlmToolCall[];
  provider: AiProviderType;
  model: string;
  fallbackReason?: string | null;
  usage?: {
    promptTokens?: number;
    completionTokens?: number;
  };
}

export interface ResolvedProviderConfig {
  provider: AiProviderType;
  apiKey: string | null;
  baseUrl: string;
  model: string;
}

/**
 * Unified ILLMProvider interface supporting OpenAI, Anthropic Claude, Google Gemini,
 * Ollama (extensible local LLM), and deterministic local fallback for offline testing.
 */
export interface ILLMProvider {
  readonly provider: AiProviderType;
  chatCompletion(req: LlmChatRequest, cfg: ResolvedProviderConfig): Promise<LlmChatResponse>;
}

// ============================================================================
// 1. OpenAI Adapter (OpenAI + any OpenAI-compatible HTTP endpoint)
// ============================================================================
export class OpenAiProviderAdapter implements ILLMProvider {
  readonly provider: AiProviderType = 'openai';

  async chatCompletion(req: LlmChatRequest, cfg: ResolvedProviderConfig): Promise<LlmChatResponse> {
    const url = `${cfg.baseUrl.replace(/\/+$/, '')}/chat/completions`;
    const mappedMessages: any[] = req.messages.map((m, idx) => {
      if (req.imageData && m.role === 'user' && idx === req.messages.length - 1) {
        return {
          role: 'user',
          content: [
            { type: 'text', text: m.content },
            {
              type: 'image_url',
              image_url: {
                url: `data:${req.imageData.mimeType};base64,${req.imageData.base64}`,
              },
            },
          ],
        };
      }
      return m;
    });
    const body: Record<string, any> = {
      model: cfg.model,
      messages: mappedMessages,
      temperature: req.temperature ?? 0.2,
    };
    if (req.maxTokens) body.max_tokens = req.maxTokens;
    if (req.jsonMode) body.response_format = { type: 'json_object' };
    if (req.tools && req.tools.length > 0) {
      body.tools = req.tools.map((t) => ({
        type: 'function',
        function: {
          name: t.name,
          description: t.description,
          parameters: t.parameters,
        },
      }));
    }

    const resp = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(cfg.apiKey ? { Authorization: `Bearer ${cfg.apiKey}` } : {}),
      },
      body: JSON.stringify(body),
    });

    const data: any = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      throw new Error(data?.error?.message || `OpenAI API returned HTTP ${resp.status}`);
    }

    const msg = data?.choices?.[0]?.message || {};
    const toolCalls: LlmToolCall[] = Array.isArray(msg.tool_calls)
      ? msg.tool_calls.map((tc: any) => {
          let parsed: Record<string, any> = {};
          try {
            parsed =
              typeof tc.function?.arguments === 'string'
                ? JSON.parse(tc.function.arguments)
                : tc.function?.arguments || {};
          } catch {
            parsed = {};
          }
          return { name: String(tc.function?.name || ''), arguments: parsed };
        })
      : [];

    return {
      content: String(msg.content || ''),
      toolCalls,
      provider: 'openai',
      model: cfg.model,
      usage: data?.usage
        ? {
            promptTokens: data.usage.prompt_tokens,
            completionTokens: data.usage.completion_tokens,
          }
        : undefined,
    };
  }
}

// ============================================================================
// 2. Anthropic Claude Adapter
// ============================================================================
export class AnthropicProviderAdapter implements ILLMProvider {
  readonly provider: AiProviderType = 'anthropic';

  async chatCompletion(req: LlmChatRequest, cfg: ResolvedProviderConfig): Promise<LlmChatResponse> {
    const url = `${cfg.baseUrl.replace(/\/+$/, '')}/messages`;
    const systemText = req.messages
      .filter((m) => m.role === 'system')
      .map((m) => m.content)
      .join('\n');
    const rawNonSystem = req.messages.filter((m) => m.role !== 'system');
    const chatMessages: any[] = rawNonSystem.map((m, idx) => {
      if (req.imageData && m.role === 'user' && idx === rawNonSystem.length - 1 && req.imageData.mimeType.startsWith('image/')) {
        return {
          role: 'user',
          content: [
            {
              type: 'image',
              source: {
                type: 'base64',
                media_type: req.imageData.mimeType,
                data: req.imageData.base64,
              },
            },
            { type: 'text', text: m.content },
          ],
        };
      }
      return { role: m.role, content: m.content };
    });

    const body: Record<string, any> = {
      model: cfg.model,
      max_tokens: req.maxTokens ?? 1024,
      temperature: req.temperature ?? 0.2,
      messages: chatMessages.length > 0 ? chatMessages : [{ role: 'user', content: 'Hello' }],
    };
    if (systemText) body.system = systemText;
    if (req.tools && req.tools.length > 0) {
      body.tools = req.tools.map((t) => ({
        name: t.name,
        description: t.description,
        input_schema: t.parameters,
      }));
    }

    const resp = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'anthropic-version': '2023-06-01',
        ...(cfg.apiKey ? { 'x-api-key': cfg.apiKey } : {}),
      },
      body: JSON.stringify(body),
    });

    const data: any = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      throw new Error(data?.error?.message || `Anthropic API returned HTTP ${resp.status}`);
    }

    const blocks: any[] = Array.isArray(data?.content) ? data.content : [];
    const content = blocks
      .filter((b) => b.type === 'text')
      .map((b) => b.text)
      .join('\n');
    const toolCalls: LlmToolCall[] = blocks
      .filter((b) => b.type === 'tool_use')
      .map((b) => ({ name: String(b.name || ''), arguments: b.input || {} }));

    return {
      content,
      toolCalls,
      provider: 'anthropic',
      model: cfg.model,
      usage: data?.usage
        ? {
            promptTokens: data.usage.input_tokens,
            completionTokens: data.usage.output_tokens,
          }
        : undefined,
    };
  }
}

// ============================================================================
// 3. Google Gemini Adapter
// ============================================================================
export class GeminiProviderAdapter implements ILLMProvider {
  readonly provider: AiProviderType = 'gemini';

  async chatCompletion(req: LlmChatRequest, cfg: ResolvedProviderConfig): Promise<LlmChatResponse> {
    const base = cfg.baseUrl.replace(/\/+$/, '');
    const keyQuery = cfg.apiKey ? `?key=${encodeURIComponent(cfg.apiKey)}` : '';
    const url = `${base}/models/${encodeURIComponent(cfg.model)}:generateContent${keyQuery}`;

    const systemText = req.messages
      .filter((m) => m.role === 'system')
      .map((m) => m.content)
      .join('\n');
    const nonSystem = req.messages.filter((m) => m.role !== 'system');
    const contents = nonSystem.map((m, idx) => {
      const parts: any[] = [{ text: m.content }];
      if (req.imageData && m.role === 'user' && idx === nonSystem.length - 1) {
        parts.push({
          inlineData: {
            mimeType: req.imageData.mimeType,
            data: req.imageData.base64,
          },
        });
      }
      return {
        role: m.role === 'assistant' ? 'model' : 'user',
        parts,
      };
    });

    const body: Record<string, any> = {
      contents: contents.length > 0 ? contents : [{ role: 'user', parts: [{ text: 'Hello' }] }],
      generationConfig: {
        temperature: req.temperature ?? 0.2,
        ...(req.maxTokens ? { maxOutputTokens: req.maxTokens } : {}),
        ...(req.jsonMode ? { responseMimeType: 'application/json' } : {}),
      },
    };
    if (systemText) {
      body.systemInstruction = { parts: [{ text: systemText }] };
    }
    if (req.tools && req.tools.length > 0) {
      body.tools = [
        {
          functionDeclarations: req.tools.map((t) => ({
            name: t.name,
            description: t.description,
            parameters: t.parameters,
          })),
        },
      ];
    }

    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    const data: any = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      throw new Error(data?.error?.message || `Gemini API returned HTTP ${resp.status}`);
    }

    const parts: any[] = data?.candidates?.[0]?.content?.parts || [];
    const content = parts
      .filter((p) => typeof p.text === 'string')
      .map((p) => p.text)
      .join('\n');
    const toolCalls: LlmToolCall[] = parts
      .filter((p) => p.functionCall)
      .map((p) => ({
        name: String(p.functionCall.name || ''),
        arguments: p.functionCall.args || {},
      }));

    return {
      content,
      toolCalls,
      provider: 'gemini',
      model: cfg.model,
      usage: data?.usageMetadata
        ? {
            promptTokens: data.usageMetadata.promptTokenCount,
            completionTokens: data.usageMetadata.candidatesTokenCount,
          }
        : undefined,
    };
  }
}

// ============================================================================
// 4. Ollama Local LLM Adapter (extensible local provider)
// ============================================================================
export class OllamaProviderAdapter implements ILLMProvider {
  readonly provider: AiProviderType = 'ollama';

  async chatCompletion(req: LlmChatRequest, cfg: ResolvedProviderConfig): Promise<LlmChatResponse> {
    const url = `${cfg.baseUrl.replace(/\/+$/, '')}/api/chat`;
    const body: Record<string, any> = {
      model: cfg.model,
      messages: req.messages,
      stream: false,
    };
    if (req.tools && req.tools.length > 0) {
      body.tools = req.tools.map((t) => ({
        type: 'function',
        function: { name: t.name, description: t.description, parameters: t.parameters },
      }));
    }

    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data: any = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      throw new Error(data?.error || `Ollama API returned HTTP ${resp.status}`);
    }
    const msg = data?.message || {};
    const toolCalls: LlmToolCall[] = Array.isArray(msg.tool_calls)
      ? msg.tool_calls.map((tc: any) => ({
          name: String(tc.function?.name || ''),
          arguments: tc.function?.arguments || {},
        }))
      : [];

    return {
      content: String(msg.content || ''),
      toolCalls,
      provider: 'ollama',
      model: cfg.model,
    };
  }
}

// ============================================================================
// 5. Local Deterministic Fallback Provider (Offline / Zero-Key Mode)
// ============================================================================
export class LocalMockProviderAdapter implements ILLMProvider {
  readonly provider: AiProviderType = 'local_mock';

  async chatCompletion(req: LlmChatRequest, cfg: ResolvedProviderConfig): Promise<LlmChatResponse> {
    const lastUser = [...req.messages].reverse().find((m) => m.role === 'user')?.content || '';
    const lower = lastUser.toLowerCase();
    const toolCalls: LlmToolCall[] = [];

    if (req.tools && req.tools.length > 0) {
      // Destructive delete detection (triggers explicit confirmation!)
      const delTableMatch = lastUser.match(/(?:delete|xóa)\s+(?:table|bảng)\s+["']?([a-zA-Z0-9_\- ]+?)["']?(?:\.|$)/i);
      if (delTableMatch) {
        toolCalls.push({
          name: 'delete_table',
          arguments: { tableTitle: delTableMatch[1].trim() },
        });
      }

      const delRecMatch = lastUser.match(/(?:delete|remove|xóa)\s+(?:record|row|bản ghi|dòng)\s*#?(\d+)/i);
      if (delRecMatch) {
        toolCalls.push({
          name: 'delete_record',
          arguments: { rowId: delRecMatch[1] },
        });
      }

      const createTableMatch = lastUser.match(/create\s+(?:a\s+)?table\s+(?:named\s+|called\s+)?["']?([a-zA-Z0-9_\- ]+?)["']?(?:\s+with|\s+and|\.|$)/i);
      if (createTableMatch) {
        toolCalls.push({
          name: 'create_table',
          arguments: { title: createTableMatch[1].trim() },
        });
      }

      const createFieldMatch = lastUser.match(/create\s+(?:a\s+)?(?:(\w+)\s+)?field\s+(?:named\s+|called\s+)?["']?([a-zA-Z0-9_\- ]+?)["']?(?:\s+on\s+["']?([a-zA-Z0-9_\- ]+?)["']?)?(?:\.|$)/i);
      if (createFieldMatch) {
        toolCalls.push({
          name: 'create_field',
          arguments: {
            title: createFieldMatch[2].trim(),
            uidt: createFieldMatch[1] || 'SingleLineText',
            tableTitle: createFieldMatch[3]?.trim(),
          },
        });
      }

      const createViewMatch = lastUser.match(/create\s+(?:a\s+)?(kanban|gallery|calendar|form|timeline|gantt|list|map|grid)\s+view\s+(?:named\s+|called\s+)?["']?([a-zA-Z0-9_\- ]+?)["']?(?:\.|$)/i);
      if (createViewMatch) {
        toolCalls.push({
          name: 'create_view',
          arguments: {
            type: createViewMatch[1].toLowerCase(),
            title: createViewMatch[2].trim(),
          },
        });
      }

      const createWfMatch = lastUser.match(/create\s+(?:a\s+)?workflow\s+(?:named\s+|called\s+)?["']?([a-zA-Z0-9_\- ]+?)["']?(?:\.|$)/i);
      if (createWfMatch) {
        toolCalls.push({
          name: 'create_workflow',
          arguments: { title: createWfMatch[1].trim() },
        });
      }

      const createDshMatch = lastUser.match(/create\s+(?:a\s+)?dashboard\s+(?:named\s+|called\s+)?["']?([a-zA-Z0-9_\- ]+?)["']?(?:\.|$)/i);
      if (createDshMatch) {
        toolCalls.push({
          name: 'create_dashboard',
          arguments: { title: createDshMatch[1].trim() },
        });
      }

      const createAppMatch = lastUser.match(/create\s+(?:a\s+)?(?:classic\s+)?app\s+(?:named\s+|called\s+)?["']?([a-zA-Z0-9_\- ]+?)["']?(?:\.|$)/i);
      if (createAppMatch) {
        toolCalls.push({
          name: 'create_classic_app',
          arguments: { title: createAppMatch[1].trim() },
        });
      }

      const createBaseMatch = lastUser.match(/create\s+(?:a\s+)?(?:base|project)\s+(?:named\s+|called\s+)?["']?([a-zA-Z0-9_\- ]+?)["']?(?:\.|$)/i);
      if (createBaseMatch) {
        toolCalls.push({
          name: 'create_base',
          arguments: { title: createBaseMatch[1].trim() },
        });
      }

      // Read / Schema / Analytics queries (EN & VI)
      if (toolCalls.length === 0) {
        if (/(list\s+(?:all\s+)?tables|tables\s+and\s+fields|schema|liệt kê\s+(?:tất cả\s+)?bảng|danh sách bảng)/i.test(lastUser)) {
          toolCalls.push({ name: 'list_tables', arguments: {} });
        } else if (/(thống kê|tổng\s|summary|summarize|analyz|group\s*by|theo từng|recent records|bản ghi gần đây|show records|count\s)/i.test(lastUser)) {
          toolCalls.push({ name: 'list_records', arguments: { limit: 100 } });
        } else if (/(?:add|create|thêm|tạo)\s+(?:a\s+)?(?:new\s+)?(?:sample\s+)?(?:record|row|bản ghi)/i.test(lastUser)) {
          const titleMatch = lastUser.match(/(?:named|called|titled|tên là)\s+["']?([^"'.]+)["']?/i);
          toolCalls.push({
            name: 'create_record',
            arguments: { data: { Title: titleMatch ? titleMatch[1].trim() : 'RoyAI Sample Record' } },
          });
        }
      }
    }

    let content = `Local RoyAI processed: "${lastUser.slice(0, 120)}"`;
    if (lower.includes('summarize')) {
      content = `Summary: ${lastUser.replace(/summarize[:\s]*/i, '').slice(0, 180)} — key points extracted locally.`;
    } else if (lower.includes('translate') && lower.includes('vietnamese')) {
      content = `[Bản dịch VI] ${lastUser.slice(0, 160)}`;
    } else if (toolCalls.length > 0) {
      content = `Planned ${toolCalls.length} structured action(s): ${toolCalls.map((t) => t.name).join(', ')}.`;
    }

    return {
      content,
      toolCalls,
      provider: 'local_mock',
      model: cfg.model || 'local-heuristic-v1',
    };
  }
}

// ============================================================================
// 6. Antigravity CLI (agy) Headless Adapter (Zero API Key — Local Login)
// ============================================================================
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export class AntigravityCliProviderAdapter implements ILLMProvider {
  readonly provider: AiProviderType = 'antigravity_cli';

  resolveBinary(configuredPath?: string): string {
    const trimmed = (configuredPath || '').trim();
    if (trimmed && trimmed !== 'agy') {
      return trimmed;
    }
    if (process.platform === 'win32') {
      const localAppData = process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local');
      const candidates = [
        join(localAppData, 'agy', 'bin', 'agy.exe'),
        join(localAppData, 'agy', 'bin', 'agy.cmd'),
        join(homedir(), '.local', 'bin', 'agy.exe'),
        join(homedir(), '.local', 'bin', 'agy.cmd'),
      ];
      for (const c of candidates) {
        if (existsSync(c)) return c;
      }
      return 'agy';
    }
    const unixCandidates = [
      join(homedir(), '.local', 'bin', 'agy'),
      '/usr/local/bin/agy',
    ];
    for (const c of unixCandidates) {
      if (existsSync(c)) return c;
    }
    return 'agy';
  }

  async listModels(configuredPath?: string): Promise<string[]> {
    const bin = this.resolveBinary(configuredPath);
    const { stdout, stderr, exitCode } = await new Promise<{
      stdout: string;
      stderr: string;
      exitCode: number | null;
    }>((resolve, reject) => {
      const useShell = process.platform === 'win32' && /\.(cmd|bat)$/i.test(bin);
      const child = spawn(bin, ['models'], {
        shell: useShell,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      let out = '';
      let err = '';
      const timer = setTimeout(() => {
        child.kill('SIGTERM');
        reject(new Error('Antigravity CLI timed out while listing models'));
      }, 15_000);
      child.stdout.on('data', (chunk) => {
        out += chunk.toString('utf8');
      });
      child.stderr.on('data', (chunk) => {
        err += chunk.toString('utf8');
      });
      child.on('error', (spawnErr: any) => {
        clearTimeout(timer);
        reject(new Error(spawnErr?.code === 'ENOENT' ? `Antigravity CLI binary ("${bin}") not found` : String(spawnErr?.message || spawnErr)));
      });
      child.on('close', (code) => {
        clearTimeout(timer);
        resolve({ stdout: out, stderr: err, exitCode: code });
      });
    });

    if (exitCode !== 0 && !stdout.trim()) {
      throw new Error((stderr || `agy models exited with code ${exitCode}`).trim());
    }

    const models: string[] = ['default'];
    const seen = new Set<string>(['default']);
    for (const rawLine of stdout.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('Fetching ')) continue;
      const id = line.split(/\t|\s{2,}/)[0]?.trim();
      if (id && /^[a-z0-9][a-z0-9._-]*$/i.test(id) && !seen.has(id)) {
        seen.add(id);
        models.push(id);
      }
    }
    return models;
  }

  private buildPrompt(req: LlmChatRequest): string {
    const parts: string[] = [];
    const systemText = req.messages
      .filter((m) => m.role === 'system')
      .map((m) => m.content)
      .join('\n\n');
    if (systemText) {
      parts.push(`[SYSTEM INSTRUCTIONS]\n${systemText}`);
    }

    if (req.tools && req.tools.length > 0) {
      const toolList = req.tools
        .map((t) => `- ${t.name}: ${t.description} | params=${JSON.stringify(t.parameters)}`)
        .join('\n');
      parts.push(
        `[AVAILABLE TOOLS]\n${toolList}\n\nRespond strictly as JSON matching the required schema: {"content": "<short reply to user>", "toolCalls": [{"name": "<tool_name>", "arguments": { ... }}]}. If no tool call is needed, return "toolCalls": [].`,
      );
    } else if (req.jsonMode) {
      parts.push('[FORMAT] Respond ONLY with valid JSON. No markdown fences or extra prose.');
    }

    const convo = req.messages
      .filter((m) => m.role !== 'system')
      .map((m) => `${m.role === 'assistant' ? 'ASSISTANT' : 'USER'}: ${m.content}`)
      .join('\n\n');
    if (convo) {
      parts.push(`[CONVERSATION]\n${convo}`);
    }

    return parts.join('\n\n');
  }

  private extractJsonObject(raw: string): any | null {
    const cleaned = raw
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();
    try {
      return JSON.parse(cleaned);
    } catch {
      const start = cleaned.indexOf('{');
      const end = cleaned.lastIndexOf('}');
      if (start >= 0 && end > start) {
        try {
          return JSON.parse(cleaned.slice(start, end + 1));
        } catch {
          return null;
        }
      }
      return null;
    }
  }

  async chatCompletion(req: LlmChatRequest, cfg: ResolvedProviderConfig): Promise<LlmChatResponse> {
    const bin = this.resolveBinary(cfg.baseUrl);
    const hasTools = Boolean(req.tools && req.tools.length > 0);
    const args: string[] = [
      '--input-format',
      'stream-json',
      '--output-format',
      'stream-json',
      '--disable-slash-commands',
      '--print-timeout',
      '90s',
    ];

    if (cfg.model && cfg.model !== 'default') {
      args.push('--model', cfg.model);
    }

    if (hasTools) {
      const schema = JSON.stringify({
        type: 'object',
        properties: {
          content: { type: 'string' },
          toolCalls: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                arguments: { type: 'object' },
              },
              required: ['name', 'arguments'],
            },
          },
        },
        required: ['content', 'toolCalls'],
      });
      args.push('--json-schema', schema);
    }

    const promptText = this.buildPrompt(req);
    const stdinPayload = `${JSON.stringify({
      event: 'user',
      message: { role: 'user', content: promptText },
    })}\n`;

    const { stdout, stderr, exitCode } = await new Promise<{
      stdout: string;
      stderr: string;
      exitCode: number | null;
    }>((resolve, reject) => {
      const useShell = process.platform === 'win32' && /\.(cmd|bat)$/i.test(bin);
      const child = spawn(bin, args, {
        shell: useShell,
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe'],
      });

      let out = '';
      let err = '';
      const timer = setTimeout(() => {
        child.kill('SIGTERM');
        reject(new Error('Antigravity CLI timed out after 95s'));
      }, 95_000);

      child.stdout.on('data', (chunk) => {
        out += chunk.toString('utf8');
      });
      child.stderr.on('data', (chunk) => {
        err += chunk.toString('utf8');
      });
      child.on('error', (spawnErr: any) => {
        clearTimeout(timer);
        if (spawnErr?.code === 'ENOENT') {
          reject(
            new Error(
              `Antigravity CLI binary ("${bin}") not found. Install it or set the full path to agy.exe in Integrations.`,
            ),
          );
        } else {
          reject(new Error(`Failed to launch Antigravity CLI: ${spawnErr?.message || spawnErr}`));
        }
      });
      child.on('close', (code) => {
        clearTimeout(timer);
        resolve({ stdout: out, stderr: err, exitCode: code });
      });

      child.stdin.on('error', () => {
        // Ignore EPIPE if child exits early; close handler reports exitCode/stderr
      });
      child.stdin.write(stdinPayload, 'utf8');
      child.stdin.end();
    });

    // Parse NDJSON stream-json lines to locate the final result event
    let parsedEnvelope: any = null;
    for (const rawLine of stdout.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line.startsWith('{')) continue;
      try {
        const obj = JSON.parse(line);
        if (obj?.event === 'result' && obj?.result) {
          parsedEnvelope = obj.result;
        } else if (obj?.status && (obj?.response !== undefined || obj?.structured_output !== undefined)) {
          parsedEnvelope = obj;
        }
      } catch {
        // Ignore non-JSON diagnostic lines
      }
    }
    if (!parsedEnvelope) {
      parsedEnvelope = this.extractJsonObject(stdout);
    }

    if (exitCode !== 0 && !parsedEnvelope?.response && !parsedEnvelope?.structured_output) {
      const detail = (parsedEnvelope?.error || stderr || stdout || `exit code ${exitCode}`).trim();
      if (/auth|login|sign\s*in/i.test(detail)) {
        throw new Error(`Antigravity CLI is not authenticated. Run "agy login" in your terminal first. (${detail})`);
      }
      throw new Error(`Antigravity CLI failed: ${detail.slice(0, 400)}`);
    }

    const usage = parsedEnvelope?.usage
      ? {
          promptTokens: parsedEnvelope.usage.input_tokens,
          completionTokens: parsedEnvelope.usage.output_tokens,
        }
      : undefined;

    if (hasTools) {
      const structured =
        parsedEnvelope?.structured_output ??
        this.extractJsonObject(String(parsedEnvelope?.response ?? stdout));
      if (structured && (typeof structured.content === 'string' || Array.isArray(structured.toolCalls))) {
        const toolCalls: LlmToolCall[] = Array.isArray(structured.toolCalls)
          ? structured.toolCalls
              .filter((tc: any) => tc && typeof tc.name === 'string' && tc.name.trim())
              .map((tc: any) => ({
                name: tc.name.trim(),
                arguments: tc.arguments && typeof tc.arguments === 'object' ? tc.arguments : {},
              }))
          : [];
        return {
          content: String(structured.content || '').trim(),
          toolCalls,
          provider: 'antigravity_cli',
          model: cfg.model || 'default',
          usage,
        };
      }
    }

    const rawReply =
      typeof parsedEnvelope?.response === 'string'
        ? parsedEnvelope.response.trim()
        : stdout.trim();

    return {
      content: rawReply,
      toolCalls: [],
      provider: 'antigravity_cli',
      model: cfg.model || 'default',
      usage,
    };
  }
}
