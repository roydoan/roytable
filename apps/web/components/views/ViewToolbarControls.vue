<template>
  <div class="flex items-center justify-end gap-1.5 nc-no-scrollbar min-w-0 flex-1">
    <!-- 1. Hide Fields Popover (340px wide, 36px rows, 16px field icons + Hide all / Show all) -->
    <a-popover v-model:open="fieldsPopoverOpen" trigger="click" placement="bottomLeft">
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
                  :title="`Delete field '${f.title}'?`"
                  ok-text="Delete"
                  cancel-text="Cancel"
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
      <button type="button" class="nc-toolbar-btn">
        <Columns3 class="w-4 h-4" />
        <span>{{ $t('shell.toolbar.fields') }}</span>
      </button>
    </a-popover>

    <!-- 2. Filter Groups Popover (360px empty / 600px active + 36px inline ✨ AI bar) -->
    <a-popover v-model:open="uiStore.filterPopoverOpen" trigger="click" placement="bottomLeft">
      <template #content>
        <div
          class="space-y-3 p-1.5"
          :class="viewStore.filters.length === 0 ? 'w-[360px]' : 'w-[600px] max-w-[92vw]'"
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
              placeholder="✨ Ask RoyAI (e.g. Status is Done and Budget > 100)"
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

          <div v-else class="space-y-2 max-h-[260px] overflow-y-auto">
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
                style="width: 64px"
                :value="flt.logical_op"
                @change="(v: any) => updateFlt(flt.id, { logical_op: v })"
              >
                <a-select-option value="and">AND</a-select-option>
                <a-select-option value="or">OR</a-select-option>
              </a-select>
              <span v-else class="w-[64px] text-center opacity-60">Where</span>

              <template v-if="flt.is_group">
                <span class="flex-1 font-semibold text-[#166EE1]">Filter Group</span>
                <a-button size="small" @click="addChildFilter(flt.id)">+ Rule</a-button>
              </template>
              <template v-else>
                <a-select
                  size="small"
                  style="width: 120px"
                  :value="flt.field_id"
                  @change="(v: any) => updateFlt(flt.id, { field_id: v })"
                >
                  <a-select-option v-for="f in fields" :key="f.id" :value="f.id">
                    {{ f.title }}
                  </a-select-option>
                </a-select>

                <a-select
                  size="small"
                  style="width: 124px"
                  :value="flt.comparison_op"
                  @change="(v: any) => updateFlt(flt.id, { comparison_op: v })"
                >
                  <a-select-option v-for="op in filterOpsForField(flt.field_id)" :key="op.value" :value="op.value">
                    {{ op.label }}
                  </a-select-option>
                </a-select>

                <a-input
                  v-if="!['isBlank', 'isNotBlank', 'isChecked', 'isUnchecked'].includes(flt.comparison_op || '')"
                  size="small"
                  style="width: 112px"
                  :value="flt.value_json ?? ''"
                  placeholder="Value or $currentUser"
                  @change="(e: any) => updateFlt(flt.id, { value_json: e.target.value })"
                />
              </template>

              <a-button size="small" danger type="text" @click="removeFlt(flt.id)">×</a-button>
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
    <a-popover v-model:open="groupPopoverOpen" trigger="click" placement="bottomLeft">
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
    <a-popover v-model:open="sortPopoverOpen" trigger="click" placement="bottomLeft">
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
              <a-select-option value="asc">Asc</a-select-option>
              <a-select-option value="desc">Desc</a-select-option>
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

    <!-- 5. Row & Cell Colouring Popover (420px wide) -->
    <a-popover v-model:open="colorPopoverOpen" trigger="click" placement="bottomLeft">
      <template #content>
        <div class="w-[420px] max-w-[92vw] space-y-3 p-1.5">
          <div class="text-[13.5px] font-semibold">{{ $t('shell.toolbar.colour') }}</div>
          <div class="grid grid-cols-2 gap-1.5">
            <a-select v-model:value="colorScope" size="small">
              <a-select-option value="row">Row Colour</a-select-option>
              <a-select-option value="cell">Cell Colour</a-select-option>
            </a-select>
            <a-select v-model:value="colorFieldId" size="small" placeholder="Condition Field">
              <a-select-option v-for="f in fields" :key="f.id" :value="f.id">
                {{ f.title }}
              </a-select-option>
            </a-select>
          </div>
          <div class="flex gap-1.5">
            <a-input v-model:value="colorValue" size="small" placeholder="Equals value (e.g. Done)" />
            <input v-model="colorHex" type="color" class="w-8 h-6 border-0 cursor-pointer shrink-0" />
            <a-button size="small" type="primary" @click="addColor">+</a-button>
          </div>

          <div class="space-y-1 max-h-[160px] overflow-y-auto">
            <div
              v-for="rule in viewStore.colorRules"
              :key="rule.id"
              class="flex items-center justify-between px-2 py-1 rounded border text-xs"
              :style="{ borderColor: 'var(--nc-border-subtle)' }"
            >
              <span class="flex items-center gap-2 truncate">
                <span class="w-3.5 h-3.5 rounded-full shrink-0" :style="{ backgroundColor: rule.color_hex }" />
                <span>{{ rule.scope }}: {{ fieldName(rule.condition_json?.field_id) }} = {{ rule.condition_json?.value ?? (rule.condition_json as any)?.value_json }}</span>
              </span>
              <a-button size="small" danger type="text" @click="removeColor(rule.id)">×</a-button>
            </div>
          </div>
        </div>
      </template>
      <button
        type="button"
        class="nc-toolbar-btn"
        :style="
          viewStore.colorRules.length > 0
            ? { backgroundColor: 'var(--at-blue-light2)', color: '#1D1F25' }
            : {}
        "
      >
        <Palette class="w-4 h-4" />
        <span>{{ $t('shell.toolbar.colour') }}</span>
        <span v-if="viewStore.colorRules.length > 0" class="font-bold">{{ viewStore.colorRules.length }}</span>
      </button>
    </a-popover>

    <!-- 6. Record Height Popover (Short / Medium / Tall / Extra + Wrap headers toggle) -->
    <a-popover v-model:open="rowHeightPopoverOpen" trigger="click" placement="bottomLeft">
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

    <!-- 8. View Lock Type Switcher (Collaborative / Locked / Personal) -->
    <a-dropdown trigger="click">
      <button
        type="button"
        class="nc-toolbar-btn"
        :style="
          viewStore.activeView?.lock_type === 'locked'
            ? { backgroundColor: 'rgba(245, 158, 11, 0.16)', color: '#d97706' }
            : viewStore.activeView?.lock_type === 'personal'
              ? { backgroundColor: 'rgba(99, 102, 241, 0.16)', color: '#4f46e5' }
              : {}
        "
        :title="$t('phase3.governance.viewLockType')"
      >
        <Lock v-if="viewStore.activeView?.lock_type === 'locked'" class="w-4 h-4" />
        <User v-else-if="viewStore.activeView?.lock_type === 'personal'" class="w-4 h-4" />
        <Users v-else class="w-4 h-4" />
        <span class="hidden 2xl:inline">{{ $t(`grid.lockShort.${viewStore.activeView?.lock_type || 'collaborative'}`) }}</span>
      </button>
      <template #overlay>
        <a-menu @click="onLockTypeSelect">
          <a-menu-item key="collaborative">{{ $t('phase3.governance.collaborativeView') }}</a-menu-item>
          <a-menu-item key="locked">{{ $t('phase3.governance.lockedView') }}</a-menu-item>
          <a-menu-item key="personal">{{ $t('phase3.governance.personalView') }}</a-menu-item>
        </a-menu>
      </template>
    </a-dropdown>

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
          <a-select v-model:value="copyTargetViewId" style="width: 100%" placeholder="Select view">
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
  Columns3,
  Filter,
  Layers,
  Lock,
  MoreVertical,
  Palette,
  Rows3,
  Search,
  User,
  Users,
} from 'lucide-vue-next';
import { message } from 'ant-design-vue';
import { UITypes, type FieldDto } from '@nc/shared';
import { iconForFieldType } from '~/utils/fieldIcons';

