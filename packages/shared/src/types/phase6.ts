// ============================================================================
// M6.1 — ROYTABLE DOCS (45 SLASH BLOCKS ACROSS 7 CATEGORIES, COMMENTS, REVISIONS)
// ============================================================================

export type DocSlashCategory =
  | 'Headings'
  | 'Lists'
  | 'Blocks'
  | 'Callouts'
  | 'Date & Time'
  | 'RoyAI'
  | 'Embeds';

export interface DocSlashBlockItem {
  key: string;
  category: DocSlashCategory;
  label: string;
  shortcut?: string;
  description: string;
}

export const NOCODOC_SLASH_BLOCKS: readonly DocSlashBlockItem[] = [
  // 1. Headings (3)
  { key: 'h1', category: 'Headings', label: 'Heading 1', shortcut: 'Ctrl Alt 1', description: 'Large section title' },
  { key: 'h2', category: 'Headings', label: 'Heading 2', shortcut: 'Ctrl Alt 2', description: 'Medium section heading' },
  { key: 'h3', category: 'Headings', label: 'Heading 3', shortcut: 'Ctrl Alt 3', description: 'Small subheading' },
  // 2. Lists (3)
  { key: 'bullet_list', category: 'Lists', label: 'Bullet List', shortcut: 'Ctrl Shift 8', description: 'Unordered bulleted list' },
  { key: 'ordered_list', category: 'Lists', label: 'Numbered List', shortcut: 'Ctrl Shift 7', description: 'Ordered numbered list' },
  { key: 'task_list', category: 'Lists', label: 'Task List', shortcut: 'Ctrl Shift 9', description: 'Interactive checkbox to-do list' },
  // 3. Blocks (10)
  { key: 'blockquote', category: 'Blocks', label: 'Blockquote', shortcut: 'Ctrl Shift B', description: 'Quoted callout text block' },
  { key: 'code_block', category: 'Blocks', label: 'Code Block', shortcut: 'Ctrl Alt C', description: 'Syntax-formatted code snippet' },
  { key: 'mermaid', category: 'Blocks', label: 'Mermaid Diagram', description: 'Flowchart, sequence, or ERD diagram rendered via Mermaid' },
  { key: 'equation', category: 'Blocks', label: 'Equation (KaTeX)', description: 'LaTeX math equation rendered with KaTeX' },
  { key: 'table', category: 'Blocks', label: 'Table', description: 'Structured multi-column table' },
  { key: 'image', category: 'Blocks', label: 'Image', description: 'Embed an image by URL or upload' },
  { key: 'divider', category: 'Blocks', label: 'Divider', description: 'Horizontal section separator' },
  { key: 'web_bookmark', category: 'Blocks', label: 'Web Bookmark', description: 'Rich URL bookmark preview card' },
  { key: 'two_columns', category: 'Blocks', label: '2 Columns', description: 'Side-by-side two-column layout block' },
  { key: 'tabs', category: 'Blocks', label: 'Tabs', description: 'Multi-tabbed content container' },
  // 4. Callouts (4)
  { key: 'callout_note', category: 'Callouts', label: 'Note', description: 'Informational blue callout box' },
  { key: 'callout_warning', category: 'Callouts', label: 'Warning', description: 'Amber cautionary callout box' },
  { key: 'callout_tip', category: 'Callouts', label: 'Tip', description: 'Green best-practice tip box' },
  { key: 'callout_important', category: 'Callouts', label: 'Important', description: 'Purple/red critical highlight box' },
  // 5. Date & Time (3)
  { key: 'current_date', category: 'Date & Time', label: 'Current date', description: 'Insert today’s date stamp' },
  { key: 'current_time', category: 'Date & Time', label: 'Current time', description: 'Insert current local time' },
  { key: 'current_datetime', category: 'Date & Time', label: 'Current date and time', description: 'Insert full date & time stamp' },
  // 6. RoyAI (2)
  { key: 'ai_continue', category: 'RoyAI', label: 'Continue writing', description: 'Expand the current paragraph locally' },
  { key: 'ai_summarize', category: 'RoyAI', label: 'Summarize document', description: 'Insert an executive summary block' },
  // 7. Embeds (20)
  { key: 'embed_youtube', category: 'Embeds', label: 'YouTube', description: 'Embed a YouTube video player' },
  { key: 'embed_vimeo', category: 'Embeds', label: 'Vimeo', description: 'Embed a Vimeo video' },
  { key: 'embed_loom', category: 'Embeds', label: 'Loom', description: 'Embed a Loom screen recording' },
  { key: 'embed_spotify', category: 'Embeds', label: 'Spotify', description: 'Embed a Spotify track or playlist' },
  { key: 'embed_soundcloud', category: 'Embeds', label: 'SoundCloud', description: 'Embed a SoundCloud audio track' },
  { key: 'embed_figma', category: 'Embeds', label: 'Figma', description: 'Embed a live Figma design frame' },
  { key: 'embed_gdocs', category: 'Embeds', label: 'Google Docs', description: 'Embed a Google Docs document' },
  { key: 'embed_gdrive', category: 'Embeds', label: 'Google Drive', description: 'Embed a Google Drive file' },
  { key: 'embed_twitter', category: 'Embeds', label: 'Twitter / X', description: 'Embed a post from X / Twitter' },
  { key: 'embed_codepen', category: 'Embeds', label: 'CodePen', description: 'Embed an interactive CodePen' },
  { key: 'embed_gist', category: 'Embeds', label: 'GitHub Gist', description: 'Embed a GitHub Gist snippet' },
  { key: 'embed_behance', category: 'Embeds', label: 'Behance', description: 'Embed a Behance project' },
  { key: 'embed_dailymotion', category: 'Embeds', label: 'Dailymotion', description: 'Embed a Dailymotion video' },
  { key: 'embed_notion', category: 'Embeds', label: 'Notion', description: 'Embed a published Notion page' },
  { key: 'embed_ted', category: 'Embeds', label: 'TED', description: 'Embed a TED talk' },
  { key: 'embed_jsfiddle', category: 'Embeds', label: 'JSFiddle', description: 'Embed a JSFiddle playground' },
  { key: 'embed_stackblitz', category: 'Embeds', label: 'StackBlitz', description: 'Embed a StackBlitz project' },
  { key: 'embed_codesandbox', category: 'Embeds', label: 'CodeSandbox', description: 'Embed a CodeSandbox workspace' },
  { key: 'embed_gmaps', category: 'Embeds', label: 'Google Maps', description: 'Embed a Google Maps location' },
  { key: 'embed_nocodb_view', category: 'Embeds', label: 'RoyTable View', description: 'Embed a live local RoyTable shared view' },
];

