<template>
  <div class="space-y-4 max-w-3xl">
    <!-- Top Runtime Health Strip -->
    <div
      class="p-4 rounded-[8px] border flex flex-wrap items-center justify-between gap-3"
      :style="{
        backgroundColor: 'var(--nc-bg-elevated)',
        borderColor: 'var(--nc-border-subtle)',
        boxShadow: 'var(--elevation-low)',
      }"
    >
      <div class="flex items-center gap-2.5 flex-wrap">
        <span
          class="inline-flex items-center gap-1.5 h-[24px] px-2.5 rounded-full text-[12px] font-semibold"
          :style="
            config?.database?.connected
              ? { backgroundColor: 'rgba(34,197,94,0.14)', color: '#15803d' }
              : { backgroundColor: 'rgba(239,68,68,0.14)', color: '#dc2626' }
          "
        >
          <span
            class="w-2 h-2 rounded-full"
            :style="{ backgroundColor: config?.database?.connected ? '#22c55e' : '#ef4444' }"
          />
          {{
            config?.database?.connected
              ? $t('systemSettings.dbConnectedDockerFree')
              : $t('systemSettings.dbDisconnected')
          }}
        </span>
        <span
          v-if="config?.database?.version"
          class="text-[12px] font-mono opacity-70"
        >
          {{ config.database.version }} · {{ config.database.latencyMs }}ms
        </span>
        <span
          class="inline-flex items-center h-[22px] px-2 rounded-full text-[11px] font-medium"
          :style="{ backgroundColor: 'var(--nc-bg-subtle)', color: 'var(--nc-text-secondary)' }"
        >
          {{
            config?.storage?.activeRuntimeDriver === 's3'
              ? $t('systemSettings.runtimeStorageS3')
              : $t('systemSettings.runtimeStorageLocal')
          }}
        </span>
        <span
          class="inline-flex items-center h-[22px] px-2 rounded-full text-[11px] font-medium"
          :style="{ backgroundColor: 'var(--nc-bg-subtle)', color: 'var(--nc-text-secondary)' }"
        >
          {{
            config?.redis?.connected
              ? $t('systemSettings.runtimeRedisActive')
              : $t('systemSettings.runtimeInMemory')
          }}
        </span>
      </div>
      <a-button size="small" :loading="loading" @click="loadConfig">
        {{ $t('common.refresh') }}
      </a-button>
    </div>

    <!-- 1. Operating Mode -->
    <div
      class="p-5 rounded-[8px] border space-y-3"
      :style="{
        backgroundColor: 'var(--nc-bg-elevated)',
        borderColor: 'var(--nc-border-subtle)',
        boxShadow: 'var(--elevation-low)',
      }"
    >
      <div>
        <div class="text-[14.5px] font-semibold">{{ $t('systemSettings.operatingModeTitle') }}</div>
        <p class="text-[12.5px] m-0 mt-0.5" :style="{ color: 'var(--nc-text-secondary)' }">
          {{ $t('systemSettings.operatingModeDesc') }}
        </p>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
        <button
          type="button"
          class="nc-sys-mode-local text-left p-3.5 rounded-[8px] border cursor-pointer transition-all"
          :style="
            form.operatingMode === 'local'
              ? {
                  borderColor: 'var(--at-blue)',
                  backgroundColor: 'rgba(22, 110, 225, 0.06)',
                  boxShadow: '0 0 0 1px var(--at-blue)',
                }
              : {
                  borderColor: 'var(--nc-border-subtle)',
                  backgroundColor: 'transparent',
                }
          "
          @click="selectOperatingMode('local')"
        >
          <div class="flex items-center justify-between gap-2 mb-1">
            <span class="text-[13.5px] font-semibold" :style="{ color: 'var(--nc-text-primary)' }">
              {{ $t('systemSettings.modeLocalTitle') }}
            </span>
            <span
              v-if="form.operatingMode === 'local'"
              class="text-[11px] font-semibold px-2 py-0.5 rounded-full"
              :style="{ backgroundColor: 'var(--at-blue)', color: '#fff' }"
            >
              {{ $t('systemSettings.selectedBadge') }}
            </span>
          </div>
          <p class="text-[12px] m-0 leading-relaxed" :style="{ color: 'var(--nc-text-secondary)' }">
            {{ $t('systemSettings.modeLocalDesc') }}
          </p>
        </button>

        <button
          type="button"
          class="nc-sys-mode-team text-left p-3.5 rounded-[8px] border cursor-pointer transition-all"
          :style="
            form.operatingMode === 'team'
              ? {
                  borderColor: 'var(--at-blue)',
                  backgroundColor: 'rgba(22, 110, 225, 0.06)',
                  boxShadow: '0 0 0 1px var(--at-blue)',
                }
              : {
                  borderColor: 'var(--nc-border-subtle)',
                  backgroundColor: 'transparent',
                }
          "
          @click="selectOperatingMode('team')"
        >
          <div class="flex items-center justify-between gap-2 mb-1">
            <span class="text-[13.5px] font-semibold" :style="{ color: 'var(--nc-text-primary)' }">
              {{ $t('systemSettings.modeTeamTitle') }}
            </span>
            <span
              v-if="form.operatingMode === 'team'"
              class="text-[11px] font-semibold px-2 py-0.5 rounded-full"
              :style="{ backgroundColor: 'var(--at-blue)', color: '#fff' }"
            >
              {{ $t('systemSettings.selectedBadge') }}
            </span>
          </div>
          <p class="text-[12px] m-0 leading-relaxed" :style="{ color: 'var(--nc-text-secondary)' }">
            {{ $t('systemSettings.modeTeamDesc') }}
          </p>
        </button>
      </div>
    </div>

    <!-- 2. Database Connection -->
    <div
      class="p-5 rounded-[8px] border space-y-3"
      :style="{
        backgroundColor: 'var(--nc-bg-elevated)',
        borderColor: 'var(--nc-border-subtle)',
        boxShadow: 'var(--elevation-low)',
      }"
    >
      <div class="flex items-center justify-between gap-2 flex-wrap">
        <div>
          <div class="text-[14.5px] font-semibold">{{ $t('systemSettings.databaseTitle') }}</div>
          <p class="text-[12.5px] m-0 mt-0.5" :style="{ color: 'var(--nc-text-secondary)' }">
            {{ $t('systemSettings.databaseDesc') }}
          </p>
        </div>
        <a-button class="nc-sys-test-db-btn" size="small" :loading="testingDb" @click="runTestDb">
          {{ $t('systemSettings.testDbBtn') }}
        </a-button>
      </div>

      <div
        v-if="config?.database?.maskedUrl"
        class="px-3 py-2 rounded-[6px] text-[12px] font-mono flex items-center justify-between gap-2"
        :style="{ backgroundColor: 'var(--nc-bg-subtle)', color: 'var(--nc-text-secondary)' }"
      >
        <span class="truncate">{{ $t('systemSettings.currentDbLabel') }}: {{ config.database.maskedUrl }}</span>
      </div>

      <div>
        <label class="block text-[12px] font-medium mb-1">
          {{ $t('systemSettings.databaseUrlLabel') }}
        </label>
        <a-input
          v-model:value="form.databaseUrl"
          :placeholder="$t('systemSettings.databaseUrlPlaceholder')"
          allow-clear
        />
      </div>

      <div
        v-if="dbTestResult"
        class="px-3 py-2 rounded-[6px] text-[12px] border"
        :style="
          dbTestResult.ok
            ? { backgroundColor: 'rgba(34,197,94,0.08)', borderColor: 'rgba(34,197,94,0.35)', color: '#15803d' }
            : { backgroundColor: 'rgba(239,68,68,0.08)', borderColor: 'rgba(239,68,68,0.35)', color: '#dc2626' }
        "
      >
        <template v-if="dbTestResult.ok">
          ✓ {{ $t('systemSettings.dbTestOk') }} ({{ dbTestResult.version }} · {{ dbTestResult.latencyMs }}ms)
        </template>
        <template v-else>
          ✕ {{ dbTestResult.error }}
        </template>
      </div>
    </div>

    <!-- 3. File Storage (Local Disk vs S3 / Cloudflare R2) -->
    <div
      class="p-5 rounded-[8px] border space-y-3"
      :style="{
        backgroundColor: 'var(--nc-bg-elevated)',
        borderColor: 'var(--nc-border-subtle)',
        boxShadow: 'var(--elevation-low)',
      }"
    >
      <div class="flex items-center justify-between gap-2 flex-wrap">
        <div>
          <div class="text-[14.5px] font-semibold">{{ $t('systemSettings.storageTitle') }}</div>
          <p class="text-[12.5px] m-0 mt-0.5" :style="{ color: 'var(--nc-text-secondary)' }">
            {{ $t('systemSettings.storageDesc') }}
          </p>
        </div>
        <a-button class="nc-sys-test-storage-btn" size="small" :loading="testingStorage" @click="runTestStorage">
          {{ $t('systemSettings.testStorageBtn') }}
        </a-button>
      </div>

      <a-segmented
        v-model:value="form.storageDriver"
        :options="[
          { label: $t('systemSettings.storageLocalOption'), value: 'local' },
          { label: $t('systemSettings.storageS3Option'), value: 's3' },
        ]"
      />

      <!-- Local Disk Config -->
      <div v-if="form.storageDriver === 'local'" class="space-y-2 pt-1">
        <label class="block text-[12px] font-medium">
          {{ $t('systemSettings.localDirLabel') }}
        </label>
        <a-input
          v-model:value="form.localStorageDir"
          :placeholder="config?.storage?.localDir || 'D:\\Projects\\ERP\\data\\uploads'"
        />
      </div>

      <!-- S3 / Cloudflare R2 Config -->
      <div v-else class="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
        <div>
          <label class="block text-[12px] font-medium mb-1">{{ $t('systemSettings.s3EndpointLabel') }}</label>
          <a-input v-model:value="form.s3Endpoint" placeholder="s3.amazonaws.com / <account>.r2.cloudflarestorage.com" />
        </div>
        <div class="grid grid-cols-2 gap-2">
          <div>
            <label class="block text-[12px] font-medium mb-1">{{ $t('systemSettings.s3PortLabel') }}</label>
            <a-input-number v-model:value="form.s3Port" :min="1" :max="65535" style="width: 100%" />
          </div>
          <div class="flex flex-col justify-end pb-1">
            <label class="inline-flex items-center gap-2 text-[12px] font-medium cursor-pointer">
              <a-switch v-model:checked="form.s3UseSsl" size="small" />
              <span>{{ $t('systemSettings.s3SslLabel') }}</span>
            </label>
          </div>
        </div>
        <div>
          <label class="block text-[12px] font-medium mb-1">{{ $t('systemSettings.s3BucketLabel') }}</label>
          <a-input v-model:value="form.s3Bucket" placeholder="roytable-attachments" />
        </div>
        <div>
          <label class="block text-[12px] font-medium mb-1">{{ $t('systemSettings.s3AccessKeyLabel') }}</label>
          <a-input
            v-model:value="form.s3AccessKey"
            :placeholder="config?.storage?.accessKeyMasked || 'Access Key ID'"
          />
        </div>
        <div class="md:col-span-2">
          <label class="block text-[12px] font-medium mb-1">{{ $t('systemSettings.s3SecretKeyLabel') }}</label>
          <a-input-password
            v-model:value="form.s3SecretKey"
            :placeholder="config?.storage?.hasSecretKey ? $t('systemSettings.secretConfiguredPlaceholder') : 'Secret Access Key'"
          />
        </div>
      </div>

      <div
        v-if="storageTestResult"
        class="px-3 py-2 rounded-[6px] text-[12px] border"
        :style="
          storageTestResult.ok
            ? { backgroundColor: 'rgba(34,197,94,0.08)', borderColor: 'rgba(34,197,94,0.35)', color: '#15803d' }
            : { backgroundColor: 'rgba(239,68,68,0.08)', borderColor: 'rgba(239,68,68,0.35)', color: '#dc2626' }
        "
      >
        <template v-if="storageTestResult.ok">
          ✓ {{ $t('systemSettings.storageTestOk') }}
          <span v-if="storageTestResult.path"> ({{ storageTestResult.path }})</span>
          <span v-else-if="storageTestResult.bucket"> ({{ storageTestResult.bucket }})</span>
        </template>
        <template v-else>
          ✕ {{ storageTestResult.error }}
        </template>
      </div>
    </div>

    <!-- 4. Storage Usage & 1-Click Safe Cleanup / VACUUM -->
    <div
      class="nc-storage-maintenance-card p-5 rounded-[8px] border space-y-4"
      :style="{
        backgroundColor: 'var(--nc-bg-elevated)',
        borderColor: 'var(--nc-border-subtle)',
        boxShadow: 'var(--elevation-low)',
      }"
    >
      <div class="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <div class="text-[14.5px] font-semibold flex items-center gap-2">
            <span>{{ $t('storageMaintenance.title') }}</span>
            <span
              v-if="storageStats"
              class="text-[11.5px] font-medium px-2 py-0.5 rounded-full tabular-nums"
              :style="{ backgroundColor: 'var(--nc-bg-subtle)', color: 'var(--nc-text-secondary)' }"
            >
              {{ $t('storageMaintenance.totalFootprint') }}: {{ formatBytes(storageStats.totalBytes) }}
            </span>
          </div>
          <p class="text-[12.5px] m-0 mt-0.5" :style="{ color: 'var(--nc-text-secondary)' }">
            {{ $t('storageMaintenance.desc') }}
          </p>
        </div>
        <button
          type="button"
          class="nc-storage-refresh-btn h-7 px-2.5 rounded-[6px] border bg-transparent hover:bg-[var(--nc-hover-bg)] text-[12px] font-medium cursor-pointer inline-flex items-center gap-1.5"
          :style="{ borderColor: 'var(--nc-border-subtle)', color: 'var(--nc-text-primary)' }"
          :disabled="loadingStats"
          @click="loadStorageStats"
        >
          <RefreshCw class="w-3.5 h-3.5" :class="loadingStats ? 'animate-spin' : ''" />
          <span>{{ $t('common.refresh') }}</span>
        </button>
      </div>

      <!-- 4 Concise Metric Tiles -->
      <div class="grid grid-cols-2 md:grid-cols-4 gap-3">
        <!-- Tile 1: Database -->
        <div
          class="nc-storage-tile-db p-3 rounded-[8px] border space-y-1"
          :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-subtler)' }"
        >
          <div class="text-[11.5px] font-medium flex items-center gap-1.5" :style="{ color: 'var(--nc-text-muted)' }">
            <Database class="w-3.5 h-3.5 text-[#166EE1]" />
            <span>{{ $t('storageMaintenance.tileDatabase') }}</span>
          </div>
          <div class="text-[16px] font-bold tabular-nums" :style="{ color: 'var(--nc-text-primary)' }">
            {{ storageStats ? formatBytes(storageStats.database?.bytes) : '—' }}
          </div>
          <div class="text-[11px] opacity-65 tabular-nums truncate">
            PG: {{ storageStats ? formatBytes(storageStats.database?.dbBytes) : '—' }}
          </div>
        </div>

        <!-- Tile 2: Uploads + Orphan Badge -->
        <div
          class="nc-storage-tile-uploads p-3 rounded-[8px] border space-y-1"
          :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-subtler)' }"
        >
          <div class="text-[11.5px] font-medium flex items-center justify-between gap-1" :style="{ color: 'var(--nc-text-muted)' }">
            <span class="inline-flex items-center gap-1.5 truncate">
              <Paperclip class="w-3.5 h-3.5 text-[#0ea5e9]" />
              <span>{{ $t('storageMaintenance.tileUploads') }}</span>
            </span>
            <span
              v-if="storageStats && storageStats.uploads?.orphanCount > 0"
              class="nc-orphan-badge px-1.5 py-0.5 rounded-full text-[10px] font-semibold shrink-0"
              style="background-color: rgba(245, 158, 11, 0.16); color: #b45309"
            >
              {{ $t('storageMaintenance.orphanBadge', { count: storageStats.uploads.orphanCount }) }}
            </span>
          </div>
          <div class="text-[16px] font-bold tabular-nums" :style="{ color: 'var(--nc-text-primary)' }">
            {{ storageStats ? formatBytes(storageStats.uploads?.bytes) : '—' }}
          </div>
          <div class="text-[11px] opacity-65 tabular-nums truncate">
            {{ $t('storageMaintenance.filesCount', { count: storageStats?.uploads?.fileCount ?? 0 }) }}
          </div>
        </div>

        <!-- Tile 3: Logs -->
        <div
          class="nc-storage-tile-logs p-3 rounded-[8px] border space-y-1"
          :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-subtler)' }"
        >
          <div class="text-[11.5px] font-medium flex items-center gap-1.5" :style="{ color: 'var(--nc-text-muted)' }">
            <FileText class="w-3.5 h-3.5 text-[#8b5cf6]" />
            <span>{{ $t('storageMaintenance.tileLogs') }}</span>
          </div>
          <div class="text-[16px] font-bold tabular-nums" :style="{ color: 'var(--nc-text-primary)' }">
            {{ storageStats ? formatBytes(storageStats.logs?.bytes) : '—' }}
          </div>
          <div class="text-[11px] opacity-65 tabular-nums truncate">
            {{ $t('storageMaintenance.filesCount', { count: storageStats?.logs?.fileCount ?? 0 }) }}
          </div>
        </div>

        <!-- Tile 4: Backups -->
        <div
          class="nc-storage-tile-backups p-3 rounded-[8px] border space-y-1"
          :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-subtler)' }"
        >
          <div class="text-[11.5px] font-medium flex items-center gap-1.5" :style="{ color: 'var(--nc-text-muted)' }">
            <Archive class="w-3.5 h-3.5 text-[#10b981]" />
            <span>{{ $t('storageMaintenance.tileBackups') }}</span>
          </div>
          <div class="text-[16px] font-bold tabular-nums" :style="{ color: 'var(--nc-text-primary)' }">
            {{ storageStats ? formatBytes(storageStats.backups?.bytes) : '—' }}
          </div>
          <div class="text-[11px] opacity-65 tabular-nums truncate">
            {{ $t('storageMaintenance.filesCount', { count: storageStats?.backups?.fileCount ?? 0 }) }}
          </div>
        </div>
      </div>

      <!-- 3 Pre-Checked Safe Cleanup Options -->
      <div class="space-y-2 pt-1">
        <label class="flex items-center gap-2.5 text-[13px] cursor-pointer select-none">
          <a-checkbox v-model:checked="cleanupOpts.cleanLogs" />
          <span>{{ $t('storageMaintenance.optCleanLogs') }}</span>
        </label>
        <label class="flex items-center gap-2.5 text-[13px] cursor-pointer select-none">
          <a-checkbox v-model:checked="cleanupOpts.cleanOrphanUploads" />
          <span>
            {{ $t('storageMaintenance.optCleanOrphans') }}
            <span
              v-if="storageStats && storageStats.uploads?.orphanCount > 0"
              class="text-[11.5px] font-medium text-[#b45309] ml-1"
            >
              ({{ storageStats.uploads.orphanCount }} · {{ formatBytes(storageStats.uploads.orphanBytes) }})
            </span>
          </span>
        </label>
        <label class="flex items-center gap-2.5 text-[13px] cursor-pointer select-none">
          <a-checkbox v-model:checked="cleanupOpts.cleanOldDbHistory" />
          <span>
            {{ $t('storageMaintenance.optCleanHistory') }}
            <span
              v-if="storageStats && storageStats.staleDbRows > 0"
              class="text-[11.5px] opacity-65 ml-1"
            >
              ({{ $t('storageMaintenance.staleRowsHint', { count: storageStats.staleDbRows }) }})
            </span>
          </span>
        </label>
      </div>

      <!-- Action Row -->
      <div class="flex items-center justify-between gap-3 flex-wrap pt-2 border-t" :style="{ borderColor: 'var(--nc-border-subtle)' }">
        <span class="text-[11.5px]" :style="{ color: 'var(--nc-text-muted)' }">
          {{ $t('storageMaintenance.safeNote') }}
        </span>
        <a-button
          class="nc-run-cleanup-btn"
          type="primary"
          :loading="runningCleanup"
          :disabled="!cleanupOpts.cleanLogs && !cleanupOpts.cleanOrphanUploads && !cleanupOpts.cleanOldDbHistory"
          @click="runCleanup"
        >
          {{ runningCleanup ? $t('storageMaintenance.runningCleanup') : $t('storageMaintenance.runCleanupBtn') }}
        </a-button>
      </div>

      <!-- Green Completion Summary Banner -->
      <div
        v-if="cleanupResult"
        class="nc-cleanup-summary-banner px-3.5 py-2.5 rounded-[6px] border text-[12.5px] font-medium flex items-center gap-2"
        style="background-color: rgba(34, 197, 94, 0.1); border-color: rgba(34, 197, 94, 0.35); color: #15803d"
      >
        <span>✓</span>
        <span>
          {{
            $t('storageMaintenance.summarySuccess', {
              freed: formatBytes(cleanupResult.freedBytes),
              logs: cleanupResult.deletedLogsCount,
              orphans: cleanupResult.deletedOrphanUploadsCount,
              rows: cleanupResult.purgedDbRows,
              vacuum: cleanupResult.vacuumed
                ? $t('storageMaintenance.vacuumDone')
                : $t('storageMaintenance.vacuumSkipped'),
            })
          }}
        </span>
      </div>
    </div>

    <!-- 5. Save & Restart Notice -->
    <div
      class="p-4 rounded-[8px] border flex flex-wrap items-center justify-between gap-3"
      :style="{
        backgroundColor: 'var(--nc-bg-elevated)',
        borderColor: 'var(--nc-border-subtle)',
        boxShadow: 'var(--elevation-low)',
      }"
    >
      <div class="text-[12px]" :style="{ color: 'var(--nc-text-secondary)' }">
        <span v-if="restartRequired" class="font-semibold text-[#d97706]">
          {{ $t('systemSettings.restartRequiredNotice') }}
        </span>
        <span v-else>
          {{ $t('systemSettings.saveBackupHint') }}
        </span>
      </div>
      <a-button type="primary" :loading="saving" @click="requestSave">
        {{ $t('systemSettings.saveConfigBtn') }}
      </a-button>
    </div>

    <a-modal
      v-model:open="confirmSaveOpen"
      :title="$t('systemSettings.confirmSaveTitle')"
      :ok-text="$t('systemSettings.saveConfigBtn')"
      :cancel-text="$t('common.cancel')"
      :confirm-loading="saving"
      @ok="confirmSave"
    >
      <p class="text-[13px] m-0 leading-relaxed">
        {{ $t('systemSettings.confirmSaveDesc') }}
      </p>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { Archive, Database, FileText, Paperclip, RefreshCw } from 'lucide-vue-next';
