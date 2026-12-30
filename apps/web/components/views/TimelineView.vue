<template>
  <div class="h-full flex flex-col overflow-hidden select-none" :style="{ backgroundColor: 'var(--nc-bg-canvas)' }">
    <!-- Timeline Pro Toolbar -->
    <div
      class="shrink-0 h-11 px-3 border-b flex items-center justify-between gap-2 text-xs"
      :style="{ backgroundColor: 'var(--nc-bg-elevated)', borderColor: 'var(--nc-border-subtle)' }"
    >
      <div class="flex items-center gap-1.5 flex-wrap">
        <!-- 1. Date Settings Popover -->
        <a-popover trigger="click" placement="bottomLeft">
          <template #content>
            <div class="w-72 space-y-3 text-xs p-0.5" data-testid="timeline-date-settings-popover">
              <div class="font-semibold text-[13px]">{{ $t('timelinePro.dateSettings') }}</div>
              <div>
                <label class="block text-[11px] font-medium mb-1">{{ $t('dateDeps.startDateField') }}</label>
                <a-select v-model:value="cfg.startDateFieldId" size="small" class="w-full">
                  <a-select-option v-for="f in dateFields" :key="f.id" :value="f.id">
                    {{ f.title }}
                  </a-select-option>
                </a-select>
              </div>
              <div>
                <label class="block text-[11px] font-medium mb-1">{{ $t('dateDeps.endDateField') }}</label>
                <a-select v-model:value="cfg.endDateFieldId" size="small" class="w-full">
                  <a-select-option v-for="f in dateFields" :key="f.id" :value="f.id">
                    {{ f.title }}
                  </a-select-option>
                </a-select>
              </div>
              <div>
                <label class="block text-[11px] font-medium mb-1">{{ $t('ganttPro.dateVisibility') }}</label>
                <div class="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    class="h-7 rounded border text-[11px] font-medium cursor-pointer"
                    :style="
                      !cfg.workdaysOnly
                        ? { backgroundColor: '#e8f1fd', borderColor: '#166ee1', color: '#166ee1' }
                        : { backgroundColor: 'var(--nc-bg-muted)', borderColor: 'var(--nc-border-subtle)', color: 'var(--nc-text-primary)' }
                    "
                    @click="cfg.workdaysOnly = false"
                  >
                    {{ $t('ganttPro.allDays') }}
                  </button>
                  <button
                    type="button"
                    class="h-7 rounded border text-[11px] font-medium cursor-pointer"
                    :style="
                      cfg.workdaysOnly
                        ? { backgroundColor: '#e8f1fd', borderColor: '#166ee1', color: '#166ee1' }
                        : { backgroundColor: 'var(--nc-bg-muted)', borderColor: 'var(--nc-border-subtle)', color: 'var(--nc-text-primary)' }
                    "
                    @click="cfg.workdaysOnly = true"
                  >
                    {{ $t('ganttPro.workdaysOnly') }}
                  </button>
                </div>
              </div>
              <div>
                <label class="block text-[11px] font-medium mb-1">{{ $t('timelinePro.initialPosition') }}</label>
                <a-select v-model:value="cfg.initialPosition" size="small" class="w-full">
                  <a-select-option value="today">{{ $t('timelinePro.closestToToday') }}</a-select-option>
                  <a-select-option value="earliest">{{ $t('timelinePro.earliestRecord') }}</a-select-option>
                </a-select>
              </div>
            </div>
          </template>
          <button
            type="button"
            class="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md border text-[12px] font-medium cursor-pointer hover:bg-black/5"
            :style="{
              backgroundColor: 'var(--nc-bg-elevated)',
              borderColor: 'var(--nc-border-default)',
              color: 'var(--nc-text-primary)',
            }"
            data-testid="timeline-date-settings-btn"
          >
            <Calendar class="w-3.5 h-3.5" />
            <span>{{ $t('timelinePro.dateSettings') }}</span>
          </button>
        </a-popover>

        <!-- 2. Group By (Swimlanes) Popover -->
        <a-popover trigger="click" placement="bottomLeft">
          <template #content>
            <div class="w-60 space-y-2 text-xs p-0.5">
              <div class="font-semibold text-[13px]">{{ $t('timelinePro.groupBySwimlanes') }}</div>
              <a-select v-model:value="cfg.groupFieldId" size="small" class="w-full" allow-clear :placeholder="$t('timelinePro.noGrouping')">
                <a-select-option value="">{{ $t('timelinePro.noGrouping') }}</a-select-option>
                <a-select-option v-for="f in groupableFields" :key="f.id" :value="f.id">
                  {{ f.title }}
                </a-select-option>
              </a-select>
            </div>
          </template>
          <button
            type="button"
            class="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md border text-[12px] font-medium cursor-pointer hover:bg-black/5"
            :style="
              cfg.groupFieldId
                ? { backgroundColor: '#eef2ff', borderColor: '#6366f1', color: '#4338ca' }
                : { backgroundColor: 'var(--nc-bg-elevated)', borderColor: 'var(--nc-border-default)', color: 'var(--nc-text-primary)' }
            "
            data-testid="timeline-group-btn"
          >
            <Layers class="w-3.5 h-3.5" />
            <span>
              {{ cfg.groupFieldId ? `${$t('timelinePro.groupedBy')}: ${groupFieldTitle}` : $t('timelinePro.groupBy') }}
            </span>
          </button>
        </a-popover>

        <!-- 3. Customize Labels Popover (with per-field B / I / U toggles) -->
        <a-popover trigger="click" placement="bottomLeft">
          <template #content>
            <div class="w-80 space-y-2.5 text-xs p-0.5" data-testid="timeline-customize-labels-popover">
              <div class="font-semibold text-[13px]">{{ $t('timelinePro.customizeLabels') }}</div>
              <div class="text-[11px] opacity-70">{{ $t('timelinePro.customizeLabelsHint') }}</div>
              <div class="space-y-1.5 max-h-[260px] overflow-y-auto pr-1">
                <div
                  v-for="f in fields"
                  :key="f.id"
                  class="flex items-center justify-between gap-2 px-2 py-1.5 rounded border"
                  :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-muted)' }"
                >
                  <div class="flex items-center gap-2 min-w-0">
                    <a-switch
                      :checked="isLabelFieldEnabled(f.id)"
                      size="small"
                      @change="(checked: any) => toggleLabelField(f.id, Boolean(checked))"
                    />
                    <span class="truncate font-medium">{{ f.title }}</span>
                  </div>
                  <div v-if="isLabelFieldEnabled(f.id)" class="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      class="w-6 h-6 rounded text-[11px] font-bold border cursor-pointer"
                      :style="
                        labelStyleFor(f.id).bold
                          ? { backgroundColor: '#166ee1', color: '#ffffff', borderColor: '#166ee1' }
                          : { backgroundColor: 'var(--nc-bg-elevated)', color: 'var(--nc-text-secondary)', borderColor: 'var(--nc-border-subtle)' }
                      "
                      :data-testid="`tl-label-bold-${f.id}`"
                      @click="toggleLabelStyle(f.id, 'bold')"
                    >
                      B
                    </button>
                    <button
                      type="button"
                      class="w-6 h-6 rounded text-[11px] italic border cursor-pointer"
                      :style="
                        labelStyleFor(f.id).italic
                          ? { backgroundColor: '#166ee1', color: '#ffffff', borderColor: '#166ee1' }
                          : { backgroundColor: 'var(--nc-bg-elevated)', color: 'var(--nc-text-secondary)', borderColor: 'var(--nc-border-subtle)' }
                      "
                      :data-testid="`tl-label-italic-${f.id}`"
                      @click="toggleLabelStyle(f.id, 'italic')"
                    >
                      I
                    </button>
                    <button
                      type="button"
                      class="w-6 h-6 rounded text-[11px] underline border cursor-pointer"
                      :style="
                        labelStyleFor(f.id).underline
                          ? { backgroundColor: '#166ee1', color: '#ffffff', borderColor: '#166ee1' }
                          : { backgroundColor: 'var(--nc-bg-elevated)', color: 'var(--nc-text-secondary)', borderColor: 'var(--nc-border-subtle)' }
                      "
                      :data-testid="`tl-label-underline-${f.id}`"
                      @click="toggleLabelStyle(f.id, 'underline')"
                    >
                      U
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </template>
          <button
            type="button"
            class="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md border text-[12px] font-medium cursor-pointer hover:bg-black/5"
            :style="{
              backgroundColor: 'var(--nc-bg-elevated)',
              borderColor: 'var(--nc-border-default)',
              color: 'var(--nc-text-primary)',
            }"
            data-testid="timeline-customize-labels-btn"
          >
            <Tag class="w-3.5 h-3.5" />
            <span>{{ $t('timelinePro.customizeLabels') }}</span>
          </button>
        </a-popover>

        <!-- 4. Appearance Popover -->
        <a-popover trigger="click" placement="bottomLeft">
          <template #content>
            <div class="w-72 space-y-3 text-xs p-0.5" data-testid="timeline-appearance-popover">
              <div class="font-semibold text-[13px]">{{ $t('timelinePro.appearance') }}</div>
              <div>
                <label class="block text-[11px] font-medium mb-1">{{ $t('timelinePro.recordHeight') }}</label>
                <div class="grid grid-cols-3 gap-1">
                  <button
                    v-for="mode in (['short', 'medium', 'tall'] as const)"
                    :key="mode"
                    type="button"
                    class="h-7 rounded border text-[11px] font-medium cursor-pointer"
                    :style="
                      cfg.recordHeight === mode
                        ? { backgroundColor: '#e8f1fd', borderColor: '#166ee1', color: '#166ee1' }
                        : { backgroundColor: 'var(--nc-bg-muted)', borderColor: 'var(--nc-border-subtle)', color: 'var(--nc-text-primary)' }
                    "
                    @click="cfg.recordHeight = mode"
                  >
                    {{ $t(`timelinePro.height_${mode}`) }}
                  </button>
                </div>
              </div>
              <div class="flex items-center justify-between">
                <span>{{ $t('timelinePro.stackLabels') }}</span>
                <a-switch v-model:checked="cfg.stackLabels" size="small" />
              </div>
              <div class="flex items-center justify-between">
                <span>{{ $t('timelinePro.wrapLabels') }}</span>
                <a-switch v-model:checked="cfg.wrapLabels" size="small" />
              </div>
              <div class="flex items-center justify-between pt-2 border-t" :style="{ borderColor: 'var(--nc-border-subtle)' }">
                <span>{{ $t('ganttPro.highlightCriticalPath') }}</span>
                <a-switch v-model:checked="cfg.highlightCriticalPath" size="small" />
              </div>
            </div>
          </template>
          <button
            type="button"
            class="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md border text-[12px] font-medium cursor-pointer hover:bg-black/5"
            :style="{
              backgroundColor: 'var(--nc-bg-elevated)',
              borderColor: 'var(--nc-border-default)',
              color: 'var(--nc-text-primary)',
            }"
            data-testid="timeline-appearance-btn"
          >
            <SlidersHorizontal class="w-3.5 h-3.5" />
            <span>{{ $t('timelinePro.appearance') }}</span>
          </button>
        </a-popover>

        <!-- 5. Summarize Popover -->
        <a-popover trigger="click" placement="bottomLeft">
          <template #content>
            <div class="w-72 space-y-3 text-xs p-0.5" data-testid="timeline-summarize-popover">
              <div class="flex items-center justify-between">
                <span class="font-semibold text-[13px]">{{ $t('timelinePro.summarize') }}</span>
                <a-switch
                  v-model:checked="cfg.summaryEnabled"
                  size="small"
                  data-testid="timeline-summary-switch"
                />
              </div>
              <div v-if="cfg.summaryEnabled" class="space-y-2.5">
                <div>
                  <label class="block text-[11px] font-medium mb-1">{{ $t('timelinePro.summaryFunction') }}</label>
                  <a-select v-model:value="cfg.summaryFn" size="small" class="w-full" data-testid="timeline-summary-fn-select">
                    <a-select-option value="count">{{ $t('timelinePro.fnCount') }}</a-select-option>
                    <a-select-option value="sum">{{ $t('timelinePro.fnSum') }}</a-select-option>
                    <a-select-option value="avg">{{ $t('timelinePro.fnAvg') }}</a-select-option>
                  </a-select>
                </div>
                <div v-if="cfg.summaryFn !== 'count'">
                  <label class="block text-[11px] font-medium mb-1">{{ $t('timelinePro.summaryField') }}</label>
                  <a-select
                    v-model:value="cfg.summaryFieldId"
                    size="small"
                    class="w-full"
                    data-testid="timeline-summary-field-select"
                  >
                    <a-select-option v-for="f in numericFields" :key="f.id" :value="f.id">
                      {{ f.title }}
                    </a-select-option>
                  </a-select>
                </div>
              </div>
            </div>
          </template>
          <button
            type="button"
            class="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md border text-[12px] font-medium cursor-pointer hover:bg-black/5"
            :style="
              cfg.summaryEnabled
                ? { backgroundColor: '#ecfdf5', borderColor: '#10b981', color: '#047857' }
                : { backgroundColor: 'var(--nc-bg-elevated)', borderColor: 'var(--nc-border-default)', color: 'var(--nc-text-primary)' }
            "
            data-testid="timeline-summarize-btn"
          >
            <Sigma class="w-3.5 h-3.5" />
            <span>{{ $t('timelinePro.summarize') }}</span>
          </button>
        </a-popover>
      </div>

      <!-- Right Controls: Today, Timescale, See tasks drawer -->
      <div class="flex items-center gap-2">
        <a-button size="small" @click="scrollToToday">{{ $t('ganttPro.today') }}</a-button>
        <a-select
          v-model:value="scale"
          size="small"
          style="width: 112px"
          data-testid="timeline-timescale-select"
        >
          <a-select-option value="day">{{ $t('ganttPro.scaleDay') }}</a-select-option>
          <a-select-option value="week">{{ $t('ganttPro.scaleWeek') }}</a-select-option>
          <a-select-option value="2weeks">{{ $t('timelinePro.scale2Weeks') }}</a-select-option>
          <a-select-option value="month">{{ $t('ganttPro.scaleMonth') }}</a-select-option>
          <a-select-option value="quarter">{{ $t('ganttPro.scaleQuarter') }}</a-select-option>
          <a-select-option value="year">{{ $t('ganttPro.scaleYear') }}</a-select-option>
        </a-select>
        <button
          type="button"
          class="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md border text-[12px] font-medium cursor-pointer transition-colors"
          :style="
            seeTasksOpen
              ? { backgroundColor: '#e8f1fd', borderColor: '#166ee1', color: '#166ee1' }
              : { backgroundColor: 'var(--nc-bg-elevated)', borderColor: 'var(--nc-border-default)', color: 'var(--nc-text-primary)' }
          "
          data-testid="timeline-see-tasks-btn"
          @click="seeTasksOpen = !seeTasksOpen"
        >
          <PanelRight class="w-3.5 h-3.5" />
          <span>{{ $t('timelinePro.seeTasks') }}</span>
          <span
            v-if="unscheduledRecords.length > 0"
            class="px-1.5 py-0.2 rounded-full text-[10px] font-semibold"
            style="background: rgba(22, 110, 225, 0.14); color: #166ee1"
          >
            {{ unscheduledRecords.length }}
          </span>
        </button>
      </div>
    </div>

    <!-- Main Body: Scrollable Timeline + Optional Right See Tasks Drawer -->
    <div class="flex-1 min-h-0 flex overflow-hidden relative">
      <div class="flex-1 min-w-0 flex flex-col overflow-hidden">
        <!-- Main Scrollable Swimlanes Area -->
        <div ref="scrollArea" class="flex-1 overflow-auto relative">
          <div class="min-w-full" :style="{ width: `${220 + totalWidthPx}px` }">
            <!-- Sticky 2-Tier Date Header (56px) -->
            <div
              class="sticky top-0 z-20 flex h-[56px] border-b"
              :style="{ backgroundColor: 'var(--nc-bg-muted)', borderColor: 'var(--nc-border-subtle)' }"
            >
              <div
                class="sticky left-0 z-30 w-[220px] shrink-0 px-3 border-r flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide"
                :style="{
                  backgroundColor: 'var(--nc-bg-muted)',
                  borderColor: 'var(--nc-border-subtle)',
                  color: 'var(--nc-text-secondary)',
                }"
              >
                <span class="truncate">{{ groupFieldTitle || $t('timelinePro.allTasks') }}</span>
                <span>{{ parsedItems.length }}</span>
              </div>

              <div class="flex flex-col" :style="{ width: `${totalWidthPx}px` }">
                <!-- Top Tier: Months -->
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
                <!-- Bottom Tier: Days / Weeks -->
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
                      class="shrink-0 h-full border-r flex items-center justify-center text-[10px]"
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
                      {{ d.dayLabel }}
                    </div>
                  </template>
                </div>
              </div>
            </div>

            <!-- Swimlanes Body -->
            <div class="relative">
              <!-- Today Line -->
              <div
                v-if="todayOffsetPx >= 0"
                class="absolute top-0 bottom-0 w-[2px] pointer-events-none z-10"
                :style="{ left: `${220 + todayOffsetPx}px`, backgroundColor: '#166ee1' }"
              />

              <!-- Empty State -->
              <div
                v-if="swimlanes.length === 0"
                class="p-10 text-center text-sm"
                :style="{ color: 'var(--nc-text-muted)' }"
              >
                {{ $t('timelinePro.emptyHint') }}
              </div>

              <!-- Swimlane Rows -->
              <div
                v-for="lane in swimlanes"
                :key="lane.key"
                class="flex border-b"
                :style="{ borderColor: 'var(--nc-border-subtle)' }"
                :data-testid="`timeline-swimlane-${lane.key}`"
              >
                <!-- Sticky Left Swimlane Header -->
                <div
                  class="sticky left-0 z-10 w-[220px] shrink-0 px-3 py-2.5 border-r flex flex-col justify-between gap-2"
                  :style="{
                    backgroundColor: 'var(--nc-bg-elevated)',
                    borderColor: 'var(--nc-border-subtle)',
                  }"
                >
                  <div class="space-y-1.5">
                    <button
                      type="button"
                      class="w-full flex items-center gap-1.5 text-left cursor-pointer group"
                      @click="toggleLaneCollapse(lane.key)"
                    >
                      <ChevronRight
                        v-if="collapsedLanes.has(lane.key)"
                        class="w-3.5 h-3.5 shrink-0 opacity-70"
                      />
                      <ChevronDown v-else class="w-3.5 h-3.5 shrink-0 opacity-70" />
                      <span
                        class="text-[12px] font-semibold truncate px-1.5 py-0.5 rounded"
                        :style="lane.pillStyle"
                      >
                        {{ lane.label }}
                      </span>
                      <span class="text-[11px] ml-auto shrink-0" :style="{ color: 'var(--nc-text-muted)' }">
                        {{ lane.items.length }}
                      </span>
                    </button>

                    <!-- Per-swimlane summary total when Summarize is ON -->
                    <div
                      v-if="cfg.summaryEnabled"
                      class="text-[11px] pl-5 font-medium"
                      :style="{ color: '#047857' }"
                    >
                      {{ summaryLabelPrefix }}: {{ formatSummaryNumber(laneSummaryValue(lane.items)) }}
                    </div>
                  </div>

                  <!-- Inline + Add Record inside Swimlane -->
                  <button
                    v-if="!collapsedLanes.has(lane.key)"
                    type="button"
                    class="inline-flex items-center gap-1 text-[11px] font-medium px-1.5 py-1 rounded hover:bg-black/5 w-fit cursor-pointer"
                    :style="{ color: 'var(--nc-text-secondary)' }"
                    @click="$emit('createRecord')"
                  >
                    <Plus class="w-3 h-3" />
                    <span>{{ $t('timelinePro.addRecord') }}</span>
                  </button>
                </div>

                <!-- Swimlane Timeline Canvas -->
                <div
                  class="relative transition-all"
                  :style="{
                    width: `${totalWidthPx}px`,
                    height: `${collapsedLanes.has(lane.key) ? 44 : laneHeightPx(lane.items)}px`,
                  }"
                >
                  <!-- Background Vertical Gridlines -->
                  <div class="absolute inset-0 flex pointer-events-none">
                    <div
                      v-for="d in visibleDays"
                      :key="`bg-${lane.key}-${d.iso}`"
                      class="shrink-0 h-full border-r"
                      :style="{
                        width: `${colWidthPx}px`,
                        borderColor: 'rgba(148, 163, 184, 0.12)',
                        backgroundColor: d.isWeekend ? 'rgba(148, 163, 184, 0.07)' : 'transparent',
                      }"
                    />
                  </div>

                  <!-- Collapsed Lane Summary Pill -->
                  <div
                    v-if="collapsedLanes.has(lane.key)"
                    class="h-full flex items-center px-3 text-[11px]"
                    :style="{ color: 'var(--nc-text-muted)' }"
                  >
                    {{ lane.items.length }} {{ $t('timelinePro.recordsHidden') }}
                  </div>

                  <!-- Expanded Lane Cards & Milestones -->
                  <template v-else>
                    <template v-for="(item, idx) in lane.items" :key="`${lane.key}-${item.record.id}`">
                      <!-- Milestone Diamond -->
                      <div
                        v-if="item.isMilestone"
                        class="absolute flex items-center cursor-pointer z-20 group"
                        :style="{
                          left: `${barMetrics(item).left}px`,
                          top: `${10 + idx * cardRowPitchPx + (cardHeightPx - 18) / 2}px`,
                        }"
                        @pointerdown.stop="startDrag($event, item, 'move')"
                        @click.stop="onBarClick(item.record)"
                        @contextmenu.prevent.stop="openCardContextMenu($event, item)"
                        @mouseenter="onCardHover($event, item)"
                        @mousemove="onCardHoverMove($event)"
                        @mouseleave="hoveredItem = null"
                      >
                        <div
                          class="w-[18px] h-[18px] rotate-45 rounded-[2px] border shadow-sm"
                          :style="{
                            backgroundColor: cardColorsFor(item, idx).accent,
                            borderColor: cardColorsFor(item, idx).accent,
                          }"
                        />
                        <span
                          class="ml-2.5 text-[12px] font-medium whitespace-nowrap"
                          :style="{ color: 'var(--nc-text-primary)' }"
                        >
                          {{ displayTitle(item.record) }}
                        </span>
                      </div>

                      <!-- Standard Timeline Card -->
                      <div
                        v-else
                        class="nc-timeline-bar absolute rounded-[6px] px-2 flex cursor-grab active:cursor-grabbing z-20 group transition-shadow"
                        :class="cfg.stackLabels ? 'flex-col justify-center py-1' : 'items-center gap-1.5'"
                        :style="cardStyle(item, idx)"
                        :data-testid="`timeline-card-${item.record.id}`"
                        @pointerdown.stop="startDrag($event, item, 'move')"
                        @click.stop="onBarClick(item.record)"
                        @contextmenu.prevent.stop="openCardContextMenu($event, item)"
                        @mouseenter="onCardHover($event, item)"
                        @mousemove="onCardHoverMove($event)"
                        @mouseleave="hoveredItem = null"
                      >
                        <!-- Left Resize Handle -->
                        <div
                          class="absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize rounded-l-[6px] opacity-0 group-hover:opacity-100 transition-opacity"
                          style="background: rgba(0, 0, 0, 0.18)"
                          @pointerdown.stop="startDrag($event, item, 'resize-left')"
                        />

                        <!-- Customized Card Labels (with B / I / U styling) -->
                        <template v-for="lf in activeLabelFields" :key="lf.id">
                          <span
                            v-if="formatCellLabel(item.record, lf)"
                            class="text-[12px] pointer-events-none"
                            :class="cfg.wrapLabels ? 'whitespace-normal leading-tight' : 'truncate'"
                            :style="labelTextStyle(lf.id)"
                          >
                            {{ formatCellLabel(item.record, lf) }}
                          </span>
                        </template>

                        <!-- Right Resize Handle -->
                        <div
                          class="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize rounded-r-[6px] opacity-0 group-hover:opacity-100 transition-opacity"
                          style="background: rgba(0, 0, 0, 0.18)"
                          @pointerdown.stop="startDrag($event, item, 'resize-right')"
                        />
                      </div>
                    </template>
                  </template>
                </div>
              </div>
            </div>

            <!-- Bottom Sticky Summarize Bar (matching step10/03_timeline_view/06b_summary_bars_populated.png) -->
            <div
              v-if="cfg.summaryEnabled"
              class="sticky bottom-0 z-20 flex h-[38px] border-t shadow-sm"
              :style="{
                backgroundColor: 'var(--nc-bg-muted)',
                borderColor: 'var(--nc-border-default)',
              }"
              data-testid="timeline-summary-bar"
            >
              <div
                class="sticky left-0 z-30 w-[220px] shrink-0 px-3 border-r flex items-center justify-between text-[11px] font-semibold"
                :style="{
                  backgroundColor: 'var(--nc-bg-muted)',
                  borderColor: 'var(--nc-border-subtle)',
                  color: 'var(--nc-text-primary)',
                }"
              >
                <span class="truncate">{{ summaryLabelPrefix }}</span>
                <span class="text-[#047857]">{{ formatSummaryNumber(overallSummaryValue) }}</span>
              </div>

              <div class="flex" :style="{ width: `${totalWidthPx}px` }">
                <div
                  v-for="bucket in summaryBuckets"
                  :key="bucket.key"
                  class="shrink-0 h-full border-r flex items-center justify-center px-1 text-[11px] font-semibold truncate"
                  :style="{
                    width: `${bucket.colCount * colWidthPx}px`,
                    borderColor: 'var(--nc-border-subtle)',
                    backgroundColor: bucket.value > 0 ? 'rgba(16, 185, 129, 0.10)' : 'transparent',
                    color: bucket.value > 0 ? '#047857' : 'var(--nc-text-muted)',
                  }"
                  :title="`${bucket.label}: ${formatSummaryNumber(bucket.value)}`"
                >
                  {{ bucket.value > 0 ? formatSummaryNumber(bucket.value) : '—' }}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Right-Hand See Tasks Drawer (All / Unscheduled + Search + Quick Schedule) -->
      <div
        v-if="seeTasksOpen"
        class="w-[320px] shrink-0 border-l flex flex-col overflow-hidden z-30 shadow-lg"
        :style="{
          backgroundColor: 'var(--nc-bg-elevated)',
          borderColor: 'var(--nc-border-subtle)',
        }"
        data-testid="timeline-see-tasks-drawer"
      >
        <div
          class="h-11 px-3.5 border-b flex items-center justify-between shrink-0"
          :style="{ borderColor: 'var(--nc-border-subtle)' }"
        >
          <span class="text-[13px] font-semibold" :style="{ color: 'var(--nc-text-primary)' }">
            {{ $t('timelinePro.seeTasks') }}
          </span>
          <button
            type="button"
            class="w-6 h-6 rounded flex items-center justify-center hover:bg-black/5 cursor-pointer"
            @click="seeTasksOpen = false"
          >
            <X class="w-4 h-4" />
          </button>
        </div>

        <div class="p-3 space-y-2.5 border-b shrink-0" :style="{ borderColor: 'var(--nc-border-subtle)' }">
          <a-input
            v-model:value="drawerSearch"
            size="small"
            allow-clear
            :placeholder="$t('timelinePro.searchRecords')"
          />
          <div class="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              class="h-7 rounded border text-[11px] font-medium cursor-pointer"
              :style="
                drawerTab === 'all'
                  ? { backgroundColor: '#e8f1fd', borderColor: '#166ee1', color: '#166ee1' }
                  : { backgroundColor: 'var(--nc-bg-muted)', borderColor: 'var(--nc-border-subtle)', color: 'var(--nc-text-primary)' }
              "
              @click="drawerTab = 'all'"
            >
              {{ $t('timelinePro.allTab') }} ({{ records.length }})
            </button>
            <button
              type="button"
              class="h-7 rounded border text-[11px] font-medium cursor-pointer"
              :style="
                drawerTab === 'unscheduled'
                  ? { backgroundColor: '#e8f1fd', borderColor: '#166ee1', color: '#166ee1' }
                  : { backgroundColor: 'var(--nc-bg-muted)', borderColor: 'var(--nc-border-subtle)', color: 'var(--nc-text-primary)' }
              "
              @click="drawerTab = 'unscheduled'"
            >
              {{ $t('timelinePro.unscheduledTab') }} ({{ unscheduledRecords.length }})
            </button>
          </div>
        </div>

        <div class="flex-1 overflow-y-auto p-2.5 space-y-2">
          <div
            v-if="drawerRecords.length === 0"
            class="py-8 text-center text-xs"
            :style="{ color: 'var(--nc-text-muted)' }"
          >
            {{ $t('timelinePro.noDrawerRecords') }}
          </div>
          <div
            v-for="rec in drawerRecords"
            :key="`dr-${rec.id}`"
            class="p-2.5 rounded-lg border hover:shadow-sm transition-shadow cursor-pointer space-y-1.5"
            :style="{
              borderColor: 'var(--nc-border-subtle)',
              backgroundColor: 'var(--nc-bg-canvas)',
            }"
            @click="$emit('expandRecord', rec)"
          >
            <div class="flex items-start justify-between gap-2">
              <span class="text-[12px] font-semibold leading-snug" :style="{ color: 'var(--nc-text-primary)' }">
                {{ displayTitle(rec) }}
              </span>
              <span
                v-if="rowColors?.[String(rec.id)]"
                class="w-2.5 h-2.5 rounded-full shrink-0 mt-1"
                :style="{ backgroundColor: rowColors[String(rec.id)] }"
              />
            </div>
            <div class="flex items-center justify-between text-[11px]" :style="{ color: 'var(--nc-text-muted)' }">
              <span v-if="rec[startDateFieldTitle]">
                {{ String(rec[startDateFieldTitle]).slice(0, 10) }}
                <template v-if="rec[endDateFieldTitle]"> → {{ String(rec[endDateFieldTitle]).slice(0, 10) }}</template>
              </span>
              <template v-else>
                <span>{{ $t('timelinePro.noDates') }}</span>
                <button
                  type="button"
                  class="text-[11px] font-medium hover:underline cursor-pointer"
                  style="color: #166ee1"
                  @click.stop="quickScheduleToday(rec)"
                >
                  + {{ $t('timelinePro.scheduleToday') }}
                </button>
              </template>
            </div>
          </div>
        </div>
      </div>

      <!-- Dark Hover Date-Range Tooltip -->
      <div
        v-if="hoveredItem && !dragState.active"
        class="fixed z-[1500] pointer-events-none px-2.5 py-1.5 rounded-md shadow-lg text-[11px] leading-snug"
        :style="{
          left: `${hoverPos.x + 14}px`,
          top: `${hoverPos.y + 14}px`,
          backgroundColor: '#1d1f25',
          color: '#ffffff',
        }"
        data-testid="timeline-hover-tooltip"
      >
        <div class="font-semibold">{{ displayTitle(hoveredItem.record) }}</div>
        <div class="opacity-85">
          {{ formatDisplayDate(hoveredItem.start) }} – {{ formatDisplayDate(hoveredItem.end) }} ·
          {{ Math.max(1, diffDaysUtc(hoveredItem.start, hoveredItem.end) + 1) }} {{ isVi ? 'ngày' : 'days' }}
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

    <!-- First-Time Setup Modal (Chọn trường ngày) -->
    <a-modal
      v-model:open="setupModalOpen"
      :title="$t('timelinePro.setupModalTitle')"
      :ok-text="$t('timelinePro.setupDone')"
      :cancel-text="$t('common.cancel')"
      centered
      @ok="finishSetupModal"
    >
      <div class="space-y-3 py-2 text-xs">
        <p class="m-0" :style="{ color: 'var(--nc-text-secondary)' }">
          {{ $t('timelinePro.setupModalDesc') }}
        </p>
        <div>
          <label class="block font-medium mb-1">{{ $t('dateDeps.startDateField') }}</label>
          <a-select v-model:value="cfg.startDateFieldId" class="w-full">
            <a-select-option v-for="f in dateFields" :key="f.id" :value="f.id">
              {{ f.title }}
            </a-select-option>
          </a-select>
        </div>
        <div>
          <label class="block font-medium mb-1">{{ $t('dateDeps.endDateField') }}</label>
          <a-select v-model:value="cfg.endDateFieldId" class="w-full">
            <a-select-option v-for="f in dateFields" :key="f.id" :value="f.id">
              {{ f.title }}
            </a-select-option>
          </a-select>
        </div>
        <div>
          <label class="block font-medium mb-1">{{ $t('timelinePro.groupBySwimlanes') }}</label>
          <a-select v-model:value="cfg.groupFieldId" class="w-full" allow-clear :placeholder="$t('timelinePro.noGrouping')">
            <a-select-option value="">{{ $t('timelinePro.noGrouping') }}</a-select-option>
            <a-select-option v-for="f in groupableFields" :key="f.id" :value="f.id">
              {{ f.title }}
            </a-select-option>
          </a-select>
        </div>
      </div>
    </a-modal>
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
  type FieldDto,
  type RecordDto,
  type TaskDependencyDto,
} from '@nc/shared';
import {
  Calendar,
  ChevronDown,
  ChevronRight,
  Expand,
  Layers,
  PanelRight,
  Plus,
  Sigma,
  SlidersHorizontal,
  Tag,
  Trash2,
  X,
} from 'lucide-vue-next';
import type { ContextMenuItem } from '~/components/shell/ContextMenu.vue';

