<template>
  <div
    class="h-screen w-screen flex flex-col items-center justify-center p-6"
    :style="{ backgroundColor: 'var(--nc-bg-subtler)', color: 'var(--nc-text-primary)' }"
  >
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
        <h1 class="text-lg font-semibold m-0 pt-1">{{ $t('auth.createLocalAccount') }}</h1>
        <p class="text-xs m-0" :style="{ color: 'var(--nc-text-muted)' }">
          {{ $t('auth.subtitle') }}
        </p>
      </div>

      <form class="space-y-3.5" @submit.prevent="handleSubmit">
        <div>
          <label class="block text-xs font-medium mb-1">{{ $t('auth.displayName') }}</label>
          <a-input v-model:value="displayName" size="large" placeholder="Local Admin" required />
        </div>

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

        <a-alert v-if="errorMsg" type="error" :message="errorMsg" show-icon />

        <a-button
          type="primary"
          html-type="submit"
          size="large"
          block
          :loading="submitting"
          class="!bg-[#166EE1]"
        >
          {{ $t('auth.signUp') }}
        </a-button>
      </form>

      <div class="text-center text-xs" :style="{ color: 'var(--nc-text-muted)' }">
        <span>{{ $t('auth.hasAccount') }}</span>
        <NuxtLink to="/signin" class="ml-1 font-medium no-underline" :style="{ color: 'var(--at-blue)' }">
          {{ $t('auth.signIn') }}
        </NuxtLink>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { Globe, Moon, Sun } from 'lucide-vue-next';

const authStore = useAuthStore();
const router = useRouter();
const { locale, setLocale } = useI18n();

const displayName = ref('');
const email = ref('');
const password = ref('');
const submitting = ref(false);
const errorMsg = ref('');

onMounted(async () => {
  const mode = await authStore.fetchAuthMode();
  if (mode === 'local') {
    await authStore.fetchMe();
    await router.replace('/');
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
    const res = await authStore.signup({
      display_name: displayName.value,
      email: email.value,
      password: password.value,
      locale: (locale.value as 'en' | 'vi') || 'en',
    });
    await router.push(`/${res.defaultWorkspace.id}`);
  } catch (err: any) {
    errorMsg.value = err?.data?.message || err?.message || 'Sign up failed';
  } finally {
    submitting.value = false;
  }
}
</script>
