<template>
  <div class="flex-1 min-h-0 flex flex-col overflow-hidden">
    <!-- Full-Width Tier 3 View Toolbar (46px, teleported ABOVE View Sidebar + Grid!) -->
    <Teleport
      v-if="
        toolbarMounted &&
        (baseStore.activeSection?.entity_type === 'table' ||
          (!baseStore.activeSection && baseStore.activeTable))
      "
      to="#nc-view-toolbar-host"
    >
      <div
        class="nc-table-toolbar w-full px-3 border-b flex items-center justify-between gap-2 shrink-0 select-none"
        :style="{
          height: '44px',
          minHeight: '44px',
          backgroundColor: 'var(--nc-bg-elevated)',
          borderColor: 'var(--nc-grid-line)',
        }"
      >
        <!-- Left Cluster: Sidebar Toggle + [Colored View Icon] Active View Name ▾ Dropdown -->
        <div class="flex items-center gap-1.5 shrink-0 min-w-0">
          <button
            type="button"
            class="nc-toolbar-btn !px-2 shrink-0"
            :class="{ 'bg-[var(--nc-hover-bg)]': !uiStore.projectSidebarCollapsed }"
            :title="uiStore.projectSidebarCollapsed ? $t('shell.sidebar.expand') : $t('shell.sidebar.collapse')"
            @click="uiStore.projectSidebarCollapsed = !uiStore.projectSidebarCollapsed"
          >
            <Menu class="w-4 h-4" />
          </button>

          <a-dropdown
            v-if="viewStore.activeView"
            v-model:open="viewHeaderMenuOpen"
            trigger="click"
            placement="bottomLeft"
          >
            <button
              type="button"
              class="nc-view-header-btn h-[32px] px-2.5 rounded-[6px] border-0 bg-transparent text-[14px] font-semibold inline-flex items-center gap-2 shrink-0 max-w-[280px] cursor-pointer hover:bg-[var(--nc-hover-bg)]"
              :style="{ color: 'var(--nc-text-primary)' }"
            >
              <component
                :is="activeViewIcon"
                class="w-4 h-4 shrink-0"
                :style="{ color: activeViewColor }"
              />
              <span class="truncate">{{ viewStore.activeView.title }}</span>
              <a-tooltip
                v-if="isActiveViewLocked"
                :title="activeViewLockReason || $t('lockedView.lockedTooltipDefault')"
                placement="bottom"
              >
                <Lock class="nc-header-lock-icon w-3.5 h-3.5 shrink-0 opacity-75 text-amber-600" />
              </a-tooltip>
              <ChevronDown class="w-3.5 h-3.5 opacity-60 shrink-0" />
            </button>
            <template #overlay>
              <div
                class="nc-view-header-dropdown w-[280px] rounded-[8px] p-1.5 border space-y-1"
                :style="{
                  backgroundColor: 'var(--nc-bg-elevated)',
                  borderColor: 'var(--nc-border-subtle)',
                  boxShadow: 'var(--elevation-high)',
                }"
              >
                <!-- Lock Mode Section (Local-First: Standard view vs Locked view) -->
                <div class="px-2 py-1 text-[11px] font-semibold uppercase tracking-wide opacity-55">
                  {{ $t('lockedView.viewModeHeading') }}
                </div>

                <button
                  type="button"
                  class="nc-view-mode-standard w-full px-2.5 py-2 rounded-[6px] border-0 bg-transparent text-left flex items-start justify-between gap-2 cursor-pointer hover:bg-[var(--nc-hover-bg)]"
                  :style="{ color: 'var(--nc-text-primary)' }"
                  @click="onSelectStandardViewMode"
                >
                  <span class="flex items-start gap-2 min-w-0">
                    <Users class="w-4 h-4 mt-0.5 shrink-0 opacity-75" />
                    <span class="min-w-0">
                      <span class="block text-[13px] font-medium">{{ $t('lockedView.standardView') }}</span>
                      <span class="block text-[11.5px] opacity-60">{{ $t('lockedView.standardViewDesc') }}</span>
                    </span>
                  </span>
                  <Check v-if="!isActiveViewLocked" class="w-4 h-4 shrink-0 text-[#166EE1] mt-0.5" />
                </button>

                <button
                  type="button"
                  class="nc-view-mode-locked w-full px-2.5 py-2 rounded-[6px] border-0 bg-transparent text-left flex items-start justify-between gap-2 cursor-pointer hover:bg-[var(--nc-hover-bg)]"
                  :style="{ color: 'var(--nc-text-primary)' }"
                  @click="onSelectLockedViewMode"
                >
                  <span class="flex items-start gap-2 min-w-0">
                    <Lock class="w-4 h-4 mt-0.5 shrink-0 opacity-75" />
                    <span class="min-w-0">
                      <span class="block text-[13px] font-medium">{{ $t('lockedView.lockedView') }}</span>
                      <span class="block text-[11.5px] opacity-60">{{ $t('lockedView.lockedViewDesc') }}</span>
                    </span>
                  </span>
                  <Check v-if="isActiveViewLocked" class="w-4 h-4 shrink-0 text-[#166EE1] mt-0.5" />
                </button>

                <!-- Active Lock Reason Banner + 1-Click Unlock -->
                <div
                  v-if="isActiveViewLocked"
                  class="mx-1.5 my-1 p-2 rounded-[6px] text-[12px] space-y-1.5"
                  style="background-color: rgba(245, 158, 11, 0.12); color: #92400e"
                >
                  <div v-if="activeViewLockReason" class="break-words">{{ activeViewLockReason }}</div>
                  <button
                    type="button"
                    class="nc-unlock-view-btn w-full h-[28px] px-2 rounded-[5px] border-0 bg-[#166EE1] text-white text-[12px] font-medium flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-90"
                    @click="unlockActiveView"
                  >
                    <LockOpen class="w-3.5 h-3.5" />
                    <span>{{ $t('lockedView.unlockAction') }}</span>
                  </button>
                </div>

                <div class="my-1 border-t" :style="{ borderColor: 'var(--nc-border-subtle)' }" />

                <!-- View Actions (Rename & Delete hidden while locked) -->
                <button
                  v-if="!isActiveViewLocked"
                  type="button"
                  class="nc-view-menu-rename w-full h-[32px] px-2.5 rounded-[6px] border-0 bg-transparent flex items-center gap-2 text-[13px] cursor-pointer hover:bg-[var(--nc-hover-bg)]"
                  :style="{ color: 'var(--nc-text-primary)' }"
                  @click="openRenameActiveView"
                >
                  <Pencil class="w-3.5 h-3.5 opacity-70" />
                  <span>{{ $t('contextMenu.renameView') }}</span>
                </button>

                <button
                  type="button"
                  class="nc-view-menu-duplicate w-full h-[32px] px-2.5 rounded-[6px] border-0 bg-transparent flex items-center gap-2 text-[13px] cursor-pointer hover:bg-[var(--nc-hover-bg)]"
                  :style="{ color: 'var(--nc-text-primary)' }"
                  @click="duplicateActiveView"
                >
                  <Copy class="w-3.5 h-3.5 opacity-70" />
                  <span>{{ $t('contextMenu.duplicateView') }}</span>
                </button>

                <button
                  v-if="!isActiveViewLocked && (baseStore.activeTable?.views?.length || 0) > 1"
                  type="button"
                  class="nc-view-menu-delete w-full h-[32px] px-2.5 rounded-[6px] border-0 bg-transparent flex items-center gap-2 text-[13px] text-red-500 cursor-pointer hover:bg-red-500/10"
                  @click="deleteActiveView"
                >
                  <Trash2 class="w-3.5 h-3.5" />
                  <span>{{ $t('contextMenu.deleteView') }}</span>
                </button>

                <div class="my-1 border-t" :style="{ borderColor: 'var(--nc-border-subtle)' }" />

                <!-- Quick View Switcher -->
                <div class="max-h-[180px] overflow-y-auto space-y-0.5">
                  <button
                    v-for="vw in baseStore.activeTable?.views || []"
                    :key="vw.id"
                    type="button"
                    class="w-full h-[32px] px-2.5 rounded-[6px] border-0 bg-transparent flex items-center justify-between gap-2 text-[13px] cursor-pointer hover:bg-[var(--nc-hover-bg)]"
                    :style="{
                      color: 'var(--nc-text-primary)',
                      fontWeight: vw.id === viewStore.activeView?.id ? 600 : 400,
                      backgroundColor: vw.id === viewStore.activeView?.id ? 'var(--nc-hover-bg)' : 'transparent',
                    }"
                    @click="viewHeaderMenuOpen = false; baseStore.selectView(vw)"
                  >
                    <span class="flex items-center gap-2 min-w-0">
                      <component
                        :is="viewIconFor(vw.type)"
                        class="w-3.5 h-3.5 shrink-0"
                        :style="{ color: viewColorFor(vw.type) }"
                      />
                      <span class="truncate">{{ vw.title }}</span>
                    </span>
                    <Lock v-if="vw.lock_type === 'locked'" class="w-3 h-3 shrink-0 opacity-65" />
                  </button>
                </div>
              </div>
            </template>
          </a-dropdown>
        </div>

        <!-- Right Cluster: Unified View-Specific Controls + Filter | Group | Sort | Color | Search | Presence | Fullscreen -->
        <div class="flex items-center justify-end gap-1.5 min-w-0 flex-1 overflow-x-auto nc-no-scrollbar">
          <div id="nc-view-inline-controls-host" class="flex items-center gap-1 shrink-0" />
          <ViewsViewToolbarControls
            v-if="baseStore.activeTable && activeViewId"
            :base-id="bid"
            :table-id="baseStore.activeTable.id"
            :view-id="activeViewId"
            :fields="baseStore.activeTable.fields || []"
            @collapse-all-groups="gridViewportRef?.collapseAllGroups()"
            @expand-all-groups="gridViewportRef?.expandAllGroups()"
            @request-unlock-view="unlockActiveView"
          />

          <span
            class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium shrink-0"
            :style="
              realtime.connected.value
                ? { backgroundColor: 'rgba(34,197,94,0.14)', color: '#16a34a' }
                : { backgroundColor: 'var(--color-gray-100)', color: 'var(--nc-text-muted)' }
            "
            :title="realtime.connected.value ? 'Socket.IO Realtime Connected' : 'Connecting...'"
          >
            <span
              class="w-1.5 h-1.5 rounded-full"
              :style="{ backgroundColor: realtime.connected.value ? '#22c55e' : '#94a3b8' }"
            />
            <span>{{ realtime.presenceCursors.value.length + 1 }}</span>
          </span>

          <button
            type="button"
            class="nc-toolbar-btn !px-2"
            :title="
              uiStore.fullscreen ? $t('shell.toolbar.exitFullscreen') : $t('shell.toolbar.fullscreen')
            "
            @click="uiStore.fullscreen = !uiStore.fullscreen"
          >
            <Minimize2 v-if="uiStore.fullscreen" class="w-4 h-4" />
            <Maximize2 v-else class="w-4 h-4" />
          </button>
        </div>
      </div>
    </Teleport>

    <!-- Active View Viewport -->
    <div
      class="flex-1 min-h-0 flex flex-col relative overflow-hidden"
      :style="{ backgroundColor: 'var(--nc-bg-canvas)' }"
    >
      <!-- M6.1 RoyTable Docs Rich-Text Editor -->
      <DocsDocEditor
        v-if="baseStore.activeSection?.entity_type === 'document' && baseStore.activeSection.entity_id"
        :key="baseStore.activeSection.entity_id"
        :doc-id="baseStore.activeSection.entity_id"
      />

      <!-- M6.2 Dashboard Builder (grid-layout-plus + ECharts) -->
      <DashboardsDashboardBuilder
        v-else-if="baseStore.activeSection?.entity_type === 'dashboard' && baseStore.activeSection.entity_id"
        :key="baseStore.activeSection.entity_id"
        :dashboard-id="baseStore.activeSection.entity_id"
      />

      <!-- M7.3 Sync Engine (RoyTable, Calendar ICS/CalDAV, GitHub/Linear/Jira, Custom HTTP) -->
      <SyncManager
        v-else-if="baseStore.activeSection?.entity_type === 'sync'"
      />

      <template v-else-if="baseStore.activeTable">
        <!-- Floating Airtable-Exact Find in View Bar (Ctrl+F) -->
        <ViewsFindInViewBar
          :fields="baseStore.activeTable.fields || []"
          :records="viewStore.records"
          :view-fields="viewStore.viewFields"
          :groups="viewStore.groupTree"
        />

        <!-- VIEW 1: Custom HTML5 <canvas> Grid (0 <table> DOM nodes!) -->
        <GridCanvasViewport
          v-if="effectiveViewType === 'grid'"
          ref="gridViewportRef"
          :base-id="bid"
          :fields="baseStore.activeTable.fields || []"
          :records="viewStore.records"
          :view-fields="viewStore.viewFields"
          :row-height-mode="viewStore.activeView?.row_height || 'short'"
          :wrap-headers="Boolean((viewStore.activeView?.meta_json as any)?.wrapHeaders)"
          :row-colors="viewStore.rowColors"
          :cell-colors="viewStore.cellColors"
          :aggregations="viewStore.aggregations"
          :groups="viewStore.groupTree"
          :presence-cursors="realtime.presenceCursors.value"
          :total-records="viewStore.totalRecords"
          @cell-change="handleCellChange"
          @expand-record="openExpandedRecord"
          @add-field="(anchor) => uiStore.openAddFieldPopover(anchor)"
          @column-resize="handleColumnResize"
          @column-reorder="handleColumnReorder"
          @cursor-move="(rowId, fieldId) => realtime.emitCursor(rowId, fieldId)"
          @column-context-menu="openColumnContextMenu"
          @cell-context-menu="openCellContextMenu"
          @group-context-menu="openGroupContextMenu"
          @footer-summary-click="openFooterSummaryMenu"
          @delete-selected-rows="handleDeleteSelectedRows"
          @bulk-edit-rows="openBulkEditModal"
          @export-selected-rows="handleExportSelectedRows"
          @group-add-record="handleGroupAddRecord"
          @add-record="() => handleGroupAddRecord({ fieldTitle: '', value: null })"
          @quick-add-row="handleQuickAddRow"
          @button-click="handleGridButtonClick"
          @unlock-field="openFieldLockModal"
        />

        <!-- VIEW 2: Kanban View (vuedraggable stacks & cards) -->
        <ViewsKanbanView
          v-else-if="effectiveViewType === 'kanban'"
          :fields="baseStore.activeTable.fields || []"
          :records="viewStore.records"
          :row-colors="viewStore.rowColors"
          :view-meta="viewStore.activeView?.meta_json"
          @move-record="handleCellChange"
          @expand-record="openExpandedRecord"
          @create-record="openNewRecordModal"
          @record-context-menu="openSecondaryRecordContextMenu"
          @save-meta="handleSaveViewMeta"
        />

        <!-- VIEW 3: Gallery View (5-level grouping + cover cards) -->
        <ViewsGalleryView
          v-else-if="effectiveViewType === 'gallery'"
          :fields="baseStore.activeTable.fields || []"
          :records="viewStore.records"
          :groups="viewStore.groupTree"
          :row-colors="viewStore.rowColors"
          :view-meta="viewStore.activeView?.meta_json"
          @expand-record="openExpandedRecord"
          @record-context-menu="openSecondaryRecordContextMenu"
          @save-meta="handleSaveViewMeta"
        />

        <!-- VIEW 4: Custom Vue DOM Calendar View (8 layouts, 3 weekend modes, 5 themes) -->
        <ViewsCalendarView
          v-else-if="effectiveViewType === 'calendar'"
          :fields="baseStore.activeTable.fields || []"
          :records="viewStore.records"
          :row-colors="viewStore.rowColors"
          :view-meta="viewStore.activeView?.meta_json"
          @reschedule="handleCellChange"
          @expand-record="openExpandedRecord"
          @create-record="openNewRecordModal"
          @record-context-menu="openSecondaryRecordContextMenu"
          @save-meta="handleSaveViewMeta"
        />

        <!-- VIEW 5: Leaflet + OpenStreetMap Map View (40x40 clusters + GeoData) -->
        <ViewsMapView
          v-else-if="effectiveViewType === 'map'"
          :fields="baseStore.activeTable.fields || []"
          :records="viewStore.records"
          @expand-record="openExpandedRecord"
          @create-record="quickInsertRecord"
        />

        <!-- VIEW 6: Timeline View (Horizontal drag/resize + Swimlanes + Summarize + See tasks) -->
        <ViewsTimelineView
          v-else-if="effectiveViewType === 'timeline' && activeViewId"
          :view-id="activeViewId"
          :table-id="baseStore.activeTable.id"
          :fields="baseStore.activeTable.fields || []"
          :records="viewStore.records"
          :row-colors="viewStore.rowColors"
          :view-meta="viewStore.activeView?.meta_json"
          @reschedule="handleTimelineReschedule"
          @expand-record="openExpandedRecord"
          @create-record="openNewRecordModal"
          @delete-record="handleDeleteRecord"
          @save-meta="handleSaveViewMeta"
        />

        <!-- VIEW 7: Gantt View (Task bars + SVG Dependency Connectors + Date Dependencies Auto-Cascade + Milestones + Critical Path) -->
        <ViewsGanttView
          v-else-if="effectiveViewType === 'gantt'"
          :table-id="baseStore.activeTable.id"
          :fields="baseStore.activeTable.fields || []"
          :records="viewStore.records"
          :row-colors="viewStore.rowColors"
          :view-meta="viewStore.activeView?.meta_json"
          @cascaded="onExpandedSaved"
          @expand-record="openExpandedRecord"
          @create-record="openNewRecordModal"
          @delete-record="handleDeleteRecord"
          @save-meta="handleSaveViewMeta"
        />

        <!-- VIEW 8: List View (Compact Hierarchical / Nested Record List with Inline Editing) -->
        <ViewsListView
          v-else-if="effectiveViewType === 'list'"
          :fields="baseStore.activeTable.fields || []"
          :records="viewStore.records"
          :groups="viewStore.groupTree"
          :row-colors="viewStore.rowColors"
          :view-meta="viewStore.activeView?.meta_json"
          @cell-change="handleCellChange"
          @expand-record="openExpandedRecord"
          @quick-create="quickInsertRecord"
          @create-record="openNewRecordModal"
          @record-context-menu="openSecondaryRecordContextMenu"
          @save-meta="handleSaveViewMeta"
        />

        <!-- VIEW 9: Form View (Standard + Survey mode, multi-column, branding, validation, conditionals, schedule, prefill, email hook) -->
        <ViewsFormView
          v-else-if="effectiveViewType === 'form' && activeViewId"
          :view-id="activeViewId"
          :view-title="viewStore.activeView?.title || baseStore.activeTable.title"
          :fields="baseStore.activeTable.fields || []"
          :view-fields="viewStore.viewFields"
          :view-meta="viewStore.activeView?.meta_json"
          @submitted="onExpandedSaved"
          @save-meta="handleSaveViewMeta"
          @save-field-meta="handleSaveFormFieldMeta"
        />

        <!-- Floating Airtable-style "+ | Add..." Split Pill (bottom-left, above 36px summary bar) -->
        <div
          v-if="effectiveViewType === 'grid' || effectiveViewType === 'gallery'"
          class="absolute left-4 bottom-12 flex items-center gap-2 z-10"
        >
          <div
            class="h-[34px] rounded-full border flex items-center overflow-hidden"
            :style="{
              backgroundColor: 'var(--nc-bg-elevated)',
              borderColor: 'var(--nc-grid-line)',
              boxShadow: 'var(--elevation-low)',
            }"
          >
            <button
              type="button"
              class="nc-inline-new-record-btn h-full px-3 border-0 bg-transparent flex items-center justify-center cursor-pointer hover:bg-[var(--nc-hover-bg)]"
              :style="{ color: 'var(--nc-text-primary)' }"
              :title="$t('shell.toolbar.newRecord')"
              @click="effectiveViewType === 'grid' ? createInlineRecord() : openNewRecordModal({})"
            >
              <Plus class="w-4 h-4" />
            </button>
            <div class="w-[1px] h-4" :style="{ backgroundColor: 'var(--nc-grid-line)' }" />
            <button
              type="button"
              class="nc-inline-new-record-label-btn h-full px-3.5 border-0 bg-transparent flex items-center gap-1.5 text-[13px] font-medium cursor-pointer hover:bg-[var(--nc-hover-bg)]"
              :style="{ color: 'var(--nc-text-secondary)' }"
              @click="effectiveViewType === 'grid' ? createInlineRecord() : openNewRecordModal({})"
            >
              <span>{{ $t('shell.toolbar.newRecord') }}</span>
            </button>
          </div>

          <a-dropdown v-if="baseStore.recordTemplates.length > 0" trigger="click" placement="topLeft">
            <button
              type="button"
              class="h-[32px] px-3 rounded-full border shadow-sm flex items-center gap-1 text-[12px] font-medium cursor-pointer hover:border-[#166EE1]"
              :style="{
                backgroundColor: 'var(--nc-bg-elevated)',
                borderColor: 'var(--nc-grid-line)',
                color: 'var(--nc-text-secondary)',
              }"
            >
              <span>{{ $t('phase3.governance.fromTemplate') }}</span>
            </button>
            <template #overlay>
              <a-menu>
                <a-menu-item
                  v-for="tpl in baseStore.recordTemplates"
                  :key="tpl.id"
                  @click="applyRecordTemplate(tpl.id, tpl.title)"
                >
                  {{ tpl.title }}
                </a-menu-item>
              </a-menu>
            </template>
          </a-dropdown>
        </div>
      </template>

      <!-- Clean Neutral Loading Skeleton while base/table metadata initializes -->
      <div
        v-else-if="isInitializing || baseStore.loading"
        class="nc-base-loading-skeleton flex-1 flex flex-col overflow-hidden"
        :style="{ backgroundColor: 'var(--nc-bg-canvas)' }"
      >
        <div
          class="h-[36px] border-b flex items-center gap-3 px-4 shrink-0"
          :style="{ backgroundColor: 'var(--nc-grid-header-bg)', borderColor: 'var(--nc-grid-line)' }"
        >
          <div class="h-3 w-12 rounded animate-pulse" :style="{ backgroundColor: 'var(--nc-border-subtle)' }" />
          <div class="h-3 w-36 rounded animate-pulse" :style="{ backgroundColor: 'var(--nc-border-subtle)' }" />
          <div class="h-3 w-24 rounded animate-pulse" :style="{ backgroundColor: 'var(--nc-border-subtle)' }" />
          <div class="h-3 w-28 rounded animate-pulse" :style="{ backgroundColor: 'var(--nc-border-subtle)' }" />
          <div class="h-3 w-20 rounded animate-pulse" :style="{ backgroundColor: 'var(--nc-border-subtle)' }" />
        </div>
        <div class="flex-1 p-0 space-y-0 overflow-hidden">
          <div
            v-for="rowIdx in 14"
            :key="rowIdx"
            class="h-[36px] border-b flex items-center gap-3 px-4"
            :style="{ borderColor: 'var(--nc-grid-line)' }"
          >
            <div class="h-3 w-8 rounded animate-pulse opacity-60" :style="{ backgroundColor: 'var(--nc-border-subtle)' }" />
            <div class="h-3 w-44 rounded animate-pulse opacity-70" :style="{ backgroundColor: 'var(--nc-border-subtle)' }" />
            <div class="h-4 w-20 rounded-full animate-pulse opacity-55" :style="{ backgroundColor: 'var(--nc-border-subtle)' }" />
            <div class="h-3 w-24 rounded animate-pulse opacity-50" :style="{ backgroundColor: 'var(--nc-border-subtle)' }" />
            <div class="h-3 w-48 rounded animate-pulse opacity-40" :style="{ backgroundColor: 'var(--nc-border-subtle)' }" />
          </div>
        </div>
      </div>

      <!-- Empty / No Real Table Yet State (shown ONLY after load completes AND tables.length === 0) -->
      <div v-else-if="baseStore.tables.length === 0" class="flex-1 flex items-center justify-center p-6">
        <div
          class="max-w-lg rounded-2xl p-6 border text-center space-y-3"
          :style="{
            backgroundColor: 'var(--nc-bg-elevated)',
            borderColor: 'var(--nc-grid-line)',
          }"
        >
          <div class="text-sm font-semibold">
            {{ $t('shell.toolbar.canvasReadyTitle') }}
          </div>
          <p class="text-xs m-0 leading-relaxed" :style="{ color: 'var(--nc-text-muted)' }">
            {{ $t('shell.toolbar.canvasReadyDesc') }}
          </p>
          <div class="flex items-center justify-center gap-2 pt-1">
            <a-button type="primary" @click="quickCreateTable">
              + {{ $t('shell.sidebar.table') }}
            </a-button>
            <a-button @click="uiStore.openTableTools('import-export')">
              {{ $t('tools.importExport') }}
            </a-button>
          </div>
        </div>
      </div>
    </div>

    <!-- Expanded Record 3-Mode Modal (1024x682, synced with ?rowId=...) -->
    <RecordExpandedRecordModal
      v-if="baseStore.activeTable"
      :open="expandedRecord !== null"
      :base-id="bid"
      :table-id="baseStore.activeTable.id"
      :fields="baseStore.activeTable.fields || []"
      :record="expandedRecord"
      :has-prev="expandedIndex > 0"
      :has-next="expandedIndex >= 0 && expandedIndex < viewStore.records.length - 1"
      @close="closeExpandedRecord"
      @prev="stepExpanded(-1)"
      @next="stepExpanded(1)"
      @saved="onExpandedSaved"
      @delete="handleDeleteRecord"
    />

    <!-- Local Read-Only Field Lock Modal -->
    <a-modal
      v-model:open="fieldLockModalOpen"
      :title="fieldLockTarget ? `${$t('fieldLock.modalTitle')} — ${fieldLockTarget.title}` : $t('fieldLock.modalTitle')"
      :confirm-loading="savingFieldLock"
      :ok-text="$t('common.save')"
      :cancel-text="$t('common.cancel')"
      centered
      @ok="saveFieldLockModal"
    >
      <div class="space-y-3.5 py-2 text-xs">
        <div
          class="flex items-center justify-between p-3 rounded-lg border"
          :style="{ borderColor: 'var(--nc-border-subtle)' }"
        >
          <div>
            <div class="font-semibold text-[13px]">{{ $t('fieldLock.lockToggleLabel') }}</div>
            <div class="opacity-65 text-[11.5px]">{{ $t('fieldLock.lockToggleHint') }}</div>
          </div>
          <a-switch v-model:checked="fieldLockDraft.locked" data-testid="grid-field-lock-switch" />
        </div>
        <div v-if="fieldLockDraft.locked" class="space-y-2.5 pl-1">
          <label class="flex items-center gap-2 cursor-pointer">
            <a-checkbox v-model:checked="fieldLockDraft.allowForms" />
            <span>{{ $t('fieldLock.allowForms') }}</span>
          </label>
          <label class="flex items-center gap-2 cursor-pointer">
            <a-checkbox v-model:checked="fieldLockDraft.allowAutomations" />
            <span>{{ $t('fieldLock.allowAutomations') }}</span>
          </label>
        </div>
      </div>
    </a-modal>

    <!-- Apply Template Picker Modal (from Grid Row Right-Click -> Apply template) -->
    <a-modal
      v-model:open="applyTemplateModalOpen"
      :title="$t('templatesPro.applyPickerTitle')"
      :footer="null"
      width="440px"
      centered
    >
      <div class="space-y-3 py-1 text-xs" data-testid="apply-template-picker-modal">
        <p class="m-0 opacity-70">{{ $t('templatesPro.applyPickerHint') }}</p>

        <div v-if="applyTemplateList.length === 0" class="py-6 text-center opacity-60">
          {{ $t('templatesPro.emptyTitle') }}
        </div>
        <div v-else class="space-y-1.5 max-h-[280px] overflow-y-auto">
          <div
            v-for="tpl in applyTemplateList"
            :key="tpl.id"
            class="p-2.5 rounded-lg border flex items-center justify-between gap-2 hover:border-[#166ee1] transition-colors"
            :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-subtler)' }"
          >
            <div class="min-w-0">
              <div class="font-semibold text-[13px] truncate">{{ tpl.title }}</div>
              <div v-if="tpl.description" class="text-[11px] opacity-65 truncate">{{ tpl.description }}</div>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <a-button
                size="small"
                type="primary"
                :loading="applyingTemplateId === tpl.id"
                :data-testid="`apply-tpl-row-btn-${tpl.id}`"
                @click="applyTemplateToTargetRow(tpl.id, false)"
              >
                {{ $t('templatesPro.applyToRow') }}
              </a-button>
              <a-button
                size="small"
                :loading="applyingTemplateId === tpl.id"
                @click="applyTemplateToTargetRow(tpl.id, true)"
              >
                + {{ $t('templatesPro.newRowShort') }}
              </a-button>
            </div>
          </div>
        </div>

        <div class="pt-2 border-t flex items-center justify-between" :style="{ borderColor: 'var(--nc-border-subtle)' }">
          <button
            type="button"
            class="border-0 bg-transparent p-0 text-[12px] font-medium hover:underline cursor-pointer"
            style="color: #166ee1"
            @click="
              applyTemplateModalOpen = false;
              uiStore.openTableTools('templates');
            "
          >
            {{ $t('templatesPro.manageTemplates') }}
          </button>
          <a-button size="small" @click="applyTemplateModalOpen = false">{{ $t('common.close') }}</a-button>
        </div>
      </div>
    </a-modal>

    <!-- New Record Modal -->
    <a-modal
      v-model:open="newRecordModal"
      :title="$t('shell.toolbar.newRecord')"
      :confirm-loading="creatingRecord"
      centered
      @ok="handleCreateRecord"
    >
      <div class="space-y-3 py-2 max-h-[60vh] overflow-y-auto">
        <div v-for="field in editableFields" :key="field.id">
          <label class="block text-xs font-medium mb-1">
            {{ field.title }}
          </label>
          <a-select
            v-if="field.uidt === UITypes.SingleSelect"
            v-model:value="newRecordForm[field.title]"
            style="width: 100%"
            allow-clear
          >
            <a-select-option
              v-for="opt in field.options_json?.options || []"
              :key="opt.id || opt.title"
              :value="opt.title"
            >
              {{ opt.title }}
            </a-select-option>
          </a-select>
          <a-switch
            v-else-if="field.uidt === UITypes.Checkbox"
            v-model:checked="newRecordForm[field.title]"
          />
          <a-input v-else v-model:value="newRecordForm[field.title]" />
        </div>
      </div>
    </a-modal>

    <!-- Bulk Edit Selected Records Modal (P2-5) -->
    <a-modal
      v-model:open="bulkEditModal"
      :title="$t('p2.bulk.modalTitle', { count: bulkEditRowIds.length })"
      :ok-text="$t('p2.bulk.applyBtn', { count: bulkEditRowIds.length })"
      :confirm-loading="applyingBulkEdit"
      centered
      @ok="handleApplyBulkEdit"
    >
      <div class="space-y-4 py-2 text-xs">
        <div>
          <label class="block font-semibold mb-1.5">{{ $t('p2.bulk.fieldLabel') }}</label>
          <a-select v-model:value="bulkEditFieldId" style="width: 100%">
            <a-select-option v-for="f in editableFields" :key="f.id" :value="f.id">
              {{ f.title }}
            </a-select-option>
          </a-select>
        </div>

        <div v-if="bulkEditSelectedField">
          <label class="block font-semibold mb-1.5">{{ $t('p2.bulk.valueLabel') }}</label>
          <a-select
            v-if="bulkEditSelectedField.uidt === UITypes.SingleSelect"
            v-model:value="bulkEditValue"
            style="width: 100%"
            allow-clear
          >
            <a-select-option
              v-for="opt in bulkEditSelectedField.options_json?.options || []"
              :key="opt.id || opt.title"
              :value="opt.title"
            >
              {{ opt.title }}
            </a-select-option>
          </a-select>
          <a-switch
            v-else-if="bulkEditSelectedField.uidt === UITypes.Checkbox"
            v-model:checked="bulkEditBoolValue"
          />
          <a-input
            v-else
            v-model:value="bulkEditValue"
            :type="bulkEditSelectedField.uidt === UITypes.Date ? 'date' : 'text'"
          />
        </div>

        <div
          class="pt-3 border-t flex items-center justify-between gap-2"
          :style="{ borderColor: 'var(--nc-border-subtle)' }"
        >
          <span class="opacity-65">{{ $t('p2.bulk.exportSelected') }}:</span>
          <div class="flex items-center gap-1.5">
            <a-button size="small" @click="handleExportSelectedRows(bulkEditRowIds, 'csv')">
              CSV
            </a-button>
            <a-button size="small" @click="handleExportSelectedRows(bulkEditRowIds, 'json')">
              JSON
            </a-button>
          </div>
        </div>
      </div>
    </a-modal>

    <!-- Edit Field Description Modal -->
    <a-modal
      v-model:open="editFieldDescModal"
      :title="`${$t('contextMenu.editFieldDescription')}: ${editFieldDescTarget?.title || ''}`"
      :confirm-loading="savingFieldDesc"
      centered
      @ok="handleSaveFieldDescription"
    >
      <div class="py-2">
        <a-textarea
          v-model:value="editFieldDescText"
          :rows="3"
          :placeholder="$t('contextMenu.fieldDescriptionPlaceholder')"
        />
      </div>
    </a-modal>

    <!-- Lock This View Modal (Airtable-Exact) -->
    <a-modal
      v-model:open="lockViewModalOpen"
      :title="$t('lockedView.modalTitle')"
      :width="460"
      :confirm-loading="lockingActiveView"
      centered
      :footer="null"
    >
      <div class="space-y-4 pt-2 pb-1 text-[13.5px]">
        <p class="m-0 leading-relaxed opacity-80">
          {{ $t('lockedView.modalDesc') }}
        </p>
        <div class="space-y-1.5">
          <label class="block text-[12.5px] opacity-75">
            {{ $t('lockedView.reasonLabel') }}
          </label>
          <a-textarea
            v-model:value="lockViewReasonInput"
            class="nc-lock-reason-textarea"
            :rows="3"
            :placeholder="$t('lockedView.reasonPlaceholder')"
          />
        </div>
        <div class="flex items-center justify-end gap-2 pt-2">
          <a-button @click="lockViewModalOpen = false">
            {{ $t('common.cancel') }}
          </a-button>
          <a-button
            type="primary"
            class="nc-confirm-lock-view-btn inline-flex items-center gap-1.5"
            :loading="lockingActiveView"
            @click="confirmLockActiveView"
          >
            <Lock class="w-3.5 h-3.5" />
            <span>{{ $t('lockedView.lockButton') }}</span>
          </a-button>
        </div>
      </div>
    </a-modal>

    <!-- Rename Active View Modal -->
    <a-modal
      v-model:open="renameActiveViewModalOpen"
      :title="$t('contextMenu.renameView')"
      :confirm-loading="renamingActiveView"
      centered
      @ok="confirmRenameActiveView"
    >
      <div class="py-2">
        <a-input
          v-model:value="renameActiveViewTitle"
          @press-enter="confirmRenameActiveView"
        />
      </div>
    </a-modal>

    <!-- Surfaces 1, 2, 3 & 6: Unified Airtable Context Menu -->
    <ShellContextMenu
      :open="ctxMenu.open"
      :x="ctxMenu.x"
      :y="ctxMenu.y"
      :width="ctxMenu.width"
      :items="ctxMenu.items"
      @close="ctxMenu.open = false"
    />
  </div>
