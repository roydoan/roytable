<template>
  <div class="rt-record-review flex-1 min-h-0 flex overflow-hidden">
    <!-- Left Record List Pane (359px in Preview, 290px in Edit) -->
    <aside
      class="rt-rr-list-pane shrink-0 border-r flex flex-col overflow-hidden transition-all"
      :class="[
        previewEnabled ? 'w-[359px]' : 'w-[290px]',
        !previewEnabled && selectedRegion === 'list' ? 'ring-2 ring-inset ring-[#166EE1]' : '',
      ]"
      :style="{
        backgroundColor: 'var(--nc-bg-elevated)',
        borderColor: 'var(--nc-grid-line)',
      }"
      @click="!previewEnabled && $emit('select-list')"
    >
      <!-- Compact Header: Page Title + Filter/Sort Icons -->
      <div class="px-4 pt-4 pb-2.5 space-y-2.5 shrink-0">
        <div class="flex items-center justify-between gap-2">
          <h3
            class="text-[15px] font-semibold m-0 truncate"
            :style="{ color: 'var(--nc-text-primary)' }"
          >
            {{ activePage.title || $t('interfaces.untitledPage') }}
          </h3>

          <div class="flex items-center gap-1 shrink-0" @click.stop>
            <!-- Quick Filter Popover -->
            <a-popover
              v-if="config.allowFilter !== false && selectField"
              trigger="click"
              placement="bottomRight"
            >
              <template #content>
                <div class="w-[210px] space-y-2 text-[12.5px]">
                  <div class="font-semibold">{{ $t('interfaces.toolbar.quickFilter') }}</div>
                  <a-select
                    v-model:value="localFilterVal"
                    size="small"
                    style="width: 100%"
                    allow-clear
                    :placeholder="$t('interfaces.toolbar.allRecords')"
                  >
                    <a-select-option
                      v-for="opt in selectFieldOptions"
                      :key="opt"
                      :value="opt"
                    >
                      {{ opt }}
                    </a-select-option>
                  </a-select>
                </div>
              </template>
              <button
                type="button"
                class="w-7 h-7 rounded-[5px] border-0 bg-transparent hover:bg-[var(--nc-hover-bg)] flex items-center justify-center cursor-pointer"
                :style="{ color: localFilterVal ? '#166EE1' : 'var(--nc-text-secondary)' }"
                :title="$t('interfaces.toolbar.quickFilter')"
              >
                <Filter class="w-3.5 h-3.5" />
              </button>
            </a-popover>

            <!-- Quick Sort Toggle -->
            <button
              v-if="config.allowSort !== false"
              type="button"
              class="w-7 h-7 rounded-[5px] border-0 bg-transparent hover:bg-[var(--nc-hover-bg)] flex items-center justify-center cursor-pointer"
              :style="{ color: localSortDir ? '#166EE1' : 'var(--nc-text-secondary)' }"
              :title="$t('studio5.actionSort')"
              @click="cycleSort"
            >
              <ArrowUpDown class="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <!-- Rounded Search Input (#F3F4F6) -->
        <div
          v-if="config.allowSearch !== false"
          class="flex items-center gap-2 h-[34px] px-3 rounded-[6px]"
          :style="{ backgroundColor: 'var(--nc-bg-subtler)' }"
          @click.stop
        >
          <Search class="w-3.5 h-3.5 shrink-0 opacity-50" />
          <input
            v-model="localSearch"
            type="text"
            :placeholder="$t('interfaces.recordReview.searchPlaceholder')"
            class="flex-1 min-w-0 bg-transparent border-0 outline-none text-[13px]"
            :style="{ color: 'var(--nc-text-primary)' }"
          />
          <button
            v-if="localSearch"
            type="button"
            class="border-0 bg-transparent p-0 cursor-pointer opacity-55 hover:opacity-100 text-[12px]"
            @click="localSearch = ''"
          >
            ×
          </button>
        </div>
      </div>

      <!-- Crisp Record List Items (Grouped when groupByField is set, or flat; NO ID #N text) -->
      <div class="flex-1 overflow-y-auto">
        <template v-if="groupedRecordSections">
          <div v-for="grp in groupedRecordSections" :key="grp.key">
            <div
              class="px-4 py-1.5 text-[11.5px] font-semibold flex items-center justify-between border-y sticky top-0 z-10"
              :style="{
                backgroundColor: 'var(--nc-bg-subtler)',
                borderColor: 'var(--nc-border-subtle)',
                color: 'var(--nc-text-secondary)',
              }"
            >
              <span
                v-if="groupByFieldObj && groupByFieldObj.uidt === UITypes.SingleSelect && grp.value"
                class="h-[20px] px-2 rounded-full text-[11.5px] font-medium inline-flex items-center"
                :style="resolveSelectOptionStyle(groupByFieldObj, grp.value)"
              >
                {{ grp.value }}
              </span>
              <span v-else>{{ grp.value || $t('interfaces.layoutPicker.emptyGroupLabel') }}</span>
              <span class="opacity-65 tabular-nums">{{ grp.records.length }}</span>
            </div>
            <div class="divide-y" :style="{ borderColor: 'var(--nc-border-subtle)' }">
              <div
                v-for="r in grp.records"
                :key="r.id"
                class="rt-rr-list-item px-4 py-3 cursor-pointer transition-colors space-y-1.5"
                :style="{
                  backgroundColor:
                    activeRecord?.id === r.id
                      ? 'var(--nc-sidebar-active-bg, #EFF6FF)'
                      : 'transparent',
                  borderColor: 'var(--nc-border-subtle)',
                }"
                @click.stop="selectRecord(r)"
              >
                <div
                  class="text-[14px] font-semibold leading-snug truncate"
                  :style="{ color: 'var(--nc-text-primary)' }"
                >
                  {{ r[titleFieldTitle] || $t('ux7.unnamedRecord') }}
                </div>
                <div v-if="field1Obj && hasDisplayValue(r[field1Obj.title])" class="flex flex-wrap items-center gap-1">
                  <span
                    v-if="field1Obj.uidt === UITypes.SingleSelect"
                    class="h-[22px] px-2.5 rounded-full text-[12px] font-medium inline-flex items-center truncate max-w-full"
                    :style="resolveSelectOptionStyle(field1Obj, r[field1Obj.title])"
                  >
                    {{ formatCellDisplay(r[field1Obj.title], field1Obj.uidt, field1Obj) }}
                  </span>
                  <span
                    v-else
                    class="text-[12.5px] truncate"
                    :style="{ color: 'var(--nc-text-secondary)' }"
                  >
                    {{ formatCellDisplay(r[field1Obj.title], field1Obj.uidt, field1Obj) }}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </template>

        <div v-else class="divide-y" :style="{ borderColor: 'var(--nc-border-subtle)' }">
          <div
            v-for="r in displayedRecords"
            :key="r.id"
            class="rt-rr-list-item px-4 py-3 cursor-pointer transition-colors space-y-1.5"
            :style="{
              backgroundColor:
                activeRecord?.id === r.id
                  ? 'var(--nc-sidebar-active-bg, #EFF6FF)'
                  : 'transparent',
              borderColor: 'var(--nc-border-subtle)',
            }"
            @click.stop="selectRecord(r)"
          >
            <div
              class="text-[14px] font-semibold leading-snug truncate"
              :style="{ color: 'var(--nc-text-primary)' }"
            >
              {{ r[titleFieldTitle] || $t('ux7.unnamedRecord') }}
            </div>

            <!-- Configured Field 1 (Default: Status pastel pill) -->
            <div v-if="field1Obj && hasDisplayValue(r[field1Obj.title])" class="flex flex-wrap items-center gap-1">
              <span
                v-if="field1Obj.uidt === UITypes.SingleSelect"
                class="h-[22px] px-2.5 rounded-full text-[12px] font-medium inline-flex items-center truncate max-w-full"
                :style="resolveSelectOptionStyle(field1Obj, r[field1Obj.title])"
              >
                {{ formatCellDisplay(r[field1Obj.title], field1Obj.uidt, field1Obj) }}
              </span>
              <CommonRoyCheckbox
                v-else-if="field1Obj.uidt === UITypes.Checkbox"
                :checked="Boolean(r[field1Obj.title])"
                readonly
              />
              <span
                v-else
                class="text-[12.5px] truncate"
                :style="{ color: 'var(--nc-text-secondary)' }"
              >
                {{ formatCellDisplay(r[field1Obj.title], field1Obj.uidt, field1Obj) }}
              </span>
            </div>

            <!-- Optional Field 2 -->
            <div v-if="field2Obj && hasDisplayValue(r[field2Obj.title])" class="flex flex-wrap items-center gap-1">
              <span
                v-if="field2Obj.uidt === UITypes.SingleSelect"
                class="h-[20px] px-2 rounded-full text-[11.5px] font-medium inline-flex items-center truncate max-w-full"
                :style="resolveSelectOptionStyle(field2Obj, r[field2Obj.title])"
              >
                {{ formatCellDisplay(r[field2Obj.title], field2Obj.uidt, field2Obj) }}
              </span>
              <span
                v-else
                class="text-[12px] truncate"
                :style="{ color: 'var(--nc-text-muted)' }"
              >
                {{ formatCellDisplay(r[field2Obj.title], field2Obj.uidt, field2Obj) }}
              </span>
            </div>
          </div>
        </div>

        <div
          v-if="displayedRecords.length === 0"
          class="py-12 px-4 text-center text-[13px]"
          :style="{ color: 'var(--nc-text-muted)' }"
        >
          {{ $t('common.empty') }}
        </div>
      </div>
    </aside>

    <!-- Right Detail Pane (padding: 24px 60px, #FFFFFF bg) -->
    <section
      class="rt-rr-detail-pane flex-1 min-w-0 overflow-y-auto"
      :style="{
        backgroundColor: 'var(--nc-bg-elevated)',
        padding: '24px 60px',
      }"
    >
      <template v-if="activeRecord">
        <!-- Top ↑ ↓ Stepper Buttons -->
        <div class="flex items-center gap-1.5 mb-5">
          <button
            type="button"
            class="rt-rr-prev-btn w-7 h-7 rounded-[5px] border-0 bg-transparent hover:bg-[var(--nc-hover-bg)] flex items-center justify-center cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            :style="{ color: 'var(--nc-text-secondary)' }"
            :disabled="activeIndex <= 0"
            :title="$t('interfaces.recordReview.prevRecord')"
            @click="stepRecord(-1)"
          >
            <ChevronUp class="w-4 h-4" />
          </button>
          <button
            type="button"
            class="rt-rr-next-btn w-7 h-7 rounded-[5px] border-0 bg-transparent hover:bg-[var(--nc-hover-bg)] flex items-center justify-center cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            :style="{ color: 'var(--nc-text-secondary)' }"
            :disabled="activeIndex < 0 || activeIndex >= displayedRecords.length - 1"
            :title="$t('interfaces.recordReview.nextRecord')"
            @click="stepRecord(1)"
          >
            <ChevronDown class="w-4 h-4" />
          </button>
        </div>

        <!-- Bold 28px Record Title + Clean Horizontal Divider -->
        <h1
          class="rt-rr-record-title text-[28px] font-bold leading-tight m-0 pb-5 mb-6 border-b"
          :style="{
            color: 'var(--nc-text-primary)',
            borderColor: 'var(--nc-border-subtle)',
          }"
        >
          {{ activeRecord[titleFieldTitle] || $t('ux7.unnamedRecord') }}
        </h1>

        <!-- Field Group Container (Dashed border in Edit mode + Floating Blue "+" below) -->
        <div
          class="relative max-w-[820px]"
          :class="
            !previewEnabled
              ? 'p-3 -mx-3 rounded-[8px] border border-dashed'
              : ''
          "
          :style="
            !previewEnabled
              ? { borderColor: 'rgba(22, 110, 225, 0.35)' }
              : {}
          "
        >
          <div class="space-y-1">
            <div
              v-for="item in visibleDetailFieldItems"
              :key="item.field.id"
              class="rt-rr-field-row grid grid-cols-[180px_1fr] gap-4 items-start px-3 py-2.5 rounded-[6px] transition-all"
              :class="[
                !previewEnabled ? 'cursor-pointer hover:bg-[var(--nc-hover-bg)]' : '',
                !previewEnabled && selectedFieldId === item.field.id
                  ? 'ring-2 ring-[#166EE1] bg-[rgba(22,110,225,0.03)]'
                  : '',
              ]"
              @click="!previewEnabled && $emit('select-field', item.field.id)"
            >
              <!-- Left 180px Muted Label -->
              <div class="pt-0.5 min-w-0">
                <div
                  class="text-[13px] font-medium leading-snug break-words"
                  :style="{ color: 'var(--nc-text-secondary)' }"
                >
                  {{ item.cfg.label || item.field.title }}
                </div>
                <div
                  v-if="item.cfg.showHelperText && item.cfg.helperText"
                  class="text-[11.5px] mt-0.5 leading-snug"
                  :style="{ color: 'var(--nc-text-muted)' }"
                >
                  {{ item.cfg.helperText }}
                </div>
              </div>

              <!-- Right Value (Read-only OR Inline Editable when allowInlineEdit is enabled) -->
              <div
                class="min-w-0 flex flex-wrap items-center gap-1.5"
                :class="item.cfg.size === 'large' ? 'text-[16px]' : 'text-[13.5px]'"
                @click="item.canEdit ? $event.stopPropagation() : undefined"
              >
                <!-- Checkbox -->
                <CommonRoyCheckbox
                  v-if="item.field.uidt === UITypes.Checkbox"
                  :checked="Boolean(activeRecord[item.field.title])"
                  :readonly="!item.canEdit"
                  @toggle="(v) => item.canEdit && activeRecord && $emit('cell-change', activeRecord.id, item.field.title, v)"
                />

                <!-- SingleSelect (Inline dropdown when editable, pastel pill otherwise) -->
                <template v-else-if="item.field.uidt === UITypes.SingleSelect">
                  <a-select
                    v-if="item.canEdit"
                    :value="activeRecord[item.field.title] || undefined"
                    size="small"
                    style="min-width: 170px"
                    allow-clear
                    @change="(val: any) => activeRecord && $emit('cell-change', activeRecord.id, item.field.title, val ?? null)"
                  >
                    <a-select-option
                      v-for="opt in item.field.options_json?.options || []"
                      :key="opt.id || opt.title"
                      :value="opt.title"
                    >
                      {{ opt.title }}
                    </a-select-option>
                  </a-select>
                  <span
                    v-else-if="activeRecord[item.field.title]"
                    class="h-[24px] px-3 rounded-full font-medium inline-flex items-center truncate max-w-full"
                    :class="item.cfg.size === 'large' ? 'text-[13.5px]' : 'text-[12.5px]'"
                    :style="resolveSelectOptionStyle(item.field, activeRecord[item.field.title])"
                  >
                    {{ formatCellDisplay(activeRecord[item.field.title], item.field.uidt, item.field) }}
                  </span>
                  <span v-else class="opacity-45">—</span>
                </template>

                <!-- MultiSelect -->
                <template v-else-if="item.field.uidt === UITypes.MultiSelect">
                  <template v-if="asMultiList(activeRecord[item.field.title]).length > 0">
                    <span
                      v-for="tag in asMultiList(activeRecord[item.field.title])"
                      :key="tag"
                      class="h-[24px] px-3 rounded-full text-[12.5px] font-medium inline-flex items-center"
                      :style="resolveSelectOptionStyle(item.field, tag)"
                    >
                      {{ tag }}
                    </span>
                  </template>
                  <span v-else class="opacity-45">—</span>
                </template>

                <!-- URL -->
                <a
                  v-else-if="item.field.uidt === UITypes.URL && activeRecord[item.field.title] && !item.canEdit"
                  :href="String(activeRecord[item.field.title])"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="text-[#166EE1] hover:underline break-all"
                  @click.stop
                >
                  {{ activeRecord[item.field.title] }}
                </a>

                <!-- Inline Editable Text / Number / Date -->
                <input
                  v-else-if="item.canEdit"
                  :value="activeRecord[item.field.title] ?? ''"
                  :type="item.field.uidt === UITypes.Date ? 'date' : 'text'"
                  class="w-full max-w-[420px] h-[30px] px-2 rounded-[5px] border bg-transparent outline-none focus:border-[#166EE1]"
                  :style="{
                    borderColor: 'var(--nc-border-subtle)',
                    color: 'var(--nc-text-primary)',
                  }"
                  @change="activeRecord && $emit('cell-change', activeRecord.id, item.field.title, ($event.target as HTMLInputElement).value)"
                />

                <!-- Default Formatted Value (auto-linkified for URLs & emails) -->
                <span
                  v-else
                  class="leading-relaxed break-words"
                  :style="{ color: 'var(--nc-text-primary)' }"
                >
                  <CommonLinkifiedText
                    :text="formatCellDisplay(activeRecord[item.field.title], item.field.uidt, item.field)"
                    fallback="—"
                  />
                </span>
              </div>
            </div>
          </div>

          <!-- Floating Blue "+" Add Element Button (Edit Mode Only) -->
          <div
            v-if="!previewEnabled"
            class="flex justify-center -mb-6 mt-2"
          >
            <a-popover
              v-model:open="addPopoverOpen"
              trigger="click"
              placement="bottom"
            >
              <template #content>
                <div class="rt-rr-add-popover w-[260px] space-y-2 text-[13px]">
                  <a-input
                    v-model:value="addFieldSearch"
                    size="small"
                    :placeholder="$t('interfaces.recordReview.searchFieldPlaceholder')"
                    allow-clear
                  >
                    <template #prefix>
                      <Search class="w-3.5 h-3.5 opacity-50" />
                    </template>
                  </a-input>

                  <div class="max-h-[260px] overflow-y-auto space-y-0.5">
                    <button
                      v-for="f in availableAddFields"
                      :key="f.id"
                      type="button"
                      class="rt-rr-add-field-option w-full px-2.5 py-1.5 rounded-[5px] border-0 bg-transparent hover:bg-[var(--nc-hover-bg)] flex items-center gap-2 text-left cursor-pointer transition-colors"
                      :style="{ color: 'var(--nc-text-primary)' }"
                      @click="onPickAddField(f)"
                    >
                      <component :is="fieldTypeIcon(f.uidt)" class="w-3.5 h-3.5 shrink-0 opacity-65" />
                      <span class="truncate">{{ f.title }}</span>
                    </button>

                    <div
                      v-if="availableAddFields.length === 0"
                      class="py-4 text-center text-[12px]"
                      :style="{ color: 'var(--nc-text-muted)' }"
                    >
                      {{ $t('interfaces.recordReview.allFieldsAdded') }}
                    </div>
                  </div>
                </div>
              </template>
              <button
                type="button"
                class="rt-rr-add-element-btn w-7 h-7 rounded-full border-0 bg-[#166EE1] hover:bg-[#125AC0] text-white shadow-md flex items-center justify-center cursor-pointer transition-transform hover:scale-105"
                :title="$t('interfaces.recordReview.addElementTooltip')"
                :aria-label="$t('interfaces.recordReview.addElementTooltip')"
              >
                <Plus class="w-4 h-4" />
              </button>
            </a-popover>
          </div>
        </div>
      </template>

      <div
        v-else
        class="py-20 text-center text-[13.5px]"
        :style="{ color: 'var(--nc-text-muted)' }"
      >
        {{ $t('common.empty') }}
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import {
  AlignLeft,
  ArrowUpDown,
  Calendar,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  CircleDot,
  Filter,
  Hash,
  Link2,
  Paperclip,
  Plus,
  Search,
  Type,
  User,
} from 'lucide-vue-next';
import { UITypes, type ClassicAppPageDto, type FieldDto, type RecordDto } from '@nc/shared';
import { formatCellDisplay, resolveSelectOptionStyle } from '~/utils/cellFormat';

