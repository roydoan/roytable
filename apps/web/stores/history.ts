import { defineStore } from 'pinia';

export type HistoryEntry =
  | {
      kind: 'delete-records';
      baseId: string;
      tableId: string;
      viewId?: string | null;
      items: Array<{ rowId: string | number; trashItemId?: string | null }>;
    }
  | {
      kind: 'create-record';
      baseId: string;
      tableId: string;
      viewId?: string | null;
      rowId: string | number;
      trashItemId?: string | null;
    }
  | {
      kind: 'cell-edit';
      baseId: string;
      tableId: string;
      viewId?: string | null;
      rowId: string | number;
      fieldTitle: string;
      oldValue: any;
      newValue: any;
    }
  | {
      kind: 'batch-date-cascade';
      baseId: string;
      tableId: string;
      viewId?: string | null;
      changes: Array<{
        rowId: string | number;
        oldPatch: Record<string, any>;
        newPatch: Record<string, any>;
      }>;
    };

export const useHistoryStore = defineStore('history', () => {
  const undoStack = ref<HistoryEntry[]>([]);
  const redoStack = ref<HistoryEntry[]>([]);
  const busy = ref(false);
  const toast = ref<{ visible: boolean; message: string; canUndo: boolean } | null>(null);
  let toastTimer: ReturnType<typeof setTimeout> | null = null;

  const canUndo = computed(() => undoStack.value.length > 0 && !busy.value);
  const canRedo = computed(() => redoStack.value.length > 0 && !busy.value);

  function showToast(msg: string, withUndo = false) {
    if (toastTimer) clearTimeout(toastTimer);
    toast.value = { visible: true, message: msg, canUndo: withUndo };
    toastTimer = setTimeout(() => {
      toast.value = null;
    }, 7000);
  }

  function dismissToast() {
    if (toastTimer) clearTimeout(toastTimer);
    toast.value = null;
  }

  function push(entry: HistoryEntry, toastMessage?: string) {
    undoStack.value = [...undoStack.value.slice(-49), entry];
    redoStack.value = [];
    if (toastMessage) {
      showToast(toastMessage, true);
    }
  }

  async function restoreTrashItem(baseId: string, tableId: string, rowId: string | number, trashItemId?: string | null) {
    const api = useApi();
    let tid = trashItemId;
    if (!tid) {
      const list = await api.request<any[]>(`/api/v1/bases/${baseId}/trash`).catch(() => []);
      const found = (list || []).find(
        (it: any) =>
          it.entity_type === 'record' &&
          String(it.table_id) === String(tableId) &&
          String(it.entity_id) === String(rowId),
      );
      tid = found?.id;
    }
    if (tid) {
      await api.post(`/api/v1/bases/${baseId}/trash/${tid}/restore`, {});
    }
  }

  async function refreshView(baseId: string, tableId: string, viewId?: string | null) {
    const viewStore = useViewStore();
    const baseStore = useBaseStore();
    const vid = viewId || baseStore.activeViewId;
    if (vid) {
      await viewStore.fetchViewRecords(baseId, tableId, vid);
    }
  }

  async function undo(doneLabel = 'Action undone') {
    if (busy.value || undoStack.value.length === 0) return false;
    busy.value = true;
    const entry = undoStack.value[undoStack.value.length - 1];
    undoStack.value = undoStack.value.slice(0, -1);
    const baseStore = useBaseStore();
    try {
      if (entry.kind === 'delete-records') {
        for (const item of entry.items) {
          await restoreTrashItem(entry.baseId, entry.tableId, item.rowId, item.trashItemId);
        }
        await refreshView(entry.baseId, entry.tableId, entry.viewId);
        redoStack.value = [...redoStack.value, entry];
      } else if (entry.kind === 'create-record') {
        const res: any = await baseStore.deleteRecord(entry.baseId, entry.tableId, entry.rowId);
        await refreshView(entry.baseId, entry.tableId, entry.viewId);
        redoStack.value = [
          ...redoStack.value,
          { ...entry, trashItemId: res?.trashItemId || entry.trashItemId },
        ];
      } else if (entry.kind === 'cell-edit') {
        await baseStore.updateRecord(entry.baseId, entry.tableId, entry.rowId, {
          [entry.fieldTitle]: entry.oldValue,
        });
        await refreshView(entry.baseId, entry.tableId, entry.viewId);
        redoStack.value = [...redoStack.value, entry];
      } else if (entry.kind === 'batch-date-cascade') {
        for (const ch of entry.changes) {
          await baseStore.updateRecord(entry.baseId, entry.tableId, ch.rowId, ch.oldPatch);
        }
        await refreshView(entry.baseId, entry.tableId, entry.viewId);
        redoStack.value = [...redoStack.value, entry];
      }
      showToast(doneLabel, false);
      return true;
    } catch {
      undoStack.value = [...undoStack.value, entry];
      return false;
    } finally {
      busy.value = false;
    }
  }

  async function redo(doneLabel = 'Action redone') {
    if (busy.value || redoStack.value.length === 0) return false;
    busy.value = true;
    const entry = redoStack.value[redoStack.value.length - 1];
    redoStack.value = redoStack.value.slice(0, -1);
    const baseStore = useBaseStore();
    try {
      if (entry.kind === 'delete-records') {
        const updatedItems: Array<{ rowId: string | number; trashItemId?: string | null }> = [];
        for (const item of entry.items) {
          const res: any = await baseStore.deleteRecord(entry.baseId, entry.tableId, item.rowId);
          updatedItems.push({ rowId: item.rowId, trashItemId: res?.trashItemId || null });
        }
        await refreshView(entry.baseId, entry.tableId, entry.viewId);
        undoStack.value = [...undoStack.value, { ...entry, items: updatedItems }];
      } else if (entry.kind === 'create-record') {
        await restoreTrashItem(entry.baseId, entry.tableId, entry.rowId, entry.trashItemId);
        await refreshView(entry.baseId, entry.tableId, entry.viewId);
        undoStack.value = [...undoStack.value, entry];
      } else if (entry.kind === 'cell-edit') {
        await baseStore.updateRecord(entry.baseId, entry.tableId, entry.rowId, {
          [entry.fieldTitle]: entry.newValue,
        });
        await refreshView(entry.baseId, entry.tableId, entry.viewId);
        undoStack.value = [...undoStack.value, entry];
      } else if (entry.kind === 'batch-date-cascade') {
        for (const ch of entry.changes) {
          await baseStore.updateRecord(entry.baseId, entry.tableId, ch.rowId, ch.newPatch);
        }
        await refreshView(entry.baseId, entry.tableId, entry.viewId);
        undoStack.value = [...undoStack.value, entry];
      }
      showToast(doneLabel, false);
      return true;
    } catch {
      redoStack.value = [...redoStack.value, entry];
      return false;
    } finally {
      busy.value = false;
    }
  }

  function clear() {
    undoStack.value = [];
    redoStack.value = [];
  }

  return {
    undoStack,
    redoStack,
    busy,
    toast,
    canUndo,
    canRedo,
    push,
    undo,
    redo,
    showToast,
    dismissToast,
    clear,
  };
});
