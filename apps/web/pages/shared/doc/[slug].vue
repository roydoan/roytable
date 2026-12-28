<template>
  <div class="min-h-screen py-10 px-6" :style="{ backgroundColor: 'var(--nc-bg-subtler)', color: 'var(--nc-text-primary)' }">
    <div
      v-if="doc"
      class="max-w-[772px] mx-auto rounded-[8px] border p-8 space-y-4"
      :style="{
        backgroundColor: 'var(--nc-bg-elevated)',
        borderColor: 'var(--nc-border-subtle)',
        boxShadow: 'var(--elevation-low)',
      }"
    >
      <div class="flex items-center gap-3">
        <span class="text-2xl">{{ doc.icon || '📄' }}</span>
        <h1 class="text-2xl font-bold m-0">{{ doc.title }}</h1>
      </div>
      <div class="prose max-w-none leading-relaxed" v-html="doc.content_html || ''" />
    </div>
    <div v-else class="max-w-md mx-auto text-center py-20 opacity-65 text-sm">
      {{ errorMsg || $t('common.loading') }}
    </div>
  </div>
</template>

<script setup lang="ts">
import type { DocumentDto } from '@nc/shared';

const route = useRoute();
const api = useApi();
const doc = ref<DocumentDto | null>(null);
const errorMsg = ref('');

onMounted(async () => {
  try {
    doc.value = await api.get<DocumentDto>(`/api/v1/public/docs/${route.params.slug}`);
  } catch (e: any) {
    errorMsg.value = e?.data?.message || 'Document not found or not public';
  }
});
</script>
