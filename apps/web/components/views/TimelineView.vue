<template>
  <div class="nc-timeline-view flex-1 min-h-0 flex flex-col overflow-hidden">
    <!-- Timeline Header Controls (44px Airtable timescale bar) -->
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

        <span class="text-xs opacity-65">
          {{ startDateFieldTitle }} → {{ endDateFieldTitle }} · {{ resourceFieldTitle }}
        </span>

        <a-button size="small" @click="scrollToToday">{{ $t('phase3.timeline.today') }}</a-button>
        <a-button
          v-if="parsedItems.length > 0"
          size="small"
          class="nc-timeline-jump-data-btn"
          @click="scrollToData"
        >
          {{ $t('batch4.jumpToData') }}
        </a-button>
      </div>

      <div class="flex items-center gap-2">
        <a-button size="small" :loading="utilLoading" @click="fetchUtilization">
          {{ $t('phase3.timeline.recalcUtilization') }}
        </a-button>

        <!-- Timeline & Resource Allocation Config Popover -->
        <a-popover trigger="click" placement="bottomRight">
          <template #content>
            <div class="w-[360px] space-y-2.5 text-xs">
              <div class="font-semibold text-[13px]">
                {{ $t('phase3.timeline.resourceAllocation') }}
              </div>

              <div class="grid grid-cols-2 gap-2">
                <div>
                  <label class="block opacity-70 mb-0.5">{{ $t('phase3.timeline.startDateField') }}</label>
                  <a-select v-model:value="cfg.startDateFieldId" size="small" style="width: 100%">
                    <a-select-option v-for="f in dateFields" :key="f.id" :value="f.id">
                      {{ f.title }}
                    </a-select-option>
                  </a-select>
                </div>
                <div>
                  <label class="block opacity-70 mb-0.5">{{ $t('phase3.timeline.endDateField') }}</label>
                  <a-select v-model:value="cfg.endDateFieldId" size="small" style="width: 100%">
                    <a-select-option v-for="f in dateFields" :key="f.id" :value="f.id">
                      {{ f.title }}
                    </a-select-option>
                  </a-select>
                </div>
                <div>
                  <label class="block opacity-70 mb-0.5">{{ $t('phase3.timeline.resourceField') }}</label>
                  <a-select v-model:value="cfg.resourceFieldId" size="small" style="width: 100%">
                    <a-select-option v-for="f in fields" :key="f.id" :value="f.id">
                      {{ f.title }}
                    </a-select-option>
                  </a-select>
                </div>
                <div>
                  <label class="block opacity-70 mb-0.5">{{ $t('phase3.timeline.effortField') }}</label>
                  <a-select v-model:value="cfg.effortFieldId" size="small" style="width: 100%" allow-clear>
                    <a-select-option v-for="f in numericFields" :key="f.id" :value="f.id">
                      {{ f.title }}
                    </a-select-option>
                  </a-select>
                </div>
              </div>

              <div class="grid grid-cols-2 gap-2 items-center">
                <div>
                  <label class="block opacity-70 mb-0.5">{{ $t('phase3.timeline.hoursPerDay') }}</label>
                  <a-input-number v-model:value="cfg.hoursPerDay" size="small" :min="1" :max="24" style="width: 100%" />
                </div>
                <div class="pt-4">
                  <a-checkbox v-model:checked="cfg.splitSharedTasks">
                    {{ $t('phase3.timeline.splitSharedTasks') }}
                  </a-checkbox>
                </div>
              </div>

              <div>
                <label class="block opacity-70 mb-1">{{ $t('phase3.timeline.workingDays') }}</label>
                <div class="flex gap-1 flex-wrap">
                  <button
                    v-for="wd in weekdayLabels"
                    :key="wd.day"
                    type="button"
                    class="px-2 py-0.5 rounded border text-[11px] cursor-pointer"
                    :style="
                      cfg.workingDays.includes(wd.day)
                        ? { backgroundColor: '#166EE1', color: '#fff', borderColor: '#166EE1' }
                        : { backgroundColor: 'transparent', borderColor: 'var(--nc-border-subtle)' }
                    "
                    @click="toggleWorkingDay(wd.day)"
                  >
                    {{ wd.label }}
                  </button>
                </div>
              </div>

              <div class="border-t pt-2 space-y-1.5" :style="{ borderColor: 'var(--nc-border-subtle)' }">
                <div class="font-medium">{{ $t('phase3.timeline.timeOffTable') }}</div>
                <a-select
                  v-model:value="timeOffTableId"
                  size="small"
                  style="width: 100%"
                  allow-clear
                  placeholder="None (optional linked table)"
                >
                  <a-select-option v-for="t in baseStore.tables" :key="t.id" :value="t.id">
                    {{ t.title }}
                  </a-select-option>
                </a-select>
                <div v-if="timeOffTableId" class="grid grid-cols-3 gap-1.5">
                  <a-select v-model:value="timeOffResCol" size="small" placeholder="Resource">
                    <a-select-option v-for="f in timeOffTableFields" :key="f.id" :value="f.title">
                      {{ f.title }}
                    </a-select-option>
                  </a-select>
                  <a-select v-model:value="timeOffStartCol" size="small" placeholder="Start">
                    <a-select-option v-for="f in timeOffTableFields" :key="f.id" :value="f.title">
                      {{ f.title }}
                    </a-select-option>
                  </a-select>
                  <a-select v-model:value="timeOffEndCol" size="small" placeholder="End">
                    <a-select-option v-for="f in timeOffTableFields" :key="f.id" :value="f.title">
                      {{ f.title }}
                    </a-select-option>
                  </a-select>
                </div>
              </div>

              <div class="flex justify-end pt-1">
                <a-button size="small" type="primary" @click="saveConfig">
                  {{ $t('common.save') }}
                </a-button>
              </div>
            </div>
          </template>
          <a-button size="small">⚙ {{ $t('phase3.timeline.settings') }}</a-button>
        </a-popover>
      </div>
    </div>

    <!-- Main Split Timeline Body -->
    <div class="flex-1 min-h-0 flex overflow-hidden">
      <!-- Left Resource / Group Lane + Utilization Summary -->
      <div
        class="w-[260px] shrink-0 border-r flex flex-col overflow-y-auto"
        :style="{
          backgroundColor: 'var(--nc-bg-elevated)',
          borderColor: 'var(--nc-grid-line)',
        }"
      >
        <div
          class="h-[52px] px-3 border-b flex items-center justify-between text-xs font-semibold shrink-0"
          :style="{ borderColor: 'var(--nc-grid-line)', backgroundColor: 'var(--nc-grid-header-bg)' }"
        >
          <span>{{ resourceFieldTitle }}</span>
          <span class="opacity-65">{{ $t('phase3.timeline.utilization') }}</span>
        </div>

        <div
          v-for="lane in lanes"
          :key="lane.resource"
          class="px-3 py-2 border-b flex flex-col justify-center gap-1"
          :style="{
            height: `${laneHeight(lane)}px`,
            borderColor: 'var(--nc-grid-line)',
          }"
        >
          <div class="flex items-center justify-between gap-1">
            <span class="text-xs font-semibold truncate">{{ lane.resource }}</span>
            <span
              class="text-[11px] font-bold px-1.5 py-0.5 rounded-full"
              :style="
                lane.util?.overloaded
                  ? { backgroundColor: 'var(--at-red-light2)', color: 'var(--at-red-dark1)' }
                  : { backgroundColor: 'var(--at-blue-light2)', color: 'var(--at-blue-dark1)' }
              "
            >
              {{ lane.util ? `${lane.util.utilizationPct}%` : `${lane.items.length}` }}
            </span>
          </div>
          <div v-if="lane.util" class="space-y-1">
            <div class="w-full h-1.5 rounded-full overflow-hidden" style="background: rgba(148,163,184,0.22)">
              <div
                class="h-full rounded-full transition-all"
                :style="{
                  width: `${Math.min(100, lane.util.utilizationPct)}%`,
                  backgroundColor: lane.util.overloaded ? 'var(--at-red)' : 'var(--at-blue)',
                }"
              />
            </div>
            <div class="flex items-center justify-between text-[10.5px] opacity-65">
              <span>{{ lane.util.totalAllocatedHours }}h / {{ lane.util.totalAvailableCapacityHours }}h</span>
              <span v-if="lane.util.totalTimeOffHours > 0" class="text-amber-600">
                -{{ lane.util.totalTimeOffHours }}h off
              </span>
            </div>
          </div>
        </div>
      </div>

      <!-- Right Scrollable Horizontal Grid -->
      <div ref="scrollArea" class="flex-1 min-w-0 overflow-auto relative">
        <div :style="{ width: `${totalWidthPx}px`, minHeight: '100%' }" class="relative">
          <!-- 2-Tier Timeline Date Header (52px: 24px Month/Year + 28px Scale-Appropriate Ticks) -->
          <div
            class="nc-timeline-header sticky top-0 z-20 h-[52px] border-b flex flex-col select-none"
            :style="{
              backgroundColor: 'var(--nc-grid-header-bg)',
              borderColor: 'var(--nc-grid-line)',
            }"
          >
            <!-- Tier 1: Month & Year Labels (24px) -->
            <div class="h-[24px] flex border-b" :style="{ borderColor: 'var(--nc-grid-line)' }">
              <div
                v-for="mg in monthGroups"
                :key="mg.key"
                class="shrink-0 h-full px-2 border-r flex items-center text-[11px] font-semibold truncate"
                :style="{
                  width: `${mg.dayCount * dayWidthPx}px`,
                  borderColor: 'var(--nc-grid-line)',
                  color: 'var(--nc-text-primary)',
                }"
              >
                {{ mg.label }}
              </div>
            </div>

            <!-- Tier 2: Quarter Mode -> Weeks (W1..W5); Day/Week/Month -> Non-overlapping Day Numbers -->
            <div v-if="scale === 'quarter'" class="h-[28px] flex">
              <div
                v-for="wg in quarterWeekGroups"
                :key="wg.key"
                class="shrink-0 h-full border-r flex items-center justify-center text-[10.5px] font-medium truncate"
                :style="{
                  width: `${wg.dayCount * dayWidthPx}px`,
                  borderColor: 'var(--nc-grid-line)',
                  color: wg.containsToday ? 'var(--at-blue)' : 'var(--nc-text-secondary)',
                  fontWeight: wg.containsToday ? 700 : 500,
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
                  backgroundColor: !d.isWorking ? 'rgba(148,163,184,0.12)' : 'transparent',
                  color: d.isToday ? 'var(--at-blue)' : 'var(--nc-text-secondary)',
                  fontWeight: d.isToday ? 700 : 500,
                }"
              >
                {{ d.dayLabel }}
              </div>
            </div>
          </div>

          <!-- Today Vertical Indicator (#166EE1) -->
          <div
            v-if="todayOffsetPx >= 0"
            class="absolute top-[52px] bottom-0 w-[2px] z-10 pointer-events-none"
            :style="{ left: `${todayOffsetPx}px`, backgroundColor: 'var(--at-blue)' }"
          />

          <!-- Resource Lanes & Draggable/Resizable Task Bars -->
          <div
            v-for="lane in lanes"
            :key="lane.resource"
            class="relative border-b"
            :style="{
              height: `${laneHeight(lane)}px`,
              borderColor: 'var(--nc-grid-line)',
            }"
          >
            <!-- Weekend / Non-working day shading -->
            <div class="absolute inset-0 flex pointer-events-none">
              <div
                v-for="d in timelineDays"
                :key="d.iso"
                class="shrink-0 h-full border-r"
                :style="{
                  width: `${dayWidthPx}px`,
                  borderColor: 'rgba(148,163,184,0.12)',
                  backgroundColor: !d.isWorking ? 'rgba(148,163,184,0.07)' : 'transparent',
                }"
              />
            </div>

            <!-- Bars (Airtable Light2 pastel pills with crisp left accent + readable adjacent label on narrow 1-day bars) -->
            <template v-for="(item, idx) in lane.items" :key="item.record.id">
              <div
                class="nc-timeline-bar absolute h-[28px] rounded-[6px] px-2 flex items-center justify-between text-[12px] font-medium cursor-grab active:cursor-grabbing select-none group transition-shadow"
                :style="barStyle(item, idx)"
                @pointerdown.stop="startDrag($event, item, 'move')"
                @click.stop="onBarClick(item.record)"
              >
                <!-- Left Resize Handle -->
                <div
                  class="absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize rounded-l-md hover:bg-black/25"
                  @pointerdown.stop="startDrag($event, item, 'resize-left')"
                />

                <span v-if="!isBarNarrow(item)" class="truncate pointer-events-none pl-1">
                  {{ displayTitle(item.record) }}
                </span>
                <span
                  v-if="!isBarNarrow(item) && effortFieldTitle && item.record[effortFieldTitle]"
                  class="text-[10px] opacity-90 shrink-0 ml-1.5 pointer-events-none"
                >
                  {{ item.record[effortFieldTitle] }}h
                </span>

                <!-- Right Resize Handle -->
                <div
                  class="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize rounded-r-md hover:bg-black/25"
                  @pointerdown.stop="startDrag($event, item, 'resize-right')"
                />
              </div>

              <!-- Airtable-style adjacent floating label for narrow (< 72px) 1-day bars -->
              <span
                v-if="isBarNarrow(item)"
                class="nc-timeline-adjacent-label absolute h-[28px] flex items-center text-[12px] font-medium cursor-pointer select-none"
                :style="adjacentLabelStyle(item, idx)"
                :title="displayTitle(item.record)"
                @click.stop="onBarClick(item.record)"
              >
                {{ displayTitle(item.record) }}
              </span>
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
  calculateTimelineUtilization,
  diffDaysUtc,
  enumerateDatesUtc,
  extractResourceList,
  formatIsoDate,
  isWorkingDayUtc,
  parseIsoDate,
  UITypes,
  type FieldDto,
  type RecordDto,
  type ResourceUtilizationSummary,
  type TimelineScale,
  type TimelineUtilizationResult,
} from '@nc/shared';
import { message } from 'ant-design-vue';

