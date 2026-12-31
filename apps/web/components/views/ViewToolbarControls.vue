<template>
  <div class="flex items-center justify-end gap-1 nc-no-scrollbar min-w-0 shrink-0">
    <!-- 1. Hide Fields Popover (Grid/List/Gallery/Kanban only; omitted on Timeline/Gantt/Calendar for Airtable 1-bar parity) -->
    <a-popover
      v-if="!isUnifiedCompactView"
      :open="!isViewLocked && fieldsPopoverOpen"
      trigger="click"
      placement="bottomLeft"
      @update:open="(v: boolean) => guardPopoverOpen(v, (val) => (fieldsPopoverOpen = val))"
    >
      <template #content>
        <div class="w-[340px] space-y-3 p-1.5">
          <div class="flex items-center justify-between text-[13.5px] font-semibold">
            <span>{{ $t('shell.toolbar.fields') }}</span>
            <a-button
              size="small"
              type="link"
              @click="
                fieldsPopoverOpen = false;
                uiStore.openAddFieldPopover(null);
              "
            >
              + {{ $t('fields.addField') }}
            </a-button>
          </div>
          <a-input
            v-model:value="fieldSearch"
            class="!h-[34px]"
            :placeholder="$t('fields.findFieldType')"
            allow-clear
          />
          <div class="max-h-[280px] overflow-y-auto space-y-0.5">
            <div
              v-for="f in filteredFields"
              :key="f.id"
              class="nc-fields-popover-row flex items-center gap-2.5 w-full text-[13.5px] h-[36px] px-2 rounded-[6px] hover:bg-[var(--nc-hover-bg)]"
            >
              <a-switch
                size="small"
                class="shrink-0"
                :checked="isFieldShown(f.id)"
                @change="(v: any) => toggleFieldShow(f.id, Boolean(v))"
              />
              <div class="flex-1 min-w-0 flex items-center gap-2">
                <component
                  :is="iconForFieldType(f.uidt)"
                  class="w-4 h-4 shrink-0 opacity-65"
                  :stroke-width="1.75"
                />
                <span class="truncate">{{ f.title }}</span>
                <button
                  v-if="f.options_json?.ai_prompt || f.options_json?.aiPrompt || f.options_json?.prompt"
                  type="button"
                  class="px-1 h-5 rounded border-0 bg-transparent text-[#7c3aed] hover:bg-purple-500/10 text-[11px] font-semibold flex items-center justify-center cursor-pointer shrink-0"
                  :title="$t('phase7.nocoAi.fieldAgentRunEmpty')"
                  @click.stop="quickBatchRunAiField(f)"
                >
                  ✨
                </button>
              </div>
              <a-select
                size="small"
                class="nc-field-agg-select w-[108px] shrink-0"
                :value="fieldAgg(f.id)"
                @change="(v: any) => setFieldAgg(f.id, String(v))"
              >
                <a-select-option
                  v-for="opt in aggOptionsForField(f)"
                  :key="opt.value"
                  :value="opt.value"
                >
                  {{ opt.label }}
                </a-select-option>
              </a-select>
              <div class="w-6 shrink-0 flex items-center justify-center">
                <a-popconfirm
                  v-if="!f.is_system && !f.is_display_value"
                  :title="$t('pass2.deleteFieldConfirm', { title: f.title })"
                  :ok-text="$t('pass2.deleteShort')"
                  :cancel-text="$t('pass2.cancelShort')"
                  @confirm="deleteField(f.id)"
                >
                  <button
                    type="button"
                    class="w-6 h-6 rounded border-0 bg-transparent text-red-500 hover:bg-red-500/10 flex items-center justify-center cursor-pointer"
                    :title="$t('common.delete')"
                  >
                    <Trash2 class="w-3.5 h-3.5" />
                  </button>
                </a-popconfirm>
              </div>
            </div>
          </div>
          <div class="flex items-center gap-2 pt-2 border-t" :style="{ borderColor: 'var(--nc-border-subtle)' }">
            <a-button class="flex-1 !h-[32px] !text-[13px]" @click="toggleAllFields(false)">{{ $t('grid.hideAll') }}</a-button>
            <a-button class="flex-1 !h-[32px] !text-[13px]" @click="toggleAllFields(true)">{{ $t('grid.showAll') }}</a-button>
          </div>
        </div>
      </template>
      <button type="button" class="nc-toolbar-btn" :class="{ 'opacity-45': isViewLocked }">
        <Columns3 class="w-4 h-4" />
        <span>{{ $t('shell.toolbar.fields') }}</span>
      </button>
    </a-popover>

    <!-- 2. Filter Groups Popover (360px empty / 600px active + 36px inline ✨ AI bar) -->
    <a-popover
      :open="!isViewLocked && uiStore.filterPopoverOpen"
      trigger="click"
      placement="bottomLeft"
      @update:open="(v: boolean) => guardPopoverOpen(v, (val) => (uiStore.filterPopoverOpen = val))"
    >
      <template #content>
        <div
          class="space-y-3 p-1.5"
          :class="viewStore.filters.length === 0 ? 'w-[360px]' : 'w-[780px] max-w-[95vw]'"
        >
          <div class="flex items-center justify-between">
            <span class="text-[13.5px] font-semibold">{{ $t('shell.toolbar.filter') }}</span>
            <div class="flex gap-1.5">
              <a-button size="small" class="!h-[30px]" @click="addSimpleFilter(false)">+ {{ $t('views.addFilter') }}</a-button>
              <a-button size="small" class="!h-[30px]" @click="addSimpleFilter(true)">+ {{ $t('views.addFilterGroup') }}</a-button>
            </div>
          </div>

          <!-- Inline RoyAI Filter Helper (36px height, 13.5px text) -->
          <div class="flex items-center gap-2">
            <a-input
              v-model:value="aiFilterPrompt"
              class="!h-[36px] !text-[13.5px]"
              :placeholder="$t('conditionBuilder.aiFilterPlaceholder')"
              @press-enter="applyInlineAiFilter"
            />
            <a-button
              type="primary"
              class="!h-[36px] !px-3.5"
              :loading="runningAiFilter"
              @click="applyInlineAiFilter"
            >
              ✨ AI
            </a-button>
          </div>

          <div v-if="viewStore.filters.length === 0" class="text-[13.5px] opacity-60 py-3 text-center">
            {{ $t('views.noFilters') }}
          </div>

          <div v-else class="space-y-2 max-h-[280px] overflow-y-auto">
            <div
              v-for="(flt, idx) in viewStore.filters"
              :key="flt.id"
              class="flex items-center gap-1.5 text-xs"
              :class="{ 'pl-4 border-l-2 border-[#166EE1]': flt.parent_group_id }"
            >
              <a-checkbox
                :checked="flt.is_enabled !== false"
                @change="(e: any) => updateFlt(flt.id, { is_enabled: e.target.checked })"
              />
              <a-select
                v-if="idx > 0"
                size="small"
                style="width: 74px"
                class="shrink-0"
                :value="flt.logical_op"
                @change="(v: any) => updateFlt(flt.id, { logical_op: v })"
              >
                <a-select-option value="and">{{ $t('conditionBuilder.and') }}</a-select-option>
                <a-select-option value="or">{{ $t('conditionBuilder.or') }}</a-select-option>
              </a-select>
              <span v-else class="w-[74px] text-center opacity-60 shrink-0">{{ $t('conditionBuilder.where') }}</span>

              <template v-if="flt.is_group">
                <span class="flex-1 font-semibold text-[#166EE1]">{{ $t('conditionBuilder.filterGroup') }}</span>
                <a-button size="small" @click="addChildFilter(flt.id)">+ {{ $t('conditionBuilder.addRule') }}</a-button>
              </template>
              <template v-else>
                <a-select
                  size="small"
                  style="width: 132px"
                  class="shrink-0"
                  :value="flt.field_id"
                  @change="(v: any) => onFilterFieldChange(flt, String(v))"
                >
                  <a-select-option v-for="f in fields" :key="f.id" :value="f.id">
                    {{ f.title }}
                  </a-select-option>
                </a-select>

                <a-select
                  size="small"
                  style="width: 184px"
                  class="shrink-0"
                  :value="flt.comparison_op"
                  @change="(v: any) => onFilterOpChange(flt, String(v))"
                >
                  <a-select-option v-for="op in filterOpsForField(flt.field_id)" :key="op.value" :value="op.value">
                    {{ op.label }}
                  </a-select-option>
                </a-select>

                <ViewsConditionValueInput
                  :field="fieldById(flt.field_id)"
                  :op="flt.comparison_op || 'eq'"
                  :model-value="flt.value_json"
                  @update:model-value="(val: any) => updateFlt(flt.id, { value_json: val })"
                />
              </template>

              <a-button size="small" danger type="text" class="shrink-0" @click="removeFlt(flt.id)">×</a-button>
            </div>
          </div>

          <!-- P2-3: Copy from another view inside Filter popover -->
          <div
            v-if="siblingViews.length > 0"
            class="pt-2.5 border-t flex items-center justify-between gap-2 text-xs"
            :style="{ borderColor: 'var(--nc-border-subtle)' }"
          >
            <span class="opacity-70 font-medium shrink-0">{{ $t('p2.filterCopy.label') }}</span>
            <a-select
              size="small"
              style="width: 210px"
              :value="copyFilterSourceId"
              :placeholder="$t('p2.filterCopy.placeholder')"
              @change="(v: any) => copyFiltersFromView(String(v))"
            >
              <a-select-option v-for="v in siblingViews" :key="v.id" :value="v.id">
                {{ v.title }}
              </a-select-option>
            </a-select>
          </div>
        </div>
      </template>
      <button
        type="button"
        class="nc-toolbar-btn nc-filter-menu-btn"
        :class="{ 'opacity-45': isViewLocked }"
        :style="
          enabledFilterCount > 0
            ? { backgroundColor: 'var(--at-green-light2)', color: '#1D1F25' }
            : {}
        "
      >
        <Filter class="w-4 h-4" />
        <span>{{ $t('shell.toolbar.filter') }}</span>
        <span v-if="enabledFilterCount > 0" class="font-bold">{{ enabledFilterCount }}</span>
      </button>
    </a-popover>

    <!-- 3. Group By (480px wide) -->
    <a-popover
      :open="!isViewLocked && groupPopoverOpen"
      trigger="click"
      placement="bottomLeft"
      @update:open="(v: boolean) => guardPopoverOpen(v, (val) => (groupPopoverOpen = val))"
    >
      <template #content>
        <div class="w-[480px] max-w-[92vw] space-y-3 p-1.5">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[13.5px] font-semibold">{{ $t('shell.toolbar.group') }} (1–5)</span>
            <div class="flex items-center gap-1.5">
              <template v-if="viewStore.groups.length > 0">
                <a-button size="small" type="text" class="!h-[28px] !px-2 text-[12px]" @click="$emit('collapse-all-groups')">
                  {{ $t('p1.groupActions.collapseAll') }}
                </a-button>
                <a-button size="small" type="text" class="!h-[28px] !px-2 text-[12px]" @click="$emit('expand-all-groups')">
                  {{ $t('p1.groupActions.expandAll') }}
                </a-button>
              </template>
              <a-button
                size="small"
                class="!h-[30px]"
                :disabled="viewStore.groups.length >= 5 || fields.length === 0"
                @click="addGroupRule"
              >
                + {{ $t('views.addGroup') }}
              </a-button>
            </div>
          </div>
          <div v-if="viewStore.groups.length === 0" class="text-[13.5px] opacity-60 py-2 text-center">
            {{ $t('views.noGroups') }}
          </div>
          <div v-for="grp in viewStore.groups" :key="grp.id" class="flex items-center gap-1.5">
            <a-checkbox
              :checked="grp.is_enabled !== false"
              @change="(e: any) => updateGrp(grp.id, { is_enabled: e.target.checked })"
            />
            <a-select
              size="small"
              style="flex: 1"
              :value="grp.field_id"
              @change="(v: any) => updateGrp(grp.id, { field_id: v })"
            >
              <a-select-option v-for="f in fields" :key="f.id" :value="f.id">
                {{ f.title }}
              </a-select-option>
            </a-select>
            <a-select
              size="small"
              style="width: 138px"
              :value="grp.direction"
              @change="(v: any) => updateGrp(grp.id, { direction: v })"
            >
              <a-select-option value="asc">
                {{ isSelectFieldId(grp.field_id) ? $t('p1.groupActions.firstToLast') : 'Asc' }}
              </a-select-option>
              <a-select-option value="desc">
                {{ isSelectFieldId(grp.field_id) ? $t('p1.groupActions.lastToFirst') : 'Desc' }}
              </a-select-option>
            </a-select>
            <a-button size="small" danger type="text" @click="removeGrp(grp.id)">×</a-button>
          </div>
        </div>
      </template>
      <button
        type="button"
        class="nc-toolbar-btn nc-group-by-menu-btn"
        :class="{ 'opacity-45': isViewLocked }"
        :style="
          enabledGroupCount > 0
            ? { backgroundColor: 'var(--at-purple-light2)', color: '#1D1F25' }
            : {}
        "
      >
        <Layers class="w-4 h-4" />
        <span>{{ $t('shell.toolbar.group') }}</span>
        <span v-if="enabledGroupCount > 0" class="font-bold">{{ enabledGroupCount }}</span>
      </button>
    </a-popover>

    <!-- 4. Sort Popover (440px wide) -->
    <a-popover
      :open="!isViewLocked && sortPopoverOpen"
      trigger="click"
      placement="bottomLeft"
      @update:open="(v: boolean) => guardPopoverOpen(v, (val) => (sortPopoverOpen = val))"
    >
      <template #content>
        <div class="w-[440px] max-w-[92vw] space-y-3 p-1.5">
          <div class="flex items-center justify-between">
            <span class="text-[13.5px] font-semibold">{{ $t('shell.toolbar.sort') }}</span>
            <a-button size="small" class="!h-[30px]" :disabled="fields.length === 0" @click="addSortRule">
              + {{ $t('views.addSort') }}
            </a-button>
          </div>
          <div v-if="viewStore.sorts.length === 0" class="text-[13.5px] opacity-60 py-2 text-center">
            {{ $t('views.noSorts') }}
          </div>
          <div v-for="srt in viewStore.sorts" :key="srt.id" class="flex items-center gap-1.5">
            <a-select
              size="small"
              style="flex: 1"
              :value="srt.field_id"
              @change="(v: any) => updateSrt(srt.id, { field_id: v })"
            >
              <a-select-option v-for="f in fields" :key="f.id" :value="f.id">
                {{ f.title }}
              </a-select-option>
            </a-select>
            <a-select
              size="small"
              style="width: 78px"
              :value="srt.direction"
              @change="(v: any) => updateSrt(srt.id, { direction: v })"
            >
              <a-select-option value="asc">{{ $t('pass2.ascShort') }}</a-select-option>
              <a-select-option value="desc">{{ $t('pass2.descShort') }}</a-select-option>
            </a-select>
            <a-button size="small" danger type="text" @click="removeSrt(srt.id)">×</a-button>
          </div>
          <!-- Automatically sort records toggle (P1-4) -->
          <div
            v-if="viewStore.sorts.length > 0"
            class="pt-2.5 border-t flex items-center justify-between gap-3"
            :style="{ borderColor: 'var(--nc-border-subtle)' }"
          >
            <div class="min-w-0">
              <div class="text-[12.5px] font-medium">{{ $t('p1.sortActions.autoSort') }}</div>
              <div class="text-[11px] opacity-60">{{ $t('p1.sortActions.autoSortHint') }}</div>
            </div>
            <a-switch
              size="small"
              :checked="autoSortEnabled"
              @change="(v: any) => toggleAutoSort(Boolean(v))"
            />
          </div>
        </div>
      </template>
      <button
        type="button"
        class="nc-toolbar-btn nc-sort-menu-btn"
        :class="{ 'opacity-45': isViewLocked }"
        :style="
          viewStore.sorts.length > 0
            ? { backgroundColor: 'var(--at-orange-light2)', color: '#1D1F25' }
            : {}
        "
      >
        <ArrowUpDown class="w-4 h-4" />
        <span>{{ $t('shell.toolbar.sort') }}</span>
        <span v-if="viewStore.sorts.length > 0" class="font-bold">{{ viewStore.sorts.length }}</span>
      </button>
    </a-popover>

    <!-- 5. Airtable-Exact 2-Mode Conditional Record Coloring Popover (Select field / Conditions) -->
    <a-popover
      :open="!isViewLocked && colorPopoverOpen"
      trigger="click"
      placement="bottomLeft"
      @update:open="(v: boolean) => guardPopoverOpen(v, (val) => (colorPopoverOpen = val))"
    >
      <template #content>
        <div class="nc-color-popover p-1.5" :style="{ width: colorMode === 'conditions' ? '760px' : '360px', maxWidth: '95vw' }">
          <!-- MODE 0: Root Choice (Select field vs Conditions) -->
          <div v-if="colorMode === 'none'" class="space-y-1.5">
            <button
              type="button"
              class="nc-color-mode-select-field w-full text-left px-3 py-2.5 rounded-[8px] border-0 bg-transparent cursor-pointer hover:bg-[var(--nc-hover-bg)] flex items-start gap-3 transition-colors"
              @click="enterSelectFieldColorMode"
            >
              <CircleChevronDown class="w-4 h-4 mt-0.5 shrink-0 opacity-75" />
              <div class="min-w-0">
                <div class="text-[13.5px] font-semibold" :style="{ color: 'var(--nc-text-primary)' }">
                  {{ $t('colorConfig.selectFieldTitle') }}
                </div>
                <div class="text-[12px] opacity-65">
                  {{ $t('colorConfig.selectFieldSubtitle') }}
                </div>
              </div>
            </button>
            <button
              type="button"
              class="nc-color-mode-conditions w-full text-left px-3 py-2.5 rounded-[8px] border-0 bg-transparent cursor-pointer hover:bg-[var(--nc-hover-bg)] flex items-start gap-3 transition-colors"
              @click="enterConditionsColorMode"
            >
              <ListFilter class="w-4 h-4 mt-0.5 shrink-0 opacity-75" />
              <div class="min-w-0">
                <div class="text-[13.5px] font-semibold" :style="{ color: 'var(--nc-text-primary)' }">
                  {{ $t('colorConfig.conditionsTitle') }}
                </div>
                <div class="text-[12px] opacity-65">
                  {{ $t('colorConfig.conditionsSubtitle') }}
                </div>
              </div>
            </button>
          </div>

          <!-- MODE 1: Select Field -->
          <div v-else-if="colorMode === 'selectField'" class="space-y-3">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-1.5 min-w-0">
                <button
                  type="button"
                  class="w-6 h-6 rounded border-0 bg-transparent hover:bg-[var(--nc-hover-bg)] flex items-center justify-center cursor-pointer"
                  :title="$t('common.back')"
                  @click="clearColorConfig"
                >
                  <ChevronLeft class="w-4 h-4" />
                </button>
                <span class="text-[13px] font-semibold truncate">{{ $t('colorConfig.selectFieldHeader') }}</span>
              </div>
              <button
                type="button"
                class="text-[12px] px-2 py-0.5 rounded border-0 bg-transparent text-red-500 hover:bg-red-500/10 cursor-pointer shrink-0"
                @click="clearColorConfig"
              >
                {{ $t('colorConfig.clearColor') }}
              </button>
            </div>

            <a-select
              v-if="singleSelectFields.length > 0"
              size="middle"
              style="width: 100%"
              :value="localColorConfig.selectFieldId || undefined"
              :placeholder="$t('colorConfig.chooseSelectField')"
              @change="(v: any) => onSelectFieldColorChange(String(v))"
            >
              <a-select-option v-for="sf in singleSelectFields" :key="sf.id" :value="sf.id">
                {{ sf.title }}
              </a-select-option>
            </a-select>
            <div v-else class="text-xs opacity-65 py-2 text-center">
              {{ $t('colorConfig.noSelectFields') }}
            </div>

            <!-- Preview of chosen SingleSelect option colors -->
            <div v-if="selectedColorFieldOptions.length > 0" class="space-y-1.5 pt-1 max-h-[210px] overflow-y-auto">
              <div
                v-for="(opt, oIdx) in selectedColorFieldOptions"
                :key="oIdx"
                class="flex items-center justify-between px-2 py-1 rounded-[6px]"
                :style="{ backgroundColor: 'var(--nc-bg-subtler)' }"
              >
                <span
                  class="inline-flex items-center px-2.5 h-[22px] rounded-full text-[12px] font-medium"
                  :style="{ backgroundColor: opt.bg, color: opt.fg }"
                >
                  {{ opt.title }}
                </span>
                <span class="w-3.5 h-3.5 rounded-sm border border-black/10" :style="{ backgroundColor: opt.bg }" />
              </div>
            </div>
          </div>

          <!-- MODE 2: Stacked Conditions Builder -->
          <div v-else class="space-y-2.5">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-1.5 min-w-0">
                <button
                  type="button"
                  class="w-6 h-6 rounded border-0 bg-transparent hover:bg-[var(--nc-hover-bg)] flex items-center justify-center cursor-pointer"
                  :title="$t('common.back')"
                  @click="clearColorConfig"
                >
                  <ChevronLeft class="w-4 h-4" />
                </button>
                <span class="text-[12.5px] opacity-80 truncate">{{ $t('colorConfig.conditionsRuleHint') }}</span>
              </div>
              <button
                type="button"
                class="text-[12px] px-2 py-0.5 rounded border-0 bg-transparent text-red-500 hover:bg-red-500/10 cursor-pointer shrink-0"
                @click="clearColorConfig"
              >
                {{ $t('colorConfig.clearColor') }}
              </button>
            </div>

            <div class="space-y-2 max-h-[340px] overflow-y-auto pr-0.5">
              <div
                v-for="(rule, rIdx) in localColorConfig.rules || []"
                :key="rule.id"
                draggable="true"
                class="nc-color-rule-card rounded-[8px] border p-2 space-y-2 transition-colors"
                :style="{
                  borderColor: dragOverColorRuleIdx === rIdx ? '#166EE1' : 'var(--nc-border-subtle)',
                  backgroundColor: 'var(--nc-bg-subtler)',
                }"
                @dragstart="onColorRuleDragStart(rIdx)"
                @dragover.prevent="dragOverColorRuleIdx = rIdx"
                @dragleave="dragOverColorRuleIdx === rIdx && (dragOverColorRuleIdx = null)"
                @drop.prevent="onColorRuleDrop(rIdx)"
                @dragend="dragColorRuleIdx = null; dragOverColorRuleIdx = null"
              >
                <!-- Rule Header Row -->
                <div class="flex items-center gap-1.5">
                  <button
                    type="button"
                    class="w-6 h-6 rounded border-0 bg-transparent opacity-60 hover:opacity-100 hover:text-red-500 flex items-center justify-center cursor-pointer shrink-0"
                    :title="$t('common.delete')"
                    @click="removeConditionColorRule(rIdx)"
                  >
                    <Trash2 class="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    class="w-5 h-5 rounded border-0 bg-transparent opacity-65 hover:opacity-100 flex items-center justify-center cursor-pointer shrink-0"
                    @click="toggleColorRuleExpanded(rule.id)"
                  >
                    <ChevronDown v-if="isColorRuleExpanded(rule.id)" class="w-3.5 h-3.5" />
                    <ChevronRight v-else class="w-3.5 h-3.5" />
                  </button>

                  <!-- 40-Color Swatch Trigger -->
                  <a-popover
                    :open="activeSwatchRuleId === rule.id"
                    trigger="click"
                    placement="bottomLeft"
                    @update:open="(v: boolean) => (activeSwatchRuleId = v ? rule.id : null)"
                  >
                    <template #content>
                      <FieldsColorPicker36
                        :model-value="rule.color"
                        compact
                        @select="(sw: any) => onPickRuleSwatch(rIdx, sw.bg)"
                      />
                    </template>
                    <button
                      type="button"
                      class="nc-color-rule-swatch-trigger h-[24px] px-1.5 rounded-[5px] border border-black/15 inline-flex items-center gap-1 cursor-pointer shrink-0"
                      :style="{ backgroundColor: rule.color, color: getSwatchTextColor(rule.color) }"
                      :title="$t('colorConfig.selectColor')"
                    >
                      <ChevronDown class="w-3 h-3" />
                    </button>
                  </a-popover>

                  <span
                    class="flex-1 text-[12.5px] font-medium truncate cursor-pointer"
                    @click="toggleColorRuleExpanded(rule.id)"
                  >
                    {{ summarizeColorRule(rule) }}
                  </span>

                  <button
                    type="button"
                    class="w-6 h-6 rounded border-0 bg-transparent opacity-60 hover:opacity-100 flex items-center justify-center cursor-pointer shrink-0"
                    :title="$t('colorConfig.duplicateRule')"
                    @click="duplicateConditionColorRule(rIdx)"
                  >
                    <Copy class="w-3.5 h-3.5" />
                  </button>

                  <span
                    class="w-5 h-5 flex items-center justify-center opacity-50 hover:opacity-100 cursor-grab active:cursor-grabbing shrink-0"
                    :title="$t('colorConfig.dragToReorder')"
                  >
                    <GripVertical class="w-3.5 h-3.5" />
                  </span>
                </div>

                <!-- Expanded Condition Clauses -->
                <div v-if="isColorRuleExpanded(rule.id)" class="space-y-1.5 pt-1 pl-1">
                  <div
                    v-for="(clause, cIdx) in rule.conditions"
                    :key="cIdx"
                    class="flex items-center gap-1.5 text-xs"
                  >
                    <span v-if="cIdx === 0" class="w-[54px] text-center opacity-70 text-[12px] shrink-0">
                      {{ $t('colorConfig.whereLabel') }}
                    </span>
                    <a-select
                      v-else
                      size="small"
                      style="width: 54px"
                      :value="rule.conjunction || 'and'"
                      @change="(v: any) => updateRuleConjunction(rIdx, v)"
                    >
                      <a-select-option value="and">{{ $t('colorConfig.andLabel') }}</a-select-option>
                      <a-select-option value="or">{{ $t('colorConfig.orLabel') }}</a-select-option>
                    </a-select>

                    <a-select
                      size="small"
                      style="width: 132px"
                      class="shrink-0"
                      :value="clause.fieldId"
                      @change="(v: any) => onColorClauseFieldChange(rIdx, cIdx, String(v))"
                    >
                      <a-select-option v-for="f in fields" :key="f.id" :value="f.id">
                        {{ f.title }}
                      </a-select-option>
                    </a-select>

                    <a-select
                      size="small"
                      style="width: 184px"
                      class="shrink-0"
                      :value="clause.op"
                      @change="(v: any) => onColorClauseOpChange(rIdx, cIdx, String(v))"
                    >
                      <a-select-option
                        v-for="op in filterOpsForField(clause.fieldId)"
                        :key="op.value"
                        :value="op.value"
                      >
                        {{ op.label }}
                      </a-select-option>
                    </a-select>

                    <ViewsConditionValueInput
                      :field="fieldById(clause.fieldId)"
                      :op="clause.op"
                      :model-value="clause.value"
                      @update:model-value="(val: any) => updateColorClause(rIdx, cIdx, { value: val })"
                    />

                    <button
                      v-if="rule.conditions.length > 1"
                      type="button"
                      class="w-5 h-5 rounded border-0 bg-transparent opacity-60 hover:opacity-100 hover:text-red-500 flex items-center justify-center cursor-pointer shrink-0"
                      @click="removeColorClause(rIdx, cIdx)"
                    >
                      ×
                    </button>
                  </div>

                  <button
                    type="button"
                    class="text-[12px] font-medium px-1.5 py-0.5 rounded border-0 bg-transparent text-[#166EE1] hover:bg-blue-500/10 cursor-pointer"
                    @click="addColorClause(rIdx)"
                  >
                    + {{ $t('colorConfig.addCondition') }}
                  </button>
                </div>
              </div>
            </div>

            <div class="pt-1.5 border-t flex items-center justify-between" :style="{ borderColor: 'var(--nc-border-subtle)' }">
              <button
                type="button"
                class="nc-add-color-rule-btn text-[12.5px] font-medium px-2 py-1 rounded-[6px] border-0 bg-transparent hover:bg-[var(--nc-hover-bg)] cursor-pointer inline-flex items-center gap-1"
                :style="{ color: 'var(--nc-text-primary)' }"
                @click="addConditionColorRule"
              >
                <Plus class="w-3.5 h-3.5" />
                <span>{{ $t('colorConfig.addColor') }}</span>
              </button>
            </div>
          </div>
        </div>
      </template>
      <button
        type="button"
        class="nc-toolbar-btn nc-color-menu-btn"
        :class="{ 'opacity-45': isViewLocked }"
        :style="
          isColorActive
            ? { backgroundColor: '#FFEAB6', color: '#1D1F25' }
            : {}
        "
      >
        <Palette class="w-4 h-4" />
        <span>{{ $t('shell.toolbar.colour') }}</span>
        <span v-if="activeColorRuleCount > 0" class="font-bold">{{ activeColorRuleCount }}</span>
      </button>
    </a-popover>

    <!-- 6. Record Height Popover (Grid/List/Gallery/Kanban only; Timeline/Gantt manage height in their own settings) -->
    <a-popover
      v-if="!isUnifiedCompactView"
      :open="!isViewLocked && rowHeightPopoverOpen"
      trigger="click"
      placement="bottomLeft"
      @update:open="(v: boolean) => guardPopoverOpen(v, (val) => (rowHeightPopoverOpen = val))"
    >
      <template #content>
        <div class="w-[228px] p-1 space-y-1">
          <button
            v-for="hOpt in ['short', 'medium', 'tall', 'extra']"
            :key="hOpt"
            type="button"
            class="w-full flex items-center justify-between px-2.5 py-1.5 rounded-[6px] border-0 bg-transparent text-[13px] cursor-pointer hover:bg-[var(--nc-hover-bg)]"
            :style="{
              color:
                (viewStore.activeView?.row_height || 'short') === hOpt
                  ? '#166EE1'
                  : 'var(--nc-text-primary)',
              fontWeight: (viewStore.activeView?.row_height || 'short') === hOpt ? 600 : 400,
            }"
            @click="onHeightSelect({ key: hOpt })"
          >
            <span>{{ $t(`grid.rowHeight.${hOpt}`) }}</span>
            <Check v-if="(viewStore.activeView?.row_height || 'short') === hOpt" class="w-3.5 h-3.5 text-[#166EE1]" />
          </button>

          <div class="my-1 border-t" :style="{ borderColor: 'var(--nc-border-subtle)' }" />

          <div class="flex items-center justify-between gap-2 px-2.5 py-1.5">
            <span class="text-[13px]">{{ $t('p1.wrapHeaders') }}</span>
            <a-switch
              size="small"
              :checked="wrapHeadersEnabled"
              @change="(v: any) => toggleWrapHeaders(Boolean(v))"
            />
          </div>
        </div>
      </template>
      <button
        type="button"
        class="nc-toolbar-btn nc-record-height-btn"
        :class="{ 'opacity-45': isViewLocked }"
        :style="
          wrapHeadersEnabled
            ? { backgroundColor: 'var(--at-blue-light2)', color: '#1D1F25' }
            : {}
        "
        :title="$t('shell.toolbar.recordHeight')"
      >
        <Rows3 class="w-4 h-4" />
        <span class="hidden 2xl:inline">{{ $t('shell.toolbar.recordHeight') }}</span>
      </button>
    </a-popover>

    <!-- 7. Find in View Trigger (Airtable-style floating Ctrl+F bar) -->
    <button
      type="button"
      class="nc-toolbar-btn nc-view-search-btn !px-2 shrink-0"
      :style="
        uiStore.findInViewOpen
          ? { backgroundColor: 'var(--at-blue-light2)', color: '#1D1F25' }
          : {}
      "
      :title="`${$t('shell.topbar.searchInView')} (Ctrl+F)`"
      @click="uiStore.findInViewOpen ? uiStore.closeFindInView() : uiStore.openFindInView()"
    >
      <Search class="w-4 h-4" />
    </button>

    <!-- 8. Locked View Indicator / Unlock Trigger (Local-First: omits Personal View) -->
    <button
      v-if="isViewLocked"
      type="button"
      class="nc-toolbar-btn nc-locked-view-pill"
      :style="{ backgroundColor: 'rgba(245, 158, 11, 0.16)', color: '#b45309' }"
      :title="lockReason || $t('lockedView.lockedTooltipDefault')"
      @click="$emit('request-unlock-view')"
    >
      <Lock class="w-3.5 h-3.5" />
      <span class="hidden xl:inline">{{ $t('lockedView.lockedBadge') }}</span>
    </button>

    <!-- 9. Bookmark View Toggle -->
    <button
      type="button"
      class="nc-toolbar-btn !px-1.5"
      :style="isBookmarked ? { color: '#f59e0b' } : {}"
      :title="$t('phase3.governance.bookmarkView')"
      @click="toggleViewBookmark"
    >
      <Bookmark class="w-4 h-4" :fill="isBookmarked ? '#f59e0b' : 'none'" />
    </button>

    <!-- 10. View Governance Actions Menu (⋮) -->
    <a-dropdown trigger="click" placement="bottomRight">
      <button type="button" class="nc-toolbar-btn !px-1.5" :title="$t('shell.toolbar.viewActions')">
        <MoreVertical class="w-4 h-4" />
      </button>
      <template #overlay>
        <a-menu @click="onGovernanceAction">
          <a-menu-item key="copy-config">{{ $t('phase3.governance.copyViewConfig') }}</a-menu-item>
          <a-menu-item key="duplicate">{{ $t('phase3.governance.duplicateView') }}</a-menu-item>
          <a-menu-item key="print">{{ $t('phase3.governance.printView') }}</a-menu-item>
          <a-menu-item key="share">{{ $t('phase3.share.shareViewTab') }}</a-menu-item>
        </a-menu>
      </template>
    </a-dropdown>

    <!-- Copy View Config Modal (P1-3 Granular Checkboxes) -->
    <a-modal
      v-model:open="copyConfigModal"
      :title="$t('phase3.governance.copyViewConfig')"
      :width="440"
      centered
      @ok="confirmCopyConfig"
    >
      <div class="space-y-4 py-2 text-[13px]">
        <p class="opacity-70 m-0 text-xs">{{ $t('phase3.governance.copyViewConfigDesc') }}</p>
        <div class="space-y-1.5">
          <label class="block text-xs font-semibold">{{ $t('p1.copyConfig.sourceLabel') }}</label>
          <a-select v-model:value="copyTargetViewId" style="width: 100%" :placeholder="$t('pass2.selectViewPlaceholder')">
            <a-select-option
              v-for="v in siblingViews"
              :key="v.id"
              :value="v.id"
            >
              {{ v.title }} ({{ v.type }})
            </a-select-option>
          </a-select>
        </div>

        <div class="space-y-2">
          <div class="text-xs font-semibold">{{ $t('p1.copyConfig.selectParts') }}</div>
          <div class="grid grid-cols-2 gap-y-2 gap-x-3 p-3 rounded-[8px] border" :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-subtler)' }">
            <a-checkbox v-model:checked="copyParts.visibleFields">{{ $t('p1.copyConfig.visibleFields') }}</a-checkbox>
            <a-checkbox v-model:checked="copyParts.fieldOrder">{{ $t('p1.copyConfig.fieldOrder') }}</a-checkbox>
            <a-checkbox v-model:checked="copyParts.filters">{{ $t('p1.copyConfig.filter') }}</a-checkbox>
            <a-checkbox v-model:checked="copyParts.groups">{{ $t('p1.copyConfig.group') }}</a-checkbox>
            <a-checkbox v-model:checked="copyParts.sorts">{{ $t('p1.copyConfig.sort') }}</a-checkbox>
            <a-checkbox v-model:checked="copyParts.colorRules">{{ $t('p1.copyConfig.rowColour') }}</a-checkbox>
            <a-checkbox v-model:checked="copyParts.rowHeight">{{ $t('p1.copyConfig.recordHeight') }}</a-checkbox>
          </div>
        </div>
      </div>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import {
  ArrowUpDown,
  Bookmark,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleChevronDown,
  Columns3,
  Copy,
  Filter,
  GripVertical,
  Layers,
  ListFilter,
  Lock,
  MoreVertical,
  Palette,
  Plus,
  Rows3,
  Search,
  Trash2,
} from 'lucide-vue-next';
import { message } from 'ant-design-vue';
import {
  AIRTABLE_40_COLORS,
  getSwatchTextColor,
  parseConditionDateValue,
  UITypes,
  type FieldDto,
  type ViewColorConditionClause,
  type ViewColorConditionRule,
  type ViewColorConfig,
} from '@nc/shared';
import { iconForFieldType } from '~/utils/fieldIcons';

