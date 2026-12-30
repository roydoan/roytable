<template>
  <div class="rt-interface-page-canvas flex-1 min-h-0 flex flex-col overflow-hidden">
    <!-- Clean Airtable-Style Page Header & Live Toolbar (hidden on Record Review, which has its own pane header) -->
    <InterfacePageToolbar
      v-if="!isRecordReviewLayout"
      :page-title="activePage.title"
      :layout="activePage.layout"
      :config="activePage.config_json || {}"
      :fields="fields"
      :records="records"
      :has-source-table="Boolean(activePage.source_table_id)"
      :read-only="readOnly"
      :search="search"
      :user-filter-value="userFilterValue"
      :quick-filter-field="quickFilterField"
      :quick-filter-value="quickFilterValue"
      :sort-field="sortField"
      :sort-dir="sortDir"
      :exporting-fmt="exportingFmt"
      @update:search="search = $event"
      @update:user-filter-value="userFilterValue = $event"
      @update:quick-filter-field="quickFilterField = $event"
      @update:quick-filter-value="quickFilterValue = $event"
      @update:sort-field="sortField = $event"
      @update:sort-dir="sortDir = $event"
      @add-record="openQuickCreate({})"
      @export="(fmt) => $emit('export', fmt)"
    />

    <!-- 1. Dashboard / Overview — Real Embedded DashboardBuilder -->
    <div
      v-if="activePage.layout === 'dashboard' || activePage.layout === 'overview'"
      class="flex-1 min-h-0 flex flex-col overflow-hidden"
    >
      <DashboardBuilder
        v-if="linkedDashboardId"
        :dashboard-id="linkedDashboardId"
        embedded
        :read-only="readOnly"
      />
      <div
        v-else
        class="flex-1 flex items-center justify-center text-[13px]"
        :style="{ color: 'var(--nc-text-muted)' }"
      >
        {{ $t('interfaces.toolbar.loadingDashboard') }}
      </div>
    </div>

    <!-- Empty Source Table Prompt for Data Layouts -->
    <div
      v-else-if="!activePage.source_table_id || fields.length === 0"
      class="flex-1 flex items-center justify-center p-8 text-[13px] text-center"
      :style="{ color: 'var(--nc-text-muted)' }"
    >
      {{ $t('interfaces.toolbar.noSourceTable') }}
    </div>

    <!-- 2. Grid — Real HTML5 Canvas GridCanvasViewport -->
    <div
      v-else-if="activePage.layout === 'grid'"
      class="flex-1 min-h-0 flex flex-col overflow-hidden"
    >
      <GridCanvasViewport
        :base-id="baseId"
        :fields="fields"
        :records="processedRecords"
        :groups="computedGroups"
        :total-records="processedRecords.length"
        :read-only="readOnly"
        @cell-change="onCellChange"
        @expand-record="onExpandRecord"
      />
    </div>

    <!-- 3. List — Real Airtable-Parity ListView -->
    <div
      v-else-if="activePage.layout === 'list'"
      class="flex-1 min-h-0 flex flex-col overflow-hidden"
    >
      <ListView
        :fields="fields"
        :records="processedRecords"
        :groups="computedGroups"
        :row-colors="{}"
        @cell-change="onCellChange"
        @expand-record="onExpandRecord"
        @quick-create="(payload) => !readOnly && $emit('create-record', payload)"
        @create-record="(defaults) => !readOnly && openQuickCreate(defaults)"
      />
    </div>

    <!-- 4. Kanban — Real Grouped KanbanView with Drag-and-Drop -->
    <div
      v-else-if="activePage.layout === 'kanban'"
      class="flex-1 min-h-0 flex flex-col overflow-hidden"
    >
      <KanbanView
        :fields="fields"
        :records="processedRecords"
        @move-record="onCellChange"
        @expand-record="onExpandRecord"
        @create-record="(defaults) => !readOnly && openQuickCreate(defaults)"
      />
    </div>

    <!-- 5. Gallery — Real Visual Card GalleryView -->
    <div
      v-else-if="activePage.layout === 'gallery'"
      class="flex-1 min-h-0 flex flex-col overflow-hidden"
    >
      <GalleryView
        :fields="fields"
        :records="processedRecords"
        @expand-record="onExpandRecord"
      />
    </div>

    <!-- 6. Calendar — Real Interactive CalendarView -->
    <div
      v-else-if="activePage.layout === 'calendar'"
      class="flex-1 min-h-0 flex flex-col overflow-hidden"
    >
      <CalendarView
        :fields="fields"
        :records="processedRecords"
        @reschedule="onCalendarReschedule"
        @expand-record="onExpandRecord"
        @create-record="(defaults) => !readOnly && openQuickCreate(defaults)"
      />
    </div>

    <!-- 7. Timeline — Real TimelineView -->
    <div
      v-else-if="activePage.layout === 'timeline'"
      class="flex-1 min-h-0 flex flex-col overflow-hidden"
    >
      <TimelineView
        :view-id="activePage.id"
        :table-id="activePage.source_table_id || undefined"
        :fields="fields"
        :records="processedRecords"
        :view-meta="activePage.config_json || {}"
        @reschedule="onTimelineReschedule"
        @expand-record="onExpandRecord"
        @save-meta="(patch) => $emit('save-page-meta', patch)"
      />
    </div>

    <!-- 8. Form — Real Interactive FormRenderer -->
    <div
      v-else-if="activePage.layout === 'form'"
      class="flex-1 overflow-y-auto p-6"
      :style="{ backgroundColor: 'var(--nc-bg-subtler)' }"
    >
      <FormRenderer
        :view-title="activePage.title || $t('interfaces.untitledPage')"
        :fields="fields"
        :view-fields="syntheticViewFields"
        :form-meta="syntheticFormMeta"
        :submit-handler="handleFormSubmit"
      />
    </div>

    <!-- 9. Record Review / Record Detail — Airtable-Exact 2-Pane Split -->
    <InterfaceRecordReview
      v-else
      :active-page="activePage"
      :fields="fields"
      :records="processedRecords"
      :preview-enabled="previewEnabled"
      :read-only="readOnly"
      :selected-region="selectedRegion"
      :selected-field-id="selectedFieldId"
      @select-list="$emit('select-list')"
      @select-field="(fid) => $emit('select-field', fid)"
      @add-detail-field="(fid) => $emit('add-detail-field', fid)"
      @cell-change="onCellChange"
    />

    <!-- Quick Create Record Modal (reusing FormRenderer) -->
    <a-modal
      v-model:open="quickCreateOpen"
      :title="$t('interfaces.toolbar.quickCreateTitle')"
      :footer="null"
      :width="680"
      centered
      destroy-on-close
    >
      <div class="pt-2">
        <FormRenderer
          v-if="quickCreateOpen && fields.length > 0"
          :view-title="activePage.title || $t('interfaces.toolbar.quickCreateTitle')"
          :fields="fields"
          :view-fields="syntheticViewFields"
          :form-meta="quickCreateFormMeta"
          :submit-handler="handleQuickCreateSubmit"
        />
      </div>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import {
  UITypes,
  type ClassicAppDto,
  type ClassicAppPageDto,
  type FieldDto,
  type FormViewMeta,
  type RecordDto,
  type ViewFieldDto,
} from '@nc/shared';
import DashboardBuilder from '~/components/dashboards/DashboardBuilder.vue';
import GridCanvasViewport from '~/components/grid/GridCanvasViewport.vue';
import InterfacePageToolbar from '~/components/interfaces/InterfacePageToolbar.vue';
import InterfaceRecordReview from '~/components/interfaces/InterfaceRecordReview.vue';
import CalendarView from '~/components/views/CalendarView.vue';
import FormRenderer from '~/components/views/FormRenderer.vue';
import GalleryView from '~/components/views/GalleryView.vue';
import KanbanView from '~/components/views/KanbanView.vue';
import ListView from '~/components/views/ListView.vue';
import TimelineView from '~/components/views/TimelineView.vue';

