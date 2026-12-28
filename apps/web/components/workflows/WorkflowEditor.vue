<template>
  <div class="nc-workflow-editor flex-1 min-h-0 flex flex-col overflow-hidden">
    <!-- Workflow Topbar -->
    <div
      class="min-h-[48px] px-3 py-1.5 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
      :style="{ backgroundColor: 'var(--nc-bg-elevated)', borderColor: 'var(--nc-grid-line)' }"
    >
      <div class="flex items-center gap-2 flex-wrap min-w-0">
        <a-input
          v-model:value="localTitle"
          size="small"
          style="width: 190px; min-width: 140px"
          class="font-semibold shrink-0"
        />
        <a-tag :color="workflow.published_graph_json ? 'green' : 'gold'" class="!m-0 shrink-0">
          {{
            workflow.published_graph_json
              ? `Published v${workflow.version}`
              : $t('phase5.workflows.draftNotPublished')
          }}
        </a-tag>
        <a-segmented
          v-model:value="activeTab"
          size="small"
          :options="[
            { label: $t('phase5.workflows.editorTab'), value: 'editor' },
            { label: $t('phase5.workflows.logsTab'), value: 'logs' },
            { label: $t('workspace.settings'), value: 'settings' },
          ]"
        />
      </div>

      <div class="flex items-center gap-2 shrink-0">
        <span class="text-xs opacity-70">{{
          localActive ? $t('common.enabled') : $t('phase5.workflows.paused')
        }}</span>
        <a-switch v-model:checked="localActive" size="small" @change="saveDraft" />
        <a-button size="small" :loading="running" @click="runNow">
          ▶ {{ $t('phase5.workflows.runNow') }}
        </a-button>
        <a-button size="small" :loading="saving" @click="saveDraft">
          {{ $t('common.save') }}
        </a-button>
        <a-button size="small" type="primary" :loading="publishing" @click="publishWorkflow">
          {{ $t('phase5.workflows.publish') }}
        </a-button>
      </div>
    </div>

    <!-- TAB 1: EDITOR (Left Node Catalog + Vue Flow Canvas + 380px Config Drawer) -->
    <div v-if="activeTab === 'editor'" class="flex-1 min-h-0 flex overflow-hidden">
      <!-- Left Node Picker Catalog (16 Triggers + 15 Core + 7 Integrations) -->
      <aside
        class="w-[196px] shrink-0 border-r overflow-y-auto p-2.5 space-y-3 text-xs"
        :style="{ backgroundColor: 'var(--nc-bg-elevated)', borderColor: 'var(--nc-grid-line)' }"
      >
        <a-input
          v-model:value="nodeSearch"
          size="small"
          :placeholder="$t('phase5.workflows.searchNodes')"
          allow-clear
        />

        <div v-for="section in catalogSections" :key="section.title" class="space-y-1">
          <div class="text-[10.5px] font-semibold uppercase tracking-wider opacity-60 px-1">
            {{ section.title }} ({{ section.items.length }})
          </div>
          <button
            v-for="item in section.items"
            :key="item.type"
            type="button"
            class="w-full text-left px-2 py-1.5 rounded-lg border-0 bg-transparent hover:bg-[var(--nc-hover-bg)] cursor-pointer flex items-center gap-2"
            :style="{ color: 'var(--nc-text-primary)' }"
            @click="addNodeFromCatalog(item)"
          >
            <span
              class="w-2.5 h-2.5 rounded-full shrink-0"
              :style="{ backgroundColor: item.color }"
            />
            <span class="truncate">{{ item.label }}</span>
          </button>
        </div>
      </aside>

      <!-- Center Dotted Vue Flow Canvas -->
      <div class="flex-1 min-w-[260px] relative" :style="{ backgroundColor: 'var(--nc-bg-subtler)' }">
        <VueFlow
          v-model:nodes="vfNodes"
          v-model:edges="vfEdges"
          class="workflow-canvas h-full w-full"
          fit-view-on-init
          @node-click="onNodeClick"
          @connect="onConnect"
          @node-drag-stop="syncGraphFromFlow"
        >
          <Background pattern-color="#94a3b8" :gap="18" />
          <Controls position="bottom-left" />
          <MiniMap position="bottom-right" />
        </VueFlow>
      </div>

      <!-- Right 300px Node Config Drawer (.sidebar-config) -->
      <aside
        v-if="selectedNode"
        class="sidebar-config w-[300px] shrink-0 border-l flex flex-col overflow-hidden text-xs"
        :style="{
          backgroundColor: 'var(--nc-bg-elevated)',
          borderColor: 'var(--nc-grid-line)',
          boxShadow: 'var(--elevation-low)',
        }"
      >
        <header
          class="h-[44px] px-4 border-b flex items-center justify-between shrink-0"
          :style="{ borderColor: 'var(--nc-border-subtle)' }"
        >
          <div class="font-semibold text-[13px] truncate">
            {{ selectedNode.label }}
            <a-tag color="blue" class="ml-1 !text-[10px]">{{ selectedNode.type }}</a-tag>
          </div>
          <div class="flex items-center gap-1">
            <a-button size="small" danger type="text" @click="deleteSelectedNode">
              {{ $t('common.delete') }}
            </a-button>
            <a-button size="small" type="text" @click="selectedNodeId = null">×</a-button>
          </div>
        </header>

        <div class="flex-1 overflow-y-auto p-4 space-y-3.5">
          <div>
            <label class="block text-[11.5px] font-medium opacity-75 mb-1">Step Label</label>
            <a-input
              :value="selectedNode.label"
              size="small"
              @change="(e: any) => updateSelectedLabel(e.target.value)"
            />
          </div>

          <!-- Table selector for table-bound triggers/nodes -->
          <div v-if="needsTable(selectedNode.type)">
            <label class="block text-[11.5px] font-medium opacity-75 mb-1">Table</label>
            <a-select
              v-model:value="selectedNode.config.tableId"
              size="small"
              style="width: 100%"
            >
              <a-select-option v-for="t in baseStore.tables" :key="t.id" :value="t.id">
                {{ t.title }}
              </a-select-option>
            </a-select>
          </div>

          <!-- Record ID expression (CodeMirror 6!) -->
          <WorkflowsExpressionInput
            v-if="selectedNode.type === 'record.update' || selectedNode.type === 'record.delete'"
            :model-value="String(selectedNode.config.rowId || '')"
            label="Record ID"
            :upstream-nodes="upstreamNodes"
            @update:model-value="(v) => (selectedNode!.config.rowId = v)"
          />

          <!-- JSON Fields payload for Create/Update Record -->
          <div v-if="selectedNode.type === 'record.create' || selectedNode.type === 'record.update'">
            <WorkflowsExpressionInput
              :model-value="fieldsJsonText"
              label="Fields JSON (supports {{ $('Step').record.id }})"
              :upstream-nodes="upstreamNodes"
              @update:model-value="onFieldsJsonEdit"
            />
          </div>

          <!-- If / Else Condition -->
          <template v-if="selectedNode.type === 'logic.if_else'">
            <WorkflowsExpressionInput
              :model-value="String(selectedNode.config.left || '')"
              label="Left Expression"
              :upstream-nodes="upstreamNodes"
              @update:model-value="(v) => (selectedNode!.config.left = v)"
            />
            <div class="grid grid-cols-2 gap-2">
              <a-select v-model:value="selectedNode.config.op" size="small">
                <a-select-option value="eq">equals (=)</a-select-option>
                <a-select-option value="neq">not equal (!=)</a-select-option>
                <a-select-option value="contains">contains</a-select-option>
                <a-select-option value="gt">&gt;</a-select-option>
                <a-select-option value="lt">&lt;</a-select-option>
              </a-select>
              <a-input v-model:value="selectedNode.config.right" size="small" placeholder="Compare value" />
            </div>
          </template>

          <!-- Iterate Items -->
          <WorkflowsExpressionInput
            v-if="selectedNode.type === 'logic.iterate'"
            :model-value="String(selectedNode.config.items || '')"
            label="Items Array Expression"
            :upstream-nodes="upstreamNodes"
            @update:model-value="(v) => (selectedNode!.config.items = v)"
          />

          <!-- HTTP Request -->
          <template v-if="selectedNode.type === 'http.request'">
            <div class="grid grid-cols-3 gap-2">
              <a-select v-model:value="selectedNode.config.method" size="small">
                <a-select-option value="GET">GET</a-select-option>
                <a-select-option value="POST">POST</a-select-option>
                <a-select-option value="PUT">PUT</a-select-option>
                <a-select-option value="PATCH">PATCH</a-select-option>
                <a-select-option value="DELETE">DELETE</a-select-option>
              </a-select>
              <div class="col-span-2">
                <WorkflowsExpressionInput
                  :model-value="String(selectedNode.config.url || '')"
                  :upstream-nodes="upstreamNodes"
                  @update:model-value="(v) => (selectedNode!.config.url = v)"
                />
              </div>
            </div>
          </template>

          <!-- Script Run -->
          <div v-if="selectedNode.type === 'script.run'">
            <label class="block text-[11.5px] font-medium opacity-75 mb-1">Inline JavaScript</label>
            <a-textarea
              v-model:value="selectedNode.config.code"
              :rows="5"
              class="font-mono text-xs"
              placeholder="output.text('Hello from workflow script!'); return { ok: true };"
            />
          </div>

          <!-- Wave 1 Feature 3: Ask RoyAI / Extract JSON Action Node -->
          <template v-if="selectedNode.type === 'ai_prompt' || selectedNode.type === 'ai.generate'">
            <div class="space-y-1.5">
              <label class="block text-[11.5px] font-medium opacity-75">
                {{ $t('phase7.nocoAi.wfAiPromptLabel') }}
              </label>
              <a-textarea
                v-model:value="selectedNode.config.promptTemplate"
                :rows="4"
                size="small"
                placeholder="Summarize {{record.Title}} and extract priority as JSON..."
              />
            </div>

            <div class="space-y-1">
              <label class="block text-[11.5px] font-medium opacity-75">
                {{ $t('phase7.nocoAi.wfAiOutputMode') }}
              </label>
              <a-segmented
                :value="selectedNode.config.outputMode || 'text'"
                size="small"
                block
                :options="[
                  { label: $t('phase7.nocoAi.wfAiModeText'), value: 'text' },
                  { label: $t('phase7.nocoAi.wfAiModeJson'), value: 'json' },
                ]"
                @change="(v: any) => (selectedNode!.config.outputMode = v)"
              />
            </div>

            <div class="space-y-1.5">
              <label class="block text-[11.5px] font-medium opacity-75">
                Target Table (Optional write-back)
              </label>
              <a-select
                v-model:value="selectedNode.config.targetTableId"
                size="small"
                style="width: 100%"
                allow-clear
                placeholder="Use trigger table"
              >
                <a-select-option v-for="t in baseStore.tables" :key="t.id" :value="t.id">
                  {{ t.title }}
                </a-select-option>
              </a-select>
            </div>

            <div class="space-y-2 pt-1">
              <div class="flex items-center justify-between">
                <label class="text-[11.5px] font-medium opacity-75">
                  {{ $t('phase7.nocoAi.wfAiFieldMapping') }}
                </label>
                <a-button size="small" type="link" class="!p-0 !h-auto" @click="addAiFieldMapping">
                  + {{ $t('phase7.nocoAi.wfAiAddMapping') }}
                </a-button>
              </div>
              <div
                v-for="(mp, mIdx) in ensureAiMappings(selectedNode.config)"
                :key="mIdx"
                class="flex items-center gap-1"
              >
                <a-input v-model:value="mp.targetField" size="small" placeholder="Target Field" />
                <span class="opacity-50">←</span>
                <a-input
                  v-model:value="mp.sourceKey"
                  size="small"
                  :placeholder="selectedNode.config.outputMode === 'json' ? 'JSON key' : 'text'"
                />
                <a-button size="small" danger type="text" @click="removeAiFieldMapping(mIdx)">×</a-button>
              </div>
            </div>
          </template>

          <!-- Email / Integration Message -->
          <template v-if="selectedNode.type.includes('email') || selectedNode.type.includes('send_message')">
            <WorkflowsExpressionInput
              :model-value="String(selectedNode.config.to || selectedNode.config.webhookUrl || '')"
              label="Recipient / Webhook URL"
              :upstream-nodes="upstreamNodes"
              @update:model-value="(v) => (selectedNode!.config.to = v)"
            />
            <WorkflowsExpressionInput
              :model-value="String(selectedNode.config.message || selectedNode.config.body || '')"
              label="Message Body"
              :upstream-nodes="upstreamNodes"
              @update:model-value="(v) => (selectedNode!.config.message = v)"
            />
          </template>

          <!-- Retry On Failure -->
          <div class="flex items-center justify-between pt-2 border-t" :style="{ borderColor: 'var(--nc-border-subtle)' }">
            <span>{{ $t('phase5.workflows.retryOnFailure') }}</span>
            <a-switch v-model:checked="selectedNode.retryOnFailure" size="small" />
          </div>

          <!-- Test Step (POST /jobs/listen) -->
          <div class="pt-2 border-t space-y-2" :style="{ borderColor: 'var(--nc-border-subtle)' }">
            <div class="flex items-center justify-between">
              <span class="font-semibold">{{ $t('phase5.workflows.testStep') }}</span>
              <a-button size="small" type="primary" ghost :loading="testingStep" @click="testSelectedStep">
                {{ $t('phase5.workflows.runThisStep') }}
              </a-button>
            </div>
            <pre
              v-if="stepTestResult"
              class="p-2.5 rounded-lg text-[11px] overflow-x-auto m-0 font-mono"
              :style="{ backgroundColor: 'var(--color-gray-50)' }"
            >{{ JSON.stringify(stepTestResult, null, 2) }}</pre>
          </div>
        </div>
      </aside>
    </div>

    <!-- TAB 2: EXECUTION LOGS & RUN PLAYBACK -->
    <div v-else-if="activeTab === 'logs'" class="flex-1 min-h-0 flex overflow-hidden text-xs">
      <!-- Run History List -->
      <aside
        class="w-[320px] shrink-0 border-r overflow-y-auto p-3 space-y-2"
        :style="{ backgroundColor: 'var(--nc-bg-elevated)', borderColor: 'var(--nc-grid-line)' }"
      >
        <div class="flex items-center justify-between pb-1">
          <span class="font-semibold">{{ $t('phase5.workflows.runHistory') }} ({{ runs.length }})</span>
          <a-button size="small" @click="loadRuns">{{ $t('common.refresh') }}</a-button>
        </div>

        <div v-if="runs.length === 0" class="opacity-60 py-8 text-center">
          {{ $t('common.empty') }}
        </div>

        <div
          v-for="r in runs"
          :key="r.id"
          class="p-2.5 rounded-lg border cursor-pointer transition-colors"
          :style="{
            borderColor: selectedRun?.id === r.id ? '#166EE1' : 'var(--nc-border-subtle)',
            backgroundColor: selectedRun?.id === r.id ? 'rgba(22, 110, 225,0.06)' : 'transparent',
          }"
          @click="selectRun(r.id)"
        >
          <div class="flex items-center justify-between">
            <a-tag :color="statusColor(r.status)" class="!m-0">{{ r.status }}</a-tag>
            <span class="opacity-60 text-[10.5px]">{{ new Date(r.created_at).toLocaleTimeString() }}</span>
          </div>
          <div class="font-mono text-[11px] mt-1 opacity-75 truncate">{{ r.id }} · {{ r.trigger_type }}</div>
        </div>
      </aside>

      <!-- Step-Through Run Playback Viewer -->
      <div class="flex-1 overflow-y-auto p-5 space-y-4">
        <template v-if="selectedRun">
          <div class="flex items-center justify-between flex-wrap gap-2">
            <div class="flex items-center gap-2">
              <span class="font-semibold text-sm">{{ $t('phase5.workflows.runPlayback') }}</span>
              <a-tag :color="statusColor(selectedRun.status)">{{ selectedRun.status }}</a-tag>
            </div>
            <div class="flex items-center gap-1.5">
              <a-button
                size="small"
                :disabled="playbackIdx <= 0"
                @click="playbackIdx = Math.max(0, playbackIdx - 1)"
              >
                ← Prev
              </a-button>
              <span class="px-2 font-mono">
                Step {{ playbackSteps.length ? playbackIdx + 1 : 0 }} / {{ playbackSteps.length }}
              </span>
              <a-button
                size="small"
                :disabled="playbackIdx >= playbackSteps.length - 1"
                @click="playbackIdx = Math.min(playbackSteps.length - 1, playbackIdx + 1)"
              >
                Next →
              </a-button>
              <a-button size="small" @click="controlSelectedRun('pause')">Pause</a-button>
              <a-button size="small" type="primary" ghost @click="controlSelectedRun('retry')">
                Retry
              </a-button>
            </div>
          </div>

          <div class="space-y-2">
            <div
              v-for="(step, idx) in playbackSteps"
              :key="step.id"
              class="p-3 rounded-xl border cursor-pointer space-y-2"
              :style="{
                borderColor: idx === playbackIdx ? '#166EE1' : 'var(--nc-border-subtle)',
                backgroundColor: idx === playbackIdx ? 'rgba(22, 110, 225,0.05)' : 'var(--nc-bg-elevated)',
              }"
              @click="playbackIdx = idx"
            >
              <div class="flex items-center justify-between">
                <div class="font-semibold flex items-center gap-2">
                  <span>{{ idx + 1 }}. {{ step.node_label }}</span>
                  <a-tag class="!m-0">{{ step.node_type }}</a-tag>
                  <a-tag :color="statusColor(step.status)" class="!m-0">{{ step.status }}</a-tag>
                </div>
                <span class="font-mono opacity-60">{{ step.duration_ms }}ms</span>
              </div>
              <div v-if="idx === playbackIdx" class="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1">
                <div>
                  <div class="text-[10.5px] font-semibold opacity-65 mb-1">Input</div>
                  <pre class="p-2 rounded bg-black/5 text-[11px] overflow-x-auto m-0 font-mono">{{ JSON.stringify(step.input_json, null, 2) }}</pre>
                </div>
                <div>
                  <div class="text-[10.5px] font-semibold opacity-65 mb-1">Output</div>
                  <pre class="p-2 rounded bg-black/5 text-[11px] overflow-x-auto m-0 font-mono">{{ JSON.stringify(step.output_json ?? { error: step.error_message }, null, 2) }}</pre>
                </div>
              </div>
            </div>
          </div>
        </template>
        <div v-else class="opacity-60 py-12 text-center">
          {{ $t('phase5.workflows.selectRunHint') }}
        </div>
      </div>
    </div>

    <!-- TAB 3: SETTINGS -->
    <div v-else class="flex-1 overflow-y-auto p-6 max-w-xl space-y-4 text-xs">
      <div>
        <label class="block font-medium mb-1">{{ $t('fields.description') }}</label>
        <a-textarea v-model:value="localDesc" :rows="3" />
      </div>
      <div class="flex justify-between pt-2">
        <a-button danger @click="emit('delete', workflow.id)">
          {{ $t('common.delete') }}
        </a-button>
        <a-button type="primary" @click="saveDraft">{{ $t('common.save') }}</a-button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { VueFlow, type Connection } from '@vue-flow/core';
