import { md5Hex, sha256Hex, sha512Hex } from './crypto';

export type FormulaReturnType = 'number' | 'string' | 'boolean' | 'date' | 'array' | 'unknown';

export interface FormulaContext {
  record: Record<string, any>;
  recordId?: string | number | null;
  createdTime?: string | Date | null;
  lastModifiedTime?: string | Date | null;
  now?: Date;
}

export interface FormulaFunctionMeta {
  name: string;
  category: 'math' | 'datetime' | 'text' | 'logic' | 'array';
  signature: string;
  returnType: FormulaReturnType;
  description: string;
}

export type FormulaFn = (args: any[], ctx: FormulaContext) => any;

function toNum(v: any): number {
  if (v === null || v === undefined || v === '') return 0;
  if (typeof v === 'boolean') return v ? 1 : 0;
  const n = Number(v);
  return Number.isNaN(n) ? 0 : n;
}

function toStr(v: any): string {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return v.toISOString();
  if (Array.isArray(v)) return v.map(toStr).join(', ');
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

function toBool(v: any): boolean {
  if (v === null || v === undefined || v === false || v === 0 || v === '') return false;
  if (typeof v === 'string' && v.toLowerCase() === 'false') return false;
  return true;
}

function isBlankVal(v: any): boolean {
  if (v === null || v === undefined) return true;
  if (typeof v === 'string' && v.trim() === '') return true;
  if (Array.isArray(v) && v.length === 0) return true;
  return false;
}

function flatten(args: any[]): any[] {
  const out: any[] = [];
  for (const item of args) {
    if (Array.isArray(item)) out.push(...flatten(item));
    else out.push(item);
  }
  return out;
}

function extractNumbers(args: any[]): number[] {
  return flatten(args)
    .filter((v) => v !== null && v !== undefined && v !== '' && typeof v !== 'boolean')
    .map((v) => Number(v))
    .filter((n) => !Number.isNaN(n));
}

function toDate(v: any): Date {
  if (v instanceof Date) return new Date(v.getTime());
  if (typeof v === 'number') return new Date(v);
  const str = toStr(v).trim();
  if (!str) return new Date(NaN);
  return new Date(str);
}

function normalizeUnit(unit: any): string {
  const u = toStr(unit || 'days').toLowerCase().trim();
  if (u === 'ms' || u.startsWith('millisecond')) return 'milliseconds';
  if (u === 's' || u === 'sec' || u.startsWith('second')) return 'seconds';
  if (u === 'm' || u === 'min' || u.startsWith('minute')) return 'minutes';
  if (u === 'h' || u === 'hr' || u.startsWith('hour')) return 'hours';
  if (u === 'd' || u.startsWith('day')) return 'days';
  if (u === 'w' || u.startsWith('week')) return 'weeks';
  if (u === 'mo' || u.startsWith('month')) return 'months';
  if (u === 'q' || u.startsWith('quarter')) return 'quarters';
  if (u === 'y' || u === 'yr' || u.startsWith('year')) return 'years';
  return 'days';
}

function formatDate(d: Date, fmt: string): string {
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number, len = 2) => String(n).padStart(len, '0');
  const year = d.getUTCFullYear();
  const month = d.getUTCMonth() + 1;
  const day = d.getUTCDate();
  const hour24 = d.getUTCHours();
  const hour12 = hour24 % 12 || 12;
  const minute = d.getUTCMinutes();
  const second = d.getUTCSeconds();
  const ms = d.getUTCMilliseconds();
  const ampm = hour24 >= 12 ? 'PM' : 'AM';
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const fullMonths = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];

  const tokens: Record<string, string> = {
    YYYY: String(year),
    YY: String(year).slice(-2),
    MMMM: fullMonths[month - 1],
    MMM: monthNames[month - 1],
    MM: pad(month),
    M: String(month),
    DD: pad(day),
    D: String(day),
    HH: pad(hour24),
    H: String(hour24),
    hh: pad(hour12),
    h: String(hour12),
    mm: pad(minute),
    ss: pad(second),
    SSS: pad(ms, 3),
    A: ampm,
    a: ampm.toLowerCase(),
  };

  return fmt.replace(
    /YYYY|YY|MMMM|MMM|MM|M|DD|D|HH|H|hh|h|mm|ss|SSS|A|a/g,
    (match) => tokens[match] ?? match,
  );
}

function dateDiffInUnit(d1: Date, d2: Date, unit: string): number {
  const ms = d1.getTime() - d2.getTime();
  switch (normalizeUnit(unit)) {
    case 'milliseconds': return ms;
    case 'seconds': return Math.trunc(ms / 1000);
    case 'minutes': return Math.trunc(ms / 60000);
    case 'hours': return Math.trunc(ms / 3600000);
    case 'days': return Math.trunc(ms / 86400000);
    case 'weeks': return Math.trunc(ms / (7 * 86400000));
    case 'months':
      return (d1.getUTCFullYear() - d2.getUTCFullYear()) * 12 + (d1.getUTCMonth() - d2.getUTCMonth());
    case 'quarters':
      return Math.trunc(((d1.getUTCFullYear() - d2.getUTCFullYear()) * 12 + (d1.getUTCMonth() - d2.getUTCMonth())) / 3);
    case 'years':
      return d1.getUTCFullYear() - d2.getUTCFullYear();
    default:
      return Math.trunc(ms / 86400000);
  }
}

