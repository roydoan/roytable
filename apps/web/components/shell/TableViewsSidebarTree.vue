<template>
  <div class="space-y-0.5 py-0.5 select-none">
    <!-- View Sections (Collapsible, Inline Rename, Drag-and-Drop Target, Context Menu) -->
    <div
      v-for="vf in viewFolders"
      :key="vf.id"
      class="nc-view-section space-y-0.5 rounded-[6px] transition-colors"
      :style="
        dragOverSectionId === vf.id
          ? { backgroundColor: 'rgba(22, 110, 225, 0.10)', outline: '1.5px dashed #166EE1' }
          : {}
      "
      @dragover.prevent="onSectionDragOver(vf.id)"
      @dragleave="onSectionDragLeave(vf.id)"
      @drop.prevent="onDropToSection(vf.id)"
    >
      <div
        class="nc-view-section-header group h-[36px] px-2 rounded-[6px] flex items-center justify-between gap-1 text-[13.5px] cursor-pointer hover:bg-[var(--nc-hover-bg)]"
        :style="{ color: 'var(--nc-text-primary)' }"
        @click="editingSectionId !== vf.id && toggleSectionCollapse(vf)"
        @contextmenu.prevent="(e) => openSectionContextMenu(e, vf)"
      >
        <span class="flex items-center gap-1.5 min-w-0 flex-1 font-medium">
          <ChevronRight v-if="isSectionCollapsed(vf)" class="w-3.5 h-3.5 shrink-0 opacity-65" />
          <ChevronDown v-else class="w-3.5 h-3.5 shrink-0 opacity-65" />

          <input
            v-if="editingSectionId === vf.id"
            :ref="(el) => setInlineInputRef(vf.id, el as HTMLInputElement | null)"
            v-model="editingSectionTitle"
            type="text"
            class="nc-section-inline-input flex-1 min-w-0 h-[26px] px-1.5 rounded border border-[#166EE1] bg-[var(--nc-bg-elevated)] text-[13px] font-medium outline-none"
            :style="{ color: 'var(--nc-text-primary)' }"
            @click.stop
            @keydown.enter.prevent="commitSectionRename(vf.id)"
            @keydown.escape.prevent="cancelSectionRename"
            @blur="commitSectionRename(vf.id)"
          />
          <span v-else class="truncate">{{ vf.title }}</span>
        </span>

        <span
          v-if="editingSectionId !== vf.id"
          class="hidden group-hover:flex items-center gap-0.5 shrink-0"
        >
          <button
            type="button"
            class="nc-section-more-btn w-6 h-6 rounded border-0 bg-transparent hover:bg-black/5 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer opacity-70 hover:opacity-100"
            :title="$t('viewSections.sectionActions')"
            @click.stop="(e) => openSectionContextMenu(e, vf)"
          >
            <MoreHorizontal class="w-3.5 h-3.5" />
          </button>
          <span
            class="w-5 h-6 flex items-center justify-center opacity-50 cursor-grab"
            :title="$t('viewSections.dragSection')"
            @click.stop
          >
            <GripVertical class="w-3.5 h-3.5" />
          </span>
        </span>
      </div>

      <!-- Views inside expanded Section -->
      <div v-if="!isSectionCollapsed(vf)" class="pl-4 space-y-0.5">
        <button
          v-for="vw in viewsInFolder(vf.id)"
          :key="vw.id"
          type="button"
          draggable="true"
          class="nc-sidebar-view-item w-full h-[32px] px-2.5 rounded-[6px] border-0 flex items-center justify-between gap-2 text-[13.5px] font-medium cursor-pointer transition-colors"
          :style="viewItemStyle(vw)"
          @dragstart="onViewDragStart(vw.id)"
          @dragend="onViewDragEnd"
          @click="baseStore.selectView(vw)"
          @contextmenu.prevent="(e) => openViewContextMenu(e, vw)"
        >
          <span class="flex items-center gap-2 min-w-0">
            <component
              :is="iconForViewType(vw.type)"
              class="w-[16px] h-[16px] shrink-0"
              :style="{ color: colorForViewType(vw.type) }"
            />
            <span class="truncate">{{ vw.title }}</span>
          </span>
          <a-tooltip
            v-if="vw.lock_type === 'locked'"
            :title="viewLockTooltip(vw)"
            placement="right"
          >
            <Lock class="nc-view-lock-icon w-3.5 h-3.5 shrink-0 opacity-70" />
          </a-tooltip>
        </button>
        <div
          v-if="viewsInFolder(vf.id).length === 0"
          class="px-2.5 py-1 text-[11.5px] opacity-50 italic"
        >
          {{ $t('viewSections.emptyHint') }}
        </div>
      </div>
    </div>

    <!-- Root Views (Ungrouped) Drop Target -->
    <div
      class="space-y-0.5 rounded-[6px] transition-colors min-h-[24px]"
      :class="{ 'pt-1': viewFolders.length > 0 && rootViews.length > 0 }"
      :style="
        dragOverRoot
          ? { backgroundColor: 'rgba(22, 110, 225, 0.08)', outline: '1.5px dashed #166EE1' }
          : {}
      "
      @dragover.prevent="draggingViewId && (dragOverRoot = true)"
      @dragleave="dragOverRoot = false"
      @drop.prevent="onDropToRoot"
    >
      <button
        v-for="vw in rootViews"
        :key="vw.id"
        type="button"
        draggable="true"
        class="nc-sidebar-view-item w-full h-[32px] px-2.5 rounded-[6px] border-0 flex items-center justify-between gap-2 text-[13.5px] font-medium cursor-pointer transition-colors"
        :style="viewItemStyle(vw)"
        @dragstart="onViewDragStart(vw.id)"
        @dragend="onViewDragEnd"
        @click="baseStore.selectView(vw)"
        @contextmenu.prevent="(e) => openViewContextMenu(e, vw)"
      >
        <span class="flex items-center gap-2 min-w-0">
          <component
            :is="iconForViewType(vw.type)"
            class="w-[16px] h-[16px] shrink-0"
            :style="{ color: colorForViewType(vw.type) }"
          />
          <span class="truncate">{{ vw.title }}</span>
        </span>
        <a-tooltip
          v-if="vw.lock_type === 'locked'"
          :title="viewLockTooltip(vw)"
          placement="right"
        >
          <Lock class="nc-view-lock-icon w-3.5 h-3.5 shrink-0 opacity-70" />
        </a-tooltip>
      </button>
    </div>

    <!-- Rename View Modal -->
    <a-modal
      v-model:open="renameViewModalOpen"
      :title="$t('contextMenu.renameView')"
      :confirm-loading="renamingView"
      centered
      @ok="handleRenameView"
    >
      <div class="py-2">
        <a-input
          v-model:value="renameViewTitle"
          @press-enter="handleRenameView"
        />
      </div>
    </a-modal>

    <!-- Lock View Modal (triggered from sidebar context menu) -->
    <a-modal
      v-model:open="lockModalOpen"
      :title="$t('lockedView.modalTitle')"
      :width="460"
      :confirm-loading="lockingView"
      :ok-text="$t('lockedView.lockButton')"
      :cancel-text="$t('common.cancel')"
      centered
      @ok="confirmLockViewFromSidebar"
    >
      <div class="space-y-3 py-2 text-[13px]">
        <p class="m-0 opacity-80">{{ $t('lockedView.modalDesc') }}</p>
        <div class="space-y-1.5">
          <label class="block text-[12px] opacity-75">{{ $t('lockedView.reasonLabel') }}</label>
          <a-textarea
            v-model:value="lockReasonInput"
            :rows="3"
            :placeholder="$t('lockedView.reasonPlaceholder')"
          />
        </div>
      </div>
    </a-modal>

    <!-- Context Menu (shared for Section & View items) -->
    <ShellContextMenu
      :open="ctxMenu.open"
      :x="ctxMenu.x"
      :y="ctxMenu.y"
      :width="240"
      :items="ctxMenu.items"
      @close="ctxMenu.open = false"
    />
  </div>
