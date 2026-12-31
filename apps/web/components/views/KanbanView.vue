<template>
  <div class="nc-kanban-container flex-1 min-h-0 flex flex-col overflow-hidden">
    <!-- Kanban Sub-Controls -->
    <div
      class="px-4 min-h-[42px] py-1.5 border-b flex flex-wrap items-center justify-between gap-2 text-[12.5px] shrink-0"
      :style="{ backgroundColor: 'var(--nc-bg-elevated)', borderColor: 'var(--nc-grid-line)' }"
    >
      <div class="flex items-center gap-2 flex-wrap">
        <span :style="{ color: 'var(--nc-text-muted)' }">{{ $t('views.stackedBy') }}:</span>
        <a-select v-model:value="stackFieldId" size="small" style="width: 148px">
          <a-select-option v-for="f in stackableFields" :key="f.id" :value="f.id">
            {{ f.title }}
          </a-select-option>
        </a-select>
        <span
          v-if="isStackFieldLocked"
          class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-medium"
          style="background: #fef2f2; color: #b91c1c"
          :title="$t('fieldLock.cellPopoverMessage')"
          data-testid="kanban-stack-locked-badge"
        >
          🔒 {{ $t('fieldLock.statusLocked') }}
        </span>

        <span class="ml-1" :style="{ color: 'var(--nc-text-muted)' }">{{ $t('views.summarize') }}:</span>
        <a-select
          v-model:value="summaryFieldTitle"
          size="small"
          style="width: 162px"
          allow-clear
          :placeholder="$t('kg.none')"
        >
          <a-select-option v-for="nf in numericFields" :key="nf.id" :value="nf.title">
            Sum({{ nf.title }})
          </a-select-option>
        </a-select>

        <!-- Customize cards popover (toggle fields, drag reorder, labels, wrap, cover) -->
        <a-popover trigger="click" placement="bottomLeft">
          <template #content>
            <div class="w-[290px] p-1 space-y-2.5 text-xs">
              <div class="font-semibold text-[13px]">{{ $t('kg.customizeCards') }}</div>

              <div v-if="attachmentFields.length > 0" class="space-y-1.5 pb-2 border-b" :style="{ borderColor: 'var(--nc-border-subtle)' }">
                <div class="font-medium opacity-75">{{ $t('kg.coverImage') }}</div>
                <a-select v-model:value="coverFieldTitle" size="small" style="width: 100%" allow-clear :placeholder="$t('kg.noCover')">
                  <a-select-option v-for="af in attachmentFields" :key="af.id" :value="af.title">
                    {{ af.title }}
                  </a-select-option>
                </a-select>
                <a-segmented
                  v-if="coverFieldTitle"
                  v-model:value="coverFit"
                  size="small"
                  block
                  :options="[
                    { label: $t('kg.crop'), value: 'cover' },
                    { label: $t('kg.fit'), value: 'contain' },
                  ]"
                />
              </div>

              <div class="space-y-1.5">
                <div class="flex items-center justify-between">
                  <span>{{ $t('kg.showFieldLabels') }}</span>
                  <a-switch v-model:checked="showFieldLabels" size="small" />
                </div>
                <div class="flex items-center justify-between">
                  <span>{{ $t('kg.wrapLongText') }}</span>
                  <a-switch v-model:checked="wrapLongText" size="small" />
                </div>
              </div>

              <div class="pt-2 border-t space-y-1 max-h-[210px] overflow-y-auto" :style="{ borderColor: 'var(--nc-border-subtle)' }">
                <div
                  v-for="(f, idx) in orderedCandidateFields"
                  :key="f.id"
                  draggable="true"
                  class="flex items-center justify-between gap-2 px-1.5 py-1 rounded-[5px] hover:bg-[var(--nc-hover-bg)] cursor-grab"
                  @dragstart="dragFieldIdx = idx"
                  @dragover.prevent
                  @drop="onFieldReorderDrop(idx)"
                >
                  <div class="flex items-center gap-1.5 min-w-0">
                    <span class="opacity-40 select-none text-[11px]">⋮⋮</span>
                    <a-switch
                      size="small"
                      :checked="isCardFieldVisible(f.id)"
                      @change="(v: any) => toggleCardField(f.id, Boolean(v))"
                    />
                    <span class="truncate">{{ f.title }}</span>
                  </div>
                </div>
              </div>
            </div>
          </template>
          <a-button size="small" class="nc-kanban-customize-btn ml-1">
            {{ $t('kg.customizeCards') }}
          </a-button>
        </a-popover>
      </div>

      <div class="flex items-center gap-3">
        <a-checkbox v-model:checked="hideEmptyStacks">{{ $t('views.hideEmptyStack') }}</a-checkbox>
        <a-checkbox v-model:checked="autoCollapseEmpty">{{ $t('views.autoCollapseEmpty') }}</a-checkbox>
      </div>
    </div>

    <!-- Pure DOM Kanban Board (290px stacks, 44px collapsed vertical rails, Airtable-fidelity) -->
    <div
      class="flex-1 overflow-x-auto overflow-y-hidden p-4 flex items-start gap-3"
      :style="{ backgroundColor: 'var(--nc-bg-subtler)' }"
    >
      <div
        v-for="stack in visibleStacks"
        :key="stack.key"
        data-draggable="true"
        :data-stack-key="stack.key"
        class="nc-kanban-stack shrink-0 rounded-[6px] border flex flex-col max-h-full transition-all"
        :class="{ 'is-collapsed': collapsedStacks[stack.key] }"
        :style="{
          width: collapsedStacks[stack.key] ? '44px' : '290px',
          minHeight: collapsedStacks[stack.key] ? '240px' : undefined,
          backgroundColor: 'var(--nc-bg-subtle)',
          opacity: draggingStackKey === stack.key ? 0.55 : 1,
          borderColor:
            dragOverStackKey === stack.key || dragOverColumnKey === stack.key
              ? 'var(--at-blue)'
              : 'var(--nc-border-subtle)',
          borderLeftWidth: dragOverColumnKey === stack.key && draggingStackKey !== stack.key ? '3px' : '1px',
          boxShadow: dragOverStackKey === stack.key ? '0 0 0 2px rgba(22,110,225,0.22)' : 'none',
        }"
        @dragover.prevent="onStackDragOver(stack.key, $event)"
        @dragleave="onStackDragLeave(stack.key)"
        @drop.prevent="onStackDrop(stack)"
      >
        <!-- Collapsed Vertical Rail (44px wide, rotated stack name + count badge) -->
        <button
          v-if="collapsedStacks[stack.key]"
          type="button"
          class="nc-kanban-collapsed-rail flex-1 w-full border-0 bg-transparent cursor-pointer flex flex-col items-center gap-3 py-3 px-1"
          :title="$t('kg.expandStack')"
          @click="toggleCollapse(stack.key)"
        >
          <span
            class="h-[20px] min-w-[22px] px-1.5 rounded-full text-[11px] font-semibold inline-flex items-center justify-center tabular-nums"
            :style="{ backgroundColor: stack.color, color: stack.textColor }"
          >
            {{ stack.items.length }}
          </span>
          <span
            class="text-[12px] font-semibold whitespace-nowrap select-none"
            :style="{
              color: 'var(--nc-text-secondary)',
              writingMode: 'vertical-rl',
              transform: 'rotate(180deg)',
            }"
          >
            {{ stack.label }}
          </span>
        </button>

        <!-- Expanded Stack Content -->
        <template v-else>
          <!-- Sticky Stack Header (Pointer-Event Drag to reorder columns & persist Select option order — ZERO red ⊘) -->
          <div
            class="nc-kanban-stack-header min-h-[44px] px-3 py-2 flex items-center justify-between gap-2 shrink-0 select-none touch-none"
            :class="stack.key !== '__UNCATEGORIZED__' ? 'cursor-grab active:cursor-grabbing' : ''"
            @pointerdown.left="startStackPointerDrag($event, stack)"
          >
            <div class="flex items-center gap-2 min-w-0">
              <span
                class="h-[24px] px-2.5 rounded-full text-[12.5px] font-semibold inline-flex items-center truncate"
                :style="{ backgroundColor: stack.color, color: stack.textColor }"
              >
                {{ stack.label }}
              </span>
              <span
                class="text-[12px] font-medium tabular-nums shrink-0"
                :style="{ color: 'var(--nc-text-muted)' }"
              >
                {{ stack.items.length }}
              </span>
            </div>
            <button
              type="button"
              class="nc-kanban-collapse-btn w-6 h-6 rounded-[4px] border-0 bg-transparent cursor-pointer flex items-center justify-center opacity-55 hover:opacity-100 hover:bg-[var(--nc-hover-bg)]"
              :style="{ color: 'var(--nc-text-secondary)' }"
              :title="$t('kg.collapseStack')"
              @click.stop="toggleCollapse(stack.key)"
            >
              ‹
            </button>
          </div>

          <!-- Draggable Cards List (Cross-stack & In-stack reorder) -->
          <div class="nc-kanban-list flex-1 overflow-y-auto px-3 pb-2 space-y-2.5 min-h-[64px]">
            <div
              v-for="element in stack.items"
              :key="element.id"
              :data-find-record-id="String(element.id)"
              :draggable="!isStackFieldLocked"
              :data-draggable="!isStackFieldLocked ? 'true' : 'false'"
              class="nc-kanban-item rounded-[6px] overflow-hidden transition-all"
              :class="isStackFieldLocked ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'"
              :style="{
                backgroundColor: kanbanCardFindBg(element.id) || 'var(--nc-bg-elevated)',
                borderLeft: rowColors[String(element.id)] ? `4px solid ${rowColors[String(element.id)]}` : undefined,
                boxShadow: uiStore.activeFindMatch?.recordId === String(element.id) ? '0 0 0 2px #f97316' : 'var(--elevation-low)',
                opacity: draggingRowId === String(element.id) ? 0.5 : 1,
                borderTop: dragOverCardId === String(element.id) ? '2px solid #166EE1' : '2px solid transparent',
              }"
              @dragstart="(e) => onCardDragStart(e, element, stack.key)"
              @dragover.prevent.stop="onCardDragOver(String(element.id), stack.key)"
              @drop.prevent.stop="onCardDropOnCard(stack, String(element.id))"
              @dragend="onCardDragEnd"
              @click="$emit('expand-record', element)"
              @contextmenu.prevent="(e) => $emit('record-context-menu', element, e)"
            >
              <!-- Optional Card Cover Image -->
              <div
                v-if="coverFieldTitle && coverUrl(element)"
                class="h-[140px] w-full border-b flex items-center justify-center overflow-hidden"
                :style="{ backgroundColor: 'var(--nc-bg-subtle)', borderColor: 'var(--nc-border-subtle)' }"
              >
                <img
                  :src="coverUrl(element)!"
                  :alt="String(element[displayFieldTitle] || 'Cover')"
                  class="w-full h-full cursor-zoom-in"
                  :class="coverFit === 'contain' ? 'object-contain p-1.5' : 'object-cover'"
                  @click.stop="openKanbanLightbox(element)"
                />
              </div>

              <div class="p-3 space-y-2">
                <div
                  class="text-[14px] font-semibold leading-snug"
                  :class="wrapLongText ? 'break-words' : 'truncate'"
                  :style="{ color: 'var(--nc-text-primary)' }"
                >
                  {{ element[displayFieldTitle] || `Record #${element.id}` }}
                </div>
                <div class="space-y-1.5">
                  <div
                    v-for="cf in cardPreviewFields"
                    :key="cf.id"
                    class="flex flex-col gap-0.5"
                  >
                    <span
                      v-if="showFieldLabels"
                      class="text-[11.5px] leading-tight truncate"
                      :style="{ color: 'var(--nc-text-muted)' }"
                    >
                      {{ cf.title }}
                    </span>
                    <span
                      v-if="cf.uidt === UITypes.Checkbox"
                      class="inline-flex items-center h-[20px]"
                    >
                      <CommonRoyCheckbox :checked="Boolean(element[cf.title])" readonly />
                    </span>
                    <span
                      v-else-if="cf.uidt === UITypes.LinkToAnotherRecord"
                      class="self-start h-[22px] px-2 rounded-[3px] text-[12.5px] font-medium inline-flex items-center truncate max-w-full"
                      :style="{ backgroundColor: 'var(--at-blue-light2)', color: '#1D1F25' }"
                    >
                      {{ formatVal(element[cf.title], cf) }}
                    </span>
                    <span
                      v-else-if="cf.uidt === UITypes.SingleSelect && element[cf.title]"
                      class="self-start h-[22px] px-2.5 rounded-full text-[12.5px] font-medium inline-flex items-center truncate max-w-full"
                      :style="selectPillStyle(cf, element[cf.title])"
                    >
                      {{ formatVal(element[cf.title], cf) }}
                    </span>
                    <div
                      v-else-if="cf.uidt === UITypes.MultiSelect && asMultiArray(element[cf.title]).length > 0"
                      class="flex flex-wrap gap-1"
                    >
                      <span
                        v-for="item in asMultiArray(element[cf.title])"
                        :key="item"
                        class="h-[22px] px-2.5 rounded-full text-[12px] font-medium inline-flex items-center truncate max-w-full"
                        :style="selectPillStyle(cf, item)"
                      >
                        {{ item }}
                      </span>
                    </div>
                    <span
                      v-else
                      class="text-[13px] leading-snug tabular-nums"
                      :class="wrapLongText ? 'whitespace-pre-wrap break-words' : 'truncate'"
                      :style="{ color: 'var(--nc-text-primary)' }"
                    >
                      <CommonLinkifiedText :text="formatVal(element[cf.title], cf)" fallback="—" />
                    </span>
                  </div>
                </div>
              </div>
            </div>
            <!-- Smooth target placeholder gap when dragging a card into this stack -->
            <div
              v-if="draggingRowId && dragOverStackKey === stack.key && draggingSourceKey !== stack.key"
              class="nc-kanban-drop-placeholder h-[54px] rounded-[6px] border-2 border-dashed flex items-center justify-center text-[12px] font-medium pointer-events-none"
              style="border-color: #166EE1; background-color: rgba(22, 110, 225, 0.08); color: #166EE1"
            >
              + {{ stack.label }}
            </div>
          </div>

          <!-- Stack Footer Summary + Add Record -->
          <div
            class="px-3 py-2 border-t flex items-center justify-between text-[12px] shrink-0"
            :style="{ borderColor: 'var(--nc-border-subtle)', color: 'var(--nc-text-muted)' }"
          >
            <button
              type="button"
              class="nc-kanban-add-card-btn border-0 bg-transparent font-medium cursor-pointer px-1.5 py-1 rounded-[4px] hover:bg-[var(--nc-hover-bg)] text-[12px] transition-colors"
              :style="{ color: 'var(--at-blue)' }"
              @click="$emit('create-record', stackField ? { [stackField.title]: stack.rawValue } : {})"
            >
              + {{ $t('shell.toolbar.newRecord') }}
            </button>
            <span v-if="summaryFieldTitle" class="font-mono font-semibold tabular-nums" :style="{ color: 'var(--nc-text-primary)' }">
              Σ {{ stackSum(stack.items) }}
            </span>
            <span v-else class="tabular-nums">
              {{ stack.items.length }} {{ stack.items.length === 1 ? $t('kg.recordSingular') : $t('kg.recordsPlural') }}
            </span>
          </div>
        </template>
      </div>
    </div>

    <!-- Floating Pointer-Event Kanban Stack Clone -->
    <Teleport to="body">
      <div
        v-if="stackPointerDrag.active"
        class="fixed pointer-events-none z-[9999] px-3 py-2 rounded-[6px] border flex items-center gap-2 text-[12.5px] font-semibold"
        :style="{
          left: `${stackPointerDrag.x + 12}px`,
          top: `${stackPointerDrag.y - 16}px`,
          backgroundColor: 'var(--nc-bg-elevated)',
          borderColor: '#166EE1',
          boxShadow: '0 8px 20px rgba(0, 0, 0, 0.16)',
        }"
      >
        <span
          class="h-[22px] px-2.5 rounded-full inline-flex items-center"
          :style="{ backgroundColor: stackPointerDrag.color, color: stackPointerDrag.textColor }"
        >
          {{ stackPointerDrag.label }}
        </span>
      </div>
    </Teleport>
    <!-- Fullscreen Attachment Lightbox -->
    <CommonAttachmentLightbox
      :open="kanbanLightboxOpen"
      :attachments="kanbanLightboxItems"
      :initial-index="0"
      :can-delete="false"
      @close="kanbanLightboxOpen = false"
    />
  </div>
