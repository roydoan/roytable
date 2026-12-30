<template>
  <div
    class="nc-gallery flex-1 min-h-0 flex flex-col overflow-hidden"
    :style="{ backgroundColor: 'var(--nc-bg-subtler)' }"
  >
    <!-- Compact Customize Cards & Cover Fit Sub-bar -->
    <div
      class="px-5 h-[40px] border-b flex items-center justify-between gap-2 text-[12px] shrink-0"
      :style="{ backgroundColor: 'var(--nc-bg-elevated)', borderColor: 'var(--nc-grid-line)', color: 'var(--nc-text-muted)' }"
    >
      <div class="flex items-center gap-2">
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
          <a-button size="small" class="nc-gallery-customize-btn">
            {{ $t('kg.customizeCards') }}
          </a-button>
        </a-popover>
        <span v-if="activeCoverField" class="opacity-70">{{ activeCoverField.title }}</span>
      </div>

      <a-segmented
        v-if="activeCoverField"
        v-model:value="coverFit"
        size="small"
        :options="[
          { label: $t('kg.crop'), value: 'cover' },
          { label: $t('kg.fit'), value: 'contain' },
        ]"
      />
    </div>

    <div class="flex-1 overflow-y-auto p-5 pb-16 space-y-6">
      <!-- Grouped Gallery (supports up to 5 nested levels) -->
      <template v-if="groups && groups.length > 0">
        <div v-for="section in flattenedGroups" :key="section.key" class="space-y-3">
          <div
            class="flex items-center gap-2 text-[12px] font-semibold px-2.5 py-1.5 rounded-[6px]"
            :style="{
              marginLeft: `${section.level * 16}px`,
              backgroundColor: 'var(--nc-bg-subtle)',
              color: 'var(--nc-text-secondary)',
            }"
          >
            <span class="opacity-75">{{ section.fieldTitle }}:</span>
            <span :style="{ color: 'var(--nc-text-primary)' }">{{ section.value ?? $t('kg.empty') }}</span>
            <span
              class="h-[20px] px-2 rounded-full text-[11px] font-semibold inline-flex items-center tabular-nums"
              :style="{ backgroundColor: 'var(--at-blue-light2)', color: '#1D1F25' }"
            >
              {{ section.count }}
            </span>
          </div>

          <div
            v-if="section.records && section.records.length > 0"
            class="nc-gallery-grid grid gap-4"
            :style="{ marginLeft: `${section.level * 16}px` }"
          >
            <div
              v-for="rec in section.records"
              :key="rec.id"
              :data-find-record-id="String(rec.id)"
              class="nc-gallery-card rounded-[6px] overflow-hidden cursor-pointer transition-all flex flex-col select-none"
              :style="{
                backgroundColor: galleryCardFindBg(rec.id) || rowColors[String(rec.id)] || 'var(--nc-bg-elevated)',
                boxShadow: uiStore.activeFindMatch?.recordId === String(rec.id) ? '0 0 0 2px #f97316' : 'var(--elevation-low)',
              }"
              @click="$emit('expand-record', rec)"
              @contextmenu.prevent="(e) => $emit('record-context-menu', rec, e)"
            >
              <!-- 180px Cover Area -->
              <div
                v-if="activeCoverField"
                class="h-[180px] w-full border-b flex items-center justify-center overflow-hidden shrink-0"
                :style="{ backgroundColor: 'var(--nc-bg-subtle)', borderColor: 'var(--nc-border-subtle)' }"
              >
                <img
                  v-if="coverUrl(rec)"
                  :src="coverUrl(rec)!"
                  :alt="String(rec[displayFieldTitle] || 'Cover')"
                  class="w-full h-full cursor-zoom-in"
                  :class="coverFit === 'contain' ? 'object-contain p-2' : 'object-cover'"
                  @click.stop="openGalleryLightbox(rec)"
                />
                <ImageIcon v-else class="w-8 h-8 opacity-25" :style="{ color: 'var(--nc-text-muted)' }" />
              </div>

              <!-- Vertical Label + Value Stack -->
              <div class="p-4 space-y-2.5 flex-1">
                <div
                  class="nc-clamped-text text-[14px] font-semibold leading-snug"
                  :class="wrapLongText ? 'break-words' : 'truncate'"
                  :style="{ color: 'var(--nc-text-primary)' }"
                >
                  {{ rec[displayFieldTitle] || `Record #${rec.id}` }}
                </div>
                <div v-for="f in cardFields" :key="f.id" class="flex flex-col gap-0.5">
                  <span
                    v-if="showFieldLabels"
                    class="text-[12px] leading-tight truncate"
                    :style="{ color: 'var(--nc-text-muted)' }"
                  >
                    {{ f.title }}
                  </span>
                  <span
                    v-if="f.uidt === UITypes.Checkbox"
                    class="inline-flex items-center h-[22px]"
                  >
                    <CommonRoyCheckbox :checked="Boolean(rec[f.title])" readonly />
                  </span>
                  <span
                    v-else-if="f.uidt === UITypes.SingleSelect && rec[f.title]"
                    class="self-start h-[22px] px-2.5 rounded-full text-[12.5px] font-medium inline-flex items-center truncate max-w-full"
                    :style="selectPillStyle(f, rec[f.title])"
                  >
                    {{ formatVal(rec[f.title], f) }}
                  </span>
                  <div
                    v-else-if="f.uidt === UITypes.MultiSelect && asMultiArray(rec[f.title]).length > 0"
                    class="flex flex-wrap gap-1"
                  >
                    <span
                      v-for="item in asMultiArray(rec[f.title])"
                      :key="item"
                      class="h-[22px] px-2.5 rounded-full text-[12.5px] font-medium inline-flex items-center truncate max-w-full"
                      :style="selectPillStyle(f, item)"
                    >
                      {{ item }}
                    </span>
                  </div>
                  <span
                    v-else-if="f.uidt === UITypes.LinkToAnotherRecord && rec[f.title]"
                    class="self-start h-[22px] px-2 rounded-[3px] text-[12.5px] font-medium inline-flex items-center truncate max-w-full"
                    :style="{ backgroundColor: 'var(--at-blue-light2)', color: '#1D1F25' }"
                  >
                    {{ formatVal(rec[f.title], f) }}
                  </span>
                  <span
                    v-else
                    class="text-[13.5px] leading-snug tabular-nums"
                    :class="wrapLongText ? 'whitespace-pre-wrap break-words' : 'truncate'"
                    :style="{ color: 'var(--nc-text-primary)' }"
                  >
                    <CommonLinkifiedText :text="formatVal(rec[f.title], f)" fallback="—" />
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </template>

      <!-- Ungrouped Responsive Gallery Grid -->
      <div v-else class="nc-gallery-grid grid gap-4">
        <div
          v-for="rec in records"
          :key="rec.id"
          :data-find-record-id="String(rec.id)"
          class="nc-gallery-card rounded-[6px] overflow-hidden cursor-pointer transition-all flex flex-col select-none"
          :style="{
            backgroundColor: galleryCardFindBg(rec.id) || rowColors[String(rec.id)] || 'var(--nc-bg-elevated)',
            boxShadow: uiStore.activeFindMatch?.recordId === String(rec.id) ? '0 0 0 2px #f97316' : 'var(--elevation-low)',
          }"
          @click="$emit('expand-record', rec)"
          @contextmenu.prevent="(e) => $emit('record-context-menu', rec, e)"
        >
          <!-- 180px Cover Area -->
          <div
            v-if="activeCoverField"
            class="h-[180px] w-full border-b flex items-center justify-center overflow-hidden shrink-0"
            :style="{ backgroundColor: 'var(--nc-bg-subtle)', borderColor: 'var(--nc-border-subtle)' }"
          >
            <img
              v-if="coverUrl(rec)"
              :src="coverUrl(rec)!"
              :alt="String(rec[displayFieldTitle] || 'Cover')"
              class="w-full h-full"
              :class="coverFit === 'contain' ? 'object-contain p-2' : 'object-cover'"
            />
            <ImageIcon v-else class="w-8 h-8 opacity-25" :style="{ color: 'var(--nc-text-muted)' }" />
          </div>

          <!-- Vertical Label + Value Stack -->
          <div class="p-4 space-y-2.5 flex-1">
            <div
              class="nc-clamped-text text-[14px] font-semibold leading-snug"
              :class="wrapLongText ? 'break-words' : 'truncate'"
              :style="{ color: 'var(--nc-text-primary)' }"
            >
              {{ rec[displayFieldTitle] || `Record #${rec.id}` }}
            </div>
            <div v-for="f in cardFields" :key="f.id" class="flex flex-col gap-0.5">
              <span
                v-if="showFieldLabels"
                class="text-[12px] leading-tight truncate"
                :style="{ color: 'var(--nc-text-muted)' }"
              >
                {{ f.title }}
              </span>
              <span
                v-if="f.uidt === UITypes.Checkbox"
                class="inline-flex items-center h-[22px]"
              >
                <CommonRoyCheckbox :checked="Boolean(rec[f.title])" readonly />
              </span>
              <span
                v-else-if="f.uidt === UITypes.SingleSelect && rec[f.title]"
                class="self-start h-[22px] px-2.5 rounded-full text-[12.5px] font-medium inline-flex items-center truncate max-w-full"
                :style="selectPillStyle(f, rec[f.title])"
              >
                {{ formatVal(rec[f.title], f) }}
              </span>
              <div
                v-else-if="f.uidt === UITypes.MultiSelect && asMultiArray(rec[f.title]).length > 0"
                class="flex flex-wrap gap-1"
              >
                <span
                  v-for="item in asMultiArray(rec[f.title])"
                  :key="item"
                  class="h-[22px] px-2.5 rounded-full text-[12.5px] font-medium inline-flex items-center truncate max-w-full"
                  :style="selectPillStyle(f, item)"
                >
                  {{ item }}
                </span>
              </div>
              <span
                v-else-if="f.uidt === UITypes.LinkToAnotherRecord && rec[f.title]"
                class="self-start h-[22px] px-2 rounded-[3px] text-[12.5px] font-medium inline-flex items-center truncate max-w-full"
                :style="{ backgroundColor: 'var(--at-blue-light2)', color: '#1D1F25' }"
              >
                {{ formatVal(rec[f.title], f) }}
              </span>
              <span
                v-else
                class="text-[13.5px] leading-snug tabular-nums"
                :class="wrapLongText ? 'whitespace-pre-wrap break-words' : 'truncate'"
                :style="{ color: 'var(--nc-text-primary)' }"
              >
                <CommonLinkifiedText :text="formatVal(rec[f.title], f)" fallback="—" />
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
    <!-- Fullscreen Attachment Lightbox -->
    <CommonAttachmentLightbox
      :open="galleryLightboxOpen"
      :attachments="galleryLightboxItems"
      :initial-index="0"
      :can-delete="false"
      @close="galleryLightboxOpen = false"
    />
  </div>