</template>

<script setup lang="ts">
import {
  Calendar,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  FolderInput,
  FolderMinus,
  FormInput,
  GanttChart,
  GripVertical,
  Kanban,
  LayoutGrid,
  ListTree,
  Lock,
  LockOpen,
  MapPin,
  Minimize2,
  MoreHorizontal,
  Pencil,
  Printer,
  SlidersHorizontal,
  Table2,
  Trash2,
} from 'lucide-vue-next';
import type { ViewDto, ViewFolderDto } from '@nc/shared';
import type { AllViewType } from '~/stores/base';
import type { ContextMenuItem } from '~/components/shell/ContextMenu.vue';
import { Modal, message } from 'ant-design-vue';

const props = defineProps<{
  wid: string;
  bid: string;
  tableId: string;
  searchQuery?: string;
}>();

const { t } = useI18n();
const api = useApi();
const authStore = useAuthStore();
const baseStore = useBaseStore();
const viewStore = useViewStore();

const collapsedMap = ref<Record<string, boolean>>({});
const editingSectionId = ref<string | null>(null);
const editingSectionTitle = ref('');
const inlineInputRefs = new Map<string, HTMLInputElement>();

const draggingViewId = ref<string | null>(null);
const dragOverSectionId = ref<string | null>(null);
const dragOverRoot = ref(false);

