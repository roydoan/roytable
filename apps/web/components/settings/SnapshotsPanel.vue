<template>
  <div class="space-y-4 text-xs" data-testid="snapshots-panel-root">
    <!-- Top Bar: Take Snapshot Now -->
    <div class="flex items-center justify-between gap-2">
      <div class="flex gap-2 flex-1">
        <a-input
          v-model:value="title"
          size="small"
          :placeholder="$t('snapshotsPro.titlePlaceholder')"
          data-testid="snapshot-title-input"
          @press-enter="createSnap"
        />
        <a-button
          type="primary"
          size="small"
          :loading="creating"
          data-testid="snapshot-take-btn"
          @click="createSnap"
        >
          + {{ $t('snapshotsPro.takeSnapshotNow') }}
        </a-button>
      </div>
    </div>

    <div
      class="px-3 py-2 rounded-lg text-[11.5px] border"
      :style="{
        backgroundColor: 'var(--nc-bg-subtler)',
        borderColor: 'var(--nc-border-subtle)',
        color: 'var(--nc-text-secondary)',
      }"
    >
      {{ $t('snapshotsPro.safeCopyBanner') }}
    </div>

    <div v-if="snapshots.length === 0" class="opacity-60 py-8 text-center">
      {{ $t('common.empty') }}
    </div>

    <div v-else class="space-y-2">
      <div
        v-for="s in snapshots"
        :key="s.id"
        class="p-3 rounded-xl border flex items-center justify-between gap-2 hover:border-[#166ee1] transition-colors cursor-pointer"
        :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-elevated)' }"
        :data-testid="`snapshot-row-${s.id}`"
        @click="openCloneModal(s)"
      >
        <div class="min-w-0">
          <div class="font-semibold text-[13px] truncate">{{ s.title }}</div>
          <div class="opacity-65 text-[11px]">
            {{ s.table_count }} {{ $t('cleanup.tablesUnit') }} ·
            {{ s.record_count }} {{ $t('cleanup.recordsUnit') }} ·
            {{ Math.max(1, Math.round(s.size_bytes / 1024)) }} KB ·
            {{ new Date(s.created_at).toLocaleString() }}
          </div>
        </div>
        <div class="flex items-center gap-1.5 shrink-0" @click.stop>
          <a-button
            size="small"
            type="primary"
            ghost
            :data-testid="`snapshot-clone-open-${s.id}`"
            @click="openCloneModal(s)"
          >
            {{ $t('snapshotsPro.createCopyBtn') }}
          </a-button>
          <a-button size="small" danger type="text" @click="deleteSnap(s.id)">
            {{ $t('common.delete') }}
          </a-button>
        </div>
      </div>
    </div>

    <!-- Airtable-Exact "Create copy from snapshot" Modal -->
    <a-modal
      v-model:open="cloneModalOpen"
      :title="$t('snapshotsPro.cloneModalTitle')"
      :confirm-loading="cloning"
      :ok-text="$t('snapshotsPro.cloneConfirmBtn')"
      :cancel-text="$t('common.cancel')"
      width="460px"
      centered
      @ok="confirmCloneFromSnapshot"
    >
      <div v-if="cloneTarget" class="space-y-4 py-2 text-center" data-testid="snapshot-clone-modal">
        <div
          class="w-12 h-12 rounded-xl mx-auto flex items-center justify-center text-white text-base font-bold shadow-sm"
          :style="{ backgroundColor: baseStore.currentBase?.color || '#166EE1' }"
        >
          {{ (baseStore.currentBase?.title || 'RT').slice(0, 2).toUpperCase() }}
        </div>

        <div class="text-left">
          <label class="block text-[12px] font-medium mb-1">
            {{ $t('snapshotsPro.copyNameLabel') }}
          </label>
          <a-input
            v-model:value="cloneTitle"
            data-testid="snapshot-clone-name-input"
            @press-enter="confirmCloneFromSnapshot"
          />
        </div>

        <p class="text-[12px] opacity-75 m-0">
          {{ $t('snapshotsPro.cloneModalDesc', { date: new Date(cloneTarget.created_at).toLocaleString() }) }}
        </p>
      </div>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import type { SnapshotDto } from '@nc/shared';
import { message } from 'ant-design-vue';

const api = useApi();
const baseStore = useBaseStore();
const route = useRoute();
const { t } = useI18n();

const snapshots = ref<SnapshotDto[]>([]);
const title = ref('');
const creating = ref(false);
const cloneModalOpen = ref(false);
const cloneTarget = ref<SnapshotDto | null>(null);
const cloneTitle = ref('');
const cloning = ref(false);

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
      title: title.value.trim() || `${t('snapshotsPro.defaultPrefix')} ${new Date().toLocaleTimeString()}`,
    });
    title.value = '';
    await load();
    message.success(t('snapshotsPro.createdSuccess'));
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Snapshot creation failed');
  } finally {
    creating.value = false;
  }
}

function openCloneModal(snap: SnapshotDto) {
  cloneTarget.value = snap;
  const baseName = baseStore.currentBase?.title || 'Base';
  const dateStr = new Date(snap.created_at).toLocaleDateString();
  cloneTitle.value = `${baseName} (${dateStr})`;
  cloneModalOpen.value = true;
}

async function confirmCloneFromSnapshot() {
  const bid = resolveBaseId();
  if (!bid || !cloneTarget.value || !cloneTitle.value.trim()) return;
  cloning.value = true;
  try {
    const res = await api.post<any>(
      `/api/v1/bases/${bid}/snapshots/${cloneTarget.value.id}/clone`,
      { title: cloneTitle.value.trim() },
    );
    cloneModalOpen.value = false;
    message.success(
      t('snapshotsPro.clonedSuccess', {
        title: res?.base?.title || cloneTitle.value.trim(),
        tables: res?.tablesCloned ?? 0,
        records: res?.recordsCloned ?? 0,
      }),
    );
  } catch (err: any) {
    message.error(err?.data?.message || 'Snapshot clone failed');
  } finally {
    cloning.value = false;
  }
}

async function deleteSnap(snapshotId: string) {
  const bid = resolveBaseId();
  await api.request(`/api/v1/bases/${bid}/snapshots/${snapshotId}`, { method: 'DELETE' });
  await load();
}

onMounted(load);
</script>
