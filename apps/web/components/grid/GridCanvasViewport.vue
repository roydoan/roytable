<template>
  <div
    ref="containerRef"
    class="nc-grid-wrapper relative flex-1 min-h-0 overflow-hidden select-none outline-none"
    tabindex="0"
    :data-selected-cells="selectedCellCount"
    :data-selected-rows="selectedRowIds.size"
    :data-selected-cols="selectedColIndices.size"
    :data-selection-status="selectionStatusText"
    @keydown="onKeydown"
    @paste="onPaste"
    @wheel.prevent="onWheel"
  >
    <!-- Pure HTML5 <canvas> Grid (ZERO <table> DOM nodes!) -->
    <canvas
      ref="canvasRef"
      class="nc-grid-canvas sticky top-0 left-0 block w-full h-full"
      :style="{ cursor: canvasCursor }"
      :title="canvasTooltip"
      @mousedown="onMouseDown"
      @mousemove="onMouseMove"
      @mouseup="onMouseUp"
      @dblclick="onDoubleClick"
      @contextmenu.prevent="onContextMenu"
      @mouseleave="
        hoverRowIdx = -1;
        hoverColIdx = -1;
        hoverFooterColIdx = -1;
        canvasTooltip = '';
        headerTooltipPos = null;
        scheduleDraw();
      "
    />

    <!-- Floating Column Header Field Description Tooltip (P2-2) -->
    <div
      v-if="canvasTooltip && headerTooltipPos"
      class="nc-header-desc-tooltip pointer-events-none absolute z-30 max-w-[280px] px-2.5 py-1.5 rounded-[6px] text-[12px] leading-snug shadow-lg"
      :style="{
        left: `${headerTooltipPos.x}px`,
        top: `${headerTooltipPos.y}px`,
        backgroundColor: '#1D1F25',
        color: '#FFFFFF',
      }"
    >
      {{ canvasTooltip }}
    </div>

    <!-- Airtable-Style Inline Locked Field Cell Popover -->
    <div
      v-if="lockedCellNotice"
      class="nc-locked-cell-popover absolute z-40 max-w-[310px] px-3 py-2 rounded-[6px] border shadow-lg flex items-start gap-2 text-[12px]"
      :style="{
        left: `${lockedCellNotice.x}px`,
        top: `${lockedCellNotice.y}px`,
        backgroundColor: 'var(--nc-bg-elevated)',
        borderColor: 'var(--nc-border-default)',
        color: 'var(--nc-text-primary)',
      }"
      data-testid="grid-locked-cell-popover"
      @mousedown.stop
    >
      <span
        class="w-5 h-5 rounded-full shrink-0 flex items-center justify-center text-[11px] mt-0.5"
        style="background: #fef2f2; color: #b91c1c"
      >
        🔒
      </span>
      <div class="space-y-1 min-w-0">
        <div class="leading-snug">{{ $t('fieldLock.cellPopoverMessage') }}</div>
        <div class="flex items-center gap-3">
          <button
            type="button"
            class="border-0 bg-transparent p-0 text-[11.5px] font-medium hover:underline cursor-pointer"
            style="color: #166ee1"
            data-testid="grid-locked-cell-unlock-btn"
            @click="
              $emit('unlock-field', lockedCellNotice.field);
              lockedCellNotice = null;
            "
          >
            {{ $t('fieldLock.unlockNow') }}
          </button>
          <button
            type="button"
            class="border-0 bg-transparent p-0 text-[11.5px] opacity-60 hover:opacity-100 cursor-pointer"
            @click="lockedCellNotice = null"
          >
            {{ $t('common.close') }}
          </button>
        </div>
      </div>
    </div>

    <!-- Multi-row Selection Counter & Quick Action Bar in Grid Footer (P0-5, P2-5, Fix 3 opaque surface) -->
    <div
      v-if="selectedRowIds.size > 0"
      class="nc-selection-footer-bar absolute left-2 bottom-[4px] h-[28px] z-30 flex items-center gap-1.5 px-2.5 rounded-[6px] border border-[var(--nc-border)] shadow-sm text-[12px]"
      :style="{ backgroundColor: 'var(--nc-bg-elevated)' }"
      @mousedown.stop
    >
      <span class="font-semibold text-[var(--at-blue)]">
        {{
          selectedRowIds.size === 1
            ? $t('grid.selectedCountOne')
            : $t('grid.selectedCount', { count: selectedRowIds.size })
        }}
      </span>
      <span class="h-3.5 w-[1px] bg-[var(--nc-border)]" />
      <button
        type="button"
        class="nc-bulk-edit-btn px-1.5 py-0.5 rounded border-0 bg-transparent text-[12px] font-medium text-[var(--nc-text-primary)] hover:bg-[var(--nc-bg-hover)] transition-colors cursor-pointer"
        @click="$emit('bulk-edit-rows', Array.from(selectedRowIds))"
      >
        {{ $t('p2.bulk.bulkEdit') }}
      </button>
      <button
        type="button"
        class="nc-export-selected-btn px-1.5 py-0.5 rounded border-0 bg-transparent text-[12px] font-medium text-[var(--nc-text-primary)] hover:bg-[var(--nc-bg-hover)] transition-colors cursor-pointer"
        @click="$emit('export-selected-rows', Array.from(selectedRowIds), 'csv')"
      >
        {{ $t('p2.bulk.exportSelected') }}
      </button>
      <button
        type="button"
        class="px-1.5 py-0.5 rounded border-0 bg-transparent text-[12px] font-medium text-[var(--nc-text-secondary)] hover:text-[var(--nc-text-primary)] hover:bg-[var(--nc-bg-hover)] transition-colors cursor-pointer"
        @click="clearSelection"
      >
        {{ $t('grid.clearSelection') }}
      </button>
      <button
        type="button"
        class="px-1.5 py-0.5 rounded border-0 bg-transparent text-[12px] font-medium text-[var(--at-red)] hover:bg-[rgba(220,4,59,0.08)] transition-colors cursor-pointer"
        @click="$emit('delete-selected-rows', Array.from(selectedRowIds))"
      >
        {{ $t('grid.deleteSelected') }}
      </button>
    </div>

    <!-- Floating Cell Editor Overlay (rendered only while actively editing a cell) -->
    <GridEditorOverlay
      :visible="editingCell !== null"
      :base-id="baseId"
      :field="editingField"
      :value="editingValue"
      :initial-text="editingInitialText"
      :rect="editingRect"
      :viewport-width="viewportW"
      :viewport-height="viewportH"
      @commit="onEditorCommit"
      @live-change="onEditorLiveChange"
      @cancel="
        editingCell = null;
        editingInitialText = null;
      "
      @open-expanded="openActiveExpanded"
    />

    <!-- Custom Horizontal Scrollbar Track (Fix 3: True grab-and-drag thumb, 12px hit area) -->
    <div
      v-if="maxScrollX > 0"
      ref="hTrackRef"
      class="custom-scrollbar-track horizontal absolute left-0 right-3 bottom-[36px] h-[12px] py-[2px] z-20 cursor-pointer"
      :data-scroll-x="Math.round(scrollX)"
      @mousedown="onHScrollTrackClick"
    >
      <div
        class="nc-hscroll-thumb h-full rounded-full transition-colors"
        :class="draggingHScroll ? 'cursor-grabbing' : 'cursor-grab hover:opacity-90'"
        :style="{
          width: `${hThumbWidth}px`,
          transform: `translateX(${hThumbLeft}px)`,
          backgroundColor: draggingHScroll ? 'rgba(22, 110, 225, 0.72)' : 'rgba(148, 163, 184, 0.58)',
        }"
        @pointerdown.stop.prevent="startHThumbDrag"
        @mousedown.stop.prevent="startHThumbDrag"
      />
    </div>

    <!-- Custom Vertical Scrollbar Track (Fix 3: True grab-and-drag thumb, 12px hit area) -->
    <div
      v-if="maxScrollY > 0"
      ref="vTrackRef"
      class="custom-scrollbar-track vertical absolute top-[36px] right-[1px] bottom-[36px] w-[12px] px-[2px] z-20 cursor-pointer"
      :data-scroll-y="Math.round(scrollY)"
      @mousedown="onVScrollTrackClick"
    >
      <div
        class="nc-vscroll-thumb w-full rounded-full transition-colors"
        :class="draggingVScroll ? 'cursor-grabbing' : 'cursor-grab hover:opacity-90'"
        :style="{
          height: `${vThumbHeight}px`,
          transform: `translateY(${vThumbTop}px)`,
          backgroundColor: draggingVScroll ? 'rgba(22, 110, 225, 0.72)' : 'rgba(148, 163, 184, 0.58)',
        }"
        @pointerdown.stop.prevent="startVThumbDrag"
        @mousedown.stop.prevent="startVThumbDrag"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { UITypes, type FieldDto, type PresenceCursorPayload, type RecordDto } from '@nc/shared';
import { message } from 'ant-design-vue';
import { extractClipboardImages, uploadAttachmentFile } from '~/utils/attachmentUpload';
import { getCellScreenRect, hitTestGrid } from './GridHitTester';
import {
  GridUndoStack,
  parseTsvMatrix,
  serializeSelectionToTsv,
} from './GridInteractionController';
import {
  ADD_COL_WIDTH,
  computeColumnLayout,
  computeRowLayout,
  findLinkHitAt,
  getGridThemeColors,
  renderGridCanvas,
  setGridThumbnailRepaintHook,
} from './GridRenderer';
import { openSafeExternalLink } from '~/utils/linkify';
import type {
  GridCellCoord,
  GridColumn,
  GridRenderRow,
  GridRenderState,
  GridSelectionRange,
  GridUndoEntry,
} from './types';