const renameViewModalOpen = ref(false);
const renameViewTarget = ref<ViewDto | null>(null);
const renameViewTitle = ref('');
const renamingView = ref(false);

const lockModalOpen = ref(false);
const lockTargetView = ref<ViewDto | null>(null);
const lockReasonInput = ref('');
const lockingView = ref(false);

const ctxMenu = reactive<{ open: boolean; x: number; y: number; items: ContextMenuItem[] }>({
  open: false,
  x: 0,
  y: 0,
  items: [],
});

const table = computed(() => baseStore.tables.find((tb) => tb.id === props.tableId));
const allViews = computed(() => {
  const list = table.value?.views || [];
  const q = (props.searchQuery || '').trim().toLowerCase();
  if (!q) return list;
  return list.filter((v) => v.title.toLowerCase().includes(q));
});
const viewFolders = computed(() => table.value?.viewFolders || []);
const rootViews = computed(() => allViews.value.filter((v) => !v.folder_id));

// Sync initial collapsed state from persisted PostgreSQL is_collapsed column
watch(
  viewFolders,
  (folders) => {
    for (const vf of folders) {
      if (collapsedMap.value[vf.id] === undefined) {
        collapsedMap.value[vf.id] = Boolean(vf.is_collapsed);
      }
    }
  },
  { immediate: true, deep: true },
);

function setInlineInputRef(id: string, el: HTMLInputElement | null) {
  if (el) inlineInputRefs.set(id, el);
  else inlineInputRefs.delete(id);
}

function isSectionCollapsed(vf: ViewFolderDto): boolean {
  if (collapsedMap.value[vf.id] !== undefined) return collapsedMap.value[vf.id];
  return Boolean(vf.is_collapsed);
}

async function toggleSectionCollapse(vf: ViewFolderDto) {
  const next = !isSectionCollapsed(vf);
  collapsedMap.value[vf.id] = next;
  try {
    await baseStore.updateViewFolder(props.wid, props.bid, vf.id, { is_collapsed: next }, false);
  } catch {
    // Non-fatal
  }
}

async function collapseAllSections() {
  for (const vf of viewFolders.value) {
    collapsedMap.value[vf.id] = true;
    await baseStore
      .updateViewFolder(props.wid, props.bid, vf.id, { is_collapsed: true }, false)
      .catch(() => {});
  }
}

function startRenameSection(vf: ViewFolderDto) {
  editingSectionId.value = vf.id;
  editingSectionTitle.value = vf.title;
  nextTick(() => {
    const el = inlineInputRefs.get(vf.id);
    if (el) {
      el.focus();
      el.select();
    }
  });
}

