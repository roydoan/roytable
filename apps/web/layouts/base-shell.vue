<template>
  <div class="h-screen w-screen flex overflow-hidden nc-h-screen">
    <!-- COLUMN 1: Universal Left Rail (58px wide, Airtable-style) -->
    <nav
      class="shrink-0 h-full border-r flex flex-col items-center justify-between py-2.5 select-none"
      :style="{
        width: '58px',
        minWidth: '58px',
        maxWidth: '58px',
        backgroundColor: 'var(--color-minisidebar-bg)',
        borderColor: 'var(--nc-grid-line)',
      }"
      aria-label="Universal navigation rail"
    >
      <!-- Top Group: RoyTable Brand Logo + Circular RoyAI Trigger -->
      <div class="flex flex-col items-center gap-2.5 w-full px-1">
        <NuxtLink
          :to="`/${wid}`"
          class="w-[36px] h-[36px] rounded-[7px] flex items-center justify-center no-underline bg-white border overflow-hidden shadow-sm transition-transform hover:scale-105"
          :style="{ borderColor: 'var(--nc-border-subtle)' }"
          :title="workspaceStore.currentWorkspace?.title || $t('app.name')"
        >
          <img src="/logo-64.png" alt="RoyTable" class="w-full h-full object-contain" />
        </NuxtLink>

        <button
          type="button"
          class="w-[32px] h-[32px] rounded-full border flex items-center justify-center cursor-pointer transition-all"
          :style="
            uiStore.aiPanelOpen
              ? {
                  backgroundColor: 'var(--nc-nocoai-fab-bg)',
                  color: 'var(--nc-nocoai-fab-text)',
                  borderColor: 'var(--at-pink-light1)',
                }
              : {
                  backgroundColor: 'transparent',
                  color: 'var(--nc-text-secondary)',
                  borderColor: 'var(--nc-border-subtle)',
                }
          "
          :title="`${$t('shell.ai.title')} (Ctrl+J)`"
          @click="uiStore.aiPanelOpen ? closeAiDrawer() : openAiDrawer()"
        >
          <Sparkles class="w-[17px] h-[17px]" :stroke-width="1.75" />
        </button>
      </div>

      <!-- Bottom Utility Group: Bookmarks, Notifications, Help, Search, Profile -->
      <div class="flex flex-col items-center gap-1.5 w-full px-1">
        <button
          type="button"
          class="nc-rail-icon-btn"
          :title="$t('shell.miniRail.bookmarks')"
          @click="uiStore.bookmarksDrawerOpen = true"
        >
          <Bookmark class="w-[20px] h-[20px]" :stroke-width="1.75" />
        </button>

        <button
          type="button"
          class="nc-rail-icon-btn"
          :title="$t('shell.miniRail.activity')"
          @click="notificationsOpen = true"
        >
          <Bell class="w-[20px] h-[20px]" :stroke-width="1.75" />
        </button>

        <button
          type="button"
          class="nc-rail-icon-btn"
          :title="`${$t('shell.miniRail.help')} (Ctrl+/)`"
          @click="uiStore.shortcutsModalOpen = true"
        >
          <HelpCircle class="w-[20px] h-[20px]" :stroke-width="1.75" />
        </button>

        <button
          type="button"
          class="nc-rail-icon-btn"
          :title="`${$t('shell.topbar.searchInView')} (Ctrl+K)`"
          @click="uiStore.commandPaletteOpen = true"
        >
          <Search class="w-[20px] h-[20px]" :stroke-width="1.75" />
        </button>

        <div class="pt-1">
          <ShellProfileMenu placement="topRight" />
        </div>
      </div>
    </nav>

    <!-- COLUMN 2: Signature 3-Tier Airtable Base Area -->
    <div class="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
      <!-- TIER 1: Top Base Header Bar (56px) -->
      <header
        class="h-[56px] px-4 border-b flex items-center justify-between gap-3 shrink-0"
        :style="{
          backgroundColor: 'var(--nc-bg-elevated)',
          borderColor: 'var(--nc-grid-line)',
        }"
      >
        <!-- Left: 32x32 Colored Base Tile + Base Title + Chevron Dropdown -->
        <div class="flex items-center gap-2.5 min-w-0">
          <a-dropdown trigger="click" placement="bottomLeft">
            <button
              type="button"
              class="flex items-center gap-2.5 px-1.5 py-1 rounded-[6px] border-0 bg-transparent cursor-pointer hover:bg-[var(--nc-hover-bg)] min-w-0"
              :style="{ color: 'var(--nc-text-primary)' }"
            >
              <span
                class="w-[34px] h-[34px] rounded-[6px] flex items-center justify-center text-white text-[15px] font-bold shrink-0 shadow-sm"
                :style="{ backgroundColor: baseAccentColor }"
              >
                <component
                  :is="resolveBaseIconComponent(baseStore.currentBase?.icon)"
                  v-if="resolveBaseIconComponent(baseStore.currentBase?.icon)"
                  class="w-[18px] h-[18px]"
                />
                <span v-else>{{ (baseStore.currentBase?.title || 'R').slice(0, 1).toUpperCase() }}</span>
              </span>
              <span class="text-[16px] font-bold tracking-tight truncate max-w-[200px]">
                {{ baseStore.currentBase?.title || '...' }}
              </span>
              <ChevronDown class="w-4 h-4 shrink-0 opacity-60" />
            </button>

            <template #overlay>
              <div
                class="w-[260px] rounded-xl p-1.5 shadow-xl border"
                :style="{
                  backgroundColor: 'var(--nc-bg-elevated)',
                  borderColor: 'var(--nc-border-subtle)',
                  color: 'var(--nc-text-primary)',
                }"
              >
                <div
                  class="px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-wider"
                  :style="{ color: 'var(--nc-text-muted)' }"
                >
                  {{ $t('workspace.tabProjects') }}
                </div>
                <div class="max-h-[180px] overflow-y-auto space-y-0.5">
                  <button
                    v-for="b in workspaceStore.bases"
                    :key="b.id"
                    type="button"
                    class="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md border-0 bg-transparent text-[13px] cursor-pointer hover:bg-[var(--nc-hover-bg)]"
                    :style="{ color: 'var(--nc-text-primary)' }"
                    @click="navigateTo(`/${wid}/${b.id}`)"
                  >
                    <span class="flex items-center gap-2 min-w-0">
                      <span
                        class="w-2.5 h-2.5 rounded-sm shrink-0"
                        :style="{ backgroundColor: b.color || 'var(--at-blue)' }"
                      />
                      <span class="truncate">{{ b.title }}</span>
                    </span>
                    <Check v-if="b.id === bid" class="w-3.5 h-3.5 text-[#166EE1] shrink-0" />
                  </button>
                </div>

                <div class="my-1 border-t" :style="{ borderColor: 'var(--nc-border-subtle)' }" />

                <button
                  type="button"
                  class="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md border-0 bg-transparent text-[13px] cursor-pointer hover:bg-[var(--nc-hover-bg)]"
                  :style="{ color: 'var(--nc-text-primary)' }"
                  @click="openSettings('base-type')"
                >
                  <Pencil class="w-3.5 h-3.5 opacity-70" />
                  <span>{{ $t('workspace.renameProject') }}</span>
                </button>
                <button
                  type="button"
                  class="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md border-0 bg-transparent text-[13px] cursor-pointer hover:bg-[var(--nc-hover-bg)]"
                  :style="{ color: 'var(--nc-text-primary)' }"
                  @click="openSettings('members')"
                >
                  <Settings class="w-3.5 h-3.5 opacity-70" />
                  <span>{{ $t('settings.title') }}</span>
                </button>
                <button
                  type="button"
                  class="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md border-0 bg-transparent text-[13px] cursor-pointer hover:bg-[var(--nc-hover-bg)]"
                  :style="{ color: 'var(--nc-text-primary)' }"
                  @click="navigateTo(`/${wid}/settings`)"
                >
                  <Download class="w-3.5 h-3.5 opacity-70" />
                  <span>{{ $t('migration.title') }}</span>
                </button>
                <button
                  type="button"
                  class="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md border-0 bg-transparent text-[13px] text-red-500 cursor-pointer hover:bg-[var(--nc-hover-bg)]"
                  @click="confirmDeleteBase"
                >
                  <Trash2 class="w-3.5 h-3.5" />
                  <span>{{ $t('common.delete') }}</span>
                </button>
              </div>
            </template>
          </a-dropdown>
        </div>

        <!-- Center: Horizontal Section Tabs (Data | Automations | Interfaces | Dashboards | Docs) -->
        <nav class="h-full flex items-center gap-6 nc-no-scrollbar" aria-label="Base sections">
          <button
            type="button"
            class="nc-top-tab"
            :class="{ 'is-active': activeTopTab === 'data' }"
            :style="activeTopTab === 'data' ? { color: 'var(--nc-text-primary)' } : {}"
            @click="switchToData"
          >
            <span>{{ $t('shell.topbar.data') }}</span>
            <span
              v-if="activeTopTab === 'data'"
              class="nc-top-tab-bar"
              :style="{ backgroundColor: baseAccentColor }"
            />
          </button>

          <NuxtLink
            :to="`/${wid}/${bid}/workflows`"
            class="nc-top-tab no-underline"
            :class="{ 'is-active': activeTopTab === 'workflows' }"
            :style="activeTopTab === 'workflows' ? { color: 'var(--nc-text-primary)' } : {}"
          >
            <span>{{ $t('shell.topbar.automations') }}</span>
            <span
              v-if="activeTopTab === 'workflows'"
              class="nc-top-tab-bar"
              :style="{ backgroundColor: baseAccentColor }"
            />
          </NuxtLink>

          <NuxtLink
            :to="`/${wid}/${bid}/interfaces`"
            class="nc-top-tab no-underline"
            :class="{ 'is-active': activeTopTab === 'apps' }"
            :style="activeTopTab === 'apps' ? { color: 'var(--nc-text-primary)' } : {}"
          >
            <span>{{ $t('shell.topbar.interfaces') }}</span>
            <span
              v-if="activeTopTab === 'apps'"
              class="nc-top-tab-bar"
              :style="{ backgroundColor: baseAccentColor }"
            />
          </NuxtLink>

          <!-- Dashboards Dropdown Tab -->
          <a-dropdown trigger="click" placement="bottom">
            <button
              type="button"
              class="nc-top-tab"
              :class="{ 'is-active': activeTopTab === 'dashboards' }"
              :style="activeTopTab === 'dashboards' ? { color: 'var(--nc-text-primary)' } : {}"
            >
              <span>{{ $t('shell.topbar.dashboards') }}</span>
              <ChevronDown class="w-3 h-3 opacity-60" />
              <span
                v-if="activeTopTab === 'dashboards'"
                class="nc-top-tab-bar"
                :style="{ backgroundColor: baseAccentColor }"
              />
            </button>
            <template #overlay>
              <div
                class="w-[220px] rounded-xl p-1.5 shadow-xl border"
                :style="{
                  backgroundColor: 'var(--nc-bg-elevated)',
                  borderColor: 'var(--nc-border-subtle)',
                  color: 'var(--nc-text-primary)',
                }"
              >
                <button
                  v-for="d in dashboardSections"
                  :key="d.id"
                  type="button"
                  class="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md border-0 bg-transparent text-[13px] cursor-pointer hover:bg-[var(--nc-hover-bg)]"
                  :style="{ color: 'var(--nc-text-primary)' }"
                  @click="selectSection(d.id)"
                >
                  <span class="flex items-center gap-2 truncate">
                    <LayoutDashboard class="w-3.5 h-3.5 opacity-70" />
                    <span class="truncate">{{ d.title }}</span>
                  </span>
                  <Check v-if="baseStore.activeSectionId === d.id" class="w-3.5 h-3.5 text-[#166EE1]" />
                </button>
                <div v-if="dashboardSections.length > 0" class="my-1 border-t" :style="{ borderColor: 'var(--nc-border-subtle)' }" />
                <button
                  type="button"
                  class="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md border-0 bg-transparent text-[13px] font-medium text-[#166EE1] cursor-pointer hover:bg-[var(--nc-hover-bg)]"
                  @click="openCreateSectionModal('dashboard', null)"
                >
                  <Plus class="w-3.5 h-3.5" />
                  <span>+ {{ $t('shell.sidebar.dashboard') }}</span>
                </button>
              </div>
            </template>
          </a-dropdown>

          <!-- Docs Dropdown Tab -->
          <a-dropdown trigger="click" placement="bottom">
            <button
              type="button"
              class="nc-top-tab"
              :class="{ 'is-active': activeTopTab === 'docs' }"
              :style="activeTopTab === 'docs' ? { color: 'var(--nc-text-primary)' } : {}"
            >
              <span>{{ $t('shell.topbar.docs') }}</span>
              <ChevronDown class="w-3 h-3 opacity-60" />
              <span
                v-if="activeTopTab === 'docs'"
                class="nc-top-tab-bar"
                :style="{ backgroundColor: baseAccentColor }"
              />
            </button>
            <template #overlay>
              <div
                class="w-[220px] rounded-xl p-1.5 shadow-xl border"
                :style="{
                  backgroundColor: 'var(--nc-bg-elevated)',
                  borderColor: 'var(--nc-border-subtle)',
                  color: 'var(--nc-text-primary)',
                }"
              >
                <button
                  v-for="doc in docSections"
                  :key="doc.id"
                  type="button"
                  class="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md border-0 bg-transparent text-[13px] cursor-pointer hover:bg-[var(--nc-hover-bg)]"
                  :style="{ color: 'var(--nc-text-primary)' }"
                  @click="selectSection(doc.id)"
                >
                  <span class="flex items-center gap-2 truncate">
                    <FileText class="w-3.5 h-3.5 opacity-70" />
                    <span class="truncate">{{ doc.title }}</span>
                  </span>
                  <Check v-if="baseStore.activeSectionId === doc.id" class="w-3.5 h-3.5 text-[#166EE1]" />
                </button>
                <div v-if="docSections.length > 0" class="my-1 border-t" :style="{ borderColor: 'var(--nc-border-subtle)' }" />
                <button
                  type="button"
                  class="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md border-0 bg-transparent text-[13px] font-medium text-[#166EE1] cursor-pointer hover:bg-[var(--nc-hover-bg)]"
                  @click="openCreateSectionModal('document', null)"
                >
                  <Plus class="w-3.5 h-3.5" />
                  <span>+ {{ $t('shell.sidebar.document') }}</span>
                </button>
              </div>
            </template>
          </a-dropdown>
        </nav>

        <!-- Right: History/Snapshots, Trash, Project Settings, Copy Link, Solid Share CTA -->
        <div class="flex items-center gap-1.5 shrink-0">
          <a-dropdown v-model:open="historyMenuOpen" trigger="click" placement="bottomRight">
            <button
              type="button"
              class="nc-icon-btn !w-[28px] !h-[28px]"
              :title="$t('shell.topbar.history')"
            >
              <History class="w-4 h-4" />
            </button>
            <template #overlay>
              <div
                class="w-[220px] rounded-xl p-1.5 shadow-xl border"
                :style="{
                  backgroundColor: 'var(--nc-bg-elevated)',
                  borderColor: 'var(--nc-border-subtle)',
                  color: 'var(--nc-text-primary)',
                }"
              >
                <button
                  type="button"
                  class="nc-history-undo-btn w-full flex items-center justify-between px-2.5 py-1.5 rounded-md border-0 bg-transparent text-[13px] transition-colors"
                  :class="historyStore.canUndo ? 'cursor-pointer hover:bg-[var(--nc-hover-bg)]' : 'opacity-45 cursor-not-allowed'"
                  :disabled="!historyStore.canUndo"
                  :style="{ color: 'var(--nc-text-primary)' }"
                  @click="handleHistoryUndo"
                >
                  <span>{{ $t('shell.topbar.undo') }}</span>
                  <span class="nc-kbd-chip">Ctrl Z</span>
                </button>
                <button
                  type="button"
                  class="nc-history-redo-btn w-full flex items-center justify-between px-2.5 py-1.5 rounded-md border-0 bg-transparent text-[13px] transition-colors"
                  :class="historyStore.canRedo ? 'cursor-pointer hover:bg-[var(--nc-hover-bg)]' : 'opacity-45 cursor-not-allowed'"
                  :disabled="!historyStore.canRedo"
                  :style="{ color: 'var(--nc-text-primary)' }"
                  @click="handleHistoryRedo"
                >
                  <span>{{ $t('shell.topbar.redo') }}</span>
                  <span class="nc-kbd-chip">Ctrl Y</span>
                </button>
                <div class="my-1 border-t" :style="{ borderColor: 'var(--nc-border-subtle)' }" />
                <button
                  type="button"
                  class="w-full text-left px-2.5 py-1.5 rounded-md border-0 bg-transparent text-[13px] cursor-pointer hover:bg-[var(--nc-hover-bg)]"
                  :style="{ color: 'var(--nc-text-primary)' }"
                  @click="openSettings('snapshots')"
                >
                  {{ $t('shell.topbar.snapshots') }}
                </button>
                <button
                  type="button"
                  class="w-full text-left px-2.5 py-1.5 rounded-md border-0 bg-transparent text-[13px] cursor-pointer hover:bg-[var(--nc-hover-bg)]"
                  :style="{ color: 'var(--nc-text-primary)' }"
                  @click="openSettings('record-trash')"
                >
                  {{ $t('shell.topbar.projectTrash') }}
                </button>
              </div>
            </template>
          </a-dropdown>

          <button
            type="button"
            class="nc-icon-btn !w-[28px] !h-[28px]"
            :title="$t('shell.topbar.projectTrash')"
            @click="openSettings('record-trash')"
          >
            <Trash2 class="w-4 h-4" />
          </button>

          <button
            type="button"
            class="nc-icon-btn !w-[28px] !h-[28px]"
            :title="$t('shell.miniRail.settings')"
            @click="openSettings('members')"
          >
            <Settings class="w-4 h-4" />
          </button>

          <button
            type="button"
            class="nc-icon-btn !w-[28px] !h-[28px]"
            :title="$t('shell.topbar.copyLink')"
            @click="copyBaseLink"
          >
            <Link2 class="w-4 h-4" />
          </button>

          <button
            type="button"
            class="h-[34px] px-3.5 rounded-[6px] border-0 text-white text-[13.5px] font-medium flex items-center gap-1.5 cursor-pointer shrink-0 transition-opacity hover:opacity-90"
            :style="{ backgroundColor: baseAccentColor, boxShadow: 'var(--elevation-low)' }"
            @click="onShareClick"
          >
            <Share2 class="w-4 h-4" />
            <span>{{ $t('shell.topbar.share') }}</span>
          </button>
        </div>
      </header>

      <!-- TIER 2: Horizontal Table Tab Bar (36px, tinted by base Light3 theme on Data route) -->
      <div
        v-if="activeRail === 'data'"
        class="nc-table-tabbar h-[36px] px-2 border-b flex items-end justify-between gap-2 shrink-0 select-none overflow-hidden"
        :style="{
          backgroundColor: tableBarTintBg,
          borderColor: 'var(--nc-grid-line)',
        }"
      >
        <!-- Left: Horizontal Table Tabs + Add Table -->
        <div class="nc-table-tab-strip flex items-end min-w-0 nc-no-scrollbar h-full">
          <template v-for="(tblSec, tIdx) in tableSections" :key="tblSec.id">
            <span
              v-if="tIdx > 0 && !isTableTabActive(tblSec.id) && !isTableTabActive(tableSections[tIdx - 1].id)"
              class="w-[1px] h-[16px] self-center shrink-0"
              :style="{ backgroundColor: 'var(--nc-border-subtle)' }"
            />
            <div
              class="px-3.5 flex items-center gap-1.5 text-[13.5px] cursor-pointer transition-all shrink-0 rounded-t-[6px]"
              :class="isTableTabActive(tblSec.id) ? 'h-[33px] relative z-[2]' : 'h-[32px] hover:bg-black/5 dark:hover:bg-white/5'"
              :style="
                isTableTabActive(tblSec.id)
                  ? {
                      backgroundColor: 'var(--nc-bg-elevated)',
                      color: 'var(--nc-text-primary)',
                      fontWeight: 600,
                      boxShadow: 'var(--elevation-low)',
                    }
                  : {
                      backgroundColor: 'transparent',
                      color: 'var(--nc-text-secondary)',
                      fontWeight: 500,
                    }
              "
              @click="selectSection(tblSec.id)"
              @contextmenu.prevent="(e) => openTableTabContextMenu(e, tblSec)"
            >
              <span class="truncate max-w-[160px]">{{ tblSec.title }}</span>

              <a-dropdown v-if="isTableTabActive(tblSec.id)" trigger="click" placement="bottomLeft">
                <button
                  type="button"
                  class="w-4 h-4 rounded border-0 bg-transparent flex items-center justify-center cursor-pointer hover:bg-[var(--nc-hover-bg)] opacity-70 hover:opacity-100"
                  :style="{ color: 'var(--nc-text-primary)' }"
                  @click.stop
                >
                  <ChevronDown class="w-3 h-3" />
                </button>
                <template #overlay>
                  <div
                    class="w-[340px] max-h-[450px] overflow-y-auto rounded-[8px] p-3 border space-y-0.5"
                    :style="{
                      backgroundColor: 'var(--nc-bg-elevated)',
                      borderColor: 'var(--nc-border-subtle)',
                      boxShadow: 'var(--elevation-high)',
                      color: 'var(--nc-text-primary)',
                    }"
                  >
                    <button
                      type="button"
                      class="w-full h-[36px] flex items-center gap-2.5 px-2.5 rounded-[6px] border-0 bg-transparent text-[13.5px] cursor-pointer hover:bg-[var(--nc-hover-bg)]"
                      :style="{ color: 'var(--nc-text-primary)' }"
                      @click="openRenameTable(tblSec)"
                    >
                      <Pencil class="w-4 h-4 opacity-70" />
                      <span>{{ $t('shell.tableBar.renameTable') }}</span>
                    </button>
                    <button
                      type="button"
                      class="w-full h-[36px] flex items-center gap-2.5 px-2.5 rounded-[6px] border-0 bg-transparent text-[13.5px] cursor-pointer hover:bg-[var(--nc-hover-bg)]"
                      :style="{ color: 'var(--nc-text-primary)' }"
                      @click="uiStore.openTableTools('field')"
                    >
                      <SlidersHorizontal class="w-4 h-4 opacity-70" />
                      <span>{{ $t('tools.manageFields') }}</span>
                    </button>
                    <button
                      type="button"
                      class="w-full h-[36px] flex items-center gap-2.5 px-2.5 rounded-[6px] border-0 bg-transparent text-[13.5px] cursor-pointer hover:bg-[var(--nc-hover-bg)]"
                      :style="{ color: 'var(--nc-text-primary)' }"
                      @click="uiStore.openTableTools('date-dependencies')"
                    >
                      <Link2 class="w-4 h-4 opacity-70" />
                      <span>{{ $t('dateDeps.configureMenu') }}</span>
                    </button>
                    <button
                      type="button"
                      class="w-full h-[36px] flex items-center gap-2.5 px-2.5 rounded-[6px] border-0 bg-transparent text-[13.5px] cursor-pointer hover:bg-[var(--nc-hover-bg)]"
                      :style="{ color: 'var(--nc-text-primary)' }"
                      @click="uiStore.openTableTools('import-export')"
                    >
                      <Download class="w-4 h-4 opacity-70" />
                      <span>{{ $t('tools.importExport') }}</span>
                    </button>
                    <div class="my-1.5 border-t" :style="{ borderColor: 'var(--nc-border-subtle)' }" />
                    <button
                      type="button"
                      class="w-full h-[36px] flex items-center gap-2.5 px-2.5 rounded-[6px] border-0 bg-transparent text-[13.5px] text-red-500 cursor-pointer hover:bg-[var(--nc-hover-bg)]"
                      @click="removeSection(tblSec.id)"
                    >
                      <Trash2 class="w-4 h-4" />
                      <span>{{ $t('shell.tableBar.deleteTable') }}</span>
                    </button>
                  </div>
                </template>
              </a-dropdown>
            </div>
          </template>

          <!-- Active Doc/Dashboard/Sync indicator pill when not viewing a table -->
          <div
            v-if="baseStore.activeSection && baseStore.activeSection.entity_type !== 'table'"
            class="h-[30px] px-3 flex items-center gap-1.5 text-[12.5px] font-semibold shrink-0 rounded-t-[6px]"
            :style="{
              backgroundColor: 'var(--nc-bg-elevated)',
              color: 'var(--nc-text-primary)',
              boxShadow: 'var(--elevation-low)',
            }"
          >
            <component :is="iconForType(baseStore.activeSection.entity_type)" class="w-3.5 h-3.5 text-[#166EE1]" />
            <span class="truncate max-w-[180px]">{{ baseStore.activeSection.title }}</span>
          </div>

          <!-- Airtable-Style "+ Add or import" Unified Dropdown -->
          <a-dropdown trigger="click" placement="bottomLeft">
            <button
              type="button"
              class="rt-add-or-import-btn h-[32px] px-2.5 mb-[2px] rounded-[6px] border-0 bg-transparent flex items-center gap-1.5 text-[13px] font-medium cursor-pointer hover:bg-black/5 dark:hover:bg-white/10 shrink-0"
              :style="{ color: 'var(--nc-text-secondary)' }"
            >
              <Plus class="w-4 h-4" />
              <span>{{ $t('shell.tableBar.addTable') }}</span>
            </button>
            <template #overlay>
              <div
                class="rt-add-or-import-menu w-[260px] rounded-[8px] p-2 border space-y-1"
                :style="{
                  backgroundColor: 'var(--nc-bg-elevated)',
                  borderColor: 'var(--nc-border-subtle)',
                  boxShadow: 'var(--elevation-high)',
                  color: 'var(--nc-text-primary)',
                }"
              >
                <!-- Section 1: Add a blank table -->
                <div class="px-2.5 pt-1 pb-0.5 text-[11px] font-semibold uppercase tracking-wide" :style="{ color: 'var(--nc-text-muted)' }">
                  {{ $t('addImport.sectionBlank') }}
                </div>
                <button
                  type="button"
                  class="rt-add-blank-table-btn w-full h-[34px] flex items-center gap-2.5 px-2.5 rounded-[6px] border-0 bg-transparent text-[13px] font-medium cursor-pointer hover:bg-[var(--nc-hover-bg)]"
                  :style="{ color: 'var(--nc-text-primary)' }"
                  @click="openCreateSectionModal('table', null)"
                >
                  <Table2 class="w-4 h-4 opacity-75 shrink-0" />
                  <span>{{ $t('addImport.startFromScratch') }}</span>
                </button>

                <div class="my-1 border-t" :style="{ borderColor: 'var(--nc-border-subtle)' }" />

                <!-- Section 2: Build with RoyAI -->
                <div class="px-2.5 pt-1 pb-0.5 text-[11px] font-semibold uppercase tracking-wide" :style="{ color: 'var(--nc-text-muted)' }">
                  {{ $t('addImport.sectionAi') }}
                </div>
                <button
                  type="button"
                  class="w-full h-[34px] flex items-center gap-2.5 px-2.5 rounded-[6px] border-0 bg-transparent text-[13px] font-medium cursor-pointer hover:bg-[var(--nc-hover-bg)]"
                  :style="{ color: 'var(--at-blue)' }"
                  @click="uiStore.openTableTools('smart-import')"
                >
                  <Sparkles class="w-4 h-4 shrink-0" />
                  <span>{{ $t('tools.smartImport') }}</span>
                </button>

                <div class="my-1 border-t" :style="{ borderColor: 'var(--nc-border-subtle)' }" />

                <!-- Section 3: Import from other sources -->
                <div class="px-2.5 pt-1 pb-0.5 text-[11px] font-semibold uppercase tracking-wide" :style="{ color: 'var(--nc-text-muted)' }">
                  {{ $t('addImport.sectionSources') }}
                </div>
                <button
                  type="button"
                  class="rt-import-xlsx-btn w-full h-[32px] flex items-center gap-2.5 px-2.5 rounded-[6px] border-0 bg-transparent text-[13px] cursor-pointer hover:bg-[var(--nc-hover-bg)]"
                  :style="{ color: 'var(--nc-text-primary)' }"
                  @click="uiStore.openImportTool('xlsx', false)"
                >
                  <FileSpreadsheet class="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{{ $t('addImport.excelFile') }}</span>
                </button>
                <button
                  type="button"
                  class="rt-import-csv-btn w-full h-[32px] flex items-center gap-2.5 px-2.5 rounded-[6px] border-0 bg-transparent text-[13px] cursor-pointer hover:bg-[var(--nc-hover-bg)]"
                  :style="{ color: 'var(--nc-text-primary)' }"
                  @click="uiStore.openImportTool('csv', false)"
                >
                  <FileText class="w-4 h-4 text-blue-600 shrink-0" />
                  <span>{{ $t('addImport.csvFile') }}</span>
                </button>
                <button
                  type="button"
                  class="rt-import-json-btn w-full h-[32px] flex items-center gap-2.5 px-2.5 rounded-[6px] border-0 bg-transparent text-[13px] cursor-pointer hover:bg-[var(--nc-hover-bg)]"
                  :style="{ color: 'var(--nc-text-primary)' }"
                  @click="uiStore.openImportTool('json', false)"
                >
                  <Database class="w-4 h-4 text-amber-600 shrink-0" />
                  <span>{{ $t('addImport.jsonAirtableFile') }}</span>
                </button>
                <button
                  type="button"
                  class="rt-import-paste-btn w-full h-[32px] flex items-center gap-2.5 px-2.5 rounded-[6px] border-0 bg-transparent text-[13px] cursor-pointer hover:bg-[var(--nc-hover-bg)]"
                  :style="{ color: 'var(--nc-text-primary)' }"
                  @click="uiStore.openImportTool('csv', true)"
                >
                  <ClipboardPaste class="w-4 h-4 opacity-75 shrink-0" />
                  <span>{{ $t('addImport.pasteTableData') }}</span>
                </button>
              </div>
            </template>
          </a-dropdown>
        </div>

        <!-- Right: Extensions & Tools Dropdown -->
        <div class="flex items-center gap-1 shrink-0 pb-[2px]">
          <a-dropdown trigger="click" placement="bottomRight">
            <button
              type="button"
              class="h-[30px] px-2.5 rounded-[6px] border-0 bg-transparent flex items-center gap-1.5 text-[13.5px] font-medium cursor-pointer hover:bg-black/5 dark:hover:bg-white/10"
              :style="{ color: 'var(--nc-text-secondary)' }"
            >
              <SlidersHorizontal class="w-4 h-4" />
              <span>{{ $t('shell.toolbar.tools') }}</span>
              <ChevronDown class="w-3.5 h-3.5 opacity-60" />
            </button>
            <template #overlay>
              <a-menu>
                <a-menu-item @click="uiStore.openTableTools('field')">
                  {{ $t('tools.manageFields') }}
                </a-menu-item>
                <a-menu-item @click="uiStore.openTableTools('relation')">
                  {{ $t('tools.relationsErd') }}
                </a-menu-item>
                <a-menu-item @click="uiStore.openTableTools('webhook')">
                  {{ $t('phase5.webhooks.title') }}
                </a-menu-item>
                <a-menu-item @click="uiStore.openTableTools('date-dependencies')">
                  {{ $t('phase3.gantt.dateDependencies') }}
                </a-menu-item>
                <a-menu-item @click="uiStore.openTableTools('templates')">
                  {{ $t('phase3.governance.recordTemplates') }}
                </a-menu-item>
                <a-menu-item @click="uiStore.openTableTools('api')">
                  {{ $t('tools.apiSnippets') }}
                </a-menu-item>
                <a-menu-item @click="uiStore.openTableTools('smart-import')">
                  ✨ {{ $t('tools.smartImport') }}
                </a-menu-item>
                <a-menu-item @click="uiStore.openTableTools('import-export')">
                  {{ $t('tools.importExport') }}
                </a-menu-item>
              </a-menu>
            </template>
          </a-dropdown>

          <button
            type="button"
            class="h-[26px] w-[26px] rounded-[6px] border-0 bg-transparent flex items-center justify-center cursor-pointer hover:bg-black/5 dark:hover:bg-white/10"
            :style="{ color: 'var(--nc-text-secondary)' }"
            :title="$t('common.refresh')"
            @click="reloadBase"
          >
            <RotateCw class="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <!-- TIER 3: Full-Width View Toolbar Host (46px, spans 100% ABOVE View Sidebar + Grid!) -->
      <div
        v-show="showTableToolbarHost"
        id="nc-view-toolbar-host"
        class="w-full shrink-0"
      />

      <!-- TIER 4: Left View Sidebar (280px, collapsible) + Main Viewport + RoyAI Drawer -->
      <div class="flex-1 flex min-h-0 overflow-hidden">
        <Splitpanes class="nc-splitpanes h-full flex-1 min-w-0">
          <!-- Collapsible Left View Sidebar (~244px) — dedicated to Views of Active Table -->
          <Pane
            v-if="showViewSidebar"
            :size="sidebarSizePct"
            :min-size="11"
            :max-size="34"
            class="nc-sidebar-wrapper nc-new-sidebar"
          >
            <aside
              class="h-full w-full flex flex-col"
              :style="{
                backgroundColor: 'var(--color-sidebar-bg)',
                color: 'var(--nc-text-primary)',
              }"
            >
              <div class="p-3 space-y-2.5 shrink-0">
                <!-- + Create new... View Dropdown (38px tall, 14px) -->
                <a-dropdown v-model:open="createViewDropdownOpen" trigger="click">
                  <button
                    type="button"
                    class="nc-sidebar-create-new-btn w-full h-[38px] px-3 rounded-[6px] border-0 bg-transparent flex items-center gap-2.5 text-[14px] font-medium cursor-pointer hover:bg-[var(--nc-hover-bg)]"
                    :style="{ color: 'var(--nc-text-primary)' }"
                  >
                    <Plus class="w-[17px] h-[17px] text-[#166EE1]" />
                    <span>{{ $t('shell.sidebar.createViewLabel') }}</span>
                  </button>
                  <template #overlay>
                    <div
                      class="w-[224px] rounded-xl p-1.5 shadow-xl border space-y-0.5"
                      :style="{
                        backgroundColor: 'var(--nc-bg-elevated)',
                        borderColor: 'var(--nc-border-subtle)',
                        color: 'var(--nc-text-primary)',
                      }"
                    >
                      <button
                        v-for="vt in allViewTypes"
                        :key="vt.type"
                        type="button"
                        class="w-full h-[36px] flex items-center gap-2.5 px-2.5 rounded-[6px] border-0 bg-transparent text-[13.5px] cursor-pointer hover:bg-[var(--nc-hover-bg)]"
                        :style="{ color: 'var(--nc-text-primary)' }"
                        @click="createViewDropdownOpen = false; openCreateView(vt.type)"
                      >
                        <component :is="vt.icon" class="w-[17px] h-[17px] shrink-0" :style="{ color: vt.color }" />
                        <span>{{ $t(vt.labelKey) }}</span>
                      </button>
                      <div class="my-1 border-t" :style="{ borderColor: 'var(--nc-border-subtle)' }" />
                      <button
                        type="button"
                        class="nc-create-section-menu-btn w-full h-[36px] flex items-center gap-2.5 px-2.5 rounded-[6px] border-0 bg-transparent text-[13.5px] cursor-pointer hover:bg-[var(--nc-hover-bg)]"
                        :style="{ color: 'var(--nc-text-primary)' }"
                        @click="triggerCreateInlineSection"
                      >
                        <Folder class="w-[17px] h-[17px] text-[#166EE1]" />
                        <span>{{ $t('viewSections.createMenuLabel') }}</span>
                      </button>
                    </div>
                  </template>
                </a-dropdown>

                <!-- 36px Find a view Search Input (13.5px) -->
                <div
                  class="h-[36px] px-3 rounded-[6px] border flex items-center gap-2"
                  :style="{
                    backgroundColor: 'var(--nc-bg-elevated)',
                    borderColor: 'var(--nc-border-subtle)',
                  }"
                >
                  <Search class="w-4 h-4 shrink-0 opacity-50" />
                  <input
                    v-model="viewSearchQuery"
                    type="text"
                    class="w-full border-0 bg-transparent outline-none text-[13.5px]"
                    :style="{ color: 'var(--nc-text-primary)' }"
                    :placeholder="$t('shell.sidebar.findView')"
                  />
                </div>
              </div>

              <!-- View List & Folders -->
              <div class="flex-1 overflow-y-auto px-2 pb-4">
                <ShellTableViewsSidebarTree
                  v-if="baseStore.activeTable"
                  ref="viewsSidebarTreeRef"
                  :wid="wid"
                  :bid="bid"
                  :table-id="baseStore.activeTable.id"
                  :search-query="viewSearchQuery"
                />
              </div>
            </aside>
          </Pane>

          <!-- Main Viewport Slot -->
          <Pane class="flex-grow min-w-0 h-full">
            <div class="nc-container h-full w-full flex flex-col overflow-hidden">
              <slot />
            </div>
          </Pane>
        </Splitpanes>

        <!-- COLUMN 4: Right Docked RoyAI Drawer -->
        <AiRoyAiDrawer v-if="uiStore.aiPanelOpen" />
      </div>
    </div>

    <!-- Create Table / Document / Dashboard / Sync / Folder Modal -->
    <a-modal
      v-model:open="createSectionModal"
      :title="
        createSectionType === 'dashboard'
          ? $t('p1.dashboardModal.title')
          : createSectionType === 'table'
            ? $t('addImport.createTableTitle')
            : createSectionType === 'document'
              ? $t('addImport.createDocTitle')
              : $t('addImport.createFolderTitle')
      "
      :ok-text="createSectionType === 'dashboard' ? $t('p1.dashboardModal.createBtn') : undefined"
      :width="createSectionType === 'dashboard' ? 540 : 440"
      :confirm-loading="creatingSection"
      centered
      @ok="handleCreateSection"
    >
      <div v-if="createSectionType === 'dashboard'" class="space-y-4 py-2">
        <div>
          <label class="block text-xs font-semibold mb-1.5">{{ $t('p1.dashboardModal.nameLabel') }}</label>
          <a-input
            v-model:value="newSectionTitle"
            :placeholder="$t('p1.dashboardModal.namePlaceholder')"
            @press-enter="handleCreateSection"
          />
        </div>
        <div>
          <label class="block text-xs font-semibold mb-1.5">{{ $t('p1.dashboardModal.descLabel') }}</label>
          <a-textarea
            v-model:value="newDashboardDesc"
            :rows="2"
            :placeholder="$t('p1.dashboardModal.descPlaceholder')"
          />
        </div>
        <div>
          <label class="block text-xs font-semibold mb-1.5">{{ $t('p1.dashboardModal.sourceTableLabel') }}</label>
          <a-select v-model:value="newDashboardTableId" style="width: 100%">
            <a-select-option v-for="tbl in baseStore.tables" :key="tbl.id" :value="tbl.id">
              {{ tbl.title }}
            </a-select-option>
          </a-select>
        </div>
        <div>
          <label class="block text-xs font-semibold mb-1.5">{{ $t('p1.dashboardModal.presetLabel') }}</label>
          <div class="grid grid-cols-1 gap-2">
            <button
              v-for="preset in dashboardPresets"
              :key="preset.id"
              type="button"
              class="text-left p-3 rounded-[8px] border cursor-pointer transition-all flex items-start gap-3"
              :style="
                newDashboardPreset === preset.id
                  ? {
                      borderColor: '#166EE1',
                      backgroundColor: 'rgba(22, 110, 225, 0.06)',
                    }
                  : {
                      borderColor: 'var(--nc-border-subtle)',
                      backgroundColor: 'var(--nc-bg-subtler)',
                    }
              "
              @click="newDashboardPreset = preset.id"
            >
              <span
                class="w-8 h-8 rounded-[6px] flex items-center justify-center shrink-0 mt-0.5"
                :style="{
                  backgroundColor: newDashboardPreset === preset.id ? '#166EE1' : 'var(--nc-hover-bg)',
                  color: newDashboardPreset === preset.id ? '#ffffff' : 'var(--nc-text-secondary)',
                }"
              >
                <LayoutDashboard class="w-4 h-4" />
              </span>
              <div class="min-w-0">
                <div class="text-[13px] font-semibold" :style="{ color: 'var(--nc-text-primary)' }">
                  {{ $t(preset.titleKey) }}
                </div>
                <div class="text-[11.5px] opacity-70 mt-0.5" :style="{ color: 'var(--nc-text-secondary)' }">
                  {{ $t(preset.descKey) }}
                </div>
              </div>
            </button>
          </div>
        </div>
      </div>
      <div v-else class="py-2">
        <a-input
          v-model:value="newSectionTitle"
          :placeholder="$t('shell.sidebar.newItemTitle')"
          @press-enter="handleCreateSection"
        />
      </div>
    </a-modal>

    <!-- Rename Table Modal -->
    <a-modal
      v-model:open="renameTableModal"
      :title="$t('shell.tableBar.renameTable')"
      :confirm-loading="renamingTable"
      centered
      @ok="handleRenameTable"
    >
      <div class="py-2">
        <a-input
          v-model:value="renameTableTitle"
          @press-enter="handleRenameTable"
        />
      </div>
    </a-modal>

    <!-- Create View Modal (triggered from View Sidebar + Create new...) -->
    <a-modal
      v-model:open="viewModalOpen"
      :title="$t('phase3.governance.addView')"
      :confirm-loading="creatingView"
      centered
      @ok="handleCreateView"
    >
      <div class="space-y-3 py-2 text-xs">
        <div>
          <label class="block font-medium mb-1">{{ $t('shell.sidebar.newItemTitle') }}</label>
          <a-input v-model:value="newViewTitle" @press-enter="handleCreateView" />
        </div>
        <div>
          <label class="block font-medium mb-1">{{ $t('phase3.governance.viewLockType') }}</label>
          <a-select v-model:value="newViewLock" style="width: 100%">
            <a-select-option value="collaborative">{{ $t('lockedView.standardView') }}</a-select-option>
            <a-select-option value="locked">{{ $t('lockedView.lockedView') }}</a-select-option>
          </a-select>
        </div>
      </div>
    </a-modal>

    <!-- Create View Folder Modal -->
    <a-modal
      v-model:open="folderModalOpen"
      :title="$t('phase3.governance.newViewFolder')"
      :confirm-loading="creatingView"
      centered
      @ok="handleCreateViewFolder"
    >
      <div class="py-2">
        <a-input
          v-model:value="newFolderTitle"
          :placeholder="$t('shell.sidebar.newFolderPlaceholder')"
          @press-enter="handleCreateViewFolder"
        />
      </div>
    </a-modal>

    <!-- Base Overlays -->
    <ShellShareModal />
    <ShellProjectSettingsModal />
    <ShellNotificationsDrawer :open="notificationsOpen" @close="notificationsOpen = false" />
    <ShellBookmarksDrawer
      :open="uiStore.bookmarksDrawerOpen"
      @close="uiStore.bookmarksDrawerOpen = false"
    />
    <ToolsTableToolsModal />
    <FieldsAddFieldModal />

    <!-- Floating Bottom-Left Undo Toast (Fix 2) -->
    <div
      v-if="historyStore.toast?.visible"
      class="nc-undo-toast fixed left-20 bottom-12 z-[1400] flex items-center gap-3 px-4 py-2.5 rounded-[8px] shadow-xl border text-[13px]"
      :style="{
        backgroundColor: '#1D1F25',
        color: '#FFFFFF',
        borderColor: 'rgba(255,255,255,0.12)',
      }"
    >
      <span>{{ historyStore.toast.message }}</span>
      <button
        v-if="historyStore.toast.canUndo && historyStore.canUndo"
        type="button"
        class="nc-undo-toast-btn px-2 py-0.5 rounded border-0 text-[12px] font-bold tracking-wide cursor-pointer"
        style="background: rgba(22, 110, 225, 0.28); color: #93C5FD"
        @click="handleHistoryUndo"
      >
        {{ $t('batch4.undo') }}
      </button>
      <button
        type="button"
        class="border-0 bg-transparent text-white/60 hover:text-white cursor-pointer text-sm leading-none px-0.5"
        @click="historyStore.dismissToast()"
      >
        ×
      </button>
    </div>

    <!-- Surface 4: Table Tab Right-Click Context Menu -->
    <ShellContextMenu
      :open="tableTabCtxMenu.open"
      :x="tableTabCtxMenu.x"
      :y="tableTabCtxMenu.y"
      :width="280"
      :items="tableTabCtxMenu.items"
      @close="tableTabCtxMenu.open = false"
    />
  </div>