const props = withDefaults(
  defineProps<{
    baseId?: string;
    fields: FieldDto[];
    records: RecordDto[];
    viewFields?: any[];
    rowHeightMode?: 'short' | 'medium' | 'tall' | 'extra';
    wrapHeaders?: boolean;
    rowColors?: Record<string, string>;
    cellColors?: Record<string, Record<string, string>>;
    aggregations?: Record<string, { type: string; value: number | string | null }>;
    groups?: any[] | null;
    presenceCursors?: PresenceCursorPayload[];
    totalRecords?: number;
    readOnly?: boolean;
  }>(),
  {
    viewFields: () => [],
    rowHeightMode: 'short',
    wrapHeaders: false,
    rowColors: () => ({}),
    cellColors: () => ({}),
    aggregations: () => ({}),
    groups: null,
    presenceCursors: () => [],
    totalRecords: 0,
    readOnly: false,
  },
);

const emit = defineEmits<{
  (e: 'cell-change', rowId: string | number, fieldTitle: string, value: any): void;
  (e: 'expand-record', record: RecordDto): void;
  (e: 'add-field', anchor?: { x: number; y: number; width: number; height: number }): void;
  (e: 'column-resize', fieldId: string, width: number): void;
  (e: 'column-reorder', payload: { fieldId: string; fromIdx: number; toIdx: number; orderIds: string[] }): void;
  (e: 'cursor-move', rowId: string | number, fieldId: string): void;
  (
    e: 'column-context-menu',
    payload: { field: FieldDto; colIdx: number; x: number; y: number; anchorRect?: { x: number; y: number; width: number; height: number } },
  ): void;
  (
    e: 'cell-context-menu',
    payload: { record: RecordDto; field: FieldDto | null; rowIdx: number; colIdx: number; selectedRowIds: string[]; x: number; y: number },
  ): void;
  (
    e: 'group-context-menu',
    payload: { groupKey: string; fieldTitle: string; value: any; collapsed: boolean; x: number; y: number },
  ): void;
  (e: 'button-click', payload: { record: RecordDto; field: FieldDto }): void;
  (
    e: 'footer-summary-click',
    payload: { field: FieldDto; colIdx: number; aggregation: string; x: number; y: number },
  ): void;
  (e: 'delete-selected-rows', rowIds: string[]): void;
  (e: 'bulk-edit-rows', rowIds: string[]): void;
  (e: 'export-selected-rows', rowIds: string[], format: 'csv' | 'json'): void;
  (e: 'group-add-record', payload: { fieldTitle: string; value: any }): void;
  (e: 'add-record'): void;
  (e: 'quick-add-row', payload: { colIdx: number; afterRowIdx: number; groupFieldTitle?: string; groupValue?: any }): void;
  (e: 'unlock-field', field: FieldDto): void;
}>();

const authStore = useAuthStore();
const uiStore = useUiStore();
const historyStore = useHistoryStore();
const api = useApi();
const { t, locale } = useI18n();
const containerRef = ref<HTMLElement | null>(null);
const canvasRef = ref<HTMLCanvasElement | null>(null);
const hTrackRef = ref<HTMLElement | null>(null);
const vTrackRef = ref<HTMLElement | null>(null);
const draggingHScroll = ref(false);
const draggingVScroll = ref(false);

const viewportW = ref(960);
const viewportH = ref(600);
const scrollX = ref(0);
const scrollY = ref(0);
const hoverRowIdx = ref(-1);
const hoverColIdx = ref(-1);
const hoverFooterColIdx = ref(-1);
const hoverLink = ref<{ row: number; col: number; href: string } | null>(null);
const canvasTooltip = ref('');
const headerTooltipPos = ref<{ x: number; y: number } | null>(null);
const selectedColIdx = ref<number | null>(null);
const selectedColIndices = ref<Set<number>>(new Set());
const colAnchorIdx = ref<number | null>(null);
const rowAnchorIdx = ref<number | null>(null);
const canvasCursor = ref('default');

const activeCell = ref<GridCellCoord | null>(null);
const selectionRange = ref<GridSelectionRange | null>(null);
const extraSelectionRanges = ref<GridSelectionRange[]>([]);
const selectedRowIds = ref<Set<string>>(new Set());
const collapsedGroups = ref<Record<string, boolean>>({});
const localWidths = ref<Record<string, number>>({});

const editingCell = ref<GridCellCoord | null>(null);
const editingInitialText = ref<string | null>(null);
const fillPreviewEndRow = ref<number | null>(null);
const colDragDropIdx = ref<number | null>(null);
const rowDragDropY = ref<number | null>(null);
const undoStack = new GridUndoStack();

// Drag states
let isSelectingRange = false;
let isFillDragging = false;
let resizingColIdx = -1;
let resizeStartX = 0;
let resizeInitialWidth = 180;
let draggingColIdx = -1;
let draggingColStartX = 0;
let draggingColMoved = false;
let draggingRowIdx = -1;
let rafId: number | null = null;

const headerHeight = computed(() => (props.wrapHeaders ? 52 : 36));
const footerHeight = 36;
const gutterWidth = 84;

const rowHeight = computed(() => {
  switch (props.rowHeightMode) {
    case 'medium': return 56;
    case 'tall': return 88;
    case 'extra': return 128;
    default: return 36;
  }
});

const visibleColumns = computed<GridColumn[]>(() => {
  const vfMap = new Map((props.viewFields || []).map((vf: any) => [vf.field_id, vf]));
  return props.fields
    .map((field, idx) => {
      const vf = vfMap.get(field.id);
      return {
        field,
        show: vf ? vf.show !== false : true,
        width: localWidths.value[field.id] ?? vf?.width ?? 190,
        frozen: vf ? Boolean(vf.is_frozen) : idx === 0,
        aggregation: vf?.aggregation || 'none',
        order: vf?.order_index ?? field.order_index ?? idx,
      };
    })
    .filter((c) => c.show)
    .sort((a, b) => a.order - b.order);
});

// Flatten either 1-5 level group tree (with 12px separators & per-group "+" add rows) OR flat records array
const renderRows = computed<GridRenderRow[]>(() => {
  if (props.groups && props.groups.length > 0) {
    const out: GridRenderRow[] = [];
    let recCounter = 0;
    const walk = (nodes: any[], pathPrefix = '') => {
      nodes.forEach((node, idx) => {
        const gKey = `${pathPrefix}/${node.fieldId}:${node.key}`;
        if ((node.level || 0) === 0 && idx > 0) {
          out.push({ kind: 'group-spacer', groupKey: gKey });
        }
        const collapsed = Boolean(collapsedGroups.value[gKey]);
        out.push({
          kind: 'group',
          groupKey: gKey,
          level: node.level || 0,
          fieldId: node.fieldId,
          fieldTitle: node.fieldTitle,
          value: node.value,
          count: node.count || 0,
          collapsed,
        });
        if (!collapsed) {
          if (Array.isArray(node.children) && node.children.length > 0) {
            walk(node.children, gKey);
          } else if (Array.isArray(node.records)) {
            for (const rec of node.records) {
              out.push({ kind: 'record', recordIndex: recCounter++, record: rec });
            }
            out.push({
              kind: 'group-add',
              groupKey: gKey,
              level: node.level || 0,
              fieldId: node.fieldId,
              fieldTitle: node.fieldTitle,
              value: node.value,
            });
          }
        }
      });
    };
    walk(props.groups);
    return out;
  }

  const flatRows: GridRenderRow[] = props.records.map((rec, idx) => ({
    kind: 'record' as const,
    recordIndex: idx,
    record: rec,
  }));
  if (!props.readOnly) {
    flatRows.push({ kind: 'table-add' });
  }
  return flatRows;
});

const layoutMetrics = computed(() => computeColumnLayout(visibleColumns.value, gutterWidth));
const rowLayout = computed(() => computeRowLayout(renderRows.value, rowHeight.value));
const bodyHeight = computed(() => Math.max(1, viewportH.value - headerHeight.value - footerHeight));
const maxScrollX = computed(() =>
  Math.max(0, layoutMetrics.value.totalContentWidth - viewportW.value),
);
const maxScrollY = computed(() =>
  Math.max(0, rowLayout.value.totalHeight - bodyHeight.value + 48),
);

const hThumbWidth = computed(() =>
  Math.max(36, (viewportW.value / Math.max(1, layoutMetrics.value.totalContentWidth)) * viewportW.value),
);
const hThumbLeft = computed(() =>
  maxScrollX.value > 0
    ? (scrollX.value / maxScrollX.value) * (viewportW.value - hThumbWidth.value - 12)
    : 0,
);
const vThumbHeight = computed(() =>
  Math.max(
    36,
    (bodyHeight.value / Math.max(1, rowLayout.value.totalHeight)) * bodyHeight.value,
  ),
);
const vThumbTop = computed(() =>
  maxScrollY.value > 0
    ? (scrollY.value / maxScrollY.value) * (bodyHeight.value - vThumbHeight.value)
    : 0,
);

const selectedCellCount = computed(() => {
  const seen = new Set<string>();
  const all = [
    ...extraSelectionRanges.value,
    ...(selectionRange.value ? [selectionRange.value] : []),
  ];
  for (const rg of all) {
    const r0 = Math.min(rg.start.row, rg.end.row);
    const r1 = Math.max(rg.start.row, rg.end.row);
    const c0 = Math.min(rg.start.col, rg.end.col);
    const c1 = Math.max(rg.start.col, rg.end.col);
    for (let r = r0; r <= r1; r++) {
      if (renderRows.value[r]?.kind !== 'record') continue;
      for (let c = c0; c <= c1; c++) {
        seen.add(`${r}:${c}`);
      }
    }
  }
  return seen.size;
});

