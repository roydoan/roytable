<template>
  <div
    class="min-h-screen flex flex-col"
    :style="{
      backgroundColor: 'var(--nc-bg-subtler)',
      color: 'var(--nc-text-primary)',
    }"
  >
    <header
      v-if="!isEmbed"
      class="h-[52px] px-5 border-b flex items-center justify-between shrink-0"
      :style="{
        backgroundColor: 'var(--nc-bg-elevated)',
        borderColor: 'var(--nc-grid-line)',
      }"
    >
      <div class="flex items-center gap-2.5">
        <span
          class="w-7 h-7 rounded-lg flex items-center justify-center text-white font-bold text-xs"
          :style="{ backgroundColor: basePayload?.base?.color || '#166EE1' }"
        >
          {{ (basePayload?.base?.title || 'B').slice(0, 1).toUpperCase() }}
        </span>
        <span class="font-semibold text-sm">
          {{ basePayload?.base?.title || challengeTitle || $t('phase3.share.publicBase') }}
        </span>
      </div>
      <a-tag color="blue" class="!m-0">{{ $t('phase3.share.readOnly') }}</a-tag>
    </header>

    <div v-if="loading" class="flex-1 flex items-center justify-center p-10">
      <a-spin size="large" />
    </div>

    <!-- Password Gate -->
    <div v-else-if="requiresPassword" class="flex-1 flex items-center justify-center p-6">
      <div
        class="w-full max-w-sm rounded-2xl border p-6 shadow-lg space-y-4"
        :style="{
          backgroundColor: 'var(--nc-bg-elevated)',
          borderColor: 'var(--nc-grid-line)',
        }"
      >
        <div class="space-y-1 text-center">
          <div class="text-base font-bold">{{ challengeTitle || $t('phase3.share.protectedBase') }}</div>
          <p class="text-xs opacity-65 m-0">{{ $t('phase3.share.enterPasswordHint') }}</p>
        </div>
        <a-input-password
          v-model:value="passwordInput"
          :placeholder="$t('auth.password')"
          @press-enter="unlock"
        />
        <div v-if="authError" class="text-xs text-red-500">{{ authError }}</div>
        <a-button type="primary" block :loading="unlocking" @click="unlock">
          {{ $t('phase3.share.unlock') }}
        </a-button>
      </div>
    </div>

    <div v-else-if="loadError" class="flex-1 flex items-center justify-center p-6 text-sm opacity-70">
      {{ loadError }}
    </div>

    <!-- Public Base Tables Tabs -->
    <div v-else-if="basePayload" class="flex-1 flex flex-col p-5 space-y-4 overflow-auto">
      <a-tabs v-model:activeKey="activeTableId">
        <a-tab-pane v-for="tbl in basePayload.tables" :key="tbl.id" :tab="tbl.title">
          <div
            class="rounded-[6px] border overflow-x-auto"
            :style="{
              backgroundColor: 'var(--nc-bg-elevated)',
              borderColor: 'var(--nc-grid-line)',
              boxShadow: 'var(--elevation-low)',
            }"
          >
            <table class="w-full text-left border-collapse text-xs">
              <thead>
                <tr :style="{ backgroundColor: 'var(--nc-grid-header-bg)' }">
                  <th
                    v-for="f in tbl.fields"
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
                  v-for="rec in tbl.records || []"
                  :key="rec.id"
                  class="border-b hover:bg-[var(--nc-hover-bg)]"
                  :style="{ borderColor: 'var(--nc-grid-line)' }"
                >
                  <td
                    v-for="f in tbl.fields"
                    :key="f.id"
                    class="px-3 py-2 whitespace-nowrap max-w-[260px] truncate"
                  >
                    {{ formatCell(rec[f.title], f.uidt) }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </a-tab-pane>
      </a-tabs>
    </div>
  </div>
</template>

<script setup lang="ts">
import { formatCellDisplay } from '~/utils/cellFormat';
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
const basePayload = ref<any>(null);
const activeTableId = ref('');

const tokenKey = computed(() => `nc_share_base_tok_${slug.value}`);

function getHeaders(): Record<string, string> {
  const h: Record<string, string> = {};
  if (import.meta.client) {
    const tok = sessionStorage.getItem(tokenKey.value);
    if (tok) h['x-share-token'] = tok;
  }
  return h;
}

async function load() {
  loading.value = true;
  loadError.value = '';
  requiresPassword.value = false;
  try {
    const res = await $fetch<any>(`${apiBase}/api/v1/public/bases/${slug.value}`, {
      headers: getHeaders(),
    });
    basePayload.value = res;
    if (res.tables?.length) activeTableId.value = res.tables[0].id;
  } catch (err: any) {
    const status = err?.status || err?.response?.status;
    const data = err?.data || err?.response?._data;
    if (status === 401 && data?.requiresPassword) {
      requiresPassword.value = true;
      challengeTitle.value = data.title || '';
    } else {
      loadError.value = data?.message || 'Shared base not found';
    }
  } finally {
    loading.value = false;
  }
}

async function unlock() {
  authError.value = '';
  unlocking.value = true;
  try {
    const res = await $fetch<{ shareToken: string }>(
      `${apiBase}/api/v1/public/bases/${slug.value}/auth`,
      { method: 'POST', body: { password: passwordInput.value } },
    );
    if (import.meta.client && res.shareToken) {
      sessionStorage.setItem(tokenKey.value, res.shareToken);
    }
    passwordInput.value = '';
    await load();
  } catch (err: any) {
    authError.value = err?.data?.message || 'Incorrect password';
  } finally {
    unlocking.value = false;
  }
}

function formatCell(val: unknown, uidt?: string): string {
  return formatCellDisplay(val, uidt);
}

onMounted(load);
</script>