type ProTimelineScale = 'day' | 'week' | '2weeks' | 'month' | 'quarter' | 'year';
interface LabelStyleCfg {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
}

const props = defineProps<{
  viewId: string;
  tableId?: string;
  fields: FieldDto[];
  records: RecordDto[];
  rowColors?: Record<string, string>;
  viewMeta?: Record<string, any> | null;
}>();

const emit = defineEmits<{
  reschedule: [rowId: string | number, startField: string, startVal: string, endField: string, endVal: string];
  expandRecord: [record: RecordDto];
  createRecord: [];
  deleteRecord: [rowId: string | number];
  saveMeta: [metaPatch: Record<string, any>];
}>();

const api = useApi();
const { locale, t } = useI18n();
const isVi = computed(() => String(locale.value || '').startsWith('vi'));

const scrollArea = ref<HTMLElement | null>(null);
const scale = ref<ProTimelineScale>('month');
const seeTasksOpen = ref(false);
const drawerTab = ref<'all' | 'unscheduled'>('all');
const drawerSearch = ref('');
const collapsedLanes = ref<Set<string>>(new Set());
const setupModalOpen = ref(false);
const dependencies = ref<TaskDependencyDto[]>([]);

const dateFields = computed(() =>
  props.fields.filter((f) => f.uidt === UITypes.Date || f.uidt === UITypes.DateTime),
);
const numericFields = computed(() =>
  props.fields.filter((f) =>
    [UITypes.Number, UITypes.Decimal, UITypes.Currency, UITypes.Percent, UITypes.Duration].includes(f.uidt),
  ),
);
const groupableFields = computed(() =>
  props.fields.filter((f) =>
    [UITypes.SingleSelect, UITypes.MultiSelect, UITypes.User, UITypes.SingleLineText].includes(f.uidt),
  ),
);
const checkboxFields = computed(() => props.fields.filter((f) => f.uidt === UITypes.Checkbox));
const primaryField = computed(() => props.fields.find((f) => f.is_display_value) || props.fields[0]);

