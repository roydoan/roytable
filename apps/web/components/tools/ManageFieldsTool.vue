<template>
  <div class="flex h-full min-h-0">
    <!-- Left Field List -->
    <div
      class="w-[300px] shrink-0 border-r flex flex-col p-3 gap-2.5"
      :style="{ borderColor: 'var(--nc-border-subtle)' }"
    >
      <div class="flex items-center gap-2">
        <a-input v-model:value="search" size="small" :placeholder="$t('common.search')" />
        <a-button type="primary" size="small" @click="uiStore.addFieldModalOpen = true">
          + {{ $t('fields.addField') }}
        </a-button>
      </div>

      <div class="flex-1 overflow-y-auto space-y-1">
        <div
          v-for="(field, idx) in filteredFields"
          :key="field.id"
          class="px-2.5 py-2 rounded-lg border flex items-center justify-between gap-2 cursor-pointer transition-colors"
          :style="
            selectedFieldId === field.id
              ? { borderColor: '#166EE1', backgroundColor: 'var(--nc-sidebar-active-bg)' }
              : { borderColor: 'var(--nc-border-subtle)', backgroundColor: 'transparent' }
          "
          @click="selectField(field)"
        >
          <div class="min-w-0">
            <div class="text-[13px] font-medium truncate flex items-center gap-1.5">
              <span>{{ field.title }}</span>
              <a-tag v-if="field.is_display_value" color="blue" class="!text-[10px] !m-0">PV</a-tag>
              <a-tag v-if="field.is_unique" color="purple" class="!text-[10px] !m-0">UQ</a-tag>
            </div>
            <div class="text-[11px] opacity-60">{{ fieldTypeLabel(field.uidt) }}</div>
          </div>

          <div class="flex items-center gap-0.5 shrink-0" @click.stop>
            <a-button size="small" type="text" :disabled="idx === 0" @click="moveField(idx, -1)">
              ↑
            </a-button>
            <a-button
              size="small"
              type="text"
              :disabled="idx === filteredFields.length - 1"
              @click="moveField(idx, 1)"
            >
              ↓
            </a-button>
          </div>
        </div>
      </div>

      <a-button
        v-if="orderDirty"
        block
        type="primary"
        :loading="savingBulk"
        @click="saveOrder"
      >
        {{ $t('toolsCleanup.saveFieldOrder') }}
      </a-button>
    </div>

    <!-- Right Inspector -->
    <div class="flex-1 overflow-y-auto p-5">
      <div v-if="!selectedField" class="py-16 text-center text-sm opacity-60">
        {{ $t('common.empty') }}
      </div>

      <div v-else class="max-w-xl space-y-4">
        <div class="flex items-center justify-between">
          <div>
            <h3 class="text-base font-semibold m-0">{{ selectedField.title }}</h3>
            <span class="text-xs opacity-65">
              {{ fieldTypeLabel(selectedField.uidt) }}
            </span>
          </div>
          <a-button danger size="small" @click="removeField">
            {{ $t('common.delete') }}
          </a-button>
        </div>

        <div>
          <label class="block text-xs font-medium mb-1">{{ $t('fields.fieldName') }}</label>
          <a-input v-model:value="editTitle" />
        </div>

        <div>
          <label class="block text-xs font-medium mb-1">{{ $t('fields.description') }}</label>
          <a-input v-model:value="editDesc" />
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div
            class="flex items-center justify-between px-3 py-2 rounded-lg border"
            :style="{ borderColor: 'var(--nc-border-subtle)' }"
          >
            <span class="text-xs font-medium">{{ $t('fields.uniqueOnly') }}</span>
            <a-switch v-model:checked="editUnique" />
          </div>
          <div
            class="flex items-center justify-between px-3 py-2 rounded-lg border"
            :style="{ borderColor: 'var(--nc-border-subtle)' }"
          >
            <span class="text-xs font-medium">{{ $t('fields.displayValue') }}</span>
            <a-switch v-model:checked="editDisplay" />
          </div>
        </div>

        <!-- Formula Editor when inspecting a Formula field -->
        <div v-if="selectedField.uidt === UITypes.Formula">
          <FieldsFormulaEditor v-model="editFormula" :available-fields="allFieldNames" />
        </div>

        <!-- Wave 1: Batch AI Field Agent Config & Run Controls -->
        <div
          v-if="
            selectedField.uidt === UITypes.SingleLineText ||
            selectedField.uidt === UITypes.LongText ||
            selectedField.uidt === UITypes.Button
          "
          class="p-3.5 rounded-[6px] border space-y-3"
          :style="{
            borderColor: 'var(--nc-border-subtle)',
            backgroundColor: 'var(--nc-bg-subtler)',
          }"
        >
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-semibold">✨ {{ $t('phase7.nocoAi.fieldAgentTitle') }}</span>
            <label class="flex items-center gap-2 text-xs cursor-pointer">
              <span class="opacity-75">{{ $t('phase7.nocoAi.fieldAgentAutoRun') }}</span>
              <a-switch v-model:checked="editAiAutoRun" size="small" />
            </label>
          </div>

          <div class="space-y-1.5">
            <label class="block text-[11.5px] opacity-75">{{ $t('phase7.nocoAi.fieldAgentPrompt') }}</label>
            <a-textarea
              v-model:value="editAiPrompt"
              :rows="2"
              size="small"
              :placeholder="$t('phase7.nocoAi.fieldAgentPromptPlaceholder')"
            />
            <div class="flex flex-wrap gap-1 pt-0.5">
              <button
                v-for="fn in allFieldNames.filter((n) => n !== selectedField?.title).slice(0, 10)"
                :key="fn"
                type="button"
                class="px-1.5 py-0.5 rounded text-[10.5px] font-mono border cursor-pointer hover:border-[#166EE1]"
                :style="{
                  backgroundColor: 'var(--nc-bg-elevated)',
                  borderColor: 'var(--nc-border-subtle)',
                  color: 'var(--nc-text-primary)',
                }"
                @click="editAiPrompt = `${editAiPrompt}${editAiPrompt ? ' ' : ''}{${fn}}`"
              >
                {{ '{' + fn + '}' }}
              </button>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-2 pt-1">
            <a-button
              size="small"
              type="primary"
              :loading="batchRunning === 'empty_only'"
              :disabled="!editAiPrompt.trim()"
              @click="runBatchAi('empty_only')"
            >
              ▶ {{ $t('phase7.nocoAi.fieldAgentRunEmpty') }}
            </a-button>
            <a-button
              size="small"
              :loading="batchRunning === 'all_rows'"
              :disabled="!editAiPrompt.trim()"
              @click="runBatchAi('all_rows')"
            >
              ▶ {{ $t('phase7.nocoAi.fieldAgentRunAll') }}
            </a-button>
          </div>
        </div>

        <div class="pt-2">
          <a-button type="primary" :loading="savingField" @click="saveInspector">
            {{ $t('toolsCleanup.saveFieldProps') }}
          </a-button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { UITypes, type FieldDto } from '@nc/shared';
