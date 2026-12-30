<template>
  <div
    v-if="visible && field && rect"
    ref="overlayRef"
    class="nc-grid-editor-overlay absolute z-30 rounded-[8px] border"
    :style="overlayStyle"
    @keydown.stop
    @mousedown.stop
  >
    <!-- SingleSelect Airtable Light2 pastel pill dropdown with live search -->
    <div v-if="field.uidt === UITypes.SingleSelect" class="nc-inline-select-dropdown p-1.5 space-y-1">
      <input
        ref="inputEl"
        v-model="optionSearch"
        type="text"
        :placeholder="$t('grid.editor.findOption')"
        class="w-full h-[30px] px-2.5 rounded-[6px] border text-[12.5px] bg-transparent outline-none focus:border-[#166EE1]"
        :style="{ borderColor: 'var(--nc-border-subtle)', color: 'var(--nc-text-primary)' }"
        @keydown.esc.prevent="$emit('cancel')"
        @keydown.down.prevent="highlightedOptionIdx = Math.min(filteredSelectOptions.length - 1, highlightedOptionIdx + 1)"
        @keydown.up.prevent="highlightedOptionIdx = Math.max(0, highlightedOptionIdx - 1)"
        @keydown.shift.enter.prevent="commit(value, 'shift-enter')"
        @keydown.enter.exact.prevent="commitHighlightedOption"
      />
      <div class="space-y-0.5 max-h-[220px] overflow-y-auto">
        <button
          v-for="(opt, idx) in filteredSelectOptions"
          :key="opt.id || opt.title"
          type="button"
          class="w-full h-[32px] text-left px-2 rounded-[6px] border-0 cursor-pointer hover:bg-[var(--nc-hover-bg)] flex items-center justify-between gap-2"
          :style="{ backgroundColor: idx === highlightedOptionIdx ? 'var(--nc-hover-bg)' : 'transparent' }"
          @mouseenter="highlightedOptionIdx = idx"
          @click="commit(opt.title)"
        >
          <span
            class="h-[22px] px-2.5 rounded-full text-[12.5px] font-medium inline-flex items-center truncate max-w-[200px]"
            :style="resolveSelectOptionStyle(field, opt.title)"
          >
            {{ opt.title }}
          </span>
          <span v-if="value === opt.title" class="text-xs text-[#166EE1] font-bold shrink-0">✓</span>
        </button>
      </div>
      <div v-if="value" class="pt-1 border-t" :style="{ borderColor: 'var(--nc-border-subtle)' }">
        <button
          type="button"
          class="w-full h-[28px] text-left px-2 rounded-[6px] text-[12px] border-0 bg-transparent cursor-pointer hover:bg-[var(--nc-hover-bg)]"
          :style="{ color: 'var(--nc-text-muted)' }"
          @click="commit(null)"
        >
          {{ $t('grid.editor.clearSelection') }}
        </button>
      </div>
    </div>

    <!-- MultiSelect toggle list with top selected chips + live search -->
    <div v-else-if="field.uidt === UITypes.MultiSelect" class="nc-inline-select-dropdown p-1.5 space-y-1.5">
      <div v-if="multiValues.length > 0" class="flex flex-wrap gap-1 px-1">
        <span
          v-for="mv in multiValues"
          :key="mv"
          class="h-[22px] pl-2.5 pr-1.5 rounded-full text-[12px] font-medium inline-flex items-center gap-1"
          :style="resolveSelectOptionStyle(field, mv)"
        >
          <span class="truncate max-w-[140px]">{{ mv }}</span>
          <button
            type="button"
            class="border-0 bg-transparent p-0 text-[11px] opacity-70 hover:opacity-100 cursor-pointer"
            @click.stop="toggleMulti(mv)"
          >
            ×
          </button>
        </span>
      </div>
      <input
        ref="inputEl"
        v-model="optionSearch"
        type="text"
        :placeholder="$t('grid.editor.findOption')"
        class="w-full h-[30px] px-2.5 rounded-[6px] border text-[12.5px] bg-transparent outline-none focus:border-[#166EE1]"
        :style="{ borderColor: 'var(--nc-border-subtle)', color: 'var(--nc-text-primary)' }"
        @keydown.esc.prevent="$emit('cancel')"
        @keydown.shift.enter.prevent="commit([...multiValues], 'shift-enter')"
      />
      <div class="space-y-0.5 max-h-[200px] overflow-y-auto">
        <button
          v-for="opt in filteredSelectOptions"
          :key="opt.id || opt.title"
          type="button"
          class="w-full h-[32px] text-left px-2 rounded-[6px] border-0 bg-transparent cursor-pointer hover:bg-[var(--nc-hover-bg)] flex items-center justify-between gap-2"
          @click="toggleMulti(opt.title)"
        >
          <span
            class="h-[22px] px-2.5 rounded-full text-[12.5px] font-medium inline-flex items-center truncate max-w-[200px]"
            :style="resolveSelectOptionStyle(field, opt.title)"
          >
            {{ opt.title }}
          </span>
          <span v-if="multiValues.includes(opt.title)" class="text-xs text-[#166EE1] font-bold shrink-0">✓</span>
        </button>
      </div>
      <div class="pt-1.5 border-t flex justify-end" :style="{ borderColor: 'var(--nc-border-subtle)' }">
        <a-button size="small" type="primary" @click="commit([...multiValues])">OK</a-button>
      </div>
    </div>

    <!-- LinkToAnotherRecord inline record-picker dropdown -->
    <div v-else-if="field.uidt === UITypes.LinkToAnotherRecord" class="nc-link-inline-editor p-2 space-y-2 w-[280px]">
      <div v-if="linkedItems.length > 0" class="flex flex-wrap gap-1">
        <span
          v-for="li in linkedItems"
          :key="li.id"
          class="h-[22px] pl-2 pr-1.5 rounded-[4px] text-[12px] font-medium inline-flex items-center gap-1"
          style="background-color: #EDF2FE; color: #1D1F25"
        >
          <span class="truncate max-w-[160px]">{{ li.label }}</span>
          <button
            type="button"
            class="border-0 bg-transparent p-0 text-[11px] opacity-65 hover:opacity-100 cursor-pointer"
            @click.stop="toggleLinkedId(li.id)"
          >
            ×
          </button>
        </span>
      </div>
      <input
        ref="inputEl"
        v-model="optionSearch"
        type="text"
        :placeholder="$t('grid.editor.searchRecords')"
        class="w-full h-[30px] px-2.5 rounded-[6px] border text-[12.5px] bg-transparent outline-none focus:border-[#166EE1]"
        :style="{ borderColor: 'var(--nc-border-subtle)', color: 'var(--nc-text-primary)' }"
        @keydown.esc.prevent="$emit('cancel')"
      />
      <div class="max-h-[180px] overflow-y-auto space-y-0.5">
        <div v-if="loadingLinks" class="py-3 text-center text-xs opacity-60">{{ $t('common.loading') }}</div>
        <div v-else-if="filteredTargetRecords.length === 0" class="py-3 text-center text-xs opacity-60">
          {{ $t('grid.editor.noMatchingRecords') }}
        </div>
        <button
          v-for="rec in filteredTargetRecords"
          :key="rec.id"
          type="button"
          class="w-full h-[32px] px-2 rounded-[6px] border-0 bg-transparent hover:bg-[var(--nc-hover-bg)] flex items-center justify-between gap-2 text-[13px] cursor-pointer text-left"
          :style="{ color: 'var(--nc-text-primary)' }"
          @click="toggleLinkedId(rec.id)"
        >
          <span class="truncate">{{ rec.label }}</span>
          <span v-if="linkedIdSet.has(String(rec.id))" class="text-xs text-[#166EE1] font-bold shrink-0">✓</span>
        </button>
      </div>
      <div class="pt-1.5 border-t flex justify-end gap-1.5" :style="{ borderColor: 'var(--nc-border-subtle)' }">
        <a-button size="small" @click="$emit('cancel')">{{ $t('common.cancel') }}</a-button>
        <a-button size="small" type="primary" @click="commit([...linkedIds])">{{ $t('common.save') }}</a-button>
      </div>
    </div>

    <!-- Attachment inline auto-save uploader, Ctrl+V paste & lightbox preview popover -->
    <div
      v-else-if="field.uidt === UITypes.Attachment"
      class="nc-attachment-inline-editor p-3 space-y-2.5 w-[312px]"
    >
      <div class="flex items-center justify-between gap-2 pb-1 border-b" :style="{ borderColor: 'var(--nc-border-subtle)' }">
        <span class="text-[12.5px] font-semibold truncate" :style="{ color: 'var(--nc-text-primary)' }">
          {{ field.title }} ({{ attDraft.length }})
        </span>
        <button
          type="button"
          class="nc-att-popover-close w-6 h-6 rounded-[5px] border-0 bg-transparent hover:bg-[var(--nc-hover-bg)] cursor-pointer flex items-center justify-center text-[15px] leading-none"
          :style="{ color: 'var(--nc-text-muted)' }"
          :title="$t('attachment.close')"
          @click="$emit('cancel')"
        >
          ×
        </button>
      </div>

      <div v-if="attDraft.length > 0" class="space-y-1.5 max-h-[210px] overflow-y-auto pr-0.5">
        <div
          v-for="(att, idx) in attDraft"
          :key="att.id || idx"
          class="nc-att-popover-item group flex items-center justify-between gap-2 p-1.5 rounded-[6px] border transition-colors hover:bg-[var(--nc-hover-bg)]"
          :style="{ borderColor: 'var(--nc-border-subtle)' }"
        >
          <div
            class="flex items-center gap-2 min-w-0 flex-1 cursor-pointer"
            :title="$t('attachment.preview')"
            @click="openLightboxAt(idx)"
          >
            <div class="relative w-10 h-10 rounded-[5px] overflow-hidden border shrink-0 flex items-center justify-center" :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-subtle)' }">
              <img
                v-if="attPreviewUrl(att)"
                :src="attPreviewUrl(att)!"
                :alt="att.title || att.filename || 'Attachment'"
                class="w-full h-full object-cover"
              />
              <span
                v-else
                class="text-[10px] font-bold"
                :style="{ color: 'var(--nc-text-muted)' }"
              >
                {{ getAttachmentExtLabel(att) }}
              </span>
              <span
                class="absolute inset-0 bg-black/45 text-white opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-[11px] font-semibold"
              >
                ⤢
              </span>
            </div>
            <div class="min-w-0 flex-1">
              <div class="text-[12.5px] font-medium truncate" :style="{ color: 'var(--nc-text-primary)' }">
                {{ att.title || att.filename || 'Attachment' }}
              </div>
              <div class="text-[11px] opacity-60 tabular-nums">
                {{ getAttachmentExtLabel(att) }} · {{ formatFileSize(att.size) }}
              </div>
            </div>
          </div>
          <div class="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              class="nc-att-preview-btn px-1.5 h-6 rounded border-0 bg-transparent hover:bg-[var(--nc-bg-subtle)] text-[11px] font-medium cursor-pointer"
              :style="{ color: '#166EE1' }"
              :title="$t('attachment.preview')"
              @click.stop="openLightboxAt(idx)"
            >
              {{ $t('attachment.preview') }}
            </button>
            <button
              type="button"
              class="nc-att-delete-btn w-6 h-6 rounded border-0 bg-transparent text-red-500 hover:bg-red-500/10 cursor-pointer shrink-0 flex items-center justify-center"
              :title="$t('attachment.delete')"
              @click.stop="removeAttachmentAt(idx)"
            >
              ×
            </button>
          </div>
        </div>
      </div>
      <div v-else class="text-[12.5px] opacity-60 text-center py-3">
        {{ $t('attachment.noFiles') }}
      </div>

      <div
        class="text-[11px] px-2 py-1 rounded-[5px] text-center"
        :style="{ backgroundColor: 'var(--nc-bg-subtler)', color: 'var(--nc-text-muted)' }"
      >
        {{ $t('attachment.pasteHint') }}
      </div>

      <div class="flex items-center justify-between gap-1.5 pt-1.5 border-t" :style="{ borderColor: 'var(--nc-border-subtle)' }">
        <label
          class="nc-att-upload-label h-[30px] px-3 rounded-[6px] border text-[12.5px] font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--nc-hover-bg)]"
          :style="{ borderColor: 'var(--nc-border-subtle)', color: 'var(--nc-text-primary)' }"
        >
          <span>{{ uploadingAtt ? $t('attachment.uploading') : `+ ${$t('attachment.upload')}` }}</span>
          <input
            type="file"
            multiple
            class="hidden"
            :disabled="uploadingAtt"
            @change="onAttachmentFilePicked"
          />
        </label>
        <a-button v-if="attDraft.length > 0" size="small" @click="$emit('open-expanded')">
          ✨ {{ $t('attachment.ocr') }}
        </a-button>
      </div>

      <CommonAttachmentLightbox
        :open="lightboxOpen"
        :attachments="attDraft"
        :initial-index="lightboxIndex"
        :can-delete="true"
        @close="lightboxOpen = false"
        @delete="removeAttachmentAt"
      />
    </div>

    <!-- Rating 1..max styled icons -->
    <div v-else-if="field.uidt === UITypes.Rating" class="px-2.5 py-2 flex items-center justify-center gap-1">
      <button
        v-for="n in ratingMax"
        :key="n"
        type="button"
        class="border-0 bg-transparent text-base cursor-pointer p-0.5 transition-transform hover:scale-110"
        :style="{ color: n <= Number(draft || 0) ? ratingColor : 'var(--nc-grid-line)' }"
        @click="commit(n === Number(draft || 0) ? 0 : n)"
      >
        {{ ratingGlyph }}
      </button>
    </div>

    <!-- User / Collaborator Picker -->
    <div v-else-if="field.uidt === UITypes.User" class="p-2 space-y-1.5 min-w-[220px]">
      <input
        ref="inputEl"
        v-model="draft"
        type="text"
        :placeholder="$t('grid.editor.nameOrEmail')"
        class="w-full h-[32px] px-2.5 rounded-[6px] border text-[13px] bg-transparent outline-none focus:border-[#166EE1]"
        :style="{ borderColor: 'var(--nc-border-subtle)', color: 'var(--nc-text-primary)' }"
        @keydown.shift.enter.prevent="commit(draft, 'shift-enter')"
        @keydown.enter.exact.prevent="commit(draft)"
        @keydown.esc.prevent="$emit('cancel')"
      />
      <button
        v-if="authStore.user"
        type="button"
        class="w-full h-[32px] px-2 rounded-[6px] border-0 bg-transparent hover:bg-[var(--nc-hover-bg)] flex items-center gap-2 text-[12.5px] cursor-pointer"
        :style="{ color: 'var(--nc-text-primary)' }"
        @click="commit(authStore.user.display_name || authStore.user.email)"
      >
        <span class="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold text-white" style="background: var(--at-blue)">
          {{ authStore.userInitials }}
        </span>
        <span class="truncate">{{ authStore.user.display_name || authStore.user.email }}</span>
      </button>
    </div>

    <!-- Colour Picker -->
    <div v-else-if="field.uidt === UITypes.Colour" class="p-2 flex items-center gap-2">
      <input v-model="draft" type="color" class="w-8 h-8 border-0 cursor-pointer" />
      <input
        v-model="draft"
        type="text"
        class="flex-1 bg-transparent border rounded px-1.5 py-1 text-xs"
        :style="{ borderColor: 'var(--nc-border-subtle)', color: 'var(--nc-text-primary)' }"
        @keydown.enter="commit(draft)"
      />
      <a-button size="small" type="primary" @click="commit(draft)">OK</a-button>
    </div>

    <!-- Date / DateTime Visual Month Calendar Popover -->
    <div
      v-else-if="field.uidt === UITypes.Date || field.uidt === UITypes.DateTime"
      class="nc-date-inline-editor p-3 space-y-2.5 w-[276px]"
    >
      <!-- Direct keyboard input (YYYY-MM-DD / YYYY-MM-DD HH:mm) -->
      <div class="flex items-center gap-1.5">
        <input
          ref="inputEl"
          v-model="draft"
          type="text"
          :placeholder="dateInputType === 'datetime-local' ? 'YYYY-MM-DD HH:mm' : $t('grid.datePicker.placeholder')"
          class="flex-1 min-w-0 h-[32px] px-2.5 rounded-[6px] border bg-transparent outline-none text-[13px] tabular-nums focus:border-[#166EE1]"
          :style="{ borderColor: 'var(--nc-border-input)', color: 'var(--nc-text-primary)' }"
          @input="syncCalendarFromDraft"
          @keydown.enter.prevent="commitDateDraft()"
          @keydown.esc.prevent="$emit('cancel')"
        />
        <input
          v-if="dateInputType === 'datetime-local'"
          v-model="timePart"
          type="time"
          class="w-[88px] h-[32px] px-1.5 rounded-[6px] border bg-transparent outline-none text-[12.5px] tabular-nums focus:border-[#166EE1]"
          :style="{ borderColor: 'var(--nc-border-input)', color: 'var(--nc-text-primary)' }"
          @change="applyTimePart"
        />
      </div>

      <!-- Month / Year Switcher Header -->
      <div class="flex items-center justify-between gap-1">
        <div class="flex items-center gap-0.5">
          <button
            type="button"
            class="w-7 h-7 rounded-[6px] border-0 bg-transparent hover:bg-[var(--nc-hover-bg)] cursor-pointer flex items-center justify-center text-[13px]"
            :style="{ color: 'var(--nc-text-secondary)' }"
            title="Previous year"
            @click="shiftCalendarMonth(-12)"
          >
            «
          </button>
          <button
            type="button"
            class="w-7 h-7 rounded-[6px] border-0 bg-transparent hover:bg-[var(--nc-hover-bg)] cursor-pointer flex items-center justify-center text-[14px]"
            :style="{ color: 'var(--nc-text-secondary)' }"
            title="Previous month"
            @click="shiftCalendarMonth(-1)"
          >
            ‹
          </button>
        </div>

        <span class="text-[13.5px] font-semibold select-none" :style="{ color: 'var(--nc-text-primary)' }">
          {{ calendarHeaderLabel }}
        </span>

        <div class="flex items-center gap-0.5">
          <button
            type="button"
            class="w-7 h-7 rounded-[6px] border-0 bg-transparent hover:bg-[var(--nc-hover-bg)] cursor-pointer flex items-center justify-center text-[14px]"
            :style="{ color: 'var(--nc-text-secondary)' }"
            title="Next month"
            @click="shiftCalendarMonth(1)"
          >
            ›
          </button>
          <button
            type="button"
            class="w-7 h-7 rounded-[6px] border-0 bg-transparent hover:bg-[var(--nc-hover-bg)] cursor-pointer flex items-center justify-center text-[13px]"
            :style="{ color: 'var(--nc-text-secondary)' }"
            title="Next year"
            @click="shiftCalendarMonth(12)"
          >
            »
          </button>
        </div>
      </div>

      <!-- 7-Column Weekday Header -->
      <div class="grid grid-cols-7 gap-0.5 text-center">
        <span
          v-for="wd in calendarWeekdays"
          :key="wd"
          class="text-[11px] font-semibold py-0.5 select-none"
          :style="{ color: 'var(--nc-text-muted)' }"
        >
          {{ wd }}
        </span>
      </div>

      <!-- 42-Day Month Calendar Grid -->
      <div class="grid grid-cols-7 gap-0.5">
        <button
          v-for="cell in calendarDays"
          :key="cell.ymd"
          type="button"
          class="h-[30px] w-full rounded-[6px] border-0 text-[12.5px] tabular-nums cursor-pointer flex items-center justify-center transition-colors"
          :style="calendarDayStyle(cell)"
          @click="selectCalendarDay(cell.ymd)"
        >
          {{ cell.day }}
        </button>
      </div>

      <!-- Footer Quick Actions -->
      <div class="pt-2 border-t flex items-center justify-between gap-1.5" :style="{ borderColor: 'var(--nc-border-subtle)' }">
        <button
          type="button"
          class="h-[28px] px-2 rounded-[6px] border-0 bg-transparent hover:bg-[var(--nc-hover-bg)] text-[12.5px] cursor-pointer"
          :style="{ color: 'var(--nc-text-muted)' }"
          @click="commit(null)"
        >
          {{ $t('grid.datePicker.clear') }}
        </button>
        <div class="flex items-center gap-1.5">
          <button
            type="button"
            class="h-[28px] px-2.5 rounded-[6px] border bg-transparent hover:bg-[var(--nc-hover-bg)] text-[12.5px] font-medium cursor-pointer"
            :style="{ borderColor: 'var(--nc-border-subtle)', color: 'var(--nc-text-primary)' }"
            @click="pickToday()"
          >
            {{ $t('grid.datePicker.today') }}
          </button>
          <a-button size="small" type="primary" @click="commitDateDraft()">OK</a-button>
        </div>
      </div>
    </div>

    <!-- Time-only inline picker -->
    <div
      v-else-if="field.uidt === UITypes.Time"
      class="nc-date-inline-editor p-2 space-y-2 min-w-[210px]"
    >
      <input
        ref="inputEl"
        v-model="draft"
        type="time"
        class="w-full h-[34px] px-2.5 rounded-[6px] border bg-transparent outline-none text-[13px] focus:border-[#166EE1]"
        :style="{ borderColor: 'var(--nc-border-subtle)', color: 'var(--nc-text-primary)' }"
        @keydown.enter.prevent="commit(draft || null)"
        @keydown.esc.prevent="$emit('cancel')"
      />
      <div class="flex items-center justify-between gap-1.5">
        <a-button size="small" @click="commit(null)">{{ $t('grid.datePicker.clear') }}</a-button>
        <a-button size="small" type="primary" @click="commit(draft || null)">OK</a-button>
      </div>
    </div>

    <!-- Email / PhoneNumber / URL inline editor with quick-open action icon & light validation hint -->
    <div
      v-else-if="field.uidt === UITypes.Email || field.uidt === UITypes.PhoneNumber || field.uidt === UITypes.URL"
      class="nc-contact-inline-editor px-2 py-1 space-y-1 min-w-[220px]"
    >
      <div class="flex items-center gap-1.5" :style="{ height: `${Math.max(30, rect.height - 6)}px` }">
        <input
          ref="inputEl"
          v-model="draft"
          :type="field.uidt === UITypes.Email ? 'email' : field.uidt === UITypes.URL ? 'url' : 'tel'"
          class="flex-1 min-w-0 h-full bg-transparent border-0 outline-none text-[13.5px]"
          :style="{ color: 'var(--nc-text-primary)' }"
          @keydown.shift.enter.prevent="commit(draft, 'shift-enter')"
          @keydown.enter.exact.prevent="commit(draft)"
          @keydown.tab.prevent="commit(draft, 'tab')"
          @keydown.esc.prevent="$emit('cancel')"
          @blur="commit(draft)"
        />
        <a
          v-if="contactHref"
          :href="contactHref"
          :target="field.uidt === UITypes.URL ? '_blank' : undefined"
          rel="noopener noreferrer"
          class="w-6 h-6 rounded-[4px] flex items-center justify-center text-[#166EE1] hover:bg-[var(--nc-hover-bg)] no-underline shrink-0 text-xs font-semibold"
          title="Open"
          @mousedown.prevent
        >
          ↗
        </a>
      </div>
      <div v-if="contactValidationHint" class="text-[11px] text-amber-600 px-0.5">
        {{ contactValidationHint }}
      </div>
    </div>

    <!-- LongText / JSON (expandable multiline editor overlay with live JSON validation) -->
    <div v-else-if="field.uidt === UITypes.LongText || field.uidt === UITypes.JSON" class="nc-json-inline-editor p-2 space-y-2">
      <textarea
        ref="inputEl"
        v-model="draft"
        rows="5"
        class="w-[320px] min-h-[110px] resize bg-transparent border rounded-[6px] p-2 text-[13px] leading-relaxed outline-none focus:border-[#166EE1]"
        :class="field.uidt === UITypes.JSON ? 'font-mono text-[12px]' : ''"
        :style="{ borderColor: jsonValidationError ? '#dc2626' : 'var(--nc-border-subtle)', color: 'var(--nc-text-primary)' }"
        @keydown.esc.prevent="$emit('cancel')"
        @keydown.ctrl.enter.prevent="commitLongOrJson()"
      />
      <div v-if="field.uidt === UITypes.JSON" class="text-[11px] font-medium" :style="{ color: jsonValidationError ? '#dc2626' : '#16a34a' }">
        {{ jsonValidationError || 'Valid JSON' }}
      </div>
      <div class="flex items-center justify-between gap-2">
        <span class="text-[11px] opacity-55">Ctrl+Enter to save</span>
        <div class="flex gap-1.5">
          <a-button size="small" @click="$emit('cancel')">{{ $t('common.cancel') }}</a-button>
          <a-button size="small" type="primary" :disabled="Boolean(jsonValidationError)" @click="commitLongOrJson()">{{ $t('common.save') }}</a-button>
        </div>
      </div>
    </div>

    <!-- Duration inline editor (accepts h:mm, h:mm:ss, or seconds) -->
    <input
      v-else-if="field.uidt === UITypes.Duration"
      ref="inputEl"
      v-model="draft"
      type="text"
      placeholder="h:mm"
      class="w-full px-2.5 bg-transparent border-0 outline-none text-[13.5px] text-right tabular-nums"
      :style="{ height: `${rect.height}px`, color: 'var(--nc-text-primary)' }"
      @keydown.shift.enter.prevent="commitDuration('shift-enter')"
      @keydown.enter.exact.prevent="commitDuration()"
      @keydown.tab.prevent="commitDuration('tab')"
      @keydown.esc.prevent="$emit('cancel')"
      @blur="commitDuration()"
    />

    <!-- Right-aligned Numeric / Currency / Percent inline editor with symbol adornment -->
    <div
      v-else-if="isNumericField"
      class="w-full flex items-center px-2 gap-1"
      :style="{ height: `${rect.height}px` }"
    >
      <span
        v-if="field.uidt === UITypes.Currency"
        class="text-[13px] font-medium opacity-70 shrink-0 select-none"
        :style="{ color: 'var(--nc-text-secondary)' }"
      >
        {{ currencySymbol }}
      </span>
      <input
        ref="inputEl"
        v-model="draft"
        type="number"
        step="any"
        :min="field.options_json?.allow_negative === false ? 0 : undefined"
        class="flex-1 min-w-0 h-full bg-transparent border-0 outline-none text-[13.5px] text-right tabular-nums"
        :style="{ color: 'var(--nc-text-primary)' }"
        @keydown.shift.enter.prevent="commitNumeric('shift-enter')"
        @keydown.enter.exact.prevent="commitNumeric()"
        @keydown.tab.prevent="commitNumeric('tab')"
        @keydown.esc.prevent="$emit('cancel')"
        @blur="commitNumeric()"
      />
      <span
        v-if="field.uidt === UITypes.Percent"
        class="text-[13px] font-medium opacity-70 shrink-0 select-none"
        :style="{ color: 'var(--nc-text-secondary)' }"
      >
        %
      </span>
    </div>

    <!-- Default inline text / geo / email / url -->
    <input
      v-else
      ref="inputEl"
      v-model="draft"
      type="text"
      class="w-full px-2.5 bg-transparent border-0 outline-none text-[13.5px]"
      :style="{ height: `${rect.height}px`, color: 'var(--nc-text-primary)' }"
      @keydown.shift.enter.prevent="commit(draft, 'shift-enter')"
      @keydown.enter.exact.prevent="commit(draft)"
      @keydown.tab.prevent="(e: KeyboardEvent) => commit(draft, e.shiftKey ? 'shift-tab' : 'tab')"
      @keydown.esc.prevent="$emit('cancel')"
      @blur="commit(draft)"
    />
  </div>
