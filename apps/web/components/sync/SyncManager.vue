<template>
  <div class="nc-sync-manager flex-1 min-h-0 flex flex-col overflow-hidden text-xs">
    <header
      class="h-[48px] px-5 border-b flex items-center justify-between gap-2 shrink-0"
      :style="{ backgroundColor: 'var(--nc-bg-elevated)', borderColor: 'var(--nc-grid-line)' }"
    >
      <div>
        <div class="font-semibold text-sm">{{ $t('phase7.sync.title') }}</div>
        <div class="opacity-65 text-[11px]">{{ $t('phase7.sync.subtitle') }}</div>
      </div>
      <a-button size="small" type="primary" @click="createOpen = true">
        + {{ $t('phase7.sync.addSync') }}
      </a-button>
    </header>

    <div class="flex-1 overflow-y-auto p-5 space-y-3" :style="{ backgroundColor: 'var(--nc-bg-subtler)' }">
      <div v-if="syncs.length === 0" class="py-16 text-center opacity-60">
        {{ $t('phase7.sync.empty') }}
      </div>

      <div
        v-for="sc in syncs"
        :key="sc.id"
        class="rounded-[6px] border overflow-hidden"
        :style="{
          backgroundColor: 'var(--nc-bg-elevated)',
          borderColor: 'var(--nc-border-subtle)',
          boxShadow: 'var(--elevation-low)',
        }"
      >
        <div class="p-4 flex items-center justify-between gap-3">
          <div class="space-y-1 min-w-0">
            <div class="flex items-center gap-2 flex-wrap">
              <span class="font-semibold text-[13.5px]">{{ sc.title }}</span>
              <a-tag color="blue" class="!m-0 uppercase">{{ sc.sync_type }}</a-tag>
              <a-tag v-if="sc.schedule_cron" color="purple" class="!m-0 font-mono">{{ sc.schedule_cron }}</a-tag>
              <a-tag
                v-if="sc.last_status"
                :color="sc.last_status === 'succeeded' ? 'green' : 'red'"
                class="!m-0"
              >
                {{ sc.last_status }}
              </a-tag>
            </div>
            <div class="opacity-65 text-[11px]">
              {{ $t('cleanup.sync.targetTable') }}: {{ tableTitle(sc.target_table_id) }}
              <span v-if="sc.last_run_at"> · {{ $t('cleanup.sync.lastRun') }}: {{ new Date(sc.last_run_at).toLocaleString() }}</span>
            </div>
          </div>

          <div class="flex items-center gap-2 shrink-0">
            <a-button size="small" type="primary" :loading="runningId === sc.id" @click="runSyncNow(sc.id)">
              ▶ {{ $t('phase7.sync.runNow') }}
            </a-button>
            <a-button size="small" @click="toggleRuns(sc.id)">{{ $t('phase7.sync.logs') }}</a-button>
            <a-button size="small" danger @click="deleteSync(sc.id)">{{ $t('common.delete') }}</a-button>
          </div>
        </div>

        <div
          v-if="expandedId === sc.id"
          class="border-t p-3 space-y-2"
          :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--color-gray-50)' }"
        >
          <div class="font-semibold">{{ $t('phase7.sync.runLogs') }}</div>
          <div
            v-for="r in runsBySync[sc.id] || []"
            :key="r.id"
            class="p-2.5 rounded-lg border flex items-center justify-between gap-2"
            :style="{ backgroundColor: 'var(--nc-bg-elevated)', borderColor: 'var(--nc-border-subtle)' }"
          >
            <div class="flex items-center gap-2 flex-wrap">
              <a-tag :color="r.status === 'succeeded' ? 'green' : 'red'" class="!m-0">{{ r.status }}</a-tag>
              <span>+{{ r.inserted_count }} inserted · ~{{ r.updated_count }} updated · {{ r.skipped_count }} skipped</span>
              <span class="opacity-60">{{ r.duration_ms }}ms ({{ r.trigger_mode }})</span>
            </div>
            <span v-if="r.error_message" class="text-red-500 truncate max-w-[200px]">{{ r.error_message }}</span>
          </div>
          <div v-if="(runsBySync[sc.id] || []).length === 0" class="opacity-55 text-center py-2">
            {{ $t('common.empty') }}
          </div>
        </div>
      </div>
    </div>

    <!-- Create Sync Modal -->
    <a-modal v-model:open="createOpen" :title="$t('phase7.sync.addSync')" :confirm-loading="creating" @ok="submitCreate">
      <div class="space-y-3 text-xs pt-2">
        <div>
          <label class="block font-medium mb-1">{{ $t('cleanup.sync.syncTitle') }}</label>
          <a-input v-model:value="form.title" placeholder="GitHub Issues Sync" />
        </div>
        <div class="grid grid-cols-2 gap-2">
          <div>
            <label class="block font-medium mb-1">{{ $t('cleanup.sync.syncType') }}</label>
            <a-select v-model:value="form.sync_type" style="width: 100%">
              <a-select-option value="nocodb">RoyTable Sync</a-select-option>
              <a-select-option value="calendar">Calendar Sync (ICS / CalDAV)</a-select-option>
              <a-select-option value="app">App Sync (GitHub / Linear / Jira)</a-select-option>
              <a-select-option value="custom">Custom HTTP JSON Upsert</a-select-option>
            </a-select>
          </div>
          <div>
            <label class="block font-medium mb-1">{{ $t('cleanup.sync.targetTable') }}</label>
            <a-select v-model:value="form.target_table_id" style="width: 100%">
              <a-select-option v-for="t in baseStore.tables" :key="t.id" :value="t.id">
                {{ t.title }}
              </a-select-option>
            </a-select>
          </div>
        </div>

        <div v-if="form.sync_type === 'nocodb'">
          <label class="block font-medium mb-1">Source Shared View Slug</label>
          <a-input v-model:value="form.shareSlug" placeholder="e.g. orders-public-slug" />
        </div>
        <div v-else-if="form.sync_type === 'calendar'">
          <label class="block font-medium mb-1">ICS / CalDAV Feed URL</label>
          <a-input v-model:value="form.url" placeholder="https://calendar.example.com/team.ics" />
        </div>
        <template v-else-if="form.sync_type === 'app'">
          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block font-medium mb-1">App Provider</label>
              <a-select v-model:value="form.provider" style="width: 100%">
                <a-select-option value="github">GitHub Issues</a-select-option>
                <a-select-option value="linear">Linear Issues</a-select-option>
                <a-select-option value="jira">Jira Issues</a-select-option>
              </a-select>
            </div>
            <div>
              <label class="block font-medium mb-1">API Token (AES-256-GCM)</label>
              <a-input-password v-model:value="form.token" placeholder="ghp_... / lin_api_..." />
            </div>
          </div>
          <a-input v-model:value="form.apiUrl" placeholder="API URL (e.g. https://api.github.com/repos/org/repo/issues)" />
        </template>
        <div v-else>
          <label class="block font-medium mb-1">HTTP JSON Endpoint URL</label>
          <a-input v-model:value="form.url" placeholder="https://api.example.com/items.json" />
        </div>

        <div class="grid grid-cols-2 gap-2">
          <div>
            <label class="block font-medium mb-1">{{ $t('cleanup.sync.keyField') }}</label>
            <a-input v-model:value="form.keyField" placeholder="ExternalId / Title" />
          </div>
          <div>
            <label class="block font-medium mb-1">{{ $t('cleanup.sync.cronSchedule') }}</label>
            <a-input v-model:value="form.schedule_cron" placeholder="*/15 * * * *" />
          </div>
        </div>
      </div>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import type { SyncConfigDto, SyncRunLogDto, SyncType } from '@nc/shared';