import { Background } from '@vue-flow/background';
import { Controls } from '@vue-flow/controls';
import { MiniMap } from '@vue-flow/minimap';
import '@vue-flow/core/dist/style.css';
import '@vue-flow/core/dist/theme-default.css';
import '@vue-flow/controls/dist/style.css';
import '@vue-flow/minimap/dist/style.css';
import {
  WORKFLOW_CORE_NODES,
  WORKFLOW_INTEGRATION_NODES,
  WORKFLOW_TRIGGERS,
  type WorkflowDto,
  type WorkflowGraph,
  type WorkflowGraphNode,
  type WorkflowNodeCatalogItem,
  type WorkflowRunDto,
} from '@nc/shared';
import { message } from 'ant-design-vue';

const props = defineProps<{
  workflow: WorkflowDto;
}>();

const emit = defineEmits<{
  updated: [wf: WorkflowDto];
  delete: [wfId: string];
}>();

const { t, te } = useI18n();
const api = useApi();
const baseStore = useBaseStore();

const activeTab = ref<'editor' | 'logs' | 'settings'>('editor');
const localTitle = ref(props.workflow.title);
const localDesc = ref(props.workflow.description || '');
const localActive = ref(props.workflow.is_active);
const nodeSearch = ref('');

const graphNodes = ref<WorkflowGraphNode[]>([]);
const vfNodes = ref<any[]>([]);
const vfEdges = ref<any[]>([]);
const selectedNodeId = ref<string | null>(null);

