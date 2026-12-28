<template>
  <div class="nc-script-ide flex-1 min-h-0 flex flex-col overflow-hidden">
    <!-- Top 48px Script IDE Toolbar -->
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
        <a-button size="small" class="shrink-0" @click="templatesModalOpen = true">
          {{ $t('phase5.scripts.templatesBtn') }} ({{ templates.length }})
        </a-button>
        <div class="flex items-center gap-1 text-xs shrink-0 whitespace-nowrap">
          <span class="opacity-65">{{ $t('phase5.scripts.timeoutMs') }}:</span>
          <a-input-number
            v-model:value="localTimeoutMs"
            size="small"
            :min="200"
            :max="60000"
            :step="500"
            style="width: 82px"
          />
        </div>
      </div>

      <div class="flex items-center gap-2 shrink-0">
        <a-button size="small" @click="printScript">{{ $t('common.print') }}</a-button>
        <a-button size="small" danger @click="emit('delete', script.id)">
          {{ $t('common.delete') }}
        </a-button>
        <a-button size="small" :loading="saving" @click="saveScript">
          {{ $t('common.save') }}
        </a-button>
        <a-button size="small" type="primary" :loading="running" @click="runScript">
          ▶ {{ $t('phase5.scripts.run') }}
        </a-button>
      </div>
    </div>

    <!-- Center Split: Monaco Editor + 340px Playground Console -->
    <div class="flex-1 min-h-0 flex overflow-hidden">
      <!-- Left: Monaco Code Editor -->
      <div class="flex-1 min-w-0 flex flex-col overflow-hidden">
        <!-- Globals Reference Bar -->
        <div
          class="px-3 py-1.5 border-b text-[11px] flex items-center justify-between gap-2 shrink-0"
          :style="{
            backgroundColor: 'var(--color-gray-50)',
            borderColor: 'var(--nc-border-subtle)',
            color: 'var(--nc-text-secondary)',
          }"
        >
          <div class="truncate font-mono">
            <span class="font-semibold opacity-75">Sandbox globals:</span>
            base · table · view · field · record · input · output · script · cursor · fetch
          </div>
          <a-select
            v-model:value="activeTableId"
            size="small"
            style="width: 170px"
            placeholder="Context Table"
            allow-clear
          >
            <a-select-option v-for="t in baseStore.tables" :key="t.id" :value="t.id">
              {{ t.title }}
            </a-select-option>
          </a-select>
        </div>

        <!-- Monaco Container -->
        <div ref="monacoHost" class="flex-1 min-h-0 w-full relative">
          <textarea
            v-if="fallbackEditor"
            v-model="localCode"
            class="w-full h-full p-4 font-mono text-xs border-0 outline-none resize-none"
            :style="{
              backgroundColor: 'var(--nc-bg-canvas)',
              color: 'var(--nc-text-primary)',
            }"
          />
        </div>
      </div>

      <!-- Right: 340px Playground Console (.nc-playground-container) -->
      <aside
        class="nc-playground-container w-[340px] shrink-0 border-l flex flex-col overflow-hidden text-xs"
        :style="{ backgroundColor: 'var(--nc-bg-elevated)', borderColor: 'var(--nc-grid-line)' }"
      >
        <header
          class="h-[38px] px-3 border-b flex items-center justify-between shrink-0"
          :style="{ borderColor: 'var(--nc-border-subtle)' }"
        >
          <div class="font-semibold flex items-center gap-1.5">
            <span>{{ $t('phase5.scripts.playground') }}</span>
            <a-tag v-if="lastRun" :color="runStatusColor(lastRun.status)" class="!m-0 !text-[10px]">
              {{ lastRun.status }} · {{ lastRun.duration_ms }}ms
            </a-tag>
          </div>
          <a-button size="small" type="text" @click="clearOutput">
            {{ $t('common.clear') }}
          </a-button>
        </header>

        <div class="flex-1 overflow-y-auto p-3 space-y-2.5">
          <!-- Running indicator -->
          <div v-if="running" class="py-6 text-center opacity-70">
            <a-spin size="small" />
            <div class="mt-2">{{ $t('phase5.scripts.executing') }}</div>
          </div>

          <!-- Error / Timeout Alert -->
          <a-alert
            v-if="lastRun?.error_message"
            type="error"
            show-icon
            :message="lastRun.status === 'timeout' ? $t('phase5.scripts.timeoutError') : 'Execution Error'"
            :description="lastRun.error_message"
          />

          <!-- script.step Progress Cards -->
          <div v-if="stepCards.length > 0" class="space-y-1.5">
            <div class="text-[10.5px] font-semibold uppercase tracking-wider opacity-60">
              Steps
            </div>
            <div
              v-for="(st, idx) in stepCards"
              :key="idx"
              class="px-2.5 py-2 rounded-lg border flex items-center justify-between gap-2"
              :style="{
                borderColor:
                  st.status === 'failed'
                    ? '#ef4444'
                    : st.status === 'completed'
                      ? '#22c55e'
                      : 'var(--nc-border-subtle)',
                backgroundColor: 'var(--color-gray-50)',
              }"
            >
              <span class="font-medium truncate">{{ st.label }}</span>
              <a-tag
                :color="
                  st.status === 'failed'
                    ? 'red'
                    : st.status === 'completed'
                      ? 'green'
                      : 'blue'
                "
                class="!m-0 !text-[10px]"
              >
                {{ st.status }}
              </a-tag>
            </div>
          </div>

          <!-- Rich output.* blocks -->
          <div v-for="(item, idx) in richOutputs" :key="idx" class="space-y-1">
            <!-- output.markdown (rendered as sanitized HTML) -->
            <div
              v-if="item.type === 'markdown'"
              class="p-2.5 rounded-lg border leading-relaxed nc-script-markdown"
              :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--color-gray-50)' }"
              v-html="renderSafeMarkdown(String(item.content || ''))"
            />

            <!-- output.text -->
            <div
              v-else-if="item.type === 'text'"
              class="p-2 rounded-lg font-mono text-[11.5px] whitespace-pre-wrap"
              :style="{ backgroundColor: 'var(--color-gray-50)' }"
            >
              {{ item.content }}
            </div>

            <!-- output.table -->
            <div
              v-else-if="item.type === 'table' && Array.isArray(item.content) && item.content.length"
              class="rounded-lg border overflow-x-auto"
              :style="{ borderColor: 'var(--nc-border-subtle)' }"
            >
              <table class="w-full text-[11px] border-collapse">
                <thead>
                  <tr :style="{ backgroundColor: 'var(--color-gray-50)' }">
                    <th
                      v-for="col in Object.keys(item.content[0] || {})"
                      :key="col"
                      class="px-2 py-1 text-left border-b font-semibold"
                      :style="{ borderColor: 'var(--nc-border-subtle)' }"
                    >
                      {{ col }}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="(row, rIdx) in item.content" :key="rIdx">
                    <td
                      v-for="col in Object.keys(item.content[0] || {})"
                      :key="col"
                      class="px-2 py-1 border-b font-mono"
                      :style="{ borderColor: 'var(--nc-border-subtle)' }"
                    >
                      {{ row?.[col] }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <!-- output.inspect -->
            <pre
              v-else-if="item.type === 'inspect'"
              class="p-2 rounded-lg font-mono text-[11px] overflow-x-auto m-0 border"
              :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--color-gray-50)' }"
            >{{ JSON.stringify(item.content, null, 2) }}</pre>
          </div>

          <!-- Return Value -->
          <div v-if="lastResult?.returnValue !== undefined && lastResult?.returnValue !== null">
            <div class="text-[10.5px] font-semibold uppercase tracking-wider opacity-60 mb-1">
              Return Value
            </div>
            <pre
              class="p-2 rounded-lg font-mono text-[11px] overflow-x-auto m-0"
              :style="{ backgroundColor: 'var(--color-gray-50)' }"
            >{{ JSON.stringify(lastResult.returnValue, null, 2) }}</pre>
          </div>

          <!-- Console Logs -->
          <div v-if="consoleLogs.length > 0" class="space-y-1">
            <div class="text-[10.5px] font-semibold uppercase tracking-wider opacity-60">
              Console ({{ consoleLogs.length }})
            </div>
            <div
              v-for="(line, idx) in consoleLogs"
              :key="idx"
              class="px-2 py-1 rounded font-mono text-[11px]"
              :style="{
                backgroundColor:
                  line.level === 'error'
                    ? 'rgba(239,68,68,0.08)'
                    : line.level === 'warn'
                      ? 'rgba(245,158,11,0.08)'
                      : 'var(--color-gray-50)',
              }"
            >
              [{{ line.level }}] {{ line.message }}
            </div>
          </div>

          <div
            v-if="!running && !lastRun"
            class="py-12 text-center opacity-55"
          >
            {{ $t('phase5.scripts.playgroundEmpty') }}
          </div>
        </div>
      </aside>
    </div>

    <!-- 8 Built-in Script Templates Modal -->
    <a-modal
      v-model:open="templatesModalOpen"
      :title="$t('phase5.scripts.templatesTitle')"
      :footer="null"
      :width="760"
    >
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
        <div
          v-for="tpl in templates"
          :key="tpl.key"
          class="p-3.5 rounded-xl border hover:border-[#166EE1] cursor-pointer transition-colors space-y-1.5"
          :style="{ borderColor: 'var(--nc-border-subtle)' }"
          @click="applyTemplate(tpl)"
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
  type ScriptRunDto,
} from '@nc/shared';
import { message } from 'ant-design-vue';
import { renderSafeMarkdown } from '~/utils/cellFormat';

