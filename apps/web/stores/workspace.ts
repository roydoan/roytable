import { defineStore } from 'pinia';
import type { BaseDto, WorkspaceDto, WorkspaceMemberDto, WorkspaceRole } from '@nc/shared';

export const useWorkspaceStore = defineStore('workspace', () => {
  const workspaces = ref<WorkspaceDto[]>([]);
  const currentWorkspace = ref<WorkspaceDto | null>(null);
  const bases = ref<BaseDto[]>([]);
  const allBases = ref<BaseDto[]>([]);
  const trashedBases = ref<BaseDto[]>([]);
  const members = ref<WorkspaceMemberDto[]>([]);
  const loading = ref(false);

  const starredBases = computed(() => allBases.value.filter((b) => Boolean(b.is_starred)));
  const starredWorkspaces = computed(() => workspaces.value.filter((w) => Boolean(w.is_starred)));

  async function fetchWorkspaces() {
    const api = useApi();
    loading.value = true;
    try {
      const list = await api.request<WorkspaceDto[]>('/api/v1/workspaces');
      workspaces.value = list;
      return list;
    } finally {
      loading.value = false;
    }
  }

  async function fetchAllBases() {
    const api = useApi();
    const list = await api.request<BaseDto[]>('/api/v1/bases');
    allBases.value = list;
    return list;
  }

  async function fetchTrashedBases() {
    const api = useApi();
    const list = await api.request<BaseDto[]>('/api/v1/bases/trash');
    trashedBases.value = list;
    return list;
  }

  async function loadWorkspace(wid: string) {
    const api = useApi();
    loading.value = true;
    try {
      const [ws, wsBases] = await Promise.all([
        api.request<WorkspaceDto>(`/api/v1/workspaces/${wid}`),
        api.request<BaseDto[]>(`/api/v1/workspaces/${wid}/bases`),
      ]);
      currentWorkspace.value = ws;
      bases.value = wsBases;
      return { ws, bases: wsBases };
    } finally {
      loading.value = false;
    }
  }

  async function createWorkspace(title: string) {
    const api = useApi();
    const created = await api.request<WorkspaceDto>('/api/v1/workspaces', {
      method: 'POST',
      body: { title },
    });
    workspaces.value.push(created);
    return created;
  }

  async function updateWorkspace(
    wid: string,
    payload: { title?: string; is_starred?: boolean; logo_url?: string },
  ) {
    const api = useApi();
    const updated = await api.request<WorkspaceDto>(`/api/v1/workspaces/${wid}`, {
      method: 'PATCH',
      body: payload,
    });
    workspaces.value = workspaces.value.map((w) => (w.id === wid ? { ...w, ...updated } : w));
    if (currentWorkspace.value?.id === wid) {
      currentWorkspace.value = { ...currentWorkspace.value, ...updated };
    }
    return updated;
  }

  async function deleteWorkspace(wid: string) {
    const api = useApi();
    await api.request(`/api/v1/workspaces/${wid}`, { method: 'DELETE' });
    workspaces.value = workspaces.value.filter((w) => w.id !== wid);
    allBases.value = allBases.value.filter((b) => b.workspace_id !== wid);
    trashedBases.value = trashedBases.value.filter((b) => b.workspace_id !== wid);
    if (currentWorkspace.value?.id === wid) {
      currentWorkspace.value = workspaces.value[0] || null;
    }
  }

  async function createBase(
    wid: string,
    payload: { title: string; icon?: string; color?: string; is_private?: boolean },
  ) {
    const api = useApi();
    const created = await api.request<BaseDto>(`/api/v1/workspaces/${wid}/bases`, {
      method: 'POST',
      body: payload,
    });
    const wsTitle = workspaces.value.find((w) => w.id === wid)?.title || currentWorkspace.value?.title;
    const enriched = { ...created, workspace_title: wsTitle };
    bases.value.unshift(enriched);
    allBases.value.unshift(enriched);
    if (currentWorkspace.value && currentWorkspace.value.id === wid) {
      currentWorkspace.value.bases_count = (currentWorkspace.value.bases_count || 0) + 1;
    }
    return enriched;
  }

  async function updateBase(
    bid: string,
    payload: {
      title?: string;
      workspace_id?: string;
      icon?: string;
      color?: string;
      is_private?: boolean;
      is_starred?: boolean;
    },
  ) {
    const api = useApi();
    const updated = await api.request<BaseDto>(`/api/v1/bases/${bid}`, {
      method: 'PATCH',
      body: payload,
    });
    const targetWsTitle =
      workspaces.value.find((w) => w.id === updated.workspace_id)?.title || updated.workspace_title;
    const merged = { ...updated, workspace_title: targetWsTitle };
    allBases.value = allBases.value.map((b) => (b.id === bid ? { ...b, ...merged } : b));
    if (currentWorkspace.value && updated.workspace_id !== currentWorkspace.value.id) {
      bases.value = bases.value.filter((b) => b.id !== bid);
    } else {
      bases.value = bases.value.map((b) => (b.id === bid ? { ...b, ...merged } : b));
    }
    return merged;
  }

  async function duplicateBase(bid: string) {
    const api = useApi();
    const created = await api.request<BaseDto>(`/api/v1/bases/${bid}/duplicate`, {
      method: 'POST',
    });
    const wsTitle =
      workspaces.value.find((w) => w.id === created.workspace_id)?.title ||
      currentWorkspace.value?.title;
    const enriched = { ...created, workspace_title: wsTitle };
    if (currentWorkspace.value?.id === created.workspace_id) {
      bases.value.unshift(enriched);
    }
    allBases.value.unshift(enriched);
    return enriched;
  }

  async function deleteBase(bid: string) {
    const api = useApi();
    const target =
      bases.value.find((b) => b.id === bid) || allBases.value.find((b) => b.id === bid) || null;
    await api.request(`/api/v1/bases/${bid}`, { method: 'DELETE' });
    bases.value = bases.value.filter((b) => b.id !== bid);
    allBases.value = allBases.value.filter((b) => b.id !== bid);
    if (target) {
      trashedBases.value.unshift({ ...target, deleted_at: new Date().toISOString() });
    }
  }

  async function restoreBase(bid: string) {
    const api = useApi();
    const restored = await api.request<BaseDto>(`/api/v1/bases/${bid}/restore`, {
      method: 'POST',
    });
    trashedBases.value = trashedBases.value.filter((b) => b.id !== bid);
    const wsTitle = workspaces.value.find((w) => w.id === restored.workspace_id)?.title;
    const enriched = { ...restored, workspace_title: wsTitle };
    if (!allBases.value.some((b) => b.id === bid)) {
      allBases.value.unshift(enriched);
    }
    if (
      currentWorkspace.value?.id === restored.workspace_id &&
      !bases.value.some((b) => b.id === bid)
    ) {
      bases.value.unshift(enriched);
    }
    return enriched;
  }

  async function permanentDeleteBase(bid: string) {
    const api = useApi();
    await api.request(`/api/v1/bases/${bid}/permanent`, { method: 'DELETE' });
    trashedBases.value = trashedBases.value.filter((b) => b.id !== bid);
  }

  async function fetchMembers(wid: string) {
    const api = useApi();
    const list = await api.request<WorkspaceMemberDto[]>(`/api/v1/workspaces/${wid}/members`);
    members.value = list;
    return list;
  }

  async function addMember(wid: string, email: string, role: WorkspaceRole = 'editor') {
    const api = useApi();
    const created = await api.request<WorkspaceMemberDto>(`/api/v1/workspaces/${wid}/members`, {
      method: 'POST',
      body: { email, role },
    });
    members.value.push(created);
    return created;
  }

  async function removeMember(wid: string, memberId: string) {
    const api = useApi();
    await api.request(`/api/v1/workspaces/${wid}/members/${memberId}`, { method: 'DELETE' });
    members.value = members.value.filter((m) => m.id !== memberId);
  }

  return {
    workspaces,
    currentWorkspace,
    bases,
    allBases,
    trashedBases,
    starredBases,
    starredWorkspaces,
    members,
    loading,
    fetchWorkspaces,
    fetchAllBases,
    fetchTrashedBases,
    loadWorkspace,
    createWorkspace,
    updateWorkspace,
    deleteWorkspace,
    createBase,
    updateBase,
    duplicateBase,
    deleteBase,
    restoreBase,
    permanentDeleteBase,
    fetchMembers,
    addMember,
    removeMember,
  };
});