const saving = ref(false);
const publishing = ref(false);
const running = ref(false);
const testingStep = ref(false);
const stepTestResult = ref<any>(null);

const runs = ref<WorkflowRunDto[]>([]);
const selectedRun = ref<WorkflowRunDto | null>(null);
const playbackIdx = ref(0);

const playbackSteps = computed(() => selectedRun.value?.steps || []);
const selectedNode = computed(() =>
  graphNodes.value.find((n) => n.id === selectedNodeId.value) || null,
);
const upstreamNodes = computed(() =>
  graphNodes.value.filter((n) => n.id !== selectedNodeId.value),
);

const fieldsJsonText = computed(() => {
  try {
    return JSON.stringify(selectedNode.value?.config?.fields || {}, null, 2);
  } catch {
    return '{}';
  }
});

function onFieldsJsonEdit(val: string) {
  if (!selectedNode.value) return;
  try {
    selectedNode.value.config.fields = JSON.parse(val);
  } catch {
    // Wait until valid JSON
  }
}

function nodeLabel(item: WorkflowNodeCatalogItem): string {
  const key = `phase5.workflows.nodes.${item.type.replace(/\./g, '_')}`;
  return te(key) ? t(key) : item.label;
}

const catalogSections = computed(() => {
  const q = nodeSearch.value.trim().toLowerCase();
  const filt = (arr: readonly WorkflowNodeCatalogItem[]) =>
    arr
      .map((i) => ({ ...i, label: nodeLabel(i) }))
      .filter((i) =>
        !q ||
        i.label.toLowerCase().includes(q) ||
        i.type.toLowerCase().includes(q),
      );
  return [
    { title: t('phase5.workflows.sectionTriggers'), items: filt(WORKFLOW_TRIGGERS) },
    { title: t('phase5.workflows.sectionCoreNodes'), items: filt(WORKFLOW_CORE_NODES) },
    { title: t('phase5.workflows.sectionIntegrations'), items: filt(WORKFLOW_INTEGRATION_NODES) },
  ];
});