</template>

<script setup lang="ts">
import { Splitpanes, Pane } from 'splitpanes';
import { Modal, message } from 'ant-design-vue';
import {
  Bell,
  Bookmark,
  Calendar,
  Check,
  ChevronDown,
  ClipboardPaste,
  Database,
  Download,
  FileSpreadsheet,
  FileText,
  Folder,
  FormInput,
  GanttChart,
  HelpCircle,
  History,
  Kanban,
  LayoutDashboard,
  LayoutGrid,
  Link2,
  ListTree,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  RotateCw,
  Search,
  Settings,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Table2,
  Trash2,
} from 'lucide-vue-next';
import type { ProjectSettingsSlug, SidebarEntityType, SidebarSectionDto } from '@nc/shared';
import type { AllViewType } from '~/stores/base';
import type { ContextMenuItem } from '~/components/shell/ContextMenu.vue';

const route = useRoute();
const router = useRouter();
const api = useApi();
const historyStore = useHistoryStore();

async function handleHistoryUndo() {
  historyMenuOpen.value = false;
  await historyStore.undo(t('batch4.actionUndone'));
}

async function handleHistoryRedo() {
  historyMenuOpen.value = false;
  await historyStore.redo(t('batch4.actionRedone'));
}

const tableTabCtxMenu = reactive<{ open: boolean; x: number; y: number; items: ContextMenuItem[] }>({
  open: false,
  x: 0,
  y: 0,
  items: [],
});

