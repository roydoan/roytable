import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import {
  AI_PROVIDER_CATALOG,
  generateShortId,
  type AiGuardrailsDto,
  type AiProviderConfigDto,
  type AiProviderType,
  type AiTestConnectionResult,
  type AiUsageFeature,
  type AiUsageSummaryDto,
} from '@nc/shared';
import { decryptSecret, encryptSecret } from '../../common/crypto.util';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { DatabaseService } from '../../database/database.service';
import { AuditService } from '../security/audit.service';
import { WorkspacesService } from '../workspaces/workspaces.service';
import {
  AnthropicProviderAdapter,
  AntigravityCliProviderAdapter,
  GeminiProviderAdapter,
  LocalMockProviderAdapter,
  OllamaProviderAdapter,
  OpenAiProviderAdapter,
  type ILLMProvider,
  type LlmChatRequest,
  type LlmChatResponse,
  type ResolvedProviderConfig,
} from './llm-provider.interface';

@Injectable()
export class AiGatewayService implements OnModuleInit {
  private readonly adapters: Map<AiProviderType, ILLMProvider>;
  private tablesEnsured = false;

  constructor(
    private readonly db: DatabaseService,
    private readonly workspaces: WorkspacesService,
    private readonly audit: AuditService,
  ) {
    const list: ILLMProvider[] = [
      new OpenAiProviderAdapter(),
      new AnthropicProviderAdapter(),
      new GeminiProviderAdapter(),
      new OllamaProviderAdapter(),
      new AntigravityCliProviderAdapter(),
      new LocalMockProviderAdapter(),
    ];
    this.adapters = new Map(list.map((a) => [a.provider, a]));
  }

  async onModuleInit() {
    await this.ensureUsageTables().catch(() => {});
  }

