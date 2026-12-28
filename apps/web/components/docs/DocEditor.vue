<template>
  <div class="nc-doc-shell flex-1 min-h-0 flex flex-col overflow-hidden">
    <!-- Top Document Action Bar (44px) -->
    <div
      class="h-[44px] px-4 border-b flex items-center justify-between gap-2 shrink-0 text-xs"
      :style="{ backgroundColor: 'var(--nc-bg-elevated)', borderColor: 'var(--nc-grid-line)' }"
    >
      <div class="flex items-center gap-2 min-w-0">
        <span class="text-base">{{ localIcon || '📄' }}</span>
        <span class="font-semibold truncate max-w-[260px]">{{ localTitle }}</span>
        <span class="opacity-55">{{ wordCount }} {{ $t('phase6.docs.words') }}</span>
        <a-tag v-if="doc?.is_public" color="green" class="!m-0 !text-[10px]">Public</a-tag>
      </div>

      <div class="flex items-center gap-1.5 shrink-0">
        <!-- Slash Block Quick Picker (45 blocks, 7 categories) -->
        <a-popover v-model:open="slashMenuOpen" trigger="click" placement="bottomRight">
          <template #content>
            <div class="w-[290px] space-y-2 text-xs">
              <a-input
                v-model:value="slashQuery"
                size="small"
                :placeholder="$t('phase6.docs.slashPlaceholder')"
                allow-clear
              />
              <div class="max-h-[320px] overflow-y-auto space-y-2.5 pr-1">
                <div v-for="group in groupedSlashBlocks" :key="group.category" class="space-y-0.5">
                  <div class="text-[10px] font-semibold uppercase tracking-wider opacity-60 px-1.5">
                    {{ group.category }} ({{ group.items.length }})
                  </div>
                  <button
                    v-for="blk in group.items"
                    :key="blk.key"
                    type="button"
                    class="w-full text-left px-2 py-1.5 rounded-lg border-0 bg-transparent hover:bg-[var(--nc-hover-bg)] cursor-pointer flex items-center justify-between gap-2"
                    :style="{ color: 'var(--nc-text-primary)' }"
                    @click="insertSlashBlock(blk)"
                  >
                    <div class="min-w-0">
                      <div class="font-medium truncate">{{ blk.label }}</div>
                      <div class="text-[10.5px] opacity-60 truncate">{{ blk.description }}</div>
                    </div>
                    <span v-if="blk.shortcut" class="nc-kbd-chip shrink-0">{{ blk.shortcut }}</span>
                  </button>
                </div>
              </div>
            </div>
          </template>
          <a-button size="small">/ {{ $t('phase6.docs.insertBlock') }} (45)</a-button>
        </a-popover>

        <a-button size="small" @click="commentsOpen = !commentsOpen">
          💬 {{ $t('phase6.docs.comments') }} ({{ comments.length }})
        </a-button>
        <a-button size="small" @click="openHistoryModal">
          🕒 {{ $t('phase6.docs.history') }}
        </a-button>

        <!-- Download as Markdown / HTML / PDF -->
        <a-dropdown trigger="click" placement="bottomRight">
          <a-button size="small">⬇ {{ $t('phase6.docs.downloadAs') }}</a-button>
          <template #overlay>
            <a-menu>
              <a-menu-item @click="exportDoc('markdown')">Markdown (.md)</a-menu-item>
              <a-menu-item @click="exportDoc('html')">HTML (.html)</a-menu-item>
              <a-menu-item @click="exportDoc('pdf')">PDF (.pdf)</a-menu-item>
            </a-menu>
          </template>
        </a-dropdown>

        <a-button size="small" @click="shareModalOpen = true">
          {{ $t('shell.topbar.share') }}
        </a-button>

        <!-- More (⋮) Menu: Font cards, Full Width, Duplicate, Delete -->
        <a-dropdown trigger="click" placement="bottomRight">
          <a-button size="small">⋮</a-button>
          <template #overlay>
            <div
              class="w-[240px] rounded-xl p-2.5 shadow-xl border space-y-2 text-xs"
              :style="{
                backgroundColor: 'var(--nc-bg-elevated)',
                borderColor: 'var(--nc-border-subtle)',
                color: 'var(--nc-text-primary)',
              }"
            >
              <div class="font-semibold opacity-70">{{ $t('phase6.docs.typography') }}</div>
              <div class="grid grid-cols-3 gap-1.5">
                <button
                  v-for="f in fontOptions"
                  :key="f.value"
                  type="button"
                  class="px-2 py-1.5 rounded-lg border cursor-pointer text-center"
                  :style="{
                    borderColor: localFont === f.value ? 'var(--at-blue)' : 'var(--nc-border-subtle)',
                    backgroundColor: localFont === f.value ? 'rgba(22,110,225,0.08)' : 'transparent',
                    fontFamily: f.css,
                  }"
                  @click="setFont(f.value)"
                >
                  <div class="text-sm font-bold">Ag</div>
                  <div class="text-[10px]">{{ f.label }}</div>
                </button>
              </div>
              <div class="flex items-center justify-between pt-1">
                <span>{{ $t('phase6.docs.fullWidth') }}</span>
                <a-switch v-model:checked="localFullWidth" size="small" @change="saveDoc(false)" />
              </div>
              <div class="border-t pt-1.5 flex flex-col gap-1" :style="{ borderColor: 'var(--nc-border-subtle)' }">
                <a-button size="small" block @click="toggleCover">
                  {{ localCoverUrl ? $t('phase6.docs.removeCover') : $t('phase6.docs.addCover') }}
                </a-button>
                <a-button size="small" block @click="duplicateDoc">
                  {{ $t('phase6.docs.duplicate') }}
                </a-button>
                <a-button size="small" block :loading="saving" type="primary" @click="saveDoc(true)">
                  {{ $t('common.save') }}
                </a-button>
              </div>
            </div>
          </template>
        </a-dropdown>
      </div>
    </div>

    <!-- 16-Button Floating / Quick Selection Formatting Toolbar -->
    <div
      v-if="editor"
      class="px-4 py-1.5 border-b flex items-center gap-1 flex-wrap shrink-0 text-xs"
      :style="{ backgroundColor: 'var(--color-gray-50)', borderColor: 'var(--nc-border-subtle)' }"
    >
      <button type="button" class="nc-doc-tb" :class="{ active: editor.isActive('bold') }" title="Bold" @click="editor.chain().focus().toggleBold().run()"><b>B</b></button>
      <button type="button" class="nc-doc-tb" :class="{ active: editor.isActive('italic') }" title="Italic" @click="editor.chain().focus().toggleItalic().run()"><i>I</i></button>
      <button type="button" class="nc-doc-tb" :class="{ active: editor.isActive('underline') }" title="Underline" @click="editor.chain().focus().toggleUnderline().run()"><u>U</u></button>
      <button type="button" class="nc-doc-tb" :class="{ active: editor.isActive('strike') }" title="Strike" @click="editor.chain().focus().toggleStrike().run()"><s>S</s></button>
      <button type="button" class="nc-doc-tb" title="Highlight Colour" @click="editor.chain().focus().toggleHighlight().run()">🖍</button>
      <button type="button" class="nc-doc-tb" :class="{ active: editor.isActive('codeBlock') }" title="Code Block" @click="editor.chain().focus().toggleCodeBlock().run()">&lt;/&gt;</button>
      <span class="w-px h-4 mx-1 bg-black/10" />
      <button type="button" class="nc-doc-tb" :class="{ active: editor.isActive('heading', { level: 1 }) }" @click="editor.chain().focus().toggleHeading({ level: 1 }).run()">H1</button>
      <button type="button" class="nc-doc-tb" :class="{ active: editor.isActive('heading', { level: 2 }) }" @click="editor.chain().focus().toggleHeading({ level: 2 }).run()">H2</button>
      <button type="button" class="nc-doc-tb" :class="{ active: editor.isActive('heading', { level: 3 }) }" @click="editor.chain().focus().toggleHeading({ level: 3 }).run()">H3</button>
      <button type="button" class="nc-doc-tb" :class="{ active: editor.isActive('blockquote') }" title="Blockquote" @click="editor.chain().focus().toggleBlockquote().run()">❝</button>
      <span class="w-px h-4 mx-1 bg-black/10" />
      <button type="button" class="nc-doc-tb" :class="{ active: editor.isActive('bulletList') }" title="Bullet List" @click="editor.chain().focus().toggleBulletList().run()">• List</button>
      <button type="button" class="nc-doc-tb" :class="{ active: editor.isActive('orderedList') }" title="Numbered List" @click="editor.chain().focus().toggleOrderedList().run()">1. List</button>
      <button type="button" class="nc-doc-tb" :class="{ active: editor.isActive('taskList') }" title="Task List" @click="editor.chain().focus().toggleTaskList().run()">☑ Task</button>
      <button type="button" class="nc-doc-tb" title="Link" @click="promptLink">🔗 Link</button>
      <button type="button" class="nc-doc-tb" title="Inline Comment" @click="startInlineComment">💬 Inline</button>
      <a-dropdown trigger="click">
        <button type="button" class="nc-doc-tb !text-[#7c3aed]" title="RoyAI Writing Assistant">
          ✨ AI ▾
        </button>
        <template #overlay>
          <a-menu>
            <a-menu-item @click="runDocAiAssist('continue')">✨ Continue writing</a-menu-item>
            <a-menu-item @click="runDocAiAssist('summarize')">✨ Summarize document</a-menu-item>
            <a-menu-item @click="runDocAiAssist('improve')">✨ Improve clarity</a-menu-item>
            <a-menu-item @click="runDocAiAssist('action_items')">✨ Extract action items</a-menu-item>
            <a-menu-item @click="runDocAiAssist('translate_vi')">✨ Translate to Vietnamese</a-menu-item>
            <a-menu-item @click="runDocAiAssist('translate_en')">✨ Translate to English</a-menu-item>
          </a-menu>
        </template>
      </a-dropdown>
    </div>

    <!-- Main Document Reading Canvas + Optional Comments Drawer -->
    <div class="flex-1 min-h-0 flex overflow-hidden">
      <div class="flex-1 overflow-y-auto" :style="{ backgroundColor: 'var(--nc-bg-subtler)' }">
        <!-- Cover Banner -->
        <div
          v-if="localCoverUrl"
          class="h-[140px] w-full bg-gradient-to-r from-[#166EE1] via-[#0F68A2] to-[#7C37EF]"
        />

        <div
          class="mx-auto px-8 py-8 space-y-5 transition-all"
          :style="{
            maxWidth: localFullWidth ? '1180px' : '760px',
            fontFamily: activeFontCss,
          }"
        >
          <!-- Emoji Icon & Title -->
          <div class="flex items-center gap-3">
            <a-input
              v-model:value="localIcon"
              size="small"
              style="width: 44px; text-align: center; font-size: 20px"
              @blur="saveDoc(false)"
            />
            <input
              v-model="localTitle"
              type="text"
              class="nc-doc-title-input flex-1 text-3xl font-bold border-0 outline-none bg-transparent"
              :style="{ color: 'var(--nc-text-primary)' }"
              placeholder="Untitled Document"
              @blur="saveDoc(true)"
            />
          </div>

          <!-- TipTap ProseMirror Surface -->
          <div
            class="rounded-[6px] border p-6 min-h-[380px]"
            :style="{
              backgroundColor: 'var(--nc-bg-elevated)',
              borderColor: 'var(--nc-border-subtle)',
              boxShadow: 'var(--elevation-low)',
            }"
            @keydown="onEditorKeydown"
          >
            <EditorContent v-if="editor" :editor="editor" class="nc-doc-editor-content" />
          </div>

          <!-- Live KaTeX & Mermaid Rendered Blocks Panel (renders any equation/mermaid blocks in doc) -->
          <div
            v-if="renderedMathBlocks.length > 0 || renderedMermaidSvgs.length > 0"
            class="rounded-[6px] border p-5 space-y-4"
            :style="{
              backgroundColor: 'var(--nc-bg-elevated)',
              borderColor: 'var(--nc-border-subtle)',
              boxShadow: 'var(--elevation-low)',
            }"
          >
            <div class="text-xs font-semibold opacity-70">
              {{ $t('phase6.docs.liveVisualBlocks') }}
            </div>
            <div
              v-for="(html, idx) in renderedMathBlocks"
              :key="`math-${idx}`"
              class="p-3 rounded-xl border overflow-x-auto"
              :style="{ borderColor: 'var(--nc-border-subtle)' }"
              v-html="html"
            />
            <div
              v-for="(svg, idx) in renderedMermaidSvgs"
              :key="`mmd-${idx}`"
              class="p-3 rounded-xl border overflow-x-auto"
              :style="{ borderColor: 'var(--nc-border-subtle)' }"
              v-html="svg"
            />
          </div>
        </div>
      </div>

      <!-- Right Document & Inline Comments Drawer (340px) -->
      <aside
        v-if="commentsOpen"
        class="w-[340px] shrink-0 border-l flex flex-col overflow-hidden text-xs"
        :style="{ backgroundColor: 'var(--nc-bg-elevated)', borderColor: 'var(--nc-grid-line)' }"
      >
        <header
          class="h-[44px] px-4 border-b flex items-center justify-between shrink-0"
          :style="{ borderColor: 'var(--nc-border-subtle)' }"
        >
          <span class="font-semibold">{{ $t('phase6.docs.comments') }} ({{ comments.length }})</span>
          <a-button size="small" type="text" @click="commentsOpen = false">×</a-button>
        </header>

        <div class="flex-1 overflow-y-auto p-3 space-y-2.5">
          <div
            v-for="cmt in comments"
            :key="cmt.id"
            class="p-3 rounded-xl border space-y-1.5"
            :style="{
              borderColor: cmt.is_inline ? '#166EE1' : 'var(--nc-border-subtle)',
              opacity: cmt.is_resolved ? 0.6 : 1,
            }"
          >
            <div class="flex items-center justify-between gap-2">
              <span class="font-semibold">{{ cmt.author_name || 'User' }}</span>
              <div class="flex items-center gap-1">
                <a-tag v-if="cmt.is_inline" color="blue" class="!m-0 !text-[10px]">Inline</a-tag>
                <a-button size="small" type="text" @click="toggleResolveComment(cmt)">
                  {{ cmt.is_resolved ? '↩' : '✓' }}
                </a-button>
              </div>
            </div>
            <div
              v-if="cmt.inline_quote"
              class="px-2 py-1 rounded text-[11px] italic border-l-2 border-[#166EE1]"
              :style="{ backgroundColor: 'var(--color-gray-50)' }"
            >
              “{{ cmt.inline_quote }}”
            </div>
            <div>{{ cmt.content_text }}</div>
          </div>
          <div v-if="comments.length === 0" class="py-8 text-center opacity-55">
            {{ $t('common.empty') }}
          </div>
        </div>

        <div class="p-3 border-t space-y-2" :style="{ borderColor: 'var(--nc-border-subtle)' }">
          <div
            v-if="pendingInlineQuote"
            class="px-2 py-1 rounded text-[11px] flex items-center justify-between gap-2"
            :style="{ backgroundColor: 'rgba(22, 110, 225,0.1)', color: '#166EE1' }"
          >
            <span class="truncate">Inline: “{{ pendingInlineQuote }}”</span>
            <button type="button" class="border-0 bg-transparent cursor-pointer" @click="pendingInlineQuote = ''">×</button>
          </div>
          <a-textarea
            v-model:value="newCommentText"
            :rows="2"
            :placeholder="$t('phase6.docs.commentPlaceholder')"
          />
          <a-button size="small" type="primary" block :loading="postingComment" @click="submitComment">
            {{ $t('phase6.docs.postComment') }}
          </a-button>
        </div>
      </aside>
    </div>

    <!-- Version History Split Modal with Inline Diff & Restore -->
    <a-modal
      v-model:open="historyOpen"
      :title="$t('phase6.docs.versionHistory')"
      :footer="null"
      :width="1060"
      centered
    >
      <div class="flex h-[560px] border rounded-xl overflow-hidden text-xs" :style="{ borderColor: 'var(--nc-border-subtle)' }">
        <!-- Left Inline Diff Viewer -->
        <div class="flex-1 overflow-y-auto p-4 space-y-2">
          <div class="flex items-center justify-between pb-2 border-b" :style="{ borderColor: 'var(--nc-border-subtle)' }">
            <span class="font-semibold">
              {{ selectedRevision ? `v${selectedRevision.version_number} — ${selectedRevision.title}` : $t('phase6.docs.selectRevision') }}
            </span>
            <a-button
              v-if="selectedRevision"
              size="small"
              type="primary"
              :loading="restoring"
              @click="restoreRevision(selectedRevision.id)"
            >
              {{ $t('phase4.snapshots.restore') }}
            </a-button>
          </div>

          <div v-if="diffLines.length > 0" class="font-mono text-[11.5px] space-y-0.5">
            <div
              v-for="(line, idx) in diffLines"
              :key="idx"
              class="px-2 py-0.5 rounded whitespace-pre-wrap"
              :style="
                line.type === 'added'
                  ? { backgroundColor: 'rgba(34,197,94,0.14)', color: '#15803d' }
                  : line.type === 'removed'
                    ? { backgroundColor: 'rgba(239,68,68,0.14)', color: '#b91c1c', textDecoration: 'line-through' }
                    : {}
              "
            >
              <span class="inline-block w-4 opacity-60">
                {{ line.type === 'added' ? '+' : line.type === 'removed' ? '-' : ' ' }}
              </span>
              {{ line.text }}
            </div>
          </div>
          <div v-else class="py-12 text-center opacity-60">
            {{ $t('phase6.docs.selectRevision') }}
          </div>
        </div>

        <!-- Right Revision Timeline -->
        <aside class="w-[290px] shrink-0 border-l overflow-y-auto p-3 space-y-2" :style="{ borderColor: 'var(--nc-border-subtle)' }">
          <div
            v-for="rev in revisions"
            :key="rev.id"
            class="p-2.5 rounded-lg border cursor-pointer"
            :style="{
              borderColor: selectedRevision?.id === rev.id ? '#166EE1' : 'var(--nc-border-subtle)',
              backgroundColor: selectedRevision?.id === rev.id ? 'rgba(22, 110, 225,0.06)' : 'transparent',
            }"
            @click="inspectRevision(rev)"
          >
            <div class="font-semibold flex items-center justify-between">
              <span>v{{ rev.version_number }}</span>
              <span class="opacity-60 text-[10.5px]">{{ new Date(rev.created_at).toLocaleTimeString() }}</span>
            </div>
            <div class="truncate opacity-80">{{ rev.title }}</div>
            <div class="text-[10.5px] opacity-55">{{ rev.actor_name || 'User' }}</div>
          </div>
        </aside>
      </div>
    </a-modal>

    <!-- Public Share Modal -->
    <a-modal v-model:open="shareModalOpen" :title="$t('shell.topbar.share')" :footer="null">
      <div class="space-y-3 text-xs pt-2">
        <div class="flex items-center justify-between">
          <span class="font-medium">{{ $t('phase6.docs.enablePublicShare') }}</span>
          <a-switch :checked="Boolean(doc?.is_public)" @change="togglePublicShare" />
        </div>
        <div v-if="doc?.is_public && doc?.share_slug" class="space-y-1">
          <label class="block opacity-70">Public URL</label>
          <a-input :value="publicDocUrl" readonly />
        </div>
      </div>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import {
  NOCODOC_SLASH_BLOCKS,
  type DocFontFamily,
  type DocSlashBlockItem,
  type DocumentCommentDto,
  type DocumentDiffLine,
  type DocumentDto,
  type DocumentRevisionDto,
} from '@nc/shared';
import Color from '@tiptap/extension-color';
import Highlight from '@tiptap/extension-highlight';
import Image from '@tiptap/extension-image';
import Link from '@tiptap/extension-link';
import Table from '@tiptap/extension-table';
import TableCell from '@tiptap/extension-table-cell';
import TableHeader from '@tiptap/extension-table-header';
import TableRow from '@tiptap/extension-table-row';
import TaskItem from '@tiptap/extension-task-item';
import TaskList from '@tiptap/extension-task-list';
import TextStyle from '@tiptap/extension-text-style';
import Underline from '@tiptap/extension-underline';
import StarterKit from '@tiptap/starter-kit';
import { EditorContent, useEditor } from '@tiptap/vue-3';
import { message } from 'ant-design-vue';
import katex from 'katex';
import 'katex/dist/katex.min.css';

