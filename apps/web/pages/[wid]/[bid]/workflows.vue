<template>
  <div
    class="flex-1 min-h-0 flex overflow-hidden"
    :style="{ backgroundColor: 'var(--nc-bg-subtler)' }"
  >
    <!-- Left Automation Sidebar (264px) -->
    <aside
      class="w-[264px] shrink-0 border-r flex flex-col overflow-hidden"
      :style="{ backgroundColor: 'var(--nc-bg-elevated)', borderColor: 'var(--nc-grid-line)' }"
    >
      <div class="p-3 border-b space-y-2" :style="{ borderColor: 'var(--nc-border-subtle)' }">
        <div class="text-[13px] font-semibold">{{ $t('phase5.hub.title') }}</div>
        <div class="grid grid-cols-2 gap-1.5">
          <a-button size="small" type="primary" :loading="creatingWf" @click="createWorkflow()">
            + {{ $t('phase5.hub.workflow') }}
          </a-button>
          <a-button size="small" :loading="creatingScript" @click="createScript()">
            + {{ $t('phase5.hub.script') }}
          </a-button>
        </div>
      </div>

      <div class="flex-1 overflow-y-auto p-2.5 space-y-4 text-xs">
        <!-- Workflows List -->
        <div class="space-y-1">
          <div class="px-1.5 text-[10.5px] font-semibold uppercase tracking-wider opacity-60">
            {{ $t('shell.miniRail.workflows') }} ({{ workflows.length }})
          </div>
          <div v-if="workflows.length === 0" class="px-2 py-2 opacity-55">
            {{ $t('common.empty') }}
          </div>
          <button
            v-for="wf in workflows"
            :key="wf.id"
            type="button"
            class="w-full text-left px-2.5 py-2 rounded-lg border-0 cursor-pointer flex items-center justify-between gap-2 transition-colors"
            :style="
              activeKind === 'workflow' && activeWorkflow?.id === wf.id
                ? { backgroundColor: 'var(--nc-sidebar-active-bg)', color: 'var(--at-blue)', fontWeight: 600 }
                : { backgroundColor: 'transparent', color: 'var(--nc-text-primary)' }
            "
            @click="selectWorkflow(wf)"
          >
            <span class="truncate font-medium">{{ wf.title }}</span>
            <span
              class="w-2 h-2 rounded-full shrink-0"
              :style="{ backgroundColor: wf.is_active ? '#22c55e' : '#94a3b8' }"
            />
          </button>
        </div>

        <!-- Scripts List -->
        <div class="space-y-1">
          <div class="px-1.5 text-[10.5px] font-semibold uppercase tracking-wider opacity-60">
            {{ $t('phase5.scripts.sectionTitle') }} ({{ scripts.length }})
          </div>
          <div v-if="scripts.length === 0" class="px-2 py-2 opacity-55">
            {{ $t('common.empty') }}
          </div>
          <button
            v-for="sc in scripts"
            :key="sc.id"
            type="button"
            class="w-full text-left px-2.5 py-2 rounded-lg border-0 cursor-pointer flex items-center justify-between gap-2 transition-colors"
            :style="
              activeKind === 'script' && activeScript?.id === sc.id
                ? { backgroundColor: 'var(--nc-sidebar-active-bg)', color: 'var(--at-blue)', fontWeight: 600 }
                : { backgroundColor: 'transparent', color: 'var(--nc-text-primary)' }
            "
            @click="selectScript(sc)"
          >
            <span class="truncate font-medium">{{ sc.title }}</span>
            <span class="text-[10px] font-mono opacity-60">JS</span>
          </button>
        </div>
      </div>
    </aside>

    <!-- Main Workspace Pane -->
    <main class="flex-1 min-w-0 flex flex-col overflow-hidden">
      <WorkflowsWorkflowEditor
        v-if="activeKind === 'workflow' && activeWorkflow"
        :key="activeWorkflow.id"
        :workflow="activeWorkflow"
        @updated="onWorkflowUpdated"
        @delete="deleteWorkflow"
      />

      <ScriptsScriptIde
        v-else-if="activeKind === 'script' && activeScript"
        :key="activeScript.id"
        :script="activeScript"
        @updated="onScriptUpdated"
        @delete="deleteScript"
      />

      <!-- Empty / Quick Start Hub -->
      <div v-else class="flex-1 overflow-y-auto flex items-center justify-center p-8">
        <div class="max-w-3xl w-full space-y-6">
          <div class="text-center space-y-1.5">
            <h2 class="text-xl font-semibold m-0">{{ $t('phase5.hub.heroTitle') }}</h2>
            <p class="text-xs opacity-70 m-0">{{ $t('phase5.hub.heroSubtitle') }}</p>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div
              class="p-5 rounded-[6px] border cursor-pointer hover:border-[#166EE1] transition-all space-y-2"
              :style="{
                backgroundColor: 'var(--nc-bg-elevated)',
                borderColor: 'var(--nc-border-subtle)',
                boxShadow: 'var(--elevation-low)',
              }"
              @click="createWorkflow()"
            >
              <div class="text-sm font-semibold">⚡ {{ $t('phase5.hub.newWorkflowCard') }}</div>
              <p class="text-xs opacity-70 m-0">{{ $t('phase5.hub.newWorkflowDesc') }}</p>
            </div>

            <div
              class="p-5 rounded-[6px] border cursor-pointer hover:border-[#166EE1] transition-all space-y-2"
              :style="{
                backgroundColor: 'var(--nc-bg-elevated)',
                borderColor: 'var(--nc-border-subtle)',
                boxShadow: 'var(--elevation-low)',
              }"
              @click="createScript()"
            >
              <div class="text-sm font-semibold">⌘ {{ $t('phase5.hub.newScriptCard') }}</div>
              <p class="text-xs opacity-70 m-0">{{ $t('phase5.hub.newScriptDesc') }}</p>
            </div>

            <div
              class="p-5 rounded-[6px] border cursor-pointer hover:border-[#166EE1] transition-all space-y-2"
              :style="{
                backgroundColor: 'var(--nc-bg-elevated)',
                borderColor: 'var(--nc-border-subtle)',
                boxShadow: 'var(--elevation-low)',
              }"
              @click="templatesDrawerOpen = true"
            >
              <div class="text-sm font-semibold">📚 {{ $t('phase5.hub.templatesCard') }}</div>
              <p class="text-xs opacity-70 m-0">{{ $t('phase5.hub.templatesDesc') }}</p>
            </div>
          </div>
        </div>
      </div>
    </main>

    <!-- Built-in 8 Script Templates Picker Modal -->
    <a-modal
      v-model:open="templatesDrawerOpen"
      :title="$t('phase5.scripts.templatesTitle')"
      :footer="null"
      :width="760"
    >
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
        <div
          v-for="tpl in BUILTIN_SCRIPT_TEMPLATES"
          :key="tpl.key"
          class="p-3.5 rounded-xl border hover:border-[#166EE1] cursor-pointer transition-colors space-y-1.5"
          :style="{ borderColor: 'var(--nc-border-subtle)' }"
          @click="createScriptFromTemplate(tpl)"
        >
          <div class="flex items-center justify-between">
            <span class="font-semibold text-[13px]">{{ tpl.title }}</span>
            <a-tag color="blue" class="!m-0 !text-[10px]">{{ tpl.key }}</a-tag>
          </div>
          <p class="text-xs opacity-70 m-0">{{ tpl.description }}</p>
        </div>
      </div>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import {
  BUILTIN_SCRIPT_TEMPLATES,
  type BuiltinScriptTemplate,
  type ScriptDto,
  type WorkflowDto,
} from '@nc/shared';
import { message } from 'ant-design-vue';

