<template>
  <div class="nc-gantt-view flex-1 min-h-0 flex flex-col overflow-hidden">
    <!-- Gantt Header Controls (44px toolbar header) -->
    <div
      class="px-4 min-h-[44px] py-1.5 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
      :style="{
        backgroundColor: 'var(--nc-bg-elevated)',
        borderColor: 'var(--nc-grid-line)',
      }"
    >
      <div class="flex items-center gap-2 flex-wrap">
        <a-segmented
          v-model:value="scale"
          size="small"
          :options="[
            { label: $t('phase3.timeline.day'), value: 'day' },
            { label: $t('phase3.timeline.week'), value: 'week' },
            { label: $t('phase3.timeline.month'), value: 'month' },
            { label: $t('phase3.timeline.quarter'), value: 'quarter' },
          ]"
        />
        <a-button size="small" @click="scrollToToday">{{ $t('cal3.today') }}</a-button>
        <a-button
          v-if="ganttTasks.length > 0"
          size="small"
          class="nc-gantt-jump-data-btn"
          @click="scrollToData"
        >
          {{ $t('batch4.jumpToData') }}
        </a-button>
        <span class="text-xs opacity-65">
          {{ startDateFieldTitle }} → {{ endDateFieldTitle }}
        </span>
        <a-tag color="blue" class="!m-0">
          {{ dependencies.length }} {{ $t('phase3.gantt.dependencies') }}
        </a-tag>
        <a-checkbox v-model:checked="skipWeekends" class="!text-xs">
          {{ $t('phase3.gantt.skipWeekends') }}
        </a-checkbox>
      </div>

      <div class="flex items-center gap-1.5">
        <!-- Add Dependency Link Popover -->
        <a-popover v-model:open="depPopoverOpen" trigger="click" placement="bottomRight">
          <template #content>
            <div class="w-[300px] space-y-2 text-xs">
              <div class="font-semibold">{{ $t('phase3.gantt.addDependency') }}</div>
              <div>
                <label class="block opacity-70 mb-0.5">{{ $t('phase3.gantt.predecessor') }}</label>
                <a-select v-model:value="newDep.predecessor" size="small" style="width: 100%">
                  <a-select-option v-for="t in ganttTasks" :key="t.record.id" :value="String(t.record.id)">
                    #{{ t.record.id }} — {{ displayTitle(t.record) }}
                  </a-select-option>
                </a-select>
              </div>
              <div>
                <label class="block opacity-70 mb-0.5">{{ $t('phase3.gantt.successor') }}</label>
                <a-select v-model:value="newDep.successor" size="small" style="width: 100%">
                  <a-select-option v-for="t in ganttTasks" :key="t.record.id" :value="String(t.record.id)">
                    #{{ t.record.id }} — {{ displayTitle(t.record) }}
                  </a-select-option>
                </a-select>
              </div>
              <div class="grid grid-cols-2 gap-2">
                <div>
                  <label class="block opacity-70 mb-0.5">{{ $t('phase3.gantt.linkType') }}</label>
                  <a-select v-model:value="newDep.type" size="small" style="width: 100%">
                    <a-select-option value="FS">FS (Finish → Start)</a-select-option>
                    <a-select-option value="SS">SS (Start → Start)</a-select-option>
                    <a-select-option value="FF">FF (Finish → Finish)</a-select-option>
                    <a-select-option value="SF">SF (Start → Finish)</a-select-option>
                  </a-select>
                </div>
                <div>
                  <label class="block opacity-70 mb-0.5">{{ $t('phase3.gantt.lagDays') }}</label>
                  <a-input-number v-model:value="newDep.lag" size="small" style="width: 100%" />
                </div>
              </div>
              <div class="flex justify-end pt-1">
                <a-button size="small" type="primary" :loading="savingDep" @click="createDep">
                  {{ $t('common.create') }}
                </a-button>
              </div>
            </div>
          </template>
          <a-button size="small" type="primary">+ {{ $t('phase3.gantt.linkDependency') }}</a-button>
        </a-popover>

        <a-button size="small" @click="uiStore.openTableTools('date-dependencies')">
          {{ $t('phase3.gantt.dateDependencies') }}
        </a-button>
      </div>
    </div>

    <!-- Split Task Tree + Draggable Splitter + Gantt Chart (100% Row-Aligned) -->
    <div class="flex-1 min-h-0 flex overflow-hidden">
      <!-- Left Task Tree (synced vertical scroll!) -->
      <div
        ref="leftPaneRef"
        class="nc-gantt-left-pane shrink-0 border-r flex flex-col overflow-y-auto overflow-x-hidden"
        :style="{
          width: `${leftPaneWidth}px`,
          backgroundColor: 'var(--nc-bg-elevated)',
          borderColor: 'var(--nc-grid-line)',
        }"
        @scroll="syncScroll('left')"
      >
        <div
          class="sticky top-0 z-10 h-[52px] px-3 border-b flex items-center justify-between text-xs font-semibold shrink-0"
          :style="{ borderColor: 'var(--nc-grid-line)', backgroundColor: 'var(--nc-grid-header-bg)' }"
        >
          <span>{{ $t('phase3.gantt.task') }}</span>
          <span class="opacity-65">{{ $t('phase3.gantt.dates') }}</span>
        </div>

        <div
          v-for="task in ganttTasks"
          :key="task.record.id"
          class="nc-gantt-left-row h-[36px] px-3 border-b flex items-center justify-between gap-2 text-[12.5px] cursor-pointer hover:bg-[var(--nc-hover-bg)] shrink-0"
          :style="{ borderColor: 'var(--nc-border-subtle)' }"
          @click="emit('expandRecord', task.record)"
        >
          <span class="flex items-center gap-1.5 min-w-0">
            <span v-if="task.isMilestone" class="text-amber-500 font-bold" title="Milestone">◆</span>
            <span class="truncate font-medium">{{ displayTitle(task.record) }}</span>
          </span>
          <span class="text-[11px] opacity-65 shrink-0 tabular-nums">
            {{ formatIsoDate(task.start).slice(5) }}→{{ formatIsoDate(task.end).slice(5) }}
          </span>
        </div>
      </div>

      <!-- Draggable Vertical Splitter -->
      <div
        class="w-[4px] shrink-0 cursor-col-resize hover:bg-[#166EE1]/50 transition-colors"
        :style="{ backgroundColor: 'transparent' }"
        @mousedown.prevent="startSplitterDrag"
      />

      <!-- Right Timeline Canvas + SVG Dependency Connectors (synced vertical scroll!) -->
      <div
        ref="rightPaneRef"
        class="nc-gantt-right-pane flex-1 min-w-0 overflow-auto relative"
        @scroll="syncScroll('right')"
      >
        <div :style="{ width: `${totalWidthPx}px`, height: `${Math.max(240, ganttTasks.length * 36 + 52)}px` }" class="relative">
          <!-- 2-Tier Non-Overlapping Date Header (52px) -->
          <div
            class="nc-gantt-header sticky top-0 z-20 h-[52px] border-b flex flex-col select-none"
            :style="{
              backgroundColor: 'var(--nc-grid-header-bg)',
              borderColor: 'var(--nc-grid-line)',
            }"
          >
            <div class="h-[24px] flex border-b" :style="{ borderColor: 'var(--nc-grid-line)' }">
              <div
                v-for="mg in monthGroups"
                :key="mg.key"
                class="shrink-0 h-full px-2 border-r flex items-center text-[11px] font-semibold truncate"
                :style="{ width: `${mg.dayCount * dayWidthPx}px`, borderColor: 'var(--nc-grid-line)', color: 'var(--nc-text-primary)' }"
              >
                {{ mg.label }}
              </div>
            </div>
            <div v-if="scale === 'quarter'" class="h-[28px] flex">
              <div
                v-for="wg in quarterWeekGroups"
                :key="wg.key"
                class="shrink-0 h-full border-r flex items-center justify-center text-[10.5px] font-medium truncate"
                :style="{
                  width: `${wg.dayCount * dayWidthPx}px`,
                  borderColor: 'var(--nc-grid-line)',
                  color: wg.containsToday ? 'var(--at-blue)' : 'var(--nc-text-secondary)',
                }"
              >
                {{ wg.label }}
              </div>
            </div>
            <div v-else class="h-[28px] flex">
              <div
                v-for="d in timelineDays"
                :key="d.iso"
                class="shrink-0 h-full border-r flex items-center justify-center text-[10.5px] tabular-nums"
                :style="{
                  width: `${dayWidthPx}px`,
                  borderColor: 'var(--nc-grid-line)',
                  backgroundColor: d.isWeekend ? 'rgba(148,163,184,0.12)' : 'transparent',
                  color: d.isToday ? 'var(--at-blue)' : 'var(--nc-text-secondary)',
                  fontWeight: d.isToday ? 700 : 500,
                }"
              >
                {{ d.dayLabel }}
              </div>
            </div>
          </div>

          <!-- Vertical Today Indicator Line -->
          <div
            v-if="ganttTodayOffsetPx >= 0"
            class="absolute top-[52px] bottom-0 w-[2px] z-10 pointer-events-none"
            :style="{ left: `${ganttTodayOffsetPx}px`, backgroundColor: 'var(--at-blue)' }"
          />

          <!-- Row grid lines -->
          <div class="relative" :style="{ height: `${ganttTasks.length * 36}px` }">
            <div
              v-for="task in ganttTasks"
              :key="`row-${task.record.id}`"
              class="h-[36px] border-b relative"
              :style="{ borderColor: 'var(--nc-border-subtle)' }"
            />

            <!-- SVG Dependency Connectors Overlay -->
            <svg
              class="nc-gantt-svg absolute inset-0 w-full h-full pointer-events-none z-10"
              :width="totalWidthPx"
              :height="Math.max(36, ganttTasks.length * 36)"
            >
              <defs>
                <marker
                  id="nc-gantt-arrow"
                  markerWidth="8"
                  markerHeight="8"
                  refX="7"
                  refY="4"
                  orient="auto"
                >
                  <path d="M0,0 L8,4 L0,8 Z" fill="#166EE1" />
                </marker>
              </defs>
              <g v-for="edge in svgEdges" :key="edge.id">
                <path
                  :d="edge.path"
                  fill="none"
                  stroke="#166EE1"
                  stroke-width="1.75"
                  marker-end="url(#nc-gantt-arrow)"
                  class="pointer-events-auto cursor-pointer hover:stroke-red-500"
                  @click="removeDep(edge.id)"
                >
                  <title>{{ edge.label }} (Click to delete)</title>
                </path>
              </g>
            </svg>

            <!-- Task Bars & Milestone Diamonds -->
            <template v-for="(task, rowIdx) in ganttTasks" :key="`bar-${task.record.id}`">
              <!-- Milestone Diamond -->
              <div
                v-if="task.isMilestone"
                class="nc-gantt-milestone absolute z-20 w-[18px] h-[18px] rotate-45 rounded-[3px] shadow cursor-grab active:cursor-grabbing"
                :style="{
                  left: `${barCoords(task).left + dayWidthPx / 2 - 9}px`,
                  top: `${rowIdx * 36 + 9}px`,
                  backgroundColor: 'var(--at-yellow)',
                  border: '2px solid #ffffff',
                }"
                :title="`${displayTitle(task.record)} (Milestone: ${formatIsoDate(task.start)})`"
                @pointerdown.stop="startDrag($event, task, 'move')"
                @click.stop="onBarClick(task.record)"
              />

              <!-- Standard Gantt Task Bar -->
              <div
                v-else
                class="nc-gantt-bar absolute z-20 h-[24px] rounded-[6px] px-2 flex items-center justify-between text-[12px] font-medium text-white cursor-grab active:cursor-grabbing select-none"
                :style="{
                  left: `${barCoords(task).left}px`,
                  width: `${barCoords(task).width}px`,
                  top: `${rowIdx * 36 + 6}px`,
                  backgroundColor: lastCascadedIds.has(String(task.record.id)) ? 'var(--at-green)' : 'var(--at-blue)',
                  boxShadow: 'var(--elevation-low)',
                }"
                @pointerdown.stop="startDrag($event, task, 'move')"
                @click.stop="onBarClick(task.record)"
              >
                <div
                  class="absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize rounded-l-md hover:bg-black/25"
                  @pointerdown.stop="startDrag($event, task, 'resize-left')"
                />
                <span class="truncate pointer-events-none pl-1">
                  {{ displayTitle(task.record) }}
                </span>
                <div
                  class="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize rounded-r-md hover:bg-black/25"
                  @pointerdown.stop="startDrag($event, task, 'resize-right')"
                />
              </div>
            </template>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import {
  addDaysUtc,
  diffDaysUtc,
  enumerateDatesUtc,
  formatIsoDate,
  parseIsoDate,
  UITypes,
  type DateDependencyConfigDto,
  type DependencyLinkType,
  type FieldDto,
  type GanttRescheduleResponse,
  type RecordDto,
  type TaskDependencyDto,
  type TimelineScale,
} from '@nc/shared';
import { message } from 'ant-design-vue';

