<template>
  <Teleport to="body">
    <div
      v-if="open && currentAttachment"
      class="nc-attachment-lightbox fixed inset-0 z-[2000] flex flex-col select-none"
      style="background-color: rgba(15, 23, 42, 0.92); backdrop-filter: blur(4px)"
      @mousedown.self="$emit('close')"
      @keydown.stop
    >
      <!-- Top Bar: Filename centered + Close button -->
      <header
        class="h-[56px] px-5 flex items-center justify-between gap-4 shrink-0 border-b border-white/10 text-white"
      >
        <div class="w-10 shrink-0" />
        <div class="nc-lightbox-filename text-[14.5px] font-semibold truncate text-center">
          {{ currentAttachment.title || (currentAttachment as any).filename || 'Attachment' }}
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <button
            v-if="currentIsImage"
            type="button"
            class="h-8 px-2.5 rounded-[6px] border border-white/15 bg-white/5 hover:bg-white/15 text-white text-[12px] font-medium cursor-pointer inline-flex items-center gap-1.5 transition-colors"
            :title="zoomed ? $t('attachment.fitToScreen') : $t('attachment.zoomIn')"
            @click="zoomed = !zoomed"
          >
            <ZoomOut v-if="zoomed" class="w-3.5 h-3.5" />
            <ZoomIn v-else class="w-3.5 h-3.5" />
            <span>{{ zoomed ? $t('attachment.fitToScreen') : $t('attachment.zoomIn') }}</span>
          </button>
          <button
            type="button"
            class="nc-lightbox-close-btn w-9 h-9 rounded-full border-0 bg-white/10 hover:bg-white/20 text-white cursor-pointer flex items-center justify-center transition-colors"
            :title="$t('attachment.close')"
            @click="$emit('close')"
          >
            <X class="w-5 h-5" />
          </button>
        </div>
      </header>

      <!-- Center Image / File Preview Stage -->
      <div
        class="flex-1 min-h-0 relative flex items-center justify-center p-6"
        :class="zoomed ? 'overflow-auto' : 'overflow-hidden'"
        @mousedown.self="$emit('close')"
      >
        <!-- Prev Arrow -->
        <button
          v-if="attachments.length > 1"
          type="button"
          class="nc-lightbox-prev-btn absolute left-5 top-1/2 -translate-y-1/2 z-10 w-11 h-11 rounded-full border border-white/15 bg-black/50 hover:bg-black/75 text-white cursor-pointer flex items-center justify-center transition-colors"
          :title="$t('attachment.prev')"
          @click.stop="goPrev"
        >
          <ChevronLeft class="w-6 h-6" />
        </button>

        <!-- Image -->
        <img
          v-if="currentIsImage"
          :src="currentFullUrl"
          :alt="currentAttachment.title || 'Attachment'"
          class="nc-lightbox-img rounded-[6px] shadow-2xl transition-transform select-none"
          :class="
            zoomed
              ? 'max-w-none max-h-none cursor-zoom-out'
              : 'max-w-[90vw] max-h-[calc(100vh-160px)] object-contain cursor-zoom-in'
          "
          @click.stop="zoomed = !zoomed"
        />

        <!-- Non-Image File Card -->
        <div
          v-else
          class="w-[340px] rounded-[12px] border border-white/15 bg-slate-900/90 p-6 text-center text-white space-y-4 shadow-2xl"
        >
          <div class="w-16 h-16 mx-auto rounded-[12px] bg-white/10 flex items-center justify-center">
            <FileText class="w-8 h-8 text-sky-400" />
          </div>
          <div class="space-y-1">
            <div class="text-[14px] font-semibold break-all">
              {{ currentAttachment.title || (currentAttachment as any).filename || 'File' }}
            </div>
            <div class="text-[12px] text-white/65">
              {{ currentExt }} · {{ currentSizeLabel }}
            </div>
          </div>
          <button
            type="button"
            class="h-9 px-4 rounded-[6px] border-0 bg-[#166EE1] hover:bg-[#145cc0] text-white text-[13px] font-medium cursor-pointer inline-flex items-center gap-2"
            @click="downloadCurrent"
          >
            <Download class="w-4 h-4" />
            <span>{{ $t('attachment.download') }}</span>
          </button>
        </div>

        <!-- Next Arrow -->
        <button
          v-if="attachments.length > 1"
          type="button"
          class="nc-lightbox-next-btn absolute right-5 top-1/2 -translate-y-1/2 z-10 w-11 h-11 rounded-full border border-white/15 bg-black/50 hover:bg-black/75 text-white cursor-pointer flex items-center justify-center transition-colors"
          :title="$t('attachment.next')"
          @click.stop="goNext"
        >
          <ChevronRight class="w-6 h-6" />
        </button>
      </div>

      <!-- Bottom Bar: Type & Size · Index · Download & Delete -->
      <footer
        class="h-[58px] px-6 flex items-center justify-between gap-4 shrink-0 border-t border-white/10 text-white"
      >
        <div class="flex items-center gap-2.5 text-[12.5px] text-white/80">
          <span class="px-2 py-0.5 rounded bg-white/15 text-[11px] font-bold tracking-wide text-white">
            {{ currentExt }}
          </span>
          <span class="nc-lightbox-filesize tabular-nums">{{ currentSizeLabel }}</span>
          <span v-if="attachments.length > 1" class="text-white/50">·</span>
          <span v-if="attachments.length > 1" class="tabular-nums font-medium">
            {{ activeIndex + 1 }} / {{ attachments.length }}
          </span>
        </div>

        <div class="flex items-center gap-2">
          <button
            type="button"
            class="nc-lightbox-download-btn h-8 px-3.5 rounded-[6px] border border-white/20 bg-white/10 hover:bg-white/20 text-white text-[12.5px] font-medium cursor-pointer inline-flex items-center gap-1.5 transition-colors"
            @click="downloadCurrent"
          >
            <Download class="w-3.5 h-3.5" />
            <span>{{ $t('attachment.download') }}</span>
          </button>
          <button
            v-if="canDelete"
            type="button"
            class="nc-lightbox-delete-btn h-8 px-3.5 rounded-[6px] border border-red-400/40 bg-red-500/20 hover:bg-red-500/35 text-red-200 text-[12.5px] font-medium cursor-pointer inline-flex items-center gap-1.5 transition-colors"
            @click="deleteCurrent"
          >
            <Trash2 class="w-3.5 h-3.5" />
            <span>{{ $t('attachment.delete') }}</span>
          </button>
        </div>
      </footer>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-vue-next';
