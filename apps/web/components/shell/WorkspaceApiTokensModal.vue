<template>
  <a-modal
    v-model:open="uiStore.workspaceTokensModalOpen"
    :title="$t('profile.apiTokens')"
    :footer="null"
    :width="640"
    centered
  >
    <div class="space-y-4 py-2 text-xs">
      <!-- Create Token Form -->
      <div
        class="p-3.5 rounded-xl border space-y-2.5"
        :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-subtler)' }"
      >
        <div class="flex gap-2">
          <a-input
            v-model:value="newTokenName"
            :placeholder="$t('settings.apiTokens.namePlaceholder')"
            @press-enter="createToken"
          />
          <a-select
            v-model:value="selectedBaseId"
            style="width: 180px"
            allow-clear
            :placeholder="$t('cleanup.allBasesScope')"
          >
            <a-select-option v-for="b in workspaceStore.bases" :key="b.id" :value="b.id">
              {{ b.title }}
            </a-select-option>
          </a-select>
          <a-button type="primary" :loading="creating" @click="createToken">
            {{ $t('settings.apiTokens.create') }}
          </a-button>
        </div>
        <div class="flex flex-wrap items-center gap-3">
          <a-checkbox v-model:checked="allScope">
            {{ $t('phase4.tokens.fullAccess') }}
          </a-checkbox>
          <a-checkbox-group
            v-if="!allScope"
            v-model:value="actions"
            :options="['read', 'create', 'update', 'delete', 'schema', 'export']"
          />
        </div>
      </div>

      <!-- One-time Plaintext Token Banner -->
      <div
        v-if="justCreatedToken"
        class="p-3 rounded-lg border space-y-1.5"
        :style="{ backgroundColor: 'var(--color-gray-50)', borderColor: '#166EE1' }"
      >
        <div class="text-xs font-semibold text-[#166EE1]">
          {{ $t('settings.apiTokens.createdOnceNotice') }}
        </div>
        <div class="flex items-center gap-2">
          <code class="flex-1 text-xs font-mono break-all select-all">{{ justCreatedToken }}</code>
          <a-button size="small" @click="copyToken(justCreatedToken)">
            {{ $t('common.copy') }}
          </a-button>
        </div>
      </div>

      <!-- Existing Workspace Tokens -->
      <div class="space-y-2 max-h-[320px] overflow-y-auto">
        <div v-if="loading" class="py-6 flex justify-center">
          <a-spin size="small" />
        </div>
        <template v-else>
          <div
            v-for="tok in tokens"
            :key="tok.id"
            class="flex items-center justify-between p-3 rounded-lg border"
            :style="{ borderColor: 'var(--nc-border-subtle)' }"
          >
            <div>
              <div class="text-[13px] font-semibold flex items-center gap-2">
                <span>{{ tok.name }}</span>
                <a-tag v-if="tok.scopes_json?.all" color="blue" class="!m-0">
                  {{ $t('phase4.tokens.fullAccess') }}
                </a-tag>
                <a-tag v-else color="purple" class="!m-0">
                  {{ (tok.scopes_json?.actions || []).join(', ') || $t('cleanup.scoped') }}
                </a-tag>
              </div>
              <div class="text-xs font-mono" :style="{ color: 'var(--nc-text-muted)' }">
                {{ tok.token_prefix }}••••••••
              </div>
            </div>
            <a-button danger size="small" @click="revokeToken(tok.id)">
              {{ $t('settings.apiTokens.revoke') }}
            </a-button>
          </div>
          <div
            v-if="tokens.length === 0"
            class="text-xs py-6 text-center"
            :style="{ color: 'var(--nc-text-muted)' }"
          >
            {{ $t('common.empty') }}
          </div>
        </template>
      </div>
    </div>
  </a-modal>
</template>

<script setup lang="ts">
import { message } from 'ant-design-vue';

const uiStore = useUiStore();
const workspaceStore = useWorkspaceStore();
const api = useApi();
const route = useRoute();

const tokens = ref<any[]>([]);
const loading = ref(false);
const creating = ref(false);
const newTokenName = ref('');
const selectedBaseId = ref<string | undefined>(undefined);
const allScope = ref(true);
const actions = ref<string[]>(['read']);
const justCreatedToken = ref<string | null>(null);

const wid = computed(() => String(route.params.wid || workspaceStore.currentWorkspace?.id || ''));

async function loadTokens() {
  if (!wid.value) return;
  loading.value = true;
  try {
    tokens.value = await api.get<any[]>(`/api/v1/workspaces/${wid.value}/tokens`).catch(() => []);
  } finally {
    loading.value = false;
  }
}

async function createToken() {
  if (!wid.value || !newTokenName.value.trim()) return;
  creating.value = true;
  try {
    const bid = selectedBaseId.value || null;
    const scopes_json = allScope.value
      ? { all: true }
      : { all: false, baseIds: bid ? [bid] : undefined, actions: actions.value };
    const created = await api.request<any>(`/api/v1/workspaces/${wid.value}/tokens`, {
      method: 'POST',
      body: { name: newTokenName.value.trim(), base_id: bid, scopes_json },
    });
    tokens.value.unshift(created);
    justCreatedToken.value = created.token || null;
    newTokenName.value = '';
    message.success('API token created');
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Failed to create token');
  } finally {
    creating.value = false;
  }
}

async function revokeToken(tokenId: string) {
  if (!wid.value) return;
  await api.del(`/api/v1/workspaces/${wid.value}/tokens/${tokenId}`);
  tokens.value = tokens.value.filter((t) => t.id !== tokenId);
  message.success('Token revoked');
}

async function copyToken(value: string) {
  await navigator.clipboard.writeText(value);
  message.success('Copied');
}

watch(
  () => uiStore.workspaceTokensModalOpen,
  (open) => {
    if (open) {
      justCreatedToken.value = null;
      loadTokens();
    }
  },
);
</script>
