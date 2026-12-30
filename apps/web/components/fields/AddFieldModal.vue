<template>
  <Teleport to="body">
    <div
      v-if="uiStore.addFieldModalOpen"
      class="fixed inset-0 z-[1200]"
      :class="isAnchored ? 'bg-transparent' : 'bg-black/30 flex items-center justify-center p-4'"
      @mousedown.self="closePopover"
    >
      <div
        ref="popoverRef"
        class="nc-add-field-popover w-[400px] max-w-[calc(100vw-24px)] rounded-[8px] border flex flex-col overflow-hidden"
        :style="popoverContainerStyle"
        role="dialog"
        aria-modal="true"
        :aria-label="$t('fields.addField')"
        @mousedown.stop
      >
        <!-- STEP 1: Airtable-Exact Field Type Picker -->
        <template v-if="step === 'pick'">
          <!-- Search Header (38px input + leading Search + trailing Help) -->
          <div
            class="p-3 border-b shrink-0"
            :style="{ borderColor: 'var(--nc-border-subtle)' }"
          >
            <div
              class="h-[38px] px-3 rounded-[6px] border flex items-center gap-2 transition-colors focus-within:border-[#166EE1]"
              :style="{
                backgroundColor: 'var(--nc-bg-canvas)',
                borderColor: 'var(--nc-border-input)',
              }"
            >
              <Search class="w-4 h-4 shrink-0" :style="{ color: 'var(--nc-text-muted)' }" />
              <input
                ref="searchInputRef"
                v-model="searchQuery"
                type="text"
                class="flex-1 min-w-0 border-0 bg-transparent outline-none text-[13.5px]"
                :style="{ color: 'var(--nc-text-primary)' }"
                :placeholder="$t('fields.findFieldType')"
              />
              <button
                v-if="searchQuery"
                type="button"
                class="w-5 h-5 rounded border-0 bg-transparent flex items-center justify-center cursor-pointer opacity-60 hover:opacity-100"
                :style="{ color: 'var(--nc-text-muted)' }"
                @click="searchQuery = ''"
              >
                <X class="w-3.5 h-3.5" />
              </button>
              <HelpCircle
                v-else
                class="w-4 h-4 shrink-0 opacity-50"
                :style="{ color: 'var(--nc-text-muted)' }"
                :title="$t('fields.searchFieldType')"
              />
            </div>
          </div>

          <!-- Scrollable Picker Body -->
          <div ref="pickerBodyRef" class="flex-1 min-h-0 overflow-y-auto px-2.5 pt-3 pb-2.5 space-y-3">
            <!-- Section 1: RoyAI Field Agents (2-column compact grid) -->
            <div v-if="filteredAgents.length > 0" class="space-y-1.5">
              <div
                class="px-2 text-[12px] font-medium"
                :style="{ color: 'var(--nc-text-muted)' }"
              >
                {{ $t('fields.fieldAgentsSection') }}
              </div>
              <div class="grid grid-cols-2 gap-1">
                <button
                  v-for="ag in filteredAgents"
                  :key="ag.id"
                  type="button"
                  class="h-[36px] px-2.5 rounded-[6px] border-0 bg-transparent flex items-center gap-2 text-[13px] font-medium text-left cursor-pointer hover:bg-[var(--nc-hover-bg)] transition-colors"
                  :style="{ color: 'var(--nc-text-primary)' }"
                  @click="selectAgentPreset(ag)"
                >
                  <component
                    :is="ag.icon"
                    class="w-4 h-4 shrink-0"
                    :style="{ color: ag.color }"
                    :stroke-width="1.8"
                  />
                  <span class="truncate">{{ $t(ag.labelKey) }}</span>
                </button>
              </div>
            </div>

            <div
              v-if="filteredAgents.length > 0 && filteredStandardTypes.length > 0"
              class="border-t mx-1"
              :style="{ borderColor: 'var(--nc-border-subtle)' }"
            />

            <!-- Section 2: Standard Fields (All 38 field types with 16px left icons, 0 raw uidt strings) -->
            <div class="space-y-0.5 pt-0.5">
              <div
                class="px-2 pt-0.5 pb-1 text-[12px] font-medium leading-normal"
                :style="{ color: 'var(--nc-text-muted)' }"
              >
                {{ $t('fields.standardFieldsSection') }}
              </div>

              <button
                v-for="ft in filteredStandardTypes"
                :key="ft.uidt"
                type="button"
                class="nc-field-type-row w-full h-[36px] px-2.5 rounded-[6px] border-0 bg-transparent flex items-center justify-between gap-2 text-[13.5px] text-left cursor-pointer hover:bg-[var(--nc-hover-bg)] transition-colors"
                :style="{ color: 'var(--nc-text-primary)' }"
                @click="selectFieldType(ft.uidt)"
              >
                <span class="flex items-center gap-2.5 min-w-0">
                  <component
                    :is="iconForFieldType(ft.uidt)"
                    class="w-4 h-4 shrink-0"
                    :style="{ color: 'var(--nc-text-secondary)' }"
                    :stroke-width="1.75"
                  />
                  <span class="truncate">{{ $t(`fields.types.${ft.uidt}`) }}</span>
                </span>
                <ChevronRight
                  v-if="ft.uidt === UITypes.LinkToAnotherRecord"
                  class="w-4 h-4 shrink-0 opacity-50"
                />
              </button>

              <div
                v-if="filteredStandardTypes.length === 0 && filteredAgents.length === 0"
                class="py-8 text-center text-[13px]"
                :style="{ color: 'var(--nc-text-muted)' }"
              >
                {{ $t('fields.noMatchingFieldType') }}
              </div>
            </div>
          </div>
        </template>

        <!-- STEP 2: Inline Field Configuration Inside Same 400px Popover -->
        <template v-else>
          <div class="flex-1 min-h-0 overflow-y-auto p-4 space-y-3.5">
            <!-- Field Name Full-Width Input (36px tall, 14px text, auto-focused) -->
            <div>
              <label
                class="block text-[12px] font-medium mb-1"
                :style="{ color: 'var(--nc-text-secondary)' }"
              >
                {{ $t('fields.fieldName') }}
              </label>
              <input
                ref="nameInputRef"
                v-model="title"
                type="text"
                class="nc-field-name-input w-full h-[36px] px-3 rounded-[6px] border outline-none text-[14px] transition-colors focus:border-[#166EE1]"
                :style="{
                  backgroundColor: 'var(--nc-bg-canvas)',
                  borderColor: nameError ? '#ef4444' : 'var(--nc-border-input)',
                  color: 'var(--nc-text-primary)',
                }"
                :placeholder="uiStore.editingField ? $t(`fields.types.${uidt}`) : $t('fields.fieldNameOptional')"
                @input="nameError = ''"
                @keydown.enter.prevent="handleCreate"
              />
              <div
                v-if="nameError"
                class="nc-field-name-error mt-1 text-[11.5px] font-medium"
                style="color: #ef4444"
              >
                {{ nameError }}
              </div>
            </div>

            <!-- Selected Field Type Clickable Selector Bar (returns to Step 1 picker) -->
            <div>
              <label
                class="block text-[12px] font-medium mb-1"
                :style="{ color: 'var(--nc-text-secondary)' }"
              >
                {{ $t('fields.fieldType') }}
              </label>
              <button
                type="button"
                class="w-full h-[36px] px-3 rounded-[6px] border flex items-center justify-between gap-2 text-[13.5px] font-medium cursor-pointer hover:border-[#166EE1] transition-colors"
                :style="{
                  backgroundColor: 'var(--nc-bg-subtler)',
                  borderColor: 'var(--nc-border-subtle)',
                  color: 'var(--nc-text-primary)',
                }"
                :title="$t('fields.changeFieldType')"
                @click="openPickerStep"
              >
                <span class="flex items-center gap-2.5 min-w-0">
                  <component
                    :is="iconForFieldType(uidt)"
                    class="w-4 h-4 shrink-0"
                    :style="{ color: 'var(--nc-text-secondary)' }"
                    :stroke-width="1.75"
                  />
                  <span class="truncate">{{ $t(`fields.types.${uidt}`) }}</span>
                </span>
                <ChevronDown class="w-4 h-4 shrink-0 opacity-60" />
              </button>
            </div>

            <!-- SingleSelect / MultiSelect Pastel Options -->
            <div
              v-if="uidt === UITypes.SingleSelect || uidt === UITypes.MultiSelect"
              class="p-3 rounded-[8px] border space-y-2.5"
              :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-subtler)' }"
            >
              <div class="flex items-center justify-between gap-2">
                <span class="text-[12px] font-semibold">{{ $t('fields.selectOptions') }}</span>
                <a-button size="small" @click="alphabetizeOptions">{{ $t('contextMenu.alphabetize') }}</a-button>
              </div>
              <div class="nc-select-options-list space-y-1.5 max-h-[210px] overflow-y-auto">
                <div
                  v-for="(opt, idx) in selectOptions"
                  :key="idx"
                  :data-select-opt-idx="idx"
                  class="nc-select-option-row flex items-center gap-1.5 rounded-[6px] px-1 py-0.5 transition-all"
                  :style="{
                    opacity: dragOptIdx === idx ? 0.55 : 1,
                    backgroundColor: dragOptIdx === idx ? 'var(--nc-hover-bg)' : 'transparent',
                    borderTop: dragOptIdx !== null && dragOverOptIdx === idx && dragOptIdx > idx ? '2px solid #166EE1' : '2px solid transparent',
                    borderBottom: dragOptIdx !== null && dragOverOptIdx === idx && dragOptIdx < idx ? '2px solid #166EE1' : '2px solid transparent',
                  }"
                >
                  <span
                    class="nc-select-opt-handle cursor-grab active:cursor-grabbing opacity-45 hover:opacity-100 select-none text-xs px-1 py-1 touch-none"
                    title="Drag to reorder"
                    @pointerdown.prevent="startSelectOptionDrag(idx, $event)"
                  >
                    ⋮⋮
                  </span>
                  <a-popover
                    :open="openColorPickerIdx === idx"
                    trigger="click"
                    placement="bottomLeft"
                    :overlay-style="{ zIndex: 1350 }"
                    @open-change="(v: boolean) => { openColorPickerIdx = v ? idx : (openColorPickerIdx === idx ? null : openColorPickerIdx); }"
                  >
                    <template #content>
                      <FieldsColorPicker36
                        :model-value="opt.color"
                        :preview-text="opt.title"
                        @select="
                          (sw) => {
                            opt.color = sw.bg;
                            opt.textColor = sw.text;
                            openColorPickerIdx = null;
                          }
                        "
                      />
                    </template>
                    <button
                      type="button"
                      class="nc-color-swatch-trigger w-6 h-6 rounded-full border shrink-0 cursor-pointer flex items-center justify-center text-[10px] font-bold transition-transform hover:scale-105"
                      :style="{ backgroundColor: opt.color, color: opt.textColor, borderColor: 'rgba(0,0,0,0.12)' }"
                      @click.stop="openColorPickerIdx = openColorPickerIdx === idx ? null : idx"
                    >
                      ▾
                    </button>
                  </a-popover>
                  <input
                    :ref="(el) => setOptionInputRef(idx, el)"
                    v-model="opt.title"
                    type="text"
                    class="nc-select-opt-input flex-1 min-w-0 h-[28px] px-2.5 rounded-[5px] border outline-none text-[13px] transition-colors focus:border-[#166EE1]"
                    :style="{
                      backgroundColor: 'var(--nc-bg-canvas)',
                      borderColor: 'var(--nc-border-input)',
                      color: 'var(--nc-text-primary)',
                    }"
                    :placeholder="$t('fields4.optionLabelPlaceholder')"
                    @blur="onSelectOptionBlur(idx)"
                    @keydown.enter.prevent="addSelectOption"
                  />
                  <button
                    type="button"
                    class="nc-select-opt-delete w-6 h-6 rounded-[5px] border-0 bg-transparent opacity-55 hover:opacity-100 hover:bg-red-500/10 hover:text-red-500 cursor-pointer flex items-center justify-center text-[15px] leading-none shrink-0"
                    :title="$t('common.delete')"
                    @click="removeSelectOption(idx)"
                  >
                    ×
                  </button>
                </div>
              </div>
              <button
                type="button"
                class="nc-add-select-option-btn w-full h-[30px] px-2.5 rounded-[6px] border border-dashed bg-transparent hover:bg-[var(--nc-hover-bg)] text-[12.5px] font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
                :style="{ borderColor: 'var(--nc-border-input)', color: 'var(--nc-text-secondary)' }"
                @click="addSelectOption"
              >
                <span>+</span>
                <span>{{ $t('fields.addOption') }}</span>
              </button>
            </div>

            <!-- Checkbox Style Config (Airtable icon + 10 colors) -->
            <div
              v-else-if="uidt === UITypes.Checkbox"
              class="p-3 rounded-[8px] border space-y-2.5"
              :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-subtler)' }"
            >
              <label class="block text-xs font-semibold">{{ $t('contextMenu.checkboxStyle') }}</label>
              <div class="flex items-center gap-1.5">
                <button
                  v-for="ic in checkboxIcons"
                  :key="ic.key"
                  type="button"
                  class="w-8 h-8 rounded-[6px] border flex items-center justify-center text-sm cursor-pointer"
                  :style="
                    checkboxIcon === ic.key
                      ? { borderColor: '#166EE1', backgroundColor: 'var(--nc-bg-elevated)', color: checkboxColor }
                      : { borderColor: 'var(--nc-border-subtle)', backgroundColor: 'transparent', color: 'var(--nc-text-secondary)' }
                  "
                  @click="checkboxIcon = ic.key"
                >
                  {{ ic.glyph }}
                </button>
              </div>
              <div class="flex flex-wrap gap-1.5">
                <button
                  v-for="c in styleColorSwatches"
                  :key="c"
                  type="button"
                  class="w-6 h-6 rounded-full border-2 cursor-pointer"
                  :style="{
                    backgroundColor: c,
                    borderColor: checkboxColor === c ? 'var(--nc-text-primary)' : 'transparent',
                  }"
                  @click="checkboxColor = c"
                />
              </div>
            </div>

            <!-- Rating Style & Maximum (1-10) Config -->
            <div
              v-else-if="uidt === UITypes.Rating"
              class="p-3 rounded-[8px] border space-y-2.5"
              :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-subtler)' }"
            >
              <div class="grid grid-cols-2 gap-2.5">
                <div>
                  <label class="block text-xs font-semibold mb-1">{{ $t('contextMenu.ratingStyle') }}</label>
                  <div class="flex items-center gap-1">
                    <button
                      v-for="ic in ratingIcons"
                      :key="ic.key"
                      type="button"
                      class="w-7 h-7 rounded-[6px] border flex items-center justify-center text-sm cursor-pointer"
                      :style="
                        ratingIcon === ic.key
                          ? { borderColor: '#166EE1', backgroundColor: 'var(--nc-bg-elevated)', color: ratingColor }
                          : { borderColor: 'var(--nc-border-subtle)', backgroundColor: 'transparent', color: 'var(--nc-text-secondary)' }
                      "
                      @click="ratingIcon = ic.key"
                    >
                      {{ ic.glyph }}
                    </button>
                  </div>
                </div>
                <div>
                  <label class="block text-xs font-semibold mb-1">{{ $t('contextMenu.ratingMax') }}</label>
                  <a-select v-model:value="ratingMax" style="width: 100%" :dropdown-style="{ zIndex: 1350 }">
                    <a-select-option v-for="n in 10" :key="n" :value="n">{{ n }}</a-select-option>
                  </a-select>
                </div>
              </div>
              <div class="flex flex-wrap gap-1.5">
                <button
                  v-for="c in styleColorSwatches"
                  :key="c"
                  type="button"
                  class="w-6 h-6 rounded-full border-2 cursor-pointer"
                  :style="{
                    backgroundColor: c,
                    borderColor: ratingColor === c ? 'var(--nc-text-primary)' : 'transparent',
                  }"
                  @click="ratingColor = c"
                />
              </div>
            </div>

            <!-- LongText Rich Text Toggle -->
            <div
              v-else-if="uidt === UITypes.LongText"
              class="px-3 py-2.5 rounded-[8px] border flex items-center justify-between"
              :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-subtler)' }"
            >
              <span class="text-xs font-medium">{{ $t('contextMenu.enableRichText') }}</span>
              <a-switch v-model:checked="longTextRich" size="small" />
            </div>

            <!-- User / Collaborator Toggles -->
            <div
              v-else-if="uidt === UITypes.User"
              class="p-3 rounded-[8px] border space-y-2.5"
              :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-subtler)' }"
            >
              <div class="flex items-center justify-between">
                <span class="text-xs font-medium">{{ $t('contextMenu.allowMultipleUsers') }}</span>
                <a-switch v-model:checked="userAllowMultiple" size="small" />
              </div>
              <div class="flex items-center justify-between">
                <span class="text-xs font-medium">{{ $t('contextMenu.notifyUsers') }}</span>
                <a-switch v-model:checked="userNotify" size="small" />
              </div>
            </div>

            <!-- Number / Decimal Config -->
            <div
              v-else-if="uidt === UITypes.Number || uidt === UITypes.Decimal"
              class="p-3 rounded-[8px] border space-y-2.5"
              :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-subtler)' }"
            >
              <div>
                <label class="block text-xs font-semibold mb-1">{{ $t('contextMenu.precision') }}</label>
                <a-select v-model:value="numPrecision" style="width: 100%" :dropdown-style="{ zIndex: 1350 }">
                  <a-select-option v-for="p in precisionOptions" :key="p.value" :value="p.value">
                    {{ p.label }}
                  </a-select-option>
                </a-select>
              </div>
              <div class="flex items-center justify-between">
                <span class="text-xs font-medium">{{ $t('contextMenu.allowNegative') }}</span>
                <a-switch v-model:checked="numAllowNegative" size="small" />
              </div>
              <div class="flex items-center justify-between">
                <span class="text-xs font-medium">{{ $t('contextMenu.thousandsSeparator') }}</span>
                <a-switch v-model:checked="numThousandsSep" size="small" />
              </div>
            </div>

            <!-- Currency Config -->
            <div
              v-else-if="uidt === UITypes.Currency"
              class="p-3 rounded-[8px] border space-y-2.5"
              :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-subtler)' }"
            >
              <div class="grid grid-cols-2 gap-2">
                <div>
                  <label class="block text-xs font-semibold mb-1">{{ $t('contextMenu.currencySymbol') }}</label>
                  <a-input v-model:value="currencySymbolInput" size="small" placeholder="$" />
                </div>
                <div>
                  <label class="block text-xs font-semibold mb-1">{{ $t('contextMenu.precision') }}</label>
                  <a-select v-model:value="numPrecision" size="small" style="width: 100%" :dropdown-style="{ zIndex: 1350 }">
                    <a-select-option v-for="p in precisionOptions" :key="p.value" :value="p.value">
                      {{ p.label }}
                    </a-select-option>
                  </a-select>
                </div>
              </div>
              <div class="flex items-center gap-1.5">
                <button
                  v-for="sym in ['$', '₫', '€', '£', '¥']"
                  :key="sym"
                  type="button"
                  class="px-2.5 h-7 rounded-[6px] border text-xs font-semibold cursor-pointer"
                  :style="
                    currencySymbolInput === sym
                      ? { borderColor: '#166EE1', backgroundColor: 'var(--nc-bg-elevated)', color: '#166EE1' }
                      : { borderColor: 'var(--nc-border-subtle)', backgroundColor: 'transparent', color: 'var(--nc-text-secondary)' }
                  "
                  @click="
                    currencySymbolInput = sym;
                    numPrecision = sym === '₫' || sym === '¥' ? 0 : 2;
                  "
                >
                  {{ sym }}
                </button>
              </div>
              <div class="flex items-center justify-between">
                <span class="text-xs font-medium">{{ $t('contextMenu.allowNegative') }}</span>
                <a-switch v-model:checked="numAllowNegative" size="small" />
              </div>
            </div>

            <!-- Percent Config -->
            <div
              v-else-if="uidt === UITypes.Percent"
              class="p-3 rounded-[8px] border space-y-2.5"
              :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-subtler)' }"
            >
              <div>
                <label class="block text-xs font-semibold mb-1">{{ $t('contextMenu.precision') }}</label>
                <a-select v-model:value="numPrecision" style="width: 100%" :dropdown-style="{ zIndex: 1350 }">
                  <a-select-option v-for="p in precisionOptions" :key="p.value" :value="p.value">
                    {{ p.label }}
                  </a-select-option>
                </a-select>
              </div>
              <div class="flex items-center justify-between">
                <span class="text-xs font-medium">{{ $t('contextMenu.allowNegative') }}</span>
                <a-switch v-model:checked="numAllowNegative" size="small" />
              </div>
            </div>

            <!-- Duration Config -->
            <div
              v-else-if="uidt === UITypes.Duration"
              class="p-3 rounded-[8px] border space-y-2"
              :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-subtler)' }"
            >
              <label class="block text-xs font-semibold">{{ $t('contextMenu.durationFormat') }}</label>
              <a-select v-model:value="durationFormat" style="width: 100%" :dropdown-style="{ zIndex: 1350 }">
                <a-select-option value="h:mm">h:mm (e.g. 1:30)</a-select-option>
                <a-select-option value="h:mm:ss">h:mm:ss (e.g. 0:45:15)</a-select-option>
                <a-select-option value="h:mm:ss.S">h:mm:ss.S</a-select-option>
                <a-select-option value="h:mm:ss.SS">h:mm:ss.SS</a-select-option>
                <a-select-option value="h:mm:ss.SSS">h:mm:ss.SSS</a-select-option>
              </a-select>
            </div>

            <!-- Date / DateTime / CreatedTime / LastModifiedTime Config -->
            <div
              v-else-if="
                uidt === UITypes.Date ||
                uidt === UITypes.DateTime ||
                uidt === UITypes.CreatedTime ||
                uidt === UITypes.LastModifiedTime
              "
              class="p-3 rounded-[8px] border space-y-2.5"
              :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-subtler)' }"
            >
              <div
                v-if="uidt === UITypes.CreatedTime || uidt === UITypes.LastModifiedTime"
                class="text-[11.5px] opacity-75 pb-1"
              >
                {{ $t('contextMenu.systemTimeInfo') }}
              </div>
              <div>
                <label class="block text-xs font-semibold mb-1">{{ $t('contextMenu.dateFormat') }}</label>
                <a-select v-model:value="dateFormatOpt" style="width: 100%" :dropdown-style="{ zIndex: 1350 }">
                  <a-select-option value="local">Local</a-select-option>
                  <a-select-option value="friendly">Friendly (Dec 26, 2026)</a-select-option>
                  <a-select-option value="us">US (M/D/YYYY)</a-select-option>
                  <a-select-option value="european">European (D/M/YYYY)</a-select-option>
                  <a-select-option value="iso">ISO (YYYY-MM-DD)</a-select-option>
                </a-select>
              </div>
              <div class="flex items-center justify-between">
                <span class="text-xs font-medium">{{ $t('contextMenu.includeTime') }}</span>
                <a-switch v-model:checked="dateIncludeTime" size="small" />
              </div>
              <div v-if="dateIncludeTime">
                <label class="block text-xs font-semibold mb-1">{{ $t('contextMenu.timeFormat') }}</label>
                <a-select v-model:value="dateTimeFormatOpt" size="small" style="width: 100%" :dropdown-style="{ zIndex: 1350 }">
                  <a-select-option value="12h">12 hour (2:30 PM)</a-select-option>
                  <a-select-option value="24h">24 hour (14:30)</a-select-option>
                </a-select>
              </div>
              <div class="flex items-center justify-between">
                <span class="text-xs font-medium">{{ $t('contextMenu.useGmt') }}</span>
                <a-switch v-model:checked="dateUseGmt" size="small" />
              </div>
            </div>

            <!-- AutoNumber Read-Only Info -->
            <div
              v-else-if="uidt === UITypes.AutoNumber"
              class="p-3 rounded-[8px] border text-xs leading-relaxed"
              :style="{
                borderColor: 'var(--nc-border-subtle)',
                backgroundColor: 'var(--nc-bg-subtler)',
                color: 'var(--nc-text-secondary)',
              }"
            >
              {{ $t('contextMenu.autoNumberInfo') }}
            </div>

            <!-- LinkToAnotherRecord: 4-card Relation Selector -->
            <div
              v-else-if="uidt === UITypes.LinkToAnotherRecord"
              class="p-3 rounded-[8px] border space-y-3"
              :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-subtler)' }"
            >
              <div>
                <label class="block text-xs font-medium mb-1.5">{{ $t('fields.relationType') }}</label>
                <div class="grid grid-cols-4 gap-1.5">
                  <button
                    v-for="rt in relationTypes"
                    :key="rt.value"
                    type="button"
                    class="p-1.5 rounded-[6px] border text-center cursor-pointer text-xs font-medium"
                    :style="
                      relationType === rt.value
                        ? { borderColor: '#166EE1', backgroundColor: 'var(--nc-sidebar-active-bg)', color: '#166EE1' }
                        : { borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-elevated)', color: 'var(--nc-text-secondary)' }
                    "
                    @click="relationType = rt.value"
                  >
                    <div class="font-bold text-xs">{{ rt.badge }}</div>
                    <div class="text-[10px] truncate">{{ rt.label }}</div>
                  </button>
                </div>
              </div>
              <div>
                <label class="block text-xs font-medium mb-1">{{ $t('fields.targetTable') }}</label>
                <a-select
                  v-model:value="targetTableId"
                  style="width: 100%"
                  :dropdown-style="{ zIndex: 1350 }"
                >
                  <a-select-option
                    v-for="tbl in baseStore.tables"
                    :key="tbl.id"
                    :value="tbl.id"
                  >
                    {{ tbl.title }}
                  </a-select-option>
                </a-select>
              </div>
              <div class="flex items-center justify-between pt-0.5">
                <span class="text-xs font-medium">{{ $t('contextMenu.allowMultipleLinks') }}</span>
                <a-switch v-model:checked="linkAllowMultiple" size="small" />
              </div>
            </div>

            <!-- Lookup Config -->
            <div
              v-else-if="uidt === UITypes.Lookup"
              class="p-3 rounded-[8px] border space-y-2.5"
              :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-subtler)' }"
            >
              <div class="text-[11.5px] opacity-75">{{ $t('contextMenu.computedFieldInfo') }}</div>
              <div class="grid grid-cols-2 gap-2">
                <div>
                  <label class="block text-xs font-medium mb-1">{{ $t('fields.linkField') }}</label>
                  <a-select v-model:value="linkFieldId" style="width: 100%" :dropdown-style="{ zIndex: 1350 }">
                    <a-select-option v-for="lf in linkFields" :key="lf.id" :value="lf.id">
                      {{ lf.title }}
                    </a-select-option>
                  </a-select>
                </div>
                <div>
                  <label class="block text-xs font-medium mb-1">{{ $t('fields.lookupField') }}</label>
                  <a-select
                    v-if="linkedTargetFields.length > 0"
                    v-model:value="lookupFieldTitle"
                    style="width: 100%"
                    :dropdown-style="{ zIndex: 1350 }"
                  >
                    <a-select-option v-for="tf in linkedTargetFields" :key="tf.id" :value="tf.title">
                      {{ tf.title }}
                    </a-select-option>
                  </a-select>
                  <a-input v-else v-model:value="lookupFieldTitle" placeholder="Title" />
                </div>
              </div>
              <div class="grid grid-cols-2 gap-2">
                <div>
                  <label class="block text-xs font-medium mb-1">{{ $t('fields.sortRecords') }}</label>
                  <a-input v-model:value="lookupSortField" placeholder="Optional sort field" />
                </div>
                <div>
                  <label class="block text-xs font-medium mb-1">{{ $t('fields.limitItems') }}</label>
                  <a-input-number v-model:value="lookupLimit" :min="1" style="width: 100%" />
                </div>
              </div>
            </div>

            <!-- Rollup Config (All 10 Aggregates) -->
            <div
              v-else-if="uidt === UITypes.Rollup"
              class="p-3 rounded-[8px] border space-y-2.5"
              :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-subtler)' }"
            >
              <div class="grid grid-cols-2 gap-2">
                <div>
                  <label class="block text-xs font-medium mb-1">{{ $t('fields.linkField') }}</label>
                  <a-select v-model:value="linkFieldId" style="width: 100%" :dropdown-style="{ zIndex: 1350 }">
                    <a-select-option v-for="lf in linkFields" :key="lf.id" :value="lf.id">
                      {{ lf.title }}
                    </a-select-option>
                  </a-select>
                </div>
                <div>
                  <label class="block text-xs font-medium mb-1">{{ $t('fields.rollupField') }}</label>
                  <a-input v-model:value="rollupFieldTitle" placeholder="Hours" />
                </div>
              </div>
              <div>
                <label class="block text-xs font-medium mb-1">{{ $t('fields.aggregateFn') }}</label>
                <a-select v-model:value="rollupAggregate" style="width: 100%" :dropdown-style="{ zIndex: 1350 }">
                  <a-select-option v-for="agg in ROLLUP_AGGREGATES" :key="agg" :value="agg">
                    {{ agg }}
                  </a-select-option>
                </a-select>
              </div>
              <div v-if="rollupAggregate === 'formula'">
                <FieldsFormulaEditor
                  v-model="rollupFormula"
                  :available-fields="['values', rollupFieldTitle || 'Hours']"
                />
              </div>
              <div>
                <label class="block text-xs font-medium mb-1">{{ $t('contextMenu.outputFormat') }}</label>
                <a-select v-model:value="computedOutputFormat" size="small" style="width: 100%" :dropdown-style="{ zIndex: 1350 }">
                  <a-select-option value="auto">Auto</a-select-option>
                  <a-select-option value="number">Number</a-select-option>
                  <a-select-option value="currency">Currency ($)</a-select-option>
                  <a-select-option value="percent">Percent (%)</a-select-option>
                </a-select>
              </div>
            </div>

            <!-- Count Config -->
            <div
              v-else-if="uidt === UITypes.Count"
              class="p-3 rounded-[8px] border space-y-2"
              :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-subtler)' }"
            >
              <div class="text-[11.5px] opacity-75">{{ $t('contextMenu.computedFieldInfo') }}</div>
              <label class="block text-xs font-medium mb-1">{{ $t('fields.linkField') }}</label>
              <a-select v-model:value="linkFieldId" style="width: 100%" :dropdown-style="{ zIndex: 1350 }">
                <a-select-option v-for="lf in linkFields" :key="lf.id" :value="lf.id">
                  {{ lf.title }}
                </a-select-option>
              </a-select>
            </div>

            <!-- Formula Monaco Editor + Inline RoyAI Formula Helper + Formatting Two-Tab Header (P1-5) -->
            <div v-else-if="uidt === UITypes.Formula" class="space-y-3">
              <!-- Two-tab header: Formula | Formatting -->
              <div
                class="flex items-center gap-1 p-0.5 rounded-[7px] border"
                :style="{ backgroundColor: 'var(--nc-bg-subtler)', borderColor: 'var(--nc-border-subtle)' }"
              >
                <button
                  type="button"
                  class="flex-1 py-1.5 text-[12.5px] font-medium rounded-[5px] border-0 cursor-pointer transition-all"
                  :style="
                    formulaTab === 'formula'
                      ? { backgroundColor: 'var(--nc-bg-elevated)', color: '#166EE1', boxShadow: '0 1px 2px rgba(0,0,0,0.08)' }
                      : { backgroundColor: 'transparent', color: 'var(--nc-text-secondary)' }
                  "
                  @click="formulaTab = 'formula'"
                >
                  {{ $t('p1.formula.tabFormula') }}
                </button>
                <button
                  type="button"
                  class="flex-1 py-1.5 text-[12.5px] font-medium rounded-[5px] border-0 cursor-pointer transition-all"
                  :style="
                    formulaTab === 'formatting'
                      ? { backgroundColor: 'var(--nc-bg-elevated)', color: '#166EE1', boxShadow: '0 1px 2px rgba(0,0,0,0.08)' }
                      : { backgroundColor: 'transparent', color: 'var(--nc-text-secondary)' }
                  "
                  @click="formulaTab = 'formatting'"
                >
                  {{ $t('p1.formula.tabFormatting') }}
                </button>
              </div>

              <!-- Tab 1: Formula Editor + RoyAI -->
              <div v-if="formulaTab === 'formula'" class="space-y-2.5">
                <div class="flex items-center gap-1.5">
                  <a-input
                    v-model:value="aiFormulaPrompt"
                    size="small"
                    :placeholder="`✨ ${$t('fields4.aiFormulaPlaceholder')}`"
                    @press-enter="runInlineAiFormula"
                  />
                  <a-button size="small" type="primary" :loading="runningAiFormula" @click="runInlineAiFormula">
                    ✨ AI
                  </a-button>
                </div>
                <FieldsFormulaEditor v-model="formulaExpr" :available-fields="currentFieldNames" />
              </div>

              <!-- Tab 2: Formatting -->
              <div
                v-else
                class="p-3 rounded-[8px] border space-y-3"
                :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-subtler)' }"
              >
                <div>
                  <label class="block text-xs font-semibold mb-1">{{ $t('p1.formula.formatLabel') }}</label>
                  <a-select v-model:value="computedOutputFormat" size="small" style="width: 100%" :dropdown-style="{ zIndex: 1350 }">
                    <a-select-option value="auto">{{ $t('p1.formula.formatAuto') }}</a-select-option>
                    <a-select-option value="integer">{{ $t('p1.formula.formatInteger') }}</a-select-option>
                    <a-select-option value="decimal">{{ $t('p1.formula.formatDecimal') }}</a-select-option>
                    <a-select-option value="currency">{{ $t('p1.formula.formatCurrency') }}</a-select-option>
                    <a-select-option value="percent">{{ $t('p1.formula.formatPercent') }}</a-select-option>
                    <a-select-option value="duration">{{ $t('p1.formula.formatDuration') }}</a-select-option>
                    <a-select-option value="date">{{ $t('p1.formula.formatDate') }}</a-select-option>
                  </a-select>
                </div>

                <div v-if="computedOutputFormat === 'currency'" class="grid grid-cols-2 gap-2">
                  <div>
                    <label class="block text-xs font-medium mb-1">{{ $t('contextMenu.currencySymbol') }}</label>
                    <a-input v-model:value="currencySymbolInput" size="small" placeholder="$" />
                  </div>
                  <div>
                    <label class="block text-xs font-medium mb-1">{{ $t('contextMenu.precision') }}</label>
                    <a-select v-model:value="numPrecision" size="small" style="width: 100%" :dropdown-style="{ zIndex: 1350 }">
                      <a-select-option v-for="p in 9" :key="p - 1" :value="p - 1">{{ p - 1 }}</a-select-option>
                    </a-select>
                  </div>
                </div>

                <div v-else-if="computedOutputFormat === 'decimal' || computedOutputFormat === 'percent'">
                  <label class="block text-xs font-medium mb-1">{{ $t('contextMenu.precision') }}</label>
                  <a-select v-model:value="numPrecision" size="small" style="width: 100%" :dropdown-style="{ zIndex: 1350 }">
                    <a-select-option v-for="p in 9" :key="p - 1" :value="p - 1">{{ p - 1 }}</a-select-option>
                  </a-select>
                </div>

                <div v-else-if="computedOutputFormat === 'duration'">
                  <label class="block text-xs font-medium mb-1">{{ $t('contextMenu.durationFormat') }}</label>
                  <a-select v-model:value="durationFormat" size="small" style="width: 100%" :dropdown-style="{ zIndex: 1350 }">
                    <a-select-option value="h:mm">h:mm (1:23)</a-select-option>
                    <a-select-option value="h:mm:ss">h:mm:ss (1:23:45)</a-select-option>
                    <a-select-option value="h:mm:ss.S">h:mm:ss.S</a-select-option>
                  </a-select>
                </div>

                <div v-else-if="computedOutputFormat === 'date'">
                  <label class="block text-xs font-medium mb-1">{{ $t('contextMenu.dateFormat') }}</label>
                  <a-select v-model:value="dateFormatOpt" size="small" style="width: 100%" :dropdown-style="{ zIndex: 1350 }">
                    <a-select-option value="local">Local</a-select-option>
                    <a-select-option value="friendly">Friendly (Dec 26, 2026)</a-select-option>
                    <a-select-option value="us">US (12/26/2026)</a-select-option>
                    <a-select-option value="european">European (26/12/2026)</a-select-option>
                    <a-select-option value="iso">ISO (2026-12-26)</a-select-option>
                  </a-select>
                </div>

                <div
                  v-if="['integer', 'decimal', 'currency'].includes(computedOutputFormat)"
                  class="flex items-center justify-between text-xs pt-1"
                >
                  <span>{{ $t('contextMenu.thousandsSeparator') }}</span>
                  <a-switch v-model:checked="numThousandsSep" size="small" />
                </div>

                <div
                  class="px-2.5 py-1.5 rounded-[6px] border flex items-center justify-between text-xs"
                  :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-elevated)' }"
                >
                  <span class="opacity-65">{{ $t('p1.formula.preview') }}</span>
                  <span class="font-semibold tabular-nums">{{ formulaFormatPreview }}</span>
                </div>
              </div>
            </div>

            <!-- Button Config -->
            <div
              v-else-if="uidt === UITypes.Button"
              class="p-3 rounded-[8px] border space-y-2.5"
              :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-subtler)' }"
            >
              <div>
                <label class="block text-xs font-semibold mb-1">{{ $t('contextMenu.buttonLabel') }}</label>
                <a-input v-model:value="buttonLabelInput" size="small" :placeholder="$t('fields4.buttonLabelPlaceholder')" />
              </div>
              <div>
                <label class="block text-xs font-semibold mb-1">{{ $t('contextMenu.buttonAction') }}</label>
                <a-select v-model:value="buttonActionInput" size="small" style="width: 100%" :dropdown-style="{ zIndex: 1350 }">
                  <a-select-option value="open_url">{{ $t('fields4.openUrl') }}</a-select-option>
                  <a-select-option value="run_ai">{{ $t('fields4.runAiPrompt') }}</a-select-option>
                  <a-select-option value="trigger_workflow">{{ $t('fields4.triggerWorkflow') }}</a-select-option>
                </a-select>
              </div>
              <div>
                <label class="block text-xs font-semibold mb-1">{{ $t('contextMenu.buttonTarget') }}</label>
                <a-input v-model:value="buttonTargetInput" size="small" placeholder="https://example.com/{Title}" />
              </div>
              <div>
                <label class="block text-xs font-semibold mb-1">{{ $t('contextMenu.buttonColor') }}</label>
                <div class="flex flex-wrap gap-1.5">
                  <button
                    v-for="c in styleColorSwatches"
                    :key="c"
                    type="button"
                    class="w-6 h-6 rounded-full border-2 cursor-pointer"
                    :style="{
                      backgroundColor: c,
                      borderColor: buttonColorInput === c ? 'var(--nc-text-primary)' : 'transparent',
                    }"
                    @click="buttonColorInput = c"
                  />
                </div>
              </div>
            </div>

            <!-- Barcode / QR Code Config -->
            <div
              v-else-if="uidt === UITypes.Barcode || uidt === UITypes.QrCode"
              class="p-3 rounded-[8px] border space-y-2"
              :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-subtler)' }"
            >
              <label class="block text-xs font-semibold">{{ $t('contextMenu.barcodeFormat') }}</label>
              <a-select v-model:value="barcodeFormatInput" size="small" style="width: 100%" :dropdown-style="{ zIndex: 1350 }">
                <a-select-option value="code128">Code 128</a-select-option>
                <a-select-option value="ean13">EAN-13</a-select-option>
                <a-select-option value="upc">UPC</a-select-option>
                <a-select-option value="qr">QR Code</a-select-option>
              </a-select>
            </div>

            <!-- Time Config -->
            <div
              v-else-if="uidt === UITypes.Time"
              class="p-3 rounded-[8px] border space-y-2"
              :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-subtler)' }"
            >
              <label class="block text-xs font-semibold">{{ $t('contextMenu.timeFormat') }}</label>
              <a-select v-model:value="dateTimeFormatOpt" size="small" style="width: 100%" :dropdown-style="{ zIndex: 1350 }">
                <a-select-option value="24h">24 hour (14:30)</a-select-option>
                <a-select-option value="12h">12 hour (2:30 PM)</a-select-option>
              </a-select>
            </div>

            <!-- CreatedBy / LastModifiedBy / UUID Read-Only System Note -->
            <div
              v-else-if="uidt === UITypes.CreatedBy || uidt === UITypes.LastModifiedBy || uidt === UITypes.UUID"
              class="p-3 rounded-[8px] border text-xs leading-relaxed"
              :style="{
                borderColor: 'var(--nc-border-subtle)',
                backgroundColor: 'var(--nc-bg-subtler)',
                color: 'var(--nc-text-secondary)',
              }"
            >
              {{ uidt === UITypes.UUID ? $t('contextMenu.systemTimeInfo') : $t('contextMenu.systemUserInfo') }}
            </div>

            <!-- Attachment Config -->
            <div
              v-else-if="uidt === UITypes.Attachment"
              class="p-3 rounded-[8px] border space-y-2"
              :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-subtler)' }"
            >
              <div class="flex items-center justify-between">
                <span class="text-xs font-medium">{{ $t('contextMenu.showThumbnails') }}</span>
                <a-switch v-model:checked="attachmentShowThumbs" size="small" />
              </div>
              <div class="text-[11.5px] opacity-75">✨ {{ $t('contextMenu.attachmentOcrHint') }}</div>
            </div>

            <!-- RoyAI Field Agent Config (for SingleLineText / LongText / SingleSelect with AI preset) -->
            <div
              v-if="
                uidt === UITypes.SingleLineText ||
                uidt === UITypes.LongText ||
                aiAgentEnabled
              "
              class="p-3 rounded-[8px] border space-y-2.5"
              :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-subtler)' }"
            >
              <div class="flex items-center justify-between">
                <span class="text-xs font-semibold flex items-center gap-1.5">
                  <Sparkles class="w-3.5 h-3.5 text-[#7c3aed]" />
                  <span>{{ $t('phase7.nocoAi.fieldAgentTitle') }}</span>
                </span>
                <a-switch v-model:checked="aiAutoRun" size="small" />
              </div>
              <div class="text-[11px] opacity-70 flex items-center justify-between">
                <span>{{ $t('phase7.nocoAi.fieldAgentPrompt') }}</span>
                <span>{{ $t('phase7.nocoAi.fieldAgentAutoRun') }}</span>
              </div>
              <a-textarea
                v-model:value="aiFieldPrompt"
                :rows="2"
                size="small"
                :placeholder="$t('phase7.nocoAi.fieldAgentPromptPlaceholder')"
              />
              <div v-if="currentFieldNames.length > 0" class="flex flex-wrap gap-1">
                <button
                  v-for="fn in currentFieldNames.slice(0, 8)"
                  :key="fn"
                  type="button"
                  class="px-1.5 py-0.5 rounded text-[10.5px] font-mono border cursor-pointer hover:border-[#166EE1]"
                  :style="{
                    backgroundColor: 'var(--nc-bg-elevated)',
                    borderColor: 'var(--nc-border-subtle)',
                    color: 'var(--nc-text-primary)',
                  }"
                  @click="aiFieldPrompt = `${aiFieldPrompt}${aiFieldPrompt ? ' ' : ''}{${fn}}`"
                >
                  {{ '{' + fn + '}' }}
                </button>
              </div>
            </div>

            <!-- Unique Toggle + Default Value -->
            <div
              v-if="
                ![
                  UITypes.AutoNumber,
                  UITypes.CreatedTime,
                  UITypes.LastModifiedTime,
                  UITypes.LinkToAnotherRecord,
                  UITypes.Lookup,
                  UITypes.Rollup,
                  UITypes.Count,
                  UITypes.Formula,
                  UITypes.Attachment,
                  UITypes.Button,
                  UITypes.CreatedBy,
                  UITypes.LastModifiedBy,
                  UITypes.UUID,
                ].includes(uidt)
              "
              class="grid grid-cols-2 gap-2.5 pt-1"
            >
              <div
                class="flex items-center justify-between px-2.5 py-1.5 rounded-[6px] border"
                :style="{ borderColor: 'var(--nc-border-subtle)' }"
              >
                <span class="text-xs font-medium truncate">{{ $t('fields.uniqueOnly') }}</span>
                <a-switch v-model:checked="isUnique" size="small" />
              </div>
              <a-input v-model:value="defaultValue" :placeholder="$t('fields.defaultValue')" />
            </div>

            <div class="pt-1">
              <a-input
                v-model:value="fieldDescription"
                size="small"
                :placeholder="$t('contextMenu.fieldDescription')"
              />
            </div>
          </div>

          <!-- Sticky Bottom Footer (34px Cancel & #166EE1 Create/Save field) -->
          <div
            class="px-4 py-3 border-t flex items-center justify-end gap-2 shrink-0"
            :style="{
              borderColor: 'var(--nc-border-subtle)',
              backgroundColor: 'var(--nc-bg-elevated)',
            }"
          >
            <button
              type="button"
              class="h-[34px] px-3.5 rounded-[6px] border bg-transparent text-[13px] font-medium cursor-pointer hover:bg-[var(--nc-hover-bg)]"
              :style="{ borderColor: 'var(--nc-border-subtle)', color: 'var(--nc-text-primary)' }"
              @click="closePopover"
            >
              {{ $t('common.cancel') }}
            </button>
            <button
              type="button"
              class="h-[34px] px-4 rounded-[6px] border-0 text-white text-[13px] font-semibold cursor-pointer transition-opacity hover:opacity-90 disabled:opacity-50"
              :style="{ backgroundColor: '#166EE1', boxShadow: 'var(--elevation-low)' }"
              :disabled="saving"
              @click="handleCreate(false)"
            >
              {{ saving ? '...' : uiStore.editingField ? $t('common.save') : $t('fields.createFieldBtn') }}
            </button>
          </div>
        </template>
      </div>
    </div>

    <!-- Airtable-Style Incompatible Field Type Change Confirmation Modal -->
    <div
      v-if="showTypeChangeConfirm"
      class="nc-field-type-warning-backdrop fixed inset-0 z-[1500] flex items-center justify-center p-4"
      style="background-color: rgba(15, 23, 42, 0.48); backdrop-filter: blur(2px)"
      @mousedown.self="showTypeChangeConfirm = false"
    >
      <div
        class="nc-field-type-warning-modal w-full max-w-[460px] rounded-[12px] border p-5 space-y-4"
        :style="{
          backgroundColor: 'var(--nc-bg-elevated)',
          borderColor: 'var(--nc-border-subtle)',
          boxShadow: 'var(--elevation-high)',
          color: 'var(--nc-text-primary)',
        }"
        @mousedown.stop
      >
        <div class="flex items-start gap-3">
          <div
            class="w-10 h-10 rounded-full flex items-center justify-center shrink-0"
            style="background-color: rgba(245, 158, 11, 0.14); color: #D97706"
          >
            <AlertTriangle class="w-5 h-5" :stroke-width="2" />
          </div>
          <div class="space-y-1.5 min-w-0">
            <h3 class="text-[15px] font-semibold leading-snug m-0" :style="{ color: 'var(--nc-text-primary)' }">
              {{ $t('fieldTypeChange.title') }}
            </h3>
            <p class="text-[13px] leading-relaxed m-0" :style="{ color: 'var(--nc-text-secondary)' }">
              {{ $t('fieldTypeChange.note') }}
            </p>
          </div>
        </div>
        <div class="flex items-center justify-end gap-2 pt-2 border-t" :style="{ borderColor: 'var(--nc-border-subtle)' }">
          <button
            type="button"
            class="nc-type-warning-back-btn h-[34px] px-3.5 rounded-[6px] border bg-transparent text-[13px] font-medium cursor-pointer hover:bg-[var(--nc-hover-bg)]"
            :style="{ borderColor: 'var(--nc-border-subtle)', color: 'var(--nc-text-primary)' }"
            @click="showTypeChangeConfirm = false"
          >
            {{ $t('fieldTypeChange.backToConfig') }}
          </button>
          <button
            type="button"
            class="nc-type-warning-confirm-btn h-[34px] px-4 rounded-[6px] border-0 text-white text-[13px] font-semibold cursor-pointer transition-opacity hover:opacity-90 disabled:opacity-50"
            :style="{ backgroundColor: '#166EE1', boxShadow: 'var(--elevation-low)' }"
            :disabled="saving"
            @click="confirmTypeChange"
          >
            {{ saving ? '...' : $t('fieldTypeChange.confirmChange') }}
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import {
  AlertTriangle,
  AlignLeft,
  ArrowLeftRight,
  Braces,
  Calculator,
  Calendar,
  CalendarClock,
  CalendarPlus,
  CalendarRange,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  CircleChevronDown,
  Clock,
  Clock3,
  DollarSign,
  FileSearch,
  Fingerprint,
  Hash,
  HelpCircle,
  History,
  Layers,
  Link,
  ListChecks,
  ListOrdered,
  Mail,
  MapPin,
  MousePointerClick,
  Palette,
  Paperclip,
  Percent,
  Phone,
  QrCode,
  ScanBarcode,
  Search,
  Shapes,
  Sigma,
  Sparkles,
  Star,
  Tags,
  Type,
  User,
  UserCog,
  UserPlus,
  Wand2,
  X,
} from 'lucide-vue-next';
import {
  FIELD_TYPE_CATALOG,
  ROLLUP_AGGREGATES,
  UITypes,
  type RelationType,
  type RollupAggregate,
} from '@nc/shared';
import { AIRTABLE_LIGHT2_PILLS } from '~/utils/cellFormat';
import { message } from 'ant-design-vue';