import type { AttachmentMeta } from '@nc/shared';
import {
  formatFileSize,
  getAttachmentExtLabel,
  isImageAttachment,
  resolveAttachmentUrl,
} from '~/utils/attachmentUpload';

const props = withDefaults(
  defineProps<{
    open: boolean;
    attachments: AttachmentMeta[];
    initialIndex?: number;
    canDelete?: boolean;
  }>(),
  {
    initialIndex: 0,
    canDelete: true,
  },
);

const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'delete', index: number): void;
}>();

const api = useApi();
const activeIndex = ref(0);
const zoomed = ref(false);

watch(
  () => [props.open, props.initialIndex, props.attachments.length],
  () => {
    if (!props.open) {
      zoomed.value = false;
      return;
    }
    const maxIdx = Math.max(0, props.attachments.length - 1);
    activeIndex.value = Math.max(0, Math.min(props.initialIndex || 0, maxIdx));
    zoomed.value = false;
  },
  { immediate: true },
);

const currentAttachment = computed(() => props.attachments[activeIndex.value] || null);
const currentIsImage = computed(() => isImageAttachment(currentAttachment.value));
const currentFullUrl = computed(() =>
  resolveAttachmentUrl(currentAttachment.value?.url || currentAttachment.value?.thumbnailUrl, api.apiBase),
);
const currentExt = computed(() => getAttachmentExtLabel(currentAttachment.value));
const currentSizeLabel = computed(() => formatFileSize(currentAttachment.value?.size));

function goPrev() {
  if (props.attachments.length <= 1) return;
  zoomed.value = false;
  activeIndex.value = (activeIndex.value - 1 + props.attachments.length) % props.attachments.length;
}

function goNext() {
  if (props.attachments.length <= 1) return;
  zoomed.value = false;
  activeIndex.value = (activeIndex.value + 1) % props.attachments.length;
}

function downloadCurrent() {
  if (!currentFullUrl.value || !currentAttachment.value) return;
  const a = document.createElement('a');
  a.href = currentFullUrl.value;
  a.download = currentAttachment.value.title || (currentAttachment.value as any).filename || 'attachment';
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

function deleteCurrent() {
  const idx = activeIndex.value;
  emit('delete', idx);
  if (props.attachments.length <= 1) {
    emit('close');
  } else if (idx >= props.attachments.length - 1) {
    activeIndex.value = Math.max(0, props.attachments.length - 2);
  }
}

function onKeydown(e: KeyboardEvent) {
  if (!props.open) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    e.stopImmediatePropagation();
    emit('close');
  } else if (e.key === 'ArrowLeft') {
    e.preventDefault();
    goPrev();
  } else if (e.key === 'ArrowRight') {
    e.preventDefault();
    goNext();
  }
}

onMounted(() => window.addEventListener('keydown', onKeydown, true));
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown, true));
</script>
