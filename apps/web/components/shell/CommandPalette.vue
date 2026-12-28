<template>
  <a-modal
    v-model:open="uiStore.commandPaletteOpen"
    :footer="null"
    :closable="false"
    :width="640"
    :body-style="{ padding: '0px', backgroundColor: 'var(--nc-bg-elevated)', borderRadius: '6px' }"
    centered
  >
    <div
      class="rounded-[6px] overflow-hidden border"
      :style="{
        backgroundColor: authStore.resolvedDark ? '#1d1f25' : '#ffffff',
        borderColor: 'var(--nc-border-subtle)',
        boxShadow: 'var(--elevation-high)',
        color: 'var(--nc-text-primary)',
      }"
    >
      <!-- Context chip + Search input (48px height) -->
      <div
        class="h-[48px] px-4 border-b flex items-center gap-2.5"
        :style="{ borderColor: 'var(--nc-border-subtle)' }"
      >
        <Search class="w-4 h-4 shrink-0" :style="{ color: 'var(--nc-text-muted)' }" />

        <span
          v-if="contextLabel && !contextCleared"
          class="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] text-[12px] font-medium shrink-0 max-w-[200px]"
          :style="{
            backgroundColor: 'var(--color-brand-50)',
            color: 'var(--at-blue)',
          }"
        >
          <span class="truncate">{{ contextLabel }}</span>
          <button
            type="button"
            class="border-0 bg-transparent cursor-pointer p-0 text-current leading-none shrink-0"
            @click="contextCleared = true"
          >
            ×
          </button>
        </span>

        <input
          ref="inputRef"
          v-model="query"
          type="text"
          class="flex-1 min-w-[120px] bg-transparent border-0 outline-none text-[13.5px]"
          :style="{ color: 'var(--nc-text-primary)' }"
          :placeholder="$t('commandPalette.placeholder')"
          @keydown.tab.prevent="toggleAiMode"
          @keydown.enter.prevent="runFirstMatch"
          @keydown.esc.prevent="uiStore.commandPaletteOpen = false"
        />

        <button
          type="button"
          class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11.5px] font-semibold border cursor-pointer shrink-0 whitespace-nowrap"
          :style="
            askAiMode
              ? {
                  backgroundColor: 'var(--nc-nocoai-fab-bg)',
                  color: 'var(--nc-nocoai-fab-text)',
                  borderColor: 'rgba(236,72,153,0.4)',
                }
              : {
                  backgroundColor: 'transparent',
                  color: 'var(--nc-text-secondary)',
                  borderColor: 'var(--nc-border-subtle)',
                }
          "
          @click="toggleAiMode"
        >
          <Sparkles class="w-3.5 h-3.5" />
          <span>{{ $t('commandPalette.askAi') }}</span>
          <span class="text-[10px] opacity-70">Tab</span>
        </button>
      </div>

      <!-- Command List -->
      <div class="max-h-[360px] overflow-y-auto p-2 space-y-3">
        <div
          v-if="askAiMode"
          class="p-3 rounded-lg border text-[12.5px] space-y-2"
          :style="{
            backgroundColor: 'var(--color-gray-50)',
            borderColor: 'rgba(236,72,153,0.35)',
          }"
        >
          <div class="flex items-center justify-between gap-2">
            <span class="font-semibold" :style="{ color: 'var(--nc-nocoai-fab-text)' }">
              ✨ {{ $t('phase7.nocoAi.askForDataTitle') }}
            </span>
            <a-button size="small" type="primary" :loading="askingData" @click="runAskForData">
              {{ $t('phase7.nocoAi.askBtn') }}
            </a-button>
          </div>
          <div v-if="askDataResult" class="space-y-1.5">
            <!-- eslint-disable-next-line vue/no-v-html -->
            <div class="font-medium leading-relaxed space-y-1" v-html="formatAskAnswer(askDataResult.answer)" />
            <div
              v-if="askDataResult.provider"
              class="text-[10.5px] font-mono opacity-60"
            >
              {{ askDataResult.provider }}<span v-if="askDataResult.model"> · {{ askDataResult.model }}</span>
            </div>
            <div
              v-for="row in (askDataResult.matches || []).slice(0, 5)"
              :key="row.id"
              class="px-2 py-1 rounded border text-[11px] font-mono truncate"
              :style="{ backgroundColor: 'var(--nc-bg-elevated)', borderColor: 'var(--nc-border-subtle)' }"
            >
              #{{ row.id }} · {{ formatMatchPreview(row) }}
            </div>
          </div>
          <div v-else :style="{ color: 'var(--nc-text-secondary)' }">
            {{ $t('phase7.nocoAi.askForDataHint') }}
          </div>
        </div>

        <div v-for="group in filteredGroups" :key="group.id">
          <div
            class="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider"
            :style="{ color: 'var(--nc-text-muted)' }"
          >
            {{ $t(group.labelKey) }}
          </div>
          <button
            v-for="item in group.items"
            :key="item.id"
            type="button"
            class="w-full min-h-[48px] flex items-center gap-2.5 px-3 py-2 rounded-[6px] border-0 bg-transparent text-left text-[13px] cursor-pointer transition-colors hover:bg-[var(--nc-hover-bg)]"
            :style="{ color: 'var(--nc-text-primary)' }"
            @click="executeItem(item)"
          >
            <component
              :is="item.icon"
              class="w-4 h-4 shrink-0"
              :style="{ color: 'var(--nc-text-muted)' }"
            />
            <span class="flex-1 truncate">{{ item.label }}</span>
            <span v-if="item.shortcut" class="nc-kbd-chip">{{ item.shortcut }}</span>
            <ChevronRight
              v-else-if="item.hasSubmenu"
              class="w-3.5 h-3.5"
              :style="{ color: 'var(--nc-text-muted)' }"
            />
          </button>
        </div>

        <div
          v-if="!askAiMode && filteredGroups.length === 0"
          class="py-8 text-center text-[13px]"
          :style="{ color: 'var(--nc-text-muted)' }"
        >
          {{ $t('common.empty') }}
        </div>
      </div>

      <!-- Footer Shortcut Bar (matching 02_layout_and_navigation.md) -->
      <div
        class="px-3.5 py-2 border-t flex items-center justify-between text-[11.5px]"
        :style="{
          backgroundColor: 'var(--color-gray-50)',
          borderColor: 'var(--nc-border-subtle)',
          color: 'var(--nc-text-muted)',
        }"
      >
        <div class="flex items-center gap-3">
          <span class="inline-flex items-center gap-1.5">
            <span>{{ $t('commandPalette.footerDocs') }}</span>
            <span class="nc-kbd-chip">Ctrl J</span>
          </span>
          <span class="inline-flex items-center gap-1.5">
            <span>{{ $t('commandPalette.footerQuickNav') }}</span>
            <span class="nc-kbd-chip">Ctrl K</span>
          </span>
          <span class="inline-flex items-center gap-1.5">
            <span>{{ $t('commandPalette.footerRecent') }}</span>
            <span class="nc-kbd-chip">Ctrl L</span>
          </span>
        </div>
        <span class="nc-kbd-chip">Esc</span>
      </div>
    </div>
  </a-modal>
