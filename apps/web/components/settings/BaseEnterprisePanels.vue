<template>
  <!-- 1. ROYTABLE MCP (Per-base MCP toggle, scopes, live endpoint & 1-click Copy Config) -->
  <div v-if="tab === 'mcp'" class="space-y-4 text-xs">
    <div>
      <div class="text-sm font-semibold">{{ $t('p2.mcp.title') }}</div>
      <div class="opacity-65 mt-0.5">{{ $t('p2.mcp.desc') }}</div>
    </div>

    <div
      class="p-4 rounded-xl border space-y-4"
      :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-subtler)' }"
    >
      <div class="flex items-center justify-between gap-3">
        <span class="text-[13px] font-semibold">{{ $t('p2.mcp.enableLabel') }}</span>
        <a-switch :checked="mcpConfig.enabled" @change="(v: any) => saveMcp({ enabled: Boolean(v) })" />
      </div>

      <div class="space-y-2 pt-2 border-t" :style="{ borderColor: 'var(--nc-border-subtle)' }">
        <div class="font-semibold opacity-80">{{ $t('p2.mcp.scopesLabel') }}</div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <a-checkbox
            :checked="mcpConfig.scopes.read"
            @change="(e: any) => saveMcp({ scopes: { ...mcpConfig.scopes, read: e.target.checked } })"
          >
            {{ $t('p2.mcp.scopeRead') }}
          </a-checkbox>
          <a-checkbox
            :checked="mcpConfig.scopes.write"
            @change="(e: any) => saveMcp({ scopes: { ...mcpConfig.scopes, write: e.target.checked } })"
          >
            {{ $t('p2.mcp.scopeWrite') }}
          </a-checkbox>
          <a-checkbox
            :checked="mcpConfig.scopes.schema"
            @change="(e: any) => saveMcp({ scopes: { ...mcpConfig.scopes, schema: e.target.checked } })"
          >
            {{ $t('p2.mcp.scopeSchema') }}
          </a-checkbox>
          <a-checkbox
            :checked="mcpConfig.scopes.workflows"
            @change="(e: any) => saveMcp({ scopes: { ...mcpConfig.scopes, workflows: e.target.checked } })"
          >
            {{ $t('p2.mcp.scopeWorkflows') }}
          </a-checkbox>
        </div>
      </div>

      <div class="space-y-1.5 pt-2 border-t" :style="{ borderColor: 'var(--nc-border-subtle)' }">
        <div class="font-semibold opacity-80">{{ $t('p2.mcp.endpointLabel') }}</div>
        <div class="flex items-center gap-2">
          <a-input :value="mcpEndpoint" readonly class="font-mono !text-xs" />
          <a-button size="small" @click="copyText(mcpEndpoint)">{{ $t('common.copy') }}</a-button>
        </div>
      </div>

      <div class="space-y-1.5">
        <div class="flex items-center justify-between">
          <span class="font-semibold opacity-80">{{ $t('p2.mcp.configSnippet') }}</span>
          <a-button type="primary" size="small" @click="copyText(mcpConfigSnippet, $t('p2.mcp.copiedConfig'))">
            {{ $t('p2.mcp.copyConfig') }}
          </a-button>
        </div>
        <pre
          class="p-3 rounded-lg border font-mono text-[11px] overflow-x-auto m-0 leading-relaxed"
          :style="{ backgroundColor: 'var(--nc-bg-elevated)', borderColor: 'var(--nc-border-subtle)' }"
        >{{ mcpConfigSnippet }}</pre>
      </div>
    </div>
  </div>

  <!-- 2. AI SKILLS (Base-scoped reusable AI prompt skills CRUD) -->
  <div v-else-if="tab === 'skills'" class="space-y-4 text-xs">
    <div class="flex items-center justify-between gap-3">
      <div>
        <div class="text-sm font-semibold">{{ $t('p2.skills.title') }}</div>
        <div class="opacity-65 mt-0.5">{{ $t('p2.skills.desc') }}</div>
      </div>
      <a-button type="primary" size="small" @click="skillFormOpen = !skillFormOpen">
        + {{ $t('p2.skills.newSkill') }}
      </a-button>
    </div>

    <div
      v-if="skillFormOpen"
      class="p-3.5 rounded-xl border space-y-2.5"
      :style="{ borderColor: '#166EE1', backgroundColor: 'var(--nc-bg-subtler)' }"
    >
      <a-input v-model:value="skillDraft.name" :placeholder="$t('p2.skills.namePlaceholder')" />
      <a-input v-model:value="skillDraft.description" :placeholder="$t('p2.skills.descPlaceholder')" />
      <a-textarea v-model:value="skillDraft.prompt" :rows="3" :placeholder="$t('p2.skills.promptPlaceholder')" />
      <div class="flex justify-end gap-2">
        <a-button size="small" @click="skillFormOpen = false">{{ $t('common.cancel') }}</a-button>
        <a-button size="small" type="primary" :loading="saving" @click="createSkill">
          {{ $t('common.save') }}
        </a-button>
      </div>
    </div>

    <div v-if="skillsList.length === 0" class="py-10 px-4 rounded-xl border border-dashed text-center opacity-65" :style="{ borderColor: 'var(--nc-border-subtle)' }">
      {{ $t('p2.skills.empty') }}
    </div>

    <div v-else class="space-y-2">
      <div
        v-for="sk in skillsList"
        :key="sk.id"
        class="p-3.5 rounded-xl border space-y-1.5"
        :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-subtler)' }"
      >
        <div class="flex items-center justify-between gap-2">
          <div class="font-semibold text-[13px] flex items-center gap-2 min-w-0">
            <span class="truncate">{{ sk.name }}</span>
            <a-tag :color="sk.enabled ? 'blue' : 'default'" class="!m-0 !text-[10px]">
              {{ sk.enabled ? $t('cleanup.active') : $t('cleanup.paused') }}
            </a-tag>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <a-switch size="small" :checked="sk.enabled" @change="(v: any) => toggleSkill(sk.id, Boolean(v))" />
            <a-button size="small" danger type="text" @click="deleteSkill(sk.id)">
              {{ $t('common.delete') }}
            </a-button>
          </div>
        </div>
        <div v-if="sk.description" class="opacity-70">{{ sk.description }}</div>
        <div
          class="p-2 rounded border font-mono text-[11px] opacity-85 whitespace-pre-wrap"
          :style="{ backgroundColor: 'var(--nc-bg-elevated)', borderColor: 'var(--nc-border-subtle)' }"
        >
          {{ sk.prompt }}
        </div>
      </div>
    </div>
  </div>

  <!-- 3. PERSONAL AGENTS (Base-scoped personal agents CRUD) -->
  <div v-else-if="tab === 'personal-agents'" class="space-y-4 text-xs">
    <div class="flex items-center justify-between gap-3">
      <div>
        <div class="text-sm font-semibold">{{ $t('p2.agents.title') }}</div>
        <div class="opacity-65 mt-0.5">{{ $t('p2.agents.desc') }}</div>
      </div>
      <a-button type="primary" size="small" @click="agentFormOpen = !agentFormOpen">
        + {{ $t('p2.agents.newAgent') }}
      </a-button>
    </div>

    <div
      v-if="agentFormOpen"
      class="p-3.5 rounded-xl border space-y-2.5"
      :style="{ borderColor: '#166EE1', backgroundColor: 'var(--nc-bg-subtler)' }"
    >
      <a-input v-model:value="agentDraft.name" :placeholder="$t('p2.agents.namePlaceholder')" />
      <a-textarea v-model:value="agentDraft.instructions" :rows="3" :placeholder="$t('p2.agents.instructionsPlaceholder')" />
      <div class="grid grid-cols-2 gap-2">
        <div>
          <label class="block font-medium mb-1">{{ $t('p2.agents.providerLabel') }}</label>
          <a-select v-model:value="agentDraft.provider" size="small" style="width: 100%">
            <a-select-option value="antigravity_cli">Antigravity CLI (agy)</a-select-option>
            <a-select-option value="gemini">Google Gemini</a-select-option>
            <a-select-option value="openai">OpenAI GPT</a-select-option>
            <a-select-option value="anthropic">Anthropic Claude</a-select-option>
            <a-select-option value="ollama">Local Ollama</a-select-option>
            <a-select-option value="local_mock">Local Deterministic Mock</a-select-option>
          </a-select>
        </div>
        <div>
          <label class="block font-medium mb-1">{{ $t('p2.agents.targetTableLabel') }}</label>
          <a-select v-model:value="agentDraft.tableId" size="small" style="width: 100%">
            <a-select-option value="__all__">{{ $t('p2.agents.allTables') }}</a-select-option>
            <a-select-option v-for="tbl in baseStore.tables" :key="tbl.id" :value="tbl.id">
              {{ tbl.title }}
            </a-select-option>
          </a-select>
        </div>
      </div>
      <div class="flex justify-end gap-2">
        <a-button size="small" @click="agentFormOpen = false">{{ $t('common.cancel') }}</a-button>
        <a-button size="small" type="primary" :loading="saving" @click="createAgent">
          {{ $t('common.save') }}
        </a-button>
      </div>
    </div>

    <div v-if="agentsList.length === 0" class="py-10 px-4 rounded-xl border border-dashed text-center opacity-65" :style="{ borderColor: 'var(--nc-border-subtle)' }">
      {{ $t('p2.agents.empty') }}
    </div>

    <div v-else class="space-y-2">
      <div
        v-for="ag in agentsList"
        :key="ag.id"
        class="p-3.5 rounded-xl border space-y-1.5"
        :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-subtler)' }"
      >
        <div class="flex items-center justify-between gap-2">
          <div class="font-semibold text-[13px] flex items-center gap-2 flex-wrap">
            <span>{{ ag.name }}</span>
            <a-tag color="purple" class="!m-0 !text-[10px]">{{ ag.provider }}</a-tag>
            <a-tag color="blue" class="!m-0 !text-[10px]">{{ tableNameById(ag.tableId) }}</a-tag>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <a-switch size="small" :checked="ag.active" @change="(v: any) => toggleAgent(ag.id, Boolean(v))" />
            <a-button size="small" danger type="text" @click="deleteAgent(ag.id)">
              {{ $t('common.delete') }}
            </a-button>
          </div>
        </div>
        <div class="opacity-75 whitespace-pre-wrap">{{ ag.instructions }}</div>
      </div>
    </div>
  </div>

  <!-- 4. DATA PERMISSIONS OVERVIEW CARD (Rendered above ToolsPermissionsTool) -->
  <div v-else-if="tab === 'permissions-overview'" class="space-y-3 text-xs">
    <div
      class="p-3.5 rounded-xl border space-y-2.5"
      :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-subtler)' }"
    >
      <div class="flex items-center justify-between gap-2">
        <div>
          <div class="text-sm font-semibold">{{ $t('p2.permissions.overviewTitle') }}</div>
          <div class="opacity-65 mt-0.5">
            {{ $t('p2.permissions.defaultPolicy') }}:
            <strong>
              {{
                baseStore.currentBase?.is_private
                  ? $t('p2.permissions.privatePolicy')
                  : $t('p2.permissions.sharedPolicy')
              }}
            </strong>
          </div>
        </div>
        <a-tag :color="baseStore.currentBase?.is_private ? 'orange' : 'green'" class="!m-0">
          {{ baseStore.currentBase?.is_private ? $t('cleanup.privateBadge') : $t('cleanup.sharedBadge') }}
        </a-tag>
      </div>

      <div class="border-t pt-2.5 space-y-1.5" :style="{ borderColor: 'var(--nc-border-subtle)' }">
        <div class="font-semibold opacity-75">{{ $t('p2.permissions.tableRules') }}</div>
        <div
          v-for="tbl in baseStore.tables"
          :key="tbl.id"
          class="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border"
          :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-elevated)' }"
        >
          <div class="flex items-center gap-2 min-w-0">
            <span class="font-semibold truncate">{{ tbl.title }}</span>
            <a-tag color="blue" class="!m-0 !text-[10px]">
              {{ tableRuleCounts[tbl.id]?.acl ?? 0 }} {{ $t('p2.permissions.aclRules') }}
            </a-tag>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <a-button size="small" @click="jumpToTableTool(tbl.id)">
              {{ $t('p2.permissions.openAcl') }}
            </a-button>
          </div>
        </div>
      </div>
    </div>
  </div>

  <!-- 5. INTEGRATIONS SHORTCUT PANEL -->
  <div v-else-if="tab === 'integrations'" class="space-y-4 text-xs">
    <div
      class="p-4 rounded-xl border space-y-3"
      :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-subtler)' }"
    >
      <div class="text-sm font-semibold">{{ $t('p2.integrations.title') }}</div>
      <div class="opacity-70">{{ $t('p2.integrations.desc') }}</div>
      <div class="flex items-center gap-2 pt-1">
        <a-button type="primary" @click="openWorkspaceIntegrations">
          {{ $t('p2.integrations.openWorkspaceIntegrations') }}
        </a-button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { message } from 'ant-design-vue';