const props = defineProps<{
  viewId: string;
  fields: FieldDto[];
  records: RecordDto[];
  viewMeta?: Record<string, any>;
}>();

const emit = defineEmits<{
  reschedule: [rowId: string | number, startField: string, startVal: string, endField: string, endVal: string];
  expandRecord: [record: RecordDto];
  saveMeta: [metaPatch: Record<string, any>];
}>();

const api = useApi();
const baseStore = useBaseStore();
const { locale } = useI18n();
const isVi = computed(() => String(locale.value || '').startsWith('vi'));
const scrollArea = ref<HTMLElement | null>(null);
const scale = ref<TimelineScale>(props.viewMeta?.timeline?.scale || 'day');
const utilResult = ref<TimelineUtilizationResult | null>(null);
const utilLoading = ref(false);

const dateFields = computed(() =>
  props.fields.filter((f) => f.uidt === UITypes.Date || f.uidt === UITypes.DateTime),
);
const numericFields = computed(() =>
  props.fields.filter((f) => [UITypes.Number, UITypes.Decimal, UITypes.Duration].includes(f.uidt)),
);
const primaryField = computed(() => props.fields.find((f) => f.is_display_value) || props.fields[0]);

const cfg = reactive({
  startDateFieldId: props.viewMeta?.timeline?.startDateFieldId || '',
  endDateFieldId: props.viewMeta?.timeline?.endDateFieldId || '',
  resourceFieldId: props.viewMeta?.timeline?.resourceFieldId || '',
  effortFieldId: props.viewMeta?.timeline?.effortFieldId || '',
  workingDays: (props.viewMeta?.timeline?.workingDays as number[] | undefined) || [1, 2, 3, 4, 5],
  hoursPerDay: Number(props.viewMeta?.timeline?.hoursPerDay || 8),
  splitSharedTasks: props.viewMeta?.timeline?.splitSharedTasks !== false,
});

