import { UITypes, getSwatchTextColor } from '@nc/shared';

const SYSTEM_KEYS = new Set([
  'id',
  'nc_order',
  'created_at',
  'updated_at',
  'created_by',
  'updated_by',
  'nc_deleted_at',
]);

/**
 * Extracts a clean human-readable display title from a hydrated linked record object.
 */
export function extractLinkDisplay(item: any): string {
  if (item === null || item === undefined) return '';
  if (typeof item !== 'object') return String(item);
  for (const key of ['Title', 'title', 'Name', 'name', 'Order Title', 'label', 'Email', 'SKU']) {
    const v = item[key];
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  for (const [k, v] of Object.entries(item)) {
    if (SYSTEM_KEYS.has(k)) continue;
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  if (item.id !== undefined && item.id !== null) return `#${item.id}`;
  return '';
}

export const AIRTABLE_LIGHT2_PILLS = [
  'rgb(209, 226, 255)',
  'rgb(196, 236, 255)',
  'rgb(193, 245, 240)',
  'rgb(207, 245, 209)',
  'rgb(255, 234, 182)',
  'rgb(255, 224, 204)',
  'rgb(255, 212, 224)',
  'rgb(250, 210, 252)',
  'rgb(224, 218, 253)',
  'rgb(229, 233, 240)',
] as const;

export function getCurrencySymbol(options?: Record<string, any> | null): string {
  const sym = options?.symbol || options?.currencySymbol || options?.currency_symbol;
  if (typeof sym === 'string' && sym.trim()) return sym.trim();
  const code = String(options?.currencyCode || options?.currency || '').toUpperCase();
  if (code === 'VND') return '₫';
  if (code === 'EUR') return '€';
  if (code === 'GBP') return '£';
  if (code === 'JPY') return '¥';
  return '$';
}

export function formatNumberValue(
  val: any,
  options?: Record<string, any> | null,
  defaultPrecision?: number,
): string {
  if (val === null || val === undefined || val === '') return '';
  const num = Number(val);
  if (!Number.isFinite(num)) return String(val);
  const useGrouping = options?.thousands_separator !== false;
  const prec =
    typeof options?.precision === 'number' && options.precision >= 0 && options.precision <= 8
      ? options.precision
      : defaultPrecision;
  if (typeof prec === 'number') {
    return num.toLocaleString(undefined, {
      useGrouping,
      minimumFractionDigits: prec,
      maximumFractionDigits: prec,
    });
  }
  return num.toLocaleString(undefined, { useGrouping });
}

export function formatCurrencyValue(
  val: any,
  options?: Record<string, any> | null,
): string {
  if (val === null || val === undefined || val === '') return '';
  const num = Number(val);
  if (!Number.isFinite(num)) return String(val);
  const symbol = getCurrencySymbol(options);
  const precision =
    typeof options?.precision === 'number' && options.precision >= 0 && options.precision <= 8
      ? options.precision
      : symbol === '₫' || symbol === '¥'
        ? 0
        : 2;
  const useGrouping = options?.thousands_separator !== false;
  const formatted = Math.abs(num).toLocaleString(undefined, {
    useGrouping,
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
  });
  const sign = num < 0 ? '-' : '';
  return symbol === '₫' ? `${sign}${symbol}${formatted}` : `${sign}${symbol}${formatted}`;
}

export function formatPercentValue(
  val: any,
  options?: Record<string, any> | null,
): string {
  if (val === null || val === undefined || val === '') return '';
  const num = Number(val);
  if (!Number.isFinite(num)) return String(val);
  const prec =
    typeof options?.precision === 'number' && options.precision >= 0 && options.precision <= 8
      ? options.precision
      : Number.isInteger(num)
        ? 0
        : 1;
  const formatted = num.toLocaleString(undefined, {
    useGrouping: false,
    minimumFractionDigits: prec,
    maximumFractionDigits: prec,
  });
  return `${formatted}%`;
}

export function parseDurationInput(raw: any): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  const str = String(raw).trim();
  if (!str) return null;
  if (/^-?\d+(\.\d+)?$/.test(str)) return Number(str);
  const neg = str.startsWith('-');
  const clean = neg ? str.slice(1) : str;
  const parts = clean.split(':');
  if (parts.length === 2) {
    const h = Number(parts[0]);
    const m = Number(parts[1]);
    if (Number.isFinite(h) && Number.isFinite(m)) {
      const secs = h * 3600 + m * 60;
      return neg ? -secs : secs;
    }
  } else if (parts.length === 3) {
    const h = Number(parts[0]);
    const m = Number(parts[1]);
    const s = Number(parts[2]);
    if (Number.isFinite(h) && Number.isFinite(m) && Number.isFinite(s)) {
      const secs = h * 3600 + m * 60 + s;
      return neg ? -secs : secs;
    }
  }
  return null;
}

export function formatDurationValue(
  val: any,
  options?: Record<string, any> | null,
): string {
  const secs = parseDurationInput(val);
  if (secs === null) return '';
  const fmt = String(options?.format || 'h:mm');
  const sign = secs < 0 ? '-' : '';
  const abs = Math.abs(secs);
  const hours = Math.floor(abs / 3600);
  const mins = Math.floor((abs % 3600) / 60);
  const remSecs = abs % 60;
  const pad2 = (n: number) => String(Math.floor(n)).padStart(2, '0');
  if (fmt === 'h:mm') {
    return `${sign}${hours}:${pad2(mins)}`;
  }
  if (fmt === 'h:mm:ss') {
    return `${sign}${hours}:${pad2(mins)}:${pad2(Math.round(remSecs))}`;
  }
  const fracDigits = fmt === 'h:mm:ss.S' ? 1 : fmt === 'h:mm:ss.SS' ? 2 : 3;
  const secStr = remSecs.toFixed(fracDigits).padStart(3 + fracDigits, '0');
  return `${sign}${hours}:${pad2(mins)}:${secStr}`;
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatDateValue(
  val: any,
  options?: Record<string, any> | null,
  includeTimeDefault = false,
): string {
  if (val === null || val === undefined || val === '') return '';
  const raw = String(val).trim();
  if (!raw) return '';

  // Parse date-only strings as local calendar date to avoid off-by-one UTC shifts
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  const d = dateOnlyMatch
    ? new Date(Number(dateOnlyMatch[1]), Number(dateOnlyMatch[2]) - 1, Number(dateOnlyMatch[3]))
    : new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;

  const useGmt = Boolean(options?.use_gmt);
  const year = useGmt ? d.getUTCFullYear() : d.getFullYear();
  const monthIdx = useGmt ? d.getUTCMonth() : d.getMonth();
  const month = monthIdx + 1;
  const day = useGmt ? d.getUTCDate() : d.getDate();
  const pad2 = (n: number) => String(n).padStart(2, '0');

  const fmt = String(options?.date_format || 'iso').toLowerCase();
  let datePart = `${year}-${pad2(month)}-${pad2(day)}`;
  if (fmt === 'friendly') {
    datePart = `${SHORT_MONTHS[monthIdx]} ${day}, ${year}`;
  } else if (fmt === 'us') {
    datePart = `${month}/${day}/${year}`;
  } else if (fmt === 'european') {
    datePart = `${day}/${month}/${year}`;
  } else if (fmt === 'local') {
    datePart = d.toLocaleDateString();
  }

  const includeTime = options?.include_time !== undefined ? Boolean(options.include_time) : includeTimeDefault;
  if (!includeTime) {
    return useGmt ? `${datePart} GMT` : datePart;
  }

  const hours = useGmt ? d.getUTCHours() : d.getHours();
  const mins = useGmt ? d.getUTCMinutes() : d.getMinutes();
  const timeFmt = String(options?.time_format || '24h').toLowerCase();
  let timePart = `${pad2(hours)}:${pad2(mins)}`;
  if (timeFmt === '12h') {
    const ampm = hours >= 12 ? 'PM' : 'AM';
    const h12 = hours % 12 || 12;
    timePart = `${h12}:${pad2(mins)} ${ampm}`;
  }
  return useGmt ? `${datePart} ${timePart} GMT` : `${datePart} ${timePart}`;
}

export function resolveSelectOptionStyle(
  field: { options_json?: Record<string, any> | null } | null | undefined,
  val: any,
): { backgroundColor: string; color: string } {
  const str = String(val ?? '');
  const opts = Array.isArray(field?.options_json?.options) ? field!.options_json!.options : [];
  const optIdx = opts.findIndex((o: any) => String(o?.title ?? '') === str);
  const opt = optIdx >= 0 ? opts[optIdx] : null;
  const fallbackBg =
    AIRTABLE_LIGHT2_PILLS[Math.abs(optIdx >= 0 ? optIdx : str.length) % AIRTABLE_LIGHT2_PILLS.length];
  const bg = opt?.color || fallbackBg;
  return {
    backgroundColor: bg,
    color: opt?.textColor || getSwatchTextColor(bg),
  };
}

/**
 * Formats any cell value (including Currency, Number, Percent, LinkToAnotherRecord, Attachment, Button, JSON) for display.
 */
export function formatCellDisplay(
  val: any,
  uidt?: string,
  options?: Record<string, any> | null,
): string {
  if (val === null || val === undefined || val === '') return '—';

  if (uidt === UITypes.Formula || uidt === UITypes.Rollup) {
    const outFmt = options?.output_format;
    if (outFmt === 'integer') return formatNumberValue(val, options, 0) || '—';
    if (outFmt === 'decimal' || outFmt === 'number') return formatNumberValue(val, options, 2) || '—';
    if (outFmt === 'currency') return formatCurrencyValue(val, options) || '—';
    if (outFmt === 'percent') return formatPercentValue(val, options) || '—';
    if (outFmt === 'duration') return formatDurationValue(val, options) || '—';
    if (outFmt === 'date') return formatDateValue(val, options, false) || '—';
  }

  if (uidt === UITypes.Currency) {
    const cur = formatCurrencyValue(val, options);
    return cur || '—';
  }

  if (uidt === UITypes.Percent) {
    const pct = formatPercentValue(val, options);
    return pct || '—';
  }

  if (uidt === UITypes.Duration) {
    const dur = formatDurationValue(val, options);
    return dur || '—';
  }

  if (
    uidt === UITypes.Date ||
    uidt === UITypes.DateTime ||
    uidt === UITypes.CreatedTime ||
    uidt === UITypes.LastModifiedTime
  ) {
    const formatted = formatDateValue(val, options, uidt !== UITypes.Date);
    return formatted || '—';
  }

  if (uidt === UITypes.Number || uidt === UITypes.Decimal || uidt === UITypes.AutoNumber) {
    const formatted = formatNumberValue(
      val,
      options,
      uidt === UITypes.Decimal ? 2 : uidt === UITypes.AutoNumber ? 0 : undefined,
    );
    return formatted || '—';
  }

  if (uidt === UITypes.Attachment) {
    const arr = Array.isArray(val) ? val : [val];
    if (arr.length === 0) return '—';
    return arr.map((a: any) => a?.title || a?.filename || 'File').join(', ');
  }

  if (uidt === UITypes.LinkToAnotherRecord) {
    const arr = Array.isArray(val) ? val : [val];
    const labels = arr.map(extractLinkDisplay).filter(Boolean);
    return labels.length > 0 ? labels.join(', ') : '—';
  }

  if (uidt === UITypes.Button && typeof val === 'object') {
    return val.label || 'Action';
  }

  if (Array.isArray(val)) {
    if (val.length === 0) return '—';
    // Attachment array heuristic
    if (val[0] && typeof val[0] === 'object' && ('url' in val[0] || 'thumbnailUrl' in val[0])) {
      return `📎 ${val.length} ${val.length === 1 ? 'file' : 'files'}`;
    }
    const labels = val.map((item) =>
      item && typeof item === 'object' ? extractLinkDisplay(item) : String(item),
    );
    return labels.filter(Boolean).join(', ') || '—';
  }

  if (typeof val === 'object') {
    if ('label' in val && 'action' in val) return String(val.label || 'Action');
    const lbl = extractLinkDisplay(val);
    return lbl || JSON.stringify(val).slice(0, 48);
  }

  return String(val);
}

/**
 * Minimal, XSS-safe Markdown-to-HTML renderer for Script IDE output.markdown().
 */
export function renderSafeMarkdown(md: string): string {
  const esc = String(md ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  const lines = esc.split(/\r?\n/);
  const out: string[] = [];
  let inList = false;

  const inline = (s: string) =>
    s
      .replace(/`([^`]+)`/g, '<code style="padding:1px 4px;border-radius:4px;background:rgba(128,128,128,0.15);font-family:monospace;">$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>');

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (/^[-*]\s+/.test(line)) {
      if (!inList) {
        out.push('<ul style="margin:4px 0 4px 16px;padding:0;list-style:disc;">');
        inList = true;
      }
      out.push(`<li>${inline(line.replace(/^[-*]\s+/, ''))}</li>`);
      continue;
    }
    if (inList) {
      out.push('</ul>');
      inList = false;
    }
    if (!line) {
      out.push('<div style="height:6px;"></div>');
    } else if (line.startsWith('### ')) {
      out.push(`<h4 style="margin:4px 0;font-size:13px;font-weight:700;">${inline(line.slice(4))}</h4>`);
    } else if (line.startsWith('## ')) {
      out.push(`<h3 style="margin:6px 0 4px;font-size:14px;font-weight:700;">${inline(line.slice(3))}</h3>`);
    } else if (line.startsWith('# ')) {
      out.push(`<h2 style="margin:6px 0 4px;font-size:15px;font-weight:700;">${inline(line.slice(2))}</h2>`);
    } else {
      out.push(`<p style="margin:2px 0;">${inline(line)}</p>`);
    }
  }
  if (inList) out.push('</ul>');
  return out.join('');
}