function openTableTabContextMenu(e: MouseEvent, tblSec: SidebarSectionDto) {
  selectSection(tblSec.id);
  tableTabCtxMenu.x = e.clientX;
  tableTabCtxMenu.y = e.clientY;
  tableTabCtxMenu.items = [
    {
      key: 'rename',
      label: t('shell.tableBar.renameTable'),
      icon: Pencil,
      onClick: () => openRenameTable(tblSec),
    },
    {
      key: 'fields',
      label: t('tools.manageFields'),
      icon: SlidersHorizontal,
      onClick: () => uiStore.openTableTools('field'),
    },
    {
      key: 'date-dependencies',
      label: t('dateDeps.configureMenu'),
      icon: Link2,
      onClick: () => uiStore.openTableTools('date-dependencies'),
    },
    {
      key: 'import-export',
      label: t('tools.importExport'),
      icon: Download,
      onClick: () => uiStore.openTableTools('import-export'),
    },
    { key: 'div1', divider: true },
    {
      key: 'delete',
      label: t('shell.tableBar.deleteTable'),
      icon: Trash2,
      danger: true,
      onClick: () => removeSection(tblSec.id),
    },
  ];
  tableTabCtxMenu.open = true;
}
const authStore = useAuthStore();
const workspaceStore = useWorkspaceStore();
const baseStore = useBaseStore();
const uiStore = useUiStore();
import { resolveBaseIconComponent } from '~/utils/baseIcons';