async function commitSectionRename(folderId: string) {
  if (editingSectionId.value !== folderId) return;
  const title = editingSectionTitle.value.trim();
  editingSectionId.value = null;
  if (!title) return;
  try {
    await baseStore.updateViewFolder(props.wid, props.bid, folderId, { title }, true);
  } catch (err: any) {
    message.error(err?.data?.message || 'Failed to rename section');
  }
}

function cancelSectionRename() {
  editingSectionId.value = null;
}

async function createInlineSection() {
  try {
    const defaultTitle = t('viewSections.defaultName');
    const created = await baseStore.createViewFolder(props.wid, props.bid, props.tableId, defaultTitle);
    if (created?.id) {
      collapsedMap.value[created.id] = false;
      startRenameSection(created);
    }
  } catch (err: any) {
    message.error(err?.data?.message || 'Failed to create section');
  }
}

async function deleteSection(vf: ViewFolderDto) {
  try {
    await baseStore.deleteViewFolder(props.wid, props.bid, vf.id);
    message.success(t('viewSections.deletedKeepViews'));
  } catch (err: any) {
    message.error(err?.data?.message || 'Failed to delete section');
  }
}

function openSectionContextMenu(e: MouseEvent, vf: ViewFolderDto) {
  ctxMenu.x = e.clientX;
  ctxMenu.y = e.clientY;
  ctxMenu.items = [
    {
      key: 'collapse-all',
      label: t('viewSections.collapseAll'),
      icon: Minimize2,
      onClick: () => collapseAllSections(),
    },
    {
      key: 'rename-section',
      label: t('viewSections.renameSection'),
      icon: Pencil,
      onClick: () => startRenameSection(vf),
    },
    { key: 'div-sec', divider: true },
    {
      key: 'delete-section',
      label: t('viewSections.deleteSection'),
      icon: Trash2,
      danger: true,
      onClick: () => deleteSection(vf),
    },
  ];
  ctxMenu.open = true;
}

function onViewDragStart(viewId: string) {
  draggingViewId.value = viewId;
}

function onViewDragEnd() {
  draggingViewId.value = null;
  dragOverSectionId.value = null;
  dragOverRoot.value = false;
}

function onSectionDragOver(folderId: string) {
  if (!draggingViewId.value) return;
  dragOverSectionId.value = folderId;
  dragOverRoot.value = false;
}

function onSectionDragLeave(folderId: string) {
  if (dragOverSectionId.value === folderId) dragOverSectionId.value = null;
}

async function onDropToSection(folderId: string) {
  const viewId = draggingViewId.value;
  onViewDragEnd();
  if (!viewId) return;
  try {
    collapsedMap.value[folderId] = false;
    await baseStore.moveViewToFolder(props.wid, props.bid, viewId, folderId);
  } catch (err: any) {
    message.error(err?.data?.message || 'Failed to move view');
  }
}

async function onDropToRoot() {
  const viewId = draggingViewId.value;
  onViewDragEnd();
  if (!viewId) return;
  try {
    await baseStore.moveViewToFolder(props.wid, props.bid, viewId, null);
  } catch (err: any) {
    message.error(err?.data?.message || 'Failed to move view');
  }
}

function viewsInFolder(folderId: string) {
  return allViews.value.filter((v) => v.folder_id === folderId);
}

function viewLockTooltip(vw: ViewDto): string {
  const reason = String((vw.meta_json as any)?.lockReason || '').trim();
  return reason
    ? `${t('lockedView.lockedTooltipWithReason', { reason })}`
    : t('lockedView.lockedTooltipDefault');
}