const props = defineProps<{
  tab: 'mcp' | 'skills' | 'personal-agents' | 'permissions-overview' | 'integrations';
}>();

const baseStore = useBaseStore();
const uiStore = useUiStore();
const route = useRoute();
const router = useRouter();
const { t } = useI18n();

const saving = ref(false);
const skillFormOpen = ref(false);
const agentFormOpen = ref(false);
const skillDraft = reactive({ name: '', description: '', prompt: '' });
const agentDraft = reactive({
  name: '',
  instructions: '',
  provider: 'antigravity_cli',
  tableId: '__all__',
});

const tableRuleCounts = ref<Record<string, { acl: number; rls: number }>>({});

const displayJson = computed<Record<string, any>>(
  () => (baseStore.currentBase?.data_display_json as Record<string, any>) || {},
);

const mcpConfig = computed(() => {
  const saved = displayJson.value.mcpConfig || {};
  return {
    enabled: saved.enabled !== false,
    scopes: {
      read: saved.scopes?.read !== false,
      write: saved.scopes?.write !== false,
      schema: Boolean(saved.scopes?.schema),
      workflows: saved.scopes?.workflows !== false,
    },
  };
});

const mcpEndpoint = computed(() => {
  if (import.meta.client) return `${window.location.protocol}//${window.location.hostname}:8080/mcp`;
  return 'http://127.0.0.1:8080/mcp';
});

