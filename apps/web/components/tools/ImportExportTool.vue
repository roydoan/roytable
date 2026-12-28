<template>
  <div class="p-5 h-full overflow-y-auto">
    <a-tabs v-model:activeKey="activeTab">
      <a-tab-pane key="import" :tab="$t('importExport.importTab')">
        <div class="max-w-2xl space-y-4 py-2">
          <!-- Import Mode Toggle: Insert New vs Upsert by Key Field -->
          <div class="space-y-1.5">
            <label class="block text-xs font-medium">{{ $t('importExport.modeLabel') }}</label>
            <a-segmented
              v-model:value="importMode"
              :options="[
                { label: $t('importExport.modeInsert'), value: 'insert' },
                { label: $t('importExport.modeUpsert'), value: 'upsert' },
              ]"
            />
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-medium mb-1">{{ $t('importExport.format') }}</label>
              <a-select v-model:value="format" style="width: 100%">
                <a-select-option value="csv">CSV</a-select-option>
                <a-select-option value="xlsx">Excel (.xlsx)</a-select-option>
                <a-select-option value="json">JSON Array</a-select-option>
                <a-select-option value="airtable">Airtable JSON</a-select-option>
              </a-select>
            </div>

            <div v-if="importMode === 'insert'">
              <label class="block text-xs font-medium mb-1">{{ $t('importExport.tableName') }}</label>
              <a-input v-model:value="tableName" :placeholder="$t('importExport.tableNamePlaceholder')" />
            </div>

            <div v-else>
              <label class="block text-xs font-medium mb-1">{{ $t('importExport.targetTable') }}</label>
              <a-select v-model:value="upsertTableId" style="width: 100%">
                <a-select-option v-for="t in baseStore.tables" :key="t.id" :value="t.id">
                  {{ t.title }}
                </a-select-option>
              </a-select>
            </div>
          </div>

          <div v-if="importMode === 'upsert'">
            <label class="block text-xs font-medium mb-1">{{ $t('importExport.keyField') }}</label>
            <a-select
              v-model:value="upsertKeyField"
              style="width: 100%"
              :placeholder="$t('importExport.keyFieldPlaceholder')"
            >
              <a-select-option v-for="f in upsertTableFields" :key="f.id" :value="f.title">
                {{ f.title }}
              </a-select-option>
            </a-select>
          </div>

          <div>
            <label class="block text-xs font-medium mb-1">{{ $t('importExport.uploadFile') }}</label>
            <input type="file" accept=".csv,.xlsx,.xls,.json" @change="onFileChange" />
          </div>

          <div v-if="format !== 'xlsx'">
            <label class="block text-xs font-medium mb-1">{{ $t('importExport.pasteData') }}</label>
            <a-textarea
              ref="pasteTextareaRef"
              v-model:value="rawText"
              :rows="6"
              placeholder="Title,Status,Hours&#10;Design Schema,Done,4&#10;Build API,In Progress,8"
            />
          </div>

          <a-button
            type="primary"
            :loading="importing"
            :disabled="importMode === 'upsert' && (!upsertTableId || !upsertKeyField)"
            @click="runImport"
          >
            {{ $t('importExport.runImport') }}
          </a-button>
        </div>
      </a-tab-pane>

      <a-tab-pane key="export" :tab="$t('importExport.exportTab')">
        <div class="space-y-5 py-3 max-w-2xl">
          <div class="text-sm font-medium">
            {{ baseStore.activeTable?.title || 'No table selected' }}
          </div>

          <div class="flex flex-wrap gap-3">
            <a-button
              type="primary"
              :loading="exportingFmt === 'csv'"
              :disabled="!baseStore.activeTable"
              @click="download('csv')"
            >
              {{ $t('importExport.downloadCsv') }}
            </a-button>
            <a-button
              :loading="exportingFmt === 'xlsx'"
              :disabled="!baseStore.activeTable"
              @click="download('xlsx')"
            >
              {{ $t('importExport.downloadXlsx') }}
            </a-button>
            <a-button
              :loading="exportingFmt === 'json'"
              :disabled="!baseStore.activeTable"
              @click="download('json')"
            >
              {{ $t('importExport.downloadJson') }}
            </a-button>
            <a-button
              class="nc-export-pdf-btn"
              :loading="exportingFmt === 'pdf'"
              :disabled="!baseStore.activeTable"
              @click="download('pdf')"
            >
              {{ $t('importExport.downloadPdf') }}
            </a-button>
          </div>

          <!-- PDF Orientation Selector -->
          <div
            class="p-3.5 rounded-[8px] border flex flex-wrap items-center justify-between gap-3"
            :style="{
              borderColor: 'var(--nc-border-subtle)',
              backgroundColor: 'var(--nc-bg-subtler)',
            }"
          >
            <span class="text-xs font-medium">{{ $t('importExport.pdfOrientation') }}</span>
            <a-segmented
              v-model:value="pdfOrientation"
              size="small"
              :options="[
                { label: $t('importExport.landscape'), value: 'landscape' },
                { label: $t('importExport.portrait'), value: 'portrait' },
              ]"
            />
          </div>
        </div>
      </a-tab-pane>
    </a-tabs>
  </div>
</template>

<script setup lang="ts">
import { message } from 'ant-design-vue';

