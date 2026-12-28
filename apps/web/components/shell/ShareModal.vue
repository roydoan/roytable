<template>
  <Teleport to="body">
    <div
      v-if="uiStore.shareModalOpen"
      class="fixed inset-0 z-[1200]"
      :class="isAnchored ? 'bg-transparent' : 'bg-black/30 flex items-center justify-center p-4'"
      @mousedown.self="closeShare"
    >
      <div
        class="nc-share-popover w-[460px] max-w-[calc(100vw-24px)] rounded-[8px] border flex flex-col overflow-hidden"
        :style="popoverContainerStyle"
        role="dialog"
        aria-modal="true"
        :aria-label="$t('shell.shareModal.title')"
        @mousedown.stop
      >
        <!-- Header (48px, 14px bold title + close X) -->
        <header
          class="h-[48px] px-4 border-b flex items-center justify-between gap-2 shrink-0"
          :style="{ borderColor: 'var(--nc-border-subtle)' }"
        >
          <span class="text-[14px] font-semibold">{{ $t('shell.shareModal.title') }}</span>
          <button
            type="button"
            class="nc-icon-btn !w-7 !h-7"
            @click="closeShare"
          >
            <X class="w-4 h-4" />
          </button>
        </header>

        <div class="flex-1 min-h-0 overflow-y-auto px-4 pb-4 pt-1">
          <a-tabs v-model:activeKey="activeTab" class="nc-share-tabs">
            <!-- TAB 1: Share Active View -->
            <a-tab-pane key="view" :tab="$t('phase3.share.shareViewTab')">
              <div v-if="!activeView" class="text-[13.5px] opacity-65 py-6 text-center">
                {{ $t('common.empty') }}
              </div>
              <div v-else class="space-y-3.5 py-2 text-[13.5px]">
                <div class="flex items-center justify-between gap-3">
                  <div class="min-w-0">
                    <div class="text-[14px] font-semibold truncate">
                      {{ $t('phase3.share.enableViewShare') }} ({{ activeView.title }})
                    </div>
                    <div class="text-[12.5px] opacity-70">{{ $t('phase3.share.publicViewDesc') }}</div>
                  </div>
                  <a-switch :checked="Boolean(viewShare?.is_active)" :loading="savingViewShare" @change="toggleViewShare" />
                </div>

                <template v-if="viewShare && viewShare.is_active">
                  <div class="p-3 rounded-[8px] border space-y-2" :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-subtler)' }">
                    <label class="block text-[13px] font-medium">{{ $t('phase3.share.publicUrl') }}</label>
                    <div class="flex gap-2">
                      <a-input :value="publicViewUrl" readonly class="!h-[36px]" />
                      <a-button type="primary" class="!h-[36px]" @click="copyText(publicViewUrl)">
                        {{ $t('common.copy') }}
                      </a-button>
                    </div>
                  </div>

                  <div class="space-y-2.5">
                    <div>
                      <label class="block text-[13px] font-medium mb-1">{{ $t('phase3.share.customSlug') }}</label>
                      <a-input
                        v-model:value="viewSlug"
                        class="!h-[36px]"
                        placeholder="my-public-roadmap"
                      />
                    </div>
                    <div>
                      <label class="block text-[13px] font-medium mb-1">
                        {{ $t('phase3.share.passwordProtection') }}
                        <a-tag v-if="viewShare.has_password" color="green" class="ml-1">{{ $t('cleanup.protected') }}</a-tag>
                      </label>
                      <div class="flex gap-1.5">
                        <a-input-password
                          v-model:value="viewPassword"
                          class="!h-[36px]"
                          :placeholder="viewShare.has_password ? $t('cleanup.passwordKeepHint') : $t('cleanup.optionalPassword')"
                        />
                        <a-button
                          v-if="viewShare.has_password"
                          danger
                          class="!h-[36px]"
                          @click="clearViewPassword"
                        >
                          {{ $t('cleanup.clear') }}
                        </a-button>
                      </div>
                    </div>
                  </div>

                  <div class="flex items-center justify-between pt-1">
                    <a-checkbox v-model:checked="viewAllowExport">
                      <span class="text-[13px]">{{ $t('phase3.share.allowExport') }}</span>
                    </a-checkbox>
                    <a-button type="primary" class="!h-[36px]" :loading="savingViewShare" @click="saveViewShare">
                      {{ $t('common.save') }}
                    </a-button>
                  </div>

                  <div class="space-y-1">
                    <div class="flex items-center justify-between">
                      <label class="text-[13px] font-medium">{{ $t('phase3.share.embedIframe') }}</label>
                      <a-button size="small" type="link" @click="copyText(viewIframeCode)">
                        {{ $t('common.copy') }}
                      </a-button>
                    </div>
                    <a-textarea :value="viewIframeCode" :rows="2" readonly />
                  </div>
                </template>
              </div>
            </a-tab-pane>

            <!-- TAB 2: Share Base -->
            <a-tab-pane key="base" :tab="$t('phase3.share.shareBaseTab')">
              <div class="space-y-3.5 py-2 text-[13.5px]">
                <div class="flex items-center justify-between gap-3">
                  <div>
                    <div class="text-[14px] font-semibold">
                      {{ $t('phase3.share.enableBaseShare') }}
                    </div>
                    <div class="text-[12.5px] opacity-70">{{ $t('phase3.share.publicBaseDesc') }}</div>
                  </div>
                  <a-switch :checked="Boolean(baseShare?.is_active)" :loading="savingBaseShare" @change="toggleBaseShare" />
                </div>

                <template v-if="baseShare && baseShare.is_active">
                  <div class="p-3 rounded-[8px] border space-y-2" :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-subtler)' }">
                    <label class="block text-[13px] font-medium">{{ $t('phase3.share.publicUrl') }}</label>
                    <div class="flex gap-2">
                      <a-input :value="publicBaseUrl" readonly class="!h-[36px]" />
                      <a-button type="primary" class="!h-[36px]" @click="copyText(publicBaseUrl)">
                        {{ $t('common.copy') }}
                      </a-button>
                    </div>
                  </div>

                  <div class="space-y-2.5">
                    <div>
                      <label class="block text-[13px] font-medium mb-1">{{ $t('phase3.share.customSlug') }}</label>
                      <a-input v-model:value="baseSlug" class="!h-[36px]" placeholder="public-erp-portal" />
                    </div>
                    <div>
                      <label class="block text-[13px] font-medium mb-1">
                        {{ $t('phase3.share.passwordProtection') }}
                        <a-tag v-if="baseShare.has_password" color="green" class="ml-1">{{ $t('cleanup.protected') }}</a-tag>
                      </label>
                      <div class="flex gap-1.5">
                        <a-input-password v-model:value="basePassword" class="!h-[36px]" :placeholder="$t('cleanup.optionalPassword')" />
                        <a-button v-if="baseShare.has_password" danger class="!h-[36px]" @click="clearBasePassword">
                          {{ $t('cleanup.clear') }}
                        </a-button>
                      </div>
                    </div>
                  </div>

                  <div class="flex justify-end">
                    <a-button type="primary" class="!h-[36px]" :loading="savingBaseShare" @click="saveBaseShare">
                      {{ $t('common.save') }}
                    </a-button>
                  </div>

                  <div class="space-y-1">
                    <div class="flex items-center justify-between">
                      <label class="text-[13px] font-medium">{{ $t('phase3.share.embedIframe') }}</label>
                      <a-button size="small" type="link" @click="copyText(baseIframeCode)">
                        {{ $t('common.copy') }}
                      </a-button>
                    </div>
                    <a-textarea :value="baseIframeCode" :rows="2" readonly />
                  </div>
                </template>
              </div>
            </a-tab-pane>

            <!-- TAB 3: Invite Workspace Team -->
            <a-tab-pane key="invite" :tab="$t('shell.shareModal.inviteTeam')">
              <div class="space-y-3.5 py-2">
                <p class="text-[13.5px] m-0" :style="{ color: 'var(--nc-text-secondary)' }">
                  {{ $t('shell.shareModal.inviteDesc') }}
                </p>
                <div class="space-y-2.5">
                  <a-input v-model:value="inviteEmail" class="!h-[36px]" :placeholder="$t('workspace.memberEmail')" />
                  <div class="flex gap-2">
                    <a-select v-model:value="inviteRole" class="flex-1" :dropdown-style="{ zIndex: 1350 }">
                      <a-select-option value="creator">Creator</a-select-option>
                      <a-select-option value="editor">Editor</a-select-option>
                      <a-select-option value="commenter">Commenter</a-select-option>
                      <a-select-option value="viewer">Viewer</a-select-option>
                    </a-select>
                    <a-button type="primary" class="!h-[36px]" :loading="inviting" @click="inviteMember">
                      {{ $t('workspace.addMember') }}
                    </a-button>
                  </div>
                </div>
              </div>
            </a-tab-pane>
          </a-tabs>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { X } from 'lucide-vue-next';