const selectionStatusText = computed(() => {
  if (selectedRowIds.value.size > 0) {
    return selectedRowIds.value.size === 1
      ? t('grid.selectedCountOne')
      : t('grid.selectedCount', { count: selectedRowIds.value.size });
  }
  if (selectedColIndices.value.size > 0) {
    return selectedColIndices.value.size === 1
      ? t('grid.columnSelectedOne')
      : t('grid.columnsSelected', { count: selectedColIndices.value.size });
  }
  if (selectedCellCount.value > 1) {
    return t('grid.cellsSelected', { count: selectedCellCount.value });
  }
  return '';
});

function buildState(): GridRenderState {
  return {
    width: viewportW.value,
    height: viewportH.value,
    scrollX: scrollX.value,
    scrollY: scrollY.value,
    rowHeight: rowHeight.value,
    headerHeight: headerHeight.value,
    footerHeight,
    wrapHeaders: Boolean(props.wrapHeaders),
    gutterWidth,
    columns: visibleColumns.value,
    rows: renderRows.value,
    selectedRowIds: selectedRowIds.value,
    hoverRowIdx: hoverRowIdx.value,
    hoverColIdx: hoverColIdx.value,
    hoverFooterColIdx: hoverFooterColIdx.value,
    hoverLink: hoverLink.value,
    selectedColIdx: selectedColIdx.value,
    selectedColIndices: selectedColIndices.value,
    activeCell: activeCell.value,
    selectionRange: selectionRange.value,
    extraSelectionRanges: extraSelectionRanges.value,
    selectionStatusText: selectionStatusText.value,
    rowColors: props.rowColors || {},
    cellColors: props.cellColors || {},
    findMatchCellSet: uiStore.findMatchCellSet,
    activeFindMatch: uiStore.activeFindMatch,
    aggregations: props.aggregations || {},
    presenceCursors: props.presenceCursors || [],
    totalRecords: props.totalRecords || props.records.length,
    recordsLabel:
      (props.totalRecords || props.records.length) === 1
        ? t('grid.recordSingular')
        : t('grid.recordsPlural'),
    summaryPlaceholder: t('grid.summary.placeholder'),
    aggLabels: {
      empty: t('grid.summary.empty'),
      filled: t('grid.summary.filled'),
      unique: t('grid.summary.unique'),
      percent_empty: t('grid.summary.percent_empty'),
      percent_filled: t('grid.summary.percent_filled'),
      checked: t('grid.summary.checked'),
      unchecked: t('grid.summary.unchecked'),
      percent_checked: t('grid.summary.percent_checked'),
      percent_unchecked: t('grid.summary.percent_unchecked'),
      sum: t('grid.summary.sum'),
      avg: t('grid.summary.avg'),
      median: t('grid.summary.median'),
      min: t('grid.summary.min'),
      max: t('grid.summary.max'),
      range: t('grid.summary.range'),
      earliest_date: t('grid.summary.earliest_date'),
      latest_date: t('grid.summary.latest_date'),
      date_range: t('grid.summary.date_range'),
    },
    fillPreviewEndRow: fillPreviewEndRow.value,
    colDragDropIdx: colDragDropIdx.value,
    rowDragDropY: rowDragDropY.value,
    theme: getGridThemeColors(authStore.resolvedDark),
  };
}

function drawNow() {
  rafId = null;
  const canvas = canvasRef.value;
  if (!canvas) return;
  const dpr = window.devicePixelRatio || 1;
  const w = Math.max(1, Math.floor(viewportW.value));
  const h = Math.max(1, Math.floor(viewportH.value));
  if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  renderGridCanvas(ctx, buildState());
}

function scheduleDraw() {
  if (rafId !== null) return;
  rafId = requestAnimationFrame(drawNow);
}

const editingField = computed(() => {
  if (!editingCell.value) return null;
  return visibleColumns.value[editingCell.value.col]?.field || null;
});

const editingValue = computed(() => {
  if (!editingCell.value || !editingField.value) return null;
  const item = renderRows.value[editingCell.value.row];
  if (!item || item.kind !== 'record') return null;
  return item.record[editingField.value.title];
});

const editingRect = computed(() => {
  if (!editingCell.value) return null;
  return getCellScreenRect(editingCell.value.row, editingCell.value.col, buildState());
});

function getLocalXY(e: MouseEvent) {
  const rect = canvasRef.value?.getBoundingClientRect();
  if (!rect) return { x: 0, y: 0 };
  return { x: e.clientX - rect.left, y: e.clientY - rect.top };
}

const lockedCellNotice = ref<{ field: FieldDto; x: number; y: number } | null>(null);
let lockedNoticeTimer: ReturnType<typeof setTimeout> | null = null;

function showLockedCellPopover(coord: GridCellCoord, field: FieldDto) {
  const rect = getCellScreenRect(coord.row, coord.col, buildState());
  const maxX = Math.max(12, viewportW.value - 320);
  const x = Math.min(maxX, Math.max(12, rect ? rect.x : 80));
  const y = Math.max(36, rect ? rect.y + rect.height + 4 : 80);
  lockedCellNotice.value = { field, x, y };
  if (lockedNoticeTimer) clearTimeout(lockedNoticeTimer);
  lockedNoticeTimer = setTimeout(() => {
    lockedCellNotice.value = null;
  }, 5000);
}

function isFieldWriteLocked(field?: FieldDto | null): boolean {
  return Boolean(!field || field.is_computed || field.is_system || field.options_json?.readOnlyLock?.locked === true);
}

function startEditing(coord: GridCellCoord, initialText: string | null = null) {
  if (props.readOnly) return;
  const item = renderRows.value[coord.row];
  const col = visibleColumns.value[coord.col];
  if (!item || item.kind !== 'record' || !col) return;
  if (col.field.options_json?.readOnlyLock?.locked === true) {
    showLockedCellPopover(coord, col.field);
    return;
  }
  lockedCellNotice.value = null;
  if (
    col.field.is_computed ||
    col.field.is_system ||
    col.field.uidt === UITypes.Button ||
    col.field.uidt === UITypes.AutoNumber ||
    col.field.uidt === UITypes.CreatedTime ||
    col.field.uidt === UITypes.LastModifiedTime ||
    col.field.uidt === UITypes.Lookup ||
    col.field.uidt === UITypes.Rollup ||
    col.field.uidt === UITypes.Count ||
    col.field.uidt === UITypes.Formula ||
    col.field.uidt === UITypes.CreatedBy ||
    col.field.uidt === UITypes.LastModifiedBy ||
    col.field.uidt === UITypes.UUID
  ) {
    return;
  }

  if (col.field.uidt === UITypes.Checkbox) {
    const oldVal = Boolean(item.record[col.field.title]);
    applyCellEdit(item.record, col.field.title, !oldVal);
    return;
  }
  editingInitialText.value = initialText;
  editingCell.value = coord;
}

function applyCellEdit(rec: RecordDto, fieldTitle: string, newVal: any, recordUndo = true) {
  if (props.readOnly) return;
  const oldVal = rec[fieldTitle];
  if (JSON.stringify(oldVal) === JSON.stringify(newVal)) return;
  if (recordUndo) {
    undoStack.push([{ rowId: rec.id, fieldTitle, oldValue: oldVal, newValue: newVal }]);
  }
  emit('cell-change', rec.id, fieldTitle, newVal);
}

function onEditorLiveChange(val: any) {
  const coord = editingCell.value;
  if (!coord) return;
  const item = renderRows.value[coord.row];
  const col = visibleColumns.value[coord.col];
  if (item?.kind === 'record' && col) {
    applyCellEdit(item.record, col.field.title, val);
  }
  scheduleDraw();
}

function findEnclosingGroupForRow(rowIdx: number): { fieldTitle: string; value: any } | null {
  for (let r = rowIdx; r >= 0; r--) {
    const it = renderRows.value[r];
    if (it?.kind === 'group') {
      return { fieldTitle: it.fieldTitle, value: it.value };
    }
  }
  return null;
}

function onEditorCommit(val: any, nextNav?: 'tab' | 'shift-tab' | 'shift-enter') {
  const coord = editingCell.value;
  editingCell.value = null;
  editingInitialText.value = null;
  if (!coord) return;
  const item = renderRows.value[coord.row];
  const col = visibleColumns.value[coord.col];
  if (item?.kind === 'record' && col) {
    applyCellEdit(item.record, col.field.title, val);
  }
  if (nextNav === 'shift-enter' && !props.readOnly) {
    const grp = findEnclosingGroupForRow(coord.row);
    emit('quick-add-row', {
      colIdx: coord.col,
      afterRowIdx: coord.row,
      ...(grp ? { groupFieldTitle: grp.fieldTitle, groupValue: grp.value } : {}),
    });
    containerRef.value?.focus();
    scheduleDraw();
    return;
  }
  if (nextNav === 'tab' && coord.col + 1 < visibleColumns.value.length) {
    activeCell.value = { row: coord.row, col: coord.col + 1 };
    selectionRange.value = { start: activeCell.value, end: activeCell.value };
  } else if (nextNav === 'shift-tab' && coord.col - 1 >= 0) {
    activeCell.value = { row: coord.row, col: coord.col - 1 };
    selectionRange.value = { start: activeCell.value, end: activeCell.value };
  }
  containerRef.value?.focus();
  scheduleDraw();
}

