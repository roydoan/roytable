import { defineStore } from 'pinia';
import type { FieldDto, ProjectSettingsSlug } from '@nc/shared';
import type { FindMatchCoord } from '~/utils/findMatch';

export type TableToolTab =
  | 'field'
  | 'relation'
  | 'webhook'
  | 'date-dependencies'
  | 'templates'
  | 'api'
  | 'import-export'
  | 'smart-import';

export interface ImportToolPreset {
  format: 'csv' | 'xlsx' | 'json' | 'airtable';
  focusPaste?: boolean;
  ts: number;
}

export interface PopoverAnchorRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type CommandPaletteActionType =
  | 'add-record'
  | 'focus-view-search'
  | 'open-filter'
  | 'open-group'
  | 'open-sort'
  | 'open-color'
  | 'open-row-height';

export interface CommandPaletteActionEvent {
  type: CommandPaletteActionType;
  ts: number;
}

export const useUiStore = defineStore('ui', () => {
  const commandPaletteOpen = ref(false);
  const commandAction = ref<CommandPaletteActionEvent | null>(null);
  const shortcutsModalOpen = ref(false);
  const accountModalOpen = ref(false);
  const workspaceTokensModalOpen = ref(false);
  const shareModalOpen = ref(false);
  const shareAnchorRect = ref<PopoverAnchorRect | null>(null);
  const bookmarksDrawerOpen = ref(false);
  const projectSettingsOpen = ref(false);
  const projectSettingsTab = ref<ProjectSettingsSlug>('members');
  const tableToolsOpen = ref(false);
  const tableToolsTab = ref<TableToolTab>('field');
  const importPreset = ref<ImportToolPreset | null>(null);
  const addFieldModalOpen = ref(false);
  const addFieldAnchorRect = ref<PopoverAnchorRect | null>(null);
  const addFieldPresetUidt = ref<string | null>(null);
  const editingField = ref<FieldDto | null>(null);
  const filterPopoverOpen = ref(false);
  const projectSidebarCollapsed = ref(false);
  const aiPanelOpen = ref(false);
  const fullscreen = ref(false);

  // Airtable-style floating Find in View (Ctrl+F)
  const findInViewOpen = ref(false);
  const findInViewFocusTick = ref(0);
  const findQuery = ref('');
  const findMatches = ref<FindMatchCoord[]>([]);
  const activeFindMatchIndex = ref(0);

  const activeFindMatch = computed<FindMatchCoord | null>(
    () => findMatches.value[activeFindMatchIndex.value] ?? null,
  );

  const findMatchCellSet = computed<Set<string>>(() => {
    const s = new Set<string>();
    for (const m of findMatches.value) s.add(`${m.recordId}:${m.fieldId}`);
    return s;
  });

  const findMatchRecordSet = computed<Set<string>>(() => {
    const s = new Set<string>();
    for (const m of findMatches.value) s.add(m.recordId);
    return s;
  });

  function openFindInView() {
    findInViewOpen.value = true;
    findInViewFocusTick.value += 1;
  }

  function closeFindInView() {
    findInViewOpen.value = false;
    findQuery.value = '';
    findMatches.value = [];
    activeFindMatchIndex.value = 0;
  }

  function nextFindMatch() {
    if (findMatches.value.length === 0) return;
    activeFindMatchIndex.value = (activeFindMatchIndex.value + 1) % findMatches.value.length;
  }

  function prevFindMatch() {
    if (findMatches.value.length === 0) return;
    activeFindMatchIndex.value =
      (activeFindMatchIndex.value - 1 + findMatches.value.length) % findMatches.value.length;
  }

  function maybeAutoCollapseSidebar() {
    if (import.meta.client && window.innerWidth < 1600) {
      projectSidebarCollapsed.value = true;
    }
  }

  function setAiPanelOpen(open: boolean) {
    aiPanelOpen.value = open;
    if (open) {
      maybeAutoCollapseSidebar();
    }
    if (import.meta.client) {
      document.documentElement.style.setProperty('--nc-chat-panel-offset', open ? '420px' : '0px');
    }
  }

  function openProjectSettings(tab: ProjectSettingsSlug = 'members') {
    projectSettingsTab.value = tab;
    projectSettingsOpen.value = true;
  }

  function closeProjectSettings() {
    projectSettingsOpen.value = false;
  }

  function openTableTools(tab: TableToolTab = 'field') {
    tableToolsTab.value = tab;
    tableToolsOpen.value = true;
  }

  function openImportTool(format: 'csv' | 'xlsx' | 'json' | 'airtable' = 'csv', focusPaste = false) {
    importPreset.value = { format, focusPaste, ts: Date.now() };
    tableToolsTab.value = 'import-export';
    tableToolsOpen.value = true;
  }

  function openAddFieldPopover(anchor?: PopoverAnchorRect | null, presetUidt?: string | null) {
    editingField.value = null;
    addFieldAnchorRect.value = anchor ?? null;
    addFieldPresetUidt.value = presetUidt ?? null;
    addFieldModalOpen.value = true;
  }

  function openEditFieldPopover(field: FieldDto, anchor?: PopoverAnchorRect | null) {
    editingField.value = field;
    addFieldAnchorRect.value = anchor ?? null;
    addFieldPresetUidt.value = null;
    addFieldModalOpen.value = true;
  }

  function closeAddFieldPopover() {
    addFieldModalOpen.value = false;
    addFieldAnchorRect.value = null;
    addFieldPresetUidt.value = null;
    editingField.value = null;
  }

  function openSharePopover(anchor?: PopoverAnchorRect | null) {
    shareAnchorRect.value = anchor ?? null;
    shareModalOpen.value = true;
  }

  function closeSharePopover() {
    shareModalOpen.value = false;
    shareAnchorRect.value = null;
  }

  function triggerCommandAction(type: CommandPaletteActionType) {
    commandAction.value = { type, ts: Date.now() };
  }

  return {
    commandPaletteOpen,
    commandAction,
    triggerCommandAction,
    shortcutsModalOpen,
    accountModalOpen,
    workspaceTokensModalOpen,
    shareModalOpen,
    shareAnchorRect,
    bookmarksDrawerOpen,
    projectSettingsOpen,
    projectSettingsTab,
    tableToolsOpen,
    tableToolsTab,
    importPreset,
    addFieldModalOpen,
    addFieldAnchorRect,
    addFieldPresetUidt,
    editingField,
    filterPopoverOpen,
    projectSidebarCollapsed,
    aiPanelOpen,
    fullscreen,
    findInViewOpen,
    findInViewFocusTick,
    findQuery,
    findMatches,
    activeFindMatchIndex,
    activeFindMatch,
    findMatchCellSet,
    findMatchRecordSet,
    openFindInView,
    closeFindInView,
    nextFindMatch,
    prevFindMatch,
    setAiPanelOpen,
    openProjectSettings,
    closeProjectSettings,
    openTableTools,
    openImportTool,
    openAddFieldPopover,
    openEditFieldPopover,
    closeAddFieldPopover,
    openSharePopover,
    closeSharePopover,
  };
});
