<template>
  <div class="space-y-0.5 py-0.5">
    <!-- View Folders -->
    <div v-for="vf in viewFolders" :key="vf.id" class="space-y-0.5">
      <div
        class="group h-[36px] px-2.5 rounded-[6px] flex items-center justify-between text-[13.5px] cursor-pointer hover:bg-[var(--nc-hover-bg)]"
        :style="{ color: 'var(--nc-text-secondary)' }"
        @click="collapsed[vf.id] = !collapsed[vf.id]"
      >
        <span class="flex items-center gap-2 min-w-0 font-medium">
          <ChevronRight v-if="collapsed[vf.id]" class="w-3.5 h-3.5 shrink-0 opacity-60" />
          <ChevronDown v-else class="w-3.5 h-3.5 shrink-0 opacity-60" />
          <Folder class="w-4 h-4 shrink-0 text-[#166EE1]" />
          <span class="truncate">{{ vf.title }}</span>
        </span>
        <button
          type="button"
          class="hidden group-hover:flex w-5 h-5 rounded border-0 bg-transparent items-center justify-center cursor-pointer"
          @click.stop="deleteFolder(vf.id)"
        >
          <Trash2 class="w-3 h-3" />
        </button>
      </div>
      <div v-if="!collapsed[vf.id]" class="pl-4 space-y-0.5">
        <button
          v-for="vw in viewsInFolder(vf.id)"
          :key="vw.id"
          type="button"
          class="w-full h-[36px] px-2.5 rounded-[6px] border-0 flex items-center justify-between gap-2 text-[13.5px] font-medium cursor-pointer transition-colors"
          :style="viewItemStyle(vw)"
          @click="baseStore.selectView(vw)"
          @contextmenu.prevent="(e) => openViewContextMenu(e, vw)"
        >
          <span class="flex items-center gap-2.5 min-w-0">
            <component :is="iconForViewType(vw.type)" class="w-[17px] h-[17px] shrink-0" :style="{ color: colorForViewType(vw.type) }" />
            <span class="truncate">{{ vw.title }}</span>
          </span>
          <Lock v-if="vw.lock_type === 'locked'" class="w-3.5 h-3.5 shrink-0 text-amber-500" />
          <User v-else-if="vw.lock_type === 'personal'" class="w-3.5 h-3.5 shrink-0 text-indigo-500" />
        </button>
      </div>
    </div>

    <!-- Root Views (not in a folder) -->
    <button
      v-for="vw in rootViews"
      :key="vw.id"
      type="button"
      class="w-full h-[36px] px-2.5 rounded-[6px] border-0 flex items-center justify-between gap-2 text-[13.5px] font-medium cursor-pointer transition-colors"
      :style="viewItemStyle(vw)"
      @click="baseStore.selectView(vw)"
      @contextmenu.prevent="(e) => openViewContextMenu(e, vw)"
    >
      <span class="flex items-center gap-2.5 min-w-0">
        <component :is="iconForViewType(vw.type)" class="w-[17px] h-[17px] shrink-0" :style="{ color: colorForViewType(vw.type) }" />
        <span class="truncate">{{ vw.title }}</span>
      </span>
      <Lock v-if="vw.lock_type === 'locked'" class="w-3.5 h-3.5 shrink-0 text-amber-500" />
      <User v-else-if="vw.lock_type === 'personal'" class="w-3.5 h-3.5 shrink-0 text-indigo-500" />
    </button>

    <!-- Create View Modal -->
    <a-modal
      v-model:open="viewModalOpen"
      :title="$t('phase3.governance.addView')"
      :confirm-loading="creating"
      centered
      @ok="handleCreateView"
    >
      <div class="space-y-3 py-2 text-xs">
        <div>
          <label class="block font-medium mb-1">{{ $t('shell.sidebar.newItemTitle') }}</label>
          <a-input v-model:value="newViewTitle" @press-enter="handleCreateView" />
        </div>
        <div class="grid grid-cols-2 gap-2">
          <div>
            <label class="block font-medium mb-1">{{ $t('phase3.governance.viewLockType') }}</label>
            <a-select v-model:value="newViewLock" style="width: 100%">
              <a-select-option value="collaborative">{{ $t('phase3.governance.collaborativeView') }}</a-select-option>
              <a-select-option value="personal">{{ $t('phase3.governance.personalView') }}</a-select-option>
              <a-select-option value="locked">{{ $t('phase3.governance.lockedView') }}</a-select-option>
            </a-select>
          </div>
          <div v-if="viewFolders.length > 0">
            <label class="block font-medium mb-1">{{ $t('phase3.governance.viewFolder') }}</label>
            <a-select v-model:value="newViewFolderId" style="width: 100%" allow-clear placeholder="None">
              <a-select-option v-for="vf in viewFolders" :key="vf.id" :value="vf.id">
                {{ vf.title }}
              </a-select-option>
            </a-select>
          </div>
        </div>
      </div>
    </a-modal>

    <!-- Create View Folder Modal -->
    <a-modal
      v-model:open="folderModalOpen"
      :title="$t('phase3.governance.newViewFolder')"
      :confirm-loading="creating"
      centered
      @ok="handleCreateFolder"
    >
      <div class="py-2">
        <a-input
          v-model:value="newFolderTitle"
          :placeholder="$t('shell.sidebar.newFolderPlaceholder')"
          @press-enter="handleCreateFolder"
        />
      </div>
    </a-modal>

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

    <!-- Surface 5: View Sidebar Item Context Menu -->
    <ShellContextMenu
      :open="viewCtxMenu.open"
      :x="viewCtxMenu.x"
      :y="viewCtxMenu.y"
      :width="230"
      :items="viewCtxMenu.items"
      @close="viewCtxMenu.open = false"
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
  Folder,
  FormInput,
  GanttChart,
  Kanban,
  LayoutGrid,
  ListTree,
  Lock,
  MapPin,
  Pencil,
  Plus,
  Printer,
  SlidersHorizontal,
  Table2,
  Trash2,
  User,
} from 'lucide-vue-next';
import type { ViewDto } from '@nc/shared';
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
const collapsed = ref<Record<string, boolean>>({});
const viewModalOpen = ref(false);
const folderModalOpen = ref(false);
const creating = ref(false);
const renameViewModalOpen = ref(false);
const renameViewTarget = ref<ViewDto | null>(null);
const renameViewTitle = ref('');
const renamingView = ref(false);
const viewCtxMenu = reactive<{ open: boolean; x: number; y: number; items: ContextMenuItem[] }>({
  open: false,
  x: 0,
  y: 0,
  items: [],
});