const cfg = reactive({
  configured: false,
  startDateFieldId: '',
  endDateFieldId: '',
  groupFieldId: '',
  workdaysOnly: false,
  initialPosition: 'today' as 'today' | 'earliest',
  recordHeight: 'short' as 'short' | 'medium' | 'tall',
  stackLabels: false,
  wrapLabels: false,
  highlightCriticalPath: false,
  labelFieldIds: [] as string[],
  labelStyles: {} as Record<string, LabelStyleCfg>,
  summaryEnabled: false,
  summaryFn: 'sum' as 'count' | 'sum' | 'avg',
  summaryFieldId: '',
});

let hydrating = false;
let saveTimer: ReturnType<typeof setTimeout> | null = null;

watch(
  () => props.viewMeta,
  (meta) => {
    hydrating = true;
    const tl = meta?.timeline;
    if (tl && typeof tl === 'object') {
      if (tl.configured) cfg.configured = true;
      if (tl.startDateFieldId) cfg.startDateFieldId = tl.startDateFieldId;
      if (tl.endDateFieldId) cfg.endDateFieldId = tl.endDateFieldId;
      if (tl.groupFieldId !== undefined) cfg.groupFieldId = tl.groupFieldId || '';
      else if (tl.resourceFieldId) cfg.groupFieldId = tl.resourceFieldId;
      if (tl.scale && ['day', 'week', '2weeks', 'month', 'quarter', 'year'].includes(tl.scale)) {
        scale.value = tl.scale;
      }
      if (typeof tl.workdaysOnly === 'boolean') cfg.workdaysOnly = tl.workdaysOnly;
      if (tl.initialPosition === 'today' || tl.initialPosition === 'earliest') {
        cfg.initialPosition = tl.initialPosition;
      }
      if (tl.recordHeight === 'short' || tl.recordHeight === 'medium' || tl.recordHeight === 'tall') {
        cfg.recordHeight = tl.recordHeight;
      }
      if (typeof tl.stackLabels === 'boolean') cfg.stackLabels = tl.stackLabels;
      if (typeof tl.wrapLabels === 'boolean') cfg.wrapLabels = tl.wrapLabels;
      if (typeof tl.highlightCriticalPath === 'boolean') cfg.highlightCriticalPath = tl.highlightCriticalPath;
      if (Array.isArray(tl.labelFieldIds)) cfg.labelFieldIds = [...tl.labelFieldIds];
      if (tl.labelStyles && typeof tl.labelStyles === 'object') {
        cfg.labelStyles = JSON.parse(JSON.stringify(tl.labelStyles));
      }
      if (typeof tl.summaryEnabled === 'boolean') cfg.summaryEnabled = tl.summaryEnabled;
      if (tl.summaryFn === 'count' || tl.summaryFn === 'sum' || tl.summaryFn === 'avg') {
        cfg.summaryFn = tl.summaryFn;
      }
      if (tl.summaryFieldId) cfg.summaryFieldId = tl.summaryFieldId;
    }
    nextTick(() => {
      hydrating = false;
    });
  },
  { immediate: true, deep: true },
);