const props = defineProps<{
  tableId: string;
  fields: FieldDto[];
  records: RecordDto[];
}>();

const emit = defineEmits<{
  cascaded: [];
  expandRecord: [record: RecordDto];
}>();

const api = useApi();
const uiStore = useUiStore();

const leftPaneRef = ref<HTMLElement | null>(null);
const rightPaneRef = ref<HTMLElement | null>(null);
const leftPaneWidth = ref(280);
let syncingScroll = false;

function syncScroll(src: 'left' | 'right') {
  if (syncingScroll) return;
  const from = src === 'left' ? leftPaneRef.value : rightPaneRef.value;
  const to = src === 'left' ? rightPaneRef.value : leftPaneRef.value;
  if (!from || !to) return;
  syncingScroll = true;
  to.scrollTop = from.scrollTop;
  requestAnimationFrame(() => {
    syncingScroll = false;
  });
}

function startSplitterDrag(ev: MouseEvent) {
  const startX = ev.clientX;
  const startW = leftPaneWidth.value;
  const onMove = (e: MouseEvent) => {
    leftPaneWidth.value = Math.max(200, Math.min(460, startW + (e.clientX - startX)));
  };
  const onUp = () => {
    window.removeEventListener('mousemove', onMove);
    window.removeEventListener('mouseup', onUp);
  };
  window.addEventListener('mousemove', onMove);
  window.addEventListener('mouseup', onUp);
}

