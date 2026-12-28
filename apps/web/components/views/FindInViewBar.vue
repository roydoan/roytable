<template>
  <Transition name="nc-find-pop">
    <div
      v-if="uiStore.findInViewOpen"
      class="nc-find-in-view-bar absolute top-2 right-3 z-40 w-[340px] max-w-[calc(100%-24px)] h-[40px] px-2.5 rounded-[8px] border flex items-center gap-1.5 select-none"
      :style="{
        backgroundColor: 'var(--nc-bg-elevated)',
        borderColor: 'var(--nc-border-subtle)',
        boxShadow: 'var(--elevation-high)',
        color: 'var(--nc-text-primary)',
      }"
      role="search"
      @keydown.esc.stop.prevent="uiStore.closeFindInView()"
    >
      <Search class="w-3.5 h-3.5 shrink-0 opacity-55" />

      <input
        ref="inputRef"
        v-model="uiStore.findQuery"
        type="text"
        class="nc-find-input flex-1 min-w-0 bg-transparent border-0 outline-none text-[13px] leading-none"
        :style="{ color: 'var(--nc-text-primary)' }"
        :placeholder="$t('shell.topbar.searchInView')"
        autocomplete="off"
        spellcheck="false"
        @keydown.enter.exact.prevent="uiStore.nextFindMatch()"
        @keydown.shift.enter.prevent="uiStore.prevFindMatch()"
        @keydown.esc.stop.prevent="uiStore.closeFindInView()"
      />

      <!-- Live Match Counter Badge -->
      <span
        v-if="hasQuery"
        class="nc-find-counter shrink-0 px-1.5 py-0.5 rounded-[4px] text-[11.5px] font-medium tabular-nums whitespace-nowrap"
        :style="
          uiStore.findMatches.length > 0
            ? { backgroundColor: 'var(--nc-bg-subtle)', color: 'var(--nc-text-secondary)' }
            : { backgroundColor: 'rgba(220, 38, 38, 0.1)', color: '#dc2626' }
        "
      >
        <template v-if="uiStore.findMatches.length > 0">
          {{ uiStore.activeFindMatchIndex + 1 }} / {{ uiStore.findMatches.length }}
        </template>
        <template v-else>
          {{ $t('shell.topbar.findNoResults') }}
        </template>
      </span>

      <div class="w-[1px] h-4 shrink-0" :style="{ backgroundColor: 'var(--nc-border-subtle)' }" />

      <!-- Prev / Next Navigation -->
      <button
        type="button"
        class="nc-find-prev-btn w-6 h-6 rounded-[4px] border-0 bg-transparent flex items-center justify-center cursor-pointer hover:bg-[var(--nc-hover-bg)] disabled:opacity-35 disabled:cursor-not-allowed"
        :style="{ color: 'var(--nc-text-secondary)' }"
        :title="$t('shell.topbar.findPrev')"
        :disabled="uiStore.findMatches.length === 0"
        @click="uiStore.prevFindMatch()"
      >
        <ChevronUp class="w-4 h-4" />
      </button>
      <button
        type="button"
        class="nc-find-next-btn w-6 h-6 rounded-[4px] border-0 bg-transparent flex items-center justify-center cursor-pointer hover:bg-[var(--nc-hover-bg)] disabled:opacity-35 disabled:cursor-not-allowed"
        :style="{ color: 'var(--nc-text-secondary)' }"
        :title="$t('shell.topbar.findNext')"
        :disabled="uiStore.findMatches.length === 0"
        @click="uiStore.nextFindMatch()"
      >
        <ChevronDown class="w-4 h-4" />
      </button>

      <!-- Close -->
      <button
        type="button"
        class="nc-find-close-btn w-6 h-6 rounded-[4px] border-0 bg-transparent flex items-center justify-center cursor-pointer hover:bg-[var(--nc-hover-bg)]"
        :style="{ color: 'var(--nc-text-secondary)' }"
        :title="$t('shell.topbar.findClose')"
        @click="uiStore.closeFindInView()"
      >
        <X class="w-3.5 h-3.5" />
      </button>
    </div>
  </Transition>
</template>

<script setup lang="ts">
import { ChevronDown, ChevronUp, Search, X } from 'lucide-vue-next';
import type { FieldDto, RecordDto, ViewFieldDto } from '@nc/shared';
import { extractCellSearchText, matchesFindQuery, type FindMatchCoord } from '~/utils/findMatch';

const props = defineProps<{
  fields: FieldDto[];
  records: RecordDto[];
  viewFields?: ViewFieldDto[];
  groups?: any[] | null;
}>();

const uiStore = useUiStore();
const inputRef = ref<HTMLInputElement | null>(null);

const hasQuery = computed(() => uiStore.findQuery.trim().length > 0);

const orderedVisibleFields = computed<FieldDto[]>(() => {
  const vfMap = new Map<string, ViewFieldDto>();
  for (const vf of props.viewFields || []) vfMap.set(vf.field_id, vf);

  return [...props.fields]
    .filter((f) => {
      const vf = vfMap.get(f.id);
      return vf ? vf.show !== false : true;
    })
    .sort((a, b) => {
      const oa = vfMap.get(a.id)?.order_index ?? a.order_index ?? 0;
      const ob = vfMap.get(b.id)?.order_index ?? b.order_index ?? 0;
      return oa - ob;
    });
});

function flattenRecordsInVisualOrder(): RecordDto[] {
  if (!props.groups || props.groups.length === 0) return props.records || [];
  const out: RecordDto[] = [];
  const seen = new Set<string>();
  const walk = (nodes: any[]) => {
    for (const node of nodes) {
      if (Array.isArray(node.records)) {
        for (const r of node.records) {
          const id = String(r.id);
          if (!seen.has(id)) {
            seen.add(id);
            out.push(r);
          }
        }
      }
      if (Array.isArray(node.children)) walk(node.children);
    }
  };
  walk(props.groups);
  // Fallback if group nodes didn't carry records
  if (out.length === 0) return props.records || [];
  return out;
}

function recomputeMatches(resetIndex = false) {
  const q = uiStore.findQuery.trim();
  if (!uiStore.findInViewOpen || !q) {
    uiStore.findMatches = [];
    uiStore.activeFindMatchIndex = 0;
    return;
  }

  const matches: FindMatchCoord[] = [];
  const orderedRecords = flattenRecordsInVisualOrder();
  const cols = orderedVisibleFields.value;

  for (const rec of orderedRecords) {
    const recId = String(rec.id);
    for (const field of cols) {
      const text = extractCellSearchText(field, rec);
      if (text && matchesFindQuery(text, q)) {
        matches.push({ recordId: recId, fieldId: field.id });
      }
    }
  }

  uiStore.findMatches = matches;
  if (resetIndex || uiStore.activeFindMatchIndex >= matches.length) {
    uiStore.activeFindMatchIndex = 0;
  }
}

watch(
  () => uiStore.findQuery,
  () => recomputeMatches(true),
);

watch(
  () => [props.records, props.fields, props.viewFields, props.groups, uiStore.findInViewOpen],
  () => recomputeMatches(false),
  { deep: false },
);

watch(
  () => [uiStore.findInViewOpen, uiStore.findInViewFocusTick],
  ([open]) => {
    if (open) {
      nextTick(() => {
        inputRef.value?.focus();
        inputRef.value?.select();
      });
    }
  },
  { immediate: true },
);
</script>

<style scoped>
.nc-find-pop-enter-active,
.nc-find-pop-leave-active {
  transition: opacity 0.14s ease, transform 0.14s ease;
}
.nc-find-pop-enter-from,
.nc-find-pop-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}
</style>
