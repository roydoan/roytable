// ============================================================================
// M5.1 / M5.2 — VISUAL WORKFLOWS (16 TRIGGERS, 15 CORE NODES, INTEGRATIONS)
// ============================================================================

export type WorkflowTriggerType =
  | 'record.created'
  | 'record.updated'
  | 'record.created_or_updated'
  | 'record.deleted'
  | 'record.enters_view'
  | 'record.matches_conditions'
  | 'field.changed'
  | 'form.submitted'
  | 'button.clicked'
  | 'comment.created'
  | 'schedule.cron'
  | 'webhook.received'
  | 'manual'
  | 'workflow.completed'
  | 'workflow.called'
  | 'google_calendar.event_created';

export type WorkflowCoreNodeType =
  | 'record.create'
  | 'record.update'
  | 'record.find'
  | 'record.list'
  | 'record.delete'
  | 'workflow.run'
  | 'logic.if_else'
  | 'logic.iterate'
  | 'logic.delay'
  | 'logic.wait_until'
  | 'logic.respond'
  | 'email.send'
  | 'email.smtp'
  | 'http.request'
  | 'script.run';

export type WorkflowIntegrationNodeType =
  | 'slack.send_message'
  | 'discord.send_message'
  | 'telegram.send_message'
  | 'github.create_issue'
  | 'gmail.send_email'
  | 'outlook.send_email'
  | 'ai_prompt'
  | 'ai.generate';

export type WorkflowNodeType =
  | WorkflowTriggerType
  | WorkflowCoreNodeType
  | WorkflowIntegrationNodeType;

export interface WorkflowNodeCatalogItem {
  type: WorkflowNodeType;
  kind: 'trigger' | 'core' | 'integration';
  category: string;
  label: string;
  description: string;
  color: string;
}

export const WORKFLOW_TRIGGERS: readonly WorkflowNodeCatalogItem[] = [
  { type: 'record.created', kind: 'trigger', category: 'When', label: 'Record is created', description: 'Fires when a new record is inserted into a table', color: '#3366FF' },
  { type: 'record.updated', kind: 'trigger', category: 'When', label: 'Record is updated', description: 'Fires when an existing record is modified', color: '#3366FF' },
  { type: 'record.created_or_updated', kind: 'trigger', category: 'When', label: 'Record is created or updated', description: 'Fires on either insert or update', color: '#3366FF' },
  { type: 'record.deleted', kind: 'trigger', category: 'When', label: 'Record is deleted', description: 'Fires when a record is soft-deleted', color: '#3366FF' },
  { type: 'record.enters_view', kind: 'trigger', category: 'When', label: 'Record enters a view', description: 'Fires when a record matches a view filter', color: '#3366FF' },
  { type: 'record.matches_conditions', kind: 'trigger', category: 'When', label: 'Record matches conditions', description: 'Fires when a record satisfies custom field conditions', color: '#3366FF' },
  { type: 'field.changed', kind: 'trigger', category: 'When', label: 'Field changes', description: 'Fires when a specific watched field changes value', color: '#3366FF' },
  { type: 'form.submitted', kind: 'trigger', category: 'When user', label: 'Submits a form', description: 'Fires when a Form view submission is recorded', color: '#8b5cf6' },
  { type: 'button.clicked', kind: 'trigger', category: 'When user', label: 'Clicks a button on a record', description: 'Fires when a Button field is clicked', color: '#8b5cf6' },
  { type: 'comment.created', kind: 'trigger', category: 'When user', label: 'Comments on a record', description: 'Fires when a comment is posted on a record', color: '#8b5cf6' },
  { type: 'schedule.cron', kind: 'trigger', category: 'Runs', label: 'On a schedule', description: 'Runs on a recurring cron schedule via BullMQ', color: '#0ea5e9' },
  { type: 'webhook.received', kind: 'trigger', category: 'Runs', label: 'When webhook received', description: 'Fires when an incoming HTTP webhook hits this workflow', color: '#0ea5e9' },
  { type: 'manual', kind: 'trigger', category: 'Runs', label: 'Manually', description: 'Triggered manually from UI or API', color: '#0ea5e9' },
  { type: 'workflow.completed', kind: 'trigger', category: 'Runs', label: 'Another workflow completes', description: 'Chains execution after another workflow finishes', color: '#0ea5e9' },
  { type: 'workflow.called', kind: 'trigger', category: 'Runs', label: 'When called by another workflow', description: 'Sub-workflow entry point accepting input payload', color: '#0ea5e9' },
  { type: 'google_calendar.event_created', kind: 'trigger', category: 'Integrations', label: 'Google Calendar: New event', description: 'Fires when a synced calendar event is created', color: '#10b981' },
];

