<template>
  <a-modal
    :open="open"
    :title="$t('interfaces.publishModalTitle')"
    :width="540"
    :footer="null"
    centered
    @cancel="$emit('update:open', false)"
  >
    <div class="rt-interface-publish-modal space-y-4 text-[13px] pt-2">
      <p class="text-[12.5px] m-0" :style="{ color: 'var(--nc-text-muted)' }">
        {{ $t('interfaces.publishModalDesc') }}
      </p>

      <!-- Select All / Deselect All + Check References -->
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-3 text-[12.5px]">
          <button
            type="button"
            class="border-0 bg-transparent p-0 text-[#166EE1] font-medium cursor-pointer hover:underline"
            @click="selectAll"
          >
            {{ $t('interfaces.selectAll') }}
          </button>
          <button
            type="button"
            class="border-0 bg-transparent p-0 font-medium cursor-pointer hover:underline"
            :style="{ color: 'var(--nc-text-muted)' }"
            @click="selectedIds = []"
          >
            {{ $t('interfaces.deselectAll') }}
          </button>
        </div>

        <a-button size="small" :loading="checkingRefs" @click="$emit('check-refs')">
          {{ checkingRefs ? $t('interfaces.checkingReferences') : $t('interfaces.checkReferences') }}
        </a-button>
      </div>

      <!-- Broken Reference Warning List -->
      <div
        v-if="brokenRefs.length > 0"
        class="p-3 rounded-[6px] border space-y-1 text-[12px]"
        style="background-color: rgba(245, 158, 11, 0.08); border-color: rgba(245, 158, 11, 0.35); color: #B45309"
      >
        <div class="font-semibold">{{ $t('interfaces.brokenRefsWarningTitle') }}</div>
        <div v-for="(br, idx) in brokenRefs" :key="idx">
          • {{ br.pageTitle }}: {{ br.message }}
        </div>
      </div>

      <!-- Interfaces Checkbox List -->
      <div
        class="max-h-[260px] overflow-y-auto divide-y rounded-[6px] border"
        :style="{ borderColor: 'var(--nc-border-subtle)' }"
      >
        <label
          v-for="app in apps"
          :key="app.id"
          class="px-3 py-2.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-[var(--nc-hover-bg)] transition-colors"
        >
          <div class="flex items-center gap-2.5 min-w-0">
            <a-checkbox
              :checked="selectedIds.includes(app.id)"
              @change="(e: any) => toggleId(app.id, Boolean(e?.target?.checked))"
            />
            <span
              class="w-5 h-5 rounded-[4px] flex items-center justify-center text-white text-[10.5px] font-bold shrink-0"
              :style="{ backgroundColor: app.color || '#166EE1' }"
            >
              {{ (app.title || 'I').slice(0, 1).toUpperCase() }}
            </span>
            <span class="font-medium truncate">{{ app.title }}</span>
          </div>

          <span
            class="px-2 py-0.5 rounded-full text-[11px] font-medium shrink-0"
            :style="
              app.published_at
                ? { backgroundColor: 'rgba(16, 185, 129, 0.12)', color: '#047857' }
                : { backgroundColor: 'var(--nc-bg-subtle)', color: 'var(--nc-text-muted)' }
            "
          >
            {{
              app.published_at
                ? $t('interfaces.publishedVersion', { version: app.version || 1 })
                : $t('interfaces.draftBadge')
            }}
          </span>
        </label>
      </div>

      <!-- Modal Footer -->
      <div class="flex items-center justify-end gap-2 pt-2 border-t" :style="{ borderColor: 'var(--nc-border-subtle)' }">
        <a-button @click="$emit('update:open', false)">
          {{ $t('common.cancel') }}
        </a-button>
        <a-button
          type="primary"
          :disabled="selectedIds.length === 0"
          :loading="publishing"
          @click="$emit('publish', [...selectedIds])"
        >
          {{
            selectedIds.length > 0
              ? $t('interfaces.publishConfirmCount', { count: selectedIds.length })
              : $t('interfaces.publishSelected')
          }}
        </a-button>
      </div>
    </div>
  </a-modal>
</template>

<script setup lang="ts">
import type { ClassicAppBrokenRef, ClassicAppDto } from '@nc/shared';

const props = defineProps<{
  open: boolean;
  apps: ClassicAppDto[];
  activeAppId: string | null;
  brokenRefs: ClassicAppBrokenRef[];
  checkingRefs?: boolean;
  publishing?: boolean;
}>();

defineEmits<{
  'update:open': [val: boolean];
  'check-refs': [];
  publish: [appIds: string[]];
}>();

const selectedIds = ref<string[]>([]);

watch(
  () => props.open,
  (isOpen) => {
    if (!isOpen) return;
    const unpublished = props.apps.filter((a) => !a.published_at).map((a) => a.id);
    if (unpublished.length > 0) {
      selectedIds.value = unpublished;
    } else if (props.activeAppId) {
      selectedIds.value = [props.activeAppId];
    } else {
      selectedIds.value = props.apps.map((a) => a.id);
    }
  },
);

function selectAll() {
  selectedIds.value = props.apps.map((a) => a.id);
}

function toggleId(id: string, checked: boolean) {
  if (checked) {
    if (!selectedIds.value.includes(id)) selectedIds.value = [...selectedIds.value, id];
  } else {
    selectedIds.value = selectedIds.value.filter((x) => x !== id);
  }
}
</script>
