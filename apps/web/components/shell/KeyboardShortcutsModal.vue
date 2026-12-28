<template>
  <a-modal
    v-model:open="uiStore.shortcutsModalOpen"
    :title="null"
    :footer="null"
    :width="720"
    centered
    :body-style="{ padding: '0px' }"
  >
    <div
      class="rounded-xl overflow-hidden"
      :style="{ backgroundColor: 'var(--nc-bg-elevated)', color: 'var(--nc-text-primary)' }"
    >
      <!-- Header -->
      <div
        class="px-5 py-3.5 border-b flex items-center justify-between"
        :style="{ borderColor: 'var(--nc-grid-line)' }"
      >
        <div class="flex items-center gap-2.5">
          <Keyboard class="w-4.5 h-4.5 text-[#166EE1]" />
          <span class="text-[15px] font-semibold">{{ $t('shortcuts.title') }}</span>
        </div>
        <span class="nc-kbd-chip text-[11px]">Ctrl /</span>
      </div>

      <!-- 4-Category 2-Column Grid -->
      <div class="p-5 grid grid-cols-1 md:grid-cols-2 gap-5 max-h-[70vh] overflow-y-auto">
        <div v-for="group in shortcutGroups" :key="group.categoryKey" class="space-y-2">
          <div
            class="text-[11px] font-semibold uppercase tracking-wider px-1"
            :style="{ color: 'var(--nc-text-muted)' }"
          >
            {{ $t(group.categoryKey) }}
          </div>
          <div class="space-y-1.5">
            <div
              v-for="item in group.items"
              :key="item.labelKey"
              class="flex items-center justify-between gap-3 py-2 px-3 rounded-[6px] border"
              :style="{
                backgroundColor: 'var(--nc-bg-subtler)',
                borderColor: 'var(--nc-border-subtle)',
              }"
            >
              <span class="text-[13px] truncate">{{ $t(item.labelKey) }}</span>
              <div class="flex items-center gap-1 shrink-0">
                <kbd
                  v-for="(part, idx) in item.keys"
                  :key="idx"
                  class="px-1.5 py-0.5 rounded-[4px] border text-[11px] font-mono font-medium"
                  :style="{
                    backgroundColor: 'var(--nc-bg-elevated)',
                    borderColor: 'var(--nc-border)',
                    color: 'var(--nc-text-primary)',
                  }"
                >
                  {{ part }}
                </kbd>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </a-modal>
</template>

<script setup lang="ts">
import { Keyboard } from 'lucide-vue-next';

const uiStore = useUiStore();

const shortcutGroups = [
  {
    categoryKey: 'p1.shortcuts.catNavigation',
    items: [
      { labelKey: 'p1.shortcuts.moveCell', keys: ['↑', '↓', '←', '→'] },
      { labelKey: 'p1.shortcuts.expandRecord', keys: ['Space'] },
      { labelKey: 'shortcuts.toggleSidebar', keys: ['Ctrl', '\\'] },
      { labelKey: 'shortcuts.fullscreen', keys: ['Alt', 'F'] },
    ],
  },
  {
    categoryKey: 'p1.shortcuts.catEditing',
    items: [
      { labelKey: 'p1.shortcuts.editCell', keys: ['Enter'] },
      { labelKey: 'p1.shortcuts.nextCellTab', keys: ['Tab'] },
      { labelKey: 'shortcuts.newRecord', keys: ['Alt', 'N'] },
      { labelKey: 'shortcuts.undo', keys: ['Ctrl', 'Z'] },
      { labelKey: 'shortcuts.redo', keys: ['Ctrl', 'Shift', 'Z'] },
      { labelKey: 'p1.shortcuts.cancelEdit', keys: ['Esc'] },
    ],
  },
  {
    categoryKey: 'p1.shortcuts.catSelection',
    items: [
      { labelKey: 'p1.shortcuts.selectRange', keys: ['Shift', '↑↓←→'] },
      { labelKey: 'shortcuts.copyCells', keys: ['Ctrl', 'C'] },
      { labelKey: 'shortcuts.pasteCells', keys: ['Ctrl', 'V'] },
      { labelKey: 'p1.shortcuts.selectRows', keys: ['Click', '☐'] },
    ],
  },
  {
    categoryKey: 'p1.shortcuts.catViewsSearch',
    items: [
      { labelKey: 'shortcuts.commandPalette', keys: ['Ctrl', 'K'] },
      { labelKey: 'shortcuts.searchInView', keys: ['Ctrl', 'F'] },
      { labelKey: 'shortcuts.toggleAi', keys: ['Ctrl', 'J'] },
      { labelKey: 'shortcuts.showShortcuts', keys: ['Ctrl', '/'] },
    ],
  },
];
</script>
