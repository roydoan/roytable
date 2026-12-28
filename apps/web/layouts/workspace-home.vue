<template>
  <div
    class="h-full w-full flex flex-col overflow-hidden nc-view-content-area"
    :style="{ backgroundColor: 'var(--nc-bg-subtler)', color: 'var(--nc-text-primary)' }"
  >
    <!-- Full-width 58px Airtable-style Workspace Top Header -->
    <header
      class="nc-home-header h-[58px] px-4 border-b flex items-center justify-between gap-4 shrink-0 z-20"
      :style="{
        backgroundColor: 'var(--nc-bg-elevated)',
        borderColor: 'var(--nc-border-subtle)',
        boxShadow: '0 1px 0 rgba(0, 0, 0, 0.04)',
      }"
    >
      <!-- Left: Sidebar Toggle + RT Brand Mark -->
      <div class="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          class="nc-icon-btn !w-[36px] !h-[36px]"
          :title="sidebarCollapsed ? $t('shell.sidebar.expand') : $t('shell.sidebar.collapse')"
          @click="sidebarCollapsed = !sidebarCollapsed"
        >
          <Menu class="w-5 h-5" />
        </button>

        <NuxtLink
          :to="{ path: `/${wid}`, query: { view: 'home' } }"
          class="flex items-center gap-2.5 no-underline shrink-0"
          :style="{ color: 'var(--nc-text-primary)' }"
        >
          <img
            src="/logo-64.png"
            alt="RoyTable"
            class="w-[36px] h-[36px] rounded-[7px] object-contain bg-white border shadow-sm"
            :style="{ borderColor: 'var(--nc-border-subtle)' }"
          />
          <span class="text-[16px] font-bold tracking-tight hidden sm:inline">RoyTable</span>
        </NuxtLink>
      </div>

      <!-- Center: 36 x 380px Rounded-Full Search Pill (triggers Ctrl+K Command Palette) -->
      <button
        type="button"
        class="nc-home-search-pill w-[380px] max-w-[46vw] h-[36px] px-4 rounded-full border flex items-center justify-between cursor-pointer transition-all"
        :style="{
          backgroundColor: 'var(--nc-bg-elevated)',
          borderColor: 'var(--nc-border-input)',
          color: 'var(--nc-text-muted)',
          boxShadow: 'var(--elevation-low)',
        }"
        @click="uiStore.commandPaletteOpen = true"
      >
        <span class="flex items-center gap-2.5 text-[13.5px] truncate">
          <Search class="w-4 h-4 shrink-0" />
          <span class="truncate">{{ $t('workspace.searchProjects') }}</span>
        </span>
        <span class="text-[11.5px] font-medium opacity-75 shrink-0 ml-2">Ctrl K</span>
      </button>

      <!-- Right: Help, Notifications, Language, Theme, Profile Avatar -->
      <div class="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          class="nc-home-help-btn nc-icon-btn !w-[36px] !h-[36px]"
          :title="`${$t('shell.miniRail.help')} (Ctrl+/)`"
          @click="uiStore.shortcutsModalOpen = true"
        >
          <HelpCircle class="w-[19px] h-[19px]" />
        </button>

        <button
          type="button"
          class="nc-home-bell-btn nc-icon-btn !w-[36px] !h-[36px] relative"
          :title="$t('views.notifications')"
          @click="notificationsOpen = true"
        >
          <Bell class="w-[19px] h-[19px]" />
        </button>

        <button
          type="button"
          class="nc-toolbar-btn !h-[36px] !px-2.5"
          :title="$t('profile.changeLanguage')"
          @click="toggleQuickLang"
        >
          <Globe class="w-4 h-4" />
          <span class="uppercase text-[12.5px]">{{ locale }}</span>
        </button>

        <button
          type="button"
          class="nc-icon-btn !w-[36px] !h-[36px]"
          :title="$t('profile.appearance')"
          @click="toggleQuickTheme"
        >
          <Sun v-if="authStore.resolvedDark" class="w-[19px] h-[19px]" />
          <Moon v-else class="w-[19px] h-[19px]" />
        </button>

        <ShellProfileMenu placement="bottomRight">
          <button
            type="button"
            class="w-[32px] h-[32px] ml-1 rounded-full border-0 flex items-center justify-center text-white text-[12.5px] font-semibold cursor-pointer shrink-0"
            :style="{ backgroundColor: 'var(--at-blue)' }"
            :title="authStore.user?.display_name || 'Local Owner'"
          >
            {{ authStore.userInitials }}
          </button>
        </ShellProfileMenu>
      </div>
    </header>

    <!-- Body: Collapsible Left Sidebar + Main Workspace Canvas -->
    <div class="flex-1 min-h-0 flex overflow-hidden">
      <aside
        v-if="!sidebarCollapsed"
        class="w-[272px] shrink-0 h-full border-r flex flex-col nc-home-sidebar"
        :style="{
          backgroundColor: 'var(--color-sidebar-bg)',
          borderColor: 'var(--nc-border-subtle)',
          color: 'var(--nc-text-primary)',
        }"
      >
        <!-- Primary Navigation -->
        <nav class="flex-1 overflow-y-auto px-3 py-3.5 space-y-3.5">
          <!-- Home (Aggregated across all workspaces) -->
          <div class="space-y-0.5">
            <NuxtLink
              :to="{ path: `/${wid}`, query: { view: 'home' } }"
              class="nc-nav-home-link h-[36px] px-3 rounded-[6px] flex items-center justify-between text-[13.5px] font-medium no-underline transition-colors hover:bg-[var(--nc-hover-bg)]"
              :style="
                isHomeAggregatedActive
                  ? { backgroundColor: 'var(--nc-sidebar-active-bg)', color: 'var(--nc-text-primary)', fontWeight: 600 }
                  : { color: 'var(--nc-text-secondary)' }
              "
            >
              <span class="flex items-center gap-2.5 truncate">
                <Home class="w-[17px] h-[17px] shrink-0 opacity-85" />
                <span class="truncate">{{ $t('homeParity.allBasesHome') }}</span>
              </span>
              <span
                class="px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums"
                :style="{ backgroundColor: 'var(--color-gray-100)', color: 'var(--nc-text-muted)' }"
              >
                {{ workspaceStore.allBases.length || workspaceStore.bases.length }}
              </span>
            </NuxtLink>

            <!-- Collapsible Starred Section -->
            <div class="nc-sidebar-starred-section pt-1">
              <button
                type="button"
                class="w-full h-[34px] px-3 rounded-[6px] border-0 bg-transparent flex items-center justify-between text-[13.5px] font-medium cursor-pointer hover:bg-[var(--nc-hover-bg)]"
                :style="{ color: 'var(--nc-text-secondary)' }"
                @click="starredExpanded = !starredExpanded"
              >
                <span class="flex items-center gap-2.5 truncate">
                  <Star class="w-[17px] h-[17px] shrink-0 opacity-85" />
                  <span class="truncate">{{ $t('homeParity.starredSection') }}</span>
                </span>
                <ChevronDown v-if="starredExpanded" class="w-3.5 h-3.5 opacity-70" />
                <ChevronRight v-else class="w-3.5 h-3.5 opacity-70" />
              </button>

              <div v-if="starredExpanded" class="mt-0.5 pl-2 space-y-0.5">
                <template v-if="workspaceStore.starredWorkspaces.length > 0 || workspaceStore.starredBases.length > 0">
                  <button
                    v-for="sw in workspaceStore.starredWorkspaces"
                    :key="`sw-${sw.id}`"
                    type="button"
                    class="nc-starred-item w-full h-[32px] px-2.5 rounded-[6px] border-0 bg-transparent flex items-center gap-2 text-[12.5px] cursor-pointer hover:bg-[var(--nc-hover-bg)] text-left"
                    :style="{ color: 'var(--nc-text-primary)' }"
                    @click="navigateTo(`/${sw.id}`)"
                  >
                    <span
                      class="w-5 h-5 rounded-[4px] flex items-center justify-center text-[10px] font-bold text-white shrink-0"
                      style="background: var(--at-blue)"
                    >
                      {{ (sw.title || 'W').slice(0, 1).toUpperCase() }}
                    </span>
                    <span class="truncate flex-1">{{ sw.title }}</span>
                    <Star class="w-3 h-3 shrink-0" style="color: #eab308" fill="currentColor" />
                  </button>

                  <button
                    v-for="sb in workspaceStore.starredBases"
                    :key="`sb-${sb.id}`"
                    type="button"
                    class="nc-starred-item w-full h-[32px] px-2.5 rounded-[6px] border-0 bg-transparent flex items-center gap-2 text-[12.5px] cursor-pointer hover:bg-[var(--nc-hover-bg)] text-left"
                    :style="{ color: 'var(--nc-text-primary)' }"
                    @click="navigateTo(`/${sb.workspace_id}/${sb.id}`)"
                  >
                    <span
                      class="w-5 h-5 rounded-[4px] flex items-center justify-center text-[9.5px] font-bold text-white shrink-0"
                      :style="{ backgroundColor: sb.color || '#166EE1' }"
                    >
                      <component
                        :is="resolveBaseIconComponent(sb.icon)"
                        v-if="resolveBaseIconComponent(sb.icon)"
                        class="w-3 h-3"
                      />
                      <span v-else>{{ (sb.title || 'RT').slice(0, 2).toUpperCase() }}</span>
                    </span>
                    <span class="truncate flex-1">{{ sb.title }}</span>
                    <Star class="w-3 h-3 shrink-0" style="color: #eab308" fill="currentColor" />
                  </button>
                </template>
                <div
                  v-else
                  class="px-2.5 py-1.5 text-[11.5px] leading-snug"
                  :style="{ color: 'var(--nc-text-muted)' }"
                >
                  {{ $t('homeParity.starredEmpty') }}
                </div>
              </div>
            </div>

            <!-- Trash Entry with Live Badge -->
            <NuxtLink
              :to="{ path: `/${wid}`, query: { view: 'trash' } }"
              class="nc-nav-trash-link h-[36px] px-3 rounded-[6px] flex items-center justify-between text-[13.5px] font-medium no-underline transition-colors hover:bg-[var(--nc-hover-bg)]"
              :style="
                isTrashActive
                  ? { backgroundColor: 'var(--nc-sidebar-active-bg)', color: 'var(--nc-text-primary)', fontWeight: 600 }
                  : { color: 'var(--nc-text-secondary)' }
              "
            >
              <span class="flex items-center gap-2.5 truncate">
                <Trash2 class="w-[17px] h-[17px] shrink-0 opacity-85" />
                <span class="truncate">{{ $t('homeParity.trashNav') }}</span>
              </span>
              <span
                v-if="workspaceStore.trashedBases.length > 0"
                class="nc-trash-count-badge px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums"
                style="background-color: rgba(239, 68, 68, 0.12); color: #dc2626"
              >
                {{ workspaceStore.trashedBases.length }}
              </span>
            </NuxtLink>
          </div>

          <div class="border-t" :style="{ borderColor: 'var(--nc-border-subtle)' }" />

          <!-- Workspaces Switcher Section (with hover ... menu: Rename / Star / Settings / Delete) -->
          <div class="space-y-1">
            <div class="px-2.5 flex items-center justify-between">
              <button
                type="button"
                class="border-0 bg-transparent p-0 flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-wider cursor-pointer"
                :style="{ color: 'var(--nc-text-muted)' }"
                @click="workspacesExpanded = !workspacesExpanded"
              >
                <ChevronDown v-if="workspacesExpanded" class="w-3.5 h-3.5" />
                <ChevronRight v-else class="w-3.5 h-3.5" />
                <span>{{ $t('workspace.sectionWorkspace') }}</span>
              </button>
              <button
                type="button"
                class="w-6 h-6 rounded-[4px] border-0 bg-transparent flex items-center justify-center cursor-pointer hover:bg-[var(--nc-hover-bg)]"
                :style="{ color: 'var(--nc-text-muted)' }"
                :title="$t('workspace.newWorkspace')"
                @click="newWorkspaceModal = true"
              >
                <Plus class="w-3.5 h-3.5" />
              </button>
            </div>

            <div v-if="workspacesExpanded" class="space-y-0.5 pt-0.5">
              <div
                v-for="ws in workspaceStore.workspaces"
                :key="ws.id"
                class="nc-sidebar-ws-row group h-[36px] px-2.5 rounded-[6px] flex items-center justify-between gap-1 text-[13.5px] cursor-pointer transition-colors hover:bg-[var(--nc-hover-bg)]"
                :style="
                  isWorkspaceRowActive(ws.id)
                    ? { backgroundColor: 'var(--nc-sidebar-active-bg)', color: 'var(--nc-text-primary)', fontWeight: 600 }
                    : { backgroundColor: 'transparent', color: 'var(--nc-text-secondary)' }
                "
                @click="navigateTo(`/${ws.id}`)"
              >
                <span class="flex items-center gap-2.5 min-w-0 flex-1">
                  <span
                    class="w-6 h-6 rounded-[5px] flex items-center justify-center text-[11px] font-bold text-white shrink-0"
                    style="background: var(--at-blue)"
                  >
                    {{ (ws.title || 'W').slice(0, 1).toUpperCase() }}
                  </span>
                  <span class="truncate">{{ ws.title }}</span>
                </span>

                <div class="flex items-center gap-0.5 shrink-0">
                  <Star
                    v-if="ws.is_starred"
                    class="w-3.5 h-3.5 shrink-0"
                    style="color: #eab308"
                    fill="currentColor"
                  />
                  <a-dropdown trigger="click" placement="bottomRight">
                    <button
                      type="button"
                      class="nc-ws-row-more-btn w-6 h-6 rounded-[4px] border-0 bg-transparent opacity-0 group-hover:opacity-100 focus:opacity-100 hover:bg-[var(--nc-bg-subtle)] flex items-center justify-center cursor-pointer"
                      :style="{ color: 'var(--nc-text-muted)' }"
                      @click.stop
                    >
                      <MoreHorizontal class="w-3.5 h-3.5" />
                    </button>
                    <template #overlay>
                      <a-menu>
                        <a-menu-item @click="openRenameWorkspace(ws)">
                          {{ $t('homeParity.renameWorkspace') }}
                        </a-menu-item>
                        <a-menu-item @click="toggleStarWorkspace(ws)">
                          {{ ws.is_starred ? $t('homeParity.unstarWorkspace') : $t('homeParity.starWorkspace') }}
                        </a-menu-item>
                        <a-menu-item @click="navigateTo(`/${ws.id}/settings`)">
                          {{ $t('workspace.settings') }}
                        </a-menu-item>
                        <a-menu-divider />
                        <a-menu-item
                          danger
                          :disabled="workspaceStore.workspaces.length <= 1"
                          @click="confirmDeleteWorkspace(ws)"
                        >
                          {{ $t('homeParity.deleteWorkspace') }}
                        </a-menu-item>
                      </a-menu>
                    </template>
                  </a-dropdown>
                </div>
              </div>
            </div>
          </div>

          <div class="border-t" :style="{ borderColor: 'var(--nc-border-subtle)' }" />

          <!-- Workspace Administration Links -->
          <div class="space-y-0.5">
            <NuxtLink
              v-for="item in adminNavItems"
              :key="item.key"
              :to="item.to"
              class="h-[36px] px-3 rounded-[6px] flex items-center justify-between text-[13.5px] font-medium no-underline transition-colors hover:bg-[var(--nc-hover-bg)]"
              :style="
                isNavActive(item.to)
                  ? { backgroundColor: 'var(--nc-sidebar-active-bg)', color: 'var(--nc-text-primary)', fontWeight: 600 }
                  : { color: 'var(--nc-text-secondary)' }
              "
            >
              <span class="flex items-center gap-2.5 truncate">
                <component :is="item.icon" class="w-[17px] h-[17px] shrink-0 opacity-85" />
                <span class="truncate">{{ $t(item.labelKey) }}</span>
              </span>
              <span
                v-if="item.badge !== undefined"
                class="px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums"
                :style="{ backgroundColor: 'var(--color-gray-100)', color: 'var(--nc-text-muted)' }"
              >
                {{ item.badge }}
              </span>
            </NuxtLink>
          </div>
        </nav>

        <!-- Bottom Resources (Swagger API Docs link) -->
        <div
          class="p-3 border-t shrink-0"
          :style="{ borderColor: 'var(--nc-border-subtle)' }"
        >
          <a
            :href="`${apiBase}/swagger`"
            target="_blank"
            rel="noopener"
            class="h-[34px] px-3 rounded-[6px] flex items-center gap-2.5 text-[13px] font-medium no-underline hover:bg-[var(--nc-hover-bg)] transition-colors"
            :style="{ color: 'var(--nc-text-secondary)' }"
          >
            <BookOpen class="w-4 h-4 shrink-0 opacity-75" />
            <span>{{ $t('workspace.documentation') }}</span>
          </a>
        </div>
      </aside>

      <!-- Main Content Body -->
      <main class="flex-1 min-w-0 overflow-y-auto" :style="{ backgroundColor: 'var(--nc-bg-subtler)' }">
        <slot />
      </main>
    </div>

    <!-- Notifications Drawer & Workspace API Tokens Modal -->
    <ShellNotificationsDrawer :open="notificationsOpen" @close="notificationsOpen = false" />
    <ShellWorkspaceApiTokensModal />

    <!-- Create Workspace Modal -->
    <a-modal
      v-model:open="newWorkspaceModal"
      :title="$t('workspace.newWorkspace')"
      :confirm-loading="creatingWorkspace"
      @ok="handleCreateWorkspace"
    >
      <div class="py-2">
        <label class="block text-xs font-medium mb-1.5">{{ $t('workspace.workspaceName') }}</label>
        <a-input
          v-model:value="newWorkspaceTitle"
          :placeholder="$t('workspace.workspaceName')"
          @press-enter="handleCreateWorkspace"
        />
      </div>
    </a-modal>

    <!-- Rename Workspace Modal -->
    <a-modal
      v-model:open="renameWorkspaceModal"
      :title="$t('homeParity.renameWorkspace')"
      :confirm-loading="renamingWorkspace"
      @ok="handleRenameWorkspace"
    >
      <div class="py-2">
        <label class="block text-xs font-medium mb-1.5">{{ $t('workspace.workspaceName') }}</label>
        <a-input
          v-model:value="renameWorkspaceTitle"
          @press-enter="handleRenameWorkspace"
        />
      </div>
    </a-modal>

    <!-- Delete Workspace Confirmation Modal -->
    <a-modal
      v-model:open="deleteWorkspaceModal"
      :title="$t('homeParity.deleteWorkspace')"
      :ok-text="$t('common.delete')"
      :cancel-text="$t('common.cancel')"
      ok-type="danger"
      :confirm-loading="deletingWorkspace"
      @ok="handleDeleteWorkspace"
    >
      <p class="text-[13px] m-0 leading-relaxed">
        {{ $t('homeParity.deleteWorkspaceConfirm', { name: deleteWorkspaceTarget?.title || '' }) }}
      </p>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import {
  Bell,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Globe,
  HelpCircle,
  Home,
  Menu,
  Moon,
  MoreHorizontal,
  Plug,
  Plus,
  Search,
  Settings,
  Star,
  Sun,
  Trash2,
  Users,
} from 'lucide-vue-next';
import type { WorkspaceDto } from '@nc/shared';
import { message } from 'ant-design-vue';
import { resolveBaseIconComponent } from '~/utils/baseIcons';

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();
const workspaceStore = useWorkspaceStore();
const uiStore = useUiStore();
const { apiBase } = useApi();
const { t, locale, setLocale } = useI18n();