const props = defineProps<{
  baseId: string;
  tableId: string;
  viewId: string;
  fields: FieldDto[];
}>();

defineEmits<{
  (e: 'collapse-all-groups'): void;
  (e: 'expand-all-groups'): void;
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
      uiStore.filterPopoverOpen = true;
    } else if (ev.type === 'open-group') {
      groupPopoverOpen.value = true;
    } else if (ev.type === 'open-sort') {
      sortPopoverOpen.value = true;
    } else if (ev.type === 'open-color') {
      colorPopoverOpen.value = true;
    } else if (ev.type === 'open-row-height') {
      rowHeightPopoverOpen.value = true;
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
    message.error(err?.data?.message || err?.message || 'Failed to copy filters');
  }
}

const siblingViews = computed(() =>
  (baseStore.activeTable?.views || []).filter((v) => v.id !== props.viewId),
);

const isBookmarked = computed(() =>
  baseStore.bookmarks.some((b) => b.entity_type === 'view' && b.entity_id === props.viewId),
);

const colorScope = ref<'row' | 'cell'>('row');
const colorFieldId = ref('');
const colorValue = ref('');
const colorHex = ref('#d4f7e0');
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
      message.warning('No matching filter rules could be parsed for this table');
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
    message.success(`Applied ${rules.length} AI filter rule(s)`);
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'AI filter failed');
  } finally {
    runningAiFilter.value = false;
  }
}

