<template>
  <div class="nc-calendar-container flex-1 min-h-0 flex flex-col overflow-hidden">
    <!-- Unified Single 44px Airtable-Style Calendar Controls (teleported into #nc-view-inline-controls-host) -->
    <Teleport v-if="inlineHostReady" to="#nc-view-inline-controls-host">
      <div class="flex items-center gap-1" data-testid="calendar-unified-controls">
        <!-- Calendar Date Range & Display Settings Popover -->
        <a-popover trigger="click" placement="bottomLeft">
          <template #content>
            <div class="w-72 space-y-2.5 text-xs p-0.5">
              <div class="font-semibold text-[13px]">{{ $t('cal3.dateRangeBtn') }}</div>
              <div>
                <label class="block text-[11px] font-medium mb-1">{{ $t('cal3.dateField') }}</label>
                <a-select v-model:value="dateFieldTitle" size="small" class="w-full" data-testid="cal-start-date-select">
                  <a-select-option v-for="df in dateFields" :key="df.id" :value="df.title">
                    {{ df.title }}
                  </a-select-option>
                  <a-select-option value="created_at">{{ $t('cal3.createdTime') }}</a-select-option>
                </a-select>
              </div>
              <div>
                <label class="block text-[11px] font-medium mb-1">{{ $t('pass2.calEndDateField') }}</label>
                <a-select v-model:value="endDateFieldTitle" size="small" class="w-full" data-testid="cal-end-date-select">
                  <a-select-option value="__none__">{{ $t('pass2.calEndDateNone') }}</a-select-option>
                  <a-select-option v-for="df in dateFields" :key="`end-${df.id}`" :value="df.title">
                    {{ df.title }}
                  </a-select-option>
                </a-select>
              </div>
              <div>
                <label class="block text-[11px] font-medium mb-1">{{ $t('cal3.layoutMode') }}</label>
                <a-select v-model:value="layoutMode" size="small" class="w-full nc-cal-mode-select">
                  <a-select-option value="day">{{ $t('p1.calendar.modeDay') }}</a-select-option>
                  <a-select-option value="3days">{{ $t('p1.calendar.mode3Day') }}</a-select-option>
                  <a-select-option value="week">{{ $t('p1.calendar.modeWeek') }}</a-select-option>
                  <a-select-option value="2weeks">{{ $t('p1.calendar.mode2Week') }}</a-select-option>
                  <a-select-option value="month">{{ $t('p1.calendar.modeMonth') }}</a-select-option>
                  <a-select-option value="6weeks">{{ $t('p1.calendar.mode6Weeks') }}</a-select-option>
                  <a-select-option value="year">{{ $t('p1.calendar.modeYear') }}</a-select-option>
                  <a-select-option value="custom">{{ $t('p1.calendar.modeCustom') }}</a-select-option>
                </a-select>
              </div>
              <div class="grid grid-cols-2 gap-2">
                <div>
                  <label class="block text-[11px] font-medium mb-1">{{ $t('cal3.weekendMode') }}</label>
                  <a-select v-model:value="weekendMode" size="small" class="w-full">
                    <a-select-option value="show">{{ $t('cal3.showWeekends') }}</a-select-option>
                    <a-select-option value="collapse">{{ $t('cal3.collapseWeekends') }}</a-select-option>
                    <a-select-option value="hide">{{ $t('cal3.hideWeekends') }}</a-select-option>
                  </a-select>
                </div>
                <div>
                  <label class="block text-[11px] font-medium mb-1">{{ $t('cal3.eventTheme') }}</label>
                  <a-select v-model:value="eventTheme" size="small" class="w-full">
                    <a-select-option value="bordered">{{ $t('cal3.themeBordered') }}</a-select-option>
                    <a-select-option value="dot">{{ $t('cal3.themeDot') }}</a-select-option>
                    <a-select-option value="solid">{{ $t('cal3.themeSolid') }}</a-select-option>
                    <a-select-option value="minimal">{{ $t('cal3.themeMinimal') }}</a-select-option>
                    <a-select-option value="pill">{{ $t('cal3.themePill') }}</a-select-option>
                  </a-select>
                </div>
              </div>
            </div>
          </template>
          <button
            type="button"
            class="nc-toolbar-btn nc-ghost-btn"
            data-testid="cal-settings-btn"
          >
            <CalendarDays class="w-3.5 h-3.5 opacity-75" />
            <span class="max-w-[180px] truncate">
              {{ endDateFieldTitle && endDateFieldTitle !== '__none__' ? `${dateFieldTitle} → ${endDateFieldTitle}` : dateFieldTitle }}
            </span>
          </button>
        </a-popover>

        <div class="w-[1px] h-4 mx-0.5 shrink-0" :style="{ backgroundColor: 'var(--nc-border-subtle)' }" />

        <button type="button" class="nc-toolbar-btn nc-ghost-btn !px-1.5" @click="shiftPeriod(-1)">
          <ChevronLeft class="w-3.5 h-3.5" />
        </button>
        <span class="text-[12.5px] font-semibold px-1.5 whitespace-nowrap" :style="{ color: 'var(--nc-text-primary)' }">
          {{ periodLabel }}
        </span>
        <button type="button" class="nc-toolbar-btn nc-ghost-btn !px-1.5" @click="shiftPeriod(1)">
          <ChevronRight class="w-3.5 h-3.5" />
        </button>

        <button type="button" class="nc-toolbar-btn nc-ghost-btn" @click="goToday">
          <span>{{ $t('cal3.today') }}</span>
        </button>

        <button
          v-if="hasAnyDatedRecord"
          type="button"
          class="nc-toolbar-btn nc-ghost-btn nc-cal-jump-data-btn hidden xl:inline-flex"
          @click="jumpToData"
        >
          <span>{{ $t('batch4.jumpToData') }}</span>
        </button>

        <button
          type="button"
          class="nc-toolbar-btn nc-ghost-btn nc-cal-see-records-btn"
          :style="recordsSidebarOpen ? { backgroundColor: '#e8f1fd', color: '#166ee1' } : {}"
          @click="recordsSidebarOpen = !recordsSidebarOpen"
        >
          <PanelRight class="w-3.5 h-3.5 opacity-75" />
          <span class="hidden xl:inline">{{ recordsSidebarOpen ? $t('p1.calendar.hideRecords') : $t('p1.calendar.seeRecords') }}</span>
          <span class="text-[11px] opacity-70">({{ records.length }})</span>
        </button>
      </div>
    </Teleport>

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

        <!-- Week Rows Matrix (supports multi-day horizontal spanning bars!) -->
        <div v-else class="flex-1 flex flex-col min-h-0">
          <div
            v-for="(week, wIdx) in visibleWeeks"
            :key="`wk-${wIdx}`"
            class="nc-cal-week-row relative flex-1 min-h-[112px] flex flex-col border-b last:border-b-0"
            :style="{ borderColor: 'var(--nc-grid-line)' }"
          >
            <!-- Underlying Day Cells Grid (full height drop-zones + top day number bar) -->
            <div
              class="absolute inset-0 grid"
              :style="{ gridTemplateColumns: weekGridColTemplate(week) }"
            >
              <div
                v-for="day in week.days"
                :key="day.iso"
                :data-date="day.iso"
                :data-calendar-date="day.iso"
                class="nc-cal-day-cell p-1.5 border-r last:border-r-0 flex flex-col justify-between transition-colors select-none"
                :style="{
                  borderColor: pointerDrag.active && pointerDrag.targetIso === day.iso ? '#166EE1' : 'var(--nc-grid-line)',
                  backgroundColor: pointerDrag.active && pointerDrag.targetIso === day.iso
                    ? 'var(--nc-sidebar-active-bg)'
                    : day.isCurrentMonth
                      ? 'var(--nc-bg-elevated)'
                      : 'var(--nc-grid-header-bg)',
                }"
              >
                <div class="flex items-center justify-between text-[12px] relative z-[2]">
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

                <!-- Pointer-drag dashed drop preview inside destination day -->
                <div
                  v-if="pointerDrag.active && pointerDrag.targetIso === day.iso && pointerDrag.sourceIso !== day.iso"
                  class="nc-cal-drop-preview h-[22px] px-2 rounded-[4px] border-2 border-dashed flex items-center text-[11.5px] font-medium truncate pointer-events-none relative z-[3]"
                  style="border-color: #166EE1; background-color: rgba(22, 110, 225, 0.12); color: #166EE1"
                >
                  {{ pointerDrag.title }}
                </div>
              </div>
            </div>

            <!-- Multi-day & Single-day Event Lanes Overlay (CSS Grid ColSpan) -->
            <div class="relative z-[1] mt-[30px] px-1 pb-1 space-y-1 pointer-events-none overflow-hidden">
              <div
                v-for="(lane, lIdx) in week.visibleLanes"
                :key="`lane-${wIdx}-${lIdx}`"
                class="grid gap-1"
                :style="{ gridTemplateColumns: weekGridColTemplate(week) }"
              >
                <div
                  v-for="seg in lane"
                  :key="`seg-${seg.ev.id}-${wIdx}`"
                  :data-spanning="seg.isMultiDay ? 'true' : 'false'"
                  :data-col-span="seg.colSpan"
                  class="nc-cal-card pointer-events-auto h-[22px] px-2 text-[11.5px] font-medium truncate cursor-grab active:cursor-grabbing flex items-center gap-1.5 transition-opacity select-none touch-none"
                  :style="{
                    ...eventCardStyle(seg.ev),
                    gridColumn: `${seg.startCol + 1} / span ${seg.colSpan}`,
                    borderTopLeftRadius: seg.startsBeforeWeek ? '0px' : '4px',
                    borderBottomLeftRadius: seg.startsBeforeWeek ? '0px' : '4px',
                    borderTopRightRadius: seg.endsAfterWeek ? '0px' : '4px',
                    borderBottomRightRadius: seg.endsAfterWeek ? '0px' : '4px',
                    opacity: pointerDrag.active && String(pointerDrag.recordId) === String(seg.ev.id) ? 0.28 : 1,
                  }"
                  :title="seg.dateRangeLabel ? `${seg.ev[displayFieldTitle] || `#${seg.ev.id}`} (${seg.dateRangeLabel})` : String(seg.ev[displayFieldTitle] || `#${seg.ev.id}`)"
                  @pointerdown.left="startCalPointerDrag($event, seg.ev, seg.startIso)"
                  @contextmenu.prevent="(e) => $emit('record-context-menu', seg.ev, e)"
                >
                  <span
                    v-if="eventTheme === 'dot'"
                    class="w-2 h-2 rounded-full shrink-0"
                    style="background: var(--at-blue)"
                  />
                  <span class="truncate">{{ seg.ev[displayFieldTitle] || `#${seg.ev.id}` }}</span>
                </div>
              </div>

              <!-- Overflow +N More Trigger -->
              <div v-if="week.overflowEvents.length > 0" class="flex justify-end px-1">
                <a-popover trigger="click" placement="bottomRight">
                  <template #content>
                    <div class="w-[240px] space-y-1 p-0.5 max-h-[240px] overflow-y-auto">
                      <div
                        v-for="ev in week.overflowEvents"
                        :key="`wov-${ev.id}`"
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
                    class="pointer-events-auto px-1.5 py-0.5 rounded text-[11px] font-semibold border-0 bg-transparent cursor-pointer hover:bg-[var(--nc-hover-bg)]"
                    :style="{ color: 'var(--at-blue)' }"
                    @click.stop
                  >
                    {{ $t('cal3.moreCount', { count: week.overflowEvents.length }) }}
                  </button>
                </a-popover>
              </div>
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
import { CalendarDays, ChevronLeft, ChevronRight, PanelRight } from 'lucide-vue-next';
import { formatCellDisplay, resolveSelectOptionStyle } from '~/utils/cellFormat';