const newViewType = ref<AllViewType>('grid');
const newViewTitle = ref('');
const newViewLock = ref<'collaborative' | 'locked' | 'personal'>('collaborative');
const newViewFolderId = ref<string | undefined>(undefined);
const newFolderTitle = ref('');

const table = computed(() => baseStore.tables.find((t) => t.id === props.tableId));
const allViews = computed(() => {
  const list = table.value?.views || [];
  const q = (props.searchQuery || '').trim().toLowerCase();
  if (!q) return list;
  return list.filter((v) => v.title.toLowerCase().includes(q));
});
const viewFolders = computed(() => table.value?.viewFolders || []);
const rootViews = computed(() => allViews.value.filter((v) => !v.folder_id));

function viewsInFolder(folderId: string) {
  return allViews.value.filter((v) => v.folder_id === folderId);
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

function openCreateView(type: AllViewType) {
  newViewType.value = type;
  newViewTitle.value = allViewTypes.find((x) => x.type === type)?.defaultName || 'New View';
  newViewLock.value = 'collaborative';
  newViewFolderId.value = undefined;
  viewModalOpen.value = true;
}

async function handleCreateView() {
  if (!newViewTitle.value.trim()) return;
  creating.value = true;
  try {
    await baseStore.createView(props.wid, props.bid, props.tableId, {
      title: newViewTitle.value.trim(),
      type: newViewType.value,
      lock_type: newViewLock.value,
      folder_id: newViewFolderId.value ?? null,
    });
    viewModalOpen.value = false;
  } catch (err: any) {
    message.error(err?.data?.message || 'Failed to create view');
  } finally {
    creating.value = false;
  }
}

async function handleCreateFolder() {
  if (!newFolderTitle.value.trim()) return;
  creating.value = true;
  try {
    await baseStore.createViewFolder(props.wid, props.bid, props.tableId, newFolderTitle.value.trim());
    folderModalOpen.value = false;
    newFolderTitle.value = '';
  } catch (err: any) {
    message.error(err?.data?.message || 'Failed to create view folder');
  } finally {
    creating.value = false;
  }
}

async function deleteFolder(folderId: string) {
  await baseStore.deleteViewFolder(props.wid, props.bid, folderId);
}

function openViewContextMenu(e: MouseEvent, vw: ViewDto) {
  const canDelete = (table.value?.views?.length || 0) > 1;
  viewCtxMenu.x = e.clientX;
  viewCtxMenu.y = e.clientY;
  viewCtxMenu.items = [
    {
      key: 'rename',
      label: t('contextMenu.renameView'),
      icon: Pencil,
      onClick: () => {
        renameViewTarget.value = vw;
        renameViewTitle.value = vw.title;
        renameViewModalOpen.value = true;
      },
    },
    {
      key: 'duplicate',
      label: t('contextMenu.duplicateView'),
      icon: Copy,
      onClick: async () => {
        try {
          await baseStore.createView(props.wid, props.bid, props.tableId, {
            title: `${vw.title} Copy`,
            type: vw.type as AllViewType,
            lock_type: vw.lock_type,
            folder_id: vw.folder_id ?? null,
          });
          message.success(t('contextMenu.duplicateView'));
        } catch (err: any) {
          message.error(err?.data?.message || 'Failed to duplicate view');
        }
      },
    },
    { key: 'div1', divider: true },
    {
      key: 'export-csv',
      label: t('contextMenu.exportCsv'),
      icon: Download,
      onClick: () => downloadTableExport('csv', vw.title),
    },
    {
      key: 'export-xlsx',
      label: t('contextMenu.exportXlsx'),
      icon: Download,
      onClick: () => downloadTableExport('xlsx', vw.title),
    },
    {
      key: 'export-pdf',
      label: t('contextMenu.exportPdf'),
      icon: Download,
      onClick: () => downloadTableExport('pdf', vw.title),
    },
    {
      key: 'print',
      label: t('contextMenu.printView'),
      icon: Printer,
      onClick: () => {
        if (import.meta.client) window.print();
      },
    },
    { key: 'div2', divider: true },
    {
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
    },
  ];
  viewCtxMenu.open = true;
}

async function downloadTableExport(fmt: 'csv' | 'xlsx' | 'pdf', viewTitle: string) {
  try {
    const authStore = useAuthStore();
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
    message.success(t('common.save'));
  } catch (err: any) {
    message.error(err?.data?.message || 'Failed to rename view');
  } finally {
    renamingView.value = false;
  }
}
</script>