</template>

<script setup lang="ts">
import { UITypes, type FieldDto } from '@nc/shared';
import { message } from 'ant-design-vue';
import {
  extractClipboardImages,
  formatFileSize,
  getAttachmentExtLabel,
  isImageAttachment,
  resolveAttachmentUrl,
  uploadAttachmentFile,
} from '~/utils/attachmentUpload';
import {
  extractLinkDisplay,
  formatDurationValue,
  getCurrencySymbol,
  parseDurationInput,
  resolveSelectOptionStyle,
} from '~/utils/cellFormat';

const props = defineProps<{
  visible: boolean;
  baseId?: string;
  field: FieldDto | null;
  value: any;
  initialText?: string | null;
  rect: { x: number; y: number; width: number; height: number } | null;
  viewportWidth?: number;
  viewportHeight?: number;
}>();

const emit = defineEmits<{
  (e: 'commit', value: any, nextNav?: 'tab' | 'shift-tab' | 'shift-enter'): void;
  (e: 'live-change', value: any): void;
  (e: 'cancel'): void;
  (e: 'open-expanded'): void;
}>();

const authStore = useAuthStore();
const api = useApi();
const { t, locale } = useI18n();
const overlayRef = ref<HTMLElement | null>(null);
const inputEl = ref<HTMLElement | null>(null);
const draft = ref<any>('');
const optionSearch = ref('');
const highlightedOptionIdx = ref(0);
const multiValues = ref<string[]>([]);
const linkedIds = ref<Array<string | number>>([]);
const targetRecords = ref<Array<{ id: string | number; label: string }>>([]);
const loadingLinks = ref(false);
const attDraft = ref<any[]>([]);
const uploadingAtt = ref(false);
const lightboxOpen = ref(false);
const lightboxIndex = ref(0);
let committed = false;