  private async ensureUsageTables() {
    if (this.tablesEnsured) return;
    await this.db.knex.raw(`
      CREATE TABLE IF NOT EXISTS "_nc_meta"."ai_usage_logs" (
        "id" varchar(40) PRIMARY KEY,
        "workspace_id" varchar(40) NOT NULL,
        "provider" varchar(40) NOT NULL,
        "model" varchar(120) NOT NULL,
        "feature" varchar(40) NOT NULL DEFAULT 'chat',
        "prompt_tokens" integer NOT NULL DEFAULT 0,
        "completion_tokens" integer NOT NULL DEFAULT 0,
        "total_tokens" integer NOT NULL DEFAULT 0,
        "latency_ms" integer NOT NULL DEFAULT 0,
        "status" varchar(20) NOT NULL DEFAULT 'ok',
        "error_message" text NULL,
        "created_at" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await this.db.knex.raw(`
      CREATE INDEX IF NOT EXISTS "idx_ai_usage_logs_ws_created"
      ON "_nc_meta"."ai_usage_logs" ("workspace_id", "created_at")
    `);
    await this.db.knex.raw(`
      CREATE TABLE IF NOT EXISTS "_nc_meta"."ai_guardrails" (
        "workspace_id" varchar(40) PRIMARY KEY,
        "enabled" boolean NOT NULL DEFAULT false,
        "daily_request_limit" integer NULL,
        "daily_token_limit" integer NULL,
        "updated_at" timestamptz NOT NULL DEFAULT now()
      )
    `);
    this.tablesEnsured = true;
  }

  getCatalog() {
    return AI_PROVIDER_CATALOG;
  }

  private toPublicDto(row: any): AiProviderConfigDto {
    return {
      id: row.id,
      workspace_id: row.workspace_id,
      provider: row.provider,
      title: row.title,
      has_api_key: Boolean(row.api_key_enc),
      key_hint: row.key_hint || null,
      base_url: row.base_url || null,
      default_model: row.default_model,
      models_json: Array.isArray(row.models_json) ? row.models_json : [],
      is_default: Boolean(row.is_default),
      is_active: Boolean(row.is_active),
      settings_json: row.settings_json || {},
      created_at: row.created_at,
      updated_at: row.updated_at,
    };
  }

  private maskKeyHint(apiKey: string): string {
    const clean = apiKey.trim();
    if (clean.length <= 8) return '****';
    return `${clean.slice(0, 4)}...${clean.slice(-4)}`;
  }

  async listProviders(workspaceId: string, user: AuthenticatedUser): Promise<AiProviderConfigDto[]> {
    await this.workspaces.assertMembership(workspaceId, user.id);
    const rows = await this.db
      .meta('ai_providers')
      .where({ workspace_id: workspaceId })
      .orderBy('created_at', 'asc');
    return rows.map((r: any) => this.toPublicDto(r));
  }

  async upsertProvider(
    workspaceId: string,
    user: AuthenticatedUser,
    dto: {
      provider: AiProviderType;
      title?: string;
      api_key?: string | null;
      base_url?: string | null;
      default_model?: string;
      models_json?: string[];
      is_default?: boolean;
      is_active?: boolean;
      settings_json?: Record<string, any>;
    },
  ): Promise<AiProviderConfigDto> {
    await this.workspaces.assertMembership(workspaceId, user.id);
    if (!this.adapters.has(dto.provider)) {
      throw new BadRequestException(`Unsupported AI provider: ${dto.provider}`);
    }

    const cat = AI_PROVIDER_CATALOG.find((c) => c.provider === dto.provider);
    const existing = await this.db
      .meta('ai_providers')
      .where({ workspace_id: workspaceId, provider: dto.provider })
      .first();

    if (dto.is_default) {
      await this.db
        .meta('ai_providers')
        .where({ workspace_id: workspaceId })
        .update({ is_default: false });
    }

    let apiKeyEnc = existing?.api_key_enc || null;
    let keyHint = existing?.key_hint || null;
    if (dto.api_key !== undefined) {
      if (dto.api_key && dto.api_key.trim()) {
        apiKeyEnc = encryptSecret(dto.api_key.trim());
        keyHint = this.maskKeyHint(dto.api_key.trim());
      } else if (dto.api_key === '') {
        apiKeyEnc = null;
        keyHint = null;
      }
    }

    const defaultModel =
      dto.default_model?.trim() || existing?.default_model || cat?.defaultModel || 'gpt-6.1-sol';
    const baseUrl =
      dto.base_url !== undefined
        ? dto.base_url?.trim() || null
        : existing?.base_url ?? cat?.defaultBaseUrl ?? null;
    const modelsJson =
      dto.models_json ??
      existing?.models_json ??
      (cat ? [...cat.suggestedModels] : [defaultModel]);

    let saved: any;
    if (existing) {
      const [u] = await this.db
        .meta('ai_providers')
        .where({ id: existing.id })
        .update({
          title: dto.title?.trim() || existing.title,
          api_key_enc: apiKeyEnc,
          key_hint: keyHint,
          base_url: baseUrl,
          default_model: defaultModel,
          models_json: JSON.stringify(modelsJson),
          is_default: dto.is_default !== undefined ? Boolean(dto.is_default) : existing.is_default,
          is_active: dto.is_active !== undefined ? Boolean(dto.is_active) : existing.is_active,
          settings_json: dto.settings_json ?? existing.settings_json,
          updated_at: new Date(),
        })
        .returning('*');
      saved = u;
    } else {
      const hasAny = await this.db
        .meta('ai_providers')
        .where({ workspace_id: workspaceId })
        .first();
      const [c] = await this.db
        .meta('ai_providers')
        .insert({
          id: generateShortId('aip'),
          workspace_id: workspaceId,
          provider: dto.provider,
          title: dto.title?.trim() || cat?.label || dto.provider,
          api_key_enc: apiKeyEnc,
          key_hint: keyHint,
          base_url: baseUrl,
          default_model: defaultModel,
          models_json: JSON.stringify(modelsJson),
          is_default: dto.is_default !== undefined ? Boolean(dto.is_default) : !hasAny,
          is_active: dto.is_active !== undefined ? Boolean(dto.is_active) : true,
          settings_json: dto.settings_json || {},
          created_by: user.id,
        })
        .returning('*');
      saved = c;
    }

    await this.audit.log({
      workspaceId,
      actorId: user.id,
      category: 'admin',
      action: 'ai_provider.upsert',
      resourceType: 'ai_provider',
      resourceId: saved.id,
      metadata: { provider: saved.provider, default_model: saved.default_model, is_default: saved.is_default },
    });

    return this.toPublicDto(saved);
  }

  async deleteProvider(workspaceId: string, providerId: string, user: AuthenticatedUser) {
    await this.workspaces.assertMembership(workspaceId, user.id);
    const existing = await this.db
      .meta('ai_providers')
      .where({ id: providerId, workspace_id: workspaceId })
      .first();
    if (!existing) throw new NotFoundException('AI Provider not found');
    await this.db.meta('ai_providers').where({ id: providerId }).delete();
    return { deleted: true, id: providerId };
  }

  /**
   * Resolves active LLM provider config for a workspace, decrypting the AES-256-GCM key in memory only.
   * Falls back cleanly to LocalMockProviderAdapter if no active external provider is configured.
   */
  async resolveConfig(
    workspaceId: string,
    preferredProvider?: AiProviderType | null,
    preferredModel?: string | null,
  ): Promise<ResolvedProviderConfig> {
    const rows = await this.db
      .meta('ai_providers')
      .where({ workspace_id: workspaceId, is_active: true })
      .orderBy('is_default', 'desc')
      .orderBy('created_at', 'asc');

    const chosen = preferredProvider
      ? rows.find((r: any) => r.provider === preferredProvider)
      : rows.find((r: any) => r.is_default) || rows[0];

    if (!chosen) {
      return {
        provider: 'local_mock',
        apiKey: null,
        baseUrl: '',
        model: preferredModel || 'local-heuristic-v1',
      };
    }

    const cat = AI_PROVIDER_CATALOG.find((c) => c.provider === chosen.provider);
    const apiKey = chosen.api_key_enc ? decryptSecret(chosen.api_key_enc) : null;
    return {
      provider: chosen.provider as AiProviderType,
      apiKey,
      baseUrl: chosen.base_url || cat?.defaultBaseUrl || '',
      model: preferredModel || chosen.default_model || cat?.defaultModel || 'gpt-6.1-sol',
    };
  }

  private estimateTokens(text: string): number {
    if (!text) return 0;
    return Math.max(1, Math.ceil(text.length / 4));
  }

  private async getGuardrailsRow(workspaceId: string): Promise<AiGuardrailsDto> {
    await this.ensureUsageTables().catch(() => {});
    const row = await this.db
      .meta('ai_guardrails')
      .where({ workspace_id: workspaceId })
      .first()
      .catch(() => null);
    if (!row) {
      return {
        workspace_id: workspaceId,
        enabled: false,
        daily_request_limit: null,
        daily_token_limit: null,
      };
    }
    return {
      workspace_id: row.workspace_id,
      enabled: Boolean(row.enabled),
      daily_request_limit: row.daily_request_limit !== null && row.daily_request_limit !== undefined ? Number(row.daily_request_limit) : null,
      daily_token_limit: row.daily_token_limit !== null && row.daily_token_limit !== undefined ? Number(row.daily_token_limit) : null,
      updated_at: row.updated_at ? new Date(row.updated_at).toISOString() : undefined,
    };
  }

  private async getTodayUsage(workspaceId: string): Promise<{ requests: number; tokens: number }> {
    await this.ensureUsageTables().catch(() => {});
    const startOfDay = new Date();
    startOfDay.setUTCHours(0, 0, 0, 0);
    const agg = await this.db
      .meta('ai_usage_logs')
      .where({ workspace_id: workspaceId, status: 'ok' })
      .andWhere('created_at', '>=', startOfDay)
      .select(
        this.db.knex.raw('COUNT(*)::int as requests'),
        this.db.knex.raw('COALESCE(SUM(total_tokens), 0)::int as tokens'),
      )
      .first()
      .catch(() => ({ requests: 0, tokens: 0 }));
    return {
      requests: Number(agg?.requests || 0),
      tokens: Number(agg?.tokens || 0),
    };
  }

  private async enforceGuardrails(workspaceId: string) {
    const gr = await this.getGuardrailsRow(workspaceId);
    if (!gr.enabled) return;
    const today = await this.getTodayUsage(workspaceId);
    if (gr.daily_request_limit !== null && today.requests >= gr.daily_request_limit) {
      throw new HttpException(
        `Daily AI request guardrail exceeded (${today.requests}/${gr.daily_request_limit} requests today). Increase or disable guardrails in Workspace Integrations.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    if (gr.daily_token_limit !== null && today.tokens >= gr.daily_token_limit) {
      throw new HttpException(
        `Daily AI token guardrail exceeded (${today.tokens}/${gr.daily_token_limit} tokens today). Increase or disable guardrails in Workspace Integrations.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  private async recordUsage(params: {
    workspaceId: string;
    provider: string;
    model: string;
    feature: AiUsageFeature;
    promptTokens: number;
    completionTokens: number;
    latencyMs: number;
    status: 'ok' | 'error';
    errorMessage?: string;
  }) {
    try {
      await this.ensureUsageTables();
      await this.db.meta('ai_usage_logs').insert({
        id: generateShortId('aic', 10),
        workspace_id: params.workspaceId,
        provider: params.provider,
        model: params.model,
        feature: params.feature,
        prompt_tokens: params.promptTokens,
        completion_tokens: params.completionTokens,
        total_tokens: params.promptTokens + params.completionTokens,
        latency_ms: params.latencyMs,
        status: params.status,
        error_message: params.errorMessage ? params.errorMessage.slice(0, 500) : null,
      });
    } catch {
      // Usage logging must never break primary AI requests
    }
  }

  async complete(
    workspaceId: string,
    req: LlmChatRequest,
    opts?: {
      provider?: AiProviderType | null;
      model?: string | null;
      allowLocalFallback?: boolean;
      feature?: AiUsageFeature;
      skipGuardrail?: boolean;
    },
  ): Promise<LlmChatResponse> {
    if (!opts?.skipGuardrail) {
      await this.enforceGuardrails(workspaceId);
    }

    const cfg = await this.resolveConfig(workspaceId, opts?.provider, opts?.model);
    const adapter = this.adapters.get(cfg.provider) || this.adapters.get('local_mock')!;
    const feature: AiUsageFeature = opts?.feature || 'chat';
    const promptChars = req.messages.map((m) => m.content || '').join('\n');
    const started = Date.now();

    try {
      const res = await adapter.chatCompletion(req, cfg);
      const latencyMs = Date.now() - started;
      const promptTokens = res.usage?.promptTokens ?? this.estimateTokens(promptChars);
      const completionTokens = res.usage?.completionTokens ?? this.estimateTokens(res.content || '');
      await this.recordUsage({
        workspaceId,
        provider: res.provider,
        model: res.model,
        feature,
        promptTokens,
        completionTokens,
        latencyMs,
        status: 'ok',
      });
      return res;
    } catch (err: any) {
      if (opts?.allowLocalFallback && cfg.provider !== 'local_mock') {
        const fallback = this.adapters.get('local_mock')!;
        const fbRes = await fallback.chatCompletion(req, { ...cfg, provider: 'local_mock', model: 'local-heuristic-v1' });
        const reason = `${cfg.provider}: ${err?.message || 'AI provider error'}`.slice(0, 260);
        fbRes.fallbackReason = reason;
        const latencyMs = Date.now() - started;
        await this.recordUsage({
          workspaceId,
          provider: fbRes.provider,
          model: fbRes.model,
          feature,
          promptTokens: this.estimateTokens(promptChars),
          completionTokens: this.estimateTokens(fbRes.content || ''),
          latencyMs,
          status: 'ok',
          errorMessage: `fallback: ${reason}`,
        });
        return fbRes;
      }
      await this.recordUsage({
        workspaceId,
        provider: cfg.provider,
        model: cfg.model,
        feature,
        promptTokens: this.estimateTokens(promptChars),
        completionTokens: 0,
        latencyMs: Date.now() - started,
        status: 'error',
        errorMessage: err?.message || 'AI provider error',
      });
      throw err;
    }
  }

  async getUsageSummary(
    workspaceId: string,
    user: AuthenticatedUser,
    daysInput = 30,
  ): Promise<AiUsageSummaryDto> {
    await this.workspaces.assertMembership(workspaceId, user.id);
    await this.ensureUsageTables().catch(() => {});
    const days = Math.min(Math.max(Number(daysInput || 30), 1), 365);
    const since = new Date(Date.now() - days * 86_400_000);

    const rows = await this.db
      .meta('ai_usage_logs')
      .where({ workspace_id: workspaceId })
      .andWhere('created_at', '>=', since)
      .orderBy('created_at', 'desc')
      .limit(5000);

    let totalRequests = 0;
    let totalTokens = 0;
    let latencySum = 0;
    const byDayMap = new Map<string, { requests: number; tokens: number }>();
    const byProviderMap = new Map<string, { requests: number; tokens: number; latencySum: number }>();
    const byFeatureMap = new Map<string, { requests: number; tokens: number; latencySum: number }>();

    for (const r of rows) {
      totalRequests++;
      const toks = Number(r.total_tokens || 0);
      const lat = Number(r.latency_ms || 0);
      totalTokens += toks;
      latencySum += lat;

      const dayKey = new Date(r.created_at).toISOString().slice(0, 10);
      const d = byDayMap.get(dayKey) || { requests: 0, tokens: 0 };
      d.requests++;
      d.tokens += toks;
      byDayMap.set(dayKey, d);

      const pKey = String(r.provider || 'local_mock');
      const p = byProviderMap.get(pKey) || { requests: 0, tokens: 0, latencySum: 0 };
      p.requests++;
      p.tokens += toks;
      p.latencySum += lat;
      byProviderMap.set(pKey, p);

      const fKey = String(r.feature || 'chat');
      const f = byFeatureMap.get(fKey) || { requests: 0, tokens: 0, latencySum: 0 };
      f.requests++;
      f.tokens += toks;
      f.latencySum += lat;
      byFeatureMap.set(fKey, f);
    }

    const [today, guardrails] = await Promise.all([
      this.getTodayUsage(workspaceId),
      this.getGuardrailsRow(workspaceId),
    ]);

    return {
      days,
      totalRequests,
      totalTokens,
      avgLatencyMs: totalRequests > 0 ? Math.round(latencySum / totalRequests) : 0,
      todayRequests: today.requests,
      todayTokens: today.tokens,
      guardrails,
      byDay: Array.from(byDayMap.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([day, v]) => ({ day, requests: v.requests, tokens: v.tokens })),
      byProvider: Array.from(byProviderMap.entries())
        .sort(([, a], [, b]) => b.requests - a.requests)
        .map(([provider, v]) => ({
          provider,
          requests: v.requests,
          tokens: v.tokens,
          avgLatencyMs: v.requests > 0 ? Math.round(v.latencySum / v.requests) : 0,
        })),
      byFeature: Array.from(byFeatureMap.entries())
        .sort(([, a], [, b]) => b.requests - a.requests)
        .map(([feature, v]) => ({
          feature,
          requests: v.requests,
          tokens: v.tokens,
          avgLatencyMs: v.requests > 0 ? Math.round(v.latencySum / v.requests) : 0,
        })),
    };
  }

  async upsertGuardrails(
    workspaceId: string,
    user: AuthenticatedUser,
    dto: { enabled?: boolean; daily_request_limit?: number | null; daily_token_limit?: number | null },
  ): Promise<AiGuardrailsDto> {
    await this.workspaces.assertMembership(workspaceId, user.id);
    await this.ensureUsageTables().catch(() => {});

    const parseLimit = (val: any): number | null => {
      if (val === null || val === undefined || val === '') return null;
      const n = Number(val);
      if (Number.isNaN(n) || n < 0) return null;
      return Math.trunc(n);
    };

    const payload = {
      workspace_id: workspaceId,
      enabled: Boolean(dto.enabled),
      daily_request_limit: parseLimit(dto.daily_request_limit),
      daily_token_limit: parseLimit(dto.daily_token_limit),
      updated_at: new Date(),
    };

    const existing = await this.db.meta('ai_guardrails').where({ workspace_id: workspaceId }).first();
    if (existing) {
      await this.db.meta('ai_guardrails').where({ workspace_id: workspaceId }).update(payload);
    } else {
      await this.db.meta('ai_guardrails').insert(payload);
    }

    await this.audit.log({
      workspaceId,
      actorId: user.id,
      category: 'admin',
      action: 'ai_guardrails.update',
      resourceType: 'workspace',
      resourceId: workspaceId,
      metadata: payload,
    });

    return this.getGuardrailsRow(workspaceId);
  }

  async testConnection(
    workspaceId: string,
    user: AuthenticatedUser,
    dto: { provider?: AiProviderType; model?: string },
  ): Promise<AiTestConnectionResult> {
    await this.workspaces.assertMembership(workspaceId, user.id);
    const start = Date.now();
    const cfg = await this.resolveConfig(workspaceId, dto.provider, dto.model);
    const adapter = this.adapters.get(cfg.provider)!;

    try {
      const res = await adapter.chatCompletion(
        {
          messages: [
            { role: 'system', content: 'Respond with OK in one short sentence.' },
            { role: 'user', content: 'Ping test from RoyTable AI Gateway.' },
          ],
          maxTokens: 32,
          temperature: 0,
        },
        cfg,
      );
      return {
        ok: true,
        provider: cfg.provider,
        model: cfg.model,
        latencyMs: Date.now() - start,
        message: `Connected to ${cfg.provider} (${cfg.model})`,
        sampleReply: res.content.slice(0, 140),
      };
    } catch (err: any) {
      return {
        ok: false,
        provider: cfg.provider,
        model: cfg.model,
        latencyMs: Date.now() - start,
        message: err?.message || 'Connection failed',
      };
    }
  }

  async listLiveModels(
    workspaceId: string,
    provider: AiProviderType,
    user: AuthenticatedUser,
    dto?: { api_key?: string; base_url?: string },
  ): Promise<{
    ok: boolean;
    provider: AiProviderType;
    source: 'live' | 'catalog';
    models: string[];
    count: number;
    message?: string;
  }> {
    await this.workspaces.assertMembership(workspaceId, user.id);
    if (!this.adapters.has(provider)) {
      throw new BadRequestException(`Unsupported AI provider: ${provider}`);
    }

    const cat = AI_PROVIDER_CATALOG.find((c) => c.provider === provider);
    const fallbackModels = cat ? [...cat.suggestedModels] : [];
    const existing = await this.db
      .meta('ai_providers')
      .where({ workspace_id: workspaceId, provider })
      .first();

    const apiKey =
      (dto?.api_key && dto.api_key.trim()) ||
      (existing?.api_key_enc ? decryptSecret(existing.api_key_enc) : null);
    const baseUrl = (
      (dto?.base_url && dto.base_url.trim()) ||
      existing?.base_url ||
      cat?.defaultBaseUrl ||
      ''
    ).replace(/\/+$/, '');

    const fetchJson = async (url: string, headers: Record<string, string> = {}) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12_000);
      try {
        const resp = await fetch(url, { method: 'GET', headers, signal: controller.signal });
        const data: any = await resp.json().catch(() => ({}));
        if (!resp.ok) {
          throw new Error(data?.error?.message || data?.error || `HTTP ${resp.status}`);
        }
        return data;
      } finally {
        clearTimeout(timer);
      }
    };

    try {
      let models: string[] = [];

      if (provider === 'local_mock') {
        models = ['local-heuristic-v1'];
      } else if (provider === 'antigravity_cli') {
        const adapter = this.adapters.get('antigravity_cli') as AntigravityCliProviderAdapter;
        models = await adapter.listModels(baseUrl);
      } else if (provider === 'ollama') {
        const data = await fetchJson(`${baseUrl}/api/tags`);
        models = Array.isArray(data?.models)
          ? data.models.map((m: any) => String(m?.name || m?.model || '').trim()).filter(Boolean)
          : [];
      } else if (provider === 'openai') {
        if (!apiKey) {
          return {
            ok: false,
            provider,
            source: 'catalog',
            models: fallbackModels,
            count: fallbackModels.length,
            message: 'API key is required to fetch live OpenAI models',
          };
        }
        const data = await fetchJson(`${baseUrl}/models`, {
          Authorization: `Bearer ${apiKey}`,
        });
        const rawIds: string[] = Array.isArray(data?.data)
          ? data.data.map((m: any) => String(m?.id || '').trim()).filter(Boolean)
          : [];
        const excluded = /^(text-embedding|tts-|whisper-|dall-e|omni-moderation|babbage-|davinci-)/i;
        models = Array.from(new Set(rawIds.filter((id) => !excluded.test(id)))).sort((a, b) =>
          b.localeCompare(a),
        );
      } else if (provider === 'anthropic') {
        if (!apiKey) {
          return {
            ok: false,
            provider,
            source: 'catalog',
            models: fallbackModels,
            count: fallbackModels.length,
            message: 'API key is required to fetch live Anthropic models',
          };
        }
        const data = await fetchJson(`${baseUrl}/models`, {
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        });
        models = Array.isArray(data?.data)
          ? Array.from(new Set(data.data.map((m: any) => String(m?.id || '').trim()).filter(Boolean)))
          : [];
      } else if (provider === 'gemini') {
        if (!apiKey) {
          return {
            ok: false,
            provider,
            source: 'catalog',
            models: fallbackModels,
            count: fallbackModels.length,
            message: 'API key is required to fetch live Gemini models',
          };
        }
        const data = await fetchJson(`${baseUrl}/models?key=${encodeURIComponent(apiKey)}`);
        const rawList: any[] = Array.isArray(data?.models) ? data.models : [];
        models = Array.from(
          new Set(
            rawList
              .filter(
                (m) =>
                  !Array.isArray(m?.supportedGenerationMethods) ||
                  m.supportedGenerationMethods.includes('generateContent'),
              )
              .map((m) => String(m?.name || '').replace(/^models\//, '').trim())
              .filter(Boolean),
          ),
        );
      }

      if (models.length === 0) {
        return {
          ok: true,
          provider,
          source: 'catalog',
          models: fallbackModels,
          count: fallbackModels.length,
          message: 'No live models returned; using curated defaults',
        };
      }

      return {
        ok: true,
        provider,
        source: 'live',
        models,
        count: models.length,
      };
    } catch (err: any) {
      return {
        ok: false,
        provider,
        source: 'catalog',
        models: fallbackModels,
        count: fallbackModels.length,
        message: err?.message || 'Failed to fetch live models',
      };
    }
  }
}
