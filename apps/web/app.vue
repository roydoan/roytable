<template>
  <a-config-provider :theme="antdTheme" :locale="antdLocale">
    <div id="nc-app" class="nc-app h-full w-full">
      <NuxtLayout>
        <NuxtPage />
      </NuxtLayout>

      <!-- Global Overlays -->
      <ShellCommandPalette />
      <ShellKeyboardShortcutsModal />
      <ShellAccountSettingsModal />
    </div>
  </a-config-provider>
</template>

<script setup lang="ts">
import { theme as antTheme } from 'ant-design-vue';
import enUS from 'ant-design-vue/es/locale/en_US';
import viVN from 'ant-design-vue/es/locale/vi_VN';

const authStore = useAuthStore();
const uiStore = useUiStore();
const historyStore = useHistoryStore();
const { t, locale, setLocale } = useI18n();

const antdLocale = computed(() => (locale.value === 'vi' ? viVN : enUS));

const antdTheme = computed(() => ({
  algorithm: authStore.resolvedDark ? antTheme.darkAlgorithm : antTheme.defaultAlgorithm,
  token: {
    colorPrimary: '#166EE1',
    borderRadius: 6,
    fontFamily:
      "'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen-Sans, Ubuntu, Cantarell, 'Helvetica Neue', Arial, sans-serif",
    colorBgContainer: authStore.resolvedDark ? '#1d1f25' : '#ffffff',
    colorBgElevated: authStore.resolvedDark ? '#282a30' : '#ffffff',
    colorBorder: authStore.resolvedDark ? '#3d3e44' : '#e4e4e7',
  },
}));

function handleGlobalKeydown(e: KeyboardEvent) {
  const isMod = e.ctrlKey || e.metaKey;
  const target = e.target as HTMLElement | null;
  const inEditable =
    target &&
    (target.tagName === 'INPUT' ||
      target.tagName === 'TEXTAREA' ||
      target.isContentEditable);

  if (isMod && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    uiStore.commandPaletteOpen = !uiStore.commandPaletteOpen;
  } else if (isMod && e.key === '/') {
    e.preventDefault();
    uiStore.shortcutsModalOpen = !uiStore.shortcutsModalOpen;
  } else if (isMod && e.key === '\\') {
    e.preventDefault();
    uiStore.projectSidebarCollapsed = !uiStore.projectSidebarCollapsed;
  } else if (isMod && e.key.toLowerCase() === 'j') {
    e.preventDefault();
    uiStore.setAiPanelOpen(!uiStore.aiPanelOpen);
  } else if (isMod && e.key.toLowerCase() === 'z' && !inEditable) {
    if (e.shiftKey) {
      if (historyStore.canRedo) {
        e.preventDefault();
        historyStore.redo(t('batch4.actionRedone'));
      }
    } else if (historyStore.canUndo) {
      e.preventDefault();
      historyStore.undo(t('batch4.actionUndone'));
    }
  } else if (isMod && e.key.toLowerCase() === 'y' && !inEditable) {
    if (historyStore.canRedo) {
      e.preventDefault();
      historyStore.redo(t('batch4.actionRedone'));
    }
  } else if (isMod && e.key.toLowerCase() === 'f') {
    e.preventDefault();
    uiStore.commandPaletteOpen = false;
    uiStore.openFindInView();
  } else if (e.altKey && e.key.toLowerCase() === 'f' && !inEditable) {
    e.preventDefault();
    uiStore.fullscreen = !uiStore.fullscreen;
  } else if (e.altKey && e.key.toLowerCase() === 'n' && !inEditable) {
    e.preventDefault();
    window.dispatchEvent(new CustomEvent('nc:new-record'));
  } else if (e.key === 'Escape') {
    if (uiStore.findInViewOpen) uiStore.closeFindInView();
    else if (uiStore.shortcutsModalOpen) uiStore.shortcutsModalOpen = false;
    else if (uiStore.commandPaletteOpen) uiStore.commandPaletteOpen = false;
    else if (uiStore.bookmarksDrawerOpen) uiStore.bookmarksDrawerOpen = false;
    else if (uiStore.accountModalOpen) uiStore.accountModalOpen = false;
  }
}

watch(
  () => locale.value,
  (nextLocale) => {
    if (import.meta.client && nextLocale) {
      document.documentElement.lang = nextLocale;
    }
  },
  { immediate: true },
);

watch(
  () => authStore.locale,
  async (next) => {
    if (next) {
      if (import.meta.client) document.documentElement.lang = next;
      if (locale.value !== next) await setLocale(next);
    }
  },
  { immediate: true },
);

onMounted(async () => {
  authStore.applyThemeDom(authStore.themeMode);
  if (authStore.locale && locale.value !== authStore.locale) {
    await setLocale(authStore.locale);
  }

  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const onMediaChange = () => {
    if (authStore.themeMode === 'system') {
      authStore.applyThemeDom('system');
    }
  };
  media.addEventListener('change', onMediaChange);
  window.addEventListener('keydown', handleGlobalKeydown);

  if (!authStore.initialized) {
    await authStore.fetchMe();
  }

  onBeforeUnmount(() => {
    media.removeEventListener('change', onMediaChange);
    window.removeEventListener('keydown', handleGlobalKeydown);
  });
});
</script>
