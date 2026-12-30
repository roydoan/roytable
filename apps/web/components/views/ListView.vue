<template>
  <div
    class="nc-list-view flex-1 min-h-0 flex flex-col relative overflow-hidden"
    :style="{ backgroundColor: 'var(--nc-bg-elevated)' }"
  >
    <!-- Pure White Airy Airtable List Canvas (Zero heavy grey wrapper, zero redundant secondary bar) -->
    <div class="flex-1 overflow-auto px-7 pt-5 pb-24">
      <div class="min-w-max">
        <!-- Grouped Mode (Airtable Exact Hierarchy: Field Label -> Chevron + Pastel Pill + Count -> Left Guide Line -> Per-Group Headers -> Airy Rows -> + Thêm bản ghi) -->
        <template v-if="!parentFieldTitle && groups && groups.length > 0">
          <div class="space-y-7">
            <section
              v-for="grp in groups"
              :key="grp.key"
              class="nc-list-group transition-colors rounded-[6px]"
              :style="{
                backgroundColor: dragOverGroupKey === grp.key ? 'var(--nc-sidebar-active-bg)' : 'transparent',
              }"
              @dragover.prevent="onGroupDragOver(grp.key, $event)"
              @dragleave="onGroupDragLeave(grp.key)"
              @drop.prevent="onDropToGroup(grp)"
            >
              <!-- Small muted field label directly above the group pill -->
              <div
                class="nc-list-group-field-label pl-[26px] mb-1 text-[11px] font-medium leading-tight select-none"
                :style="{ color: 'var(--nc-text-muted)' }"
              >
                {{ resolveGroupFieldTitle(grp) }}
              </div>

              <!-- Group Header: Chevron + Exact Pastel Status Pill + Muted Count -->
              <div
                class="nc-list-group-header flex items-center gap-2 cursor-pointer select-none py-0.5"
                @click="toggleCollapse(`grp:${grp.key}`)"
              >
                <span
                  class="w-4 h-4 inline-flex items-center justify-center shrink-0"
                  :style="{ color: 'var(--nc-text-secondary)' }"
                >
                  <ChevronRight v-if="collapsed[`grp:${grp.key}`]" class="w-3.5 h-3.5" />
                  <ChevronDown v-else class="w-3.5 h-3.5" />
                </span>
                <span
                  v-if="isSelectGroup(grp) && !isEmptyGroupVal(grp.value)"
                  class="nc-list-group-pill h-[24px] px-3 rounded-full text-[13px] font-medium inline-flex items-center leading-none"
                  :style="groupPillStyle(grp)"
                >
                  {{ grp.value }}
                </span>
                <span
                  v-else
                  class="nc-list-group-pill h-[24px] px-3 rounded-full text-[13px] font-medium inline-flex items-center leading-none"
                  :style="{ backgroundColor: 'var(--nc-bg-subtle)', color: 'var(--nc-text-secondary)' }"
                >
                  {{ isEmptyGroupVal(grp.value) ? $t('ux6.emptyGroup') : grp.value }}
                </span>
                <span
                  class="text-[12.5px] font-normal tabular-nums"
                  :style="{ color: 'var(--nc-text-muted)' }"
                >
                  {{ grp.count }}
                </span>
              </div>

              <!-- Indented Group Body with Explicit Left Vertical Hierarchy Guide Line (stops right above + Thêm bản ghi) -->
              <div v-if="!collapsed[`grp:${grp.key}`]" class="mt-2">
                <div class="nc-list-guide-line ml-[7px] pl-[24px]">
                  <!-- Per-Group Subtle Column Headers -->
                  <div
                    class="nc-list-col-headers h-[34px] pb-1.5 flex items-center gap-4 text-[12px] font-medium select-none"
                    :style="{ color: 'var(--nc-text-muted)' }"
                  >
                    <div class="w-[290px] shrink-0 pl-1 truncate">{{ primaryFieldTitle }}</div>
                    <div
                      v-for="f in visibleColumns"
                      :key="`hdr-${grp.key}-${f.id}`"
                      class="shrink-0 truncate"
                      :class="
                        f.uidt === UITypes.Checkbox
                          ? 'text-center'
                          : [UITypes.Currency, UITypes.Number, UITypes.Decimal].includes(f.uidt)
                            ? 'text-right'
                            : 'text-left'
                      "
                      :style="{ width: `${columnWidthPx(f)}px` }"
                    >
                      {{ f.title }}
                    </div>
                  </div>

                  <!-- Airy 46px Rows with Explicit Horizontal Row Dividers -->
                  <div
                    v-for="rec in grp.records || []"
                    :key="rec.id"
                    :data-find-record-id="String(rec.id)"
                    draggable="true"
                    class="nc-list-row group h-[46px] flex items-center gap-4 text-[13.5px] hover:bg-[var(--nc-hover-bg)] transition-colors"
                    :style="{
                      backgroundColor: listRowFindBg(rec.id) || rowColors[String(rec.id)] || 'transparent',
                      opacity: draggingRowId === String(rec.id) ? 0.45 : 1,
                    }"
                  @dragstart="onRowDragStart($event, rec.id)"
                  @dragend="onRowDragEnd"
                  @contextmenu.prevent="(e) => emit('recordContextMenu', rec, e)"
                >
                  <!-- Primary Column: Subtle Hover '⋮⋮' + Editable Title ('Trống...' placeholder) + Hover 'Mở ›' -->
                  <div class="w-[290px] shrink-0 flex items-center gap-1 min-w-0 relative">
                    <span
                      class="nc-list-drag-handle -ml-4 opacity-0 group-hover:opacity-55 hover:!opacity-100 cursor-grab active:cursor-grabbing select-none text-[11px] w-3.5 text-center shrink-0"
                      title="Drag row"
                    >
                      ⋮⋮
                    </span>
                    <input
                      :value="rec[primaryFieldTitle] ?? ''"
                      :placeholder="$t('ux7.blankPlaceholder')"
                      class="flex-1 min-w-0 bg-transparent border border-transparent hover:border-[var(--nc-border-subtle)] focus:border-[#166EE1] rounded px-1 py-0.5 text-[13.5px] font-normal outline-none truncate placeholder:text-[#9CA3AF]"
                      :style="{ color: 'var(--nc-text-primary)' }"
                      @change="onInlineEdit(rec.id, primaryFieldTitle, ($event.target as HTMLInputElement).value)"
                    />
                    <button
                      type="button"
                      class="nc-list-open-btn opacity-0 group-hover:opacity-100 h-[22px] px-2 rounded-[4px] border text-[11px] font-medium cursor-pointer shrink-0 transition-opacity flex items-center gap-0.5"
                      :style="{
                        backgroundColor: 'var(--nc-bg-elevated)',
                        borderColor: 'var(--nc-border-subtle)',
                        color: 'var(--nc-text-secondary)',
                      }"
                      @click.stop="emit('expandRecord', rec)"
                    >
                      <span>{{ $t('ux6.openRecord') }}</span>
                      <span>›</span>
                    </button>
                  </div>

                  <!-- Aligned Typed Columns -->
                  <div
                    v-for="f in visibleColumns"
                    :key="`${rec.id}:${f.id}`"
                    class="shrink-0 flex items-center"
                    :class="
                      f.uidt === UITypes.Checkbox
                        ? 'justify-center'
                        : [UITypes.Currency, UITypes.Number, UITypes.Decimal].includes(f.uidt)
                          ? 'justify-end'
                          : 'justify-start'
                    "
                    :style="{ width: `${columnWidthPx(f)}px` }"
                  >
                    <!-- Unified Soft-Green Tinted RoyCheckbox -->
                    <CommonRoyCheckbox
                      v-if="f.uidt === UITypes.Checkbox"
                      class="nc-list-checkbox-btn"
                      :checked="Boolean(rec[f.title])"
                      @toggle="(v) => onInlineEdit(rec.id, f.title, v)"
                    />

                    <!-- SingleSelect Pastel Pill Dropdown -->
                    <a-dropdown v-else-if="f.uidt === UITypes.SingleSelect" trigger="click" placement="bottomLeft">
                      <button
                        type="button"
                        class="h-[22px] px-2.5 rounded-full border-0 text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer hover:opacity-85 transition-opacity max-w-full"
                        :style="
                          rec[f.title]
                            ? selectPillStyle(f, rec[f.title])
                            : { backgroundColor: 'transparent', color: 'var(--nc-text-muted)' }
                        "
                      >
                        <span class="truncate">{{ rec[f.title] || '—' }}</span>
                      </button>
                      <template #overlay>
                        <div
                          class="min-w-[140px] p-1.5 rounded-[6px] border space-y-0.5"
                          :style="{ backgroundColor: 'var(--nc-bg-elevated)', borderColor: 'var(--nc-border-subtle)', boxShadow: 'var(--elevation-medium)' }"
                        >
                          <button
                            v-for="opt in f.options_json?.options || []"
                            :key="opt.id || opt.title"
                            type="button"
                            class="w-full px-2 py-1 rounded-[4px] border-0 bg-transparent text-left cursor-pointer hover:bg-[var(--nc-hover-bg)] flex items-center"
                            @click="onInlineEdit(rec.id, f.title, opt.title)"
                          >
                            <span
                              class="h-[20px] px-2.5 rounded-full text-[12px] font-medium inline-flex items-center"
                              :style="selectPillStyle(f, opt.title)"
                            >
                              {{ opt.title }}
                            </span>
                          </button>
                          <button
                            v-if="rec[f.title]"
                            type="button"
                            class="w-full px-2 py-1 rounded-[4px] border-0 bg-transparent text-left text-[11px] cursor-pointer hover:bg-[var(--nc-hover-bg)] opacity-70"
                            :style="{ color: 'var(--nc-text-primary)' }"
                            @click="onInlineEdit(rec.id, f.title, null)"
                          >
                            {{ $t('ux6.clearDate') }}
                          </button>
                        </div>
                      </template>
                    </a-dropdown>

                    <!-- MultiSelect Pills -->
                    <div v-else-if="f.uidt === UITypes.MultiSelect" class="flex flex-wrap gap-1 max-w-full overflow-hidden">
                      <span
                        v-for="item in asMultiArray(rec[f.title])"
                        :key="item"
                        class="h-[20px] px-2 rounded-full text-[11.5px] font-medium inline-flex items-center truncate"
                        :style="selectPillStyle(f, item)"
                      >
                        {{ item }}
                      </span>
                    </div>

                    <!-- Localized VI/EN Visual Date Picker Popover -->
                    <a-popover
                      v-else-if="f.uidt === UITypes.Date || f.uidt === UITypes.DateTime"
                      :open="datePopoverKey === `${rec.id}:${f.id}`"
                      trigger="click"
                      placement="bottomLeft"
                      @open-change="(v: boolean) => onDatePopoverToggle(v, rec.id, f.id, rec[f.title])"
                    >
                      <template #content>
                        <div class="nc-list-vi-datepicker w-[244px] p-1 space-y-2 text-xs select-none">
                          <div class="flex items-center justify-between">
                            <button
                              type="button"
                              class="w-6 h-6 rounded border-0 bg-transparent cursor-pointer hover:bg-[var(--nc-hover-bg)]"
                              @click="shiftPickerMonth(-1)"
                            >
                              ‹
                            </button>
                            <span class="font-semibold">{{ pickerMonthTitle }}</span>
                            <button
                              type="button"
                              class="w-6 h-6 rounded border-0 bg-transparent cursor-pointer hover:bg-[var(--nc-hover-bg)]"
                              @click="shiftPickerMonth(1)"
                            >
                              ›
                            </button>
                          </div>
                          <div class="grid grid-cols-7 gap-0.5 text-center text-[10.5px] font-semibold opacity-65">
                            <span v-for="wd in pickerWeekdays" :key="wd">{{ wd }}</span>
                          </div>
                          <div class="grid grid-cols-7 gap-0.5 text-center">
                            <button
                              v-for="cell in pickerDays"
                              :key="cell.iso"
                              type="button"
                              class="h-[26px] rounded-[4px] border-0 text-[11.5px] cursor-pointer tabular-nums"
                              :style="
                                isoDateOnly(rec[f.title]) === cell.iso
                                  ? { backgroundColor: '#166EE1', color: '#ffffff', fontWeight: 600 }
                                  : {
                                      backgroundColor: 'transparent',
                                      color: cell.inMonth ? 'var(--nc-text-primary)' : 'var(--nc-text-muted)',
                                      opacity: cell.inMonth ? 1 : 0.45,
                                    }
                              "
                              @click="pickDate(rec.id, f.title, cell.iso)"
                            >
                              {{ cell.day }}
                            </button>
                          </div>
                          <div class="pt-1.5 border-t flex items-center justify-between" :style="{ borderColor: 'var(--nc-border-subtle)' }">
                            <button
                              type="button"
                              class="border-0 bg-transparent text-[#166EE1] text-[11.5px] font-medium cursor-pointer"
                              @click="pickDate(rec.id, f.title, todayIso)"
                            >
                              {{ $t('ux6.today') }}
                            </button>
                            <button
                              type="button"
                              class="border-0 bg-transparent opacity-70 hover:opacity-100 text-[11.5px] cursor-pointer"
                              :style="{ color: 'var(--nc-text-primary)' }"
                              @click="pickDate(rec.id, f.title, null)"
                            >
                              {{ $t('ux6.clearDate') }}
                            </button>
                          </div>
                        </div>
                      </template>
                      <button
                        type="button"
                        class="nc-list-date-btn h-[26px] px-1 rounded-[4px] border border-transparent hover:border-[var(--nc-border-subtle)] bg-transparent text-[13px] tabular-nums cursor-pointer truncate"
                        :style="{ color: isoDateOnly(rec[f.title]) ? 'var(--nc-text-primary)' : 'var(--nc-text-muted)' }"
                      >
                        {{ isoDateOnly(rec[f.title]) || '—' }}
                      </button>
                    </a-popover>

                    <!-- Currency -->
                    <template v-else-if="f.uidt === UITypes.Currency">
                      <input
                        v-if="editingNumKey === `${rec.id}:${f.id}`"
                        type="number"
                        :value="rec[f.title] ?? ''"
                        autofocus
                        class="w-full h-[26px] px-1.5 rounded border text-xs bg-transparent text-right tabular-nums"
                        :style="{ borderColor: 'var(--at-blue)', color: 'var(--nc-text-primary)' }"
                        @blur="editingNumKey = null"
                        @keyup.enter="($event.target as HTMLInputElement).blur()"
                        @change="onInlineEdit(rec.id, f.title, Number(($event.target as HTMLInputElement).value))"
                      />
                      <button
                        v-else
                        type="button"
                        class="w-full h-[26px] px-1 rounded border border-transparent hover:border-[var(--nc-border-subtle)] bg-transparent text-[13px] text-right tabular-nums cursor-pointer truncate"
                        :style="{ color: 'var(--nc-text-primary)' }"
                        @click="editingNumKey = `${rec.id}:${f.id}`"
                      >
                        {{ formatValue(rec[f.title], f) || '—' }}
                      </button>
                    </template>

                    <!-- Number / Decimal -->
                    <input
                      v-else-if="[UITypes.Number, UITypes.Decimal].includes(f.uidt)"
                      type="number"
                      :value="rec[f.title] ?? ''"
                      class="w-full h-[26px] px-1.5 rounded border border-transparent hover:border-[var(--nc-border-subtle)] focus:border-[#166EE1] text-xs bg-transparent text-right tabular-nums outline-none"
                      :style="{ color: 'var(--nc-text-primary)' }"
                      @change="onInlineEdit(rec.id, f.title, Number(($event.target as HTMLInputElement).value))"
                    />

                    <!-- Default Text / URL / LongText -->
                    <span
                      v-else
                      class="text-[13px] truncate w-full tabular-nums"
                      :style="{ color: 'var(--nc-text-secondary)' }"
                      :title="String(rec[f.title] ?? '')"
                    >
                      <CommonLinkifiedText :text="formatValue(rec[f.title], f)" fallback="—" />
                    </span>
                  </div>
                  </div>
                </div>

                <!-- Per-Group Clean "+ Thêm bản ghi" Row (aligned with rows, right below vertical guide line) -->
                <div class="pl-[32px]">
                  <button
                    type="button"
                    class="nc-list-group-add-btn h-[38px] px-1 border-0 bg-transparent inline-flex items-center gap-1.5 text-[13px] font-normal cursor-pointer hover:text-[#166EE1] transition-colors"
                    :style="{ color: 'var(--nc-text-muted)' }"
                    @click="addRecordInGroup(grp)"
                  >
                    <Plus class="w-3.5 h-3.5" />
                    <span>{{ $t('ux7.addRecord') }}</span>
                  </button>
                </div>
              </div>
            </section>
          </div>
        </template>

        <!-- Ungrouped / Flat or Hierarchical Tree Mode -->
        <template v-else>
          <div
            class="nc-list-col-headers h-[34px] pb-1.5 border-b flex items-center gap-4 text-[12px] font-medium select-none"
            :style="{
              borderColor: 'var(--nc-grid-line)',
              color: 'var(--nc-text-muted)',
            }"
          >
            <div class="w-[290px] shrink-0 pl-1 truncate">{{ primaryFieldTitle }}</div>
            <div
              v-for="f in visibleColumns"
              :key="`flat-hdr-${f.id}`"
              class="shrink-0 truncate"
              :class="
                f.uidt === UITypes.Checkbox
                  ? 'text-center'
                  : [UITypes.Currency, UITypes.Number, UITypes.Decimal].includes(f.uidt)
                    ? 'text-right'
                    : 'text-left'
              "
              :style="{ width: `${columnWidthPx(f)}px` }"
            >
              {{ f.title }}
            </div>
          </div>

          <div
            v-for="node in flattenedTree"
            :key="node.record.id"
            class="nc-list-row group h-[46px] border-b flex items-center gap-4 text-[13.5px] hover:bg-[var(--nc-hover-bg)] transition-colors"
            :style="{
              borderColor: 'var(--nc-border-subtle)',
              backgroundColor: rowColors[String(node.record.id)] || 'transparent',
            }"
            @contextmenu.prevent="(e) => emit('recordContextMenu', node.record, e)"
          >
            <div
              class="w-[290px] shrink-0 flex items-center gap-1 min-w-0"
              :style="{ paddingLeft: `${node.depth * 22}px` }"
            >
              <button
                v-if="node.hasChildren"
                type="button"
                class="w-5 h-5 rounded border-0 bg-transparent flex items-center justify-center cursor-pointer hover:bg-[var(--nc-hover-bg)] shrink-0"
                @click="toggleCollapse(`rec:${node.record.id}`)"
              >
                <ChevronRight v-if="collapsed[`rec:${node.record.id}`]" class="w-3.5 h-3.5" />
                <ChevronDown v-else class="w-3.5 h-3.5" />
              </button>
              <span
                v-else
                class="nc-list-drag-handle opacity-0 group-hover:opacity-55 select-none text-[11px] w-3.5 text-center shrink-0"
              >
                ⋮⋮
              </span>

              <input
                :value="node.record[primaryFieldTitle] ?? ''"
                :placeholder="$t('ux7.blankPlaceholder')"
                class="flex-1 min-w-0 bg-transparent border border-transparent hover:border-[var(--nc-border-subtle)] focus:border-[#166EE1] rounded px-1 py-0.5 text-[13.5px] font-normal outline-none truncate placeholder:text-[#9CA3AF]"
                :style="{ color: 'var(--nc-text-primary)' }"
                @change="onInlineEdit(node.record.id, primaryFieldTitle, ($event.target as HTMLInputElement).value)"
              />

              <button
                type="button"
                class="nc-list-open-btn opacity-0 group-hover:opacity-100 h-[22px] px-2 rounded-[4px] border text-[11px] font-medium cursor-pointer shrink-0 transition-opacity flex items-center gap-0.5"
                :style="{
                  backgroundColor: 'var(--nc-bg-elevated)',
                  borderColor: 'var(--nc-border-subtle)',
                  color: 'var(--nc-text-secondary)',
                }"
                @click.stop="emit('expandRecord', node.record)"
              >
                <span>{{ $t('ux6.openRecord') }}</span>
                <span>›</span>
              </button>
            </div>

            <div
              v-for="f in visibleColumns"
              :key="`flat-${node.record.id}:${f.id}`"
              class="shrink-0 flex items-center"
              :class="
                f.uidt === UITypes.Checkbox
                  ? 'justify-center'
                  : [UITypes.Currency, UITypes.Number, UITypes.Decimal].includes(f.uidt)
                    ? 'justify-end'
                    : 'justify-start'
              "
              :style="{ width: `${columnWidthPx(f)}px` }"
            >
              <CommonRoyCheckbox
                v-if="f.uidt === UITypes.Checkbox"
                class="nc-list-checkbox-btn"
                :checked="Boolean(node.record[f.title])"
                @toggle="(v) => onInlineEdit(node.record.id, f.title, v)"
              />
              <span
                v-else-if="f.uidt === UITypes.SingleSelect && node.record[f.title]"
                class="h-[22px] px-2.5 rounded-full text-[12px] font-medium inline-flex items-center truncate max-w-full"
                :style="selectPillStyle(f, node.record[f.title])"
              >
                {{ node.record[f.title] }}
              </span>
              <span
                v-else
                class="text-[13px] truncate w-full tabular-nums"
                :style="{ color: 'var(--nc-text-secondary)' }"
              >
                <CommonLinkifiedText :text="formatValue(node.record[f.title], f)" fallback="—" />
              </span>
            </div>
          </div>

          <button
            type="button"
            class="nc-list-group-add-btn h-[38px] px-1 border-0 bg-transparent inline-flex items-center gap-1.5 text-[13px] font-normal cursor-pointer hover:text-[#166EE1] transition-colors mt-1"
            :style="{ color: 'var(--nc-text-muted)' }"
            @click="emit('quickCreate', {})"
          >
            <Plus class="w-3.5 h-3.5" />
            <span>{{ $t('ux7.addRecord') }}</span>
          </button>
        </template>
      </div>
    </div>

    <!-- Signature Airtable 48x48 Circular '+' Floating Action Button (FAB) -->
    <button
      type="button"
      class="nc-list-fab absolute right-6 bottom-6 w-[48px] h-[48px] rounded-full border-0 text-white flex items-center justify-center cursor-pointer transition-transform hover:scale-105 z-20"
      :style="{
        backgroundColor: 'var(--at-blue)',
        boxShadow: 'var(--elevation-medium)',
      }"
      :title="$t('shell.toolbar.newRecord')"
      @click="emit('createRecord', {})"
    >
      <Plus class="w-5 h-5" />
    </button>
  </div>
