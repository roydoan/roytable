<template>
  <div class="px-8 py-6 max-w-5xl space-y-5">
    <h2 class="text-[22px] font-bold tracking-tight m-0">{{ $t('workspace.membersAndTeams') }}</h2>
    <a-tabs v-model:activeKey="activeTab">
      <!-- TAB 1: PEOPLE -->
      <a-tab-pane key="people" :tab="$t('phase4.teams.peopleTab')">
        <div class="space-y-4">
          <div class="flex items-center justify-between flex-wrap gap-2">
            <h2 class="text-base font-semibold m-0">{{ $t('workspace.membersTitle') }}</h2>
            <div class="flex gap-2">
              <a-input
                v-model:value="email"
                :placeholder="$t('workspace.memberEmail')"
                style="width: 240px"
              />
              <a-select v-model:value="role" style="width: 120px">
                <a-select-option value="owner">Owner</a-select-option>
                <a-select-option value="creator">Creator</a-select-option>
                <a-select-option value="editor">Editor</a-select-option>
                <a-select-option value="commenter">Commenter</a-select-option>
                <a-select-option value="viewer">Viewer</a-select-option>
              </a-select>
              <a-button type="primary" :loading="adding" @click="handleAdd">
                {{ $t('workspace.addMember') }}
              </a-button>
            </div>
          </div>

          <div
            class="rounded-[6px] border overflow-hidden"
            :style="{
              backgroundColor: 'var(--nc-bg-elevated)',
              borderColor: 'var(--nc-border-subtle)',
              boxShadow: 'var(--elevation-low)',
            }"
          >
            <div
              v-for="m in workspaceStore.members"
              :key="m.id"
              class="px-4 py-3 border-b last:border-b-0 flex items-center justify-between"
              :style="{ borderColor: 'var(--nc-border-subtle)' }"
            >
              <div>
                <div class="text-sm font-medium">{{ m.display_name || m.email }}</div>
                <div class="text-xs" :style="{ color: 'var(--nc-text-muted)' }">{{ m.email }}</div>
              </div>
              <div class="flex items-center gap-3">
                <a-tag color="blue">{{ m.role }}</a-tag>
                <a-button
                  v-if="m.user_id !== authStore.user?.id"
                  size="small"
                  danger
                  @click="workspaceStore.removeMember(wid, m.id)"
                >
                  {{ $t('common.delete') }}
                </a-button>
              </div>
            </div>
          </div>
        </div>
      </a-tab-pane>

      <!-- TAB 2: TEAMS & TEAMS HIERARCHY -->
      <a-tab-pane key="teams" :tab="$t('phase4.teams.teamsTab')">
        <div class="space-y-4">
          <div
            class="p-4 rounded-[6px] border space-y-3"
            :style="{
              backgroundColor: 'var(--nc-bg-elevated)',
              borderColor: 'var(--nc-border-subtle)',
              boxShadow: 'var(--elevation-low)',
            }"
          >
            <div class="text-sm font-semibold">{{ $t('phase4.teams.createTeam') }}</div>
            <div class="grid grid-cols-1 md:grid-cols-4 gap-2">
              <a-input v-model:value="newTeamName" :placeholder="$t('phase4.teams.teamName')" />
              <a-select
                v-model:value="newTeamParent"
                allow-clear
                :placeholder="$t('phase4.teams.parentTeam')"
              >
                <a-select-option v-for="t in teams" :key="t.id" :value="t.id">
                  {{ t.name }}
                </a-select-option>
              </a-select>
              <a-select v-model:value="newTeamRole">
                <a-select-option value="creator">Creator</a-select-option>
                <a-select-option value="editor">Editor</a-select-option>
                <a-select-option value="commenter">Commenter</a-select-option>
                <a-select-option value="viewer">Viewer</a-select-option>
              </a-select>
              <a-button type="primary" :loading="creatingTeam" @click="createTeam">
                + {{ $t('common.create') }}
              </a-button>
            </div>
          </div>

          <div v-if="flatHierarchy.length === 0" class="text-xs opacity-60 py-8 text-center">
            {{ $t('common.empty') }}
          </div>

          <div v-else class="space-y-2">
            <div
              v-for="node in flatHierarchy"
              :key="node.team.id"
              class="p-3.5 rounded-[6px] border space-y-2"
              :style="{
                marginLeft: `${node.depth * 24}px`,
                backgroundColor: 'var(--nc-bg-elevated)',
                borderColor: 'var(--nc-border-subtle)',
                boxShadow: 'var(--elevation-low)',
              }"
            >
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-2">
                  <span class="font-semibold text-sm">{{ node.team.name }}</span>
                  <a-tag color="blue">{{ node.team.default_role }}</a-tag>
                  <a-tag>{{ node.team.member_count || 0 }} members</a-tag>
                </div>
                <div class="flex items-center gap-2">
                  <a-input
                    v-model:value="memberEmailByTeam[node.team.id]"
                    size="small"
                    style="width: 190px"
                    :placeholder="$t('workspace.memberEmail')"
                  />
                  <a-button size="small" @click="addMemberToTeam(node.team.id)">
                    + {{ $t('workspace.addMember') }}
                  </a-button>
                  <a-button size="small" danger type="text" @click="removeTeam(node.team.id)">
                    {{ $t('common.delete') }}
                  </a-button>
                </div>
              </div>
              <div v-if="node.team.members?.length" class="flex flex-wrap gap-1.5">
                <a-tag
                  v-for="tm in node.team.members"
                  :key="tm.id"
                  closable
                  @close="removeMemberFromTeam(node.team.id, tm.user_id)"
                >
                  {{ tm.display_name || tm.email }}
                </a-tag>
              </div>
            </div>
          </div>
        </div>
      </a-tab-pane>
    </a-tabs>
  </div>
