<template>
  <span class="rt-linkified-text">
    <template v-if="segments.length > 0">
      <template v-for="(seg, idx) in segments" :key="idx">
        <a
          v-if="(seg.type === 'url' || seg.type === 'email') && seg.href"
          :href="seg.href"
          :target="seg.type === 'url' ? '_blank' : undefined"
          rel="noopener noreferrer"
          class="rt-linkified-anchor underline decoration-gray-400 hover:text-[#166EE1] hover:decoration-[#166EE1] cursor-pointer transition-colors"
          style="color: inherit"
          @click.stop
        >{{ seg.text }}</a>
        <span v-else>{{ seg.text }}</span>
      </template>
    </template>
    <template v-else>{{ fallback }}</template>
  </span>
</template>

<script setup lang="ts">
import { parseTextSegments } from '~/utils/linkify';

const props = withDefaults(
  defineProps<{
    text: string | number | null | undefined;
    fallback?: string;
  }>(),
  {
    fallback: '',
  },
);

const segments = computed(() => {
  if (props.text === null || props.text === undefined || props.text === '') return [];
  return parseTextSegments(String(props.text));
});
</script>
