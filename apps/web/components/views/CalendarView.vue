<template>
  <div class="nc-calendar-container flex-1 min-h-0 flex flex-col overflow-hidden">
    <!-- Custom Calendar Toolbar (44px height, 8 Layouts, 3 Weekend Modes, 5 Event Themes, Multi-Date Field) -->
    <div
      class="px-4 min-h-[44px] py-1.5 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
      :style="{ backgroundColor: 'var(--nc-bg-elevated)', borderColor: 'var(--nc-grid-line)' }"
    >
      <div class="flex items-center gap-1.5 flex-wrap">
        <a-button size="small" @click="goToday">{{ $t('cal3.today') }}</a-button>
        <a-button
          v-if="hasAnyDatedRecord"
          size="small"
          class="nc-cal-jump-data-btn"
          @click="jumpToData"
        >
          {{ $t('batch4.jumpToData') }}
        </a-button>
        <a-button size="small" @click="shiftPeriod(-1)">&lt;</a-button>
        <a-button size="small" @click="shiftPeriod(1)">&gt;</a-button>
        <span class="text-[13.5px] font-semibold px-2" :style="{ color: 'var(--nc-text-primary)' }">
          {{ periodLabel }}
        </span>

        <!-- 8 Layout Modes (incl. 3 day & 2 week) -->
        <a-select v-model:value="layoutMode" size="small" style="width: 118px" class="nc-cal-mode-select">
          <a-select-option value="day">{{ $t('p1.calendar.modeDay') }}</a-select-option>
          <a-select-option value="3days">{{ $t('p1.calendar.mode3Day') }}</a-select-option>
          <a-select-option value="week">{{ $t('p1.calendar.modeWeek') }}</a-select-option>
          <a-select-option value="2weeks">{{ $t('p1.calendar.mode2Week') }}</a-select-option>
          <a-select-option value="month">{{ $t('p1.calendar.modeMonth') }}</a-select-option>
          <a-select-option value="6weeks">{{ $t('p1.calendar.mode6Weeks') }}</a-select-option>
          <a-select-option value="year">{{ $t('p1.calendar.modeYear') }}</a-select-option>
          <a-select-option value="custom">{{ $t('p1.calendar.modeCustom') }}</a-select-option>
        </a-select>

        <!-- 3 Weekend Modes -->
        <a-select v-model:value="weekendMode" size="small" style="width: 148px">
          <a-select-option value="show">{{ $t('cal3.showWeekends') }}</a-select-option>
          <a-select-option value="collapse">{{ $t('cal3.collapseWeekends') }}</a-select-option>
          <a-select-option value="hide">{{ $t('cal3.hideWeekends') }}</a-select-option>
        </a-select>

        <!-- 5 Event Themes -->
        <a-select v-model:value="eventTheme" size="small" style="width: 118px">
          <a-select-option value="bordered">{{ $t('cal3.themeBordered') }}</a-select-option>
          <a-select-option value="dot">{{ $t('cal3.themeDot') }}</a-select-option>
          <a-select-option value="solid">{{ $t('cal3.themeSolid') }}</a-select-option>
          <a-select-option value="minimal">{{ $t('cal3.themeMinimal') }}</a-select-option>
          <a-select-option value="pill">{{ $t('cal3.themePill') }}</a-select-option>
        </a-select>
      </div>

      <!-- Date Field Picker + Toggleable "See records" Sidebar Button (P1-6) -->
      <div class="flex items-center gap-2 text-xs">
        <span class="opacity-65">{{ $t('cal3.dateField') }}</span>
        <a-select v-model:value="dateFieldTitle" size="small" style="width: 140px">
          <a-select-option v-for="df in dateFields" :key="df.id" :value="df.title">
            {{ df.title }}
          </a-select-option>
          <a-select-option value="created_at">{{ $t('cal3.createdTime') }}</a-select-option>
        </a-select>
        <a-button
          size="small"
          class="nc-cal-see-records-btn"
          :type="recordsSidebarOpen ? 'primary' : 'default'"
          @click="recordsSidebarOpen = !recordsSidebarOpen"
        >
          {{ recordsSidebarOpen ? $t('p1.calendar.hideRecords') : $t('p1.calendar.seeRecords') }}
          ({{ records.length }})
        </a-button>
      </div>
    </div>

    <!-- Main Custom Vue DOM Calendar + Right Mini Month Picker -->
    <div class="flex-1 min-h-0 flex overflow-hidden">
      <!-- Calendar Grid -->
      <div class="flex-1 min-w-0 flex flex-col overflow-auto" :style="{ backgroundColor: 'var(--nc-bg-canvas)' }">
        <!-- Weekday Labels -->
        <div
          v-if="layoutMode !== 'year'"
          class="grid border-b shrink-0"
          :style="{
            gridTemplateColumns: gridColTemplate,
            backgroundColor: 'var(--nc-grid-header-bg)',
            borderColor: 'var(--nc-grid-line)',
          }"
        >
          <div
            v-for="wd in visibleWeekdays"
            :key="wd"
            class="nc-calendar-weekday-label px-2 py-1.5 text-[11px] font-semibold text-center border-r last:border-r-0"
            :style="{ borderColor: 'var(--nc-grid-line)', color: 'var(--nc-text-secondary)' }"
          >
            {{ wd }}
          </div>
        </div>

        <!-- Year 12-Month Overview -->
        <div v-if="layoutMode === 'year'" class="p-4 grid grid-cols-3 gap-4">
          <div
            v-for="mIdx in 12"
            :key="mIdx"
            class="p-3 rounded-xl border cursor-pointer hover:border-[#166EE1]"
            :style="{ backgroundColor: 'var(--nc-bg-elevated)', borderColor: 'var(--nc-grid-line)' }"
            @click="jumpToMonth(mIdx - 1)"
          >
            <div class="text-xs font-semibold mb-1">{{ monthNames[mIdx - 1] }} {{ anchorDate.getFullYear() }}</div>
            <div class="text-[11px] opacity-65">
              {{ $t('cal3.eventsCount', { count: eventsInMonth(anchorDate.getFullYear(), mIdx - 1).length }) }}
            </div>
          </div>
        </div>

        <!-- Day Cells Matrix -->
        <div
          v-else
          class="flex-1 grid auto-rows-fr"
          :style="{ gridTemplateColumns: gridColTemplate }"
        >
          <div
            v-for="day in visibleDays"
            :key="day.iso"
            :data-date="day.iso"
            :data-calendar-date="day.iso"
            class="nc-cal-day-cell min-h-[96px] p-1.5 border-r border-b flex flex-col gap-1 transition-colors select-none"
            :style="{
              borderColor: pointerDrag.active && pointerDrag.targetIso === day.iso ? '#166EE1' : 'var(--nc-grid-line)',
              backgroundColor: pointerDrag.active && pointerDrag.targetIso === day.iso
                ? 'var(--nc-sidebar-active-bg)'
                : day.isCurrentMonth
                  ? 'var(--nc-bg-elevated)'
                  : 'var(--nc-grid-header-bg)',
            }"
          >
            <div class="flex items-center justify-between text-[12px]">
              <span
                class="w-6 h-6 rounded-full flex items-center justify-center font-semibold tabular-nums"
                :style="day.isToday ? { backgroundColor: 'var(--at-blue)', color: '#ffffff' } : { color: 'var(--nc-text-secondary)' }"
              >
                {{ day.date.getDate() }}
              </span>
              <button
                type="button"
                class="opacity-40 hover:opacity-100 border-0 bg-transparent cursor-pointer text-xs font-semibold"
                :style="{ color: 'var(--at-blue)' }"
                @click="$emit('create-record', { [dateFieldTitle]: day.iso })"
              >
                +
              </button>
            </div>

            <!-- Pointer-Draggable Event Chips (ZERO HTML5 ghost / ZERO red ⊘ cursor) + Dashed Drop Preview -->
            <div class="space-y-1 overflow-hidden">
              <div
                v-for="ev in (eventsByIso[day.iso] || []).slice(0, 3)"
                :key="ev.id"
                class="nc-cal-card px-2 py-1 rounded-[4px] text-[12px] font-medium truncate cursor-grab active:cursor-grabbing flex items-center gap-1.5 transition-opacity select-none touch-none"
                :style="{
                  ...eventCardStyle(ev),
                  opacity: pointerDrag.active && String(pointerDrag.recordId) === String(ev.id) ? 0.28 : 1,
                }"
                @pointerdown.left="startCalPointerDrag($event, ev, day.iso)"
                @contextmenu.prevent="(e) => $emit('record-context-menu', ev, e)"
              >
                <span
                  v-if="eventTheme === 'dot'"
                  class="w-2 h-2 rounded-full shrink-0"
                  style="background: var(--at-blue)"
                />
                <span class="truncate">{{ ev[displayFieldTitle] || `#${ev.id}` }}</span>
              </div>

              <!-- Crisp Airtable-style dashed target preview box inside hovered destination cell (never duplicates in source cell) -->
              <div
                v-if="pointerDrag.active && pointerDrag.targetIso === day.iso && pointerDrag.sourceIso !== day.iso"
                class="nc-cal-drop-preview h-[24px] px-2 rounded-[4px] border-2 border-dashed flex items-center text-[11.5px] font-medium truncate pointer-events-none"
                style="border-color: #166EE1; background-color: rgba(22, 110, 225, 0.1); color: #166EE1"
              >
                {{ pointerDrag.title }}
              </div>

              <a-popover
                v-if="(eventsByIso[day.iso] || []).length > 3"
                trigger="click"
                placement="bottomLeft"
              >
                <template #content>
                  <div class="w-[230px] space-y-1 p-0.5 max-h-[240px] overflow-y-auto">
                    <div class="text-[11px] font-semibold opacity-65 px-1 pb-1">{{ day.iso }}</div>
                    <div
                      v-for="ev in eventsByIso[day.iso] || []"
                      :key="`ov-${ev.id}`"
                      class="px-2 py-1 rounded-[4px] text-[12px] font-medium truncate cursor-pointer"
                      :style="eventCardStyle(ev)"
                      @click="$emit('expand-record', ev)"
                    >
                      {{ ev[displayFieldTitle] || `#${ev.id}` }}
                    </div>
                  </div>
                </template>
                <button
                  type="button"
                  class="w-full text-left px-1.5 py-0.5 rounded text-[11px] font-semibold border-0 bg-transparent cursor-pointer hover:bg-[var(--nc-hover-bg)]"
                  :style="{ color: 'var(--at-blue)' }"
                  @click.stop
                >
                  {{ $t('cal3.moreCount', { count: (eventsByIso[day.iso] || []).length - 3 }) }}
                </button>
              </a-popover>
            </div>
          </div>
        </div>
      </div>

      <!-- Right Side Panel: Toggleable "See records" Sidebar + Mini Month Picker (P1-6) -->
      <aside
        v-if="recordsSidebarOpen"
        class="nc-cal-records-sidebar w-[280px] shrink-0 border-l p-3 flex flex-col gap-3 overflow-y-auto"
        :style="{ backgroundColor: 'var(--nc-bg-elevated)', borderColor: 'var(--nc-grid-line)' }"
      >
        <div class="text-xs font-semibold flex items-center justify-between">
          <span>{{ anchorDate.getFullYear() }}</span>
          <div class="flex gap-1">
            <a-button size="small" type="text" @click="shiftYear(-1)">&lt;</a-button>
            <a-button size="small" type="text" @click="shiftYear(1)">&gt;</a-button>
          </div>
        </div>
        <div class="grid grid-cols-3 gap-1">
          <button
            v-for="(m, idx) in monthNames"
            :key="m"
            type="button"
            class="py-1 rounded text-[11px] font-medium border-0 cursor-pointer"
            :style="
              anchorDate.getMonth() === idx
                ? { backgroundColor: 'var(--at-blue)', color: '#ffffff' }
                : { backgroundColor: 'var(--color-gray-100)', color: 'var(--nc-text-secondary)' }
            "
            @click="jumpToMonth(idx)"
          >
            {{ m }}
          </button>
        </div>

        <!-- Quick Search inside See records sidebar -->
        <div class="border-t pt-2.5 space-y-2" :style="{ borderColor: 'var(--nc-grid-line)' }">
          <a-input
            v-model:value="sidebarSearch"
            size="small"
            :placeholder="$t('p1.calendar.searchRecords')"
            allow-clear
          />

          <!-- Current Period Records -->
          <div class="space-y-1.5">
            <div class="text-[11px] font-semibold uppercase tracking-wider opacity-65">
              {{ $t('p1.calendar.currentPeriod') }} ({{ filteredPeriodEvents.length }})
            </div>
            <div
              v-for="ev in filteredPeriodEvents"
              :key="ev.id"
              class="px-2.5 py-2 rounded-[6px] border text-xs cursor-pointer hover:border-[#166EE1] transition-colors"
              :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-subtler)' }"
              @click="$emit('expand-record', ev)"
            >
              <div class="font-medium truncate">{{ ev[displayFieldTitle] || `#${ev.id}` }}</div>
              <div class="text-[10.5px] opacity-60 tabular-nums mt-0.5">{{ extractIso(ev) }}</div>
            </div>
            <div v-if="filteredPeriodEvents.length === 0" class="text-[11.5px] opacity-55 py-1">
              {{ $t('p1.calendar.noRecords') }}
            </div>
          </div>

          <!-- Unscheduled Records (with 1-click Schedule today) -->
          <div class="border-t pt-2.5 space-y-1.5" :style="{ borderColor: 'var(--nc-grid-line)' }">
            <div class="text-[11px] font-semibold uppercase tracking-wider opacity-65">
              {{ $t('p1.calendar.unscheduled') }} ({{ filteredUnscheduledEvents.length }})
            </div>
            <div
              v-for="ev in filteredUnscheduledEvents"
              :key="`unsched-${ev.id}`"
              class="nc-cal-unsched-item px-2.5 py-2 rounded-[6px] border text-xs flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing select-none touch-none"
              :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-subtler)' }"
              @pointerdown.left="startCalPointerDrag($event, ev, null)"
            >
              <span
                class="font-medium truncate cursor-pointer hover:text-[#166EE1]"
                @click="$emit('expand-record', ev)"
              >
                {{ ev[displayFieldTitle] || `#${ev.id}` }}
              </span>
              <button
                v-if="dateFieldTitle !== 'created_at'"
                type="button"
                class="shrink-0 px-1.5 py-0.5 rounded text-[10.5px] font-medium border-0 cursor-pointer"
                style="background: rgba(22, 110, 225, 0.12); color: #166EE1"
                @click.stop="$emit('reschedule', ev.id, dateFieldTitle, todayIso)"
              >
                {{ $t('p1.calendar.scheduleToday') }}
              </button>
            </div>
          </div>
        </div>
      </aside>
    </div>

    <!-- Airtable-Style Floating Quick-Preview Popover on Event Pill Click -->
    <Teleport to="body">
      <div
        v-if="quickPreviewRec"
        class="fixed inset-0 z-[1150]"
        @mousedown="quickPreviewRec = null"
      >
        <div
          class="nc-cal-quick-popover fixed w-[310px] rounded-[8px] border overflow-hidden"
          :style="{
            left: `${quickPreviewPos.x}px`,
            top: `${quickPreviewPos.y}px`,
            backgroundColor: 'var(--nc-bg-elevated)',
            borderColor: 'var(--nc-border-subtle)',
            boxShadow: 'var(--elevation-high)',
            color: 'var(--nc-text-primary)',
          }"
          @mousedown.stop
        >
          <div
            class="px-3.5 py-2.5 border-b flex items-center justify-between gap-2"
            :style="{ borderColor: 'var(--nc-border-subtle)' }"
          >
            <span class="text-[14px] font-semibold truncate">
              {{ quickPreviewRec[displayFieldTitle] || `#${quickPreviewRec.id}` }}
            </span>
            <div class="flex items-center gap-1 shrink-0">
              <button
                type="button"
                class="nc-cal-quick-expand-btn w-7 h-7 rounded-[5px] border-0 bg-transparent cursor-pointer flex items-center justify-center hover:bg-[var(--nc-hover-bg)] text-[14px]"
                :style="{ color: 'var(--nc-text-secondary)' }"
                :title="$t('ux6.expandRecord')"
                @click="expandFromQuickPreview"
              >
                ⤢
              </button>
              <button
                type="button"
                class="w-7 h-7 rounded-[5px] border-0 bg-transparent cursor-pointer flex items-center justify-center hover:bg-[var(--nc-hover-bg)] text-[15px]"
                :style="{ color: 'var(--nc-text-muted)' }"
                @click="quickPreviewRec = null"
              >
                ×
              </button>
            </div>
          </div>

          <div class="p-3.5 space-y-2.5 text-xs">
            <div class="flex items-center justify-between gap-2">
              <span class="opacity-65 shrink-0">{{ dateFieldTitle }}</span>
              <span class="font-medium tabular-nums">{{ extractIso(quickPreviewRec) || '—' }}</span>
            </div>
            <div
              v-for="pf in quickPreviewFields"
              :key="pf.id"
              class="flex items-center justify-between gap-2"
            >
              <span class="opacity-65 truncate">{{ pf.title }}</span>
              <span
                v-if="pf.uidt === UITypes.SingleSelect && quickPreviewRec[pf.title]"
                class="h-[20px] px-2 rounded-full text-[11.5px] font-medium inline-flex items-center shrink-0"
                :style="resolveSelectOptionStyle(pf, quickPreviewRec[pf.title])"
              >
                {{ quickPreviewRec[pf.title] }}
              </span>
              <CommonRoyCheckbox
                v-else-if="pf.uidt === UITypes.Checkbox"
                :checked="Boolean(quickPreviewRec[pf.title])"
                readonly
              />
              <span v-else class="truncate max-w-[170px] font-medium">
                {{ formatCellDisplay(quickPreviewRec[pf.title], pf.uidt, pf.options_json) || '—' }}
              </span>
            </div>
          </div>
        </div>
      </div>
    </Teleport>

    <!-- Floating Pointer-Event Drag Clone (ZERO browser ⊘ no-drop cursor!) -->
    <Teleport to="body">
      <div
        v-if="pointerDrag.active"
        class="nc-cal-drag-clone fixed pointer-events-none z-[9999] px-2.5 py-1 rounded-[4px] text-[12px] font-semibold truncate max-w-[200px]"
        :style="{
          left: `${pointerDrag.x + 10}px`,
          top: `${pointerDrag.y - 12}px`,
          ...pointerDrag.style,
          boxShadow: '0 8px 20px rgba(0, 0, 0, 0.16)',
        }"
      >
        {{ pointerDrag.title }}
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { getSwatchTextColor, UITypes, type FieldDto, type RecordDto } from '@nc/shared';
import { formatCellDisplay, resolveSelectOptionStyle } from '~/utils/cellFormat';