const scale = ref<TimelineScale>('month');
const { locale } = useI18n();
const isVi = computed(() => String(locale.value || '').startsWith('vi'));
const depConfig = ref<DateDependencyConfigDto | null>(null);
const dependencies = ref<TaskDependencyDto[]>([]);
const skipWeekends = ref(false);
const depPopoverOpen = ref(false);
const savingDep = ref(false);
const lastCascadedIds = ref<Set<string>>(new Set());

const newDep = reactive<{
  predecessor: string;
  successor: string;
  type: DependencyLinkType;
  lag: number;
}>({
  predecessor: '',
  successor: '',
  type: 'FS',
  lag: 0,
});

const dateFields = computed(() =>
  props.fields.filter((f) => f.uidt === UITypes.Date || f.uidt === UITypes.DateTime),
);
const primaryField = computed(() => props.fields.find((f) => f.is_display_value) || props.fields[0]);

const startDateFieldTitle = computed(() => {
  const byCfg = props.fields.find((f) => f.id === depConfig.value?.start_date_field_id);
  return byCfg?.title || dateFields.value[0]?.title || 'Start Date';
});

const endDateFieldTitle = computed(() => {
  const byCfg = props.fields.find((f) => f.id === depConfig.value?.end_date_field_id);
  return byCfg?.title || dateFields.value[1]?.title || startDateFieldTitle.value;
});