function onMouseDown(e: MouseEvent) {
  if (e.button === 2) return;
  containerRef.value?.focus();
  const { x, y } = getLocalXY(e);
  const hit = hitTestGrid(x, y, buildState());

  if (hit.region === 'footer' && hit.colIdx !== -1) {
    const col = visibleColumns.value[hit.colIdx];
    const colRect = getCellScreenRect(0, hit.colIdx, buildState());
    const canvasRect = canvasRef.value?.getBoundingClientRect();
    if (col && canvasRect) {
      const anchorX = colRect ? canvasRect.left + colRect.x : e.clientX;
      const anchorY = canvasRect.bottom - footerHeight;
      emit('footer-summary-click', {
        field: col.field,
        colIdx: hit.colIdx,
        aggregation: col.aggregation || 'none',
        x: anchorX,
        y: anchorY,
      });
    }
    return;
  }

  if (hit.region === 'add-col') {
    if (props.readOnly) return;
    const rect = canvasRef.value?.getBoundingClientRect();
    const addColX = layoutMetrics.value.addColLeft - scrollX.value;
    const anchor = rect
      ? { x: rect.left + addColX, y: rect.top, width: ADD_COL_WIDTH, height: headerHeight.value }
      : undefined;
    emit('add-field', anchor);
    return;
  }

  if (hit.region === 'resize' && hit.colIdx !== -1) {
    resizingColIdx = hit.colIdx;
    resizeStartX = e.clientX;
    resizeInitialWidth = visibleColumns.value[hit.colIdx].width;
    return;
  }

  if (hit.region === 'header-chevron' && hit.colIdx !== -1) {
    selectedColIdx.value = hit.colIdx;
    const col = visibleColumns.value[hit.colIdx];
    const colRect = getCellScreenRect(0, hit.colIdx, buildState());
    const canvasRect = canvasRef.value?.getBoundingClientRect();
    if (col && canvasRect) {
      const anchorRect = colRect
        ? { x: canvasRect.left + colRect.x, y: canvasRect.top, width: colRect.width, height: headerHeight.value }
        : undefined;
      emit('column-context-menu', {
        field: col.field,
        colIdx: hit.colIdx,
        x: anchorRect ? anchorRect.x : e.clientX,
        y: canvasRect.top + headerHeight.value + 2,
        anchorRect,
      });
    }
    scheduleDraw();
    return;
  }

  if (hit.region === 'header-select-all') {
    editingCell.value = null;
    const allRecIds = renderRows.value
      .filter((r): r is Extract<GridRenderRow, { kind: 'record' }> => r.kind === 'record')
      .map((r) => String(r.record.id));
    if (allRecIds.length > 0 && selectedRowIds.value.size >= allRecIds.length) {
      selectedRowIds.value = new Set();
    } else {
      selectedRowIds.value = new Set(allRecIds);
    }
    rowAnchorIdx.value = null;
    scheduleDraw();
    return;
  }

  if (hit.region === 'header' && hit.colIdx !== -1) {
    editingCell.value = null;
    const col = visibleColumns.value[hit.colIdx];
    const isMod = e.ctrlKey || e.metaKey;
    const nextCols = new Set(selectedColIndices.value);
    if (e.shiftKey && colAnchorIdx.value !== null) {
      const c0 = Math.min(colAnchorIdx.value, hit.colIdx);
      const c1 = Math.max(colAnchorIdx.value, hit.colIdx);
      nextCols.clear();
      for (let c = c0; c <= c1; c++) nextCols.add(c);
    } else if (isMod) {
      if (nextCols.has(hit.colIdx)) nextCols.delete(hit.colIdx);
      else nextCols.add(hit.colIdx);
      colAnchorIdx.value = hit.colIdx;
    } else {
      nextCols.clear();
      nextCols.add(hit.colIdx);
      colAnchorIdx.value = hit.colIdx;
    }
    selectedColIndices.value = nextCols;
    selectedColIdx.value = nextCols.size > 0 ? hit.colIdx : null;
    extraSelectionRanges.value = [];
    // Begin non-primary column reorder drag tracking (single unmodified click)
    if (!e.shiftKey && !isMod && col && !col.frozen && hit.colIdx > 0) {
      draggingColIdx = hit.colIdx;
      draggingColStartX = e.clientX;
      draggingColMoved = false;
    }
    scheduleDraw();
    return;
  }

  selectedColIdx.value = null;
  selectedColIndices.value = new Set();
  colAnchorIdx.value = null;

  if (hit.region === 'gutter-drag' && hit.rowIdx !== -1) {
    const item = renderRows.value[hit.rowIdx];
    if (item?.kind === 'record') {
      if (e.shiftKey || e.ctrlKey || e.metaKey) {
        toggleRowSelectionAt(hit.rowIdx, e.shiftKey, e.ctrlKey || e.metaKey);
        scheduleDraw();
        return;
      }
      draggingRowIdx = hit.rowIdx;
      rowDragDropY.value = y;
      canvasCursor.value = 'grabbing';
      scheduleDraw();
    }
    return;
  }

  if (hit.region === 'group-add') {
    const item = renderRows.value[hit.rowIdx];
    if (item?.kind === 'group-add') {
      emit('group-add-record', { fieldTitle: item.fieldTitle, value: item.value });
    }
    return;
  }

  if (hit.region === 'table-add') {
    if (!props.readOnly) emit('add-record');
    return;
  }

  if (hit.region === 'group-header') {
    const item = renderRows.value[hit.rowIdx];
    if (item?.kind === 'group') {
      collapsedGroups.value = {
        ...collapsedGroups.value,
        [item.groupKey]: !item.collapsed,
      };
      scheduleDraw();
    }
    return;
  }

  if (hit.region === 'gutter-check') {
    toggleRowSelectionAt(hit.rowIdx, e.shiftKey, e.ctrlKey || e.metaKey);
    scheduleDraw();
    return;
  }

  if (hit.region === 'gutter-expand') {
    const item = renderRows.value[hit.rowIdx];
    if (item?.kind === 'record') {
      emit('expand-record', item.record);
    }
    return;
  }

  if (hit.region === 'fill-handle') {
    isFillDragging = true;
    return;
  }

  if (hit.region === 'cell') {
    const linkHit = findLinkHitAt(x, y);
    const isMod = e.ctrlKey || e.metaKey;
    const wasSameCell =
      !e.shiftKey &&
      !isMod &&
      activeCell.value?.row === hit.rowIdx &&
      activeCell.value?.col === hit.colIdx;
    editingCell.value = null;
    const coord = { row: hit.rowIdx, col: hit.colIdx };
    if (e.shiftKey && activeCell.value) {
      selectionRange.value = { start: activeCell.value, end: coord };
      extraSelectionRanges.value = [];
    } else if (isMod) {
      if (selectionRange.value) {
        const existingIdx = extraSelectionRanges.value.findIndex(
          (rg) =>
            rg.start.row === coord.row &&
            rg.end.row === coord.row &&
            rg.start.col === coord.col &&
            rg.end.col === coord.col,
        );
        if (existingIdx >= 0) {
          extraSelectionRanges.value = extraSelectionRanges.value.filter((_, i) => i !== existingIdx);
        } else {
          extraSelectionRanges.value = [...extraSelectionRanges.value, selectionRange.value];
        }
      }
      activeCell.value = coord;
      selectionRange.value = { start: coord, end: coord };
    } else {
      activeCell.value = coord;
      selectionRange.value = { start: coord, end: coord };
      extraSelectionRanges.value = [];
    }
    isSelectingRange = !linkHit && !e.shiftKey;

    const item = renderRows.value[hit.rowIdx];
    const col = visibleColumns.value[hit.colIdx];
    if (linkHit && !e.shiftKey) {
      if (item?.kind === 'record' && col) {
        emit('cursor-move', item.record.id, col.field.id);
      }
      openSafeExternalLink(linkHit.href);
      scheduleDraw();
      return;
    }
    if (item?.kind === 'record' && col) {
      emit('cursor-move', item.record.id, col.field.id);
      if (col.field.uidt === UITypes.Checkbox) {
        applyCellEdit(item.record, col.field.title, !item.record[col.field.title]);
      } else if (col.field.uidt === UITypes.Button) {
        emit('button-click', { record: item.record, field: col.field });
      } else if (col.field.uidt === UITypes.Rating) {
        const cellRect = getCellScreenRect(hit.rowIdx, hit.colIdx, buildState());
        if (cellRect) {
          const maxStars = Math.max(1, Math.min(10, Number(col.field.options_json?.max || 5)));
          const step = 17;
          const totalW = maxStars * step - 3;
          const startX = cellRect.x + Math.max(10, Math.round((cellRect.width - totalW) / 2));
          const starIdx = Math.floor((x - startX) / step) + 1;
          if (starIdx >= 1 && starIdx <= maxStars) {
            const currentVal = Number(item.record[col.field.title] || 0);
            applyCellEdit(item.record, col.field.title, currentVal === starIdx ? 0 : starIdx);
          }
        }
      } else if (
        col.field.uidt === UITypes.SingleSelect ||
        col.field.uidt === UITypes.MultiSelect ||
        col.field.uidt === UITypes.User
      ) {
        const cellRect = getCellScreenRect(hit.rowIdx, hit.colIdx, buildState());
        const clickedChevron = cellRect ? x >= cellRect.x + cellRect.width - 26 : false;
        if (wasSameCell || clickedChevron) {
          startEditing(coord);
        }
      }
    }
    scheduleDraw();
  }
}