const wid = computed(() => String(route.params.wid || workspaceStore.currentWorkspace?.id || ''));
const sidebarCollapsed = ref(false);
const starredExpanded = ref(true);
const workspacesExpanded = ref(true);
const notificationsOpen = ref(false);

const newWorkspaceModal = ref(false);
const newWorkspaceTitle = ref('');
const creatingWorkspace = ref(false);

const renameWorkspaceModal = ref(false);
const renameWorkspaceId = ref('');
const renameWorkspaceTitle = ref('');
const renamingWorkspace = ref(false);

const deleteWorkspaceModal = ref(false);
const deleteWorkspaceTarget = ref<WorkspaceDto | null>(null);
const deletingWorkspace = ref(false);

const isHomeAggregatedActive = computed(
  () => route.path === `/${wid.value}` && route.query.view === 'home',
);
const isTrashActive = computed(
  () => route.path === `/${wid.value}` && route.query.view === 'trash',
);

function isWorkspaceRowActive(targetWid: string) {
  return route.path === `/${targetWid}` && !route.query.view;
}

const adminNavItems = computed(() => [
  {
    key: 'members',
    labelKey: 'workspace.membersAndTeams',
    icon: Users,
    to: `/${wid.value}/members`,
    badge: workspaceStore.currentWorkspace?.members_count ?? 1,
  },
  {
    key: 'integrations',
    labelKey: 'workspace.integrations',
    icon: Plug,
    to: `/${wid.value}/integrations`,
  },
  {
    key: 'settings',
    labelKey: 'workspace.settings',
    icon: Settings,
    to: `/${wid.value}/settings`,
  },
]);