</template>

<script setup lang="ts">
import {
  ArrowDownAZ,
  ArrowLeftToLine,
  ArrowRightToLine,
  ArrowUpZA,
  Calendar,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Copy,
  Eraser,
  EyeOff,
  FileText,
  Filter,
  FormInput,
  GanttChart,
  Hash,
  Kanban,
  Layers,
  LayoutGrid,
  Link2,
  ListTree,
  Lock,
  LockOpen,
  MapPin,
  Maximize2,
  Menu,
  MessageSquare,
  Minimize2,
  Pencil,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Table2,
  Trash2,
  Unlock,
  Users,
} from 'lucide-vue-next';
import { UITypes, type FieldDto, type RecordDto } from '@nc/shared';
import type { ContextMenuItem } from '~/components/shell/ContextMenu.vue';
import { Modal, message } from 'ant-design-vue';

definePageMeta({
  layout: 'base-shell',
});

const route = useRoute();
const router = useRouter();
const { t } = useI18n();
const api = useApi();
const authStore = useAuthStore();
const workspaceStore = useWorkspaceStore();
const baseStore = useBaseStore();
const historyStore = useHistoryStore();
const gridViewportRef = ref<{
  collapseGroup: (key: string) => void;
  expandGroup: (key: string) => void;
  collapseAllGroups: () => void;
  expandAllGroups: () => void;
  selectRecordsInGroup: (key: string) => void;
  focusLastRowFirstCell: () => void;
  focusRowAtCol: (recordId: string | number, colIdx: number) => void;
  clearSelection: () => void;
} | null>(null);