function onContextMenu(e: MouseEvent) {
  containerRef.value?.focus();
  editingCell.value = null;
  const { x, y } = getLocalXY(e);
  const hit = hitTestGrid(x, y, buildState());

  if ((hit.region === 'header' || hit.region === 'header-chevron') && hit.colIdx !== -1) {
    selectedColIdx.value = hit.colIdx;
    const col = visibleColumns.value[hit.colIdx];
    const colRect = getCellScreenRect(0, hit.colIdx, buildState());
    const canvasRect = canvasRef.value?.getBoundingClientRect();
    if (col) {
      const anchorRect =
        colRect && canvasRect
          ? { x: canvasRect.left + colRect.x, y: canvasRect.top, width: colRect.width, height: headerHeight.value }
          : undefined;
      emit('column-context-menu', {
        field: col.field,
        colIdx: hit.colIdx,
        x: e.clientX,
        y: e.clientY,
        anchorRect,
      });
    }
    scheduleDraw();
    return;
  }

  if (hit.region === 'group-header' && hit.rowIdx !== -1) {
    const item = renderRows.value[hit.rowIdx];
    if (item?.kind === 'group') {
      emit('group-context-menu', {
        groupKey: item.groupKey,
        fieldTitle: item.fieldTitle,
        value: item.value,
        collapsed: item.collapsed,
        x: e.clientX,
        y: e.clientY,
      });
    }
    return;
  }

  if (
    (hit.region === 'cell' || hit.region === 'gutter-check' || hit.region === 'gutter-expand') &&
    hit.rowIdx !== -1
  ) {
    const item = renderRows.value[hit.rowIdx];
    if (item?.kind === 'record') {
      const col = hit.colIdx >= 0 ? visibleColumns.value[hit.colIdx] : null;
      if (hit.colIdx >= 0) {
        activeCell.value = { row: hit.rowIdx, col: hit.colIdx };
        selectionRange.value = { start: activeCell.value, end: activeCell.value };
      }
      emit('cell-context-menu', {
        record: item.record,
        field: col?.field ?? null,
        rowIdx: hit.rowIdx,
        colIdx: hit.colIdx,
        selectedRowIds: Array.from(selectedRowIds.value),
        x: e.clientX,
        y: e.clientY,
      });
      scheduleDraw();
    }
  }
}

function collapseGroup(key: string) {
  collapsedGroups.value = { ...collapsedGroups.value, [key]: true };
  scheduleDraw();
}

function expandGroup(key: string) {
  collapsedGroups.value = { ...collapsedGroups.value, [key]: false };
  scheduleDraw();
}

function collapseAllGroups() {
  const next: Record<string, boolean> = {};
  for (const row of renderRows.value) {
    if (row.kind === 'group') next[row.groupKey] = true;
  }
  collapsedGroups.value = next;
  scheduleDraw();
}

function expandAllGroups() {
  collapsedGroups.value = {};
  scheduleDraw();
}

function selectRecordsInGroup(groupKey: string) {
  if (!props.groups || props.groups.length === 0) return;
  const collected = new Set(selectedRowIds.value);
  const collectRecords = (node: any) => {
    if (Array.isArray(node.children) && node.children.length > 0) {
      for (const child of node.children) collectRecords(child);
    } else if (Array.isArray(node.records)) {
      for (const rec of node.records) {
        if (rec?.id != null) collected.add(String(rec.id));
      }
    }
  };
  const findAndCollect = (nodes: any[], pathPrefix = '') => {
    for (const node of nodes) {
      const gKey = `${pathPrefix}/${node.fieldId}:${node.key}`;
      if (gKey === groupKey) {
        collectRecords(node);
        return true;
      }
      if (Array.isArray(node.children) && node.children.length > 0) {
        if (findAndCollect(node.children, gKey)) return true;
      }
    }
    return false;
  };
  findAndCollect(props.groups);
  selectedRowIds.value = collected;
  scheduleDraw();
}

function focusLastRowFirstCell() {
  let targetRowIdx = -1;
  for (let i = renderRows.value.length - 1; i >= 0; i--) {
    if (renderRows.value[i]?.kind === 'record') {
      targetRowIdx = i;
      break;
    }
  }
  if (targetRowIdx === -1) return;
  const firstEditableCol = Math.max(
    0,
    visibleColumns.value.findIndex((c) => !c.field.is_computed && !c.field.is_system),
  );
  scrollY.value = maxScrollY.value;
  scrollX.value = 0;
  activeCell.value = { row: targetRowIdx, col: firstEditableCol };
  selectionRange.value = { start: activeCell.value, end: activeCell.value };
  containerRef.value?.focus();
  scheduleDraw();
  nextTick(() => {
    if (activeCell.value) startEditing(activeCell.value);
  });
}

function scrollToFindMatch(match: { recordId: string; fieldId: string } | null) {
  if (!match) {
    scheduleDraw();
    return;
  }
  const rowIdx = renderRows.value.findIndex(
    (r) => r.kind === 'record' && String(r.record.id) === match.recordId,
  );
  const colIdx = visibleColumns.value.findIndex((c) => c.field.id === match.fieldId);

  if (rowIdx !== -1) {
    const rowTop = rowLayout.value.tops[rowIdx] ?? 0;
    const rowBot = rowTop + rowHeight.value;
    const visibleTop = scrollY.value;
    const visibleBot = scrollY.value + bodyHeight.value;
    if (rowTop < visibleTop + 12 || rowBot > visibleBot - 12) {
      const targetY = Math.max(0, Math.min(maxScrollY.value, rowTop - Math.floor(bodyHeight.value * 0.35)));
      scrollY.value = targetY;
    }
  }

  if (colIdx !== -1) {
    const colInfo = layoutMetrics.value.scrollCols.find((n) => n.idx === colIdx);
    if (colInfo) {
      const frozenW = layoutMetrics.value.frozenWidth;
      const cellLeft = colInfo.left;
      const cellRight = cellLeft + colInfo.col.width;
      const visLeft = frozenW + scrollX.value;
      const visRight = viewportW.value + scrollX.value;
      if (cellLeft < visLeft + 8 || cellRight > visRight - 8) {
        const targetX = Math.max(0, Math.min(maxScrollX.value, cellLeft - frozenW - 48));
        scrollX.value = targetX;
      }
    }
  }

  scheduleDraw();
}

watch(
  () => uiStore.findMatchCellSet,
  () => scheduleDraw(),
);

watch(
  () => [uiStore.activeFindMatch, uiStore.activeFindMatchIndex],
  () => scrollToFindMatch(uiStore.activeFindMatch),
);

function toggleRowSelectionAt(rowIdx: number, isShift: boolean, isMod: boolean) {
  const item = renderRows.value[rowIdx];
  if (!item || item.kind !== 'record') return;
  const next = new Set(selectedRowIds.value);
  if (isShift && rowAnchorIdx.value !== null) {
    const r0 = Math.min(rowAnchorIdx.value, rowIdx);
    const r1 = Math.max(rowAnchorIdx.value, rowIdx);
    for (let r = r0; r <= r1; r++) {
      const it = renderRows.value[r];
      if (it?.kind === 'record') next.add(String(it.record.id));
    }
  } else {
    const id = String(item.record.id);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    rowAnchorIdx.value = rowIdx;
  }
  selectedRowIds.value = next;
  if (!isMod && !isShift) {
    // Keep anchor synced for subsequent Shift+Click
    rowAnchorIdx.value = rowIdx;
  }
}

function clearSelection() {
  selectedRowIds.value = new Set();
  selectedColIdx.value = null;
  selectedColIndices.value = new Set();
  colAnchorIdx.value = null;
  rowAnchorIdx.value = null;
  extraSelectionRanges.value = [];
  if (activeCell.value) {
    selectionRange.value = { start: activeCell.value, end: activeCell.value };
  }
  scheduleDraw();
}

function focusRowAtCol(recordId: string | number, colIdx: number) {
  const rowIdx = renderRows.value.findIndex(
    (r) => r.kind === 'record' && String(r.record.id) === String(recordId),
  );
  if (rowIdx === -1) {
    focusLastRowFirstCell();
    return;
  }
  const safeCol = Math.max(0, Math.min(visibleColumns.value.length - 1, colIdx));
  const rowTop = rowLayout.value.tops[rowIdx] ?? 0;
  const rowBot = rowTop + rowHeight.value;
  if (rowBot > scrollY.value + bodyHeight.value - 8) {
    scrollY.value = Math.max(0, Math.min(maxScrollY.value, rowBot - bodyHeight.value + 40));
  } else if (rowTop < scrollY.value + 8) {
    scrollY.value = Math.max(0, rowTop - 16);
  }
  activeCell.value = { row: rowIdx, col: safeCol };
  selectionRange.value = { start: activeCell.value, end: activeCell.value };
  containerRef.value?.focus();
  scheduleDraw();
}

defineExpose({
  collapseGroup,
  expandGroup,
  collapseAllGroups,
  expandAllGroups,
  selectRecordsInGroup,
  focusLastRowFirstCell,
  focusRowAtCol,
  clearSelection,
});