const timeOffTableId = ref<string | undefined>(props.viewMeta?.timeline?.timeOff?.tableId);
const timeOffResCol = ref<string>(props.viewMeta?.timeline?.timeOff?.resourceField || 'Resource');
const timeOffStartCol = ref<string>(props.viewMeta?.timeline?.timeOff?.startDateField || 'Start Date');
const timeOffEndCol = ref<string>(props.viewMeta?.timeline?.timeOff?.endDateField || 'End Date');

const timeOffTableFields = computed(
  () => baseStore.tables.find((t) => t.id === timeOffTableId.value)?.fields || [],
);

const weekdayLabels = computed(() =>
  isVi.value
    ? [
        { day: 1, label: 'T2' },
        { day: 2, label: 'T3' },
        { day: 3, label: 'T4' },
        { day: 4, label: 'T5' },
        { day: 5, label: 'T6' },
        { day: 6, label: 'T7' },
        { day: 0, label: 'CN' },
      ]
    : [
        { day: 1, label: 'Mon' },
        { day: 2, label: 'Tue' },
        { day: 3, label: 'Wed' },
        { day: 4, label: 'Thu' },
        { day: 5, label: 'Fri' },
        { day: 6, label: 'Sat' },
        { day: 0, label: 'Sun' },
      ],
);