const uiStore = useUiStore();
const baseStore = useBaseStore();
const route = useRoute();
const { t } = useI18n();

const popoverRef = ref<HTMLElement | null>(null);
const searchInputRef = ref<HTMLInputElement | null>(null);
const nameInputRef = ref<HTMLInputElement | null>(null);

const step = ref<'pick' | 'config'>('pick');
const searchQuery = ref('');

const title = ref('');
const nameError = ref('');
const dragOptIdx = ref<number | null>(null);
const dragOverOptIdx = ref<number | null>(null);
const fieldDescription = ref('');
const uidt = ref<UITypes>(UITypes.SingleLineText);
const isUnique = ref(false);
const defaultValue = ref('');
const saving = ref(false);
const showTypeChangeConfirm = ref(false);

function isIncompatibleTypeConversion(fromUidt: string, toUidt: string): boolean {
  if (fromUidt === toUidt) return false;
  const textFamily = new Set<string>([
    UITypes.SingleLineText,
    UITypes.LongText,
    UITypes.Email,
    UITypes.URL,
    UITypes.PhoneNumber,
    UITypes.SingleSelect,
    UITypes.Barcode,
    UITypes.QrCode,
  ]);
  const numFamily = new Set<string>([
    UITypes.Number,
    UITypes.Decimal,
    UITypes.Currency,
    UITypes.Percent,
    UITypes.Duration,
    UITypes.Rating,
    UITypes.Year,
  ]);
  if (toUidt === UITypes.Attachment || fromUidt === UITypes.Attachment) return true;
  if (textFamily.has(fromUidt) && textFamily.has(toUidt)) return false;
  if (numFamily.has(fromUidt) && numFamily.has(toUidt)) return false;
  return true;
}