function onMouseMove(e: MouseEvent) {
  if (resizingColIdx !== -1) {
    const col = visibleColumns.value[resizingColIdx];
    if (col) {
      const nextW = Math.max(80, Math.min(600, resizeInitialWidth + (e.clientX - resizeStartX)));
      localWidths.value = { ...localWidths.value, [col.field.id]: nextW };
      scheduleDraw();
    }
    return;
  }

  if (draggingColIdx !== -1) {
    const { x } = getLocalXY(e);
    if (Math.abs(e.clientX - draggingColStartX) > 6) {
      draggingColMoved = true;
      canvasCursor.value = 'grabbing';
      const virtualX = x + scrollX.value;
      const nonFrozenStart = layoutMetrics.value.frozenCols.length;
      let targetIdx = visibleColumns.value.length;
      for (const sc of layoutMetrics.value.scrollCols) {
        if (virtualX < sc.left + sc.col.width / 2) {
          targetIdx = sc.idx;
          break;
        }
      }
      colDragDropIdx.value = Math.max(nonFrozenStart, targetIdx);
      scheduleDraw();
    }
    return;
  }

  if (draggingRowIdx !== -1) {
    const { y } = getLocalXY(e);
    rowDragDropY.value = Math.max(headerHeight.value, Math.min(viewportH.value - footerHeight, y));
    canvasCursor.value = 'grabbing';
    scheduleDraw();
    return;
  }

  const { x, y } = getLocalXY(e);
  const hit = hitTestGrid(x, y, buildState());

  const linkHit = hit.region === 'cell' ? findLinkHitAt(x, y) : null;
  const nextHoverLink = linkHit
    ? { row: linkHit.rowIdx, col: linkHit.colIdx, href: linkHit.href }
    : null;
  const hoverLinkChanged =
    hoverLink.value?.row !== nextHoverLink?.row ||
    hoverLink.value?.col !== nextHoverLink?.col ||
    hoverLink.value?.href !== nextHoverLink?.href;
  if (hoverLinkChanged) {
    hoverLink.value = nextHoverLink;
  }

  if (hit.region === 'resize') canvasCursor.value = 'col-resize';
  else if (hit.region === 'gutter-drag') canvasCursor.value = 'grab';
  else if (hit.region === 'fill-handle') canvasCursor.value = 'crosshair';
  else if (
    linkHit ||
    hit.region === 'group-header' ||
    hit.region === 'group-add' ||
    hit.region === 'table-add' ||
    hit.region === 'add-col' ||
    hit.region === 'header-select-all' ||
    hit.region === 'gutter-expand' ||
    hit.region === 'header-chevron' ||
    (hit.region === 'footer' && hit.colIdx !== -1)
  ) {
    canvasCursor.value = 'pointer';
  } else {
    canvasCursor.value = 'default';
  }

  if ((hit.region === 'header' || hit.region === 'header-chevron') && hit.colIdx !== -1) {
    const desc = visibleColumns.value[hit.colIdx]?.field?.description;
    canvasTooltip.value = desc ? String(desc) : '';
    headerTooltipPos.value = desc
      ? { x: Math.max(8, Math.min(x - 16, viewportW.value - 290)), y: headerHeight.value + 4 }
      : null;
  } else if (canvasTooltip.value || headerTooltipPos.value) {
    canvasTooltip.value = '';
    headerTooltipPos.value = null;
  }

  const nextFooterCol = hit.region === 'footer' ? hit.colIdx : -1;
  if (
    hoverRowIdx.value !== hit.rowIdx ||
    hoverColIdx.value !== hit.colIdx ||
    hoverFooterColIdx.value !== nextFooterCol ||
    hoverLinkChanged
  ) {
    hoverRowIdx.value = hit.rowIdx;
    hoverColIdx.value = hit.colIdx;
    hoverFooterColIdx.value = nextFooterCol;
    scheduleDraw();
  }

  if ((isSelectingRange || isFillDragging) && hit.rowIdx !== -1 && hit.colIdx !== -1 && selectionRange.value) {
    if (isFillDragging) {
      fillPreviewEndRow.value = hit.rowIdx;
    }
    selectionRange.value = {
      start: selectionRange.value.start,
      end: isFillDragging ? { row: hit.rowIdx, col: selectionRange.value.start.col } : { row: hit.rowIdx, col: hit.colIdx },
    };
    scheduleDraw();
  }
}

function onMouseUp(e?: MouseEvent) {
  if (draggingColIdx !== -1) {
    if (draggingColMoved && colDragDropIdx.value != null) {
      const fromIdx = draggingColIdx;
      let toIdx = colDragDropIdx.value;
      if (toIdx > fromIdx) toIdx -= 1;
      if (toIdx !== fromIdx && toIdx >= 0 && toIdx < visibleColumns.value.length) {
        const ordered = visibleColumns.value.map((c) => c.field.id);
        const [movedId] = ordered.splice(fromIdx, 1);
        ordered.splice(toIdx, 0, movedId);
        emit('column-reorder', {
          fieldId: movedId,
          fromIdx,
          toIdx,
          orderIds: ordered,
        });
      }
    }
    draggingColIdx = -1;
    draggingColMoved = false;
    colDragDropIdx.value = null;
    canvasCursor.value = 'default';
    scheduleDraw();
  }

  if (draggingRowIdx !== -1) {
    const srcItem = renderRows.value[draggingRowIdx];
    const dropY = rowDragDropY.value;
    if (srcItem?.kind === 'record' && dropY != null && props.groups && props.groups.length > 0) {
      // Cross-group drop: find the group header immediately above dropY
      const hit = hitTestGrid(gutterWidth + 20, dropY, buildState());
      let targetGroup: Extract<GridRenderRow, { kind: 'group' }> | null = null;
      const scanStart = hit.rowIdx >= 0 ? hit.rowIdx : renderRows.value.length - 1;
      for (let r = scanStart; r >= 0; r--) {
        const candidate = renderRows.value[r];
        if (candidate?.kind === 'group') {
          targetGroup = candidate;
          break;
        }
      }
      if (targetGroup) {
        const currentVal = srcItem.record[targetGroup.fieldTitle];
        if (String(currentVal ?? '') !== String(targetGroup.value ?? '')) {
          applyCellEdit(srcItem.record, targetGroup.fieldTitle, targetGroup.value ?? null);
        }
      }
    }
    draggingRowIdx = -1;
    rowDragDropY.value = null;
    canvasCursor.value = 'default';
    scheduleDraw();
    if (!e) return;
  }

  if (resizingColIdx !== -1) {
    const col = visibleColumns.value[resizingColIdx];
    if (col) emit('column-resize', col.field.id, col.width);
    resizingColIdx = -1;
  }

  // Drag-to-fill commit
  if (isFillDragging && activeCell.value && selectionRange.value) {
    const srcItem = renderRows.value[activeCell.value.row];
    const col = visibleColumns.value[activeCell.value.col];
    if (srcItem?.kind === 'record' && col && !col.field.is_computed) {
      const fillVal = srcItem.record[col.field.title];
      const r0 = Math.min(selectionRange.value.start.row, selectionRange.value.end.row);
      const r1 = Math.max(selectionRange.value.start.row, selectionRange.value.end.row);
      const undoBatch: GridUndoEntry[] = [];
      for (let r = r0; r <= r1; r++) {
        if (r === activeCell.value.row) continue;
        const target = renderRows.value[r];
        if (target?.kind === 'record') {
          undoBatch.push({
            rowId: target.record.id,
            fieldTitle: col.field.title,
            oldValue: target.record[col.field.title],
            newValue: fillVal,
          });
          emit('cell-change', target.record.id, col.field.title, fillVal);
        }
      }
      undoStack.push(undoBatch);
    }
  }

  isSelectingRange = false;
  isFillDragging = false;
  fillPreviewEndRow.value = null;
  scheduleDraw();
}

function autoFitColumn(colIdx: number) {
  const col = visibleColumns.value[colIdx];
  const ctx = canvasRef.value?.getContext('2d');
  if (!col || !ctx) return;
  ctx.font = '600 13.5px Inter, system-ui, sans-serif';
  let maxW = ctx.measureText(col.field.title || '').width + 68;
  ctx.font = '400 13.5px Inter, system-ui, sans-serif';
  const sampleLimit = Math.min(props.records.length, 60);
  for (let i = 0; i < sampleLimit; i++) {
    const raw = props.records[i]?.[col.field.title];
    if (raw === null || raw === undefined) continue;
    const txt = typeof raw === 'object' ? JSON.stringify(raw) : String(raw);
    const w = ctx.measureText(txt).width + 32;
    if (w > maxW) maxW = w;
  }
  const fitted = Math.max(96, Math.min(480, Math.round(maxW)));
  localWidths.value = { ...localWidths.value, [col.field.id]: fitted };
  emit('column-resize', col.field.id, fitted);
  scheduleDraw();
}

function onDoubleClick(e: MouseEvent) {
  const { x, y } = getLocalXY(e);
  const hit = hitTestGrid(x, y, buildState());
  if (hit.region === 'resize' && hit.colIdx !== -1) {
    autoFitColumn(hit.colIdx);
    return;
  }
  if (hit.region === 'header' && hit.colIdx !== -1 && !props.readOnly) {
    const col = visibleColumns.value[hit.colIdx];
    const colRect = getCellScreenRect(0, hit.colIdx, buildState());
    const canvasRect = canvasRef.value?.getBoundingClientRect();
    if (col) {
      const anchor =
        colRect && canvasRect
          ? { x: canvasRect.left + colRect.x, y: canvasRect.top, width: colRect.width, height: headerHeight.value }
          : undefined;
      uiStore.openEditFieldPopover(col.field, anchor);
    }
    return;
  }
  if (hit.region === 'cell') {
    startEditing({ row: hit.rowIdx, col: hit.colIdx });
  }
}

function onWheel(e: WheelEvent) {
  const dx = e.shiftKey ? e.deltaY : e.deltaX;
  const dy = e.shiftKey ? 0 : e.deltaY;
  scrollX.value = Math.max(0, Math.min(maxScrollX.value, scrollX.value + dx));
  scrollY.value = Math.max(0, Math.min(maxScrollY.value, scrollY.value + dy));
  scheduleDraw();
}

function startHThumbDrag(e: MouseEvent | PointerEvent) {
  const trackW = hTrackRef.value?.clientWidth || viewportW.value;
  const maxThumbTravel = Math.max(1, trackW - hThumbWidth.value);
  const startX = e.clientX;
  const startScrollX = scrollX.value;
  draggingHScroll.value = true;

  const onMove = (ev: MouseEvent | PointerEvent) => {
    const dx = ev.clientX - startX;
    const nextScroll = startScrollX + (dx / maxThumbTravel) * maxScrollX.value;
    scrollX.value = Math.max(0, Math.min(maxScrollX.value, nextScroll));
    scheduleDraw();
  };
  const onUp = () => {
    draggingHScroll.value = false;
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('mousemove', onMove);
    window.removeEventListener('mouseup', onUp);
  };
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('mousemove', onMove);
  window.addEventListener('mouseup', onUp);
}

