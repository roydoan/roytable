<template>
  <div
    class="min-h-screen p-6"
    :style="{
      backgroundColor: 'var(--nc-bg-subtler)',
      color: 'var(--nc-text-primary)',
    }"
  >
    <div class="max-w-6xl mx-auto space-y-6">
      <header class="flex items-center justify-between">
        <div class="space-y-0.5">
          <h1 class="text-xl font-bold m-0">{{ $t('phase4.admin.title') }}</h1>
          <p class="text-xs opacity-65 m-0">{{ $t('phase4.admin.subtitle') }}</p>
        </div>
        <div class="flex items-center gap-2">
          <NuxtLink to="/">
            <a-button size="small">← {{ $t('workspace.home') }}</a-button>
          </NuxtLink>
        </div>
      </header>

      <!-- Overview Metric Cards -->
      <div v-if="overview" class="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div
          v-for="card in metricCards"
          :key="card.label"
          class="p-4 rounded-[6px] border"
          :style="{
            backgroundColor: 'var(--nc-bg-elevated)',
            borderColor: 'var(--nc-border-subtle)',
            boxShadow: 'var(--elevation-low)',
          }"
        >
          <div class="text-xs opacity-65">{{ card.label }}</div>
          <div class="text-2xl font-bold mt-1">{{ card.value }}</div>
        </div>
      </div>

      <a-tabs v-model:activeKey="tab">
        <a-tab-pane key="users" :tab="$t('phase4.admin.usersTab')">
          <div
            class="rounded-[6px] border overflow-hidden"
            :style="{
              backgroundColor: 'var(--nc-bg-elevated)',
              borderColor: 'var(--nc-border-subtle)',
              boxShadow: 'var(--elevation-low)',
            }"
          >
            <div
              v-for="u in users"
              :key="u.id"
              class="px-4 py-3 border-b last:border-b-0 flex items-center justify-between text-xs"
              :style="{ borderColor: 'var(--nc-border-subtle)' }"
            >
              <div>
                <div class="font-semibold text-sm">{{ u.display_name }}</div>
                <div class="opacity-65">{{ u.email }}</div>
              </div>
              <div class="flex items-center gap-3">
                <a-tag v-if="u.is_super_admin" color="purple">Super-Admin</a-tag>
                <a-switch
                  size="small"
                  :checked="u.is_super_admin"
                  :disabled="u.id === authStore.user?.id"
                  @change="(v: any) => toggleSuperAdmin(u.id, Boolean(v))"
                />
              </div>
            </div>
          </div>
        </a-tab-pane>

        <a-tab-pane key="workspaces" :tab="$t('phase4.admin.workspacesTab')">
          <div
            class="rounded-[6px] border overflow-hidden"
            :style="{
              backgroundColor: 'var(--nc-bg-elevated)',
              borderColor: 'var(--nc-border-subtle)',
              boxShadow: 'var(--elevation-low)',
            }"
          >
            <div
              v-for="w in workspaces"
              :key="w.id"
              class="px-4 py-3 border-b last:border-b-0 flex items-center justify-between text-xs"
              :style="{ borderColor: 'var(--nc-border-subtle)' }"
            >
              <div>
                <div class="font-semibold text-sm">{{ w.title }}</div>
                <div class="font-mono opacity-65">{{ w.id }}</div>
              </div>
              <div class="flex gap-2">
                <a-tag color="blue">{{ w.bases_count }} {{ $t('cleanup.admin.basesUnit') }}</a-tag>
                <a-tag>{{ w.members_count }} {{ $t('cleanup.admin.membersUnit') }}</a-tag>
              </div>
            </div>
          </div>
        </a-tab-pane>

        <a-tab-pane key="audits" :tab="$t('phase4.audit.title')">
          <div
            class="rounded-xl border overflow-x-auto"
            :style="{ backgroundColor: 'var(--nc-bg-elevated)', borderColor: 'var(--nc-border-subtle)' }"
          >
            <table class="w-full text-left border-collapse text-xs">
              <thead>
                <tr :style="{ backgroundColor: 'var(--nc-grid-header-bg)' }">
                  <th class="px-3 py-2 border-b" :style="{ borderColor: 'var(--nc-grid-line)' }">{{ $t('phase4.audit.colTime') }}</th>
                  <th class="px-3 py-2 border-b" :style="{ borderColor: 'var(--nc-grid-line)' }">{{ $t('phase4.audit.colCategory') }}</th>
                  <th class="px-3 py-2 border-b" :style="{ borderColor: 'var(--nc-grid-line)' }">{{ $t('phase4.audit.colAction') }}</th>
                  <th class="px-3 py-2 border-b" :style="{ borderColor: 'var(--nc-grid-line)' }">{{ $t('phase4.audit.colActor') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="a in audits"
                  :key="a.id"
                  class="border-b"
                  :style="{ borderColor: 'var(--nc-grid-line)' }"
                >
                  <td class="px-3 py-2 whitespace-nowrap opacity-70">{{ new Date(a.created_at).toLocaleString() }}</td>
                  <td class="px-3 py-2"><a-tag class="!m-0">{{ a.category }}</a-tag></td>
                  <td class="px-3 py-2 font-mono">{{ a.action }}</td>
                  <td class="px-3 py-2">{{ a.actor_email || a.actor_id || 'system' }}</td>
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
import type { AuditLogDto, SuperAdminOverviewDto } from '@nc/shared';
import { message } from 'ant-design-vue';

const api = useApi();
const authStore = useAuthStore();
const router = useRouter();

const tab = ref('users');
const overview = ref<SuperAdminOverviewDto | null>(null);
const users = ref<any[]>([]);
const workspaces = ref<any[]>([]);
const audits = ref<AuditLogDto[]>([]);

const { t } = useI18n();

const metricCards = computed(() => {
  if (!overview.value) return [];
  const c = overview.value.counts;
  return [
    { label: t('cleanup.admin.usersUnlimited'), value: c.users },
    { label: t('cleanup.admin.workspaces'), value: c.workspaces },
    { label: t('cleanup.admin.bases'), value: c.bases },
    { label: t('cleanup.admin.externalSources'), value: c.externalDataSources },
  ];
});

async function load() {
  const user = authStore.initialized ? authStore.user : await authStore.fetchMe();
  if (!user) return router.replace('/signin');
  if (!user.is_super_admin) {
    message.error('Super-Admin access required');
    return router.replace('/');
  }
  const [ov, uList, wsList, audRes] = await Promise.all([
    api.request<SuperAdminOverviewDto>('/api/v1/admin/overview'),
    api.request<any[]>('/api/v1/admin/users'),
    api.request<any[]>('/api/v1/admin/workspaces'),
    api.request<{ list: AuditLogDto[] }>('/api/v1/admin/audit-logs?limit=50'),
  ]);
  overview.value = ov;
  users.value = uList || [];
  workspaces.value = wsList || [];
  audits.value = audRes.list || [];
}

async function toggleSuperAdmin(userId: string, is_super_admin: boolean) {
  await api.request(`/api/v1/admin/users/${userId}`, {
    method: 'PATCH',
    body: { is_super_admin },
  });
  await load();
  message.success('Updated user admin role');
}

onMounted(load);
</script>
