export type FilterComparisonOp =
  | 'eq'
  | 'neq'
  | 'eq_ci'
  | 'neq_ci'
  | 'like'
  | 'notLike'
  | 'gt'
  | 'lt'
  | 'gte'
  | 'lte'
  | 'is'
  | 'isNot'
  | 'anyOf'
  | 'notAnyOf'
  | 'isAfter'
  | 'isBefore'
  | 'isOnOrAfter'
  | 'isOnOrBefore'
  | 'isWithin'
  | 'isBlank'
  | 'isNotBlank';

export interface ViewFilterDto {
  id: string;
  view_id: string;
  parent_group_id: string | null;
  logical_op: 'and' | 'or';
  is_group: boolean;
  field_id: string | null;
  comparison_op: FilterComparisonOp | null;
  value_json: any;
  is_pinned: boolean;
  is_enabled: boolean;
  order_index: number;
}

export interface ViewSortDto {
  id: string;
  view_id: string;
  field_id: string;
  direction: 'asc' | 'desc';
  order_index: number;
}

export interface ViewGroupDto {
  id: string;
  view_id: string;
  field_id: string;
  direction: 'asc' | 'desc';
  is_enabled: boolean;
  order_index: number;
}

export interface ViewColorRuleDto {
  id: string;
  view_id: string;
  scope: 'row' | 'cell';
  target_field_id: string | null;
  color_hex: string;
  condition_json: {
    field_id?: string;
    comparison_op?: FilterComparisonOp;
    value?: any;
  };
  order_index: number;
}

export interface ViewFieldDto {
  id: string;
  view_id: string;
  field_id: string;
  show: boolean;
  width: number;
  is_frozen: boolean;
  order_index: number;
  aggregation:
    | 'none'
    | 'count'
    | 'sum'
    | 'avg'
    | 'min'
    | 'max'
    | 'empty'
    | 'filled'
    | 'percent_empty'
    | 'percent_filled';
  form_meta_json: Record<string, any>;
}

export interface CommentReactionDto {
  id: string;
  comment_id: string;
  user_id: string;
  emoji: string;
}

export interface CommentDto {
  id: string;
  base_id: string;
  entity_type: 'record' | 'document';
  table_id: string | null;
  row_id: string | null;
  field_id: string | null;
  attachment_id: string | null;
  annotation_coords_json: { x: number; y: number; w?: number; h?: number } | null;
  parent_comment_id: string | null;
  content_json: Record<string, any>;
  is_resolved: boolean;
  is_pinned: boolean;
  created_by: string | null;
  author_name?: string;
  author_email?: string;
  created_at: string;
  updated_at: string;
  reactions?: CommentReactionDto[];
  replies?: CommentDto[];
}

export interface RevisionChangeItem {
  fieldId?: string;
  fieldTitle: string;
  oldValue: any;
  newValue: any;
}

export interface RecordRevisionDto {
  id: string;
  base_id: string;
  table_id: string;
  row_id: string;
  action: 'create' | 'update' | 'delete';
  changes_json: RevisionChangeItem[];
  actor_id: string | null;
  actor_name?: string;
  created_at: string;
}

export interface NotificationDto {
  id: string;
  user_id: string;
  workspace_id: string | null;
  type: string;
  payload_json: Record<string, any>;
  is_read: boolean;
  created_at: string;
}

export interface PresenceCursorPayload {
  userId: string;
  displayName: string;
  color: string;
  baseId: string;
  tableId?: string;
  viewId?: string;
  rowIndex?: number;
  colIndex?: number;
  rowId?: string | number;
  fieldId?: string;
}
