<template>
  <a-modal
    :open="open"
    :footer="null"
    :closable="false"
    width="min(1040px, 92vw)"
    :body-style="{ padding: '0px' }"
    centered
    @cancel="$emit('close')"
  >
    <div
      v-if="record"
      class="flex flex-col rounded-[8px] overflow-hidden border"
      :style="{
        height: '86vh',
        backgroundColor: 'var(--nc-bg-elevated)',
        borderColor: 'var(--nc-border-subtle)',
        boxShadow: 'var(--elevation-high)',
        color: 'var(--nc-text-primary)',
      }"
    >
      <!-- Top Header Bar (58px, 20px bold title) -->
      <header
        class="h-[58px] px-5 border-b flex items-center justify-between gap-3 shrink-0"
        :style="{ borderColor: 'var(--nc-grid-line)' }"
      >
        <div class="flex items-center gap-2 min-w-0">
          <a-button size="small" :disabled="!hasPrev" @click="$emit('prev')">↑</a-button>
          <a-button size="small" :disabled="!hasNext" @click="$emit('next')">↓</a-button>
          <span class="nc-expanded-modal-title text-[20px] font-bold tracking-tight truncate">
            {{ record[displayFieldTitle] || `Record #${record.id}` }}
          </span>
        </div>

        <!-- 3-Mode Segmented Switcher (Fields / File Preview / Comments Focus) -->
        <a-segmented v-model:value="mode" size="small" :options="modeOptions" />

        <div class="flex items-center gap-1.5 shrink-0">
          <span
            v-if="autoSaveState === 'saving'"
            class="nc-autosave-indicator text-[11.5px] font-medium px-2 py-0.5 rounded-full"
            style="background: rgba(22, 110, 225, 0.1); color: #166EE1"
          >
            {{ $t('ux6.saving') }}
          </span>
          <span
            v-else-if="autoSaveState === 'saved'"
            class="nc-autosave-indicator text-[11.5px] font-medium px-2 py-0.5 rounded-full inline-flex items-center gap-1"
            style="background: rgba(4, 138, 14, 0.12); color: rgb(4, 138, 14)"
          >
            <Check class="w-3 h-3" :stroke-width="2.5" />
            <span>{{ $t('ux6.saved') }}</span>
          </span>
          <a-button
            v-if="isDirty"
            size="small"
            type="primary"
            :loading="saving"
            @click="saveRecord"
          >
            {{ $t('common.save') }}
          </a-button>
          <a-button size="small" @click="copyUrl">{{ $t('common.copy') }} URL</a-button>
          <a-button size="small" danger @click="$emit('delete', record.id)">
            {{ $t('common.delete') }}
          </a-button>
          <button type="button" class="nc-icon-btn !w-7 !h-7" @click="$emit('close')">
            <X class="w-4 h-4" />
          </button>
        </div>
      </header>

      <!-- MODE 2: 3-Column File Preview & Clickable Image Annotations -->
      <div v-if="mode === 'files'" class="flex-1 min-h-0 flex overflow-hidden">
        <!-- Left Attachment Strip -->
        <aside
          class="w-[180px] border-r p-3 overflow-y-auto space-y-2 shrink-0"
          :style="{ borderColor: 'var(--nc-grid-line)', backgroundColor: 'var(--color-gray-50)' }"
        >
          <div class="text-xs font-semibold">{{ $t('pass2.attachmentsCount', { count: allAttachments.length }) }}</div>
          <label class="block">
            <span class="nc-primary-btn w-full !h-7 !text-xs cursor-pointer">+ {{ $t('pass2.upload') }}</span>
            <input type="file" class="hidden" @change="uploadAttachment" />
          </label>
          <div
            v-for="att in allAttachments"
            :key="att.id"
            class="p-2 rounded-lg border cursor-pointer text-xs"
            :style="
              selectedAttachment?.id === att.id
                ? { borderColor: '#166EE1', backgroundColor: 'var(--nc-sidebar-active-bg)' }
                : { borderColor: 'var(--nc-border-subtle)' }
            "
            @click="selectedAttachment = att"
          >
            <div class="truncate font-medium">{{ att.title }}</div>
            <div class="text-[10px] opacity-60">{{ Math.round((att.size || 0) / 1024) }} KB</div>
          </div>
        </aside>

        <!-- Center Black Image Preview Canvas with Clickable Pin Annotations -->
        <div
          class="flex-1 bg-black flex items-center justify-center relative overflow-hidden p-4"
        >
          <div v-if="selectedAttachment" class="relative inline-block max-w-full max-h-full">
            <img
              :src="resolveUrl(selectedAttachment.url)"
              :alt="selectedAttachment.title"
              class="max-w-full max-h-[560px] object-contain cursor-crosshair select-none"
              @click="onImageAnnotateClick"
            />
            <!-- Rendered Image Annotation Pins -->
            <div
              v-for="(pin, idx) in attachmentPins"
              :key="pin.id"
              class="absolute w-6 h-6 -ml-3 -mt-3 rounded-full bg-[#166EE1] text-white text-[11px] font-bold flex items-center justify-center border-2 border-white shadow-lg"
              :style="{
                left: `${pin.annotation_coords_json?.x ?? 50}%`,
                top: `${pin.annotation_coords_json?.y ?? 50}%`,
              }"
              :title="renderTipTapPlain(pin.content_json)"
            >
              {{ idx + 1 }}
            </div>
          </div>
          <div v-else class="text-xs text-gray-400">{{ $t('pass2.noAttachmentSelected') }}</div>
          <div
            v-if="selectedAttachment"
            class="absolute bottom-3 left-3 px-2.5 py-1 rounded bg-black/75 text-white text-[11px] whitespace-nowrap pointer-events-none"
          >
            {{ $t('pass2.pinAnnotationHint') }}
          </div>
        </div>

        <!-- Right Annotation Comments List + OCR Extract -->
        <aside
          class="w-[260px] border-l p-3 overflow-y-auto space-y-3 shrink-0"
          :style="{ borderColor: 'var(--nc-grid-line)' }"
        >
          <div v-if="selectedAttachment" class="space-y-2 pb-2 border-b" :style="{ borderColor: 'var(--nc-grid-line)' }">
            <a-button
              size="small"
              type="primary"
              block
              :loading="extractingOcr"
              @click="extractSelectedAttachment"
            >
              ✨ {{ $t('phase7.nocoAi.extractFieldsBtn') }}
            </a-button>
            <div
              v-if="extractPreview"
              class="p-2.5 rounded-[6px] border space-y-2 text-[11.5px]"
              :style="{
                backgroundColor: 'var(--nc-bg-subtler)',
                borderColor: 'var(--at-blue)',
              }"
            >
              <div class="font-semibold flex items-center justify-between gap-1">
                <span>{{ $t('phase7.nocoAi.extractPreviewTitle') }}</span>
                <button
                  type="button"
                  class="border-0 bg-transparent cursor-pointer text-xs opacity-65"
                  @click="extractPreview = null"
                >
                  ×
                </button>
              </div>
              <div class="space-y-1 max-h-[180px] overflow-y-auto">
                <div
                  v-for="(val, key) in extractPreview.extracted"
                  :key="key"
                  class="flex items-start justify-between gap-2 text-[11px]"
                >
                  <span class="font-medium opacity-70">{{ key }}:</span>
                  <span class="font-semibold text-right break-all">{{ val }}</span>
                </div>
              </div>
              <a-button
                size="small"
                type="primary"
                block
                :loading="applyingOcr"
                @click="applyExtractedFields"
              >
                {{ $t('phase7.nocoAi.extractApplyBtn') }}
              </a-button>
            </div>
          </div>
          <div class="text-xs font-semibold">{{ $t('pass2.imageAnnotationsCount', { count: attachmentPins.length }) }}</div>
          <div
            v-for="(pin, idx) in attachmentPins"
            :key="pin.id"
            class="p-2 rounded-lg border text-xs space-y-1"
            :style="{ borderColor: 'var(--nc-border-subtle)' }"
          >
            <div class="font-semibold text-[#166EE1]">Pin #{{ idx + 1 }} · {{ pin.author_name }}</div>
            <div>{{ renderTipTapPlain(pin.content_json) }}</div>
          </div>
        </aside>
      </div>

      <!-- MODE 1 (Fields + Comments Split) & MODE 3 (Comments Focus) -->
      <div v-else class="flex-1 min-h-0 flex overflow-hidden">
        <!-- Left Fields Pane (hidden in Comments Focus mode) -->
        <div
          v-if="mode === 'fields'"
          ref="fieldsPaneRef"
          class="nc-expanded-fields-pane flex-1 overflow-y-auto p-6 space-y-5 border-r"
          :style="{ borderColor: 'var(--nc-grid-line)' }"
        >
          <div v-for="field in fields" :key="field.id" class="group space-y-1.5">
            <div class="flex items-center justify-between">
              <label
                class="text-[13px] font-medium flex items-center gap-2"
                :style="{ color: 'var(--nc-text-secondary)' }"
              >
                <component
                  :is="iconForFieldType(field.uidt)"
                  class="w-[15px] h-[15px] shrink-0 opacity-75"
                  :stroke-width="1.75"
                />
                <span>{{ field.title }}</span>
                <span
                  v-if="field.options_json?.readOnlyLock?.locked"
                  class="px-1.5 py-0.5 rounded text-[10px] font-medium"
                  style="background: #fef2f2; color: #b91c1c"
                  :title="$t('fieldLock.cellPopoverMessage')"
                >
                  🔒 {{ $t('fieldLock.statusLocked') }}
                </span>
              </label>
              <div class="flex items-center gap-2">
                <button
                  v-if="!isFieldLocked(field) && (field.options_json?.aiPrompt || field.options_json?.prompt)"
                  type="button"
                  class="border-0 bg-transparent text-[#7c3aed] text-[11px] font-medium cursor-pointer"
                  @click="runAiPromptField(field)"
                >
                  ✨ {{ $t('pass2.runAiPrompt') }}
                </button>
                <button
                  type="button"
                  class="nc-field-comment-add opacity-0 group-hover:opacity-100 border-0 bg-transparent text-[#166EE1] text-[11px] cursor-pointer"
                  @click="commentFieldTarget = field"
                >
                  💬 {{ $t('ux6.commentOnField') }}
                </button>
              </div>
            </div>

            <!-- Field Editor (disabled automatically when field is read-only/locked) -->
            <a-select
              v-if="field.uidt === UITypes.SingleSelect"
              v-model:value="draft[field.title]"
              size="large"
              style="width: 100%"
              allow-clear
              :disabled="isFieldLocked(field)"
              @change="(v: any) => autoSaveField(field.title, v ?? null)"
            >
              <a-select-option
                v-for="opt in field.options_json?.options || []"
                :key="opt.id || opt.title"
                :value="opt.title"
              >
                <span
                  class="inline-flex items-center h-[22px] px-2.5 rounded-full text-[12.5px] font-medium leading-none"
                  :style="selectPillStyle(field, opt.title)"
                >
                  {{ opt.title }}
                </span>
              </a-select-option>
            </a-select>

            <a-select
              v-else-if="field.uidt === UITypes.MultiSelect"
              :value="asMultiArray(draft[field.title])"
              mode="multiple"
              size="large"
              style="width: 100%"
              allow-clear
              :disabled="isFieldLocked(field)"
              @change="(v: any) => { draft[field.title] = v; autoSaveField(field.title, v); }"
            >
              <template #tagRender="{ value, closable, onClose }">
                <span
                  class="inline-flex items-center gap-1 h-[22px] px-2.5 mr-1 my-0.5 rounded-full text-[12px] font-medium"
                  :style="selectPillStyle(field, value)"
                >
                  <span>{{ value }}</span>
                  <button
                    v-if="closable && !isFieldLocked(field)"
                    type="button"
                    class="border-0 bg-transparent p-0 text-[11px] leading-none cursor-pointer opacity-60 hover:opacity-100"
                    :style="{ color: 'inherit' }"
                    @mousedown.prevent
                    @click.stop="onClose"
                  >
                    ×
                  </button>
                </span>
              </template>
              <a-select-option
                v-for="opt in field.options_json?.options || []"
                :key="opt.id || opt.title"
                :value="opt.title"
              >
                <span
                  class="inline-flex items-center h-[22px] px-2.5 rounded-full text-[12px] font-medium"
                  :style="selectPillStyle(field, opt.title)"
                >
                  {{ opt.title }}
                </span>
              </a-select-option>
            </a-select>

            <a-input-number
              v-else-if="field.uidt === UITypes.Currency"
              v-model:value="draft[field.title]"
              size="large"
              style="width: 100%"
              class="tabular-nums !text-[14px]"
              :disabled="isFieldLocked(field)"
              :addon-before="getCurrencySymbol(field.options_json)"
              :formatter="(v: any) => `${v ?? ''}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')"
              :parser="(v: string) => v.replace(/,/g, '')"
              @change="isDirty = true"
              @blur="autoSaveField(field.title, draft[field.title])"
            />

            <a-input-number
              v-else-if="isNumericUidt(field.uidt)"
              v-model:value="draft[field.title]"
              size="large"
              style="width: 100%"
              class="tabular-nums !text-[14px]"
              :disabled="isFieldLocked(field)"
              @change="isDirty = true"
              @blur="autoSaveField(field.title, draft[field.title])"
            />

            <a-date-picker
              v-else-if="isDateUidt(field.uidt)"
              :value="asDateIso(draft[field.title])"
              size="large"
              style="width: 100%"
              value-format="YYYY-MM-DD"
              format="YYYY-MM-DD"
              :disabled="isFieldLocked(field)"
              allow-clear
              @change="(val: any) => { draft[field.title] = val || null; autoSaveField(field.title, val || null); }"
            />

            <!-- Unified RoyCheckbox with Instant Auto-Save -->
            <div
              v-else-if="field.uidt === UITypes.Checkbox"
              class="pt-0.5 flex items-center"
            >
              <CommonRoyCheckbox
                :data-checkbox-field="field.title"
                class="nc-expanded-checkbox-btn"
                :checked="Boolean(draft[field.title])"
                :disabled="isFieldLocked(field)"
                @toggle="(v) => autoSaveField(field.title, v)"
              />
            </div>

            <div
              v-else-if="field.uidt === UITypes.LongText"
              class="space-y-1.5"
            >
              <a-textarea
                v-model:value="draft[field.title]"
                class="!text-[14px]"
                :rows="3"
                :disabled="isFieldLocked(field)"
                @change="isDirty = true"
                @blur="autoSaveField(field.title, draft[field.title])"
              />
              <div
                v-if="extractLinks(draft[field.title]).length > 0"
                class="flex flex-wrap gap-1.5 pt-0.5"
              >
                <a
                  v-for="(lk, lkIdx) in extractLinks(draft[field.title])"
                  :key="lkIdx"
                  :href="lk.href"
                  :target="lk.type === 'url' ? '_blank' : undefined"
                  rel="noopener noreferrer"
                  class="rt-expanded-link-chip inline-flex items-center gap-1 px-2 py-0.5 rounded-[5px] border text-[12px] text-[#166EE1] hover:underline max-w-full truncate"
                  :style="{
                    backgroundColor: 'rgba(22, 110, 225, 0.06)',
                    borderColor: 'rgba(22, 110, 225, 0.25)',
                  }"
                  @click.stop
                >
                  <span>↗</span>
                  <span class="truncate">{{ lk.text }}</span>
                </a>
              </div>
            </div>

            <div
              v-else-if="field.uidt === UITypes.Attachment"
              class="space-y-2"
              @mouseenter="focusedAttachmentFieldTitle = field.title"
            >
              <div class="flex flex-wrap items-center gap-2">
                <div
                  v-for="(att, attIdx) in Array.isArray(draft[field.title]) ? draft[field.title] : []"
                  :key="att.id || attIdx"
                  class="group relative pl-1.5 pr-2 py-1 rounded-[6px] border text-xs flex items-center gap-2 cursor-pointer hover:bg-[var(--nc-hover-bg)]"
                  :style="{ borderColor: 'var(--nc-border-subtle)' }"
                  @click="openExpandedLightbox(field.title, attIdx)"
                >
                  <img
                    v-if="isImgAtt(att)"
                    :src="resolveUrl(att.thumbnailUrl || att.url)"
                    :alt="att.title || 'Attachment'"
                    class="w-8 h-8 rounded-[4px] object-cover border shrink-0"
                    :style="{ borderColor: 'var(--nc-border-subtle)' }"
                  />
                  <span v-else class="w-8 h-8 rounded-[4px] flex items-center justify-center text-[10px] font-bold shrink-0" :style="{ backgroundColor: 'var(--nc-bg-subtle)' }">
                    📎
                  </span>
                  <span class="max-w-[160px] truncate font-medium">{{ att.title || att.filename || 'Attachment' }}</span>
                  <button
                    v-if="!isFieldLocked(field)"
                    type="button"
                    class="w-5 h-5 rounded border-0 bg-transparent text-red-500 hover:bg-red-500/10 cursor-pointer flex items-center justify-center shrink-0"
                    :title="$t('attachment.delete')"
                    @click.stop="removeExpandedAttachment(field.title, attIdx)"
                  >
                    ×
                  </button>
                </div>
                <label
                  v-if="!isFieldLocked(field)"
                  class="h-[30px] px-2.5 rounded-[6px] border text-xs font-medium text-[#166EE1] inline-flex items-center cursor-pointer hover:bg-[var(--nc-hover-bg)]"
                  :style="{ borderColor: 'var(--nc-border-subtle)' }"
                >
                  + {{ $t('attachment.upload') }}
                  <input type="file" multiple class="hidden" @change="(e) => uploadAttachmentToField(field.title, e)" />
                </label>
                <a-button
                  v-if="Array.isArray(draft[field.title]) && draft[field.title].length > 0"
                  size="small"
                  :loading="extractingOcr && extractFieldId === field.id"
                  class="!text-[11.5px]"
                  @click="extractAttachmentField(field, 0)"
                >
                  ✨ {{ $t('phase7.nocoAi.extractFieldsBtn') }}
                </a-button>
              </div>
              <div class="text-[11px] opacity-60">
                {{ $t('attachment.pasteHint') }}
              </div>
              <div
                v-if="extractPreview && extractPreview.attachmentFieldId === field.id"
                class="p-3 rounded-[6px] border space-y-2 text-xs"
                :style="{
                  backgroundColor: 'var(--nc-bg-subtler)',
                  borderColor: 'var(--at-blue)',
                  boxShadow: 'var(--elevation-low)',
                }"
              >
                <div class="flex items-center justify-between gap-2">
                  <span class="font-semibold">
                    ✨ {{ $t('phase7.nocoAi.extractPreviewTitle') }}
                  </span>
                  <span class="text-[10.5px] font-mono opacity-65">
                    {{ extractPreview.provider }} · {{ extractPreview.model }}
                  </span>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  <div
                    v-for="(val, key) in extractPreview.extracted"
                    :key="key"
                    class="px-2 py-1 rounded border flex items-center justify-between gap-2 text-[11.5px]"
                    :style="{
                      backgroundColor: 'var(--nc-bg-elevated)',
                      borderColor: 'var(--nc-border-subtle)',
                    }"
                  >
                    <span class="opacity-70 truncate">{{ key }}</span>
                    <span class="font-semibold truncate">{{ val }}</span>
                  </div>
                </div>
                <div class="flex items-center justify-end gap-2 pt-1">
                  <a-button size="small" @click="extractPreview = null">
                    {{ $t('common.cancel') }}
                  </a-button>
                  <a-button
                    size="small"
                    type="primary"
                    :loading="applyingOcr"
                    @click="applyExtractedFields"
                  >
                    {{ $t('phase7.nocoAi.extractApplyBtn') }}
                  </a-button>
                </div>
              </div>
            </div>

            <div
              v-else-if="field.uidt === UITypes.Button"
              class="flex items-center gap-2"
            >
              <a-button
                type="primary"
                size="small"
                :loading="triggeringButtonId === field.id"
                @click="triggerButtonField(field)"
              >
                {{ field.options_json?.label || field.title }}
              </a-button>
              <span class="text-[11px] opacity-60">
                {{ field.options_json?.action || 'action' }}
              </span>
            </div>

            <div
              v-else-if="field.uidt === UITypes.LinkToAnotherRecord"
              class="flex flex-wrap items-center gap-1.5 min-h-[32px] px-2.5 py-1.5 rounded-md border"
              :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--color-gray-50)' }"
            >
              <span
                v-for="(lbl, idx) in formatLinkList(draft[field.title])"
                :key="idx"
                class="px-2 py-0.5 rounded-full text-xs font-medium bg-[rgba(22, 110, 225,0.14)] text-[#166EE1]"
              >
                {{ lbl }}
              </span>
              <span v-if="formatLinkList(draft[field.title]).length === 0" class="text-xs opacity-50">
                {{ $t('pass2.noLinkedRecords') }}
              </span>
            </div>

            <div v-else class="space-y-1.5">
              <a-input
                v-model:value="draft[field.title]"
                size="large"
                class="!text-[14px] !h-[38px]"
                :disabled="isFieldLocked(field)"
                @change="isDirty = true"
                @blur="!isFieldLocked(field) && autoSaveField(field.title, draft[field.title])"
              />
              <div
                v-if="extractLinks(draft[field.title]).length > 0"
                class="flex flex-wrap gap-1.5 pt-0.5"
              >
                <a
                  v-for="(lk, lkIdx) in extractLinks(draft[field.title])"
                  :key="lkIdx"
                  :href="lk.href"
                  :target="lk.type === 'url' ? '_blank' : undefined"
                  rel="noopener noreferrer"
                  class="rt-expanded-link-chip inline-flex items-center gap-1 px-2 py-0.5 rounded-[5px] border text-[12px] text-[#166EE1] hover:underline max-w-full truncate"
                  :style="{
                    backgroundColor: 'rgba(22, 110, 225, 0.06)',
                    borderColor: 'rgba(22, 110, 225, 0.25)',
                  }"
                  @click.stop
                >
                  <span>↗</span>
                  <span class="truncate">{{ lk.text }}</span>
                </a>
              </div>
            </div>
          </div>
        </div>

        <!-- Right Comments & Revision History Pane (330px Airtable subtle rail) -->
        <aside
          class="flex flex-col min-h-0"
          :class="mode === 'discussion' ? 'flex-1' : 'w-[330px] shrink-0'"
          :style="{ backgroundColor: 'var(--nc-bg-subtler)' }"
        >
          <!-- Pane Header Tab Switcher: Comments | Revision history (P1-7 / P2-5 polish) -->
          <div
            class="px-3 pt-2.5 pb-2 border-b flex items-center justify-between gap-2 shrink-0"
            :style="{ borderColor: 'var(--nc-grid-line)' }"
          >
            <a-select
              v-model:value="rightTab"
              size="small"
              style="width: 175px"
              data-testid="expanded-activity-filter"
            >
              <a-select-option value="all">{{ $t('revisionPro.allActivity') }}</a-select-option>
              <a-select-option value="revisions">
                {{ $t('p1.recordActivity.revisionHistory') }} ({{ revisions.length }})
              </a-select-option>
              <a-select-option value="comments">
                {{ $t('p1.recordActivity.comments') }} ({{ comments.length }})
              </a-select-option>
            </a-select>
            <a-checkbox v-if="rightTab === 'comments' || rightTab === 'all'" v-model:checked="showResolved">
              <span class="text-[11px]">{{ $t('p1.recordActivity.resolved') }}</span>
            </a-checkbox>
          </div>

          <!-- Unified / Filtered Activity & Revision History Feed -->
          <div class="flex-1 overflow-y-auto p-3 space-y-3" data-testid="expanded-activity-feed">
            <!-- Revision History Diff Cards (shown in 'all' or 'revisions') -->
            <template v-if="rightTab === 'revisions' || rightTab === 'all'">
              <div
                v-if="rightTab === 'revisions' && revisions.length === 0"
                class="py-12 px-4 text-center space-y-1.5"
              >
                <div class="text-[13px] font-semibold opacity-75">
                  {{ $t('p1.recordActivity.noRevisions') }}
                </div>
                <div class="text-[11.5px] opacity-55">
                  {{ $t('p1.recordActivity.noRevisionsHint') }}
                </div>
              </div>
              <div
                v-for="rev in revisions"
                :key="rev.id"
                class="nc-audit-card rounded-xl border p-3 space-y-2.5 text-xs"
                :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-elevated)' }"
                data-testid="revision-diff-card"
              >
                <div class="flex items-center justify-between gap-2">
                  <div class="flex items-center gap-2 min-w-0">
                    <span
                      class="w-5 h-5 rounded-full shrink-0 flex items-center justify-center text-[10px] font-bold text-white"
                      style="background: #d97706"
                    >
                      {{ (rev.actor_name || 'U').slice(0, 1).toUpperCase() }}
                    </span>
                    <span class="font-medium truncate">
                      {{ rev.actor_name || 'Owner' }} {{ $t('revisionPro.editedRecord') }}
                    </span>
                  </div>
                  <span class="text-[10.5px] opacity-60 shrink-0" :title="new Date(rev.created_at).toLocaleString()">
                    {{ formatRelativeTime(rev.created_at) }}
                  </span>
                </div>

                <div class="space-y-2 pl-7">
                  <div
                    v-for="(ch, i) in rev.changes_json || []"
                    :key="i"
                    class="nc-audit-change space-y-1"
                  >
                    <div class="text-[10px] font-semibold uppercase tracking-wide opacity-65">
                      {{ ch.fieldTitle }}
                    </div>
                    <div class="flex items-center gap-1.5 flex-wrap">
                      <span
                        v-if="ch.oldValue !== null && ch.oldValue !== undefined && ch.oldValue !== ''"
                        class="inline-flex items-center px-2 py-0.5 rounded-full text-[11.5px] line-through"
                        style="background: #fee2e2; color: #b91c1c"
                        data-testid="revision-old-pill"
                      >
                        {{ formatAuditVal(ch.oldValue) }}
                      </span>
                      <span
                        v-if="ch.oldValue !== null && ch.oldValue !== undefined && ch.oldValue !== ''"
                        class="text-[11px] opacity-50"
                      >
                        →
                      </span>
                      <span
                        class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11.5px] font-medium"
                        :style="revisionNewPillStyle(ch.fieldTitle, ch.newValue)"
                        data-testid="revision-new-pill"
                      >
                        <span class="text-[10px] font-bold opacity-75">+</span>
                        <span>{{ formatAuditVal(ch.newValue) }}</span>
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </template>

            <!-- Comments List (shown in 'all' or 'comments') -->
            <template v-if="rightTab === 'comments' || rightTab === 'all'">
              <div
                v-for="cmt in visibleComments"
                :key="cmt.id"
                class="rounded-xl border p-3 space-y-2 text-xs"
                :style="{
                  borderColor: cmt.is_pinned ? '#166EE1' : 'var(--nc-border-subtle)',
                  opacity: cmt.is_resolved ? 0.65 : 1,
                }"
              >
                <div class="flex items-center justify-between gap-2">
                  <div class="flex items-center gap-1.5 min-w-0">
                    <span class="nc-comment-author font-semibold truncate">{{ cmt.author_name || 'User' }}</span>
                    <span
                      v-if="cmt.field_id"
                      class="nc-comment-field-chip px-1.5 py-0.5 rounded text-[10px] font-medium"
                      style="background: rgba(22, 110, 225,0.14); color: #166EE1"
                    >
                      {{ fieldTitleById(cmt.field_id) }}
                    </span>
                    <a-tag v-if="cmt.is_pinned" color="blue" class="!m-0 !text-[10px]">{{ $t('pass2.pinned') }}</a-tag>
                    <a-tag v-if="cmt.is_resolved" color="green" class="!m-0 !text-[10px]">{{ $t('pass2.resolved') }}</a-tag>
                  </div>
                  <div class="flex items-center gap-1 shrink-0">
                    <button type="button" class="nc-mini-act" :title="$t('pass2.react')" @click="toggleReaction(cmt.id, '👍')">👍</button>
                    <button type="button" class="nc-mini-act" :title="$t('pass2.reply')" @click="replyTarget = cmt">↩</button>
                    <button type="button" class="nc-mini-act nc-resolve-comment-btn" :title="$t('pass2.resolve')" @click="toggleResolve(cmt)">✓</button>
                    <button type="button" class="nc-mini-act" :title="$t('pass2.pin')" @click="togglePin(cmt)">📌</button>
                  </div>
                </div>

                <div class="nc-comment-body text-[13px] leading-relaxed">
                  {{ renderTipTapPlain(cmt.content_json) }}
                </div>

                <!-- Reactions -->
                <div v-if="cmt.reactions && cmt.reactions.length > 0" class="flex flex-wrap gap-1">
                  <span
                    v-for="(cnt, emo) in groupReactions(cmt.reactions)"
                    :key="emo"
                    class="px-1.5 py-0.5 rounded-full text-[11px] border cursor-pointer"
                    :style="{ borderColor: 'var(--nc-border-subtle)' }"
                    @click="toggleReaction(cmt.id, String(emo))"
                  >
                    {{ emo }} {{ cnt }}
                  </span>
                </div>

                <!-- Nested Replies -->
                <div v-if="cmt.replies && cmt.replies.length > 0" class="nc-comment-reply pl-4 border-l-2 space-y-2" :style="{ borderColor: 'var(--nc-grid-line)' }">
                  <div v-for="rep in cmt.replies" :key="rep.id" class="space-y-0.5">
                    <div class="font-semibold text-[11.5px]">{{ rep.author_name || 'User' }}</div>
                    <div class="text-[12.5px]">{{ renderTipTapPlain(rep.content_json) }}</div>
                  </div>
                </div>
              </div>

              <div v-if="rightTab === 'comments' && visibleComments.length === 0" class="py-10 text-center text-xs opacity-60">
                {{ $t('p1.recordActivity.noComments') }}
              </div>
              <div v-if="rightTab === 'all' && visibleComments.length === 0 && revisions.length === 0" class="py-10 text-center text-xs opacity-60">
                {{ $t('p1.recordActivity.noRevisions') }}
              </div>
            </template>
          </div>

          <!-- TipTap Composer Footer -->
          <div
            v-if="rightTab === 'comments' || rightTab === 'all'"
            class="p-3 border-t space-y-1.5 shrink-0"
            :style="{ borderColor: 'var(--nc-grid-line)' }"
          >
            <div v-if="replyTarget || commentFieldTarget" class="flex items-center justify-between text-[11px] text-[#166EE1]">
              <span v-if="replyTarget">{{ $t('pass2.replyingTo', { name: replyTarget.author_name }) }}</span>
              <span v-else-if="commentFieldTarget">{{ $t('pass2.commentingOnField', { field: commentFieldTarget.title }) }}</span>
              <button type="button" class="border-0 bg-transparent cursor-pointer text-xs" @click="replyTarget = null; commentFieldTarget = null">×</button>
            </div>
            <RecordTipTapCommentEditor
              :sending="sendingComment"
              @submit="postComment"
            />
          </div>
        </aside>
      </div>
    </div>
    <!-- Fullscreen Attachment Lightbox -->
    <CommonAttachmentLightbox
      :open="expandedLightboxOpen"
      :attachments="expandedLightboxList"
      :initial-index="expandedLightboxIdx"
      :can-delete="true"
      @close="expandedLightboxOpen = false"
      @delete="(idx) => removeExpandedAttachment(expandedLightboxFieldTitle, idx)"
    />
  </a-modal>