function hydrateFromWorkflow(wf: WorkflowDto) {
  localTitle.value = wf.title;
  localDesc.value = wf.description || '';
  localActive.value = wf.is_active;
  const g: WorkflowGraph = wf.draft_graph_json || { nodes: [], edges: [] };
  graphNodes.value = (g.nodes || []).map((n) => ({
    ...n,
    config: { ...(n.config || {}) },
  }));
  vfNodes.value = graphNodes.value.map((n) => ({
    id: n.id,
    label: `${n.label} (${n.type})`,
    position: n.position || { x: 240, y: 100 },
    style: {
      borderRadius: '10px',
      border: '1.5px solid #166EE1',
      padding: '8px 14px',
      fontSize: '12px',
      fontWeight: '600',
      background: 'var(--nc-bg-elevated)',
      color: 'var(--nc-text-primary)',
    },
  }));
  vfEdges.value = (g.edges || []).map((e) => ({
    id: e.id,
    source: e.source,
    target: e.target,
    sourceHandle: e.sourceHandle ?? undefined,
    label: e.label,
    animated: true,
  }));
}

function addNodeFromCatalog(item: WorkflowNodeCatalogItem) {
  const id = `node_${Date.now().toString(36)}`;
  const prev = graphNodes.value[graphNodes.value.length - 1];
  const pos = prev ? { x: prev.position.x, y: prev.position.y + 110 } : { x: 240, y: 80 };
  const newNode: WorkflowGraphNode = {
    id,
    type: item.type,
    label: item.label,
    position: pos,
    config:
      item.type === 'http.request'
        ? { method: 'GET', url: '' }
        : item.type === 'ai_prompt' || item.type === 'ai.generate'
          ? {
              promptTemplate: 'Summarize {{record.Title}} and classify priority (High or Normal).',
              outputMode: 'json',
              targetTableId: baseStore.tables[0]?.id || undefined,
              fieldMapping: [],
            }
          : {},
  };
  graphNodes.value.push(newNode);
  vfNodes.value.push({
    id,
    label: `${newNode.label} (${newNode.type})`,
    position: pos,
    style: {
      borderRadius: '10px',
      border: `1.5px solid ${item.color}`,
      padding: '8px 14px',
      fontSize: '12px',
      fontWeight: '600',
      background: 'var(--nc-bg-elevated)',
      color: 'var(--nc-text-primary)',
    },
  });
  if (prev) {
    vfEdges.value.push({
      id: `e_${prev.id}_${id}`,
      source: prev.id,
      target: id,
      animated: true,
    });
  }
  selectedNodeId.value = id;
  stepTestResult.value = null;
}