const props = defineProps<{
  baseId: string;
  tableId: string;
  viewId: string;
  fields: FieldDto[];
}>();

const emit = defineEmits<{
  (e: 'collapse-all-groups'): void;
  (e: 'expand-all-groups'): void;
  (e: 'request-unlock-view'): void;
}>();

const groupPopoverOpen = ref(false);
const sortPopoverOpen = ref(false);
const colorPopoverOpen = ref(false);
const rowHeightPopoverOpen = ref(false);

const copyParts = reactive({
  visibleFields: true,
  fieldOrder: true,
  filters: true,
  groups: true,
  sorts: true,
  colorRules: true,
  rowHeight: true,
});

const wrapHeadersEnabled = computed(() =>
  Boolean((viewStore.activeView?.meta_json as any)?.wrapHeaders),
);

const autoSortEnabled = computed(
  () => (viewStore.activeView?.meta_json as any)?.autoSort !== false,
);

const viewStore = useViewStore();
const baseStore = useBaseStore();
const uiStore = useUiStore();
const route = useRoute();
const { t } = useI18n();

watch(
  () => uiStore.commandAction,
  (ev) => {
    if (!ev) return;
    if (ev.type === 'open-filter') {
      guardPopoverOpen(true, (v) => (uiStore.filterPopoverOpen = v));
    } else if (ev.type === 'open-group') {
      guardPopoverOpen(true, (v) => (groupPopoverOpen.value = v));
    } else if (ev.type === 'open-sort') {
      guardPopoverOpen(true, (v) => (sortPopoverOpen.value = v));
    } else if (ev.type === 'open-color') {
      guardPopoverOpen(true, (v) => (colorPopoverOpen.value = v));
    } else if (ev.type === 'open-row-height') {
      guardPopoverOpen(true, (v) => (rowHeightPopoverOpen.value = v));
    } else if (ev.type === 'focus-view-search') {
      uiStore.openFindInView();
    }
  },
);