</template>

<script setup lang="ts">
import {
  extractLinkDisplay,
  formatCellDisplay,
  getCurrencySymbol,
  resolveSelectOptionStyle,
} from '~/utils/cellFormat';
import { iconForFieldType } from '~/utils/fieldIcons';
import { extractLinks } from '~/utils/linkify';
import { Check, X } from 'lucide-vue-next';
import {
  UITypes,
  type AiAttachmentExtractResult,
  type AttachmentMeta,
  type CommentDto,
  type FieldDto,
  type RecordDto,
  type RecordRevisionDto,
} from '@nc/shared';
import { message } from 'ant-design-vue';

const props = defineProps<{
  open: boolean;
  baseId: string;
  tableId: string;
  fields: FieldDto[];
  record: RecordDto | null;
  hasPrev?: boolean;
  hasNext?: boolean;
}>();

const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'prev'): void;
  (e: 'next'): void;
  (e: 'saved', record: RecordDto): void;
  (e: 'delete', rowId: string | number): void;
}>();

const { t } = useI18n();
const api = useApi();
const authStore = useAuthStore();

const mode = ref<'fields' | 'files' | 'discussion'>('fields');
const modeOptions = computed(() => [
  { label: t('batch4.modeFieldsComments'), value: 'fields' },
  { label: t('batch4.modeFilePreview'), value: 'files' },
  { label: t('batch4.modeCommentsFocus'), value: 'discussion' },
]);
const rightTab = ref<'all' | 'comments' | 'revisions'>('all');
const showResolved = ref(true);