function truncateDateToUnit(d: Date, unit: string): string {
  const u = normalizeUnit(unit);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + 1;
  const day = d.getUTCDate();
  const h = d.getUTCHours();
  const min = d.getUTCMinutes();
  const sec = d.getUTCSeconds();
  if (u === 'years') return `${y}`;
  if (u === 'months') return `${y}-${m}`;
  if (u === 'days') return `${y}-${m}-${day}`;
  if (u === 'hours') return `${y}-${m}-${day} ${h}`;
  if (u === 'minutes') return `${y}-${m}-${day} ${h}:${min}`;
  if (u === 'seconds') return `${y}-${m}-${day} ${h}:${min}:${sec}`;
  return d.toISOString();
}

function isHoliday(d: Date, holidays: Set<string>): boolean {
  const iso = d.toISOString().slice(0, 10);
  return holidays.has(iso);
}

function parseHolidaySet(raw: any): Set<string> {
  const set = new Set<string>();
  if (!raw) return set;
  const list = Array.isArray(raw) ? raw : toStr(raw).split(',');
  for (const item of list) {
    const dt = toDate(item);
    if (!Number.isNaN(dt.getTime())) set.add(dt.toISOString().slice(0, 10));
  }
  return set;
}

function relativeTimeLabel(diffMs: number, futurePrefix: boolean): string {
  const abs = Math.abs(diffMs);
  const sec = Math.round(abs / 1000);
  const min = Math.round(sec / 60);
  const hr = Math.round(min / 60);
  const day = Math.round(hr / 24);
  const month = Math.round(day / 30);
  const year = Math.round(day / 365);

  let label: string;
  if (sec < 60) label = `${sec} seconds`;
  else if (min < 60) label = `${min} minutes`;
  else if (hr < 24) label = `${hr} hours`;
  else if (day < 30) label = `${day} days`;
  else if (month < 12) label = `${month} months`;
  else label = `${year} years`;

  if (!futurePrefix) return label;
  return diffMs >= 0 ? `in ${label}` : `${label} ago`;
}

