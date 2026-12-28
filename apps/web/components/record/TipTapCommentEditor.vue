<template>
  <div
    class="nc-comment-input rounded-xl border overflow-hidden"
    :style="{
      backgroundColor: 'var(--nc-bg-elevated)',
      borderColor: 'var(--nc-border-subtle)',
    }"
  >
    <EditorContent :editor="editor" class="px-3 py-2 text-[13px] min-h-[60px] max-h-[140px] overflow-y-auto" />

    <!-- 7-Button TipTap Toolbar + Send -->
    <div
      class="px-2 py-1.5 border-t flex items-center justify-between gap-1"
      :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--color-gray-50)' }"
    >
      <div class="flex items-center gap-0.5">
        <button type="button" class="nc-cmt-btn font-bold" title="Bold" @click="editor?.chain().focus().toggleBold().run()">B</button>
        <button type="button" class="nc-cmt-btn italic" title="Italic" @click="editor?.chain().focus().toggleItalic().run()">I</button>
        <button type="button" class="nc-cmt-btn underline" title="Underline" @click="editor?.chain().focus().toggleUnderline().run()">U</button>
        <button type="button" class="nc-cmt-btn line-through" title="Strike" @click="editor?.chain().focus().toggleStrike().run()">S</button>
        <button type="button" class="nc-cmt-btn" title="Link" @click="insertLink">🔗</button>
        <button type="button" class="nc-cmt-btn" title="Mention" @click="editor?.chain().focus().insertContent('@').run()">@</button>
        <label class="nc-cmt-btn cursor-pointer" title="Attach File">
          📎
          <input type="file" class="hidden" @change="onAttach" />
        </label>
      </div>

      <a-button size="small" type="primary" :loading="sending" @click="submit">
        {{ $t('batch4.send') }}
      </a-button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { EditorContent, useEditor } from '@tiptap/vue-3';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import Link from '@tiptap/extension-link';

const props = withDefaults(
  defineProps<{
    sending?: boolean;
    placeholder?: string;
  }>(),
  {
    sending: false,
    placeholder: 'Comment...',
  },
);

const emit = defineEmits<{
  (e: 'submit', contentJson: Record<string, any>): void;
  (e: 'attach', file: File): void;
}>();

const editor = useEditor({
  content: '',
  extensions: [StarterKit, Underline, Link.configure({ openOnClick: false })],
  editorProps: {
    attributes: {
      'aria-label': 'Comment',
      class: 'outline-none min-h-[44px]',
    },
  },
});

function insertLink() {
  const url = window.prompt('URL:');
  if (url) {
    editor.value?.chain().focus().setLink({ href: url }).run();
  }
}

function onAttach(e: Event) {
  const input = e.target as HTMLInputElement;
  const f = input.files?.[0];
  if (f) emit('attach', f);
  input.value = '';
}

function submit() {
  if (!editor.value) return;
  const text = editor.value.getText().trim();
  if (!text) return;
  emit('submit', editor.value.getJSON());
  editor.value.commands.clearContent();
}

onBeforeUnmount(() => {
  editor.value?.destroy();
});
</script>

<style scoped>
.nc-cmt-btn {
  width: 24px;
  height: 24px;
  border-radius: 4px;
  border: none;
  background: transparent;
  color: var(--nc-text-secondary);
  font-size: 12px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.nc-cmt-btn:hover {
  background-color: var(--nc-hover-bg);
  color: var(--nc-text-primary);
}
</style>
