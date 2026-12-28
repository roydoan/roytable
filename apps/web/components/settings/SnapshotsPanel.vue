<template>
  <div class="space-y-4 text-xs">
    <div class="flex items-center justify-between gap-2">
      <div class="flex gap-2 flex-1">
        <a-input
          v-model:value="title"
          size="small"
          :placeholder="$t('phase4.snapshots.titlePlaceholder')"
          @press-enter="createSnap"
        />
        <a-button type="primary" size="small" :loading="creating" @click="createSnap">
          + {{ $t('phase4.snapshots.create') }}
        </a-button>
      </div>
    </div>

    <div v-if="snapshots.length === 0" class="opacity-60 py-8 text-center">
      {{ $t('common.empty') }}
    </div>

    <div v-else class="space-y-2">
      <div
        v-for="s in snapshots"
        :key="s.id"
        class="p-3 rounded-xl border flex items-center justify-between gap-2"
        :style="{ borderColor: 'var(--nc-border-subtle)' }"
      >
        <div>
          <div class="font-semibold text-[13px]">{{ s.title }}</div>
          <div class="opacity-65 text-[11px]">
            {{ s.table_count }} {{ $t('cleanup.tablesUnit') }} · {{ s.record_count }} {{ $t('cleanup.recordsUnit') }} · {{ Math.max(1, Math.round(s.size_bytes / 1024)) }} KB ·
            {{ new Date(s.created_at).toLocaleString() }}
          </div>
        </div>
        <div class="flex items-center gap-1.5">
          <a-button
            size="small"
            type="primary"
            ghost
            :loading="restoringId === s.id"
            @click="restoreSnap(s.id)"
          >
            {{ $t('phase4.snapshots.restore') }}
          </a-button>
          <a-button size="small" danger type="text" @click="deleteSnap(s.id)">
            {{ $t('common.delete') }}
          </a-button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { SnapshotDto } from '@nc/shared';
import { message } from 'ant-design-vue';

const api = useApi();
const baseStore = useBaseStore();
const viewStore = useViewStore();
const route = useRoute();

const snapshots = ref<SnapshotDto[]>([]);
const title = ref('');
const creating = ref(false);
const restoringId = ref<string | null>(null);

function resolveBaseId(): string {
  return String(baseStore.currentBase?.id || route.params.bid || '');
}

async function load() {
  const bid = resolveBaseId();
  if (!bid) return;
  snapshots.value = await api.get<SnapshotDto[]>(`/api/v1/bases/${bid}/snapshots`);
}

async function createSnap() {
  const bid = resolveBaseId();
  if (!bid) return;
  creating.value = true;
  try {
    await api.post(`/api/v1/bases/${bid}/snapshots`, {
      title: title.value.trim() || `Snapshot ${new Date().toLocaleTimeString()}`,
    });
    title.value = '';
    await load();
    message.success('Point-in-time snapshot created');
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Snapshot creation failed');
  } finally {
    creating.value = false;
  }
}

async function restoreSnap(snapshotId: string) {
  const bid = String(route.params.bid || '');
  const wid = String(route.params.wid || '');
  restoringId.value = snapshotId;
  try {
    const res = await api.request<any>(`/api/v1/bases/${bid}/snapshots/${snapshotId}/restore`, {
      method: 'POST',
    });
    if (wid) await baseStore.loadBase(wid, bid);
    if (baseStore.activeTable?.id && baseStore.activeView?.id) {
      await viewStore.refreshAll(bid, baseStore.activeTable.id, baseStore.activeView.id);
    }
    message.success(`Restored ${res.tablesRestored} table(s), ${res.recordsRestored} record(s)`);
  } catch (err: any) {
    message.error(err?.data?.message || 'Snapshot restore failed');
  } finally {
    restoringId.value = null;
  }
}

async function deleteSnap(snapshotId: string) {
  const bid = String(route.params.bid || '');
  await api.request(`/api/v1/bases/${bid}/snapshots/${snapshotId}`, { method: 'DELETE' });
  await load();
}

onMounted(load);
</script>
