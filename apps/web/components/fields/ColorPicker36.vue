<template>
  <div
    class="nc-advance-color-picker nc-color-picker-popover select-none"
    :style="{ width: compact ? '386px' : '446px' }"
    @mousedown.stop
  >
    <div
      v-for="group in swatchGroups"
      :key="group.key"
      class="first:mt-0 mt-2.5"
    >
      <div class="flex items-center justify-between mb-1.5">
        <span class="text-[11px] font-semibold tracking-wide" :style="{ color: 'var(--nc-text-muted)' }">
          {{ $t(group.labelKey) }}
        </span>
      </div>
      <div class="grid grid-cols-10" :class="compact ? 'gap-1' : 'gap-1.5'">
        <button
          v-for="(swatch, idx) in group.items"
          :key="swatch.name || idx"
          type="button"
          class="nc-color-swatch-btn border flex items-center justify-center cursor-pointer transition-transform hover:scale-105 overflow-hidden"
          :class="compact ? 'w-[34px] h-[34px] rounded-[6px]' : 'h-[24px] px-1.5 rounded-full text-[11px] font-medium'"
          :style="{
            backgroundColor: swatch.bg,
            color: swatch.text,
            borderColor: isSelected(swatch.bg) ? '#166EE1' : 'rgba(0,0,0,0.08)',
            outline: isSelected(swatch.bg) ? '2px solid #166EE1' : 'none',
            outlineOffset: isSelected(swatch.bg) ? '1px' : '0px',
          }"
          :title="`${swatch.name} (${swatch.bg})`"
          :aria-label="swatch.name"
          @click="$emit('select', swatch)"
        >
          <Check v-if="compact && isSelected(swatch.bg)" class="w-4 h-4 shrink-0" :stroke-width="2.5" />
          <span v-else-if="!compact" class="truncate">{{ previewLabel }}</span>
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { Check } from 'lucide-vue-next';
import { AIRTABLE_40_COLORS, type SelectColorSwatch } from '@nc/shared';

const swatchGroups = [
  { key: 'pastel', labelKey: 'fields.pastelSwatches', items: AIRTABLE_40_COLORS.slice(0, 20) },
  { key: 'vibrant', labelKey: 'fields.vibrantSwatches', items: AIRTABLE_40_COLORS.slice(20, 40) },
];

const props = defineProps<{
  modelValue?: string;
  previewText?: string;
  compact?: boolean;
}>();

function normalizeHex(c?: string): string {
  const raw = String(c || '').trim();
  if (!raw) return '';
  if (raw.startsWith('#')) return raw.toUpperCase();
  const m = raw.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (m) {
    return `#${Number(m[1]).toString(16).padStart(2, '0')}${Number(m[2]).toString(16).padStart(2, '0')}${Number(m[3]).toString(16).padStart(2, '0')}`.toUpperCase();
  }
  return raw.toUpperCase();
}

function isSelected(bg: string): boolean {
  const cur = normalizeHex(props.modelValue);
  return Boolean(cur && cur === bg.toUpperCase());
}

const previewLabel = computed(() => {
  const txt = String(props.previewText || '').trim();
  return txt ? txt.slice(0, 6) : 'Aa';
});

defineEmits<{
  (e: 'select', swatch: SelectColorSwatch): void;
}>();
</script>