function onNodeClick(ev: { node: any }) {
  selectedNodeId.value = ev.node.id;
  stepTestResult.value = null;
}

function ensureAiMappings(cfg: Record<string, any>): Array<{ targetField: string; sourceKey: string }> {
  if (!Array.isArray(cfg.fieldMapping)) {
    cfg.fieldMapping = [];
  }
  return cfg.fieldMapping;
}

function addAiFieldMapping() {
  if (!selectedNode.value) return;
  const list = ensureAiMappings(selectedNode.value.config);
  list.push({ targetField: '', sourceKey: selectedNode.value.config.outputMode === 'json' ? 'summary' : '' });
}

function removeAiFieldMapping(idx: number) {
  if (!selectedNode.value || !Array.isArray(selectedNode.value.config.fieldMapping)) return;
  selectedNode.value.config.fieldMapping.splice(idx, 1);
}

function onConnect(conn: Connection) {
  if (!conn.source || !conn.target) return;
  vfEdges.value.push({
    id: `e_${conn.source}_${conn.target}_${Date.now()}`,
    source: conn.source,
    target: conn.target,
    sourceHandle: conn.sourceHandle ?? undefined,
    animated: true,
  });
}

function syncGraphFromFlow() {
  for (const vn of vfNodes.value) {
    const gn = graphNodes.value.find((n) => n.id === vn.id);
    if (gn) gn.position = { x: Math.round(vn.position.x), y: Math.round(vn.position.y) };
  }
}