watch(
  () => props.fields,
  () => {
    if (!cfg.startDateFieldId && dateFields.value[0]) cfg.startDateFieldId = dateFields.value[0].id;
    if (!cfg.endDateFieldId) cfg.endDateFieldId = dateFields.value[1]?.id || dateFields.value[0]?.id || '';
    if (cfg.groupFieldId === '' && !props.viewMeta?.timeline?.configured) {
      const smartGroup =
        props.fields.find((f) => /hạng mục|department|phòng ban|trạng thái|status|phụ trách|assignee/i.test(f.title)) ||
        props.fields.find((f) => f.uidt === UITypes.SingleSelect);
      if (smartGroup) cfg.groupFieldId = smartGroup.id;
    }
    if (cfg.labelFieldIds.length === 0 && primaryField.value) {
      cfg.labelFieldIds = [primaryField.value.id];
    }
    if (!cfg.summaryFieldId && numericFields.value[0]) {
      cfg.summaryFieldId = numericFields.value[0].id;
    }
  },
  { immediate: true },
);

function persistTimelineMeta() {
  if (hydrating) return;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    emit('saveMeta', {
      timeline: {
        configured: true,
        startDateFieldId: cfg.startDateFieldId,
        endDateFieldId: cfg.endDateFieldId,
        groupFieldId: cfg.groupFieldId,
        resourceFieldId: cfg.groupFieldId,
        scale: scale.value,
        workdaysOnly: cfg.workdaysOnly,
        initialPosition: cfg.initialPosition,
        recordHeight: cfg.recordHeight,
        stackLabels: cfg.stackLabels,
        wrapLabels: cfg.wrapLabels,
        highlightCriticalPath: cfg.highlightCriticalPath,
        labelFieldIds: [...cfg.labelFieldIds],
        labelStyles: JSON.parse(JSON.stringify(cfg.labelStyles)),
        summaryEnabled: cfg.summaryEnabled,
        summaryFn: cfg.summaryFn,
        summaryFieldId: cfg.summaryFieldId,
      },
    });
  }, 180);
}