const props = defineProps<{
  docId: string;
}>();

const api = useApi();
const authStore = useAuthStore();
const baseStore = useBaseStore();

const doc = ref<DocumentDto | null>(null);
const localTitle = ref('');
const localIcon = ref('📄');
const localCoverUrl = ref<string | null>(null);
const localFont = ref<DocFontFamily>('default');
const localFullWidth = ref(false);
const saving = ref(false);

const slashMenuOpen = ref(false);
const slashQuery = ref('');
const commentsOpen = ref(false);
const comments = ref<DocumentCommentDto[]>([]);
const newCommentText = ref('');
const pendingInlineQuote = ref('');
const postingComment = ref(false);

const historyOpen = ref(false);
const revisions = ref<DocumentRevisionDto[]>([]);
const selectedRevision = ref<DocumentRevisionDto | null>(null);
const diffLines = ref<DocumentDiffLine[]>([]);
const restoring = ref(false);
const shareModalOpen = ref(false);

const renderedMathBlocks = ref<string[]>([]);
const renderedMermaidSvgs = ref<string[]>([]);

const fontOptions: Array<{ value: DocFontFamily; label: string; css: string }> = [
  { value: 'default', label: 'Default', css: 'Inter, sans-serif' },
  { value: 'serif', label: 'Serif', css: 'Georgia, serif' },
  { value: 'mono', label: 'Mono', css: 'ui-monospace, SFMono-Regular, monospace' },
];