const mcpConfigSnippet = computed(() => {
  const baseId = baseStore.currentBase?.id || 'YOUR_BASE_ID';
  const tokenPrefix = baseStore.apiTokens[0]?.token_prefix
    ? `${baseStore.apiTokens[0].token_prefix}...`
    : 'YOUR_SCOPED_API_TOKEN';
  return JSON.stringify(
    {
      mcpServers: {
        [`roytable-${baseId}`]: {
          url: mcpEndpoint.value,
          headers: {
            'xc-token': tokenPrefix,
            'x-roytable-base-id': baseId,
          },
        },
      },
    },
    null,
    2,
  );
});

const skillsList = computed<any[]>(() =>
  Array.isArray(displayJson.value.aiSkills) ? displayJson.value.aiSkills : [],
);

const agentsList = computed<any[]>(() =>
  Array.isArray(displayJson.value.personalAgents) ? displayJson.value.personalAgents : [],
);

async function persistDisplayPatch(patch: Record<string, any>) {
  if (!baseStore.currentBase) return;
  saving.value = true;
  try {
    await baseStore.updateBaseSettings(baseStore.currentBase.id, {
      data_display_json: {
        ...displayJson.value,
        ...patch,
      },
    });
  } finally {
    saving.value = false;
  }
}

async function saveMcp(partial: Record<string, any>) {
  await persistDisplayPatch({
    mcpConfig: {
      ...mcpConfig.value,
      ...partial,
    },
  });
  message.success(t('p2.mcp.saved'));
}