function jsonPathExtract(input: any, pathExpr: string): any {
  let obj = input;
  if (typeof obj === 'string') {
    try {
      obj = JSON.parse(obj);
    } catch {
      return null;
    }
  }
  if (obj === null || obj === undefined) return null;
  const cleaned = pathExpr.trim().replace(/^\$\.?/, '');
  if (!cleaned) return obj;
  const parts = cleaned.match(/[^.[\]]+/g) || [];
  let current: any = obj;
  for (const part of parts) {
    if (current === null || current === undefined) return null;
    const key = part.replace(/^['"]|['"]$/g, '');
    current = current[key];
  }
  return current ?? null;
}

export const FORMULA_FUNCTIONS: Record<string, FormulaFn> = {
  // ======================= MATH / NUMERIC (20) =======================
  ADD: (args) => extractNumbers(args).reduce((a, b) => a + b, 0),
  SUM: (args) => extractNumbers(args).reduce((a, b) => a + b, 0),
  AVG: (args) => {
    const nums = extractNumbers(args);
    return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0;
  },
  MIN: (args) => {
    const nums = extractNumbers(args);
    return nums.length ? Math.min(...nums) : 0;
  },
  MAX: (args) => {
    const nums = extractNumbers(args);
    return nums.length ? Math.max(...nums) : 0;
  },
  ROUND: ([val, precision = 0]) => {
    const factor = 10 ** toNum(precision);
    return Math.round(toNum(val) * factor) / factor;
  },
  ROUNDDOWN: ([val, precision = 0]) => {
    const factor = 10 ** toNum(precision);
    const n = toNum(val);
    return (n >= 0 ? Math.floor(n * factor) : Math.ceil(n * factor)) / factor;
  },
  ROUNDUP: ([val, precision = 0]) => {
    const factor = 10 ** toNum(precision);
    const n = toNum(val);
    return (n >= 0 ? Math.ceil(n * factor) : Math.floor(n * factor)) / factor;
  },
  CEILING: ([val, significance = 1]) => {
    const n = toNum(val);
    const sig = toNum(significance) || 1;
    return Math.ceil(n / sig) * sig;
  },
  FLOOR: ([val, significance = 1]) => {
    const n = toNum(val);
    const sig = toNum(significance) || 1;
    return Math.floor(n / sig) * sig;
  },
  INT: ([val]) => Math.floor(toNum(val)),
  MOD: ([val, divisor]) => {
    const d = toNum(divisor);
    return d === 0 ? 0 : toNum(val) % d;
  },
  ABS: ([val]) => Math.abs(toNum(val)),
  POWER: ([base, exp]) => Math.pow(toNum(base), toNum(exp)),
  SQRT: ([val]) => Math.sqrt(toNum(val)),
  LOG: ([val, base = 10]) => Math.log(toNum(val)) / Math.log(toNum(base) || 10),
  EXP: ([val]) => Math.exp(toNum(val)),
  EVEN: ([val]) => {
    const n = toNum(val);
    if (n === 0) return 0;
    const sign = n >= 0 ? 1 : -1;
    const ceil = Math.ceil(Math.abs(n));
    return sign * (ceil % 2 === 0 ? ceil : ceil + 1);
  },
  ODD: ([val]) => {
    const n = toNum(val);
    if (n === 0) return 1;
    const sign = n >= 0 ? 1 : -1;
    const ceil = Math.ceil(Math.abs(n));
    return sign * (ceil % 2 === 1 ? ceil : ceil + 1);
  },
  VALUE: ([val]) => {
    const cleaned = toStr(val).replace(/[^0-9.+-]/g, '');
    const n = Number(cleaned);
    return Number.isNaN(n) ? 0 : n;
  },

  // ======================= DATE & TIME (24) =======================
  NOW: (_args, ctx) => (ctx.now ? new Date(ctx.now.getTime()) : new Date()).toISOString(),
  TODAY: (_args, ctx) => {
    const d = ctx.now ? new Date(ctx.now.getTime()) : new Date();
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())).toISOString().slice(0, 10);
  },
  DATEADD: ([dateVal, count, unit = 'days']) => {
    const d = toDate(dateVal);
    if (Number.isNaN(d.getTime())) return null;
    const n = toNum(count);
    switch (normalizeUnit(unit)) {
      case 'milliseconds': d.setUTCMilliseconds(d.getUTCMilliseconds() + n); break;
      case 'seconds': d.setUTCSeconds(d.getUTCSeconds() + n); break;
      case 'minutes': d.setUTCMinutes(d.getUTCMinutes() + n); break;
      case 'hours': d.setUTCHours(d.getUTCHours() + n); break;
      case 'days': d.setUTCDate(d.getUTCDate() + n); break;
      case 'weeks': d.setUTCDate(d.getUTCDate() + n * 7); break;
      case 'months': d.setUTCMonth(d.getUTCMonth() + n); break;
      case 'quarters': d.setUTCMonth(d.getUTCMonth() + n * 3); break;
      case 'years': d.setUTCFullYear(d.getUTCFullYear() + n); break;
    }
    return d.toISOString();
  },
  DATETIME_DIFF: ([d1Val, d2Val, unit = 'days']) => {
    const d1 = toDate(d1Val);
    const d2 = toDate(d2Val);
    if (Number.isNaN(d1.getTime()) || Number.isNaN(d2.getTime())) return 0;
    return dateDiffInUnit(d1, d2, toStr(unit || 'days'));
  },
  DATETIME_FORMAT: ([dateVal, fmt = 'YYYY-MM-DD']) => formatDate(toDate(dateVal), toStr(fmt || 'YYYY-MM-DD')),
  DATETIME_PARSE: ([dateStr]) => {
    const d = toDate(dateStr);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  },
  DATESTR: ([dateVal]) => formatDate(toDate(dateVal), 'YYYY-MM-DD'),
  DAY: ([dateVal]) => toDate(dateVal).getUTCDate(),
  MONTH: ([dateVal]) => toDate(dateVal).getUTCMonth() + 1,
  YEAR: ([dateVal]) => toDate(dateVal).getUTCFullYear(),
  HOUR: ([dateVal]) => toDate(dateVal).getUTCHours(),
  MINUTE: ([dateVal]) => toDate(dateVal).getUTCMinutes(),
  SECOND: ([dateVal]) => toDate(dateVal).getUTCSeconds(),
  WEEKDAY: ([dateVal, startDay]) => {
    const dow = toDate(dateVal).getUTCDay(); // 0=Sun..6=Sat
    if (toStr(startDay).toLowerCase() === 'monday') {
      return dow === 0 ? 6 : dow - 1;
    }
    return dow;
  },
  WEEKNUM: ([dateVal]) => {
    const d = toDate(dateVal);
    const start = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    const days = Math.floor((d.getTime() - start.getTime()) / 86400000);
    return Math.ceil((days + start.getUTCDay() + 1) / 7);
  },
  WORKDAY: ([startVal, numDays, holidaysRaw]) => {
    const d = toDate(startVal);
    if (Number.isNaN(d.getTime())) return null;
    const holidays = parseHolidaySet(holidaysRaw);
    let remaining = Math.trunc(toNum(numDays));
    const step = remaining >= 0 ? 1 : -1;
    remaining = Math.abs(remaining);
    while (remaining > 0) {
      d.setUTCDate(d.getUTCDate() + step);
      const dow = d.getUTCDay();
      if (dow !== 0 && dow !== 6 && !isHoliday(d, holidays)) {
        remaining--;
      }
    }
    return d.toISOString().slice(0, 10);
  },
  WORKDAY_DIFF: ([startVal, endVal, holidaysRaw]) => {
    const start = toDate(startVal);
    const end = toDate(endVal);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 0;
    const holidays = parseHolidaySet(holidaysRaw);
    const forward = end.getTime() >= start.getTime();
    const cur = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()));
    const target = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate()));
    let count = 0;
    const step = forward ? 1 : -1;
    while (forward ? cur <= target : cur >= target) {
      const dow = cur.getUTCDay();
      if (dow !== 0 && dow !== 6 && !isHoliday(cur, holidays)) {
        count += step;
      }
      cur.setUTCDate(cur.getUTCDate() + step);
    }
    return count;
  },
  IS_SAME: ([d1Val, d2Val, unit = 'days']) => {
    const d1 = toDate(d1Val);
    const d2 = toDate(d2Val);
    if (Number.isNaN(d1.getTime()) || Number.isNaN(d2.getTime())) return false;
    return truncateDateToUnit(d1, toStr(unit || 'days')) === truncateDateToUnit(d2, toStr(unit || 'days'));
  },
  IS_AFTER: ([d1Val, d2Val]) => toDate(d1Val).getTime() > toDate(d2Val).getTime(),
  IS_BEFORE: ([d1Val, d2Val]) => toDate(d1Val).getTime() < toDate(d2Val).getTime(),
  FROMNOW: ([dateVal], ctx) => {
    const d = toDate(dateVal);
    const now = ctx.now ? ctx.now : new Date();
    return relativeTimeLabel(d.getTime() - now.getTime(), true);
  },
  TONOW: ([dateVal], ctx) => {
    const d = toDate(dateVal);
    const now = ctx.now ? ctx.now : new Date();
    return relativeTimeLabel(now.getTime() - d.getTime(), false);
  },
  CREATED_TIME: (_args, ctx) => {
    const val = ctx.createdTime ?? ctx.record?.created_at ?? null;
    return val ? toDate(val).toISOString() : null;
  },
  LAST_MODIFIED_TIME: (_args, ctx) => {
    const val = ctx.lastModifiedTime ?? ctx.record?.updated_at ?? null;
    return val ? toDate(val).toISOString() : null;
  },

  // ======================= TEXT / REGEX / CRYPTO (25) =======================
  CONCAT: (args) => flatten(args).map(toStr).join(''),
  TRIM: ([val]) => toStr(val).trim(),
  UPPER: ([val]) => toStr(val).toUpperCase(),
  LOWER: ([val]) => toStr(val).toLowerCase(),
  LEN: ([val]) => toStr(val).length,
  LEFT: ([val, count]) => toStr(val).slice(0, Math.max(0, toNum(count))),
  RIGHT: ([val, count]) => {
    const s = toStr(val);
    const n = Math.max(0, toNum(count));
    return n === 0 ? '' : s.slice(-n);
  },
  MID: ([val, start, count]) => {
    const s = toStr(val);
    const st = Math.max(0, toNum(start) - 1);
    return s.slice(st, st + Math.max(0, toNum(count)));
  },
  SUBSTR: ([val, start, count]) => {
    const s = toStr(val);
    const st = Math.max(0, toNum(start) - 1);
    return count === undefined ? s.slice(st) : s.slice(st, st + Math.max(0, toNum(count)));
  },
  REPLACE: ([text, start, count, replacement]) => {
    const s = toStr(text);
    const st = Math.max(0, toNum(start) - 1);
    const len = Math.max(0, toNum(count));
    return s.slice(0, st) + toStr(replacement) + s.slice(st + len);
  },
  SUBSTITUTE: ([text, oldText, newText, occurrence]) => {
    const s = toStr(text);
    const find = toStr(oldText);
    const rep = toStr(newText);
    if (!find) return s;
    if (occurrence === undefined || occurrence === null) {
      return s.split(find).join(rep);
    }
    const targetOcc = Math.trunc(toNum(occurrence));
    let idx = 0;
    let count = 0;
    while ((idx = s.indexOf(find, idx)) !== -1) {
      count++;
      if (count === targetOcc) {
        return s.slice(0, idx) + rep + s.slice(idx + find.length);
      }
      idx += find.length;
    }
    return s;
  },
  SEARCH: ([needle, haystack, startPos = 1]) => {
    const idx = toStr(haystack)
      .toLowerCase()
      .indexOf(toStr(needle).toLowerCase(), Math.max(0, toNum(startPos) - 1));
    return idx === -1 ? 0 : idx + 1;
  },
  FIND: ([needle, haystack, startPos = 1]) => {
    const idx = toStr(haystack).indexOf(toStr(needle), Math.max(0, toNum(startPos) - 1));
    return idx === -1 ? 0 : idx + 1;
  },
  REPEAT: ([text, times]) => toStr(text).repeat(Math.max(0, Math.trunc(toNum(times)))),
  TEXTBEFORE: ([text, delimiter]) => {
    const s = toStr(text);
    const d = toStr(delimiter);
    const idx = s.indexOf(d);
    return idx === -1 ? '' : s.slice(0, idx);
  },
  TEXTAFTER: ([text, delimiter]) => {
    const s = toStr(text);
    const d = toStr(delimiter);
    const idx = s.indexOf(d);
    return idx === -1 ? '' : s.slice(idx + d.length);
  },
  TEXTSPLIT: ([text, delimiter = ',']) => toStr(text).split(toStr(delimiter)),
  REGEX_MATCH: ([text, pattern]) => {
    try {
      return new RegExp(toStr(pattern)).test(toStr(text));
    } catch {
      return false;
    }
  },
  REGEX_EXTRACT: ([text, pattern]) => {
    try {
      const m = toStr(text).match(new RegExp(toStr(pattern)));
      return m ? m[0] : null;
    } catch {
      return null;
    }
  },
  REGEX_REPLACE: ([text, pattern, replacement]) => {
    try {
      return toStr(text).replace(new RegExp(toStr(pattern), 'g'), toStr(replacement));
    } catch {
      return toStr(text);
    }
  },
  URL: ([href, label]) => {
    const h = toStr(href).trim();
    if (!label) return h;
    return `[${toStr(label)}](${h})`;
  },
  URLENCODE: ([val]) => encodeURIComponent(toStr(val)),
  MD5: ([val]) => md5Hex(toStr(val)),
  SHA256: ([val]) => sha256Hex(toStr(val)),
  SHA512: ([val]) => sha512Hex(toStr(val)),

  // ======================= LOGIC & CONDITIONAL (11) =======================
  IF: ([cond, whenTrue, whenFalse = null]) => (toBool(cond) ? whenTrue : whenFalse),
  SWITCH: (args) => {
    if (args.length < 2) return null;
    const target = args[0];
    let i = 1;
    while (i + 1 < args.length) {
      if (args[i] == target) return args[i + 1];
      i += 2;
    }
    return i < args.length ? args[i] : null;
  },
  AND: (args) => args.every(toBool),
  OR: (args) => args.some(toBool),
  NOT: ([val]) => !toBool(val),
  XOR: (args) => args.filter(toBool).length % 2 === 1,
  TRUE: () => true,
  FALSE: () => false,
  ISBLANK: ([val]) => isBlankVal(val),
  ISNOTBLANK: ([val]) => !isBlankVal(val),
  BLANK: () => null,

  // ======================= ARRAY, COUNT & RECORD/JSON (12) =======================
  ARRAYUNIQUE: (args) => {
    const items = args.length === 1 && Array.isArray(args[0]) ? args[0] : flatten(args);
    const seen = new Set<string>();
    const out: any[] = [];
    for (const item of items) {
      const key = typeof item === 'object' ? JSON.stringify(item) : `${typeof item}:${String(item)}`;
      if (!seen.has(key)) {
        seen.add(key);
        out.push(item);
      }
    }
    return out;
  },
  ARRAYSORT: ([arr, direction = 'asc']) => {
    const list = Array.isArray(arr) ? [...arr] : [arr];
    const desc = toStr(direction).toLowerCase() === 'desc';
    return list.sort((a, b) => {
      if (typeof a === 'number' && typeof b === 'number') return desc ? b - a : a - b;
      return desc ? toStr(b).localeCompare(toStr(a)) : toStr(a).localeCompare(toStr(b));
    });
  },
  ARRAYCOMPACT: (args) => {
    const items = args.length === 1 && Array.isArray(args[0]) ? args[0] : flatten(args);
    return items.filter((v) => !isBlankVal(v));
  },
  ARRAYSLICE: ([arr, start = 1, end]) => {
    const list = Array.isArray(arr) ? arr : [arr];
    const s = Math.max(0, toNum(start) - 1);
    return end === undefined ? list.slice(s) : list.slice(s, toNum(end));
  },
  ARRAYCOUNT: (args) => {
    const items = args.length === 1 && Array.isArray(args[0]) ? args[0] : flatten(args);
    return items.length;
  },
  ARRAYJOIN: ([arr, sep = ', ']) => {
    const list = Array.isArray(arr) ? arr : [arr];
    return list.map(toStr).join(toStr(sep));
  },
  ARRAYFLATTEN: (args) => flatten(args),
  COUNT: (args) => extractNumbers(args).length,
  COUNTA: (args) => flatten(args).filter((v) => !isBlankVal(v)).length,
  COUNTALL: (args) => flatten(args).length,
  RECORD_ID: (_args, ctx) => ctx.recordId ?? ctx.record?.id ?? null,
  JSON_EXTRACT: ([jsonVal, pathExpr]) => jsonPathExtract(jsonVal, toStr(pathExpr)),
};