</template>

<script setup lang="ts">
import { Check, Image as ImageIcon } from 'lucide-vue-next';
import { UITypes, type FieldDto, type RecordDto } from '@nc/shared';
import { formatCellDisplay, resolveSelectOptionStyle } from '~/utils/cellFormat';

const props = withDefaults(
  defineProps<{
    fields: FieldDto[];
    records: RecordDto[];
    groups?: any[] | null;
    rowColors?: Record<string, string>;
    viewMeta?: Record<string, any> | null;
  }>(),
  {
    groups: null,
    rowColors: () => ({}),
    viewMeta: null,
  },
);

const uiStore = useUiStore();
const authStore = useAuthStore();

function galleryCardFindBg(recId: string | number): string | null {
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
      const el = document.querySelector(`.nc-gallery-card[data-find-record-id="${CSS.escape(id)}"]`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
    });
  },
);

const emit = defineEmits<{
  (e: 'expand-record', record: RecordDto): void;
  (e: 'record-context-menu', record: RecordDto, event: MouseEvent): void;
  (e: 'save-meta', metaPatch: Record<string, any>): void;
}>();

const { apiBase } = useApi();
const coverFit = ref<'cover' | 'contain'>('cover');
const coverFieldTitle = ref<string | undefined>(undefined);
const showFieldLabels = ref(true);
const wrapLongText = ref(false);
const fieldOrderIds = ref<string[]>([]);
const hiddenCardFieldIds = ref<Set<string>>(new Set());
const dragFieldIdx = ref<number | null>(null);