function startVThumbDrag(e: MouseEvent | PointerEvent) {
  const trackH = vTrackRef.value?.clientHeight || bodyHeight.value;
  const maxThumbTravel = Math.max(1, trackH - vThumbHeight.value);
  const startY = e.clientY;
  const startScrollY = scrollY.value;
  draggingVScroll.value = true;

  const onMove = (ev: MouseEvent | PointerEvent) => {
    const dy = ev.clientY - startY;
    const nextScroll = startScrollY + (dy / maxThumbTravel) * maxScrollY.value;
    scrollY.value = Math.max(0, Math.min(maxScrollY.value, nextScroll));
    scheduleDraw();
  };
  const onUp = () => {
    draggingVScroll.value = false;
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('mousemove', onMove);
    window.removeEventListener('mouseup', onUp);
  };
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('mousemove', onMove);
  window.addEventListener('mouseup', onUp);
}

function onHScrollTrackClick(e: MouseEvent) {
  if ((e.target as HTMLElement)?.classList?.contains('nc-hscroll-thumb')) return;
  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
  const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left - hThumbWidth.value / 2) / Math.max(1, rect.width - hThumbWidth.value)));
  scrollX.value = ratio * maxScrollX.value;
  scheduleDraw();
}

function onVScrollTrackClick(e: MouseEvent) {
  if ((e.target as HTMLElement)?.classList?.contains('nc-vscroll-thumb')) return;
  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
  const ratio = Math.max(0, Math.min(1, (e.clientY - rect.top - vThumbHeight.value / 2) / Math.max(1, rect.height - vThumbHeight.value)));
  scrollY.value = ratio * maxScrollY.value;
  scheduleDraw();
}

async function onKeydown(e: KeyboardEvent) {
  if (editingCell.value) return;
  const isMod = e.ctrlKey || e.metaKey;

  // Undo / Redo (Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y) — prioritize global historyStore for deletes/creates
  if (isMod && (e.key.toLowerCase() === 'z' || e.key.toLowerCase() === 'y')) {
    e.preventDefault();
    const isRedo = e.key.toLowerCase() === 'y' || e.shiftKey;
    if (isRedo) {
      if (historyStore.canRedo) {
        await historyStore.redo(t('batch4.actionRedone'));
      } else {
        const batch = undoStack.popRedo();
        if (batch) {
          let skippedLocked = 0;
          batch.forEach((entry) => {
            const colDef = visibleColumns.value.find((c) => c.field.title === entry.fieldTitle);
            if (colDef && isFieldWriteLocked(colDef.field)) {
              skippedLocked += 1;
              return;
            }
            emit('cell-change', entry.rowId, entry.fieldTitle, entry.newValue);
          });
          if (skippedLocked > 0) message.warning(t('pass2.lockedCellsSkipped', { count: skippedLocked }));
        }
      }
    } else if (historyStore.canUndo) {
      await historyStore.undo(t('batch4.actionUndone'));
    } else {
      const batch = undoStack.popUndo();
      if (batch) {
        let skippedLocked = 0;
        batch.forEach((entry) => {
          const colDef = visibleColumns.value.find((c) => c.field.title === entry.fieldTitle);
          if (colDef && isFieldWriteLocked(colDef.field)) {
            skippedLocked += 1;
            return;
          }
          emit('cell-change', entry.rowId, entry.fieldTitle, entry.oldValue);
        });
        if (skippedLocked > 0) message.warning(t('pass2.lockedCellsSkipped', { count: skippedLocked }));
      }
    }
    return;
  }

  // TSV Copy (Ctrl+C) — supports multi-cell range, selected rows, and selected columns
  if (
    isMod &&
    e.key.toLowerCase() === 'c' &&
    (selectionRange.value || selectedRowIds.value.size > 0 || selectedColIndices.value.size > 0)
  ) {
    e.preventDefault();
    const tsv = serializeSelectionToTsv(renderRows.value, visibleColumns.value, {
      selectionRange: selectionRange.value,
      extraSelectionRanges: extraSelectionRanges.value,
      selectedRowIds: selectedRowIds.value,
      selectedColIndices: selectedColIndices.value,
    });
    if (import.meta.client) {
      (window as any).__ncLastCopiedTsv = tsv;
    }
    await navigator.clipboard.writeText(tsv).catch(() => {});
    return;
  }

  // Paste (Ctrl+V): let native paste event run for Attachment cells (clipboard images);
  // scalar paste fills all selected cells in range; matrix paste populates from top-left anchor
  if (isMod && e.key.toLowerCase() === 'v' && activeCell.value) {
    const activeCol = visibleColumns.value[activeCell.value.col];
    if (activeCol?.field.uidt === UITypes.Attachment) {
      if (activeCol.field.options_json?.readOnlyLock?.locked === true) {
        e.preventDefault();
        showLockedCellPopover(activeCell.value, activeCol.field);
        return;
      }
      return;
    }
    e.preventDefault();
    try {
      const text = await navigator.clipboard.readText();
      const matrix = parseTsvMatrix(text);
      const undoBatch: GridUndoEntry[] = [];
      let skippedLocked = 0;
      const isScalar = matrix.length === 1 && matrix[0].length === 1;
      const allRanges = [
        ...extraSelectionRanges.value,
        ...(selectionRange.value ? [selectionRange.value] : [{ start: activeCell.value, end: activeCell.value }]),
      ];

      if (isScalar && selectedCellCount.value > 1) {
        const scalarVal = matrix[0][0];
        const visited = new Set<string>();
        for (const rg of allRanges) {
          const r0 = Math.min(rg.start.row, rg.end.row);
          const r1 = Math.max(rg.start.row, rg.end.row);
          const c0 = Math.min(rg.start.col, rg.end.col);
          const c1 = Math.max(rg.start.col, rg.end.col);
          for (let r = r0; r <= r1; r++) {
            const item = renderRows.value[r];
            if (!item || item.kind !== 'record') continue;
            for (let c = c0; c <= c1; c++) {
              const key = `${r}:${c}`;
              if (visited.has(key)) continue;
              visited.add(key);
              const colDef = visibleColumns.value[c];
              if (!colDef || colDef.field.is_computed || colDef.field.is_system) continue;
              if (colDef.field.options_json?.readOnlyLock?.locked === true) {
                skippedLocked += 1;
                continue;
              }
              undoBatch.push({
                rowId: item.record.id,
                fieldTitle: colDef.field.title,
                oldValue: item.record[colDef.field.title],
                newValue: scalarVal,
              });
              emit('cell-change', item.record.id, colDef.field.title, scalarVal);
            }
          }
        }
      } else {
        const anchorRow = selectionRange.value
          ? Math.min(selectionRange.value.start.row, selectionRange.value.end.row)
          : activeCell.value.row;
        const anchorCol = selectionRange.value
          ? Math.min(selectionRange.value.start.col, selectionRange.value.end.col)
          : activeCell.value.col;
        matrix.forEach((rowVals, rOff) => {
          const item = renderRows.value[anchorRow + rOff];
          if (!item || item.kind !== 'record') return;
          rowVals.forEach((cellVal, cOff) => {
            const colDef = visibleColumns.value[anchorCol + cOff];
            if (!colDef || colDef.field.is_computed || colDef.field.is_system) return;
            if (colDef.field.options_json?.readOnlyLock?.locked === true) {
              skippedLocked += 1;
              return;
            }
            undoBatch.push({
              rowId: item.record.id,
              fieldTitle: colDef.field.title,
              oldValue: item.record[colDef.field.title],
              newValue: cellVal,
            });
            emit('cell-change', item.record.id, colDef.field.title, cellVal);
          });
        });
      }
      if (undoBatch.length > 0) undoStack.push(undoBatch);
      if (skippedLocked > 0) {
        message.warning(
          undoBatch.length > 0
            ? t('pass2.lockedCellsSkipped', { count: skippedLocked })
            : t('pass2.allSelectedCellsLocked'),
        );
      }
    } catch {
      // clipboard unavailable
    }
    return;
  }

  if (e.key === 'Escape') {
    clearSelection();
    return;
  }

  if (!activeCell.value) return;
  const { row, col } = activeCell.value;

  // Delete / Backspace -> Instant clear all selected editable cells (including multi-cell & Ctrl+Click ranges) with Undo
  if (e.key === 'Delete' || e.key === 'Backspace') {
    e.preventDefault();
    const allRanges = [
      ...extraSelectionRanges.value,
      ...(selectionRange.value ? [selectionRange.value] : [{ start: activeCell.value, end: activeCell.value }]),
    ];
    const visited = new Set<string>();
    const undoBatch: GridUndoEntry[] = [];
    let skippedLocked = 0;
    for (const range of allRanges) {
      const r0 = Math.min(range.start.row, range.end.row);
      const r1 = Math.max(range.start.row, range.end.row);
      const c0 = Math.min(range.start.col, range.end.col);
      const c1 = Math.max(range.start.col, range.end.col);
      for (let r = r0; r <= r1; r++) {
        const item = renderRows.value[r];
        if (!item || item.kind !== 'record') continue;
        for (let c = c0; c <= c1; c++) {
          const key = `${r}:${c}`;
          if (visited.has(key)) continue;
          visited.add(key);
          const colDef = visibleColumns.value[c];
          if (!colDef || colDef.field.is_computed || colDef.field.is_system) continue;
          if (colDef.field.options_json?.readOnlyLock?.locked === true) {
            skippedLocked += 1;
            continue;
          }
          const oldVal = item.record[colDef.field.title];
          if (oldVal === null || oldVal === undefined || oldVal === '') continue;
          const cleared = colDef.field.uidt === UITypes.Checkbox ? false : null;
          undoBatch.push({ rowId: item.record.id, fieldTitle: colDef.field.title, oldValue: oldVal, newValue: cleared });
          emit('cell-change', item.record.id, colDef.field.title, cleared);
        }
      }
    }
    if (undoBatch.length > 0) undoStack.push(undoBatch);
    if (skippedLocked > 0) {
      message.warning(
        undoBatch.length > 0
          ? t('pass2.lockedCellsSkipped', { count: skippedLocked })
          : t('pass2.allSelectedCellsLocked'),
      );
    }
    return;
  }

  if (e.key === 'Enter' && e.shiftKey && !props.readOnly) {
    e.preventDefault();
    const grp = findEnclosingGroupForRow(row);
    emit('quick-add-row', {
      colIdx: col,
      afterRowIdx: row,
      ...(grp ? { groupFieldTitle: grp.fieldTitle, groupValue: grp.value } : {}),
    });
    return;
  }

  if (e.key === 'Enter' || e.key === 'F2') {
    e.preventDefault();
    startEditing(activeCell.value);
    return;
  }

  if (e.key === 'Space' || e.key === ' ') {
    const item = renderRows.value[row];
    const colDef = visibleColumns.value[col];
    if (item?.kind === 'record' && colDef) {
      e.preventDefault();
      if (e.shiftKey && colDef.field.uidt === UITypes.LongText) {
        startEditing(activeCell.value);
      } else if (colDef.field.uidt === UITypes.Checkbox) {
        applyCellEdit(item.record, colDef.field.title, !item.record[colDef.field.title]);
      } else {
        emit('expand-record', item.record);
      }
    }
    return;
  }

  // Type-to-Edit: printable single character opens inline editor immediately seeded with that character
  if (!isMod && !e.altKey && e.key.length === 1) {
    const colDef = visibleColumns.value[col];
    if (
      colDef &&
      !colDef.field.is_computed &&
      !colDef.field.is_system &&
      colDef.field.uidt !== UITypes.Checkbox &&
      colDef.field.uidt !== UITypes.Button &&
      colDef.field.uidt !== UITypes.Attachment &&
      colDef.field.uidt !== UITypes.Rating
    ) {
      e.preventDefault();
      startEditing(activeCell.value, e.key);
      return;
    }
  }

  const extendSelection = e.shiftKey && e.key !== 'Tab';
  const baseRow = extendSelection && selectionRange.value ? selectionRange.value.end.row : row;
  const baseCol = extendSelection && selectionRange.value ? selectionRange.value.end.col : col;
  let nextRow = baseRow;
  let nextCol = baseCol;
  if (e.key === 'ArrowDown') nextRow = Math.min(renderRows.value.length - 1, baseRow + 1);
  else if (e.key === 'ArrowUp') nextRow = Math.max(0, baseRow - 1);
  else if (e.key === 'ArrowRight') nextCol = Math.min(visibleColumns.value.length - 1, baseCol + 1);
  else if (e.key === 'ArrowLeft') nextCol = Math.max(0, baseCol - 1);
  else if (e.key === 'Tab') nextCol = e.shiftKey ? Math.max(0, col - 1) : Math.min(visibleColumns.value.length - 1, col + 1);
  else if (e.key === 'Home') nextCol = 0;
  else if (e.key === 'End') nextCol = Math.max(0, visibleColumns.value.length - 1);
  else return;

  e.preventDefault();
  if (extendSelection) {
    const anchor = selectionRange.value?.start || activeCell.value;
    selectionRange.value = { start: anchor, end: { row: nextRow, col: nextCol } };
    extraSelectionRanges.value = [];
  } else {
    activeCell.value = { row: nextRow, col: nextCol };
    selectionRange.value = { start: activeCell.value, end: activeCell.value };
    extraSelectionRanges.value = [];
  }
  scheduleDraw();
}