const props = defineProps<{
  fields: FieldDto[];
  records: RecordDto[];
  rowColors?: Record<string, string>;
  viewMeta?: Record<string, any> | null;
}>();

const emit = defineEmits<{
  (e: 'reschedule', rowId: string | number, dateFieldTitle: string, nextIso: string): void;
  (e: 'expand-record', record: RecordDto): void;
  (e: 'create-record', defaults: Record<string, any>): void;
  (e: 'record-context-menu', record: RecordDto, event: MouseEvent): void;
  (e: 'save-meta', metaPatch: Record<string, any>): void;
}>();

const { locale } = useI18n();
const isVi = computed(() => String(locale.value || '').startsWith('vi'));

const monthNames = computed(() =>
  isVi.value
    ? ['Th1', 'Th2', 'Th3', 'Th4', 'Th5', 'Th6', 'Th7', 'Th8', 'Th9', 'Th10', 'Th11', 'Th12']
    : ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
);
const weekdaysAll = computed(() =>
  isVi.value
    ? ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']
    : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
);

const anchorDate = ref(new Date());
const layoutMode = ref<'day' | '3days' | 'week' | '2weeks' | 'month' | '6weeks' | 'year' | 'custom'>('month');
const weekendMode = ref<'show' | 'collapse' | 'hide'>('show');
const eventTheme = ref<'bordered' | 'dot' | 'solid' | 'minimal' | 'pill'>('bordered');
const dateFieldTitle = ref<string>('created_at');
const recordsSidebarOpen = ref(true);

