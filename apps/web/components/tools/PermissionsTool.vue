<template>
  <div class="h-full flex flex-col p-5 overflow-y-auto space-y-4 text-xs">
    <div class="flex items-center justify-between">
      <div>
        <h3 class="text-sm font-semibold m-0">{{ $t('phase4.acl.title') }}</h3>
        <p class="opacity-65 m-0 mt-0.5">{{ $t('phase4.acl.desc') }}</p>
      </div>
    </div>

    <!-- Upsert ACL Rule Form -->
    <div
      class="p-3.5 rounded-xl border space-y-3"
      :style="{ borderColor: 'var(--nc-border-subtle)' }"
    >
      <div class="grid grid-cols-2 md:grid-cols-4 gap-2">
        <div>
          <label class="block opacity-70 mb-0.5">{{ $t('phase4.acl.resourceType') }}</label>
          <a-select v-model:value="draft.resource_type" size="small" style="width: 100%">
            <a-select-option value="table">Table</a-select-option>
            <a-select-option value="field">Field</a-select-option>
            <a-select-option value="view">View</a-select-option>
            <a-select-option value="dashboard">Dashboard</a-select-option>
            <a-select-option value="document">Document</a-select-option>
          </a-select>
        </div>

        <div>
          <label class="block opacity-70 mb-0.5">{{ $t('phase4.acl.targetResource') }}</label>
          <a-select
            v-if="draft.resource_type === 'field'"
            v-model:value="draft.resource_id"
            size="small"
            style="width: 100%"
          >
            <a-select-option v-for="f in fields" :key="f.id" :value="f.id">
              {{ f.title }}
            </a-select-option>
          </a-select>
          <a-select
            v-else-if="draft.resource_type === 'view'"
            v-model:value="draft.resource_id"
            size="small"
            style="width: 100%"
          >
            <a-select-option v-for="v in views" :key="v.id" :value="v.id">
              {{ v.title }}
            </a-select-option>
          </a-select>
          <a-input
            v-else
            v-model:value="draft.resource_id"
            size="small"
            :placeholder="activeTable?.id || 'Resource ID'"
          />
        </div>

        <div>
          <label class="block opacity-70 mb-0.5">{{ $t('phase4.acl.subjectType') }}</label>
          <a-select v-model:value="draft.subject_type" size="small" style="width: 100%">
            <a-select-option value="role">Role</a-select-option>
            <a-select-option value="team">Team</a-select-option>
            <a-select-option value="user">User ID</a-select-option>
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
            <a-select-option value="creator">creator</a-select-option>
            <a-select-option value="editor">editor</a-select-option>
            <a-select-option value="commenter">commenter</a-select-option>
            <a-select-option value="viewer">viewer</a-select-option>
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

      <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div class="flex flex-wrap items-center gap-3">
          <a-checkbox v-model:checked="draft.can_view">{{ $t('phase4.acl.canView') }}</a-checkbox>
          <a-checkbox v-model:checked="draft.can_create">{{ $t('phase4.acl.canCreate') }}</a-checkbox>
          <a-checkbox v-model:checked="draft.can_edit">{{ $t('phase4.acl.canEdit') }}</a-checkbox>
          <a-checkbox v-model:checked="draft.can_delete">{{ $t('phase4.acl.canDelete') }}</a-checkbox>
          <a-checkbox v-model:checked="draft.can_export">{{ $t('phase4.acl.canExport') }}</a-checkbox>
        </div>
        <a-button size="small" type="primary" :loading="saving" @click="saveRule">
          {{ $t('common.save') }}
        </a-button>
      </div>
    </div>

    <!-- Active ACL Rules List -->
    <div class="space-y-2">
      <div class="font-semibold">{{ $t('phase4.acl.activeRules') }} ({{ rules.length }})</div>
      <div v-if="rules.length === 0" class="opacity-60 py-6 text-center">{{ $t('common.empty') }}</div>
      <div
        v-for="r in rules"
        :key="r.id"
        class="p-2.5 rounded-lg border flex items-center justify-between gap-2"
        :style="{ borderColor: 'var(--nc-border-subtle)' }"
      >
        <div class="space-y-0.5 min-w-0">
          <div class="font-medium">
            <a-tag color="blue">{{ r.resource_type }}</a-tag>
            <span>{{ resourceLabel(r.resource_type, r.resource_id) }}</span>
            <span class="opacity-60 mx-1">→</span>
            <a-tag>{{ r.subject_type }}: {{ subjectLabel(r.subject_type, r.subject_id) }}</a-tag>
          </div>
          <div class="text-[11px] opacity-70 flex gap-2">
            <span>View: {{ r.can_view ? '✓' : '✕' }}</span>
            <span>Create: {{ r.can_create ? '✓' : '✕' }}</span>
            <span>Edit: {{ r.can_edit ? '✓' : '✕' }}</span>
            <span>Delete: {{ r.can_delete ? '✓' : '✕' }}</span>
            <span>Export: {{ r.can_export ? '✓' : '✕' }}</span>
          </div>
        </div>
        <a-button size="small" danger type="text" @click="removeRule(r.id)">
          {{ $t('common.delete') }}
        </a-button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { PermissionResourceType, PermissionRuleDto, PermissionSubjectType, TeamDto } from '@nc/shared';