</template>

<script setup lang="ts">
import { UITypes, type FieldDto, type RecordDto } from '@nc/shared';
import { message } from 'ant-design-vue';
import { formatCellDisplay, formatCurrencyValue, resolveSelectOptionStyle } from '~/utils/cellFormat';

const props = withDefaults(
  defineProps<{
    fields: FieldDto[];
    records: RecordDto[];
    rowColors?: Record<string, string>;
    viewMeta?: Record<string, any> | null;
  }>(),
  {
    rowColors: () => ({}),
    viewMeta: null,
  },
);

const uiStore = useUiStore();
const authStore = useAuthStore();

function kanbanCardFindBg(recId: string | number): string | null {
  const id = String(recId);
  if (uiStore.activeFindMatch?.recordId === id) {
    return authStore.resolvedDark ? 'rgba(251, 146, 60, 0.32)' : '#FDBA74';
  }
  if (uiStore.findMatchRecordSet.has(id)) {
    return authStore.resolvedDark ? 'rgba(250, 204, 21, 0.22)' : '#FEF08A';
  }
  return null;
}

watch(
  () => [uiStore.activeFindMatch, uiStore.activeFindMatchIndex],
  () => {
    const id = uiStore.activeFindMatch?.recordId;
    if (!id || !import.meta.client) return;
    nextTick(() => {
      const el = document.querySelector(`.nc-kanban-item[data-find-record-id="${CSS.escape(id)}"]`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
    });
  },
);

const emit = defineEmits<{
  (e: 'move-record', rowId: string | number, fieldTitle: string, nextValue: any): void;
  (e: 'expand-record', record: RecordDto): void;
  (e: 'create-record', defaults: Record<string, any>): void;
  (e: 'record-context-menu', record: RecordDto, event: MouseEvent): void;
  (e: 'save-meta', metaPatch: Record<string, any>): void;
}>();

const { t } = useI18n();
const { apiBase } = useApi();

const stackFieldId = ref<string>('');
const summaryFieldTitle = ref<string | undefined>(undefined);
const hideEmptyStacks = ref(false);
const autoCollapseEmpty = ref(false);
const collapsedStacks = reactive<Record<string, boolean>>({});
const draggingRowId = ref<string | null>(null);
const draggingSourceKey = ref<string | null>(null);
const dragOverStackKey = ref<string | null>(null);
const dragOverCardId = ref<string | null>(null);
const cardOrderByStack = reactive<Record<string, string[]>>({});

// Card customization state
const showFieldLabels = ref(true);
const wrapLongText = ref(false);
const coverFieldTitle = ref<string | undefined>(undefined);
const coverFit = ref<'cover' | 'contain'>('cover');
const fieldOrderIds = ref<string[]>([]);
const hiddenCardFieldIds = ref<Set<string>>(new Set());
const dragFieldIdx = ref<number | null>(null);

let hydratingKanbanMeta = false;
let saveKanbanTimer: ReturnType<typeof setTimeout> | null = null;

function hydrateKanbanMeta(meta?: Record<string, any> | null) {
  hydratingKanbanMeta = true;
  if (meta && typeof meta === 'object') {
    if (typeof meta.kanbanStackFieldId === 'string' && meta.kanbanStackFieldId) {
      stackFieldId.value = meta.kanbanStackFieldId;
    }
    if (meta.kanbanSummaryFieldTitle !== undefined) {
      summaryFieldTitle.value = meta.kanbanSummaryFieldTitle || undefined;
    }
    if (typeof meta.kanbanHideEmpty === 'boolean') hideEmptyStacks.value = meta.kanbanHideEmpty;
    if (typeof meta.kanbanAutoCollapseEmpty === 'boolean') autoCollapseEmpty.value = meta.kanbanAutoCollapseEmpty;
    if (typeof meta.kanbanShowFieldLabels === 'boolean') showFieldLabels.value = meta.kanbanShowFieldLabels;
    if (typeof meta.kanbanWrapLongText === 'boolean') wrapLongText.value = meta.kanbanWrapLongText;
    if (meta.kanbanCoverFieldTitle !== undefined) {
      coverFieldTitle.value = meta.kanbanCoverFieldTitle || undefined;
    }
    if (meta.kanbanCoverFit === 'cover' || meta.kanbanCoverFit === 'contain') {
      coverFit.value = meta.kanbanCoverFit;
    }
    if (Array.isArray(meta.kanbanFieldOrderIds)) {
      fieldOrderIds.value = [...meta.kanbanFieldOrderIds];
    }
    if (Array.isArray(meta.kanbanHiddenFieldIds)) {
      hiddenCardFieldIds.value = new Set(meta.kanbanHiddenFieldIds);
    }
  }
  nextTick(() => {
    hydratingKanbanMeta = false;
  });
}

watch(() => props.viewMeta, (m) => hydrateKanbanMeta(m), { immediate: true });

function scheduleSaveKanbanMeta() {
  if (hydratingKanbanMeta) return;
  if (saveKanbanTimer) clearTimeout(saveKanbanTimer);
  saveKanbanTimer = setTimeout(() => {
    emit('save-meta', {
      kanbanStackFieldId: stackFieldId.value || null,
      kanbanSummaryFieldTitle: summaryFieldTitle.value || null,
      kanbanHideEmpty: hideEmptyStacks.value,
      kanbanAutoCollapseEmpty: autoCollapseEmpty.value,
      kanbanShowFieldLabels: showFieldLabels.value,
      kanbanWrapLongText: wrapLongText.value,
      kanbanCoverFieldTitle: coverFieldTitle.value || null,
      kanbanCoverFit: coverFit.value,
      kanbanFieldOrderIds: [...fieldOrderIds.value],
      kanbanHiddenFieldIds: Array.from(hiddenCardFieldIds.value),
    });
  }, 120);
}

watch(
  [
    stackFieldId,
    summaryFieldTitle,
    hideEmptyStacks,
    autoCollapseEmpty,
    showFieldLabels,
    wrapLongText,
    coverFieldTitle,
    coverFit,
    fieldOrderIds,
    hiddenCardFieldIds,
  ],
  () => scheduleSaveKanbanMeta(),
  { deep: true },
);

const stackableFields = computed(() => {
  const preferred = props.fields.filter((f) =>
    [UITypes.SingleSelect, UITypes.User, UITypes.SingleLineText].includes(f.uidt),
  );
  return preferred.length > 0 ? preferred : props.fields;
});

const numericFields = computed(() =>
  props.fields.filter((f) =>
    [UITypes.Number, UITypes.Decimal, UITypes.Currency, UITypes.Percent, UITypes.Duration].includes(f.uidt),
  ),
);

const attachmentFields = computed(() =>
  props.fields.filter((f) => f.uidt === UITypes.Attachment),
);

const stackField = computed(
  () => stackableFields.value.find((f) => f.id === stackFieldId.value) || stackableFields.value[0] || null,
);

const isStackFieldLocked = computed(() =>
  Boolean(
    stackField.value &&
      (stackField.value.is_computed ||
        stackField.value.is_system ||
        stackField.value.options_json?.readOnlyLock?.locked === true),
  ),
);

const displayFieldTitle = computed(
  () => props.fields.find((f) => f.is_display_value)?.title || props.fields[0]?.title || 'Title',
);

const candidateCardFields = computed(() =>
  props.fields.filter(
    (f) => f.title !== displayFieldTitle.value && f.id !== stackField.value?.id && !f.is_system,
  ),
);

const orderedCandidateFields = computed(() => {
  const list = candidateCardFields.value;
  if (fieldOrderIds.value.length === 0) return list;
  const orderMap = new Map(fieldOrderIds.value.map((id, i) => [id, i]));
  return [...list].sort(
    (a, b) => (orderMap.get(a.id) ?? 999) - (orderMap.get(b.id) ?? 999),
  );
});

watch(
  candidateCardFields,
  (list) => {
    if (fieldOrderIds.value.length === 0 && list.length > 0) {
      fieldOrderIds.value = list.map((f) => f.id);
      // Show first 4 by default
      hiddenCardFieldIds.value = new Set(list.slice(4).map((f) => f.id));
    }
  },
  { immediate: true },
);

function isCardFieldVisible(fieldId: string) {
  return !hiddenCardFieldIds.value.has(fieldId);
}

function toggleCardField(fieldId: string, show: boolean) {
  const next = new Set(hiddenCardFieldIds.value);
  if (show) next.delete(fieldId);
  else next.add(fieldId);
  hiddenCardFieldIds.value = next;
}

function onFieldReorderDrop(targetIdx: number) {
  if (dragFieldIdx.value === null || dragFieldIdx.value === targetIdx) return;
  const ids = orderedCandidateFields.value.map((f) => f.id);
  const [moved] = ids.splice(dragFieldIdx.value, 1);
  ids.splice(targetIdx, 0, moved);
  fieldOrderIds.value = ids;
  dragFieldIdx.value = null;
}

const cardPreviewFields = computed(() =>
  orderedCandidateFields.value.filter((f) => isCardFieldVisible(f.id)),
);

watch(
  stackableFields,
  (list) => {
    if (!stackFieldId.value && list.length > 0) {
      const sel = list.find((f) => f.uidt === UITypes.SingleSelect) || list[0];
      stackFieldId.value = sel.id;
    }
  },
  { immediate: true },
);

interface KanbanStack {
  key: string;
  label: string;
  rawValue: any;
  color: string;
  textColor: string;
  items: RecordDto[];
}

function selectPillStyle(field: FieldDto, val: any) {
  return resolveSelectOptionStyle(field, val);
}

function asMultiArray(val: any): string[] {
  if (!val) return [];
  return (Array.isArray(val) ? val : [val]).map((x) => String(x)).filter(Boolean);
}

const kanbanLightboxOpen = ref(false);
const kanbanLightboxItems = ref<any[]>([]);

function openKanbanLightbox(rec: RecordDto) {
  if (!coverFieldTitle.value) return;
  const arr = rec[coverFieldTitle.value];
  if (Array.isArray(arr) && arr.length > 0) {
    kanbanLightboxItems.value = arr;
    kanbanLightboxOpen.value = true;
  }
}

function coverUrl(rec: RecordDto): string | null {
  if (!coverFieldTitle.value) return null;
  const arr = rec[coverFieldTitle.value];
  if (Array.isArray(arr) && arr[0]) {
    const raw = arr[0].thumbnailUrl || arr[0].url;
    if (!raw) return null;
    return raw.startsWith('http') ? raw : `${apiBase}${raw}`;
  }
  return null;
}

const allStacks = computed<KanbanStack[]>(() => {
  const field = stackField.value;
  if (!field) return [];

  const buckets = new Map<string, KanbanStack>();

  // 1. Insert configured SingleSelect options FIRST (exact option order!)
  if (field.uidt === UITypes.SingleSelect && Array.isArray(field.options_json?.options)) {
    field.options_json.options.forEach((opt: any) => {
      const style = resolveSelectOptionStyle(field, opt.title);
      buckets.set(opt.title, {
        key: opt.title,
        label: opt.title,
        rawValue: opt.title,
        color: style.backgroundColor,
        textColor: style.color,
        items: [],
      });
    });
  }

  // 2. Bucket records (Uncategorized placed at the END)
  const uncategorized: KanbanStack = {
    key: '__UNCATEGORIZED__',
    label: t('kg.uncategorized'),
    rawValue: null,
    color: 'rgb(229, 233, 240)',
    textColor: '#1D1F25',
    items: [],
  };

  for (const rec of props.records) {
    const val = rec[field.title];
    if (val === null || val === undefined || val === '') {
      uncategorized.items.push(rec);
      continue;
    }
    const k = String(val);
    if (!buckets.has(k)) {
      const style = resolveSelectOptionStyle(field, k);
      buckets.set(k, {
        key: k,
        label: k,
        rawValue: val,
        color: style.backgroundColor,
        textColor: style.color,
        items: [],
      });
    }
    buckets.get(k)!.items.push(rec);
  }

  if (uncategorized.items.length > 0) {
    buckets.set('__UNCATEGORIZED__', uncategorized);
  }

  // Apply local in-stack card reordering if present
  for (const st of buckets.values()) {
    const ord = cardOrderByStack[st.key];
    if (ord && ord.length > 0) {
      const map = new Map(ord.map((id, i) => [id, i]));
      st.items.sort((a, b) => (map.get(String(a.id)) ?? 9999) - (map.get(String(b.id)) ?? 9999));
    }
  }

  return Array.from(buckets.values());
});

const draggingStackKey = ref<string | null>(null);
const dragOverColumnKey = ref<string | null>(null);
const localStackOrder = ref<string[] | null>(null);

watch(
  () => stackField.value?.options_json?.options,
  () => {
    localStackOrder.value = null;
  },
  { deep: true },
);

const visibleStacks = computed(() => {
  const list = allStacks.value.filter((st) => {
    if (hideEmptyStacks.value && st.items.length === 0) return false;
    if (autoCollapseEmpty.value && st.items.length === 0) {
      collapsedStacks[st.key] = true;
    }
    return true;
  });
  if (localStackOrder.value && localStackOrder.value.length > 0) {
    const orderMap = new Map(localStackOrder.value.map((k, idx) => [k, idx]));
    return [...list].sort((a, b) => {
      if (a.key === '__UNCATEGORIZED__') return 1;
      if (b.key === '__UNCATEGORIZED__') return -1;
      return (orderMap.get(a.key) ?? 999) - (orderMap.get(b.key) ?? 999);
    });
  }
  return list;
});

function toggleCollapse(key: string) {
  collapsedStacks[key] = !collapsedStacks[key];
}

function stackSum(items: RecordDto[]): string {
  if (!summaryFieldTitle.value) return '0';
  const sum = items.reduce((acc, r) => acc + (Number(r[summaryFieldTitle.value!]) || 0), 0);
  const f = props.fields.find((x) => x.title === summaryFieldTitle.value);
  if (f?.uidt === UITypes.Currency) return formatCurrencyValue(sum, f.options_json);
  return sum.toLocaleString();
}

function formatVal(val: any, field?: FieldDto): string {
  return formatCellDisplay(val, field?.uidt, field?.options_json);
}

function onCardDragStart(e: DragEvent, rec: RecordDto, sourceStackKey: string) {
  if (isStackFieldLocked.value) {
    e.preventDefault();
    message.warning(t('pass2.cannotMoveLockedKanban', { field: stackField.value?.title || '' }));
    return;
  }
  draggingRowId.value = String(rec.id);
  draggingSourceKey.value = sourceStackKey;
  if (e.dataTransfer) {
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(rec.id));
  }
}