export const WORKFLOW_CORE_NODES: readonly WorkflowNodeCatalogItem[] = [
  { type: 'record.create', kind: 'core', category: 'Records', label: 'Create record', description: 'Insert a new record into a table', color: '#10b981' },
  { type: 'record.update', kind: 'core', category: 'Records', label: 'Update record', description: 'Update fields on an existing record by ID', color: '#10b981' },
  { type: 'record.find', kind: 'core', category: 'Records', label: 'Find record', description: 'Find the first record matching conditions', color: '#10b981' },
  { type: 'record.list', kind: 'core', category: 'Records', label: 'List records', description: 'Query a list of records from a table', color: '#10b981' },
  { type: 'record.delete', kind: 'core', category: 'Records', label: 'Delete record', description: 'Soft-delete a record by ID', color: '#ef4444' },
  { type: 'workflow.run', kind: 'core', category: 'Records', label: 'Run workflow', description: 'Invoke a child sub-workflow and await its output', color: '#6366f1' },
  { type: 'logic.if_else', kind: 'core', category: 'Logic', label: 'If / else', description: 'Route execution to true or false branch', color: '#f59e0b' },
  { type: 'logic.iterate', kind: 'core', category: 'Logic', label: 'Iterate', description: 'Loop over an array of items/records', color: '#f59e0b' },
  { type: 'logic.delay', kind: 'core', category: 'Logic', label: 'Delay', description: 'Pause workflow execution for a specified duration', color: '#f59e0b' },
  { type: 'logic.wait_until', kind: 'core', category: 'Logic', label: 'Wait until', description: 'Wait until a specific ISO timestamp', color: '#f59e0b' },
  { type: 'logic.respond', kind: 'core', category: 'Logic', label: 'Respond', description: 'Return a custom structured response payload', color: '#f59e0b' },
  { type: 'email.send', kind: 'core', category: 'Messages', label: 'Send email', description: 'Send a transactional email notification', color: '#ec4899' },
  { type: 'email.smtp', kind: 'core', category: 'Messages', label: 'Send Email (SMTP)', description: 'Send email via custom SMTP server', color: '#ec4899' },
  { type: 'http.request', kind: 'core', category: 'Developer', label: 'HTTP Request', description: 'Perform an outbound HTTP GET/POST/PUT/PATCH/DELETE call', color: '#64748b' },
  { type: 'script.run', kind: 'core', category: 'Developer', label: 'Run script', description: 'Execute sandboxed JavaScript inside Worker Thread', color: '#64748b' },
];

export const WORKFLOW_INTEGRATION_NODES: readonly WorkflowNodeCatalogItem[] = [
  { type: 'slack.send_message', kind: 'integration', category: 'Slack', label: 'Slack: Send message', description: 'Post a message to a Slack webhook or channel', color: '#4A154B' },
  { type: 'discord.send_message', kind: 'integration', category: 'Discord', label: 'Discord: Send message', description: 'Post an embed or message to Discord webhook', color: '#5865F2' },
  { type: 'telegram.send_message', kind: 'integration', category: 'Telegram', label: 'Telegram: Send message', description: 'Send a Telegram bot message to a chat ID', color: '#229ED9' },
  { type: 'github.create_issue', kind: 'integration', category: 'GitHub', label: 'GitHub: Create issue', description: 'Create an issue in a GitHub repository', color: '#24292e' },
  { type: 'gmail.send_email', kind: 'integration', category: 'Gmail', label: 'Gmail: Send email', description: 'Dispatch email via Gmail integration', color: '#EA4335' },
  { type: 'outlook.send_email', kind: 'integration', category: 'Outlook', label: 'Outlook: Send email', description: 'Dispatch email via Outlook / Microsoft 365', color: '#0078D4' },
  { type: 'ai_prompt', kind: 'integration', category: 'AI', label: 'Ask RoyAI / Extract JSON', description: 'Run RoyAI prompt with {{record.Field}} interpolation, extract text or JSON, and map into record fields', color: '#7c3aed' },
  { type: 'ai.generate', kind: 'integration', category: 'AI', label: 'Generate with AI', description: 'Prompt configured AI provider (OpenAI/Claude/Gemini/Antigravity CLI)', color: '#ec4899' },
];

export const ALL_WORKFLOW_NODES: readonly WorkflowNodeCatalogItem[] = [
  ...WORKFLOW_TRIGGERS,
  ...WORKFLOW_CORE_NODES,
  ...WORKFLOW_INTEGRATION_NODES,
];

export interface WorkflowGraphNode {
  id: string;
  type: WorkflowNodeType;
  label: string;
  position: { x: number; y: number };
  config: Record<string, any>;
  retryOnFailure?: boolean;
  maxRetries?: number;
}