const { t } = useI18n();

const wid = computed(() => route.params.wid as string);
const bid = computed(() => route.params.bid as string);

const sidebarSizePct = ref(13.2);

function syncSidebarPct() {
  if (!import.meta.client) return;
  const avail = Math.max(600, window.innerWidth - 58);
  sidebarSizePct.value = Number(Math.min(26, Math.max(12, (244 / avail) * 100)).toFixed(2));
}
const viewSearchQuery = ref('');
const createViewDropdownOpen = ref(false);
const viewsSidebarTreeRef = ref<{ createInlineSection: () => Promise<void> } | null>(null);

async function triggerCreateInlineSection() {
  createViewDropdownOpen.value = false;
  await nextTick();
  await viewsSidebarTreeRef.value?.createInlineSection();
}
const createSectionModal = ref(false);
const createSectionType = ref<SidebarEntityType>('table');
const createSectionParent = ref<string | null>(null);
const newSectionTitle = ref('');
const creatingSection = ref(false);
const notificationsOpen = ref(false);
const historyMenuOpen = ref(false);

const renameTableModal = ref(false);
const renameTableId = ref<string | null>(null);
const renameTableTitle = ref('');
const renamingTable = ref(false);

const viewModalOpen = ref(false);
const folderModalOpen = ref(false);
const creatingView = ref(false);
const newViewType = ref<AllViewType>('grid');
const newViewTitle = ref('');
const newViewLock = ref<'collaborative' | 'locked' | 'personal'>('collaborative');
const newFolderTitle = ref('');