definePageMeta({ layout: 'base-shell' });

const route = useRoute();
const router = useRouter();
const api = useApi();
const authStore = useAuthStore();
const workspaceStore = useWorkspaceStore();
const baseStore = useBaseStore();

const bid = computed(() => route.params.bid as string);
const workflows = ref<WorkflowDto[]>([]);
const scripts = ref<ScriptDto[]>([]);
const activeKind = ref<'workflow' | 'script' | null>(null);
const activeWorkflow = ref<WorkflowDto | null>(null);
const activeScript = ref<ScriptDto | null>(null);
const creatingWf = ref(false);
const creatingScript = ref(false);
const templatesDrawerOpen = ref(false);

async function loadAutomation() {
  if (!bid.value) return;
  const [wfList, scList] = await Promise.all([
    api.get<WorkflowDto[]>(`/api/v1/bases/${bid.value}/workflows`).catch(() => []),
    api.get<ScriptDto[]>(`/api/v1/bases/${bid.value}/scripts`).catch(() => []),
  ]);
  workflows.value = wfList;
  scripts.value = scList;
  if (!activeKind.value) {
    if (wfList.length > 0) {
      selectWorkflow(wfList[0]);
    } else if (scList.length > 0) {
      selectScript(scList[0]);
    }
  }
}