function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return t('revisionPro.justNow');
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return t('revisionPro.minutesAgo', { count: mins });
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return t('revisionPro.hoursAgo', { count: hrs });
  const days = Math.floor(hrs / 24);
  return t('revisionPro.daysAgo', { count: days });
}

function revisionNewPillStyle(fieldTitle: string, val: any) {
  const f = props.fields.find((x) => x.title === fieldTitle);
  if (f && (f.uidt === UITypes.SingleSelect || f.uidt === UITypes.MultiSelect) && typeof val === 'string') {
    return selectPillStyle(f, val);
  }
  return { backgroundColor: '#dcfce7', color: '#166534' };
}

const draft = reactive<Record<string, any>>({});
const isDirty = ref(false);
const saving = ref(false);
const triggeringButtonId = ref<string | null>(null);

const comments = ref<CommentDto[]>([]);
const revisions = ref<RecordRevisionDto[]>([]);
const sendingComment = ref(false);
const replyTarget = ref<CommentDto | null>(null);
const commentFieldTarget = ref<FieldDto | null>(null);
const selectedAttachment = ref<AttachmentMeta | null>(null);
const extractingOcr = ref(false);
const applyingOcr = ref(false);
const extractFieldId = ref<string | null>(null);
const extractPreview = ref<
  (AiAttachmentExtractResult & { attachmentFieldId: string; attachmentIndex: number }) | null