async function confirmTypeChange() {
  showTypeChangeConfirm.value = false;
  await handleCreate(true);
}

const checkboxIcon = ref('check');
const checkboxColor = ref('rgb(4, 138, 14)');
const ratingIcon = ref('star');
const ratingColor = ref('#f59e0b');
const ratingMax = ref(5);
const longTextRich = ref(false);
const userAllowMultiple = ref(false);
const userNotify = ref(false);

const numPrecision = ref(0);
const numAllowNegative = ref(true);
const numThousandsSep = ref(true);
const currencySymbolInput = ref('$');
const durationFormat = ref('h:mm');
const dateFormatOpt = ref('iso');
const dateIncludeTime = ref(false);
const dateTimeFormatOpt = ref('24h');
const dateUseGmt = ref(false);
const linkAllowMultiple = ref(true);
const computedOutputFormat = ref('auto');
const attachmentShowThumbs = ref(true);
const buttonLabelInput = ref('Open');
const buttonActionInput = ref('open_url');
const buttonTargetInput = ref('');
const buttonColorInput = ref('#166EE1');
const barcodeFormatInput = ref('code128');

const precisionOptions = [
  { value: 0, label: '1 (Integer)' },
  { value: 1, label: '1.0' },
  { value: 2, label: '1.00' },
  { value: 3, label: '1.000' },
  { value: 4, label: '1.0000' },
  { value: 5, label: '1.00000' },
  { value: 6, label: '1.000000' },
  { value: 7, label: '1.0000000' },
  { value: 8, label: '1.00000000' },
];

