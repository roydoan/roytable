<template>
  <div class="h-full flex flex-col p-5 overflow-y-auto space-y-4 text-xs">
    <div class="flex items-center justify-between">
      <div>
        <h3 class="text-sm font-semibold m-0">{{ $t('phase4.rls.title') }}</h3>
        <p class="opacity-65 m-0 mt-0.5">{{ $t('phase4.rls.desc') }}</p>
      </div>
      <a-tag color="purple" class="!m-0">$currentUser · $currentUserTeams</a-tag>
    </div>

    <!-- New RLS Policy Form -->
    <div
      class="p-3.5 rounded-xl border space-y-3"
      :style="{ borderColor: 'var(--nc-border-subtle)' }"
    >
      <div class="grid grid-cols-2 md:grid-cols-4 gap-2">
        <div>
          <label class="block opacity-70 mb-0.5">{{ $t('phase4.rls.policyName') }}</label>
          <a-input
            v-model:value="draft.name"
            size="small"
            :placeholder="$t('toolsCleanup.rlsPolicyPlaceholder')"
          />
        </div>
        <div>
          <label class="block opacity-70 mb-0.5">{{ $t('phase4.rls.action') }}</label>
          <a-select v-model:value="draft.action" size="small" style="width: 100%">
            <a-select-option value="read">{{ $t('toolsCleanup.rlsActionRead') }}</a-select-option>
            <a-select-option value="create">{{ $t('toolsCleanup.rlsActionCreate') }}</a-select-option>
            <a-select-option value="update">{{ $t('toolsCleanup.rlsActionUpdate') }}</a-select-option>
            <a-select-option value="delete">{{ $t('toolsCleanup.rlsActionDelete') }}</a-select-option>
          </a-select>
        </div>
        <div>
          <label class="block opacity-70 mb-0.5">{{ $t('phase4.acl.subjectType') }}</label>
          <a-select v-model:value="draft.subject_type" size="small" style="width: 100%">
            <a-select-option value="role">{{ $t('cleanup.rls.role') }}</a-select-option>
            <a-select-option value="team">{{ $t('cleanup.rls.team') }}</a-select-option>
            <a-select-option value="user">{{ $t('cleanup.rls.userId') }}</a-select-option>
          </a-select>
        </div>
        <div>
          <label class="block opacity-70 mb-0.5">{{ $t('phase4.acl.subject') }}</label>
          <a-select
            v-if="draft.subject_type === 'role'"
            v-model:value="draft.subject_id"
            size="small"
            style="width: 100%"
          >
            <a-select-option value="editor">{{ $t('toolsCleanup.rlsRoleEditor') }}</a-select-option>
            <a-select-option value="commenter">{{ $t('toolsCleanup.rlsRoleCommenter') }}</a-select-option>
            <a-select-option value="viewer">{{ $t('toolsCleanup.rlsRoleViewer') }}</a-select-option>
            <a-select-option value="creator">{{ $t('toolsCleanup.rlsRoleCreator') }}</a-select-option>
          </a-select>
          <a-select
            v-else-if="draft.subject_type === 'team'"
            v-model:value="draft.subject_id"
            size="small"
            style="width: 100%"
          >
            <a-select-option v-for="t in teams" :key="t.id" :value="t.id">
              {{ t.name }}
            </a-select-option>
          </a-select>
          <a-input v-else v-model:value="draft.subject_id" size="small" placeholder="usr_..." />
        </div>
      </div>

      <div class="grid grid-cols-3 gap-2">
        <div>
          <label class="block opacity-70 mb-0.5">{{ $t('fields.fieldName') }}</label>
          <a-select v-model:value="ruleField" size="small" style="width: 100%">
            <a-select-option v-for="f in fields" :key="f.id" :value="f.title">
              {{ f.title }}
            </a-select-option>
          </a-select>
        </div>
        <div>
          <label class="block opacity-70 mb-0.5">{{ $t('phase4.rls.operator') }}</label>
          <a-select v-model:value="ruleOp" size="small" style="width: 100%">
            <a-select-option value="eq">{{ $t('toolsCleanup.rlsOpEq') }}</a-select-option>
            <a-select-option value="neq">{{ $t('toolsCleanup.rlsOpNeq') }}</a-select-option>
            <a-select-option value="in">{{ $t('toolsCleanup.rlsOpIn') }}</a-select-option>
            <a-select-option value="like">{{ $t('toolsCleanup.rlsOpLike') }}</a-select-option>
            <a-select-option value="isNotBlank">{{ $t('toolsCleanup.rlsOpNotBlank') }}</a-select-option>
          </a-select>
        </div>
        <div>
          <label class="block opacity-70 mb-0.5">{{ $t('phase4.rls.valueOrToken') }}</label>
          <a-input
            v-model:value="ruleValue"
            size="small"
            :placeholder="$t('toolsCleanup.rlsValuePlaceholder')"
          />
        </div>
      </div>

      <div class="flex items-center justify-between pt-1">
        <div class="flex gap-1.5">
          <a-button size="small" @click="ruleValue = '$currentUser'">{{ $t('cleanup.rls.useCurrentUser') }}</a-button>
          <a-button size="small" @click="ruleValue = '$currentUserTeams'; ruleOp = 'in'">
            {{ $t('cleanup.rls.useCurrentUserTeams') }}
          </a-button>
        </div>
        <a-button size="small" type="primary" :loading="saving" @click="createPolicy">
          + {{ $t('phase4.rls.addPolicy') }}
        </a-button>
      </div>
    </div>

    <!-- Active RLS Policies -->
    <div class="space-y-2">
      <div class="font-semibold">{{ $t('phase4.rls.policies') }} ({{ policies.length }})</div>
      <div v-if="policies.length === 0" class="opacity-60 py-6 text-center">{{ $t('common.empty') }}</div>
      <div
        v-for="p in policies"
        :key="p.id"
        class="p-3 rounded-lg border flex items-center justify-between gap-2"
        :style="{ borderColor: 'var(--nc-border-subtle)' }"
      >
        <div class="space-y-0.5">
          <div class="font-semibold flex items-center gap-1.5">
            <span>{{ p.name }}</span>
            <a-tag color="purple">{{ p.action }}</a-tag>
            <a-tag>{{ p.subject_type }}: {{ p.subject_id }}</a-tag>
          </div>
          <div class="font-mono text-[11px] opacity-70">
            {{ JSON.stringify(p.filter_tree_json?.rules || []) }}
          </div>
        </div>
        <div class="flex items-center gap-2">
          <a-switch
            size="small"
            :checked="p.is_enabled"
            @change="(v: any) => togglePolicy(p.id, Boolean(v))"
          />
          <a-button size="small" danger type="text" @click="deletePolicy(p.id)">
            {{ $t('common.delete') }}
          </a-button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { PermissionSubjectType, RlsAction, RlsOp, RlsPolicyDto, TeamDto } from '@nc/shared';
