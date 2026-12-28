<template>
  <a-drawer
    :open="open"
    :title="$t('views.notifications')"
    placement="right"
    :width="360"
    @close="$emit('close')"
  >
    <template #extra>
      <a-button size="small" type="link" @click="markAllRead">{{ $t('cleanup.markAllRead') }}</a-button>
    </template>

    <div v-if="items.length === 0" class="py-12 text-center text-xs opacity-60">
      {{ $t('common.empty') }}
    </div>

    <div v-else class="space-y-2">
      <div
        v-for="n in items"
        :key="n.id"
        class="p-3 rounded-xl border text-xs space-y-1 cursor-pointer"
        :style="{
          borderColor: n.is_read ? 'var(--nc-border-subtle)' : '#166EE1',
          backgroundColor: n.is_read ? 'transparent' : 'var(--nc-sidebar-active-bg)',
        }"
        @click="markRead(n.id)"
      >
        <div class="font-semibold">{{ n.payload_json?.actorName || $t('shell.miniRail.activity') }} · {{ n.type }}</div>
        <div class="opacity-75">{{ n.payload_json?.excerpt || '' }}</div>
        <div class="text-[10px] opacity-55">{{ new Date(n.created_at).toLocaleString() }}</div>
      </div>
    </div>
  </a-drawer>
</template>

<script setup lang="ts">
import type { NotificationDto } from '@nc/shared';

const props = defineProps<{ open: boolean }>();
defineEmits<{ (e: 'close'): void }>();

const api = useApi();
const items = ref<NotificationDto[]>([]);

async function load() {
  try {
    items.value = await api.request<NotificationDto[]>('/api/v1/notifications');
  } catch {
    items.value = [];
  }
}

async function markRead(id: string) {
  await api.request(`/api/v1/notifications/${id}/read`, { method: 'PATCH' });
  await load();
}

async function markAllRead() {
  await api.request('/api/v1/notifications/read-all', { method: 'POST' });
  await load();
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) load();
  },
);
</script>
