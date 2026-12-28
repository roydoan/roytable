<template>
  <div class="px-8 py-6 max-w-5xl space-y-5">
    <div class="flex items-center justify-between">
      <h2 class="text-[22px] font-bold tracking-tight m-0">{{ $t('workspace.settings') }}</h2>
      <NuxtLink v-if="authStore.user?.is_super_admin" to="/admin">
        <a-button type="primary" ghost size="small">
          {{ $t('phase4.admin.openPanel') }}
        </a-button>
      </NuxtLink>
    </div>

    <a-tabs v-model:activeKey="activeTab">
      <a-tab-pane key="general" :tab="$t('settings.groups.general')">
        <div class="space-y-4 max-w-2xl">
          <div
            class="p-5 rounded-[6px] border space-y-3"
            :style="{
              backgroundColor: 'var(--nc-bg-elevated)',
              borderColor: 'var(--nc-border-subtle)',
              boxShadow: 'var(--elevation-low)',
            }"
          >
            <label class="block text-[12.5px] font-semibold">{{ $t('workspace.workspaceName') }}</label>
            <div class="flex gap-2">
              <a-input v-model:value="title" />
              <a-button type="primary" :loading="saving" @click="saveTitle">
                {{ $t('common.save') }}
              </a-button>
            </div>
          </div>

          <!-- Local Mode -> Team Mode Info Card -->
          <div
            v-if="authStore.isLocalMode"
            class="p-5 rounded-[6px] border space-y-2"
            :style="{
              backgroundColor: 'var(--nc-bg-elevated)',
              borderColor: 'var(--nc-border-subtle)',
              boxShadow: 'var(--elevation-low)',
            }"
          >
            <div class="flex items-center gap-2">
              <span
                class="h-[22px] px-2.5 rounded-full text-[11.5px] font-semibold inline-flex items-center"
                :style="{ backgroundColor: 'var(--at-blue-light2)', color: '#1D1F25' }"
              >
                {{ $t('localMode.badge') }}
              </span>
              <span class="text-[14px] font-semibold">{{ $t('localMode.title') }}</span>
            </div>
            <p class="text-[12.5px] m-0 leading-relaxed" :style="{ color: 'var(--nc-text-secondary)' }">
              {{ $t('localMode.desc') }}
            </p>
          </div>

          <!-- Backup & Machine Migration (Export / Import JSON) -->
          <div
            class="p-5 rounded-[6px] border space-y-3"
            :style="{
              backgroundColor: 'var(--nc-bg-elevated)',
              borderColor: 'var(--nc-border-subtle)',
              boxShadow: 'var(--elevation-low)',
            }"
          >
            <div class="text-[14px] font-semibold">{{ $t('migration.title') }}</div>
            <p class="text-[12.5px] m-0 leading-relaxed" :style="{ color: 'var(--nc-text-secondary)' }">
              {{ $t('migration.desc') }}
            </p>
            <div class="flex flex-wrap items-center gap-2 pt-1">
              <a-button type="primary" :loading="exportingBackup" @click="exportWorkspaceBackup">
                {{ $t('migration.exportBtn') }}
              </a-button>
              <a-button :loading="importingBackup" @click="triggerImportPicker">
                {{ $t('migration.importBtn') }}
              </a-button>
              <a-button
                class="nc-open-data-folder-btn inline-flex items-center gap-1.5"
                :loading="openingDataFolder"
                @click="handleOpenDataFolder"
              >
                <FolderOpen class="w-4 h-4" />
                <span>{{ $t('migration.openDataFolderBtn') }}</span>
              </a-button>
              <input
                ref="backupFileInput"
                type="file"
                accept=".json,application/json"
                class="hidden"
                @change="onBackupFileSelected"
              />
            </div>

            <!-- Canonical Data Folder path + Offboarding helper note -->
            <div
              class="mt-3 p-3 rounded-[6px] border space-y-1 text-[12px]"
              :style="{
                backgroundColor: 'var(--nc-bg-subtler)',
                borderColor: 'var(--nc-border-subtle)',
                color: 'var(--nc-text-secondary)',
              }"
            >
              <div class="font-mono text-[11.5px] font-medium" :style="{ color: 'var(--nc-text-primary)' }">
                {{ dataDirPath || 'D:\\Projects\\ERP\\data' }}
              </div>
              <p class="m-0 leading-relaxed">
                {{ $t('migration.dataFolderHint') }}
              </p>
            </div>
          </div>
        </div>

        <a-modal
          v-model:open="importConfirmOpen"
          :title="$t('migration.confirmTitle')"
          :ok-text="$t('migration.confirmBtn')"
          :cancel-text="$t('common.cancel')"
          :confirm-loading="importingBackup"
          @ok="confirmImportBackup"
        >
          <p class="text-xs m-0 leading-relaxed">
            {{ $t('migration.confirmDesc', { file: pendingImportFile?.name || '' }) }}
          </p>
        </a-modal>
      </a-tab-pane>

      <!-- System & Storage Settings (Zero-Docker / Multi-Machine) -->
      <a-tab-pane key="system" :tab="$t('systemSettings.tabTitle')">
        <SettingsSystemStorageSettings />
      </a-tab-pane>

      <!-- Workspace Audit Logs -->
      <a-tab-pane key="audits" :tab="$t('phase4.audit.title')">
        <div class="space-y-3">
          <div class="flex flex-wrap items-center gap-2">
            <a-select
              v-model:value="auditCategory"
              size="small"
              style="width: 150px"
              allow-clear
              :placeholder="$t('phase4.audit.allCategories')"
              @change="loadAudits"
            >
              <a-select-option v-for="c in categories" :key="c" :value="c">{{ c }}</a-select-option>
            </a-select>
            <a-input
              v-model:value="auditSearch"
              size="small"
              style="width: 240px"
              :placeholder="$t('phase4.audit.searchPlaceholder')"
              allow-clear
              @press-enter="loadAudits"
            />
            <a-button size="small" :loading="loadingAudits" @click="loadAudits">
              {{ $t('common.refresh') }}
            </a-button>
          </div>

          <div
            class="rounded-[6px] border overflow-x-auto"
            :style="{
              backgroundColor: 'var(--nc-bg-elevated)',
              borderColor: 'var(--nc-border-subtle)',
              boxShadow: 'var(--elevation-low)',
            }"
          >
            <table class="w-full text-left border-collapse text-xs">
              <thead>
                <tr :style="{ backgroundColor: 'var(--nc-grid-header-bg)' }">
                  <th class="px-3 py-2 border-b" :style="{ borderColor: 'var(--nc-grid-line)' }">{{ $t('phase4.audit.colTime') }}</th>
                  <th class="px-3 py-2 border-b" :style="{ borderColor: 'var(--nc-grid-line)' }">{{ $t('phase4.audit.colCategory') }}</th>
                  <th class="px-3 py-2 border-b" :style="{ borderColor: 'var(--nc-grid-line)' }">{{ $t('phase4.audit.colAction') }}</th>
                  <th class="px-3 py-2 border-b" :style="{ borderColor: 'var(--nc-grid-line)' }">{{ $t('phase4.audit.colActor') }}</th>
                  <th class="px-3 py-2 border-b" :style="{ borderColor: 'var(--nc-grid-line)' }">{{ $t('phase4.audit.colResource') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="row in auditLogs"
                  :key="row.id"
                  class="border-b"
                  :style="{ borderColor: 'var(--nc-grid-line)' }"
                >
                  <td class="px-3 py-2 whitespace-nowrap opacity-70">
                    {{ new Date(row.created_at).toLocaleString() }}
                  </td>
                  <td class="px-3 py-2"><a-tag class="!m-0">{{ row.category }}</a-tag></td>
                  <td class="px-3 py-2 font-mono">{{ row.action }}</td>
                  <td class="px-3 py-2">{{ row.actor_email || row.actor_id || 'system' }}</td>
                  <td class="px-3 py-2 font-mono opacity-75">
                    {{ row.resource_type }} {{ row.resource_id }}
                  </td>
                </tr>
                <tr v-if="auditLogs.length === 0">
                  <td colspan="5" class="px-4 py-8 text-center opacity-60">{{ $t('common.empty') }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </a-tab-pane>
    </a-tabs>
  </div>
</template>

<script setup lang="ts">
import { FolderOpen } from 'lucide-vue-next';
import type { AuditLogDto } from '@nc/shared';
import { message } from 'ant-design-vue';

definePageMeta({ layout: 'workspace-home' });

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();
const workspaceStore = useWorkspaceStore();
const api = useApi();
const { t } = useI18n();

const wid = computed(() => route.params.wid as string);
const activeTab = ref('general');
const title = ref('');
const saving = ref(false);

const exportingBackup = ref(false);
const importingBackup = ref(false);
const openingDataFolder = ref(false);
const dataDirPath = ref('');
const importConfirmOpen = ref(false);
const pendingImportFile = ref<File | null>(null);
const backupFileInput = ref<HTMLInputElement | null>(null);

const auditLogs = ref<AuditLogDto[]>([]);
const auditCategory = ref<string | undefined>(undefined);
const auditSearch = ref('');
const loadingAudits = ref(false);

const categories = [
  'auth',
  'acl',
  'rls',
  'team',
  'schema',
  'record',
  'share',
  'token',
  'snapshot',
  'trash',
  'datasource',
  'admin',
];

async function loadAudits() {
  loadingAudits.value = true;
  try {
    const qs = new URLSearchParams({ limit: '100' });
    if (auditCategory.value) qs.set('category', auditCategory.value);
    if (auditSearch.value.trim()) qs.set('search', auditSearch.value.trim());
    const res = await api.request<{ list: AuditLogDto[] }>(
      `/api/v1/workspaces/${wid.value}/audit-logs?${qs.toString()}`,
    );
    auditLogs.value = res.list || [];
  } finally {
    loadingAudits.value = false;
  }
}

onMounted(async () => {
  const user = authStore.initialized ? authStore.user : await authStore.fetchMe();
  if (!user) return router.replace('/signin');
  await Promise.all([
    workspaceStore.fetchWorkspaces(),
    workspaceStore.loadWorkspace(wid.value),
    loadAudits(),
  ]);
  title.value = workspaceStore.currentWorkspace?.title || '';
});

async function saveTitle() {
  if (!title.value.trim()) return;
  saving.value = true;
  try {
    const updated = await api.request<any>(`/api/v1/workspaces/${wid.value}`, {
      method: 'PATCH',
      body: { title: title.value.trim() },
    });
    if (workspaceStore.currentWorkspace) {
      workspaceStore.currentWorkspace.title = updated.title;
    }
    message.success('Workspace updated');
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Failed to update');
  } finally {
    saving.value = false;
  }
}

async function exportWorkspaceBackup() {
  exportingBackup.value = true;
  try {
    const headers: Record<string, string> = {};
    if (authStore.token) {
      headers.Authorization = `Bearer ${authStore.token}`;
    }
    const resp = await fetch(`${api.apiBase}/api/v1/workspaces/${wid.value}/export-backup`, {
      method: 'GET',
      headers,
    });
    if (!resp.ok) {
      throw new Error(`Export failed (HTTP ${resp.status})`);
    }
    const disposition = resp.headers.get('content-disposition') || '';
    const match = disposition.match(/filename="([^"]+)"/i);
    const filename = match?.[1] || `roytable-backup-${wid.value}.json`;
    const blob = await resp.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    message.success(t('migration.exportSuccess'));
  } catch (err: any) {
    message.error(err?.message || 'Export failed');
  } finally {
    exportingBackup.value = false;
  }
}

function triggerImportPicker() {
  if (backupFileInput.value) {
    backupFileInput.value.value = '';
    backupFileInput.value.click();
  }
}

function onBackupFileSelected(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  pendingImportFile.value = file;
  importConfirmOpen.value = true;
}

async function confirmImportBackup() {
  if (!pendingImportFile.value) return;
  importingBackup.value = true;
  try {
    const formData = new FormData();
    formData.append('file', pendingImportFile.value);
    const headers: Record<string, string> = {};
    if (authStore.token) {
      headers.Authorization = `Bearer ${authStore.token}`;
    }
    const resp = await fetch(`${api.apiBase}/api/v1/workspaces/${wid.value}/import-backup`, {
      method: 'POST',
      headers,
      body: formData,
    });
    if (!resp.ok) {
      const errBody = await resp.json().catch(() => ({}));
      throw new Error(errBody?.message || `Import failed (HTTP ${resp.status})`);
    }
    const result = await resp.json();
    importConfirmOpen.value = false;
    pendingImportFile.value = null;
    await workspaceStore.loadWorkspace(wid.value);
    message.success(
      t('migration.importSuccess', {
        bases: result.basesImported ?? 0,
        tables: result.tablesImported ?? 0,
        records: result.recordsImported ?? 0,
      }),
    );
  } catch (err: any) {
    message.error(err?.message || 'Import failed');
  } finally {
    importingBackup.value = false;
  }
}

async function loadDataDirInfo() {
  try {
    const cfg = await api.request<any>('/api/v1/system/config');
    if (cfg?.dataDir) dataDirPath.value = cfg.dataDir;
  } catch {
    // non-fatal
  }
}

async function handleOpenDataFolder() {
  openingDataFolder.value = true;
  try {
    const res = await api.request<{ ok: boolean; opened: boolean; path: string }>(
      '/api/v1/system/open-data-folder',
      { method: 'POST' },
    );
    if (res?.path) dataDirPath.value = res.path;
    if (res?.opened) {
      message.success(t('migration.dataFolderOpened'));
    } else if (res?.path) {
      await navigator.clipboard?.writeText(res.path).catch(() => undefined);
      message.info(t('migration.dataFolderCopied', { path: res.path }));
    }
  } catch (err: any) {
    message.error(err?.data?.message || t('migration.dataFolderFailed'));
  } finally {
    openingDataFolder.value = false;
  }
}

onMounted(() => {
  void loadDataDirInfo();
});
</script>