const linkedIdSet = computed(() => new Set(linkedIds.value.map((x) => String(x))));
const linkedItems = computed(() =>
  linkedIds.value.map((id) => {
    const found = targetRecords.value.find((r) => String(r.id) === String(id));
    if (found) return found;
    const rawArr = Array.isArray(props.value) ? props.value : props.value ? [props.value] : [];
    const rawObj = rawArr.find((x: any) => String(typeof x === 'object' && x ? x.id : x) === String(id));
    return { id, label: rawObj ? extractLinkDisplay(rawObj) : `#${id}` };
  }),
);
const filteredTargetRecords = computed(() => {
  const q = optionSearch.value.trim().toLowerCase();
  if (!q) return targetRecords.value;
  return targetRecords.value.filter((r) => r.label.toLowerCase().includes(q));
});

function toggleLinkedId(id: string | number) {
  const allowMulti = props.field?.options_json?.allow_multiple !== false && props.field?.options_json?.relationType !== 'bt' && props.field?.options_json?.relationType !== 'oo';
  const idx = linkedIds.value.findIndex((x) => String(x) === String(id));
  if (idx >= 0) {
    linkedIds.value.splice(idx, 1);
  } else if (allowMulti) {
    linkedIds.value.push(id);
  } else {
    linkedIds.value = [id];
  }
}

