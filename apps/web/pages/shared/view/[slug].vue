<template>
  <div
    class="min-h-screen flex flex-col"
    :style="{
      backgroundColor: 'var(--nc-bg-canvas)',
      color: 'var(--nc-text-primary)',
    }"
  >
    <!-- Public Header (hidden when ?embed=1) -->
    <header
      v-if="!isEmbed"
      class="h-[52px] px-5 border-b flex items-center justify-between shrink-0"
      :style="{
        backgroundColor: 'var(--nc-bg-elevated)',
        borderColor: 'var(--nc-grid-line)',
      }"
    >
      <div class="flex items-center gap-2.5 min-w-0">
        <img
          src="/logo-64.png"
          alt="RoyTable"
          class="w-7 h-7 rounded-[6px] object-contain bg-white border shrink-0"
          :style="{ borderColor: 'var(--nc-border-subtle)' }"
        />
        <span class="font-semibold text-sm truncate">
          {{ payload?.view?.title || challengeTitle || $t('phase3.share.publicView') }}
        </span>
        <a-tag v-if="payload?.view?.type" color="blue" class="!m-0 capitalize">
          {{ payload.view.type }}
        </a-tag>
      </div>

      <div class="flex items-center gap-2">
        <a-button
          v-if="payload?.share?.allow_export && payload?.view?.type !== 'form' && records.length > 0"
          size="small"
          @click="exportCsv"
        >
          {{ $t('importExport.downloadCsv') }}
        </a-button>
        <a-button size="small" @click="printView">{{ $t('phase3.governance.printView') }}</a-button>
      </div>
    </header>

    <!-- Loading -->
    <div v-if="loading" class="flex-1 flex items-center justify-center p-10">
      <a-spin size="large" />
    </div>

    <!-- Password Protection Gate -->
    <div v-else-if="requiresPassword" class="flex-1 flex items-center justify-center p-6">
      <div
        class="w-full max-w-sm rounded-2xl border p-6 shadow-lg space-y-4"
        :style="{
          backgroundColor: 'var(--nc-bg-elevated)',
          borderColor: 'var(--nc-grid-line)',
        }"
      >
        <div class="space-y-1 text-center">
          <div class="text-base font-bold">{{ challengeTitle || $t('phase3.share.protectedView') }}</div>
          <p class="text-xs opacity-65 m-0">
            {{ $t('phase3.share.enterPasswordHint') }}
          </p>
        </div>
        <a-input-password
          v-model:value="passwordInput"
          :placeholder="$t('auth.password')"
          @press-enter="unlockWithPassword"
        />
        <div v-if="authError" class="text-xs text-red-500">{{ authError }}</div>
        <a-button type="primary" block :loading="unlocking" @click="unlockWithPassword">
          {{ $t('phase3.share.unlock') }}
        </a-button>
      </div>
    </div>

    <!-- Error State -->
    <div v-else-if="loadError" class="flex-1 flex items-center justify-center p-6">
      <div
        class="max-w-md rounded-2xl border p-6 text-center space-y-2"
        :style="{
          backgroundColor: 'var(--nc-bg-elevated)',
          borderColor: 'var(--nc-grid-line)',
        }"
      >
        <div class="font-semibold text-sm">{{ $t('phase3.share.unavailable') }}</div>
        <p class="text-xs opacity-65 m-0">{{ loadError }}</p>
      </div>
    </div>

    <!-- Public Form View -->
    <div
      v-else-if="payload && payload.view.type === 'form'"
      class="flex-1 overflow-y-auto p-6"
      :style="{ backgroundColor: 'var(--nc-bg-subtler)' }"
    >
      <ViewsFormRenderer
        :view-title="payload.view.title"
        :fields="payload.fields"
        :view-fields="payload.viewFields"
        :form-meta="payload.view.meta_json?.form || {}"
        :submit-handler="submitPublicForm"
      />
    </div>

    <!-- Public Data View (Read-only Table / Cards) -->
    <div v-else-if="payload" class="flex-1 overflow-auto p-5">
      <div
        class="rounded-xl border overflow-hidden"
        :style="{
          backgroundColor: 'var(--nc-bg-elevated)',
          borderColor: 'var(--nc-grid-line)',
        }"
      >
        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse text-xs">
            <thead>
              <tr :style="{ backgroundColor: 'var(--nc-grid-header-bg)' }">
                <th
                  v-for="f in visibleFields"
                  :key="f.id"
                  class="px-3 py-2.5 border-b font-semibold whitespace-nowrap"
                  :style="{ borderColor: 'var(--nc-grid-line)' }"
                >
                  {{ f.title }}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="rec in records"
                :key="rec.id"
                class="border-b hover:bg-[var(--nc-hover-bg)]"
                :style="{ borderColor: 'var(--nc-grid-line)' }"
              >
                <td
                  v-for="f in visibleFields"
                  :key="f.id"
                  class="px-3 py-2 whitespace-nowrap max-w-[260px] truncate"
                >
                  <template v-if="f.uidt === UITypes.Checkbox">
                    <span class="inline-flex items-center">
                      <CommonRoyCheckbox :checked="Boolean(rec[f.title])" readonly />
                    </span>
                  </template>
                  <template v-else-if="f.uidt === UITypes.SingleSelect && rec[f.title]">
                    <span
                      class="h-[22px] px-2.5 rounded-full text-[12px] font-medium inline-flex items-center truncate max-w-full"
                      :style="resolveSelectOptionStyle(f, rec[f.title])"
                    >
                      {{ formatCell(rec[f.title], f.uidt) }}
                    </span>
                  </template>
                  <template v-else-if="f.uidt === UITypes.MultiSelect && asMultiList(rec[f.title]).length > 0">
                    <div class="flex flex-wrap gap-1">
                      <span
                        v-for="item in asMultiList(rec[f.title])"
                        :key="item"
                        class="h-[22px] px-2.5 rounded-full text-[12px] font-medium inline-flex items-center truncate max-w-full"
                        :style="resolveSelectOptionStyle(f, item)"
                      >
                        {{ item }}
                      </span>
                    </div>
                  </template>
                  <template v-else-if="f.uidt === UITypes.LinkToAnotherRecord">
                    <span
                      v-for="(lbl, idx) in formatLinkPills(rec[f.title])"
                      :key="idx"
                      class="inline-block mr-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-[rgba(22,110,225,0.14)] text-[#166EE1]"
                    >
                      {{ lbl }}
                    </span>
                    <span v-if="formatLinkPills(rec[f.title]).length === 0" class="opacity-50">—</span>
                  </template>
                  <template v-else-if="f.uidt === UITypes.Button">
                    <span class="inline-block px-2 py-0.5 rounded text-[11px] font-medium bg-[rgba(22,110,225,0.12)] text-[#166EE1]">
                      {{ formatCell(rec[f.title], f.uidt) }}
                    </span>
                  </template>
                  <template v-else-if="isLinkableField(f.uidt)">
                    <CommonLinkifiedText :text="formatCellRaw(rec[f.title], f.uidt)" fallback="—" />
                  </template>
                  <template v-else>
                    {{ formatCell(rec[f.title], f.uidt) }}
                  </template>
                </td>
              </tr>
              <tr v-if="records.length === 0">
                <td :colspan="Math.max(1, visibleFields.length)" class="px-4 py-8 text-center opacity-60">
                  {{ $t('common.empty') }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { UITypes, type PublicViewPayload, type RecordDto } from '@nc/shared';
import { extractLinkDisplay, formatCellDisplay, resolveSelectOptionStyle } from '~/utils/cellFormat';

const route = useRoute();
const config = useRuntimeConfig();
const apiBase = config.public.apiBase as string;

const slug = computed(() => String(route.params.slug || ''));
const isEmbed = computed(() => route.query.embed === '1' || route.query.embed === 'true');

const loading = ref(true);
const loadError = ref('');
const requiresPassword = ref(false);
const challengeTitle = ref('');
const passwordInput = ref('');
const authError = ref('');
const unlocking = ref(false);

const payload = ref<PublicViewPayload | null>(null);
const records = ref<RecordDto[]>([]);

const tokenStorageKey = computed(() => `nc_share_view_tok_${slug.value}`);

function getShareHeaders(): Record<string, string> {
  const headers: Record<string, string> = {};
  if (import.meta.client) {
    const tok = sessionStorage.getItem(tokenStorageKey.value);
    if (tok) headers['x-share-token'] = tok;
  }
  return headers;
}

const visibleFields = computed(() => {
  if (!payload.value) return [];
  const vfMap = new Map(payload.value.viewFields.map((vf: any) => [vf.field_id, vf]));
  return payload.value.fields.filter((f) => {
    const vf = vfMap.get(f.id);
    return vf ? vf.show !== false : true;
  });
});

async function loadPublicView() {
  loading.value = true;
  loadError.value = '';
  requiresPassword.value = false;
  try {
    const res = await $fetch<PublicViewPayload>(`${apiBase}/api/v1/public/views/${slug.value}`, {
      headers: getShareHeaders(),
    });
    payload.value = res;
    if (res.view.type !== 'form') {
      const recRes = await $fetch<{ records: RecordDto[] }>(
        `${apiBase}/api/v1/public/views/${slug.value}/records`,
        { headers: getShareHeaders() },
      );
      records.value = recRes.records || [];
    }
  } catch (err: any) {
    const status = err?.status || err?.response?.status;
    const data = err?.data || err?.response?._data;
    if (status === 401 && data?.requiresPassword) {
      requiresPassword.value = true;
      challengeTitle.value = data.title || '';
    } else {
      loadError.value = data?.message || err?.message || 'Shared view not found';
    }
  } finally {
    loading.value = false;
  }
}

async function unlockWithPassword() {
  authError.value = '';
  unlocking.value = true;
  try {
    const res = await $fetch<{ shareToken: string }>(
      `${apiBase}/api/v1/public/views/${slug.value}/auth`,
      {
        method: 'POST',
        body: { password: passwordInput.value },
      },
    );
    if (import.meta.client && res.shareToken) {
      sessionStorage.setItem(tokenStorageKey.value, res.shareToken);
    }
    passwordInput.value = '';
    await loadPublicView();
  } catch (err: any) {
    authError.value = err?.data?.message || 'Incorrect password';
  } finally {
    unlocking.value = false;
  }
}

async function submitPublicForm(values: Record<string, any>) {
  return $fetch<any>(`${apiBase}/api/v1/public/forms/${slug.value}/submit`, {
    method: 'POST',
    headers: getShareHeaders(),
    body: values,
  });
}

function formatLinkPills(val: unknown): string[] {
  if (!val) return [];
  const arr = Array.isArray(val) ? val : [val];
  return arr.map((item) => extractLinkDisplay(item)).filter(Boolean);
}

function asMultiList(val: unknown): string[] {
  if (!val) return [];
  return (Array.isArray(val) ? val : [val]).map((x) => String(x)).filter(Boolean);
}

function isLinkableField(uidt?: string): boolean {
  return (
    uidt === UITypes.SingleLineText ||
    uidt === UITypes.LongText ||
    uidt === UITypes.URL ||
    uidt === UITypes.Email
  );
}

function formatCellRaw(val: unknown, uidt?: string): string {
  if (val === null || val === undefined || val === '') return '';
  return formatCellDisplay(val, uidt);
}

function formatCell(val: unknown, uidt?: string): string {
  if (val === null || val === undefined || val === '') return '—';
  return formatCellDisplay(val, uidt);
}

function exportCsv() {
  if (!payload.value || !import.meta.client) return;
  const cols = visibleFields.value;
  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const lines = [
    cols.map((f) => esc(f.title)).join(','),
    ...records.value.map((r) => cols.map((f) => esc(formatCell(r[f.title], f.uidt))).join(',')),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${payload.value.view.title || 'view'}.csv`;
  a.click();
}

function printView() {
  if (import.meta.client) window.print();
}

onMounted(loadPublicView);
</script>