const inlineHostReady = ref(false);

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
const endDateFieldTitle = ref<string>('__none__');
const hasUserPickedEndField = ref(false);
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
      if (typeof m.calEndDateFieldTitle === 'string') {
        endDateFieldTitle.value = m.calEndDateFieldTitle;
        hasUserPickedEndField.value = true;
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

watch([layoutMode, weekendMode, eventTheme, dateFieldTitle, endDateFieldTitle, recordsSidebarOpen], () => {
  if (hydratingCalMeta) return;
  if (saveCalTimer) clearTimeout(saveCalTimer);
  saveCalTimer = setTimeout(() => {
    emit('save-meta', {
      calLayoutMode: layoutMode.value,
      calWeekendMode: weekendMode.value,
      calEventTheme: eventTheme.value,
      calDateFieldTitle: dateFieldTitle.value,
      calEndDateFieldTitle: endDateFieldTitle.value,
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
    if (!hasUserPickedEndField.value && endDateFieldTitle.value === '__none__' && list.length >= 2) {
      const candidate = list.find((df) => df.title !== dateFieldTitle.value);
      if (candidate) {
        hydratingCalMeta = true;
        endDateFieldTitle.value = candidate.title;
        nextTick(() => {
          hydratingCalMeta = false;
        });
      }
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

function extractIsoForField(rec: RecordDto, fieldTitle: string): string | null {
  const raw = rec[fieldTitle];
  if (!raw) return null;
  const s = String(raw);
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : toIso(d);
}

function extractIso(rec: RecordDto): string | null {
  if (optimisticDates[String(rec.id)]) return optimisticDates[String(rec.id)];
  return extractIsoForField(rec, dateFieldTitle.value);
}

function extractEndIso(rec: RecordDto, startIso: string): string {
  if (!endDateFieldTitle.value || endDateFieldTitle.value === '__none__') return startIso;
  const endRaw = extractIsoForField(rec, endDateFieldTitle.value);
  if (!endRaw || endRaw < startIso) return startIso;
  return endRaw;
}

interface CalWeekSeg {
  ev: RecordDto;
  startCol: number;
  colSpan: number;
  startsBeforeWeek: boolean;
  endsAfterWeek: boolean;
  isMultiDay: boolean;
  startIso: string;
  dateRangeLabel: string;
}

function weekGridColTemplate(week: { days: Array<any> }): string {
  if (layoutMode.value === 'day') return '1fr';
  if (layoutMode.value === '3days') return `repeat(${week.days.length}, minmax(0, 1fr))`;
  if (layoutMode.value === 'custom') return `repeat(${week.days.length}, minmax(0, 1fr))`;
  if (weekendMode.value === 'hide') return `repeat(${week.days.length}, minmax(0, 1fr))`;
  if (weekendMode.value === 'collapse' && week.days.length === 7) {
    return 'repeat(5, minmax(0, 1fr)) 54px 54px';
  }
  return `repeat(${week.days.length}, minmax(0, 1fr))`;
}

const visibleWeeks = computed(() => {
  const days = visibleDays.value;
  const colsPerWeek =
    layoutMode.value === 'day'
      ? 1
      : layoutMode.value === '3days'
        ? 3
        : layoutMode.value === 'custom'
          ? 5
          : weekendMode.value === 'hide'
            ? 5
            : 7;

  const chunks: Array<typeof days> = [];
  for (let i = 0; i < days.length; i += colsPerWeek) {
    chunks.push(days.slice(i, i + colsPerWeek));
  }

  const MAX_VISIBLE_LANES = 4;

  return chunks.map((weekDays) => {
    if (weekDays.length === 0) {
      return { days: weekDays, visibleLanes: [] as CalWeekSeg[][], overflowEvents: [] as RecordDto[] };
    }
    const wStart = weekDays[0].iso;
    const wEnd = weekDays[weekDays.length - 1].iso;

    const overlapping: CalWeekSeg[] = [];
    for (const r of props.records) {
      const startIso = extractIso(r);
      if (!startIso) continue;
      const endIso = extractEndIso(r, startIso);
      if (endIso < wStart || startIso > wEnd) continue;

      let startCol = weekDays.findIndex((d) => d.iso >= startIso);
      if (startCol === -1) startCol = 0;
      let endCol = -1;
      for (let c = weekDays.length - 1; c >= 0; c--) {
        if (weekDays[c].iso <= endIso) {
          endCol = c;
          break;
        }
      }
      if (endCol < startCol) continue;

      overlapping.push({
        ev: r,
        startCol,
        colSpan: endCol - startCol + 1,
        startsBeforeWeek: startIso < wStart,
        endsAfterWeek: endIso > wEnd,
        isMultiDay: endIso > startIso,
        startIso,
        dateRangeLabel: endIso > startIso ? `${startIso} → ${endIso}` : startIso,
      });
    }

    // Sort multi-day spanning events first so they get clean top horizontal tracks
    overlapping.sort((a, b) => a.startCol - b.startCol || b.colSpan - a.colSpan);

    const lanes: CalWeekSeg[][] = [];
    const laneEndCols: number[] = [];

    for (const seg of overlapping) {
      const segEnd = seg.startCol + seg.colSpan - 1;
      let placed = false;
      for (let l = 0; l < lanes.length; l++) {
        if (laneEndCols[l] < seg.startCol) {
          lanes[l].push(seg);
          laneEndCols[l] = segEnd;
          placed = true;
          break;
        }
      }
      if (!placed) {
        lanes.push([seg]);
        laneEndCols.push(segEnd);
      }
    }

    const visibleLanes = lanes.slice(0, MAX_VISIBLE_LANES);
    const overflowEvents = lanes.slice(MAX_VISIBLE_LANES).flat().map((s) => s.ev);

    return {
      days: weekDays,
      visibleLanes,
      overflowEvents,
    };
  });
});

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
      // Clicking a calendar event directly opens ExpandedRecordModal
      emit('expand-record', rec);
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
  nextTick(() => {
    inlineHostReady.value = Boolean(document.getElementById('nc-view-inline-controls-host'));
  });
  setTimeout(() => {
    inlineHostReady.value = Boolean(document.getElementById('nc-view-inline-controls-host'));
  }, 120);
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