const activeFontCss = computed(
  () => fontOptions.find((f) => f.value === localFont.value)?.css || 'Inter, sans-serif',
);

const publicDocUrl = computed(() =>
  import.meta.client && doc.value?.share_slug
    ? `${window.location.origin}/shared/doc/${doc.value.share_slug}`
    : '',
);

const groupedSlashBlocks = computed(() => {
  const q = slashQuery.value.trim().toLowerCase();
  const filtered = q
    ? NOCODOC_SLASH_BLOCKS.filter(
        (b) =>
          b.label.toLowerCase().includes(q) ||
          b.category.toLowerCase().includes(q) ||
          b.description.toLowerCase().includes(q),
      )
    : [...NOCODOC_SLASH_BLOCKS];

  const order = ['Headings', 'Lists', 'Blocks', 'Callouts', 'Date & Time', 'RoyAI', 'Embeds'];
  return order
    .map((cat) => ({
      category: cat,
      items: filtered.filter((i) => i.category === cat),
    }))
    .filter((g) => g.items.length > 0);
});

const editor = useEditor({
  extensions: [
    StarterKit,
    Underline,
    Link.configure({ openOnClick: false }),
    TextStyle,
    Color,
    Highlight,
    TaskList,
    TaskItem.configure({ nested: true }),
    Table.configure({ resizable: true }),
    TableRow,
    TableHeader,
    TableCell,
    Image,
  ],
  content: '<p></p>',
  onUpdate: () => {
    refreshVisualBlocks();
  },
});