const fieldsPopoverOpen = ref(false);
const fieldSearch = ref('');
const filteredFields = computed(() => {
  const q = fieldSearch.value.trim().toLowerCase();
  if (!q) return props.fields;
  return props.fields.filter((f) => f.title.toLowerCase().includes(q));
});
const copyConfigModal = ref(false);
const copyTargetViewId = ref<string | undefined>(undefined);
const copyFilterSourceId = ref<string | undefined>(undefined);

async function copyFiltersFromView(sourceViewId: string) {
  if (!sourceViewId) return;
  copyFilterSourceId.value = undefined;
  const srcView = siblingViews.value.find((v) => v.id === sourceViewId);
  try {
    const api = useApi();
    const cfg = await api.request<any>(`/api/v1/views/${sourceViewId}/config`);
    const srcFilters = Array.isArray(cfg?.filters) ? cfg.filters : [];
    if (srcFilters.length === 0) {
      message.info(t('p2.filterCopy.noFiltersInSource', { view: srcView?.title || '' }));
      return;
    }
    for (const flt of srcFilters) {
      await viewStore
        .addFilter(props.baseId, props.tableId, props.viewId, {
          field_id: flt.field_id,
          comparison_op: flt.comparison_op,
          value_json: flt.value_json,
          logical_op: flt.logical_op || 'and',
        })
        .catch(() => {});
    }
    message.success(
      t('p2.filterCopy.copied', { count: srcFilters.length, view: srcView?.title || '' }),
    );
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || t('pass2.copyFiltersFailed'));
  }
}

