<template>
  <div class="px-8 py-6 max-w-[1280px] space-y-6">
    <!-- TRASH VIEW (?view=trash) -->
    <template v-if="pageMode === 'trash'">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 class="text-[24px] font-bold tracking-tight m-0 leading-tight flex items-center gap-2.5" :style="{ color: 'var(--nc-text-primary)' }">
            <Trash2 class="w-6 h-6 opacity-75" />
            <span>{{ $t('homeParity.trashTitle') }}</span>
          </h1>
          <p class="text-[13px] m-0 mt-1" :style="{ color: 'var(--nc-text-muted)' }">
            {{ $t('homeParity.trashNote') }}
          </p>
        </div>

        <a-button
          v-if="workspaceStore.trashedBases.length > 0"
          class="nc-empty-trash-btn"
          danger
          :loading="emptyingTrash"
          @click="emptyTrashConfirmOpen = true"
        >
          {{ $t('homeParity.emptyTrash') }}
        </a-button>
      </div>

      <div
        v-if="workspaceStore.trashedBases.length === 0"
        class="py-16 rounded-[8px] border border-dashed text-center space-y-2"
        :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-elevated)' }"
      >
        <Trash2 class="w-8 h-8 mx-auto opacity-30" />
        <p class="text-[13.5px] m-0" :style="{ color: 'var(--nc-text-muted)' }">
          {{ $t('homeParity.trashEmpty') }}
        </p>
      </div>

      <div
        v-else
        class="nc-trash-list rounded-[8px] border overflow-hidden"
        :style="{
          backgroundColor: 'var(--nc-bg-elevated)',
          borderColor: 'var(--nc-border-subtle)',
          boxShadow: 'var(--elevation-low)',
        }"
      >
        <div
          v-for="(tb, idx) in workspaceStore.trashedBases"
          :key="tb.id"
          class="nc-trash-row px-4 py-3 border-b last:border-b-0 flex flex-wrap items-center justify-between gap-3"
          :style="{ borderColor: 'var(--nc-border-subtle)' }"
        >
          <div class="flex items-center gap-3 min-w-0">
            <div
              class="w-10 h-10 rounded-[7px] flex items-center justify-center text-white text-sm font-bold shrink-0 opacity-75"
              :style="{ backgroundColor: baseTileColor(tb, idx) }"
            >
              <component
                :is="resolveBaseIconComponent(tb.icon)"
                v-if="resolveBaseIconComponent(tb.icon)"
                class="w-5 h-5"
              />
              <span v-else>{{ baseInitials(tb.title) }}</span>
            </div>
            <div class="min-w-0">
              <div class="text-[14px] font-semibold truncate">{{ tb.title }}</div>
              <div class="text-[12px] flex items-center gap-2" :style="{ color: 'var(--nc-text-muted)' }">
                <span v-if="tb.workspace_title">{{ tb.workspace_title }}</span>
                <span v-if="tb.workspace_title">·</span>
                <span>{{ $t('homeParity.deletedAt', { date: formatShortDate(tb.deleted_at) }) }}</span>
              </div>
            </div>
          </div>

          <div class="flex items-center gap-2 shrink-0">
            <a-button
              class="nc-trash-restore-btn"
              size="small"
              type="primary"
              :loading="restoringId === tb.id"
              @click="handleRestoreBase(tb)"
            >
              {{ $t('homeParity.restoreBase') }}
            </a-button>
            <a-button
              class="nc-trash-perm-delete-btn"
              size="small"
              danger
              @click="requestPermanentDelete(tb)"
            >
              {{ $t('homeParity.deletePermanent') }}
            </a-button>
          </div>
        </div>
      </div>
    </template>

    <!-- HOME AGGREGATED OR WORKSPACE VIEW -->
    <template v-else>
      <!-- Page Heading (with Inline Star, Inline Rename & Workspace ... Menu) -->
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="min-w-0">
          <div class="flex items-center gap-2 flex-wrap">
            <template v-if="pageMode === 'workspace' && inlineRenamingWs">
              <a-input
                ref="inlineWsInputRef"
                v-model:value="inlineWsTitle"
                size="large"
                class="!w-[300px] !text-[20px] !font-bold"
                @press-enter="saveInlineWsRename"
                @blur="saveInlineWsRename"
                @keydown.esc="inlineRenamingWs = false"
              />
            </template>
            <h1
              v-else
              class="text-[24px] font-bold tracking-tight m-0 leading-tight truncate"
              :class="pageMode === 'workspace' ? 'cursor-pointer hover:opacity-80' : ''"
              :style="{ color: 'var(--nc-text-primary)' }"
              @dblclick="pageMode === 'workspace' && startInlineWsRename()"
            >
              {{
                pageMode === 'home'
                  ? $t('homeParity.allBasesHome')
                  : workspaceStore.currentWorkspace?.title || $t('workspace.home')
              }}
            </h1>

            <!-- Workspace Header Star + ... Menu -->
            <template v-if="pageMode === 'workspace' && workspaceStore.currentWorkspace">
              <button
                type="button"
                class="nc-ws-header-star-btn nc-icon-btn !w-8 !h-8"
                :style="workspaceStore.currentWorkspace.is_starred ? { color: '#eab308' } : {}"
                :title="workspaceStore.currentWorkspace.is_starred ? $t('homeParity.unstarWorkspace') : $t('homeParity.starWorkspace')"
                @click="toggleCurrentWsStar"
              >
                <Star
                  class="w-[18px] h-[18px]"
                  :fill="workspaceStore.currentWorkspace.is_starred ? 'currentColor' : 'none'"
                />
              </button>

              <a-dropdown trigger="click" placement="bottomLeft">
                <button
                  type="button"
                  class="nc-ws-header-more-btn nc-icon-btn !w-8 !h-8"
                  :title="$t('workspace.settings')"
                >
                  <MoreHorizontal class="w-[18px] h-[18px]" />
                </button>
                <template #overlay>
                  <a-menu>
                    <a-menu-item @click="startInlineWsRename">
                      {{ $t('homeParity.renameWorkspace') }}
                    </a-menu-item>
                    <a-menu-item @click="navigateTo(`/${wid}/settings`)">
                      {{ $t('workspace.settings') }}
                    </a-menu-item>
                    <a-menu-divider />
                    <a-menu-item
                      danger
                      :disabled="workspaceStore.workspaces.length <= 1"
                      @click="deleteWsConfirmOpen = true"
                    >
                      {{ $t('homeParity.deleteWorkspace') }}
                    </a-menu-item>
                  </a-menu>
                </template>
              </a-dropdown>
            </template>
          </div>
          <p class="text-[13px] m-0 mt-1" :style="{ color: 'var(--nc-text-muted)' }">
            <template v-if="pageMode === 'home'">
              {{ $t('homeParity.allBasesSubtitle') }} · {{ displayedBases.length }} {{ $t('workspace.projects') }}
            </template>
            <template v-else>
              {{ displayedBases.length }} {{ $t('workspace.projects') }}
            </template>
          </p>
        </div>

        <div class="flex items-center gap-2.5">
          <button
            type="button"
            class="nc-build-with-ai-btn h-[38px] px-4 rounded-[6px] border text-[13.5px] font-semibold flex items-center gap-1.5 cursor-pointer transition-all hover:opacity-95"
            :style="{
              backgroundColor: 'var(--nc-bg-elevated)',
              borderColor: 'rgba(124, 58, 237, 0.4)',
              color: '#7c3aed',
              boxShadow: 'var(--elevation-low)',
            }"
            @click="aiBuildModal = true"
          >
            <Sparkles class="w-4 h-4" />
            <span>{{ $t('phase7.nocoAi.buildBaseBtn') }}</span>
          </button>

          <button
            type="button"
            class="h-[38px] px-4 rounded-[6px] border-0 text-white text-[13.5px] font-semibold flex items-center gap-1.5 cursor-pointer transition-opacity hover:opacity-95"
            :style="{ backgroundColor: 'var(--at-blue)', boxShadow: 'var(--elevation-low)' }"
            @click="newProjectModal = true"
          >
            <Plus class="w-4 h-4" />
            <span>{{ $t('workspace.newProject') }}</span>
          </button>
        </div>
      </div>

      <!-- Clean Airtable-Style Toolbar: Sort Dropdown + Privacy Filter + Grid/List Toggle (NO redundant All|Projects tabs!) -->
      <div class="nc-base-list-header flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-2.5 flex-wrap">
          <a-select
            v-model:value="sortMode"
            class="nc-home-sort-select"
            size="middle"
            style="width: 168px"
          >
            <a-select-option value="last_opened">{{ $t('homeParity.sortLastOpened') }}</a-select-option>
            <a-select-option value="alpha">{{ $t('homeParity.sortAlpha') }}</a-select-option>
            <a-select-option value="newest">{{ $t('homeParity.sortNewest') }}</a-select-option>
            <a-select-option value="oldest">{{ $t('homeParity.sortOldest') }}</a-select-option>
          </a-select>

          <a-select v-model:value="privacyFilter" size="middle" style="width: 152px">
            <a-select-option value="all">{{ $t('workspace.allProjects') }}</a-select-option>
            <a-select-option value="shared">{{ $t('workspace.sharedProjects') }}</a-select-option>
            <a-select-option value="private">{{ $t('workspace.privateProjects') }}</a-select-option>
          </a-select>
        </div>

        <!-- Grid / List View Switcher -->
        <div
          class="inline-flex items-center p-0.5 rounded-[6px] border"
          :style="{ backgroundColor: 'var(--nc-bg-elevated)', borderColor: 'var(--nc-border-subtle)' }"
        >
          <button
            type="button"
            class="w-7 h-7 rounded-[4px] border-0 flex items-center justify-center cursor-pointer"
            :style="
              layoutMode === 'grid'
                ? { backgroundColor: 'var(--nc-sidebar-active-bg)', color: 'var(--nc-text-primary)' }
                : { backgroundColor: 'transparent', color: 'var(--nc-text-muted)' }
            "
            title="Grid"
            @click="layoutMode = 'grid'"
          >
            <LayoutGrid class="w-4 h-4" />
          </button>
          <button
            type="button"
            class="w-7 h-7 rounded-[4px] border-0 flex items-center justify-center cursor-pointer"
            :style="
              layoutMode === 'list'
                ? { backgroundColor: 'var(--nc-sidebar-active-bg)', color: 'var(--nc-text-primary)' }
                : { backgroundColor: 'transparent', color: 'var(--nc-text-muted)' }
            "
            title="List"
            @click="layoutMode = 'list'"
          >
            <ListIcon class="w-4 h-4" />
          </button>
        </div>
      </div>

      <!-- Loading -->
      <div v-if="workspaceStore.loading" class="py-12 flex justify-center">
        <a-spin />
      </div>

      <!-- Empty State -->
      <div
        v-else-if="displayedBases.length === 0"
        class="py-16 rounded-[6px] border border-dashed text-center space-y-3"
        :style="{
          borderColor: 'var(--nc-border-subtle)',
          backgroundColor: 'var(--nc-bg-elevated)',
        }"
      >
        <p class="text-[13px] m-0" :style="{ color: 'var(--nc-text-muted)' }">
          {{ $t('workspace.emptyProjects') }}
        </p>
        <button
          type="button"
          class="h-[34px] px-4 rounded-[6px] border-0 text-white text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          :style="{ backgroundColor: 'var(--at-blue)' }"
          @click="newProjectModal = true"
        >
          <Plus class="w-4 h-4" />
          <span>{{ $t('workspace.createFirstProject') }}</span>
        </button>
      </div>

      <!-- Airtable-Fidelity Horizontal Base Cards Grid (~360 x 96px, 96x96 colored left tile with Icon/Initials) -->
      <div v-else-if="layoutMode === 'grid'" class="nc-base-cards-grid grid gap-4">
        <div
          v-for="(base, idx) in displayedBases"
          :key="base.id"
          class="nc-base-node is-two-line group rounded-[8px] overflow-hidden flex items-stretch cursor-pointer transition-all border"
          :style="{
            height: '96px',
            backgroundColor: 'var(--nc-bg-elevated)',
            borderColor: 'var(--nc-border-subtle)',
            boxShadow: 'var(--elevation-low)',
          }"
          @click="navigateTo(`/${base.workspace_id}/${base.id}`)"
          @contextmenu.prevent="(e) => openBaseContextMenu(e, base)"
        >
          <!-- Left 96x96 Colored Accent Icon Tile -->
          <div
            class="w-[96px] h-[96px] shrink-0 flex items-center justify-center text-white font-bold text-[24px] tracking-tight select-none"
            :style="{ backgroundColor: baseTileColor(base, idx) }"
          >
            <component
              :is="resolveBaseIconComponent(base.icon)"
              v-if="resolveBaseIconComponent(base.icon)"
              class="w-9 h-9"
              :stroke-width="1.8"
            />
            <span v-else>{{ baseInitials(base.title) }}</span>
          </div>

          <!-- Right Metadata + Star + Full ... Menu -->
          <div class="flex-1 min-w-0 px-4 py-3.5 flex items-center justify-between gap-2">
            <div class="min-w-0 space-y-1">
              <div class="text-[15px] font-semibold truncate flex items-center gap-1.5 leading-snug">
                <span class="truncate">{{ base.title }}</span>
                <Lock v-if="base.is_private" class="w-3.5 h-3.5 opacity-55 shrink-0" />
              </div>
              <div class="text-[12.5px] truncate flex items-center gap-1.5" :style="{ color: 'var(--nc-text-muted)' }">
                <span v-if="pageMode === 'home' && base.workspace_title" class="font-medium">
                  {{ base.workspace_title }} ·
                </span>
                <span>{{ formatBaseRelativeTime(base) }}</span>
              </div>
            </div>

            <div class="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                class="nc-base-star-btn nc-icon-btn"
                :class="base.is_starred ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'"
                :style="base.is_starred ? { color: '#eab308' } : {}"
                @click.stop="toggleStarBase(base)"
              >
                <Star class="w-4 h-4" :fill="base.is_starred ? 'currentColor' : 'none'" />
              </button>

              <a-dropdown trigger="click" placement="bottomRight">
                <button
                  type="button"
                  class="nc-base-more-btn nc-icon-btn opacity-0 group-hover:opacity-100"
                  @click.stop
                >
                  <MoreHorizontal class="w-4 h-4" />
                </button>
                <template #overlay>
                  <a-menu>
                    <a-menu-item @click="navigateTo(`/${base.workspace_id}/${base.id}`)">
                      {{ $t('contextMenu.openBase') }}
                    </a-menu-item>
                    <a-menu-item @click="openEditBase(base)">
                      {{ $t('workspace.renameProject') }}
                    </a-menu-item>
                    <a-menu-item @click="toggleStarBase(base)">
                      {{ base.is_starred ? $t('contextMenu.unstarBase') : $t('contextMenu.starBase') }}
                    </a-menu-item>
                    <a-menu-item @click="handleDuplicateBase(base)">
                      {{ $t('homeParity.duplicateBase') }}
                    </a-menu-item>
                    <a-menu-item
                      v-if="workspaceStore.workspaces.length > 1"
                      @click="openMoveBaseModal(base)"
                    >
                      {{ $t('homeParity.moveToWorkspace') }}
                    </a-menu-item>
                    <a-menu-item @click="navigateTo(`/${base.workspace_id}/${base.id}?settings=base-type`)">
                      {{ $t('workspace.settings') }}
                    </a-menu-item>
                    <a-menu-divider />
                    <a-menu-item danger @click="handleMoveToTrash(base)">
                      {{ $t('homeParity.moveToTrash') }}
                    </a-menu-item>
                  </a-menu>
                </template>
              </a-dropdown>
            </div>
          </div>
        </div>
      </div>

      <!-- Compact List Mode -->
      <div
        v-else
        class="rounded-[8px] border overflow-hidden"
        :style="{
          backgroundColor: 'var(--nc-bg-elevated)',
          borderColor: 'var(--nc-border-subtle)',
          boxShadow: 'var(--elevation-low)',
        }"
      >
        <div
          v-for="(base, idx) in displayedBases"
          :key="base.id"
          class="group px-4 py-2.5 border-b last:border-b-0 flex items-center justify-between gap-3 cursor-pointer hover:bg-[var(--nc-hover-bg)]"
          :style="{ borderColor: 'var(--nc-border-subtle)' }"
          @click="navigateTo(`/${base.workspace_id}/${base.id}`)"
          @contextmenu.prevent="(e) => openBaseContextMenu(e, base)"
        >
          <div class="flex items-center gap-3 min-w-0">
            <div
              class="w-8 h-8 rounded-[6px] flex items-center justify-center text-white text-xs font-bold shrink-0"
              :style="{ backgroundColor: baseTileColor(base, idx) }"
            >
              <component
                :is="resolveBaseIconComponent(base.icon)"
                v-if="resolveBaseIconComponent(base.icon)"
                class="w-4 h-4"
              />
              <span v-else>{{ baseInitials(base.title) }}</span>
            </div>
            <div class="min-w-0">
              <div class="text-[13.5px] font-semibold truncate flex items-center gap-1.5">
                <span class="truncate">{{ base.title }}</span>
                <Lock v-if="base.is_private" class="w-3.5 h-3.5 opacity-55 shrink-0" />
              </div>
              <div class="text-[11.5px] truncate" :style="{ color: 'var(--nc-text-muted)' }">
                <span v-if="pageMode === 'home' && base.workspace_title">{{ base.workspace_title }} · </span>
                <span>{{ formatBaseRelativeTime(base) }}</span>
              </div>
            </div>
          </div>

          <div class="flex items-center gap-1 shrink-0">
            <button
              type="button"
              class="nc-icon-btn"
              :style="base.is_starred ? { color: '#eab308' } : {}"
              @click.stop="toggleStarBase(base)"
            >
              <Star class="w-4 h-4" :fill="base.is_starred ? 'currentColor' : 'none'" />
            </button>
            <a-dropdown trigger="click" placement="bottomRight">
              <button type="button" class="nc-icon-btn" @click.stop>
                <MoreHorizontal class="w-4 h-4" />
              </button>
              <template #overlay>
                <a-menu>
                  <a-menu-item @click="openEditBase(base)">
                    {{ $t('workspace.renameProject') }}
                  </a-menu-item>
                  <a-menu-item @click="handleDuplicateBase(base)">
                    {{ $t('homeParity.duplicateBase') }}
                  </a-menu-item>
                  <a-menu-item
                    v-if="workspaceStore.workspaces.length > 1"
                    @click="openMoveBaseModal(base)"
                  >
                    {{ $t('homeParity.moveToWorkspace') }}
                  </a-menu-item>
                  <a-menu-item @click="navigateTo(`/${base.workspace_id}/${base.id}?settings=base-type`)">
                    {{ $t('workspace.settings') }}
                  </a-menu-item>
                  <a-menu-divider />
                  <a-menu-item danger @click="handleMoveToTrash(base)">
                    {{ $t('homeParity.moveToTrash') }}
                  </a-menu-item>
                </a-menu>
              </template>
            </a-dropdown>
          </div>
        </div>
      </div>
    </template>

    <!-- Edit / Customize Project Modal (Color Palette + 19-Icon Picker) -->
    <a-modal
      v-model:open="editBaseModal"
      :title="$t('workspace.renameProject')"
      :confirm-loading="savingBaseEdit"
      @ok="handleSaveEditBase"
    >
      <div class="py-2 space-y-4">
        <div>
          <label class="block text-xs font-medium mb-1.5">{{ $t('workspace.projectName') }}</label>
          <a-input
            v-model:value="editBaseTitle"
            @press-enter="handleSaveEditBase"
          />
        </div>
        <div>
          <label class="block text-xs font-medium mb-1.5">{{ $t('workspace.projectColor') }}</label>
          <div class="flex flex-wrap gap-2">
            <button
              v-for="c in BASE_COLOR_SWATCHES"
              :key="c"
              type="button"
              class="w-7 h-7 rounded-[6px] border-2 cursor-pointer transition-transform hover:scale-105"
              :style="{
                backgroundColor: c,
                borderColor: editBaseColor === c ? 'var(--nc-text-primary)' : 'transparent',
              }"
              @click="editBaseColor = c"
            />
          </div>
        </div>
        <div>
          <label class="block text-xs font-medium mb-1.5">{{ $t('homeParity.baseIconLabel') }}</label>
          <div class="grid grid-cols-6 gap-1.5">
            <button
              v-for="ic in BASE_ICON_LIST"
              :key="ic.key"
              type="button"
              class="nc-base-icon-opt h-9 rounded-[6px] border flex items-center justify-center cursor-pointer transition-colors"
              :style="
                editBaseIcon === ic.key
                  ? {
                      borderColor: 'var(--at-blue)',
                      backgroundColor: 'rgba(22, 110, 225, 0.12)',
                      color: 'var(--at-blue)',
                    }
                  : {
                      borderColor: 'var(--nc-border-subtle)',
                      backgroundColor: 'transparent',
                      color: 'var(--nc-text-secondary)',
                    }
              "
              :title="ic.key === 'initials' ? $t('homeParity.iconInitials') : ic.label"
              @click="editBaseIcon = ic.key"
            >
              <component :is="ic.component" v-if="ic.component" class="w-4 h-4" />
              <span v-else class="text-[12px] font-bold">Aa</span>
            </button>
          </div>
        </div>
      </div>
    </a-modal>

    <!-- Move Base to Another Workspace Modal -->
    <a-modal
      v-model:open="moveBaseModal"
      :title="$t('homeParity.moveToWorkspace')"
      :ok-text="$t('homeParity.moveConfirm')"
      :cancel-text="$t('common.cancel')"
      :confirm-loading="movingBase"
      @ok="handleConfirmMoveBase"
    >
      <div class="py-2 space-y-2">
        <label class="block text-xs font-medium">{{ $t('homeParity.selectTargetWorkspace') }}</label>
        <a-select v-model:value="moveTargetWsId" style="width: 100%" size="large">
          <a-select-option
            v-for="ws in workspaceStore.workspaces"
            :key="ws.id"
            :value="ws.id"
            :disabled="ws.id === moveBaseTarget?.workspace_id"
          >
            {{ ws.title }}
          </a-select-option>
        </a-select>
      </div>
    </a-modal>

    <!-- Create Project Modal -->
    <a-modal
      v-model:open="newProjectModal"
      :title="$t('workspace.newProject')"
      :confirm-loading="creatingProject"
      @ok="handleCreateProject"
    >
      <div class="py-2 space-y-4">
        <div>
          <label class="block text-xs font-medium mb-1.5">{{ $t('workspace.projectName') }}</label>
          <a-input
            v-model:value="newProjectTitle"
            placeholder="ERP Inventory"
            @press-enter="handleCreateProject"
          />
        </div>
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium">{{ $t('workspace.privateProjectToggle') }}</span>
          <a-switch v-model:checked="newProjectPrivate" />
        </div>
      </div>
    </a-modal>

    <!-- Build Base with RoyAI Modal -->
    <a-modal
      v-model:open="aiBuildModal"
      :title="`✨ ${$t('phase7.nocoAi.buildBaseTitle')}`"
      :width="560"
      :footer="null"
      centered
    >
      <div class="py-2 space-y-4">
        <p class="text-[12.5px] m-0 leading-relaxed" :style="{ color: 'var(--nc-text-secondary)' }">
          {{ $t('phase7.nocoAi.buildBaseSubtitle') }}
        </p>

        <a-textarea
          v-model:value="aiBuildPrompt"
          :rows="3"
          :disabled="buildingAiBase"
          :placeholder="$t('phase7.nocoAi.buildBasePlaceholder')"
        />

        <div class="flex flex-wrap gap-1.5">
          <button
            v-for="chip in aiBuildStarterChips"
            :key="chip"
            type="button"
            :disabled="buildingAiBase"
            class="px-2.5 py-1 rounded-full border text-[11.5px] font-medium cursor-pointer transition-colors hover:border-[#166EE1]"
            :style="{
              backgroundColor: 'var(--nc-bg-subtler)',
              borderColor: 'var(--nc-border-subtle)',
              color: 'var(--nc-text-primary)',
            }"
            @click="aiBuildPrompt = chip"
          >
            ✨ {{ chip }}
          </button>
        </div>

        <div
          class="flex items-center justify-between px-3 py-2 rounded-[6px] border"
          :style="{
            borderColor: 'var(--nc-border-subtle)',
            backgroundColor: 'var(--nc-bg-subtler)',
            color: 'var(--nc-text-primary)',
          }"
        >
          <span class="text-xs font-medium">{{ $t('phase7.nocoAi.buildBaseSampleData') }}</span>
          <a-switch v-model:checked="aiBuildSampleData" :disabled="buildingAiBase" size="small" />
        </div>

        <div
          v-if="buildingAiBase"
          class="p-3 rounded-[6px] border space-y-2 text-xs"
          :style="{ borderColor: 'rgba(22, 110, 225, 0.3)', backgroundColor: 'var(--color-brand-50)' }"
        >
          <div class="flex items-center gap-2 font-semibold" style="color: var(--at-blue)">
            <a-spin size="small" />
            <span>{{ aiBuildProgressText }}</span>
          </div>
          <div class="grid grid-cols-3 gap-1.5 pt-1">
            <div
              v-for="stepIdx in [1, 2, 3]"
              :key="stepIdx"
              class="h-1.5 rounded-full transition-all"
              :style="{
                backgroundColor: aiBuildStep >= stepIdx ? 'var(--at-blue)' : 'var(--nc-border-subtle)',
              }"
            />
          </div>
        </div>

        <div class="flex items-center justify-end gap-2 pt-1">
          <a-button :disabled="buildingAiBase" @click="aiBuildModal = false">
            {{ $t('common.cancel') }}
          </a-button>
          <a-button
            type="primary"
            :loading="buildingAiBase"
            :disabled="!aiBuildPrompt.trim()"
            @click="handleAiBuildBase"
          >
            ✨ {{ $t('phase7.nocoAi.buildBaseCreate') }}
          </a-button>
        </div>
      </div>
    </a-modal>

    <!-- Permanent Delete Single Base Confirmation -->
    <a-modal
      v-model:open="permDeleteConfirmOpen"
      :title="$t('homeParity.deletePermanent')"
      :ok-text="$t('homeParity.deletePermanent')"
      :cancel-text="$t('common.cancel')"
      ok-type="danger"
      :confirm-loading="deletingPermanent"
      @ok="confirmPermanentDelete"
    >
      <p class="text-[13px] m-0 leading-relaxed">
        {{ $t('homeParity.deletePermanentConfirm', { name: permDeleteTarget?.title || '' }) }}
      </p>
    </a-modal>

    <!-- Empty Trash Confirmation -->
    <a-modal
      v-model:open="emptyTrashConfirmOpen"
      :title="$t('homeParity.emptyTrash')"
      :ok-text="$t('homeParity.emptyTrash')"
      :cancel-text="$t('common.cancel')"
      ok-type="danger"
      :confirm-loading="emptyingTrash"
      @ok="handleEmptyTrash"
    >
      <p class="text-[13px] m-0 leading-relaxed">
        {{ $t('homeParity.emptyTrashConfirm') }}
      </p>
    </a-modal>

    <!-- Delete Current Workspace Confirmation -->
    <a-modal
      v-model:open="deleteWsConfirmOpen"
      :title="$t('homeParity.deleteWorkspace')"
      :ok-text="$t('common.delete')"
      :cancel-text="$t('common.cancel')"
      ok-type="danger"
      :confirm-loading="deletingWs"
      @ok="handleDeleteCurrentWorkspace"
    >
      <p class="text-[13px] m-0 leading-relaxed">
        {{ $t('homeParity.deleteWorkspaceConfirm', { name: workspaceStore.currentWorkspace?.title || '' }) }}
      </p>
    </a-modal>

    <!-- Surface 7: Workspace Home Base Card Context Menu -->
    <ShellContextMenu
      :open="baseCtxMenu.open"
      :x="baseCtxMenu.x"
      :y="baseCtxMenu.y"
      :width="232"
      :items="baseCtxMenu.items"
      @close="baseCtxMenu.open = false"
    />

    <!-- Airtable-Style Bottom-Left Dark UNDO Toast (6s) when moving base to Trash -->
    <Teleport to="body">
      <div
        v-if="undoTrashToast"
        class="nc-trash-undo-toast fixed bottom-5 left-5 z-[1800] flex items-center gap-3 px-4 py-2.5 rounded-[8px] text-[13px] text-white shadow-xl"
        style="background-color: #1D1F25"
      >
        <span>{{ $t('homeParity.movedToTrash', { name: undoTrashToast.title }) }}</span>
        <button
          type="button"
          class="nc-trash-undo-btn px-2.5 py-1 rounded-[5px] border-0 font-semibold text-[12.5px] cursor-pointer text-white hover:opacity-90"
          style="background-color: #166EE1"
          @click="handleUndoTrash"
        >
          {{ $t('homeParity.undo') }}
        </button>
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import {
  Copy,
  ExternalLink,
  FolderInput,
  LayoutGrid,
  List as ListIcon,
  Lock,
  MoreHorizontal,
  Pencil,
  Plus,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-vue-next';
import type { BaseDto } from '@nc/shared';
import type { ContextMenuItem } from '~/components/shell/ContextMenu.vue';
import { message } from 'ant-design-vue';
import {
  BASE_COLOR_SWATCHES,
  BASE_ICON_LIST,
  resolveBaseIconComponent,
} from '~/utils/baseIcons';

definePageMeta({
  layout: 'workspace-home',
});

const { t, locale } = useI18n();
const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();
const workspaceStore = useWorkspaceStore();
const api = useApi();

const wid = computed(() => route.params.wid as string);
const pageMode = computed<'home' | 'trash' | 'workspace'>(() => {
  if (route.query.view === 'home') return 'home';
  if (route.query.view === 'trash') return 'trash';
  return 'workspace';
});

const sortMode = ref<'last_opened' | 'alpha' | 'newest' | 'oldest'>('last_opened');
const privacyFilter = ref<'all' | 'shared' | 'private'>('all');
const layoutMode = ref<'grid' | 'list'>('grid');

// Inline workspace rename
const inlineRenamingWs = ref(false);
const inlineWsTitle = ref('');
const inlineWsInputRef = ref<any>(null);
const deleteWsConfirmOpen = ref(false);
const deletingWs = ref(false);

// Base context menu
const baseCtxMenu = reactive<{ open: boolean; x: number; y: number; items: ContextMenuItem[] }>({
  open: false,
  x: 0,
  y: 0,
  items: [],
});

// Create base / AI build
const newProjectModal = ref(false);
const newProjectTitle = ref('');
const newProjectPrivate = ref(false);
const creatingProject = ref(false);

const aiBuildModal = ref(false);
const aiBuildPrompt = ref('');
const aiBuildSampleData = ref(true);
const buildingAiBase = ref(false);
const aiBuildStep = ref(0);

// Customize base
const editBaseModal = ref(false);
const editBaseId = ref('');
const editBaseTitle = ref('');
const editBaseColor = ref('#166EE1');
const editBaseIcon = ref('initials');
const savingBaseEdit = ref(false);

// Move base
const moveBaseModal = ref(false);
const moveBaseTarget = ref<BaseDto | null>(null);
const moveTargetWsId = ref('');
const movingBase = ref(false);

// Trash / Undo toast
const undoTrashToast = ref<{ id: string; title: string } | null>(null);
let undoToastTimer: ReturnType<typeof setTimeout> | null = null;
const restoringId = ref<string | null>(null);
const permDeleteConfirmOpen = ref(false);
const permDeleteTarget = ref<BaseDto | null>(null);
const deletingPermanent = ref(false);
const emptyTrashConfirmOpen = ref(false);
const emptyingTrash = ref(false);

const aiBuildStarterChips = computed(() =>
  locale.value === 'vi'
    ? [
        'Tạo hệ thống quản lý đơn hàng Shopee gồm Khách hàng, Sản phẩm, Đơn hàng và Kanban trạng thái',
        'Hệ thống CRM quản lý khách hàng doanh nghiệp & cơ hội bán hàng',
        'Theo dõi dự án, công việc và lịch hạn chót cho nhóm vận hành',
      ]
    : [
        'Build an E-Commerce Order Hub with Customers, Products, Orders, and Status Kanban',
        'Sales CRM with Accounts, Deals pipeline, and Revenue tracking',
        'Project & Task Tracker with Kanban board and Due Calendar',
      ],
);

const aiBuildProgressText = computed(() => {
  if (aiBuildStep.value <= 1) return t('phase7.nocoAi.buildBaseStep1');
  if (aiBuildStep.value === 2) return t('phase7.nocoAi.buildBaseStep2');
  return t('phase7.nocoAi.buildBaseStep3');
});

function baseTileColor(base: BaseDto, idx: number): string {
  return base.color || BASE_COLOR_SWATCHES[idx % BASE_COLOR_SWATCHES.length];
}

function baseInitials(title?: string): string {
  const clean = (title || 'RT').trim();
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length >= 2) return `${words[0][0]}${words[1][0]}`.toUpperCase();
  return clean.slice(0, 2).toUpperCase();
}

function formatShortDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(locale.value === 'vi' ? 'vi-VN' : 'en-US', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function formatBaseRelativeTime(base: BaseDto): string {
  const refTs = base.last_opened_at || base.updated_at || base.created_at;
  if (!refTs) return '';
  const dt = new Date(refTs);
  if (Number.isNaN(dt.getTime())) return '';
  const diffMs = Math.max(0, Date.now() - dt.getTime());
  const mins = Math.floor(diffMs / 60000);
  if (base.last_opened_at) {
    if (mins < 2) return t('homeParity.openedJustNow');
    if (mins < 60) return t('homeParity.openedMinutesAgo', { count: mins });
    const hours = Math.floor(mins / 60);
    if (hours < 24) return t('homeParity.openedHoursAgo', { count: hours });
    const days = Math.floor(hours / 24);
    if (days < 60) return t('homeParity.openedDaysAgo', { count: days });
  }
  return t('homeParity.updatedAt', { date: formatShortDate(refTs) });
}

const sourceBases = computed(() =>
  pageMode.value === 'home' ? workspaceStore.allBases : workspaceStore.bases,
);

const displayedBases = computed(() => {
  const filtered = sourceBases.value.filter((b) => {
    if (privacyFilter.value === 'private') return b.is_private;
    if (privacyFilter.value === 'shared') return !b.is_private;
    return true;
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    if (sortMode.value === 'alpha') {
      return (a.title || '').localeCompare(b.title || '', locale.value === 'vi' ? 'vi' : 'en');
    }
    if (sortMode.value === 'newest') {
      return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
    }
    if (sortMode.value === 'oldest') {
      return new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime();
    }
    const ta = new Date(a.last_opened_at || a.updated_at || a.created_at || 0).getTime();
    const tb = new Date(b.last_opened_at || b.updated_at || b.created_at || 0).getTime();
    return tb - ta;
  });
  return sorted;
});

function openBaseContextMenu(e: MouseEvent, base: BaseDto) {
  baseCtxMenu.x = e.clientX;
  baseCtxMenu.y = e.clientY;
  const items: ContextMenuItem[] = [
    {
      key: 'open',
      label: t('contextMenu.openBase'),
      icon: ExternalLink,
      onClick: () => navigateTo(`/${base.workspace_id}/${base.id}`),
    },
    {
      key: 'rename',
      label: t('workspace.renameProject'),
      icon: Pencil,
      onClick: () => openEditBase(base),
    },
    {
      key: 'star',
      label: base.is_starred ? t('contextMenu.unstarBase') : t('contextMenu.starBase'),
      icon: Star,
      onClick: () => toggleStarBase(base),
    },
    {
      key: 'duplicate',
      label: t('homeParity.duplicateBase'),
      icon: Copy,
      onClick: () => handleDuplicateBase(base),
    },
  ];
  if (workspaceStore.workspaces.length > 1) {
    items.push({
      key: 'move',
      label: t('homeParity.moveToWorkspace'),
      icon: FolderInput,
      onClick: () => openMoveBaseModal(base),
    });
  }
  items.push(
    { key: 'div1', divider: true },
    {
      key: 'delete',
      label: t('homeParity.moveToTrash'),
      icon: Trash2,
      danger: true,
      onClick: () => handleMoveToTrash(base),
    },
  );
  baseCtxMenu.items = items;
  baseCtxMenu.open = true;
}

function startInlineWsRename() {
  if (!workspaceStore.currentWorkspace) return;
  inlineWsTitle.value = workspaceStore.currentWorkspace.title || '';
  inlineRenamingWs.value = true;
  nextTick(() => inlineWsInputRef.value?.focus?.());
}

async function saveInlineWsRename() {
  if (!inlineRenamingWs.value) return;
  inlineRenamingWs.value = false;
  const trimmed = inlineWsTitle.value.trim();
  if (!trimmed || trimmed === workspaceStore.currentWorkspace?.title) return;
  try {
    await workspaceStore.updateWorkspace(wid.value, { title: trimmed });
    message.success(t('homeParity.workspaceRenamed'));
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Rename failed');
  }
}

async function toggleCurrentWsStar() {
  const ws = workspaceStore.currentWorkspace;
  if (!ws) return;
  try {
    await workspaceStore.updateWorkspace(ws.id, { is_starred: !ws.is_starred });
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Star update failed');
  }
}

async function handleDeleteCurrentWorkspace() {
  if (!workspaceStore.currentWorkspace) return;
  const targetId = workspaceStore.currentWorkspace.id;
  deletingWs.value = true;
  try {
    await workspaceStore.deleteWorkspace(targetId);
    deleteWsConfirmOpen.value = false;
    message.success(t('homeParity.workspaceDeleted'));
    if (workspaceStore.workspaces[0]) {
      await router.replace(`/${workspaceStore.workspaces[0].id}`);
    }
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Delete failed');
  } finally {
    deletingWs.value = false;
  }
}

async function toggleStarBase(base: BaseDto) {
  try {
    await workspaceStore.updateBase(base.id, { is_starred: !base.is_starred });
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Star update failed');
  }
}

function openEditBase(base: BaseDto) {
  editBaseId.value = base.id;
  editBaseTitle.value = base.title || '';
  editBaseColor.value = base.color || '#166EE1';
  editBaseIcon.value =
    base.icon && base.icon !== 'database' ? base.icon : 'initials';
  editBaseModal.value = true;
}

async function handleSaveEditBase() {
  if (!editBaseId.value || !editBaseTitle.value.trim()) return;
  savingBaseEdit.value = true;
  try {
    await workspaceStore.updateBase(editBaseId.value, {
      title: editBaseTitle.value.trim(),
      color: editBaseColor.value,
      icon: editBaseIcon.value === 'initials' ? 'database' : editBaseIcon.value,
    });
    editBaseModal.value = false;
    message.success(t('common.save'));
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Failed to update project');
  } finally {
    savingBaseEdit.value = false;
  }
}

async function handleDuplicateBase(base: BaseDto) {
  const hide = message.loading(t('homeParity.duplicatingBase'), 0);
  try {
    const dup = await workspaceStore.duplicateBase(base.id);
    message.success(t('homeParity.baseDuplicated', { name: dup.title }));
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Duplicate failed');
  } finally {
    hide();
  }
}

function openMoveBaseModal(base: BaseDto) {
  moveBaseTarget.value = base;
  const otherWs = workspaceStore.workspaces.find((w) => w.id !== base.workspace_id);
  moveTargetWsId.value = otherWs?.id || '';
  moveBaseModal.value = true;
}

async function handleConfirmMoveBase() {
  if (!moveBaseTarget.value || !moveTargetWsId.value) return;
  movingBase.value = true;
  try {
    await workspaceStore.updateBase(moveBaseTarget.value.id, {
      workspace_id: moveTargetWsId.value,
    });
    const destName =
      workspaceStore.workspaces.find((w) => w.id === moveTargetWsId.value)?.title || '';
    moveBaseModal.value = false;
    message.success(t('homeParity.baseMoved', { workspace: destName }));
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Move failed');
  } finally {
    movingBase.value = false;
  }
}

async function handleMoveToTrash(base: BaseDto) {
  try {
    await workspaceStore.deleteBase(base.id);
    undoTrashToast.value = { id: base.id, title: base.title };
    if (undoToastTimer) clearTimeout(undoToastTimer);
    undoToastTimer = setTimeout(() => {
      undoTrashToast.value = null;
    }, 6000);
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Failed to delete project');
  }
}

async function handleUndoTrash() {
  if (!undoTrashToast.value) return;
  const target = undoTrashToast.value;
  undoTrashToast.value = null;
  if (undoToastTimer) clearTimeout(undoToastTimer);
  try {
    await workspaceStore.restoreBase(target.id);
    message.success(t('homeParity.baseRestored', { name: target.title }));
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Restore failed');
  }
}

async function handleRestoreBase(base: BaseDto) {
  restoringId.value = base.id;
  try {
    await workspaceStore.restoreBase(base.id);
    message.success(t('homeParity.baseRestored', { name: base.title }));
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Restore failed');
  } finally {
    restoringId.value = null;
  }
}

function requestPermanentDelete(base: BaseDto) {
  permDeleteTarget.value = base;
  permDeleteConfirmOpen.value = true;
}

async function confirmPermanentDelete() {
  if (!permDeleteTarget.value) return;
  const target = permDeleteTarget.value;
  deletingPermanent.value = true;
  try {
    await workspaceStore.permanentDeleteBase(target.id);
    permDeleteConfirmOpen.value = false;
    permDeleteTarget.value = null;
    message.success(t('homeParity.baseDeletedPermanent', { name: target.title }));
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Permanent delete failed');
  } finally {
    deletingPermanent.value = false;
  }
}

async function handleEmptyTrash() {
  emptyingTrash.value = true;
  try {
    const list = [...workspaceStore.trashedBases];
    for (const tb of list) {
      await workspaceStore.permanentDeleteBase(tb.id);
    }
    emptyTrashConfirmOpen.value = false;
    message.success(t('homeParity.trashEmpty'));
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Empty trash failed');
  } finally {
    emptyingTrash.value = false;
  }
}

async function loadData() {
  const user = authStore.initialized ? authStore.user : await authStore.fetchMe();
  if (!user) {
    if (authStore.lastAuthError === 'unauthorized' && !authStore.isLocalMode) {
      await router.replace('/signin');
    }
    return;
  }
  await Promise.all([
    workspaceStore.fetchWorkspaces(),
    workspaceStore.loadWorkspace(wid.value),
    workspaceStore.fetchAllBases(),
    workspaceStore.fetchTrashedBases(),
  ]);
}

watch(wid, () => {
  if (wid.value) loadData();
});

watch(
  () => route.query.create,
  (val) => {
    if (val === '1') {
      newProjectModal.value = true;
      router.replace({ path: `/${wid.value}` });
    }
  },
  { immediate: true },
);

watch(
  () => route.query.aiBuild,
  (val) => {
    if (val === '1') {
      aiBuildModal.value = true;
      router.replace({ path: `/${wid.value}` });
    }
  },
  { immediate: true },
);

onMounted(() => {
  void loadData();
});

onBeforeUnmount(() => {
  if (undoToastTimer) clearTimeout(undoToastTimer);
});

async function handleCreateProject() {
  if (!newProjectTitle.value.trim()) return;
  creatingProject.value = true;
  try {
    const created = await workspaceStore.createBase(wid.value, {
      title: newProjectTitle.value.trim(),
      is_private: newProjectPrivate.value,
    });
    newProjectModal.value = false;
    newProjectTitle.value = '';
    newProjectPrivate.value = false;
    await router.push(`/${wid.value}/${created.id}`);
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Failed to create project');
  } finally {
    creatingProject.value = false;
  }
}

async function handleAiBuildBase() {
  if (!aiBuildPrompt.value.trim()) return;
  buildingAiBase.value = true;
  aiBuildStep.value = 1;
  const stepTimer = setInterval(() => {
    if (aiBuildStep.value < 3) aiBuildStep.value++;
  }, 450);
  try {
    const res = await api.post<any>(`/api/v1/workspaces/${wid.value}/ai/build-base`, {
      prompt: aiBuildPrompt.value.trim(),
      language: locale.value === 'vi' ? 'vi' : 'en',
      includeSampleData: aiBuildSampleData.value,
    });
    aiBuildStep.value = 3;
    await Promise.all([workspaceStore.loadWorkspace(wid.value), workspaceStore.fetchAllBases()]);
    aiBuildModal.value = false;
    aiBuildPrompt.value = '';
    message.success(res?.summary || 'Base built with RoyAI');
    if (res?.base?.id) {
      await router.push(`/${wid.value}/${res.base.id}`);
    }
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'RoyAI Base Builder failed');
  } finally {
    clearInterval(stepTimer);
    buildingAiBase.value = false;
    aiBuildStep.value = 0;
  }
}
</script>

<style scoped>
.nc-base-cards-grid {
  grid-template-columns: repeat(auto-fill, minmax(340px, 368px));
}
.nc-base-node:hover {
  box-shadow: var(--elevation-medium) !important;
}
</style>