import { message } from 'ant-design-vue';

const route = useRoute();
const baseStore = useBaseStore();
const uiStore = useUiStore();

const search = ref('');
const orderedFields = ref<FieldDto[]>([]);
const selectedFieldId = ref<string | null>(null);
const editTitle = ref('');
const editDesc = ref('');
const editUnique = ref(false);
const editDisplay = ref(false);
const editFormula = ref('');
const editAiPrompt = ref('');
const editAiAutoRun = ref(false);
const batchRunning = ref<'empty_only' | 'all_rows' | null>(null);
const savingField = ref(false);
const savingBulk = ref(false);
const { t } = useI18n();

watch(
  () => baseStore.activeTable?.fields,
  (list) => {
    orderedFields.value = [...(list || [])];
    if (orderedFields.value.length > 0 && !selectedFieldId.value) {
      selectField(orderedFields.value[0]);
    }
  },
  { immediate: true },
);

const filteredFields = computed(() => {
  const q = search.value.trim().toLowerCase();
  if (!q) return orderedFields.value;
  return orderedFields.value.filter(
    (f) => f.title.toLowerCase().includes(q) || f.uidt.toLowerCase().includes(q),
  );
});

const selectedField = computed(
  () => orderedFields.value.find((f) => f.id === selectedFieldId.value) || null,
);

const allFieldNames = computed(() => orderedFields.value.map((f) => f.title));

