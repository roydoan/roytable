import type { GridColumn, GridRenderRow, GridSelectionRange, GridUndoEntry } from './types';

export class GridUndoStack {
  private past: GridUndoEntry[][] = [];
  private future: GridUndoEntry[][] = [];

  push(batch: GridUndoEntry[]) {
    if (batch.length === 0) return;
    this.past.push(batch);
    if (this.past.length > 100) this.past.shift();
    this.future = [];
  }

  canUndo(): boolean {
    return this.past.length > 0;
  }

  canRedo(): boolean {
    return this.future.length > 0;
  }

  popUndo(): GridUndoEntry[] | null {
    const batch = this.past.pop();
    if (!batch) return null;
    this.future.push(batch);
    return batch;
  }

  popRedo(): GridUndoEntry[] | null {
    const batch = this.future.pop();
    if (!batch) return null;
    this.past.push(batch);
    return batch;
  }
}

export function serializeRangeToTsv(
  rows: GridRenderRow[],
  columns: GridColumn[],
  range: GridSelectionRange,
): string {
  const r0 = Math.min(range.start.row, range.end.row);
  const r1 = Math.max(range.start.row, range.end.row);
  const c0 = Math.min(range.start.col, range.end.col);
  const c1 = Math.max(range.start.col, range.end.col);

  const lines: string[] = [];
  for (let r = r0; r <= r1; r++) {
    const item = rows[r];
    if (!item || item.kind !== 'record') continue;
    const cells: string[] = [];
    for (let c = c0; c <= c1; c++) {
      const col = columns[c];
      if (!col) continue;
      const val = item.record[col.field.title];
      cells.push(formatTsvCell(val));
    }
    lines.push(cells.join('\t'));
  }
  return lines.join('\n');
}

function formatTsvCell(val: any): string {
  if (val === null || val === undefined) return '';
  if (Array.isArray(val)) {
    return val
      .map((v) => (typeof v === 'object' && v ? v.title || v.name || v.id || JSON.stringify(v) : String(v)))
      .join(', ')
      .replace(/\t|\r|\n/g, ' ');
  }
  if (typeof val === 'object') {
    return (val.title || val.name || JSON.stringify(val)).replace(/\t|\r|\n/g, ' ');
  }
  return String(val).replace(/\t|\r|\n/g, ' ');
}

export function serializeSelectionToTsv(
  rows: GridRenderRow[],
  columns: GridColumn[],
  opts: {
    selectionRange: GridSelectionRange | null;
    extraSelectionRanges?: GridSelectionRange[];
    selectedRowIds?: Set<string>;
    selectedColIndices?: Set<number>;
  },
): string {
  if (opts.selectedRowIds && opts.selectedRowIds.size > 0) {
    const lines: string[] = [];
    for (const item of rows) {
      if (item.kind !== 'record') continue;
      if (!opts.selectedRowIds.has(String(item.record.id))) continue;
      lines.push(columns.map((col) => formatTsvCell(item.record[col.field.title])).join('\t'));
    }
    return lines.join('\n');
  }

  if (opts.selectedColIndices && opts.selectedColIndices.size > 0) {
    const colOrder = Array.from(opts.selectedColIndices)
      .filter((i) => i >= 0 && i < columns.length)
      .sort((a, b) => a - b);
    const lines: string[] = [];
    for (const item of rows) {
      if (item.kind !== 'record') continue;
      lines.push(colOrder.map((ci) => formatTsvCell(item.record[columns[ci].field.title])).join('\t'));
    }
    return lines.join('\n');
  }

  const ranges: GridSelectionRange[] = [];
  if (opts.extraSelectionRanges && opts.extraSelectionRanges.length > 0) {
    ranges.push(...opts.extraSelectionRanges);
  }
  if (opts.selectionRange) ranges.push(opts.selectionRange);
  if (ranges.length === 0) return '';
  if (ranges.length === 1) return serializeRangeToTsv(rows, columns, ranges[0]);
  return ranges.map((rg) => serializeRangeToTsv(rows, columns, rg)).filter(Boolean).join('\n');
}

export function parseTsvMatrix(tsv: string): string[][] {
  return tsv
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .filter((line, idx, arr) => !(idx === arr.length - 1 && line === ''))
    .map((line) => line.split('\t'));
}
