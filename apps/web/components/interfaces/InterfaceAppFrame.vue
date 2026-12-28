<template>
  <main
    class="rt-interface-workspace flex-1 min-w-0 flex flex-col overflow-hidden transition-all"
    :class="previewEnabled ? 'p-0' : 'p-3'"
    :style="{ backgroundColor: 'var(--nc-bg-subtler)' }"
  >
    <div
      class="rt-interface-frame flex-1 min-h-0 flex flex-col overflow-hidden transition-all"
      :class="
        previewEnabled
          ? 'rounded-none border-0'
          : 'rounded-[8px] border shadow-sm'
      "
      :style="{
        backgroundColor: 'var(--nc-bg-elevated)',
        borderColor: 'var(--nc-grid-line)',
      }"
    >
      <!-- 52px Branded App Header -->
      <header
        class="rt-interface-app-header h-[52px] px-4 flex items-center justify-between gap-3 shrink-0 text-white"
        :style="{ backgroundColor: activeApp.color || '#166EE1' }"
      >
        <!-- Left: App Icon + Switcher Dropdown + Page Nav Tabs -->
        <div class="flex items-center gap-3 min-w-0">
          <a-dropdown :trigger="['click']" placement="bottomLeft">
            <button
              type="button"
              class="h-[32px] px-2 -ml-1 rounded-[6px] border-0 bg-transparent hover:bg-white/15 text-white flex items-center gap-2 cursor-pointer transition-colors min-w-0"
            >
              <span
                class="w-6 h-6 rounded-[5px] bg-white/20 flex items-center justify-center text-[12px] font-bold shrink-0"
              >
                {{ (activeApp.title || 'I').slice(0, 1).toUpperCase() }}
              </span>
              <span class="text-[14.5px] font-semibold truncate max-w-[220px]">
                {{ activeApp.title }}
              </span>
              <ChevronDown class="w-3.5 h-3.5 opacity-85 shrink-0" />
            </button>
            <template #overlay>
              <a-menu class="min-w-[200px]">
                <a-menu-item
                  v-for="app in apps"
                  :key="app.id"
                  @click="$emit('select-interface', app)"
                >
                  <div class="flex items-center gap-2 text-[13px]">
                    <span
                      class="w-4 h-4 rounded-[4px] inline-flex items-center justify-center text-white text-[10px] font-bold shrink-0"
                      :style="{ backgroundColor: app.color || '#166EE1' }"
                    >
                      {{ (app.title || 'I').slice(0, 1).toUpperCase() }}
                    </span>
                    <span class="truncate">{{ app.title }}</span>
                  </div>
                </a-menu-item>
              </a-menu>
            </template>
          </a-dropdown>

          <!-- Page Navigation Tabs when Interface has multiple visible pages -->
          <nav
            v-if="visiblePages.length > 1"
            class="flex items-center gap-1 overflow-x-auto pl-2 border-l border-white/25"
          >
            <button
              v-for="pg in visiblePages"
              :key="pg.id"
              type="button"
              class="h-[30px] px-2.5 rounded-[5px] border-0 text-[13px] font-medium whitespace-nowrap cursor-pointer transition-colors"
              :style="
                activePageId === pg.id
                  ? { backgroundColor: 'rgba(255, 255, 255, 0.22)', color: '#FFFFFF' }
                  : { backgroundColor: 'transparent', color: 'rgba(255, 255, 255, 0.85)' }
              "
              @click="$emit('select-page', pg)"
            >
              {{ pg.title || $t('interfaces.untitledPage') }}
            </button>
          </nav>
        </div>

        <!-- Right: Saved Status + Share Interface + User Avatar -->
        <div class="flex items-center gap-2.5 shrink-0">
          <span class="text-[12px] text-white/80 hidden md:inline">
            {{ saving ? $t('interfaces.savingStatus') : $t('interfaces.savedStatus') }}
          </span>

          <button
            type="button"
            class="h-[30px] px-2.5 rounded-[6px] border-0 bg-transparent hover:bg-white/15 text-white text-[12.5px] font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
            @click="$emit('open-share')"
          >
            <Share2 class="w-3.5 h-3.5 shrink-0" />
            <span>{{ $t('interfaces.shareInterface') }}</span>
          </button>

          <span
            class="w-7 h-7 rounded-full bg-white/25 text-white text-[11.5px] font-semibold flex items-center justify-center shrink-0 select-none"
            :title="userDisplayName"
          >
            {{ userInitials }}
          </span>
        </div>
      </header>

      <!-- Active Page Canvas Body -->
      <div class="flex-1 min-h-0 flex flex-col overflow-hidden">
        <slot />
      </div>
    </div>
  </main>
</template>

<script setup lang="ts">
import { ChevronDown, Share2 } from 'lucide-vue-next';
import type { ClassicAppDto, ClassicAppPageDto } from '@nc/shared';

const props = defineProps<{
  apps: ClassicAppDto[];
  activeApp: ClassicAppDto;
  activePageId: string | null;
  previewEnabled: boolean;
  saving?: boolean;
  userDisplayName?: string;
}>();

defineEmits<{
  'select-interface': [app: ClassicAppDto];
  'select-page': [page: ClassicAppPageDto];
  'open-share': [];
}>();

const visiblePages = computed(() =>
  (props.activeApp.pages || []).filter((p) => !p.is_hidden),
);

const userInitials = computed(() => {
  const name = (props.userDisplayName || 'RT').trim();
  const parts = name.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
});
</script>
