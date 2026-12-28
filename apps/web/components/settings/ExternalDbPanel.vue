<template>
  <div class="space-y-4 text-xs">
    <div class="flex items-center justify-between">
      <div>
        <div class="font-semibold text-sm">{{ $t('phase4.externalDb.title') }}</div>
        <div class="opacity-65">{{ $t('phase4.externalDb.desc') }}</div>
      </div>
      <a-button type="primary" size="small" @click="modalOpen = true">
        + {{ $t('phase4.externalDb.connect') }}
      </a-button>
    </div>

    <div class="space-y-2">
      <div
        v-for="ds in sources"
        :key="ds.id"
        class="p-3.5 rounded-xl border flex items-center justify-between gap-3"
        :style="{ borderColor: 'var(--nc-border-subtle)' }"
      >
        <div class="space-y-0.5 min-w-0">
          <div class="font-semibold text-[13px] flex items-center gap-2">
            <span>{{ ds.alias }}</span>
            <a-tag color="blue" class="!m-0 uppercase">{{ ds.type }}</a-tag>
            <a-tag v-if="ds.is_internal" color="green" class="!m-0">{{ $t('cleanup.internalDb') }}</a-tag>
            <a-tag v-else color="purple" class="!m-0">
              SSL: {{ ds.connection_summary?.sslMode || 'disable' }}
            </a-tag>
          </div>
          <div class="opacity-65 font-mono text-[11px] truncate">
            <template v-if="ds.is_internal">Local PostgreSQL (proj_{{ ds.base_id }})</template>
            <template v-else-if="ds.type === 'sqlite'">{{ ds.connection_summary?.filename }}</template>
            <template v-else>
              {{ ds.connection_summary?.host }}:{{ ds.connection_summary?.port }} /
              {{ ds.connection_summary?.database }} ({{ ds.connection_summary?.schema || 'public' }})
            </template>
          </div>
        </div>
        <div v-if="!ds.is_internal" class="flex items-center gap-1.5 shrink-0">
          <a-button size="small" :loading="syncingId === ds.id" @click="syncSource(ds.id)">
            {{ $t('phase4.externalDb.syncSchema') }}
          </a-button>
          <a-button size="small" danger @click="removeSource(ds.id)">
            {{ $t('common.delete') }}
          </a-button>
        </div>
      </div>
    </div>

    <a-modal
      v-model:open="modalOpen"
      :title="$t('phase4.externalDb.connect')"
      :footer="null"
      centered
      :width="520"
    >
      <div class="space-y-3 py-2 text-xs">
        <div class="grid grid-cols-2 gap-2">
          <div>
            <label class="block font-medium mb-0.5">{{ $t('phase4.externalDb.alias') }}</label>
            <a-input v-model:value="form.alias" placeholder="Analytics Postgres" />
          </div>
          <div>
            <label class="block font-medium mb-0.5">{{ $t('phase4.externalDb.engine') }}</label>
            <a-select v-model:value="form.type" style="width: 100%">
              <a-select-option value="pg">PostgreSQL</a-select-option>
              <a-select-option value="mysql">MySQL / MariaDB</a-select-option>
              <a-select-option value="sqlite">SQLite</a-select-option>
              <a-select-option value="mssql">Microsoft SQL Server</a-select-option>
            </a-select>
          </div>
        </div>

        <template v-if="form.type === 'sqlite'">
          <div>
            <label class="block font-medium mb-0.5">SQLite File Path</label>
            <a-input v-model:value="form.filename" placeholder="D:\data\external.sqlite" />
          </div>
        </template>
        <template v-else>
          <div class="grid grid-cols-3 gap-2">
            <div class="col-span-2">
              <label class="block font-medium mb-0.5">Host</label>
              <a-input v-model:value="form.host" placeholder="127.0.0.1" />
            </div>
            <div>
              <label class="block font-medium mb-0.5">Port</label>
              <a-input-number v-model:value="form.port" style="width: 100%" />
            </div>
          </div>
          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block font-medium mb-0.5">Database</label>
              <a-input v-model:value="form.database" placeholder="roytable_erp" />
            </div>
            <div>
              <label class="block font-medium mb-0.5">Schema</label>
              <a-input v-model:value="form.schema" placeholder="public" />
            </div>
            <div>
              <label class="block font-medium mb-0.5">Username</label>
              <a-input v-model:value="form.user" placeholder="postgres" />
            </div>
            <div>
              <label class="block font-medium mb-0.5">{{ $t('auth.password') }}</label>
              <a-input-password v-model:value="form.password" />
            </div>
          </div>
          <div>
            <label class="block font-medium mb-0.5">{{ $t('phase4.externalDb.sslMode') }}</label>
            <a-select v-model:value="form.sslMode" style="width: 100%">
              <a-select-option value="disable">Disable</a-select-option>
              <a-select-option value="require">Require</a-select-option>
              <a-select-option value="verify-ca">Verify CA</a-select-option>
              <a-select-option value="verify-full">Verify Full</a-select-option>
            </a-select>
          </div>
        </template>

        <div v-if="testMsg" class="p-2.5 rounded-lg bg-green-500/10 text-green-700 font-mono text-[11px]">
          {{ testMsg }}
        </div>

        <div class="flex justify-end gap-2 pt-2">
          <a-button :loading="testing" @click="testConn">
            {{ $t('phase4.externalDb.testConnection') }}
          </a-button>
          <a-button type="primary" :loading="saving" @click="attachConn">
            {{ $t('phase4.externalDb.attachAndSync') }}
          </a-button>
        </div>
      </div>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import type { DataSourceDto, ExternalDbConnectionInput } from '@nc/shared';
