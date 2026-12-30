import type { UITypes } from './index';

export type RelationType = 'oo' | 'hm' | 'bt' | 'mm';

export type RollupAggregate =
  | 'count'
  | 'countAll'
  | 'min'
  | 'max'
  | 'avg'
  | 'sum'
  | 'countDistinct'
  | 'sumDistinct'
  | 'avgDistinct'
  | 'formula';

export const ROLLUP_AGGREGATES: readonly RollupAggregate[] = [
  'count',
  'countAll',
  'min',
  'max',
  'avg',
  'sum',
  'countDistinct',
  'sumDistinct',
  'avgDistinct',
  'formula',
];

export interface ConditionFilterRule {
  field: string;
  op:
    | 'eq'
    | 'neq'
    | 'gt'
    | 'gte'
    | 'lt'
    | 'lte'
    | 'like'
    | 'notLike'
    | 'isBlank'
    | 'isNotBlank'
    | 'in'
    | 'notIn';
  value?: any;
}

export interface SelectOptionItem {
  id: string;
  title: string;
  color: string;
  textColor?: string;
}

export interface AttachmentMeta {
  id: string;
  title: string;
  mimetype: string;
  size: number;
  url: string;
  thumbnailUrl?: string | null;
  path: string;
}

export interface TableDto {
  id: string;
  base_id: string;
  source_id: string | null;
  table_name: string;
  title: string;
  description: string | null;
  display_field_id: string | null;
  is_m2m_junction: boolean;
  search_indexed: boolean;
  order_index: number;
  created_at: string;
  updated_at: string;
  fields?: FieldDto[];
  views?: ViewDto[];
  viewFolders?: Array<{ id: string; table_id: string; title: string; order_index: number; is_collapsed?: boolean }>;
}

export interface FieldDto {
  id: string;
  table_id: string;
  column_name: string;
  title: string;
  description: string | null;
  uidt: UITypes;
  dt: string;
  is_pk: boolean;
  is_display_value: boolean;
  is_unique: boolean;
  is_computed: boolean;
  is_system: boolean;
  default_value_json: any;
  options_json: Record<string, any>;
  order_index: number;
  created_at?: string;
  updated_at?: string;
}

export interface RelationDto {
  id: string;
  source_table_id: string;
  source_field_id: string;
  target_table_id: string;
  target_field_id: string | null;
  relation_type: RelationType;
  junction_table_name: string | null;
  fk_column_name: string | null;
  on_delete: string;
  limit_view_id: string | null;
  limit_filter_json: any;
  created_at?: string;
}

export interface ViewDto {
  id: string;
  table_id: string;
  folder_id: string | null;
  title: string;
  slug: string;
  type: 'grid' | 'kanban' | 'gallery' | 'form' | 'calendar' | 'map' | 'timeline' | 'gantt' | 'list';
  lock_type: 'collaborative' | 'locked' | 'personal';
  owner_user_id: string | null;
  row_height: 'short' | 'medium' | 'tall' | 'extra';
  expanded_record_mode: 'fields' | 'files' | 'discussion';
  meta_json: Record<string, any>;
  order_index: number;
}

export interface ErdNodeDto {
  id: string;
  title: string;
  table_name: string;
  fields: Array<{
    id: string;
    title: string;
    column_name: string;
    uidt: UITypes;
    is_pk: boolean;
    is_display_value: boolean;
    is_unique: boolean;
  }>;
}

export interface ErdEdgeDto {
  id: string;
  source_table_id: string;
  source_field_id: string;
  target_table_id: string;
  target_field_id: string | null;
  relation_type: RelationType;
  fk_column_name: string | null;
  junction_table_name: string | null;
}

export interface ErdGraphDto {
  base_id: string;
  nodes: ErdNodeDto[];
  edges: ErdEdgeDto[];
}

export interface RecordDto {
  id: number | string;
  nc_order?: number;
  created_at?: string;
  updated_at?: string;
  created_by?: string | null;
  updated_by?: string | null;
  [fieldTitleOrColumn: string]: any;
}

export interface PaginatedRecordsResponse {
  records: RecordDto[];
  pageInfo: {
    totalRows: number;
    page: number;
    pageSize: number;
    isFirstPage: boolean;
    isLastPage: boolean;
  };
}