const checkboxIcons = [
  { key: 'check', glyph: '✓' },
  { key: 'star', glyph: '★' },
  { key: 'heart', glyph: '♥' },
  { key: 'thumbsUp', glyph: '👍' },
  { key: 'flag', glyph: '⚑' },
];
const ratingIcons = [
  { key: 'star', glyph: '★' },
  { key: 'heart', glyph: '♥' },
  { key: 'thumbsUp', glyph: '👍' },
  { key: 'flag', glyph: '⚑' },
  { key: 'dot', glyph: '●' },
];
const styleColorSwatches = [
  'rgb(4, 138, 14)',
  '#166EE1',
  '#f59e0b',
  '#dc2626',
  '#ea580c',
  '#7c3aed',
  '#db2777',
  '#0d9488',
  '#0891b2',
  '#64748b',
];

function alphabetizeOptions() {
  selectOptions.value = [...selectOptions.value].sort((a, b) =>
    a.title.localeCompare(b.title),
  );
}

function startSelectOptionDrag(fromIdx: number, ev: PointerEvent) {
  dragOptIdx.value = fromIdx;
  dragOverOptIdx.value = fromIdx;
  const container = (ev.currentTarget as HTMLElement | null)?.closest('.nc-select-options-list');

  const onMove = (e: PointerEvent) => {
    if (!container) return;
    const rows = Array.from(container.querySelectorAll<HTMLElement>('[data-select-opt-idx]'));
    let bestIdx = dragOverOptIdx.value ?? fromIdx;
    for (const row of rows) {
      const rect = row.getBoundingClientRect();
      if (e.clientY >= rect.top && e.clientY <= rect.bottom) {
        bestIdx = Number(row.dataset.selectOptIdx);
        break;
      }
      if (e.clientY < rect.top) {
        bestIdx = Number(row.dataset.selectOptIdx);
        break;
      }
      bestIdx = Number(row.dataset.selectOptIdx);
    }
    dragOverOptIdx.value = bestIdx;
  };

  const onUp = () => {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    const toIdx = dragOverOptIdx.value;
    if (dragOptIdx.value !== null && toIdx !== null && dragOptIdx.value !== toIdx) {
      const next = [...selectOptions.value];
      const [moved] = next.splice(dragOptIdx.value, 1);
      next.splice(toIdx, 0, moved);
      selectOptions.value = next;
    }
    dragOptIdx.value = null;
    dragOverOptIdx.value = null;
  };

  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
}

