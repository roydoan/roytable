<template>
  <a-drawer
    :open="open"
    :title="$t('shell.miniRail.bookmarks')"
    placement="left"
    :width="340"
    @close="emit('close')"
  >
    <div v-if="baseStore.bookmarks.length === 0" class="text-xs opacity-60 py-8 text-center">
      {{ $t('phase3.governance.noBookmarks') }}
    </div>
    <div v-else class="space-y-2">
      <div
        v-for="bm in baseStore.bookmarks"
        :key="bm.id"
        class="p-2.5 rounded-lg border flex items-center justify-between gap-2 cursor-pointer hover:bg-[var(--nc-hover-bg)]"
        :style="{ borderColor: 'var(--nc-border-subtle)' }"
        @click="jumpToBookmark(bm)"
      >
        <div class="min-w-0">
          <div class="text-xs font-semibold truncate">{{ bm.title }}</div>
          <div class="text-[10.5px] opacity-60 capitalize">{{ bm.entity_type }}</div>
        </div>
        <a-button size="small" danger type="text" @click.stop="removeBookmark(bm.id)">×</a-button>
      </div>
    </div>
  </a-drawer>
</template>

<script setup lang="ts">
import type { BookmarkDto } from '@nc/shared';

const props = defineProps<{ open: boolean }>();
const emit = defineEmits<{ close: [] }>();

const baseStore = useBaseStore();
const route = useRoute();

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen && route.params.bid) {
      baseStore.loadBookmarks(String(route.params.bid));
    }
  },
);

function jumpToBookmark(bm: BookmarkDto) {
  if (bm.entity_type === 'view') {
    for (const t of baseStore.tables) {
      const vw = (t.views || []).find((v) => v.id === bm.entity_id);
      if (vw) {
        const sec = baseStore.sections.find((s) => s.entity_id === t.id);
        if (sec) baseStore.activeSectionId = sec.id;
        baseStore.selectView(vw);
        emit('close');
        return;
      }
    }
  } else if (bm.entity_type === 'table') {
    const sec = baseStore.sections.find((s) => s.entity_id === bm.entity_id);
    if (sec) baseStore.activeSectionId = sec.id;
    emit('close');
  }
}

async function removeBookmark(id: string) {
  await baseStore.deleteBookmark(id);
}
</script>