import { message } from 'ant-design-vue';

const api = useApi();
const baseStore = useBaseStore();
const route = useRoute();
const { t } = useI18n();

const policies = ref<RlsPolicyDto[]>([]);
const teams = ref<TeamDto[]>([]);
const saving = ref(false);

const fields = computed(() => baseStore.activeTable?.fields || []);

const draft = reactive<{
  name: string;
  action: RlsAction;
  subject_type: PermissionSubjectType;
  subject_id: string;
}>({
  name: t('toolsCleanup.rlsDefaultPolicy'),
  action: 'read',
  subject_type: 'role',
  subject_id: 'editor',
});

const ruleField = ref('');
const ruleOp = ref<RlsOp>('eq');
const ruleValue = ref('$currentUser');

watch(
  () => fields.value,
  () => {
    if (!ruleField.value && fields.value[0]) ruleField.value = fields.value[0].title;
  },
  { immediate: true },
);

async function load() {
  const tid = baseStore.activeTable?.id;
  const wid = String(route.params.wid || '');
  if (!tid) return;
  const [pols, teamRes] = await Promise.all([
    api.request<RlsPolicyDto[]>(`/api/v1/tables/${tid}/rls-policies`),
    wid ? api.request<{ teams: TeamDto[] }>(`/api/v1/workspaces/${wid}/teams`).catch(() => ({ teams: [] })) : Promise.resolve({ teams: [] }),
  ]);
  policies.value = pols || [];
  teams.value = teamRes.teams || [];
}

async function createPolicy() {
  const tid = baseStore.activeTable?.id;
  if (!tid || !ruleField.value) return;
  saving.value = true;
  try {
    await api.request(`/api/v1/tables/${tid}/rls-policies`, {
      method: 'POST',
      body: {
        ...draft,
        filter_tree_json: {
          logicalOp: 'and',
          rules: [{ field: ruleField.value, op: ruleOp.value, value: ruleValue.value }],
        },
        is_enabled: true,
      },
    });
    await load();
    message.success(t('toolsCleanup.rlsCreated'));
  } catch (err: any) {
    message.error(err?.data?.message || t('toolsCleanup.rlsCreateFailed'));
  } finally {
    saving.value = false;
  }
}

async function togglePolicy(id: string, is_enabled: boolean) {
  await api.request(`/api/v1/rls-policies/${id}`, { method: 'PATCH', body: { is_enabled } });
  await load();
}

async function deletePolicy(id: string) {
  await api.request(`/api/v1/rls-policies/${id}`, { method: 'DELETE' });
  await load();
}

watch(() => baseStore.activeTable?.id, load, { immediate: true });
</script>
