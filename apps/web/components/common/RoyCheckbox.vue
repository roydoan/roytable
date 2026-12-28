<template>
  <button
    v-if="!readonly"
    type="button"
    role="checkbox"
    :aria-checked="checked"
    class="nc-roy-checkbox inline-flex items-center justify-center shrink-0 cursor-pointer transition-all select-none p-0"
    :class="checked ? 'is-checked' : 'is-unchecked'"
    @click.stop="$emit('toggle', !checked)"
  >
    <svg
      v-if="checked"
      viewBox="0 0 12 12"
      class="w-[11.5px] h-[11.5px] pointer-events-none"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <path d="M2.2 6.2L4.9 8.9L9.8 3.3" />
    </svg>
  </button>
  <span
    v-else
    role="checkbox"
    :aria-checked="checked"
    class="nc-roy-checkbox inline-flex items-center justify-center shrink-0 select-none"
    :class="checked ? 'is-checked' : 'is-unchecked'"
  >
    <svg
      v-if="checked"
      viewBox="0 0 12 12"
      class="w-[11.5px] h-[11.5px] pointer-events-none"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <path d="M2.2 6.2L4.9 8.9L9.8 3.3" />
    </svg>
  </span>
</template>

<script setup lang="ts">
withDefaults(
  defineProps<{
    checked: boolean;
    readonly?: boolean;
  }>(),
  {
    readonly: false,
  },
);

defineEmits<{
  toggle: [nextValue: boolean];
}>();
</script>

<style scoped>
.nc-roy-checkbox {
  width: 17px;
  height: 17px;
  border-radius: 4px;
  box-sizing: border-box;
  border: 1.5px solid var(--nc-cb-unchecked-border, #d1d5db);
  background-color: transparent;
}
.nc-roy-checkbox.is-checked {
  border-color: #22c55e;
  background-color: var(--nc-cb-checked-bg, #ebfbf0);
  color: var(--nc-cb-checked-fg, #16a34a);
}
</style>