function attPreviewUrl(att: any): string | null {
  if (!isImageAttachment(att)) return null;
  const raw = att?.thumbnailUrl || att?.url;
  if (!raw) return null;
  return resolveAttachmentUrl(raw, api.apiBase);
}

function openLightboxAt(idx: number) {
  lightboxIndex.value = idx;
  lightboxOpen.value = true;
}

function removeAttachmentAt(idx: number) {
  if (idx < 0 || idx >= attDraft.value.length) return;
  attDraft.value.splice(idx, 1);
  emit('live-change', [...attDraft.value]);
}

async function uploadFilesAndAutoSave(files: File[], showPastedToast = false) {
  if (files.length === 0) return;
  uploadingAtt.value = true;
  try {
    const uploadedList: any[] = [];
    for (const file of files) {
      const uploaded = await uploadAttachmentFile(file, api.apiBase, authStore.token);
      uploadedList.push(uploaded);
    }
    if (uploadedList.length > 0) {
      attDraft.value = [...attDraft.value, ...uploadedList];
      emit('live-change', [...attDraft.value]);
      if (showPastedToast) {
        message.success(t('attachment.pastedToast'));
      }
    }
  } catch (err: any) {
    message.error(err?.message || t('attachment.uploadFailed'));
  } finally {
    uploadingAtt.value = false;
  }
}

