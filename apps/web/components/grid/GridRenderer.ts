import { UITypes, type FieldDto } from '@nc/shared';
import {
  extractLinkDisplay,
  formatCellDisplay,
  formatCurrencyValue,
  formatDateValue,
  formatDurationValue,
  formatNumberValue,
  formatPercentValue,
  resolveSelectOptionStyle,
} from '~/utils/cellFormat';
import { hasLinkableText, parseTextSegments } from '~/utils/linkify';
import type { GridColumn, GridRenderRow, GridRenderState, GridThemeColors } from './types';

export interface GridLinkHitBox {
  rowIdx: number;
  colIdx: number;
  xStart: number;
  xEnd: number;
  yStart: number;
  yEnd: number;
  href: string;
}

let renderedLinkHitBoxes: GridLinkHitBox[] = [];

export function findLinkHitAt(x: number, y: number): GridLinkHitBox | null {
  for (let i = renderedLinkHitBoxes.length - 1; i >= 0; i--) {
    const b = renderedLinkHitBoxes[i];
    if (x >= b.xStart && x <= b.xEnd && y >= b.yStart && y <= b.yEnd) {
      return b;
    }
  }
  return null;
}

// Lightweight image cache for 24x24px Attachment thumbnails on HTML5 <canvas>
const canvasImgCache = new Map<string, HTMLImageElement | 'loading' | 'error'>();
let onThumbLoadedCallback: (() => void) | null = null;

export function setGridThumbnailRepaintHook(cb: (() => void) | null) {
  onThumbLoadedCallback = cb;
}

function getCachedThumb(url: string): HTMLImageElement | null {
  if (!url || typeof window === 'undefined') return null;
  const cached = canvasImgCache.get(url);
  if (cached instanceof HTMLImageElement) return cached;
  if (cached === 'loading' || cached === 'error') return null;
  canvasImgCache.set(url, 'loading');
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    canvasImgCache.set(url, img);
    onThumbLoadedCallback?.();
  };
  img.onerror = () => {
    canvasImgCache.set(url, 'error');
  };
  img.src = url;
  return null;
}

function formatComputedOutput(val: any, options?: Record<string, any> | null): { text: string; isNumeric: boolean } {
  if (val === null || val === undefined || val === '') return { text: '', isNumeric: false };
  const fmt = String(options?.output_format || 'auto').toLowerCase();
  const num = typeof val === 'number' ? val : typeof val === 'string' && /^-?\d+(\.\d+)?$/.test(val.trim()) ? Number(val) : NaN;
  if (fmt === 'currency' && Number.isFinite(num)) {
    return { text: formatCurrencyValue(num, options), isNumeric: true };
  }
  if (fmt === 'percent' && Number.isFinite(num)) {
    return { text: formatPercentValue(num, options), isNumeric: true };
  }
  if (fmt === 'integer' && Number.isFinite(num)) {
    return { text: formatNumberValue(num, options, 0), isNumeric: true };
  }
  if ((fmt === 'number' || fmt === 'decimal') && Number.isFinite(num)) {
    return { text: formatNumberValue(num, options, fmt === 'decimal' ? 2 : undefined), isNumeric: true };
  }
  if (fmt === 'duration' && Number.isFinite(num)) {
    return { text: formatDurationValue(num, options), isNumeric: true };
  }
  if (fmt === 'date') {
    return { text: formatDateValue(val, options, false), isNumeric: false };
  }
  if (Number.isFinite(num)) {
    return { text: formatNumberValue(num, options), isNumeric: true };
  }
  return { text: formatGenericValue(val), isNumeric: false };
}

export function getGridThemeColors(isDark: boolean): GridThemeColors {
  if (isDark) {
    return {
      canvasBg: 'rgb(17, 18, 21)',
      rowBg: 'rgb(29, 31, 37)',
      headerBg: 'rgb(35, 38, 45)',
      footerBg: 'rgb(25, 27, 33)',
      gridLine: 'rgba(255, 255, 255, 0.08)',
      textPrimary: 'rgb(246, 248, 252)',
      textSecondary: 'rgb(218, 222, 230)',
      textMuted: 'rgb(145, 149, 156)',
      primary: 'rgb(22, 110, 225)',
      selectionBg: 'rgba(22, 110, 225, 0.14)',
      groupBg: 'rgb(42, 45, 53)',
      hoverBg: 'rgb(35, 38, 45)',
    };
  }
  return {
    canvasBg: '#F6F7F9',
    rowBg: '#ffffff',
    headerBg: '#F8F9FB',
    footerBg: '#F9FAFB',
    gridLine: 'rgba(0, 0, 0, 0.08)',
    textPrimary: 'rgb(29, 31, 37)',
    textSecondary: 'rgb(65, 69, 77)',
    textMuted: 'rgb(97, 102, 112)',
    primary: 'rgb(22, 110, 225)',
    selectionBg: 'rgba(22, 110, 225, 0.05)',
    groupBg: 'rgb(242, 244, 248)',
    hoverBg: 'rgb(246, 248, 252)',
  };
}