function onGlobalEsc(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    historyMenuOpen.value = false;
  }
}

onMounted(() => {
  if (import.meta.client) {
    syncSidebarPct();
    window.addEventListener('keydown', onGlobalEsc);
    window.addEventListener('resize', syncSidebarPct);
  }
});

onBeforeUnmount(() => {
  if (import.meta.client) {
    window.removeEventListener('keydown', onGlobalEsc);
    window.removeEventListener('resize', syncSidebarPct);
  }
});

const activeRail = computed(() => {
  if (route.path.includes('/workflows')) return 'workflows';
  if (route.path.includes('/interfaces')) return 'apps';
  return 'data';
});

const activeTopTab = computed(() => {
  if (activeRail.value === 'workflows') return 'workflows';
  if (activeRail.value === 'apps') return 'apps';
  if (baseStore.activeSection?.entity_type === 'dashboard') return 'dashboards';
  if (baseStore.activeSection?.entity_type === 'document') return 'docs';
  return 'data';
});

const showTableToolbarHost = computed(
  () =>
    activeRail.value === 'data' &&
    Boolean(baseStore.activeTable) &&
    (!baseStore.activeSection || baseStore.activeSection.entity_type === 'table'),
);

const showViewSidebar = computed(
  () =>
    showTableToolbarHost.value &&
    !uiStore.projectSidebarCollapsed &&
    !uiStore.fullscreen,
);