async function onAttachmentFilePicked(e: Event) {
  const input = e.target as HTMLInputElement;
  const files = input.files ? Array.from(input.files) : [];
  if (files.length === 0) return;
  await uploadFilesAndAutoSave(files, false);
  input.value = '';
}

async function onAttachmentPaste(e: ClipboardEvent) {
  if (!props.visible || props.field?.uidt !== UITypes.Attachment) return;
  const images = extractClipboardImages(e.clipboardData);
  if (images.length === 0) return;
  e.preventDefault();
  e.stopPropagation();
  await uploadFilesAndAutoSave(images, true);
}

const filteredSelectOptions = computed(() => {
  const opts = props.field?.options_json?.options || [];
  const q = optionSearch.value.trim().toLowerCase();
  if (!q) return opts;
  return opts.filter((o: any) => String(o.title || '').toLowerCase().includes(q));
});

watch(optionSearch, () => {
  highlightedOptionIdx.value = 0;
});

function commitHighlightedOption() {
  const list = filteredSelectOptions.value;
  if (list.length === 0) return;
  const pick = list[Math.max(0, Math.min(highlightedOptionIdx.value, list.length - 1))];
  if (pick) commit(pick.title);
}

const ratingMax = computed(() => Math.max(1, Math.min(10, Number(props.field?.options_json?.max || 5))));
const ratingColor = computed(() => props.field?.options_json?.color || '#f59e0b');
const ratingGlyph = computed(() => {
  const map: Record<string, string> = { star: '★', heart: '♥', flag: '⚑', thumbsUp: '👍', dot: '●' };
  return map[props.field?.options_json?.icon || 'star'] || '★';
});

