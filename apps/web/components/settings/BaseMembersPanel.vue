<template>
  <div class="space-y-4 text-xs">
    <div class="space-y-1">
      <div class="font-semibold text-sm">{{ $t('phase4.baseMembers.title') }}</div>
      <div class="opacity-65">{{ $t('phase4.baseMembers.desc') }}</div>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-3 gap-2">
      <a-input v-model:value="email" size="small" :placeholder="$t('workspace.memberEmail')" />
      <a-select v-model:value="role" size="small">
        <a-select-option value="owner">Owner</a-select-option>
        <a-select-option value="creator">Creator</a-select-option>
        <a-select-option value="editor">Editor</a-select-option>
        <a-select-option value="commenter">Commenter</a-select-option>
        <a-select-option value="viewer">Viewer</a-select-option>
      </a-select>
      <a-button size="small" type="primary" @click="addUser">
        + {{ $t('phase4.baseMembers.addUser') }}
      </a-button>
    </div>

    <div v-if="teams.length > 0" class="grid grid-cols-1 md:grid-cols-3 gap-2">
      <a-select v-model:value="selectedTeamId" size="small" :placeholder="$t('phase4.teams.selectTeam')">
        <a-select-option v-for="t in teams" :key="t.id" :value="t.id">
          {{ t.name }}
        </a-select-option>
      </a-select>
      <a-select v-model:value="teamRole" size="small">
        <a-select-option value="creator">Creator</a-select-option>
        <a-select-option value="editor">Editor</a-select-option>
        <a-select-option value="commenter">Commenter</a-select-option>
        <a-select-option value="viewer">Viewer</a-select-option>
      </a-select>
      <a-button size="small" @click="addTeam">
        + {{ $t('phase4.baseMembers.addTeam') }}
      </a-button>
    </div>

    <div class="space-y-1.5">
      <div v-if="members.length === 0" class="opacity-60 py-4 text-center">{{ $t('common.empty') }}</div>
      <div
        v-for="m in members"
        :key="m.id"
        class="p-2.5 rounded-lg border flex items-center justify-between"
        :style="{ borderColor: 'var(--nc-border-subtle)' }"
      >
        <div>
          <span class="font-semibold">{{ m.team_name || m.display_name || m.email }}</span>
          <a-tag class="ml-2">{{ m.team_id ? 'Team' : 'User' }}</a-tag>
          <a-tag color="blue">{{ m.role }}</a-tag>
        </div>
        <a-button size="small" danger type="text" @click="removeMember(m.id)">
          {{ $t('common.delete') }}
        </a-button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { BaseMemberDto, TeamDto, WorkspaceRole } from '@nc/shared';
import { message } from 'ant-design-vue';

const api = useApi();
const route = useRoute();

const members = ref<BaseMemberDto[]>([]);
const teams = ref<TeamDto[]>([]);
const email = ref('');
const role = ref<WorkspaceRole>('editor');
const selectedTeamId = ref<string | undefined>(undefined);
const teamRole = ref<WorkspaceRole>('editor');

async function load() {
  const bid = String(route.params.bid || '');
  const wid = String(route.params.wid || '');
  if (!bid) return;
  const [mList, tRes] = await Promise.all([
    api.request<BaseMemberDto[]>(`/api/v1/bases/${bid}/members`),
    wid ? api.request<{ teams: TeamDto[] }>(`/api/v1/workspaces/${wid}/teams`).catch(() => ({ teams: [] })) : Promise.resolve({ teams: [] }),
  ]);
  members.value = mList || [];
  teams.value = tRes.teams || [];
}

async function addUser() {
  const bid = String(route.params.bid || '');
  if (!bid || !email.value.trim()) return;
  try {
    await api.request(`/api/v1/bases/${bid}/members`, {
      method: 'POST',
      body: { email: email.value.trim(), role: role.value },
    });
    email.value = '';
    await load();
    message.success('Base member added');
  } catch (err: any) {
    message.error(err?.data?.message || 'Failed to add member');
  }
}

async function addTeam() {
  const bid = String(route.params.bid || '');
  if (!bid || !selectedTeamId.value) return;
  await api.request(`/api/v1/bases/${bid}/members`, {
    method: 'POST',
    body: { team_id: selectedTeamId.value, role: teamRole.value },
  });
  await load();
  message.success('Team added to base');
}

async function removeMember(memberId: string) {
  const bid = String(route.params.bid || '');
  await api.request(`/api/v1/bases/${bid}/members/${memberId}`, { method: 'DELETE' });
  await load();
}

onMounted(load);
</script>
