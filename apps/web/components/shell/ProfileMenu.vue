<template>
  <a-dropdown v-model:open="menuOpen" trigger="click" :placement="placement">
    <slot>
      <button
        type="button"
        class="flex items-center justify-center rounded-full text-white font-semibold text-xs border-0 cursor-pointer shrink-0"
        :style="{
          width: '28.4px',
          height: '28.4px',
          backgroundColor: 'var(--nc-user-avatar-bg)',
        }"
        :title="authStore.user?.display_name || authStore.user?.email || 'Profile'"
      >
        {{ authStore.userInitials }}
      </button>
    </slot>

    <template #overlay>
      <div
        class="w-[268px] rounded-xl p-1.5 shadow-2xl border"
        :style="{
          backgroundColor: authStore.resolvedDark ? '#1d1f25' : '#ffffff',
          borderColor: 'var(--nc-border-subtle)',
          color: 'var(--nc-text-primary)',
        }"
      >
        <!-- User Header -->
        <div
          class="px-2.5 py-2 mb-1 border-b"
          :style="{ borderColor: 'var(--nc-border-subtle)' }"
        >
          <div class="text-[13px] font-semibold truncate">
            {{ authStore.user?.display_name || 'Local Admin' }}
          </div>
          <div class="text-[11.5px] truncate" :style="{ color: 'var(--nc-text-muted)' }">
            {{ authStore.user?.email || 'local@erp.internal' }}
          </div>
        </div>

        <!-- Account & API Tokens -->
        <button type="button" class="nc-menu-item" @click="uiStore.accountModalOpen = true">
          <UserCog class="w-4 h-4 shrink-0" />
          <span>{{ $t('profile.accountSettings') }}</span>
        </button>

        <button type="button" class="nc-menu-item" @click="openTokens">
          <KeyRound class="w-4 h-4 shrink-0" />
          <span>{{ $t('profile.apiTokens') }}</span>
        </button>

        <div class="my-1 border-t" :style="{ borderColor: 'var(--nc-border-subtle)' }" />

        <!-- Appearance: System / Light / Dark -->
        <div class="px-2.5 py-1.5">
          <div
            class="text-[11px] font-medium uppercase tracking-wider mb-1.5"
            :style="{ color: 'var(--nc-text-muted)' }"
          >
            {{ $t('profile.appearance') }}
          </div>
          <div
            class="grid grid-cols-3 gap-1 p-0.5 rounded-lg"
            :style="{ backgroundColor: 'var(--color-gray-100)' }"
          >
            <button
              v-for="opt in themeOptions"
              :key="opt.value"
              type="button"
              class="flex items-center justify-center gap-1 py-1 px-1.5 rounded-md text-[11px] font-medium whitespace-nowrap border-0 cursor-pointer transition-colors"
              :style="
                authStore.themeMode === opt.value
                  ? {
                      backgroundColor: 'var(--nc-bg-elevated)',
                      color: '#166EE1',
                      boxShadow: '0 1px 2px rgba(0,0,0,0.08)',
                    }
                  : { backgroundColor: 'transparent', color: 'var(--nc-text-secondary)' }
              "
              @click.stop="authStore.setTheme(opt.value)"
            >
              <component :is="opt.icon" class="w-3.5 h-3.5" />
              <span>{{ $t(opt.labelKey) }}</span>
            </button>
          </div>
        </div>

        <!-- Change Language: EN / VI -->
        <div class="px-2.5 py-1.5">
          <div
            class="text-[11px] font-medium uppercase tracking-wider mb-1.5"
            :style="{ color: 'var(--nc-text-muted)' }"
          >
            {{ $t('profile.changeLanguage') }}
          </div>
          <div
            class="grid grid-cols-2 gap-1 p-0.5 rounded-lg"
            :style="{ backgroundColor: 'var(--color-gray-100)' }"
          >
            <button
              type="button"
              class="py-1 px-2 rounded-md text-[11.5px] font-medium border-0 cursor-pointer transition-colors"
              :style="
                locale === 'en'
                  ? {
                      backgroundColor: 'var(--nc-bg-elevated)',
                      color: '#166EE1',
                      boxShadow: '0 1px 2px rgba(0,0,0,0.08)',
                    }
                  : { backgroundColor: 'transparent', color: 'var(--nc-text-secondary)' }
              "
              @click.stop="switchLanguage('en')"
            >
              English
            </button>
            <button
              type="button"
              class="py-1 px-2 rounded-md text-[11.5px] font-medium border-0 cursor-pointer transition-colors"
              :style="
                locale === 'vi'
                  ? {
                      backgroundColor: 'var(--nc-bg-elevated)',
                      color: '#166EE1',
                      boxShadow: '0 1px 2px rgba(0,0,0,0.08)',
                    }
                  : { backgroundColor: 'transparent', color: 'var(--nc-text-secondary)' }
              "
              @click.stop="switchLanguage('vi')"
            >
              Tiếng Việt
            </button>
          </div>
        </div>

        <div class="my-1 border-t" :style="{ borderColor: 'var(--nc-border-subtle)' }" />

        <button type="button" class="nc-menu-item" @click="uiStore.shortcutsModalOpen = true">
          <Keyboard class="w-4 h-4 shrink-0" />
          <span class="flex-1 text-left">{{ $t('profile.keyboardShortcuts') }}</span>
          <span class="nc-kbd-chip">Ctrl /</span>
        </button>

        <button
          v-if="!authStore.isLocalMode"
          type="button"
          class="nc-menu-item text-red-500 hover:text-red-500"
          @click="handleLogout"
        >
          <LogOut class="w-4 h-4 shrink-0" />
          <span>{{ $t('profile.logOut') }}</span>
        </button>
      </div>
    </template>
  </a-dropdown>