const props = defineProps<{
  script: ScriptDto;
}>();

const emit = defineEmits<{
  updated: [script: ScriptDto];
  delete: [scriptId: string];
}>();

const api = useApi();
const baseStore = useBaseStore();

const localTitle = ref(props.script.title);
const localCode = ref(props.script.code || '');
const localTimeoutMs = ref(Number(props.script.settings_json?.timeoutMs) || 15000);
const activeTableId = ref<string | undefined>(baseStore.activeTable?.id || baseStore.tables[0]?.id);
const saving = ref(false);
const running = ref(false);
const templatesModalOpen = ref(false);
const templates = ref<BuiltinScriptTemplate[]>([...BUILTIN_SCRIPT_TEMPLATES]);

const lastRun = ref<ScriptRunDto | null>(null);
const lastResult = ref<any>(null);

const monacoHost = ref<HTMLElement | null>(null);
const fallbackEditor = ref(false);
let editorInstance: any = null;
let syncingFromMonaco = false;

const stepCards = computed(() =>
  richOutputs.value
    .filter((o: any) => o.type === 'step')
    .map((o: any) => ({
      label: o.title || String(o.content || ''),
      status: o.color === 'red' ? 'failed' : 'completed',
    })),
);
const richOutputs = computed(() =>
  Array.isArray(lastResult.value?.outputs)
    ? lastResult.value.outputs
    : Array.isArray(lastRun.value?.outputs_json)
      ? lastRun.value.outputs_json
      : [],
);
const consoleLogs = computed(() =>
  Array.isArray(lastResult.value?.logs)
    ? lastResult.value.logs
    : Array.isArray(lastRun.value?.logs_json)
      ? lastRun.value.logs_json
      : [],
);