const siblingViews = computed(() =>
  (baseStore.activeTable?.views || []).filter((v) => v.id !== props.viewId),
);

const isBookmarked = computed(() =>
  baseStore.bookmarks.some((b) => b.entity_type === 'view' && b.entity_id === props.viewId),
);

const isViewLocked = computed(() => viewStore.activeView?.lock_type === 'locked');
const isUnifiedCompactView = computed(() =>
  ['timeline', 'gantt', 'calendar'].includes(String(viewStore.activeView?.type || '').toLowerCase()),
);
const lockReason = computed(() =>
  String((viewStore.activeView?.meta_json as any)?.lockReason || '').trim(),
);

function guardPopoverOpen(nextOpen: boolean, setter: (v: boolean) => void) {
  if (nextOpen && isViewLocked.value) {
    message.info(
      lockReason.value
        ? `${t('lockedView.lockedNotice')}: ${lockReason.value}`
        : t('lockedView.lockedNotice'),
    );
    setter(false);
    return;
  }
  setter(nextOpen);
}

// === Airtable-Exact 2-Mode Conditional Record Coloring ===
const localColorConfig = ref<ViewColorConfig>({ mode: 'none', selectFieldId: null, rules: [] });
const expandedColorRuleIds = ref<Record<string, boolean>>({});
const activeSwatchRuleId = ref<string | null>(null);
const dragColorRuleIdx = ref<number | null>(null);
const dragOverColorRuleIdx = ref<number | null>(null);