const ctxMenu = reactive<{
  open: boolean;
  x: number;
  y: number;
  width: number;
  items: ContextMenuItem[];
}>({
  open: false,
  x: 0,
  y: 0,
  width: 248,
  items: [],
});

const toolbarMounted = ref(false);
onMounted(() => {
  nextTick(() => {
    toolbarMounted.value = Boolean(document.getElementById('nc-view-toolbar-host'));
  });
});

// === Locked View & View Header Dropdown Handlers ===
const viewHeaderMenuOpen = ref(false);
const lockViewModalOpen = ref(false);
const lockViewReasonInput = ref('');
const lockingActiveView = ref(false);
const renameActiveViewModalOpen = ref(false);
const renameActiveViewTitle = ref('');
const renamingActiveView = ref(false);

const isActiveViewLocked = computed(() => viewStore.activeView?.lock_type === 'locked');
const activeViewLockReason = computed(() =>
  String((viewStore.activeView?.meta_json as any)?.lockReason || '').trim(),
);

async function onSelectStandardViewMode() {
  viewHeaderMenuOpen.value = false;
  if (!isActiveViewLocked.value) return;
  await unlockActiveView();
}

function onSelectLockedViewMode() {
  viewHeaderMenuOpen.value = false;
  if (isActiveViewLocked.value) return;
  lockViewReasonInput.value = activeViewLockReason.value;
  lockViewModalOpen.value = true;
}

