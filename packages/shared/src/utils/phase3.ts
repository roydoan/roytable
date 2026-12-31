import type { FieldDto, RecordDto } from '../types/phase1';
import { UITypes } from '../types/index';
import type {
  DateConditionValue,
  DateFilterMode,
  DependencyLinkType,
  FormConditionRule,
  FormFieldMeta,
  FormValidationResult,
  GanttCascadeShift,
  ResourcePeriodBucket,
  ResourceUtilizationSummary,
  TaskDependencyDto,
  TimelineUtilizationResult,
} from '../types/phase3';

// ============================================================================
// DATE HELPERS (UTC YYYY-MM-DD safe arithmetic)
// ============================================================================

export function parseIsoDate(raw: unknown): Date | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const s = String(raw).trim();
  const ymdMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (ymdMatch) {
    return new Date(Date.UTC(Number(ymdMatch[1]), Number(ymdMatch[2]) - 1, Number(ymdMatch[3])));
  }
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return null;
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

export function formatIsoDate(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addDaysUtc(d: Date, days: number): Date {
  return new Date(d.getTime() + days * 86400000);
}

export function diffDaysUtc(a: Date, b: Date): number {
  return Math.round((b.getTime() - a.getTime()) / 86400000);
}

export function isWorkingDayUtc(
  d: Date,
  workingDays: number[] = [1, 2, 3, 4, 5],
  holidaySet?: Set<string>,
): boolean {
  if (!workingDays.includes(d.getUTCDay())) return false;
  if (holidaySet && holidaySet.size > 0 && holidaySet.has(formatIsoDate(d))) return false;
  return true;
}

export function addWorkingDaysUtc(
  start: Date,
  deltaWorkingDays: number,
  workingDays: number[] = [1, 2, 3, 4, 5],
  holidaySet?: Set<string>,
): Date {
  if (deltaWorkingDays === 0) {
    let cur = new Date(start.getTime());
    let guard = 0;
    while (!isWorkingDayUtc(cur, workingDays, holidaySet) && guard < 365) {
      cur = addDaysUtc(cur, 1);
      guard++;
    }
    return cur;
  }
  const step = deltaWorkingDays > 0 ? 1 : -1;
  let remaining = Math.abs(deltaWorkingDays);
  let cur = new Date(start.getTime());
  let guard = 0;
  while (remaining > 0 && guard < 3650) {
    cur = addDaysUtc(cur, step);
    if (isWorkingDayUtc(cur, workingDays, holidaySet)) {
      remaining--;
    }
    guard++;
  }
  return cur;
}

export function enumerateDatesUtc(start: Date, end: Date): Date[] {
  const out: Date[] = [];
  if (end.getTime() < start.getTime()) return out;
  let cur = new Date(start.getTime());
  let guard = 0;
  while (cur.getTime() <= end.getTime() && guard < 1500) {
    out.push(cur);
    cur = addDaysUtc(cur, 1);
    guard++;
  }
  return out;
}

// ============================================================================
// M3.1 — TIMELINE RESOURCE UTILIZATION CALCULATOR
// ============================================================================

export function extractResourceList(raw: unknown): string[] {
  if (raw === null || raw === undefined || raw === '') return ['Unassigned'];
  if (Array.isArray(raw)) {
    const names = raw
      .map((item) => {
        if (typeof item === 'object' && item !== null) {
          return String((item as any).title || (item as any).display_name || (item as any).email || (item as any).id || '').trim();
        }
        return String(item).trim();
      })
      .filter(Boolean);
    return names.length > 0 ? names : ['Unassigned'];
  }
  const str = String(raw).trim();
  if (!str) return ['Unassigned'];
  if (str.startsWith('[')) {
    try {
      const parsed = JSON.parse(str);
      if (Array.isArray(parsed)) return extractResourceList(parsed);
    } catch {
      // fall through
    }
  }
  const parts = str
    .split(/[,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.length > 0 ? parts : ['Unassigned'];
}

export interface TimelineUtilizationInput {
  records: RecordDto[];
  startDateField: string;
  endDateField: string;
  resourceField: string;
  effortField?: string | null;
  rangeStart?: string;
  rangeEnd?: string;
  granularity?: 'day' | 'week' | 'month';
  workingDays?: number[];
  hoursPerDay?: number;
  splitSharedTasks?: boolean;
  timeOffRecords?: Array<{
    resource: unknown;
    startDate: unknown;
    endDate: unknown;
    hours?: number | null;
  }>;
}

function getBucketInfo(
  d: Date,
  granularity: 'day' | 'week' | 'month',
): { key: string; label: string; start: Date; end: Date } {
  if (granularity === 'day') {
    const iso = formatIsoDate(d);
    return { key: iso, label: iso, start: d, end: d };
  }
  if (granularity === 'month') {
    const y = d.getUTCFullYear();
    const m = d.getUTCMonth();
    const start = new Date(Date.UTC(y, m, 1));
    const end = new Date(Date.UTC(y, m + 1, 0));
    const key = `${y}-${String(m + 1).padStart(2, '0')}`;
    return { key, label: key, start, end };
  }
  // week (Monday-start ISO week)
  const dayOfWeek = d.getUTCDay();
  const diffToMon = (dayOfWeek + 6) % 7;
  const mon = addDaysUtc(d, -diffToMon);
  const sun = addDaysUtc(mon, 6);
  const key = formatIsoDate(mon);
  return { key, label: `W ${key}`, start: mon, end: sun };
}

export function calculateTimelineUtilization(
  input: TimelineUtilizationInput,
): TimelineUtilizationResult {
  const workingDays =
    input.workingDays && input.workingDays.length > 0 ? input.workingDays : [1, 2, 3, 4, 5];
  const hoursPerDay = Number(input.hoursPerDay) > 0 ? Number(input.hoursPerDay) : 8;
  const splitSharedTasks = input.splitSharedTasks !== false;
  const granularity = input.granularity || 'week';

  // Determine range from records if not provided
  let minDate: Date | null = input.rangeStart ? parseIsoDate(input.rangeStart) : null;
  let maxDate: Date | null = input.rangeEnd ? parseIsoDate(input.rangeEnd) : null;

  const parsedTasks: Array<{
    record: RecordDto;
    start: Date;
    end: Date;
    resources: string[];
    effortHours: number | null;
  }> = [];

  for (const rec of input.records) {
    const start = parseIsoDate(rec[input.startDateField]);
    const end = parseIsoDate(rec[input.endDateField]) || start;
    if (!start || !end) continue;
    const normStart = start.getTime() <= end.getTime() ? start : end;
    const normEnd = end.getTime() >= start.getTime() ? end : start;

    if (!input.rangeStart && (!minDate || normStart < minDate)) minDate = normStart;
    if (!input.rangeEnd && (!maxDate || normEnd > maxDate)) maxDate = normEnd;

    const resources = extractResourceList(rec[input.resourceField]);
    let effortHours: number | null = null;
    if (input.effortField && rec[input.effortField] !== null && rec[input.effortField] !== undefined && rec[input.effortField] !== '') {
      const n = Number(rec[input.effortField]);
      if (!Number.isNaN(n) && n >= 0) effortHours = n;
    }

    parsedTasks.push({ record: rec, start: normStart, end: normEnd, resources, effortHours });
  }

  if (!minDate || !maxDate) {
    const today = parseIsoDate(new Date().toISOString())!;
    minDate = today;
    maxDate = addDaysUtc(today, 6);
  }

  // Build ordered buckets across [minDate..maxDate]
  const allDays = enumerateDatesUtc(minDate, maxDate);
  const bucketMap = new Map<
    string,
    { key: string; label: string; startDate: string; endDate: string; workingDayDates: string[] }
  >();

  for (const d of allDays) {
    const info = getBucketInfo(d, granularity);
    const iso = formatIsoDate(d);
    if (!bucketMap.has(info.key)) {
      bucketMap.set(info.key, {
        key: info.key,
        label: info.label,
        startDate: iso,
        endDate: iso,
        workingDayDates: [],
      });
    }
    const b = bucketMap.get(info.key)!;
    if (iso < b.startDate) b.startDate = iso;
    if (iso > b.endDate) b.endDate = iso;
    if (isWorkingDayUtc(d, workingDays)) {
      b.workingDayDates.push(iso);
    }
  }

  // Index time-off hours per resource per ISO day
  const timeOffByResDay = new Map<string, Map<string, number>>();
  const allResourceNames = new Set<string>();

  for (const t of parsedTasks) {
    t.resources.forEach((r) => allResourceNames.add(r));
  }

  for (const to of input.timeOffRecords || []) {
    const start = parseIsoDate(to.startDate);
    const end = parseIsoDate(to.endDate) || start;
    if (!start || !end) continue;
    const resList = extractResourceList(to.resource);
    const days = enumerateDatesUtc(start, end).filter((d) => isWorkingDayUtc(d, workingDays));
    if (days.length === 0) continue;

    for (const res of resList) {
      allResourceNames.add(res);
      if (!timeOffByResDay.has(res)) timeOffByResDay.set(res, new Map());
      const resMap = timeOffByResDay.get(res)!;
      const perDayOff =
        to.hours !== null && to.hours !== undefined && !Number.isNaN(Number(to.hours))
          ? Number(to.hours) / days.length
          : hoursPerDay;
      for (const d of days) {
        const iso = formatIsoDate(d);
        resMap.set(iso, Math.min(hoursPerDay, (resMap.get(iso) || 0) + perDayOff));
      }
    }
  }

  // Allocate task hours per resource per ISO day
  const allocByResDay = new Map<string, Map<string, number>>();
  const taskCountByRes = new Map<string, number>();

  for (const t of parsedTasks) {
    const taskDays = enumerateDatesUtc(t.start, t.end);
    const taskWorkingDays = taskDays.filter((d) => isWorkingDayUtc(d, workingDays));
    const effectiveDays = taskWorkingDays.length > 0 ? taskWorkingDays : taskDays;
    if (effectiveDays.length === 0) continue;

    const shareDivisor = splitSharedTasks ? Math.max(1, t.resources.length) : 1;
    const totalHoursForTask =
      t.effortHours !== null ? t.effortHours : effectiveDays.length * hoursPerDay;
    const hoursPerPersonPerDay = totalHoursForTask / shareDivisor / effectiveDays.length;

    for (const res of t.resources) {
      taskCountByRes.set(res, (taskCountByRes.get(res) || 0) + 1);
      if (!allocByResDay.has(res)) allocByResDay.set(res, new Map());
      const resMap = allocByResDay.get(res)!;
      for (const d of effectiveDays) {
        const iso = formatIsoDate(d);
        resMap.set(iso, (resMap.get(iso) || 0) + hoursPerPersonPerDay);
      }
    }
  }

  // Summarize per resource
  const orderedBuckets = Array.from(bucketMap.values());
  const summaries: ResourceUtilizationSummary[] = Array.from(allResourceNames)
    .sort((a, b) => a.localeCompare(b))
    .map((resource) => {
      const allocMap = allocByResDay.get(resource) || new Map<string, number>();
      const offMap = timeOffByResDay.get(resource) || new Map<string, number>();

      let totalAllocated = 0;
      let totalBaseCap = 0;
      let totalOff = 0;

      const buckets: ResourcePeriodBucket[] = orderedBuckets.map((b) => {
        const baseCap = b.workingDayDates.length * hoursPerDay;
        let bucketOff = 0;
        let bucketAlloc = 0;

        // Sum all days in bucket range
        const bStart = parseIsoDate(b.startDate)!;
        const bEnd = parseIsoDate(b.endDate)!;
        for (const d of enumerateDatesUtc(bStart, bEnd)) {
          const iso = formatIsoDate(d);
          bucketAlloc += allocMap.get(iso) || 0;
          if (isWorkingDayUtc(d, workingDays)) {
            bucketOff += offMap.get(iso) || 0;
          }
        }

        const availCap = Math.max(0, baseCap - bucketOff);
        const pct =
          availCap > 0
            ? Math.round((bucketAlloc / availCap) * 1000) / 10
            : bucketAlloc > 0
              ? 100
              : 0;

        totalAllocated += bucketAlloc;
        totalBaseCap += baseCap;
        totalOff += bucketOff;

        return {
          key: b.key,
          label: b.label,
          startDate: b.startDate,
          endDate: b.endDate,
          workingDays: b.workingDayDates.length,
          baseCapacityHours: Math.round(baseCap * 100) / 100,
          timeOffHours: Math.round(bucketOff * 100) / 100,
          availableCapacityHours: Math.round(availCap * 100) / 100,
          allocatedHours: Math.round(bucketAlloc * 100) / 100,
          utilizationPct: pct,
          overloaded: bucketAlloc > availCap + 0.001,
        };
      });

      const totalAvail = Math.max(0, totalBaseCap - totalOff);
      const totalPct =
        totalAvail > 0
          ? Math.round((totalAllocated / totalAvail) * 1000) / 10
          : totalAllocated > 0
            ? 100
            : 0;

      return {
        resource,
        taskCount: taskCountByRes.get(resource) || 0,
        totalAllocatedHours: Math.round(totalAllocated * 100) / 100,
        totalBaseCapacityHours: Math.round(totalBaseCap * 100) / 100,
        totalTimeOffHours: Math.round(totalOff * 100) / 100,
        totalAvailableCapacityHours: Math.round(totalAvail * 100) / 100,
        utilizationPct: totalPct,
        overloaded: totalAllocated > totalAvail + 0.001,
        buckets,
      };
    });

  return {
    rangeStart: formatIsoDate(minDate),
    rangeEnd: formatIsoDate(maxDate),
    granularity,
    workingDays,
    hoursPerDay,
    splitSharedTasks,
    resources: summaries,
  };
}

// ============================================================================
// M3.2 — GANTT DATE DEPENDENCIES AUTO-CASCADE ENGINE
// ============================================================================

export function computeGanttCascadeShifts(params: {
  records: RecordDto[];
  dependencies: TaskDependencyDto[];
  startDateField: string;
  endDateField: string;
  movedRowId: string | number;
  newStartDate: string;
  newEndDate: string;
  skipWeekends?: boolean;
  holidayDates?: string[];
  strictMode?: boolean;
}): GanttCascadeShift[] {
  const {
    records,
    dependencies,
    startDateField,
    endDateField,
    movedRowId,
    newStartDate,
    newEndDate,
    skipWeekends = false,
    holidayDates = [],
    strictMode = false,
  } = params;

  const workingDays = [1, 2, 3, 4, 5];
  const holidaySet = new Set(
    (holidayDates || [])
      .map((s) => String(s || '').trim())
      .filter((s) => /^\d{4}-\d{2}-\d{2}$/.test(s)),
  );
  const state = new Map<string, { start: Date; end: Date; origStart: Date; origEnd: Date }>();

  for (const r of records) {
    const id = String(r.id);
    const s = parseIsoDate(r[startDateField]);
    const e = parseIsoDate(r[endDateField]) || s;
    if (s && e) {
      state.set(id, { start: s, end: e, origStart: s, origEnd: e });
    }
  }

  const rootId = String(movedRowId);
  const rootStart = parseIsoDate(newStartDate);
  const rootEnd = parseIsoDate(newEndDate) || rootStart;
  if (!rootStart || !rootEnd) return [];

  const existingRoot = state.get(rootId);
  state.set(rootId, {
    start: rootStart,
    end: rootEnd,
    origStart: existingRoot?.origStart || rootStart,
    origEnd: existingRoot?.origEnd || rootEnd,
  });

  // Build adjacency list: predecessor -> outgoing dependencies
  const outgoing = new Map<string, TaskDependencyDto[]>();
  for (const dep of dependencies) {
    const pid = String(dep.predecessor_row_id);
    if (!outgoing.has(pid)) outgoing.set(pid, []);
    outgoing.get(pid)!.push(dep);
  }

  const shiftDate = (base: Date, deltaDays: number): Date =>
    skipWeekends
      ? addWorkingDaysUtc(base, deltaDays, workingDays, holidaySet)
      : addDaysUtc(base, deltaDays);

  const queue: string[] = [rootId];
  const visitCount = new Map<string, number>();
  const changedIds = new Set<string>();

  while (queue.length > 0) {
    const currentId = queue.shift()!;
    const predState = state.get(currentId);
    if (!predState) continue;

    const edges = outgoing.get(currentId) || [];
    for (const edge of edges) {
      const succId = String(edge.successor_row_id);
      const succState = state.get(succId);
      if (!succState) continue;

      // Cycle guard: allow at most 10 relaxations per node
      const count = visitCount.get(succId) || 0;
      if (count >= 10) continue;

      const duration = Math.max(0, diffDaysUtc(succState.start, succState.end));
      const lag = Number(edge.lag_days || 0);
      const linkType: DependencyLinkType = edge.type || 'FS';

      let targetStart = succState.start;
      let targetEnd = succState.end;

      if (linkType === 'FS') {
        // Finish-to-Start: successor starts after predecessor finishes (+ lag)
        const minStart = shiftDate(predState.end, lag > 0 ? lag : 1);
        if (strictMode || succState.start.getTime() < minStart.getTime()) {
          targetStart = minStart;
          targetEnd = shiftDate(targetStart, duration);
        }
      } else if (linkType === 'SS') {
        // Start-to-Start
        const minStart = shiftDate(predState.start, lag);
        if (strictMode || succState.start.getTime() < minStart.getTime()) {
          targetStart = minStart;
          targetEnd = shiftDate(targetStart, duration);
        }
      } else if (linkType === 'FF') {
        // Finish-to-Finish
        const minEnd = shiftDate(predState.end, lag);
        if (strictMode || succState.end.getTime() < minEnd.getTime()) {
          targetEnd = minEnd;
          targetStart = shiftDate(targetEnd, -duration);
        }
      } else if (linkType === 'SF') {
        // Start-to-Finish
        const minEnd = shiftDate(predState.start, lag);
        if (strictMode || succState.end.getTime() < minEnd.getTime()) {
          targetEnd = minEnd;
          targetStart = shiftDate(targetEnd, -duration);
        }
      }

      if (
        targetStart.getTime() !== succState.start.getTime() ||
        targetEnd.getTime() !== succState.end.getTime()
      ) {
        state.set(succId, {
          ...succState,
          start: targetStart,
          end: targetEnd,
        });
        changedIds.add(succId);
        visitCount.set(succId, count + 1);
        queue.push(succId);
      }
    }
  }

  const shifts: GanttCascadeShift[] = [];
  for (const id of changedIds) {
    const st = state.get(id)!;
    shifts.push({
      rowId: id,
      oldStart: formatIsoDate(st.origStart),
      oldEnd: formatIsoDate(st.origEnd),
      newStart: formatIsoDate(st.start),
      newEnd: formatIsoDate(st.end),
      durationDays: Math.max(0, diffDaysUtc(st.start, st.end)),
    });
  }

  return shifts;
}

/**
 * Computes the true longest dependency chain (Critical Path) across tasks.
 * Returns both the critical task IDs and the critical dependency edge IDs.
 * If no dependencies exist, returns the single task with the latest end date (or longest duration).
 */
export function computeCriticalPath(params: {
  tasks: Array<{ id: string; start: Date; end: Date }>;
  dependencies: TaskDependencyDto[];
}): { nodeIds: Set<string>; edgeIds: Set<string> } {
  const { tasks, dependencies } = params;
  const nodeIds = new Set<string>();
  const edgeIds = new Set<string>();
  if (tasks.length === 0) return { nodeIds, edgeIds };

  const taskMap = new Map<string, { id: string; duration: number; endMs: number }>();
  for (const t of tasks) {
    const dur = Math.max(1, diffDaysUtc(t.start, t.end) + 1);
    taskMap.set(String(t.id), { id: String(t.id), duration: dur, endMs: t.end.getTime() });
  }

  const validDeps = dependencies.filter(
    (d) => taskMap.has(String(d.predecessor_row_id)) && taskMap.has(String(d.successor_row_id)),
  );

  if (validDeps.length === 0) {
    // Fallback: highlight task(s) with the latest finish date
    let maxEnd = -Infinity;
    for (const t of taskMap.values()) {
      if (t.endMs > maxEnd) maxEnd = t.endMs;
    }
    for (const t of taskMap.values()) {
      if (t.endMs === maxEnd) nodeIds.add(t.id);
    }
    return { nodeIds, edgeIds };
  }

  const outgoing = new Map<string, TaskDependencyDto[]>();
  const inDegree = new Map<string, number>();
  for (const id of taskMap.keys()) {
    outgoing.set(id, []);
    inDegree.set(id, 0);
  }
  for (const d of validDeps) {
    const u = String(d.predecessor_row_id);
    const v = String(d.successor_row_id);
    if (u === v) continue;
    outgoing.get(u)!.push(d);
    inDegree.set(v, (inDegree.get(v) || 0) + 1);
  }

  // Topological order (Kahn's algorithm)
  const queue: string[] = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(id);
  }
  const topo: string[] = [];
  while (queue.length > 0) {
    const u = queue.shift()!;
    topo.push(u);
    for (const edge of outgoing.get(u) || []) {
      const v = String(edge.successor_row_id);
      const nextDeg = (inDegree.get(v) || 1) - 1;
      inDegree.set(v, nextDeg);
      if (nextDeg === 0) queue.push(v);
    }
  }
  // Include any cycle nodes safely at the end
  if (topo.length < taskMap.size) {
    for (const id of taskMap.keys()) {
      if (!topo.includes(id)) topo.push(id);
    }
  }

  const dist = new Map<string, number>();
  const prevEdge = new Map<string, TaskDependencyDto | null>();
  for (const id of topo) {
    dist.set(id, taskMap.get(id)!.duration);
    prevEdge.set(id, null);
  }

  for (const u of topo) {
    const du = dist.get(u) || 0;
    for (const edge of outgoing.get(u) || []) {
      const v = String(edge.successor_row_id);
      const dv = taskMap.get(v)!.duration;
      const lag = Math.max(0, Number(edge.lag_days || 0));
      const cand = du + lag + dv;
      if (cand > (dist.get(v) || 0)) {
        dist.set(v, cand);
        prevEdge.set(v, edge);
      }
    }
  }

  // Pick sink with max total chain duration (preferring connected nodes over isolated ones)
  const connected = new Set<string>();
  for (const d of validDeps) {
    connected.add(String(d.predecessor_row_id));
    connected.add(String(d.successor_row_id));
  }

  let bestEnd: string | null = null;
  let bestScore = -1;
  for (const id of connected) {
    const sc = dist.get(id) || 0;
    if (sc > bestScore) {
      bestScore = sc;
      bestEnd = id;
    }
  }

  const visited = new Set<string>();
  let cur = bestEnd;
  while (cur && !visited.has(cur)) {
    visited.add(cur);
    nodeIds.add(cur);
    const e = prevEdge.get(cur);
    if (!e) break;
    edgeIds.add(e.id);
    cur = String(e.predecessor_row_id);
  }

  return { nodeIds, edgeIds };
}

// ============================================================================
// SMART CONDITION DATE & COMPLETENESS EVALUATION HELPERS
// ============================================================================

const VALUE_FREE_CONDITION_OPS = new Set([
  'isBlank',
  'isNotBlank',
  'is_empty',
  'is_not_empty',
  'isChecked',
  'isUnchecked',
]);

const RELATIVE_FIXED_DATE_MODES = new Set<DateFilterMode>([
  'today',
  'tomorrow',
  'yesterday',
  'one_week_ago',
  'one_week_from_now',
  'one_month_ago',
  'one_month_from_now',
]);

export function parseConditionDateValue(raw: unknown): DateConditionValue {
  if (raw && typeof raw === 'object' && !Array.isArray(raw) && 'mode' in (raw as any)) {
    const obj = raw as any;
    const mode = String(obj.mode || 'exact_date') as DateFilterMode;
    return {
      mode,
      date: obj.date ?? '',
      days: obj.days ?? null,
    };
  }
  const str = raw === null || raw === undefined ? '' : String(raw).trim();
  if (!str) return { mode: 'exact_date', date: '' };
  if (str.toLowerCase() === '$today') return { mode: 'today' };
  if (str.toLowerCase() === '$tomorrow') return { mode: 'tomorrow' };
  if (str.toLowerCase() === '$yesterday') return { mode: 'yesterday' };
  if (str.startsWith('{') && str.endsWith('}')) {
    try {
      const parsed = JSON.parse(str);
      if (parsed && typeof parsed === 'object' && parsed.mode) {
        return {
          mode: parsed.mode as DateFilterMode,
          date: parsed.date ?? '',
          days: parsed.days ?? null,
        };
      }
    } catch {
      // fall through
    }
  }
  return { mode: 'exact_date', date: str };
}

export function resolveConditionDateUtc(raw: unknown, nowDate?: Date): Date | null {
  const parsed = parseConditionDateValue(raw);
  const baseNow = nowDate || new Date();
  const todayUtc = new Date(Date.UTC(baseNow.getFullYear(), baseNow.getMonth(), baseNow.getDate()));

  switch (parsed.mode) {
    case 'today':
      return todayUtc;
    case 'tomorrow':
      return addDaysUtc(todayUtc, 1);
    case 'yesterday':
      return addDaysUtc(todayUtc, -1);
    case 'one_week_ago':
      return addDaysUtc(todayUtc, -7);
    case 'one_week_from_now':
      return addDaysUtc(todayUtc, 7);
    case 'one_month_ago': {
      const d = new Date(todayUtc.getTime());
      d.setUTCMonth(d.getUTCMonth() - 1);
      return d;
    }
    case 'one_month_from_now': {
      const d = new Date(todayUtc.getTime());
      d.setUTCMonth(d.getUTCMonth() + 1);
      return d;
    }
    case 'days_ago': {
      if (parsed.days === null || parsed.days === undefined || String(parsed.days).trim() === '') {
        return null;
      }
      const n = Number(parsed.days);
      if (!Number.isFinite(n)) return null;
      return addDaysUtc(todayUtc, -n);
    }
    case 'days_from_now': {
      if (parsed.days === null || parsed.days === undefined || String(parsed.days).trim() === '') {
        return null;
      }
      const n = Number(parsed.days);
      if (!Number.isFinite(n)) return null;
      return addDaysUtc(todayUtc, n);
    }
    case 'exact_date':
    default: {
      if (!parsed.date || String(parsed.date).trim() === '') return null;
      return parseIsoDate(parsed.date);
    }
  }
}

export function isConditionValueComplete(
  op: string | null | undefined,
  rawTarget: unknown,
  isDateField = false,
): boolean {
  const normOp = String(op || 'eq');
  if (VALUE_FREE_CONDITION_OPS.has(normOp)) return true;

  if (isDateField) {
    const parsed = parseConditionDateValue(rawTarget);
    if (RELATIVE_FIXED_DATE_MODES.has(parsed.mode)) return true;
    return resolveConditionDateUtc(parsed) !== null;
  }

  if (rawTarget === null || rawTarget === undefined) return false;
  if (typeof rawTarget === 'string' && rawTarget.trim() === '') return false;
  if (Array.isArray(rawTarget) && rawTarget.length === 0) return false;
  return true;
}

// ============================================================================
// M3.4 — FORM CONDITIONAL VISIBILITY & VALIDATION ENGINE
// ============================================================================

export function evaluateFormConditionRule(
  rule: FormConditionRule,
  values: Record<string, any>,
  fieldsById: Map<string, FieldDto>,
): boolean {
  const field = fieldsById.get(rule.fieldId);
  const key = field?.title || rule.fieldTitle || rule.fieldId;
  const raw = values[key] ?? (field ? values[field.column_name] : undefined);
  const isDate = field
    ? [UITypes.Date, UITypes.DateTime, UITypes.CreatedTime, UITypes.LastModifiedTime].includes(
        field.uidt,
      )
    : false;

  if (!isConditionValueComplete(rule.op, rule.value, isDate)) {
    return true;
  }

  const isEmpty =
    raw === null ||
    raw === undefined ||
    raw === '' ||
    (Array.isArray(raw) && raw.length === 0);

  if (isDate) {
    if (rule.op === 'isBlank') return isEmpty;
    if (rule.op === 'isNotBlank') return !isEmpty;
    const rowDate = parseIsoDate(raw);
    const tgtDate = resolveConditionDateUtc(rule.value);
    if (!tgtDate) return true;
    if (!rowDate) return rule.op === 'neq';
    const rt = rowDate.getTime();
    const tt = tgtDate.getTime();
    switch (rule.op) {
      case 'eq':
        return rt === tt;
      case 'neq':
        return rt !== tt;
      case 'isBefore':
      case 'lt':
        return rt < tt;
      case 'isAfter':
      case 'gt':
        return rt > tt;
      case 'isOnOrBefore':
      case 'lte':
        return rt <= tt;
      case 'isOnOrAfter':
      case 'gte':
        return rt >= tt;
      default:
        return true;
    }
  }

  switch (rule.op) {
    case 'isBlank':
      return isEmpty;
    case 'isNotBlank':
      return !isEmpty;
    case 'isChecked':
      return Boolean(raw);
    case 'isUnchecked':
      return !raw;
    case 'eq':
      return String(raw ?? '').toLowerCase() === String(rule.value ?? '').toLowerCase();
    case 'neq':
      return String(raw ?? '').toLowerCase() !== String(rule.value ?? '').toLowerCase();
    case 'contains':
    case 'like':
      return String(raw ?? '').toLowerCase().includes(String(rule.value ?? '').toLowerCase());
    case 'notContains':
    case 'notLike':
      return !String(raw ?? '').toLowerCase().includes(String(rule.value ?? '').toLowerCase());
    case 'anyOf': {
      const set = Array.isArray(rule.value)
        ? rule.value.map((x) => String(x).toLowerCase())
        : String(rule.value ?? '').split(',').map((s) => s.trim().toLowerCase());
      const vals = Array.isArray(raw) ? raw.map((x) => String(x).toLowerCase()) : [String(raw ?? '').toLowerCase()];
      return vals.some((v) => set.includes(v));
    }
    case 'notAnyOf': {
      const set = Array.isArray(rule.value)
        ? rule.value.map((x) => String(x).toLowerCase())
        : String(rule.value ?? '').split(',').map((s) => s.trim().toLowerCase());
      const vals = Array.isArray(raw) ? raw.map((x) => String(x).toLowerCase()) : [String(raw ?? '').toLowerCase()];
      return !vals.some((v) => set.includes(v));
    }
    case 'gt':
      return !isEmpty && Number(raw) > Number(rule.value);
    case 'lt':
      return !isEmpty && Number(raw) < Number(rule.value);
    case 'gte':
      return !isEmpty && Number(raw) >= Number(rule.value);
    case 'lte':
      return !isEmpty && Number(raw) <= Number(rule.value);
    default:
      return true;
  }
}

export function isFormFieldVisible(
  meta: FormFieldMeta | undefined,
  values: Record<string, any>,
  fieldsById: Map<string, FieldDto>,
): boolean {
  const cond = meta?.conditions;
  if (!cond || !Array.isArray(cond.rules) || cond.rules.length === 0) return true;
  if (cond.logicalOp === 'or') {
    return cond.rules.some((r) => evaluateFormConditionRule(r, values, fieldsById));
  }
  return cond.rules.every((r) => evaluateFormConditionRule(r, values, fieldsById));
}

export function validateFormSubmission(
  fields: FieldDto[],
  viewFields: Array<{ field_id: string; show?: boolean; form_meta_json?: FormFieldMeta }>,
  values: Record<string, any>,
): FormValidationResult {
  const fieldsById = new Map(fields.map((f) => [f.id, f]));
  const vfMap = new Map(viewFields.map((vf) => [vf.field_id, vf]));

  const visibleFieldIds: string[] = [];
  const fieldErrors: Record<string, string> = {};

  for (const field of fields) {
    if (field.is_computed || field.is_system) continue;
    const vf = vfMap.get(field.id);
    if (vf && vf.show === false) continue;

    const meta: FormFieldMeta = vf?.form_meta_json || {};
    if (!isFormFieldVisible(meta, values, fieldsById)) continue;

    visibleFieldIds.push(field.id);

    const raw =
      values[field.title] !== undefined ? values[field.title] : values[field.column_name];
    const isEmpty =
      raw === null ||
      raw === undefined ||
      raw === '' ||
      (Array.isArray(raw) && raw.length === 0);

    const label = meta.label || field.title;
    const v = meta.validation || {};

    if (meta.required && isEmpty) {
      fieldErrors[field.title] = v.customError || `${label} is required`;
      continue;
    }

    if (isEmpty) continue;

    const strVal = String(raw);
    if (v.minLength !== undefined && strVal.length < v.minLength) {
      fieldErrors[field.title] =
        v.customError || `${label} must be at least ${v.minLength} characters`;
      continue;
    }
    if (v.maxLength !== undefined && strVal.length > v.maxLength) {
      fieldErrors[field.title] =
        v.customError || `${label} must be at most ${v.maxLength} characters`;
      continue;
    }

    if (
      [UITypes.Number, UITypes.Decimal, UITypes.Currency, UITypes.Percent, UITypes.Rating].includes(
        field.uidt,
      )
    ) {
      const num = Number(raw);
      if (Number.isNaN(num)) {
        fieldErrors[field.title] = v.customError || `${label} must be a valid number`;
        continue;
      }
      if (v.min !== undefined && num < v.min) {
        fieldErrors[field.title] = v.customError || `${label} must be at least ${v.min}`;
        continue;
      }
      if (v.max !== undefined && num > v.max) {
        fieldErrors[field.title] = v.customError || `${label} must be at most ${v.max}`;
        continue;
      }
    }

    if (field.uidt === UITypes.Email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(strVal.trim())) {
      fieldErrors[field.title] = v.customError || `${label} must be a valid email address`;
      continue;
    }

    if (field.uidt === UITypes.URL) {
      const candidate =
        strVal.startsWith('http://') || strVal.startsWith('https://')
          ? strVal.trim()
          : `https://${strVal.trim()}`;
      if (!/^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(candidate)) {
        fieldErrors[field.title] = v.customError || `${label} must be a valid URL`;
        continue;
      }
    }

    if (v.pattern) {
      try {
        const rx = new RegExp(v.pattern);
        if (!rx.test(strVal)) {
          fieldErrors[field.title] = v.customError || `${label} does not match required format`;
        }
      } catch {
        // invalid regex ignored
      }
    }
  }

  return {
    valid: Object.keys(fieldErrors).length === 0,
    visibleFieldIds,
    fieldErrors,
  };
}