const milestoneFieldTitle = computed(() => {
  const byCfg = props.fields.find((f) => f.id === depConfig.value?.milestone_field_id);
  return byCfg?.title || props.fields.find((f) => f.uidt === UITypes.Checkbox)?.title || null;
});

const dayWidthPx = computed(() => {
  if (scale.value === 'day') return 42;
  if (scale.value === 'week') return 28;
  if (scale.value === 'month') return 22;
  return 10;
});

interface GanttTask {
  record: RecordDto;
  start: Date;
  end: Date;
  isMilestone: boolean;
}

const ganttTasks = computed<GanttTask[]>(() => {
  const out: GanttTask[] = [];
  for (const r of props.records) {
    const s = parseIsoDate(r[startDateFieldTitle.value]);
    const e = parseIsoDate(r[endDateFieldTitle.value]) || s;
    if (!s || !e) continue;
    const normS = s <= e ? s : e;
    const normE = e >= s ? e : s;
    const explicitMilestone = milestoneFieldTitle.value ? Boolean(r[milestoneFieldTitle.value]) : false;
    out.push({
      record: r,
      start: normS,
      end: normE,
      isMilestone: explicitMilestone || normS.getTime() === normE.getTime(),
    });
  }
  return out;
});

const windowRange = computed(() => {
  const today = parseIsoDate(new Date().toISOString())!;
  let minD = addDaysUtc(today, -5);
  let maxD = addDaysUtc(today, 30);
  for (const t of ganttTasks.value) {
    if (t.start < minD) minD = addDaysUtc(t.start, -4);
    if (t.end > maxD) maxD = addDaysUtc(t.end, 10);
  }
  return { start: minD, end: maxD };
});