import { message } from 'ant-design-vue';
import type { SharedBaseDto, SharedViewDto, WorkspaceRole } from '@nc/shared';

const uiStore = useUiStore();
const workspaceStore = useWorkspaceStore();
const baseStore = useBaseStore();
const viewStore = useViewStore();
const route = useRoute();
const api = useApi();

const isAnchored = computed(() => Boolean(uiStore.shareAnchorRect));

const popoverContainerStyle = computed(() => {
  const base: Record<string, string> = {
    backgroundColor: 'var(--nc-bg-elevated)',
    borderColor: 'var(--nc-border-subtle)',
    boxShadow: 'var(--elevation-high)',
    color: 'var(--nc-text-primary)',
    maxHeight: 'min(620px, calc(100vh - 96px))',
  };
  const anchor = uiStore.shareAnchorRect;
  if (!anchor || !import.meta.client) return base;

  const popW = 460;
  const maxH = Math.min(620, window.innerHeight - 96);
  const left = Math.max(12, Math.min(anchor.x + anchor.width - popW, window.innerWidth - popW - 12));
  let top = anchor.y + anchor.height + 6;
  if (top + maxH > window.innerHeight - 12) {
    top = Math.max(12, window.innerHeight - maxH - 12);
  }
  return {
    ...base,
    position: 'fixed',
    left: `${Math.round(left)}px`,
    top: `${Math.round(top)}px`,
  };
});