const baseAccentColor = computed(() => baseStore.currentBase?.color || 'rgb(22, 110, 225)');

// Map base accent color to Airtable Light3 pastel tint for the 32px Table Tab Bar
const tableBarTintBg = computed(() => {
  if (authStore.resolvedDark) {
    return 'rgba(255, 255, 255, 0.04)';
  }
  const c = (baseStore.currentBase?.color || '#166EE1').toLowerCase();
  if (c.includes('10b981') || c.includes('22c55e') || c.includes('048a0e')) return 'var(--at-green-light3)';
  if (c.includes('ef4444') || c.includes('dc043b') || c.includes('e11d48')) return 'var(--at-red-light3)';
  if (c.includes('ec4899') || c.includes('dd04a8')) return 'var(--at-pink-light3)';
  if (c.includes('f59e0b') || c.includes('d54401')) return 'var(--at-orange-light3)';
  if (c.includes('8b5cf6') || c.includes('7c37ef')) return 'var(--at-purple-light3)';
  if (c.includes('0ea5e9') || c.includes('39caff')) return 'var(--at-cyan-light3)';
  if (c.includes('14b8a6') || c.includes('01ddd5')) return 'var(--at-teal-light3)';
  return 'var(--at-blue-light3)';
});

const tableSections = computed(() =>
  baseStore.sections.filter((s) => s.entity_type === 'table'),
);
const docSections = computed(() =>
  baseStore.sections.filter((s) => s.entity_type === 'document'),
);
const dashboardSections = computed(() =>
  baseStore.sections.filter((s) => s.entity_type === 'dashboard'),
);