async function confirmLockActiveView() {
  const vw = viewStore.activeView;
  if (!vw) return;
  lockingActiveView.value = true;
  try {
    await viewStore.updateView(vw.id, {
      lock_type: 'locked',
      meta_json: {
        ...((vw.meta_json as any) || {}),
        lockReason: lockViewReasonInput.value.trim(),
      },
    } as any);
    await baseStore.loadBase(wid.value, bid.value);
    await viewStore.loadViewConfig(vw.id);
    lockViewModalOpen.value = false;
    message.success(t('lockedView.lockedSuccess'));
  } catch (err: any) {
    message.error(err?.data?.message || 'Failed to lock view');
  } finally {
    lockingActiveView.value = false;
  }
}

async function unlockActiveView() {
  const vw = viewStore.activeView;
  if (!vw) return;
  viewHeaderMenuOpen.value = false;
  try {
    await viewStore.updateView(vw.id, {
      lock_type: 'collaborative',
      meta_json: {
        ...((vw.meta_json as any) || {}),
        lockReason: '',
      },
    } as any);
    await baseStore.loadBase(wid.value, bid.value);
    await viewStore.loadViewConfig(vw.id);
    message.success(t('lockedView.unlockedSuccess'));
  } catch (err: any) {
    message.error(err?.data?.message || 'Failed to unlock view');
  }
}

function openRenameActiveView() {
  if (!viewStore.activeView || isActiveViewLocked.value) return;
  viewHeaderMenuOpen.value = false;
  renameActiveViewTitle.value = viewStore.activeView.title;
  renameActiveViewModalOpen.value = true;
}

async function confirmRenameActiveView() {
  const vw = viewStore.activeView;
  if (!vw || !renameActiveViewTitle.value.trim()) return;
  renamingActiveView.value = true;
  try {
    await viewStore.updateView(vw.id, { title: renameActiveViewTitle.value.trim() });
    await baseStore.loadBase(wid.value, bid.value);
    await viewStore.loadViewConfig(vw.id);
    renameActiveViewModalOpen.value = false;
  } catch (err: any) {
    message.error(err?.data?.message || 'Failed to rename view');
  } finally {
    renamingActiveView.value = false;
  }
}

async function duplicateActiveView() {
  const vw = viewStore.activeView;
  if (!vw) return;
  viewHeaderMenuOpen.value = false;
  try {
    await baseStore.duplicateView(wid.value, bid.value, vw.id, `${vw.title} Copy`);
    message.success(t('contextMenu.duplicateView'));
  } catch (err: any) {
    message.error(err?.data?.message || 'Failed to duplicate view');
  }
}

function deleteActiveView() {
  const vw = viewStore.activeView;
  if (!vw || isActiveViewLocked.value) return;
  viewHeaderMenuOpen.value = false;
  Modal.confirm({
    title: `${t('contextMenu.deleteView')} "${vw.title}"?`,
    okText: t('common.delete'),
    okButtonProps: { danger: true },
    onOk: async () => {
      await api.del(`/api/v1/views/${vw.id}`);
      await baseStore.loadBase(wid.value, bid.value);
      message.success(t('common.delete'));
    },
  });
}

function viewIconFor(type?: string) {
  switch (type) {
    case 'gallery': return LayoutGrid;
    case 'kanban': return Kanban;
    case 'calendar': return Calendar;
    case 'map': return MapPin;
    case 'timeline': return SlidersHorizontal;
    case 'gantt': return GanttChart;
    case 'list': return ListTree;
    case 'form': return FormInput;
    default: return Table2;
  }
}

function viewColorFor(type?: string) {
  switch (type) {
    case 'gallery': return 'var(--at-view-gallery)';
    case 'kanban': return 'var(--at-view-kanban)';
    case 'calendar': return 'var(--at-view-calendar)';
    case 'map': return 'var(--at-view-map)';
    case 'timeline': return 'var(--at-view-timeline)';
    case 'gantt': return 'var(--at-view-gantt)';
    case 'list': return 'var(--at-view-list)';
    case 'form': return 'var(--at-view-form)';
    default: return 'var(--at-view-grid)';
  }
}

const activeViewIcon = computed(() => viewIconFor(viewStore.activeView?.type));
const activeViewColor = computed(() => viewColorFor(viewStore.activeView?.type));
const viewStore = useViewStore();
const uiStore = useUiStore();

const wid = computed(() => route.params.wid as string);
const bid = computed(() => route.params.bid as string);
const activeTableId = computed(() => baseStore.activeTable?.id);
const activeViewId = computed(() => baseStore.activeView?.id || baseStore.activeTable?.views?.[0]?.id);
const effectiveViewType = computed(() => baseStore.activeView?.type || baseStore.activeViewType || 'grid');

// Live Socket.IO Realtime Collaboration
const realtime = useRealtime(bid, activeTableId, activeViewId);

const newRecordModal = ref(false);
const newRecordForm = reactive<Record<string, any>>({});
const creatingRecord = ref(false);
const editFieldDescModal = ref(false);
const editFieldDescTarget = ref<FieldDto | null>(null);
const editFieldDescText = ref('');
const savingFieldDesc = ref(false);

// Local Read-Only Field Lock Modal state
const fieldLockModalOpen = ref(false);
const fieldLockTarget = ref<FieldDto | null>(null);
const savingFieldLock = ref(false);
const fieldLockDraft = reactive({
  locked: false,
  allowForms: false,
  allowAutomations: true,
});