function drawFieldHeaderIcon(
  ctx: CanvasRenderingContext2D,
  uidt: string,
  x: number,
  cy: number,
  color: string,
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.45;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const cx = x + 7;

  switch (uidt) {
    case UITypes.SingleSelect: {
      // Crisp circle-chevron-down icon (matching Airtable & Lucide CircleChevronDown)
      ctx.beginPath();
      ctx.arc(cx, cy, 5.8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - 2.6, cy - 0.9);
      ctx.lineTo(cx, cy + 1.9);
      ctx.lineTo(cx + 2.6, cy - 0.9);
      ctx.stroke();
      break;
    }
    case UITypes.MultiSelect: {
      // Clean stacked list-checks icon
      for (const dy of [-3.5, 0, 3.5]) {
        ctx.beginPath();
        ctx.moveTo(x + 2, cy + dy);
        ctx.lineTo(x + 4.2, cy + dy);
        ctx.moveTo(x + 6.5, cy + dy);
        ctx.lineTo(x + 13, cy + dy);
        ctx.stroke();
      }
      break;
    }
    case UITypes.Attachment: {
      // Crisp monochrome paperclip vector (zero system emoji!)
      ctx.beginPath();
      ctx.moveTo(x + 10.6, cy - 2.6);
      ctx.lineTo(x + 5.6, cy + 2.4);
      ctx.arc(x + 4.6, cy + 1.4, 1.4, Math.PI * 0.25, Math.PI * 1.25);
      ctx.lineTo(x + 9.2, cy - 4.2);
      ctx.arc(x + 10.8, cy - 2.6, 2.3, Math.PI * 1.25, Math.PI * 0.25);
      ctx.lineTo(x + 6.2, cy + 4.2);
      ctx.arc(x + 4.1, cy + 2.1, 3.0, Math.PI * 0.25, Math.PI * 1.25);
      ctx.lineTo(x + 7.2, cy - 3.2);
      ctx.stroke();
      break;
    }
    case UITypes.Checkbox: {
      drawRoundedRect(ctx, x + 1.5, cy - 5.5, 11, 11, 2.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + 4.2, cy + 0.2);
      ctx.lineTo(x + 6.3, cy + 2.3);
      ctx.lineTo(x + 10.0, cy - 2.2);
      ctx.stroke();
      break;
    }
    case UITypes.Date:
    case UITypes.DateTime:
    case UITypes.CreatedTime:
    case UITypes.LastModifiedTime:
    case UITypes.Year: {
      drawRoundedRect(ctx, x + 1.5, cy - 4.8, 11, 10.2, 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + 1.5, cy - 1.5);
      ctx.lineTo(x + 12.5, cy - 1.5);
      ctx.moveTo(x + 4.5, cy - 6.3);
      ctx.lineTo(x + 4.5, cy - 3.8);
      ctx.moveTo(x + 9.5, cy - 6.3);
      ctx.lineTo(x + 9.5, cy - 3.8);
      ctx.stroke();
      break;
    }
    case UITypes.Duration:
    case UITypes.Time: {
      ctx.beginPath();
      ctx.arc(cx, cy, 5.8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx, cy - 3.2);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + 2.6, cy + 1.5);
      ctx.stroke();
      break;
    }
    case UITypes.User:
    case UITypes.CreatedBy:
    case UITypes.LastModifiedBy: {
      ctx.beginPath();
      ctx.arc(cx, cy - 2.4, 2.4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy + 5.8, 4.8, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
      break;
    }
    case UITypes.LongText: {
      for (const [dy, len] of [[-3.5, 11], [0, 11], [3.5, 7]] as const) {
        ctx.beginPath();
        ctx.moveTo(x + 1.5, cy + dy);
        ctx.lineTo(x + 1.5 + len, cy + dy);
        ctx.stroke();
      }
      break;
    }
    case UITypes.URL: {
      ctx.beginPath();
      ctx.moveTo(x + 5.5, cy + 1.5);
      ctx.lineTo(x + 8.5, cy - 1.5);
      ctx.stroke();
      drawRoundedRect(ctx, x + 1.5, cy - 1.5, 6.2, 6.2, 2.5);
      ctx.stroke();
      drawRoundedRect(ctx, x + 6.3, cy - 4.7, 6.2, 6.2, 2.5);
      ctx.stroke();
      break;
    }
    case UITypes.PhoneNumber: {
      ctx.beginPath();
      ctx.moveTo(x + 3.5, cy - 4.5);
      ctx.lineTo(x + 5.5, cy - 4.5);
      ctx.lineTo(x + 6.2, cy - 1.8);
      ctx.lineTo(x + 4.8, cy - 0.6);
      ctx.quadraticCurveTo(x + 5.6, cy + 1.8, x + 8.0, cy + 2.6);
      ctx.lineTo(x + 9.2, cy + 1.2);
      ctx.lineTo(x + 11.8, cy + 2.0);
      ctx.lineTo(x + 11.8, cy + 4.2);
      ctx.quadraticCurveTo(x + 4.2, cy + 5.0, x + 3.5, cy - 4.5);
      ctx.stroke();
      break;
    }
    case UITypes.Email: {
      drawRoundedRect(ctx, x + 1.5, cy - 4.4, 11, 8.8, 1.8);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + 2.2, cy - 3.6);
      ctx.lineTo(cx, cy + 0.6);
      ctx.lineTo(x + 11.8, cy - 3.6);
      ctx.stroke();
      break;
    }
    case UITypes.Rating: {
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const aOuter = ((i * 72 - 90) * Math.PI) / 180;
        const aInner = (((i * 72 + 36) - 90) * Math.PI) / 180;
        const ox = cx + Math.cos(aOuter) * 5.6;
        const oy = cy + Math.sin(aOuter) * 5.6;
        const ix = cx + Math.cos(aInner) * 2.4;
        const iy = cy + Math.sin(aInner) * 2.4;
        if (i === 0) ctx.moveTo(ox, oy);
        else ctx.lineTo(ox, oy);
        ctx.lineTo(ix, iy);
      }
      ctx.closePath();
      ctx.stroke();
      break;
    }
    case UITypes.LinkToAnotherRecord: {
      ctx.beginPath();
      ctx.moveTo(x + 2, cy - 2);
      ctx.lineTo(x + 12, cy - 2);
      ctx.moveTo(x + 9.5, cy - 4.5);
      ctx.lineTo(x + 12, cy - 2);
      ctx.lineTo(x + 9.5, cy + 0.5);
      ctx.moveTo(x + 12, cy + 2.5);
      ctx.lineTo(x + 2, cy + 2.5);
      ctx.moveTo(x + 4.5, cy);
      ctx.lineTo(x + 2, cy + 2.5);
      ctx.lineTo(x + 4.5, cy + 5);
      ctx.stroke();
      break;
    }
    case UITypes.Number:
    case UITypes.Decimal:
    case UITypes.AutoNumber:
    case UITypes.Count: {
      ctx.font = '600 13.5px Inter, system-ui, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.fillText('#', x + 3, cy + 0.5);
      break;
    }
    case UITypes.Currency: {
      ctx.font = '600 13.5px Inter, system-ui, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.fillText('$', x + 3.5, cy + 0.5);
      break;
    }
    case UITypes.Percent: {
      ctx.font = '600 12.5px Inter, system-ui, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.fillText('%', x + 2, cy + 0.5);
      break;
    }
    case UITypes.Formula:
    case UITypes.Rollup: {
      ctx.font = 'italic 600 14px Georgia, serif';
      ctx.textBaseline = 'middle';
      ctx.fillText(uidt === UITypes.Rollup ? 'Σ' : 'ƒ', x + 3, cy + 0.5);
      break;
    }
    case UITypes.Lookup: {
      ctx.beginPath();
      ctx.arc(x + 6, cy - 1, 4.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + 9.2, cy + 2.2);
      ctx.lineTo(x + 12.2, cy + 5.2);
      ctx.stroke();
      break;
    }
    case UITypes.Barcode:
    case UITypes.QrCode: {
      for (const [dx, lw] of [[2, 1.5], [5, 1], [7.5, 2], [10.8, 1.2]] as const) {
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.moveTo(x + dx, cy - 4.5);
        ctx.lineTo(x + dx, cy + 4.5);
        ctx.stroke();
      }
      break;
    }
    case UITypes.Button: {
      drawRoundedRect(ctx, x + 1.5, cy - 4.2, 11, 8.4, 2.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + 5.6, cy - 2);
      ctx.lineTo(x + 9.0, cy);
      ctx.lineTo(x + 5.6, cy + 2);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case UITypes.JSON: {
      ctx.font = '600 12px monospace';
      ctx.textBaseline = 'middle';
      ctx.fillText('{}', x + 0.5, cy + 0.5);
      break;
    }
    default: {
      // SingleLineText / default crisp 'A'
      ctx.font = '600 13.5px Inter, system-ui, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.fillText('A', x + 2.5, cy + 0.5);
      break;
    }
  }
  ctx.restore();
}

export const ADD_COL_WIDTH = 96;
export const GRID_TRAILING_PADDING = 200;

export function computeColumnLayout(columns: GridColumn[], gutterWidth: number) {
  const frozenCols: Array<{ col: GridColumn; idx: number; left: number }> = [];
  const scrollCols: Array<{ col: GridColumn; idx: number; left: number }> = [];

  let frozenLeft = gutterWidth;
  columns.forEach((col, idx) => {
    if (col.frozen) {
      frozenCols.push({ col, idx, left: frozenLeft });
      frozenLeft += col.width;
    }
  });

  let scrollLeft = frozenLeft;
  columns.forEach((col, idx) => {
    if (!col.frozen) {
      scrollCols.push({ col, idx, left: scrollLeft });
      scrollLeft += col.width;
    }
  });

  return {
    frozenCols,
    scrollCols,
    frozenWidth: frozenLeft,
    addColLeft: scrollLeft,
    totalContentWidth: scrollLeft + ADD_COL_WIDTH + GRID_TRAILING_PADDING,
  };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (!text || maxWidth <= 6) return '';
  if (ctx.measureText(text).width <= maxWidth) return text;
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (ctx.measureText(`${text.slice(0, mid)}…`).width <= maxWidth) lo = mid;
    else hi = mid - 1;
  }
  return lo > 0 ? `${text.slice(0, lo)}…` : '';
}

function formatGenericValue(val: any): string {
  if (val === null || val === undefined) return '';
  const txt = formatCellDisplay(val);
  return txt === '—' ? '' : txt;
}