let hydratingCalMeta = false;
let saveCalTimer: ReturnType<typeof setTimeout> | null = null;

watch(
  () => props.viewMeta,
  (m) => {
    hydratingCalMeta = true;
    if (m && typeof m === 'object') {
      if (m.calLayoutMode) layoutMode.value = m.calLayoutMode;
      if (m.calWeekendMode) weekendMode.value = m.calWeekendMode;
      if (m.calEventTheme) eventTheme.value = m.calEventTheme;
      if (typeof m.calDateFieldTitle === 'string' && m.calDateFieldTitle) {
        dateFieldTitle.value = m.calDateFieldTitle;
      }
      if (typeof m.calRecordsSidebarOpen === 'boolean') {
        recordsSidebarOpen.value = m.calRecordsSidebarOpen;
      }
    }
    nextTick(() => {
      hydratingCalMeta = false;
    });
  },
  { immediate: true },
);

watch([layoutMode, weekendMode, eventTheme, dateFieldTitle, recordsSidebarOpen], () => {
  if (hydratingCalMeta) return;
  if (saveCalTimer) clearTimeout(saveCalTimer);
  saveCalTimer = setTimeout(() => {
    emit('save-meta', {
      calLayoutMode: layoutMode.value,
      calWeekendMode: weekendMode.value,
      calEventTheme: eventTheme.value,
      calDateFieldTitle: dateFieldTitle.value,
      calRecordsSidebarOpen: recordsSidebarOpen.value,
    });
  }, 150);
});
const sidebarSearch = ref('');
const quickPreviewRec = ref<RecordDto | null>(null);
const quickPreviewPos = reactive({ x: 200, y: 200 });
const optimisticDates = reactive<Record<string, string>>({});