function runStatusColor(status: string) {
  if (status === 'succeeded') return 'green';
  if (status === 'timeout') return 'orange';
  if (status === 'failed') return 'red';
  return 'blue';
}

function clearOutput() {
  lastRun.value = null;
  lastResult.value = null;
}

function applyTemplate(tpl: BuiltinScriptTemplate) {
  localTitle.value = tpl.title;
  localCode.value = tpl.code;
  if (editorInstance) {
    editorInstance.setValue(tpl.code);
  }
  templatesModalOpen.value = false;
  message.success(`Loaded template: ${tpl.title}`);
}

async function saveScript() {
  saving.value = true;
  try {
    const updated = await api.patch<ScriptDto>(`/api/v1/scripts/${props.script.id}`, {
      title: localTitle.value,
      code: localCode.value,
      settings_json: {
        ...(props.script.settings_json || {}),
        timeoutMs: localTimeoutMs.value,
      },
    });
    emit('updated', updated);
    message.success('Script saved');
  } catch (e: any) {
    message.error(e?.data?.message || e?.message || 'Save failed');
  } finally {
    saving.value = false;
  }
}

async function runScript() {
  running.value = true;
  try {
    const res = await api.post<{ run: ScriptRunDto; result: any }>(
      `/api/v1/bases/${props.script.base_id}/scripts/run`,
      {
        scriptId: props.script.id,
        code: localCode.value,
        tableId: activeTableId.value,
        timeoutMs: localTimeoutMs.value,
      },
    );
    lastRun.value = res.run;
    lastResult.value = res.result;
  } catch (e: any) {
    message.error(e?.data?.message || e?.message || 'Script execution failed');
  } finally {
    running.value = false;
  }
}

function printScript() {
  if (import.meta.client) {
    window.print();
  }
}

onMounted(async () => {
  if (!import.meta.client || !monacoHost.value) return;
  try {
    const win = window as any;
    if (!win.MonacoEnvironment) {
      const workerBlob = new Blob(['self.onmessage = function() {};'], {
        type: 'application/javascript',
      });
      const workerUrl = URL.createObjectURL(workerBlob);
      win.MonacoEnvironment = {
        getWorker() {
          return new Worker(workerUrl);
        },
        getWorkerUrl() {
          return workerUrl;
        },
      };
    }
    const monaco = await import('monaco-editor');
    const isDark = document.documentElement.classList.contains('dark');
    editorInstance = monaco.editor.create(monacoHost.value, {
      value: localCode.value,
      language: 'javascript',
      theme: isDark ? 'vs-dark' : 'vs',
      minimap: { enabled: false },
      fontSize: 13,
      automaticLayout: true,
      scrollBeyondLastLine: false,
      tabSize: 2,
    });
    editorInstance.onDidChangeModelContent(() => {
      syncingFromMonaco = true;
      localCode.value = editorInstance.getValue();
      syncingFromMonaco = false;
    });
  } catch {
    fallbackEditor.value = true;
  }
});

watch(
  () => props.script.id,
  () => {
    localTitle.value = props.script.title;
    localCode.value = props.script.code || '';
    localTimeoutMs.value = Number(props.script.settings_json?.timeoutMs) || 15000;
    lastRun.value = null;
    lastResult.value = null;
    if (editorInstance && !syncingFromMonaco) {
      editorInstance.setValue(localCode.value);
    }
  },
);

onBeforeUnmount(() => {
  editorInstance?.dispose?.();
  editorInstance = null;
});
</script>