const wordCount = computed(() => {
  const txt = editor.value?.getText() || '';
  return txt.trim() ? txt.trim().split(/\s+/).length : 0;
});

async function refreshVisualBlocks() {
  if (!editor.value) return;
  const text = editor.value.getText();
  // Render $$...$$ KaTeX blocks
  const mathMatches = [...text.matchAll(/\$\$([\s\S]+?)\$\$/g)];
  renderedMathBlocks.value = mathMatches.map((m) => {
    try {
      return katex.renderToString(m[1].trim(), { throwOnError: false, displayMode: true });
    } catch {
      return `<code>${m[1]}</code>`;
    }
  });

  // Render ```mermaid blocks via mermaid client-side
  const json = editor.value.getJSON();
  const mermaidSnippets: string[] = [];
  for (const node of json.content || []) {
    if (node.type === 'codeBlock') {
      const codeTxt = (node.content || []).map((c: any) => c.text || '').join('');
      if (
        node.attrs?.language === 'mermaid' ||
        /^(graph |flowchart |sequenceDiagram|erDiagram)/.test(codeTxt.trim())
      ) {
        mermaidSnippets.push(codeTxt.trim());
      }
    }
  }
  if (import.meta.client && mermaidSnippets.length > 0) {
    try {
      const mermaid = (await import('mermaid')).default;
      mermaid.initialize({ startOnLoad: false, theme: 'default' });
      const svgs: string[] = [];
      for (let i = 0; i < mermaidSnippets.length; i++) {
        const { svg } = await mermaid.render(`nc-mmd-${Date.now()}-${i}`, mermaidSnippets[i]);
        svgs.push(svg);
      }
      renderedMermaidSvgs.value = svgs;
    } catch {
      renderedMermaidSvgs.value = [];
    }
  } else {
    renderedMermaidSvgs.value = [];
  }
}