>(null);

const displayFieldTitle = computed(
  () => props.fields.find((f) => f.is_display_value)?.title || props.fields[0]?.title || 'Title',
);

const allAttachments = computed<AttachmentMeta[]>(() => {
  if (!props.record) return [];
  const list: AttachmentMeta[] = [];
  for (const f of props.fields) {
    if (f.uidt === UITypes.Attachment && Array.isArray(draft[f.title])) {
      list.push(...draft[f.title]);
    }
  }
  return list;
});

const visibleComments = computed(() =>
  showResolved.value ? comments.value : comments.value.filter((c) => !c.is_resolved),
);

const attachmentPins = computed(() => {
  if (!selectedAttachment.value) return [];
  return comments.value.filter(
    (c) => c.attachment_id === selectedAttachment.value?.id && c.annotation_coords_json,
  );
});

function fieldTitleById(fid: string) {
  return props.fields.find((f) => f.id === fid)?.title || 'Field';
}

function resolveUrl(url: string) {
  return url.startsWith('http') ? url : `${api.apiBase}${url}`;
}

function renderTipTapPlain(node: any): string {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (node.text) return String(node.text);
  if (Array.isArray(node.content)) return node.content.map(renderTipTapPlain).join(' ');
  return '';
}

function groupReactions(reactions: Array<{ emoji: string }>) {
  const counts: Record<string, number> = {};
  for (const r of reactions) counts[r.emoji] = (counts[r.emoji] || 0) + 1;
  return counts;
}