function onCardDragEnd() {
  draggingRowId.value = null;
  draggingSourceKey.value = null;
  dragOverStackKey.value = null;
  dragOverCardId.value = null;
}

function onCardDragOver(cardId: string, stackKey: string) {
  if (!draggingRowId.value || draggingRowId.value === cardId) return;
  dragOverStackKey.value = stackKey;
  dragOverCardId.value = cardId;
}

function onCardDropOnCard(targetStack: KanbanStack, targetCardId: string) {
  const rowId = draggingRowId.value;
  const sourceKey = draggingSourceKey.value;
  dragOverStackKey.value = null;
  dragOverCardId.value = null;
  draggingRowId.value = null;
  draggingSourceKey.value = null;
  if (!rowId || !stackField.value || rowId === targetCardId) return;

  if (sourceKey === targetStack.key) {
    // In-stack reorder!
    const ids = targetStack.items.map((r) => String(r.id));
    const fromIdx = ids.indexOf(rowId);
    const toIdx = ids.indexOf(targetCardId);
    if (fromIdx !== -1 && toIdx !== -1) {
      ids.splice(fromIdx, 1);
      ids.splice(toIdx, 0, rowId);
      cardOrderByStack[targetStack.key] = ids;
    }
    return;
  }

  // Cross-stack move
  if (isStackFieldLocked.value) {
    message.warning(t('pass2.cannotMoveLockedKanban', { field: stackField.value.title }));
    return;
  }
  const rec = props.records.find((r) => String(r.id) === rowId);
  if (rec) {
    emit('move-record', rec.id, stackField.value.title, targetStack.rawValue);
  }
}