function isTableTabActive(sectionId: string) {
  if (baseStore.activeSectionId === sectionId) return true;
  if (!baseStore.activeSection && tableSections.value[0]?.id === sectionId) return true;
  return false;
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

function iconForType(type: SidebarEntityType) {
  switch (type) {
    case 'folder':
      return Folder;
    case 'document':
      return FileText;
    case 'dashboard':
      return LayoutDashboard;
    case 'sync':
      return RefreshCw;
    default:
      return Table2;
  }
}

function selectSection(id: string) {
  baseStore.activeSectionId = id;
  if (activeRail.value !== 'data') {
    router.push(`/${wid.value}/${bid.value}`);
  }
}

function switchToData() {
  if (!baseStore.activeSection || baseStore.activeSection.entity_type !== 'table') {
    if (tableSections.value.length > 0) {
      baseStore.activeSectionId = tableSections.value[0].id;
    }
  }
  if (activeRail.value !== 'data') {
    router.push(`/${wid.value}/${bid.value}`);
  }
}

function onShareClick(e: MouseEvent) {
  const el = e.currentTarget as HTMLElement | null;
  const r = el?.getBoundingClientRect();
  uiStore.openSharePopover(
    r ? { x: r.left, y: r.top, width: r.width, height: r.height } : null,
  );
}

function openSettings(slug: ProjectSettingsSlug) {
  uiStore.openProjectSettings(slug);
  router.replace({ query: { ...route.query, settings: slug } });
}

async function copyBaseLink() {
  if (!import.meta.client) return;
  try {
    await navigator.clipboard.writeText(window.location.href);
    message.success(t('shell.topbar.linkCopied'));
  } catch {
    message.success(t('shell.topbar.linkCopied'));
  }
}

function confirmDeleteBase() {
  const title = baseStore.currentBase?.title || 'this project';
  Modal.confirm({
    title: `Delete "${title}"?`,
    content: 'This will move the project and all its tables/views to deleted state.',
    okText: 'Delete',
    okType: 'danger',
    cancelText: 'Cancel',
    async onOk() {
      await workspaceStore.deleteBase(bid.value);
      message.success(t('workspace.projectDeleted'));
      await router.push(`/${wid.value}`);
    },
  });
}

const newDashboardDesc = ref('');
const newDashboardTableId = ref<string | undefined>(undefined);
const newDashboardPreset = ref<'blank' | 'kpi' | 'trend'>('kpi');
const dashboardPresets = [
  { id: 'blank' as const, titleKey: 'p1.dashboardModal.presetBlank', descKey: 'p1.dashboardModal.presetBlankDesc' },
  { id: 'kpi' as const, titleKey: 'p1.dashboardModal.presetKpi', descKey: 'p1.dashboardModal.presetKpiDesc' },
  { id: 'trend' as const, titleKey: 'p1.dashboardModal.presetTrend', descKey: 'p1.dashboardModal.presetTrendDesc' },
];

function openCreateSectionModal(type: SidebarEntityType, parentId: string | null) {
  createSectionType.value = type;
  createSectionParent.value = parentId;
  newSectionTitle.value = '';
  if (type === 'dashboard') {
    newDashboardDesc.value = '';
    newDashboardTableId.value = baseStore.activeTable?.id || baseStore.tables[0]?.id;
    newDashboardPreset.value = 'kpi';
  }
  createSectionModal.value = true;
}

async function handleCreateSection() {
  if (!newSectionTitle.value.trim()) return;
  creatingSection.value = true;
  try {
    const title = newSectionTitle.value.trim();
    if (createSectionType.value === 'document') {
      const createdDoc = await api.post<{ id: string }>(`/api/v1/bases/${bid.value}/docs`, {
        title,
        folder_id: createSectionParent.value,
      });
      await baseStore.loadBase(wid.value, bid.value);
      const sec = baseStore.sections.find((s) => s.entity_type === 'document' && s.entity_id === createdDoc.id);
      if (sec) baseStore.activeSectionId = sec.id;
    } else if (createSectionType.value === 'dashboard') {
      const createdDsh = await api.post<{ id: string }>(`/api/v1/bases/${bid.value}/dashboards`, {
        title,
        description: newDashboardDesc.value.trim() || undefined,
        folder_id: createSectionParent.value,
      });
      // Seed starter widgets when a preset is selected
      if (createdDsh?.id && newDashboardTableId.value && newDashboardPreset.value !== 'blank') {
        const tblId = newDashboardTableId.value;
        const starterWidgets =
          newDashboardPreset.value === 'kpi'
            ? [
                {
                  type: 'kpi',
                  title: 'Total Records',
                  layout_json: { x: 0, y: 0, w: 4, h: 3 },
                  config_json: { tableId: tblId, aggregation: 'count' },
                },
                {
                  type: 'bar',
                  title: 'Records Overview',
                  layout_json: { x: 4, y: 0, w: 8, h: 5 },
                  config_json: { tableId: tblId },
                },
              ]
            : [
                {
                  type: 'kpi',
                  title: 'Total Records',
                  layout_json: { x: 0, y: 0, w: 4, h: 3 },
                  config_json: { tableId: tblId, aggregation: 'count' },
                },
                {
                  type: 'pie',
                  title: 'Status Breakdown',
                  layout_json: { x: 4, y: 0, w: 4, h: 5 },
                  config_json: { tableId: tblId },
                },
                {
                  type: 'table',
                  title: 'Recent Records',
                  layout_json: { x: 8, y: 0, w: 4, h: 5 },
                  config_json: { tableId: tblId },
                },
              ];
        for (const w of starterWidgets) {
          await api
            .post(`/api/v1/bases/${bid.value}/dashboards/${createdDsh.id}/widgets`, w)
            .catch(() => {});
        }
      }
      await baseStore.loadBase(wid.value, bid.value);
      const sec = baseStore.sections.find((s) => s.entity_type === 'dashboard' && s.entity_id === createdDsh.id);
      if (sec) baseStore.activeSectionId = sec.id;
    } else {
      await baseStore.createSection(wid.value, bid.value, {
        title,
        entity_type: createSectionType.value,
        parent_folder_id: createSectionParent.value,
      });
    }
    createSectionModal.value = false;
    newSectionTitle.value = '';
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Failed to create item');
  } finally {
    creatingSection.value = false;
  }
}

function openRenameTable(tblSec: SidebarSectionDto) {
  renameTableId.value = tblSec.entity_id || null;
  renameTableTitle.value = tblSec.title || '';
  renameTableModal.value = true;
}

async function handleRenameTable() {
  if (!renameTableId.value || !renameTableTitle.value.trim()) return;
  renamingTable.value = true;
  try {
    await api.patch(`/api/v1/tables/${renameTableId.value}`, {
      title: renameTableTitle.value.trim(),
    });
    renameTableModal.value = false;
    await baseStore.loadBase(wid.value, bid.value);
    message.success(t('common.save'));
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Failed to rename table');
  } finally {
    renamingTable.value = false;
  }
}

function openCreateView(type: AllViewType) {
  newViewType.value = type;
  newViewTitle.value = allViewTypes.find((x) => x.type === type)?.defaultName || 'New View';
  newViewLock.value = 'collaborative';
  viewModalOpen.value = true;
}

async function handleCreateView() {
  if (!baseStore.activeTable || !newViewTitle.value.trim()) return;
  creatingView.value = true;
  try {
    await baseStore.createView(wid.value, bid.value, baseStore.activeTable.id, {
      title: newViewTitle.value.trim(),
      type: newViewType.value,
      lock_type: newViewLock.value,
    });
    viewModalOpen.value = false;
  } catch (err: any) {
    message.error(err?.data?.message || 'Failed to create view');
  } finally {
    creatingView.value = false;
  }
}

async function handleCreateViewFolder() {
  if (!baseStore.activeTable || !newFolderTitle.value.trim()) return;
  creatingView.value = true;
  try {
    await baseStore.createViewFolder(
      wid.value,
      bid.value,
      baseStore.activeTable.id,
      newFolderTitle.value.trim(),
    );
    folderModalOpen.value = false;
    newFolderTitle.value = '';
  } catch (err: any) {
    message.error(err?.data?.message || 'Failed to create view folder');
  } finally {
    creatingView.value = false;
  }
}

async function removeSection(sectionId: string) {
  const sec = baseStore.sections.find((s) => s.id === sectionId);
  const label = sec?.title || 'this item';
  Modal.confirm({
    title: `Delete "${label}"?`,
    content:
      sec?.entity_type === 'table'
        ? 'This will permanently delete the table and all its views and records.'
        : 'Are you sure you want to delete this item?',
    okText: 'Delete',
    okType: 'danger',
    cancelText: 'Cancel',
    async onOk() {
      try {
        await baseStore.deleteSection(wid.value, bid.value, sectionId);
      } catch (err: any) {
        message.error(err?.data?.message || err?.message || 'Failed to delete item');
      }
    },
  });
}

async function reloadBase() {
  if (wid.value && bid.value) {
    await baseStore.loadBase(wid.value, bid.value);
  }
}

function openAiDrawer() {
  uiStore.setAiPanelOpen(true);
  router.replace({ query: { ...route.query, chat: 'open' } });
}

function closeAiDrawer() {
  uiStore.setAiPanelOpen(false);
  const nextQuery = { ...route.query };
  delete nextQuery.chat;
  router.replace({ query: nextQuery });
}

watch(
  () => route.query.chat,
  (chatVal) => {
    if (chatVal === 'open') {
      uiStore.setAiPanelOpen(true);
    }
  },
  { immediate: true },
);

watch(
  () => route.query.settings,
  (slug) => {
    if (typeof slug === 'string' && slug) {
      uiStore.openProjectSettings(slug as ProjectSettingsSlug);
    }
  },
  { immediate: true },
);
</script>

<style scoped>
.nc-rail-icon-btn {
  width: 36px;
  height: 36px;
  border-radius: 6px;
  border: none;
  background: transparent;
  color: var(--nc-text-secondary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background-color 0.12s ease, color 0.12s ease;
}

.nc-rail-icon-btn:hover {
  background-color: var(--nc-hover-bg);
  color: var(--nc-text-primary);
}

.nc-rail-icon-btn.is-active {
  background-color: var(--nc-minirail-active-bg);
  color: var(--at-blue);
}

.nc-top-tab {
  position: relative;
  height: 100%;
  padding: 0 4px;
  border: none;
  background: transparent;
  color: var(--nc-text-muted);
  font-size: 14px;
  font-weight: 500;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
  transition: color 0.12s ease;
}

.nc-top-tab:hover {
  color: var(--nc-text-primary);
}

.nc-top-tab.is-active {
  font-weight: 600;
}

.nc-top-tab-bar {
  position: absolute;
  left: 8px;
  right: 8px;
  bottom: 0;
  height: 2px;
  border-radius: 2px 2px 0 0;
}
</style>
