<template>
  <div class="space-y-2.5 pb-2">
    <!-- Live Validation Status (stacked cleanly so label never wraps vertically inside 400px popover) -->
    <div class="flex flex-col gap-1.5">
      <span class="text-xs font-semibold whitespace-nowrap">{{ $t('formula.title') }}</span>
      <span
        v-if="validation.valid"
        class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] text-[11.5px] font-medium self-start"
        style="background: rgba(34, 197, 94, 0.14); color: #22c55e"
      >
        <CheckCircle2 class="w-3.5 h-3.5 shrink-0" />
        <span>{{ $t('formula.validReturns') }} {{ validation.returnType || 'unknown' }}</span>
      </span>
      <span
        v-else
        class="nc-formula-error-banner inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] text-[11.5px] font-medium w-full"
        style="background: rgba(239, 68, 68, 0.14); color: #ef4444"
      >
        <AlertCircle class="w-3.5 h-3.5 shrink-0" />
        <span class="leading-snug">
          {{ $t('formula.invalid') }}: {{ localizedValidationError }}
        </span>
      </span>
    </div>

    <!-- Monaco Editor Mount Container -->
    <div
      ref="editorEl"
      class="w-full h-[140px] rounded-lg border overflow-hidden"
      :style="{ borderColor: validation.valid ? 'var(--nc-border-subtle)' : '#ef4444' }"
    />

    <!-- Searchable + Add field or function (92 functions) Catalog -->
    <div
      class="rounded-lg border p-2.5 space-y-2 mb-1"
      :style="{
        backgroundColor: 'var(--color-gray-50)',
        borderColor: 'var(--nc-border-subtle)',
      }"
    >
      <a-input
        v-model:value="catalogSearch"
        size="small"
        :placeholder="$t('formula.searchCatalog')"
        allow-clear
      />

      <div class="max-h-[145px] overflow-y-auto space-y-2 pr-1">
        <div v-if="filteredFields.length > 0">
          <div
            class="text-[10.5px] font-semibold uppercase tracking-wider mb-1"
            :style="{ color: 'var(--nc-text-muted)' }"
          >
            {{ $t('formula.fieldsSection') }}
          </div>
          <div class="flex flex-wrap gap-1">
            <button
              v-for="f in filteredFields"
              :key="f"
              type="button"
              class="px-2 py-0.5 rounded text-[11.5px] font-mono border cursor-pointer hover:border-[#166EE1]"
              :style="{
                backgroundColor: 'var(--nc-bg-elevated)',
                borderColor: 'var(--nc-border-subtle)',
                color: 'var(--nc-text-primary)',
              }"
              @click="insertSnippet(`{${f}}`)"
            >
              { {{ f }} }
            </button>
          </div>
        </div>

        <div>
          <div
            class="text-[10.5px] font-semibold uppercase tracking-wider mb-1"
            :style="{ color: 'var(--nc-text-muted)' }"
          >
            {{ $t('formula.functionsSection') }} ({{ filteredFunctions.length }})
          </div>
          <div class="grid grid-cols-2 gap-1">
            <button
              v-for="fn in filteredFunctions"
              :key="fn.name"
              type="button"
              class="px-2 py-1 rounded text-left border-0 bg-transparent cursor-pointer hover:bg-[var(--nc-hover-bg)] flex items-center justify-between gap-1"
              :title="`${fn.signature} — ${fn.description}`"
              @click="insertSnippet(`${fn.name}()`)"
            >
              <span class="font-mono text-[11.5px] text-[#166EE1] font-semibold">
                {{ fn.name }}()
              </span>
              <span class="text-[10px] opacity-60 capitalize">{{ fn.category }}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { AlertCircle, CheckCircle2 } from 'lucide-vue-next';
import { FORMULA_FUNCTION_CATALOG, validateFormula } from '@nc/formula-engine';

const props = defineProps<{
  modelValue: string;
  availableFields: string[];
}>();

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void;
}>();

const authStore = useAuthStore();
const { t } = useI18n();
const editorEl = ref<HTMLElement | null>(null);
const catalogSearch = ref('');

let monacoInstance: any = null;
let editorInstance: any = null;

const validation = computed(() => validateFormula(props.modelValue || '', props.availableFields));

const localizedValidationError = computed(() => {
  const err = String(validation.value.error || '');
  if (!err) return '';
  if (/cannot be empty/i.test(err)) return t('formula.emptyError');
  const unknownFn = err.match(/^Unknown function:\s*(.+)$/i);
  if (unknownFn) return t('formula.unknownFnError', { name: unknownFn[1] });
  const unknownField = err.match(/^Unknown field:\s*(.+)$/i);
  if (unknownField) return t('formula.unknownFieldError', { name: unknownField[1] });
  return err;
});

const filteredFields = computed(() => {
  const q = catalogSearch.value.trim().toLowerCase();
  if (!q) return props.availableFields;
  return props.availableFields.filter((f) => f.toLowerCase().includes(q));
});

const filteredFunctions = computed(() => {
  const q = catalogSearch.value.trim().toLowerCase();
  if (!q) return FORMULA_FUNCTION_CATALOG;
  return FORMULA_FUNCTION_CATALOG.filter(
    (fn) =>
      fn.name.toLowerCase().includes(q) ||
      fn.description.toLowerCase().includes(q) ||
      fn.category.toLowerCase().includes(q),
  );
});

function insertSnippet(snippet: string) {
  if (editorInstance) {
    const selection = editorInstance.getSelection();
    editorInstance.executeEdits('insert-snippet', [
      {
        range: selection,
        text: snippet,
        forceMoveMarkers: true,
      },
    ]);
    editorInstance.focus();
  } else {
    emit('update:modelValue', `${props.modelValue || ''}${snippet}`);
  }
}

watch(
  () => props.modelValue,
  (val) => {
    if (editorInstance && editorInstance.getValue() !== (val || '')) {
      editorInstance.setValue(val || '');
    }
  },
);

watch(
  () => authStore.resolvedDark,
  (isDark) => {
    if (monacoInstance) {
      monacoInstance.editor.setTheme(isDark ? 'vs-dark' : 'vs');
    }
  },
);

onMounted(async () => {
  if (!import.meta.client || !editorEl.value) return;
  try {
    const monaco = await import('monaco-editor');
    monacoInstance = monaco;

    editorInstance = monaco.editor.create(editorEl.value, {
      value: props.modelValue || '',
      language: 'plaintext',
      theme: authStore.resolvedDark ? 'vs-dark' : 'vs',
      minimap: { enabled: false },
      lineNumbers: 'off',
      glyphMargin: false,
      folding: false,
      scrollBeyondLastLine: false,
      wordWrap: 'on',
      fontSize: 13,
      fontFamily: "'Inter', ui-monospace, SFMono-Regular, Menlo, monospace",
      automaticLayout: true,
      padding: { top: 8, bottom: 8 },
    });

    editorInstance.onDidChangeModelContent(() => {
      emit('update:modelValue', editorInstance.getValue());
    });
  } catch {
    // Graceful fallback if Monaco worker fails in restricted environments
  }
});

onBeforeUnmount(() => {
  editorInstance?.dispose();
  editorInstance = null;
});
</script>
