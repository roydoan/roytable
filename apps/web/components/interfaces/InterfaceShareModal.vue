<template>
  <a-modal
    :open="open"
    :title="$t('interfaces.shareModalTitle')"
    :footer="null"
    :width="620"
    centered
    @cancel="$emit('update:open', false)"
  >
    <div v-if="activeApp" class="rt-interface-share-modal space-y-4 text-[13px] pt-2">
      <p class="text-[12.5px] m-0" :style="{ color: 'var(--nc-text-muted)' }">
        {{ $t('interfaces.shareInviteHint') }}
      </p>

      <!-- Invite Row -->
      <div class="grid grid-cols-1 sm:grid-cols-12 gap-2">
        <a-input
          v-model:value="form.email"
          class="sm:col-span-6"
          :placeholder="$t('interfaces.collaboratorEmailPlaceholder')"
          @press-enter="handleInvite"
        />
        <a-select v-model:value="form.role" class="sm:col-span-3">
          <a-select-option value="viewer">{{ $t('interfaces.roleViewer') }}</a-select-option>
          <a-select-option value="commenter">{{ $t('interfaces.roleCommenter') }}</a-select-option>
          <a-select-option value="editor">{{ $t('interfaces.roleEditor') }}</a-select-option>
        </a-select>
        <a-button
          type="primary"
          class="sm:col-span-3"
          :loading="inviting"
          @click="handleInvite"
        >
          {{ $t('interfaces.inviteCollaborator') }}
        </a-button>
      </div>

      <!-- Page-Level ACL Checkboxes -->
      <div
        v-if="(activeApp.pages || []).length > 0"
        class="p-3 rounded-[6px] border space-y-2"
        :style="{
          backgroundColor: 'var(--nc-bg-subtler)',
          borderColor: 'var(--nc-border-subtle)',
        }"
      >
        <div class="text-[12px] font-medium" :style="{ color: 'var(--nc-text-secondary)' }">
          {{ $t('interfaces.allowedPagesLabel') }}
        </div>
        <a-checkbox-group v-model:value="form.allowedPageIds" class="flex flex-wrap gap-x-4 gap-y-1.5">
          <a-checkbox v-for="pg in activeApp.pages || []" :key="pg.id" :value="pg.id">
            {{ pg.title || $t('interfaces.untitledPage') }}
          </a-checkbox>
        </a-checkbox-group>
      </div>

      <!-- Collaborators List -->
      <div class="space-y-2 border-t pt-3" :style="{ borderColor: 'var(--nc-border-subtle)' }">
        <div
          v-if="collaborators.length === 0"
          class="py-6 text-center text-[12.5px]"
          :style="{ color: 'var(--nc-text-muted)' }"
        >
          {{ $t('interfaces.noCollaborators') }}
        </div>

        <div
          v-for="c in collaborators"
          :key="c.id"
          class="p-2.5 rounded-[6px] border flex items-center justify-between gap-3"
          :style="{ borderColor: 'var(--nc-border-subtle)' }"
        >
          <div class="min-w-0">
            <div class="font-semibold truncate">
              {{ c.display_name || c.email || c.user_id }}
            </div>
            <div class="text-[12px]" :style="{ color: 'var(--nc-text-muted)' }">
              {{ $t('interfaces.roleLabel') }}: {{ roleLabel(c.role) }} ·
              {{ c.app_only ? $t('interfaces.interfaceOnly') : $t('interfaces.baseMember') }} ·
              {{ $t('interfaces.pagesScopeLabel') }}:
              {{ (c.allowed_page_ids_json || []).length || $t('interfaces.allPages') }}
            </div>
          </div>
          <a-button size="small" danger @click="$emit('remove', c.id)">
            {{ $t('interfaces.delete') }}
          </a-button>
        </div>
      </div>
    </div>
  </a-modal>
</template>

<script setup lang="ts">
import type { ClassicAppCollaboratorDto, ClassicAppDto } from '@nc/shared';

const { t } = useI18n();

defineProps<{
  open: boolean;
  activeApp: ClassicAppDto | null;
  collaborators: ClassicAppCollaboratorDto[];
  inviting?: boolean;
}>();

const emit = defineEmits<{
  'update:open': [val: boolean];
  invite: [payload: { email: string; role: 'viewer' | 'commenter' | 'editor'; allowedPageIds: string[] }];
  remove: [collabId: string];
}>();

const form = reactive({
  email: '',
  role: 'viewer' as 'viewer' | 'commenter' | 'editor',
  allowedPageIds: [] as string[],
});

function handleInvite() {
  if (!form.email.trim()) return;
  emit('invite', {
    email: form.email.trim(),
    role: form.role,
    allowedPageIds: [...form.allowedPageIds],
  });
  form.email = '';
  form.allowedPageIds = [];
}

function roleLabel(role: string) {
  if (role === 'editor') return t('interfaces.roleEditor');
  if (role === 'commenter') return t('interfaces.roleCommenter');
  return t('interfaces.roleViewer');
}
</script>