export interface DetailFieldConfig {
  fieldId: string;
  label?: string;
  size?: 'small' | 'large';
  showHelperText?: boolean;
  helperText?: string;
  allowInlineEdit?: boolean;
  visible?: boolean;
}

const props = defineProps<{
  activePage: ClassicAppPageDto;
  fields: FieldDto[];
  records: RecordDto[];
  previewEnabled: boolean;
  readOnly: boolean;
  selectedRegion: 'list' | 'field';
  selectedFieldId: string | null;
}>();

const emit = defineEmits<{
  'select-list': [];
  'select-field': [fieldId: string];
  'add-detail-field': [fieldId: string];
  'cell-change': [rowId: string | number, fieldTitle: string, value: any];
}>();

const config = computed(() => props.activePage.config_json || {});
const localSearch = ref('');
const localFilterVal = ref<string | undefined>(undefined);
const localSortDir = ref<'asc' | 'desc' | null>(null);
const activeRecordId = ref<string | number | null>(null);
const addPopoverOpen = ref(false);
const addFieldSearch = ref('');

const titleFieldObj = computed(() => {
  const configuredId = config.value.listTitleFieldId;
  if (configuredId) {
    const found = props.fields.find((f) => f.id === configuredId);
    if (found) return found;
  }
  return props.fields.find((f) => f.is_display_value) || props.fields[0] || null;
});