const { t } = useI18n();

const props = defineProps<{
  baseId: string;
  activeApp: ClassicAppDto;
  activePage: ClassicAppPageDto;
  fields: FieldDto[];
  records: RecordDto[];
  previewEnabled: boolean;
  readOnly: boolean;
  exportingFmt: 'csv' | 'pdf' | null;
  linkedDashboardId: string | null;
  selectedRegion: 'list' | 'field';
  selectedFieldId: string | null;
}>();

const emit = defineEmits<{
  'cell-change': [rowId: string | number, fieldTitle: string, value: any];
  'reschedule-range': [rowId: string | number, startField: string, startVal: string, endField: string, endVal: string];
  'expand-record': [record: RecordDto];
  'create-record': [payload: Record<string, any>];
  'save-page-meta': [patch: Record<string, any>];
  export: [format: 'csv' | 'pdf'];
  'select-list': [];
  'select-field': [fieldId: string];
  'add-detail-field': [fieldId: string];
}>();

const isRecordReviewLayout = computed(
  () => props.activePage.layout === 'record_review' || props.activePage.layout === 'record_detail',
);

const search = ref('');
const userFilterValue = ref('');
const quickFilterField = ref('');
const quickFilterValue = ref('');
const sortField = ref('');
const sortDir = ref<'asc' | 'desc'>('asc');