</template>

<script setup lang="ts">
import { ChevronDown, ChevronRight, Plus } from 'lucide-vue-next';
import { UITypes, type FieldDto, type RecordDto } from '@nc/shared';
import { formatCellDisplay, resolveSelectOptionStyle } from '~/utils/cellFormat';

const props = defineProps<{
  fields: FieldDto[];
  records: RecordDto[];
  groups?: any[] | null;
  rowColors: Record<string, string>;
  viewMeta?: Record<string, any> | null;
}>();

const emit = defineEmits<{
  cellChange: [rowId: string | number, fieldTitle: string, value: any];
  expandRecord: [record: RecordDto];
  quickCreate: [payload: Record<string, any>];
  createRecord: [defaults: Record<string, any>];
  recordContextMenu: [record: RecordDto, event: MouseEvent];
  saveMeta: [metaPatch: Record<string, any>];
}>();

const { locale } = useI18n();
const isVi = computed(() => String(locale.value || '').startsWith('vi'));
const uiStore = useUiStore();
const authStore = useAuthStore();

function listRowFindBg(recId: string | number): string | null {
  const id = String(recId);
  if (uiStore.activeFindMatch?.recordId === id) {
    return authStore.resolvedDark ? 'rgba(251, 146, 60, 0.32)' : '#FDBA74';
  }
  if (uiStore.findMatchRecordSet.has(id)) {
    return authStore.resolvedDark ? 'rgba(250, 204, 21, 0.22)' : '#FEF08A';
  }
  return null;
}