async function loadCollaboration() {
  if (!props.record || !props.baseId || !props.tableId) return;
  const [cmts, revs] = await Promise.all([
    api.request<CommentDto[]>(
      `/api/v1/bases/${props.baseId}/tables/${props.tableId}/records/${props.record.id}/comments`,
    ),
    api.request<RecordRevisionDto[]>(
      `/api/v1/bases/${props.baseId}/tables/${props.tableId}/records/${props.record.id}/revisions`,
    ),
  ]);
  comments.value = cmts || [];
  revisions.value = revs || [];
}

const fieldsPaneRef = ref<HTMLElement | null>(null);
const autoSaveState = ref<'idle' | 'saving' | 'saved'>('idle');
const wasOpen = ref(false);
const lastOpenedRecordId = ref<string | null>(null);

watch(
  [() => props.open, () => (props.record?.id != null ? String(props.record.id) : null)],
  async ([isOpen, nextId]) => {
    if (!isOpen || !props.record || !nextId) {
      wasOpen.value = false;
      lastOpenedRecordId.value = null;
      return;
    }
    const isFreshOpen = !wasOpen.value;
    const isDifferentRecord = nextId !== lastOpenedRecordId.value;
    wasOpen.value = true;
    lastOpenedRecordId.value = nextId;

    if (isFreshOpen || isDifferentRecord) {
      Object.keys(draft).forEach((k) => delete draft[k]);
      for (const f of props.fields) {
        draft[f.title] = props.record[f.title];
      }
      isDirty.value = false;
      autoSaveState.value = 'idle';
      replyTarget.value = null;
      commentFieldTarget.value = null;
      extractPreview.value = null;
      selectedAttachment.value = allAttachments.value[0] || null;
      nextTick(() => {
        if (fieldsPaneRef.value) fieldsPaneRef.value.scrollTop = 0;
      });
      await loadCollaboration();
    }
  },
  { immediate: true },
);

