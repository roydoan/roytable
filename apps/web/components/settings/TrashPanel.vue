<template>
  <div class="space-y-4 text-xs">
    <div class="flex items-center justify-between">
      <div>
        <div class="font-semibold text-sm">{{ $t('phase4.trash.title') }}</div>
        <div class="opacity-65">{{ $t('phase4.trash.desc') }}</div>
      </div>
      <a-button
        v-if="items.length > 0"
        size="small"
        danger
        :loading="emptying"
        @click="emptyAll"
      >
        {{ $t('phase4.trash.emptyTrash') }}
      </a-button>
    </div>

    <div v-if="items.length === 0" class="opacity-60 py-8 text-center">
      {{ $t('phase4.trash.emptyState') }}
    </div>

    <div v-else class="space-y-2">
      <div
        v-for="item in items"
        :key="item.id"
        class="p-3 rounded-xl border flex items-center justify-between gap-2"
        :style="{ borderColor: 'var(--nc-border-subtle)' }"
      >
        <div>
          <div class="font-semibold text-[13px] flex items-center gap-1.5">
            <a-tag>{{ item.entity_type }}</a-tag>
            <span>{{ item.title }}</span>
          </div>
          <div class="opacity-65 text-[11px]">
            {{ $t('cleanup.deletedAt') }} {{ new Date(item.deleted_at).toLocaleString() }}
          </div>
        </div>
        <div class="flex items-center gap-1.5">
          <a-button size="small" type="primary" ghost @click="restoreItem(item.id)">
            {{ $t('phase4.trash.restore') }}
          </a-button>
          <a-button size="small" danger @click="purgeItem(item.id)">
            {{ $t('phase4.trash.purge') }}
          </a-button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { TrashItemDto } from '@nc/shared';
import { message } from 'ant-design-vue';

const api = useApi();
const baseStore = useBaseStore();
const viewStore = useViewStore();
const route = useRoute();

const items = ref<TrashItemDto[]>([]);
const emptying = ref(false);

async function load() {
  const bid = String(route.params.bid || '');
  if (!bid) return;
  const res = await api.request<{ list: TrashItemDto[] }>(`/api/v1/bases/${bid}/trash`);
  items.value = res.list || [];
}

async function restoreItem(itemId: string) {
  const bid = String(route.params.bid || '');
  await api.request(`/api/v1/bases/${bid}/trash/${itemId}/restore`, { method: 'POST' });
  await load();
  if (baseStore.activeTable?.id && baseStore.activeView?.id) {
    await viewStore.fetchViewRecords(bid, baseStore.activeTable.id, baseStore.activeView.id);
  }
  message.success('Item restored from trash');
}

async function purgeItem(itemId: string) {
  const bid = String(route.params.bid || '');
  await api.request(`/api/v1/bases/${bid}/trash/${itemId}`, { method: 'DELETE' });
  await load();
  message.success('Item permanently purged');
}

async function emptyAll() {
  const bid = String(route.params.bid || '');
  emptying.value = true;
  try {
    await api.request(`/api/v1/bases/${bid}/trash/empty`, { method: 'POST' });
    await load();
    message.success('Trash emptied');
  } finally {
    emptying.value = false;
  }
}

onMounted(load);
</script>