const quickCreateOpen = ref(false);
const quickCreateDefaults = ref<Record<string, any>>({});

watch(
  () => props.activePage.id,
  () => {
    search.value = '';
    userFilterValue.value = '';
    quickFilterField.value = '';
    quickFilterValue.value = '';
    sortField.value = '';
    sortDir.value = 'asc';
  },
);

const primarySelectField = computed(
  () =>
    props.fields.find((f) => f.uidt === UITypes.SingleSelect) ||
    props.fields.find((f) => f.uidt === UITypes.MultiSelect) ||
    null,
);

const processedRecords = computed<RecordDto[]>(() => {
  let list = [...props.records];

  // 0. Inspector "Filter by" conditions (activePage.config_json.filters)
  const cfgFilters = props.activePage.config_json?.filters;
  if (Array.isArray(cfgFilters) && cfgFilters.length > 0) {
    list = list.filter((r) =>
      cfgFilters.every((cond: any) => {
        if (!cond?.field) return true;
        const raw = r[cond.field];
        const str = raw === null || raw === undefined ? '' : String(raw).trim();
        const target = String(cond.value ?? '').trim();
        if (cond.op === 'empty') return str === '';
        if (cond.op === 'notEmpty') return str !== '';
        if (!target) return true;
        if (cond.op === 'eq') return str.toLowerCase() === target.toLowerCase();
        if (cond.op === 'neq') return str.toLowerCase() !== target.toLowerCase();
        if (cond.op === 'contains') return str.toLowerCase().includes(target.toLowerCase());
        return true;
      }),
    );
  }

  // 1. User Filter (Tabs / Dropdown)
  if (userFilterValue.value && primarySelectField.value) {
    const fTitle = primarySelectField.value.title;
    list = list.filter((r) => {
      const v = r[fTitle];
      return Array.isArray(v) ? v.includes(userFilterValue.value) : String(v ?? '') === userFilterValue.value;
    });
  }

  // 2. Quick Field Filter
  if (quickFilterField.value && quickFilterValue.value.trim()) {
    const needle = quickFilterValue.value.trim().toLowerCase();
    list = list.filter((r) => String(r[quickFilterField.value] ?? '').toLowerCase().includes(needle));
  }

  // 3. Live Search
  if (search.value.trim()) {
    const q = search.value.trim().toLowerCase();
    list = list.filter((r) =>
      props.fields.some((f) => String(r[f.title] ?? '').toLowerCase().includes(q)),
    );
  }

  // 4. Sort (Toolbar sort overrides Inspector sortByFieldId)
  const inspectorSortField = props.activePage.config_json?.sortByFieldId
    ? props.fields.find((f) => f.id === props.activePage.config_json.sortByFieldId)?.title || ''
    : '';
  const activeSortField = sortField.value || inspectorSortField;
  if (activeSortField) {
    const sf = activeSortField;
    const mult = sortDir.value === 'desc' ? -1 : 1;
    list.sort((a, b) => {
      const av = a[sf];
      const bv = b[sf];
      if (av == null && bv == null) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * mult;
      return String(av).localeCompare(String(bv), undefined, { numeric: true }) * mult;
    });
  }

  return list;
});