watch(
  () => props.record,
  (rec) => {
    if (!props.open || !rec) return;
    if (String(rec.id) !== lastOpenedRecordId.value) return;
    // Sync computed/system values in-place on same record without ever resetting scrollTop
    for (const f of props.fields) {
      if (f.is_computed || f.is_system) {
        draft[f.title] = rec[f.title];
      }
    }
  },
);

function isFieldLocked(field: FieldDto): boolean {
  return Boolean(
    field.is_computed ||
      field.is_system ||
      field.options_json?.readOnlyLock?.locked === true,
  );
}

function isNumericUidt(uidt: string): boolean {
  return [
    UITypes.Number,
    UITypes.Decimal,
    UITypes.Percent,
    UITypes.Duration,
    UITypes.Rating,
    UITypes.Year,
  ].includes(uidt as UITypes);
}

function isDateUidt(uidt: string): boolean {
  return [UITypes.Date, UITypes.DateTime].includes(uidt as UITypes);
}

function asDateIso(val: any): string | undefined {
  if (!val) return undefined;
  const s = String(val);
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  return undefined;
}

async function autoSaveField(fieldTitle: string, nextVal: any) {
  if (!props.record || !props.baseId || !props.tableId) return;
  const targetField = props.fields.find((f) => f.title === fieldTitle);
  if (targetField && isFieldLocked(targetField)) {
    draft[fieldTitle] = props.record[fieldTitle];
    message.warning(t('fieldLock.cellPopoverMessage'));
    return;
  }
  draft[fieldTitle] = nextVal;
  autoSaveState.value = 'saving';
  try {
    const updated = await api.request<RecordDto>(
      `/api/v3/data/${props.baseId}/${props.tableId}/records/${props.record.id}`,
      { method: 'PATCH', body: { [fieldTitle]: nextVal } },
    );
    isDirty.value = false;
    autoSaveState.value = 'saved';
    emit('saved', updated);
  } catch (err: any) {
    isDirty.value = true;
    autoSaveState.value = 'idle';
    message.error(err?.data?.message || err?.message || t('pass2.saveFailed'));
  }
}