</template>

<script setup lang="ts">
import {
  ArrowUpDown,
  ChevronRight,
  Database,
  Filter,
  Globe,
  Layers,
  Moon,
  Palette,
  Plus,
  Rows3,
  Search,
  Settings,
  Share2,
  Sparkles,
  Sun,
} from 'lucide-vue-next';
import { message } from 'ant-design-vue';

interface PaletteItem {
  id: string;
  label: string;
  icon: any;
  shortcut?: string;
  hasSubmenu?: boolean;
  action: () => any;
}

const uiStore = useUiStore();
const authStore = useAuthStore();
const workspaceStore = useWorkspaceStore();
const baseStore = useBaseStore();
const api = useApi();
const router = useRouter();
const route = useRoute();
const { t, setLocale } = useI18n();

const inputRef = ref<HTMLInputElement | null>(null);
const query = ref('');
const askAiMode = ref(false);
const askingData = ref(false);
const askDataResult = ref<any>(null);
const contextCleared = ref(false);

const contextLabel = computed(() => {
  if (baseStore.currentBase && baseStore.activeSection) {
    return `${baseStore.currentBase.title} > ${baseStore.activeSection.title}`;
  }
  if (workspaceStore.currentWorkspace) {
    return workspaceStore.currentWorkspace.title;
  }
  return '';
});