const isDropdownField = computed(
  () =>
    props.field?.uidt === UITypes.SingleSelect ||
    props.field?.uidt === UITypes.MultiSelect ||
    props.field?.uidt === UITypes.LinkToAnotherRecord ||
    props.field?.uidt === UITypes.Attachment ||
    props.field?.uidt === UITypes.Date ||
    props.field?.uidt === UITypes.DateTime,
);

const overlayStyle = computed(() => {
  if (!props.rect) return {};
  const uidt = props.field?.uidt;
  const isDatePop = uidt === UITypes.Date || uidt === UITypes.DateTime;
  const isAttPop = uidt === UITypes.Attachment;
  const isLinkPop = uidt === UITypes.LinkToAnotherRecord;
  const isLongPop = uidt === UITypes.LongText || uidt === UITypes.JSON;

  const estimatedW = isAttPop
    ? 312
    : isLongPop
      ? 338
      : isLinkPop
        ? 284
        : isDatePop
          ? 278
          : Math.max(isDropdownField.value ? 210 : 168, props.rect.width);
  const estimatedH = isDatePop ? 344 : isAttPop ? 290 : isLinkPop ? 280 : isLongPop ? 210 : 260;

  const containerW = props.viewportWidth || (typeof window !== 'undefined' ? window.innerWidth : 1280);
  const containerH = props.viewportHeight || (typeof window !== 'undefined' ? window.innerHeight : 720);

  const clampedLeft = Math.max(8, Math.min(props.rect.x, containerW - estimatedW - 16));
  let top = isDropdownField.value ? props.rect.y + props.rect.height + 2 : props.rect.y;
  if (isDropdownField.value && top + estimatedH > containerH - 16) {
    const aboveTop = props.rect.y - estimatedH - 4;
    top = aboveTop >= 8 ? aboveTop : Math.max(8, containerH - estimatedH - 16);
  } else if (!isDropdownField.value && top + estimatedH > containerH - 16) {
    top = Math.max(8, containerH - estimatedH - 16);
  }

  return {
    left: `${Math.round(clampedLeft)}px`,
    top: `${Math.round(Math.max(8, top))}px`,
    minWidth: `${Math.round(Math.min(estimatedW, containerW - 24))}px`,
    backgroundColor: 'var(--nc-bg-elevated)',
    borderColor: isDropdownField.value ? 'var(--nc-border-subtle)' : '#166EE1',
    boxShadow: 'var(--elevation-high)',
  };
});