async function saveRecord() {
  if (!props.record) return;
  saving.value = true;
  try {
    const patch: Record<string, any> = {};
    for (const f of props.fields) {
      if (!isFieldLocked(f) && f.uidt !== UITypes.LinkToAnotherRecord) {
        patch[f.title] = draft[f.title];
      }
    }
    const updated = await api.request<RecordDto>(
      `/api/v3/data/${props.baseId}/${props.tableId}/records/${props.record.id}`,
      { method: 'PATCH', body: patch },
    );
    isDirty.value = false;
    emit('saved', updated);
    await loadCollaboration();
    message.success(t('pass2.recordSaved'));
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || t('pass2.saveFailed'));
  } finally {
    saving.value = false;
  }
}

async function postComment(contentJson: Record<string, any>) {
  if (!props.record) return;
  sendingComment.value = true;
  try {
    await api.request(
      `/api/v1/bases/${props.baseId}/tables/${props.tableId}/records/${props.record.id}/comments`,
      {
        method: 'POST',
        body: {
          content_json: contentJson,
          parent_comment_id: replyTarget.value?.id ?? null,
          field_id: commentFieldTarget.value?.id ?? null,
        },
      },
    );
    replyTarget.value = null;
    commentFieldTarget.value = null;
    await loadCollaboration();
  } finally {
    sendingComment.value = false;
  }
}

async function onImageAnnotateClick(e: MouseEvent) {
  if (!props.record || !selectedAttachment.value) return;
  const img = e.currentTarget as HTMLImageElement;
  const rect = img.getBoundingClientRect();
  const x = Number((((e.clientX - rect.left) / rect.width) * 100).toFixed(1));
  const y = Number((((e.clientY - rect.top) / rect.height) * 100).toFixed(1));
  const text = window.prompt('Image annotation comment:');
  if (!text?.trim()) return;
  await api.request(
    `/api/v1/bases/${props.baseId}/tables/${props.tableId}/records/${props.record.id}/comments`,
    {
      method: 'POST',
      body: {
        attachment_id: selectedAttachment.value.id,
        annotation_coords_json: { x, y },
        content_json: {
          type: 'doc',
          content: [{ type: 'paragraph', content: [{ type: 'text', text: text.trim() }] }],
        },
      },
    },
  );
  await loadCollaboration();
}

async function toggleReaction(commentId: string, emoji: string) {
  await api.request(`/api/v1/comments/${commentId}/reactions`, {
    method: 'POST',
    body: { emoji },
  });
  await loadCollaboration();
}

async function toggleResolve(cmt: CommentDto) {
  await api.request(`/api/v1/comments/${cmt.id}`, {
    method: 'PATCH',
    body: { is_resolved: !cmt.is_resolved },
  });
  await loadCollaboration();
}

async function togglePin(cmt: CommentDto) {
  await api.request(`/api/v1/comments/${cmt.id}`, {
    method: 'PATCH',
    body: { is_pinned: !cmt.is_pinned },
  });
  await loadCollaboration();
}

async function uploadAttachmentFilesToField(fieldTitle: string, files: File[], showPastedToast = false) {
  if (files.length === 0) return;
  const { uploadAttachmentFile } = await import('~/utils/attachmentUpload');
  const current = Array.isArray(draft[fieldTitle]) ? [...draft[fieldTitle]] : [];
  for (const file of files) {
    const uploaded = await uploadAttachmentFile(file, api.apiBase, authStore.token);
    current.push(uploaded);
    selectedAttachment.value = uploaded;
  }
  draft[fieldTitle] = current;
  await autoSaveField(fieldTitle, current);
  if (showPastedToast) {
    message.success(t('attachment.pastedToast'));
  }
}

async function uploadAttachmentToField(fieldTitle: string, e: Event) {
  const input = e.target as HTMLInputElement;
  const files = input.files ? Array.from(input.files) : [];
  if (files.length === 0) return;
  try {
    await uploadAttachmentFilesToField(fieldTitle, files, false);
  } catch (err: any) {
    message.error(err?.message || t('attachment.uploadFailed'));
  } finally {
    input.value = '';
  }
}

async function removeExpandedAttachment(fieldTitle: string, idx: number) {
  const current = Array.isArray(draft[fieldTitle]) ? [...draft[fieldTitle]] : [];
  if (idx < 0 || idx >= current.length) return;
  current.splice(idx, 1);
  draft[fieldTitle] = current;
  await autoSaveField(fieldTitle, current);
}

const expandedLightboxOpen = ref(false);
const expandedLightboxIdx = ref(0);
const expandedLightboxFieldTitle = ref('');
const focusedAttachmentFieldTitle = ref('');
const expandedLightboxList = computed<AttachmentMeta[]>(() => {
  const arr = draft[expandedLightboxFieldTitle.value];
  return Array.isArray(arr) ? arr : [];
});

function isImgAtt(att: any): boolean {
  const mime = String(att?.mimetype || att?.mimeType || '');
  const fname = String(att?.title || att?.filename || '');
  return mime.startsWith('image/') || /\.(png|jpe?g|gif|webp|svg)$/i.test(fname);
}

function openExpandedLightbox(fieldTitle: string, idx: number) {
  expandedLightboxFieldTitle.value = fieldTitle;
  expandedLightboxIdx.value = idx;
  expandedLightboxOpen.value = true;
}

