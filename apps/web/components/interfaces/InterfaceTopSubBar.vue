<template>
  <header
    class="rt-interface-subbar h-[48px] px-4 border-b flex items-center justify-between gap-3 shrink-0 text-[13px]"
    :style="{
      backgroundColor: 'var(--nc-bg-elevated)',
      borderColor: 'var(--nc-grid-line)',
      color: 'var(--nc-text-primary)',
    }"
  >
    <!-- Left: True Preview Switch + Role Selector -->
    <div class="flex items-center gap-2.5 min-w-0">
      <button
        type="button"
        role="switch"
        :aria-checked="previewEnabled"
        :aria-label="$t('interfaces.previewingAs')"
        class="rt-interface-preview-switch relative inline-flex h-[20px] w-[36px] shrink-0 items-center rounded-full border-0 p-0.5 cursor-pointer transition-colors"
        :style="{
          backgroundColor: previewEnabled ? '#166EE1' : '#D1D5DB',
        }"
        @click="$emit('toggle-preview', !previewEnabled)"
      >
        <span
          class="inline-block h-[16px] w-[16px] rounded-full bg-white shadow-sm transition-transform"
          :style="{
            transform: previewEnabled ? 'translateX(16px)' : 'translateX(0px)',
          }"
        />
      </button>

      <span
        class="text-[13px] font-medium select-none cursor-pointer whitespace-nowrap"
        :style="{ color: 'var(--nc-text-secondary)' }"
        @click="$emit('toggle-preview', !previewEnabled)"
      >
        {{ $t('interfaces.previewingAs') }}
      </span>

      <a-select
        :value="previewRole"
        size="small"
        class="rt-interface-role-select"
        style="min-width: 168px"
        @change="(val: any) => $emit('update:previewRole', String(val))"
      >
        <a-select-option value="edit">{{ $t('interfaces.roleSelf') }}</a-select-option>
        <a-select-option value="editor">{{ $t('interfaces.roleEditor') }}</a-select-option>
        <a-select-option value="commenter">{{ $t('interfaces.roleCommenter') }}</a-select-option>
        <a-select-option value="viewer">{{ $t('interfaces.roleViewer') }}</a-select-option>
      </a-select>
    </div>

    <!-- Right: Draft Status, Optional Broken-Ref Pill, Publish & Share -->
    <div v-if="activeApp" class="flex items-center gap-2.5 shrink-0">
      <button
        v-if="brokenRefsCount > 0"
        type="button"
        class="rt-interface-broken-refs-pill h-[28px] px-2.5 rounded-full border text-[12px] font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
        style="background-color: rgba(245, 158, 11, 0.12); border-color: rgba(245, 158, 11, 0.35); color: #B45309"
        @click="$emit('open-publish')"
      >
        <AlertTriangle class="w-3.5 h-3.5 shrink-0" />
        <span>{{ $t('interfaces.brokenRefsAlert', { count: brokenRefsCount }) }}</span>
      </button>

      <span
        class="text-[12.5px] whitespace-nowrap hidden sm:inline"
        :style="{ color: 'var(--nc-text-muted)' }"
      >
        {{
          activeApp.published_at
            ? $t('interfaces.publishedVersion', { version: activeApp.version || 1 })
            : $t('interfaces.unpublishedChanges')
        }}
      </span>

      <button
        type="button"
        class="rt-interface-publish-btn h-[30px] px-3.5 rounded-[6px] border-0 text-[13px] font-semibold cursor-pointer transition-opacity hover:opacity-90 flex items-center gap-1.5"
        :style="{
          backgroundColor: 'var(--nc-text-primary)',
          color: 'var(--nc-bg-elevated)',
        }"
        @click="$emit('open-publish')"
      >
        {{ $t('interfaces.publish') }}
      </button>

      <button
        type="button"
        class="rt-interface-share-btn h-[30px] px-3 rounded-[6px] border text-[13px] font-medium cursor-pointer transition-colors hover:bg-[var(--nc-hover-bg)] flex items-center gap-1.5"
        :style="{
          backgroundColor: 'var(--nc-bg-elevated)',
          borderColor: 'var(--nc-border-subtle)',
          color: 'var(--nc-text-primary)',
        }"
        @click="$emit('open-share')"
      >
        <Share2 class="w-3.5 h-3.5 shrink-0" />
        <span>{{ $t('interfaces.shareInterface') }}</span>
      </button>
    </div>
  </header>
</template>

<script setup lang="ts">
import { AlertTriangle, Share2 } from 'lucide-vue-next';
import type { ClassicAppDto } from '@nc/shared';

defineProps<{
  activeApp: ClassicAppDto | null;
  previewEnabled: boolean;
  previewRole: 'edit' | 'editor' | 'commenter' | 'viewer';
  brokenRefsCount: number;
}>();

defineEmits<{
  'toggle-preview': [enabled: boolean];
  'update:previewRole': [role: string];
  'open-publish': [];
  'open-share': [];
}>();
</script>