function openFieldLockModal(field: FieldDto) {
  fieldLockTarget.value = field;
  const cur = field.options_json?.readOnlyLock || {};
  fieldLockDraft.locked = Boolean(cur.locked);
  fieldLockDraft.allowForms = Boolean(cur.allowForms);
  fieldLockDraft.allowAutomations = cur.allowAutomations !== false;
  fieldLockModalOpen.value = true;
}

async function saveFieldLockModal() {
  if (!fieldLockTarget.value) return;
  savingFieldLock.value = true;
  try {
    await baseStore.updateField(wid.value, bid.value, fieldLockTarget.value.id, {
      options_json: {
        ...(fieldLockTarget.value.options_json || {}),
        readOnlyLock: {
          locked: fieldLockDraft.locked,
          allowForms: fieldLockDraft.allowForms,
          allowAutomations: fieldLockDraft.allowAutomations,
        },
      },
    });
    fieldLockModalOpen.value = false;
    message.success(
      fieldLockDraft.locked ? t('fieldLock.lockedSuccess') : t('fieldLock.unlockedSuccess'),
    );
  } catch (err: any) {
    message.error(err?.data?.message || 'Failed to update field lock');
  } finally {
    savingFieldLock.value = false;
  }
}

// Grid Row Apply Template Picker Modal state
const applyTemplateModalOpen = ref(false);
const applyTemplateTargetRow = ref<RecordDto | null>(null);
const applyTemplateList = ref<any[]>([]);
const applyingTemplateId = ref<string | null>(null);

async function openApplyTemplatePicker(record: RecordDto) {
  applyTemplateTargetRow.value = record;
  applyTemplateModalOpen.value = true;
  if (!activeTableId.value) return;
  try {
    applyTemplateList.value =
      (await api.get<any[]>(`/api/v1/tables/${activeTableId.value}/templates`)) || [];
  } catch {
    applyTemplateList.value = [];
  }
}

async function applyTemplateToTargetRow(templateId: string, createNewRow: boolean) {
  if (!activeTableId.value) return;
  applyingTemplateId.value = templateId;
  try {
    const body =
      !createNewRow && applyTemplateTargetRow.value
        ? { rowId: applyTemplateTargetRow.value.id }
        : {};
    const res: any = await api.post(`/api/v1/tables/${activeTableId.value}/templates/${templateId}/apply`, body);
    if (activeViewId.value) {
      await viewStore.fetchViewRecords(bid.value, activeTableId.value, activeViewId.value);
    }
    applyTemplateModalOpen.value = false;
    if (Array.isArray(res?.skippedLockedFields) && res.skippedLockedFields.length > 0) {
      message.warning(
        t('pass2.templateSkippedLocked', { fields: res.skippedLockedFields.join(', ') }),
      );
    } else {
      message.success(
        createNewRow ? t('templatesPro.appliedNewRowToast') : t('templatesPro.appliedToRowToast'),
      );
    }
  } catch (err: any) {
    message.error(err?.data?.message || t('pass2.templateApplyFailed'));
  } finally {
    applyingTemplateId.value = null;
  }
}

const expandedRecordId = ref<string | null>(null);
const expandedIndex = computed(() =>
  expandedRecordId.value
    ? viewStore.records.findIndex((r) => String(r.id) === expandedRecordId.value)
    : -1,
);
const expandedRecord = computed<RecordDto | null>(() =>
  expandedIndex.value >= 0 ? viewStore.records[expandedIndex.value] : null,
);

const editableFields = computed(() =>
  (baseStore.activeTable?.fields || []).filter(
    (f) =>
      !f.is_computed &&
      !f.is_system &&
      f.uidt !== UITypes.LinkToAnotherRecord &&
      f.uidt !== UITypes.Button &&
      f.uidt !== UITypes.Attachment,
  ),
);

function openExpandedRecord(rec: RecordDto) {
  expandedRecordId.value = String(rec.id);
  router.replace({ query: { ...route.query, rowId: String(rec.id) } });
}

function closeExpandedRecord() {
  expandedRecordId.value = null;
  const q = { ...route.query };
  delete q.rowId;
  router.replace({ query: q });
}

function stepExpanded(delta: number) {
  const nextIdx = expandedIndex.value + delta;
  if (nextIdx >= 0 && nextIdx < viewStore.records.length) {
    openExpandedRecord(viewStore.records[nextIdx]);
  }
}

async function onExpandedSaved() {
  if (activeTableId.value && activeViewId.value) {
    await viewStore.fetchViewRecords(bid.value, activeTableId.value, activeViewId.value);
  }
}

const activeDateDepConfig = ref<any>(null);

async function loadActiveDateDepConfig(tid?: string) {
  if (!tid) {
    activeDateDepConfig.value = null;
    return;
  }
  try {
    activeDateDepConfig.value = await api.request(`/api/v1/tables/${tid}/date-dependencies`);
  } catch {
    activeDateDepConfig.value = null;
  }
}

watch(activeTableId, (tid) => {
  loadActiveDateDepConfig(tid);
}, { immediate: true });

if (import.meta.client) {
  const onDateDepsUpdated = (ev: Event) => {
    const detail = (ev as CustomEvent)?.detail;
    if (!detail?.tableId || detail.tableId === activeTableId.value) {
      loadActiveDateDepConfig(activeTableId.value);
    }
  };
  onMounted(() => window.addEventListener('nc-date-deps-updated', onDateDepsUpdated));
  onBeforeUnmount(() => window.removeEventListener('nc-date-deps-updated', onDateDepsUpdated));
}

async function handleCellChange(rowId: string | number, fieldTitle: string, value: any) {
  if (!activeTableId.value) return;
  try {
    const cfg = activeDateDepConfig.value;
    const tblFields = baseStore.activeTable?.fields || [];
    const startF = cfg?.start_date_field_id ? tblFields.find((f) => f.id === cfg.start_date_field_id) : null;
    const endF = cfg?.end_date_field_id ? tblFields.find((f) => f.id === cfg.end_date_field_id) : null;
    const isDateDepField =
      Boolean(cfg?.is_enabled) &&
      startF &&
      endF &&
      (fieldTitle === startF.title || fieldTitle === endF.title);

    if (isDateDepField && startF && endF) {
      const existingRec = viewStore.records.find((r) => String(r.id) === String(rowId));
      const prevStart = existingRec?.[startF.title] || null;
      const prevEnd = existingRec?.[endF.title] || null;
      const nextStart = fieldTitle === startF.title ? value : (prevStart || value);
      const nextEnd = fieldTitle === endF.title ? value : (prevEnd || value);

      if (nextStart && nextEnd) {
        const tableIdSnap = activeTableId.value;
        const baseIdSnap = bid.value;
        const viewIdSnap = activeViewId.value;
        const res: any = await api.request(`/api/v1/tables/${tableIdSnap}/gantt/reschedule`, {
          method: 'POST',
          body: {
            rowId,
            startDate: String(nextStart),
            endDate: String(nextEnd),
            startDateField: startF.title,
            endDateField: endF.title,
            skipWeekends: Boolean(cfg.skip_weekends),
          },
        });
        if (viewIdSnap) {
          await viewStore.fetchViewRecords(baseIdSnap, tableIdSnap, viewIdSnap);
        }
        const shifts: any[] = Array.isArray(res?.shifts) ? res.shifts : [];
        if (shifts.length > 0) {
          const toastMsg = t('dateDeps.cascadedToast', { count: shifts.length });
          historyStore.push(
            {
              kind: 'batch-date-cascade',
              baseId: baseIdSnap,
              tableId: tableIdSnap,
              viewId: viewIdSnap,
              changes: [
                {
                  rowId,
                  oldPatch: { [startF.title]: prevStart, [endF.title]: prevEnd },
                  newPatch: { [startF.title]: String(nextStart), [endF.title]: String(nextEnd) },
                },
                ...shifts.map((sh) => ({
                  rowId: sh.rowId,
                  oldPatch: { [startF.title]: sh.oldStart, [endF.title]: sh.oldEnd },
                  newPatch: { [startF.title]: sh.newStart, [endF.title]: sh.newEnd },
                })),
              ],
            },
            toastMsg,
          );
        }
        return;
      }
    }

    await baseStore.updateRecord(bid.value, activeTableId.value, rowId, { [fieldTitle]: value });
    if (activeViewId.value) {
      await viewStore.fetchViewRecords(bid.value, activeTableId.value, activeViewId.value);
    }
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Update failed');
  }
}

async function handleColumnReorder(payload: {
  fieldId: string;
  fromIdx: number;
  toIdx: number;
  orderIds: string[];
}) {
  if (!activeViewId.value) return;
  try {
    for (let idx = 0; idx < payload.orderIds.length; idx++) {
      await viewStore.updateViewField(activeViewId.value, payload.orderIds[idx], {
        order_index: idx,
      });
    }
    if (activeTableId.value) {
      await viewStore.refreshAll(bid.value, activeTableId.value, activeViewId.value);
    }
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Failed to reorder columns');
  }
}

async function handleColumnResize(fieldId: string, width: number) {
  if (!activeViewId.value) return;
  await viewStore.updateViewField(activeViewId.value, fieldId, { width: Math.round(width) });
}

async function handleTimelineReschedule(
  rowId: string | number,
  startField: string,
  startVal: string,
  endField: string,
  endVal: string,
) {
  if (!activeTableId.value) return;
  try {
    const cfg = activeDateDepConfig.value;
    const existingRec = viewStore.records.find((r) => String(r.id) === String(rowId));
    const prevStart = existingRec?.[startField] || null;
    const prevEnd = existingRec?.[endField] || null;
    const tableIdSnap = activeTableId.value;
    const baseIdSnap = bid.value;
    const viewIdSnap = activeViewId.value;

    if (cfg?.is_enabled) {
      const res: any = await api.request(`/api/v1/tables/${tableIdSnap}/gantt/reschedule`, {
        method: 'POST',
        body: {
          rowId,
          startDate: startVal,
          endDate: endVal,
          startDateField: startField,
          endDateField: endField,
          skipWeekends: Boolean(cfg.skip_weekends),
        },
      });
      if (viewIdSnap) {
        await viewStore.fetchViewRecords(baseIdSnap, tableIdSnap, viewIdSnap);
      }
      const shifts: any[] = Array.isArray(res?.shifts) ? res.shifts : [];
      if (shifts.length > 0) {
        const toastMsg = t('dateDeps.cascadedToast', { count: shifts.length });
        historyStore.push(
          {
            kind: 'batch-date-cascade',
            baseId: baseIdSnap,
            tableId: tableIdSnap,
            viewId: viewIdSnap,
            changes: [
              {
                rowId,
                oldPatch: { [startField]: prevStart, [endField]: prevEnd },
                newPatch: { [startField]: startVal, [endField]: endVal },
              },
              ...shifts.map((sh) => ({
                rowId: sh.rowId,
                oldPatch: { [startField]: sh.oldStart, [endField]: sh.oldEnd },
                newPatch: { [startField]: sh.newStart, [endField]: sh.newEnd },
              })),
            ],
          },
          toastMsg,
        );
      }
      return;
    }

    await baseStore.updateRecord(baseIdSnap, tableIdSnap, rowId, {
      [startField]: startVal,
      [endField]: endVal,
    });
    if (viewIdSnap) {
      await viewStore.fetchViewRecords(baseIdSnap, tableIdSnap, viewIdSnap);
    }
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Reschedule failed');
  }
}