const titleFieldTitle = computed(() => titleFieldObj.value?.title || 'Title');

const selectField = computed(
  () => props.fields.find((f) => f.uidt === UITypes.SingleSelect) || null,
);

const selectFieldOptions = computed<string[]>(() => {
  const f = selectField.value;
  if (!f) return [];
  const opts = (f.options_json?.options || []) as Array<{ title: string }>;
  if (opts.length > 0) return opts.map((o) => o.title);
  return Array.from(new Set(props.records.map((r) => String(r[f.title] || '')).filter(Boolean)));
});

const field1Obj = computed(() => {
  const configuredId = config.value.listField1Id;
  if (configuredId === '__none__') return null;
  if (configuredId) {
    return props.fields.find((f) => f.id === configuredId) || null;
  }
  return selectField.value;
});

const field2Obj = computed(() => {
  const configuredId = config.value.listField2Id;
  if (!configuredId || configuredId === '__none__') return null;
  return props.fields.find((f) => f.id === configuredId) || null;
});

const displayedRecords = computed<RecordDto[]>(() => {
  let list = [...props.records];

  if (localFilterVal.value && selectField.value) {
    const t = selectField.value.title;
    list = list.filter((r) => String(r[t] ?? '') === localFilterVal.value);
  }

  if (localSearch.value.trim()) {
    const q = localSearch.value.trim().toLowerCase();
    list = list.filter((r) =>
      props.fields.some((f) => String(r[f.title] ?? '').toLowerCase().includes(q)),
    );
  }

  const sortByFieldId = config.value.sortByFieldId;
  const sortFieldTitle = sortByFieldId
    ? props.fields.find((f) => f.id === sortByFieldId)?.title || titleFieldTitle.value
    : titleFieldTitle.value;

  if (localSortDir.value) {
    const mult = localSortDir.value === 'desc' ? -1 : 1;
    list.sort((a, b) =>
      String(a[sortFieldTitle] ?? '').localeCompare(String(b[sortFieldTitle] ?? ''), undefined, {
        numeric: true,
      }) * mult,
    );
  }

  return list;
});