const allViewTypes: Array<{
  type: AllViewType;
  labelKey: string;
  icon: any;
  color: string;
  defaultName: string;
}> = [
  { type: 'grid', labelKey: 'shell.sidebar.gridView', icon: Table2, color: 'var(--at-view-grid)', defaultName: 'Grid View' },
  { type: 'gallery', labelKey: 'shell.sidebar.galleryView', icon: LayoutGrid, color: 'var(--at-view-gallery)', defaultName: 'Gallery View' },
  { type: 'kanban', labelKey: 'shell.sidebar.kanbanView', icon: Kanban, color: 'var(--at-view-kanban)', defaultName: 'Kanban View' },
  { type: 'calendar', labelKey: 'shell.sidebar.calendarView', icon: Calendar, color: 'var(--at-view-calendar)', defaultName: 'Calendar View' },
  { type: 'map', labelKey: 'shell.sidebar.mapView', icon: MapPin, color: 'var(--at-view-map)', defaultName: 'Map View' },
  { type: 'timeline', labelKey: 'shell.sidebar.timelineView', icon: SlidersHorizontal, color: 'var(--at-view-timeline)', defaultName: 'Timeline View' },
  { type: 'gantt', labelKey: 'shell.sidebar.ganttView', icon: GanttChart, color: 'var(--at-view-gantt)', defaultName: 'Gantt View' },
  { type: 'list', labelKey: 'shell.sidebar.listView', icon: ListTree, color: 'var(--at-view-list)', defaultName: 'List View' },
  { type: 'form', labelKey: 'shell.sidebar.formView', icon: FormInput, color: 'var(--at-view-form)', defaultName: 'Form View' },
];

function iconForViewType(type: string) {
  return allViewTypes.find((x) => x.type === type)?.icon || Table2;
}

function colorForViewType(type: string) {
  return allViewTypes.find((x) => x.type === type)?.color || 'var(--at-view-grid)';
}

function viewItemStyle(vw: ViewDto) {
  const isActive = baseStore.activeView?.id === vw.id;
  return isActive
    ? {
        backgroundColor: authStore.resolvedDark
          ? 'rgba(22, 110, 225, 0.22)'
          : 'rgba(22, 110, 225, 0.08)',
        color: 'var(--nc-text-primary)',
        fontWeight: 600,
      }
    : { backgroundColor: 'transparent', color: 'var(--nc-text-secondary)' };
}

async function unlockViewDirectly(vw: ViewDto) {
  try {
    await viewStore.updateView(vw.id, {
      lock_type: 'collaborative',
      meta_json: { ...((vw.meta_json as any) || {}), lockReason: '' },
    } as any);
    await baseStore.loadBase(props.wid, props.bid);
    if (viewStore.activeView?.id === vw.id) {
      await viewStore.loadViewConfig(vw.id);
    }
    message.success(t('lockedView.unlockedSuccess'));
  } catch (err: any) {
    message.error(err?.data?.message || 'Failed to unlock view');
  }
}

async function confirmLockViewFromSidebar() {
  const vw = lockTargetView.value;
  if (!vw) return;
  lockingView.value = true;
  try {
    await viewStore.updateView(vw.id, {
      lock_type: 'locked',
      meta_json: {
        ...((vw.meta_json as any) || {}),
        lockReason: lockReasonInput.value.trim(),
      },
    } as any);
    await baseStore.loadBase(props.wid, props.bid);
    if (viewStore.activeView?.id === vw.id) {
      await viewStore.loadViewConfig(vw.id);
    }
    lockModalOpen.value = false;
    message.success(t('lockedView.lockedSuccess'));
  } catch (err: any) {
    message.error(err?.data?.message || 'Failed to lock view');
  } finally {
    lockingView.value = false;
  }
}