watch(
  () => [viewStore.activeView?.id, (viewStore.activeView?.meta_json as any)?.colorConfig],
  () => {
    const raw = (viewStore.activeView?.meta_json as any)?.colorConfig as ViewColorConfig | undefined;
    if (raw && (raw.mode === 'selectField' || raw.mode === 'conditions')) {
      localColorConfig.value = {
        mode: raw.mode,
        selectFieldId: raw.selectFieldId ?? null,
        rules: Array.isArray(raw.rules) ? JSON.parse(JSON.stringify(raw.rules)) : [],
        defaultColor: raw.defaultColor ?? null,
      };
    } else {
      localColorConfig.value = { mode: 'none', selectFieldId: null, rules: [] };
    }
  },
  { immediate: true, deep: true },
);

const colorMode = computed(() => localColorConfig.value.mode || 'none');
const isColorActive = computed(
  () => colorMode.value !== 'none' || viewStore.colorRules.length > 0,
);
const activeColorRuleCount = computed(() => {
  if (colorMode.value === 'conditions') return (localColorConfig.value.rules || []).length;
  if (colorMode.value === 'selectField' && localColorConfig.value.selectFieldId) return 1;
  return viewStore.colorRules.length;
});

const singleSelectFields = computed(() =>
  props.fields.filter((f) => f.uidt === UITypes.SingleSelect),
);

const selectedColorFieldOptions = computed(() => {
  const sf = singleSelectFields.value.find((f) => f.id === localColorConfig.value.selectFieldId);
  const opts = Array.isArray(sf?.options_json?.options) ? sf!.options_json!.options : [];
  return opts.map((o: any, idx: number) => {
    const bg = o?.color || AIRTABLE_40_COLORS[idx % 10].bg;
    return {
      title: String(o?.title || ''),
      bg,
      fg: o?.textColor || getSwatchTextColor(bg),
    };
  });
});

function optionsForSelectFieldId(fieldId?: string): Array<{ title: string }> {
  const f = props.fields.find((x) => x.id === fieldId);
  if (!f || (f.uidt !== UITypes.SingleSelect && f.uidt !== UITypes.MultiSelect)) return [];
  const opts = Array.isArray(f.options_json?.options) ? f.options_json.options : [];
  return opts.map((o: any) => ({ title: String(o?.title || '') })).filter((o: any) => o.title);
}

let colorSaveTimer: ReturnType<typeof setTimeout> | null = null;

async function persistColorConfig(immediate = false) {
  const run = async () => {
    try {
      const nextMeta = {
        ...((viewStore.activeView?.meta_json as any) || {}),
        colorConfig: JSON.parse(JSON.stringify(localColorConfig.value)),
      };
      await viewStore.updateView(props.viewId, { meta_json: nextMeta } as any);
      await viewStore.fetchViewRecords(props.baseId, props.tableId, props.viewId);
    } catch (err: any) {
      message.error(err?.data?.message || err?.message || t('pass2.saveColorFailed'));
    }
  };
  if (colorSaveTimer) clearTimeout(colorSaveTimer);
  if (immediate) {
    await run();
  } else {
    colorSaveTimer = setTimeout(run, 220);
  }
}

async function enterSelectFieldColorMode() {
  const defaultSf = singleSelectFields.value[0]?.id || null;
  localColorConfig.value = {
    mode: 'selectField',
    selectFieldId: defaultSf,
    rules: [],
  };
  await persistColorConfig(true);
}

async function onSelectFieldColorChange(fieldId: string) {
  localColorConfig.value = {
    mode: 'selectField',
    selectFieldId: fieldId,
    rules: [],
  };
  await persistColorConfig(true);
}

