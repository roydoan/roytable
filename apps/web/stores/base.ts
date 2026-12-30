import { defineStore } from 'pinia';
import type {
  ApiTokenDto,
  BaseDataDisplayConfig,
  BaseDto,
  BookmarkDto,
  ErdGraphDto,
  FieldDto,
  PaginatedRecordsResponse,
  RecordDto,
  RecordTemplateDto,
  RelationDto,
  RelationType,
  SidebarEntityType,
  SidebarSectionDto,
  TableDto,
  UITypes,
  ViewDto,
  ViewFolderDto,
} from '@nc/shared';

export type AllViewType =
  | 'grid'
  | 'kanban'
  | 'gallery'
  | 'calendar'
  | 'map'
  | 'timeline'
  | 'gantt'
  | 'list'
  | 'form';

export const useBaseStore = defineStore('base', () => {
  const currentBase = ref<BaseDto | null>(null);
  const sections = ref<SidebarSectionDto[]>([]);
  const tables = ref<TableDto[]>([]);
  const relations = ref<RelationDto[]>([]);
  const erdGraph = ref<ErdGraphDto | null>(null);
  const activeSectionId = ref<string | null>(null);
  const activeViewId = ref<string | null>(null);
  const activeViewType = ref<AllViewType>('grid');
  const bookmarks = ref<BookmarkDto[]>([]);
  const recordTemplates = ref<RecordTemplateDto[]>([]);
  const apiTokens = ref<ApiTokenDto[]>([]);
  const records = ref<RecordDto[]>([]);
  const totalRecords = ref(0);
  const recordsLoading = ref(false);
  const searchQuery = ref('');
  const loading = ref(false);

  const activeSection = computed(
    () => sections.value.find((s) => s.id === activeSectionId.value) || null,
  );

  const activeTable = computed<TableDto | null>(() => {
    const sec = activeSection.value;
    if (sec?.entity_type === 'table' && sec.entity_id) {
      return tables.value.find((t) => t.id === sec.entity_id) || null;
    }
    return tables.value[0] || null;
  });

  const activeView = computed<ViewDto | null>(() => {
    const tbl = activeTable.value;
    if (!tbl || !tbl.views?.length) return null;
    if (activeViewId.value) {
      const found = tbl.views.find((v) => v.id === activeViewId.value);
      if (found) return found;
    }
    return tbl.views[0] || null;
  });

  function selectView(view: ViewDto) {
    activeViewId.value = view.id;
    activeViewType.value = view.type as AllViewType;
  }

  async function loadBase(wid: string, bid: string) {
    const api = useApi();
    if (currentBase.value?.id && currentBase.value.id !== bid) {
      activeSectionId.value = null;
      activeViewId.value = null;
    }
    loading.value = true;
    try {
      const batch = await api.rpcBatch(wid, bid, [
        { operation: 'baseSchema' },
        { operation: 'apiTokenListWithScopes', params: { baseId: bid } },
      ]);

      const schemaRes = batch.results.find((r) => r.operation === 'baseSchema');
      if (schemaRes?.ok && schemaRes.data) {
        currentBase.value = schemaRes.data.base;
        sections.value = schemaRes.data.sections || [];
        tables.value = schemaRes.data.tables || [];
        relations.value = schemaRes.data.relations || [];

        if (!activeSectionId.value || !sections.value.some((s) => s.id === activeSectionId.value)) {
          const firstRealTableSec = sections.value.find(
            (s) => s.entity_type === 'table' && tables.value.some((t) => t.id === s.entity_id),
          );
          const firstNonFolder =
            firstRealTableSec ||
            sections.value.find((s) => s.entity_type !== 'folder') ||
            sections.value[0] ||
            null;
          activeSectionId.value = firstNonFolder?.id || null;
        }
      }

      const tokensRes = batch.results.find((r) => r.operation === 'apiTokenListWithScopes');
      if (tokensRes?.ok && Array.isArray(tokensRes.data)) {
        apiTokens.value = tokensRes.data;
      }
    } finally {
      loading.value = false;
    }
  }

  async function createTable(
    wid: string,
    bid: string,
    payload: { title: string; parent_folder_id?: string | null; description?: string },
  ) {
    const api = useApi();
    const created = await api.request<TableDto>(`/api/v1/bases/${bid}/tables`, {
      method: 'POST',
      body: payload,
    });
    await loadBase(wid, bid);
    const sec = sections.value.find((s) => s.entity_id === created.id);
    if (sec) activeSectionId.value = sec.id;
    return created;
  }

  async function deleteTable(wid: string, bid: string, tableId: string) {
    const api = useApi();
    await api.request(`/api/v1/tables/${tableId}`, { method: 'DELETE' });
    await loadBase(wid, bid);
  }

  async function createField(
    wid: string,
    bid: string,
    tableId: string,
    payload: {
      title: string;
      uidt: UITypes;
      description?: string;
      is_unique?: boolean;
      default_value_json?: any;
      options_json?: Record<string, any>;
    },
  ) {
    const api = useApi();
    const created = await api.request<FieldDto>(`/api/v1/tables/${tableId}/fields`, {
      method: 'POST',
      body: payload,
    });
    await loadBase(wid, bid);
    return created;
  }

  async function updateField(
    wid: string,
    bid: string,
    fieldId: string,
    payload: Partial<FieldDto>,
  ) {
    const api = useApi();
    const updated = await api.request<FieldDto>(`/api/v1/fields/${fieldId}`, {
      method: 'PATCH',
      body: payload,
    });
    await loadBase(wid, bid);
    return updated;
  }

  async function deleteField(wid: string, bid: string, fieldId: string) {
    const api = useApi();
    await api.request(`/api/v1/fields/${fieldId}`, { method: 'DELETE' });
    await loadBase(wid, bid);
  }

  async function bulkUpdateFields(
    wid: string,
    bid: string,
    tableId: string,
    fields: Array<{ id: string; title?: string; order_index?: number; show?: boolean }>,
  ) {
    const api = useApi();
    await api.request(`/api/v1/tables/${tableId}/fields/bulk`, {
      method: 'POST',
      body: { fields },
    });
    await loadBase(wid, bid);
  }

  async function createRelation(
    wid: string,
    bid: string,
    payload: {
      source_table_id: string;
      target_table_id: string;
      relation_type: RelationType;
      source_field_title: string;
      target_field_title?: string;
    },
  ) {
    const api = useApi();
    const res = await api.request(`/api/v1/bases/${bid}/relations`, {
      method: 'POST',
      body: payload,
    });
    await Promise.all([loadBase(wid, bid), fetchErd(bid)]);
    return res;
  }

  async function deleteRelation(wid: string, bid: string, relId: string) {
    const api = useApi();
    await api.request(`/api/v1/relations/${relId}`, { method: 'DELETE' });
    await Promise.all([loadBase(wid, bid), fetchErd(bid)]);
  }

  async function fetchErd(bid: string) {
    const api = useApi();
    erdGraph.value = await api.request<ErdGraphDto>(`/api/v1/bases/${bid}/erd`);
    return erdGraph.value;
  }

  async function fetchRecords(bid: string, tableId: string, search?: string) {
    const api = useApi();
    recordsLoading.value = true;
    try {
      const qs = new URLSearchParams({ page: '1', pageSize: '100' });
      const q = search ?? searchQuery.value;
      if (q && q.trim()) qs.set('search', q.trim());
      const res = await api.request<PaginatedRecordsResponse>(
        `/api/v3/data/${bid}/${tableId}/records?${qs.toString()}`,
      );
      records.value = res.records || [];
      totalRecords.value = res.pageInfo?.totalRows ?? records.value.length;
      return res;
    } finally {
      recordsLoading.value = false;
    }
  }

  async function createRecord(bid: string, tableId: string, payload: Record<string, any>) {
    const api = useApi();
    const created = await api.request<RecordDto>(`/api/v3/data/${bid}/${tableId}/records`, {
      method: 'POST',
      body: payload,
    });
    records.value.push(created);
    totalRecords.value += 1;
    return created;
  }

  async function updateRecord(
    bid: string,
    tableId: string,
    rowId: number | string,
    payload: Record<string, any>,
  ) {
    const api = useApi();
    const updated = await api.request<RecordDto>(
      `/api/v3/data/${bid}/${tableId}/records/${rowId}`,
      {
        method: 'PATCH',
        body: payload,
      },
    );
    const idx = records.value.findIndex((r) => String(r.id) === String(rowId));
    if (idx !== -1) records.value[idx] = updated;
    return updated;
  }

  async function deleteRecord(bid: string, tableId: string, rowId: number | string) {
    const api = useApi();
    const res = await api.request<{ deleted?: boolean; id?: number | string; trashItemId?: string | null }>(
      `/api/v3/data/${bid}/${tableId}/records/${rowId}`,
      { method: 'DELETE' },
    );
    records.value = records.value.filter((r) => String(r.id) !== String(rowId));
    totalRecords.value = Math.max(0, totalRecords.value - 1);
    return res;
  }

  async function createSection(
    wid: string,
    bid: string,
    payload: { title: string; entity_type: SidebarEntityType; parent_folder_id?: string | null },
  ) {
    if (payload.entity_type === 'table') {
      return createTable(wid, bid, {
        title: payload.title,
        parent_folder_id: payload.parent_folder_id ?? null,
      });
    }
    const api = useApi();
    const created = await api.rpc<SidebarSectionDto>(wid, bid, 'baseSectionCreate', payload);
    sections.value.push(created);
    if (created.entity_type !== 'folder') {
      activeSectionId.value = created.id;
    }
    return created;
  }

  async function renameSection(wid: string, bid: string, sectionId: string, title: string) {
    const api = useApi();
    const updated = await api.rpc<SidebarSectionDto>(wid, bid, 'baseSectionUpdate', {
      id: sectionId,
      title,
    });
    const idx = sections.value.findIndex((s) => s.id === sectionId);
    if (idx !== -1) sections.value[idx] = updated;
    return updated;
  }

  async function deleteSection(wid: string, bid: string, sectionId: string) {
    const sec = sections.value.find((s) => s.id === sectionId);
    if (sec?.entity_type === 'table' && sec.entity_id && tables.value.some((t) => t.id === sec.entity_id)) {
      await deleteTable(wid, bid, sec.entity_id);
      return;
    }
    const api = useApi();
    await api.rpc(wid, bid, 'baseSectionDelete', { id: sectionId });
    sections.value = sections.value.filter(
      (s) => s.id !== sectionId && s.parent_folder_id !== sectionId,
    );
    if (activeSectionId.value === sectionId) {
      activeSectionId.value = sections.value[0]?.id || null;
    }
  }

  async function updateBaseSettings(
    bid: string,
    patch: {
      title?: string;
      is_private?: boolean;
      data_display_json?: Partial<BaseDataDisplayConfig>;
      variables_json?: Record<string, string>;
    },
  ) {
    const api = useApi();
    const updated = await api.request<BaseDto>(`/api/v1/bases/${bid}`, {
      method: 'PATCH',
      body: patch,
    });
    currentBase.value = updated;
    return updated;
  }

  async function createApiToken(wid: string, bid: string | null, name: string) {
    const api = useApi();
    const created = await api.request<ApiTokenDto>(`/api/v1/workspaces/${wid}/tokens`, {
      method: 'POST',
      body: { name, base_id: bid },
    });
    apiTokens.value.unshift(created);
    return created;
  }

  async function revokeApiToken(wid: string, tokenId: string) {
    const api = useApi();
    await api.request(`/api/v1/workspaces/${wid}/tokens/${tokenId}`, { method: 'DELETE' });
    apiTokens.value = apiTokens.value.filter((t) => t.id !== tokenId);
  }

  // ---- PHASE 3: Views, View Folders, Bookmarks & Record Templates ----
  async function createView(
    wid: string,
    bid: string,
    tableId: string,
    payload: { title: string; type: AllViewType; lock_type?: 'collaborative' | 'locked' | 'personal'; folder_id?: string | null },
  ) {
    const api = useApi();
    const created = await api.request<ViewDto>(`/api/v1/tables/${tableId}/views`, {
      method: 'POST',
      body: payload,
    });
    await loadBase(wid, bid);
    selectView(created);
    return created;
  }

  async function duplicateView(wid: string, bid: string, viewId: string, title?: string) {
    const api = useApi();
    const created = await api.request<ViewDto>(`/api/v1/views/${viewId}/duplicate`, {
      method: 'POST',
      body: { title },
    });
    await loadBase(wid, bid);
    selectView(created);
    return created;
  }

  async function copyViewConfig(sourceViewId: string, targetViewId: string) {
    const api = useApi();
    return api.request(`/api/v1/views/${sourceViewId}/copy-config`, {
      method: 'POST',
      body: { targetViewId },
    });
  }

  async function createViewFolder(wid: string, bid: string, tableId: string, title: string) {
    const api = useApi();
    const created = await api.request<ViewFolderDto>(`/api/v1/tables/${tableId}/view-folders`, {
      method: 'POST',
      body: { title },
    });
    await loadBase(wid, bid);
    return created;
  }

  async function deleteViewFolder(wid: string, bid: string, folderId: string) {
    const api = useApi();
    await api.request(`/api/v1/view-folders/${folderId}`, { method: 'DELETE' });
    await loadBase(wid, bid);
  }

  async function updateViewFolder(
    wid: string,
    bid: string,
    folderId: string,
    patch: { title?: string; order_index?: number; is_collapsed?: boolean },
    reload = true,
  ) {
    const api = useApi();
    const updated = await api.request<ViewFolderDto>(`/api/v1/view-folders/${folderId}`, {
      method: 'PATCH',
      body: patch,
    });
    // Optimistically sync local table viewFolders immediately
    for (const tbl of tables.value) {
      const idx = (tbl.viewFolders || []).findIndex((f) => f.id === folderId);
      if (idx !== -1 && tbl.viewFolders) {
        tbl.viewFolders[idx] = { ...tbl.viewFolders[idx], ...updated };
      }
    }
    if (reload) await loadBase(wid, bid);
    return updated;
  }

  async function moveViewToFolder(wid: string, bid: string, viewId: string, folderId: string | null) {
    const api = useApi();
    const updated = await api.request<ViewDto>(`/api/v1/views/${viewId}`, {
      method: 'PATCH',
      body: { folder_id: folderId },
    });
    await loadBase(wid, bid);
    return updated;
  }

  async function loadBookmarks(baseId: string) {
    const api = useApi();
    bookmarks.value = await api.request<BookmarkDto[]>(`/api/v1/bookmarks?baseId=${baseId}`);
    return bookmarks.value;
  }

  async function toggleBookmark(payload: {
    workspace_id?: string | null;
    base_id: string;
    entity_type: 'table' | 'view' | 'base';
    entity_id: string;
    title: string;
  }) {
    const api = useApi();
    const existing = bookmarks.value.find(
      (b) => b.entity_type === payload.entity_type && b.entity_id === payload.entity_id,
    );
    if (existing) {
      await api.request(`/api/v1/bookmarks/${existing.id}`, { method: 'DELETE' });
      bookmarks.value = bookmarks.value.filter((b) => b.id !== existing.id);
      return false;
    }
    const created = await api.request<BookmarkDto>('/api/v1/bookmarks', {
      method: 'POST',
      body: payload,
    });
    bookmarks.value.unshift(created);
    return true;
  }

  async function deleteBookmark(id: string) {
    const api = useApi();
    await api.request(`/api/v1/bookmarks/${id}`, { method: 'DELETE' });
    bookmarks.value = bookmarks.value.filter((b) => b.id !== id);
  }

  async function loadRecordTemplates(tableId: string) {
    const api = useApi();
    recordTemplates.value = await api.request<RecordTemplateDto[]>(
      `/api/v1/tables/${tableId}/templates`,
    );
    return recordTemplates.value;
  }

  return {
    currentBase,
    sections,
    tables,
    relations,
    erdGraph,
    activeSectionId,
    activeSection,
    activeTable,
    activeViewId,
    activeView,
    activeViewType,
    bookmarks,
    recordTemplates,
    apiTokens,
    records,
    totalRecords,
    recordsLoading,
    searchQuery,
    loading,
    selectView,
    loadBase,
    createTable,
    deleteTable,
    createField,
    updateField,
    deleteField,
    bulkUpdateFields,
    createRelation,
    deleteRelation,
    fetchErd,
    fetchRecords,
    createRecord,
    updateRecord,
    deleteRecord,
    createSection,
    renameSection,
    deleteSection,
    updateBaseSettings,
    createApiToken,
    revokeApiToken,
    createView,
    duplicateView,
    copyViewConfig,
    createViewFolder,
    updateViewFolder,
    deleteViewFolder,
    moveViewToFolder,
    loadBookmarks,
    toggleBookmark,
    deleteBookmark,
    loadRecordTemplates,
  };
});