watch(
  () => uiStore.commandPaletteOpen,
  (open) => {
    if (open) {
      query.value = '';
      contextCleared.value = false;
      nextTick(() => inputRef.value?.focus());
    }
  },
);

function toggleAiMode() {
  askAiMode.value = !askAiMode.value;
}

const allGroups = computed<Array<{ id: string; labelKey: string; items: PaletteItem[] }>>(() => {
  const groups: Array<{ id: string; labelKey: string; items: PaletteItem[] }> = [];

  if (route.params.bid) {
    groups.push({
      id: 'view',
      labelKey: 'commandPalette.sectionView',
      items: [
        {
          id: 'search-view',
          label: t('commandPalette.searchInView'),
          icon: Search,
          shortcut: 'Ctrl F',
          action: () => uiStore.triggerCommandAction('focus-view-search'),
        },
        {
          id: 'add-record',
          label: t('commandPalette.addRecord'),
          icon: Plus,
          action: () => uiStore.triggerCommandAction('add-record'),
        },
        {
          id: 'add-filter',
          label: t('commandPalette.addFilter'),
          icon: Filter,
          hasSubmenu: true,
          action: () => uiStore.triggerCommandAction('open-filter'),
        },
        {
          id: 'share-view',
          label: t('commandPalette.shareView'),
          icon: Share2,
          action: () => {
            uiStore.shareModalOpen = true;
          },
        },
        {
          id: 'group-by',
          label: t('commandPalette.groupBy'),
          icon: Layers,
          hasSubmenu: true,
          action: () => uiStore.triggerCommandAction('open-group'),
        },
        {
          id: 'add-sort',
          label: t('commandPalette.addSort'),
          icon: ArrowUpDown,
          hasSubmenu: true,
          action: () => uiStore.triggerCommandAction('open-sort'),
        },
        {
          id: 'colour-rows',
          label: t('commandPalette.colourRows'),
          icon: Palette,
          action: () => uiStore.triggerCommandAction('open-color'),
        },
        {
          id: 'row-height',
          label: t('commandPalette.changeRowHeight'),
          icon: Rows3,
          hasSubmenu: true,
          action: () => uiStore.triggerCommandAction('open-row-height'),
        },
        {
          id: 'open-settings',
          label: t('commandPalette.openSettings'),
          icon: Settings,
          action: () => {
            uiStore.openProjectSettings('members');
            router.replace({ query: { ...route.query, settings: 'members' } });
          },
        },
      ],
    });
  }

  const navItems: PaletteItem[] = [];
  const currentWid = String(route.params.wid || workspaceStore.currentWorkspace?.id || '');
  const currentBid = String(route.params.bid || baseStore.currentBase?.id || '');

  // Index Tables & Views in current Base
  if (currentWid && currentBid) {
    for (const tbl of baseStore.tables || []) {
      const sec = baseStore.sections.find((s) => s.entity_type === 'table' && s.entity_id === tbl.id);
      navItems.push({
        id: `table-${tbl.id}`,
        label: `${tbl.title} (Table)`,
        icon: Database,
        action: async () => {
          if (route.path !== `/${currentWid}/${currentBid}`) {
            await router.push(`/${currentWid}/${currentBid}`);
          }
          if (sec) baseStore.activeSectionId = sec.id;
          if (tbl.views?.[0]) baseStore.selectView(tbl.views[0]);
        },
      });
      for (const vw of tbl.views || []) {
        navItems.push({
          id: `view-${vw.id}`,
          label: `${tbl.title} → ${vw.title} (${vw.type})`,
          icon: Layers,
          action: async () => {
            if (route.path !== `/${currentWid}/${currentBid}`) {
              await router.push(`/${currentWid}/${currentBid}`);
            }
            if (sec) baseStore.activeSectionId = sec.id;
            baseStore.selectView(vw);
          },
        });
      }
    }

    // Index NocoDocs & Dashboards
    for (const sec of baseStore.sections || []) {
      if (sec.entity_type === 'document' || sec.entity_type === 'dashboard') {
        navItems.push({
          id: `sec-${sec.id}`,
          label: `${sec.title} (${sec.entity_type === 'document' ? 'Doc' : 'Dashboard'})`,
          icon: Layers,
          action: async () => {
            if (route.path !== `/${currentWid}/${currentBid}`) {
              await router.push(`/${currentWid}/${currentBid}`);
            }
            baseStore.activeSectionId = sec.id;
          },
        });
      }
    }

    navItems.push(
      {
        id: 'nav-workflows',
        label: t('shell.miniRail.workflows'),
        icon: Layers,
        action: async () => {
          await router.push(`/${currentWid}/${currentBid}/workflows`);
        },
      },
      {
        id: 'nav-apps',
        label: t('shell.miniRail.apps'),
        icon: Layers,
        action: async () => {
          await router.push(`/${currentWid}/${currentBid}/interfaces`);
        },
      },
    );
  }

  const searchableBases =
    workspaceStore.allBases.length > 0 ? workspaceStore.allBases : workspaceStore.bases;
  for (const b of searchableBases) {
    const wsLabel =
      b.workspace_title ||
      workspaceStore.workspaces.find((w) => w.id === b.workspace_id)?.title ||
      '';
    navItems.push({
      id: `base-${b.id}`,
      label: wsLabel ? `${b.title} — ${wsLabel}` : b.title,
      icon: Database,
      action: async () => {
        await router.push(`/${b.workspace_id}/${b.id}`);
      },
    });
  }

  if (navItems.length > 0) {
    groups.push({
      id: 'nav',
      labelKey: 'commandPalette.sectionNavigation',
      items: navItems,
    });
  }

  groups.push({
    id: 'prefs',
    labelKey: 'commandPalette.sectionPreferences',
    items: [
      {
        id: 'theme-dark',
        label: t('commandPalette.switchDark'),
        icon: Moon,
        action: () => authStore.setTheme('dark'),
      },
      {
        id: 'theme-light',
        label: t('commandPalette.switchLight'),
        icon: Sun,
        action: () => authStore.setTheme('light'),
      },
      {
        id: 'lang-vi',
        label: t('commandPalette.switchVi'),
        icon: Globe,
        action: async () => {
          authStore.setLocalePreference('vi');
          await setLocale('vi');
        },
      },
      {
        id: 'lang-en',
        label: t('commandPalette.switchEn'),
        icon: Globe,
        action: async () => {
          authStore.setLocalePreference('en');
          await setLocale('en');
        },
      },
    ],
  });

  return groups;
});

