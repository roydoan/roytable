import type { FieldDto, RecordDto } from './phase1';

// ============================================================================
// M3.1 — TIMELINE VIEW & RESOURCE ALLOCATION / UTILIZATION
// ============================================================================

export type TimelineScale = 'day' | 'week' | 'month' | 'quarter';

export interface TimelineTimeOffConfig {
  tableId: string;
  resourceField: string;
  startDateField: string;
  endDateField: string;
  hoursField?: string;
}

export interface TimelineMetaConfig {
  startDateFieldId?: string;
  endDateFieldId?: string;
  resourceFieldId?: string;
  groupFieldId?: string;
  effortFieldId?: string;
  scale?: TimelineScale;
  workingDays?: number[]; // 0=Sun..6=Sat, default [1,2,3,4,5]
  hoursPerDay?: number; // default 8
  splitSharedTasks?: boolean; // default true
  timeOff?: TimelineTimeOffConfig | null;
}

export interface ResourcePeriodBucket {
  key: string; // e.g. '2026-12-21' or '2026-W51' or '2026-12'
  label: string;
  startDate: string;
  endDate: string;
  workingDays: number;
  baseCapacityHours: number;
  timeOffHours: number;
  availableCapacityHours: number;
  allocatedHours: number;
  utilizationPct: number;
  overloaded: boolean;
}

export interface ResourceUtilizationSummary {
  resource: string;
  taskCount: number;
  totalAllocatedHours: number;
  totalBaseCapacityHours: number;
  totalTimeOffHours: number;
  totalAvailableCapacityHours: number;
  utilizationPct: number;
  overloaded: boolean;
  buckets: ResourcePeriodBucket[];
}

export interface TimelineUtilizationResult {
  rangeStart: string;
  rangeEnd: string;
  granularity: 'day' | 'week' | 'month';
  workingDays: number[];
  hoursPerDay: number;
  splitSharedTasks: boolean;
  resources: ResourceUtilizationSummary[];
}

// ============================================================================
// M3.2 — GANTT VIEW & DATE DEPENDENCIES AUTO-CASCADE
// ============================================================================

export type DependencyLinkType = 'FS' | 'SS' | 'FF' | 'SF';

export interface DateDependencyConfigDto {
  id?: string;
  table_id: string;
  start_date_field_id: string | null;
  end_date_field_id: string | null;
  duration_field_id: string | null;
  predecessor_field_id: string | null;
  milestone_field_id: string | null;
  dependency_type: DependencyLinkType;
  skip_weekends: boolean;
  holiday_dates?: string[];
  is_enabled: boolean;
  updated_at?: string;
}

export interface TaskDependencyDto {
  id: string;
  table_id: string;
  predecessor_row_id: string;
  successor_row_id: string;
  type: DependencyLinkType;
  lag_days: number;
  created_at?: string;
}

export interface GanttCascadeShift {
  rowId: string;
  oldStart: string;
  oldEnd: string;
  newStart: string;
  newEnd: string;
  durationDays: number;
}

export interface GanttRescheduleResponse {
  primaryRecord: RecordDto;
  cascadedRecords: RecordDto[];
  shifts: GanttCascadeShift[];
  cascadedCount: number;
}

// ============================================================================
// M3.4 — FORM VIEW (STANDARD + SURVEY, VALIDATION, CONDITIONALS, SCHEDULE)
// ============================================================================

export type DateFilterMode =
  | 'exact_date'
  | 'today'
  | 'tomorrow'
  | 'yesterday'
  | 'one_week_ago'
  | 'one_week_from_now'
  | 'one_month_ago'
  | 'one_month_from_now'
  | 'days_ago'
  | 'days_from_now';

export interface DateConditionValue {
  mode: DateFilterMode;
  date?: string | null;
  days?: number | string | null;
}

export type FormMode = 'standard' | 'survey';
export type FormConditionOp =
  | 'eq'
  | 'neq'
  | 'contains'
  | 'notContains'
  | 'like'
  | 'notLike'
  | 'anyOf'
  | 'notAnyOf'
  | 'gt'
  | 'lt'
  | 'gte'
  | 'lte'
  | 'isBefore'
  | 'isAfter'
  | 'isOnOrBefore'
  | 'isOnOrAfter'
  | 'isChecked'
  | 'isUnchecked'
  | 'isBlank'
  | 'isNotBlank';