const filterOps = [
  { value: 'eq', label: 'is equal' },
  { value: 'neq', label: 'is not equal' },
  { value: 'like', label: 'contains' },
  { value: 'notLike', label: 'does not contain' },
  { value: 'anyOf', label: 'is any of' },
  { value: 'notAnyOf', label: 'is none of' },
  { value: 'gt', label: '>' },
  { value: 'lt', label: '<' },
  { value: 'gte', label: '>=' },
  { value: 'lte', label: '<=' },
  { value: 'isBlank', label: 'is empty' },
  { value: 'isNotBlank', label: 'is not empty' },
];

function filterOpsForField(fieldId?: string | null) {
  const f = props.fields.find((x) => x.id === fieldId);
  if (!f) return filterOps;
  if (f.uidt === UITypes.Checkbox) {
    return [
      { value: 'isChecked', label: 'is checked' },
      { value: 'isUnchecked', label: 'is unchecked' },
    ];
  }
  if (f.uidt === UITypes.SingleSelect) {
    return [
      { value: 'eq', label: 'is' },
      { value: 'neq', label: 'is not' },
      { value: 'anyOf', label: 'is any of' },
      { value: 'notAnyOf', label: 'is none of' },
      { value: 'isBlank', label: 'is empty' },
      { value: 'isNotBlank', label: 'is not empty' },
    ];
  }
  if (f.uidt === UITypes.MultiSelect) {
    return [
      { value: 'anyOf', label: 'has any of' },
      { value: 'notAnyOf', label: 'has none of' },
      { value: 'isBlank', label: 'is empty' },
      { value: 'isNotBlank', label: 'is not empty' },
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
      { value: 'eq', label: 'is' },
      { value: 'isBefore', label: 'is before' },
      { value: 'isAfter', label: 'is after' },
      { value: 'isOnOrBefore', label: 'is on or before' },
      { value: 'isOnOrAfter', label: 'is on or after' },
      { value: 'isBlank', label: 'is empty' },
      { value: 'isNotBlank', label: 'is not empty' },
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
      { value: 'isBlank', label: 'is empty' },
      { value: 'isNotBlank', label: 'is not empty' },
    ];
  }
  return [
    { value: 'like', label: 'contains' },
    { value: 'notLike', label: 'does not contain' },
    { value: 'eq', label: 'is' },
    { value: 'neq', label: 'is not' },
    { value: 'isBlank', label: 'is empty' },
    { value: 'isNotBlank', label: 'is not empty' },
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
    message.error(err?.data?.message || err?.message || 'Batch AI run failed');
  }
}