function openViewContextMenu(e: MouseEvent, vw: ViewDto) {
  const isLocked = vw.lock_type === 'locked';
  const canDelete = (table.value?.views?.length || 0) > 1;
  const items: ContextMenuItem[] = [];

  if (isLocked) {
    items.push({
      key: 'unlock',
      label: t('lockedView.unlockAction'),
      icon: LockOpen,
      onClick: () => unlockViewDirectly(vw),
    });
  } else {
    items.push({
      key: 'lock',
      label: t('lockedView.lockAction'),
      icon: Lock,
      onClick: () => {
        lockTargetView.value = vw;
        lockReasonInput.value = String((vw.meta_json as any)?.lockReason || '');
        lockModalOpen.value = true;
      },
    });
    items.push({
      key: 'rename',
      label: t('contextMenu.renameView'),
      icon: Pencil,
      onClick: () => {
        renameViewTarget.value = vw;
        renameViewTitle.value = vw.title;
        renameViewModalOpen.value = true;
      },
    });
  }

  items.push({
    key: 'duplicate',
    label: t('contextMenu.duplicateView'),
    icon: Copy,
    onClick: async () => {
      try {
        await baseStore.duplicateView(props.wid, props.bid, vw.id, `${vw.title} Copy`);
        message.success(t('contextMenu.duplicateView'));
      } catch (err: any) {
        message.error(err?.data?.message || 'Failed to duplicate view');
      }
    },
  });

  // Move to section options (reliable fallback alongside drag-and-drop)
  if (viewFolders.value.length > 0 || vw.folder_id) {
    items.push({ key: 'div-move', divider: true });
    for (const vf of viewFolders.value) {
      if (vf.id === vw.folder_id) continue;
      items.push({
        key: `move-to-${vf.id}`,
        label: `${t('viewSections.moveToPrefix')} ${vf.title}`,
        icon: FolderInput,
        onClick: async () => {
          collapsedMap.value[vf.id] = false;
          await baseStore.moveViewToFolder(props.wid, props.bid, vw.id, vf.id);
        },
      });
    }
    if (vw.folder_id) {
      items.push({
        key: 'move-to-root',
        label: t('viewSections.removeFromSection'),
        icon: FolderMinus,
        onClick: async () => {
          await baseStore.moveViewToFolder(props.wid, props.bid, vw.id, null);
        },
      });
    }
  }

  items.push({ key: 'div-exp', divider: true });
  items.push(
    {
      key: 'export-csv',
      label: t('contextMenu.exportCsv'),
      icon: Download,
      onClick: () => downloadTableExport('csv', vw.title),
    },
    {
      key: 'print',
      label: t('contextMenu.printView'),
      icon: Printer,
      onClick: () => {
        if (import.meta.client) window.print();
      },
    },
  );

  if (!isLocked) {
    items.push({ key: 'div-del', divider: true });
    items.push({
      key: 'delete',
      label: t('contextMenu.deleteView'),
      icon: Trash2,
      danger: true,
      disabled: !canDelete,
      onClick: () => {
        Modal.confirm({
          title: `${t('contextMenu.deleteView')} "${vw.title}"?`,
          okText: t('common.delete'),
          okButtonProps: { danger: true },
          onOk: async () => {
            await api.del(`/api/v1/views/${vw.id}`);
            await baseStore.loadBase(props.wid, props.bid);
            message.success(t('common.delete'));
          },
        });
      },
    });
  }

  ctxMenu.x = e.clientX;
  ctxMenu.y = e.clientY;
  ctxMenu.items = items;
  ctxMenu.open = true;
}

async function downloadTableExport(fmt: 'csv' | 'xlsx' | 'pdf', viewTitle: string) {
  try {
    const qs = fmt === 'pdf' ? 'format=pdf&orientation=landscape' : `format=${fmt}`;
    const url = `${api.apiBase}/api/v1/bases/${props.bid}/tables/${props.tableId}/export?${qs}`;
    const res = await fetch(url, {
      headers: authStore.token ? { Authorization: `Bearer ${authStore.token}` } : {},
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const blob = await res.blob();
    const objUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objUrl;
    a.download = `${viewTitle || 'export'}.${fmt}`;
    a.click();
    URL.revokeObjectURL(objUrl);
  } catch {
    message.error('Export failed');
  }
}

async function handleRenameView() {
  if (!renameViewTarget.value || !renameViewTitle.value.trim()) return;
  renamingView.value = true;
  try {
    await viewStore.updateView(renameViewTarget.value.id, { title: renameViewTitle.value.trim() });
    await baseStore.loadBase(props.wid, props.bid);
    renameViewModalOpen.value = false;
  } catch (err: any) {
    message.error(err?.data?.message || 'Failed to rename view');
  } finally {
    renamingView.value = false;
  }
}

defineExpose({
  createInlineSection,
});
</script>
