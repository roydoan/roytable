import { defineStore } from 'pinia';
import type {
  RecordDto,
  ViewColorRuleDto,
  ViewDto,
  ViewFieldDto,
  ViewFilterDto,
  ViewGroupDto,
  ViewSortDto,
} from '@nc/shared';

export const useViewStore = defineStore('view', () => {
  const activeView = ref<ViewDto | null>(null);
  const viewFields = ref<ViewFieldDto[]>([]);
  const filters = ref<ViewFilterDto[]>([]);
  const sorts = ref<ViewSortDto[]>([]);
  const groups = ref<ViewGroupDto[]>([]);
  const colorRules = ref<ViewColorRuleDto[]>([]);

  const records = ref<RecordDto[]>([]);
  const totalRecords = ref(0);
  const rowColors = ref<Record<string, string>>({});
  const cellColors = ref<Record<string, Record<string, string>>>({});
  const aggregations = ref<Record<string, { type: string; value: number | string | null }>>({});
  const groupTree = ref<any[] | null>(null);
  const search = ref('');
  const loading = ref(false);

  async function loadViewConfig(viewId: string) {
    const api = useApi();
    const res = await api.request<{
      view: ViewDto;
      viewFields: ViewFieldDto[];
      filters: ViewFilterDto[];
      sorts: ViewSortDto[];
      groups: ViewGroupDto[];
      colorRules: ViewColorRuleDto[];
    }>(`/api/v1/views/${viewId}/config`);

    activeView.value = res.view;
    viewFields.value = res.viewFields || [];
    filters.value = res.filters || [];
    sorts.value = res.sorts || [];
    groups.value = res.groups || [];
    colorRules.value = res.colorRules || [];
    return res;
  }

  async function fetchViewRecords(baseId: string, tableId: string, viewId: string) {
    const api = useApi();
    loading.value = true;
    try {
      const qs = new URLSearchParams({ offset: '0', limit: '500' });
      if (search.value.trim()) qs.set('search', search.value.trim());

      const res = await api.request<{
        records: RecordDto[];
        pageInfo: { totalRows: number };
        meta: {
          rowColors: Record<string, string>;
          cellColors: Record<string, Record<string, string>>;
          aggregations: Record<string, { type: string; value: number | string | null }>;
          groups: any[] | null;
        };
      }>(`/api/v1/db/data/noco/${baseId}/${tableId}/views/${viewId}?${qs.toString()}`);

      records.value = res.records || [];
      totalRecords.value = res.pageInfo?.totalRows ?? records.value.length;
      rowColors.value = res.meta?.rowColors || {};
      cellColors.value = res.meta?.cellColors || {};
      aggregations.value = res.meta?.aggregations || {};
      groupTree.value = res.meta?.groups || null;
      return res;
    } finally {
      loading.value = false;
    }
  }

  async function refreshAll(baseId: string, tableId: string, viewId: string) {
    await loadViewConfig(viewId);
    await fetchViewRecords(baseId, tableId, viewId);
  }

  async function updateView(viewId: string, patch: Partial<ViewDto>) {
    const api = useApi();
    const updated = await api.request<ViewDto>(`/api/v1/views/${viewId}`, {
      method: 'PATCH',
      body: patch,
    });
    activeView.value = updated;
    return updated;
  }

  async function updateViewField(viewId: string, fieldId: string, patch: Partial<ViewFieldDto>) {
    const api = useApi();
    const updated = await api.request<ViewFieldDto>(`/api/v1/views/${viewId}/fields/${fieldId}`, {
      method: 'PATCH',
      body: patch,
    });
    const idx = viewFields.value.findIndex((vf) => vf.field_id === fieldId);
    if (idx !== -1) viewFields.value[idx] = updated;
    else viewFields.value.push(updated);
    return updated;
  }

  async function addFilter(baseId: string, tableId: string, viewId: string, payload: Record<string, any>) {
    const api = useApi();
    await api.request(`/api/v1/views/${viewId}/filters`, { method: 'POST', body: payload });
    await refreshAll(baseId, tableId, viewId);
  }

  async function updateFilter(baseId: string, tableId: string, viewId: string, id: string, patch: Record<string, any>) {
    const api = useApi();
    await api.request(`/api/v1/filters/${id}`, { method: 'PATCH', body: patch });
    await refreshAll(baseId, tableId, viewId);
  }

  async function deleteFilter(baseId: string, tableId: string, viewId: string, id: string) {
    const api = useApi();
    await api.request(`/api/v1/filters/${id}`, { method: 'DELETE' });
    await refreshAll(baseId, tableId, viewId);
  }

  async function addSort(baseId: string, tableId: string, viewId: string, field_id: string, direction: 'asc' | 'desc' = 'asc') {
    const api = useApi();
    await api.request(`/api/v1/views/${viewId}/sorts`, { method: 'POST', body: { field_id, direction } });
    await refreshAll(baseId, tableId, viewId);
  }

  async function updateSort(baseId: string, tableId: string, viewId: string, id: string, patch: Record<string, any>) {
    const api = useApi();
    await api.request(`/api/v1/sorts/${id}`, { method: 'PATCH', body: patch });
    await refreshAll(baseId, tableId, viewId);
  }

  async function deleteSort(baseId: string, tableId: string, viewId: string, id: string) {
    const api = useApi();
    await api.request(`/api/v1/sorts/${id}`, { method: 'DELETE' });
    await refreshAll(baseId, tableId, viewId);
  }

  async function addGroup(baseId: string, tableId: string, viewId: string, field_id: string, direction: 'asc' | 'desc' = 'asc') {
    const api = useApi();
    await api.request(`/api/v1/views/${viewId}/groups`, { method: 'POST', body: { field_id, direction } });
    await refreshAll(baseId, tableId, viewId);
  }

  async function updateGroup(baseId: string, tableId: string, viewId: string, id: string, patch: Record<string, any>) {
    const api = useApi();
    await api.request(`/api/v1/groups/${id}`, { method: 'PATCH', body: patch });
    await refreshAll(baseId, tableId, viewId);
  }

  async function deleteGroup(baseId: string, tableId: string, viewId: string, id: string) {
    const api = useApi();
    await api.request(`/api/v1/groups/${id}`, { method: 'DELETE' });
    await refreshAll(baseId, tableId, viewId);
  }

  async function addColorRule(baseId: string, tableId: string, viewId: string, payload: Record<string, any>) {
    const api = useApi();
    await api.request(`/api/v1/views/${viewId}/color-rules`, { method: 'POST', body: payload });
    await refreshAll(baseId, tableId, viewId);
  }

  async function deleteColorRule(baseId: string, tableId: string, viewId: string, id: string) {
    const api = useApi();
    await api.request(`/api/v1/color-rules/${id}`, { method: 'DELETE' });
    await refreshAll(baseId, tableId, viewId);
  }

  function applyRealtimeRecord(event: 'record:created' | 'record:updated' | 'record:deleted', payload: any) {
    if (event === 'record:created' && payload?.record) {
      if (!records.value.some((r) => String(r.id) === String(payload.record.id))) {
        records.value = [...records.value, payload.record];
        totalRecords.value += 1;
      }
    } else if (event === 'record:updated' && payload?.record) {
      const idx = records.value.findIndex((r) => String(r.id) === String(payload.record.id));
      if (idx !== -1) {
        const next = [...records.value];
        next[idx] = payload.record;
        records.value = next;
      }
    } else if (event === 'record:deleted' && payload?.rowId !== undefined) {
      const before = records.value.length;
      records.value = records.value.filter((r) => String(r.id) !== String(payload.rowId));
      if (records.value.length < before) totalRecords.value = Math.max(0, totalRecords.value - 1);
    }
  }

  return {
    activeView,
    viewFields,
    filters,
    sorts,
    groups,
    colorRules,
    records,
    totalRecords,
    rowColors,
    cellColors,
    aggregations,
    groupTree,
    search,
    loading,
    loadViewConfig,
    fetchViewRecords,
    refreshAll,
    updateView,
    updateViewField,
    addFilter,
    updateFilter,
    deleteFilter,
    addSort,
    updateSort,
    deleteSort,
    addGroup,
    updateGroup,
    deleteGroup,
    addColorRule,
    deleteColorRule,
    applyRealtimeRecord,
  };
});
