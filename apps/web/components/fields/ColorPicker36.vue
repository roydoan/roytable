<template>
  <div class="nc-advance-color-picker space-y-2.5" style="width: 312px">
    <div class="text-[11px] font-medium" :style="{ color: 'var(--nc-text-muted)' }">
      Pastel Swatches
    </div>
    <div class="grid grid-cols-10 gap-1">
      <button
        v-for="(bg, idx) in airtableLight2Swatches"
        :key="`at-${idx}`"
        type="button"
        class="w-6 h-6 rounded-full border flex items-center justify-center text-[9px] font-semibold cursor-pointer transition-transform hover:scale-110"
        :style="{
          backgroundColor: bg,
          color: '#1D1F25',
          borderColor: modelValue === bg ? '#166EE1' : 'rgba(0,0,0,0.08)',
          outline: modelValue === bg ? '2px solid #166EE1' : 'none',
        }"
        @click="$emit('select', { row: 'lightest', hue: 'pastel', bg, text: '#1D1F25' } as any)"
      >
        Aa
      </button>
    </div>
    <div class="text-[11px] font-medium" :style="{ color: 'var(--nc-text-muted)' }">
      {{ $t('fields.colorPalette36') }}
    </div>
    <div class="grid grid-cols-9 gap-1.5">
      <button
        v-for="(swatch, idx) in SELECT_PALETTE"
        :key="idx"
        type="button"
        class="w-7 h-7 rounded-md border flex items-center justify-center text-[10px] font-bold cursor-pointer transition-transform hover:scale-110"
        :style="{
          backgroundColor: swatch.bg,
          color: swatch.text,
          borderColor: modelValue === swatch.bg ? '#166EE1' : 'rgba(0,0,0,0.08)',
          outline: modelValue === swatch.bg ? '2px solid #166EE1' : 'none',
        }"
        :title="`${swatch.row} ${swatch.hue} (${swatch.bg})`"
        @click="$emit('select', swatch)"
      >
        Aa
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { SELECT_PALETTE, type SelectColorSwatch } from '@nc/shared';

const airtableLight2Swatches = [
  'rgb(209, 226, 255)',
  'rgb(196, 236, 255)',
  'rgb(193, 245, 240)',
  'rgb(207, 245, 209)',
  'rgb(255, 234, 182)',
  'rgb(255, 224, 204)',
  'rgb(255, 212, 224)',
  'rgb(250, 210, 252)',
  'rgb(224, 218, 253)',
  'rgb(229, 233, 240)',
];

defineProps<{
  modelValue?: string;
}>();

defineEmits<{
  (e: 'select', swatch: SelectColorSwatch): void;
}>();
</script>
