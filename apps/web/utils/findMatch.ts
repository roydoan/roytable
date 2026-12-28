import { UITypes, type FieldDto, type RecordDto } from '@nc/shared';
import { formatCellDisplay } from '~/utils/cellFormat';

export interface FindMatchCoord {
  recordId: string;
  fieldId: string;
}

export function stripVietnameseDiacritics(input: string): string {
  return String(input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

export function hasDiacritics(input: string): boolean {
  return stripVietnameseDiacritics(input) !== input;
}

/**
 * Smart Vietnamese matching:
 * - Case-insensitive always.
 * - When query has NO accents (e.g. "phu dong"), matches diacritic-insensitively ("Phú Đông").
 * - When query HAS accents (e.g. "phú đông"), matches accented text cleanly.
 */
export function matchesFindQuery(text: string, query: string): boolean {
  const q = String(query || '').trim();
  if (!q || !text) return false;
  if (hasDiacritics(q)) {
    return text.toLowerCase().includes(q.toLowerCase());
  }
  return stripVietnameseDiacritics(text).toLowerCase().includes(q.toLowerCase());
}

export function extractCellSearchText(field: FieldDto, rec: RecordDto): string {
  if (!field || !rec) return '';
  if (field.uidt === UITypes.Checkbox || field.uidt === UITypes.Button) return '';

  const rawVal =
    field.uidt === UITypes.AutoNumber && (rec[field.title] === null || rec[field.title] === undefined)
      ? rec.id
      : field.uidt === UITypes.CreatedTime && !rec[field.title]
        ? rec.created_at
        : field.uidt === UITypes.LastModifiedTime && !rec[field.title]
          ? rec.updated_at || rec.created_at
          : rec[field.title];

  if (rawVal === null || rawVal === undefined || rawVal === '') return '';

  if (Array.isArray(rawVal)) {
    return rawVal
      .map((item) => {
        if (item && typeof item === 'object') {
          return String(
            item.display_name ||
              item.name ||
              item.title ||
              item.Title ||
              item.Name ||
              item.email ||
              item.id ||
              '',
          );
        }
        return String(item ?? '');
      })
      .filter(Boolean)
      .join(' ');
  }

  if (typeof rawVal === 'object') {
    return String(
      rawVal.display_name ||
        rawVal.name ||
        rawVal.title ||
        rawVal.Title ||
        rawVal.Name ||
        rawVal.email ||
        JSON.stringify(rawVal),
    );
  }

  const formatted = formatCellDisplay(rawVal, field.uidt, field.options_json);
  return formatted && formatted !== '—' ? formatted : String(rawVal);
}