watch(
  [
    scale,
    () => cfg.startDateFieldId,
    () => cfg.endDateFieldId,
    () => cfg.groupFieldId,
    () => cfg.workdaysOnly,
    () => cfg.initialPosition,
    () => cfg.recordHeight,
    () => cfg.stackLabels,
    () => cfg.wrapLabels,
    () => cfg.highlightCriticalPath,
    () => cfg.labelFieldIds,
    () => cfg.labelStyles,
    () => cfg.summaryEnabled,
    () => cfg.summaryFn,
    () => cfg.summaryFieldId,
  ],
  persistTimelineMeta,
  { deep: true },
);

function finishSetupModal() {
  cfg.configured = true;
  setupModalOpen.value = false;
  persistTimelineMeta();
}

const startDateFieldTitle = computed(
  () => props.fields.find((f) => f.id === cfg.startDateFieldId)?.title || dateFields.value[0]?.title || 'Start Date',
);
const endDateFieldTitle = computed(
  () => props.fields.find((f) => f.id === cfg.endDateFieldId)?.title || dateFields.value[1]?.title || startDateFieldTitle.value,
);
const groupFieldObj = computed(() => props.fields.find((f) => f.id === cfg.groupFieldId) || null);
const groupFieldTitle = computed(() => groupFieldObj.value?.title || '');
const milestoneFieldTitle = computed(() => checkboxFields.value[0]?.title || null);
const summaryFieldObj = computed(() => props.fields.find((f) => f.id === cfg.summaryFieldId) || numericFields.value[0] || null);

