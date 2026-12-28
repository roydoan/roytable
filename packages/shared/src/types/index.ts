export enum UITypes {
  ID = 'ID',
  SingleLineText = 'SingleLineText',
  LongText = 'LongText',
  Attachment = 'Attachment',
  Checkbox = 'Checkbox',
  MultiSelect = 'MultiSelect',
  SingleSelect = 'SingleSelect',
  User = 'User',
  Date = 'Date',
  Year = 'Year',
  Time = 'Time',
  PhoneNumber = 'PhoneNumber',
  Email = 'Email',
  URL = 'URL',
  Number = 'Number',
  Decimal = 'Decimal',
  Currency = 'Currency',
  Percent = 'Percent',
  Duration = 'Duration',
  Rating = 'Rating',
  Formula = 'Formula',
  Rollup = 'Rollup',
  Count = 'Count',
  Lookup = 'Lookup',
  DateTime = 'DateTime',
  CreatedTime = 'CreatedTime',
  LastModifiedTime = 'LastModifiedTime',
  AutoNumber = 'AutoNumber',
  Barcode = 'Barcode',
  Button = 'Button',
  LinkToAnotherRecord = 'LinkToAnotherRecord',
  QrCode = 'QrCode',
  GeoData = 'GeoData',
  Geometry = 'Geometry',
  JSON = 'JSON',
  CreatedBy = 'CreatedBy',
  LastModifiedBy = 'LastModifiedBy',
  UUID = 'UUID',
  Colour = 'Colour',
}

export type ThemeMode = 'system' | 'light' | 'dark';
export type LocaleCode = 'en' | 'vi';
export type WorkspaceRole = 'owner' | 'creator' | 'editor' | 'commenter' | 'viewer';
export type SidebarEntityType = 'folder' | 'table' | 'document' | 'dashboard' | 'sync';

export interface UserProfile {
  id: string;
  email: string;
  display_name: string;
  avatar_url: string | null;
  locale: LocaleCode;
  theme: ThemeMode;
  totp_enabled: boolean;
  is_super_admin: boolean;
  created_at: string;
  updated_at: string;
}

export interface WorkspaceDto {
  id: string;
  title: string;
  slug: string;
  logo_url: string | null;
  settings_json: Record<string, any>;
  created_by: string;
  created_at: string;
  updated_at?: string;
  is_starred?: boolean;
  role?: WorkspaceRole;
  bases_count?: number;
  members_count?: number;
}

export interface WorkspaceMemberDto {
  id: string;
  workspace_id: string;
  user_id: string;
  role: WorkspaceRole;
  joined_at: string;
  email?: string;
  display_name?: string;
  avatar_url?: string | null;
}

export interface BaseDataDisplayConfig {
  showM2M: boolean;
  showNullInCells: boolean;
  showNullInFilter: boolean;
}

export interface BaseDto {
  id: string;
  workspace_id: string;
  title: string;
  slug: string;
  icon: string | null;
  color: string | null;
  is_private: boolean;
  is_starred?: boolean;
  last_opened_at?: string | null;
  workspace_title?: string;
  data_display_json: BaseDataDisplayConfig;
  variables_json: Record<string, string>;
  deleted_at: string | null;
  created_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface SidebarSectionDto {
  id: string;
  base_id: string;
  parent_folder_id: string | null;
  entity_type: SidebarEntityType;
  entity_id: string | null;
  title: string;
  order_index: number;
  created_at?: string;
  updated_at?: string;
}

export interface ApiTokenDto {
  id: string;
  workspace_id: string;
  base_id: string | null;
  user_id: string;
  name: string;
  token_prefix: string;
  scopes_json: Record<string, any>;
  expires_at: string | null;
  last_used_at: string | null;
  created_at: string;
  token?: string;
}

export interface RpcBatchOp {
  operation: string;
  params?: Record<string, any>;
  body?: Record<string, any>;
}

export interface RpcBatchResultItem {
  operation: string;
  ok: boolean;
  data?: any;
  error?: string;
}

export interface HealthResponse {
  status: 'ok' | 'degraded';
  service: string;
  version: string;
  uptime: number;
  database: 'connected' | 'disconnected';
  timestamp: string;
}

export type ProjectSettingsSlug =
  | 'members'
  | 'permissions'
  | 'data-sources'
  | 'syncs'
  | 'api-tokens'
  | 'mcp'
  | 'integrations'
  | 'record-trash'
  | 'snapshots'
  | 'skills'
  | 'personal-agents'
  | 'variables'
  | 'base-type'
  | 'data-display';

export const PROJECT_SETTINGS_TABS: ReadonlyArray<{
  slug: ProjectSettingsSlug;
  group: 'access' | 'data' | 'developer' | 'admin' | 'ai' | 'general';
  i18nKey: string;
}> = [
  { slug: 'members', group: 'access', i18nKey: 'settings.tabs.members' },
  { slug: 'permissions', group: 'access', i18nKey: 'settings.tabs.permissions' },
  { slug: 'data-sources', group: 'data', i18nKey: 'settings.tabs.dataSources' },
  { slug: 'api-tokens', group: 'developer', i18nKey: 'settings.tabs.apiTokens' },
  { slug: 'record-trash', group: 'admin', i18nKey: 'settings.tabs.trashRetention' },
  { slug: 'snapshots', group: 'admin', i18nKey: 'settings.tabs.snapshots' },
  { slug: 'skills', group: 'ai', i18nKey: 'settings.tabs.aiSkills' },
  { slug: 'variables', group: 'general', i18nKey: 'settings.tabs.variables' },
  { slug: 'base-type', group: 'general', i18nKey: 'settings.tabs.projectType' },
];