watch(
  () => [uiStore.activeFindMatch, uiStore.activeFindMatchIndex],
  () => {
    const id = uiStore.activeFindMatch?.recordId;
    if (!id || !import.meta.client) return;
    nextTick(() => {
      const el = document.querySelector(`.nc-list-row[data-find-record-id="${CSS.escape(id)}"]`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
    });
  },
);

const collapsed = ref<Record<string, boolean>>({});
const parentFieldTitle = ref<string | undefined>(undefined);
const editingNumKey = ref<string | null>(null);

let hydratingListMeta = false;
let saveListTimer: ReturnType<typeof setTimeout> | null = null;

watch(
  () => props.viewMeta,
  (m) => {
    hydratingListMeta = true;
    if (m && typeof m === 'object' && m.listParentFieldTitle !== undefined) {
      parentFieldTitle.value = m.listParentFieldTitle || undefined;
    }
    nextTick(() => {
      hydratingListMeta = false;
    });
  },
  { immediate: true },
);

watch(parentFieldTitle, (val) => {
  if (hydratingListMeta) return;
  if (saveListTimer) clearTimeout(saveListTimer);
  saveListTimer = setTimeout(() => {
    emit('saveMeta', { listParentFieldTitle: val || null });
  }, 150);
});

// Row drag across groups
const draggingRowId = ref<string | null>(null);
const dragOverGroupKey = ref<string | null>(null);

// Localized visual Date Picker popover state
const datePopoverKey = ref<string | null>(null);
const pickerAnchor = ref(new Date());
const todayIso = new Date().toISOString().slice(0, 10);

const pickerWeekdays = computed(() =>
  isVi.value ? ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] : ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'],
);