const orderDirty = computed(() => {
  const orig = baseStore.activeTable?.fields || [];
  if (orig.length !== orderedFields.value.length) return true;
  return orig.some((f, idx) => f.id !== orderedFields.value[idx]?.id);
});

function fieldTypeLabel(uidt: string): string {
  const key = `fields.types.${uidt}`;
  const translated = t(key);
  return translated === key ? uidt : translated;
}

function selectField(f: FieldDto) {
  selectedFieldId.value = f.id;
  editTitle.value = f.title;
  editDesc.value = f.description || '';
  editUnique.value = Boolean(f.is_unique);
  editDisplay.value = Boolean(f.is_display_value);
  editFormula.value = f.options_json?.formula || '';
  editAiPrompt.value = f.options_json?.ai_prompt || f.options_json?.aiPrompt || f.options_json?.prompt || '';
  editAiAutoRun.value = Boolean(f.options_json?.ai_auto_run);
}

function moveField(idx: number, delta: number) {
  const next = idx + delta;
  if (next < 0 || next >= orderedFields.value.length) return;
  const copy = [...orderedFields.value];
  const [moved] = copy.splice(idx, 1);
  copy.splice(next, 0, moved);
  orderedFields.value = copy;
}

async function saveOrder() {
  const wid = route.params.wid as string;
  const bid = route.params.bid as string;
  const tid = baseStore.activeTable?.id;
  if (!tid) return;
  savingBulk.value = true;
  try {
    await baseStore.bulkUpdateFields(
      wid,
      bid,
      tid,
      orderedFields.value.map((f, idx) => ({ id: f.id, order_index: idx + 1 })),
    );
    message.success('Field order saved');
  } finally {
    savingBulk.value = false;
  }
}

async function saveInspector() {
  const wid = route.params.wid as string;
  const bid = route.params.bid as string;
  if (!selectedField.value) return;
  savingField.value = true;
  try {
    const patch: any = {
      title: editTitle.value.trim(),
      description: editDesc.value,
      is_unique: editUnique.value,
      is_display_value: editDisplay.value,
    };
    if (selectedField.value.uidt === UITypes.Formula) {
      patch.options_json = { ...(selectedField.value.options_json || {}), formula: editFormula.value };
    } else if (
      selectedField.value.uidt === UITypes.SingleLineText ||
      selectedField.value.uidt === UITypes.LongText ||
      selectedField.value.uidt === UITypes.Button
    ) {
      patch.options_json = {
        ...(selectedField.value.options_json || {}),
        ai_prompt: editAiPrompt.value.trim() || undefined,
        ai_auto_run: editAiAutoRun.value,
      };
    }
    await baseStore.updateField(wid, bid, selectedField.value.id, patch);
    if (baseStore.activeTable) {
      await baseStore.fetchRecords(bid, baseStore.activeTable.id);
    }
    message.success('Field updated');
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Failed to update field');
  } finally {
    savingField.value = false;
  }
}

async function runBatchAi(mode: 'empty_only' | 'all_rows') {
  const bid = route.params.bid as string;
  const tid = baseStore.activeTable?.id;
  if (!bid || !tid || !selectedField.value) return;
  batchRunning.value = mode;
  try {
    const api = useApi();
    const res = await api.post<any>(
      `/api/v1/bases/${bid}/tables/${tid}/fields/${selectedField.value.id}/ai-batch-run`,
      {
        mode,
        limit: 50,
        promptTemplate: editAiPrompt.value.trim() || undefined,
      },
    );
    await baseStore.fetchRecords(bid, tid);
    const viewStore = useViewStore();
    if (viewStore.activeView) {
      await viewStore.fetchViewRecords(bid, tid, viewStore.activeView.id);
    }
    message.success(
      t('phase7.nocoAi.fieldAgentDone', {
        updated: res?.updated ?? 0,
        processed: res?.processed ?? 0,
        skipped: res?.skipped ?? 0,
      }),
    );
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Batch AI run failed');
  } finally {
    batchRunning.value = null;
  }
}

async function removeField() {
  const wid = route.params.wid as string;
  const bid = route.params.bid as string;
  if (!selectedField.value) return;
  await baseStore.deleteField(wid, bid, selectedField.value.id);
  selectedFieldId.value = null;
  message.success('Field deleted');
}
</script>