const selectOptions = ref<Array<{ title: string; color: string; textColor: string }>>([
  { title: 'Todo', color: AIRTABLE_LIGHT2_PILLS[0], textColor: '#1D1F25' },
  { title: 'In Progress', color: AIRTABLE_LIGHT2_PILLS[4], textColor: '#1D1F25' },
  { title: 'Done', color: AIRTABLE_LIGHT2_PILLS[3], textColor: '#1D1F25' },
]);

const relationType = ref<RelationType>('bt');
const targetTableId = ref<string>('');
const linkFieldId = ref<string>('');
const lookupFieldTitle = ref('Title');
const lookupSortField = ref('');
const lookupLimit = ref<number | undefined>(undefined);
const rollupFieldTitle = ref('Hours');
const rollupAggregate = ref<RollupAggregate>('sum');
const rollupFormula = ref('SUM({values})');
const formulaExpr = ref('');
const formulaTab = ref<'formula' | 'formatting'>('formula');
const aiFormulaPrompt = ref('');

const formulaFormatPreview = computed(() => {
  switch (computedOutputFormat.value) {
    case 'integer':
      return numThousandsSep.value ? '1,235' : '1235';
    case 'decimal': {
      const n = 1234.5678;
      return n.toLocaleString(undefined, {
        useGrouping: numThousandsSep.value,
        minimumFractionDigits: numPrecision.value,
        maximumFractionDigits: numPrecision.value,
      });
    }
    case 'currency': {
      const sym = currencySymbolInput.value || '$';
      const n = 1234.5;
      return `${sym}${n.toLocaleString(undefined, {
        useGrouping: numThousandsSep.value,
        minimumFractionDigits: numPrecision.value,
        maximumFractionDigits: numPrecision.value,
      })}`;
    }
    case 'percent':
      return `${(42.5).toFixed(numPrecision.value)}%`;
    case 'duration':
      return durationFormat.value === 'h:mm' ? '1:23' : '1:23:45';
    case 'date':
      if (dateFormatOpt.value === 'friendly') return 'Dec 26, 2026';
      if (dateFormatOpt.value === 'us') return '12/26/2026';
      if (dateFormatOpt.value === 'european') return '26/12/2026';
      return '2026-12-26';
    default:
      return '1234.5';
  }
});
const runningAiFormula = ref(false);
const aiFieldPrompt = ref('');
const aiAutoRun = ref(false);
const aiAgentEnabled = ref(false);

