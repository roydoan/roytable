<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="fixed inset-0 z-[1400] bg-transparent"
      @mousedown.self="emit('close')"
      @contextmenu.prevent.self="emit('close')"
    >
      <div
        ref="menuRef"
        class="nc-context-menu fixed rounded-[8px] border p-1.5 select-none outline-none"
        role="menu"
        :style="menuStyle"
        @mousedown.stop
        @contextmenu.prevent.stop
      >
        <template v-for="item in items" :key="item.key">
          <div
            v-if="item.divider"
            class="my-1 border-t"
            :style="{ borderColor: 'var(--nc-border-subtle)' }"
          />
          <button
            v-else
            type="button"
            role="menuitem"
            :disabled="item.disabled"
            class="nc-context-menu-item w-full h-[34px] px-2.5 rounded-[6px] border-0 bg-transparent flex items-center justify-between gap-2.5 text-[13.5px] font-normal text-left transition-colors"
            :class="
              item.disabled
                ? 'opacity-45 cursor-not-allowed'
                : 'cursor-pointer hover:bg-[var(--nc-hover-bg)]'
            "
            :style="itemStyle(item)"
            @click="handleItemClick(item)"
          >
            <span class="flex items-center gap-2.5 min-w-0">
              <component
                :is="item.icon"
                v-if="item.icon"
                class="w-4 h-4 shrink-0"
                :class="item.danger || item.accent ? '' : 'opacity-70'"
                :stroke-width="1.75"
              />
              <span class="truncate">{{ item.label }}</span>
            </span>
            <span
              v-if="item.shortcut"
              class="text-[11px] opacity-55 shrink-0 font-mono"
            >
              {{ item.shortcut }}
            </span>
          </button>
        </template>
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
export interface ContextMenuItem {
  key: string;
  label?: string;
  icon?: any;
  danger?: boolean;
  disabled?: boolean;
  divider?: boolean;
  accent?: string;
  shortcut?: string;
  onClick?: () => void;
}

const props = withDefaults(
  defineProps<{
    open: boolean;
    x: number;
    y: number;
    width?: number;
    items: ContextMenuItem[];
  }>(),
  {
    width: 248,
  },
);

const emit = defineEmits<{
  (e: 'close'): void;
}>();

const menuRef = ref<HTMLElement | null>(null);
const clampedLeft = ref(props.x);
const clampedTop = ref(props.y);

function clampPosition() {
  if (!import.meta.client) return;
  const pad = 12;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const rect = menuRef.value?.getBoundingClientRect();
  const mw = rect?.width || props.width;
  const mh = rect?.height || Math.min(480, props.items.length * 36 + 16);

  let left = props.x;
  let top = props.y;
  if (left + mw > vw - pad) left = Math.max(pad, vw - mw - pad);
  if (top + mh > vh - pad) top = Math.max(pad, vh - mh - pad);
  if (left < pad) left = pad;
  if (top < pad) top = pad;

  clampedLeft.value = Math.round(left);
  clampedTop.value = Math.round(top);
}

watch(
  () => [props.open, props.x, props.y, props.items.length],
  () => {
    if (!props.open) return;
    clampedLeft.value = props.x;
    clampedTop.value = props.y;
    nextTick(() => clampPosition());
  },
  { immediate: true },
);

const menuStyle = computed(() => ({
  left: `${clampedLeft.value}px`,
  top: `${clampedTop.value}px`,
  width: `${props.width}px`,
  maxWidth: 'calc(100vw - 24px)',
  maxHeight: 'calc(100vh - 24px)',
  overflowY: 'auto' as const,
  backgroundColor: 'var(--nc-bg-elevated)',
  borderColor: 'var(--nc-border-subtle)',
  boxShadow: 'var(--elevation-high)',
  color: 'var(--nc-text-primary)',
}));

function itemStyle(item: ContextMenuItem) {
  if (item.danger) return { color: '#dc2626' };
  if (item.accent) return { color: item.accent, fontWeight: 500 };
  return { color: 'var(--nc-text-primary)' };
}

function handleItemClick(item: ContextMenuItem) {
  if (item.disabled || item.divider) return;
  emit('close');
  item.onClick?.();
}

function onKeydown(e: KeyboardEvent) {
  if (props.open && e.key === 'Escape') {
    e.preventDefault();
    e.stopPropagation();
    emit('close');
  }
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown, true);
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown, true);
});
</script>