import { message } from 'ant-design-vue';

const api = useApi();
const baseStore = useBaseStore();

const syncs = ref<SyncConfigDto[]>([]);
const expandedId = ref<string | null>(null);
const runsBySync = ref<Record<string, SyncRunLogDto[]>>({});
const runningId = ref<string | null>(null);
const createOpen = ref(false);
const creating = ref(false);

const form = reactive({
  title: '',
  sync_type: 'custom' as SyncType,
  target_table_id: '',
  shareSlug: '',
  url: '',
  provider: 'github',
  apiUrl: '',
  token: '',
  keyField: 'Title',
  schedule_cron: '',
});

function tableTitle(tid: string) {
  return baseStore.tables.find((t) => t.id === tid)?.title || tid;
}

async function loadSyncs() {
  const bid = baseStore.currentBase?.id;
  if (!bid) return;
  syncs.value = await api.get<SyncConfigDto[]>(`/api/v1/bases/${bid}/syncs`).catch(() => []);
  if (!form.target_table_id && baseStore.tables[0]) {
    form.target_table_id = baseStore.tables[0].id;
  }
}

async function submitCreate() {
  const bid = baseStore.currentBase?.id;
  if (!bid || !form.target_table_id) {
    message.warning('Target table is required');
    return;
  }
  creating.value = true;
  try {
    await api.post(`/api/v1/bases/${bid}/syncs`, {
      title: form.title.trim() || `${form.sync_type} Sync`,
      sync_type: form.sync_type,
      target_table_id: form.target_table_id,
      schedule_cron: form.schedule_cron.trim() || null,
      source_config: {
        shareSlug: form.shareSlug || undefined,
        url: form.url || undefined,
        provider: form.provider,
        apiUrl: form.apiUrl || undefined,
        token: form.token || undefined,
        keyField: form.keyField || 'Title',
      },
    });
    createOpen.value = false;
    await loadSyncs();
    message.success('Sync configured');
  } catch (e: any) {
    message.error(e?.data?.message || e?.message || 'Failed to create sync');
  } finally {
    creating.value = false;
  }
}

async function runSyncNow(id: string) {
  runningId.value = id;
  try {
    const run = await api.post<SyncRunLogDto>(`/api/v1/syncs/${id}/run`, {});
    await loadSyncs();
    expandedId.value = id;
    await loadRuns(id);
    message.success(`Sync ${run.status}: +${run.inserted_count} / ~${run.updated_count}`);
  } finally {
    runningId.value = null;
  }
}

async function loadRuns(id: string) {
  runsBySync.value[id] = await api.get<SyncRunLogDto[]>(`/api/v1/syncs/${id}/runs`).catch(() => []);
}

async function toggleRuns(id: string) {
  if (expandedId.value === id) {
    expandedId.value = null;
    return;
  }
  expandedId.value = id;
  await loadRuns(id);
}

async function deleteSync(id: string) {
  await api.del(`/api/v1/syncs/${id}`);
  syncs.value = syncs.value.filter((s) => s.id !== id);
}

watch(
  () => baseStore.currentBase?.id,
  () => loadSyncs(),
  { immediate: true },
);
</script>