async function onModalPaste(e: ClipboardEvent) {
  if (!props.open) return;
  const target = e.target as HTMLElement | null;
  if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
    return;
  }
  const attField =
    props.fields.find((f) => f.uidt === UITypes.Attachment && f.title === focusedAttachmentFieldTitle.value) ||
    props.fields.find((f) => f.uidt === UITypes.Attachment);
  if (!attField) return;
  if (isFieldLocked(attField)) {
    message.warning(t('fieldLock.cellPopoverMessage'));
    return;
  }
  const { extractClipboardImages } = await import('~/utils/attachmentUpload');
  const images = extractClipboardImages(e.clipboardData);
  if (images.length === 0) return;
  e.preventDefault();
  e.stopPropagation();
  try {
    await uploadAttachmentFilesToField(attField.title, images, true);
  } catch (err: any) {
    message.error(err?.message || t('attachment.uploadFailed'));
  }
}

async function uploadAttachment(e: Event) {
  const attField = props.fields.find((f) => f.uidt === UITypes.Attachment);
  if (!attField) {
    message.warning(t('pass2.addAttachmentFirst'));
    return;
  }
  await uploadAttachmentToField(attField.title, e);
}

function openFilePreview(att: AttachmentMeta) {
  selectedAttachment.value = att;
  mode.value = 'files';
}

async function extractAttachmentField(field: FieldDto, attachmentIndex = 0) {
  if (!props.record) return;
  if (isDirty.value) {
    await saveRecord();
  }
  extractingOcr.value = true;
  extractFieldId.value = field.id;
  try {
    const res = await api.post<AiAttachmentExtractResult>(
      `/api/v1/bases/${props.baseId}/tables/${props.tableId}/records/${props.record.id}/ai-extract-attachment`,
      {
        attachmentFieldId: field.id,
        attachmentIndex,
        apply: false,
      },
    );
    if (!res?.extracted || Object.keys(res.extracted).length === 0) {
      message.warning(t('phase7.nocoAi.extractNoValues'));
      return;
    }
    extractPreview.value = {
      ...res,
      attachmentFieldId: field.id,
      attachmentIndex,
    };
  } catch (e: any) {
    message.error(e?.data?.message || e?.message || t('pass2.extractFailed'));
  } finally {
    extractingOcr.value = false;
  }
}

async function extractSelectedAttachment() {
  if (!selectedAttachment.value) return;
  for (const f of props.fields) {
    if (f.uidt === UITypes.Attachment && Array.isArray(draft[f.title])) {
      const idx = draft[f.title].findIndex((a: any) => a?.id === selectedAttachment.value?.id);
      if (idx >= 0) {
        await extractAttachmentField(f, idx);
        return;
      }
    }
  }
  const fallbackField = props.fields.find((f) => f.uidt === UITypes.Attachment);
  if (fallbackField) {
    await extractAttachmentField(fallbackField, 0);
  }
}

async function applyExtractedFields() {
  if (!props.record || !extractPreview.value) return;
  applyingOcr.value = true;
  try {
    const res = await api.post<AiAttachmentExtractResult>(
      `/api/v1/bases/${props.baseId}/tables/${props.tableId}/records/${props.record.id}/ai-extract-attachment`,
      {
        attachmentFieldId: extractPreview.value.attachmentFieldId,
        attachmentIndex: extractPreview.value.attachmentIndex,
        apply: true,
      },
    );
    for (const [k, v] of Object.entries(res.extracted || {})) {
      draft[k] = v;
    }
    if (res.updatedRecord) {
      for (const f of props.fields) {
        if (res.updatedRecord[f.title] !== undefined) {
          draft[f.title] = res.updatedRecord[f.title];
        }
      }
      emit('saved', res.updatedRecord as RecordDto);
    }
    isDirty.value = false;
    extractPreview.value = null;
    await loadCollaboration();
    message.success(t('phase7.nocoAi.extractApplied'));
  } catch (e: any) {
    message.error(e?.data?.message || e?.message || t('pass2.applyFailed'));
  } finally {
    applyingOcr.value = false;
  }
}

async function runAiPromptField(field: FieldDto) {
  if (!props.record) return;
  try {
    const res = await api.post<any>(
      `/api/v1/bases/${props.baseId}/tables/${props.tableId}/records/${props.record.id}/ai-prompt`,
      { fieldId: field.id },
    );
    if (res?.output !== undefined) {
      draft[field.title] = res.output;
      message.success(`${field.title}`);
    }
  } catch (e: any) {
    message.error(e?.data?.message || e?.message || t('pass2.aiPromptFailed'));
  }
}

async function triggerButtonField(field: FieldDto) {
  if (!props.record) return;
  triggeringButtonId.value = field.id;
  try {
    const res = await api.post<any>(
      `/api/v1/bases/${props.baseId}/tables/${props.tableId}/records/${props.record.id}/button/${field.id}`,
      {},
    );
    if (res?.action === 'open_url' && res?.url && import.meta.client) {
      window.open(res.url, '_blank', 'noopener');
    } else {
      message.success(`${field.title}`);
    }
  } catch (e: any) {
    message.error(e?.data?.message || e?.message || t('pass2.buttonActionFailed'));
  } finally {
    triggeringButtonId.value = null;
  }
}

function selectPillStyle(field: FieldDto, val: any) {
  return resolveSelectOptionStyle(field, val);
}

function asMultiArray(val: any): string[] {
  if (!val) return [];
  return (Array.isArray(val) ? val : [val]).map((x) => String(x)).filter(Boolean);
}

function formatLinkList(val: any): string[] {
  if (!val) return [];
  const arr = Array.isArray(val) ? val : [val];
  return arr.map((item) => extractLinkDisplay(item)).filter(Boolean);
}

function formatAuditVal(val: any): string {
  if (val === null || val === undefined || val === '') return t('pass2.emptyVal');
  return formatCellDisplay(val);
}

function onEscKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && props.open && !expandedLightboxOpen.value) {
    emit('close');
  }
}

onMounted(() => {
  if (import.meta.client) {
    window.addEventListener('keydown', onEscKey);
    window.addEventListener('paste', onModalPaste);
  }
});

onBeforeUnmount(() => {
  if (import.meta.client) {
    window.removeEventListener('keydown', onEscKey);
    window.removeEventListener('paste', onModalPaste);
  }
});

async function copyUrl() {
  if (!import.meta.client) return;
  await navigator.clipboard.writeText(window.location.href);
  message.success(t('pass2.recordUrlCopied'));
}
</script>

<style scoped>
.nc-mini-act {
  border: none;
  background: transparent;
  cursor: pointer;
  padding: 2px 4px;
  border-radius: 4px;
  font-size: 12px;
  color: var(--nc-text-secondary);
}
.nc-mini-act:hover {
  background-color: var(--nc-hover-bg);
}
</style>