function makeDefaultColorRule(idx = 0): ViewColorConditionRule {
  const defaultSwatches = ['#DC043B', '#048A0E', '#166EE1', '#FFBA05', '#7C37EF', '#D54401'];
  const color = defaultSwatches[idx % defaultSwatches.length];
  const firstField = singleSelectFields.value[0] || props.fields[0];
  const firstOpts = firstField ? optionsForSelectFieldId(firstField.id) : [];
  return {
    id: `cr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    color,
    conjunction: 'and',
    conditions: [
      {
        fieldId: firstField?.id || '',
        op: 'eq',
        value: firstOpts[0]?.title ?? '',
      },
    ],
  };
}

async function enterConditionsColorMode() {
  const existingRules = localColorConfig.value.rules || [];
  const nextRules = existingRules.length > 0 ? existingRules : [makeDefaultColorRule(0)];
  localColorConfig.value = {
    mode: 'conditions',
    selectFieldId: null,
    rules: nextRules,
  };
  expandedColorRuleIds.value[nextRules[0].id] = true;
  await persistColorConfig(true);
}

async function clearColorConfig() {
  localColorConfig.value = { mode: 'none', selectFieldId: null, rules: [] };
  await persistColorConfig(true);
}

function isColorRuleExpanded(ruleId: string): boolean {
  return expandedColorRuleIds.value[ruleId] !== false;
}

function toggleColorRuleExpanded(ruleId: string) {
  expandedColorRuleIds.value[ruleId] = !isColorRuleExpanded(ruleId);
}

async function addConditionColorRule() {
  const rules = [...(localColorConfig.value.rules || [])];
  const created = makeDefaultColorRule(rules.length);
  rules.push(created);
  localColorConfig.value = { ...localColorConfig.value, mode: 'conditions', rules };
  expandedColorRuleIds.value[created.id] = true;
  await persistColorConfig(true);
}

async function removeConditionColorRule(rIdx: number) {
  const rules = [...(localColorConfig.value.rules || [])];
  rules.splice(rIdx, 1);
  if (rules.length === 0) {
    await clearColorConfig();
    return;
  }
  localColorConfig.value = { ...localColorConfig.value, rules };
  await persistColorConfig(true);
}

async function duplicateConditionColorRule(rIdx: number) {
  const rules = [...(localColorConfig.value.rules || [])];
  const src = rules[rIdx];
  if (!src) return;
  const copy: ViewColorConditionRule = {
    ...JSON.parse(JSON.stringify(src)),
    id: `cr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
  };
  rules.splice(rIdx + 1, 0, copy);
  localColorConfig.value = { ...localColorConfig.value, rules };
  expandedColorRuleIds.value[copy.id] = true;
  await persistColorConfig(true);
}

async function onPickRuleSwatch(rIdx: number, bgHex: string) {
  const rules = [...(localColorConfig.value.rules || [])];
  if (!rules[rIdx]) return;
  rules[rIdx] = { ...rules[rIdx], color: bgHex };
  localColorConfig.value = { ...localColorConfig.value, rules };
  activeSwatchRuleId.value = null;
  await persistColorConfig(true);
}

function onColorRuleDragStart(rIdx: number) {
  dragColorRuleIdx.value = rIdx;
}

async function onColorRuleDrop(targetIdx: number) {
  const fromIdx = dragColorRuleIdx.value;
  dragColorRuleIdx.value = null;
  dragOverColorRuleIdx.value = null;
  if (fromIdx === null || fromIdx === targetIdx) return;
  const rules = [...(localColorConfig.value.rules || [])];
  const [moved] = rules.splice(fromIdx, 1);
  rules.splice(targetIdx, 0, moved);
  localColorConfig.value = { ...localColorConfig.value, rules };
  await persistColorConfig(true);
}

async function updateRuleConjunction(rIdx: number, conj: 'and' | 'or') {
  const rules = [...(localColorConfig.value.rules || [])];
  if (!rules[rIdx]) return;
  rules[rIdx] = { ...rules[rIdx], conjunction: conj };
  localColorConfig.value = { ...localColorConfig.value, rules };
  await persistColorConfig(true);
}

function fieldById(fieldId?: string | null): FieldDto | null {
  if (!fieldId) return null;
  return props.fields.find((x) => x.id === fieldId) || null;
}

function isDateUidt(uidt?: string | null): boolean {
  return Boolean(
    uidt &&
      [UITypes.Date, UITypes.DateTime, UITypes.CreatedTime, UITypes.LastModifiedTime].includes(
        uidt as UITypes,
      ),
  );
}

function defaultEmptyValueForField(fieldId?: string | null): any {
  const f = fieldById(fieldId);
  if (f && isDateUidt(f.uidt)) return { mode: 'exact_date', date: '' };
  return '';
}

function defaultOpForField(fieldId?: string | null): string {
  return filterOpsForField(fieldId)[0]?.value || 'eq';
}

async function onColorClauseFieldChange(rIdx: number, cIdx: number, newFieldId: string) {
  await updateColorClause(rIdx, cIdx, {
    fieldId: newFieldId,
    op: defaultOpForField(newFieldId) as any,
    value: defaultEmptyValueForField(newFieldId),
  });
}

async function onColorClauseOpChange(rIdx: number, cIdx: number, newOp: string) {
  const clause = localColorConfig.value.rules?.[rIdx]?.conditions?.[cIdx];
  const f = fieldById(clause?.fieldId);
  const patch: Partial<ViewColorConditionClause> = { op: newOp as any };
  if (f && (f.uidt === UITypes.SingleSelect || f.uidt === UITypes.MultiSelect)) {
    const curVal = clause?.value;
    if ((newOp === 'anyOf' || newOp === 'notAnyOf') && !Array.isArray(curVal)) {
      patch.value = curVal ? [String(curVal)] : [];
    } else if ((newOp === 'eq' || newOp === 'neq') && Array.isArray(curVal)) {
      patch.value = curVal[0] ?? '';
    }
  }
  await updateColorClause(rIdx, cIdx, patch);
}

async function updateColorClause(
  rIdx: number,
  cIdx: number,
  patch: Partial<ViewColorConditionClause>,
) {
  const rules = [...(localColorConfig.value.rules || [])];
  const rule = rules[rIdx];
  if (!rule || !rule.conditions[cIdx]) return;
  const nextConds = [...rule.conditions];
  nextConds[cIdx] = { ...nextConds[cIdx], ...patch };
  rules[rIdx] = { ...rule, conditions: nextConds };
  localColorConfig.value = { ...localColorConfig.value, rules };
  await persistColorConfig(false);
}

async function addColorClause(rIdx: number) {
  const rules = [...(localColorConfig.value.rules || [])];
  const rule = rules[rIdx];
  if (!rule) return;
  const f = props.fields[0];
  rules[rIdx] = {
    ...rule,
    conditions: [
      ...rule.conditions,
      {
        fieldId: f?.id || '',
        op: defaultOpForField(f?.id) as any,
        value: defaultEmptyValueForField(f?.id),
      },
    ],
  };
  localColorConfig.value = { ...localColorConfig.value, rules };
  await persistColorConfig(true);
}

async function removeColorClause(rIdx: number, cIdx: number) {
  const rules = [...(localColorConfig.value.rules || [])];
  const rule = rules[rIdx];
  if (!rule || rule.conditions.length <= 1) return;
  const nextConds = [...rule.conditions];
  nextConds.splice(cIdx, 1);
  rules[rIdx] = { ...rule, conditions: nextConds };
  localColorConfig.value = { ...localColorConfig.value, rules };
  await persistColorConfig(true);
}

function summarizeColorRule(rule: ViewColorConditionRule): string {
  const first = rule.conditions?.[0];
  if (!first || !first.fieldId) return t('colorConfig.defineCondition');
  const f = fieldById(first.fieldId);
  const fName = f?.title || '';
  const opLabel = filterOpsForField(first.fieldId).find((o) => o.value === first.op)?.label || first.op;
  let valPart = '';
  if (!['isBlank', 'isNotBlank', 'isChecked', 'isUnchecked'].includes(first.op)) {
    if (f && isDateUidt(f.uidt)) {
      const parsed = parseConditionDateValue(first.value);
      if (parsed.mode === 'exact_date') {
        valPart = parsed.date ? ` ${parsed.date}` : '';
      } else if (parsed.mode === 'days_ago' || parsed.mode === 'days_from_now') {
        const dStr = parsed.days !== '' && parsed.days !== null && parsed.days !== undefined ? `${parsed.days} ` : '';
        valPart = ` ${dStr}${t(`conditionBuilder.date_${parsed.mode}`)}`;
      } else {
        valPart = ` ${t(`conditionBuilder.date_${parsed.mode}`)}`;
      }
    } else if (Array.isArray(first.value)) {
      valPart = first.value.length > 0 ? ` ${first.value.join(', ')}` : '';
    } else if (first.value !== null && first.value !== undefined && String(first.value) !== '') {
      valPart = ` ${first.value}`;
    }
  }
  const extra = rule.conditions.length > 1 ? ` (+${rule.conditions.length - 1})` : '';
  return `${t('colorConfig.whereLabel')} ${fName} ${opLabel}${valPart}${extra}`;
}