const groupByFieldObj = computed(() => {
  const title = config.value.groupByField;
  if (!title) return null;
  return props.fields.find((f) => f.title === title) || null;
});

const groupedRecordSections = computed(() => {
  const f = groupByFieldObj.value;
  if (!f) return null;
  const map = new Map<string, RecordDto[]>();
  for (const r of displayedRecords.value) {
    const raw = r[f.title];
    const key = raw === null || raw === undefined || raw === '' ? '' : String(raw);
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(r);
  }
  const keys = Array.from(map.keys());
  if (f.uidt === UITypes.SingleSelect) {
    const opts = (f.options_json?.options || []) as Array<{ title: string }>;
    const orderMap = new Map(opts.map((o, i) => [o.title, i]));
    keys.sort((a, b) => {
      if (a === '' && b !== '') return 1;
      if (b === '' && a !== '') return -1;
      return (orderMap.get(a) ?? 9999) - (orderMap.get(b) ?? 9999);
    });
  }
  return keys.map((k) => ({ key: k || '__empty__', value: k || null, records: map.get(k)! }));
});

const activeIndex = computed(() => {
  if (displayedRecords.value.length === 0) return -1;
  const idx = displayedRecords.value.findIndex((r) => String(r.id) === String(activeRecordId.value));
  return idx >= 0 ? idx : 0;
});