function updateSelectedLabel(nextLabel: string) {
  if (!selectedNode.value) return;
  selectedNode.value.label = nextLabel;
  const vn = vfNodes.value.find((n) => n.id === selectedNode.value!.id);
  if (vn) vn.label = `${nextLabel} (${selectedNode.value.type})`;
}

function deleteSelectedNode() {
  if (!selectedNodeId.value) return;
  const id = selectedNodeId.value;
  graphNodes.value = graphNodes.value.filter((n) => n.id !== id);
  vfNodes.value = vfNodes.value.filter((n) => n.id !== id);
  vfEdges.value = vfEdges.value.filter((e) => e.source !== id && e.target !== id);
  selectedNodeId.value = null;
}

function buildGraphPayload(): WorkflowGraph {
  syncGraphFromFlow();
  return {
    nodes: graphNodes.value,
    edges: vfEdges.value.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      sourceHandle: e.sourceHandle ?? null,
      label: typeof e.label === 'string' ? e.label : undefined,
    })),
  };
}

function needsTable(type: string) {
  return type.startsWith('record.') || type === 'field.changed' || type === 'button.clicked';
}

function statusColor(status: string) {
  if (status === 'succeeded') return 'green';
  if (status === 'failed') return 'red';
  if (status === 'running') return 'blue';
  if (status === 'paused') return 'orange';
  return 'default';
}