function isNavActive(targetPath: string) {
  return route.path === targetPath;
}

async function toggleQuickLang() {
  const next = locale.value === 'en' ? 'vi' : 'en';
  authStore.setLocalePreference(next);
  await setLocale(next);
}

function toggleQuickTheme() {
  authStore.setTheme(authStore.resolvedDark ? 'light' : 'dark');
}

async function handleCreateWorkspace() {
  if (!newWorkspaceTitle.value.trim()) return;
  creatingWorkspace.value = true;
  try {
    const ws = await workspaceStore.createWorkspace(newWorkspaceTitle.value.trim());
    newWorkspaceTitle.value = '';
    newWorkspaceModal.value = false;
    await router.push(`/${ws.id}`);
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Failed to create workspace');
  } finally {
    creatingWorkspace.value = false;
  }
}

function openRenameWorkspace(ws: WorkspaceDto) {
  renameWorkspaceId.value = ws.id;
  renameWorkspaceTitle.value = ws.title || '';
  renameWorkspaceModal.value = true;
}

async function handleRenameWorkspace() {
  if (!renameWorkspaceId.value || !renameWorkspaceTitle.value.trim()) return;
  renamingWorkspace.value = true;
  try {
    await workspaceStore.updateWorkspace(renameWorkspaceId.value, {
      title: renameWorkspaceTitle.value.trim(),
    });
    renameWorkspaceModal.value = false;
    message.success(t('homeParity.workspaceRenamed'));
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Rename failed');
  } finally {
    renamingWorkspace.value = false;
  }
}

