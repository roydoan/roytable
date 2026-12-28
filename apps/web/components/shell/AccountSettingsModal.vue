<template>
  <a-modal
    v-model:open="uiStore.accountModalOpen"
    :title="$t('profile.accountSettings')"
    :footer="null"
    :width="540"
    centered
  >
    <div class="space-y-5 py-2">
      <!-- Profile Info -->
      <div class="space-y-3">
        <div>
          <label class="block text-xs font-medium mb-1" :style="{ color: 'var(--nc-text-muted)' }">
            {{ $t('auth.email') }}
          </label>
          <a-input :value="authStore.user?.email" disabled />
        </div>
        <div>
          <label class="block text-xs font-medium mb-1" :style="{ color: 'var(--nc-text-muted)' }">
            {{ $t('auth.displayName') }}
          </label>
          <div class="flex gap-2">
            <a-input v-model:value="displayName" />
            <a-button type="primary" :loading="savingProfile" @click="saveProfile">
              {{ $t('common.save') }}
            </a-button>
          </div>
        </div>
      </div>

      <template v-if="!authStore.isLocalMode">
      <a-divider class="!my-3" />

      <!-- 2FA TOTP Section -->
      <div class="space-y-3">
        <div class="flex items-center justify-between">
          <div>
            <div class="text-sm font-semibold">{{ $t('auth.twoFactorTitle') }}</div>
            <div class="text-xs" :style="{ color: 'var(--nc-text-muted)' }">
              RFC 6238 TOTP (Google Authenticator, Authy, 1Password)
            </div>
          </div>
          <a-tag :color="authStore.user?.totp_enabled ? 'green' : 'default'">
            {{ authStore.user?.totp_enabled ? $t('common.enabled') : $t('common.disabled') }}
          </a-tag>
        </div>

        <div v-if="!authStore.user?.totp_enabled" class="space-y-3">
          <a-button v-if="!totpSetup" type="primary" :loading="loading2fa" @click="start2faSetup">
            {{ $t('auth.setup2fa') }}
          </a-button>

          <div
            v-else
            class="p-3 rounded-lg border space-y-2.5"
            :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--color-gray-50)' }"
          >
            <div>
              <div class="text-xs font-medium mb-1">{{ $t('auth.secretKey') }}</div>
              <code class="text-xs font-mono select-all break-all">{{ totpSetup.secret }}</code>
            </div>
            <div>
              <div class="text-xs font-medium mb-1">{{ $t('auth.otpAuthUri') }}</div>
              <code class="text-[11px] font-mono select-all break-all opacity-80">
                {{ totpSetup.otpauthUrl }}
              </code>
            </div>
            <div class="flex gap-2 pt-1">
              <a-input
                v-model:value="totpCode"
                :placeholder="$t('auth.totpCode')"
                maxlength="6"
              />
              <a-button type="primary" :loading="loading2fa" @click="confirm2fa">
                {{ $t('auth.verify2fa') }}
              </a-button>
            </div>
          </div>
        </div>

        <div v-else class="flex gap-2">
          <a-input
            v-model:value="totpCode"
            :placeholder="$t('auth.totpCode')"
            maxlength="6"
          />
          <a-button danger :loading="loading2fa" @click="turnOff2fa">
            {{ $t('auth.disable2fa') }}
          </a-button>
        </div>
      </div>
      </template>
    </div>
  </a-modal>
</template>

<script setup lang="ts">
import { message } from 'ant-design-vue';

const uiStore = useUiStore();
const authStore = useAuthStore();
const api = useApi();

const displayName = ref('');
const savingProfile = ref(false);
const loading2fa = ref(false);
const totpSetup = ref<{ secret: string; otpauthUrl: string } | null>(null);
const totpCode = ref('');

watch(
  () => uiStore.accountModalOpen,
  (open) => {
    if (open) {
      displayName.value = authStore.user?.display_name || '';
      totpSetup.value = null;
      totpCode.value = '';
    }
  },
);

async function saveProfile() {
  if (!displayName.value.trim()) return;
  savingProfile.value = true;
  try {
    const updated = await api.request<any>('/api/v1/auth/user/me', {
      method: 'PATCH',
      body: { display_name: displayName.value.trim() },
    });
    authStore.user = updated;
    message.success('Profile updated');
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Update failed');
  } finally {
    savingProfile.value = false;
  }
}

async function start2faSetup() {
  loading2fa.value = true;
  try {
    totpSetup.value = await authStore.setup2fa();
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Failed to initialize 2FA');
  } finally {
    loading2fa.value = false;
  }
}

async function confirm2fa() {
  loading2fa.value = true;
  try {
    await authStore.verify2fa(totpCode.value);
    totpSetup.value = null;
    totpCode.value = '';
    message.success('2FA enabled');
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Invalid 2FA code');
  } finally {
    loading2fa.value = false;
  }
}

async function turnOff2fa() {
  loading2fa.value = true;
  try {
    await authStore.disable2fa(totpCode.value);
    totpCode.value = '';
    message.success('2FA disabled');
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Invalid 2FA code');
  } finally {
    loading2fa.value = false;
  }
}
</script>
