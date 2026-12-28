import type { WorkspaceRole } from './index';

// ============================================================================
// M4.1 — GRANULAR ACL ENGINE & PRIVATE PROJECTS
// ============================================================================

export type PermissionSubjectType = 'role' | 'user' | 'team';
export type PermissionResourceType = 'table' | 'field' | 'view' | 'dashboard' | 'document' | 'app_page';

export interface BaseMemberDto {
  id: string;
  base_id: string;
  user_id: string | null;
  team_id: string | null;
  role: WorkspaceRole;
  created_at: string;
  email?: string | null;
  display_name?: string | null;
  team_name?: string | null;
}

export interface PermissionRuleDto {
  id: string;
  base_id: string;
  subject_type: PermissionSubjectType;
  subject_id: string;
  resource_type: PermissionResourceType;
  resource_id: string;
  can_view: boolean;
  can_create: boolean;
  can_edit: boolean;
  can_delete: boolean;
  can_export: boolean;
  updated_at?: string;
}

export interface EffectiveResourcePermissions {
  can_view: boolean;
  can_create: boolean;
  can_edit: boolean;
  can_delete: boolean;
  can_export: boolean;
}

// ============================================================================
// M4.2 — ROW-LEVEL SECURITY (RLS) QUERY INJECTOR
// ============================================================================

export type RlsAction = 'read' | 'update' | 'delete';
export type RlsOp =
  | 'eq'
  | 'neq'
  | 'in'
  | 'notIn'
  | 'like'
  | 'notLike'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'isBlank'
  | 'isNotBlank';

export interface RlsConditionRule {
  field: string; // field id, title, or column_name
  op: RlsOp;
  value?: any; // supports '$currentUser' and '$currentUserTeams'
}

export interface RlsFilterTree {
  logicalOp: 'and' | 'or';
  rules: RlsConditionRule[];
  groups?: RlsFilterTree[];
}

export interface RlsPolicyDto {
  id: string;
  table_id: string;
  name: string;
  subject_type: PermissionSubjectType;
  subject_id: string;
  action: RlsAction;
  filter_tree_json: RlsFilterTree;
  is_enabled: boolean;
  created_at?: string;
  updated_at?: string;
}

// ============================================================================
// M4.3 — TEAMS HIERARCHY, SCOPED TOKENS, AUDIT LOGS, SNAPSHOTS, TRASH, ADMIN
// ============================================================================

export interface TeamMemberDto {
  id: string;
  team_id: string;
  user_id: string;
  role: string;
  joined_at: string;
  email?: string;
  display_name?: string;
}

export interface TeamDto {
  id: string;
  workspace_id: string;
  parent_team_id: string | null;
  name: string;
  description: string | null;
  default_role: WorkspaceRole;
  created_at: string;
  updated_at?: string;
  members?: TeamMemberDto[];
  member_count?: number;
  children?: TeamDto[];
}

export type ApiTokenScopeAction =
  | 'read'
  | 'create'
  | 'update'
  | 'delete'
  | 'schema'
  | 'export'
  | 'admin';

export interface ApiTokenScopes {
  all?: boolean;
  baseIds?: string[];
  tableIds?: string[];
  actions?: ApiTokenScopeAction[];
}

export type AuditCategory =
  | 'auth'
  | 'acl'
  | 'rls'
  | 'team'
  | 'schema'
  | 'record'
  | 'share'
  | 'token'
  | 'snapshot'
  | 'trash'
  | 'datasource'
  | 'admin';

export interface AuditLogDto {
  id: string;
  workspace_id: string | null;
  base_id: string | null;
  actor_id: string | null;
  actor_email: string | null;
  category: AuditCategory;
  action: string;
  resource_type: string | null;
  resource_id: string | null;
  metadata_json: Record<string, any>;
  ip_address: string | null;
  created_at: string;
}

export interface SnapshotDto {
  id: string;
  base_id: string;
  title: string;
  description: string | null;
  storage_key: string | null;
  size_bytes: number;
  table_count?: number;
  record_count?: number;
  created_by: string | null;
  created_at: string;
}

export interface TrashItemDto {
  id: string;
  base_id: string;
  entity_type: 'table' | 'view' | 'record' | 'document' | 'workflow';
  entity_id: string;
  table_id: string | null;
  title: string;
  payload_json: Record<string, any>;
  deleted_by: string | null;
  deleted_at: string;
  expires_at: string | null;
}

export interface SuperAdminOverviewDto {
  edition: 'local-enterprise-unlocked';
  limits: {
    seats: 'unlimited';
    records: 'unlimited';
    storage: 'unlimited';
    externalDataSources: 'unlimited';
    paywalls: false;
  };
  counts: {
    users: number;
    workspaces: number;
    bases: number;
    tables: number;
    externalDataSources: number;
    auditLogs: number;
    snapshots: number;
  };
}

// ============================================================================
// M4.4 — EXTERNAL DATABASE CONNECTOR
// ============================================================================

export type ExternalDbType = 'pg' | 'mysql' | 'sqlite' | 'mssql';
export type ExternalSslMode = 'disable' | 'require' | 'verify-ca' | 'verify-full';

export interface ExternalDbConnectionInput {
  alias: string;
  type: ExternalDbType;
  host?: string;
  port?: number;
  database?: string;
  schema?: string;
  user?: string;
  password?: string;
  filename?: string; // for sqlite
  sslMode?: ExternalSslMode;
}

export interface DataSourceDto {
  id: string;
  base_id: string;
  alias: string;
  type: ExternalDbType;
  is_internal: boolean;
  status: string;
  last_synced_at: string | null;
  created_at: string;
  updated_at?: string;
  connection_summary?: {
    host?: string;
    port?: number;
    database?: string;
    schema?: string;
    user?: string;
    filename?: string;
    sslMode?: ExternalSslMode;
  };
}

export interface ExternalSchemaSyncResult {
  sourceId: string;
  tablesDiscovered: number;
  tablesAdded: number;
  tablesUpdated: number;
  fieldsAdded: number;
  fieldsPreserved: number;
  linksPreserved: number;
  syncedAt: string;
}
