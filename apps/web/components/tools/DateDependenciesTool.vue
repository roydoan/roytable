<template>
  <div class="space-y-4">
    <!-- Header with Enable Toggle -->
    <div
      class="flex items-start justify-between gap-4 pb-3 border-b"
      :style="{ borderColor: 'var(--nc-border-subtle)' }"
    >
      <div>
        <div class="text-[15px] font-semibold" :style="{ color: 'var(--nc-text-primary)' }">
          {{ $t('dateDeps.title') }}
        </div>
        <p class="text-[12px] mt-1 mb-0" :style="{ color: 'var(--nc-text-secondary)' }">
          {{ $t('dateDeps.subtitle') }}
        </p>
      </div>
      <div class="flex items-center gap-2 shrink-0 pt-0.5">
        <a-switch v-model:checked="cfg.is_enabled" data-testid="date-deps-enable-switch" />
        <span class="text-[12px] font-medium" :style="{ color: 'var(--nc-text-primary)' }">
          {{ cfg.is_enabled ? $t('dateDeps.enabled') : $t('dateDeps.disabled') }}
        </span>
      </div>
    </div>

    <!-- Field Mappings (Airtable-style 2-column form) -->
    <div
      class="grid grid-cols-2 gap-3.5 transition-opacity"
      :class="!cfg.is_enabled ? 'opacity-55' : ''"
    >
      <!-- Start Date Field -->
      <div>
        <label class="block text-[12px] font-medium mb-1" :style="{ color: 'var(--nc-text-primary)' }">
          {{ $t('dateDeps.startDateField') }} <span class="text-red-500">*</span>
        </label>
        <a-select
          v-model:value="cfg.start_date_field_id"
          class="w-full"
          :placeholder="$t('dateDeps.selectDateField')"
          data-testid="date-deps-start-select"
        >
          <a-select-option v-for="f in dateFields" :key="f.id" :value="f.id">
            {{ f.title }}
          </a-select-option>
        </a-select>
      </div>

      <!-- End Date Field -->
      <div>
        <label class="block text-[12px] font-medium mb-1" :style="{ color: 'var(--nc-text-primary)' }">
          {{ $t('dateDeps.endDateField') }} <span class="text-red-500">*</span>
        </label>
        <a-select
          v-model:value="cfg.end_date_field_id"
          class="w-full"
          :placeholder="$t('dateDeps.selectDateField')"
          data-testid="date-deps-end-select"
        >
          <a-select-option v-for="f in dateFields" :key="f.id" :value="f.id">
            {{ f.title }}
          </a-select-option>
        </a-select>
      </div>

      <!-- Duration Field -->
      <div>
        <label class="block text-[12px] font-medium mb-1" :style="{ color: 'var(--nc-text-primary)' }">
          {{ $t('dateDeps.durationField') }}
        </label>
        <a-select
          v-model:value="cfg.duration_field_id"
          class="w-full"
          allow-clear
          :placeholder="$t('dateDeps.optionalField')"
          data-testid="date-deps-duration-select"
        >
          <a-select-option v-for="f in numericFields" :key="f.id" :value="f.id">
            {{ f.title }}
          </a-select-option>
        </a-select>
      </div>

      <!-- Predecessor Self-Link Field + Quick Create -->
      <div>
        <div class="flex items-center justify-between mb-1">
          <label class="text-[12px] font-medium" :style="{ color: 'var(--nc-text-primary)' }">
            {{ $t('dateDeps.predecessorField') }}
          </label>
          <button
            type="button"
            class="text-[11px] font-medium hover:underline disabled:opacity-50"
            :style="{ color: 'var(--at-blue-bright, #166ee1)' }"
            :disabled="creatingPredecessorField"
            data-testid="date-deps-create-predecessor-btn"
            @click="quickCreatePredecessorField"
          >
            + {{ $t('dateDeps.createPredecessorField') }}
          </button>
        </div>
        <a-select
          v-model:value="cfg.predecessor_field_id"
          class="w-full"
          allow-clear
          :placeholder="$t('dateDeps.selectPredecessorField')"
          data-testid="date-deps-predecessor-select"
        >
          <a-select-option v-for="f in linkFields" :key="f.id" :value="f.id">
            {{ f.title }}
          </a-select-option>
        </a-select>
      </div>

      <!-- Milestone Field -->
      <div>
        <label class="block text-[12px] font-medium mb-1" :style="{ color: 'var(--nc-text-primary)' }">
          {{ $t('dateDeps.milestoneField') }}
        </label>
        <a-select
          v-model:value="cfg.milestone_field_id"
          class="w-full"
          allow-clear
          :placeholder="$t('dateDeps.optionalCheckbox')"
        >
          <a-select-option v-for="f in checkboxFields" :key="f.id" :value="f.id">
            {{ f.title }}
          </a-select-option>
        </a-select>
      </div>

      <!-- Default Link Mode -->
      <div>
        <label class="block text-[12px] font-medium mb-1" :style="{ color: 'var(--nc-text-primary)' }">
          {{ $t('dateDeps.defaultLinkType') }}
        </label>
        <a-select v-model:value="cfg.dependency_type" class="w-full">
          <a-select-option value="FS">{{ $t('dateDeps.linkFS') }}</a-select-option>
          <a-select-option value="SS">{{ $t('dateDeps.linkSS') }}</a-select-option>
          <a-select-option value="FF">{{ $t('dateDeps.linkFF') }}</a-select-option>
          <a-select-option value="SF">{{ $t('dateDeps.linkSF') }}</a-select-option>
        </a-select>
      </div>
    </div>

    <!-- Advanced Options: Omit weekends and holidays -->
    <div
      class="rounded-lg border p-3.5 space-y-2.5"
      :style="{
        borderColor: 'var(--nc-border-subtle)',
        backgroundColor: 'var(--nc-bg-muted)',
      }"
    >
      <div class="flex items-center justify-between gap-3">
        <div>
          <div class="text-[13px] font-medium" :style="{ color: 'var(--nc-text-primary)' }">
            {{ $t('dateDeps.omitWeekendsAndHolidays') }}
          </div>
          <div class="text-[11px]" :style="{ color: 'var(--nc-text-secondary)' }">
            {{ $t('dateDeps.omitWeekendsHint') }}
          </div>
        </div>
        <a-switch
          v-model:checked="cfg.skip_weekends"
          size="small"
          data-testid="date-deps-skip-weekends-switch"
        />
      </div>

      <div v-if="cfg.skip_weekends" class="pt-1 space-y-1.5">
        <div class="flex items-center justify-between">
          <label class="text-[12px] font-medium" :style="{ color: 'var(--nc-text-primary)' }">
            {{ $t('dateDeps.holidayDates') }}
          </label>
          <span class="text-[11px]" :style="{ color: 'var(--nc-text-muted)' }">
            {{ parsedHolidayDates.length }} {{ $t('dateDeps.validDatesCount') }}
          </span>
        </div>
        <a-textarea
          v-model:value="holidayText"
          :rows="3"
          placeholder="2026-01-01&#10;2026-04-30&#10;2026-09-02"
          data-testid="date-deps-holidays-textarea"
        />
        <div class="text-[11px]" :style="{ color: 'var(--nc-text-muted)' }">
          {{ $t('dateDeps.holidayDatesHint') }}
        </div>
      </div>
    </div>

    <!-- Save Button -->
    <div class="flex items-center justify-end gap-2">
      <a-button
        type="primary"
        :loading="saving"
        data-testid="date-deps-save-btn"
        @click="saveConfig"
      >
        {{ $t('dateDeps.saveSettings') }}
      </a-button>
    </div>

    <!-- Active Dependency Links Section -->
    <div
      class="pt-3 border-t space-y-2.5"
      :style="{ borderColor: 'var(--nc-border-subtle)' }"
    >
      <div class="flex items-center justify-between">
        <div class="text-[13px] font-semibold" :style="{ color: 'var(--nc-text-primary)' }">
          {{ $t('dateDeps.activeLinks') }} ({{ dependencies.length }})
        </div>
        <span class="text-[11px]" :style="{ color: 'var(--nc-text-muted)' }">
          {{ $t('dateDeps.activeLinksHint') }}
        </span>
      </div>

      <!-- Quick Add Link Row -->
      <div class="flex items-center gap-2 flex-wrap">
        <a-select
          v-model:value="newLink.predecessor_row_id"
          size="small"
          class="flex-1 min-w-[160px]"
          show-search
          option-filter-prop="label"
          :placeholder="$t('dateDeps.selectPredecessorTask')"
          data-testid="date-deps-new-pred-select"
        >
          <a-select-option
            v-for="r in recordOptions"
            :key="r.id"
            :value="r.id"
            :label="r.label"
          >
            {{ r.label }}
          </a-select-option>
        </a-select>
        <span class="text-[12px] font-semibold" :style="{ color: 'var(--nc-text-muted)' }">→</span>
        <a-select
          v-model:value="newLink.successor_row_id"
          size="small"
          class="flex-1 min-w-[160px]"
          show-search
          option-filter-prop="label"
          :placeholder="$t('dateDeps.selectSuccessorTask')"
          data-testid="date-deps-new-succ-select"
        >
          <a-select-option
            v-for="r in recordOptions"
            :key="r.id"
            :value="r.id"
            :label="r.label"
          >
            {{ r.label }}
          </a-select-option>
        </a-select>
        <a-select v-model:value="newLink.type" size="small" style="width: 72px">
          <a-select-option value="FS">FS</a-select-option>
          <a-select-option value="SS">SS</a-select-option>
          <a-select-option value="FF">FF</a-select-option>
          <a-select-option value="SF">SF</a-select-option>
        </a-select>
        <a-input-number
          v-model:value="newLink.lag_days"
          size="small"
          :min="-30"
          :max="90"
          style="width: 68px"
          :title="$t('dateDeps.lagDays')"
        />
        <a-button
          size="small"
          type="primary"
          :loading="addingLink"
          :disabled="!newLink.predecessor_row_id || !newLink.successor_row_id || newLink.predecessor_row_id === newLink.successor_row_id"
          data-testid="date-deps-add-link-btn"
          @click="addLink"
        >
          + {{ $t('dateDeps.linkTasks') }}
        </a-button>
      </div>

      <!-- Existing Links List -->
      <div v-if="dependencies.length === 0" class="text-[12px] py-2" :style="{ color: 'var(--nc-text-muted)' }">
        {{ $t('dateDeps.noLinksYet') }}
      </div>
      <div v-else class="space-y-1.5 max-h-[180px] overflow-y-auto pr-1">
        <div
          v-for="dep in dependencies"
          :key="dep.id"
          class="flex items-center justify-between text-[12px] px-2.5 py-1.5 rounded-md border"
          :style="{
            borderColor: 'var(--nc-border-subtle)',
            backgroundColor: 'var(--nc-bg-elevated)',
          }"
        >
          <div class="truncate flex items-center gap-1.5 min-w-0">
            <span class="font-medium truncate" :style="{ color: 'var(--nc-text-primary)' }">
              {{ recordTitleById(dep.predecessor_row_id) }}
            </span>
            <span class="shrink-0 text-[11px]" :style="{ color: 'var(--nc-text-muted)' }">→</span>
            <span class="font-medium truncate" :style="{ color: 'var(--nc-text-primary)' }">
              {{ recordTitleById(dep.successor_row_id) }}
            </span>
            <span
              class="shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded"
              :style="{ backgroundColor: 'var(--nc-bg-muted)', color: 'var(--nc-text-secondary)' }"
            >
              {{ dep.type }}{{ dep.lag_days ? ` (${dep.lag_days > 0 ? '+' : ''}${dep.lag_days}d)` : '' }}
            </span>
          </div>
          <button
            type="button"
            class="text-[11px] text-red-500 hover:underline shrink-0 ml-2"
            @click="removeLink(dep.id)"
          >
            {{ $t('common.delete') }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { UITypes, type DateDependencyConfigDto, type DependencyLinkType, type TaskDependencyDto } from '@nc/shared';
import { message } from 'ant-design-vue';

const api = useApi();
const baseStore = useBaseStore();
const viewStore = useViewStore();
const route = useRoute();
const { t } = useI18n();

const saving = ref(false);
const addingLink = ref(false);
const creatingPredecessorField = ref(false);
const dependencies = ref<TaskDependencyDto[]>([]);
const holidayText = ref('');

const fields = computed(() => baseStore.activeTable?.fields || []);
const dateFields = computed(() => fields.value.filter((f) => f.uidt === UITypes.Date || f.uidt === UITypes.DateTime));
const numericFields = computed(() =>
  fields.value.filter((f) => [UITypes.Number, UITypes.Decimal, UITypes.Duration].includes(f.uidt)),
);
const checkboxFields = computed(() => fields.value.filter((f) => f.uidt === UITypes.Checkbox));
const linkFields = computed(() => fields.value.filter((f) => f.uidt === UITypes.LinkToAnotherRecord));
const primaryField = computed(() => fields.value.find((f) => f.is_display_value) || fields.value[0]);

const recordOptions = computed(() =>
  (viewStore.records || []).map((r) => ({
    id: String(r.id),
    label: String(r[primaryField.value?.title || 'Title'] || `#${r.id}`),
  })),
);

function recordTitleById(id: string | number) {
  const found = recordOptions.value.find((r) => r.id === String(id));
  return found ? found.label : `#${id}`;
}

const parsedHolidayDates = computed(() =>
  holidayText.value
    .split(/[\r\n,;]+/)
    .map((s) => s.trim())
    .filter((s) => /^\d{4}-\d{2}-\d{2}$/.test(s)),
);

const cfg = reactive<DateDependencyConfigDto>({
  table_id: '',
  start_date_field_id: null,
  end_date_field_id: null,
  duration_field_id: null,
  predecessor_field_id: null,
  milestone_field_id: null,
  dependency_type: 'FS',
  skip_weekends: false,
  holiday_dates: [],
  is_enabled: false,
});

const newLink = reactive<{
  predecessor_row_id: string | undefined;
  successor_row_id: string | undefined;
  type: DependencyLinkType;
  lag_days: number;
}>({
  predecessor_row_id: undefined,
  successor_row_id: undefined,
  type: 'FS',
  lag_days: 0,
});

async function loadConfig() {
  const tid = baseStore.activeTable?.id;
  if (!tid) return;
  try {
    const [res, deps] = await Promise.all([
      api.request<DateDependencyConfigDto>(`/api/v1/tables/${tid}/date-dependencies`),
      api.request<TaskDependencyDto[]>(`/api/v1/tables/${tid}/task-dependencies`),
    ]);
    Object.assign(cfg, res);
    holidayText.value = Array.isArray(res.holiday_dates) ? res.holiday_dates.join('\n') : '';
    dependencies.value = deps || [];
  } catch {
    // ignore
  }
}

async function quickCreatePredecessorField() {
  const tid = baseStore.activeTable?.id;
  const bid = String(route.params.bid || '');
  const wid = String(route.params.wid || '');
  if (!tid || !bid) return;
  creatingPredecessorField.value = true;
  try {
    const created: any = await api.request(`/api/v1/bases/${bid}/tables/${tid}/fields`, {
      method: 'POST',
      body: {
        title: t('dateDeps.predecessorField'),
        uidt: UITypes.LinkToAnotherRecord,
        options_json: {
          relationType: 'mm',
          relatedTableId: tid,
        },
      },
    });
    if (wid && bid) {
      await baseStore.loadBase(wid, bid);
    }
    if (created?.id) {
      cfg.predecessor_field_id = created.id;
    }
    message.success(t('dateDeps.predecessorCreated'));
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Failed to create predecessor field');
  } finally {
    creatingPredecessorField.value = false;
  }
}

async function saveConfig() {
  const tid = baseStore.activeTable?.id;
  if (!tid) return;
  saving.value = true;
  try {
    const res = await api.request<DateDependencyConfigDto>(`/api/v1/tables/${tid}/date-dependencies`, {
      method: 'PUT',
      body: {
        start_date_field_id: cfg.start_date_field_id,
        end_date_field_id: cfg.end_date_field_id,
        duration_field_id: cfg.duration_field_id,
        predecessor_field_id: cfg.predecessor_field_id,
        milestone_field_id: cfg.milestone_field_id,
        dependency_type: cfg.dependency_type,
        skip_weekends: cfg.skip_weekends,
        holiday_dates: parsedHolidayDates.value,
        is_enabled: cfg.is_enabled,
      },
    });
    Object.assign(cfg, res);
    if (import.meta.client) {
      window.dispatchEvent(new CustomEvent('nc-date-deps-updated', { detail: { tableId: tid, config: res } }));
    }
    message.success(t('dateDeps.savedSuccess'));
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Failed to save');
  } finally {
    saving.value = false;
  }
}

async function addLink() {
  const tid = baseStore.activeTable?.id;
  if (!tid || !newLink.predecessor_row_id || !newLink.successor_row_id) return;
  addingLink.value = true;
  try {
    await api.request(`/api/v1/tables/${tid}/task-dependencies`, {
      method: 'POST',
      body: {
        predecessor_row_id: newLink.predecessor_row_id,
        successor_row_id: newLink.successor_row_id,
        type: newLink.type,
        lag_days: Number(newLink.lag_days || 0),
      },
    });
    newLink.predecessor_row_id = undefined;
    newLink.successor_row_id = undefined;
    newLink.lag_days = 0;
    await loadConfig();
    if (import.meta.client) {
      window.dispatchEvent(new CustomEvent('nc-date-deps-updated', { detail: { tableId: tid } }));
    }
    message.success(t('dateDeps.linkCreated'));
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Failed to create dependency');
  } finally {
    addingLink.value = false;
  }
}

async function removeLink(id: string) {
  const tid = baseStore.activeTable?.id;
  try {
    await api.request(`/api/v1/task-dependencies/${id}`, { method: 'DELETE' });
    await loadConfig();
    if (import.meta.client && tid) {
      window.dispatchEvent(new CustomEvent('nc-date-deps-updated', { detail: { tableId: tid } }));
    }
    message.info(t('dateDeps.linkDeleted'));
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Failed to delete dependency');
  }
}

watch(() => baseStore.activeTable?.id, loadConfig, { immediate: true });
</script>
