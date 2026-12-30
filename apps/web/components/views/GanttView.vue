<template>
  <div class="h-full flex flex-col overflow-hidden select-none" :style="{ backgroundColor: 'var(--nc-bg-canvas)' }">
    <!-- Gantt Pro Toolbar -->
    <div
      class="shrink-0 h-11 px-3 border-b flex items-center justify-between gap-2 text-xs"
      :style="{ backgroundColor: 'var(--nc-bg-elevated)', borderColor: 'var(--nc-border-subtle)' }"
    >
      <div class="flex items-center gap-2 flex-wrap">
        <!-- Gantt Settings Drawer Toggle -->
        <button
          type="button"
          class="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md border text-[12px] font-medium transition-colors cursor-pointer"
          :style="
            settingsOpen
              ? { backgroundColor: '#e8f1fd', borderColor: '#166ee1', color: '#166ee1' }
              : { backgroundColor: 'var(--nc-bg-elevated)', borderColor: 'var(--nc-border-default)', color: 'var(--nc-text-primary)' }
          "
          data-testid="gantt-settings-btn"
          @click="settingsOpen = !settingsOpen"
        >
          <SlidersHorizontal class="w-3.5 h-3.5" />
          <span>{{ $t('ganttPro.settingsBtn') }}</span>
        </button>

        <!-- Highlight Critical Path Quick Toggle -->
        <button
          type="button"
          class="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md border text-[12px] font-medium transition-colors cursor-pointer"
          :style="
            highlightCriticalPath
              ? { backgroundColor: '#fef3c7', borderColor: '#fcb400', color: '#92400e' }
              : { backgroundColor: 'var(--nc-bg-elevated)', borderColor: 'var(--nc-border-default)', color: 'var(--nc-text-primary)' }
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
                    class="text-red-500 hover:underline shrink-0"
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
            class="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md border text-[12px] font-medium cursor-pointer"
            :style="{
              backgroundColor: 'var(--nc-bg-elevated)',
              borderColor: 'var(--nc-border-default)',
              color: 'var(--nc-text-primary)',
            }"
            data-testid="gantt-link-btn"
          >
            <Link2 class="w-3.5 h-3.5" />
            <span>{{ $t('ganttPro.dependencies') }} ({{ dependencies.length }})</span>
          </button>
        </a-popover>

        <!-- Date Dependencies Config Shortcut -->
        <button
          type="button"
          class="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md border text-[12px] font-medium cursor-pointer"
          :style="{
            backgroundColor: 'var(--nc-bg-elevated)',
            borderColor: 'var(--nc-border-default)',
            color: 'var(--nc-text-secondary)',
          }"
          @click="uiStore.openTableTools('date-dependencies')"
        >
          <Settings2 class="w-3.5 h-3.5" />
          <span>{{ $t('dateDeps.title') }}</span>
        </button>
      </div>

      <!-- Right Controls: Today, Fit, Timescale -->
      <div class="flex items-center gap-2">
        <a-button size="small" @click="scrollToToday">{{ $t('ganttPro.today') }}</a-button>
        <a-button size="small" @click="scrollToData()">{{ $t('ganttPro.fit') }}</a-button>
        <a-select
          v-model:value="scale"
          size="small"
          style="width: 112px"
          data-testid="gantt-timescale-select"
        >
          <a-select-option value="day">{{ $t('ganttPro.scaleDay') }}</a-select-option>
          <a-select-option value="week">{{ $t('ganttPro.scaleWeek') }}</a-select-option>
          <a-select-option value="month">{{ $t('ganttPro.scaleMonth') }}</a-select-option>
          <a-select-option value="quarter">{{ $t('ganttPro.scaleQuarter') }}</a-select-option>
          <a-select-option value="year">{{ $t('ganttPro.scaleYear') }}</a-select-option>
        </a-select>
      </div>
    </div>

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
        <!-- Sticky Left Header (56px matching right 2-tier header) -->
        <div
          class="sticky top-0 z-20 h-[56px] px-3 border-b flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide shrink-0"
          :style="{
            backgroundColor: 'var(--nc-bg-muted)',
            borderColor: 'var(--nc-border-subtle)',
            color: 'var(--nc-text-secondary)',
          }"
        >
          <span>{{ $t('ganttPro.taskColumn') }} ({{ ganttTasks.length }})</span>
          <span>{{ $t('ganttPro.durationShort') }}</span>
        </div>

        <div
          v-if="ganttTasks.length === 0"
          class="p-6 text-center text-xs"
          :style="{ color: 'var(--nc-text-muted)' }"
        >
          {{ $t('ganttPro.emptyHint') }}
        </div>

        <div
          v-for="task in ganttTasks"
          :key="`l-${task.record.id}`"
          class="px-3 border-b flex items-center justify-between gap-2 text-[12px] cursor-pointer hover:bg-black/5 shrink-0 transition-colors"
          :style="{
            height: `${rowHeightPx}px`,
            borderColor: 'var(--nc-border-subtle)',
            borderLeft: rowStripeColor(task.record) ? `3px solid ${rowStripeColor(task.record)}` : '3px solid transparent',
          }"
          :data-testid="`gantt-row-${task.record.id}`"
          @click="$emit('expandRecord', task.record)"
          @contextmenu.prevent="openTaskContextMenu($event, task)"
        >
          <div class="flex items-center gap-1.5 min-w-0">
            <span
              v-if="useMilestones && task.isMilestone"
              class="inline-block w-2.5 h-2.5 rotate-45 shrink-0"
              :style="{ backgroundColor: barColorsFor(task).bg }"
              :title="$t('ganttPro.milestone')"
            />
            <span class="truncate font-medium" :style="{ color: 'var(--nc-text-primary)' }">
              {{ displayLabel(task.record) }}
            </span>
          </div>
          <span class="text-[11px] shrink-0" :style="{ color: 'var(--nc-text-muted)' }">
            {{ taskDurationDays(task) }}{{ isVi ? 'n' : 'd' }}
          </span>
        </div>
      </div>

      <!-- Draggable Vertical Splitter -->
      <div
        class="w-[4px] shrink-0 cursor-col-resize hover:bg-blue-400/50 transition-colors z-30"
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
              backgroundColor: 'var(--nc-bg-muted)',
              borderColor: 'var(--nc-border-subtle)',
            }"
          >
            <!-- Top Tier: Month / Year Groups (26px) -->
            <div class="flex h-[26px] border-b" :style="{ borderColor: 'var(--nc-border-subtle)' }">
              <div
                v-for="mg in monthGroups"
                :key="mg.key"
                class="shrink-0 h-full border-r flex items-center px-2.5 text-[11px] font-semibold truncate"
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
                  class="shrink-0 h-full border-r flex items-center justify-center text-[10px] font-medium"
                  :style="{
                    width: `${wg.colCount * colWidthPx}px`,
                    borderColor: 'var(--nc-border-subtle)',
                    backgroundColor: wg.containsToday ? 'rgba(22, 110, 225, 0.12)' : 'transparent',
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
                      ? 'rgba(22, 110, 225, 0.14)'
                      : d.isWeekend
                        ? 'rgba(148, 163, 184, 0.12)'
                        : 'transparent',
                    color: d.isToday ? '#166ee1' : 'var(--nc-text-secondary)',
                    fontWeight: d.isToday ? 700 : 500,
                  }"
                >
                  <span>{{ d.dayLabel }}</span>
                </div>
              </template>
            </div>
          </div>

          <!-- Timeline Rows Canvas -->
          <div class="relative" :style="{ minHeight: `${Math.max(320, ganttTasks.length * rowHeightPx)}px` }">
            <!-- Vertical Gridlines + Weekend Shading -->
            <div class="absolute inset-0 flex pointer-events-none">
              <div
                v-for="d in visibleDays"
                :key="`bg-${d.iso}`"
                class="shrink-0 h-full border-r"
                :style="{
                  width: `${colWidthPx}px`,
                  borderColor: 'rgba(148, 163, 184, 0.14)',
                  backgroundColor: d.isWeekend ? 'rgba(148, 163, 184, 0.08)' : 'transparent',
                }"
              />
            </div>

            <!-- Today Vertical Line -->
            <div
              v-if="ganttTodayOffsetPx >= 0"
              class="absolute top-0 bottom-0 w-[2px] pointer-events-none z-10"
              :style="{ left: `${ganttTodayOffsetPx}px`, backgroundColor: '#166ee1' }"
            />

            <!-- SVG Dependency Arrows Overlay -->
            <svg
              class="absolute inset-0 pointer-events-none z-10"
              :width="totalWidthPx"
              :height="Math.max(320, ganttTasks.length * rowHeightPx)"
            >
              <defs>
                <marker id="gantt-arrow-default" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#64748b" />
                </marker>
                <marker id="gantt-arrow-critical" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#fcb400" />
                </marker>
                <marker id="gantt-arrow-muted" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#c4c7ce" />
                </marker>
              </defs>
              <g v-for="edge in svgEdges" :key="edge.id">
                <path
                  :d="edge.path"
                  fill="none"
                  :stroke="edge.stroke"
                  :stroke-width="edge.strokeWidth"
                  :marker-end="edge.markerEnd"
                />
              </g>
            </svg>

            <!-- Horizontal Task Rows & Bars / Milestones -->
            <div
              v-for="task in ganttTasks"
              :key="`r-${task.record.id}`"
              class="relative border-b"
              :style="{ height: `${rowHeightPx}px`, borderColor: 'rgba(148, 163, 184, 0.14)' }"
            >
              <!-- Milestone Diamond Marker -->
              <template v-if="useMilestones && task.isMilestone">
                <div
                  class="nc-gantt-milestone absolute top-1/2 -translate-y-1/2 flex items-center cursor-pointer z-20 group"
                  :style="{ left: `${barCoords(task).left}px` }"
                  :data-testid="`gantt-milestone-${task.record.id}`"
                  @pointerdown.stop="startDrag($event, task, 'move')"
                  @click.stop="onBarClick(task.record)"
                  @contextmenu.prevent.stop="openTaskContextMenu($event, task)"
                  @mouseenter="onBarHover($event, task)"
                  @mousemove="onBarHoverMove($event)"
                  @mouseleave="hoveredTask = null"
                >
                  <div
                    class="w-[18px] h-[18px] rotate-45 rounded-[2px] border shadow-sm transition-transform group-hover:scale-110"
                    :style="{
                      backgroundColor: barColorsFor(task).bg,
                      borderColor: barColorsFor(task).border,
                    }"
                  />
                  <span
                    class="ml-2.5 text-[12px] font-medium whitespace-nowrap"
                    :style="{ color: 'var(--nc-text-primary)' }"
                  >
                    {{ displayLabel(task.record) }}
                  </span>
                </div>
              </template>

              <!-- Standard Gantt Task Bar -->
              <template v-else>
                <div
                  class="nc-gantt-bar absolute top-1/2 -translate-y-1/2 rounded-[5px] px-2 flex items-center text-[12px] font-medium cursor-grab active:cursor-grabbing z-20 group transition-shadow"
                  :style="{
                    left: `${barCoords(task).left}px`,
                    width: `${barCoords(task).width}px`,
                    height: `${barHeightPx}px`,
                    backgroundColor: barColorsFor(task).bg,
                    border: `1px solid ${barColorsFor(task).border}`,
                    color: barColorsFor(task).text,
                    boxShadow: lastCascadedIds.has(String(task.record.id))
                      ? '0 0 0 2px rgba(252, 180, 0, 0.7)'
                      : '0 1px 2px rgba(0, 0, 0, 0.08)',
                  }"
                  :data-testid="`gantt-bar-${task.record.id}`"
                  :data-critical="highlightCriticalPath && criticalPath.nodeIds.has(String(task.record.id)) ? 'true' : 'false'"
                  @pointerdown.stop="startDrag($event, task, 'move')"
                  @click.stop="onBarClick(task.record)"
                  @contextmenu.prevent.stop="openTaskContextMenu($event, task)"
                  @mouseenter="onBarHover($event, task)"
                  @mousemove="onBarHoverMove($event)"
                  @mouseleave="hoveredTask = null"
                >
                  <!-- Left Resize Handle (visible on hover) -->
                  <div
                    class="absolute left-0 top-0 bottom-0 w-2.5 cursor-ew-resize rounded-l-[5px] opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity"
                    style="background: rgba(0, 0, 0, 0.16)"
                    @pointerdown.stop="startDrag($event, task, 'resize-left')"
                  >
                    <span class="w-[2px] h-3 rounded-full bg-white/80" />
                  </div>

                  <span class="truncate pointer-events-none px-0.5">
                    {{ displayLabel(task.record) }}
                  </span>

                  <!-- Right Resize Handle (visible on hover) -->
                  <div
                    class="absolute right-0 top-0 bottom-0 w-2.5 cursor-ew-resize rounded-r-[5px] opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity"
                    style="background: rgba(0, 0, 0, 0.16)"
                    @pointerdown.stop="startDrag($event, task, 'resize-right')"
                  >
                    <span class="w-[2px] h-3 rounded-full bg-white/80" />
                  </div>
                </div>
              </template>
            </div>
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
            class="w-6 h-6 rounded flex items-center justify-center hover:bg-black/5 cursor-pointer"
            :style="{ color: 'var(--nc-text-secondary)' }"
            @click="settingsOpen = false"
          >
            <X class="w-4 h-4" />
          </button>
        </div>

        <div class="p-4 space-y-4 text-[12px]">
          <!-- Start Date Field -->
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

          <!-- End Date Field -->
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

          <!-- Row Height (Short / Medium) -->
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

          <!-- Label Field -->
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

          <!-- Date Visibility (All days / Workdays only) -->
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
            <!-- Use Milestones Toggle -->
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

            <!-- Milestone Checkbox Field (when Use Milestones ON) -->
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

            <!-- Highlight Critical Path Toggle -->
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

            <!-- Dependency Field Info -->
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
                class="text-[11px] font-medium hover:underline shrink-0 cursor-pointer"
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

      <!-- Right-Click Context Menu for Bars & Rows -->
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
  Expand,
  Flame,
  Link2,
  Settings2,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-vue-next';