import { message } from 'ant-design-vue';

const api = useApi();
const baseStore = useBaseStore();
const route = useRoute();

const sources = ref<DataSourceDto[]>([]);
const modalOpen = ref(false);
const testing = ref(false);
const saving = ref(false);
const syncingId = ref<string | null>(null);
const testMsg = ref('');

const form = reactive<ExternalDbConnectionInput>({
  alias: '',
  type: 'pg',
  host: '127.0.0.1',
  port: 5432,
  database: 'roytable_erp',
  schema: 'public',
  user: 'postgres',
  password: '',
  filename: '',
  sslMode: 'disable',
});

async function load() {
  const bid = String(route.params.bid || '');
  if (!bid) return;
  sources.value = await api.request<DataSourceDto[]>(`/api/v1/bases/${bid}/data-sources`);
}

async function testConn() {
  const bid = String(route.params.bid || '');
  if (!bid) return;
  testing.value = true;
  testMsg.value = '';
  try {
    const res = await api.request<{ ok: boolean; version: string; latencyMs: number }>(
      `/api/v1/bases/${bid}/data-sources/test`,
      { method: 'POST', body: { ...form } },
    );
    testMsg.value = `Connected (${res.latencyMs}ms): ${res.version}`;
    message.success('Connection verified');
  } catch (err: any) {
    message.error(err?.data?.message || 'Connection test failed');
  } finally {
    testing.value = false;
  }
}

async function attachConn() {
  const bid = String(route.params.bid || '');
  const wid = String(route.params.wid || '');
  if (!bid || !form.alias.trim()) return;
  saving.value = true;
  try {
    const res = await api.request<any>(`/api/v1/bases/${bid}/data-sources`, {
      method: 'POST',
      body: { ...form },
    });
    modalOpen.value = false;
    await Promise.all([load(), wid ? baseStore.loadBase(wid, bid) : Promise.resolve()]);
    message.success(`Attached & synced ${res.sync?.tablesDiscovered || 0} table(s)`);
  } catch (err: any) {
    message.error(err?.data?.message || 'Failed to attach external database');
  } finally {
    saving.value = false;
  }
}

async function syncSource(sourceId: string) {
  const bid = String(route.params.bid || '');
  const wid = String(route.params.wid || '');
  syncingId.value = sourceId;
  try {
    const res = await api.request<any>(`/api/v1/bases/${bid}/data-sources/${sourceId}/sync`, {
      method: 'POST',
    });
    await Promise.all([load(), wid ? baseStore.loadBase(wid, bid) : Promise.resolve()]);
    message.success(
      `Synced: +${res.tablesAdded} tables, +${res.fieldsAdded} fields (${res.linksPreserved} links preserved)`,
    );
  } catch (err: any) {
    message.error(err?.data?.message || 'Sync failed');
  } finally {
    syncingId.value = null;
  }
}

async function removeSource(sourceId: string) {
  const bid = String(route.params.bid || '');
  const wid = String(route.params.wid || '');
  await api.request(`/api/v1/bases/${bid}/data-sources/${sourceId}`, { method: 'DELETE' });
  await Promise.all([load(), wid ? baseStore.loadBase(wid, bid) : Promise.resolve()]);
  message.success('External database detached');
}

onMounted(load);
</script>
