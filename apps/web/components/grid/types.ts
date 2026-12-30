import type { FieldDto, PresenceCursorPayload, RecordDto } from '@nc/shared';

export interface GridColumn {
  field: FieldDto;
  width: number;
  frozen: boolean;
  show: boolean;
  aggregation: string;
}

export type GridRenderRow =
  | {
      kind: 'group';
      groupKey: string;
      level: number;
      fieldId?: string;
      fieldTitle: string;
      value: any;
      count: number;
      collapsed: boolean;
    }
  | {
      kind: 'group-add';
      groupKey: string;
      level: number;
      fieldId?: string;
      fieldTitle: string;
      value: any;
    }
  | {
      kind: 'group-spacer';
      groupKey: string;
    }
  | {
      kind: 'table-add';
    }
  | {
      kind: 'record';
      recordIndex: number;
      record: RecordDto;
    };

export interface GridCellCoord {
  row: number; // index into flattened GridRenderRow[]
  col: number; // index into visible GridColumn[]
}

export interface GridSelectionRange {
  start: GridCellCoord;
  end: GridCellCoord;
}

export interface GridThemeColors {
  canvasBg: string;
  rowBg: string;
  headerBg: string;
  footerBg: string;
  gridLine: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  primary: string;
  selectionBg: string;
  groupBg: string;
  hoverBg: string;
}

export interface GridHitResult {
  region:
    | 'header-select-all'
    | 'header'
    | 'header-chevron'
    | 'resize'
    | 'add-col'
    | 'gutter-drag'
    | 'gutter-check'
    | 'gutter-expand'
    | 'group-header'
    | 'group-add'
    | 'table-add'
    | 'fill-handle'
    | 'cell'
    | 'footer'
    | 'empty';
  rowIdx: number;
  colIdx: number;
  x: number;
  y: number;
}

export interface GridUndoEntry {
  rowId: string | number;
  fieldTitle: string;
  oldValue: any;
  newValue: any;
}

export interface GridRenderState {
  width: number;
  height: number;
  scrollX: number;
  scrollY: number;
  rowHeight: number;
  headerHeight: number;
  footerHeight: number;
  gutterWidth: number;
  columns: GridColumn[];
  rows: GridRenderRow[];
  selectedRowIds: Set<string>;
  hoverRowIdx: number;
  hoverColIdx?: number;
  hoverFooterColIdx?: number;
  hoverLink?: { row: number; col: number; href: string } | null;
  selectedColIdx?: number | null;
  selectedColIndices?: Set<number>;
  activeCell: GridCellCoord | null;
  selectionRange: GridSelectionRange | null;
  extraSelectionRanges?: GridSelectionRange[];
  selectionStatusText?: string;
  rowColors: Record<string, string>;
  cellColors: Record<string, Record<string, string>>;
  findMatchCellSet?: Set<string>;
  activeFindMatch?: { recordId: string; fieldId: string } | null;
  aggregations: Record<string, { type: string; value: number | string | null }>;
  presenceCursors: PresenceCursorPayload[];
  totalRecords: number;
  recordsLabel?: string;
  summaryPlaceholder?: string;
  aggLabels?: Record<string, string>;
  wrapHeaders?: boolean;
  fillPreviewEndRow?: number | null;
  colDragDropIdx?: number | null;
  rowDragDropY?: number | null;
  theme: GridThemeColors;
}