watch(
  () => props.viewMeta,
  (meta) => {
    const tl = meta?.timeline;
    if (!tl) return;
    if (tl.startDateFieldId) cfg.startDateFieldId = tl.startDateFieldId;
    if (tl.endDateFieldId) cfg.endDateFieldId = tl.endDateFieldId;
    if (tl.resourceFieldId) cfg.resourceFieldId = tl.resourceFieldId;
    if (tl.effortFieldId !== undefined) cfg.effortFieldId = tl.effortFieldId || '';
    if (tl.scale) scale.value = tl.scale;
    if (Array.isArray(tl.workingDays) && tl.workingDays.length > 0) cfg.workingDays = [...tl.workingDays];
    if (tl.hoursPerDay) cfg.hoursPerDay = Number(tl.hoursPerDay);
    if (tl.splitSharedTasks !== undefined) cfg.splitSharedTasks = tl.splitSharedTasks !== false;
    if (tl.timeOff) {
      timeOffTableId.value = tl.timeOff.tableId;
      timeOffResCol.value = tl.timeOff.resourceField || 'Member';
      timeOffStartCol.value = tl.timeOff.startDateField || 'Start Date';
      timeOffEndCol.value = tl.timeOff.endDateField || 'End Date';
    }
  },
  { immediate: true, deep: true },
);

