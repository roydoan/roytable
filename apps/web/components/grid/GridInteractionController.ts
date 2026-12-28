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
      cells.push(val === null || val === undefined ? '' : String(val).replace(/\t|\r|\n/g, ' '));
    }
    lines.push(cells.join('\t'));
  }
  return lines.join('\n');
}

export function parseTsvMatrix(tsv: string): string[][] {
  return tsv
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .filter((line, idx, arr) => !(idx === arr.length - 1 && line === ''))
    .map((line) => line.split('\t'));
}