let hydratingGalleryMeta = false;
let saveGalleryTimer: ReturnType<typeof setTimeout> | null = null;

watch(
  () => props.viewMeta,
  (m) => {
    hydratingGalleryMeta = true;
    if (m && typeof m === 'object') {
      if (m.galleryCoverFit === 'cover' || m.galleryCoverFit === 'contain') coverFit.value = m.galleryCoverFit;
      if (m.galleryCoverFieldTitle !== undefined) coverFieldTitle.value = m.galleryCoverFieldTitle || undefined;
      if (typeof m.galleryShowFieldLabels === 'boolean') showFieldLabels.value = m.galleryShowFieldLabels;
      if (typeof m.galleryWrapLongText === 'boolean') wrapLongText.value = m.galleryWrapLongText;
      if (Array.isArray(m.galleryFieldOrderIds)) fieldOrderIds.value = [...m.galleryFieldOrderIds];
      if (Array.isArray(m.galleryHiddenFieldIds)) hiddenCardFieldIds.value = new Set(m.galleryHiddenFieldIds);
    }
    nextTick(() => {
      hydratingGalleryMeta = false;
    });
  },
  { immediate: true },
);

watch([coverFit, coverFieldTitle, showFieldLabels, wrapLongText, fieldOrderIds, hiddenCardFieldIds], () => {
  if (hydratingGalleryMeta) return;
  if (saveGalleryTimer) clearTimeout(saveGalleryTimer);
  saveGalleryTimer = setTimeout(() => {
    emit('save-meta', {
      galleryCoverFit: coverFit.value,
      galleryCoverFieldTitle: coverFieldTitle.value || null,
      galleryShowFieldLabels: showFieldLabels.value,
      galleryWrapLongText: wrapLongText.value,
      galleryFieldOrderIds: [...fieldOrderIds.value],
      galleryHiddenFieldIds: Array.from(hiddenCardFieldIds.value),
    });
  }, 150);
}, { deep: true });