function onEditorKeydown(e: KeyboardEvent) {
  if (e.key === '/' && !e.ctrlKey && !e.metaKey) {
    slashMenuOpen.value = true;
  }
}

function insertSlashBlock(blk: DocSlashBlockItem) {
  if (!editor.value) return;
  const ed = editor.value;
  slashMenuOpen.value = false;
  slashQuery.value = '';

  switch (blk.key) {
    case 'h1':
      ed.chain().focus().toggleHeading({ level: 1 }).run();
      return;
    case 'h2':
      ed.chain().focus().toggleHeading({ level: 2 }).run();
      return;
    case 'h3':
      ed.chain().focus().toggleHeading({ level: 3 }).run();
      return;
    case 'bullet_list':
      ed.chain().focus().toggleBulletList().run();
      return;
    case 'ordered_list':
      ed.chain().focus().toggleOrderedList().run();
      return;
    case 'task_list':
      ed.chain().focus().toggleTaskList().run();
      return;
    case 'blockquote':
      ed.chain().focus().toggleBlockquote().run();
      return;
    case 'code_block':
      ed.chain().focus().toggleCodeBlock().run();
      return;
    case 'mermaid':
      ed.chain()
        .focus()
        .insertContent({
          type: 'codeBlock',
          attrs: { language: 'mermaid' },
          content: [{ type: 'text', text: 'flowchart LR\n  A[Start] --> B[Approve]\n  B --> C[Complete]' }],
        })
        .run();
      return;
    case 'equation':
      ed.chain()
        .focus()
        .insertContent('<p>$$E = mc^2 + \\sum_{i=1}^{n} x_i$$</p>')
        .run();
      return;
    case 'table':
      ed.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run();
      return;
    case 'image':
      ed.chain().focus().insertContent('<p>[Image: paste image URL]</p>').run();
      return;
    case 'divider':
      ed.chain().focus().setHorizontalRule().run();
      return;
    case 'two_columns':
      ed.chain()
        .focus()
        .insertTable({ rows: 1, cols: 2, withHeaderRow: false })
        .run();
      return;
    case 'tabs':
      ed.chain()
        .focus()
        .insertContent('<blockquote><p><strong>[Tab 1: Overview]</strong> | <strong>[Tab 2: Details]</strong></p><p>Tab content here...</p></blockquote>')
        .run();
      return;
    case 'callout_note':
      ed.chain().focus().insertContent('<blockquote><p>ℹ️ <strong>Note:</strong> Add context here.</p></blockquote>').run();
      return;
    case 'callout_warning':
      ed.chain().focus().insertContent('<blockquote><p>⚠️ <strong>Warning:</strong> Caution note here.</p></blockquote>').run();
      return;
    case 'callout_tip':
      ed.chain().focus().insertContent('<blockquote><p>💡 <strong>Tip:</strong> Best practice here.</p></blockquote>').run();
      return;
    case 'callout_important':
      ed.chain().focus().insertContent('<blockquote><p>❗ <strong>Important:</strong> Critical detail here.</p></blockquote>').run();
      return;
    case 'current_date':
      ed.chain().focus().insertContent(new Date().toLocaleDateString()).run();
      return;
    case 'current_time':
      ed.chain().focus().insertContent(new Date().toLocaleTimeString()).run();
      return;
    case 'current_datetime':
      ed.chain().focus().insertContent(new Date().toLocaleString()).run();
      return;
    case 'ai_continue':
    case 'ai_summarize':
      insertAiSummary();
      return;
    default:
      ed.chain()
        .focus()
        .insertContent(`<blockquote><p>🔗 <strong>${blk.label} Embed:</strong> Paste ${blk.label} URL</p></blockquote>`)
        .run();
  }
}