watch(timeOffTableId, (tid) => {
  if (!tid) return;
  const flds = baseStore.tables.find((t) => t.id === tid)?.fields || [];
  if (flds.length === 0) return;
  if (!flds.some((f) => f.title === timeOffResCol.value)) {
    const guess = flds.find((f) => /member|resource|assignee|owner|user|name/i.test(f.title)) || flds[0];
    if (guess) timeOffResCol.value = guess.title;
  }
  const dFlds = flds.filter((f) => f.uidt === UITypes.Date || f.uidt === UITypes.DateTime);
  if (!flds.some((f) => f.title === timeOffStartCol.value) && dFlds[0]) {
    timeOffStartCol.value = dFlds[0].title;
  }
  if (!flds.some((f) => f.title === timeOffEndCol.value) && (dFlds[1] || dFlds[0])) {
    timeOffEndCol.value = (dFlds[1] || dFlds[0]).title;
  }
});

watch(
  () => props.fields,
  () => {
    if (!cfg.startDateFieldId && dateFields.value[0]) cfg.startDateFieldId = dateFields.value[0].id;
    if (!cfg.endDateFieldId) cfg.endDateFieldId = dateFields.value[1]?.id || dateFields.value[0]?.id || '';
    if (!cfg.resourceFieldId) {
      const namedRes = props.fields.find((f) => /assignee|owner|member|resource/i.test(f.title));
      const resF =
        namedRes ||
        props.fields.find((f) =>
          [UITypes.User, UITypes.SingleSelect, UITypes.MultiSelect].includes(f.uidt),
        );
      cfg.resourceFieldId = resF?.id || props.fields[0]?.id || '';
    }
    if (!cfg.effortFieldId && numericFields.value[0]) cfg.effortFieldId = numericFields.value[0].id;
  },
  { immediate: true },
);