watch(
  () => props.records,
  () => {
    for (const k of Object.keys(optimisticDates)) {
      delete optimisticDates[k];
    }
  },
  { deep: false },
);

const pointerDrag = reactive<{
  active: boolean;
  recordId: string | number | null;
  record: RecordDto | null;
  sourceIso: string | null;
  targetIso: string | null;
  title: string;
  x: number;
  y: number;
  style: Record<string, any>;
}>({
  active: false,
  recordId: null,
  record: null,
  sourceIso: null,
  targetIso: null,
  title: '',
  x: 0,
  y: 0,
  style: {},
});

const quickPreviewFields = computed(() =>
  props.fields
    .filter(
      (f) =>
        f.title !== displayFieldTitle.value &&
        f.title !== dateFieldTitle.value &&
        !f.is_system,
    )
    .slice(0, 4),
);

function openQuickPreview(ev: RecordDto, mouseEvent: MouseEvent) {
  const rect = (mouseEvent.currentTarget as HTMLElement | null)?.getBoundingClientRect();
  const popW = 310;
  const popH = 220;
  const rawX = rect ? rect.left : mouseEvent.clientX;
  const rawY = rect ? rect.bottom + 6 : mouseEvent.clientY + 8;
  quickPreviewPos.x = Math.max(12, Math.min(window.innerWidth - popW - 12, rawX));
  quickPreviewPos.y = Math.max(12, Math.min(window.innerHeight - popH - 12, rawY));
  quickPreviewRec.value = ev;
}

