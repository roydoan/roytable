<template>
  <a-modal
    v-model:open="uiStore.tableToolsOpen"
    :footer="null"
    :closable="false"
    :width="1160"
    :body-style="{ padding: '0px' }"
    centered
  >
    <div
      class="flex h-[700px] rounded-[8px] overflow-hidden border"
      :style="{
        backgroundColor: 'var(--nc-bg-elevated)',
        borderColor: 'var(--nc-border-subtle)',
        color: 'var(--nc-text-primary)',
        boxShadow: 'var(--elevation-high)',
      }"
    >
      <!-- Left Tools Navigation Rail -->
      <aside
        class="w-[220px] shrink-0 border-r p-3 space-y-1"
        :style="{
          backgroundColor: 'var(--nc-bg-subtler)',
          borderColor: 'var(--nc-border-subtle)',
        }"
      >
        <div class="px-2 pb-2 text-sm font-semibold">{{ $t('tools.title') }}</div>
        <button
          v-for="tab in toolTabs"
          :key="tab.key"
          type="button"
          class="w-full h-[32px] flex items-center gap-2 px-2.5 rounded-[6px] border-0 text-[13px] font-medium cursor-pointer transition-colors hover:bg-[var(--nc-hover-bg)]"
          :style="
            uiStore.tableToolsTab === tab.key
              ? { backgroundColor: 'var(--nc-sidebar-active-bg)', color: 'var(--at-blue)', fontWeight: 600 }
              : { backgroundColor: 'transparent', color: 'var(--nc-text-secondary)' }
          "
          @click="uiStore.tableToolsTab = tab.key"
        >
          <component :is="tab.icon" class="w-4 h-4 shrink-0" />
          <span class="truncate">{{ $t(tab.labelKey) }}</span>
        </button>
      </aside>

      <!-- Active Tool Content -->
      <section class="flex-1 flex flex-col min-w-0">
        <header
          class="h-[48px] px-4 border-b flex items-center justify-between shrink-0"
          :style="{ borderColor: 'var(--nc-border-subtle)' }"
        >
          <div class="font-semibold text-sm">
            {{ baseStore.activeTable?.title || '' }} —
            {{ $t(activeTabLabel) }}
          </div>
          <button type="button" class="nc-icon-btn" @click="uiStore.tableToolsOpen = false">
            <X class="w-4 h-4" />
          </button>
        </header>

        <div class="flex-1 min-h-0 overflow-hidden">
          <ToolsManageFieldsTool v-if="uiStore.tableToolsTab === 'field'" />
          <ToolsErdGraphTool v-else-if="uiStore.tableToolsTab === 'relation'" />
          <ToolsWebhooksTool v-else-if="uiStore.tableToolsTab === 'webhook'" />
          <ToolsDateDependenciesTool v-else-if="uiStore.tableToolsTab === 'date-dependencies'" />
          <ToolsRecordTemplatesTool v-else-if="uiStore.tableToolsTab === 'templates'" />
          <ToolsApiSnippetsTool v-else-if="uiStore.tableToolsTab === 'api'" />
          <ToolsImportExportTool v-else-if="uiStore.tableToolsTab === 'import-export'" />
          <ToolsSmartImportTool v-else-if="uiStore.tableToolsTab === 'smart-import'" />
        </div>
      </section>
    </div>
  </a-modal>
</template>

<script setup lang="ts">
import { Code2, Columns3, FileCode2, GitFork, Link2, Sparkles, Upload, Webhook, X } from 'lucide-vue-next';
import type { TableToolTab } from '~/stores/ui';

const uiStore = useUiStore();
const baseStore = useBaseStore();

const toolTabs: Array<{ key: TableToolTab; labelKey: string; icon: any }> = [
  { key: 'field', labelKey: 'tools.manageFields', icon: Columns3 },
  { key: 'relation', labelKey: 'tools.relationsErd', icon: GitFork },
  { key: 'webhook', labelKey: 'phase5.webhooks.title', icon: Webhook },
  { key: 'date-dependencies', labelKey: 'phase3.gantt.dateDependencies', icon: Link2 },
  { key: 'templates', labelKey: 'phase3.governance.recordTemplates', icon: FileCode2 },
  { key: 'api', labelKey: 'tools.apiSnippets', icon: Code2 },
  { key: 'import-export', labelKey: 'tools.importExport', icon: Upload },
  { key: 'smart-import', labelKey: 'tools.smartImport', icon: Sparkles },
];

const activeTabLabel = computed(
  () => toolTabs.find((t) => t.key === uiStore.tableToolsTab)?.labelKey || 'tools.title',
);
</script>
