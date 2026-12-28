// ============================================================================
// M7.1 — AI GATEWAY (AES-256-GCM ENCRYPTED PROVIDERS: OPENAI, CLAUDE, GEMINI, OLLAMA)
// ============================================================================

export type AiProviderType =
  | 'openai'
  | 'anthropic'
  | 'gemini'
  | 'ollama'
  | 'antigravity_cli'
  | 'local_mock';

export interface AiProviderCatalogItem {
  provider: AiProviderType;
  label: string;
  description: string;
  defaultBaseUrl: string;
  defaultModel: string;
  suggestedModels: readonly string[];
  requiresApiKey: boolean;
}

export const AI_PROVIDER_CATALOG: readonly AiProviderCatalogItem[] = [
  {
    provider: 'openai',
    label: 'OpenAI',
    description: 'GPT-6.1 Sol, GPT-6.1 Terra, GPT-6 Luna & OpenAI-compatible endpoints',
    defaultBaseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-6.1-sol',
    suggestedModels: ['gpt-6.1-sol', 'gpt-6.1-terra', 'gpt-6-luna', 'gpt-6-astra', 'gpt-5.6-sol'],
    requiresApiKey: true,
  },
  {
    provider: 'anthropic',
    label: 'Anthropic Claude',
    description: 'Claude Sonnet 5.5/5.6, Claude Opus 5.5 & Claude Haiku 5.5',
    defaultBaseUrl: 'https://api.anthropic.com/v1',
    defaultModel: 'claude-sonnet-5-5',
    suggestedModels: ['claude-sonnet-5-5', 'claude-sonnet-5-6', 'claude-opus-5-5', 'claude-haiku-5-5', 'claude-sonnet-4-6'],
    requiresApiKey: true,
  },
  {
    provider: 'gemini',
    label: 'Google Gemini',
    description: 'Gemini 3.8 Flash, Gemini 3.6 Flash, Gemini 3.1 Pro & Gemini 2.5 Flash',
    defaultBaseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    defaultModel: 'gemini-3.8-flash',
    suggestedModels: ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-pro-preview', 'gemini-2.5-flash'],
    requiresApiKey: true,
  },
  {
    provider: 'ollama',
    label: 'Ollama (Local LLM)',
    description: 'Self-hosted local models via Ollama HTTP API (extensible adapter)',
    defaultBaseUrl: 'http://127.0.0.1:11434',
    defaultModel: 'llama3.2',
    suggestedModels: ['llama3.2', 'qwen2.5', 'mistral', 'deepseek-r1'],
    requiresApiKey: false,
  },
  {
    provider: 'antigravity_cli',
    label: 'Antigravity CLI (agy)',
    description: 'Uses your local Antigravity CLI headless login (agy -p) — zero API key required',
    defaultBaseUrl: 'agy',
    defaultModel: 'default',
    suggestedModels: [
      'default',
      'gemini-4-neon-medium',
      'gemini-4-neon-high',
      'gemini-helium-medium',
      'gemini-4-carbon-medium',
      'claude-sonnet-5-5-medium',
      'claude-opus-5-5-medium',
    ],
    requiresApiKey: false,
  },
  {
    provider: 'local_mock',
    label: 'Local Deterministic Fallback',
    description: 'Offline zero-key heuristic assistant for instant schema, filter, formula & summary helpers',
    defaultBaseUrl: 'local',
    defaultModel: 'local-heuristic-v1',
    suggestedModels: ['local-heuristic-v1'],
    requiresApiKey: false,
  },
];

export interface AiProviderConfigDto {
  id: string;
  workspace_id: string;
  provider: AiProviderType;
  title: string;
  has_api_key: boolean;
  key_hint: string | null;
  base_url: string | null;
  default_model: string;
  models_json: string[];
  is_default: boolean;
  is_active: boolean;
  settings_json: Record<string, any>;
  created_at?: string;
  updated_at?: string;
}

export interface AiTestConnectionResult {
  ok: boolean;
  provider: AiProviderType;
  model: string;
  latencyMs: number;
  message: string;
  sampleReply?: string;
}

// ============================================================================
// M7.2 — ROYAI SUITE (420px CHAT, TOOL-CALLING, CONFIRMATIONS, HELPERS)
// ============================================================================

export interface AiPendingConfirmation {
  confirmationId: string;
  toolName: string;
  args: Record<string, any>;
  summary: string;
  destructive: boolean;
  status: 'pending' | 'confirmed' | 'rejected';
  createdAt: string;
}