import { message } from 'ant-design-vue';

const api = useApi();
const baseStore = useBaseStore();
const route = useRoute();

const rules = ref<PermissionRuleDto[]>([]);
const teams = ref<TeamDto[]>([]);
const saving = ref(false);

const activeTable = computed(() => baseStore.activeTable);
const fields = computed(() => activeTable.value?.fields || []);
const views = computed(() => activeTable.value?.views || []);

const draft = reactive<{
  resource_type: PermissionResourceType;
  resource_id: string;
  subject_type: PermissionSubjectType;
  subject_id: string;
  can_view: boolean;
  can_create: boolean;
  can_edit: boolean;
  can_delete: boolean;
  can_export: boolean;
}>({
  resource_type: 'field',
  resource_id: '',
  subject_type: 'role',
  subject_id: 'editor',
  can_view: true,
  can_create: false,
  can_edit: false,
  can_delete: false,
  can_export: false,
});

watch(
  () => [draft.resource_type, activeTable.value?.id],
  () => {
    if (draft.resource_type === 'table') draft.resource_id = activeTable.value?.id || '';
    else if (draft.resource_type === 'field') draft.resource_id = fields.value[0]?.id || '';
    else if (draft.resource_type === 'view') draft.resource_id = views.value[0]?.id || '';
  },
  { immediate: true },
);

function resourceLabel(type: string, id: string) {
  if (type === 'field') return fields.value.find((f) => f.id === id)?.title || id;
  if (type === 'view') return views.value.find((v) => v.id === id)?.title || id;
  if (type === 'table') return baseStore.tables.find((t) => t.id === id)?.title || id;
  return id;
}

function subjectLabel(type: string, id: string) {
  if (type === 'team') return teams.value.find((t) => t.id === id)?.name || id;
  return id;
}

async function load() {
  const bid = String(route.params.bid || '');
  const wid = String(route.params.wid || '');
  if (!bid) return;
  const [permRes, teamRes] = await Promise.all([
    api.request<PermissionRuleDto[]>(`/api/v1/bases/${bid}/permissions`),
    wid ? api.request<{ teams: TeamDto[] }>(`/api/v1/workspaces/${wid}/teams`).catch(() => ({ teams: [] })) : Promise.resolve({ teams: [] }),
  ]);
  rules.value = permRes || [];
  teams.value = teamRes.teams || [];
}

async function saveRule() {
  const bid = String(route.params.bid || '');
  if (!bid || !draft.resource_id || !draft.subject_id) return;
  saving.value = true;
  try {
    await api.request(`/api/v1/bases/${bid}/permissions`, {
      method: 'POST',
      body: { ...draft },
    });
    await load();
    message.success('Permission rule saved');
  } catch (err: any) {
    message.error(err?.data?.message || 'Failed to save rule');
  } finally {
    saving.value = false;
  }
}

async function removeRule(id: string) {
  await api.request(`/api/v1/permissions/${id}`, { method: 'DELETE' });
  await load();
}

onMounted(load);
</script>