export type DocFontFamily = 'default' | 'serif' | 'mono';

export interface DocumentDto {
  id: string;
  base_id: string;
  folder_id: string | null;
  title: string;
  slug: string;
  icon: string | null;
  cover_url: string | null;
  font: DocFontFamily;
  full_width: boolean;
  content_json: Record<string, any>;
  content_html: string | null;
  share_slug: string | null;
  is_public: boolean;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface DocumentRevisionDto {
  id: string;
  doc_id: string;
  version_number: number;
  title: string;
  content_json: Record<string, any>;
  content_html: string | null;
  actor_id: string | null;
  actor_name?: string | null;
  created_at: string;
}

export interface DocumentCommentDto {
  id: string;
  doc_id: string;
  parent_comment_id: string | null;
  is_inline: boolean;
  inline_quote: string | null;
  inline_anchor_json: Record<string, any> | null;
  content_text: string;
  content_json: Record<string, any>;
  is_resolved: boolean;
  created_by: string | null;
  author_name?: string | null;
  created_at: string;
  updated_at: string;
}

export interface DocumentDiffLine {
  type: 'same' | 'added' | 'removed';
  text: string;
}

// ============================================================================
// M6.2 — DASHBOARD BUILDER (9 WIDGET TYPES, GRID LAYOUT, LIVE ECHARTS DATA)
// ============================================================================

export type DashboardWidgetType =
  | 'text'
  | 'number'
  | 'bar'
  | 'line'
  | 'pie'
  | 'donut'
  | 'scatter'
  | 'funnel'
  | 'pivot'
  | 'iframe';

export interface DashboardWidgetCatalogItem {
  type: DashboardWidgetType;
  label: string;
  defaultW: number;
  defaultH: number;
}

export const DASHBOARD_WIDGET_TYPES: readonly DashboardWidgetCatalogItem[] = [
  { type: 'text', label: 'Text', defaultW: 4, defaultH: 3 },
  { type: 'number', label: 'Number / KPI', defaultW: 3, defaultH: 3 },
  { type: 'bar', label: 'Bar Chart', defaultW: 6, defaultH: 5 },
  { type: 'line', label: 'Line Chart', defaultW: 6, defaultH: 5 },
  { type: 'pie', label: 'Pie Chart', defaultW: 4, defaultH: 5 },
  { type: 'donut', label: 'Donut Chart', defaultW: 4, defaultH: 5 },
  { type: 'scatter', label: 'Scatter Plot', defaultW: 6, defaultH: 5 },
  { type: 'funnel', label: 'Funnel Chart', defaultW: 4, defaultH: 5 },
  { type: 'pivot', label: 'Pivot Table', defaultW: 6, defaultH: 5 },
  { type: 'iframe', label: 'iFrame', defaultW: 6, defaultH: 5 },
];

export interface DashboardGridPos {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface DashboardWidgetDto {
  id: string;
  dashboard_id: string;
  type: DashboardWidgetType;
  title: string;
  description: string | null;
  grid_pos_json: DashboardGridPos;
  data_config_json: Record<string, any>;
  appearance_json: Record<string, any>;
  created_at?: string;
  updated_at?: string;
}

export interface DashboardDto {
  id: string;
  base_id: string;
  folder_id: string | null;
  title: string;
  slug: string;
  layout_json: Record<string, any>;
  share_slug: string | null;
  is_public: boolean;
  widgets?: DashboardWidgetDto[];
  created_at?: string;
  updated_at?: string;
}

export interface DashboardWidgetQueryResult {
  widgetId: string;
  type: DashboardWidgetType;
  totalRecords: number;
  kpiValue?: number | null;
  categories?: string[];
  series?: Array<{
    name: string;
    data: Array<number | [number, number] | { name: string; value: number }>;
    yAxisIndex?: number;
  }>;
  pieData?: Array<{ name: string; value: number }>;
}

// ============================================================================
// M6.3 — CLASSIC APPS (INTERFACES): 332 ICONS, 10 COLORS, 4 STYLES, 11 LAYOUTS
// ============================================================================

export type ClassicAppStyle = 'bold' | 'quiet' | 'wash' | 'ink';

export type ClassicAppPageLayout =
  | 'grid'
  | 'list'
  | 'gallery'
  | 'kanban'
  | 'calendar'
  | 'timeline'
  | 'record_review'
  | 'form'
  | 'dashboard'
  | 'overview'
  | 'record_detail';

export interface ClassicAppLayoutItem {
  key: ClassicAppPageLayout;
  label: string;
  description: string;
}

export const CLASSIC_APP_LAYOUTS: readonly ClassicAppLayoutItem[] = [
  { key: 'grid', label: 'Grid', description: 'Spreadsheet-style editable data grid' },
  { key: 'list', label: 'List', description: 'Compact hierarchical list of records' },
  { key: 'gallery', label: 'Gallery', description: 'Visual card gallery with covers' },
  { key: 'kanban', label: 'Kanban', description: 'Drag-and-drop status board' },
  { key: 'calendar', label: 'Calendar', description: 'Schedule and date-based calendar' },
  { key: 'timeline', label: 'Timeline', description: 'Resource timeline and schedule bars' },
  { key: 'record_review', label: 'Record Review', description: 'Master-detail split record reviewer' },
  { key: 'form', label: 'Form', description: 'Guided record submission form' },
  { key: 'dashboard', label: 'Dashboard', description: 'KPI cards and live ECharts analytics' },
  { key: 'overview', label: 'Overview', description: 'Executive landing summary with links & metrics' },
  { key: 'record_detail', label: 'Record Detail', description: 'Full-page customizable record detail layout' },
];

export const CLASSIC_APP_COLORS: readonly string[] = [
  '#3366FF',
  '#7C3AED',
  '#EC4899',
  '#EF4444',
  '#F97316',
  '#EAB308',
  '#10B981',
  '#06B6D4',
  '#0EA5E9',
  '#475569',
];

export const CLASSIC_APP_STYLES: readonly ClassicAppStyle[] = ['bold', 'quiet', 'wash', 'ink'];

const BASE_ICON_NAMES = [
  'activity', 'airplay', 'alarm-clock', 'album', 'alert-circle', 'alert-triangle', 'align-center', 'align-left',
  'anchor', 'aperture', 'archive', 'arrow-down', 'arrow-left', 'arrow-right', 'arrow-up', 'at-sign',
  'award', 'backpack', 'badge', 'banknote', 'bar-chart', 'bar-chart-2', 'battery', 'beaker',
  'bell', 'bike', 'binary', 'binoculars', 'bluetooth', 'bolt', 'book', 'book-open',
  'bookmark', 'box', 'boxes', 'briefcase', 'brush', 'bug', 'building', 'building-2',
  'bus', 'cake', 'calculator', 'calendar', 'camera', 'car', 'cast', 'check',
  'check-circle', 'check-square', 'chef-hat', 'chrome', 'circle', 'clipboard', 'clipboard-check', 'clipboard-list',
  'clock', 'cloud', 'cloud-drizzle', 'cloud-lightning', 'cloud-rain', 'code', 'code-2', 'coffee',
  'coins', 'columns', 'command', 'compass', 'contact', 'copy', 'cpu', 'credit-card',
  'crop', 'crosshair', 'crown', 'cup-soda', 'database', 'diamond', 'dice-5', 'disc',
  'dollar-sign', 'download', 'droplet', 'dumbbell', 'ear', 'edit', 'edit-3', 'euro',
  'eye', 'factory', 'fan', 'feather', 'figma', 'file', 'file-code', 'file-json',
  'file-spreadsheet', 'file-text', 'film', 'filter', 'fingerprint', 'flame', 'flashlight', 'flask-conical',
  'flower', 'folder', 'folder-kanban', 'folder-open', 'footprints', 'forklift', 'frame', 'gamepad',
  'gauge', 'gavel', 'gem', 'gift', 'git-branch', 'git-commit', 'git-merge', 'git-pull-request',
  'github', 'glasses', 'globe', 'graduation-cap', 'grid', 'grip', 'hammer', 'hand',
  'hard-drive', 'hash', 'headphones', 'heart', 'help-circle', 'hexagon', 'highlighter', 'history',
  'home', 'hospital', 'hotel', 'hourglass', 'ice-cream', 'image', 'inbox', 'infinity',
  'info', 'kanban', 'key', 'keyboard', 'lamp', 'landmark', 'languages', 'laptop',
  'layers', 'layout', 'layout-dashboard', 'layout-grid', 'layout-list', 'leaf', 'library', 'life-buoy',
  'lightbulb', 'line-chart', 'link', 'link-2', 'list', 'list-checks', 'list-ordered', 'list-tree',
  'loader', 'lock', 'log-in', 'log-out', 'luggage', 'magnet', 'mail', 'mail-open',
  'map', 'map-pin', 'maximize', 'medal', 'megaphone', 'menu', 'message-circle', 'message-square',
  'mic', 'microscope', 'milestone', 'minimize', 'monitor', 'moon', 'mountain', 'mouse-pointer',
  'music', 'navigation', 'network', 'newspaper', 'notebook', 'package', 'package-check', 'palette',
  'paperclip', 'parking-circle', 'pause', 'pen-tool', 'pencil', 'percent', 'phone', 'phone-call',
  'pie-chart', 'piggy-bank', 'pin', 'pizza', 'plane', 'play', 'plug', 'plus',
  'plus-circle', 'pocket', 'podcast', 'pointer', 'pound-sterling', 'power', 'presentation', 'printer',
  'puzzle', 'qr-code', 'quote', 'radar', 'radio', 'receipt', 'recycle', 'refresh-cw',
  'repeat', 'reply', 'rewind', 'rocket', 'rotate-cw', 'route', 'router', 'rss',
  'ruler', 'save', 'scale', 'scan', 'scissors', 'screen-share', 'scroll', 'search',
  'send', 'server', 'settings', 'share', 'share-2', 'sheet', 'shield', 'shield-check',
  'ship', 'shirt', 'shopping-bag', 'shopping-cart', 'shovel', 'shuffle', 'sidebar', 'sigma',
  'signal', 'siren', 'sliders', 'smartphone', 'smile', 'snowflake', 'sofa', 'sparkles',
  'speaker', 'sprout', 'square', 'stamp', 'star', 'stethoscope', 'sticker', 'store',
  'sun', 'sunrise', 'sunset', 'swatch-book', 'syringe', 'table', 'tablet', 'tag',
  'tags', 'target', 'tent', 'terminal', 'test-tube', 'text', 'thermometer', 'thumbs-up',
  'ticket', 'timer', 'toggle-left', 'toggle-right', 'tornado', 'tractor', 'train', 'trash',
  'trash-2', 'tree-pine', 'trees', 'trending-down', 'trending-up', 'triangle', 'trophy', 'truck',
  'tv', 'umbrella', 'underline', 'undo', 'unlink', 'unlock', 'upload', 'user',
  'user-check', 'user-cog', 'user-plus', 'users', 'utensils', 'vault', 'vegan', 'verified',
  'video', 'view', 'voicemail', 'volume-2', 'vote', 'wallet', 'wand', 'warehouse',
  'watch', 'waves', 'webcam', 'webhook', 'wheat', 'wifi', 'wind', 'wine',
  'workflow', 'wrench', 'zap', 'zoom-in',
] as const;

// Exactly 332 searchable icons matching RoyTable Interface wizard
export const CLASSIC_APP_ICONS: readonly string[] = BASE_ICON_NAMES.slice(0, 332);

export interface ClassicAppPageDto {
  id: string;
  app_id: string;
  parent_page_id: string | null;
  title: string;
  layout: ClassicAppPageLayout;
  source_table_id: string | null;
  config_json: Record<string, any>;
  is_hidden: boolean;
  order_index: number;
  created_at?: string;
  updated_at?: string;
}

export interface ClassicAppCollaboratorDto {
  id: string;
  app_id: string;
  user_id: string;
  email?: string;
  display_name?: string;
  role: 'owner' | 'creator' | 'editor' | 'commenter' | 'viewer';
  app_only: boolean;
  allowed_page_ids_json: string[];
  created_at?: string;
}

export interface ClassicAppBrokenRef {
  pageId: string;
  pageTitle: string;
  refType: 'table' | 'field' | 'view';
  refId: string;
  message: string;
}

export interface ClassicAppDto {
  id: string;
  workspace_id: string;
  base_id: string;
  title: string;
  slug: string;
  icon: string;
  color: string;
  style: ClassicAppStyle;
  draft_state_json: Record<string, any>;
  published_state_json: Record<string, any> | null;
  published_at: string | null;
  version: number;
  pages?: ClassicAppPageDto[];
  collaborators?: ClassicAppCollaboratorDto[];
  created_at?: string;
  updated_at?: string;
}

// ============================================================================
// M6.4 — EXTENSIONS FRAMEWORK & 7 BUILT-IN EXTENSIONS
// ============================================================================

export type BuiltinExtensionKey =
  | 'csv-upsert'
  | 'bulk-update'
  | 'url-preview'
  | 'org-chart'
  | 'page-designer';

export interface BuiltinExtensionCatalogItem {
  key: BuiltinExtensionKey;
  title: string;
  description: string;
  category: string;
  badge?: string;
}

export const BUILTIN_EXTENSIONS: readonly BuiltinExtensionCatalogItem[] = [
  {
    key: 'csv-upsert',
    title: 'Upload data from CSV (Upsert)',
    description: 'Import CSV rows into a table, matching by a unique key column to update existing records or insert new ones.',
    category: 'Data',
  },
  {
    key: 'bulk-update',
    title: 'Bulk Update',
    description: 'Apply batch field updates across matching records with preview count and conditional filters.',
    category: 'Productivity',
  },
  {
    key: 'url-preview',
    title: 'URL Preview',
    description: 'Live split-pane preview of record URL fields, websites, or embedded documents.',
    category: 'Visualization',
  },
  {
    key: 'org-chart',
    title: 'Org Chart',
    description: 'Render interactive hierarchical organization trees from self-linked manager/parent fields.',
    category: 'Visualization',
    badge: 'Beta',
  },
  {
    key: 'page-designer',
    title: 'Page Designer',
    description: 'Design printable invoice, badge, and report templates bound to live table records with PDF export.',
    category: 'Design',
    badge: 'Beta',
  },
];

export interface InstalledExtensionDto {
  id: string;
  base_id: string;
  extension_key: BuiltinExtensionKey | string;
  title: string;
  config_json: Record<string, any>;
  is_installed: boolean;
  created_at?: string;
  updated_at?: string;
}
