<template>
  <div
    class="rt-interface-page-toolbar px-5 pt-4 pb-3 border-b space-y-2.5 shrink-0"
    :style="{
      backgroundColor: 'var(--nc-bg-elevated)',
      borderColor: 'var(--nc-border-subtle)',
    }"
  >
    <!-- Primary Row: Clean 22px Bold Page Title + Inline Action Controls -->
    <div class="flex items-center justify-between flex-wrap gap-3">
      <h2
        class="text-[22px] font-bold leading-tight m-0 truncate"
        :style="{ color: 'var(--nc-text-primary)' }"
      >
        {{ pageTitle || $t('interfaces.untitledPage') }}
      </h2>

      <div class="flex items-center flex-wrap gap-2 text-[12.5px]">
        <!-- Live Search -->
        <a-input
          v-if="showDataControls && config.allowSearch !== false"
          :value="search"
          size="small"
          class="rt-iface-search-input"
          style="width: 196px"
          :placeholder="$t('common.search')"
          allow-clear
          @update:value="(v: string) => $emit('update:search', v)"
        >
          <template #prefix>
            <Search class="w-3.5 h-3.5 opacity-50" />
          </template>
        </a-input>

        <!-- Quick Filter Popover -->
        <a-popover
          v-if="showDataControls && config.allowFilter !== false && fields.length > 0"
          trigger="click"
          placement="bottomRight"
        >
          <template #content>
            <div class="w-[260px] space-y-2.5 text-[12.5px]">
              <div class="font-semibold">{{ $t('interfaces.toolbar.quickFilter') }}</div>
              <div>
                <label class="block text-[11.5px] opacity-70 mb-1">
                  {{ $t('interfaces.toolbar.filterField') }}
                </label>
                <a-select
                  :value="quickFilterField || undefined"
                  size="small"
                  style="width: 100%"
                  allow-clear
                  @change="(v: any) => $emit('update:quickFilterField', v ? String(v) : '')"
                >
                  <a-select-option v-for="f in fields" :key="f.id" :value="f.title">
                    {{ f.title }}
                  </a-select-option>
                </a-select>
              </div>
              <div>
                <a-input
                  :value="quickFilterValue"
                  size="small"
                  :placeholder="$t('interfaces.toolbar.filterValuePlaceholder')"
                  allow-clear
                  @update:value="(v: string) => $emit('update:quickFilterValue', v)"
                />
              </div>
              <div v-if="quickFilterField || quickFilterValue" class="flex justify-end">
                <a-button
                  size="small"
                  type="link"
                  @click="
                    $emit('update:quickFilterField', '');
                    $emit('update:quickFilterValue', '');
                  "
                >
                  {{ $t('interfaces.toolbar.clearFilters') }}
                </a-button>
              </div>
            </div>
          </template>
          <a-button
            size="small"
            class="rt-iface-filter-btn flex items-center gap-1"
            :type="quickFilterValue ? 'primary' : 'default'"
          >
            <Filter class="w-3.5 h-3.5" />
            <span>{{ $t('interfaces.toolbar.quickFilter') }}</span>
          </a-button>
        </a-popover>

        <!-- Sort Popover -->
        <a-popover
          v-if="showDataControls && config.allowSort !== false && fields.length > 0"
          trigger="click"
          placement="bottomRight"
        >
          <template #content>
            <div class="w-[240px] space-y-2.5 text-[12.5px]">
              <div class="font-semibold">{{ $t('interfaces.toolbar.sortBy') }}</div>
              <a-select
                :value="sortField || undefined"
                size="small"
                style="width: 100%"
                allow-clear
                :placeholder="$t('interfaces.toolbar.sortNone')"
                @change="(v: any) => $emit('update:sortField', v ? String(v) : '')"
              >
                <a-select-option v-for="f in fields" :key="f.id" :value="f.title">
                  {{ f.title }}
                </a-select-option>
              </a-select>
              <a-segmented
                v-if="sortField"
                :value="sortDir"
                size="small"
                block
                :options="[
                  { label: $t('interfaces.toolbar.sortAsc'), value: 'asc' },
                  { label: $t('interfaces.toolbar.sortDesc'), value: 'desc' },
                ]"
                @change="(v: any) => $emit('update:sortDir', v === 'desc' ? 'desc' : 'asc')"
              />
            </div>
          </template>
          <a-button
            size="small"
            class="rt-iface-sort-btn flex items-center gap-1"
            :type="sortField ? 'primary' : 'default'"
          >
            <ArrowUpDown class="w-3.5 h-3.5" />
            <span>{{ $t('studio5.actionSort') }}</span>
          </a-button>
        </a-popover>

        <!-- Print Button -->
        <a-button
          v-if="config.allowPrint"
          size="small"
          class="rt-iface-print-btn flex items-center gap-1"
          @click="handlePrint"
        >
          <Printer class="w-3.5 h-3.5" />
          <span>{{ $t('interfaces.toolbar.print') }}</span>
        </a-button>

        <!-- Export CSV & PDF Buttons -->
        <template v-if="showDataControls && config.allowCsvExport && hasSourceTable">
          <a-button
            size="small"
            class="rt-iface-export-csv-btn flex items-center gap-1"
            :loading="exportingFmt === 'csv'"
            @click="$emit('export', 'csv')"
          >
            <Download class="w-3.5 h-3.5" />
            <span>{{ $t('interfaces.toolbar.exportCsv') }}</span>
          </a-button>
          <a-button
            size="small"
            class="rt-iface-export-pdf-btn flex items-center gap-1"
            :loading="exportingFmt === 'pdf'"
            @click="$emit('export', 'pdf')"
          >
            <FileDown class="w-3.5 h-3.5" />
            <span>{{ $t('interfaces.toolbar.exportPdf') }}</span>
          </a-button>
        </template>

        <!-- + Add Record Button -->
        <a-button
          v-if="showDataControls && config.allowAddForm !== false && !readOnly && hasSourceTable"
          size="small"
          type="primary"
          class="rt-iface-add-record-btn flex items-center gap-1"
          @click="$emit('add-record')"
        >
          <Plus class="w-3.5 h-3.5" />
          <span>{{ $t('interfaces.toolbar.addRecord') }}</span>
        </a-button>
      </div>
    </div>

    <!-- User Filters Row: Tabs (Thẻ tab) OR Dropdown (Thả xuống) -->
    <div
      v-if="showDataControls && primarySelectField && (config.userFilters === 'tabs' || config.userFilters === 'dropdown')"
      class="rt-iface-user-filters flex items-center flex-wrap gap-1.5 pt-0.5"
    >
      <!-- Tabs Mode -->
      <template v-if="config.userFilters === 'tabs'">
        <button
          type="button"
          class="rt-iface-filter-tab h-[28px] px-3 rounded-full border text-[12.5px] font-medium cursor-pointer transition-colors flex items-center gap-1.5"
          :style="
            !userFilterValue
              ? { backgroundColor: '#166EE1', borderColor: '#166EE1', color: '#FFFFFF' }
              : {
                  backgroundColor: 'var(--nc-bg-subtler)',
                  borderColor: 'var(--nc-border-subtle)',
                  color: 'var(--nc-text-secondary)',
                }
          "
          @click="$emit('update:userFilterValue', '')"
        >
          <span>{{ $t('interfaces.toolbar.allRecords') }}</span>
          <span class="opacity-75 text-[11.5px] tabular-nums">{{ totalCount }}</span>
        </button>

        <button
          v-for="opt in selectOptions"
          :key="opt.title"
          type="button"
          class="rt-iface-filter-tab h-[28px] px-3 rounded-full border text-[12.5px] font-medium cursor-pointer transition-all flex items-center gap-1.5"
          :style="
            userFilterValue === opt.title
              ? {
                  ...opt.pillStyle,
                  borderColor: '#166EE1',
                  boxShadow: '0 0 0 1px #166EE1',
                }
              : {
                  backgroundColor: 'var(--nc-bg-elevated)',
                  borderColor: 'var(--nc-border-subtle)',
                  color: 'var(--nc-text-primary)',
                }
          "
          @click="$emit('update:userFilterValue', userFilterValue === opt.title ? '' : opt.title)"
        >
          <span
            class="w-2 h-2 rounded-full shrink-0"
            :style="{ backgroundColor: opt.pillStyle.backgroundColor || '#166EE1' }"
          />
          <span>{{ opt.title }}</span>
          <span class="opacity-65 text-[11.5px] tabular-nums">{{ opt.count }}</span>
        </button>
      </template>

      <!-- Dropdown Mode -->
      <div v-else-if="config.userFilters === 'dropdown'" class="flex items-center gap-2 text-[12.5px]">
        <span :style="{ color: 'var(--nc-text-muted)' }">
          {{ $t('interfaces.toolbar.filterByField', { field: primarySelectField.title }) }}:
        </span>
        <a-select
          :value="userFilterValue || undefined"
          size="small"
          class="rt-iface-filter-dropdown"
          style="min-width: 190px"
          allow-clear
          :placeholder="$t('interfaces.toolbar.allRecords')"
          @change="(v: any) => $emit('update:userFilterValue', v ? String(v) : '')"
        >
          <a-select-option v-for="opt in selectOptions" :key="opt.title" :value="opt.title">
            {{ opt.title }} ({{ opt.count }})
          </a-select-option>
        </a-select>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ArrowUpDown, Download, FileDown, Filter, Plus, Printer, Search } from 'lucide-vue-next';