import type { ContextMenuItem } from '~/components/shell/ContextMenu.vue';

type GanttScale = 'day' | 'week' | 'month' | 'quarter' | 'year';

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
  deleteRecord: [rowId: string | number];
  saveMeta: [metaPatch: Record<string, any>];
}>();

const api = useApi();
const uiStore = useUiStore();
const { locale, t } = useI18n();
const isVi = computed(() => String(locale.value || '').startsWith('vi'));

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

const rowHeightPx = computed(() => (rowHeightMode.value === 'medium' ? 48 : 36));
const barHeightPx = computed(() => (rowHeightMode.value === 'medium' ? 30 : 24));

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
        depConfig.value?.milestone_field_id || checkboxFields.value[0]?.id || undefined;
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
  return f?.title || dateFields.value[0]?.title || 'Start Date';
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
  return f?.title || checkboxFields.value[0]?.title || null;
});

const colWidthPx = computed(() => {
  if (scale.value === 'day') return 44;
  if (scale.value === 'week') return 30;
  if (scale.value === 'month') return 22;
  if (scale.value === 'quarter') return 12;
  return 6;
});

interface GanttTask {
  record: RecordDto;
  start: Date;
  end: Date;
  isMilestone: boolean;
}

const ganttTasks = computed<GanttTask[]>(() => {
  const out: GanttTask[] = [];
  for (const r of props.records) {
    const s = parseIsoDate(r[startDateFieldTitle.value]);
    const e = parseIsoDate(r[endDateFieldTitle.value]) || s;
    if (!s || !e) continue;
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
    if (t.end > maxD) maxD = addDaysUtc(t.end, 12);
  }
  return { start: minD, end: maxD };
});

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
  // When workdaysOnly hides weekends, snap to nearest visible day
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