const aiFilterPrompt = ref('');
const runningAiFilter = ref(false);

async function applyInlineAiFilter() {
  const q = aiFilterPrompt.value.trim();
  if (!q) return;
  runningAiFilter.value = true;
  try {
    const api = useApi();
    const res = await api.post<{ logicalOp?: string; rules?: Array<{ fieldId?: string | null; op?: string; value?: any }> }>(
      `/api/v1/bases/${props.baseId}/tables/${props.tableId}/ai/filter`,
      { prompt: q },
    );
    const rules = (res?.rules || []).filter((r) => r.fieldId);
    if (rules.length === 0) {
      message.warning(t('pass2.aiFilterNoRules'));
      return;
    }
    for (const r of rules) {
      await viewStore.addFilter(props.baseId, props.tableId, props.viewId, {
        is_group: false,
        field_id: r.fieldId,
        comparison_op: r.op || 'eq',
        value_json: r.value,
        logical_op: res?.logicalOp === 'or' ? 'or' : 'and',
      });
    }
    aiFilterPrompt.value = '';
    message.success(t('pass2.aiFilterApplied', { count: rules.length }));
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || t('pass2.aiFilterFailed'));
  } finally {
    runningAiFilter.value = false;
  }
}

const filterOps = computed(() => [
  { value: 'eq', label: t('conditionBuilder.opEq') },
  { value: 'neq', label: t('conditionBuilder.opNeq') },
  { value: 'like', label: t('conditionBuilder.opContains') },
  { value: 'notLike', label: t('conditionBuilder.opNotContains') },
  { value: 'anyOf', label: t('conditionBuilder.opAnyOf') },
  { value: 'notAnyOf', label: t('conditionBuilder.opNotAnyOf') },
  { value: 'gt', label: '>' },
  { value: 'lt', label: '<' },
  { value: 'gte', label: '>=' },
  { value: 'lte', label: '<=' },
  { value: 'isBlank', label: t('conditionBuilder.opIsEmpty') },
  { value: 'isNotBlank', label: t('conditionBuilder.opIsNotEmpty') },
]);

function filterOpsForField(fieldId?: string | null) {
  const f = props.fields.find((x) => x.id === fieldId);
  if (!f) return filterOps.value;
  if (f.uidt === UITypes.Checkbox) {
    return [
      { value: 'isChecked', label: t('conditionBuilder.opIsChecked') },
      { value: 'isUnchecked', label: t('conditionBuilder.opIsUnchecked') },
    ];
  }
  if (f.uidt === UITypes.SingleSelect) {
    return [
      { value: 'eq', label: t('conditionBuilder.opEq') },
      { value: 'neq', label: t('conditionBuilder.opNeq') },
      { value: 'anyOf', label: t('conditionBuilder.opAnyOf') },
      { value: 'notAnyOf', label: t('conditionBuilder.opNotAnyOf') },
      { value: 'isBlank', label: t('conditionBuilder.opIsEmpty') },
      { value: 'isNotBlank', label: t('conditionBuilder.opIsNotEmpty') },
    ];
  }
  if (f.uidt === UITypes.MultiSelect) {
    return [
      { value: 'anyOf', label: t('conditionBuilder.opHasAnyOf') },
      { value: 'notAnyOf', label: t('conditionBuilder.opHasNoneOf') },
      { value: 'isBlank', label: t('conditionBuilder.opIsEmpty') },
      { value: 'isNotBlank', label: t('conditionBuilder.opIsNotEmpty') },
    ];
  }
  if (isDateUidt(f.uidt)) {
    return [
      { value: 'eq', label: t('conditionBuilder.opEq') },
      { value: 'isBefore', label: t('conditionBuilder.opIsBefore') },
      { value: 'isAfter', label: t('conditionBuilder.opIsAfter') },
      { value: 'isOnOrBefore', label: t('conditionBuilder.opIsOnOrBefore') },
      { value: 'isOnOrAfter', label: t('conditionBuilder.opIsOnOrAfter') },
      { value: 'isBlank', label: t('conditionBuilder.opIsEmpty') },
      { value: 'isNotBlank', label: t('conditionBuilder.opIsNotEmpty') },
    ];
  }
  if (
    [
      UITypes.Rating,
      UITypes.Number,
      UITypes.Decimal,
      UITypes.Currency,
      UITypes.Percent,
      UITypes.Duration,
      UITypes.AutoNumber,
      UITypes.Count,
      UITypes.Rollup,
      UITypes.Formula,
      UITypes.Year,
    ].includes(f.uidt as UITypes)
  ) {
    return [
      { value: 'eq', label: '=' },
      { value: 'neq', label: '≠' },
      { value: 'gt', label: '>' },
      { value: 'lt', label: '<' },
      { value: 'gte', label: '≥' },
      { value: 'lte', label: '≤' },
      { value: 'isBlank', label: t('conditionBuilder.opIsEmpty') },
      { value: 'isNotBlank', label: t('conditionBuilder.opIsNotEmpty') },
    ];
  }
  return [
    { value: 'like', label: t('conditionBuilder.opContains') },
    { value: 'notLike', label: t('conditionBuilder.opNotContains') },
    { value: 'eq', label: t('conditionBuilder.opEq') },
    { value: 'neq', label: t('conditionBuilder.opNeq') },
    { value: 'isBlank', label: t('conditionBuilder.opIsEmpty') },
    { value: 'isNotBlank', label: t('conditionBuilder.opIsNotEmpty') },
  ];
}

function aggOptionsForField(f: FieldDto) {
  if (f.uidt === UITypes.Checkbox) {
    return [
      { value: 'none', label: t('grid.summary.none') },
      { value: 'checked', label: t('grid.summary.checked') },
      { value: 'unchecked', label: t('grid.summary.unchecked') },
      { value: 'percent_checked', label: t('grid.summary.percent_checked') },
      { value: 'percent_unchecked', label: t('grid.summary.percent_unchecked') },
    ];
  }
  if (
    [
      UITypes.Date,
      UITypes.DateTime,
      UITypes.CreatedTime,
      UITypes.LastModifiedTime,
    ].includes(f.uidt as UITypes)
  ) {
    return [
      { value: 'none', label: t('grid.summary.none') },
      { value: 'empty', label: t('grid.summary.empty') },
      { value: 'filled', label: t('grid.summary.filled') },
      { value: 'earliest_date', label: t('grid.summary.earliest_date') },
      { value: 'latest_date', label: t('grid.summary.latest_date') },
      { value: 'date_range', label: t('grid.summary.date_range') },
    ];
  }
  if (
    [
      UITypes.Rating,
      UITypes.Number,
      UITypes.Decimal,
      UITypes.Currency,
      UITypes.Percent,
      UITypes.Duration,
      UITypes.AutoNumber,
      UITypes.Count,
      UITypes.Rollup,
      UITypes.Formula,
      UITypes.Year,
    ].includes(f.uidt as UITypes)
  ) {
    return [
      { value: 'none', label: t('grid.summary.none') },
      { value: 'empty', label: t('grid.summary.empty') },
      { value: 'filled', label: t('grid.summary.filled') },
      { value: 'sum', label: t('grid.summary.sum') },
      { value: 'avg', label: t('grid.summary.avg') },
      { value: 'median', label: t('grid.summary.median') },
      { value: 'min', label: t('grid.summary.min') },
      { value: 'max', label: t('grid.summary.max') },
      { value: 'range', label: t('grid.summary.range') },
    ];
  }
  return [
    { value: 'none', label: t('grid.summary.none') },
    { value: 'empty', label: t('grid.summary.empty') },
    { value: 'filled', label: t('grid.summary.filled') },
    { value: 'unique', label: t('grid.summary.unique') },
    { value: 'percent_empty', label: t('grid.summary.percent_empty') },
    { value: 'percent_filled', label: t('grid.summary.percent_filled') },
  ];
}

const enabledFilterCount = computed(
  () => viewStore.filters.filter((f) => f.is_enabled !== false && !f.is_group).length,
);
const enabledGroupCount = computed(
  () => viewStore.groups.filter((g) => g.is_enabled !== false).length,
);

function isSelectFieldId(fieldId?: string | null) {
  if (!fieldId) return false;
  const f = props.fields.find((fld) => fld.id === fieldId);
  return f?.uidt === UITypes.SingleSelect || f?.uidt === UITypes.MultiSelect;
}

function fieldName(fid?: string) {
  return props.fields.find((f) => f.id === fid)?.title || '';
}

function isFieldShown(fieldId: string) {
  const vf = viewStore.viewFields.find((x) => x.field_id === fieldId);
  return vf ? vf.show !== false : true;
}

function fieldAgg(fieldId: string) {
  return viewStore.viewFields.find((x) => x.field_id === fieldId)?.aggregation || 'none';
}

async function toggleFieldShow(fieldId: string, show: boolean) {
  await viewStore.updateViewField(props.viewId, fieldId, { show });
}

async function quickBatchRunAiField(field: FieldDto) {
  try {
    const api = useApi();
    const res = await api.post<any>(
      `/api/v1/bases/${props.baseId}/tables/${props.tableId}/fields/${field.id}/ai-batch-run`,
      { mode: 'empty_only', limit: 50 },
    );
    await viewStore.fetchViewRecords(props.baseId, props.tableId, props.viewId);
    message.success(
      `✨ ${field.title}: updated ${res?.updated ?? 0} / ${res?.processed ?? 0} rows (${res?.skipped ?? 0} skipped)`,
    );
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || t('pass2.batchAiFailed'));
  }
}