function onDocKeydown(e: KeyboardEvent) {
  if (props.visible && e.key === 'Escape' && !lightboxOpen.value) {
    e.preventDefault();
    emit('cancel');
  }
}

onMounted(() => {
  window.addEventListener('keydown', onDocKeydown);
  window.addEventListener('paste', onAttachmentPaste);
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onDocKeydown);
  window.removeEventListener('paste', onAttachmentPaste);
});

const isNumericField = computed(() =>
  [
    UITypes.Number,
    UITypes.Decimal,
    UITypes.Currency,
    UITypes.Percent,
    UITypes.Year,
  ].includes(props.field?.uidt as UITypes),
);

const currencySymbol = computed(() => getCurrencySymbol(props.field?.options_json));

const dateInputType = computed(() => {
  if (props.field?.uidt === UITypes.Time) return 'time';
  const incTime =
    props.field?.options_json?.include_time !== undefined
      ? Boolean(props.field.options_json.include_time)
      : props.field?.uidt === UITypes.DateTime;
  return incTime ? 'datetime-local' : 'date';
});

const calYear = ref(new Date().getFullYear());
const calMonth = ref(new Date().getMonth());
const timePart = ref('09:00');

const pad2 = (n: number) => String(n).padStart(2, '0');
const toYmd = (y: number, m: number, d: number) => `${y}-${pad2(m + 1)}-${pad2(d)}`;
const todayYmd = computed(() => {
  const now = new Date();
  return toYmd(now.getFullYear(), now.getMonth(), now.getDate());
});

const selectedYmd = computed(() => {
  const raw = String(draft.value || '').trim();
  const m = raw.match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : '';
});

const calendarWeekdays = computed(() =>
  locale.value === 'vi'
    ? ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']
    : ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'],
);

const calendarHeaderLabel = computed(() => {
  const dt = new Date(calYear.value, calMonth.value, 1);
  return dt.toLocaleDateString(locale.value === 'vi' ? 'vi-VN' : 'en-US', {
    month: 'long',
    year: 'numeric',
  });
});

const calendarDays = computed(() => {
  const firstDay = new Date(calYear.value, calMonth.value, 1);
  const startDow = firstDay.getDay();
  const startDate = new Date(calYear.value, calMonth.value, 1 - startDow);
  const cells: Array<{ ymd: string; day: number; inMonth: boolean }> = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + i);
    cells.push({
      ymd: toYmd(d.getFullYear(), d.getMonth(), d.getDate()),
      day: d.getDate(),
      inMonth: d.getMonth() === calMonth.value,
    });
  }
  return cells;
});

function calendarDayStyle(cell: { ymd: string; day: number; inMonth: boolean }) {
  const isSel = cell.ymd === selectedYmd.value;
  const isToday = cell.ymd === todayYmd.value;
  if (isSel) {
    return { backgroundColor: '#166EE1', color: '#ffffff', fontWeight: 600 };
  }
  if (isToday) {
    return {
      backgroundColor: 'rgba(22, 110, 225, 0.12)',
      color: '#166EE1',
      fontWeight: 600,
    };
  }
  return {
    backgroundColor: 'transparent',
    color: cell.inMonth ? 'var(--nc-text-primary)' : 'var(--nc-text-muted)',
    opacity: cell.inMonth ? 1 : 0.4,
  };
}

function shiftCalendarMonth(delta: number) {
  const dt = new Date(calYear.value, calMonth.value + delta, 1);
  calYear.value = dt.getFullYear();
  calMonth.value = dt.getMonth();
}

function syncCalendarFromDraft() {
  const m = String(draft.value || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) {
    const y = Number(m[1]);
    const mo = Number(m[2]) - 1;
    if (y >= 1900 && y <= 2100 && mo >= 0 && mo <= 11) {
      calYear.value = y;
      calMonth.value = mo;
    }
  }
}

function applyTimePart() {
  const ymd = selectedYmd.value || todayYmd.value;
  draft.value = `${ymd}T${timePart.value || '09:00'}`;
}

function selectCalendarDay(ymd: string) {
  if (dateInputType.value === 'datetime-local') {
    draft.value = `${ymd}T${timePart.value || '09:00'}`;
  } else {
    draft.value = ymd;
    commit(ymd);
  }
}