const totalWidthPx = computed(() => Math.max(700, visibleDays.value.length * colWidthPx.value));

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

watch(scale, () => {
  nextTick(() => scrollToData(true));
});

onMounted(() => {
  setTimeout(() => scrollToData(true), 150);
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
  const startIdx = dateToColIndex(s);
  const endIdx = Math.max(startIdx, dateToColIndex(e));
  const left = startIdx * colWidthPx.value + 2;
  const width = Math.max(22, (endIdx - startIdx + 1) * colWidthPx.value - 4);
  return { left, width, right: left + width };
}

function rowStripeColor(rec: RecordDto): string | null {
  return props.rowColors?.[String(rec.id)] || null;
}

function barColorsFor(task: GanttTask) {
  const id = String(task.record.id);
  if (highlightCriticalPath.value) {
    if (criticalPath.value.nodeIds.has(id)) {
      return { bg: '#fcb400', border: '#d99b00', text: '#1d1f25' };
    }
    return { bg: '#aaaaaa', border: '#8f8f8f', text: '#ffffff' };
  }
  const custom = rowStripeColor(task.record);
  if (custom) {
    return { bg: custom, border: custom, text: '#ffffff' };
  }
  return { bg: '#166ee1', border: '#125bb8', text: '#ffffff' };
}

const svgEdges = computed(() => {
  const indexMap = new Map<string, { task: GanttTask; rowIdx: number }>();
  ganttTasks.value.forEach((task, rowIdx) => {
    indexMap.set(String(task.record.id), { task, rowIdx });
  });

  const out: Array<{ id: string; path: string; stroke: string; strokeWidth: number; markerEnd: string }> = [];
  for (const dep of dependencies.value) {
    const pred = indexMap.get(String(dep.predecessor_row_id));
    const succ = indexMap.get(String(dep.successor_row_id));
    if (!pred || !succ) continue;

    const pBox = barCoords(pred.task);
    const sBox = barCoords(succ.task);
    const x1 = dep.type === 'SS' || dep.type === 'SF' ? pBox.left : pBox.right;
    const y1 = pred.rowIdx * rowHeightPx.value + rowHeightPx.value / 2;
    const x2 = dep.type === 'FF' || dep.type === 'SF' ? sBox.right : sBox.left;
    const y2 = succ.rowIdx * rowHeightPx.value + rowHeightPx.value / 2;

    const midX = x2 >= x1 + 16 ? (x1 + x2) / 2 : x1 + 14;
    const path =
      x2 >= x1 + 16
        ? `M ${x1} ${y1} L ${midX} ${y1} L ${midX} ${y2} L ${x2} ${y2}`
        : `M ${x1} ${y1} L ${x1 + 14} ${y1} L ${x1 + 14} ${(y1 + y2) / 2} L ${x2 - 14} ${(y1 + y2) / 2} L ${x2 - 14} ${y2} L ${x2} ${y2}`;

    const isCrit = highlightCriticalPath.value && criticalPath.value.edgeIds.has(dep.id);
    const stroke = highlightCriticalPath.value ? (isCrit ? '#fcb400' : '#c4c7ce') : '#64748b';
    const strokeWidth = isCrit ? 2.4 : 1.5;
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
      message.error(err?.data?.message || err?.message || 'Reschedule failed');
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
    message.error(err?.data?.message || err?.message || 'Failed to link dependency');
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
    message.error(err?.data?.message || err?.message || 'Failed to remove dependency');
  }
}

watch(() => props.tableId, loadGanttMeta, { immediate: true });
</script>