function closeShare() {
  uiStore.closeSharePopover();
}

function onShareEsc(e: KeyboardEvent) {
  if (e.key === 'Escape' && uiStore.shareModalOpen) {
    closeShare();
  }
}

onMounted(() => {
  if (import.meta.client) window.addEventListener('keydown', onShareEsc);
});

onBeforeUnmount(() => {
  if (import.meta.client) window.removeEventListener('keydown', onShareEsc);
});

const activeTab = ref('view');
const inviteEmail = ref('');
const inviteRole = ref<WorkspaceRole>('editor');
const inviting = ref(false);

const viewShare = ref<SharedViewDto | null>(null);
const viewSlug = ref('');
const viewPassword = ref('');
const viewAllowExport = ref(true);
const savingViewShare = ref(false);

const baseShare = ref<SharedBaseDto | null>(null);
const baseSlug = ref('');
const basePassword = ref('');
const savingBaseShare = ref(false);

const activeView = computed(() => viewStore.activeView);
const origin = computed(() => (import.meta.client ? window.location.origin : 'http://localhost:3000'));

const publicViewUrl = computed(() => {
  if (!viewShare.value) return '';
  const key = viewShare.value.custom_slug || viewShare.value.uuid;
  return `${origin.value}/shared/view/${key}`;
});

const viewIframeCode = computed(
  () =>
    `<iframe src="${publicViewUrl.value}?embed=1" width="100%" height="640" frameborder="0" style="border:1px solid #e4e4e7;border-radius:12px;"></iframe>`,
);

const publicBaseUrl = computed(() => {
  if (!baseShare.value) return '';
  const key = baseShare.value.custom_slug || baseShare.value.uuid;
  return `${origin.value}/shared/base/${key}`;
});

const baseIframeCode = computed(
  () =>
    `<iframe src="${publicBaseUrl.value}?embed=1" width="100%" height="700" frameborder="0" style="border:1px solid #e4e4e7;border-radius:12px;"></iframe>`,
);