function expandFromQuickPreview() {
  if (!quickPreviewRec.value) return;
  const rec = quickPreviewRec.value;
  quickPreviewRec.value = null;
  emit('expand-record', rec);
}

const dateFields = computed(() =>
  props.fields.filter((f) => [UITypes.Date, UITypes.DateTime].includes(f.uidt)),
);

const displayFieldTitle = computed(
  () => props.fields.find((f) => f.is_display_value)?.title || props.fields[0]?.title || 'Title',
);

watch(
  dateFields,
  (list) => {
    if (list.length > 0 && dateFieldTitle.value === 'created_at') {
      dateFieldTitle.value = list[0].title;
    }
  },
  { immediate: true },
);

const todayIso = new Date().toISOString().slice(0, 10);

const periodLabel = computed(() =>
  isVi.value
    ? `Thg ${anchorDate.value.getMonth() + 1} ${anchorDate.value.getFullYear()}`
    : `${monthNames.value[anchorDate.value.getMonth()]} ${anchorDate.value.getFullYear()}`,
);

const visibleWeekdays = computed(() => {
  if (layoutMode.value === 'day') return [weekdaysAll.value[(anchorDate.value.getDay() + 6) % 7]];
  if (layoutMode.value === '3days') {
    return isVi.value ? ['Ngày 1', 'Ngày 2', 'Ngày 3'] : ['Day 1', 'Day 2', 'Day 3'];
  }
  if (layoutMode.value === 'custom') {
    return Array.from({ length: 5 }, (_, i) => (isVi.value ? `N${i + 1}` : `D${i + 1}`));
  }
  return weekendMode.value === 'hide' ? weekdaysAll.value.slice(0, 5) : weekdaysAll.value;
});