const isAnchored = computed(() => Boolean(uiStore.addFieldAnchorRect));

const popoverContainerStyle = computed(() => {
  const base: Record<string, string> = {
    backgroundColor: 'var(--nc-bg-elevated)',
    borderColor: 'var(--nc-border-subtle)',
    boxShadow: 'var(--elevation-high)',
    color: 'var(--nc-text-primary)',
    maxHeight: 'min(600px, calc(100vh - 110px))',
  };
  const anchor = uiStore.addFieldAnchorRect;
  if (!anchor || !import.meta.client) return base;

  const popW = 400;
  const maxH = Math.min(600, window.innerHeight - 110);
  const left = Math.max(12, Math.min(anchor.x, window.innerWidth - popW - 12));
  let top = anchor.y + anchor.height + 4;
  if (top + maxH > window.innerHeight - 12) {
    top = Math.max(12, window.innerHeight - maxH - 12);
  }
  return {
    ...base,
    position: 'fixed',
    left: `${Math.round(left)}px`,
    top: `${Math.round(top)}px`,
  };
});

// Airtable-exact ordering of all 38 field types
const AIRTABLE_FIELD_ORDER: UITypes[] = [
  UITypes.LinkToAnotherRecord,
  UITypes.SingleLineText,
  UITypes.LongText,
  UITypes.Attachment,
  UITypes.Checkbox,
  UITypes.MultiSelect,
  UITypes.SingleSelect,
  UITypes.User,
  UITypes.Date,
  UITypes.DateTime,
  UITypes.PhoneNumber,
  UITypes.Email,
  UITypes.URL,
  UITypes.Number,
  UITypes.Decimal,
  UITypes.Currency,
  UITypes.Percent,
  UITypes.Duration,
  UITypes.Rating,
  UITypes.Formula,
  UITypes.Rollup,
  UITypes.Count,
  UITypes.Lookup,
  UITypes.CreatedTime,
  UITypes.LastModifiedTime,
  UITypes.CreatedBy,
  UITypes.LastModifiedBy,
  UITypes.AutoNumber,
  UITypes.Barcode,
  UITypes.QrCode,
  UITypes.Button,
  UITypes.Colour,
  UITypes.Year,
  UITypes.Time,
  UITypes.GeoData,
  UITypes.Geometry,
  UITypes.JSON,
  UITypes.UUID,
];

const orderedFieldCatalog = computed(() => {
  const byUidt = new Map(FIELD_TYPE_CATALOG.map((ft) => [ft.uidt, ft]));
  const result: Array<(typeof FIELD_TYPE_CATALOG)[number]> = [];
  const seen = new Set<string>();
  for (const u of AIRTABLE_FIELD_ORDER) {
    const found = byUidt.get(u);
    if (found) {
      result.push(found);
      seen.add(u);
    }
  }
  for (const ft of FIELD_TYPE_CATALOG) {
    if (!seen.has(ft.uidt)) result.push(ft);
  }
  return result;
});

interface AgentPreset {
  id: string;
  labelKey: string;
  uidt: UITypes;
  defaultTitle: string;
  prompt: string;
  autoRun: boolean;
  icon: any;
  color: string;
}

const agentPresets: AgentPreset[] = [
  {
    id: 'summary',
    labelKey: 'fields.agentSummary',
    uidt: UITypes.LongText,
    defaultTitle: 'AI Summary',
    prompt: 'Summarize {Title} concisely in one sentence.',
    autoRun: false,
    icon: Sparkles,
    color: '#7c3aed',
  },
  {
    id: 'extract',
    labelKey: 'fields.agentExtract',
    uidt: UITypes.LongText,
    defaultTitle: 'Extracted Info',
    prompt: 'Extract key dates, amounts, and names from {Title}.',
    autoRun: false,
    icon: FileSearch,
    color: '#048A0E',
  },
  {
    id: 'categorize',
    labelKey: 'fields.agentCategorize',
    uidt: UITypes.SingleSelect,
    defaultTitle: 'Category',
    prompt: 'Categorize {Title} into one clear status or category.',
    autoRun: false,
    icon: Tags,
    color: '#166EE1',
  },
  {
    id: 'custom',
    labelKey: 'fields.agentCustom',
    uidt: UITypes.LongText,
    defaultTitle: 'AI Agent',
    prompt: '',
    autoRun: true,
    icon: Wand2,
    color: '#DC043B',
  },
];

const PRIMARY_FIELD_ALLOWED_UIDTS = new Set<UITypes>([
  UITypes.SingleLineText,
  UITypes.LongText,
  UITypes.Date,
  UITypes.DateTime,
  UITypes.PhoneNumber,
  UITypes.Email,
  UITypes.URL,
  UITypes.Number,
  UITypes.Decimal,
  UITypes.Currency,
  UITypes.Percent,
  UITypes.Duration,
  UITypes.Formula,
  UITypes.AutoNumber,
  UITypes.Barcode,
]);

const isPrimaryEditing = computed(() => {
  const ef = uiStore.editingField;
  if (!ef) return false;
  return Boolean(ef.is_display_value || baseStore.activeTable?.display_field_id === ef.id);
});

const pickerBodyRef = ref<HTMLElement | null>(null);
const openColorPickerIdx = ref<number | null>(null);
const optionInputRefs = new Map<number, HTMLInputElement | null>();

function setOptionInputRef(idx: number, el: any) {
  if (el) optionInputRefs.set(idx, el as HTMLInputElement);
  else optionInputRefs.delete(idx);
}