export interface WorkflowGraphEdge {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string | null; // e.g. 'true' | 'false' | 'item' | 'done' | null
  label?: string;
}

export interface WorkflowGraph {
  nodes: WorkflowGraphNode[];
  edges: WorkflowGraphEdge[];
}

export interface WorkflowDto {
  id: string;
  base_id: string;
  folder_id: string | null;
  title: string;
  description: string | null;
  is_active: boolean;
  run_as_mode: string;
  error_notify_users_json: string[];
  draft_graph_json: WorkflowGraph;
  published_graph_json: WorkflowGraph | null;
  version: number;
  created_by?: string | null;
  created_at?: string;
  updated_at?: string;
}

export type WorkflowRunStatus =
  | 'queued'
  | 'running'
  | 'paused'
  | 'waiting'
  | 'succeeded'
  | 'failed'
  | 'cancelled';

export interface WorkflowStepLogDto {
  id: string;
  run_id: string;
  node_id: string;
  node_label: string;
  node_type: string;
  status: 'running' | 'succeeded' | 'failed' | 'skipped';
  input_json: Record<string, any>;
  output_json: any;
  error_message: string | null;
  duration_ms: number;
  executed_at: string;
}

export interface WorkflowRunDto {
  id: string;
  workflow_id: string;
  version: number;
  status: WorkflowRunStatus;
  trigger_type: string | null;
  trigger_payload_json: Record<string, any>;
  context_json: Record<string, any>;
  response_json: any;
  error_message: string | null;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
  steps?: WorkflowStepLogDto[];
}

// ============================================================================
// M5.3 — SCRIPTS & 8 BUILT-IN SCRIPT TEMPLATES
// ============================================================================