function drawCellValue(
  ctx: CanvasRenderingContext2D,
  field: FieldDto,
  val: any,
  x: number,
  y: number,
  w: number,
  h: number,
  theme: GridThemeColors,
  isInteractiveCell = false,
  rowIdx = -1,
  colIdx = -1,
  hoverLink?: { row: number; col: number; href: string } | null,
) {
  const padX = 10;
  const innerW = w - padX * 2;
  const cy = y + h / 2;

  ctx.save();
  ctx.beginPath();
  ctx.rect(x + 1, y + 1, w - 2, h - 2);
  ctx.clip();

  switch (field.uidt) {
    case UITypes.Checkbox: {
      const box = 17;
      const bx = x + Math.round((w - box) / 2);
      const by = Math.round(cy - box / 2);
      const isDarkCanvas = /^#(0|1|2)/i.test(theme.rowBg || theme.canvasBg || '');
      const customColor =
        field.options_json?.color &&
        field.options_json.color !== 'rgb(4, 138, 14)' &&
        field.options_json.color !== '#20C933'
          ? field.options_json.color
          : null;
      const cbIcon = field.options_json?.icon || 'check';
      if (val) {
        if (cbIcon === 'check') {
          drawRoundedRect(ctx, bx, by, box, box, 4);
          ctx.fillStyle = customColor
            ? `${customColor}24`
            : isDarkCanvas
              ? 'rgba(34, 197, 94, 0.16)'
              : '#EBFBF0';
          ctx.fill();
          ctx.strokeStyle = customColor || '#22C55E';
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.strokeStyle = customColor || (isDarkCanvas ? '#4ADE80' : '#16A34A');
          ctx.lineWidth = 2;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(bx + 3.8, by + 8.7);
          ctx.lineTo(bx + 7.2, by + 12.1);
          ctx.lineTo(bx + 13.4, by + 5.0);
          ctx.stroke();
        } else {
          const cbColor = customColor || '#16A34A';
          const glyphMap: Record<string, string> = {
            star: '★',
            heart: '♥',
            thumbsUp: '👍',
            flag: '⚑',
            dot: '●',
          };
          ctx.fillStyle = cbColor;
          ctx.font = '600 15px Inter, system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(glyphMap[cbIcon] || '✓', x + w / 2, cy + 0.5);
          ctx.textAlign = 'left';
        }
      } else if (isInteractiveCell) {
        // Airtable fidelity: unchecked cells are clean blank; show subtle box ONLY on hover/selection
        drawRoundedRect(ctx, bx, by, box, box, 4);
        ctx.strokeStyle = theme.textMuted;
        ctx.globalAlpha = 0.45;
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      break;
    }

    case UITypes.SingleSelect: {
      if (val) {
        const str = String(val);
        const pillStyle = resolveSelectOptionStyle(field, str);
        ctx.font = '500 12.5px Inter, system-ui, sans-serif';
        const label = truncateText(ctx, str, innerW - 20);
        const pillW = Math.min(innerW, ctx.measureText(label).width + 20);
        const pillH = 22;
        drawRoundedRect(ctx, x + padX, cy - pillH / 2, pillW, pillH, 11);
        ctx.fillStyle = pillStyle.backgroundColor;
        ctx.fill();
        ctx.fillStyle = pillStyle.color;
        ctx.textBaseline = 'middle';
        ctx.fillText(label, x + padX + 10, cy + 0.5);
      }
      break;
    }

    case UITypes.MultiSelect: {
      const items = Array.isArray(val) ? val : val ? [val] : [];
      let cx = x + padX;
      ctx.font = '500 12.5px Inter, system-ui, sans-serif';
      for (const raw of items) {
        const str = String(raw);
        const pillStyle = resolveSelectOptionStyle(field, str);
        const pillW = ctx.measureText(str).width + 20;
        if (cx + pillW > x + w - 6) break;
        drawRoundedRect(ctx, cx, cy - 11, pillW, 22, 11);
        ctx.fillStyle = pillStyle.backgroundColor;
        ctx.fill();
        ctx.fillStyle = pillStyle.color;
        ctx.textBaseline = 'middle';
        ctx.fillText(str, cx + 10, cy + 0.5);
        cx += pillW + 4;
      }
      break;
    }

    case UITypes.Rating: {
      const maxStars = Math.max(1, Math.min(10, Number(field.options_json?.max || 5)));
      const count = Math.max(0, Math.min(maxStars, Number(val || 0)));
      const iconMap: Record<string, string> = {
        star: '★',
        heart: '♥',
        flag: '⚑',
        thumbsUp: '👍',
        dot: '●',
      };
      const iconChar = iconMap[field.options_json?.icon || 'star'] || '★';
      const activeColor = field.options_json?.color || '#f59e0b';
      const step = 17;
      const totalW = maxStars * step - 3;
      const startX = x + Math.max(padX, Math.round((w - totalW) / 2));
      if (count > 0 || isInteractiveCell) {
        ctx.font = '14px Inter, system-ui, sans-serif';
        ctx.textBaseline = 'middle';
        for (let i = 0; i < maxStars; i++) {
          if (i < count) {
            ctx.fillStyle = activeColor;
            ctx.fillText(iconChar, startX + i * step, cy + 0.5);
          } else if (isInteractiveCell) {
            ctx.fillStyle = theme.textMuted;
            ctx.globalAlpha = 0.3;
            ctx.fillText(iconChar, startX + i * step, cy + 0.5);
            ctx.globalAlpha = 1;
          }
        }
      }
      break;
    }

    case UITypes.User:
    case UITypes.CreatedBy:
    case UITypes.LastModifiedBy: {
      const users = Array.isArray(val) ? val : val ? [val] : [];
      let cx = x + padX;
      ctx.font = '500 12.5px Inter, system-ui, sans-serif';
      for (const u of users) {
        const label =
          typeof u === 'object' && u
            ? String(u.display_name || u.name || u.email || u.id || '')
            : String(u || '');
        if (!label) continue;
        const initials = label
          .split(/[\s@._-]+/)
          .filter(Boolean)
          .slice(0, 2)
          .map((s) => s[0].toUpperCase())
          .join('');
        const textMax = Math.max(30, x + w - cx - 34);
        const trunc = truncateText(ctx, label, textMax);
        const pillW = Math.min(x + w - cx - 6, ctx.measureText(trunc).width + 32);
        if (pillW < 28) break;
        drawRoundedRect(ctx, cx, cy - 11, pillW, 22, 11);
        ctx.fillStyle = theme.groupBg;
        ctx.fill();
        // Avatar circle
        ctx.beginPath();
        ctx.arc(cx + 11, cy, 8.5, 0, Math.PI * 2);
        ctx.fillStyle = theme.primary;
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = '600 9.5px Inter, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(initials || 'U', cx + 11, cy + 0.5);
        ctx.textAlign = 'left';
        ctx.fillStyle = theme.textPrimary;
        ctx.font = '500 12.5px Inter, system-ui, sans-serif';
        ctx.fillText(trunc, cx + 24, cy + 0.5);
        cx += pillW + 4;
      }
      break;
    }

    case UITypes.Percent: {
      if (val !== null && val !== undefined && val !== '') {
        const formatted = formatPercentValue(val, field.options_json);
        ctx.fillStyle = theme.textPrimary;
        ctx.font = '400 13.5px Inter, system-ui, sans-serif';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(truncateText(ctx, formatted, innerW), x + w - padX, cy + 0.5);
        ctx.textAlign = 'left';
      }
      break;
    }

    case UITypes.Duration: {
      if (val !== null && val !== undefined && val !== '') {
        const formatted = formatDurationValue(val, field.options_json);
        ctx.fillStyle = theme.textPrimary;
        ctx.font = '400 13.5px Inter, system-ui, sans-serif';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(truncateText(ctx, formatted, innerW), x + w - padX, cy + 0.5);
        ctx.textAlign = 'left';
      }
      break;
    }

    case UITypes.Number:
    case UITypes.Decimal:
    case UITypes.AutoNumber: {
      if (val !== null && val !== undefined && val !== '') {
        const defaultPrec =
          field.uidt === UITypes.Decimal ? 2 : field.uidt === UITypes.AutoNumber ? 0 : undefined;
        const formatted = formatNumberValue(val, field.options_json, defaultPrec);
        ctx.fillStyle = field.uidt === UITypes.AutoNumber ? theme.textSecondary : theme.textPrimary;
        ctx.font = '400 13.5px Inter, system-ui, sans-serif';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(truncateText(ctx, formatted, innerW), x + w - padX, cy + 0.5);
        ctx.textAlign = 'left';
      }
      break;
    }

    case UITypes.Colour: {
      if (val) {
        const colorStr = String(val);
        ctx.beginPath();
        ctx.arc(x + padX + 7, cy, 7, 0, Math.PI * 2);
        ctx.fillStyle = colorStr;
        ctx.fill();
        ctx.strokeStyle = theme.gridLine;
        ctx.stroke();
        ctx.fillStyle = theme.textPrimary;
        ctx.font = '400 12.5px Inter, system-ui, sans-serif';
        ctx.textBaseline = 'middle';
        ctx.fillText(truncateText(ctx, colorStr, innerW - 22), x + padX + 20, cy + 0.5);
      }
      break;
    }

    case UITypes.Button: {
      const label = val?.label || field.options_json?.label || field.title;
      const btnColor = field.options_json?.color || theme.primary;
      ctx.font = '500 12.5px Inter, system-ui, sans-serif';
      const bw = Math.min(innerW, ctx.measureText(label).width + 22);
      drawRoundedRect(ctx, x + padX, cy - 12, bw, 24, 6);
      ctx.fillStyle = btnColor;
      ctx.globalAlpha = isInteractiveCell ? 0.88 : 1;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#ffffff';
      ctx.textBaseline = 'middle';
      ctx.fillText(truncateText(ctx, label, bw - 14), x + padX + 11, cy + 0.5);
      break;
    }

    case UITypes.Year: {
      if (val !== null && val !== undefined && val !== '') {
        const yearStr = String(Math.trunc(Number(val)) || val);
        ctx.fillStyle = theme.textPrimary;
        ctx.font = '400 13.5px Inter, system-ui, sans-serif';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(truncateText(ctx, yearStr, innerW), x + w - padX, cy + 0.5);
        ctx.textAlign = 'left';
      }
      break;
    }

    case UITypes.Time: {
      if (val !== null && val !== undefined && val !== '') {
        const raw = String(val).trim();
        let display = raw.slice(0, 5);
        if (String(field.options_json?.time_format || '24h') === '12h') {
          const m = /^(\d{1,2}):(\d{2})/.exec(raw);
          if (m) {
            const hh = Number(m[1]);
            const ampm = hh >= 12 ? 'PM' : 'AM';
            display = `${hh % 12 || 12}:${m[2]} ${ampm}`;
          }
        }
        ctx.fillStyle = theme.textPrimary;
        ctx.font = '400 13.5px Inter, system-ui, sans-serif';
        ctx.textBaseline = 'middle';
        ctx.fillText(truncateText(ctx, display, innerW), x + padX, cy + 0.5);
      }
      break;
    }

    case UITypes.Barcode:
    case UITypes.QrCode:
    case UITypes.JSON:
    case UITypes.UUID: {
      const txt =
        typeof val === 'object' && val !== null ? JSON.stringify(val) : formatGenericValue(val);
      if (txt) {
        ctx.fillStyle = field.uidt === UITypes.UUID ? theme.textSecondary : theme.textPrimary;
        ctx.font = '400 12.5px "JetBrains Mono", Consolas, monospace';
        ctx.textBaseline = 'middle';
        ctx.fillText(truncateText(ctx, txt, innerW), x + padX, cy + 0.5);
      }
      break;
    }

    case UITypes.Attachment: {
      const list = Array.isArray(val) ? val : [];
      const showThumbs = field.options_json?.show_thumbnails !== false;
      let cx = x + padX;
      const box = 24;
      const by = Math.round(cy - box / 2);
      const apiBase =
        typeof window !== 'undefined' && window.location.hostname === 'localhost'
          ? 'http://127.0.0.1:8080'
          : '';
      for (const att of list) {
        if (cx + box > x + w - 8) break;
        const rawUrl = att?.thumbnailUrl || att?.url || '';
        const fullUrl = rawUrl
          ? rawUrl.startsWith('http') || rawUrl.startsWith('data:')
            ? rawUrl
            : `${apiBase}${rawUrl}`
          : '';
        const mime = String(att?.mimetype || att?.mimeType || '');
        const fname = String(att?.title || att?.filename || '');
        const isImg =
          showThumbs &&
          fullUrl &&
          (mime.startsWith('image/') || /\.(png|jpe?g|gif|webp|svg)$/i.test(fname) || fullUrl.startsWith('data:image/'));
        const img = isImg ? getCachedThumb(fullUrl) : null;

        ctx.save();
        drawRoundedRect(ctx, cx, by, box, box, 4);
        ctx.clip();
        if (img) {
          ctx.drawImage(img, cx, by, box, box);
        } else {
          ctx.fillStyle = theme.groupBg;
          ctx.fillRect(cx, by, box, box);
          const ext = (fname.split('.').pop() || 'FILE').slice(0, 3).toUpperCase();
          ctx.fillStyle = theme.textMuted;
          ctx.font = '700 8.5px Inter, system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(ext, cx + box / 2, cy + 0.5);
          ctx.textAlign = 'left';
        }
        ctx.restore();
        drawRoundedRect(ctx, cx, by, box, box, 4);
        ctx.strokeStyle = theme.gridLine;
        ctx.lineWidth = 1;
        ctx.stroke();
        cx += box + 5;
      }
      break;
    }

    case UITypes.LinkToAnotherRecord: {
      const links = Array.isArray(val) ? val : val ? [val] : [];
      const isDarkPill = theme.canvasBg !== '#ffffff';
      let cx = x + padX;
      ctx.font = '500 12.5px Inter, system-ui, sans-serif';
      for (const item of links) {
        const label = extractLinkDisplay(item);
        if (!label) continue;
        const pw = Math.min(innerW, ctx.measureText(label).width + 16);
        if (cx + pw > x + w - 6) break;
        drawRoundedRect(ctx, cx, cy - 11, pw, 22, 4);
        ctx.fillStyle = isDarkPill ? 'rgba(22, 110, 225, 0.24)' : '#EDF2FE';
        ctx.fill();
        ctx.fillStyle = isDarkPill ? '#F6F8FC' : '#1D1F25';
        ctx.textBaseline = 'middle';
        ctx.fillText(truncateText(ctx, label, pw - 12), cx + 8, cy + 0.5);
        cx += pw + 5;
      }
      break;
    }

    case UITypes.Lookup: {
      const items = Array.isArray(val) ? val : val !== null && val !== undefined && val !== '' ? [val] : [];
      const isDarkPill = theme.canvasBg !== '#ffffff';
      let cx = x + padX;
      ctx.font = '500 12.5px Inter, system-ui, sans-serif';
      for (const item of items) {
        const label = formatGenericValue(item);
        if (!label) continue;
        const pw = Math.min(innerW, ctx.measureText(label).width + 16);
        if (cx + pw > x + w - 6) break;
        drawRoundedRect(ctx, cx, cy - 11, pw, 22, 4);
        ctx.fillStyle = isDarkPill ? 'rgba(255, 255, 255, 0.10)' : 'rgb(242, 244, 248)';
        ctx.fill();
        ctx.fillStyle = theme.textPrimary;
        ctx.textBaseline = 'middle';
        ctx.fillText(truncateText(ctx, label, pw - 12), cx + 8, cy + 0.5);
        cx += pw + 5;
      }
      break;
    }

    case UITypes.Count:
    case UITypes.Rollup:
    case UITypes.Formula: {
      const { text, isNumeric } = formatComputedOutput(val, field.options_json);
      if (text) {
        ctx.fillStyle = theme.textPrimary;
        ctx.font = '400 13.5px Inter, system-ui, sans-serif';
        ctx.textBaseline = 'middle';
        if (isNumeric || field.uidt === UITypes.Count) {
          ctx.textAlign = 'right';
          ctx.fillText(truncateText(ctx, text, innerW), x + w - padX, cy + 0.5);
          ctx.textAlign = 'left';
        } else {
          ctx.fillText(truncateText(ctx, text, innerW), x + padX, cy + 0.5);
        }
      }
      break;
    }

    case UITypes.Currency: {
      if (val !== null && val !== undefined && val !== '') {
        const formatted = formatCurrencyValue(val, field.options_json);
        ctx.fillStyle = theme.textPrimary;
        ctx.font = '400 13.5px Inter, system-ui, sans-serif';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(truncateText(ctx, formatted, innerW), x + w - padX, cy + 0.5);
        ctx.textAlign = 'left';
      }
      break;
    }

    case UITypes.Date:
    case UITypes.DateTime:
    case UITypes.CreatedTime:
    case UITypes.LastModifiedTime: {
      if (val !== null && val !== undefined && val !== '') {
        const formatted = formatDateValue(
          val,
          field.options_json,
          field.uidt !== UITypes.Date,
        );
        ctx.fillStyle =
          field.uidt === UITypes.CreatedTime || field.uidt === UITypes.LastModifiedTime
            ? theme.textSecondary
            : theme.textPrimary;
        ctx.font = '400 13.5px Inter, system-ui, sans-serif';
        ctx.textBaseline = 'middle';
        ctx.fillText(truncateText(ctx, formatted, innerW), x + padX, cy + 0.5);
      }
      break;
    }

    case UITypes.URL:
    case UITypes.Email:
    case UITypes.PhoneNumber: {
      if (val) {
        const rawStr = String(val);
        if (field.uidt === UITypes.URL || field.uidt === UITypes.Email) {
          drawLinkifiedCanvasText(
            ctx,
            rawStr,
            x + padX,
            cy,
            y,
            h,
            innerW,
            theme,
            isInteractiveCell,
            rowIdx,
            colIdx,
            hoverLink,
            field.uidt === UITypes.URL,
          );
        } else {
          const str = truncateText(ctx, rawStr, innerW);
          ctx.fillStyle = theme.textPrimary;
          ctx.font = '400 13.5px Inter, system-ui, sans-serif';
          ctx.textBaseline = 'middle';
          ctx.fillText(str, x + padX, cy + 0.5);
        }
      }
      break;
    }

    default: {
      const txt = formatGenericValue(val);
      if (txt) {
        const isLinkableField =
          field.uidt === UITypes.SingleLineText ||
          field.uidt === UITypes.LongText ||
          !field.is_computed;
        if (isLinkableField && hasLinkableText(txt)) {
          drawLinkifiedCanvasText(
            ctx,
            txt,
            x + padX,
            cy,
            y,
            h,
            innerW,
            theme,
            isInteractiveCell,
            rowIdx,
            colIdx,
            hoverLink,
            false,
          );
        } else {
          ctx.fillStyle = field.is_computed ? theme.textSecondary : theme.textPrimary;
          ctx.font = '400 13.5px Inter, system-ui, sans-serif';
          ctx.textBaseline = 'middle';
          ctx.fillText(truncateText(ctx, txt, innerW), x + padX, cy + 0.5);
        }
      }
      break;
    }
  }

  ctx.restore();
}

function drawLinkifiedCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  startX: number,
  cy: number,
  rowY: number,
  rowH: number,
  maxWidth: number,
  theme: GridThemeColors,
  isSelectedCell: boolean,
  rowIdx: number,
  colIdx: number,
  hoverLink?: { row: number; col: number; href: string } | null,
  forceAllUrl = false,
) {
  ctx.font = '400 13.5px Inter, system-ui, sans-serif';
  ctx.textBaseline = 'middle';

  const isDarkTheme = theme.rowBg.includes('29, 31, 37');
  const blueColor = isDarkTheme ? '#60A5FA' : '#166EE1';
  const idleUnderlineColor = isDarkTheme ? 'rgba(226, 232, 240, 0.55)' : 'rgba(17, 24, 39, 0.45)';

  let segments = parseTextSegments(text);
  if (forceAllUrl && segments.length === 1 && segments[0].type === 'text') {
    const trimmed = text.trim();
    if (/^[a-z0-9.-]+\.[a-z]{2,}/i.test(trimmed)) {
      segments = [{ type: 'url', text: trimmed, href: `https://${trimmed}` }];
    }
  }

  let cursorX = startX;
  const maxX = startX + maxWidth;

  for (const seg of segments) {
    const remaining = maxX - cursorX;
    if (remaining <= 6) break;

    const drawStr = truncateText(ctx, seg.text, remaining);
    if (!drawStr) break;
    const drawW = Math.min(remaining, ctx.measureText(drawStr).width);

    if ((seg.type === 'url' || seg.type === 'email') && seg.href) {
      const isHoveredThisLink =
        hoverLink != null &&
        hoverLink.row === rowIdx &&
        hoverLink.col === colIdx &&
        hoverLink.href === seg.href;
      const highlightBlue = isSelectedCell || isHoveredThisLink;

      ctx.fillStyle = highlightBlue ? blueColor : theme.textPrimary;
      ctx.fillText(drawStr, cursorX, cy + 0.5);

      ctx.strokeStyle = highlightBlue ? blueColor : idleUnderlineColor;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cursorX, cy + 8);
      ctx.lineTo(cursorX + drawW, cy + 8);
      ctx.stroke();

      if (rowIdx >= 0 && colIdx >= 0) {
        renderedLinkHitBoxes.push({
          rowIdx,
          colIdx,
          xStart: cursorX,
          xEnd: cursorX + drawW,
          yStart: rowY,
          yEnd: rowY + rowH,
          href: seg.href,
        });
      }
    } else {
      ctx.fillStyle = theme.textPrimary;
      ctx.fillText(drawStr, cursorX, cy + 0.5);
    }

    cursorX += drawW;
    if (drawStr !== seg.text) break;
  }
}