async function handleSaveViewMeta(metaPatch: Record<string, any>) {
  if (!activeViewId.value) return;
  try {
    const mergedMeta = {
      ...((viewStore.activeView?.meta_json as Record<string, any>) || {}),
      ...metaPatch,
    };
    await viewStore.updateView(activeViewId.value, { meta_json: mergedMeta });
    if (viewStore.activeView && viewStore.activeView.id === activeViewId.value) {
      viewStore.activeView.meta_json = mergedMeta;
    }
    const tblViews = baseStore.activeTable?.views;
    if (Array.isArray(tblViews)) {
      const target = tblViews.find((v: any) => v.id === activeViewId.value);
      if (target) target.meta_json = mergedMeta;
    }
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Failed to save view configuration');
  }
}

async function handleSaveFormFieldMeta(fieldId: string, formMeta: Record<string, any>) {
  if (!activeViewId.value) return;
  try {
    await viewStore.updateViewField(activeViewId.value, fieldId, { form_meta_json: formMeta });
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Failed to save field rules');
  }
}

async function applyRecordTemplate(templateId: string, title: string) {
  if (!activeTableId.value) return;
  const api = useApi();
  try {
    const res: any = await api.request(`/api/v1/tables/${activeTableId.value}/templates/${templateId}/apply`, {
      method: 'POST',
      body: {},
    });
    if (activeViewId.value) {
      await viewStore.fetchViewRecords(bid.value, activeTableId.value, activeViewId.value);
    }
    if (Array.isArray(res?.skippedLockedFields) && res.skippedLockedFields.length > 0) {
      message.warning(
        t('pass2.templateSkippedLocked', { fields: res.skippedLockedFields.join(', ') }),
      );
    } else {
      message.success(t('pass2.templateAppliedTitle', { title }));
    }
  } catch (err: any) {
    message.error(err?.data?.message || t('pass2.templateApplyFailed'));
  }
}

function openNewRecordModal(defaults: Record<string, any> = {}) {
  Object.keys(newRecordForm).forEach((k) => delete newRecordForm[k]);
  Object.assign(newRecordForm, defaults);
  newRecordModal.value = true;
}

watch(
  () => uiStore.commandAction,
  (ev) => {
    if (ev?.type === 'add-record') {
      if (effectiveViewType.value === 'grid' && activeTableId.value) {
        void handleGroupAddRecord({ fieldTitle: '', value: null });
      } else {
        openNewRecordModal();
      }
    }
  },
);

async function handleCreateRecord() {
  if (!activeTableId.value) return;
  creatingRecord.value = true;
  try {
    await baseStore.createRecord(bid.value, activeTableId.value, { ...newRecordForm });
    if (activeViewId.value) {
      await viewStore.fetchViewRecords(bid.value, activeTableId.value, activeViewId.value);
    }
    newRecordModal.value = false;
    message.success('Record created');
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Failed to create record');
  } finally {
    creatingRecord.value = false;
  }
}

async function handleQuickAddRow(payload: {
  colIdx: number;
  afterRowIdx: number;
  groupFieldTitle?: string;
  groupValue?: any;
}) {
  if (!activeTableId.value) return;
  const initPayload =
    payload.groupFieldTitle &&
    payload.groupValue !== null &&
    payload.groupValue !== undefined &&
    payload.groupValue !== ''
      ? { [payload.groupFieldTitle]: payload.groupValue }
      : {};
  try {
    const created = await baseStore.createRecord(bid.value, activeTableId.value, initPayload);
    if (created?.id != null) {
      historyStore.push({
        kind: 'create-record',
        baseId: bid.value,
        tableId: activeTableId.value,
        viewId: activeViewId.value,
        rowId: created.id,
      });
    }
    if (activeViewId.value) {
      await viewStore.fetchViewRecords(bid.value, activeTableId.value, activeViewId.value);
    }
    nextTick(() => {
      if (created?.id != null) {
        gridViewportRef.value?.focusRowAtCol(created.id, payload.colIdx);
      } else {
        gridViewportRef.value?.focusLastRowFirstCell();
      }
    });
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Failed to create record');
  }
}

async function handleGroupAddRecord(payload: { fieldTitle: string; value: any }) {
  if (!activeTableId.value) return;
  const initPayload =
    payload.value !== null && payload.value !== undefined && payload.value !== ''
      ? { [payload.fieldTitle]: payload.value }
      : {};
  try {
    const created = await baseStore.createRecord(bid.value, activeTableId.value, initPayload);
    if (created?.id != null) {
      historyStore.push({
        kind: 'create-record',
        baseId: bid.value,
        tableId: activeTableId.value,
        viewId: activeViewId.value,
        rowId: created.id,
      });
    }
    if (activeViewId.value) {
      await viewStore.fetchViewRecords(bid.value, activeTableId.value, activeViewId.value);
    }
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Failed to add record');
  }
}

async function createInlineRecord() {
  if (!activeTableId.value) return;
  try {
    const created = await baseStore.createRecord(bid.value, activeTableId.value, {});
    if (created?.id != null) {
      historyStore.push({
        kind: 'create-record',
        baseId: bid.value,
        tableId: activeTableId.value,
        viewId: activeViewId.value,
        rowId: created.id,
      });
    }
    if (activeViewId.value) {
      await viewStore.fetchViewRecords(bid.value, activeTableId.value, activeViewId.value);
    }
    nextTick(() => {
      gridViewportRef.value?.focusLastRowFirstCell?.();
    });
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Failed to create record');
  }
}

async function quickInsertRecord(payload: Record<string, any>) {
  if (!activeTableId.value) return;
  try {
    const created = await baseStore.createRecord(bid.value, activeTableId.value, payload);
    if (created?.id != null) {
      historyStore.push({
        kind: 'create-record',
        baseId: bid.value,
        tableId: activeTableId.value,
        viewId: activeViewId.value,
        rowId: created.id,
      });
    }
    if (activeViewId.value) {
      await viewStore.fetchViewRecords(bid.value, activeTableId.value, activeViewId.value);
    }
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Failed to add record');
  }
}

async function handleDeleteRecord(rowId: string | number) {
  if (!activeTableId.value) return;
  const res = await baseStore.deleteRecord(bid.value, activeTableId.value, rowId);
  closeExpandedRecord();
  if (activeViewId.value) {
    await viewStore.fetchViewRecords(bid.value, activeTableId.value, activeViewId.value);
  }
  historyStore.push(
    {
      kind: 'delete-records',
      baseId: bid.value,
      tableId: activeTableId.value,
      viewId: activeViewId.value,
      items: [{ rowId, trashItemId: res?.trashItemId || null }],
    },
    t('batch4.recordMovedToTrash'),
  );
}

async function duplicateRecord(rec: RecordDto) {
  if (!activeTableId.value) return;
  const payload: Record<string, any> = {};
  for (const f of baseStore.activeTable?.fields || []) {
    if (f.is_system || f.is_computed) continue;
    if (rec[f.title] !== undefined) {
      payload[f.title] = f.is_display_value && typeof rec[f.title] === 'string'
        ? `${rec[f.title]} (Copy)`
        : rec[f.title];
    }
  }
  await quickInsertRecord(payload);
}

function copyText(text: string) {
  if (import.meta.client) {
    navigator.clipboard?.writeText(text).catch(() => {});
  }
  message.success(t('contextMenu.copied'));
}

async function handleSaveFieldDescription() {
  if (!editFieldDescTarget.value) return;
  savingFieldDesc.value = true;
  try {
    await api.patch(`/api/v1/fields/${editFieldDescTarget.value.id}`, {
      description: editFieldDescText.value.trim(),
    });
    await baseStore.loadBase(wid.value, bid.value);
    if (activeTableId.value && activeViewId.value) {
      await viewStore.refreshAll(bid.value, activeTableId.value, activeViewId.value);
    }
    editFieldDescModal.value = false;
    message.success(t('common.save'));
  } catch (err: any) {
    message.error(err?.data?.message || 'Failed to update field description');
  } finally {
    savingFieldDesc.value = false;
  }
}

function handleGridButtonClick(payload: { record: RecordDto; field: FieldDto }) {
  const { record, field } = payload;
  const opts = field.options_json || {};
  const action = opts.action || 'open_url';
  const rawTarget = String(opts.url || opts.prompt || record[field.title]?.url || '').trim();
  const interpolated = rawTarget.replace(/\{([^}]+)\}/g, (_, key) =>
    record[key] != null ? String(record[key]) : '',
  );
  if (action === 'open_url' && interpolated) {
    const href = /^https?:\/\//i.test(interpolated) ? interpolated : `https://${interpolated}`;
    window.open(href, '_blank', 'noopener,noreferrer');
    message.success(`Opened ${href}`);
    return;
  }
  if (action === 'run_ai') {
    uiStore.setAiPanelOpen(true);
    message.info(`RoyAI triggered for "${field.title}"`);
    return;
  }
  message.success(`Executed "${opts.label || field.title}" on record #${record.id}`);
}

function sortLabelsForField(field: FieldDto): { asc: string; desc: string } {
  const uidt = field.uidt;
  if (uidt === UITypes.Checkbox) {
    return { asc: t('contextMenu.sortCheckboxAsc'), desc: t('contextMenu.sortCheckboxDesc') };
  }
  if (uidt === UITypes.SingleSelect || uidt === UITypes.MultiSelect) {
    return { asc: t('contextMenu.sortFirstToLast'), desc: t('contextMenu.sortLastToFirst') };
  }
  if (
    [
      UITypes.Date,
      UITypes.DateTime,
      UITypes.CreatedTime,
      UITypes.LastModifiedTime,
    ].includes(uidt as UITypes)
  ) {
    return { asc: t('contextMenu.sortDateAsc'), desc: t('contextMenu.sortDateDesc') };
  }
  const isNumericFormula =
    uidt === UITypes.Formula &&
    ['number', 'currency', 'percent'].includes(String(field.options_json?.output_format || ''));
  const isNumericRollup =
    uidt === UITypes.Rollup &&
    String(field.options_json?.aggregate || 'sum').toLowerCase() !== 'arrayjoin';
  if (
    isNumericFormula ||
    isNumericRollup ||
    [
      UITypes.Rating,
      UITypes.Number,
      UITypes.Decimal,
      UITypes.Currency,
      UITypes.Percent,
      UITypes.Duration,
      UITypes.AutoNumber,
      UITypes.Count,
      UITypes.Year,
      UITypes.Time,
    ].includes(uidt as UITypes)
  ) {
    return { asc: t('contextMenu.sortNumAsc'), desc: t('contextMenu.sortNumDesc') };
  }
  return { asc: t('contextMenu.sortAsc'), desc: t('contextMenu.sortDesc') };
}