const timelineDays = computed(() => {
  const todayIso = formatIsoDate(parseIsoDate(new Date().toISOString())!);
  return enumerateDatesUtc(windowRange.value.start, windowRange.value.end).map((d, i) => {
    const iso = formatIsoDate(d);
    const wd = d.getUTCDay();
    return {
      date: d,
      iso,
      isToday: iso === todayIso,
      isWeekend: wd === 0 || wd === 6,
      dayLabel: String(d.getUTCDate()),
      monthKey: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`,
      monthLabel: isVi.value
        ? `Thg ${d.getUTCMonth() + 1} ${d.getUTCFullYear()}`
        : d.toLocaleString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' }),
      showMonth: i === 0 || d.getUTCDate() === 1,
    };
  });
});

const monthGroups = computed(() => {
  const groups: Array<{ key: string; label: string; dayCount: number }> = [];
  for (const d of timelineDays.value) {
    const last = groups[groups.length - 1];
    if (last && last.key === d.monthKey) last.dayCount++;
    else groups.push({ key: d.monthKey, label: d.monthLabel, dayCount: 1 });
  }
  return groups;
});

const quarterWeekGroups = computed(() => {
  const groups: Array<{ key: string; label: string; dayCount: number; containsToday: boolean }> = [];
  for (const d of timelineDays.value) {
    const weekOfMonth = Math.floor((d.date.getUTCDate() - 1) / 7) + 1;
    const key = `${d.monthKey}-W${weekOfMonth}`;
    const last = groups[groups.length - 1];
    if (last && last.key === key) {
      last.dayCount++;
      if (d.isToday) last.containsToday = true;
    } else {
      groups.push({ key, label: `W${weekOfMonth}`, dayCount: 1, containsToday: d.isToday });
    }
  }
  return groups;
});

function scrollToToday() {
  if (rightPaneRef.value && ganttTodayOffsetPx.value > 0) {
    rightPaneRef.value.scrollTo({ left: Math.max(0, ganttTodayOffsetPx.value - 180), behavior: 'smooth' });
  }
}

function scrollToData(instant = false) {
  if (!rightPaneRef.value || ganttTasks.value.length === 0) return;
  let earliest = ganttTasks.value[0].start;
  for (const t of ganttTasks.value) {
    if (t.start < earliest) earliest = t.start;
  }
  const offsetDays = diffDaysUtc(windowRange.value.start, earliest);
  rightPaneRef.value.scrollTo({
    left: Math.max(0, offsetDays * dayWidthPx.value - 60),
    behavior: instant ? 'auto' : 'smooth',
  });
}

watch(scale, () => {
  nextTick(() => scrollToData(true));
});

onMounted(() => {
  setTimeout(() => scrollToData(true), 150);
});

const totalWidthPx = computed(() => Math.max(600, timelineDays.value.length * dayWidthPx.value));

const ganttTodayOffsetPx = computed(() => {
  const idx = timelineDays.value.findIndex((d) => d.isToday);
  return idx >= 0 ? idx * dayWidthPx.value + dayWidthPx.value / 2 : -1;
});

const dragState = reactive<{
  active: boolean;
  moved: boolean;
  rowId: string | number | null;
  mode: 'move' | 'resize-left' | 'resize-right';
  startX: number;
  origStart: Date | null;
  origEnd: Date | null;
  deltaDays: number;
}>({
  active: false,
  moved: false,
  rowId: null,
  mode: 'move',
  startX: 0,
  origStart: null,
  origEnd: null,
  deltaDays: 0,
});

function barCoords(task: GanttTask) {
  let s = task.start;
  let e = task.end;
  if (dragState.active && String(dragState.rowId) === String(task.record.id) && dragState.deltaDays !== 0) {
    if (dragState.mode === 'move') {
      s = addDaysUtc(s, dragState.deltaDays);
      e = addDaysUtc(e, dragState.deltaDays);
    } else if (dragState.mode === 'resize-left') {
      const nextS = addDaysUtc(s, dragState.deltaDays);
      if (nextS <= e) s = nextS;
    } else if (dragState.mode === 'resize-right') {
      const nextE = addDaysUtc(e, dragState.deltaDays);
      if (nextE >= s) e = nextE;
    }
  }
  const left = diffDaysUtc(windowRange.value.start, s) * dayWidthPx.value + 2;
  const span = Math.max(1, diffDaysUtc(s, e) + 1);
  const width = Math.max(24, span * dayWidthPx.value - 4);
  return { left, width, right: left + width };
}

const svgEdges = computed(() => {
  const indexMap = new Map<string, { task: GanttTask; rowIdx: number }>();
  ganttTasks.value.forEach((task, rowIdx) => {
    indexMap.set(String(task.record.id), { task, rowIdx });
  });

  const out: Array<{ id: string; path: string; label: string }> = [];
  for (const dep of dependencies.value) {
    const pred = indexMap.get(String(dep.predecessor_row_id));
    const succ = indexMap.get(String(dep.successor_row_id));
    if (!pred || !succ) continue;

    const pBox = barCoords(pred.task);
    const sBox = barCoords(succ.task);
    const x1 = dep.type === 'SS' || dep.type === 'SF' ? pBox.left : pBox.right;
    const y1 = pred.rowIdx * 36 + 18;
    const x2 = dep.type === 'FF' || dep.type === 'SF' ? sBox.right : sBox.left;
    const y2 = succ.rowIdx * 36 + 18;

    // Clean orthogonal elbow connector
    const midX = x2 >= x1 + 16 ? (x1 + x2) / 2 : x1 + 14;
    const path =
      x2 >= x1 + 16
        ? `M ${x1} ${y1} L ${midX} ${y1} L ${midX} ${y2} L ${x2} ${y2}`
        : `M ${x1} ${y1} L ${x1 + 14} ${y1} L ${x1 + 14} ${(y1 + y2) / 2} L ${x2 - 14} ${(y1 + y2) / 2} L ${x2 - 14} ${y2} L ${x2} ${y2}`;

    out.push({
      id: dep.id,
      path,
      label: `#${dep.predecessor_row_id} → #${dep.successor_row_id} (${dep.type}${dep.lag_days ? ` +${dep.lag_days}d` : ''})`,
    });
  }
  return out;
});