function pickToday() {
  const now = new Date();
  const ymd = toYmd(now.getFullYear(), now.getMonth(), now.getDate());
  calYear.value = now.getFullYear();
  calMonth.value = now.getMonth();
  if (dateInputType.value === 'datetime-local') {
    timePart.value = `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
    draft.value = `${ymd}T${timePart.value}`;
  } else {
    draft.value = ymd;
    commit(ymd);
  }
}

function commitDateDraft() {
  const v = String(draft.value || '').trim();
  commit(v || null);
}

const contactHref = computed(() => {
  const v = String(draft.value || '').trim();
  if (!v || !props.field) return '';
  if (props.field.uidt === UITypes.Email) return `mailto:${v}`;
  if (props.field.uidt === UITypes.PhoneNumber) return `tel:${v}`;
  if (props.field.uidt === UITypes.URL) {
    return /^https?:\/\//i.test(v) ? v : `https://${v}`;
  }
  return '';
});

const contactValidationHint = computed(() => {
  const v = String(draft.value || '').trim();
  if (!v || !props.field) return '';
  if (props.field.uidt === UITypes.Email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) {
    return 'Format: name@example.com';
  }
  if (props.field.uidt === UITypes.URL && !/^(https?:\/\/)?[\w.-]+\.[a-z]{2,}/i.test(v)) {
    return 'Format: https://example.com';
  }
  return '';
});

function commitNumeric(nextNav?: 'tab' | 'shift-enter') {
  if (draft.value === '' || draft.value === null || draft.value === undefined) {
    commit(null, nextNav);
    return;
  }
  let num = Number(draft.value);
  if (!Number.isFinite(num)) {
    commit(null, nextNav);
    return;
  }
  if (props.field?.options_json?.allow_negative === false && num < 0) {
    num = 0;
  }
  commit(num, nextNav);
}

function commitDuration(nextNav?: 'tab' | 'shift-enter') {
  const secs = parseDurationInput(draft.value);
  commit(secs, nextNav);
}

const jsonValidationError = computed(() => {
  if (props.field?.uidt !== UITypes.JSON) return '';
  const raw = String(draft.value ?? '').trim();
  if (!raw) return '';
  try {
    JSON.parse(raw);
    return '';
  } catch (err: any) {
    return `Invalid JSON: ${err?.message || 'syntax error'}`;
  }
});

function commitLongOrJson() {
  if (props.field?.uidt === UITypes.JSON) {
    if (jsonValidationError.value) return;
    const raw = String(draft.value ?? '').trim();
    if (!raw) {
      commit(null);
      return;
    }
    try {
      commit(JSON.parse(raw));
      return;
    } catch {
      return;
    }
  }
  commit(draft.value);
}

watch(
  () => [props.visible, props.field?.id, props.value, props.initialText],
  () => {
    committed = false;
    optionSearch.value = '';
    highlightedOptionIdx.value = 0;
    if (!props.visible || !props.field) return;
    if (props.initialText != null && props.initialText !== '') {
      if (props.field.uidt === UITypes.SingleSelect || props.field.uidt === UITypes.MultiSelect) {
        optionSearch.value = props.initialText;
      } else {
        draft.value = props.initialText;
      }
      nextTick(() => {
        const el = inputEl.value as HTMLInputElement | null;
        if (el) {
          el.focus?.();
          const len = String(el.value ?? '').length;
          el.setSelectionRange?.(len, len);
        }
      });
      return;
    }
    if (props.field.uidt === UITypes.MultiSelect) {
      multiValues.value = Array.isArray(props.value) ? [...props.value] : [];
    } else if (props.field.uidt === UITypes.Attachment) {
      attDraft.value = Array.isArray(props.value) ? props.value.map((x: any) => ({ ...x })) : [];
    } else if (props.field.uidt === UITypes.LinkToAnotherRecord) {
      const rawArr = Array.isArray(props.value) ? props.value : props.value ? [props.value] : [];
      linkedIds.value = rawArr.map((x: any) => (typeof x === 'object' && x ? x.id : x)).filter((x: any) => x !== null && x !== undefined);
      const targetTid = props.field.options_json?.targetTableId;
      if (props.baseId && targetTid) {
        loadingLinks.value = true;
        api
          .get<any>(`/api/v3/data/${props.baseId}/${targetTid}/records?pageSize=100`)
          .then((res) => {
            const rows = res?.records || res?.list || (Array.isArray(res) ? res : []);
            targetRecords.value = rows.map((r: any) => ({ id: r.id, label: extractLinkDisplay(r) }));
          })
          .catch(() => {
            targetRecords.value = [];
          })
          .finally(() => {
            loadingLinks.value = false;
          });
      }
    } else if (props.field.uidt === UITypes.JSON && typeof props.value === 'object' && props.value) {
      draft.value = JSON.stringify(props.value, null, 2);
    } else if (props.field.uidt === UITypes.Duration && props.value !== null && props.value !== undefined) {
      draft.value = formatDurationValue(props.value, props.field.options_json);
    } else if (props.field.uidt === UITypes.Date && props.value) {
      draft.value = String(props.value).slice(0, 10);
      syncCalendarFromDraft();
    } else if (props.field.uidt === UITypes.DateTime && props.value) {
      draft.value = String(props.value).slice(0, 16);
      const tm = String(props.value).match(/T(\d{2}:\d{2})/);
      timePart.value = tm ? tm[1] : '09:00';
      syncCalendarFromDraft();
    } else {
      draft.value = props.value ?? '';
      if (props.field.uidt === UITypes.Date || props.field.uidt === UITypes.DateTime) {
        const now = new Date();
        calYear.value = now.getFullYear();
        calMonth.value = now.getMonth();
      }
    }
    nextTick(() => {
      (inputEl.value as HTMLInputElement | null)?.focus?.();
    });
  },
  { immediate: true },
);

function toggleMulti(val: string) {
  const idx = multiValues.value.indexOf(val);
  if (idx === -1) multiValues.value.push(val);
  else multiValues.value.splice(idx, 1);
}

function commit(val: any, nextNav?: 'tab' | 'shift-tab' | 'shift-enter') {
  if (committed) return;
  committed = true;
  emit('commit', val, nextNav);
}
</script>