function promptLink() {
  if (!editor.value || !import.meta.client) return;
  const url = window.prompt('Enter URL:', 'https://');
  if (url) editor.value.chain().focus().setLink({ href: url }).run();
}

function startInlineComment() {
  if (!editor.value) return;
  const { from, to } = editor.value.state.selection;
  const selected = editor.value.state.doc.textBetween(from, to, ' ').trim();
  pendingInlineQuote.value = selected || 'Highlighted passage';
  commentsOpen.value = true;
}

async function runDocAiAssist(
  action: 'continue' | 'summarize' | 'improve' | 'translate_vi' | 'translate_en' | 'action_items',
) {
  if (!editor.value || !doc.value) return;
  const { from, to } = editor.value.state.selection;
  const selectedText = editor.value.state.doc.textBetween(from, to, ' ').trim();
  try {
    const res = await api.post<{ generatedText: string }>(`/api/v1/docs/${doc.value.id}/ai/assist`, {
      action,
      selectedText: selectedText || undefined,
    });
    if (res?.generatedText) {
      editor.value
        .chain()
        .focus()
        .insertContent(`<blockquote><p>✨ <strong>RoyAI (${action}):</strong> ${res.generatedText}</p></blockquote>`)
        .run();
    }
  } catch (e: any) {
    message.error(e?.data?.message || e?.message || 'AI assist failed');
  }
}