export interface AiToolExecutionRecord {
  toolName: string;
  args: Record<string, any>;
  ok: boolean;
  result?: any;
  error?: string;
  requiresConfirmation?: boolean;
  confirmationId?: string;
}

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  toolCalls?: AiToolExecutionRecord[];
  pendingConfirmation?: AiPendingConfirmation | null;
  provider?: string;
  model?: string;
  fallbackReason?: string | null;
  createdAt: string;
}

export interface AiChatSessionDto {
  id: string;
  workspace_id: string;
  base_id: string;
  user_id: string;
  title: string;
  provider: string | null;
  model: string | null;
  messages_json: AiChatMessage[];
  pending_confirmations_json: AiPendingConfirmation[];
  created_at: string;
  updated_at: string;
}

export type AiDocAssistAction =
  | 'continue'
  | 'summarize'
  | 'improve'
  | 'translate_vi'
  | 'translate_en'
  | 'action_items';

export type AiBatchRunMode = 'empty_only' | 'all_rows';

export interface AiBatchRunResult {
  fieldId: string;
  fieldTitle: string;
  mode: AiBatchRunMode;
  totalScanned: number;
  processed: number;
  updated: number;
  skipped: number;
  errors: Array<{ rowId: string | number; message: string }>;
  provider: AiProviderType;
  model: string;
}

export interface AiBuildBaseResult {
  base: {
    id: string;
    workspace_id: string;
    title: string;
    color?: string;
  };
  tables: Array<{
    id: string;
    title: string;
    fieldCount: number;
    viewCount: number;
    recordCount: number;
  }>;
  summary: string;
  provider: AiProviderType;
  model: string;
}

export type AiUsageFeature =
  | 'chat'
  | 'filter'
  | 'formula'
  | 'batch_field'
  | 'build_base'
  | 'workflow'
  | 'ocr'
  | 'smart_import'
  | 'doc_assist'
  | 'ask_data'
  | 'ai_prompt'
  | 'test';

export interface AiAttachmentExtractResult {
  ok: boolean;
  attachment: {
    id?: string;
    title: string;
    mimetype?: string;
    size?: number;
  };
  extracted: Record<string, any>;
  applied: boolean;
  updatedRecord?: Record<string, any> | null;
  provider: AiProviderType;
  model: string;
}

export interface AiSmartImportFieldSpec {
  title: string;
  uidt: string;
  options?: Array<{ title: string; color: string }>;
}

export interface AiSmartImportResult {
  tableTitle: string;
  fields: AiSmartImportFieldSpec[];
  rows: Array<Record<string, any>>;
  createdTable?: { id: string; title: string } | null;
  insertedCount?: number;
  provider: AiProviderType;
  model: string;
}

export interface AiGuardrailsDto {
  workspace_id: string;
  enabled: boolean;
  daily_request_limit: number | null;
  daily_token_limit: number | null;
  updated_at?: string;
}

export interface AiUsageSummaryDto {
  days: number;
  totalRequests: number;
  totalTokens: number;
  avgLatencyMs: number;
  todayRequests: number;
  todayTokens: number;
  guardrails: AiGuardrailsDto;
  byDay: Array<{ day: string; requests: number; tokens: number }>;
  byProvider: Array<{ provider: string; requests: number; tokens: number; avgLatencyMs: number }>;
  byFeature: Array<{ feature: string; requests: number; tokens: number; avgLatencyMs: number }>;
}

// ============================================================================
// M7.3 — SYNC ENGINE (BULLMQ: ROYTABLE, CALENDAR ICS/CALDAV, APP, CUSTOM HTTP)
// ============================================================================

export type SyncType = 'nocodb' | 'calendar' | 'app' | 'custom';
export type AppSyncProvider = 'github' | 'linear' | 'jira';

export interface SyncConfigDto {
  id: string;
  base_id: string;
  target_table_id: string;
  title: string;
  sync_type: SyncType;
  source_meta_json: Record<string, any>;
  schedule_cron: string | null;
  is_active: boolean;
  last_run_at: string | null;
  last_status: string | null;
  last_summary_json: Record<string, any> | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface SyncRunLogDto {
  id: string;
  sync_config_id: string;
  status: 'running' | 'succeeded' | 'failed';
  trigger_mode: 'manual' | 'scheduled';
  inserted_count: number;
  updated_count: number;
  skipped_count: number;
  error_message: string | null;
  details_json: Record<string, any>;
  duration_ms: number;
  started_at: string;
  finished_at: string | null;
}

// ============================================================================
// M7.4 — BUILT-IN MCP SERVER (/mcp)
// ============================================================================

export interface McpToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, any>;
}
