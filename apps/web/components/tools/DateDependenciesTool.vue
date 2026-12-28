<template>
  <div class="h-full flex flex-col p-5 overflow-y-auto space-y-5">
    <div class="flex items-center justify-between">
      <div>
        <h3 class="text-sm font-semibold m-0">{{ $t('phase3.gantt.dateDependencies') }}</h3>
        <p class="text-xs opacity-65 m-0 mt-0.5">
          {{ $t('phase3.gantt.dateDependenciesDesc') }}
        </p>
      </div>
      <a-switch v-model:checked="form.is_enabled" />
    </div>

    <div class="grid grid-cols-2 gap-3 text-xs">
      <div>
        <label class="block font-medium mb-1">{{ $t('phase3.timeline.startDateField') }}</label>
        <a-select v-model:value="form.start_date_field_id" style="width: 100%">
          <a-select-option v-for="f in dateFields" :key="f.id" :value="f.id">
            {{ f.title }}
          </a-select-option>
        </a-select>
      </div>

      <div>
        <label class="block font-medium mb-1">{{ $t('phase3.timeline.endDateField') }}</label>
        <a-select v-model:value="form.end_date_field_id" style="width: 100%">
          <a-select-option v-for="f in dateFields" :key="f.id" :value="f.id">
            {{ f.title }}
          </a-select-option>
        </a-select>
      </div>

      <div>
        <label class="block font-medium mb-1">{{ $t('phase3.gantt.durationField') }}</label>
        <a-select v-model:value="form.duration_field_id" style="width: 100%" allow-clear>
          <a-select-option v-for="f in numericFields" :key="f.id" :value="f.id">
            {{ f.title }}
          </a-select-option>
        </a-select>
      </div>

      <div>
        <label class="block font-medium mb-1">{{ $t('phase3.gantt.milestoneField') }}</label>
        <a-select v-model:value="form.milestone_field_id" style="width: 100%" allow-clear>
          <a-select-option v-for="f in boolFields" :key="f.id" :value="f.id">
            {{ f.title }}
          </a-select-option>
        </a-select>
      </div>

      <div>
        <label class="block font-medium mb-1">{{ $t('phase3.gantt.defaultLinkType') }}</label>
        <a-select v-model:value="form.dependency_type" style="width: 100%">
          <a-select-option value="FS">Finish-to-Start (FS)</a-select-option>
          <a-select-option value="SS">Start-to-Start (SS)</a-select-option>
          <a-select-option value="FF">Finish-to-Finish (FF)</a-select-option>
          <a-select-option value="SF">Start-to-Finish (SF)</a-select-option>
        </a-select>
      </div>

      <div class="flex items-end pb-1">
        <a-checkbox v-model:checked="form.skip_weekends">
          {{ $t('phase3.gantt.skipWeekends') }}
        </a-checkbox>
      </div>
    </div>

    <div class="flex justify-end">
      <a-button type="primary" :loading="saving" @click="saveConfig">
        {{ $t('common.save') }}
      </a-button>
    </div>

    <!-- Active Dependency Links Table -->
    <div class="border-t pt-4 space-y-2" :style="{ borderColor: 'var(--nc-border-subtle)' }">
      <div class="text-xs font-semibold">
        {{ $t('phase3.gantt.activeDependencies') }} ({{ deps.length }})
      </div>
      <div v-if="deps.length === 0" class="text-xs opacity-60">
        {{ $t('common.empty') }}
      </div>
      <div v-else class="space-y-1.5">
        <div
          v-for="d in deps"
          :key="d.id"
          class="px-3 py-2 rounded-lg border flex items-center justify-between text-xs"
          :style="{ borderColor: 'var(--nc-border-subtle)' }"
        >
          <span>
            Task <strong>#{{ d.predecessor_row_id }}</strong> → Task <strong>#{{ d.successor_row_id }}</strong>
            <a-tag class="ml-2">{{ d.type }}</a-tag>
            <span v-if="d.lag_days" class="opacity-65">+{{ d.lag_days }}d lag</span>
          </span>
          <a-button size="small" danger type="text" @click="deleteDep(d.id)">
            {{ $t('common.delete') }}
          </a-button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { UITypes, type DateDependencyConfigDto, type TaskDependencyDto } from '@nc/shared';
import { message } from 'ant-design-vue';

const api = useApi();
const baseStore = useBaseStore();
const saving = ref(false);
const deps = ref<TaskDependencyDto[]>([]);

const fields = computed(() => baseStore.activeTable?.fields || []);
const dateFields = computed(() =>
  fields.value.filter((f) => f.uidt === UITypes.Date || f.uidt === UITypes.DateTime),
);
const numericFields = computed(() =>
  fields.value.filter((f) => [UITypes.Number, UITypes.Decimal, UITypes.Duration].includes(f.uidt)),
);
const boolFields = computed(() => fields.value.filter((f) => f.uidt === UITypes.Checkbox));

const form = reactive<DateDependencyConfigDto>({
  table_id: '',
  start_date_field_id: null,
  end_date_field_id: null,
  duration_field_id: null,
  predecessor_field_id: null,
  milestone_field_id: null,
  dependency_type: 'FS',
  skip_weekends: false,
  is_enabled: true,
});

async function load() {
  const tid = baseStore.activeTable?.id;
  if (!tid) return;
  const [cfg, list] = await Promise.all([
    api.request<DateDependencyConfigDto>(`/api/v1/tables/${tid}/date-dependencies`),
    api.request<TaskDependencyDto[]>(`/api/v1/tables/${tid}/task-dependencies`),
  ]);
  Object.assign(form, cfg);
  deps.value = list || [];
}

async function saveConfig() {
  const tid = baseStore.activeTable?.id;
  if (!tid) return;
  saving.value = true;
  try {
    await api.request(`/api/v1/tables/${tid}/date-dependencies`, {
      method: 'PUT',
      body: { ...form },
    });
    message.success('Date Dependencies configuration saved');
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Save failed');
  } finally {
    saving.value = false;
  }
}

async function deleteDep(id: string) {
  await api.request(`/api/v1/task-dependencies/${id}`, { method: 'DELETE' });
  await load();
}

watch(() => baseStore.activeTable?.id, load, { immediate: true });
</script>