const gridColTemplate = computed(() => {
  if (layoutMode.value === 'day') return '1fr';
  if (layoutMode.value === '3days') return 'repeat(3, minmax(0, 1fr))';
  if (layoutMode.value === 'custom') return 'repeat(5, minmax(0, 1fr))';
  if (weekendMode.value === 'hide') return 'repeat(5, minmax(0, 1fr))';
  if (weekendMode.value === 'collapse') return 'repeat(5, minmax(0, 1fr)) 54px 54px';
  return 'repeat(7, minmax(0, 1fr))';
});

function toIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

const visibleDays = computed(() => {
  const a = anchorDate.value;
  const days: Array<{ date: Date; iso: string; isCurrentMonth: boolean; isToday: boolean }> = [];

  if (layoutMode.value === 'day' || layoutMode.value === '3days' || layoutMode.value === 'custom') {
    const count = layoutMode.value === 'day' ? 1 : layoutMode.value === '3days' ? 3 : 10;
    for (let i = 0; i < count; i++) {
      const d = new Date(a.getFullYear(), a.getMonth(), a.getDate() + i);
      const iso = toIso(d);
      days.push({ date: d, iso, isCurrentMonth: true, isToday: iso === todayIso });
    }
    return days;
  }

  let start: Date;
  let totalCells: number;
  if (layoutMode.value === 'week' || layoutMode.value === '2weeks') {
    const dow = (a.getDay() + 6) % 7;
    start = new Date(a.getFullYear(), a.getMonth(), a.getDate() - dow);
    totalCells = layoutMode.value === 'week' ? 7 : 14;
  } else {
    const firstOfMonth = new Date(a.getFullYear(), a.getMonth(), 1);
    const startOffset = (firstOfMonth.getDay() + 6) % 7;
    start = new Date(a.getFullYear(), a.getMonth(), 1 - startOffset);
    totalCells = layoutMode.value === '6weeks' ? 42 : 35;
  }

  for (let i = 0; i < totalCells; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const dow = d.getDay();
    if (weekendMode.value === 'hide' && (dow === 0 || dow === 6)) continue;
    const iso = toIso(d);
    days.push({
      date: d,
      iso,
      isCurrentMonth: d.getMonth() === a.getMonth(),
      isToday: iso === todayIso,
    });
  }
  return days;
});