const startDateFieldTitle = computed(
  () => props.fields.find((f) => f.id === cfg.startDateFieldId)?.title || dateFields.value[0]?.title || 'Start Date',
);
const endDateFieldTitle = computed(
  () => props.fields.find((f) => f.id === cfg.endDateFieldId)?.title || dateFields.value[1]?.title || startDateFieldTitle.value,
);
const resourceFieldTitle = computed(
  () => props.fields.find((f) => f.id === cfg.resourceFieldId)?.title || 'Assignee',
);
const effortFieldTitle = computed(
  () => props.fields.find((f) => f.id === cfg.effortFieldId)?.title || '',
);

const dayWidthPx = computed(() => {
  if (scale.value === 'day') return 44;
  if (scale.value === 'week') return 30;
  if (scale.value === 'month') return 24;
  return 10;
});

interface TimelineItem {
  record: RecordDto;
  start: Date;
  end: Date;
  resources: string[];
}

const parsedItems = computed<TimelineItem[]>(() => {
  const out: TimelineItem[] = [];
  for (const r of props.records) {
    const s = parseIsoDate(r[startDateFieldTitle.value]);
    const e = parseIsoDate(r[endDateFieldTitle.value]) || s;
    if (!s || !e) continue;
    const normS = s <= e ? s : e;
    const normE = e >= s ? e : s;
    out.push({
      record: r,
      start: normS,
      end: normE,
      resources: extractResourceList(r[resourceFieldTitle.value]),
    });
  }
  return out;
});

const timelineWindow = computed(() => {
  const today = parseIsoDate(new Date().toISOString())!;
  let minD = addDaysUtc(today, -7);
  let maxD = addDaysUtc(today, 28);
  for (const it of parsedItems.value) {
    if (it.start < minD) minD = addDaysUtc(it.start, -5);
    if (it.end > maxD) maxD = addDaysUtc(it.end, 10);
  }
  return { start: minD, end: maxD };
});