const filteredAgents = computed(() => {
  if (isPrimaryEditing.value) return [];
  const q = searchQuery.value.trim().toLowerCase();
  if (!q) return agentPresets;
  return agentPresets.filter((ag) => {
    const lbl = t(ag.labelKey).toLowerCase();
    return lbl.includes(q) || ag.id.includes(q) || 'ai agent'.includes(q);
  });
});

const filteredStandardTypes = computed(() => {
  const source = isPrimaryEditing.value
    ? orderedFieldCatalog.value.filter((ft) => PRIMARY_FIELD_ALLOWED_UIDTS.has(ft.uidt as UITypes))
    : orderedFieldCatalog.value;
  const q = searchQuery.value.trim().toLowerCase();
  if (!q) return source;
  return source.filter((ft) => {
    const lbl = t(`fields.types.${ft.uidt}`).toLowerCase();
    return lbl.includes(q) || String(ft.uidt).toLowerCase().includes(q);
  });
});

function iconForFieldType(type: UITypes | string) {
  switch (type) {
    case UITypes.LinkToAnotherRecord: return ArrowLeftRight;
    case UITypes.SingleLineText: return Type;
    case UITypes.LongText: return AlignLeft;
    case UITypes.Attachment: return Paperclip;
    case UITypes.Checkbox: return CheckSquare;
    case UITypes.MultiSelect: return ListChecks;
    case UITypes.SingleSelect: return CircleChevronDown;
    case UITypes.User: return User;
    case UITypes.Date: return Calendar;
    case UITypes.DateTime: return CalendarClock;
    case UITypes.PhoneNumber: return Phone;
    case UITypes.Email: return Mail;
    case UITypes.URL: return Link;
    case UITypes.Number:
    case UITypes.Decimal: return Hash;
    case UITypes.Currency: return DollarSign;
    case UITypes.Percent: return Percent;
    case UITypes.Duration: return Clock;
    case UITypes.Rating: return Star;
    case UITypes.Formula: return Sigma;
    case UITypes.Rollup: return Layers;
    case UITypes.Count: return Calculator;
    case UITypes.Lookup: return Search;
    case UITypes.CreatedTime: return CalendarPlus;
    case UITypes.LastModifiedTime: return History;
    case UITypes.CreatedBy: return UserPlus;
    case UITypes.LastModifiedBy: return UserCog;
    case UITypes.AutoNumber: return ListOrdered;
    case UITypes.Barcode: return ScanBarcode;
    case UITypes.QrCode: return QrCode;
    case UITypes.Button: return MousePointerClick;
    case UITypes.Colour: return Palette;
    case UITypes.Year: return CalendarRange;
    case UITypes.Time: return Clock3;
    case UITypes.GeoData: return MapPin;
    case UITypes.Geometry: return Shapes;
    case UITypes.JSON: return Braces;
    case UITypes.UUID: return Fingerprint;
    default: return Type;
  }
}

function selectFieldType(nextUidt: UITypes) {
  uidt.value = nextUidt;
  aiAgentEnabled.value = false;
  if (nextUidt === UITypes.Decimal || nextUidt === UITypes.Currency) numPrecision.value = 2;
  else if (nextUidt === UITypes.Number || nextUidt === UITypes.Percent) numPrecision.value = 0;
  dateIncludeTime.value =
    nextUidt === UITypes.DateTime ||
    nextUidt === UITypes.CreatedTime ||
    nextUidt === UITypes.LastModifiedTime;
  step.value = 'config';
  nextTick(() => nameInputRef.value?.focus());
}

function selectAgentPreset(ag: AgentPreset) {
  uidt.value = ag.uidt;
  if (!title.value.trim()) title.value = ag.defaultTitle;
  aiFieldPrompt.value = ag.prompt;
  aiAutoRun.value = ag.autoRun;
  aiAgentEnabled.value = true;
  step.value = 'config';
  nextTick(() => nameInputRef.value?.focus());
}

function openPickerStep() {
  openColorPickerIdx.value = null;
  step.value = 'pick';
  nextTick(() => {
    if (pickerBodyRef.value) pickerBodyRef.value.scrollTop = 0;
    searchInputRef.value?.focus();
  });
}

function closePopover() {
  openColorPickerIdx.value = null;
  uiStore.closeAddFieldPopover();
}

function onGlobalKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && uiStore.addFieldModalOpen) {
    if (openColorPickerIdx.value !== null) {
      e.preventDefault();
      e.stopPropagation();
      openColorPickerIdx.value = null;
      return;
    }
    closePopover();
  }
}

function onGlobalPointerDown(e: PointerEvent) {
  if (openColorPickerIdx.value === null) return;
  const target = e.target as HTMLElement | null;
  if (!target) {
    openColorPickerIdx.value = null;
    return;
  }
  if (
    target.closest('.nc-color-picker-popover') ||
    target.closest('.nc-color-swatch-trigger') ||
    target.closest('.ant-popover-inner')
  ) {
    return;
  }
  openColorPickerIdx.value = null;
}

onMounted(() => {
  if (import.meta.client) {
    window.addEventListener('keydown', onGlobalKeydown, true);
    document.addEventListener('pointerdown', onGlobalPointerDown, true);
  }
});

onBeforeUnmount(() => {
  if (import.meta.client) {
    window.removeEventListener('keydown', onGlobalKeydown, true);
    document.removeEventListener('pointerdown', onGlobalPointerDown, true);
  }
});

async function runInlineAiFormula() {
  const bid = route.params.bid as string;
  const tid = baseStore.activeTable?.id;
  const q = aiFormulaPrompt.value.trim();
  if (!bid || !tid || !q) return;
  runningAiFormula.value = true;
  try {
    const api = useApi();
    const res = await api.post<{ formula?: string; explanation?: string }>(
      `/api/v1/bases/${bid}/tables/${tid}/ai/formula`,
      { prompt: q },
    );
    if (res?.formula) {
      formulaExpr.value = res.formula;
      message.success(res.explanation || 'Formula generated');
    }
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'AI formula helper failed');
  } finally {
    runningAiFormula.value = false;
  }
}

const relationTypes: Array<{ value: RelationType; badge: string; label: string }> = [
  { value: 'mm', badge: 'M:M', label: 'Many-Many' },
  { value: 'hm', badge: '1:M', label: 'One-Many' },
  { value: 'bt', badge: 'M:1', label: 'Many-One' },
  { value: 'oo', badge: '1:1', label: 'One-One' },
];

const currentFieldNames = computed(() =>
  (baseStore.activeTable?.fields || []).map((f) => f.title),
);

const linkFields = computed(() =>
  (baseStore.activeTable?.fields || []).filter((f) => f.uidt === UITypes.LinkToAnotherRecord),
);

const linkedTargetFields = computed(() => {
  const lf = linkFields.value.find((f) => f.id === linkFieldId.value);
  const tid = lf?.options_json?.targetTableId;
  const tbl = baseStore.tables.find((t) => t.id === tid);
  return (tbl?.fields || []).filter((f) => !f.is_system);
});

function addSelectOption() {
  openColorPickerIdx.value = null;
  const bg = AIRTABLE_LIGHT2_PILLS[selectOptions.value.length % AIRTABLE_LIGHT2_PILLS.length];
  selectOptions.value.push({ title: '', color: bg, textColor: '#1D1F25', _isNew: true } as any);
  const newIdx = selectOptions.value.length - 1;
  nextTick(() => {
    const inp = optionInputRefs.get(newIdx);
    inp?.focus();
    inp?.scrollIntoView({ block: 'nearest' });
  });
}

function removeSelectOption(idx: number) {
  if (openColorPickerIdx.value === idx) openColorPickerIdx.value = null;
  else if (openColorPickerIdx.value !== null && openColorPickerIdx.value > idx) {
    openColorPickerIdx.value -= 1;
  }
  selectOptions.value.splice(idx, 1);
}

function onSelectOptionBlur(idx: number) {
  setTimeout(() => {
    if (openColorPickerIdx.value === idx) return;
    const opt: any = selectOptions.value[idx];
    if (opt && opt._isNew && !String(opt.title || '').trim()) {
      selectOptions.value.splice(idx, 1);
    } else if (opt && opt._isNew) {
      delete opt._isNew;
    }
  }, 120);
}

function resolveAutoFieldTitle(targetUidt: UITypes): string {
  const baseName = t(`fields.types.${targetUidt}`) || String(targetUidt);
  const existing = new Set(
    (baseStore.activeTable?.fields || []).map((f) => f.title.trim().toLowerCase()),
  );
  if (!existing.has(baseName.toLowerCase())) return baseName;
  let n = 2;
  while (existing.has(`${baseName} ${n}`.toLowerCase())) {
    n += 1;
  }
  return `${baseName} ${n}`;
}