function insertAiSummary() {
  void runDocAiAssist('summarize');
}

async function loadDocument() {
  if (!props.docId) return;
  const d = await api.get<DocumentDto>(`/api/v1/docs/${props.docId}`);
  doc.value = d;
  localTitle.value = d.title;
  localIcon.value = d.icon || '📄';
  localCoverUrl.value = d.cover_url;
  localFont.value = (d.font || 'default') as DocFontFamily;
  localFullWidth.value = Boolean(d.full_width);
  if (editor.value && d.content_json) {
    editor.value.commands.setContent(d.content_json);
    await refreshVisualBlocks();
  }
  comments.value = await api.get<DocumentCommentDto[]>(`/api/v1/docs/${props.docId}/comments`).catch(() => []);
}

async function saveDoc(createRevision = true) {
  if (!doc.value) return;
  saving.value = true;
  try {
    const updated = await api.patch<DocumentDto>(`/api/v1/docs/${doc.value.id}`, {
      title: localTitle.value,
      icon: localIcon.value,
      cover_url: localCoverUrl.value,
      font: localFont.value,
      full_width: localFullWidth.value,
      content_json: editor.value?.getJSON() || doc.value.content_json,
      content_html: editor.value?.getHTML() || doc.value.content_html,
      createRevision,
    });
    doc.value = updated;
    if (createRevision) message.success('Document saved');
  } catch (e: any) {
    message.error(e?.data?.message || e?.message || 'Save failed');
  } finally {
    saving.value = false;
  }
}