function displayTitle(rec: RecordDto) {
  return String(rec[primaryField.value?.title || 'Title'] || `#${rec.id}`);
}

function startDrag(ev: PointerEvent, task: GanttTask, mode: 'move' | 'resize-left' | 'resize-right') {
  dragState.active = true;
  dragState.moved = false;
  dragState.rowId = task.record.id;
  dragState.mode = mode;
  dragState.startX = ev.clientX;
  dragState.origStart = task.start;
  dragState.origEnd = task.end;
  dragState.deltaDays = 0;

  const onMove = (e: PointerEvent) => {
    const days = Math.round((e.clientX - dragState.startX) / dayWidthPx.value);
    if (days !== 0) dragState.moved = true;
    dragState.deltaDays = days;
  };

  const onUp = async () => {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    const delta = dragState.deltaDays;
    const oS = dragState.origStart;
    const oE = dragState.origEnd;
    dragState.active = false;
    dragState.deltaDays = 0;

    if (!oS || !oE || delta === 0) return;

    let s = oS;
    let e = oE;
    if (mode === 'move') {
      s = addDaysUtc(s, delta);
      e = addDaysUtc(e, delta);
    } else if (mode === 'resize-left') {
      const nextS = addDaysUtc(s, delta);
      if (nextS <= e) s = nextS;
    } else if (mode === 'resize-right') {
      const nextE = addDaysUtc(e, delta);
      if (nextE >= s) e = nextE;
    }

    try {
      const res = await api.request<GanttRescheduleResponse>(
        `/api/v1/tables/${props.tableId}/gantt/reschedule`,
        {
          method: 'POST',
          body: {
            rowId: task.record.id,
            startDate: formatIsoDate(s),
            endDate: formatIsoDate(e),
            startDateField: startDateFieldTitle.value,
            endDateField: endDateFieldTitle.value,
            skipWeekends: skipWeekends.value,
          },
        },
      );
      lastCascadedIds.value = new Set((res.shifts || []).map((sh) => String(sh.rowId)));
      if (res.cascadedCount > 0) {
        message.success(`Auto-cascaded ${res.cascadedCount} dependent task(s)`);
      }
      emit('cascaded');
    } catch (err: any) {
      message.error(err?.data?.message || err?.message || 'Reschedule failed');
    }
  };

  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
}