const stackPointerDrag = reactive({
  active: false,
  key: '',
  label: '',
  color: '',
  textColor: '',
  x: 0,
  y: 0,
});

function startStackPointerDrag(ev: PointerEvent, stack: KanbanStack) {
  if (stack.key === '__UNCATEGORIZED__') return;
  if ((ev.target as HTMLElement | null)?.closest('button')) return;
  const startX = ev.clientX;
  const startY = ev.clientY;
  let moved = false;

  const onMove = (e: PointerEvent) => {
    const dist = Math.hypot(e.clientX - startX, e.clientY - startY);
    if (!moved && dist > 6) {
      moved = true;
      draggingStackKey.value = stack.key;
      stackPointerDrag.active = true;
      stackPointerDrag.key = stack.key;
      stackPointerDrag.label = stack.label;
      stackPointerDrag.color = stack.color;
      stackPointerDrag.textColor = stack.textColor;
    }
    if (!moved) return;
    stackPointerDrag.x = e.clientX;
    stackPointerDrag.y = e.clientY;
    const els = document.elementsFromPoint(e.clientX, e.clientY);
    const col = els.find((el) => (el as HTMLElement).dataset?.stackKey) as HTMLElement | undefined;
    const key = col?.dataset?.stackKey || null;
    dragOverColumnKey.value = key && key !== '__UNCATEGORIZED__' ? key : null;
  };

  const onUp = () => {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    const targetKey = dragOverColumnKey.value;
    stackPointerDrag.active = false;
    if (moved && targetKey && targetKey !== stack.key) {
      const target = visibleStacks.value.find((s) => s.key === targetKey);
      if (target) onStackDrop(target);
      else {
        draggingStackKey.value = null;
        dragOverColumnKey.value = null;
      }
    } else {
      draggingStackKey.value = null;
      dragOverColumnKey.value = null;
    }
  };

  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
}