const cardHeightPx = computed(() => {
  if (cfg.recordHeight === 'tall') return 56;
  if (cfg.recordHeight === 'medium') return 42;
  return 30;
});
const cardRowPitchPx = computed(() => cardHeightPx.value + 8);

const colWidthPx = computed(() => {
  if (scale.value === 'day') return 46;
  if (scale.value === 'week') return 32;
  if (scale.value === '2weeks') return 26;
  if (scale.value === 'month') return 22;
  if (scale.value === 'quarter') return 12;
  return 6;
});

interface TimelineItem {
  record: RecordDto;
  start: Date;
  end: Date;
  groups: string[];
  isMilestone: boolean;
}

const parsedItems = computed<TimelineItem[]>(() => {
  const out: TimelineItem[] = [];
  for (const r of props.records) {
    const s = parseIsoDate(r[startDateFieldTitle.value]);
    const e = parseIsoDate(r[endDateFieldTitle.value]) || s;
    if (!s || !e) continue;
    const normS = s <= e ? s : e;
    const normE = e >= s ? e : s;
    const groups = groupFieldTitle.value
      ? extractResourceList(r[groupFieldTitle.value])
      : [t('timelinePro.allTasks')];
    const explicitMilestone = milestoneFieldTitle.value ? Boolean(r[milestoneFieldTitle.value]) : false;
    out.push({
      record: r,
      start: normS,
      end: normE,
      groups,
      isMilestone: explicitMilestone || normS.getTime() === normE.getTime(),
    });
  }
  return out;
});

const unscheduledRecords = computed(() =>
  props.records.filter((r) => !parseIsoDate(r[startDateFieldTitle.value]) && !parseIsoDate(r[endDateFieldTitle.value])),
);

const drawerRecords = computed(() => {
  const base = drawerTab.value === 'unscheduled' ? unscheduledRecords.value : props.records;
  const q = drawerSearch.value.trim().toLowerCase();
  if (!q) return base;
  return base.filter((r) => displayTitle(r).toLowerCase().includes(q));
});

const criticalPath = computed(() =>
  computeCriticalPath({
    tasks: parsedItems.value.map((it) => ({ id: String(it.record.id), start: it.start, end: it.end })),
    dependencies: dependencies.value,
  }),
);