watch(
  () => uiStore.addFieldModalOpen,
  (open) => {
    if (open) {
      const ef = uiStore.editingField;
      searchQuery.value = '';
      nameError.value = '';
      formulaTab.value = 'formula';
      if (ef) {
        step.value = 'config';
        title.value = ef.title || '';
        fieldDescription.value = ef.description || '';
        uidt.value = ef.uidt as UITypes;
        isUnique.value = Boolean(ef.is_unique);
        defaultValue.value = ef.default_value_json != null ? String(ef.default_value_json) : '';
        formulaExpr.value = ef.options_json?.formula || '';
        aiFieldPrompt.value = ef.options_json?.ai_prompt || ef.options_json?.aiPrompt || '';
        aiAutoRun.value = Boolean(ef.options_json?.ai_auto_run);
        aiAgentEnabled.value = Boolean(aiFieldPrompt.value);
        checkboxIcon.value = ef.options_json?.icon || 'check';
        checkboxColor.value = ef.options_json?.color || 'rgb(4, 138, 14)';
        ratingIcon.value = ef.options_json?.icon || 'star';
        ratingColor.value = ef.options_json?.color || '#f59e0b';
        ratingMax.value = Number(ef.options_json?.max || 5);
        longTextRich.value = Boolean(ef.options_json?.enable_rich_text);
        userAllowMultiple.value = Boolean(ef.options_json?.allow_multiple);
        userNotify.value = Boolean(ef.options_json?.notify_users);
        numPrecision.value =
          typeof ef.options_json?.precision === 'number'
            ? ef.options_json.precision
            : ef.uidt === UITypes.Decimal || ef.uidt === UITypes.Currency
              ? 2
              : 0;
        numAllowNegative.value = ef.options_json?.allow_negative !== false;
        numThousandsSep.value = ef.options_json?.thousands_separator !== false;
        currencySymbolInput.value =
          ef.options_json?.symbol || ef.options_json?.currencySymbol || ef.options_json?.currency_symbol || '$';
        durationFormat.value = ef.options_json?.format || 'h:mm';
        dateFormatOpt.value = ef.options_json?.date_format || 'iso';
        dateIncludeTime.value =
          ef.options_json?.include_time !== undefined
            ? Boolean(ef.options_json.include_time)
            : ef.uidt !== UITypes.Date;
        dateTimeFormatOpt.value = ef.options_json?.time_format || '24h';
        dateUseGmt.value = Boolean(ef.options_json?.use_gmt);
        linkAllowMultiple.value = ef.options_json?.allow_multiple !== false;
        computedOutputFormat.value = ef.options_json?.output_format || 'auto';
        attachmentShowThumbs.value = ef.options_json?.show_thumbnails !== false;
        buttonLabelInput.value = ef.options_json?.label || 'Open';
        buttonActionInput.value = ef.options_json?.action || 'open_url';
        buttonTargetInput.value = ef.options_json?.url || ef.options_json?.prompt || '';
        buttonColorInput.value = ef.options_json?.color || '#166EE1';
        barcodeFormatInput.value = ef.options_json?.format || (ef.uidt === UITypes.QrCode ? 'qr' : 'code128');
        if (Array.isArray(ef.options_json?.options) && ef.options_json.options.length > 0) {
          selectOptions.value = ef.options_json.options.map((o: any, idx: number) => ({
            title: o.title || '',
            color: o.color || AIRTABLE_LIGHT2_PILLS[idx % AIRTABLE_LIGHT2_PILLS.length],
            textColor: o.textColor || '#1D1F25',
          }));
        }
        nextTick(() => nameInputRef.value?.focus());
        return;
      }
      step.value = uiStore.addFieldPresetUidt ? 'config' : 'pick';
      title.value = uiStore.addFieldPresetUidt === UITypes.GeoData ? 'Location' : '';
      fieldDescription.value = '';
      uidt.value = (uiStore.addFieldPresetUidt as UITypes) || UITypes.SingleLineText;
      isUnique.value = false;
      defaultValue.value = '';
      formulaExpr.value = '';
      aiFieldPrompt.value = '';
      aiAutoRun.value = false;
      aiAgentEnabled.value = false;
      checkboxIcon.value = 'check';
      checkboxColor.value = 'rgb(4, 138, 14)';
      ratingIcon.value = 'star';
      ratingColor.value = '#f59e0b';
      ratingMax.value = 5;
      longTextRich.value = false;
      userAllowMultiple.value = false;
      userNotify.value = false;
      numPrecision.value = 0;
      numAllowNegative.value = true;
      numThousandsSep.value = true;
      currencySymbolInput.value = '$';
      durationFormat.value = 'h:mm';
      dateFormatOpt.value = 'iso';
      dateIncludeTime.value = false;
      dateTimeFormatOpt.value = '24h';
      dateUseGmt.value = false;
      linkAllowMultiple.value = true;
      computedOutputFormat.value = 'auto';
      attachmentShowThumbs.value = true;
      buttonLabelInput.value = 'Open';
      buttonActionInput.value = 'open_url';
      buttonTargetInput.value = '';
      buttonColorInput.value = '#166EE1';
      barcodeFormatInput.value = 'code128';
      selectOptions.value = [
        { title: 'Todo', color: AIRTABLE_LIGHT2_PILLS[0], textColor: '#1D1F25' },
        { title: 'In Progress', color: AIRTABLE_LIGHT2_PILLS[4], textColor: '#1D1F25' },
        { title: 'Done', color: AIRTABLE_LIGHT2_PILLS[3], textColor: '#1D1F25' },
      ];
      targetTableId.value = baseStore.tables[0]?.id || '';
      linkFieldId.value = linkFields.value[0]?.id || '';
      nextTick(() => searchInputRef.value?.focus());
    }
  },
);

async function handleCreate(confirmedTypeChange: boolean | Event = false) {
  const isConfirmed = confirmedTypeChange === true;
  const wid = route.params.wid as string;
  const bid = route.params.bid as string;
  const tableId = baseStore.activeTable?.id;
  if (!tableId) {
    message.warning('Select a table first');
    return;
  }
  const efCheck = uiStore.editingField;
  let trimmedTitle = title.value.trim();
  if (!trimmedTitle) {
    if (efCheck) {
      nameError.value = t('fields4.nameRequired');
      nextTick(() => nameInputRef.value?.focus());
      return;
    }
    trimmedTitle = resolveAutoFieldTitle(uidt.value);
  }
  const dup = (baseStore.activeTable?.fields || []).some(
    (f) =>
      f.title.trim().toLowerCase() === trimmedTitle.toLowerCase() &&
      (!efCheck || f.id !== efCheck.id),
  );
  if (dup) {
    nameError.value = t('fields4.nameDuplicate', { name: trimmedTitle });
    nextTick(() => nameInputRef.value?.focus());
    return;
  }
  nameError.value = '';
  if (
    efCheck &&
    !isConfirmed &&
    uidt.value !== efCheck.uidt &&
    isIncompatibleTypeConversion(efCheck.uidt, uidt.value)
  ) {
    showTypeChangeConfirm.value = true;
    return;
  }
  const finalTitle = trimmedTitle;

  const options_json: Record<string, any> = {};
  if (uidt.value === UITypes.SingleSelect || uidt.value === UITypes.MultiSelect) {
    options_json.options = selectOptions.value.filter((o) => o.title.trim());
  } else if (uidt.value === UITypes.Checkbox) {
    options_json.icon = checkboxIcon.value;
    options_json.color = checkboxColor.value;
  } else if (uidt.value === UITypes.Rating) {
    options_json.icon = ratingIcon.value;
    options_json.color = ratingColor.value;
    options_json.max = ratingMax.value;
  } else if (uidt.value === UITypes.LongText) {
    options_json.enable_rich_text = longTextRich.value;
  } else if (uidt.value === UITypes.User) {
    options_json.allow_multiple = userAllowMultiple.value;
    options_json.notify_users = userNotify.value;
  } else if (uidt.value === UITypes.Number || uidt.value === UITypes.Decimal) {
    options_json.precision = numPrecision.value;
    options_json.allow_negative = numAllowNegative.value;
    options_json.thousands_separator = numThousandsSep.value;
  } else if (uidt.value === UITypes.Currency) {
    options_json.symbol = currencySymbolInput.value.trim() || '$';
    options_json.currency_symbol = options_json.symbol;
    options_json.precision = numPrecision.value;
    options_json.allow_negative = numAllowNegative.value;
    options_json.thousands_separator = true;
  } else if (uidt.value === UITypes.Percent) {
    options_json.precision = numPrecision.value;
    options_json.allow_negative = numAllowNegative.value;
  } else if (uidt.value === UITypes.Duration) {
    options_json.format = durationFormat.value;
  } else if (
    uidt.value === UITypes.Date ||
    uidt.value === UITypes.DateTime ||
    uidt.value === UITypes.CreatedTime ||
    uidt.value === UITypes.LastModifiedTime
  ) {
    options_json.date_format = dateFormatOpt.value;
    options_json.include_time = dateIncludeTime.value;
    options_json.time_format = dateTimeFormatOpt.value;
    options_json.use_gmt = dateUseGmt.value;
  } else if (uidt.value === UITypes.LinkToAnotherRecord) {
    options_json.targetTableId = targetTableId.value;
    options_json.relationType = relationType.value;
    options_json.allow_multiple = linkAllowMultiple.value;
  } else if (uidt.value === UITypes.Lookup) {
    options_json.linkFieldId = linkFieldId.value;
    options_json.lookupFieldTitle = lookupFieldTitle.value;
    if (lookupSortField.value) options_json.sortField = lookupSortField.value;
    if (lookupLimit.value) options_json.limit = lookupLimit.value;
  } else if (uidt.value === UITypes.Rollup) {
    options_json.linkFieldId = linkFieldId.value;
    options_json.rollupFieldTitle = rollupFieldTitle.value;
    options_json.aggregate = rollupAggregate.value;
    options_json.output_format = computedOutputFormat.value;
    if (rollupAggregate.value === 'formula') options_json.formula = rollupFormula.value;
  } else if (uidt.value === UITypes.Count) {
    options_json.linkFieldId = linkFieldId.value;
  } else if (uidt.value === UITypes.Formula) {
    options_json.formula = formulaExpr.value;
    options_json.output_format = computedOutputFormat.value;
    options_json.precision = numPrecision.value;
    options_json.thousands_separator = numThousandsSep.value;
    options_json.symbol = currencySymbolInput.value || '$';
    options_json.format = durationFormat.value;
    options_json.date_format = dateFormatOpt.value;
  } else if (uidt.value === UITypes.Attachment) {
    options_json.show_thumbnails = attachmentShowThumbs.value;
  } else if (uidt.value === UITypes.Button) {
    options_json.label = buttonLabelInput.value.trim() || finalTitle;
    options_json.action = buttonActionInput.value;
    options_json.color = buttonColorInput.value;
    if (buttonActionInput.value === 'open_url') options_json.url = buttonTargetInput.value.trim();
    else options_json.prompt = buttonTargetInput.value.trim();
  } else if (uidt.value === UITypes.Barcode || uidt.value === UITypes.QrCode) {
    options_json.format = barcodeFormatInput.value;
  } else if (uidt.value === UITypes.Time) {
    options_json.time_format = dateTimeFormatOpt.value;
  }

  if (aiFieldPrompt.value.trim()) {
    options_json.ai_prompt = aiFieldPrompt.value.trim();
    options_json.ai_auto_run = aiAutoRun.value;
  }

  saving.value = true;
  try {
    const ef = uiStore.editingField;
    if (ef) {
      const api = useApi();
      const patchBody: Record<string, any> = {
        title: finalTitle,
        description: fieldDescription.value.trim() || '',
        is_unique: isUnique.value,
        default_value_json: defaultValue.value ? defaultValue.value : null,
        options_json: { ...(ef.options_json || {}), ...options_json },
      };
      if (uidt.value !== ef.uidt) {
        patchBody.uidt = uidt.value;
      }
      await api.patch(`/api/v1/fields/${ef.id}`, patchBody);
      await baseStore.loadBase(wid, bid);
      const vid = baseStore.activeView?.id || baseStore.activeTable?.views?.[0]?.id;
      if (vid) await useViewStore().refreshAll(bid, tableId, vid);
      closePopover();
      message.success(t('common.save'));
      return;
    }
    await baseStore.createField(wid, bid, tableId, {
      title: finalTitle,
      description: fieldDescription.value.trim() || undefined,
      uidt: uidt.value,
      is_unique: isUnique.value,
      default_value_json: defaultValue.value ? defaultValue.value : undefined,
      options_json,
    });
    await baseStore.fetchRecords(bid, tableId);
    closePopover();
    message.success(t('fields4.fieldCreated'));
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Failed to save field');
  } finally {
    saving.value = false;
  }
}
</script>