async function setFieldAgg(fieldId: string, aggregation: any) {
  await viewStore.updateViewField(props.viewId, fieldId, { aggregation });
  await viewStore.fetchViewRecords(props.baseId, props.tableId, props.viewId);
}

async function addSimpleFilter(isGroup: boolean) {
  await viewStore.addFilter(props.baseId, props.tableId, props.viewId, {
    is_group: isGroup,
    field_id: isGroup ? null : props.fields[0]?.id,
    comparison_op: isGroup ? null : 'eq',
    value_json: '',
    logical_op: 'and',
  });
}

async function addChildFilter(parentGroupId: string) {
  await viewStore.addFilter(props.baseId, props.tableId, props.viewId, {
    parent_group_id: parentGroupId,
    is_group: false,
    field_id: props.fields[0]?.id,
    comparison_op: 'eq',
    value_json: '',
    logical_op: 'and',
  });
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

async function addColor() {
  const fid = colorFieldId.value || props.fields[0]?.id;
  if (!fid) return;
  await viewStore.addColorRule(props.baseId, props.tableId, props.viewId, {
    scope: colorScope.value,
    target_field_id: colorScope.value === 'cell' ? fid : null,
    color_hex: colorHex.value,
    condition_json: { field_id: fid, comparison_op: 'eq', value: colorValue.value },
  });
  colorValue.value = '';
}

async function removeColor(id: string) {
  await viewStore.deleteColorRule(props.baseId, props.tableId, props.viewId, id);
}

async function onHeightSelect(info: { key: string | number }) {
  try {
    await viewStore.updateView(props.viewId, { row_height: String(info.key) as any });
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'View is locked');
  }
}

async function toggleWrapHeaders(val: boolean) {
  try {
    const nextMeta = { ...((viewStore.activeView?.meta_json as any) || {}), wrapHeaders: val };
    await viewStore.updateView(props.viewId, { meta_json: nextMeta } as any);
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Failed to update header wrapping');
  }
}

async function toggleAutoSort(val: boolean) {
  try {
    const nextMeta = { ...((viewStore.activeView?.meta_json as any) || {}), autoSort: val };
    await viewStore.updateView(props.viewId, { meta_json: nextMeta } as any);
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Failed to update auto-sort setting');
  }
}

async function onLockTypeSelect(info: { key: string | number }) {
  const nextLock = String(info.key) as 'collaborative' | 'locked' | 'personal';
  try {
    await viewStore.updateView(props.viewId, { lock_type: nextLock });
    const wid = String(route.params.wid || '');
    if (wid) await baseStore.loadBase(wid, props.baseId);
    message.success(`View mode set to ${nextLock}`);
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Failed to update lock mode');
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
  message.success(added ? 'View bookmarked' : 'Bookmark removed');
}

async function onGovernanceAction(info: { key: string | number }) {
  const key = String(info.key);
  const wid = String(route.params.wid || '');
  if (key === 'copy-config') {
    copyTargetViewId.value = siblingViews.value[0]?.id;
    copyConfigModal.value = true;
  } else if (key === 'duplicate') {
    await baseStore.duplicateView(wid, props.baseId, props.viewId);
    message.success('View duplicated');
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
    message.success('View configuration copied');
  } catch (err: any) {
    message.error(err?.data?.message || 'Failed to copy view configuration');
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
    message.success('Field deleted');
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Failed to delete field');
  }
}
</script>