</template>

<script setup lang="ts">
import type { TeamDto, WorkspaceRole } from '@nc/shared';
import { message } from 'ant-design-vue';

definePageMeta({ layout: 'workspace-home' });

const route = useRoute();
const router = useRouter();
const api = useApi();
const authStore = useAuthStore();
const workspaceStore = useWorkspaceStore();

const wid = computed(() => route.params.wid as string);
const activeTab = ref('people');
const email = ref('');
const role = ref<WorkspaceRole>('editor');
const adding = ref(false);

const teams = ref<TeamDto[]>([]);
const teamTree = ref<TeamDto[]>([]);
const newTeamName = ref('');
const newTeamParent = ref<string | undefined>(undefined);
const newTeamRole = ref<WorkspaceRole>('editor');
const creatingTeam = ref(false);
const memberEmailByTeam = reactive<Record<string, string>>({});

const flatHierarchy = computed(() => {
  const out: Array<{ team: TeamDto; depth: number }> = [];
  const walk = (nodes: TeamDto[], depth: number) => {
    for (const n of nodes) {
      out.push({ team: n, depth });
      if (n.children?.length) walk(n.children, depth + 1);
    }
  };
  walk(teamTree.value, 0);
  return out;
});

async function loadTeams() {
  const res = await api.request<{ teams: TeamDto[]; tree: TeamDto[] }>(
    `/api/v1/workspaces/${wid.value}/teams`,
  );
  teams.value = res.teams || [];
  teamTree.value = res.tree || [];
}

onMounted(async () => {
  const user = authStore.initialized ? authStore.user : await authStore.fetchMe();
  if (!user) return router.replace('/signin');
  await Promise.all([
    workspaceStore.fetchWorkspaces(),
    workspaceStore.loadWorkspace(wid.value),
    workspaceStore.fetchMembers(wid.value),
    loadTeams(),
  ]);
});

async function handleAdd() {
  if (!email.value.trim()) return;
  adding.value = true;
  try {
    await workspaceStore.addMember(wid.value, email.value.trim(), role.value);
    email.value = '';
    message.success('Member added');
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Could not add member');
  } finally {
    adding.value = false;
  }
}

async function createTeam() {
  if (!newTeamName.value.trim()) return;
  creatingTeam.value = true;
  try {
    await api.request(`/api/v1/workspaces/${wid.value}/teams`, {
      method: 'POST',
      body: {
        name: newTeamName.value.trim(),
        parent_team_id: newTeamParent.value || null,
        default_role: newTeamRole.value,
      },
    });
    newTeamName.value = '';
    newTeamParent.value = undefined;
    await loadTeams();
    message.success('Team created');
  } catch (err: any) {
    message.error(err?.data?.message || 'Failed to create team');
  } finally {
    creatingTeam.value = false;
  }
}

async function addMemberToTeam(teamId: string) {
  const em = (memberEmailByTeam[teamId] || '').trim();
  if (!em) return;
  try {
    await api.request(`/api/v1/teams/${teamId}/members`, {
      method: 'POST',
      body: { email: em },
    });
    memberEmailByTeam[teamId] = '';
    await loadTeams();
    message.success('Member added to team');
  } catch (err: any) {
    message.error(err?.data?.message || 'Failed to add member to team');
  }
}

async function removeMemberFromTeam(teamId: string, userId: string) {
  await api.request(`/api/v1/teams/${teamId}/members/${userId}`, { method: 'DELETE' });
  await loadTeams();
}

async function removeTeam(teamId: string) {
  await api.request(`/api/v1/teams/${teamId}`, { method: 'DELETE' });
  await loadTeams();
}
</script>