function extractIso(rec: RecordDto): string | null {
  if (optimisticDates[String(rec.id)]) return optimisticDates[String(rec.id)];
  const raw = rec[dateFieldTitle.value];
  if (!raw) return null;
  const s = String(raw);
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : toIso(d);
}

const eventsByIso = computed(() => {
  const map: Record<string, RecordDto[]> = {};
  for (const r of props.records) {
    const iso = extractIso(r);
    if (!iso) continue;
    if (!map[iso]) map[iso] = [];
    map[iso].push(r);
  }
  return map;
});

function eventsInMonth(year: number, month: number) {
  const prefix = `${year}-${String(month + 1).padStart(2, '0')}`;
  return props.records.filter((r) => extractIso(r)?.startsWith(prefix));
}

const monthEvents = computed(() =>
  eventsInMonth(anchorDate.value.getFullYear(), anchorDate.value.getMonth()),
);

const filteredPeriodEvents = computed(() => {
  const q = sidebarSearch.value.trim().toLowerCase();
  const visibleIsoSet = new Set(visibleDays.value.map((d) => d.iso));
  const list =
    layoutMode.value === 'year'
      ? monthEvents.value
      : props.records.filter((r) => {
          const iso = extractIso(r);
          return iso ? visibleIsoSet.has(iso) : false;
        });
  const baseList = list.length > 0 ? list : monthEvents.value;
  if (!q) return baseList;
  return baseList.filter((r) =>
    String(r[displayFieldTitle.value] || `#${r.id}`).toLowerCase().includes(q),
  );
});

const filteredUnscheduledEvents = computed(() => {
  const q = sidebarSearch.value.trim().toLowerCase();
  const unscheduled = props.records.filter((r) => !extractIso(r));
  if (!q) return unscheduled;
  return unscheduled.filter((r) =>
    String(r[displayFieldTitle.value] || `#${r.id}`).toLowerCase().includes(q),
  );
});

const AT_CALENDAR_PILLS = [
  { bg: 'rgb(209, 226, 255)', border: 'rgb(22, 110, 225)' },
  { bg: 'rgb(207, 245, 209)', border: 'rgb(4, 138, 14)' },
  { bg: 'rgb(255, 224, 204)', border: 'rgb(213, 68, 1)' },
  { bg: 'rgb(224, 218, 253)', border: 'rgb(124, 55, 239)' },
  { bg: 'rgb(196, 236, 255)', border: 'rgb(15, 104, 162)' },
  { bg: 'rgb(255, 212, 224)', border: 'rgb(220, 4, 59)' },
];

function eventCardStyle(ev: RecordDto) {
  const customRowColor = props.rowColors?.[String(ev.id)];
  if (customRowColor) {
    return {
      borderLeft: `4px solid ${customRowColor}`,
      backgroundColor: customRowColor,
      color: getSwatchTextColor(customRowColor),
    };
  }
  const idx = Math.abs(Number(ev.id) || String(ev.id).length) % AT_CALENDAR_PILLS.length;
  const sw = AT_CALENDAR_PILLS[idx];
  switch (eventTheme.value) {
    case 'solid':
      return { backgroundColor: 'var(--at-blue)', color: '#ffffff' };
    case 'pill':
      return { backgroundColor: sw.bg, color: '#1D1F25', borderRadius: '9999px' };
    case 'minimal':
      return { borderLeft: `3px solid ${sw.border}`, backgroundColor: 'transparent', color: 'var(--nc-text-primary)' };
    case 'dot':
      return { backgroundColor: 'transparent', color: 'var(--nc-text-primary)' };
    default: // bordered — Airtable Light2 pastel pill with dark ink
      return {
        borderLeft: `3px solid ${sw.border}`,
        backgroundColor: sw.bg,
        color: '#1D1F25',
      };
  }
}