async function saveDraft() {
  saving.value = true;
  try {
    const updated = await api.request<WorkflowDto>(`/api/v1/workflows/${props.workflow.id}`, {
      method: 'PATCH',
      body: {
        title: localTitle.value,
        description: localDesc.value,
        is_active: localActive.value,
        draft_graph_json: buildGraphPayload(),
      },
    });
    emit('updated', updated);
    message.success('Draft saved');
  } finally {
    saving.value = false;
  }
}

async function publishWorkflow() {
  publishing.value = true;
  try {
    await saveDraft();
    const published = await api.request<WorkflowDto>(
      `/api/v1/workflows/${props.workflow.id}/publish`,
      { method: 'POST' },
    );
    localActive.value = published.is_active;
    emit('updated', published);
    message.success(`Published v${published.version}`);
  } finally {
    publishing.value = false;
  }
}

async function testSelectedStep() {
  if (!selectedNode.value) return;
  testingStep.value = true;
  stepTestResult.value = null;
  try {
    stepTestResult.value = await api.request('/jobs/listen', {
      method: 'POST',
      body: {
        workflowId: props.workflow.id,
        node: selectedNode.value,
        sampleContext: {},
      },
    });
  } catch (err: any) {
    stepTestResult.value = { ok: false, error: err?.data?.message || err?.message };
  } finally {
    testingStep.value = false;
  }
}