function setFont(f: DocFontFamily) {
  localFont.value = f;
  saveDoc(false);
}

function toggleCover() {
  localCoverUrl.value = localCoverUrl.value ? null : 'gradient';
  saveDoc(false);
}

async function duplicateDoc() {
  if (!doc.value) return;
  await api.post(`/api/v1/docs/${doc.value.id}/duplicate`, {});
  message.success('Document duplicated');
  if (baseStore.currentBase) {
    await baseStore.loadBase(baseStore.currentBase.workspace_id, baseStore.currentBase.id);
  }
}

async function submitComment() {
  if (!doc.value || !newCommentText.value.trim()) return;
  postingComment.value = true;
  try {
    const created = await api.post<DocumentCommentDto>(`/api/v1/docs/${doc.value.id}/comments`, {
      content_text: newCommentText.value.trim(),
      is_inline: Boolean(pendingInlineQuote.value),
      inline_quote: pendingInlineQuote.value || null,
    });
    comments.value.push(created);
    newCommentText.value = '';
    pendingInlineQuote.value = '';
  } finally {
    postingComment.value = false;
  }
}

async function toggleResolveComment(cmt: DocumentCommentDto) {
  const updated = await api.patch<DocumentCommentDto>(`/api/v1/doc-comments/${cmt.id}`, {
    is_resolved: !cmt.is_resolved,
  });
  cmt.is_resolved = updated.is_resolved;
}

async function openHistoryModal() {
  if (!doc.value) return;
  historyOpen.value = true;
  revisions.value = await api.get<DocumentRevisionDto[]>(`/api/v1/docs/${doc.value.id}/revisions`).catch(() => []);
  if (revisions.value.length > 0) {
    await inspectRevision(revisions.value[0]);
  }
}

async function inspectRevision(rev: DocumentRevisionDto) {
  if (!doc.value) return;
  selectedRevision.value = rev;
  const res = await api.get<{ diff: DocumentDiffLine[] }>(
    `/api/v1/docs/${doc.value.id}/revisions/${rev.id}/diff`,
  );
  diffLines.value = res.diff || [];
}

async function restoreRevision(revId: string) {
  if (!doc.value) return;
  restoring.value = true;
  try {
    await api.post(`/api/v1/docs/${doc.value.id}/revisions/${revId}/restore`, {});
    historyOpen.value = false;
    await loadDocument();
    message.success('Revision restored');
  } finally {
    restoring.value = false;
  }
}

async function togglePublicShare(checked: any) {
  if (!doc.value) return;
  doc.value = await api.post<DocumentDto>(`/api/v1/docs/${doc.value.id}/share`, {
    is_public: Boolean(checked),
  });
}

async function exportDoc(format: 'markdown' | 'html' | 'pdf') {
  if (!doc.value || !import.meta.client) return;
  const resp = await fetch(`${api.apiBase}/api/v1/docs/${doc.value.id}/export?format=${format}`, {
    headers: authStore.token ? { Authorization: `Bearer ${authStore.token}` } : {},
  });
  const blob = await resp.blob();
  const ext = format === 'markdown' ? 'md' : format;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${doc.value.slug || 'document'}.${ext}`;
  a.click();
  URL.revokeObjectURL(url);
}

watch(
  () => props.docId,
  () => loadDocument(),
  { immediate: true },
);

watch(
  () => editor.value,
  (ed) => {
    if (ed && doc.value?.content_json) {
      ed.commands.setContent(doc.value.content_json);
      refreshVisualBlocks();
    }
  },
);
</script>

<style scoped>
.nc-doc-tb {
  padding: 2px 7px;
  border-radius: 6px;
  border: 1px solid transparent;
  background: transparent;
  cursor: pointer;
  color: var(--nc-text-primary);
  font-size: 11.5px;
}
.nc-doc-tb:hover {
  background: var(--nc-hover-bg);
}
.nc-doc-tb.active {
  background: rgba(22, 110, 225, 0.14);
  color: #166EE1;
  border-color: rgba(22, 110, 225, 0.3);
}
:deep(.ProseMirror) {
  outline: none;
  min-height: 320px;
  line-height: 1.7;
}
:deep(.ProseMirror blockquote) {
  border-left: 3px solid #166EE1;
  padding-left: 12px;
  margin: 8px 0;
  color: var(--nc-text-secondary);
}
:deep(.ProseMirror table) {
  border-collapse: collapse;
  width: 100%;
  margin: 10px 0;
}
:deep(.ProseMirror th),
:deep(.ProseMirror td) {
  border: 1px solid var(--nc-border-subtle);
  padding: 6px 10px;
}
</style>
