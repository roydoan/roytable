<template>
  <div
    class="h-screen w-screen flex flex-col items-center justify-center p-6"
    :style="{ backgroundColor: 'var(--nc-bg-subtler)', color: 'var(--nc-text-primary)' }"
  >
    <!-- Top-right quick theme & EN/VI toggle -->
    <div class="fixed top-4 right-5 flex items-center gap-2">
      <button type="button" class="nc-toolbar-btn" @click="toggleLang">
        <Globe class="w-4 h-4" />
        <span class="uppercase text-xs">{{ locale }}</span>
      </button>
      <button type="button" class="nc-icon-btn" @click="toggleTheme">
        <Sun v-if="authStore.resolvedDark" class="w-4 h-4" />
        <Moon v-else class="w-4 h-4" />
      </button>
    </div>

    <div
      class="w-full max-w-[400px] rounded-[8px] p-7 border space-y-5"
      :style="{
        backgroundColor: 'var(--nc-bg-elevated)',
        borderColor: 'var(--nc-border-subtle)',
        boxShadow: 'var(--elevation-medium)',
      }"
    >
      <div class="text-center space-y-1.5">
        <img
          src="/logo.png"
          alt="RoyTable"
          class="w-16 h-16 rounded-[12px] mx-auto object-contain bg-white border shadow-sm"
          :style="{ borderColor: 'var(--nc-border-subtle)' }"
        />
        <h1 class="text-lg font-semibold m-0 pt-1">{{ $t('auth.welcomeBack') }}</h1>
        <p class="text-xs m-0" :style="{ color: 'var(--nc-text-muted)' }">
          {{ $t('auth.subtitle') }}
        </p>
      </div>

      <form class="space-y-3.5" @submit.prevent="handleSubmit">
        <div>
          <label class="block text-xs font-medium mb-1">{{ $t('auth.email') }}</label>
          <a-input
            v-model:value="email"
            type="email"
            size="large"
            placeholder="admin@local.erp"
            required
          />
        </div>

        <div>
          <label class="block text-xs font-medium mb-1">{{ $t('auth.password') }}</label>
          <a-input-password v-model:value="password" size="large" required />
        </div>

        <div v-if="requires2fa">
          <label class="block text-xs font-medium mb-1">{{ $t('auth.totpCode') }}</label>
          <a-input
            v-model:value="totpCode"
            size="large"
            maxlength="6"
            placeholder="123456"
            required
          />
          <p class="text-[11px] mt-1 mb-0" :style="{ color: 'var(--nc-text-muted)' }">
            {{ $t('auth.twoFactorPrompt') }}
          </p>
        </div>

        <a-alert v-if="errorMsg" type="error" :message="errorMsg" show-icon />

        <a-button
          type="primary"
          html-type="submit"
          size="large"
          block
          :loading="submitting"
          class="!bg-[#166EE1]"
        >
          {{ $t('auth.signIn') }}
        </a-button>
      </form>

      <div class="text-center text-xs" :style="{ color: 'var(--nc-text-muted)' }">
        <span>{{ $t('auth.noAccount') }}</span>
        <NuxtLink to="/signup" class="ml-1 font-medium no-underline" :style="{ color: 'var(--at-blue)' }">
          {{ $t('auth.signUp') }}
        </NuxtLink>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { Globe, Moon, Sun } from 'lucide-vue-next';

const authStore = useAuthStore();
const workspaceStore = useWorkspaceStore();
const router = useRouter();
const { locale, setLocale } = useI18n();

const email = ref('');
const password = ref('');
const totpCode = ref('');
const requires2fa = ref(false);
const submitting = ref(false);
const errorMsg = ref('');

onMounted(async () => {
  const mode = await authStore.fetchAuthMode();
  if (mode === 'local') {
    const profile = await authStore.fetchMe();
    if (profile || authStore.isLocalMode) {
      await router.replace('/');
    }
  }
});

async function toggleLang() {
  const next = locale.value === 'en' ? 'vi' : 'en';
  authStore.setLocalePreference(next, false);
  await setLocale(next);
}

function toggleTheme() {
  authStore.setTheme(authStore.resolvedDark ? 'light' : 'dark', false);
}

async function handleSubmit() {
  errorMsg.value = '';
  submitting.value = true;
  try {
    const res = await authStore.signin({
      email: email.value,
      password: password.value,
      totpCode: requires2fa.value ? totpCode.value : undefined,
    });

    if (res.requires2fa) {
      requires2fa.value = true;
      return;
    }

    const list = await workspaceStore.fetchWorkspaces();
    if (list.length > 0) {
      await router.push(`/${list[0].id}`);
    } else {
      await router.push('/');
    }
  } catch (err: any) {
    errorMsg.value = err?.data?.message || err?.message || 'Sign in failed';
  } finally {
    submitting.value = false;
  }
}
</script>