async function runNow() {
  running.value = true;
  try {
    await saveDraft();
    const run = await api.request<WorkflowRunDto>(`/api/v1/workflows/${props.workflow.id}/run`, {
      method: 'POST',
      body: { payload: {}, useDraft: true },
    });
    activeTab.value = 'logs';
    await loadRuns();
    selectedRun.value = run;
    playbackIdx.value = 0;
    message.success(`Workflow run ${run.status}`);
  } catch (err: any) {
    message.error(err?.data?.message || 'Run failed');
  } finally {
    running.value = false;
  }
}

async function loadRuns() {
  runs.value = await api.request<WorkflowRunDto[]>(`/api/v1/workflows/${props.workflow.id}/runs`);
}

async function selectRun(runId: string) {
  selectedRun.value = await api.request<WorkflowRunDto>(`/api/v1/workflow-runs/${runId}`);
  playbackIdx.value = 0;
}

async function controlSelectedRun(action: 'pause' | 'resume' | 'cancel' | 'retry') {
  if (!selectedRun.value) return;
  const res = await api.request<WorkflowRunDto>(
    `/api/v1/workflow-runs/${selectedRun.value.id}/${action}`,
    { method: 'POST' },
  );
  await loadRuns();
  if (action === 'retry' || action === 'resume') {
    selectedRun.value = res;
    playbackIdx.value = 0;
  }
  message.success(`Run ${action} executed`);
}

watch(() => props.workflow.id, () => {
  hydrateFromWorkflow(props.workflow);
  loadRuns();
}, { immediate: true });
</script>

<style scoped>
:deep(.vue-flow__minimap) {
  background-color: var(--nc-bg-elevated) !important;
  border: 1px solid var(--nc-border-subtle);
  border-radius: 8px;
}
:deep(.vue-flow__controls) {
  background-color: var(--nc-bg-elevated) !important;
  border: 1px solid var(--nc-border-subtle);
  border-radius: 8px;
  overflow: hidden;
}
:deep(.vue-flow__controls-button) {
  background-color: var(--nc-bg-elevated) !important;
  color: var(--nc-text-primary) !important;
  border-bottom-color: var(--nc-border-subtle) !important;
}
:deep(.vue-flow__controls-button svg) {
  fill: currentColor !important;
}
</style>