async function loadShares() {
  const vid = activeView.value?.id;
  const bid = String(route.params.bid || '');
  if (vid) {
    try {
      const sv = await api.request<SharedViewDto | null>(`/api/v1/views/${vid}/share`);
      viewShare.value = sv;
      viewSlug.value = sv?.custom_slug || '';
      viewAllowExport.value = sv ? sv.allow_export !== false : true;
    } catch {
      viewShare.value = null;
    }
  }
  if (bid) {
    try {
      const sb = await api.request<SharedBaseDto | null>(`/api/v1/bases/${bid}/share`);
      baseShare.value = sb;
      baseSlug.value = sb?.custom_slug || '';
    } catch {
      baseShare.value = null;
    }
  }
}

async function toggleViewShare(enabled: any) {
  const vid = activeView.value?.id;
  if (!vid) return;
  savingViewShare.value = true;
  try {
    viewShare.value = await api.request<SharedViewDto>(`/api/v1/views/${vid}/share`, {
      method: 'POST',
      body: { is_active: Boolean(enabled) },
    });
    viewSlug.value = viewShare.value.custom_slug || '';
  } finally {
    savingViewShare.value = false;
  }
}

async function saveViewShare() {
  const vid = activeView.value?.id;
  if (!vid) return;
  savingViewShare.value = true;
  try {
    const body: Record<string, any> = {
      custom_slug: viewSlug.value.trim() || null,
      allow_export: viewAllowExport.value,
      is_active: true,
    };
    if (viewPassword.value) body.password = viewPassword.value;
    viewShare.value = await api.request<SharedViewDto>(`/api/v1/views/${vid}/share`, {
      method: 'POST',
      body,
    });
    viewPassword.value = '';
    message.success('Public view share settings saved');
  } catch (err: any) {
    message.error(err?.data?.message || 'Failed to save share settings');
  } finally {
    savingViewShare.value = false;
  }
}

async function clearViewPassword() {
  const vid = activeView.value?.id;
  if (!vid) return;
  viewShare.value = await api.request<SharedViewDto>(`/api/v1/views/${vid}/share`, {
    method: 'POST',
    body: { clear_password: true },
  });
  message.success('Password removed');
}

async function toggleBaseShare(enabled: any) {
  const bid = String(route.params.bid || '');
  if (!bid) return;
  savingBaseShare.value = true;
  try {
    baseShare.value = await api.request<SharedBaseDto>(`/api/v1/bases/${bid}/share`, {
      method: 'POST',
      body: { is_active: Boolean(enabled) },
    });
    baseSlug.value = baseShare.value.custom_slug || '';
  } finally {
    savingBaseShare.value = false;
  }
}

async function saveBaseShare() {
  const bid = String(route.params.bid || '');
  if (!bid) return;
  savingBaseShare.value = true;
  try {
    const body: Record<string, any> = {
      custom_slug: baseSlug.value.trim() || null,
      is_active: true,
    };
    if (basePassword.value) body.password = basePassword.value;
    baseShare.value = await api.request<SharedBaseDto>(`/api/v1/bases/${bid}/share`, {
      method: 'POST',
      body,
    });
    basePassword.value = '';
    message.success('Public base share settings saved');
  } catch (err: any) {
    message.error(err?.data?.message || 'Failed to save base share settings');
  } finally {
    savingBaseShare.value = false;
  }
}

async function clearBasePassword() {
  const bid = String(route.params.bid || '');
  if (!bid) return;
  baseShare.value = await api.request<SharedBaseDto>(`/api/v1/bases/${bid}/share`, {
    method: 'POST',
    body: { clear_password: true },
  });
  message.success('Password removed');
}

function copyText(text: string) {
  if (import.meta.client) {
    navigator.clipboard?.writeText(text);
    message.success('Copied to clipboard');
  }
}

async function inviteMember() {
  const wid = route.params.wid as string;
  if (!wid || !inviteEmail.value.trim()) return;
  inviting.value = true;
  try {
    await workspaceStore.addMember(wid, inviteEmail.value.trim(), inviteRole.value);
    inviteEmail.value = '';
    message.success('Member added');
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Failed to add member');
  } finally {
    inviting.value = false;
  }
}

watch(
  () => uiStore.shareModalOpen,
  (open) => {
    if (open) loadShares();
  },
);
</script>