// Surface 1: Grid Column Header Context Menu
function openColumnContextMenu(payload: {
  field: FieldDto;
  colIdx: number;
  x: number;
  y: number;
  anchorRect?: { x: number; y: number; width: number; height: number };
}) {
  const { field, x, y, anchorRect } = payload;
  const sortLabels = sortLabelsForField(field);
  const isAiEligible = [UITypes.SingleLineText, UITypes.LongText].includes(field.uidt as UITypes);
  const items: ContextMenuItem[] = [
    {
      key: 'edit-field',
      label: t('contextMenu.editField'),
      icon: Pencil,
      onClick: () => uiStore.openEditFieldPopover(field, anchorRect ?? null),
    },
    {
      key: 'lock-field',
      label: field.options_json?.readOnlyLock?.locked ? t('fieldLock.unlockField') : t('fieldLock.lockField'),
      icon: field.options_json?.readOnlyLock?.locked ? Unlock : Lock,
      onClick: () => openFieldLockModal(field),
    },
  ];
  if (isAiEligible) {
    items.push({
      key: 'run-ai-agent',
      label: t('contextMenu.runAiAgent'),
      icon: Sparkles,
      accent: '#7c3aed',
      onClick: async () => {
        if (!activeTableId.value) return;
        try {
          const res = await api.post<any>(
            `/api/v1/bases/${bid.value}/tables/${activeTableId.value}/fields/${field.id}/ai-batch-run`,
            { mode: 'empty_only', limit: 50 },
          );
          if (activeViewId.value) {
            await viewStore.fetchViewRecords(bid.value, activeTableId.value, activeViewId.value);
          }
          message.success(`Updated ${res?.updated ?? 0} / ${res?.processed ?? 0} records`);
        } catch (err: any) {
          message.error(err?.data?.message || 'AI Field Agent failed');
        }
      },
    });
  }
  items.push(
    { key: 'div1', divider: true },
    {
      key: 'duplicate-field',
      label: t('contextMenu.duplicateField'),
      icon: Copy,
      onClick: async () => {
        if (!activeTableId.value) return;
        try {
          await baseStore.createField(wid.value, bid.value, activeTableId.value, {
            title: `${field.title} Copy`,
            uidt: field.uidt,
            options_json: field.options_json ? { ...field.options_json } : undefined,
          });
          if (activeViewId.value) {
            await viewStore.refreshAll(bid.value, activeTableId.value, activeViewId.value);
          }
          message.success(t('contextMenu.duplicateField'));
        } catch (err: any) {
          message.error(err?.data?.message || 'Failed to duplicate field');
        }
      },
    },
    {
      key: 'insert-left',
      label: t('contextMenu.insertLeft'),
      icon: ArrowLeftToLine,
      onClick: () => uiStore.openAddFieldPopover(anchorRect ?? null),
    },
    {
      key: 'insert-right',
      label: t('contextMenu.insertRight'),
      icon: ArrowRightToLine,
      onClick: () => uiStore.openAddFieldPopover(anchorRect ?? null),
    },
    {
      key: 'copy-field-url',
      label: t('contextMenu.copyFieldUrl'),
      icon: Link2,
      onClick: () => {
        const url = `${window.location.origin}/${wid.value}/${bid.value}?tableId=${activeTableId.value}&fieldId=${field.id}`;
        copyText(url);
      },
    },
    {
      key: 'copy-field-id',
      label: t('contextMenu.copyFieldId'),
      icon: Hash,
      onClick: () => copyText(field.id),
    },
    {
      key: 'edit-field-desc',
      label: t('contextMenu.editFieldDescription'),
      icon: FileText,
      onClick: () => {
        editFieldDescTarget.value = field;
        editFieldDescText.value = field.description || '';
        editFieldDescModal.value = true;
      },
    },
    {
      key: 'edit-field-perms',
      label: t('contextMenu.editFieldPermissions'),
      icon: Lock,
      onClick: () => uiStore.openProjectSettings('permissions'),
    },
  );
  if (field.uidt !== UITypes.Button) {
    items.push(
      { key: 'div2', divider: true },
      {
        key: 'sort-asc',
        label: sortLabels.asc,
        icon: ArrowDownAZ,
        onClick: async () => {
          if (!activeTableId.value || !activeViewId.value) return;
          for (const s of [...viewStore.sorts]) {
            await viewStore.deleteSort(bid.value, activeTableId.value, activeViewId.value, s.id);
          }
          await viewStore.addSort(bid.value, activeTableId.value, activeViewId.value, field.id, 'asc');
        },
      },
      {
        key: 'sort-desc',
        label: sortLabels.desc,
        icon: ArrowUpZA,
        onClick: async () => {
          if (!activeTableId.value || !activeViewId.value) return;
          for (const s of [...viewStore.sorts]) {
            await viewStore.deleteSort(bid.value, activeTableId.value, activeViewId.value, s.id);
          }
          await viewStore.addSort(bid.value, activeTableId.value, activeViewId.value, field.id, 'desc');
        },
      },
      {
        key: 'filter-by-field',
        label: t('contextMenu.filterByField'),
        icon: Filter,
        onClick: async () => {
          if (!activeTableId.value || !activeViewId.value) return;
          const defaultOp =
            field.uidt === UITypes.Checkbox
              ? 'isChecked'
              : field.uidt === UITypes.SingleSelect
                ? 'eq'
                : 'isNotBlank';
          await viewStore.addFilter(bid.value, activeTableId.value, activeViewId.value, {
            field_id: field.id,
            comparison_op: defaultOp,
            value_json: '',
          });
          uiStore.filterPopoverOpen = true;
        },
      },
      {
        key: 'group-by-field',
        label: t('contextMenu.groupByField'),
        icon: Layers,
        onClick: async () => {
          if (!activeTableId.value || !activeViewId.value) return;
          for (const g of [...viewStore.groups]) {
            await viewStore.deleteGroup(bid.value, activeTableId.value, activeViewId.value, g.id);
          }
          await viewStore.addGroup(bid.value, activeTableId.value, activeViewId.value, field.id, 'asc');
        },
      },
    );
  }
  items.push(
    { key: 'div3', divider: true },
    {
      key: 'hide-field',
      label: t('contextMenu.hideField'),
      icon: EyeOff,
      disabled: Boolean(field.is_display_value),
      onClick: async () => {
        if (!activeViewId.value) return;
        await viewStore.updateViewField(activeViewId.value, field.id, { show: false });
      },
    },
    {
      key: 'delete-field',
      label: t('contextMenu.deleteField'),
      icon: Trash2,
      danger: true,
      disabled: Boolean(field.is_system || field.is_display_value),
      onClick: () => {
        Modal.confirm({
          title: `${t('contextMenu.deleteField')} "${field.title}"?`,
          okText: t('common.delete'),
          okButtonProps: { danger: true },
          onOk: async () => {
            await api.del(`/api/v1/fields/${field.id}`);
            await baseStore.loadBase(wid.value, bid.value);
            if (activeTableId.value && activeViewId.value) {
              await viewStore.refreshAll(bid.value, activeTableId.value, activeViewId.value);
            }
            message.success(t('common.delete'));
          },
        });
      },
    },
  );

  ctxMenu.width = 260;
  ctxMenu.x = x;
  ctxMenu.y = y;
  ctxMenu.items = items;
  ctxMenu.open = true;
}

// Surface 2: Grid Cell & Row Context Menu
function openCellContextMenu(payload: {
  record: RecordDto;
  field: FieldDto | null;
  rowIdx: number;
  colIdx: number;
  selectedRowIds: string[];
  x: number;
  y: number;
}) {
  const { record, field, selectedRowIds, x, y } = payload;
  const multiCount = selectedRowIds.length > 1 ? selectedRowIds.length : 0;

  ctxMenu.width = 240;
  ctxMenu.x = x;
  ctxMenu.y = y;
  ctxMenu.items = [
    {
      key: 'insert-above',
      label: t('contextMenu.insertRecordAbove'),
      icon: Plus,
      onClick: () => quickInsertRecord({}),
    },
    {
      key: 'insert-below',
      label: t('contextMenu.insertRecordBelow'),
      icon: Plus,
      onClick: () => quickInsertRecord({}),
    },
    {
      key: 'duplicate-record',
      label: t('contextMenu.duplicateRecord'),
      icon: Copy,
      onClick: () => duplicateRecord(record),
    },
    {
      key: 'apply-template',
      label: t('templatesPro.applyTemplateMenu'),
      icon: Sparkles,
      onClick: () => openApplyTemplatePicker(record),
    },
    {
      key: 'expand-record',
      label: t('contextMenu.expandRecord'),
      icon: Maximize2,
      onClick: () => openExpandedRecord(record),
    },
    {
      key: 'add-comment',
      label: t('contextMenu.addComment'),
      icon: MessageSquare,
      onClick: () => openExpandedRecord(record),
    },
    { key: 'div1', divider: true },
    {
      key: 'copy-cell',
      label: t('contextMenu.copyCellValue'),
      icon: Copy,
      disabled: !field,
      onClick: () => {
        if (!field) return;
        const val = record[field.title];
        copyText(val == null ? '' : typeof val === 'object' ? JSON.stringify(val) : String(val));
      },
    },
    {
      key: 'copy-record-url',
      label: t('contextMenu.copyRecordUrl'),
      icon: Link2,
      onClick: () => {
        const url = `${window.location.origin}/${wid.value}/${bid.value}?tableId=${activeTableId.value}&rowId=${record.id}`;
        copyText(url);
      },
    },
    {
      key: 'clear-cell',
      label: t('contextMenu.clearCell'),
      icon: Eraser,
      disabled: !field || Boolean(field.is_computed || field.is_system),
      onClick: () => {
        if (field) handleCellChange(record.id, field.title, null);
      },
    },
    { key: 'div2', divider: true },
    ...(multiCount
      ? [
          {
            key: 'bulk-edit-selected',
            label: `${t('p2.bulk.bulkEdit')} (${multiCount})`,
            icon: Pencil,
            onClick: () => openBulkEditModal(selectedRowIds),
          },
          {
            key: 'export-selected-csv',
            label: t('p2.bulk.exportCsv'),
            icon: Copy,
            onClick: () => handleExportSelectedRows(selectedRowIds, 'csv'),
          },
          {
            key: 'export-selected-json',
            label: t('p2.bulk.exportJson'),
            icon: Copy,
            onClick: () => handleExportSelectedRows(selectedRowIds, 'json'),
          },
        ]
      : []),
    {
      key: 'delete-record',
      label: multiCount
        ? t('contextMenu.deleteSelectedRecords', { count: multiCount })
        : t('contextMenu.deleteRecord'),
      icon: Trash2,
      danger: true,
      onClick: async () => {
        if (multiCount && activeTableId.value) {
          await handleDeleteSelectedRows(selectedRowIds);
        } else {
          await handleDeleteRecord(record.id);
        }
      },
    },
  ];
  ctxMenu.open = true;
}