function onBarClick(rec: RecordDto) {
  if (dragState.moved) {
    dragState.moved = false;
    return;
  }
  emit('expandRecord', rec);
}

async function loadGanttMeta() {
  if (!props.tableId) return;
  try {
    const [cfg, deps] = await Promise.all([
      api.request<DateDependencyConfigDto>(`/api/v1/tables/${props.tableId}/date-dependencies`),
      api.request<TaskDependencyDto[]>(`/api/v1/tables/${props.tableId}/task-dependencies`),
    ]);
    depConfig.value = cfg;
    skipWeekends.value = Boolean(cfg.skip_weekends);
    dependencies.value = deps || [];
  } catch {
    // ignore
  }
}

async function createDep() {
  if (!newDep.predecessor || !newDep.successor) return;
  savingDep.value = true;
  try {
    await api.request(`/api/v1/tables/${props.tableId}/task-dependencies`, {
      method: 'POST',
      body: {
        predecessor_row_id: newDep.predecessor,
        successor_row_id: newDep.successor,
        type: newDep.type,
        lag_days: Number(newDep.lag || 0),
      },
    });
    depPopoverOpen.value = false;
    await loadGanttMeta();
    message.success('Dependency linked');
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Failed to link dependency');
  } finally {
    savingDep.value = false;
  }
}

async function removeDep(id: string) {
  try {
    await api.request(`/api/v1/task-dependencies/${id}`, { method: 'DELETE' });
    await loadGanttMeta();
    message.info('Dependency removed');
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Failed to remove dependency');
  }
}

watch(() => props.tableId, loadGanttMeta, { immediate: true });
</script>