</template>

<script setup lang="ts">
import { Keyboard, KeyRound, LogOut, Monitor, Moon, Sun, UserCog } from 'lucide-vue-next';
import type { LocaleCode, ThemeMode } from '@nc/shared';

withDefaults(
  defineProps<{
    placement?: 'topLeft' | 'topRight' | 'bottomLeft' | 'bottomRight';
  }>(),
  {
    placement: 'topLeft',
  },
);

const authStore = useAuthStore();
const uiStore = useUiStore();
const router = useRouter();
const route = useRoute();
const { locale, setLocale } = useI18n();
const menuOpen = ref(false);

function onMenuEsc(e: KeyboardEvent) {
  if (e.key === 'Escape' && menuOpen.value) {
    menuOpen.value = false;
  }
}

onMounted(() => {
  if (import.meta.client) window.addEventListener('keydown', onMenuEsc);
});

onBeforeUnmount(() => {
  if (import.meta.client) window.removeEventListener('keydown', onMenuEsc);
});

const themeOptions: Array<{ value: ThemeMode; labelKey: string; icon: any }> = [
  { value: 'system', labelKey: 'profile.themeSystem', icon: Monitor },
  { value: 'light', labelKey: 'profile.themeLight', icon: Sun },
  { value: 'dark', labelKey: 'profile.themeDark', icon: Moon },
];

async function switchLanguage(next: LocaleCode) {
  authStore.setLocalePreference(next);
  await setLocale(next);
}

function openTokens() {
  menuOpen.value = false;
  if (route.params.bid) {
    uiStore.openProjectSettings('api-tokens');
    router.replace({ query: { ...route.query, settings: 'api-tokens' } });
  } else {
    uiStore.workspaceTokensModalOpen = true;
  }
}

async function handleLogout() {
  await authStore.signout();
  await router.push('/signin');
}
</script>

<style scoped>
.nc-menu-item {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 10px;
  border-radius: 6px;
  border: none;
  background: transparent;
  color: inherit;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 0.12s ease;
}
.nc-menu-item:hover {
  background-color: var(--nc-hover-bg);
}
</style>