function selectWorkflow(wf: WorkflowDto) {
  activeKind.value = 'workflow';
  activeWorkflow.value = wf;
}

function selectScript(sc: ScriptDto) {
  activeKind.value = 'script';
  activeScript.value = sc;
}

async function createWorkflow() {
  creatingWf.value = true;
  try {
    const wf = await api.post<WorkflowDto>(`/api/v1/bases/${bid.value}/workflows`, {
      title: `Workflow ${workflows.value.length + 1}`,
    });
    workflows.value.unshift(wf);
    selectWorkflow(wf);
  } catch (e: any) {
    message.error(e?.data?.message || e?.message || 'Failed to create workflow');
  } finally {
    creatingWf.value = false;
  }
}

async function createScript(title?: string, code?: string) {
  creatingScript.value = true;
  try {
    const sc = await api.post<ScriptDto>(`/api/v1/bases/${bid.value}/scripts`, {
      title: title || `Script ${scripts.value.length + 1}`,
      code:
        code ||
        `// RoyTable Scripting Sandbox\nconst tables = base.tables;\noutput.markdown('### Base Tables: ' + tables.length);\noutput.table(tables.map(t => ({ id: t.id, title: t.title })));\nreturn { tableCount: tables.length };`,
    });
    scripts.value.unshift(sc);
    selectScript(sc);
  } catch (e: any) {
    message.error(e?.data?.message || e?.message || 'Failed to create script');
  } finally {
    creatingScript.value = false;
  }
}

async function createScriptFromTemplate(tpl: BuiltinScriptTemplate) {
  templatesDrawerOpen.value = false;
  await createScript(tpl.title, tpl.code);
}

function onWorkflowUpdated(wf: WorkflowDto) {
  const idx = workflows.value.findIndex((x) => x.id === wf.id);
  if (idx >= 0) workflows.value[idx] = wf;
  activeWorkflow.value = wf;
}

function onScriptUpdated(sc: ScriptDto) {
  const idx = scripts.value.findIndex((x) => x.id === sc.id);
  if (idx >= 0) scripts.value[idx] = sc;
  activeScript.value = sc;
}

async function deleteWorkflow(wfId: string) {
  await api.del(`/api/v1/workflows/${wfId}`);
  workflows.value = workflows.value.filter((w) => w.id !== wfId);
  if (activeWorkflow.value?.id === wfId) {
    activeWorkflow.value = null;
    activeKind.value = null;
  }
  message.success('Workflow deleted');
}

async function deleteScript(scriptId: string) {
  await api.del(`/api/v1/scripts/${scriptId}`);
  scripts.value = scripts.value.filter((s) => s.id !== scriptId);
  if (activeScript.value?.id === scriptId) {
    activeScript.value = null;
    activeKind.value = null;
  }
  message.success('Script deleted');
}

onMounted(async () => {
  const user = authStore.initialized ? authStore.user : await authStore.fetchMe();
  if (!user) return router.replace('/signin');
  await Promise.all([
    workspaceStore.loadWorkspace(route.params.wid as string),
    baseStore.loadBase(route.params.wid as string, bid.value),
  ]);
  await loadAutomation();
});
</script>