const computedGroups = computed(() => {
  const groupFieldTitle = props.activePage.config_json?.groupByField;
  if (!groupFieldTitle) return null;
  const fieldObj = props.fields.find((f) => f.title === groupFieldTitle);
  if (!fieldObj) return null;

  const map = new Map<string, RecordDto[]>();
  for (const r of processedRecords.value) {
    const raw = r[groupFieldTitle];
    const key = raw === null || raw === undefined || raw === '' ? '' : String(raw);
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(r);
  }

  const keys = Array.from(map.keys());
  if (fieldObj.uidt === UITypes.SingleSelect || fieldObj.uidt === UITypes.MultiSelect) {
    const opts = (fieldObj.options_json?.options || []) as Array<{ title: string }>;
    const orderMap = new Map(opts.map((o, i) => [o.title, i]));
    keys.sort((a, b) => {
      if (a === '' && b !== '') return 1;
      if (b === '' && a !== '') return -1;
      const ia = orderMap.has(a) ? orderMap.get(a)! : 9999;
      const ib = orderMap.has(b) ? orderMap.get(b)! : 9999;
      if (ia !== ib) return ia - ib;
      return a.localeCompare(b);
    });
  } else {
    keys.sort((a, b) => {
      if (a === '' && b !== '') return 1;
      if (b === '' && a !== '') return -1;
      return a.localeCompare(b, undefined, { numeric: true });
    });
  }

  return keys.map((k) => ({
    key: k || '__empty__',
    level: 0,
    fieldId: fieldObj.id,
    fieldTitle: fieldObj.title,
    value: k || null,
    count: map.get(k)!.length,
    records: map.get(k)!,
  }));
});

const syntheticViewFields = computed<ViewFieldDto[]>(() =>
  props.fields
    .filter((f) => !f.is_system && !f.is_computed)
    .map((f, idx) => ({
      id: `vf_${f.id}`,
      view_id: props.activePage.id,
      field_id: f.id,
      show: true,
      order_index: idx,
      width: 180,
      is_frozen: idx === 0,
      aggregation: 'none',
      form_meta_json: {},
    })),
);

const syntheticFormMeta = computed<FormViewMeta>(() => ({
  heading: props.activePage.title || t('interfaces.untitledPage'),
  subheading: '',
  bannerColor: props.activeApp.color || '#166EE1',
  mode: 'standard',
  columns: 1,
  submitLabel: t('studio5.formDefaultSubmit'),
  successMessage: t('studio5.formDefaultSuccess'),
  allowAnotherResponse: true,
}));

const quickCreateFormMeta = computed<FormViewMeta>(() => ({
  ...syntheticFormMeta.value,
  heading: t('interfaces.toolbar.quickCreateTitle'),
  allowAnotherResponse: false,
}));

function onCellChange(rowId: string | number, fieldTitle: string, value: any) {
  if (props.readOnly) return;
  emit('cell-change', rowId, fieldTitle, value);
}

function onCalendarReschedule(rowId: string | number, dateFieldTitle: string, nextIso: string) {
  if (props.readOnly) return;
  emit('cell-change', rowId, dateFieldTitle, nextIso);
}

function onTimelineReschedule(
  rowId: string | number,
  startField: string,
  startVal: string,
  endField: string,
  endVal: string,
) {
  if (props.readOnly) return;
  emit('reschedule-range', rowId, startField, startVal, endField, endVal);
}

function onExpandRecord(rec: RecordDto) {
  emit('expand-record', rec);
}

function openQuickCreate(defaults: Record<string, any>) {
  if (props.readOnly) return;
  quickCreateDefaults.value = defaults || {};
  quickCreateOpen.value = true;
}

async function handleFormSubmit(values: Record<string, any>) {
  emit('create-record', values);
  return {
    submitted: true,
    successMessage: t('studio5.formDefaultSuccess'),
  };
}

async function handleQuickCreateSubmit(values: Record<string, any>) {
  emit('create-record', { ...quickCreateDefaults.value, ...values });
  quickCreateOpen.value = false;
  return {
    submitted: true,
    successMessage: t('interfaces.toolbar.recordCreated'),
  };
}
</script>