import { UITypes, type FieldDto, type RecordDto } from '@nc/shared';
import { resolveSelectOptionStyle } from '~/utils/cellFormat';

const props = defineProps<{
  pageTitle: string;
  layout: string;
  config: Record<string, any>;
  fields: FieldDto[];
  records: RecordDto[];
  hasSourceTable: boolean;
  readOnly: boolean;
  search: string;
  userFilterValue: string;
  quickFilterField: string;
  quickFilterValue: string;
  sortField: string;
  sortDir: 'asc' | 'desc';
  exportingFmt: 'csv' | 'pdf' | null;
}>();

defineEmits<{
  'update:search': [val: string];
  'update:userFilterValue': [val: string];
  'update:quickFilterField': [val: string];
  'update:quickFilterValue': [val: string];
  'update:sortField': [val: string];
  'update:sortDir': [val: 'asc' | 'desc'];
  'add-record': [];
  export: [format: 'csv' | 'pdf'];
}>();

const showDataControls = computed(
  () => !['dashboard', 'overview', 'form'].includes(props.layout),
);

const totalCount = computed(() => props.records.length);

const primarySelectField = computed(
  () =>
    props.fields.find((f) => f.uidt === UITypes.SingleSelect) ||
    props.fields.find((f) => f.uidt === UITypes.MultiSelect) ||
    null,
);

const selectOptions = computed(() => {
  const f = primarySelectField.value;
  if (!f) return [];
  const opts = (f.options_json?.options || []) as Array<{ title: string }>;
  const titles =
    opts.length > 0
      ? opts.map((o) => o.title)
      : Array.from(
          new Set(
            props.records
              .flatMap((r) => {
                const v = r[f.title];
                return Array.isArray(v) ? v : v ? [String(v)] : [];
              })
              .filter(Boolean),
          ),
        );

  return titles.map((title) => {
    const count = props.records.filter((r) => {
      const v = r[f.title];
      return Array.isArray(v) ? v.includes(title) : String(v ?? '') === title;
    }).length;
    return {
      title,
      count,
      pillStyle: resolveSelectOptionStyle(f, title),
    };
  });
});

function handlePrint() {
  if (import.meta.client) {
    window.print();
  }
}
</script>