const timelineDays = computed(() => {
  const todayIso = formatIsoDate(parseIsoDate(new Date().toISOString())!);
  return enumerateDatesUtc(timelineWindow.value.start, timelineWindow.value.end).map((d, i) => {
    const iso = formatIsoDate(d);
    return {
      date: d,
      iso,
      isToday: iso === todayIso,
      isWorking: isWorkingDayUtc(d, cfg.workingDays),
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
    if (last && last.key === d.monthKey) {
      last.dayCount++;
    } else {
      groups.push({ key: d.monthKey, label: d.monthLabel, dayCount: 1 });
    }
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
      groups.push({
        key,
        label: `W${weekOfMonth}`,
        dayCount: 1,
        containsToday: d.isToday,
      });
    }
  }
  return groups;
});

const totalWidthPx = computed(() => Math.max(600, timelineDays.value.length * dayWidthPx.value));

const todayOffsetPx = computed(() => {
  const today = parseIsoDate(new Date().toISOString())!;
  const diff = diffDaysUtc(timelineWindow.value.start, today);
  return diff >= 0 ? diff * dayWidthPx.value : -1;
});

const localUtilization = computed<TimelineUtilizationResult>(() =>
  calculateTimelineUtilization({
    records: props.records,
    startDateField: startDateFieldTitle.value,
    endDateField: endDateFieldTitle.value,
    resourceField: resourceFieldTitle.value,
    effortField: effortFieldTitle.value || null,
    granularity: scale.value === 'day' ? 'day' : scale.value === 'week' ? 'week' : 'month',
    workingDays: cfg.workingDays,
    hoursPerDay: cfg.hoursPerDay,
    splitSharedTasks: cfg.splitSharedTasks,
  }),
);

const effectiveUtilization = computed(() => utilResult.value || localUtilization.value);

const lanes = computed(() => {
  const map = new Map<string, TimelineItem[]>();
  for (const item of parsedItems.value) {
    for (const res of item.resources) {
      if (!map.has(res)) map.set(res, []);
      map.get(res)!.push(item);
    }
  }
  const utilByRes = new Map<string, ResourceUtilizationSummary>(
    (effectiveUtilization.value?.resources || []).map((u) => [u.resource, u]),
  );
  for (const u of effectiveUtilization.value?.resources || []) {
    if (!map.has(u.resource)) map.set(u.resource, []);
  }
  const optionOrder = new Map<string, number>();
  const resField = props.fields.find((f) => f.id === cfg.resourceFieldId);
  if (
    resField &&
    (resField.uidt === UITypes.SingleSelect || resField.uidt === UITypes.MultiSelect) &&
    Array.isArray(resField.options_json?.options)
  ) {
    resField.options_json.options.forEach((opt: any, idx: number) => {
      if (opt?.title != null) optionOrder.set(String(opt.title), idx);
    });
  }

  return Array.from(map.entries())
    .sort(([a], [b]) => {
      if (optionOrder.size > 0) {
        const ia = optionOrder.has(a) ? optionOrder.get(a)! : Number.MAX_SAFE_INTEGER;
        const ib = optionOrder.has(b) ? optionOrder.get(b)! : Number.MAX_SAFE_INTEGER;
        if (ia !== ib) return ia - ib;
      }
      return a.localeCompare(b);
    })
    .map(([resource, items]) => ({
      resource,
      items,
      util: utilByRes.get(resource) || null,
    }));
});

function laneHeight(lane: { items: TimelineItem[] }) {
  return Math.max(68, lane.items.length * 36 + 20);
}

function displayTitle(rec: RecordDto) {
  return String(rec[primaryField.value?.title || 'Title'] || `#${rec.id}`);
}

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

function barMetrics(item: TimelineItem) {
  let s = item.start;
  let e = item.end;
  if (dragState.active && String(dragState.rowId) === String(item.record.id) && dragState.deltaDays !== 0) {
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
  const leftDays = diffDaysUtc(timelineWindow.value.start, s);
  const spanDays = Math.max(1, diffDaysUtc(s, e) + 1);
  const left = leftDays * dayWidthPx.value + 2;
  const width = Math.max(24, spanDays * dayWidthPx.value - 4);
  return { left, width };
}

function isBarNarrow(item: TimelineItem) {
  return barMetrics(item).width < 72;
}

function adjacentLabelStyle(item: TimelineItem, idx: number) {
  const { left, width } = barMetrics(item);
  return {
    left: `${left + width + 6}px`,
    top: `${10 + idx * 36}px`,
    maxWidth: '180px',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    color: 'var(--nc-text-primary)',
    zIndex: 5,
  };
}

function barStyle(item: TimelineItem, idx: number) {
  const { left, width } = barMetrics(item);
  const palette = [
    { bg: 'rgb(209, 226, 255)', accent: 'rgb(22, 110, 225)' },
    { bg: 'rgb(196, 236, 255)', accent: 'rgb(15, 104, 162)' },
    { bg: 'rgb(207, 245, 209)', accent: 'rgb(4, 138, 14)' },
    { bg: 'rgb(224, 218, 253)', accent: 'rgb(124, 55, 239)' },
    { bg: 'rgb(255, 224, 204)', accent: 'rgb(213, 68, 1)' },
    { bg: 'rgb(255, 212, 224)', accent: 'rgb(220, 4, 59)' },
  ];
  const sw = palette[Math.abs(Number(item.record.id) || idx) % palette.length];
  return {
    left: `${left}px`,
    width: `${width}px`,
    top: `${10 + idx * 36}px`,
    backgroundColor: sw.bg,
    borderLeft: `3px solid ${sw.accent}`,
    color: '#1D1F25',
    boxShadow: 'var(--elevation-low)',
  };
}

function startDrag(ev: PointerEvent, item: TimelineItem, mode: 'move' | 'resize-left' | 'resize-right') {
  dragState.active = true;
  dragState.moved = false;
  dragState.rowId = item.record.id;
  dragState.mode = mode;
  dragState.startX = ev.clientX;
  dragState.origStart = item.start;
  dragState.origEnd = item.end;
  dragState.deltaDays = 0;

  const onMove = (e: PointerEvent) => {
    const dx = e.clientX - dragState.startX;
    const days = Math.round(dx / dayWidthPx.value);
    if (days !== 0) dragState.moved = true;
    dragState.deltaDays = days;
  };

  const onUp = () => {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    if (dragState.origStart && dragState.origEnd && dragState.deltaDays !== 0) {
      let s = dragState.origStart;
      let e = dragState.origEnd;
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
      emit(
        'reschedule',
        item.record.id,
        startDateFieldTitle.value,
        formatIsoDate(s),
        endDateFieldTitle.value,
        formatIsoDate(e),
      );
    }
    dragState.active = false;
    dragState.deltaDays = 0;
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

function toggleWorkingDay(day: number) {
  if (cfg.workingDays.includes(day)) {
    if (cfg.workingDays.length > 1) {
      cfg.workingDays = cfg.workingDays.filter((d) => d !== day);
    }
  } else {
    cfg.workingDays = [...cfg.workingDays, day].sort();
  }
}

function scrollToToday() {
  if (scrollArea.value && todayOffsetPx.value > 0) {
    scrollArea.value.scrollTo({ left: Math.max(0, todayOffsetPx.value - 180), behavior: 'smooth' });
  }
}

function scrollToData(instant = false) {
  if (!scrollArea.value || parsedItems.value.length === 0) return;
  let earliest = parsedItems.value[0].start;
  for (const it of parsedItems.value) {
    if (it.start < earliest) earliest = it.start;
  }
  const offsetDays = diffDaysUtc(timelineWindow.value.start, earliest);
  const leftPx = Math.max(0, offsetDays * dayWidthPx.value - 60);
  scrollArea.value.scrollTo({ left: leftPx, behavior: instant ? 'auto' : 'smooth' });
}

function autoScrollInitial() {
  if (!scrollArea.value) return;
  const today = parseIsoDate(new Date().toISOString())!;
  const hasNearToday = parsedItems.value.some(
    (it) => Math.abs(diffDaysUtc(it.start, today)) <= 30 || Math.abs(diffDaysUtc(it.end, today)) <= 30,
  );
  if (parsedItems.value.length > 0 && !hasNearToday) {
    scrollToData(true);
  } else {
    scrollToToday();
  }
}

async function fetchUtilization() {
  if (!props.viewId) return;
  utilLoading.value = true;
  try {
    utilResult.value = await api.request<TimelineUtilizationResult>(
      `/api/v1/views/${props.viewId}/timeline/utilization`,
      {
        method: 'POST',
        body: {
          startDateField: startDateFieldTitle.value,
          endDateField: endDateFieldTitle.value,
          resourceField: resourceFieldTitle.value,
          effortField: effortFieldTitle.value || undefined,
          granularity: scale.value === 'day' ? 'day' : scale.value === 'week' ? 'week' : 'month',
          workingDays: cfg.workingDays,
          hoursPerDay: cfg.hoursPerDay,
          splitSharedTasks: cfg.splitSharedTasks,
          timeOff: timeOffTableId.value
            ? {
                tableId: timeOffTableId.value,
                resourceField: timeOffResCol.value,
                startDateField: timeOffStartCol.value,
                endDateField: timeOffEndCol.value,
              }
            : null,
        },
      },
    );
  } catch {
    utilResult.value = null;
  } finally {
    utilLoading.value = false;
  }
}

function saveConfig() {
  emit('saveMeta', {
    timeline: {
      startDateFieldId: cfg.startDateFieldId,
      endDateFieldId: cfg.endDateFieldId,
      resourceFieldId: cfg.resourceFieldId,
      effortFieldId: cfg.effortFieldId || undefined,
      scale: scale.value,
      workingDays: [...cfg.workingDays],
      hoursPerDay: cfg.hoursPerDay,
      splitSharedTasks: cfg.splitSharedTasks,
      timeOff: timeOffTableId.value
        ? {
            tableId: timeOffTableId.value,
            resourceField: timeOffResCol.value,
            startDateField: timeOffStartCol.value,
            endDateField: timeOffEndCol.value,
          }
        : null,
    },
  });
  fetchUtilization();
  message.success('Timeline configuration saved');
}

watch([() => props.viewId, () => props.records.length, scale], () => {
  fetchUtilization();
  nextTick(() => autoScrollInitial());
});

onMounted(() => {
  fetchUtilization();
  setTimeout(() => autoScrollInitial(), 120);
});
</script>