async function createSkill() {
  if (!skillDraft.name.trim() || !skillDraft.prompt.trim()) return;
  const next = [
    {
      id: `sk_${Date.now()}`,
      name: skillDraft.name.trim(),
      description: skillDraft.description.trim(),
      prompt: skillDraft.prompt.trim(),
      enabled: true,
    },
    ...skillsList.value,
  ];
  await persistDisplayPatch({ aiSkills: next });
  skillDraft.name = '';
  skillDraft.description = '';
  skillDraft.prompt = '';
  skillFormOpen.value = false;
  message.success(t('p2.skills.created'));
}

async function toggleSkill(id: string, enabled: boolean) {
  const next = skillsList.value.map((s) => (s.id === id ? { ...s, enabled } : s));
  await persistDisplayPatch({ aiSkills: next });
}

async function deleteSkill(id: string) {
  const next = skillsList.value.filter((s) => s.id !== id);
  await persistDisplayPatch({ aiSkills: next });
  message.success(t('p2.skills.deleted'));
}

async function createAgent() {
  if (!agentDraft.name.trim() || !agentDraft.instructions.trim()) return;
  const next = [
    {
      id: `ag_${Date.now()}`,
      name: agentDraft.name.trim(),
      instructions: agentDraft.instructions.trim(),
      provider: agentDraft.provider,
      tableId: agentDraft.tableId,
      active: true,
    },
    ...agentsList.value,
  ];
  await persistDisplayPatch({ personalAgents: next });
  agentDraft.name = '';
  agentDraft.instructions = '';
  agentDraft.provider = 'antigravity_cli';
  agentDraft.tableId = '__all__';
  agentFormOpen.value = false;
  message.success(t('p2.agents.created'));
}

