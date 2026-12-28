import { defineStore } from 'pinia';
import type { LocaleCode, ThemeMode, UserProfile } from '@nc/shared';

export const useAuthStore = defineStore('auth', () => {
  const token = ref<string | null>(
    import.meta.client ? localStorage.getItem('nc_jwt_token') : null,
  );
  const user = ref<UserProfile | null>(null);
  const themeMode = ref<ThemeMode>(
    (import.meta.client ? (localStorage.getItem('nc_theme') as ThemeMode) : null) || 'dark',
  );
  const resolvedDark = ref<boolean>(false);
  const locale = ref<LocaleCode>(
    (import.meta.client ? (localStorage.getItem('nc_locale') as LocaleCode) : null) || 'en',
  );
  const initialized = ref(false);
  const loading = ref(false);
  const authMode = ref<'local' | 'team'>('team');
  const authModeLoaded = ref(false);
  const lastAuthError = ref<'none' | 'unauthorized' | 'transient'>('none');

  function getHttpStatus(err: any): number | undefined {
    return err?.statusCode ?? err?.status ?? err?.response?.status ?? undefined;
  }

  function isTransientAuthError(err: any): boolean {
    const status = getHttpStatus(err);
    if (status === 401 || status === 403) return false;
    if (status === 502 || status === 503 || status === 504) return true;
    const msg = String(err?.message || err?.cause?.code || err?.code || '').toUpperCase();
    if (
      msg.includes('ECONNREFUSED') ||
      msg.includes('FETCH FAILED') ||
      msg.includes('FAILED TO FETCH') ||
      msg.includes('NETWORKERROR') ||
      msg.includes('ECONNRESET') ||
      msg.includes('ETIMEDOUT') ||
      status === undefined
    ) {
      return true;
    }
    return false;
  }

  async function retryOnTransient<T>(fn: () => Promise<T>, maxRetries = 5): Promise<T> {
    const backoffs = [400, 500, 600, 700, 700];
    let lastErr: any;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        return await fn();
      } catch (err: any) {
        lastErr = err;
        if (!isTransientAuthError(err) || attempt === maxRetries) {
          throw err;
        }
        await new Promise((r) => setTimeout(r, backoffs[attempt] ?? 700));
      }
    }
    throw lastErr;
  }

  async function fetchAuthMode(): Promise<'local' | 'team'> {
    if (authModeLoaded.value) return authMode.value;
    const api = useApi();
    try {
      const res = await retryOnTransient(
        () => api.request<{ mode: 'local' | 'team'; autoLogin: boolean }>('/api/v1/auth/mode'),
        5,
      );
      authMode.value = res?.mode === 'local' ? 'local' : 'team';
      authModeLoaded.value = true;
      lastAuthError.value = 'none';
      return authMode.value;
    } catch (err: any) {
      // Keep authModeLoaded = false on transient network error so a retry works once API finishes booting
      lastAuthError.value = isTransientAuthError(err) ? 'transient' : 'unauthorized';
      return authMode.value;
    }
  }

  async function fetchMe() {
    const mode = await fetchAuthMode();
    if (!authModeLoaded.value && lastAuthError.value === 'transient') {
      // API is temporarily unreachable; keep token intact and avoid falsely treating as 401
      initialized.value = false;
      return null;
    }
    if (mode !== 'local' && !token.value) {
      user.value = null;
      lastAuthError.value = 'unauthorized';
      initialized.value = true;
      return null;
    }
    loading.value = true;
    try {
      const api = useApi();
      let profile: UserProfile;
      try {
        profile = await retryOnTransient(() => api.request<UserProfile>('/api/v1/auth/user/me'), 5);
      } catch (err: any) {
        const status = getHttpStatus(err);
        // In local mode, clear any stale JWT in localStorage on 401 and retry without Authorization header
        if (mode === 'local' && status === 401 && token.value) {
          setToken(null);
          profile = await retryOnTransient(() => api.request<UserProfile>('/api/v1/auth/user/me'), 3);
        } else {
          throw err;
        }
      }
      user.value = profile;
      lastAuthError.value = 'none';
      if (profile.theme) setTheme(profile.theme, false);
      if (profile.locale) setLocalePreference(profile.locale, false);
      initialized.value = true;
      return profile;
    } catch (err: any) {
      const status = getHttpStatus(err);
      if (status === 401) {
        setToken(null);
        user.value = null;
        lastAuthError.value = 'unauthorized';
        initialized.value = true;
      } else {
        // Transient failure while warming up: preserve token & allow retry
        lastAuthError.value = 'transient';
      }
      return null;
    } finally {
      loading.value = false;
    }
  }

  const isLocalMode = computed(() => authMode.value === 'local');
  const isAuthenticated = computed(() => Boolean(user.value && (isLocalMode.value || token.value)));

  const userInitials = computed(() => {
    const name = user.value?.display_name || user.value?.email || 'RT';
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  });

  function applyThemeDom(mode: ThemeMode) {
    if (!import.meta.client) return;
    let isDark = mode === 'dark';
    if (mode === 'system') {
      isDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    resolvedDark.value = isDark;
    const html = document.documentElement;
    if (isDark) {
      html.classList.add('dark');
      html.setAttribute('theme', 'dark');
    } else {
      html.classList.remove('dark');
      html.removeAttribute('theme');
    }
  }

  function setTheme(mode: ThemeMode, syncRemote = true) {
    themeMode.value = mode;
    if (import.meta.client) {
      localStorage.setItem('nc_theme', mode);
    }
    applyThemeDom(mode);
    if (syncRemote && (token.value || isLocalMode.value)) {
      const api = useApi();
      api.request('/api/v1/auth/user/me', { method: 'PATCH', body: { theme: mode } }).catch(() => {});
    }
  }

  function setLocalePreference(nextLocale: LocaleCode, syncRemote = true) {
    locale.value = nextLocale;
    if (import.meta.client) {
      localStorage.setItem('nc_locale', nextLocale);
    }
    if (syncRemote && (token.value || isLocalMode.value)) {
      const api = useApi();
      api
        .request('/api/v1/auth/user/me', { method: 'PATCH', body: { locale: nextLocale } })
        .catch(() => {});
    }
  }

  function setToken(nextToken: string | null) {
    token.value = nextToken;
    if (import.meta.client) {
      if (nextToken) {
        localStorage.setItem('nc_jwt_token', nextToken);
      } else {
        localStorage.removeItem('nc_jwt_token');
      }
    }
  }

  async function signup(payload: {
    email: string;
    password: string;
    display_name?: string;
    locale?: LocaleCode;
  }) {
    const api = useApi();
    const res = await api.request<{
      token: string;
      user: UserProfile;
      defaultWorkspace: { id: string };
      defaultBase: { id: string };
    }>('/api/v1/auth/signup', {
      method: 'POST',
      body: payload,
    });
    setToken(res.token);
    user.value = res.user;
    initialized.value = true;
    return res;
  }

  async function signin(payload: { email: string; password: string; totpCode?: string }) {
    const api = useApi();
    const res = await api.request<{
      requires2fa?: boolean;
      token?: string;
      user?: UserProfile;
    }>('/api/v1/auth/signin', {
      method: 'POST',
      body: payload,
    });
    if (res.token && res.user) {
      setToken(res.token);
      user.value = res.user;
      if (res.user.theme) setTheme(res.user.theme, false);
      if (res.user.locale) setLocalePreference(res.user.locale, false);
      initialized.value = true;
    }
    return res;
  }

  async function signout() {
    const api = useApi();
    try {
      await api.request('/api/v1/auth/signout', { method: 'POST' });
    } catch {
      // ignore network errors on signout
    }
    setToken(null);
    user.value = null;
  }

  async function setup2fa() {
    const api = useApi();
    return api.request<{ secret: string; otpauthUrl: string; totp_enabled: boolean }>(
      '/api/v1/auth/2fa/setup',
      { method: 'POST' },
    );
  }

  async function verify2fa(code: string) {
    const api = useApi();
    const res = await api.request<{ enabled: boolean; user: UserProfile }>(
      '/api/v1/auth/2fa/verify',
      { method: 'POST', body: { code } },
    );
    user.value = res.user;
    return res;
  }

  async function disable2fa(code: string) {
    const api = useApi();
    const res = await api.request<{ enabled: boolean; user: UserProfile }>(
      '/api/v1/auth/2fa/disable',
      { method: 'POST', body: { code } },
    );
    user.value = res.user;
    return res;
  }

  return {
    token,
    user,
    themeMode,
    resolvedDark,
    locale,
    initialized,
    loading,
    authMode,
    lastAuthError,
    isLocalMode,
    isAuthenticated,
    userInitials,
    applyThemeDom,
    setTheme,
    setLocalePreference,
    fetchAuthMode,
    fetchMe,
    signup,
    signin,
    signout,
    setup2fa,
    verify2fa,
    disable2fa,
  };
});
