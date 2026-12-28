<template>
  <div class="h-full overflow-y-auto p-5 space-y-4 text-xs">
    <div class="flex items-start justify-between gap-3 flex-wrap">
      <div>
        <div class="flex items-center gap-2 font-semibold text-sm">
          <Sparkles class="w-4 h-4 text-[#166EE1]" />
          <span>{{ $t('phase7.nocoAi.smartImportTitle') }}</span>
        </div>
        <p class="m-0 mt-1 text-[12px]" :style="{ color: 'var(--nc-text-secondary)' }">
          {{ $t('phase7.nocoAi.smartImportSubtitle') }}
        </p>
      </div>
      <a-button size="small" @click="loadSampleText">
        {{ $t('phase7.nocoAi.smartImportUseSample') }}
      </a-button>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
      <div class="md:col-span-2">
        <label class="block text-[11.5px] font-medium mb-1" :style="{ color: 'var(--nc-text-secondary)' }">
          {{ $t('phase7.nocoAi.smartImportTableTitle') }}
        </label>
        <a-input
          v-model:value="tableTitle"
          :placeholder="$t('phase7.nocoAi.smartImportTablePlaceholder')"
        />
      </div>
      <div class="flex items-end">
        <a-button
          type="primary"
          block
          :loading="previewing"
          :disabled="!rawText.trim()"
          @click="runPreview"
        >
          ✨ {{ $t('phase7.nocoAi.smartImportPreviewBtn') }}
        </a-button>
      </div>
    </div>

    <div>
      <label class="block text-[11.5px] font-medium mb-1" :style="{ color: 'var(--nc-text-secondary)' }">
        {{ $t('phase7.nocoAi.smartImportPasteLabel') }}
      </label>
      <a-textarea
        v-model:value="rawText"
        :rows="6"
        :placeholder="$t('phase7.nocoAi.smartImportPastePlaceholder')"
      />
    </div>

    <!-- Preview Results -->
    <div
      v-if="preview"
      class="rounded-[6px] border p-4 space-y-3"
      :style="{
        backgroundColor: 'var(--nc-bg-subtler)',
        borderColor: 'var(--nc-border-subtle)',
        boxShadow: 'var(--elevation-low)',
      }"
    >
      <div class="flex items-center justify-between gap-2 flex-wrap">
        <div class="flex items-center gap-2">
          <span class="font-semibold text-[13px]">{{ preview.tableTitle }}</span>
          <span
            class="px-2 py-0.5 rounded-full text-[10.5px] font-mono"
            :style="{ backgroundColor: 'var(--at-blue-light2)', color: '#1D1F25' }"
          >
            {{ preview.provider }} · {{ preview.model }}
          </span>
        </div>
        <a-button
          type="primary"
          size="small"
          :loading="importing"
          :disabled="!preview.rows.length"
          @click="runImport"
        >
          {{ $t('phase7.nocoAi.smartImportRunBtn', { count: preview.rows.length }) }}
        </a-button>
      </div>

      <!-- Detected Columns -->
      <div class="space-y-1.5">
        <div class="text-[11px] font-semibold uppercase tracking-wide" :style="{ color: 'var(--nc-text-muted)' }">
          {{ $t('phase7.nocoAi.smartImportDetectedFields') }} ({{ preview.fields.length }})
        </div>
        <div class="flex flex-wrap gap-1.5">
          <span
            v-for="f in preview.fields"
            :key="f.title"
            class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11.5px] font-medium border"
            :style="{
              backgroundColor: 'var(--nc-bg-elevated)',
              borderColor: 'var(--nc-border-subtle)',
              color: 'var(--nc-text-primary)',
            }"
          >
            <span>{{ f.title }}</span>
            <span
              class="px-1.5 py-0.2 rounded-full text-[10px] font-mono"
              :style="badgeStyleForUidt(f.uidt)"
            >
              {{ f.uidt }}
            </span>
          </span>
        </div>
      </div>

      <!-- Preview Table -->
      <div class="space-y-1.5">
        <div class="text-[11px] font-semibold uppercase tracking-wide" :style="{ color: 'var(--nc-text-muted)' }">
          {{ $t('phase7.nocoAi.smartImportPreviewRows') }} ({{ preview.rows.length }})
        </div>
        <div
          class="overflow-x-auto rounded-[6px] border"
          :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-elevated)' }"
        >
          <table class="w-full border-collapse text-left text-[12px]">
            <thead>
              <tr :style="{ backgroundColor: 'var(--nc-bg-subtler)' }">
                <th
                  v-for="f in preview.fields"
                  :key="f.title"
                  class="px-3 py-2 font-semibold border-b whitespace-nowrap"
                  :style="{ borderColor: 'var(--nc-border-subtle)' }"
                >
                  {{ f.title }}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="(row, rIdx) in preview.rows"
                :key="rIdx"
                class="border-b last:border-b-0"
                :style="{ borderColor: 'var(--nc-border-subtle)' }"
              >
                <td
                  v-for="f in preview.fields"
                  :key="f.title"
                  class="px-3 py-2 whitespace-nowrap"
                >
                  <span
                    v-if="f.uidt === 'SingleSelect' && row[f.title]"
                    class="inline-block px-2.5 py-0.5 rounded-full text-[11.5px] font-medium"
                    :style="{ backgroundColor: optionColor(f, row[f.title]), color: '#1D1F25' }"
                  >
                    {{ row[f.title] }}
                  </span>
                  <span v-else-if="f.uidt === 'Currency' && typeof row[f.title] === 'number'" class="tabular-nums font-medium">
                    {{ row[f.title].toLocaleString() }}
                  </span>
                  <span v-else>{{ row[f.title] ?? '' }}</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { AiSmartImportFieldSpec, AiSmartImportResult } from '@nc/shared';