const route = useRoute();
const baseStore = useBaseStore();
const authStore = useAuthStore();
const uiStore = useUiStore();
const { apiBase } = useApi();

const activeTab = ref('import');
const importMode = ref<'insert' | 'upsert'>('insert');
const format = ref<'csv' | 'xlsx' | 'json' | 'airtable'>('csv');
const tableName = ref('');
const upsertTableId = ref<string>('');
const upsertKeyField = ref<string>('');
const rawText = ref('');
const pasteTextareaRef = ref<any>(null);
const selectedFile = ref<File | null>(null);
const importing = ref(false);
const exportingFmt = ref<'csv' | 'xlsx' | 'json' | 'pdf' | null>(null);
const pdfOrientation = ref<'landscape' | 'portrait'>('landscape');

watch(
  () => uiStore.importPreset,
  (preset) => {
    if (!preset) return;
    activeTab.value = 'import';
    importMode.value = 'insert';
    format.value = preset.format;
    if (preset.focusPaste) {
      nextTick(() => {
        pasteTextareaRef.value?.focus?.();
      });
    }
  },
  { immediate: true },
);

const upsertTableFields = computed(() => {
  const tbl = baseStore.tables.find((t) => t.id === upsertTableId.value) || baseStore.activeTable;
  return tbl?.fields || [];
});

watch(
  () => baseStore.activeTable?.id,
  (tid) => {
    if (tid && !upsertTableId.value) {
      upsertTableId.value = tid;
    }
  },
  { immediate: true },
);

watch(
  upsertTableFields,
  (fields) => {
    if (fields.length > 0 && !fields.some((f) => f.title === upsertKeyField.value)) {
      const displayField = fields.find((f) => f.is_display_value) || fields[0];
      upsertKeyField.value = displayField?.title || '';
    }
  },
  { immediate: true },
);

function onFileChange(e: Event) {
  const input = e.target as HTMLInputElement;
  selectedFile.value = input.files?.[0] || null;
  if (selectedFile.value) {
    const lower = selectedFile.value.name.toLowerCase();
    if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) format.value = 'xlsx';
    else if (lower.endsWith('.json')) format.value = 'json';
    else format.value = 'csv';
    if (!tableName.value) tableName.value = selectedFile.value.name.replace(/\.[^.]+$/, '');
  }
}

async function runImport() {
  const wid = route.params.wid as string;
  const bid = route.params.bid as string;
  importing.value = true;
  try {
    const headers: Record<string, string> = {};
    if (authStore.token) headers.Authorization = `Bearer ${authStore.token}`;

    let res: any;
    if (selectedFile.value) {
      const fd = new FormData();
      fd.append('file', selectedFile.value);
      fd.append('format', format.value);
      fd.append('mode', importMode.value);
      if (importMode.value === 'upsert') {
        if (upsertTableId.value) fd.append('tableId', upsertTableId.value);
        if (upsertKeyField.value) fd.append('keyField', upsertKeyField.value);
      } else if (tableName.value.trim()) {
        fd.append('tableName', tableName.value.trim());
      }
      res = await $fetch(`${apiBase}/api/v1/bases/${bid}/import`, {
        method: 'POST',
        headers,
        body: fd,
      });
    } else {
      res = await $fetch(`${apiBase}/api/v1/bases/${bid}/import`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: {
          format: format.value,
          mode: importMode.value,
          tableId: importMode.value === 'upsert' ? upsertTableId.value : undefined,
          keyField: importMode.value === 'upsert' ? upsertKeyField.value : undefined,
          tableName:
            importMode.value === 'insert'
              ? tableName.value.trim() || `Imported ${format.value.toUpperCase()}`
              : undefined,
          data: rawText.value,
        },
      });
    }

    await baseStore.loadBase(wid, bid);
    const sec = baseStore.sections.find((s) => s.entity_id === res.tableId);
    if (sec) baseStore.activeSectionId = sec.id;
    await baseStore.fetchRecords(bid, res.tableId);
    if (res.mode === 'upsert') {
      message.success(
        `Upsert "${res.tableTitle}": +${res.insertedCount ?? 0} / ~${res.updatedCount ?? 0}`,
      );
    } else {
      message.success(`Imported ${res.importedCount} records into "${res.tableTitle}"`);
    }
    rawText.value = '';
    selectedFile.value = null;
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Import failed');
  } finally {
    importing.value = false;
  }
}

async function download(fmt: 'csv' | 'xlsx' | 'json' | 'pdf') {
  const bid = route.params.bid as string;
  const tid = baseStore.activeTable?.id;
  if (!tid) return;
  exportingFmt.value = fmt;
  try {
    const qs =
      fmt === 'pdf' ? `format=pdf&orientation=${pdfOrientation.value}` : `format=${fmt}`;
    const res = await fetch(`${apiBase}/api/v1/bases/${bid}/tables/${tid}/export?${qs}`, {
      headers: authStore.token ? { Authorization: `Bearer ${authStore.token}` } : {},
    });
    if (!res.ok) {
      message.error('Export failed');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${baseStore.activeTable?.table_name || 'export'}.${fmt}`;
    a.click();
    URL.revokeObjectURL(url);
  } finally {
    exportingFmt.value = null;
  }
}
</script>