export const FORMULA_FUNCTION_CATALOG: readonly FormulaFunctionMeta[] = [
  // Math (20)
  { name: 'ADD', category: 'math', signature: 'ADD(a, b, ...)', returnType: 'number', description: 'Sum numeric arguments' },
  { name: 'SUM', category: 'math', signature: 'SUM(values...)', returnType: 'number', description: 'Total sum of numbers or arrays' },
  { name: 'AVG', category: 'math', signature: 'AVG(values...)', returnType: 'number', description: 'Arithmetic mean of numeric values' },
  { name: 'MIN', category: 'math', signature: 'MIN(values...)', returnType: 'number', description: 'Minimum numeric value' },
  { name: 'MAX', category: 'math', signature: 'MAX(values...)', returnType: 'number', description: 'Maximum numeric value' },
  { name: 'ROUND', category: 'math', signature: 'ROUND(value, precision)', returnType: 'number', description: 'Round number to precision digits' },
  { name: 'ROUNDDOWN', category: 'math', signature: 'ROUNDDOWN(value, precision)', returnType: 'number', description: 'Round number toward zero' },
  { name: 'ROUNDUP', category: 'math', signature: 'ROUNDUP(value, precision)', returnType: 'number', description: 'Round number away from zero' },
  { name: 'CEILING', category: 'math', signature: 'CEILING(value, significance)', returnType: 'number', description: 'Round up to nearest multiple' },
  { name: 'FLOOR', category: 'math', signature: 'FLOOR(value, significance)', returnType: 'number', description: 'Round down to nearest multiple' },
  { name: 'INT', category: 'math', signature: 'INT(value)', returnType: 'number', description: 'Integer floor of number' },
  { name: 'MOD', category: 'math', signature: 'MOD(value, divisor)', returnType: 'number', description: 'Remainder after division' },
  { name: 'ABS', category: 'math', signature: 'ABS(value)', returnType: 'number', description: 'Absolute value' },
  { name: 'POWER', category: 'math', signature: 'POWER(base, exponent)', returnType: 'number', description: 'Raise base to exponent' },
  { name: 'SQRT', category: 'math', signature: 'SQRT(value)', returnType: 'number', description: 'Square root' },
  { name: 'LOG', category: 'math', signature: 'LOG(value, base)', returnType: 'number', description: 'Logarithm of value with base' },
  { name: 'EXP', category: 'math', signature: 'EXP(value)', returnType: 'number', description: 'Euler number raised to value' },
  { name: 'EVEN', category: 'math', signature: 'EVEN(value)', returnType: 'number', description: 'Round away from zero to next even integer' },
  { name: 'ODD', category: 'math', signature: 'ODD(value)', returnType: 'number', description: 'Round away from zero to next odd integer' },
  { name: 'VALUE', category: 'math', signature: 'VALUE(text)', returnType: 'number', description: 'Convert text string to number' },

  // Date & Time (24)
  { name: 'NOW', category: 'datetime', signature: 'NOW()', returnType: 'date', description: 'Current UTC timestamp' },
  { name: 'TODAY', category: 'datetime', signature: 'TODAY()', returnType: 'date', description: 'Current UTC date (YYYY-MM-DD)' },
  { name: 'DATEADD', category: 'datetime', signature: 'DATEADD(date, count, unit)', returnType: 'date', description: 'Add duration to date' },
  { name: 'DATETIME_DIFF', category: 'datetime', signature: 'DATETIME_DIFF(date1, date2, unit)', returnType: 'number', description: 'Difference between two dates' },
  { name: 'DATETIME_FORMAT', category: 'datetime', signature: 'DATETIME_FORMAT(date, format)', returnType: 'string', description: 'Format date string' },
  { name: 'DATETIME_PARSE', category: 'datetime', signature: 'DATETIME_PARSE(text)', returnType: 'date', description: 'Parse date string to ISO timestamp' },
  { name: 'DATESTR', category: 'datetime', signature: 'DATESTR(date)', returnType: 'string', description: 'Format date as YYYY-MM-DD' },
  { name: 'DAY', category: 'datetime', signature: 'DAY(date)', returnType: 'number', description: 'Day of month (1-31)' },
  { name: 'MONTH', category: 'datetime', signature: 'MONTH(date)', returnType: 'number', description: 'Month number (1-12)' },
  { name: 'YEAR', category: 'datetime', signature: 'YEAR(date)', returnType: 'number', description: '4-digit year' },
  { name: 'HOUR', category: 'datetime', signature: 'HOUR(date)', returnType: 'number', description: 'Hour (0-23)' },
  { name: 'MINUTE', category: 'datetime', signature: 'MINUTE(date)', returnType: 'number', description: 'Minute (0-59)' },
  { name: 'SECOND', category: 'datetime', signature: 'SECOND(date)', returnType: 'number', description: 'Second (0-59)' },
  { name: 'WEEKDAY', category: 'datetime', signature: 'WEEKDAY(date, startDay)', returnType: 'number', description: 'Day of week (0-6)' },
  { name: 'WEEKNUM', category: 'datetime', signature: 'WEEKNUM(date)', returnType: 'number', description: 'Week number of the year' },
  { name: 'WORKDAY', category: 'datetime', signature: 'WORKDAY(startDate, days, holidays)', returnType: 'date', description: 'Add business days skipping weekends/holidays' },
  { name: 'WORKDAY_DIFF', category: 'datetime', signature: 'WORKDAY_DIFF(startDate, endDate, holidays)', returnType: 'number', description: 'Count working days between two dates' },
  { name: 'IS_SAME', category: 'datetime', signature: 'IS_SAME(date1, date2, unit)', returnType: 'boolean', description: 'Check if two dates match at unit precision' },
  { name: 'IS_AFTER', category: 'datetime', signature: 'IS_AFTER(date1, date2)', returnType: 'boolean', description: 'True if date1 is after date2' },
  { name: 'IS_BEFORE', category: 'datetime', signature: 'IS_BEFORE(date1, date2)', returnType: 'boolean', description: 'True if date1 is before date2' },
  { name: 'FROMNOW', category: 'datetime', signature: 'FROMNOW(date)', returnType: 'string', description: 'Human-readable relative time from now' },
  { name: 'TONOW', category: 'datetime', signature: 'TONOW(date)', returnType: 'string', description: 'Human-readable duration to now' },
  { name: 'CREATED_TIME', category: 'datetime', signature: 'CREATED_TIME()', returnType: 'date', description: 'Record creation timestamp' },
  { name: 'LAST_MODIFIED_TIME', category: 'datetime', signature: 'LAST_MODIFIED_TIME()', returnType: 'date', description: 'Record last modified timestamp' },

  // Text / Regex / Crypto (25)
  { name: 'CONCAT', category: 'text', signature: 'CONCAT(a, b, ...)', returnType: 'string', description: 'Concatenate text values' },
  { name: 'TRIM', category: 'text', signature: 'TRIM(text)', returnType: 'string', description: 'Strip leading and trailing whitespace' },
  { name: 'UPPER', category: 'text', signature: 'UPPER(text)', returnType: 'string', description: 'Convert text to uppercase' },
  { name: 'LOWER', category: 'text', signature: 'LOWER(text)', returnType: 'string', description: 'Convert text to lowercase' },
  { name: 'LEN', category: 'text', signature: 'LEN(text)', returnType: 'number', description: 'Character length of text' },
  { name: 'LEFT', category: 'text', signature: 'LEFT(text, count)', returnType: 'string', description: 'Extract leftmost characters' },
  { name: 'RIGHT', category: 'text', signature: 'RIGHT(text, count)', returnType: 'string', description: 'Extract rightmost characters' },
  { name: 'MID', category: 'text', signature: 'MID(text, start, count)', returnType: 'string', description: 'Extract substring (1-based start)' },
  { name: 'SUBSTR', category: 'text', signature: 'SUBSTR(text, start, count)', returnType: 'string', description: 'Substring from 1-based start index' },
  { name: 'REPLACE', category: 'text', signature: 'REPLACE(text, start, count, replacement)', returnType: 'string', description: 'Replace characters by position' },
  { name: 'SUBSTITUTE', category: 'text', signature: 'SUBSTITUTE(text, old, new, occurrence)', returnType: 'string', description: 'Substitute matching text' },
  { name: 'SEARCH', category: 'text', signature: 'SEARCH(needle, haystack, start)', returnType: 'number', description: 'Case-insensitive 1-based search index' },
  { name: 'FIND', category: 'text', signature: 'FIND(needle, haystack, start)', returnType: 'number', description: 'Case-sensitive 1-based search index' },
  { name: 'REPEAT', category: 'text', signature: 'REPEAT(text, times)', returnType: 'string', description: 'Repeat text N times' },
  { name: 'TEXTBEFORE', category: 'text', signature: 'TEXTBEFORE(text, delimiter)', returnType: 'string', description: 'Substring before first delimiter' },
  { name: 'TEXTAFTER', category: 'text', signature: 'TEXTAFTER(text, delimiter)', returnType: 'string', description: 'Substring after first delimiter' },
  { name: 'TEXTSPLIT', category: 'text', signature: 'TEXTSPLIT(text, delimiter)', returnType: 'array', description: 'Split text into array by delimiter' },
  { name: 'REGEX_MATCH', category: 'text', signature: 'REGEX_MATCH(text, pattern)', returnType: 'boolean', description: 'Test text against regular expression' },
  { name: 'REGEX_EXTRACT', category: 'text', signature: 'REGEX_EXTRACT(text, pattern)', returnType: 'string', description: 'Extract first regex match' },
  { name: 'REGEX_REPLACE', category: 'text', signature: 'REGEX_REPLACE(text, pattern, replacement)', returnType: 'string', description: 'Replace regex matches' },
  { name: 'URL', category: 'text', signature: 'URL(href, label)', returnType: 'string', description: 'Format hyperlink' },
  { name: 'URLENCODE', category: 'text', signature: 'URLENCODE(text)', returnType: 'string', description: 'Percent-encode text for URLs' },
  { name: 'MD5', category: 'text', signature: 'MD5(text)', returnType: 'string', description: 'Compute MD5 hex digest' },
  { name: 'SHA256', category: 'text', signature: 'SHA256(text)', returnType: 'string', description: 'Compute SHA-256 hex digest' },
  { name: 'SHA512', category: 'text', signature: 'SHA512(text)', returnType: 'string', description: 'Compute SHA-512 hex digest' },

  // Logic & Conditional (11)
  { name: 'IF', category: 'logic', signature: 'IF(condition, whenTrue, whenFalse)', returnType: 'unknown', description: 'Conditional branch' },
  { name: 'SWITCH', category: 'logic', signature: 'SWITCH(expr, pat1, val1, ..., default)', returnType: 'unknown', description: 'Multi-branch match' },
  { name: 'AND', category: 'logic', signature: 'AND(cond1, cond2, ...)', returnType: 'boolean', description: 'Logical AND across all arguments' },
  { name: 'OR', category: 'logic', signature: 'OR(cond1, cond2, ...)', returnType: 'boolean', description: 'Logical OR across arguments' },
  { name: 'NOT', category: 'logic', signature: 'NOT(cond)', returnType: 'boolean', description: 'Logical negation' },
  { name: 'XOR', category: 'logic', signature: 'XOR(cond1, cond2, ...)', returnType: 'boolean', description: 'Logical exclusive OR' },
  { name: 'TRUE', category: 'logic', signature: 'TRUE()', returnType: 'boolean', description: 'Boolean true constant' },
  { name: 'FALSE', category: 'logic', signature: 'FALSE()', returnType: 'boolean', description: 'Boolean false constant' },
  { name: 'ISBLANK', category: 'logic', signature: 'ISBLANK(value)', returnType: 'boolean', description: 'True if value is null or empty' },
  { name: 'ISNOTBLANK', category: 'logic', signature: 'ISNOTBLANK(value)', returnType: 'boolean', description: 'True if value is non-empty' },
  { name: 'BLANK', category: 'logic', signature: 'BLANK()', returnType: 'unknown', description: 'Returns null / blank value' },

  // Array, Count & Record/JSON (12)
  { name: 'ARRAYUNIQUE', category: 'array', signature: 'ARRAYUNIQUE(values)', returnType: 'array', description: 'Remove duplicate array items' },
  { name: 'ARRAYSORT', category: 'array', signature: 'ARRAYSORT(array, direction)', returnType: 'array', description: 'Sort array ascending or descending' },
  { name: 'ARRAYCOMPACT', category: 'array', signature: 'ARRAYCOMPACT(values)', returnType: 'array', description: 'Remove blank/null entries' },
  { name: 'ARRAYSLICE', category: 'array', signature: 'ARRAYSLICE(array, start, end)', returnType: 'array', description: 'Slice array (1-based)' },
  { name: 'ARRAYCOUNT', category: 'array', signature: 'ARRAYCOUNT(values)', returnType: 'number', description: 'Count items in array' },
  { name: 'ARRAYJOIN', category: 'array', signature: 'ARRAYJOIN(array, separator)', returnType: 'string', description: 'Join array items into a string' },
  { name: 'ARRAYFLATTEN', category: 'array', signature: 'ARRAYFLATTEN(values)', returnType: 'array', description: 'Flatten nested arrays' },
  { name: 'COUNT', category: 'array', signature: 'COUNT(values...)', returnType: 'number', description: 'Count numeric values' },
  { name: 'COUNTA', category: 'array', signature: 'COUNTA(values...)', returnType: 'number', description: 'Count non-blank values' },
  { name: 'COUNTALL', category: 'array', signature: 'COUNTALL(values...)', returnType: 'number', description: 'Count all items including blanks' },
  { name: 'RECORD_ID', category: 'array', signature: 'RECORD_ID()', returnType: 'string', description: 'Return current record ID' },
  { name: 'JSON_EXTRACT', category: 'array', signature: 'JSON_EXTRACT(json, path)', returnType: 'unknown', description: 'Extract value at JSONPath' },
];

export const FORMULA_CATALOG_COUNT = FORMULA_FUNCTION_CATALOG.length; // 92