import { message } from 'ant-design-vue';

const api = useApi();
const { t } = useI18n();

const loading = ref(false);
const saving = ref(false);
const testingDb = ref(false);
const testingStorage = ref(false);
const confirmSaveOpen = ref(false);
const restartRequired = ref(false);

const config = ref<any>(null);
const dbTestResult = ref<any>(null);
const storageTestResult = ref<any>(null);

const loadingStats = ref(false);
const runningCleanup = ref(false);
const storageStats = ref<any>(null);
const cleanupResult = ref<any>(null);
const cleanupOpts = reactive({
  cleanLogs: true,
  cleanOrphanUploads: true,
  cleanOldDbHistory: true,
});

function formatBytes(bytes?: number | null): string {
  const n = Number(bytes || 0);
  if (!Number.isFinite(n) || n <= 0) return '0 B';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

async function loadStorageStats() {
  loadingStats.value = true;
  try {
    storageStats.value = await api.request<any>('/api/v1/system/storage-stats');
  } catch (err: any) {
    message.error(err?.data?.message || t('storageMaintenance.loadStatsFailed'));
  } finally {
    loadingStats.value = false;
  }
}

async function runCleanup() {
  runningCleanup.value = true;
  cleanupResult.value = null;
  try {
    const res = await api.request<any>('/api/v1/system/cleanup', {
      method: 'POST',
      body: {
        cleanLogs: cleanupOpts.cleanLogs,
        cleanOrphanUploads: cleanupOpts.cleanOrphanUploads,
        cleanOldDbHistory: cleanupOpts.cleanOldDbHistory,
      },
    });
    cleanupResult.value = res;
    if (res?.updatedStats) {
      storageStats.value = res.updatedStats;
    } else {
      await loadStorageStats();
    }
  } catch (err: any) {
    message.error(err?.data?.message || t('storageMaintenance.cleanupFailed'));
  } finally {
    runningCleanup.value = false;
  }
}

const form = reactive({
  operatingMode: 'local' as 'local' | 'team',
  databaseUrl: '',
  storageDriver: 'local' as 'local' | 's3',
  localStorageDir: '',
  s3Endpoint: 'localhost',
  s3Port: 9000,
  s3UseSsl: false,
  s3Bucket: 'roytable-attachments',
  s3AccessKey: '',
  s3SecretKey: '',
});

function selectOperatingMode(mode: 'local' | 'team') {
  form.operatingMode = mode;
  if (mode === 'team' && form.storageDriver === 'local') {
    form.storageDriver = 's3';
  }
}

async function loadConfig() {
  loading.value = true;
  try {
    const res = await api.request<any>('/api/v1/system/config');
    config.value = res;
    form.operatingMode = res.operatingMode === 'team' ? 'team' : 'local';
    form.storageDriver = res.storage?.driver === 's3' ? 's3' : 'local';
    form.localStorageDir = res.storage?.localDir || '';
    form.s3Endpoint = res.storage?.endpoint || 'localhost';
    form.s3Port = Number(res.storage?.port || 9000);
    form.s3UseSsl = Boolean(res.storage?.useSsl);
    form.s3Bucket = res.storage?.bucket || 'roytable-attachments';
  } catch (err: any) {
    message.error(err?.data?.message || t('systemSettings.loadFailed'));
  } finally {
    loading.value = false;
  }
}

async function runTestDb() {
  testingDb.value = true;
  dbTestResult.value = null;
  try {
    dbTestResult.value = await api.request('/api/v1/system/test-db', {
      method: 'POST',
      body: form.databaseUrl.trim() ? { databaseUrl: form.databaseUrl.trim() } : {},
    });
  } catch (err: any) {
    dbTestResult.value = { ok: false, error: err?.data?.message || err?.message || 'Error' };
  } finally {
    testingDb.value = false;
  }
}

async function runTestStorage() {
  testingStorage.value = true;
  storageTestResult.value = null;
  try {
    storageTestResult.value = await api.request('/api/v1/system/test-storage', {
      method: 'POST',
      body:
        form.storageDriver === 'local'
          ? { driver: 'local', localDir: form.localStorageDir }
          : {
              driver: 's3',
              endpoint: form.s3Endpoint,
              port: form.s3Port,
              useSsl: form.s3UseSsl,
              bucket: form.s3Bucket || 'roytable-attachments',
              accessKey: form.s3AccessKey || undefined,
              secretKey: form.s3SecretKey || undefined,
            },
    });
  } catch (err: any) {
    storageTestResult.value = { ok: false, error: err?.data?.message || err?.message || 'Error' };
  } finally {
    testingStorage.value = false;
  }
}

function requestSave() {
  const modeChanged = config.value && form.operatingMode !== config.value.operatingMode;
  const dbChanged = Boolean(form.databaseUrl.trim());
  if (modeChanged || dbChanged) {
    confirmSaveOpen.value = true;
    return;
  }
  void confirmSave();
}

async function confirmSave() {
  saving.value = true;
  try {
    await api.request('/api/v1/system/config', {
      method: 'PUT',
      body: {
        operatingMode: form.operatingMode,
        ...(form.databaseUrl.trim() ? { databaseUrl: form.databaseUrl.trim() } : {}),
        storageDriver: form.storageDriver,
        localStorageDir: form.localStorageDir,
        s3Endpoint: form.s3Endpoint,
        s3Port: form.s3Port,
        s3UseSsl: form.s3UseSsl,
        s3Bucket: form.s3Bucket || 'roytable-attachments',
        ...(form.s3AccessKey.trim() ? { s3AccessKey: form.s3AccessKey.trim() } : {}),
        ...(form.s3SecretKey.trim() ? { s3SecretKey: form.s3SecretKey.trim() } : {}),
      },
    });
    confirmSaveOpen.value = false;
    restartRequired.value = true;
    message.success(t('systemSettings.savedSuccess'));
    await loadConfig();
  } catch (err: any) {
    message.error(err?.data?.message || t('systemSettings.saveFailed'));
  } finally {
    saving.value = false;
  }
}

onMounted(() => {
  void loadConfig();
  void loadStorageStats();
});
</script>