const timelineWindow = computed(() => {
  const today = parseIsoDate(new Date().toISOString())!;
  let minD = addDaysUtc(today, -7);
  let maxD = addDaysUtc(today, 30);
  for (const it of parsedItems.value) {
    if (it.start < minD) minD = addDaysUtc(it.start, -5);
    if (it.end > maxD) maxD = addDaysUtc(it.end, 12);
  }
  return { start: minD, end: maxD };
});

const allDays = computed(() => {
  const todayIso = formatIsoDate(parseIsoDate(new Date().toISOString())!);
  return enumerateDatesUtc(timelineWindow.value.start, timelineWindow.value.end).map((d) => {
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
  cfg.workdaysOnly ? allDays.value.filter((d) => !d.isWeekend) : allDays.value,
);

const dayIndexByIso = computed(() => {
  const m = new Map<string, number>();
  visibleDays.value.forEach((d, idx) => m.set(d.iso, idx));
  return m;
});

function dateToColIndex(d: Date): number {
  const direct = dayIndexByIso.value.get(formatIsoDate(d));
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

const totalWidthPx = computed(() => Math.max(700, visibleDays.value.length * colWidthPx.value));

const todayOffsetPx = computed(() => {
  const idx = visibleDays.value.findIndex((d) => d.isToday);
  return idx >= 0 ? idx * colWidthPx.value + colWidthPx.value / 2 : -1;
});

// Swimlanes
const swimlanes = computed(() => {
  const map = new Map<string, TimelineItem[]>();
  for (const item of parsedItems.value) {
    for (const g of item.groups) {
      if (!map.has(g)) map.set(g, []);
      map.get(g)!.push(item);
    }
  }
  const optColors = new Map<string, { bg: string; color: string; order: number }>();
  const gf = groupFieldObj.value;
  if (gf && Array.isArray(gf.options_json?.options)) {
    gf.options_json.options.forEach((opt: any, idx: number) => {
      if (opt?.title) {
        optColors.set(String(opt.title), {
          bg: opt.color || '#e5e7eb',
          color: '#1d1f25',
          order: idx,
        });
      }
    });
  }

  return Array.from(map.entries())
    .sort(([a], [b]) => {
      const oa = optColors.get(a)?.order ?? Number.MAX_SAFE_INTEGER;
      const ob = optColors.get(b)?.order ?? Number.MAX_SAFE_INTEGER;
      if (oa !== ob) return oa - ob;
      return a.localeCompare(b);
    })
    .map(([key, items]) => {
      const oc = optColors.get(key);
      return {
        key,
        label: key === 'Unassigned' ? t('timelinePro.unassigned') : key,
        items,
        pillStyle: oc
          ? { backgroundColor: oc.bg, color: oc.color }
          : { backgroundColor: 'var(--nc-bg-muted)', color: 'var(--nc-text-primary)' },
      };
    });
});

function toggleLaneCollapse(key: string) {
  const next = new Set(collapsedLanes.value);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  collapsedLanes.value = next;
}

function laneHeightPx(items: TimelineItem[]) {
  return Math.max(72, items.length * cardRowPitchPx.value + 20);
}

// Label customization helpers
function isLabelFieldEnabled(fieldId: string) {
  return cfg.labelFieldIds.includes(fieldId);
}

function toggleLabelField(fieldId: string, enabled: boolean) {
  if (enabled) {
    if (!cfg.labelFieldIds.includes(fieldId)) {
      cfg.labelFieldIds = [...cfg.labelFieldIds, fieldId];
    }
  } else if (cfg.labelFieldIds.length > 1) {
    cfg.labelFieldIds = cfg.labelFieldIds.filter((id) => id !== fieldId);
  }
}

function labelStyleFor(fieldId: string): LabelStyleCfg {
  return cfg.labelStyles[fieldId] || {};
}

function toggleLabelStyle(fieldId: string, prop: 'bold' | 'italic' | 'underline') {
  const prev = cfg.labelStyles[fieldId] || {};
  cfg.labelStyles = {
    ...cfg.labelStyles,
    [fieldId]: {
      ...prev,
      [prop]: !prev[prop],
    },
  };
}

const activeLabelFields = computed(() => {
  const list = cfg.labelFieldIds
    .map((id) => props.fields.find((f) => f.id === id))
    .filter((f): f is FieldDto => Boolean(f));
  return list.length > 0 ? list : primaryField.value ? [primaryField.value] : [];
});

function labelTextStyle(fieldId: string) {
  const st = labelStyleFor(fieldId);
  return {
    fontWeight: st.bold ? 700 : 500,
    fontStyle: st.italic ? 'italic' : 'normal',
    textDecoration: st.underline ? 'underline' : 'none',
  };
}

function formatCellLabel(rec: RecordDto, field: FieldDto): string {
  const v = rec[field.title];
  if (v === null || v === undefined || v === '') return '';
  if (Array.isArray(v)) return v.map((x) => (typeof x === 'object' ? x?.title || x?.name || '' : String(x))).join(', ');
  if (typeof v === 'boolean') return v ? '✓' : '';
  return String(v);
}

// Summarize computations (Count / Sum / Average per week/month column + per-swimlane)
const summaryLabelPrefix = computed(() => {
  if (cfg.summaryFn === 'count') return t('timelinePro.fnCount');
  const fnText = cfg.summaryFn === 'sum' ? t('timelinePro.fnSum') : t('timelinePro.fnAvg');
  return summaryFieldObj.value ? `${fnText} (${summaryFieldObj.value.title})` : fnText;
});

function numericValueOf(rec: RecordDto): number | null {
  if (!summaryFieldObj.value) return null;
  const raw = rec[summaryFieldObj.value.title];
  if (raw === null || raw === undefined || raw === '') return null;
  const n = Number(raw);
  return Number.isNaN(n) ? null : n;
}

function aggregateItems(items: TimelineItem[]): number {
  if (cfg.summaryFn === 'count') return items.length;
  const vals = items.map((it) => numericValueOf(it.record)).filter((v): v is number => v !== null);
  if (vals.length === 0) return 0;
  const sum = vals.reduce((a, b) => a + b, 0);
  return cfg.summaryFn === 'avg' ? sum / vals.length : sum;
}

function laneSummaryValue(items: TimelineItem[]): number {
  return aggregateItems(items);
}

const overallSummaryValue = computed(() => aggregateItems(parsedItems.value));

const summaryBuckets = computed(() => {
  // Bucket by week (for day/week/2weeks/month) or by month (for quarter/year)
  const useMonth = scale.value === 'quarter' || scale.value === 'year';
  const buckets: Array<{ key: string; label: string; start: Date; end: Date; colCount: number }> = [];

  for (const d of visibleDays.value) {
    const key = useMonth
      ? d.monthKey
      : `${d.monthKey}-W${Math.floor((d.date.getUTCDate() - 1) / 7) + 1}`;
    const label = useMonth ? d.monthLabel : `${d.monthLabel} W${Math.floor((d.date.getUTCDate() - 1) / 7) + 1}`;
    const last = buckets[buckets.length - 1];
    if (last && last.key === key) {
      last.colCount++;
      last.end = d.date;
    } else {
      buckets.push({ key, label, start: d.date, end: d.date, colCount: 1 });
    }
  }

  return buckets.map((b) => {
    const overlapping = parsedItems.value.filter(
      (it) => it.start.getTime() <= b.end.getTime() && it.end.getTime() >= b.start.getTime(),
    );
    return {
      ...b,
      value: aggregateItems(overlapping),
    };
  });
});

function formatSummaryNumber(n: number): string {
  if (!Number.isFinite(n)) return '0';
  if (Math.abs(n) >= 1_000_000) {
    return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (Math.abs(n) >= 10_000) {
    return Math.round(n).toLocaleString(isVi.value ? 'vi-VN' : 'en-US');
  }
  return Number.isInteger(n) ? n.toLocaleString(isVi.value ? 'vi-VN' : 'en-US') : n.toFixed(1);
}

// Card metrics & colors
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

function barMetrics(item: TimelineItem) {
  let s = item.start;
  let e = item.end;
  if (dragState.active && String(dragState.rowId) === String(item.record.id) && dragState.deltaDays !== 0) {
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
  const width = Math.max(28, (endIdx - startIdx + 1) * colWidthPx.value - 4);
  return { left, width };
}

function cardColorsFor(item: TimelineItem, idx: number) {
  const id = String(item.record.id);
  if (cfg.highlightCriticalPath) {
    if (criticalPath.value.nodeIds.has(id)) {
      return { bg: '#fef3c7', accent: '#fcb400', text: '#1d1f25' };
    }
    return { bg: '#e5e7eb', accent: '#aaaaaa', text: '#6b7280' };
  }
  const custom = props.rowColors?.[id];
  if (custom) {
    return { bg: `${custom}22`, accent: custom, text: '#1d1f25' };
  }
  const palette = [
    { bg: '#d1e2ff', accent: '#166ee1', text: '#1d1f25' },
    { bg: '#c4ecff', accent: '#0f68a2', text: '#1d1f25' },
    { bg: '#cff5d1', accent: '#048a0e', text: '#1d1f25' },
    { bg: '#e0dafd', accent: '#7c37ef', text: '#1d1f25' },
    { bg: '#ffe0cc', accent: '#d54401', text: '#1d1f25' },
    { bg: '#ffd4e0', accent: '#dc043b', text: '#1d1f25' },
  ];
  return palette[Math.abs(Number(item.record.id) || idx) % palette.length];
}

function cardStyle(item: TimelineItem, idx: number) {
  const { left, width } = barMetrics(item);
  const c = cardColorsFor(item, idx);
  return {
    left: `${left}px`,
    width: `${width}px`,
    top: `${10 + idx * cardRowPitchPx.value}px`,
    height: `${cardHeightPx.value}px`,
    backgroundColor: c.bg,
    borderLeft: `3px solid ${c.accent}`,
    color: c.text,
    boxShadow: '0 1px 2px rgba(0,0,0,0.08)',
  };
}

function displayTitle(rec: RecordDto) {
  return String(rec[primaryField.value?.title || 'Title'] || `#${rec.id}`);
}

function formatDisplayDate(d: Date) {
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${d.getUTCFullYear()}`;
}

// Hover tooltip
const hoveredItem = ref<TimelineItem | null>(null);
const hoverPos = reactive({ x: 0, y: 0 });
function onCardHover(ev: MouseEvent, item: TimelineItem) {
  hoveredItem.value = item;
  hoverPos.x = ev.clientX;
  hoverPos.y = ev.clientY;
}
function onCardHoverMove(ev: MouseEvent) {
  hoverPos.x = ev.clientX;
  hoverPos.y = ev.clientY;
}

// Right-click context menu
const ctxMenu = reactive<{ open: boolean; x: number; y: number; items: ContextMenuItem[] }>({
  open: false,
  x: 0,
  y: 0,
  items: [],
});
function openCardContextMenu(ev: MouseEvent, item: TimelineItem) {
  hoveredItem.value = null;
  ctxMenu.x = ev.clientX;
  ctxMenu.y = ev.clientY;
  ctxMenu.items = [
    {
      key: 'expand',
      label: t('contextMenu.expandRecord'),
      icon: Expand,
      onClick: () => emit('expandRecord', item.record),
    },
    { key: 'div', divider: true },
    {
      key: 'delete',
      label: t('contextMenu.deleteRecord'),
      icon: Trash2,
      danger: true,
      onClick: () => emit('deleteRecord', item.record.id),
    },
  ];
  ctxMenu.open = true;
}

function startDrag(ev: PointerEvent, item: TimelineItem, mode: 'move' | 'resize-left' | 'resize-right') {
  if (ev.button !== 0) return;
  hoveredItem.value = null;
  dragState.active = true;
  dragState.moved = false;
  dragState.rowId = item.record.id;
  dragState.mode = mode;
  dragState.startX = ev.clientX;
  dragState.origStart = item.start;
  dragState.origEnd = item.end;
  dragState.deltaDays = 0;

  const onMove = (e: PointerEvent) => {
    const days = Math.round((e.clientX - dragState.startX) / colWidthPx.value);
    if (days !== 0) dragState.moved = true;
    dragState.deltaDays = days;
  };

  const onUp = () => {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    if (dragState.origStart && dragState.origEnd && dragState.deltaDays !== 0) {
      let s = dragState.origStart;
      let e = dragState.origEnd;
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
      emit(
        'reschedule',
        item.record.id,
        startDateFieldTitle.value,
        formatIsoDate(s),
        endDateFieldTitle.value,
        formatIsoDate(e),
      );
    }
    dragState.active = false;
    dragState.deltaDays = 0;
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

function quickScheduleToday(rec: RecordDto) {
  const todayIso = formatIsoDate(parseIsoDate(new Date().toISOString())!);
  emit('reschedule', rec.id, startDateFieldTitle.value, todayIso, endDateFieldTitle.value, todayIso);
}

function scrollToToday() {
  if (scrollArea.value && todayOffsetPx.value > 0) {
    scrollArea.value.scrollTo({ left: Math.max(0, todayOffsetPx.value - 200), behavior: 'smooth' });
  }
}

function scrollToData(instant = false) {
  if (!scrollArea.value || parsedItems.value.length === 0) return;
  let earliest = parsedItems.value[0].start;
  for (const it of parsedItems.value) {
    if (it.start < earliest) earliest = it.start;
  }
  const idx = dateToColIndex(earliest);
  scrollArea.value.scrollTo({
    left: Math.max(0, idx * colWidthPx.value - 60),
    behavior: instant ? 'auto' : 'smooth',
  });
}

function autoScrollInitial() {
  if (!scrollArea.value) return;
  if (cfg.initialPosition === 'earliest' && parsedItems.value.length > 0) {
    scrollToData(true);
    return;
  }
  const today = parseIsoDate(new Date().toISOString())!;
  const hasNearToday = parsedItems.value.some(
    (it) => Math.abs(diffDaysUtc(it.start, today)) <= 30 || Math.abs(diffDaysUtc(it.end, today)) <= 30,
  );
  if (parsedItems.value.length > 0 && !hasNearToday) {
    scrollToData(true);
  } else {
    scrollToToday();
  }
}

async function loadDependencies() {
  if (!props.tableId) return;
  try {
    dependencies.value = (await api.request<TaskDependencyDto[]>(`/api/v1/tables/${props.tableId}/task-dependencies`)) || [];
  } catch {
    dependencies.value = [];
  }
}

watch(() => props.tableId, loadDependencies, { immediate: true });
watch(scale, () => nextTick(() => autoScrollInitial()));

onMounted(() => {
  if (!props.viewMeta?.timeline?.configured && !props.viewMeta?.timeline?.startDateFieldId && dateFields.value.length > 0) {
    setupModalOpen.value = true;
  }
  setTimeout(() => autoScrollInitial(), 140);
});
</script>