const activeRecord = computed<RecordDto | null>(() => {
  if (activeIndex.value < 0) return null;
  return displayedRecords.value[activeIndex.value] || null;
});

watch(
  displayedRecords,
  (list) => {
    if (list.length === 0) {
      activeRecordId.value = null;
      return;
    }
    if (!activeRecordId.value || !list.some((r) => String(r.id) === String(activeRecordId.value))) {
      activeRecordId.value = list[0].id;
    }
  },
  { immediate: true },
);

const detailFieldConfigs = computed<DetailFieldConfig[]>(() => {
  const saved = config.value.detailFields;
  if (Array.isArray(saved) && saved.length > 0) {
    return saved;
  }
  return props.fields
    .filter((f) => !f.is_system)
    .slice(0, 5)
    .map((f) => ({
      fieldId: f.id,
      size: 'small',
      showHelperText: false,
      helperText: '',
      allowInlineEdit: false,
      visible: true,
    }));
});

const visibleDetailFieldItems = computed(() => {
  const fieldMap = new Map(props.fields.map((f) => [f.id, f]));
  return detailFieldConfigs.value
    .map((cfg) => {
      const field = fieldMap.get(cfg.fieldId);
      if (!field) return null;
      if (cfg.visible === false && props.previewEnabled) return null;
      return {
        field,
        cfg,
        canEdit: Boolean(cfg.allowInlineEdit) && !props.readOnly && !field.is_computed && !field.is_system,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);
});

const availableAddFields = computed(() => {
  const existingIds = new Set(detailFieldConfigs.value.map((d) => d.fieldId));
  const q = addFieldSearch.value.trim().toLowerCase();
  return props.fields.filter((f) => {
    if (f.is_system) return false;
    if (existingIds.has(f.id)) return false;
    if (q && !f.title.toLowerCase().includes(q)) return false;
    return true;
  });
});

function selectRecord(r: RecordDto) {
  activeRecordId.value = r.id;
}

function stepRecord(delta: number) {
  const nextIdx = activeIndex.value + delta;
  if (nextIdx >= 0 && nextIdx < displayedRecords.value.length) {
    activeRecordId.value = displayedRecords.value[nextIdx].id;
  }
}

function cycleSort() {
  if (!localSortDir.value) localSortDir.value = 'asc';
  else if (localSortDir.value === 'asc') localSortDir.value = 'desc';
  else localSortDir.value = null;
}

function onPickAddField(field: FieldDto) {
  emit('add-detail-field', field.id);
  addPopoverOpen.value = false;
  addFieldSearch.value = '';
}

function hasDisplayValue(val: any): boolean {
  if (val === null || val === undefined || val === '') return false;
  if (Array.isArray(val) && val.length === 0) return false;
  return true;
}

function asMultiList(val: any): string[] {
  if (!val) return [];
  return (Array.isArray(val) ? val : [val]).map((x) => String(x)).filter(Boolean);
}

function fieldTypeIcon(uidt: UITypes) {
  switch (uidt) {
    case UITypes.Checkbox:
      return CheckSquare;
    case UITypes.SingleSelect:
    case UITypes.MultiSelect:
      return CircleDot;
    case UITypes.Date:
    case UITypes.DateTime:
      return Calendar;
    case UITypes.Number:
    case UITypes.Decimal:
    case UITypes.Currency:
    case UITypes.Percent:
      return Hash;
    case UITypes.LongText:
      return AlignLeft;
    case UITypes.URL:
      return Link2;
    case UITypes.Attachment:
      return Paperclip;
    case UITypes.User:
      return User;
    default:
      return Type;
  }
}
</script>
