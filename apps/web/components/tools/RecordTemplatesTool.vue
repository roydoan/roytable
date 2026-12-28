<template>
  <div class="h-full flex flex-col p-5 overflow-y-auto space-y-4">
    <div class="flex items-center justify-between">
      <div>
        <h3 class="text-sm font-semibold m-0">{{ $t('phase3.governance.recordTemplates') }}</h3>
        <p class="text-xs opacity-65 m-0 mt-0.5">
          {{ $t('phase3.governance.recordTemplatesDesc') }}
        </p>
      </div>
      <a-button type="primary" size="small" @click="openNewModal">
        + {{ $t('phase3.governance.newTemplate') }}
      </a-button>
    </div>

    <div v-if="templates.length === 0" class="text-xs opacity-60 py-10 text-center">
      {{ $t('common.empty') }}
    </div>

    <div v-else class="grid grid-cols-1 md:grid-cols-2 gap-3">
      <div
        v-for="tpl in templates"
        :key="tpl.id"
        class="p-3.5 rounded-xl border space-y-2"
        :style="{ borderColor: 'var(--nc-border-subtle)' }"
      >
        <div class="flex items-start justify-between gap-2">
          <div>
            <div class="text-sm font-semibold">{{ tpl.title }}</div>
            <div v-if="tpl.description" class="text-xs opacity-65">{{ tpl.description }}</div>
          </div>
          <div class="flex items-center gap-1">
            <a-button size="small" type="primary" @click="applyTpl(tpl)">
              {{ $t('phase3.governance.useTemplate') }}
            </a-button>
            <a-button size="small" danger type="text" @click="deleteTpl(tpl.id)">×</a-button>
          </div>
        </div>
        <div class="flex flex-wrap gap-1">
          <span
            v-for="(val, key) in tpl.values_json || {}"
            :key="key"
            class="px-2 py-0.5 rounded-md text-[11px] border"
            :style="{ borderColor: 'var(--nc-border-subtle)' }"
          >
            <strong>{{ key }}:</strong> {{ val }}
          </span>
        </div>
      </div>
    </div>

    <a-modal
      v-model:open="modalOpen"
      :title="$t('phase3.governance.newTemplate')"
      :confirm-loading="saving"
      centered
      @ok="createTpl"
    >
      <div class="space-y-3 py-2 max-h-[60vh] overflow-y-auto text-xs">
        <div>
          <label class="block font-medium mb-1">{{ $t('shell.sidebar.newItemTitle') }}</label>
          <a-input v-model:value="draftTitle" placeholder="e.g. Bug Report, Sprint Story" />
        </div>
        <div>
          <label class="block font-medium mb-1">{{ $t('fields.description') }}</label>
          <a-input v-model:value="draftDesc" />
        </div>
        <div class="border-t pt-2 space-y-2" :style="{ borderColor: 'var(--nc-border-subtle)' }">
          <div class="font-semibold">{{ $t('phase3.governance.defaultFieldValues') }}</div>
          <div v-for="f in editableFields" :key="f.id">
            <label class="block opacity-75 mb-0.5">{{ f.title }}</label>
            <a-select
              v-if="f.uidt === UITypes.SingleSelect"
              v-model:value="draftValues[f.title]"
              size="small"
              style="width: 100%"
              allow-clear
            >
              <a-select-option
                v-for="opt in f.options_json?.options || []"
                :key="opt.id || opt.title"
                :value="opt.title"
              >
                {{ opt.title }}
              </a-select-option>
            </a-select>
            <a-switch
              v-else-if="f.uidt === UITypes.Checkbox"
              v-model:checked="draftValues[f.title]"
              size="small"
            />
            <a-input v-else v-model:value="draftValues[f.title]" size="small" />
          </div>
        </div>
      </div>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { UITypes, type RecordTemplateDto } from '@nc/shared';
import { message } from 'ant-design-vue';

const api = useApi();
const baseStore = useBaseStore();
const viewStore = useViewStore();
const route = useRoute();

const templates = ref<RecordTemplateDto[]>([]);
const modalOpen = ref(false);
const saving = ref(false);
const draftTitle = ref('');
const draftDesc = ref('');
const draftValues = reactive<Record<string, any>>({});

const editableFields = computed(() =>
  (baseStore.activeTable?.fields || []).filter(
    (f) => !f.is_computed && !f.is_system && f.uidt !== UITypes.Attachment && f.uidt !== UITypes.LinkToAnotherRecord,
  ),
);

async function load() {
  const tid = baseStore.activeTable?.id;
  if (!tid) return;
  templates.value = await api.request<RecordTemplateDto[]>(`/api/v1/tables/${tid}/templates`);
  baseStore.recordTemplates = templates.value;
}

function openNewModal() {
  draftTitle.value = '';
  draftDesc.value = '';
  Object.keys(draftValues).forEach((k) => delete draftValues[k]);
  modalOpen.value = true;
}

async function createTpl() {
  const tid = baseStore.activeTable?.id;
  if (!tid || !draftTitle.value.trim()) return;
  saving.value = true;
  try {
    const cleanValues: Record<string, any> = {};
    for (const [k, v] of Object.entries(draftValues)) {
      if (v !== undefined && v !== null && v !== '') cleanValues[k] = v;
    }
    await api.request(`/api/v1/tables/${tid}/templates`, {
      method: 'POST',
      body: {
        title: draftTitle.value.trim(),
        description: draftDesc.value.trim() || undefined,
        values_json: cleanValues,
      },
    });
    modalOpen.value = false;
    await load();
    message.success('Record template created');
  } catch (err: any) {
    message.error(err?.data?.message || 'Failed to create template');
  } finally {
    saving.value = false;
  }
}

async function applyTpl(tpl: RecordTemplateDto) {
  const tid = baseStore.activeTable?.id;
  const bid = String(route.params.bid || '');
  if (!tid) return;
  try {
    await api.request(`/api/v1/tables/${tid}/templates/${tpl.id}/apply`, {
      method: 'POST',
      body: {},
    });
    if (bid && baseStore.activeViewId) {
      await viewStore.fetchViewRecords(bid, tid, baseStore.activeViewId);
    }
    message.success(`Record created from "${tpl.title}"`);
  } catch (err: any) {
    message.error(err?.data?.message || 'Failed to apply template');
  }
}

async function deleteTpl(id: string) {
  await api.request(`/api/v1/templates/${id}`, { method: 'DELETE' });
  await load();
}

watch(() => baseStore.activeTable?.id, load, { immediate: true });
</script>