async function setFieldAgg(fieldId: string, aggregation: any) {
  await viewStore.updateViewField(props.viewId, fieldId, { aggregation });
  await viewStore.fetchViewRecords(props.baseId, props.tableId, props.viewId);
}

async function addSimpleFilter(isGroup: boolean) {
  const defaultFid = props.fields[0]?.id;
  await viewStore.addFilter(props.baseId, props.tableId, props.viewId, {
    is_group: isGroup,
    field_id: isGroup ? null : defaultFid,
    comparison_op: isGroup ? null : defaultOpForField(defaultFid),
    value_json: isGroup ? '' : defaultEmptyValueForField(defaultFid),
    logical_op: 'and',
  });
}

async function addChildFilter(parentGroupId: string) {
  const defaultFid = props.fields[0]?.id;
  await viewStore.addFilter(props.baseId, props.tableId, props.viewId, {
    parent_group_id: parentGroupId,
    is_group: false,
    field_id: defaultFid,
    comparison_op: defaultOpForField(defaultFid),
    value_json: defaultEmptyValueForField(defaultFid),
    logical_op: 'and',
  });
}

async function onFilterFieldChange(flt: any, newFieldId: string) {
  await updateFlt(flt.id, {
    field_id: newFieldId,
    comparison_op: defaultOpForField(newFieldId),
    value_json: defaultEmptyValueForField(newFieldId),
  });
}

async function onFilterOpChange(flt: any, newOp: string) {
  const f = fieldById(flt.field_id);
  const patch: Record<string, any> = { comparison_op: newOp };
  if (f && (f.uidt === UITypes.SingleSelect || f.uidt === UITypes.MultiSelect)) {
    const curVal = flt.value_json;
    if ((newOp === 'anyOf' || newOp === 'notAnyOf') && !Array.isArray(curVal)) {
      patch.value_json = curVal ? [String(curVal)] : [];
    } else if ((newOp === 'eq' || newOp === 'neq') && Array.isArray(curVal)) {
      patch.value_json = curVal[0] ?? '';
    }
  }
  await updateFlt(flt.id, patch);
}

async function updateFlt(id: string, patch: Record<string, any>) {
  await viewStore.updateFilter(props.baseId, props.tableId, props.viewId, id, patch);
}

async function removeFlt(id: string) {
  await viewStore.deleteFilter(props.baseId, props.tableId, props.viewId, id);
}

async function addGroupRule() {
  if (!props.fields[0]) return;
  await viewStore.addGroup(props.baseId, props.tableId, props.viewId, props.fields[0].id, 'asc');
}

async function updateGrp(id: string, patch: Record<string, any>) {
  await viewStore.updateGroup(props.baseId, props.tableId, props.viewId, id, patch);
}

async function removeGrp(id: string) {
  await viewStore.deleteGroup(props.baseId, props.tableId, props.viewId, id);
}

async function addSortRule() {
  if (!props.fields[0]) return;
  await viewStore.addSort(props.baseId, props.tableId, props.viewId, props.fields[0].id, 'asc');
}

async function updateSrt(id: string, patch: Record<string, any>) {
  await viewStore.updateSort(props.baseId, props.tableId, props.viewId, id, patch);
}

async function removeSrt(id: string) {
  await viewStore.deleteSort(props.baseId, props.tableId, props.viewId, id);
}

async function onHeightSelect(info: { key: string | number }) {
  try {
    await viewStore.updateView(props.viewId, { row_height: String(info.key) as any });
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || t('pass2.viewIsLocked'));
  }
}

async function toggleWrapHeaders(val: boolean) {
  try {
    const nextMeta = { ...((viewStore.activeView?.meta_json as any) || {}), wrapHeaders: val };
    await viewStore.updateView(props.viewId, { meta_json: nextMeta } as any);
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || t('pass2.updateHeaderWrapFailed'));
  }
}

async function toggleAutoSort(val: boolean) {
  try {
    const nextMeta = { ...((viewStore.activeView?.meta_json as any) || {}), autoSort: val };
    await viewStore.updateView(props.viewId, { meta_json: nextMeta } as any);
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || t('pass2.updateAutoSortFailed'));
  }
}

async function toggleViewBookmark() {
  if (!viewStore.activeView) return;
  const added = await baseStore.toggleBookmark({
    workspace_id: String(route.params.wid || '') || null,
    base_id: props.baseId,
    entity_type: 'view',
    entity_id: props.viewId,
    title: `${baseStore.activeTable?.title || ''} · ${viewStore.activeView.title}`,
  });
  message.success(added ? t('pass2.viewBookmarked') : t('pass2.bookmarkRemoved'));
}

async function onGovernanceAction(info: { key: string | number }) {
  const key = String(info.key);
  const wid = String(route.params.wid || '');
  if (key === 'copy-config') {
    copyTargetViewId.value = siblingViews.value[0]?.id;
    copyConfigModal.value = true;
  } else if (key === 'duplicate') {
    await baseStore.duplicateView(wid, props.baseId, props.viewId);
    message.success(t('pass2.viewDuplicated'));
  } else if (key === 'print') {
    if (import.meta.client) window.print();
  } else if (key === 'share') {
    uiStore.shareModalOpen = true;
  }
}

async function confirmCopyConfig() {
  if (!copyTargetViewId.value) return;
  try {
    const allChecked = Object.values(copyParts).every(Boolean);
    if (allChecked) {
      await baseStore.copyViewConfig(props.viewId, copyTargetViewId.value);
    } else {
      const api = useApi();
      const srcCfg = await api.request<any>(`/api/v1/views/${copyTargetViewId.value}/config`);
      if (copyParts.rowHeight && srcCfg?.view?.row_height) {
        await viewStore.updateView(props.viewId, {
          row_height: srcCfg.view.row_height,
          meta_json: {
            ...((viewStore.activeView?.meta_json as any) || {}),
            wrapHeaders: Boolean(srcCfg.view.meta_json?.wrapHeaders),
          },
        } as any);
      }
      if ((copyParts.visibleFields || copyParts.fieldOrder) && Array.isArray(srcCfg?.viewFields)) {
        for (const vf of srcCfg.viewFields) {
          const patch: Record<string, any> = {};
          if (copyParts.visibleFields) patch.show = vf.show !== false;
          if (copyParts.fieldOrder) patch.order_index = vf.order_index;
          if (Object.keys(patch).length > 0) {
            await viewStore.updateViewField(props.viewId, vf.field_id, patch).catch(() => {});
          }
        }
      }
      if (copyParts.filters && Array.isArray(srcCfg?.filters)) {
        for (const flt of srcCfg.filters) {
          await viewStore
            .addFilter(props.baseId, props.tableId, props.viewId, {
              field_id: flt.field_id,
              comparison_op: flt.comparison_op,
              value_json: flt.value_json,
              logical_op: flt.logical_op || 'and',
            })
            .catch(() => {});
        }
      }
      if (copyParts.groups && Array.isArray(srcCfg?.groups)) {
        for (const grp of srcCfg.groups) {
          await viewStore
            .addGroup(props.baseId, props.tableId, props.viewId, grp.field_id, grp.direction || 'asc')
            .catch(() => {});
        }
      }
      if (copyParts.sorts && Array.isArray(srcCfg?.sorts)) {
        for (const srt of srcCfg.sorts) {
          await viewStore
            .addSort(props.baseId, props.tableId, props.viewId, srt.field_id, srt.direction || 'asc')
            .catch(() => {});
        }
      }
      if (copyParts.colorRules && Array.isArray(srcCfg?.colorRules)) {
        for (const cr of srcCfg.colorRules) {
          await viewStore
            .addColorRule(props.baseId, props.tableId, props.viewId, {
              scope: cr.scope,
              target_field_id: cr.target_field_id,
              color_hex: cr.color_hex,
              condition_json: cr.condition_json,
            })
            .catch(() => {});
        }
      }
      await viewStore.refreshAll(props.baseId, props.tableId, props.viewId);
    }
    copyConfigModal.value = false;
    message.success(t('pass2.viewConfigCopied'));
  } catch (err: any) {
    message.error(err?.data?.message || t('pass2.viewConfigCopyFailed'));
  }
}

async function toggleAllFields(show: boolean) {
  for (const f of props.fields) {
    if (f.is_display_value && !show) continue;
    if (isFieldShown(f.id) !== show) {
      await toggleFieldShow(f.id, show);
    }
  }
}

async function deleteField(fieldId: string) {
  try {
    const api = useApi();
    await api.del(`/api/v1/fields/${fieldId}`);
    if (baseStore.currentBase) {
      await baseStore.loadBase(baseStore.currentBase.workspace_id, baseStore.currentBase.id);
    }
    await viewStore.fetchViewRecords(props.baseId, props.tableId, props.viewId);
    message.success(t('pass2.fieldDeleted'));
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || t('pass2.fieldDeleteFailed'));
  }
}
</script>