export interface ScriptDto {
  id: string;
  base_id: string;
  folder_id: string | null;
  title: string;
  description: string | null;
  code: string;
  settings_json: Record<string, any>;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface ScriptOutputBlock {
  type: 'text' | 'markdown' | 'table' | 'inspect' | 'step';
  content: any;
  color?: string;
  title?: string;
  timestamp: string;
}

export interface ScriptRunDto {
  id: string;
  script_id: string | null;
  base_id: string;
  status: 'succeeded' | 'failed' | 'timeout';
  outputs_json: ScriptOutputBlock[];
  logs_json: Array<{ level: 'info' | 'warn' | 'error'; message: string; timestamp: string }>;
  error_message: string | null;
  duration_ms: number;
  created_at: string;
}

export interface BuiltinScriptTemplate {
  key: string;
  title: string;
  description: string;
  code: string;
}

export const BUILTIN_SCRIPT_TEMPLATES: readonly BuiltinScriptTemplate[] = [
  {
    key: 'find-and-replace',
    title: 'Find and Replace',
    description: 'Search and replace matching text across a field in a table.',
    code: `const tbl = await input.tableAsync('Select target table');
const fieldName = await input.textAsync('Field title to update', 'Title');
const findText = await input.textAsync('Find text', 'Draft');
const replaceText = await input.textAsync('Replace with', 'Published');

script.step('Scanning records', { color: 'blue' });
const query = await tbl.selectRecordsAsync();
let updated = 0;

for (const rec of query.records) {
  const val = String(rec.getCellValue(fieldName) ?? '');
  if (val.includes(findText)) {
    await tbl.updateRecordAsync(rec.id, { [fieldName]: val.replaceAll(findText, replaceText) });
    updated++;
  }
}

output.markdown(\`### Done! Updated **\${updated}** record(s) in **\${tbl.name}**.\`);`,
  },
  {
    key: 'convert-attachments-to-urls',
    title: 'Convert attachments to URLs',
    description: 'Extract attachment URLs from an Attachment column into a Text/URL column.',
    code: `const tbl = await input.tableAsync('Select table');
const srcField = await input.textAsync('Attachment field', 'Attachments');
const dstField = await input.textAsync('Target URL text field', 'Attachment URLs');

const { records } = await tbl.selectRecordsAsync();
let count = 0;
for (const rec of records) {
  const files = rec.getCellValue(srcField);
  if (Array.isArray(files) && files.length > 0) {
    const urls = files.map((f) => f.url || f.path).filter(Boolean).join(', ');
    await tbl.updateRecordAsync(rec.id, { [dstField]: urls });
    count++;
  }
}
output.text(\`Extracted attachment URLs for \${count} records.\`);`,
  },
  {
    key: 'randomize-values',
    title: 'Randomize Values',
    description: 'Populate a numeric field with randomized sample values.',
    code: `const tbl = await input.tableAsync('Select table');
const fieldName = await input.textAsync('Numeric field', 'Score');
const { records } = await tbl.selectRecordsAsync();

script.step('Generating random numbers', { color: 'purple' });
for (const rec of records) {
  const score = Math.floor(Math.random() * 100) + 1;
  await tbl.updateRecordAsync(rec.id, { [fieldName]: score });
}
output.markdown(\`Randomized **\${fieldName}** for **\${records.length}** records.\`);`,
  },
  {
    key: 'validate-emails',
    title: 'Validate Emails',
    description: 'Audit an Email column and output a summary table of invalid rows.',
    code: `const tbl = await input.tableAsync('Select table');
const emailField = await input.textAsync('Email field', 'Email');
const { records } = await tbl.selectRecordsAsync();
const rx = /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/;

const invalid = records
  .filter((r) => {
    const val = String(r.getCellValue(emailField) ?? '').trim();
    return val && !rx.test(val);
  })
  .map((r) => ({ id: r.id, email: r.getCellValue(emailField) }));

script.step(\`Checked \${records.length} rows\`, { color: invalid.length ? 'amber' : 'green' });
output.table(invalid);`,
  },
  {
    key: 'get-select-options',
    title: 'Get Single or Multiple Select Options',
    description: 'Inspect configured SingleSelect / MultiSelect choices across a table.',
    code: `const tbl = await input.tableAsync('Select table');
const rows = tbl.fields
  .filter((f) => f.type === 'SingleSelect' || f.type === 'MultiSelect')
  .map((f) => ({
    field: f.name,
    type: f.type,
    options: (f.options?.options || []).map((o) => o.title || o).join(', '),
  }));

output.markdown(\`### Select fields in **\${tbl.name}**\`);
output.table(rows);`,
  },
  {
    key: 'save-view-ordering',
    title: 'Save view ordering to field',
    description: 'Write sequential 1..N row order indices into a Number column.',
    code: `const tbl = await input.tableAsync('Select table');
const orderField = await input.textAsync('Order number field', 'Rank');
const { records } = await tbl.selectRecordsAsync();

let idx = 1;
for (const rec of records) {
  await tbl.updateRecordAsync(rec.id, { [orderField]: idx++ });
}
output.text(\`Saved sequential order 1..\${records.length} into "\${orderField}".\`);`,
  },
  {
    key: 'link-records-by-field',
    title: 'Link Records by Field',
    description: 'Match records between two tables by a shared key and report matches.',
    code: `const src = await input.tableAsync('Source table');
const { records } = await src.selectRecordsAsync();
const summary = records.slice(0, 20).map((r) => ({ id: r.id, name: r.name }));
script.step('Loaded candidate rows', { color: 'blue' });
output.table(summary);`,
  },
  {
    key: 'unique-field-values-summary',
    title: 'Unique Field Values Summary',
    description: 'Count distinct values in any field and render a frequency table.',
    code: `const tbl = await input.tableAsync('Select table');
const fieldName = await input.textAsync('Field to summarize', 'Status');
const { records } = await tbl.selectRecordsAsync();

const counts = new Map();
for (const r of records) {
  const key = String(r.getCellValue(fieldName) ?? '(Empty)');
  counts.set(key, (counts.get(key) || 0) + 1);
}

const rows = Array.from(counts.entries()).map(([value, count]) => ({ value, count }));
script.step(\`Found \${rows.length} distinct values\`, { color: 'green' });
output.table(rows);`,
  },
];

// ============================================================================
// M5.4 — WEBHOOKS ENGINE
// ============================================================================

export type WebhookEventType =
  | 'after.insert'
  | 'after.update'
  | 'after.delete'
  | 'after.field_change'
  | 'after.view_match';

export interface WebhookConditionRule {
  field: string;
  op: 'eq' | 'neq' | 'contains' | 'gt' | 'lt' | 'isBlank' | 'isNotBlank';
  value?: any;
}

export interface WebhookDto {
  id: string;
  base_id: string;
  table_id: string;
  view_id: string | null;
  title: string;
  event: WebhookEventType;
  watched_field_ids_json: string[];
  condition_json: {
    logicalOp?: 'and' | 'or';
    rules?: WebhookConditionRule[];
  };
  url: string;
  method: 'POST' | 'PUT' | 'PATCH' | 'GET';
  headers_json: Record<string, string>;
  payload_template: string | null;
  secret_token: string | null;
  is_active: boolean;
  max_retries: number;
  created_by: string | null;
  created_at: string;
  updated_at?: string;
}

export interface WebhookLogDto {
  id: string;
  webhook_id: string;
  event: string;
  row_id: string | null;
  status_code: number | null;
  success: boolean;
  attempt: number;
  request_json: Record<string, any>;
  response_text: string | null;
  error_message: string | null;
  duration_ms: number;
  created_at: string;
}