function selectPillStyle(field: FieldDto, val: any) {
  return resolveSelectOptionStyle(field, val);
}

function asMultiArray(val: any): string[] {
  if (!val) return [];
  return (Array.isArray(val) ? val : [val]).map((x) => String(x)).filter(Boolean);
}

const displayFieldTitle = computed(
  () => props.fields.find((f) => f.is_display_value)?.title || props.fields[0]?.title || 'Title',
);

const attachmentFields = computed(() => props.fields.filter((f) => f.uidt === UITypes.Attachment));

watch(
  attachmentFields,
  (list) => {
    if (!coverFieldTitle.value && list.length > 0) {
      coverFieldTitle.value = list[0].title;
    }
  },
  { immediate: true },
);

const activeCoverField = computed(() =>
  attachmentFields.value.find((f) => f.title === coverFieldTitle.value) || null,
);

const candidateCardFields = computed(() =>
  props.fields.filter(
    (f) => f.title !== displayFieldTitle.value && f.uidt !== UITypes.Attachment && !f.is_system,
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
      hiddenCardFieldIds.value = new Set(list.slice(5).map((f) => f.id));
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

const cardFields = computed(() =>
  orderedCandidateFields.value.filter((f) => isCardFieldVisible(f.id)),
);

const galleryLightboxOpen = ref(false);
const galleryLightboxItems = ref<any[]>([]);

function openGalleryLightbox(rec: RecordDto) {
  if (!activeCoverField.value) return;
  const arr = rec[activeCoverField.value.title];
  if (Array.isArray(arr) && arr.length > 0) {
    galleryLightboxItems.value = arr;
    galleryLightboxOpen.value = true;
  }
}

function coverUrl(rec: RecordDto): string | null {
  if (!activeCoverField.value) return null;
  const arr = rec[activeCoverField.value.title];
  if (Array.isArray(arr) && arr[0]) {
    const raw = arr[0].thumbnailUrl || arr[0].url;
    if (!raw) return null;
    return raw.startsWith('http') ? raw : `${apiBase}${raw}`;
  }
  return null;
}

function formatVal(val: any, field?: FieldDto): string {
  return formatCellDisplay(val, field?.uidt, field?.options_json);
}

const flattenedGroups = computed(() => {
  const out: Array<{ key: string; level: number; fieldTitle: string; value: any; count: number; records?: RecordDto[] }> = [];
  const walk = (nodes: any[], prefix = '') => {
    for (const n of nodes) {
      const k = `${prefix}/${n.fieldId}:${n.key}`;
      out.push({
        key: k,
        level: n.level || 0,
        fieldTitle: n.fieldTitle,
        value: n.value,
        count: n.count || 0,
        records: n.records,
      });
      if (Array.isArray(n.children)) walk(n.children, k);
    }
  };
  if (props.groups) walk(props.groups);
  return out;
});
</script>

<style scoped>
.nc-gallery-grid {
  grid-template-columns: repeat(auto-fill, minmax(268px, 1fr));
}
.nc-gallery-card:hover {
  box-shadow: var(--elevation-medium) !important;
  transform: translateY(-1px);
}
</style>