const filteredGroups = computed(() => {
  const q = query.value.trim().toLowerCase();
  if (!q) return allGroups.value;
  return allGroups.value
    .map((g) => ({
      ...g,
      items: g.items.filter((i) => i.label.toLowerCase().includes(q)),
    }))
    .filter((g) => g.items.length > 0);
});

async function executeItem(item: PaletteItem) {
  uiStore.commandPaletteOpen = false;
  await item.action();
}

async function runAskForData() {
  const bid = baseStore.currentBase?.id;
  if (!bid || !query.value.trim()) return;
  askingData.value = true;
  try {
    askDataResult.value = await api.post(`/api/v1/bases/${bid}/ai/ask-data`, {
      question: query.value.trim(),
      tableId: baseStore.activeTable?.id,
    });
  } catch (e: any) {
    message.error(e?.data?.message || e?.message || 'Ask for Data failed');
  } finally {
    askingData.value = false;
  }
}

function formatAskAnswer(raw: string): string {
  const escaped = String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  return escaped
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*\n]+)\*/g, '<em>$1</em>')
    .replace(/\r?\n/g, '<br>');
}

function formatMatchPreview(row: Record<string, any>): string {
  if (!row || typeof row !== 'object') return '';
  const skip = new Set(['id', 'nc_order', 'created_at', 'updated_at', 'created_by', 'updated_by']);
  const parts: string[] = [];
  for (const [k, v] of Object.entries(row)) {
    if (skip.has(k) || v === null || v === undefined || v === '') continue;
    const valStr = typeof v === 'object' ? (v.Title || v.Name || v.title || '[Object]') : String(v);
    parts.push(`${k}: ${valStr}`);
    if (parts.length >= 3) break;
  }
  return parts.join(' · ') || `Record #${row.id}`;
}

watch(
  () => uiStore.commandPaletteOpen,
  (isOpen) => {
    if (isOpen) {
      void workspaceStore.fetchAllBases().catch(() => {});
    }
  },
);

function runFirstMatch() {
  if (askAiMode.value && query.value.trim()) {
    void runAskForData();
    return;
  }
  const first = filteredGroups.value[0]?.items[0];
  if (first) executeItem(first);
}
</script>