export function getRowHeightForItem(item: GridRenderRow, recordRowHeight: number): number {
  if (item.kind === 'group') return 44;
  if (item.kind === 'group-add') return 32;
  if (item.kind === 'table-add') return 36;
  if (item.kind === 'group-spacer') return 12;
  return recordRowHeight;
}

export function computeRowLayout(rows: GridRenderRow[], recordRowHeight: number) {
  const tops: number[] = new Array(rows.length);
  const heights: number[] = new Array(rows.length);
  let y = 0;
  for (let i = 0; i < rows.length; i++) {
    tops[i] = y;
    const h = getRowHeightForItem(rows[i], recordRowHeight);
    heights[i] = h;
    y += h;
  }
  return { tops, heights, totalHeight: y };
}

export function findRowIndexAtY(
  tops: number[],
  heights: number[],
  virtualY: number,
): number {
  if (tops.length === 0 || virtualY < 0) return -1;
  let lo = 0;
  let hi = tops.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const top = tops[mid];
    if (virtualY < top) {
      hi = mid - 1;
    } else if (virtualY >= top + heights[mid]) {
      lo = mid + 1;
    } else {
      return mid;
    }
  }
  return -1;
}

export function renderGridCanvas(ctx: CanvasRenderingContext2D, state: GridRenderState) {
  renderedLinkHitBoxes = [];
  const {
    width,
    height,
    scrollX,
    scrollY,
    rowHeight,
    headerHeight,
    footerHeight,
    gutterWidth,
    columns,
    rows,
    selectedRowIds,
    hoverRowIdx,
    activeCell,
    selectionRange,
    rowColors,
    cellColors,
    aggregations,
    presenceCursors,
    totalRecords,
    theme,
  } = state;

  // 1. Clear full canvas with canvasBg (#F9F9FA light / #000000 dark)
  ctx.fillStyle = theme.canvasBg;
  ctx.fillRect(0, 0, width, height);

  const bodyHeight = Math.max(0, height - headerHeight - footerHeight);
  const { frozenCols, scrollCols, frozenWidth, addColLeft } = computeColumnLayout(
    columns,
    gutterWidth,
  );

  // Variable-height row layout (O(N) prefix sum + binary search visible window)
  const { tops: rowTops, heights: rowHeights } = computeRowLayout(rows, rowHeight);
  const firstCandidate = findRowIndexAtY(rowTops, rowHeights, Math.max(0, scrollY));
  const firstRow = firstCandidate === -1 ? 0 : firstCandidate;
  let lastRow = firstRow;
  while (lastRow + 1 < rows.length && rowTops[lastRow + 1] - scrollY <= bodyHeight + 48) {
    lastRow++;
  }
  if (rows.length === 0) lastRow = -1;

  const isDarkTheme = theme.rowBg.includes('29, 31, 37');
  const groupSpacerBg = isDarkTheme ? '#0F141B' : '#F2F4F7';
  const groupHeaderFill = isDarkTheme ? '#161C24' : '#F8FAFC';

  const allSelectionRanges: Array<{ r0: number; r1: number; c0: number; c1: number; isMulti: boolean }> = [];
  const rawRanges = [
    ...(state.extraSelectionRanges || []),
    ...(selectionRange ? [selectionRange] : []),
  ];
  for (const rg of rawRanges) {
    const r0 = Math.min(rg.start.row, rg.end.row);
    const r1 = Math.max(rg.start.row, rg.end.row);
    const c0 = Math.min(rg.start.col, rg.end.col);
    const c1 = Math.max(rg.start.col, rg.end.col);
    allSelectionRanges.push({ r0, r1, c0, c1, isMulti: r0 !== r1 || c0 !== c1 || rawRanges.length > 1 });
  }
  const isCellInSelectionRange = (r: number, c: number) =>
    allSelectionRanges.some((rg) => rg.isMulti && r >= rg.r0 && r <= rg.r1 && c >= rg.c0 && c <= rg.c1);
  const isColSelected = (c: number) =>
    Boolean(state.selectedColIndices?.has(c) || state.selectedColIdx === c);

  // Helper to draw a subset of columns (either scrollable or frozen)
  const drawDataCells = (
    colSlice: Array<{ col: GridColumn; idx: number; left: number }>,
    offsetX: number,
    clipX: number,
    clipW: number,
  ) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(clipX, headerHeight, clipW, bodyHeight);
    ctx.clip();

    for (let r = firstRow; r <= lastRow; r++) {
      const item: GridRenderRow = rows[r];
      const ry = headerHeight + rowTops[r] - scrollY;

      if (item.kind !== 'record') {
        continue;
      }

      const rec = item.record;
      const recId = String(rec.id);
      const isHovered = r === hoverRowIdx;
      const isActiveRow = activeCell?.row === r;
      const rowFill = isActiveRow ? theme.selectionBg : isHovered ? theme.hoverBg : theme.rowBg;

      const isDarkSurface = theme.rowBg.includes('29, 31, 37');

      for (const { col, idx, left } of colSlice) {
        const cx = left - offsetX;
        if (cx + col.width < clipX || cx > clipX + clipW) continue;

        const cColor = cellColors[recId]?.[col.field.title];
        const hasCustomTint = Boolean(cColor);

        if (hasCustomTint && isDarkSurface) {
          // Cohesive Dark Mode cell tinting: dark surface + subtle translucent hue
          ctx.fillStyle = isActiveRow ? theme.selectionBg : isHovered ? theme.hoverBg : theme.rowBg;
          ctx.fillRect(cx, ry, col.width, rowHeight);
          ctx.save();
          ctx.globalAlpha = 0.2;
          ctx.fillStyle = cColor!;
          ctx.fillRect(cx, ry, col.width, rowHeight);
          ctx.restore();
        } else {
          ctx.fillStyle = cColor || rowFill;
          ctx.fillRect(cx, ry, col.width, rowHeight);
        }

        // Multi-row checked highlight
        if (selectedRowIds.has(recId)) {
          ctx.fillStyle = isDarkSurface ? 'rgba(59, 130, 246, 0.18)' : 'rgba(37, 99, 235, 0.08)';
          ctx.fillRect(cx, ry, col.width, rowHeight);
        }

        // Multi-cell rectangular range tint (#2563EB at 10% alpha)
        if (isCellInSelectionRange(r, idx)) {
          ctx.fillStyle = isDarkSurface ? 'rgba(59, 130, 246, 0.22)' : 'rgba(37, 99, 235, 0.10)';
          ctx.fillRect(cx, ry, col.width, rowHeight);
        }

        // Ctrl+F Find-in-View Highlighting (Airtable-exact yellow / active orange)
        const isActiveFindCell =
          state.activeFindMatch?.recordId === recId &&
          state.activeFindMatch?.fieldId === col.field.id;
        const isFindMatchCell =
          isActiveFindCell || Boolean(state.findMatchCellSet?.has(`${recId}:${col.field.id}`));
        if (isActiveFindCell) {
          ctx.fillStyle = isDarkSurface ? 'rgba(251, 146, 60, 0.42)' : '#FDBA74';
          ctx.fillRect(cx, ry, col.width, rowHeight);
        } else if (isFindMatchCell) {
          ctx.fillStyle = isDarkSurface ? 'rgba(250, 204, 21, 0.28)' : '#FEF08A';
          ctx.fillRect(cx, ry, col.width, rowHeight);
        }

        // Cell value — in Light Mode pastel tints use crisp dark ink; in Dark Mode translucent tint keeps light ink
        if (isColSelected(idx)) {
          ctx.fillStyle = isDarkSurface ? 'rgba(59, 130, 246, 0.18)' : 'rgba(37, 99, 235, 0.08)';
          ctx.fillRect(cx, ry, col.width, rowHeight);
        }
        const isInteractiveCell =
          (state.hoverRowIdx === r && state.hoverColIdx === idx) ||
          (activeCell?.row === r && activeCell?.col === idx);
        const cellTheme =
          (hasCustomTint || isFindMatchCell) && !isDarkSurface
            ? { ...theme, textPrimary: '#1D1F25', textSecondary: '#41454D' }
            : theme;
        const rawVal =
          col.field.uidt === UITypes.AutoNumber && (rec[col.field.title] === null || rec[col.field.title] === undefined)
            ? rec.id
            : col.field.uidt === UITypes.CreatedTime && !rec[col.field.title]
              ? rec.created_at
              : col.field.uidt === UITypes.LastModifiedTime && !rec[col.field.title]
                ? rec.updated_at || rec.created_at
                : col.field.uidt === UITypes.CreatedBy && !rec[col.field.title]
                  ? rec.created_by || 'Local Owner'
                  : col.field.uidt === UITypes.LastModifiedBy && !rec[col.field.title]
                    ? rec.updated_by || rec.created_by || 'Local Owner'
                    : rec[col.field.title];
        const isSelectedCell = activeCell?.row === r && activeCell?.col === idx;
        drawCellValue(
          ctx,
          col.field,
          rawVal,
          cx,
          ry,
          col.width,
          rowHeight,
          cellTheme,
          isSelectedCell || isInteractiveCell && (col.field.uidt === UITypes.Button || col.field.uidt === UITypes.Rating),
          r,
          idx,
          state.hoverLink,
        );

        // Grid hairline borders
        ctx.strokeStyle = theme.gridLine;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx + col.width - 0.5, ry);
        ctx.lineTo(cx + col.width - 0.5, ry + rowHeight);
        ctx.moveTo(cx, ry + rowHeight - 0.5);
        ctx.lineTo(cx + col.width, ry + rowHeight - 0.5);
        ctx.stroke();

        // Live Collaborator Presence Cursor Borders
        for (const peer of presenceCursors) {
          if (String(peer.rowId) === recId && peer.fieldId === col.field.id) {
            ctx.strokeStyle = peer.color || '#ec4899';
            ctx.lineWidth = 2;
            ctx.strokeRect(cx + 1, ry + 1, col.width - 2, rowHeight - 2);
            ctx.font = '600 10px Inter, system-ui, sans-serif';
            const tag = peer.displayName.slice(0, 14);
            const tw = ctx.measureText(tag).width + 8;
            ctx.fillStyle = peer.color || '#ec4899';
            ctx.fillRect(cx + col.width - tw, ry, tw, 14);
            ctx.fillStyle = '#ffffff';
            ctx.textBaseline = 'middle';
            ctx.fillText(tag, cx + col.width - tw + 4, ry + 7);
          }
        }

        // Active Cell Border + Dropdown Chevron (for Select/User) + Drag-Fill Handle
        if (activeCell && activeCell.row === r && activeCell.col === idx) {
          if (
            col.field.uidt === UITypes.SingleSelect ||
            col.field.uidt === UITypes.MultiSelect ||
            col.field.uidt === UITypes.User
          ) {
            // Crisp right-aligned dropdown chevron inside focused cell
            const chevX = cx + col.width - 14;
            const chevY = ry + rowHeight / 2;
            ctx.save();
            ctx.fillStyle = theme.rowBg;
            ctx.fillRect(cx + col.width - 24, ry + 2, 22, rowHeight - 4);
            ctx.strokeStyle = theme.textMuted;
            ctx.lineWidth = 1.6;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.beginPath();
            ctx.moveTo(chevX - 3.5, chevY - 1.5);
            ctx.lineTo(chevX, chevY + 2.2);
            ctx.lineTo(chevX + 3.5, chevY - 1.5);
            ctx.stroke();
            ctx.restore();
          }
          ctx.strokeStyle = theme.primary;
          ctx.lineWidth = 2;
          ctx.strokeRect(cx + 1, ry + 1, col.width - 2, rowHeight - 2);
          // Bottom-right drag-to-fill handle
          ctx.fillStyle = theme.primary;
          ctx.fillRect(cx + col.width - 7, ry + rowHeight - 7, 7, 7);
        }
      }
    }
    // Draw crisp #2563EB outer bounding border for multi-cell selection ranges
    for (const rg of allSelectionRanges) {
      if (!rg.isMulti) continue;
      let minX = Infinity;
      let maxX = -Infinity;
      for (const { col, idx, left } of colSlice) {
        if (idx >= rg.c0 && idx <= rg.c1) {
          const cx = left - offsetX;
          if (cx < minX) minX = cx;
          if (cx + col.width > maxX) maxX = cx + col.width;
        }
      }
      if (!Number.isFinite(minX) || maxX <= minX) continue;
      const topY = headerHeight + (rowTops[rg.r0] ?? 0) - scrollY;
      const botY = headerHeight + (rowTops[rg.r1] ?? 0) + (rowHeights[rg.r1] ?? rowHeight) - scrollY;
      if (botY <= headerHeight || topY >= headerHeight + bodyHeight) continue;
      ctx.save();
      ctx.strokeStyle = '#2563EB';
      ctx.lineWidth = 1.75;
      ctx.strokeRect(minX + 0.75, topY + 0.75, maxX - minX - 1.5, botY - topY - 1.5);
      ctx.restore();
    }

    ctx.restore();
  };

  // 2. Draw scrollable columns, then frozen columns on top
  drawDataCells(scrollCols, scrollX, frozenWidth, Math.max(0, width - frozenWidth));
  drawDataCells(frozenCols, 0, gutterWidth, Math.max(0, frozenWidth - gutterWidth));

  // 3. Draw Row Gutter + Full-Width Group Spacers / Group Headers / Per-Group Inline "+" Rows
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, headerHeight, width, bodyHeight);
  ctx.clip();
  for (let r = firstRow; r <= lastRow; r++) {
    const item = rows[r];
    const ry = headerHeight + rowTops[r] - scrollY;
    const rh = rowHeights[r];

    if (item.kind === 'group-spacer') {
      // 12px Airtable-style neutral separator band between consecutive groups
      ctx.fillStyle = groupSpacerBg;
      ctx.fillRect(0, ry, width, rh);
      ctx.strokeStyle = theme.gridLine;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, ry + 0.5);
      ctx.lineTo(width, ry + 0.5);
      ctx.moveTo(0, ry + rh - 0.5);
      ctx.lineTo(width, ry + rh - 0.5);
      ctx.stroke();
      continue;
    }

    if (item.kind === 'table-add') {
      // 36px Airtable-parity inline "+" add-row bar spanning strictly the active columns
      const isHoveredAdd = r === hoverRowIdx;
      const tableRightX = Math.max(gutterWidth, Math.min(width, addColLeft - scrollX));
      ctx.fillStyle = isHoveredAdd ? theme.hoverBg : theme.rowBg;
      ctx.fillRect(0, ry, tableRightX, rh);
      ctx.strokeStyle = theme.gridLine;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, ry + rh - 0.5);
      ctx.lineTo(tableRightX, ry + rh - 0.5);
      ctx.moveTo(gutterWidth - 0.5, ry);
      ctx.lineTo(gutterWidth - 0.5, ry + rh);
      ctx.moveTo(tableRightX - 0.5, ry);
      ctx.lineTo(tableRightX - 0.5, ry + rh);
      ctx.stroke();

      const cy = ry + rh / 2;
      ctx.fillStyle = isHoveredAdd ? theme.primary : theme.textMuted;
      ctx.font = '500 18px Inter, system-ui, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.fillText('+', 16, cy + 0.5);
      continue;
    }

    if (item.kind === 'group-add') {
      // 32px Per-Group Inline "+" Quick-Add Row at bottom of each expanded group
      const isHoveredAdd = r === hoverRowIdx;
      ctx.fillStyle = isHoveredAdd ? theme.hoverBg : theme.rowBg;
      ctx.fillRect(0, ry, width, rh);
      ctx.strokeStyle = theme.gridLine;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, ry + rh - 0.5);
      ctx.lineTo(width, ry + rh - 0.5);
      ctx.moveTo(gutterWidth - 0.5, ry);
      ctx.lineTo(gutterWidth - 0.5, ry + rh);
      ctx.stroke();

      const cy = ry + rh / 2;
      ctx.fillStyle = isHoveredAdd ? theme.primary : theme.textMuted;
      ctx.font = '500 17px Inter, system-ui, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.fillText('+', 16, cy + 0.5);

      if (isHoveredAdd) {
        ctx.fillStyle = theme.textMuted;
        ctx.font = '400 12px Inter, system-ui, sans-serif';
        ctx.fillText('+ Add record', gutterWidth + 10, cy + 0.5);
      }
      continue;
    }

    if (item.kind === 'group') {
      // 44px Airtable-style Group Header: stacked uppercase field name + pastel pill + right-aligned count
      ctx.fillStyle = groupHeaderFill;
      ctx.fillRect(0, ry, width, rh);
      ctx.strokeStyle = theme.gridLine;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, ry + rh - 0.5);
      ctx.lineTo(width, ry + rh - 0.5);
      ctx.stroke();

      const indent = 14 + item.level * 20;
      const cy = ry + rh / 2;
      ctx.fillStyle = theme.textMuted;
      ctx.font = '600 12px Inter, system-ui, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.fillText(item.collapsed ? '▸' : '▾', indent, cy);

      // Stacked Tier 1: small uppercase field name (STATUS)
      const labelX = indent + 20;
      ctx.font = '600 9.5px Inter, system-ui, sans-serif';
      ctx.fillStyle = theme.textMuted;
      ctx.fillText(String(item.fieldTitle || '').toUpperCase(), labelX, ry + 11);

      // Stacked Tier 2: pastel Select pill (or clean value)
      const matchedCol = columns.find(
        (c) => (item.fieldId && c.field.id === item.fieldId) || c.field.title === item.fieldTitle,
      );
      const valLabel = item.value === null || item.value === '' ? 'Empty' : formatGenericValue(item.value);
      const pillCy = ry + 30;

      if (
        matchedCol &&
        (matchedCol.field.uidt === UITypes.SingleSelect || matchedCol.field.uidt === UITypes.MultiSelect) &&
        item.value !== null &&
        item.value !== ''
      ) {
        const pillStyle = resolveSelectOptionStyle(matchedCol.field, valLabel);
        ctx.font = '500 12.5px Inter, system-ui, sans-serif';
        const pillW = Math.min(200, ctx.measureText(valLabel).width + 20);
        drawRoundedRect(ctx, labelX, pillCy - 11, pillW, 22, 11);
        ctx.fillStyle = pillStyle.backgroundColor;
        ctx.fill();
        ctx.fillStyle = pillStyle.color;
        ctx.fillText(truncateText(ctx, valLabel, pillW - 14), labelX + 10, pillCy + 0.5);
      } else {
        ctx.fillStyle = item.value === null || item.value === '' ? theme.textMuted : theme.textPrimary;
        ctx.font = item.value === null || item.value === '' ? '500 12px Inter, system-ui, sans-serif' : '600 12.5px Inter, system-ui, sans-serif';
        ctx.fillText(valLabel, labelX, pillCy);
      }

      // Right-aligned record count near the right edge of the frozen primary column
      const cntTxt = `${item.count}`;
      ctx.font = '600 11.5px Inter, system-ui, sans-serif';
      const cntRightX = Math.max(labelX + 140, frozenWidth - 14);
      ctx.fillStyle = theme.textMuted;
      ctx.textAlign = 'right';
      ctx.fillText(cntTxt, cntRightX, cy + 0.5);
      ctx.textAlign = 'left';
      continue;
    }

    // Standard Record Gutter
    const recId = String(item.record.id);
    const rColor = rowColors[recId];
    const isChecked = selectedRowIds.has(recId);
    const isHovered = r === hoverRowIdx;
    ctx.fillStyle = isHovered ? theme.hoverBg : theme.rowBg;
    ctx.fillRect(0, ry, gutterWidth, rowHeight);

    // Airtable-exact 4px vertical conditional row-color strip on left edge (zero overlap with grip/checkbox/index)
    if (rColor) {
      ctx.fillStyle = rColor;
      ctx.fillRect(0, ry, 4, rowHeight - 1);
    }

    ctx.strokeStyle = theme.gridLine;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(gutterWidth - 0.5, ry);
    ctx.lineTo(gutterWidth - 0.5, ry + rowHeight);
    ctx.moveTo(0, ry + rowHeight - 0.5);
    ctx.lineTo(gutterWidth, ry + rowHeight - 0.5);
    ctx.stroke();

    const cy = ry + rowHeight / 2;
    if (isHovered || isChecked) {
      // Subtle 6-dot drag handle (⋮⋮) on left edge of gutter
      ctx.fillStyle = theme.textMuted;
      ctx.globalAlpha = 0.6;
      for (const dx of [7, 12]) {
        for (const dy of [-4, 0, 4]) {
          ctx.beginPath();
          ctx.arc(dx, cy + dy, 1.3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;

      drawRoundedRect(ctx, 22, cy - 7, 14, 14, 3);
      if (isChecked) {
        ctx.fillStyle = theme.primary;
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(25, cy);
        ctx.lineTo(28, cy + 3);
        ctx.lineTo(33, cy - 3);
        ctx.stroke();
      } else {
        ctx.strokeStyle = theme.textMuted;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      // Expand icon button on hover
      ctx.fillStyle = theme.primary;
      ctx.font = '600 12px Inter, system-ui, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.fillText('⤢', gutterWidth - 22, cy);
    } else {
      ctx.fillStyle = theme.textMuted;
      ctx.font = '400 12.5px Inter, system-ui, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(item.recordIndex + 1), 14, cy);
    }
  }
  ctx.restore();

  // 4. Draw Sticky Column Header Row (#F4F4F5 light / #2D2F35 dark)
  const drawHeaderCells = (
    colSlice: Array<{ col: GridColumn; idx: number; left: number }>,
    offsetX: number,
    clipX: number,
    clipW: number,
  ) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(clipX, 0, clipW, headerHeight);
    ctx.clip();
    // End header background cleanly right after "+ Add Field" cell so empty right canvas stays #F6F7F9
    const headerMaxX = offsetX === scrollX ? Math.min(clipX + clipW, addColLeft - offsetX + ADD_COL_WIDTH) : clipX + clipW;
    if (headerMaxX > clipX) {
      ctx.fillStyle = theme.headerBg;
      ctx.fillRect(clipX, 0, headerMaxX - clipX, headerHeight);
    }

    for (const { col, idx, left } of colSlice) {
      const cx = left - offsetX;
      if (cx + col.width < clipX || cx > clipX + clipW) continue;

      ctx.fillStyle = theme.headerBg;
      ctx.fillRect(cx, 0, col.width, headerHeight);
      if (isColSelected(idx)) {
        const isDarkHeader = theme.rowBg.includes('29, 31, 37');
        ctx.fillStyle = isDarkHeader ? 'rgba(59, 130, 246, 0.24)' : 'rgba(37, 99, 235, 0.14)';
        ctx.fillRect(cx, 0, col.width, headerHeight);
        ctx.fillStyle = '#2563EB';
        ctx.fillRect(cx, 0, col.width, 2.5);
      }

      drawFieldHeaderIcon(ctx, col.field.uidt, cx + 10, headerHeight / 2, theme.textMuted);

      const hasDesc = Boolean(col.field.description && String(col.field.description).trim());
      const hasAiAgent = Boolean(
        col.field.options_json?.ai_prompt ||
          col.field.options_json?.aiPrompt ||
          col.field.options_json?.ai_auto_run,
      );
      const rightReserve = 46 + (hasDesc ? 14 : 0) + (hasAiAgent ? 16 : 0);
      const maxTitleW = Math.max(24, col.width - rightReserve);
      ctx.fillStyle = theme.textPrimary;
      ctx.font = '600 13.5px Inter, system-ui, sans-serif';
      ctx.textBaseline = 'middle';
      if (state.wrapHeaders && headerHeight >= 48) {
        const words = String(col.field.title || '').split(/\s+/);
        let line1 = '';
        let line2 = '';
        for (const w of words) {
          const cand = line1 ? `${line1} ${w}` : w;
          if (ctx.measureText(cand).width <= maxTitleW || !line1) {
            line1 = cand;
          } else {
            line2 = line2 ? `${line2} ${w}` : w;
          }
        }
        if (line2) {
          ctx.fillText(truncateText(ctx, line1, maxTitleW), cx + 31, headerHeight / 2 - 8.5);
          ctx.fillText(truncateText(ctx, line2, maxTitleW), cx + 31, headerHeight / 2 + 8.5);
        } else {
          ctx.fillText(truncateText(ctx, line1, maxTitleW), cx + 31, headerHeight / 2);
        }
      } else {
        ctx.fillText(
          truncateText(ctx, col.field.title, maxTitleW),
          cx + 31,
          headerHeight / 2,
        );
      }

      if (hasAiAgent) {
        ctx.fillStyle = '#7c3aed';
        ctx.font = '600 12px Inter, system-ui, sans-serif';
        ctx.fillText('✨', cx + col.width - (hasDesc ? 46 : 32), headerHeight / 2 + 0.5);
      }

      if (hasDesc) {
        ctx.fillStyle = theme.textMuted;
        ctx.font = '600 11px Inter, system-ui, sans-serif';
        ctx.fillText('ⓘ', cx + col.width - 30, headerHeight / 2 + 0.5);
      }

      ctx.fillStyle = theme.textMuted;
      ctx.font = '500 10px Inter, system-ui, sans-serif';
      ctx.fillText('▾', cx + col.width - 16, headerHeight / 2);

      ctx.strokeStyle = theme.gridLine;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx + col.width - 0.5, 0);
      ctx.lineTo(cx + col.width - 0.5, headerHeight);
      ctx.stroke();
    }

    // "+ Add Field" header cell at far right of scrollable cols (Airtable-style 96px wide + 200px trailing padding)
    const addX = addColLeft - offsetX;
    if (offsetX === scrollX && addX >= clipX - ADD_COL_WIDTH && addX <= clipX + clipW) {
      ctx.fillStyle = theme.headerBg;
      ctx.fillRect(addX, 0, ADD_COL_WIDTH, headerHeight);
      ctx.fillStyle = theme.primary;
      ctx.font = '600 18px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('+', addX + ADD_COL_WIDTH / 2, headerHeight / 2);
      ctx.textAlign = 'left';
      ctx.strokeStyle = theme.gridLine;
      ctx.beginPath();
      ctx.moveTo(addX + ADD_COL_WIDTH - 0.5, 0);
      ctx.lineTo(addX + ADD_COL_WIDTH - 0.5, headerHeight);
      ctx.stroke();
    }

    ctx.restore();
  };

  drawHeaderCells(scrollCols, scrollX, frozenWidth, Math.max(0, width - frozenWidth));
  drawHeaderCells(frozenCols, 0, gutterWidth, Math.max(0, frozenWidth - gutterWidth));

  // Header gutter cell with Select-All checkbox
  ctx.fillStyle = theme.headerBg;
  ctx.fillRect(0, 0, gutterWidth, headerHeight);
  const visibleRecordCount = rows.filter((r) => r.kind === 'record').length;
  const allRowsSelected = visibleRecordCount > 0 && selectedRowIds.size >= visibleRecordCount;
  const someRowsSelected = selectedRowIds.size > 0 && !allRowsSelected;
  const hCbY = Math.round(headerHeight / 2 - 7);
  drawRoundedRect(ctx, 22, hCbY, 14, 14, 3);
  if (allRowsSelected || someRowsSelected) {
    ctx.fillStyle = '#2563EB';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    if (allRowsSelected) {
      ctx.moveTo(25, hCbY + 7);
      ctx.lineTo(28, hCbY + 10);
      ctx.lineTo(33, hCbY + 4);
    } else {
      ctx.moveTo(25.5, hCbY + 7);
      ctx.lineTo(32.5, hCbY + 7);
    }
    ctx.stroke();
  } else {
    ctx.strokeStyle = theme.textMuted;
    ctx.lineWidth = 1.25;
    ctx.stroke();
  }
  const headerEndX = Math.max(gutterWidth, Math.min(width, addColLeft - scrollX + ADD_COL_WIDTH));
  ctx.strokeStyle = theme.gridLine;
  ctx.beginPath();
  ctx.moveTo(gutterWidth - 0.5, 0);
  ctx.lineTo(gutterWidth - 0.5, headerHeight);
  ctx.moveTo(0, headerHeight - 0.5);
  ctx.lineTo(headerEndX, headerHeight - 0.5);
  ctx.stroke();

  // Frozen column divider + subtle drop shadow when horizontally scrolled (scrollX > 0)
  if (frozenCols.length > 0) {
    ctx.strokeStyle = theme.gridLine;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(frozenWidth - 0.5, 0);
    ctx.lineTo(frozenWidth - 0.5, height - footerHeight);
    ctx.stroke();

    if (scrollX > 0) {
      const grad = ctx.createLinearGradient(frozenWidth, 0, frozenWidth + 10, 0);
      const isDark = theme.rowBg.includes('29, 31, 37');
      grad.addColorStop(0, isDark ? 'rgba(0, 0, 0, 0.36)' : 'rgba(15, 23, 42, 0.09)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(frozenWidth, 0, 10, height - footerHeight);
    }
  }

  // Live Dashed Fill-Handle Preview Border
  if (state.fillPreviewEndRow != null && activeCell && state.fillPreviewEndRow !== activeCell.row) {
    const colInfo =
      frozenCols.find((c) => c.idx === activeCell.col) ||
      scrollCols.find((c) => c.idx === activeCell.col);
    if (colInfo) {
      const r0 = Math.min(activeCell.row, state.fillPreviewEndRow);
      const r1 = Math.max(activeCell.row, state.fillPreviewEndRow);
      const cx = colInfo.col.frozen ? colInfo.left : colInfo.left - scrollX;
      const y0 = headerHeight + (rowTops[r0] ?? 0) - scrollY;
      const y1 = headerHeight + (rowTops[r1] ?? 0) + (rowHeights[r1] ?? rowHeight) - scrollY;
      ctx.save();
      ctx.strokeStyle = theme.primary;
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.strokeRect(cx + 1, y0 + 1, colInfo.col.width - 2, Math.max(4, y1 - y0 - 2));
      ctx.fillStyle = 'rgba(22, 110, 225, 0.06)';
      ctx.fillRect(cx + 1, y0 + 1, colInfo.col.width - 2, Math.max(4, y1 - y0 - 2));
      ctx.restore();
    }
  }

  // Column Reorder Vertical Blue Drop Indicator
  if (state.colDragDropIdx != null) {
    let dropX = -1;
    const targetCol =
      frozenCols.find((c) => c.idx === state.colDragDropIdx) ||
      scrollCols.find((c) => c.idx === state.colDragDropIdx);
    if (targetCol) {
      dropX = targetCol.col.frozen ? targetCol.left : targetCol.left - scrollX;
    } else if (state.colDragDropIdx >= columns.length) {
      dropX = addColLeft - scrollX;
    }
    if (dropX >= gutterWidth - 2 && dropX <= width) {
      ctx.save();
      ctx.fillStyle = theme.primary;
      ctx.fillRect(dropX - 1.5, 0, 3, height - footerHeight);
      ctx.restore();
    }
  }

  // Row Reorder / Cross-Group Horizontal Blue Drop Indicator
  if (state.rowDragDropY != null && state.rowDragDropY >= headerHeight && state.rowDragDropY <= height - footerHeight) {
    ctx.save();
    ctx.fillStyle = theme.primary;
    ctx.fillRect(0, state.rowDragDropY - 1.5, width, 3);
    ctx.beginPath();
    ctx.arc(8, state.rowDragDropY, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 5. Draw Sticky Footer Bar (#F9F9FA light / #282A30 dark) with Record Count & Aggregations
  const fy = height - footerHeight;
  ctx.fillStyle = theme.footerBg;
  ctx.fillRect(0, fy, width, footerHeight);
  ctx.strokeStyle = theme.gridLine;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, fy + 0.5);
  ctx.lineTo(width, fy + 0.5);
  ctx.stroke();

  if (state.selectedRowIds.size === 0) {
    const recText = `${totalRecords.toLocaleString()} ${state.recordsLabel || 'records'}`;
    ctx.fillStyle = theme.textMuted;
    ctx.font = '500 13px Inter, system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(recText, 12, fy + footerHeight / 2);

    if (state.selectionStatusText) {
      const recW = ctx.measureText(recText).width;
      const sep = '  ·  ';
      ctx.fillStyle = theme.textMuted;
      ctx.fillText(sep, 12 + recW, fy + footerHeight / 2);
      const sepW = ctx.measureText(sep).width;
      ctx.fillStyle = '#2563EB';
      ctx.font = '600 12.5px Inter, system-ui, sans-serif';
      ctx.fillText(state.selectionStatusText, 12 + recW + sepW, fy + footerHeight / 2);
    }
  }

  // Per-column footer aggregations (interactive clickable cells aligned with each column)
  const formatAggValue = (field: FieldDto, aggType: string, rawVal: number | string | null): string => {
    if (rawVal === null || rawVal === undefined) return '';
    if (aggType === 'earliest_date' || aggType === 'latest_date') {
      return formatDateValue(rawVal, field.options_json, field.uidt !== UITypes.Date);
    }
    const isNumericAgg = ['sum', 'avg', 'min', 'max', 'median', 'range'].includes(aggType);
    if (!isNumericAgg) return String(rawVal);
    if (field.uidt === UITypes.Currency) return formatCurrencyValue(rawVal, field.options_json);
    if (field.uidt === UITypes.Percent) return formatPercentValue(rawVal, field.options_json);
    if (field.uidt === UITypes.Duration) return formatDurationValue(rawVal, field.options_json);
    if ([UITypes.Number, UITypes.Decimal, UITypes.AutoNumber].includes(field.uidt as UITypes)) {
      return formatNumberValue(rawVal, field.options_json, field.uidt === UITypes.Decimal ? 2 : undefined);
    }
    return String(rawVal);
  };

  const drawFooterCells = (
    list: Array<{ col: GridColumn; left: number; idx: number }>,
    offsetX: number,
    clipX: number,
    clipW: number,
  ) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(clipX, fy, clipW, footerHeight);
    ctx.clip();

    for (const { col, left, idx } of list) {
      const cx = left - offsetX;
      if (cx + col.width < clipX || cx > clipX + clipW) continue;
      const isHovered = state.hoverFooterColIdx === idx;
      const agg = aggregations[col.field.title];
      const hasAgg = Boolean(agg && agg.type !== 'none');

      // Avoid colliding with the left selection bar when rows are selected on the first frozen column
      if (col.frozen && idx === 0 && state.selectedRowIds.size > 0) continue;

      if (isHovered) {
        ctx.fillStyle = theme.hoverBg;
        ctx.fillRect(cx + 1, fy + 1, col.width - 2, footerHeight - 2);
      }

      ctx.strokeStyle = theme.gridLine;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx + col.width - 0.5, fy);
      ctx.lineTo(cx + col.width - 0.5, fy + footerHeight);
      ctx.stroke();

      if (hasAgg && agg) {
        const displayLabel = state.aggLabels?.[agg.type] || agg.type;
        const labelTxt = `${displayLabel} `;
        const valTxt = formatAggValue(col.field, agg.type, agg.value);
        ctx.font = '400 11.5px Inter, system-ui, sans-serif';
        ctx.fillStyle = theme.textMuted;
        ctx.textBaseline = 'middle';
        const lw = ctx.measureText(labelTxt).width;
        ctx.fillText(labelTxt, cx + 10, fy + footerHeight / 2);
        ctx.font = '600 12.5px Inter, system-ui, sans-serif';
        ctx.fillStyle = theme.textPrimary;
        ctx.fillText(
          truncateText(ctx, valTxt, Math.max(20, col.width - lw - 26)),
          cx + 10 + lw,
          fy + footerHeight / 2,
        );
        ctx.fillStyle = theme.textMuted;
        ctx.font = '500 10px Inter, system-ui, sans-serif';
        ctx.fillText('▾', cx + col.width - 15, fy + footerHeight / 2);
      } else if (isHovered && !col.frozen) {
        const hint = `${state.summaryPlaceholder || 'Summary'} ▾`;
        ctx.font = '400 12px Inter, system-ui, sans-serif';
        ctx.fillStyle = theme.textMuted;
        ctx.textBaseline = 'middle';
        const hw = ctx.measureText(hint).width;
        ctx.fillText(hint, cx + Math.max(10, col.width - hw - 12), fy + footerHeight / 2);
      }
    }

    ctx.restore();
  };

  drawFooterCells(scrollCols, scrollX, frozenWidth, Math.max(0, width - frozenWidth));
  drawFooterCells(frozenCols, 0, gutterWidth, Math.max(0, frozenWidth - gutterWidth));
}
