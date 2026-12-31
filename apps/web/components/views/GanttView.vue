<template>
  <div class="h-full flex flex-col overflow-hidden select-none" :style="{ backgroundColor: 'var(--nc-bg-canvas)' }">
    <!-- Unified Single 44px Airtable-Style Toolbar Controls (teleported into #nc-view-inline-controls-host) -->
    <Teleport v-if="inlineHostReady" to="#nc-view-inline-controls-host">
      <div class="flex items-center gap-1" data-testid="gantt-unified-controls">
        <!-- Gantt Settings Drawer Toggle -->
        <button
          type="button"
          class="nc-toolbar-btn nc-ghost-btn"
          :style="settingsOpen ? { backgroundColor: '#e8f1fd', color: '#166ee1' } : {}"
          data-testid="gantt-settings-btn"
          @click="settingsOpen = !settingsOpen"
        >
          <SlidersHorizontal class="w-3.5 h-3.5 opacity-75" />
          <span>{{ $t('ganttPro.settingsBtn') }}</span>
        </button>

        <!-- Highlight Critical Path Quick Toggle -->
        <button
          type="button"
          class="nc-toolbar-btn nc-ghost-btn"
          :style="
            highlightCriticalPath
              ? { backgroundColor: '#fef3c7', color: '#92400e' }
              : {}
          "
          data-testid="gantt-critical-path-btn"
          @click="highlightCriticalPath = !highlightCriticalPath"
        >
          <Flame class="w-3.5 h-3.5" :style="{ color: highlightCriticalPath ? '#d97706' : 'var(--nc-text-muted)' }" />
          <span>{{ $t('ganttPro.criticalPath') }}</span>
        </button>

        <!-- Add Dependency Link Popover -->
        <a-popover v-model:open="depPopoverOpen" trigger="click" placement="bottomLeft">
          <template #content>
            <div class="w-80 space-y-2.5 text-xs">
              <div class="font-semibold text-[13px]">{{ $t('ganttPro.addDependency') }}</div>
              <div>
                <label class="block text-[11px] opacity-70 mb-0.5">{{ $t('dateDeps.selectPredecessorTask') }}</label>
                <a-select v-model:value="newDep.predecessor" size="small" class="w-full" show-search option-filter-prop="label">
                  <a-select-option
                    v-for="t in ganttTasks"
                    :key="t.record.id"
                    :value="String(t.record.id)"
                    :label="displayTitle(t.record)"
                  >
                    {{ displayTitle(t.record) }}
                  </a-select-option>
                </a-select>
              </div>
              <div>
                <label class="block text-[11px] opacity-70 mb-0.5">{{ $t('dateDeps.selectSuccessorTask') }}</label>
                <a-select v-model:value="newDep.successor" size="small" class="w-full" show-search option-filter-prop="label">
                  <a-select-option
                    v-for="t in ganttTasks"
                    :key="t.record.id"
                    :value="String(t.record.id)"
                    :label="displayTitle(t.record)"
                  >
                    {{ displayTitle(t.record) }}
                  </a-select-option>
                </a-select>
              </div>
              <div class="grid grid-cols-2 gap-2">
                <div>
                  <label class="block text-[11px] opacity-70 mb-0.5">{{ $t('ganttPro.linkType') }}</label>
                  <a-select v-model:value="newDep.type" size="small" class="w-full">
                    <a-select-option value="FS">FS</a-select-option>
                    <a-select-option value="SS">SS</a-select-option>
                    <a-select-option value="FF">FF</a-select-option>
                    <a-select-option value="SF">SF</a-select-option>
                  </a-select>
                </div>
                <div>
                  <label class="block text-[11px] opacity-70 mb-0.5">{{ $t('dateDeps.lagDays') }}</label>
                  <a-input-number v-model:value="newDep.lag" size="small" :min="-30" :max="90" class="w-full" />
                </div>
              </div>
              <a-button
                type="primary"
                size="small"
                block
                :loading="savingDep"
                :disabled="!newDep.predecessor || !newDep.successor || newDep.predecessor === newDep.successor"
                @click="createDep"
              >
                {{ $t('dateDeps.linkTasks') }}
              </a-button>

              <div v-if="dependencies.length > 0" class="pt-2 border-t space-y-1 max-h-36 overflow-y-auto">
                <div class="text-[11px] font-semibold opacity-70">
                  {{ $t('dateDeps.activeLinks') }} ({{ dependencies.length }})
                </div>
                <div
                  v-for="d in dependencies"
                  :key="d.id"
                  class="flex items-center justify-between text-[11px] py-0.5 gap-2"
                >
                  <span class="truncate">
                    {{ taskTitleById(d.predecessor_row_id) }} → {{ taskTitleById(d.successor_row_id) }} ({{ d.type }})
                  </span>
                  <button
                    type="button"
                    class="text-red-500 hover:underline shrink-0 border-0 bg-transparent cursor-pointer"
                    @click="removeDep(d.id)"
                  >
                    ×
                  </button>
                </div>
              </div>
            </div>
          </template>
          <button
            type="button"
            class="nc-toolbar-btn nc-ghost-btn"
            data-testid="gantt-link-btn"
          >
            <Link2 class="w-3.5 h-3.5 opacity-75" />
            <span>{{ $t('ganttPro.dependencies') }} ({{ dependencies.length }})</span>
          </button>
        </a-popover>

        <!-- Date Dependencies Config Shortcut -->
        <button
          type="button"
          class="nc-toolbar-btn nc-ghost-btn hidden xl:inline-flex"
          @click="uiStore.openTableTools('date-dependencies')"
        >
          <Settings2 class="w-3.5 h-3.5 opacity-75" />
          <span>{{ $t('dateDeps.title') }}</span>
        </button>

        <div class="w-[1px] h-4 mx-0.5 shrink-0" :style="{ backgroundColor: 'var(--nc-border-subtle)' }" />

        <!-- Right Controls: Today, Fit, Timescale -->
        <button type="button" class="nc-toolbar-btn nc-ghost-btn" @click="scrollToToday">
          <span>{{ $t('ganttPro.today') }}</span>
        </button>
        <button type="button" class="nc-toolbar-btn nc-ghost-btn hidden xl:inline-flex" @click="scrollToData()">
          <span>{{ $t('ganttPro.fit') }}</span>
        </button>
        <a-select
          v-model:value="scale"
          size="small"
          :bordered="false"
          class="nc-inline-scale-select"
          style="width: 92px"
          data-testid="gantt-timescale-select"
        >
          <a-select-option value="day">{{ $t('ganttPro.scaleDay') }}</a-select-option>
          <a-select-option value="week">{{ $t('ganttPro.scaleWeek') }}</a-select-option>
          <a-select-option value="month">{{ $t('ganttPro.scaleMonth') }}</a-select-option>
          <a-select-option value="quarter">{{ $t('ganttPro.scaleQuarter') }}</a-select-option>
          <a-select-option value="year">{{ $t('ganttPro.scaleYear') }}</a-select-option>
        </a-select>
      </div>
    </Teleport>

    <!-- Main Body: Split Task List + Timeline Canvas + Optional Right Settings Drawer -->
    <div class="flex-1 min-h-0 flex overflow-hidden relative">
      <!-- Left Fixed Task List Pane -->
      <div
        ref="leftPaneRef"
        class="shrink-0 flex flex-col border-r overflow-y-auto overflow-x-hidden"
        :style="{
          width: `${leftPaneWidth}px`,
          borderColor: 'var(--nc-border-subtle)',
          backgroundColor: 'var(--nc-bg-elevated)',
        }"
        @scroll="syncScroll('left')"
      >
        <!-- Sticky Left Header (56px matching right 2-tier header: Find record + Inline + Add record / + Milestone) -->
        <div
          class="sticky top-0 z-20 h-[56px] px-2.5 border-b flex flex-col justify-between py-1 shrink-0"
          :style="{
            backgroundColor: 'var(--nc-bg-elevated)',
            borderColor: 'var(--nc-border-subtle)',
          }"
        >
          <div class="flex items-center gap-1.5 h-[22px]">
            <Search class="w-3.5 h-3.5 shrink-0 opacity-50" />
            <input
              v-model="taskSearch"
              type="text"
              class="w-full border-0 outline-none bg-transparent text-[12px]"
              :style="{ color: 'var(--nc-text-primary)' }"
              :placeholder="$t('ganttPro.searchRecord')"
            />
          </div>
          <div class="flex items-center gap-3 h-[22px]">
            <button
              type="button"
              class="inline-flex items-center gap-1 text-[11.5px] font-medium border-0 bg-transparent px-1 py-0.5 rounded hover:bg-black/5 cursor-pointer"
              :style="{ color: 'var(--nc-text-secondary)' }"
              data-testid="gantt-add-record-btn"
              @click="emitAddRecord(false)"
            >
              <Plus class="w-3 h-3" />
              <span>{{ $t('ganttPro.addRecord') }}</span>
            </button>
            <button
              type="button"
              class="inline-flex items-center gap-1 text-[11.5px] font-medium border-0 bg-transparent px-1 py-0.5 rounded hover:bg-black/5 cursor-pointer"
              :style="{ color: 'var(--nc-text-secondary)' }"
              data-testid="gantt-add-milestone-btn"
              @click="emitAddRecord(true)"
            >
              <Flag class="w-3 h-3" />
              <span>{{ $t('ganttPro.addMilestone') }}</span>
            </button>
          </div>
        </div>

        <div
          v-if="ganttRows.length === 0"
          class="p-6 text-center text-xs"
          :style="{ color: 'var(--nc-text-muted)' }"
        >
          {{ $t('ganttPro.emptyHint') }}
        </div>

        <!-- Unified Left Rows (Group Headers + Task Rows) -->
        <template v-for="row in ganttRows" :key="row.rowKey">
          <!-- Group Header Row -->
          <div
            v-if="row.type === 'group'"
            class="nc-gantt-group-left px-3 flex items-center justify-between gap-2 shrink-0 cursor-pointer border-t border-b"
            :style="{
              height: `${row.height}px`,
              backgroundColor: groupRowBg,
              borderColor: groupDividerColor,
            }"
            :data-testid="`gantt-group-${row.groupKey}`"
            @click="toggleGroupCollapse(row.groupKey)"
          >
            <span
              class="text-[12px] font-medium truncate px-2 py-0.5 rounded-full"
              :style="row.pillStyle"
            >
              {{ row.label }}
            </span>
            <div class="flex items-center gap-1.5 shrink-0">
              <span class="text-[11px] tabular-nums" :style="{ color: 'var(--nc-text-muted)' }">
                {{ row.count }}
              </span>
              <ChevronRight v-if="row.collapsed" class="w-3.5 h-3.5 opacity-60" />
              <ChevronDown v-else class="w-3.5 h-3.5 opacity-60" />
            </div>
          </div>

          <!-- Standard Task Row -->
          <div
            v-else
            class="px-3 flex items-center justify-between gap-2 text-[12.5px] cursor-pointer hover:bg-black/[0.03] shrink-0 transition-colors"
            :style="{
              height: `${row.height}px`,
              borderBottom: '1px solid transparent',
              borderLeft: rowStripeColor(row.task.record) ? `3px solid ${rowStripeColor(row.task.record)}` : '3px solid transparent',
            }"
            :data-testid="`gantt-row-${row.task.record.id}`"
            @click="$emit('expandRecord', row.task.record)"
            @contextmenu.prevent="openTaskContextMenu($event, row.task)"
          >
            <div class="flex items-center gap-1.5 min-w-0">
              <span
                v-if="useMilestones && row.task.isMilestone"
                class="inline-block w-2.5 h-2.5 rotate-45 shrink-0 border"
                :style="{
                  backgroundColor: barColorsFor(row.task).bg,
                  borderColor: barColorsFor(row.task).border,
                }"
                :title="$t('ganttPro.milestone')"
              />
              <span class="truncate" :style="{ color: 'var(--nc-text-primary)' }">
                {{ displayLabel(row.task.record) }}
              </span>
            </div>
            <span class="text-[11px] shrink-0 tabular-nums" :style="{ color: 'var(--nc-text-muted)' }">
              {{ taskDurationDays(row.task) }}{{ isVi ? 'n' : 'd' }}
            </span>
          </div>
        </template>
      </div>

      <!-- Draggable Vertical Splitter -->
      <div
        class="w-[3px] shrink-0 cursor-col-resize hover:bg-blue-400/50 transition-colors z-30"
        :style="{ backgroundColor: 'var(--nc-border-subtle)' }"
        @mousedown.prevent="startSplitterDrag"
      />

      <!-- Right Scrollable Gantt Timeline Pane -->
      <div
        ref="rightPaneRef"
        class="flex-1 min-w-0 overflow-auto relative"
        @scroll="syncScroll('right')"
      >
        <div class="relative" :style="{ width: `${totalWidthPx}px` }">
          <!-- 2-Tier Sticky Date Header (56px total) -->
          <div
            class="sticky top-0 z-20 h-[56px] border-b flex flex-col"
            :style="{
              backgroundColor: 'var(--nc-bg-elevated)',
              borderColor: 'var(--nc-border-subtle)',
            }"
          >
            <!-- Top Tier: Month / Year Groups (26px) -->
            <div class="flex h-[26px] border-b" :style="{ borderColor: 'var(--nc-border-subtle)' }">
              <div
                v-for="mg in monthGroups"
                :key="mg.key"
                class="shrink-0 h-full border-r flex items-center px-2.5 text-[11.5px] font-semibold truncate"
                :style="{
                  width: `${mg.colCount * colWidthPx}px`,
                  borderColor: 'var(--nc-border-subtle)',
                  color: 'var(--nc-text-primary)',
                }"
              >
                {{ mg.label }}
              </div>
            </div>

            <!-- Bottom Tier: Days or Weeks (30px) -->
            <div class="flex h-[30px]">
              <template v-if="scale === 'quarter' || scale === 'year'">
                <div
                  v-for="wg in weekGroups"
                  :key="wg.key"
                  class="shrink-0 h-full border-r flex items-center justify-center text-[10.5px] font-medium"
                  :style="{
                    width: `${wg.colCount * colWidthPx}px`,
                    borderColor: 'var(--nc-border-subtle)',
                    backgroundColor: wg.containsToday ? 'rgba(22, 110, 225, 0.10)' : 'transparent',
                    color: wg.containsToday ? '#166ee1' : 'var(--nc-text-secondary)',
                  }"
                >
                  {{ wg.label }}
                </div>
              </template>
              <template v-else>
                <div
                  v-for="d in visibleDays"
                  :key="d.iso"
                  class="shrink-0 h-full border-r flex flex-col items-center justify-center text-[10px] leading-tight"
                  :style="{
                    width: `${colWidthPx}px`,
                    borderColor: 'var(--nc-border-subtle)',
                    backgroundColor: d.isToday
                      ? 'rgba(22, 110, 225, 0.12)'
                      : d.isWeekend
                        ? 'rgba(148, 163, 184, 0.08)'
                        : 'transparent',
                    color: d.isToday ? '#166ee1' : 'var(--nc-text-secondary)',
                    fontWeight: d.isToday ? 700 : 500,
                  }"
                >
                  <span v-if="colWidthPx >= 22" class="text-[9px] opacity-65">{{ d.wdShort }}</span>
                  <span>{{ d.dayLabel }}</span>
                </div>
              </template>
            </div>
          </div>

          <!-- Timeline Rows Canvas -->
          <div class="relative" :style="{ minHeight: `${Math.max(360, totalCanvasHeightPx)}px` }">
            <!-- Vertical Gridlines + Subtle Weekend Shading -->
            <div class="absolute inset-0 flex pointer-events-none">
              <div
                v-for="d in visibleDays"
                :key="`bg-${d.iso}`"
                class="shrink-0 h-full border-r"
                :style="{
                  width: `${colWidthPx}px`,
                  borderColor: 'rgba(148, 163, 184, 0.12)',
                  backgroundColor: d.isWeekend ? 'rgba(148, 163, 184, 0.06)' : 'transparent',
                }"
              />
            </div>

            <!-- Today Vertical Line -->
            <div
              v-if="ganttTodayOffsetPx >= 0"
              class="absolute top-0 bottom-0 w-[1.5px] pointer-events-none z-10"
              :style="{ left: `${ganttTodayOffsetPx}px`, backgroundColor: '#166ee1' }"
            />

            <!-- SVG Rounded-Corner Dependency Connectors Overlay -->
            <svg
              class="absolute inset-0 pointer-events-none z-[12]"
              :width="totalWidthPx"
              :height="Math.max(360, totalCanvasHeightPx)"
            >
              <defs>
                <marker id="gantt-arrow-default" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#9ca3af" />
                </marker>
                <marker id="gantt-arrow-critical" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#fcb400" />
                </marker>
                <marker id="gantt-arrow-muted" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#d1d5db" />
                </marker>
              </defs>
              <g v-for="edge in svgEdges" :key="edge.id">
                <path
                  :d="edge.path"
                  fill="none"
                  :stroke="edge.stroke"
                  :stroke-width="edge.strokeWidth"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  :marker-end="edge.markerEnd"
                />
              </g>
            </svg>

            <!-- Unified Canvas Rows (Full-Width Group Dividers + Summary Brackets + Airtable Light Bars) -->
            <template v-for="row in ganttRows" :key="`c-${row.rowKey}`">
              <!-- Group Header Row with Full-Width Horizontal Divider & Summary Bracket Bar -->
              <div
                v-if="row.type === 'group'"
                class="nc-gantt-group-right relative border-t border-b"
                :style="{
                  height: `${row.height}px`,
                  backgroundColor: groupRowBg,
                  borderColor: groupDividerColor,
                }"
              >
                <!-- Subtle Group Summary Bracket Bar (earliest start → latest end) -->
                <div
                  v-if="row.start && row.end"
                  class="absolute top-1/2 -translate-y-1/2 pointer-events-none"
                  :style="{
                    left: `${rangeCoords(row.start, row.end).left}px`,
                    width: `${rangeCoords(row.start, row.end).width}px`,
                    height: '8px',
                  }"
                >
                  <div
                    class="w-full h-[3px] rounded-full"
                    style="background-color: var(--nc-gantt-bracket, #B8C0CC)"
                  />
                  <div
                    class="absolute left-0 top-0 w-[2px] h-[7px] rounded-b"
                    style="background-color: var(--nc-gantt-bracket, #B8C0CC)"
                  />
                  <div
                    class="absolute right-0 top-0 w-[2px] h-[7px] rounded-b"
                    style="background-color: var(--nc-gantt-bracket, #B8C0CC)"
                  />
                </div>
              </div>

              <!-- Task Row -->
              <div
                v-else
                class="relative"
                :style="{ height: `${row.height}px` }"
              >
                <!-- Milestone Diamond Marker -->
                <template v-if="useMilestones && row.task.isMilestone">
                  <div
                    class="nc-gantt-milestone absolute top-1/2 -translate-y-1/2 flex items-center cursor-pointer z-20 group"
                    :style="{ left: `${barCoords(row.task).left}px` }"
                    :data-testid="`gantt-milestone-${row.task.record.id}`"
                    @pointerdown.stop="startDrag($event, row.task, 'move')"
                    @click.stop="onBarClick(row.task.record)"
                    @contextmenu.prevent.stop="openTaskContextMenu($event, row.task)"
                    @mouseenter="onBarHover($event, row.task)"
                    @mousemove="onBarHoverMove($event)"
                    @mouseleave="hoveredTask = null"
                  >
                    <div
                      class="w-[15px] h-[15px] rotate-45 rounded-[2px] transition-transform group-hover:scale-110"
                      :style="{
                        backgroundColor: barColorsFor(row.task).bg,
                        border: `1.5px solid ${barColorsFor(row.task).border}`,
                      }"
                    />
                    <span
                      class="ml-2.5 text-[12px] font-medium whitespace-nowrap"
                      :style="{ color: 'var(--nc-text-primary)' }"
                    >
                      {{ displayLabel(row.task.record) }}
                    </span>
                  </div>
                </template>

                <!-- Airtable-Style Light Bordered Gantt Task Bar + Title Placed Cleanly to the Right -->
                <template v-else>
                  <div
                    class="nc-gantt-bar absolute top-1/2 -translate-y-1/2 rounded-[5px] flex items-center cursor-grab active:cursor-grabbing z-20 group transition-shadow"
                    :style="{
                      left: `${barCoords(row.task).left}px`,
                      width: `${barCoords(row.task).width}px`,
                      height: `${barHeightPx}px`,
                      backgroundColor: barColorsFor(row.task).bg,
                      border: `1.5px solid ${barColorsFor(row.task).border}`,
                      boxShadow: lastCascadedIds.has(String(row.task.record.id))
                        ? '0 0 0 2px rgba(252, 180, 0, 0.55)'
                        : '0 1px 2px rgba(0, 0, 0, 0.04)',
                    }"
                    :data-testid="`gantt-bar-${row.task.record.id}`"
                    :data-critical="highlightCriticalPath && criticalPath.nodeIds.has(String(row.task.record.id)) ? 'true' : 'false'"
                    @pointerdown.stop="startDrag($event, row.task, 'move')"
                    @click.stop="onBarClick(row.task.record)"
                    @contextmenu.prevent.stop="openTaskContextMenu($event, row.task)"
                    @mouseenter="onBarHover($event, row.task)"
                    @mousemove="onBarHoverMove($event)"
                    @mouseleave="hoveredTask = null"
                  >
                    <!-- Left Resize Handle -->
                    <div
                      class="absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize rounded-l-[4px] opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity"
                      style="background: rgba(0, 0, 0, 0.08)"
                      @pointerdown.stop="startDrag($event, row.task, 'resize-left')"
                    />

                    <!-- Right Resize Handle -->
                    <div
                      class="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize rounded-r-[4px] opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity"
                      style="background: rgba(0, 0, 0, 0.08)"
                      @pointerdown.stop="startDrag($event, row.task, 'resize-right')"
                    />
                  </div>

                  <!-- Dark Legible Task Title Placed to the Right of Bar (Airtable 1:1 Style) -->
                  <span
                    class="nc-gantt-bar-label absolute top-1/2 -translate-y-1/2 text-[12px] font-medium whitespace-nowrap pointer-events-none z-[18]"
                    :style="{
                      left: `${barCoords(row.task).right + 8}px`,
                      color: 'var(--nc-text-primary)',
                    }"
                  >
                    {{ displayLabel(row.task.record) }}
                  </span>
                </template>
              </div>
            </template>
          </div>
        </div>
      </div>

      <!-- Right-Hand Airtable-Style Gantt Settings Slide-Over Drawer -->
      <div
        v-if="settingsOpen"
        class="w-[304px] shrink-0 border-l flex flex-col overflow-y-auto z-30 shadow-lg"
        :style="{
          backgroundColor: 'var(--nc-bg-elevated)',
          borderColor: 'var(--nc-border-subtle)',
        }"
        data-testid="gantt-settings-drawer"
      >
        <div
          class="h-11 px-4 border-b flex items-center justify-between shrink-0"
          :style="{ borderColor: 'var(--nc-border-subtle)' }"
        >
          <span class="text-[13px] font-semibold" :style="{ color: 'var(--nc-text-primary)' }">
            {{ $t('ganttPro.settingsTitle') }}
          </span>
          <button
            type="button"
            class="w-6 h-6 rounded flex items-center justify-center hover:bg-black/5 cursor-pointer border-0 bg-transparent"
            :style="{ color: 'var(--nc-text-secondary)' }"
            @click="settingsOpen = false"
          >
            <X class="w-4 h-4" />
          </button>
        </div>

        <div class="p-4 space-y-4 text-[12px]">
          <div>
            <label class="block font-medium mb-1" :style="{ color: 'var(--nc-text-primary)' }">
              {{ $t('dateDeps.startDateField') }}
            </label>
            <a-select v-model:value="selectedStartFieldId" size="small" class="w-full">
              <a-select-option v-for="f in dateFields" :key="f.id" :value="f.id">
                {{ f.title }}
              </a-select-option>
            </a-select>
          </div>

          <div>
            <label class="block font-medium mb-1" :style="{ color: 'var(--nc-text-primary)' }">
              {{ $t('dateDeps.endDateField') }}
            </label>
            <a-select v-model:value="selectedEndFieldId" size="small" class="w-full">
              <a-select-option v-for="f in dateFields" :key="f.id" :value="f.id">
                {{ f.title }}
              </a-select-option>
            </a-select>
          </div>

          <div>
            <label class="block font-medium mb-1.5" :style="{ color: 'var(--nc-text-primary)' }">
              {{ $t('ganttPro.rowHeight') }}
            </label>
            <div class="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                class="h-7 rounded border text-[12px] font-medium cursor-pointer transition-colors"
                :style="
                  rowHeightMode === 'short'
                    ? { backgroundColor: '#e8f1fd', borderColor: '#166ee1', color: '#166ee1' }
                    : { backgroundColor: 'var(--nc-bg-muted)', borderColor: 'var(--nc-border-subtle)', color: 'var(--nc-text-primary)' }
                "
                @click="rowHeightMode = 'short'"
              >
                {{ $t('ganttPro.rowShort') }}
              </button>
              <button
                type="button"
                class="h-7 rounded border text-[12px] font-medium cursor-pointer transition-colors"
                :style="
                  rowHeightMode === 'medium'
                    ? { backgroundColor: '#e8f1fd', borderColor: '#166ee1', color: '#166ee1' }
                    : { backgroundColor: 'var(--nc-bg-muted)', borderColor: 'var(--nc-border-subtle)', color: 'var(--nc-text-primary)' }
                "
                @click="rowHeightMode = 'medium'"
              >
                {{ $t('ganttPro.rowMedium') }}
              </button>
            </div>
          </div>

          <div>
            <label class="block font-medium mb-1" :style="{ color: 'var(--nc-text-primary)' }">
              {{ $t('ganttPro.labelField') }}
            </label>
            <a-select v-model:value="selectedLabelFieldId" size="small" class="w-full">
              <a-select-option v-for="f in fields" :key="f.id" :value="f.id">
                {{ f.title }}
              </a-select-option>
            </a-select>
          </div>

          <div>
            <label class="block font-medium mb-1.5" :style="{ color: 'var(--nc-text-primary)' }">
              {{ $t('ganttPro.dateVisibility') }}
            </label>
            <div class="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                class="h-7 rounded border text-[12px] font-medium cursor-pointer transition-colors"
                :style="
                  !workdaysOnly
                    ? { backgroundColor: '#e8f1fd', borderColor: '#166ee1', color: '#166ee1' }
                    : { backgroundColor: 'var(--nc-bg-muted)', borderColor: 'var(--nc-border-subtle)', color: 'var(--nc-text-primary)' }
                "
                @click="workdaysOnly = false"
              >
                {{ $t('ganttPro.allDays') }}
              </button>
              <button
                type="button"
                class="h-7 rounded border text-[12px] font-medium cursor-pointer transition-colors"
                :style="
                  workdaysOnly
                    ? { backgroundColor: '#e8f1fd', borderColor: '#166ee1', color: '#166ee1' }
                    : { backgroundColor: 'var(--nc-bg-muted)', borderColor: 'var(--nc-border-subtle)', color: 'var(--nc-text-primary)' }
                "
                @click="workdaysOnly = true"
              >
                {{ $t('ganttPro.workdaysOnly') }}
              </button>
            </div>
          </div>

          <div class="border-t pt-3 space-y-3" :style="{ borderColor: 'var(--nc-border-subtle)' }">
            <div class="flex items-center justify-between gap-2">
              <div>
                <div class="font-medium" :style="{ color: 'var(--nc-text-primary)' }">
                  {{ $t('ganttPro.useMilestones') }}
                </div>
                <div class="text-[11px]" :style="{ color: 'var(--nc-text-muted)' }">
                  {{ $t('ganttPro.useMilestonesHint') }}
                </div>
              </div>
              <a-switch
                v-model:checked="useMilestones"
                size="small"
                data-testid="gantt-use-milestones-switch"
              />
            </div>

            <div v-if="useMilestones && checkboxFields.length > 0">
              <label class="block text-[11px] font-medium mb-1" :style="{ color: 'var(--nc-text-secondary)' }">
                {{ $t('dateDeps.milestoneField') }}
              </label>
              <a-select v-model:value="selectedMilestoneFieldId" size="small" class="w-full" allow-clear>
                <a-select-option v-for="f in checkboxFields" :key="f.id" :value="f.id">
                  {{ f.title }}
                </a-select-option>
              </a-select>
            </div>

            <div class="flex items-center justify-between gap-2">
              <div>
                <div class="font-medium" :style="{ color: 'var(--nc-text-primary)' }">
                  {{ $t('ganttPro.highlightCriticalPath') }}
                </div>
                <div class="text-[11px]" :style="{ color: 'var(--nc-text-muted)' }">
                  {{ $t('ganttPro.criticalPathHint') }}
                </div>
              </div>
              <a-switch
                v-model:checked="highlightCriticalPath"
                size="small"
                data-testid="gantt-critical-path-switch"
              />
            </div>

            <div
              class="rounded-md border p-2.5 flex items-center justify-between gap-2"
              :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-muted)' }"
            >
              <div class="min-w-0">
                <div class="font-medium text-[11px]" :style="{ color: 'var(--nc-text-primary)' }">
                  {{ $t('dateDeps.title') }}
                </div>
                <div class="text-[11px] truncate" :style="{ color: 'var(--nc-text-muted)' }">
                  {{ dependencies.length }} {{ $t('ganttPro.linksConfigured') }}
                </div>
              </div>
              <button
                type="button"
                class="text-[11px] font-medium hover:underline shrink-0 cursor-pointer border-0 bg-transparent"
                style="color: #166ee1"
                @click="uiStore.openTableTools('date-dependencies')"
              >
                {{ $t('ganttPro.configure') }}
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- Dark Hover Date-Range Tooltip -->
      <div
        v-if="hoveredTask && !dragState.active"
        class="fixed z-[1500] pointer-events-none px-2.5 py-1.5 rounded-md shadow-lg text-[11px] leading-snug"
        :style="{
          left: `${hoverPos.x + 14}px`,
          top: `${hoverPos.y + 14}px`,
          backgroundColor: '#1d1f25',
          color: '#ffffff',
        }"
        data-testid="gantt-hover-tooltip"
      >
        <div class="font-semibold">{{ displayLabel(hoveredTask.record) }}</div>
        <div class="opacity-85">
          {{ formatDisplayDate(hoveredTask.start) }} – {{ formatDisplayDate(hoveredTask.end) }} ·
          {{ taskDurationDays(hoveredTask) }} {{ isVi ? 'ngày' : 'days' }}
        </div>
      </div>

      <!-- Right-Click Context Menu -->
      <ShellContextMenu
        :open="ctxMenu.open"
        :x="ctxMenu.x"
        :y="ctxMenu.y"
        :width="220"
        :items="ctxMenu.items"
        @close="ctxMenu.open = false"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import {
  addDaysUtc,
  computeCriticalPath,
  diffDaysUtc,
  enumerateDatesUtc,
  extractResourceList,
  formatIsoDate,
  parseIsoDate,
  UITypes,
  type DateDependencyConfigDto,
  type DependencyLinkType,
  type FieldDto,
  type GanttRescheduleResponse,
  type RecordDto,
  type TaskDependencyDto,
} from '@nc/shared';
import { message } from 'ant-design-vue';
import {
  ChevronDown,
  ChevronRight,
  Expand,
  Flag,
  Flame,
  Link2,
  Plus,
  Search,
  Settings2,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-vue-next';
import type { ContextMenuItem } from '~/components/shell/ContextMenu.vue';

type GanttScale = 'day' | 'week' | 'month' | 'quarter' | 'year';

const GROUP_ROW_H = 34;

const props = defineProps<{
  tableId: string;
  fields: FieldDto[];
  records: RecordDto[];
  rowColors?: Record<string, string>;
  viewMeta?: Record<string, any> | null;
}>();

const emit = defineEmits<{
  cascaded: [];
  expandRecord: [record: RecordDto];
  createRecord: [defaults?: Record<string, any>];
  deleteRecord: [rowId: string | number];
  saveMeta: [metaPatch: Record<string, any>];
}>();

const api = useApi();
const uiStore = useUiStore();
const viewStore = useViewStore();
const { locale, t } = useI18n();
const isVi = computed(() => String(locale.value || '').startsWith('vi'));

const groupRowBg = 'var(--nc-gantt-group-bg, #FAFBFD)';
const groupDividerColor = 'var(--nc-gantt-divider, #DFE2E8)';

const inlineHostReady = ref(false);
const taskSearch = ref('');
const collapsedGroups = ref<Set<string>>(new Set());
const leftPaneRef = ref<HTMLElement | null>(null);
const rightPaneRef = ref<HTMLElement | null>(null);
const leftPaneWidth = ref(280);
let syncingScroll = false;

function syncScroll(src: 'left' | 'right') {
  if (syncingScroll) return;
  const from = src === 'left' ? leftPaneRef.value : rightPaneRef.value;
  const to = src === 'left' ? rightPaneRef.value : leftPaneRef.value;
  if (!from || !to) return;
  syncingScroll = true;
  to.scrollTop = from.scrollTop;
  requestAnimationFrame(() => {
    syncingScroll = false;
  });
}

function startSplitterDrag(ev: MouseEvent) {
  const startX = ev.clientX;
  const startW = leftPaneWidth.value;
  const onMove = (e: MouseEvent) => {
    leftPaneWidth.value = Math.max(200, Math.min(460, startW + (e.clientX - startX)));
  };
  const onUp = () => {
    window.removeEventListener('mousemove', onMove);
    window.removeEventListener('mouseup', onUp);
  };
  window.addEventListener('mousemove', onMove);
  window.addEventListener('mouseup', onUp);
}

// Gantt Pro Settings (all persisted to view.meta_json)
const settingsOpen = ref(false);
const scale = ref<GanttScale>('month');
const rowHeightMode = ref<'short' | 'medium'>('short');
const workdaysOnly = ref(false);
const useMilestones = ref(true);
const highlightCriticalPath = ref(false);
const selectedStartFieldId = ref<string>('');
const selectedEndFieldId = ref<string>('');
const selectedLabelFieldId = ref<string>('');
const selectedMilestoneFieldId = ref<string | undefined>(undefined);

const depConfig = ref<DateDependencyConfigDto | null>(null);
const dependencies = ref<TaskDependencyDto[]>([]);
const depPopoverOpen = ref(false);
const savingDep = ref(false);
const lastCascadedIds = ref<Set<string>>(new Set());

const dateFields = computed(() =>
  props.fields.filter((f) => f.uidt === UITypes.Date || f.uidt === UITypes.DateTime),
);
const checkboxFields = computed(() => props.fields.filter((f) => f.uidt === UITypes.Checkbox));
const primaryField = computed(() => props.fields.find((f) => f.is_display_value) || props.fields[0]);

const rowHeightPx = computed(() => (rowHeightMode.value === 'medium' ? 46 : 34));
const barHeightPx = computed(() => (rowHeightMode.value === 'medium' ? 28 : 22));

let hydratingGanttMeta = false;
let saveGanttTimer: ReturnType<typeof setTimeout> | null = null;

watch(
  () => props.viewMeta,
  (m) => {
    hydratingGanttMeta = true;
    if (m && typeof m === 'object') {
      if (m.ganttScale && ['day', 'week', 'month', 'quarter', 'year'].includes(m.ganttScale)) {
        scale.value = m.ganttScale;
      }
      if (m.ganttRowHeight === 'short' || m.ganttRowHeight === 'medium') {
        rowHeightMode.value = m.ganttRowHeight;
      }
      if (typeof m.ganttWorkdaysOnly === 'boolean') workdaysOnly.value = m.ganttWorkdaysOnly;
      if (typeof m.ganttUseMilestones === 'boolean') useMilestones.value = m.ganttUseMilestones;
      if (typeof m.ganttHighlightCriticalPath === 'boolean') {
        highlightCriticalPath.value = m.ganttHighlightCriticalPath;
      }
      if (typeof m.ganttStartFieldId === 'string') selectedStartFieldId.value = m.ganttStartFieldId;
      if (typeof m.ganttEndFieldId === 'string') selectedEndFieldId.value = m.ganttEndFieldId;
      if (typeof m.ganttLabelFieldId === 'string') selectedLabelFieldId.value = m.ganttLabelFieldId;
      if (typeof m.ganttMilestoneFieldId === 'string') selectedMilestoneFieldId.value = m.ganttMilestoneFieldId;
      if (typeof m.ganttLeftPaneWidth === 'number' && m.ganttLeftPaneWidth >= 200 && m.ganttLeftPaneWidth <= 460) {
        leftPaneWidth.value = m.ganttLeftPaneWidth;
      }
    }
    nextTick(() => {
      hydratingGanttMeta = false;
    });
  },
  { immediate: true },
);

watch(
  () => props.fields,
  () => {
    if (!selectedStartFieldId.value) {
      selectedStartFieldId.value = depConfig.value?.start_date_field_id || dateFields.value[0]?.id || '';
    }
    if (!selectedEndFieldId.value) {
      selectedEndFieldId.value =
        depConfig.value?.end_date_field_id || dateFields.value[1]?.id || dateFields.value[0]?.id || '';
    }
    if (!selectedLabelFieldId.value && primaryField.value) {
      selectedLabelFieldId.value = primaryField.value.id;
    }
    if (selectedMilestoneFieldId.value === undefined) {
      selectedMilestoneFieldId.value =
        depConfig.value?.milestone_field_id ||
        checkboxFields.value.find((f) => /cột mốc|milestone/i.test(f.title))?.id ||
        checkboxFields.value[0]?.id ||
        undefined;
    }
  },
  { immediate: true },
);

watch(
  [
    scale,
    rowHeightMode,
    workdaysOnly,
    useMilestones,
    highlightCriticalPath,
    selectedStartFieldId,
    selectedEndFieldId,
    selectedLabelFieldId,
    selectedMilestoneFieldId,
    leftPaneWidth,
  ],
  () => {
    if (hydratingGanttMeta) return;
    if (saveGanttTimer) clearTimeout(saveGanttTimer);
    saveGanttTimer = setTimeout(() => {
      emit('saveMeta', {
        ganttScale: scale.value,
        ganttRowHeight: rowHeightMode.value,
        ganttWorkdaysOnly: workdaysOnly.value,
        ganttUseMilestones: useMilestones.value,
        ganttHighlightCriticalPath: highlightCriticalPath.value,
        ganttStartFieldId: selectedStartFieldId.value,
        ganttEndFieldId: selectedEndFieldId.value,
        ganttLabelFieldId: selectedLabelFieldId.value,
        ganttMilestoneFieldId: selectedMilestoneFieldId.value || '',
        ganttLeftPaneWidth: leftPaneWidth.value,
      });
    }, 180);
  },
);

const newDep = reactive<{
  predecessor: string;
  successor: string;
  type: DependencyLinkType;
  lag: number;
}>({
  predecessor: '',
  successor: '',
  type: 'FS',
  lag: 0,
});

const startDateFieldTitle = computed(() => {
  const f =
    props.fields.find((x) => x.id === selectedStartFieldId.value) ||
    props.fields.find((x) => x.id === depConfig.value?.start_date_field_id);
  return f?.title || dateFields.value[0]?.title || t('pass2.startDateFallback');
});

const endDateFieldTitle = computed(() => {
  const f =
    props.fields.find((x) => x.id === selectedEndFieldId.value) ||
    props.fields.find((x) => x.id === depConfig.value?.end_date_field_id);
  return f?.title || dateFields.value[1]?.title || startDateFieldTitle.value;
});

const labelFieldTitle = computed(() => {
  const f = props.fields.find((x) => x.id === selectedLabelFieldId.value);
  return f?.title || primaryField.value?.title || 'Title';
});

const milestoneFieldTitle = computed(() => {
  const f =
    props.fields.find((x) => x.id === selectedMilestoneFieldId.value) ||
    props.fields.find((x) => x.id === depConfig.value?.milestone_field_id);
  return f?.title || checkboxFields.value.find((c) => /cột mốc|milestone/i.test(c.title))?.title || checkboxFields.value[0]?.title || null;
});

const colWidthPx = computed(() => {
  if (scale.value === 'day') return 44;
  if (scale.value === 'week') return 30;
  if (scale.value === 'month') return 24;
  if (scale.value === 'quarter') return 12;
  return 6;
});

interface GanttTask {
  record: RecordDto;
  start: Date;
  end: Date;
  isMilestone: boolean;
}

type GanttRenderRow =
  | {
      type: 'group';
      rowKey: string;
      groupKey: string;
      label: string;
      count: number;
      pillStyle: Record<string, string>;
      start: Date | null;
      end: Date | null;
      collapsed: boolean;
      top: number;
      height: number;
    }
  | {
      type: 'task';
      rowKey: string;
      task: GanttTask;
      top: number;
      height: number;
    };

const ganttTasks = computed<GanttTask[]>(() => {
  const q = taskSearch.value.trim().toLowerCase();
  const out: GanttTask[] = [];
  for (const r of props.records) {
    const s = parseIsoDate(r[startDateFieldTitle.value]);
    const e = parseIsoDate(r[endDateFieldTitle.value]) || s;
    if (!s || !e) continue;
    if (q && !displayLabel(r).toLowerCase().includes(q)) continue;
    const normS = s <= e ? s : e;
    const normE = e >= s ? e : s;
    const explicitMilestone = milestoneFieldTitle.value ? Boolean(r[milestoneFieldTitle.value]) : false;
    out.push({
      record: r,
      start: normS,
      end: normE,
      isMilestone: explicitMilestone || normS.getTime() === normE.getTime(),
    });
  }
  return out;
});

// Active Group By from ViewToolbarControls (viewStore.groups[0])
const activeGroupConfig = computed(() => viewStore.groups?.[0] || null);
const activeGroupField = computed(() =>
  activeGroupConfig.value
    ? props.fields.find((f) => f.id === activeGroupConfig.value!.field_id) || null
    : null,
);

function toggleGroupCollapse(key: string) {
  const next = new Set(collapsedGroups.value);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  collapsedGroups.value = next;
}

const ganttRows = computed<GanttRenderRow[]>(() => {
  const rows: GanttRenderRow[] = [];
  let cursorY = 0;

  if (!activeGroupField.value) {
    for (const task of ganttTasks.value) {
      rows.push({
        type: 'task',
        rowKey: `t-${task.record.id}`,
        task,
        top: cursorY,
        height: rowHeightPx.value,
      });
      cursorY += rowHeightPx.value;
    }
    return rows;
  }

  const gf = activeGroupField.value;
  const dirMul = activeGroupConfig.value?.direction === 'desc' ? -1 : 1;
  const optMap = new Map<string, { bg: string; color: string; order: number }>();
  if (Array.isArray(gf.options_json?.options)) {
    gf.options_json.options.forEach((opt: any, idx: number) => {
      if (opt?.title) {
        optMap.set(String(opt.title), {
          bg: opt.color || '#e5e7eb',
          color: '#1d1f25',
          order: idx,
        });
      }
    });
  }

  const bucketMap = new Map<string, GanttTask[]>();
  for (const task of ganttTasks.value) {
    const raw = task.record[gf.title];
    const keys =
      gf.uidt === UITypes.MultiSelect
        ? extractResourceList(raw)
        : [raw === null || raw === undefined || raw === '' ? '' : String(raw)];
    const primaryKey = keys[0] || '';
    if (!bucketMap.has(primaryKey)) bucketMap.set(primaryKey, []);
    bucketMap.get(primaryKey)!.push(task);
  }

  const sortedEntries = Array.from(bucketMap.entries()).sort(([a], [b]) => {
    const aEmpty = !a || a === 'Unassigned';
    const bEmpty = !b || b === 'Unassigned';
    if (aEmpty !== bEmpty) return aEmpty ? 1 : -1;
    const oa = optMap.get(a)?.order;
    const ob = optMap.get(b)?.order;
    if (oa !== undefined && ob !== undefined) return (oa - ob) * dirMul;
    if (oa !== undefined) return -1;
    if (ob !== undefined) return 1;
    return a.localeCompare(b) * dirMul;
  });

  for (const [key, tasks] of sortedEntries) {
    const oc = optMap.get(key);
    let minS: Date | null = null;
    let maxE: Date | null = null;
    for (const tk of tasks) {
      if (!minS || tk.start < minS) minS = tk.start;
      if (!maxE || tk.end > maxE) maxE = tk.end;
    }
    const collapsed = collapsedGroups.value.has(key);
    rows.push({
      type: 'group',
      rowKey: `g-${key || '__empty__'}`,
      groupKey: key || '__empty__',
      label: !key || key === 'Unassigned' ? t('timelinePro.unassigned') : key,
      count: tasks.length,
      pillStyle: oc
        ? { backgroundColor: oc.bg, color: oc.color }
        : { backgroundColor: 'var(--nc-bg-muted)', color: 'var(--nc-text-primary)' },
      start: minS,
      end: maxE,
      collapsed,
      top: cursorY,
      height: GROUP_ROW_H,
    });
    cursorY += GROUP_ROW_H;

    if (!collapsed) {
      for (const task of tasks) {
        rows.push({
          type: 'task',
          rowKey: `t-${key}-${task.record.id}`,
          task,
          top: cursorY,
          height: rowHeightPx.value,
        });
        cursorY += rowHeightPx.value;
      }
    }
  }

  return rows;
});

const totalCanvasHeightPx = computed(() => {
  const last = ganttRows.value[ganttRows.value.length - 1];
  return last ? last.top + last.height + 24 : 360;
});

const criticalPath = computed(() =>
  computeCriticalPath({
    tasks: ganttTasks.value.map((t) => ({ id: String(t.record.id), start: t.start, end: t.end })),
    dependencies: dependencies.value,
  }),
);

const windowRange = computed(() => {
  const today = parseIsoDate(new Date().toISOString())!;
  let minD = addDaysUtc(today, -5);
  let maxD = addDaysUtc(today, 30);
  for (const t of ganttTasks.value) {
    if (t.start < minD) minD = addDaysUtc(t.start, -4);
    if (t.end > maxD) maxD = addDaysUtc(t.end, 16);
  }
  return { start: minD, end: maxD };
});

const VI_WD = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const EN_WD = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

const allDays = computed(() => {
  const todayIso = formatIsoDate(parseIsoDate(new Date().toISOString())!);
  return enumerateDatesUtc(windowRange.value.start, windowRange.value.end).map((d) => {
    const iso = formatIsoDate(d);
    const wd = d.getUTCDay();
    return {
      date: d,
      iso,
      isToday: iso === todayIso,
      isWeekend: wd === 0 || wd === 6,
      wdShort: isVi.value ? VI_WD[wd] : EN_WD[wd],
      dayLabel: String(d.getUTCDate()),
      monthKey: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`,
      monthLabel: isVi.value
        ? `Thg ${d.getUTCMonth() + 1} ${d.getUTCFullYear()}`
        : d.toLocaleString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' }),
    };
  });
});

const visibleDays = computed(() =>
  workdaysOnly.value ? allDays.value.filter((d) => !d.isWeekend) : allDays.value,
);

const dayIndexByIso = computed(() => {
  const m = new Map<string, number>();
  visibleDays.value.forEach((d, idx) => m.set(d.iso, idx));
  return m;
});

function dateToColIndex(d: Date): number {
  const iso = formatIsoDate(d);
  const direct = dayIndexByIso.value.get(iso);
  if (direct !== undefined) return direct;
  for (let i = 0; i < visibleDays.value.length; i++) {
    if (visibleDays.value[i].date.getTime() >= d.getTime()) return i;
  }
  return Math.max(0, visibleDays.value.length - 1);
}

const monthGroups = computed(() => {
  const groups: Array<{ key: string; label: string; colCount: number }> = [];
  for (const d of visibleDays.value) {
    const last = groups[groups.length - 1];
    if (last && last.key === d.monthKey) last.colCount++;
    else groups.push({ key: d.monthKey, label: d.monthLabel, colCount: 1 });
  }
  return groups;
});

const weekGroups = computed(() => {
  const groups: Array<{ key: string; label: string; colCount: number; containsToday: boolean }> = [];
  for (const d of visibleDays.value) {
    const weekOfMonth = Math.floor((d.date.getUTCDate() - 1) / 7) + 1;
    const key = `${d.monthKey}-W${weekOfMonth}`;
    const last = groups[groups.length - 1];
    if (last && last.key === key) {
      last.colCount++;
      if (d.isToday) last.containsToday = true;
    } else {
      groups.push({ key, label: `W${weekOfMonth}`, colCount: 1, containsToday: d.isToday });
    }
  }
  return groups;
});

const totalWidthPx = computed(() => Math.max(820, visibleDays.value.length * colWidthPx.value));

const ganttTodayOffsetPx = computed(() => {
  const idx = visibleDays.value.findIndex((d) => d.isToday);
  return idx >= 0 ? idx * colWidthPx.value + colWidthPx.value / 2 : -1;
});

function scrollToToday() {
  if (rightPaneRef.value && ganttTodayOffsetPx.value > 0) {
    rightPaneRef.value.scrollTo({ left: Math.max(0, ganttTodayOffsetPx.value - 200), behavior: 'smooth' });
  }
}

function scrollToData(instant = false) {
  if (!rightPaneRef.value || ganttTasks.value.length === 0) return;
  let earliest = ganttTasks.value[0].start;
  for (const t of ganttTasks.value) {
    if (t.start < earliest) earliest = t.start;
  }
  const idx = dateToColIndex(earliest);
  rightPaneRef.value.scrollTo({
    left: Math.max(0, idx * colWidthPx.value - 60),
    behavior: instant ? 'auto' : 'smooth',
  });
}

function emitAddRecord(isMilestone: boolean) {
  const todayIso = formatIsoDate(parseIsoDate(new Date().toISOString())!);
  const defaults: Record<string, any> = {};
  if (startDateFieldTitle.value) defaults[startDateFieldTitle.value] = todayIso;
  if (endDateFieldTitle.value) defaults[endDateFieldTitle.value] = todayIso;
  if (isMilestone && milestoneFieldTitle.value) {
    defaults[milestoneFieldTitle.value] = true;
  }
  emit('createRecord', defaults);
}

watch(scale, () => {
  nextTick(() => scrollToData(true));
});

onMounted(() => {
  nextTick(() => {
    inlineHostReady.value = Boolean(document.getElementById('nc-view-inline-controls-host'));
  });
  setTimeout(() => {
    inlineHostReady.value = Boolean(document.getElementById('nc-view-inline-controls-host'));
    scrollToData(true);
  }, 150);
  if (import.meta.client) {
    window.addEventListener('nc-date-deps-updated', onDepsUpdatedEvent);
  }
});

onBeforeUnmount(() => {
  if (import.meta.client) {
    window.removeEventListener('nc-date-deps-updated', onDepsUpdatedEvent);
  }
});

function onDepsUpdatedEvent(ev: Event) {
  const detail = (ev as CustomEvent)?.detail;
  if (!detail?.tableId || detail.tableId === props.tableId) {
    loadGanttMeta();
  }
}

const dragState = reactive<{
  active: boolean;
  moved: boolean;
  rowId: string | number | null;
  mode: 'move' | 'resize-left' | 'resize-right';
  startX: number;
  origStart: Date | null;
  origEnd: Date | null;
  deltaDays: number;
}>({
  active: false,
  moved: false,
  rowId: null,
  mode: 'move',
  startX: 0,
  origStart: null,
  origEnd: null,
  deltaDays: 0,
});

function rangeCoords(s: Date, e: Date) {
  const startIdx = dateToColIndex(s);
  const endIdx = Math.max(startIdx, dateToColIndex(e));
  const left = startIdx * colWidthPx.value + 2;
  const width = Math.max(20, (endIdx - startIdx + 1) * colWidthPx.value - 4);
  return { left, width, right: left + width };
}

function barCoords(task: GanttTask) {
  let s = task.start;
  let e = task.end;
  if (dragState.active && String(dragState.rowId) === String(task.record.id) && dragState.deltaDays !== 0) {
    if (dragState.mode === 'move') {
      s = addDaysUtc(s, dragState.deltaDays);
      e = addDaysUtc(e, dragState.deltaDays);
    } else if (dragState.mode === 'resize-left') {
      const nextS = addDaysUtc(s, dragState.deltaDays);
      if (nextS <= e) s = nextS;
    } else if (dragState.mode === 'resize-right') {
      const nextE = addDaysUtc(e, dragState.deltaDays);
      if (nextE >= s) e = nextE;
    }
  }
  return rangeCoords(s, e);
}

function rowStripeColor(rec: RecordDto): string | null {
  return props.rowColors?.[String(rec.id)] || null;
}

// Airtable-Style Light Bordered Gantt Bar Palette (crisp white/pastel + 1.5px border)
function barColorsFor(task: GanttTask) {
  const id = String(task.record.id);
  if (highlightCriticalPath.value) {
    if (criticalPath.value.nodeIds.has(id)) {
      return {
        bg: 'var(--nc-gantt-crit-bg, #FFFDF5)',
        border: '#FCB400',
      };
    }
    return {
      bg: 'var(--nc-gantt-bar-bg, #FFFFFF)',
      border: 'var(--nc-gantt-bar-muted-border, #D1D5DB)',
    };
  }
  const custom = rowStripeColor(task.record);
  if (custom) {
    return {
      bg: `${custom}20`,
      border: custom,
    };
  }
  return {
    bg: 'var(--nc-gantt-bar-bg, #FFFFFF)',
    border: 'var(--nc-gantt-bar-border, #CBD2D9)',
  };
}

// Smooth rounded-corner orthogonal SVG path helper
function buildRoundedConnectorPath(x1: number, y1: number, x2: number, y2: number): string {
  const r = 5;
  const dy = y2 - y1;
  const sy = dy >= 0 ? 1 : -1;
  const absDy = Math.abs(dy);

  if (absDy < 2) {
    return `M ${x1} ${y1} L ${x2} ${y2}`;
  }

  if (x2 >= x1 + 16) {
    const midX = Math.round((x1 + x2) / 2);
    const rr = Math.min(r, absDy / 2, (midX - x1) / 2, (x2 - midX) / 2);
    return [
      `M ${x1} ${y1}`,
      `L ${midX - rr} ${y1}`,
      `Q ${midX} ${y1} ${midX} ${y1 + sy * rr}`,
      `L ${midX} ${y2 - sy * rr}`,
      `Q ${midX} ${y2} ${midX + rr} ${y2}`,
      `L ${x2} ${y2}`,
    ].join(' ');
  }

  const outX = x1 + 12;
  const inX = x2 - 12;
  const midY = Math.round((y1 + y2) / 2);
  const rr = Math.min(r, Math.abs(midY - y1) / 2, 6);
  return [
    `M ${x1} ${y1}`,
    `L ${outX - rr} ${y1}`,
    `Q ${outX} ${y1} ${outX} ${y1 + sy * rr}`,
    `L ${outX} ${midY - sy * rr}`,
    `Q ${outX} ${midY} ${outX - rr} ${midY}`,
    `L ${inX + rr} ${midY}`,
    `Q ${inX} ${midY} ${inX} ${midY + sy * rr}`,
    `L ${inX} ${y2 - sy * rr}`,
    `Q ${inX} ${y2} ${inX + rr} ${y2}`,
    `L ${x2} ${y2}`,
  ].join(' ');
}

const svgEdges = computed(() => {
  const rowMap = new Map<string, { task: GanttTask; centerY: number }>();
  for (const r of ganttRows.value) {
    if (r.type === 'task') {
      rowMap.set(String(r.task.record.id), {
        task: r.task,
        centerY: r.top + r.height / 2,
      });
    }
  }

  const out: Array<{ id: string; path: string; stroke: string; strokeWidth: number; markerEnd: string }> = [];
  for (const dep of dependencies.value) {
    const pred = rowMap.get(String(dep.predecessor_row_id));
    const succ = rowMap.get(String(dep.successor_row_id));
    if (!pred || !succ) continue;

    const pBox = barCoords(pred.task);
    const sBox = barCoords(succ.task);
    const x1 = dep.type === 'SS' || dep.type === 'SF' ? pBox.left : pBox.right;
    const y1 = pred.centerY;
    const x2 = dep.type === 'FF' || dep.type === 'SF' ? sBox.right : sBox.left;
    const y2 = succ.centerY;

    const path = buildRoundedConnectorPath(x1, y1, x2, y2);
    const isCrit = highlightCriticalPath.value && criticalPath.value.edgeIds.has(dep.id);
    const stroke = highlightCriticalPath.value ? (isCrit ? '#fcb400' : '#d1d5db') : '#9ca3af';
    const strokeWidth = isCrit ? 1.8 : 1.25;
    const markerEnd = highlightCriticalPath.value
      ? isCrit
        ? 'url(#gantt-arrow-critical)'
        : 'url(#gantt-arrow-muted)'
      : 'url(#gantt-arrow-default)';

    out.push({ id: dep.id, path, stroke, strokeWidth, markerEnd });
  }
  return out;
});

function displayTitle(rec: RecordDto) {
  return String(rec[primaryField.value?.title || 'Title'] || `#${rec.id}`);
}

function displayLabel(rec: RecordDto) {
  const val = rec[labelFieldTitle.value];
  if (val === null || val === undefined || val === '') return displayTitle(rec);
  return String(val);
}

function taskTitleById(id: string | number) {
  const found = ganttTasks.value.find((t) => String(t.record.id) === String(id));
  return found ? displayTitle(found.record) : `#${id}`;
}

function taskDurationDays(task: GanttTask) {
  return Math.max(1, diffDaysUtc(task.start, task.end) + 1);
}

function formatDisplayDate(d: Date) {
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = d.getUTCFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

// Hover tooltip state
const hoveredTask = ref<GanttTask | null>(null);
const hoverPos = reactive({ x: 0, y: 0 });
function onBarHover(ev: MouseEvent, task: GanttTask) {
  hoveredTask.value = task;
  hoverPos.x = ev.clientX;
  hoverPos.y = ev.clientY;
}
function onBarHoverMove(ev: MouseEvent) {
  hoverPos.x = ev.clientX;
  hoverPos.y = ev.clientY;
}

// Right-click Context Menu
const ctxMenu = reactive<{ open: boolean; x: number; y: number; items: ContextMenuItem[] }>({
  open: false,
  x: 0,
  y: 0,
  items: [],
});

function openTaskContextMenu(ev: MouseEvent, task: GanttTask) {
  hoveredTask.value = null;
  ctxMenu.x = ev.clientX;
  ctxMenu.y = ev.clientY;
  ctxMenu.items = [
    {
      key: 'expand',
      label: t('contextMenu.expandRecord'),
      icon: Expand,
      onClick: () => emit('expandRecord', task.record),
    },
    { key: 'div', divider: true },
    {
      key: 'delete',
      label: t('contextMenu.deleteRecord'),
      icon: Trash2,
      danger: true,
      onClick: () => emit('deleteRecord', task.record.id),
    },
  ];
  ctxMenu.open = true;
}

function startDrag(ev: PointerEvent, task: GanttTask, mode: 'move' | 'resize-left' | 'resize-right') {
  if (ev.button !== 0) return;
  hoveredTask.value = null;
  dragState.active = true;
  dragState.moved = false;
  dragState.rowId = task.record.id;
  dragState.mode = mode;
  dragState.startX = ev.clientX;
  dragState.origStart = task.start;
  dragState.origEnd = task.end;
  dragState.deltaDays = 0;

  const onMove = (e: PointerEvent) => {
    const days = Math.round((e.clientX - dragState.startX) / colWidthPx.value);
    if (days !== 0) dragState.moved = true;
    dragState.deltaDays = days;
  };

  const onUp = async () => {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    const delta = dragState.deltaDays;
    const oS = dragState.origStart;
    const oE = dragState.origEnd;
    dragState.active = false;
    dragState.deltaDays = 0;

    if (!oS || !oE || delta === 0) return;

    let s = oS;
    let e = oE;
    if (mode === 'move') {
      s = addDaysUtc(s, delta);
      e = addDaysUtc(e, delta);
    } else if (mode === 'resize-left') {
      const nextS = addDaysUtc(s, delta);
      if (nextS <= e) s = nextS;
    } else if (mode === 'resize-right') {
      const nextE = addDaysUtc(e, delta);
      if (nextE >= s) e = nextE;
    }

    try {
      const res = await api.request<GanttRescheduleResponse>(
        `/api/v1/tables/${props.tableId}/gantt/reschedule`,
        {
          method: 'POST',
          body: {
            rowId: task.record.id,
            startDate: formatIsoDate(s),
            endDate: formatIsoDate(e),
            startDateField: startDateFieldTitle.value,
            endDateField: endDateFieldTitle.value,
            skipWeekends: Boolean(depConfig.value?.skip_weekends),
          },
        },
      );
      lastCascadedIds.value = new Set((res.shifts || []).map((sh) => String(sh.rowId)));
      if (res.cascadedCount > 0) {
        message.success(t('dateDeps.cascadedToast', { count: res.cascadedCount }));
      }
      emit('cascaded');
    } catch (err: any) {
      message.error(err?.data?.message || err?.message || t('pass2.rescheduleFailed'));
    }
  };

  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
}

function onBarClick(rec: RecordDto) {
  if (dragState.moved) {
    dragState.moved = false;
    return;
  }
  emit('expandRecord', rec);
}

async function loadGanttMeta() {
  if (!props.tableId) return;
  try {
    const [cfg, deps] = await Promise.all([
      api.request<DateDependencyConfigDto>(`/api/v1/tables/${props.tableId}/date-dependencies`),
      api.request<TaskDependencyDto[]>(`/api/v1/tables/${props.tableId}/task-dependencies`),
    ]);
    depConfig.value = cfg;
    dependencies.value = deps || [];
  } catch {
    // ignore
  }
}

async function createDep() {
  if (!newDep.predecessor || !newDep.successor) return;
  savingDep.value = true;
  try {
    await api.request(`/api/v1/tables/${props.tableId}/task-dependencies`, {
      method: 'POST',
      body: {
        predecessor_row_id: newDep.predecessor,
        successor_row_id: newDep.successor,
        type: newDep.type,
        lag_days: Number(newDep.lag || 0),
      },
    });
    depPopoverOpen.value = false;
    await loadGanttMeta();
    message.success(t('dateDeps.linkCreated'));
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || t('pass2.linkDepFailed'));
  } finally {
    savingDep.value = false;
  }
}

async function removeDep(id: string) {
  try {
    await api.request(`/api/v1/task-dependencies/${id}`, { method: 'DELETE' });
    await loadGanttMeta();
    message.info(t('dateDeps.linkDeleted'));
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || t('pass2.unlinkDepFailed'));
  }
}

watch(() => props.tableId, loadGanttMeta, { immediate: true });
</script>