const pickerMonthTitle = computed(() => {
  const y = pickerAnchor.value.getFullYear();
  const m = pickerAnchor.value.getMonth();
  if (isVi.value) return `Thg ${m + 1} ${y}`;
  const enMonths = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${enMonths[m]} ${y}`;
});

const pickerDays = computed(() => {
  const y = pickerAnchor.value.getFullYear();
  const m = pickerAnchor.value.getMonth();
  const first = new Date(y, m, 1);
  const startOffset = (first.getDay() + 6) % 7;
  const start = new Date(y, m, 1 - startOffset);
  const out: Array<{ iso: string; day: number; inMonth: boolean }> = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    out.push({ iso, day: d.getDate(), inMonth: d.getMonth() === m });
  }
  return out;
});

function onDatePopoverToggle(open: boolean, rowId: string | number, fieldId: string, rawVal: unknown) {
  if (open) {
    datePopoverKey.value = `${rowId}:${fieldId}`;
    const iso = isoDateOnly(rawVal);
    if (iso && /^\d{4}-\d{2}-\d{2}$/.test(iso)) {
      const [y, m, d] = iso.split('-').map(Number);
      pickerAnchor.value = new Date(y, (m || 1) - 1, d || 1);
    } else {
      pickerAnchor.value = new Date();
    }
  } else if (datePopoverKey.value === `${rowId}:${fieldId}`) {
    datePopoverKey.value = null;
  }
}

function shiftPickerMonth(delta: number) {
  pickerAnchor.value = new Date(pickerAnchor.value.getFullYear(), pickerAnchor.value.getMonth() + delta, 1);
}

function pickDate(rowId: string | number, fieldTitle: string, nextIso: string | null) {
  onInlineEdit(rowId, fieldTitle, nextIso);
  datePopoverKey.value = null;
}

const primaryField = computed(() => props.fields.find((f) => f.is_display_value) || props.fields[0]);
const primaryFieldTitle = computed(() => primaryField.value?.title || 'Title');

const visibleColumns = computed(() =>
  props.fields
    .filter(
      (f) =>
        f.id !== primaryField.value?.id &&
        !f.is_system &&
        f.uidt !== UITypes.Attachment &&
        f.title !== parentFieldTitle.value,
    )
    .slice(0, 8),
);

function columnWidthPx(f: FieldDto): number {
  if (f.uidt === UITypes.Checkbox) return 96;
  if (f.uidt === UITypes.Date || f.uidt === UITypes.DateTime) return 132;
  if (f.uidt === UITypes.SingleSelect) return 144;
  if ([UITypes.Currency, UITypes.Number, UITypes.Decimal].includes(f.uidt)) return 112;
  return 168;
}

function resolveGroupField(grp: any): FieldDto | undefined {
  if (!grp) return undefined;
  const byId = grp.fieldId ? props.fields.find((f) => f.id === grp.fieldId) : undefined;
  if (byId) return byId;
  const title = grp.fieldTitle || grp.field;
  return title ? props.fields.find((f) => f.title === title) : undefined;
}

function resolveGroupFieldTitle(grp: any): string {
  return resolveGroupField(grp)?.title || grp?.fieldTitle || grp?.field || '';
}

function isEmptyGroupVal(v: any): boolean {
  return v === null || v === undefined || v === '' || v === 'Empty' || v === '(Empty)';
}

function isSelectGroup(grp: any): boolean {
  const f = resolveGroupField(grp);
  return Boolean(f && (f.uidt === UITypes.SingleSelect || f.uidt === UITypes.MultiSelect));
}

function groupPillStyle(grp: any) {
  const f = resolveGroupField(grp);
  if (!f) return { backgroundColor: 'var(--nc-bg-subtle)', color: 'var(--nc-text-primary)' };
  return resolveSelectOptionStyle(f, grp.value);
}

function addRecordInGroup(grp: any) {
  const fieldTitle = resolveGroupFieldTitle(grp);
  const payload: Record<string, any> = {};
  if (fieldTitle && !isEmptyGroupVal(grp.value)) {
    payload[fieldTitle] = grp.value;
  }
  emit('quickCreate', payload);
}

function onRowDragStart(e: DragEvent, rowId: string | number) {
  draggingRowId.value = String(rowId);
  if (e.dataTransfer) {
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(rowId));
  }
}

function onRowDragEnd() {
  draggingRowId.value = null;
  dragOverGroupKey.value = null;
}

function onGroupDragOver(grpKey: string, e: DragEvent) {
  if (!draggingRowId.value) return;
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
  dragOverGroupKey.value = grpKey;
}

function onGroupDragLeave(grpKey: string) {
  if (dragOverGroupKey.value === grpKey) dragOverGroupKey.value = null;
}

function onDropToGroup(grp: any) {
  const rowId = draggingRowId.value;
  draggingRowId.value = null;
  dragOverGroupKey.value = null;
  const fieldTitle = resolveGroupFieldTitle(grp);
  if (!rowId || !fieldTitle) return;
  const nextVal = isEmptyGroupVal(grp.value) ? null : grp.value;
  onInlineEdit(rowId, fieldTitle, nextVal);
}

watch(
  () => props.fields,
  () => {
    if (!parentFieldTitle.value) {
      const autoParent = props.fields.find((f) => /parent/i.test(f.title));
      if (autoParent) parentFieldTitle.value = autoParent.title;
    }
  },
  { immediate: true },
);

interface FlatTreeNode {
  record: RecordDto;
  depth: number;
  hasChildren: boolean;
}

const flattenedTree = computed<FlatTreeNode[]>(() => {
  if (!parentFieldTitle.value) {
    return props.records.map((r) => ({ record: r, depth: 0, hasChildren: false }));
  }
  const pField = parentFieldTitle.value;
  const byId = new Map<string, RecordDto>(props.records.map((r) => [String(r.id), r]));
  const byTitle = new Map<string, RecordDto>(
    props.records.map((r) => [String(r[primaryFieldTitle.value] ?? ''), r]),
  );

  const childrenMap = new Map<string, RecordDto[]>();
  const roots: RecordDto[] = [];

  for (const r of props.records) {
    const rawParent = r[pField];
    let parentKey: string | null = null;
    if (Array.isArray(rawParent) && rawParent.length > 0) {
      const first = rawParent[0];
      parentKey = String(typeof first === 'object' && first ? first.id : first);
    } else if (rawParent && typeof rawParent === 'object') {
      parentKey = String((rawParent as any).id ?? '');
    } else if (rawParent !== null && rawParent !== undefined && rawParent !== '') {
      const s = String(rawParent).trim();
      if (byId.has(s)) parentKey = s;
      else if (byTitle.has(s)) parentKey = String(byTitle.get(s)!.id);
    }

    if (parentKey && parentKey !== String(r.id) && byId.has(parentKey)) {
      if (!childrenMap.has(parentKey)) childrenMap.set(parentKey, []);
      childrenMap.get(parentKey)!.push(r);
    } else {
      roots.push(r);
    }
  }

  const out: FlatTreeNode[] = [];
  const visited = new Set<string>();
  const markSubtreeVisited = (list: RecordDto[], depth: number) => {
    if (depth > 8) return;
    for (const child of list) {
      const cid = String(child.id);
      if (visited.has(cid)) continue;
      visited.add(cid);
      const grandKids = childrenMap.get(cid) || [];
      if (grandKids.length > 0) markSubtreeVisited(grandKids, depth + 1);
    }
  };
  const walk = (list: RecordDto[], depth: number) => {
    for (const r of list) {
      const id = String(r.id);
      if (visited.has(id) || depth > 8) continue;
      visited.add(id);
      const kids = childrenMap.get(id) || [];
      out.push({ record: r, depth, hasChildren: kids.length > 0 });
      if (kids.length > 0) {
        if (!collapsed.value[`rec:${id}`]) {
          walk(kids, depth + 1);
        } else {
          markSubtreeVisited(kids, depth + 1);
        }
      }
    }
  };
  walk(roots, 0);
  for (const r of props.records) {
    if (!visited.has(String(r.id))) {
      out.push({ record: r, depth: 0, hasChildren: false });
    }
  }
  return out;
});

function toggleCollapse(key: string) {
  collapsed.value[key] = !collapsed.value[key];
}

function onInlineEdit(rowId: string | number, fieldTitle: string, value: any) {
  emit('cellChange', rowId, fieldTitle, value);
}

function isoDateOnly(raw: unknown): string {
  if (!raw) return '';
  return String(raw).slice(0, 10);
}

function selectPillStyle(field: FieldDto, val: any) {
  return resolveSelectOptionStyle(field, val);
}

function asMultiArray(val: any): string[] {
  if (!val) return [];
  return (Array.isArray(val) ? val : [val]).map((x) => String(x)).filter(Boolean);
}

function formatValue(val: unknown, field?: FieldDto): string {
  return formatCellDisplay(val, field?.uidt, field?.options_json);
}
</script>

<style scoped>
.nc-list-guide-line {
  border-left: 1px solid var(--nc-list-guide-line, #d1d5db);
}
.nc-list-col-headers,
.nc-list-row {
  border-bottom: 1px solid var(--nc-list-row-border, #e5e7eb);
}
</style>
