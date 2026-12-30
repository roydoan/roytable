import { ADD_COL_WIDTH, computeColumnLayout, computeRowLayout, findRowIndexAtY } from './GridRenderer';
import type { GridHitResult, GridRenderState } from './types';

export function hitTestGrid(
  x: number,
  y: number,
  state: GridRenderState,
): GridHitResult {
  const {
    height,
    scrollX,
    scrollY,
    rowHeight,
    headerHeight,
    footerHeight,
    gutterWidth,
    columns,
    rows,
    activeCell,
  } = state;

  const { frozenCols, scrollCols, frozenWidth, addColLeft } = computeColumnLayout(
    columns,
    gutterWidth,
  );

  // Find column index at x
  const findColAt = (): { colIdx: number; isResize: boolean; isChevron: boolean; isAdd: boolean } => {
    if (x < gutterWidth) return { colIdx: -1, isResize: false, isChevron: false, isAdd: false };

    if (x < frozenWidth) {
      for (const fc of frozenCols) {
        if (x >= fc.left && x < fc.left + fc.col.width) {
          const isResize = x >= fc.left + fc.col.width - 6;
          return {
            colIdx: fc.idx,
            isResize,
            isChevron: !isResize && x >= fc.left + fc.col.width - 24,
            isAdd: false,
          };
        }
      }
    }

    const virtualX = x + scrollX;
    for (const sc of scrollCols) {
      if (virtualX >= sc.left && virtualX < sc.left + sc.col.width) {
        const isResize = virtualX >= sc.left + sc.col.width - 6;
        return {
          colIdx: sc.idx,
          isResize,
          isChevron: !isResize && virtualX >= sc.left + sc.col.width - 24,
          isAdd: false,
        };
      }
    }

    if (virtualX >= addColLeft && virtualX <= addColLeft + ADD_COL_WIDTH) {
      return { colIdx: -1, isResize: false, isChevron: false, isAdd: true };
    }
    return { colIdx: -1, isResize: false, isChevron: false, isAdd: false };
  };

  const colHit = findColAt();

  // Footer (with interactive per-column summary hit detection)
  if (y >= height - footerHeight) {
    return { region: 'footer', rowIdx: -1, colIdx: colHit.colIdx, x, y };
  }

  // Header
  if (y < headerHeight) {
    if (x < gutterWidth) return { region: 'header-select-all', rowIdx: -1, colIdx: -1, x, y };
    if (colHit.isAdd) return { region: 'add-col', rowIdx: -1, colIdx: -1, x, y };
    if (colHit.colIdx !== -1 && colHit.isResize) {
      return { region: 'resize', rowIdx: -1, colIdx: colHit.colIdx, x, y };
    }
    if (colHit.colIdx !== -1 && colHit.isChevron) {
      return { region: 'header-chevron', rowIdx: -1, colIdx: colHit.colIdx, x, y };
    }
    if (colHit.colIdx !== -1) {
      return { region: 'header', rowIdx: -1, colIdx: colHit.colIdx, x, y };
    }
    return { region: 'empty', rowIdx: -1, colIdx: -1, x, y };
  }

  // Body row (variable-height aware: group 44px, group-add 32px, group-spacer 12px, record rowHeight)
  const { tops: rowTops, heights: rowHeights } = computeRowLayout(rows, rowHeight);
  const rowIdx = findRowIndexAtY(rowTops, rowHeights, y - headerHeight + scrollY);
  if (rowIdx < 0 || rowIdx >= rows.length) {
    return { region: 'empty', rowIdx: -1, colIdx: -1, x, y };
  }

  const item = rows[rowIdx];
  if (item.kind === 'group') {
    return { region: 'group-header', rowIdx, colIdx: -1, x, y };
  }
  if (item.kind === 'group-add') {
    return { region: 'group-add', rowIdx, colIdx: -1, x, y };
  }
  if (item.kind === 'table-add') {
    const tableRightX = addColLeft - scrollX;
    if (x <= tableRightX) {
      return { region: 'table-add', rowIdx, colIdx: -1, x, y };
    }
    return { region: 'empty', rowIdx: -1, colIdx: -1, x, y };
  }
  if (item.kind === 'group-spacer') {
    return { region: 'empty', rowIdx: -1, colIdx: -1, x, y };
  }

  // Row gutter drag / check / expand
  if (x < gutterWidth) {
    if (x < 22) {
      return { region: 'gutter-drag', rowIdx, colIdx: -1, x, y };
    }
    if (x >= gutterWidth - 28) {
      return { region: 'gutter-expand', rowIdx, colIdx: -1, x, y };
    }
    return { region: 'gutter-check', rowIdx, colIdx: -1, x, y };
  }

  if (colHit.colIdx === -1) {
    return { region: 'empty', rowIdx, colIdx: -1, x, y };
  }

  // Check active cell bottom-right drag-to-fill handle
  if (activeCell && activeCell.row === rowIdx && activeCell.col === colHit.colIdx) {
    const colInfo =
      frozenCols.find((c) => c.idx === colHit.colIdx) ||
      scrollCols.find((c) => c.idx === colHit.colIdx);
    if (colInfo) {
      const cx = colInfo.col.frozen ? colInfo.left : colInfo.left - scrollX;
      const ry = headerHeight + rowTops[rowIdx] - scrollY;
      const rh = rowHeights[rowIdx];
      if (x >= cx + colInfo.col.width - 10 && y >= ry + rh - 10) {
        return { region: 'fill-handle', rowIdx, colIdx: colHit.colIdx, x, y };
      }
    }
  }

  return { region: 'cell', rowIdx, colIdx: colHit.colIdx, x, y };
}

export function getCellScreenRect(
  rowIdx: number,
  colIdx: number,
  state: GridRenderState,
): { x: number; y: number; width: number; height: number } | null {
  const { frozenCols, scrollCols } = computeColumnLayout(state.columns, state.gutterWidth);
  const found =
    frozenCols.find((c) => c.idx === colIdx) || scrollCols.find((c) => c.idx === colIdx);
  if (!found) return null;

  const { tops: rowTops, heights: rowHeights } = computeRowLayout(state.rows, state.rowHeight);
  const x = found.col.frozen ? found.left : found.left - state.scrollX;
  const y = state.headerHeight + (rowTops[rowIdx] ?? rowIdx * state.rowHeight) - state.scrollY;
  return { x, y, width: found.col.width, height: rowHeights[rowIdx] ?? state.rowHeight };
}