// Surface 3: Grid Group Header Context Menu
function openGroupContextMenu(payload: {
  groupKey: string;
  fieldTitle: string;
  value: any;
  collapsed: boolean;
  x: number;
  y: number;
}) {
  const { groupKey, fieldTitle, value, collapsed, x, y } = payload;
  ctxMenu.width = 240;
  ctxMenu.x = x;
  ctxMenu.y = y;
  ctxMenu.items = [
    {
      key: 'toggle-group',
      label: collapsed ? t('contextMenu.expandGroup') : t('contextMenu.collapseGroup'),
      icon: collapsed ? ChevronRight : ChevronDown,
      onClick: () => {
        if (collapsed) gridViewportRef.value?.expandGroup(groupKey);
        else gridViewportRef.value?.collapseGroup(groupKey);
      },
    },
    {
      key: 'collapse-all',
      label: t('contextMenu.collapseAllGroups'),
      icon: ChevronsDownUp,
      onClick: () => gridViewportRef.value?.collapseAllGroups(),
    },
    {
      key: 'expand-all',
      label: t('contextMenu.expandAllGroups'),
      icon: ChevronsUpDown,
      onClick: () => gridViewportRef.value?.expandAllGroups(),
    },
    { key: 'div1', divider: true },
    {
      key: 'add-to-group',
      label: t('contextMenu.addRecordToGroup'),
      icon: Plus,
      onClick: () => openNewRecordModal(value !== null && value !== undefined ? { [fieldTitle]: value } : {}),
    },
    {
      key: 'select-group',
      label: t('contextMenu.selectAllInGroup'),
      icon: CheckSquare,
      onClick: () => gridViewportRef.value?.selectRecordsInGroup(groupKey),
    },
  ];
  ctxMenu.open = true;
}

// Surface 4: Interactive Per-Column Summary Bar Menu
function openFooterSummaryMenu(payload: { field: FieldDto; colIdx: number; x: number; y: number }) {
  const { field, x, y } = payload;
  if (!activeViewId.value || !activeTableId.value) return;

  const currentAgg =
    viewStore.viewFields.find((vf) => vf.field_id === field.id)?.aggregation || 'none';

  let keys: string[];
  if (field.uidt === UITypes.Checkbox) {
    keys = ['none', 'checked', 'unchecked', 'percent_checked', 'percent_unchecked'];
  } else if (
    [UITypes.Date, UITypes.DateTime, UITypes.CreatedTime, UITypes.LastModifiedTime].includes(
      field.uidt as UITypes,
    )
  ) {
    keys = ['none', 'empty', 'filled', 'earliest_date', 'latest_date', 'date_range'];
  } else if (
    [
      UITypes.Number,
      UITypes.Decimal,
      UITypes.Currency,
      UITypes.Percent,
      UITypes.Duration,
      UITypes.Rating,
      UITypes.AutoNumber,
      UITypes.Count,
      UITypes.Rollup,
      UITypes.Formula,
      UITypes.Year,
    ].includes(field.uidt as UITypes)
  ) {
    keys = ['none', 'empty', 'filled', 'sum', 'avg', 'median', 'min', 'max', 'range'];
  } else {
    keys = ['none', 'empty', 'filled', 'unique', 'percent_empty', 'percent_filled'];
  }

  const vid = activeViewId.value;
  const tid = activeTableId.value;
  ctxMenu.width = 216;
  ctxMenu.x = x;
  // Anchor cleanly above the footer bar (ContextMenu also clamps within viewport)
  ctxMenu.y = Math.max(80, y - keys.length * 34 - 16);
  ctxMenu.items = keys.map((k) => ({
    key: `agg-${k}`,
    label: `${currentAgg === k ? '✓ ' : ''}${t(`grid.summary.${k}`)}`,
    onClick: async () => {
      await viewStore.updateViewField(vid, field.id, { aggregation: k as any });
      await viewStore.fetchViewRecords(bid.value, tid, vid);
    },
  }));
  ctxMenu.open = true;
}

async function handleDeleteSelectedRows(rowIds: string[]) {
  if (!rowIds.length || !activeTableId.value) return;
  Modal.confirm({
    title: t('contextMenu.deleteSelectedRecords', { count: rowIds.length }),
    okText: t('common.delete'),
    okButtonProps: { danger: true },
    onOk: async () => {
      if (!activeTableId.value) return;
      const deletedItems: Array<{ rowId: string | number; trashItemId?: string | null }> = [];
      for (const rid of rowIds) {
        const res = await baseStore.deleteRecord(bid.value, activeTableId.value, rid);
        deletedItems.push({ rowId: rid, trashItemId: res?.trashItemId || null });
      }
      gridViewportRef.value?.clearSelection();
      if (activeViewId.value) {
        await viewStore.fetchViewRecords(bid.value, activeTableId.value, activeViewId.value);
      }
      historyStore.push(
        {
          kind: 'delete-records',
          baseId: bid.value,
          tableId: activeTableId.value,
          viewId: activeViewId.value,
          items: deletedItems,
        },
        deletedItems.length === 1
          ? t('batch4.recordMovedToTrash')
          : t('batch4.recordsMovedToTrash', { count: deletedItems.length }),
      );
    },
  });
}

// Surface 6: Secondary Views (Kanban, Gallery, List, Calendar) Record Context Menu
function openSecondaryRecordContextMenu(rec: RecordDto, e: MouseEvent) {
  ctxMenu.width = 230;
  ctxMenu.x = e.clientX;
  ctxMenu.y = e.clientY;
  ctxMenu.items = [
    {
      key: 'expand',
      label: t('contextMenu.expandRecord'),
      icon: Maximize2,
      onClick: () => openExpandedRecord(rec),
    },
    {
      key: 'duplicate',
      label: t('contextMenu.duplicateRecord'),
      icon: Copy,
      onClick: () => duplicateRecord(rec),
    },
    {
      key: 'copy-url',
      label: t('contextMenu.copyRecordUrl'),
      icon: Link2,
      onClick: () => {
        const url = `${window.location.origin}/${wid.value}/${bid.value}?tableId=${activeTableId.value}&rowId=${rec.id}`;
        copyText(url);
      },
    },
    { key: 'div1', divider: true },
    {
      key: 'delete',
      label: t('contextMenu.deleteRecord'),
      icon: Trash2,
      danger: true,
      onClick: () => handleDeleteRecord(rec.id),
    },
  ];
  ctxMenu.open = true;
}

async function quickCreateTable() {
  try {
    const tbl = await baseStore.createTable(wid.value, bid.value, { title: 'Tasks' });
    const vid = tbl.views?.[0]?.id;
    if (vid) await viewStore.refreshAll(bid.value, tbl.id, vid);
    message.success('Table "Tasks" created in PostgreSQL');
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Failed to create table');
  }
}

async function loadActiveTableView() {
  if (activeTableId.value && activeViewId.value) {
    await Promise.all([
      viewStore.refreshAll(bid.value, activeTableId.value, activeViewId.value),
      baseStore.loadRecordTemplates(activeTableId.value).catch(() => []),
    ]);
    if (typeof route.query.rowId === 'string' && route.query.rowId) {
      expandedRecordId.value = route.query.rowId;
    }
  }
}

const bulkEditModal = ref(false);
const bulkEditRowIds = ref<string[]>([]);
const bulkEditFieldId = ref<string | undefined>(undefined);
const bulkEditValue = ref<any>('');
const bulkEditBoolValue = ref(false);
const applyingBulkEdit = ref(false);

const bulkEditSelectedField = computed(() =>
  editableFields.value.find((f) => f.id === bulkEditFieldId.value) || null,
);

function openBulkEditModal(rowIds: string[]) {
  if (!rowIds.length) return;
  bulkEditRowIds.value = [...rowIds];
  bulkEditFieldId.value = editableFields.value[0]?.id;
  bulkEditValue.value = '';
  bulkEditBoolValue.value = false;
  bulkEditModal.value = true;
}

async function handleApplyBulkEdit() {
  if (!activeTableId.value || !bulkEditSelectedField.value || !bulkEditRowIds.value.length) return;
  const field = bulkEditSelectedField.value;
  const nextVal = field.uidt === UITypes.Checkbox ? bulkEditBoolValue.value : bulkEditValue.value;
  applyingBulkEdit.value = true;
  try {
    for (const rid of bulkEditRowIds.value) {
      await baseStore.updateRecord(bid.value, activeTableId.value, rid, { [field.title]: nextVal });
    }
    if (activeViewId.value) {
      await viewStore.fetchViewRecords(bid.value, activeTableId.value, activeViewId.value);
    }
    bulkEditModal.value = false;
    message.success(t('p2.bulk.applied', { count: bulkEditRowIds.value.length }));
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Bulk edit failed');
  } finally {
    applyingBulkEdit.value = false;
  }
}

function handleExportSelectedRows(rowIds: string[], format: 'csv' | 'json' = 'csv') {
  if (!rowIds.length || !import.meta.client) return;
  const idSet = new Set(rowIds.map(String));
  const selected = viewStore.records.filter((r) => idSet.has(String(r.id)));
  const fields = baseStore.activeTable?.fields || [];
  const baseName = `${baseStore.activeTable?.title || 'records'}-selected`;

  let content = '';
  let mime = 'text/csv;charset=utf-8;';
  let ext = 'csv';

  if (format === 'json') {
    content = JSON.stringify(selected, null, 2);
    mime = 'application/json;charset=utf-8;';
    ext = 'json';
  } else {
    const headers = fields.map((f) => f.title);
    const escCsv = (v: any) => {
      const s = v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
      return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = [
      headers.map(escCsv).join(','),
      ...selected.map((rec) => headers.map((h) => escCsv(rec[h])).join(',')),
    ];
    content = lines.join('\r\n');
  }

  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${baseName}.${ext}`;
  a.click();
  URL.revokeObjectURL(url);
  message.success(t('p2.bulk.exported', { count: selected.length }));
}

function applyRouteSelection() {
  const qTable = typeof route.query.tableId === 'string' ? route.query.tableId : '';
  const qView = typeof route.query.viewId === 'string' ? route.query.viewId : '';
  const qRow = typeof route.query.rowId === 'string' ? route.query.rowId : '';
  if (qTable) {
    const sec = baseStore.sections.find(
      (s) => s.entity_type === 'table' && s.entity_id === qTable,
    );
    if (sec && baseStore.activeSectionId !== sec.id) {
      baseStore.activeSectionId = sec.id;
    }
  }
  if (qView && baseStore.activeTable?.views) {
    const targetView = baseStore.activeTable.views.find((v) => v.id === qView);
    if (targetView && baseStore.activeViewId !== targetView.id) {
      baseStore.selectView(targetView);
    }
  }
  if (qRow) {
    expandedRecordId.value = qRow;
  }
}

const isInitializing = ref(true);

async function initBase() {
  isInitializing.value = true;
  try {
    const user = authStore.initialized ? authStore.user : await authStore.fetchMe();
    if (!user) {
      await router.replace('/signin');
      return;
    }
    await Promise.all([
      workspaceStore.loadWorkspace(wid.value),
      baseStore.loadBase(wid.value, bid.value),
      baseStore.loadBookmarks(bid.value).catch(() => []),
    ]);
    applyRouteSelection();
    await loadActiveTableView();
  } finally {
    isInitializing.value = false;
  }
}

watch(
  () => [route.query.tableId, route.query.viewId, route.query.rowId],
  () => {
    applyRouteSelection();
  },
);

watch([activeTableId, activeViewId], () => {
  loadActiveTableView();
});

watch([wid, bid], () => {
  if (wid.value && bid.value) initBase();
});

onMounted(initBase);
</script>