async function toggleStarWorkspace(ws: WorkspaceDto) {
  try {
    await workspaceStore.updateWorkspace(ws.id, { is_starred: !ws.is_starred });
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Failed to update star');
  }
}

function confirmDeleteWorkspace(ws: WorkspaceDto) {
  deleteWorkspaceTarget.value = ws;
  deleteWorkspaceModal.value = true;
}

async function handleDeleteWorkspace() {
  if (!deleteWorkspaceTarget.value) return;
  const targetId = deleteWorkspaceTarget.value.id;
  deletingWorkspace.value = true;
  try {
    await workspaceStore.deleteWorkspace(targetId);
    deleteWorkspaceModal.value = false;
    deleteWorkspaceTarget.value = null;
    message.success(t('homeParity.workspaceDeleted'));
    if (wid.value === targetId && workspaceStore.workspaces[0]) {
      await router.replace(`/${workspaceStore.workspaces[0].id}`);
    }
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Delete failed');
  } finally {
    deletingWorkspace.value = false;
  }
}

onMounted(async () => {
  const user = authStore.initialized ? authStore.user : await authStore.fetchMe();
  if (!user) return;
  await Promise.all([
    workspaceStore.fetchAllBases().catch(() => {}),
    workspaceStore.fetchTrashedBases().catch(() => {}),
  ]);
});
</script>