async function onPaste(e: ClipboardEvent) {
  if (editingCell.value || props.readOnly || !activeCell.value) return;
  const item = renderRows.value[activeCell.value.row];
  const col = visibleColumns.value[activeCell.value.col];
  if (!item || item.kind !== 'record' || !col || col.field.uidt !== UITypes.Attachment) {
    return;
  }
  if (col.field.options_json?.readOnlyLock?.locked === true) {
    e.preventDefault();
    showLockedCellPopover(activeCell.value, col.field);
    return;
  }
  const images = extractClipboardImages(e.clipboardData);
  if (images.length === 0) return;

  e.preventDefault();
  e.stopPropagation();
  try {
    const uploadedList: any[] = [];
    for (const imgFile of images) {
      const uploaded = await uploadAttachmentFile(imgFile, api.apiBase, authStore.token);
      uploadedList.push(uploaded);
    }
    if (uploadedList.length > 0) {
      const existing = Array.isArray(item.record[col.field.title])
        ? [...item.record[col.field.title]]
        : [];
      const nextVal = [...existing, ...uploadedList];
      applyCellEdit(item.record, col.field.title, nextVal);
      message.success(t('attachment.pastedToast'));
      scheduleDraw();
    }
  } catch (err: any) {
    message.error(err?.message || t('attachment.uploadFailed'));
  }
}

watch(
  () => [
    props.fields,
    props.records,
    props.viewFields,
    props.rowHeightMode,
    props.wrapHeaders,
    props.rowColors,
    props.cellColors,
    props.aggregations,
    props.groups,
    props.presenceCursors,
    authStore.resolvedDark,
    locale.value,
  ],
  () => scheduleDraw(),
  { deep: true },
);

let resizeObs: ResizeObserver | null = null;

function openActiveExpanded() {
  const coord = editingCell.value || activeCell.value;
  editingCell.value = null;
  if (!coord) return;
  const item = renderRows.value[coord.row];
  if (item?.kind === 'record') {
    emit('expand-record', item.record);
  }
}

function onDocumentPointerDownCapture(e: PointerEvent) {
  if (!editingCell.value) return;
  const target = e.target as HTMLElement | null;
  if (!target) {
    editingCell.value = null;
    editingInitialText.value = null;
    return;
  }
  if (
    target.closest('.nc-grid-editor-overlay') ||
    target.closest('.ant-select-dropdown') ||
    target.closest('.ant-popover') ||
    target.closest('.nc-attachment-lightbox')
  ) {
    return;
  }
  editingCell.value = null;
  editingInitialText.value = null;
  scheduleDraw();
}

function onDocumentKeydownCapture(e: KeyboardEvent) {
  if (e.key === 'Escape' && editingCell.value) {
    e.preventDefault();
    editingCell.value = null;
    editingInitialText.value = null;
    containerRef.value?.focus();
    scheduleDraw();
  }
}

onMounted(() => {
  setGridThumbnailRepaintHook(scheduleDraw);
  if (import.meta.client) {
    document.addEventListener('pointerdown', onDocumentPointerDownCapture, true);
    document.addEventListener('keydown', onDocumentKeydownCapture, true);
  }
  if (!containerRef.value) return;
  const updateSize = () => {
    if (!containerRef.value) return;
    viewportW.value = containerRef.value.clientWidth || 960;
    viewportH.value = containerRef.value.clientHeight || 600;
    scheduleDraw();
  };
  updateSize();
  resizeObs = new ResizeObserver(updateSize);
  resizeObs.observe(containerRef.value);

  // Expose perf benchmark helper for automated 50,000-row <16ms frame-time QA checks
  if (import.meta.client) {
    (window as any).__ncCanvasGridBenchmark = (rowCount = 50000) => {
      const sampleFields = props.fields.length
        ? props.fields
        : ([{ id: 'f1', title: 'Title', uidt: UITypes.SingleLineText, column_name: 'title' }] as any);
      const fakeRows: GridRenderRow[] = Array.from({ length: rowCount }, (_, i) => ({
        kind: 'record',
        recordIndex: i,
        record: { id: i + 1, Title: `Record #${i + 1}`, Status: i % 2 === 0 ? 'Done' : 'Todo', Hours: (i % 12) + 1 },
      }));
      const canvas = canvasRef.value;
      const ctx = canvas?.getContext('2d');
      if (!ctx) return { error: 'no canvas context' };
      const st = buildState();
      st.rows = fakeRows;
      st.totalRecords = rowCount;
      const frameTimes: number[] = [];
      for (let f = 0; f < 30; f++) {
        st.scrollY = f * 1500;
        const t0 = performance.now();
        renderGridCanvas(ctx, st);
        frameTimes.push(performance.now() - t0);
      }
      drawNow();
      const avgMs = frameTimes.reduce((a, b) => a + b, 0) / frameTimes.length;
      const maxMs = Math.max(...frameTimes);
      return {
        rowCount,
        framesTested: frameTimes.length,
        avgMs: Number(avgMs.toFixed(2)),
        maxMs: Number(maxMs.toFixed(2)),
        tableDomNodes: document.querySelectorAll('table').length,
      };
    };
  }
});

onBeforeUnmount(() => {
  setGridThumbnailRepaintHook(null);
  if (import.meta.client) {
    document.removeEventListener('pointerdown', onDocumentPointerDownCapture, true);
    document.removeEventListener('keydown', onDocumentKeydownCapture, true);
  }
  resizeObs?.disconnect();
  if (rafId !== null) cancelAnimationFrame(rafId);
});
</script>