export interface FormConditionRule {
  fieldId: string;
  fieldTitle?: string;
  op: FormConditionOp;
  value?: any;
}

export interface FormFieldValidation {
  minLength?: number;
  maxLength?: number;
  min?: number;
  max?: number;
  pattern?: string;
  customError?: string;
}

export interface FormFieldMeta {
  label?: string;
  helpText?: string;
  placeholder?: string;
  required?: boolean;
  colSpan?: 1 | 2;
  validation?: FormFieldValidation;
  conditions?: {
    logicalOp: 'and' | 'or';
    rules: FormConditionRule[];
  };
}

export interface FormScheduleConfig {
  enabled: boolean;
  openAt?: string | null;
  closeAt?: string | null;
  closedMessage?: string;
}

export interface FormEmailHookConfig {
  enabled: boolean;
  toEmail?: string;
  subjectTemplate?: string;
  includeFields?: boolean;
}

export interface FormViewMeta {
  mode?: FormMode;
  columns?: 1 | 2;
  heading?: string;
  subheading?: string;
  logoUrl?: string;
  bannerUrl?: string;
  bannerColor?: string;
  submitLabel?: string;
  successMessage?: string;
  redirectUrl?: string;
  redirectDelaySeconds?: number;
  allowAnotherResponse?: boolean;
  schedule?: FormScheduleConfig;
  emailHook?: FormEmailHookConfig;
}

export interface FormValidationResult {
  valid: boolean;
  visibleFieldIds: string[];
  fieldErrors: Record<string, string>;
}

// ============================================================================
// M3.5 — PUBLIC SHARING & VIEW GOVERNANCE
// ============================================================================

export interface ViewColorConditionClause {
  fieldId: string;
  op:
    | 'eq'
    | 'neq'
    | 'contains'
    | 'notContains'
    | 'like'
    | 'notLike'
    | 'anyOf'
    | 'notAnyOf'
    | 'gt'
    | 'lt'
    | 'gte'
    | 'lte'
    | 'isBefore'
    | 'isAfter'
    | 'isOnOrBefore'
    | 'isOnOrAfter'
    | 'isChecked'
    | 'isUnchecked'
    | 'isBlank'
    | 'isNotBlank';
  value?: any;
}

export interface ViewColorConditionRule {
  id: string;
  color: string;
  conjunction?: 'and' | 'or';
  conditions: ViewColorConditionClause[];
}

export interface ViewColorConfig {
  mode: 'none' | 'selectField' | 'conditions';
  selectFieldId?: string | null;
  rules?: ViewColorConditionRule[];
  defaultColor?: string | null;
}

export interface ViewFolderDto {
  id: string;
  table_id: string;
  title: string;
  order_index: number;
  is_collapsed?: boolean;
  created_at?: string;
}

export interface SharedViewDto {
  id: string;
  view_id: string;
  custom_slug: string | null;
  uuid: string;
  has_password: boolean;
  allow_export: boolean;
  is_active: boolean;
  meta_json: Record<string, any>;
  created_at?: string;
  updated_at?: string;
}

export interface SharedBaseDto {
  id: string;
  base_id: string;
  custom_slug: string | null;
  uuid: string;
  has_password: boolean;
  is_active: boolean;
  meta_json: Record<string, any>;
  created_at?: string;
  updated_at?: string;
}

export interface BookmarkDto {
  id: string;
  user_id: string;
  workspace_id: string | null;
  base_id: string;
  entity_type: 'table' | 'view' | 'base';
  entity_id: string;
  title: string;
  order_index: number;
  created_at?: string;
}

export interface RecordTemplateDto {
  id: string;
  table_id: string;
  title: string;
  description: string | null;
  values_json: Record<string, any>;
  created_by: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface PublicViewPayload {
  share: SharedViewDto;
  view: {
    id: string;
    table_id: string;
    title: string;
    type: string;
    row_height: string;
    meta_json: Record<string, any>;
  };
  table: {
    id: string;
    base_id: string;
    title: string;
  };
  fields: FieldDto[];
  viewFields: any[];
}