async function toggleAgent(id: string, active: boolean) {
  const next = agentsList.value.map((a) => (a.id === id ? { ...a, active } : a));
  await persistDisplayPatch({ personalAgents: next });
}

async function deleteAgent(id: string) {
  const next = agentsList.value.filter((a) => a.id !== id);
  await persistDisplayPatch({ personalAgents: next });
  message.success(t('p2.agents.deleted'));
}

function tableNameById(id: string) {
  if (!id || id === '__all__') return t('p2.agents.allTables');
  return baseStore.tables.find((tbl) => tbl.id === id)?.title || id;
}

async function copyText(val: string, msgText?: string) {
  await navigator.clipboard.writeText(val);
  message.success(msgText || t('contextMenu.copied'));
}

function jumpToTableTool(tableId: string) {
  const sec = baseStore.sections.find((s) => s.entity_type === 'table' && s.entity_id === tableId);
  if (sec) baseStore.activeSectionId = sec.id;
  uiStore.openProjectSettings('permissions');
}

function openWorkspaceIntegrations() {
  const wid = String(route.params.wid || '');
  uiStore.closeProjectSettings();
  if (wid) router.push(`/${wid}/integrations`);
}

watch(
  () => [props.tab, baseStore.currentBase?.id],
  async () => {
    if (props.tab !== 'permissions-overview' || !baseStore.currentBase) return;
    const api = useApi();
    try {
      const aclRules = await api
        .request<any[]>(`/api/v1/bases/${baseStore.currentBase.id}/permissions`)
        .catch(() => []);
      const counts: Record<string, { acl: number; rls: number }> = {};
      for (const tbl of baseStore.tables) {
        const rlsRules = await api
          .request<any[]>(`/api/v1/tables/${tbl.id}/rls-policies`)
          .catch(() => []);
        counts[tbl.id] = {
          acl: (aclRules || []).filter((r: any) => r.resource_id === tbl.id).length,
          rls: (rlsRules || []).length,
        };
      }
      tableRuleCounts.value = counts;
    } catch {
      // keep zero counts
    }
  },
  { immediate: true },
);
</script>
