<template>
  <div class="space-y-1">
    <div class="flex items-center justify-between">
      <label v-if="label" class="text-[11.5px] font-medium opacity-75">{{ label }}</label>
      <a-popover trigger="click" placement="leftTop">
        <template #content>
          <div class="w-[260px] max-h-[260px] overflow-y-auto space-y-1.5 text-xs">
            <div class="font-semibold text-[11.5px] opacity-70">
              {{ $t('phase5.workflows.insertVariable') }}
            </div>
            <button
              v-for="item in variableOptions"
              :key="item.expr"
              type="button"
              class="w-full text-left px-2 py-1.5 rounded border-0 bg-transparent hover:bg-[var(--nc-hover-bg)] cursor-pointer flex items-center justify-between gap-2"
              :style="{ color: 'var(--nc-text-primary)' }"
              @click="insertExpr(item.expr)"
            >
              <span class="truncate font-medium">{{ item.label }}</span>
              <code class="text-[10px] opacity-60 truncate max-w-[120px]">{{ item.expr }}</code>
            </button>
          </div>
        </template>
        <button
          type="button"
          class="px-1.5 py-0.5 rounded border text-[10.5px] font-medium cursor-pointer bg-transparent hover:border-[#166EE1] hover:text-[#166EE1]"
          :style="{ borderColor: 'var(--nc-border-subtle)', color: 'var(--nc-text-secondary)' }"
          title="Insert dynamic variable chip"
        >
          + {{ $t('phase5.workflows.vars') }}
        </button>
      </a-popover>
    </div>

    <div
      ref="editorHost"
      class="nc-cm-expr-host rounded-lg border px-2 py-1 min-h-[32px] text-xs"
      :style="{
        backgroundColor: 'var(--nc-bg-input)',
        borderColor: 'var(--nc-border-input)',
      }"
    />
  </div>
</template>

<script setup lang="ts">
import { EditorState, RangeSetBuilder } from '@codemirror/state';
import {
  Decoration,
  EditorView,
  ViewPlugin,
  WidgetType,
  type DecorationSet,
  type ViewUpdate,
} from '@codemirror/view';
import type { WorkflowGraphNode } from '@nc/shared';

const props = defineProps<{
  modelValue: string;
  label?: string;
  placeholder?: string;
  upstreamNodes?: WorkflowGraphNode[];
}>();

const emit = defineEmits<{
  'update:modelValue': [value: string];
}>();

const editorHost = ref<HTMLElement | null>(null);
let cmView: EditorView | null = null;
let syncingFromProp = false;

class ExpressionChipWidget extends WidgetType {
  constructor(private readonly expr: string) {
    super();
  }

  toDOM() {
    const span = document.createElement('span');
    span.className = 'nc-workflow-expression';
    span.dataset.expression = this.expr;
    span.contentEditable = 'false';
    const shortLabel = this.expr.split('.').slice(-2).join('.');
    span.textContent = shortLabel;
    span.title = `{{ ${this.expr} }}`;
    span.style.cssText =
      'display:inline-flex;align-items:center;padding:1px 6px;margin:0 2px;border-radius:6px;background:rgba(22, 110, 225,0.14);color:#166EE1;font-family:monospace;font-size:11px;font-weight:600;border:1px solid rgba(22, 110, 225,0.3);';
    return span;
  }

  override ignoreEvent() {
    return false;
  }
}

function buildExprDecorations(view: EditorView): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>();
  const text = view.state.doc.toString();
  const rx = /\{\{\s*([^}]+)\s*\}\}/g;
  let m: RegExpExecArray | null;
  while ((m = rx.exec(text)) !== null) {
    const start = m.index;
    const end = m.index + m[0].length;
    builder.add(
      start,
      end,
      Decoration.replace({
        widget: new ExpressionChipWidget(m[1].trim()),
      }),
    );
  }
  return builder.finish();
}

const expressionChipPlugin = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(view: EditorView) {
      this.decorations = buildExprDecorations(view);
    }
    update(update: ViewUpdate) {
      if (update.docChanged || update.viewportChanged) {
        this.decorations = buildExprDecorations(update.view);
      }
    }
  },
  { decorations: (v) => v.decorations },
);

const variableOptions = computed(() => {
  const opts: Array<{ label: string; expr: string }> = [
    { label: 'Trigger Record ID', expr: 'trigger.record.id' },
    { label: 'Trigger Table ID', expr: 'trigger.tableId' },
    { label: 'Loop Current Item', expr: '$item' },
    { label: 'Loop Index', expr: '$index' },
  ];
  for (const n of props.upstreamNodes || []) {
    const lbl = n.label || n.id;
    opts.push({ label: `${lbl} · Record ID`, expr: `$('${lbl}').record.id` });
    opts.push({ label: `${lbl} · Output`, expr: `$('${lbl}')` });
  }
  return opts;
});

function insertExpr(expr: string) {
  const snippet = `{{ ${expr} }}`;
  if (cmView) {
    const pos = cmView.state.selection.main.head;
    cmView.dispatch({
      changes: { from: pos, to: pos, insert: snippet },
      selection: { anchor: pos + snippet.length },
    });
    cmView.focus();
  } else {
    emit('update:modelValue', `${props.modelValue || ''}${snippet}`);
  }
}

onMounted(() => {
  if (!editorHost.value) return;
  const state = EditorState.create({
    doc: props.modelValue || '',
    extensions: [
      expressionChipPlugin,
      EditorView.lineWrapping,
      EditorView.theme({
        '&': { backgroundColor: 'transparent', fontSize: '12px' },
        '.cm-scroller': { fontFamily: 'inherit' },
        '.cm-content': { padding: '2px 0', caretColor: '#166EE1' },
        '&.cm-focused': { outline: 'none' },
      }),
      EditorView.updateListener.of((update) => {
        if (update.docChanged && !syncingFromProp) {
          emit('update:modelValue', update.state.doc.toString());
        }
      }),
    ],
  });
  cmView = new EditorView({ state, parent: editorHost.value });
});

watch(
  () => props.modelValue,
  (next) => {
    if (!cmView) return;
    const cur = cmView.state.doc.toString();
    if (cur !== (next || '')) {
      syncingFromProp = true;
      cmView.dispatch({ changes: { from: 0, to: cur.length, insert: next || '' } });
      syncingFromProp = false;
    }
  },
);

onBeforeUnmount(() => {
  cmView?.destroy();
  cmView = null;
});
</script>