function onStackDragOver(stackKey: string, e?: DragEvent) {
  if (e?.dataTransfer) e.dataTransfer.dropEffect = 'move';
  if (draggingStackKey.value) {
    if (stackKey !== '__UNCATEGORIZED__') {
      dragOverColumnKey.value = stackKey;
    }
    return;
  }
  if (draggingRowId.value) {
    dragOverStackKey.value = stackKey;
  }
}

function onStackDragLeave(stackKey: string) {
  if (dragOverStackKey.value === stackKey) {
    dragOverStackKey.value = null;
  }
  if (dragOverColumnKey.value === stackKey) {
    dragOverColumnKey.value = null;
  }
}

async function onStackDrop(targetStack: KanbanStack) {
  // Case 1: Reordering Kanban stack columns -> persist option order to SingleSelect field
  if (draggingStackKey.value) {
    const fromKey = draggingStackKey.value;
    draggingStackKey.value = null;
    dragOverColumnKey.value = null;
    if (
      !stackField.value ||
      targetStack.key === '__UNCATEGORIZED__' ||
      fromKey === targetStack.key
    ) {
      return;
    }
    const existingOpts: any[] = Array.isArray(stackField.value.options_json?.options)
      ? [...stackField.value.options_json.options]
      : [];
    const currentKeys = visibleStacks.value
      .filter((s) => s.key !== '__UNCATEGORIZED__')
      .map((s) => s.key);
    const fromIdx = currentKeys.indexOf(fromKey);
    const toIdx = currentKeys.indexOf(targetStack.key);
    if (fromIdx === -1 || toIdx === -1) return;
    currentKeys.splice(fromIdx, 1);
    currentKeys.splice(toIdx, 0, fromKey);
    localStackOrder.value = [...currentKeys];

    if (existingOpts.length > 0) {
      const optByTitle = new Map(existingOpts.map((o) => [String(o.title), o]));
      const reordered = currentKeys
        .map((k) => optByTitle.get(k))
        .filter((o): o is any => Boolean(o));
      for (const o of existingOpts) {
        if (!reordered.includes(o)) reordered.push(o);
      }
      try {
        const api = useApi();
        const route = useRoute();
        const baseStore = useBaseStore();
        await api.patch(`/api/v1/fields/${stackField.value.id}`, {
          options_json: { ...(stackField.value.options_json || {}), options: reordered },
        });
        const wid = String(route.params.wid || '');
        const bid = String(route.params.bid || '');
        if (wid && bid) await baseStore.loadBase(wid, bid);
      } catch {
        // Keep local visual order even if refresh fails
      }
    }
    return;
  }

  // Case 2: Dropping a card into a different stack
  const rowId = draggingRowId.value;
  const sourceKey = draggingSourceKey.value;
  dragOverStackKey.value = null;
  dragOverCardId.value = null;
  draggingRowId.value = null;
  draggingSourceKey.value = null;
  if (!rowId || !stackField.value || sourceKey === targetStack.key) return;
  if (isStackFieldLocked.value) {
    message.warning(t('pass2.cannotMoveLockedKanban', { field: stackField.value.title }));
    return;
  }
  const rec = props.records.find((r) => String(r.id) === rowId);
  if (rec) {
    emit('move-record', rec.id, stackField.value.title, targetStack.rawValue);
  }
}
</script>

<style scoped>
.nc-kanban-item:hover {
  box-shadow: var(--elevation-medium) !important;
  transform: translateY(-1px);
}
</style>