import { message } from 'ant-design-vue';
import { Sparkles } from 'lucide-vue-next';

const { t, locale } = useI18n();
const api = useApi();
const baseStore = useBaseStore();
const uiStore = useUiStore();

const tableTitle = ref('');
const rawText = ref('');
const previewing = ref(false);
const importing = ref(false);
const preview = ref<AiSmartImportResult | null>(null);

function loadSampleText() {
  if (locale.value === 'vi') {
    tableTitle.value = 'Đơn hàng Zalo Tháng 12';
    rawText.value = [
      '1. Anh Nam 0901234567 - 2 áo thun polo - 450k - Đã cọc',
      '2. Chị Lan 0912345678 - 1 váy linen kem - 680k - Chờ giao',
      '3. Minh Tuấn 0938777888 - 3 quần jean slim - 1.250.000đ - Hoàn thành',
      '4. Thu Hương 0977555666 - 2 túi tote canvas - 320k - Đang giao',
    ].join('\n');
  } else {
    tableTitle.value = 'Incoming Orders';
    rawText.value = [
      '1. Alex Tran 0901234567 - 2 Wireless Keyboards - $240 - Paid',
      '2. Sarah Lin 0912345678 - 1 Studio Monitor Stand - $120 - Pending',
      '3. David Nguyen 0938777888 - 3 USB-C Hubs - $195 - Shipped',
      '4. Mai Pham 0977555666 - 2 Desk Lamps - $150 - Delivered',
    ].join('\n');
  }
}

function badgeStyleForUidt(uidt: string) {
  switch (uidt) {
    case 'Currency':
    case 'Number':
      return { backgroundColor: 'var(--at-green-light2)', color: '#1D1F25' };
    case 'SingleSelect':
      return { backgroundColor: 'var(--at-purple-light2)', color: '#1D1F25' };
    case 'PhoneNumber':
      return { backgroundColor: 'var(--at-cyan-light2)', color: '#1D1F25' };
    case 'Date':
      return { backgroundColor: 'var(--at-orange-light2)', color: '#1D1F25' };
    default:
      return { backgroundColor: 'var(--at-blue-light2)', color: '#1D1F25' };
  }
}

function optionColor(field: AiSmartImportFieldSpec, value: string): string {
  const found = field.options?.find((o) => o.title === value);
  return found?.color || '#D1E2FF';
}

async function runPreview() {
  const bid = baseStore.currentBase?.id;
  if (!bid || !rawText.value.trim()) return;
  previewing.value = true;
  try {
    const res = await api.post<AiSmartImportResult>(`/api/v1/bases/${bid}/ai/smart-import`, {
      rawText: rawText.value.trim(),
      ...(tableTitle.value.trim() ? { tableTitle: tableTitle.value.trim() } : {}),
      previewOnly: true,
    });
    preview.value = res;
    if (!tableTitle.value.trim() && res.tableTitle) {
      tableTitle.value = res.tableTitle;
    }
  } catch (e: any) {
    message.error(e?.data?.message || e?.message || 'Preview failed');
  } finally {
    previewing.value = false;
  }
}

async function runImport() {
  const bid = baseStore.currentBase?.id;
  const wid = baseStore.currentBase?.workspace_id;
  if (!bid || !wid || !rawText.value.trim()) return;
  importing.value = true;
  try {
    const res = await api.post<AiSmartImportResult>(`/api/v1/bases/${bid}/ai/smart-import`, {
      rawText: rawText.value.trim(),
      ...(tableTitle.value.trim() ? { tableTitle: tableTitle.value.trim() } : {}),
      previewOnly: false,
    });
    await baseStore.loadBase(wid, bid);
    if (res.createdTable?.id) {
      const sec = baseStore.sections.find(
        (s) => s.entity_type === 'table' && s.entity_id === res.createdTable?.id,
      );
      if (sec) {
        baseStore.activeSectionId = sec.id;
      }
    }
    message.success(
      t('phase7.nocoAi.smartImportSuccess', {
        count: res.insertedCount,
        table: res.createdTable?.title || res.tableTitle,
      }),
    );
    uiStore.tableToolsOpen = false;
  } catch (e: any) {
    message.error(e?.data?.message || e?.message || 'Smart import failed');
  } finally {
    importing.value = false;
  }
}
</script>