function startCalPointerDrag(ev: PointerEvent, rec: RecordDto, sourceIso: string | null) {
  if ((ev.target as HTMLElement | null)?.closest('button')) return;
  const startX = ev.clientX;
  const startY = ev.clientY;
  const originEl = ev.currentTarget as HTMLElement | null;
  let moved = false;

  const onMove = (e: PointerEvent) => {
    const dist = Math.hypot(e.clientX - startX, e.clientY - startY);
    if (!moved && dist > 6) {
      moved = true;
      quickPreviewRec.value = null;
      pointerDrag.active = true;
      pointerDrag.recordId = rec.id;
      pointerDrag.record = rec;
      pointerDrag.sourceIso = sourceIso;
      pointerDrag.title = String(rec[displayFieldTitle.value] || `#${rec.id}`);
      pointerDrag.style = eventCardStyle(rec);
    }
    if (!moved) return;
    pointerDrag.x = e.clientX;
    pointerDrag.y = e.clientY;
    const els = document.elementsFromPoint(e.clientX, e.clientY);
    const cell = els.find((el) => (el as HTMLElement).dataset?.calendarDate) as HTMLElement | undefined;
    pointerDrag.targetIso = cell?.dataset?.calendarDate || null;
  };

  const onUp = (e: PointerEvent) => {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    if (moved) {
      const targetIso = pointerDrag.targetIso;
      const recId = pointerDrag.recordId;
      pointerDrag.active = false;
      pointerDrag.targetIso = null;
      pointerDrag.recordId = null;
      pointerDrag.record = null;
      if (targetIso && recId !== null && targetIso !== sourceIso && dateFieldTitle.value !== 'created_at') {
        optimisticDates[String(recId)] = targetIso;
        emit('reschedule', recId, dateFieldTitle.value, targetIso);
      }
    } else if (sourceIso !== null) {
      // Normal click -> open compact Quick-Preview Popover anchored to the pill
      const rect = originEl?.getBoundingClientRect();
      const popW = 310;
      const popH = 220;
      const rawX = rect ? rect.left : e.clientX;
      const rawY = rect ? rect.bottom + 6 : e.clientY + 8;
      quickPreviewPos.x = Math.max(12, Math.min(window.innerWidth - popW - 12, rawX));
      quickPreviewPos.y = Math.max(12, Math.min(window.innerHeight - popH - 12, rawY));
      quickPreviewRec.value = rec;
    }
  };

  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
}

const hasAnyDatedRecord = computed(() => props.records.some((r) => Boolean(extractIso(r))));

function jumpToData() {
  const dated = props.records
    .map((r) => extractIso(r))
    .filter((x): x is string => Boolean(x))
    .sort();
  if (dated.length === 0) return;
  const first = dated[0];
  const [y, m, d] = first.split('-').map(Number);
  anchorDate.value = new Date(y, (m || 1) - 1, d || 1);
}

onMounted(() => {
  if (monthEvents.value.length === 0 && hasAnyDatedRecord.value) {
    jumpToData();
  }
});

function goToday() {
  anchorDate.value = new Date();
}
function shiftPeriod(dir: number) {
  const a = anchorDate.value;
  if (layoutMode.value === 'year') anchorDate.value = new Date(a.getFullYear() + dir, a.getMonth(), 1);
  else if (layoutMode.value === 'week' || layoutMode.value === '2weeks') {
    anchorDate.value = new Date(a.getFullYear(), a.getMonth(), a.getDate() + dir * 7);
  } else if (layoutMode.value === 'day' || layoutMode.value === '3days') {
    anchorDate.value = new Date(a.getFullYear(), a.getMonth(), a.getDate() + dir * (layoutMode.value === 'day' ? 1 : 3));
  } else {
    anchorDate.value = new Date(a.getFullYear(), a.getMonth() + dir, 1);
  }
}
function shiftYear(dir: number) {
  const a = anchorDate.value;
  anchorDate.value = new Date(a.getFullYear() + dir, a.getMonth(), 1);
}
function jumpToMonth(mIdx: number) {
  anchorDate.value = new Date(anchorDate.value.getFullYear(), mIdx, 1);
  if (layoutMode.value === 'year') layoutMode.value = 'month';
}
</script>
