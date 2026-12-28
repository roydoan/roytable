<template>
  <aside
    class="rt-interface-sidebar w-[260px] shrink-0 border-r flex flex-col overflow-hidden select-none"
    :style="{
      backgroundColor: 'var(--nc-bg-elevated)',
      borderColor: 'var(--nc-grid-line)',
      color: 'var(--nc-text-primary)',
    }"
  >
    <!-- Top "+ Tạo mới..." Action -->
    <div class="px-3 pt-3 pb-2 shrink-0">
      <button
        type="button"
        class="rt-interface-create-btn w-full h-[34px] px-2.5 rounded-[6px] border-0 bg-transparent hover:bg-[var(--nc-hover-bg)] flex items-center gap-2 text-[13.5px] font-medium cursor-pointer transition-colors"
        :style="{ color: 'var(--nc-text-primary)' }"
        @click="$emit('create-interface')"
      >
        <Plus class="w-4 h-4 shrink-0" :style="{ color: 'var(--nc-text-secondary)' }" />
        <span>{{ $t('interfaces.createNew') }}</span>
      </button>
    </div>

    <!-- Base Name Header -->
    <div
      class="px-4 pt-1 pb-2 text-[11.5px] font-semibold uppercase tracking-wide truncate shrink-0"
      :style="{ color: 'var(--nc-text-muted)' }"
    >
      {{ baseTitle }}
    </div>

    <!-- Collapsible Interface Groups & Pages Tree -->
    <div class="flex-1 overflow-y-auto px-2 pb-4 space-y-1">
      <div v-for="app in apps" :key="app.id" class="space-y-0.5">
        <!-- Interface Group Row -->
        <div
          class="rt-interface-group-row group h-[34px] px-2 rounded-[6px] flex items-center justify-between gap-1.5 cursor-pointer transition-colors hover:bg-[var(--nc-hover-bg)]"
          :style="
            activeAppId === app.id
              ? { backgroundColor: 'var(--nc-sidebar-active-bg, rgba(22, 110, 225, 0.08))' }
              : {}
          "
          @click="onGroupClick(app)"
        >
          <div class="flex items-center gap-1.5 min-w-0 flex-1">
            <button
              type="button"
              class="w-4 h-4 border-0 bg-transparent p-0 flex items-center justify-center cursor-pointer shrink-0"
              :style="{ color: 'var(--nc-text-muted)' }"
              @click.stop="toggleGroup(app.id)"
            >
              <ChevronRight v-if="collapsedGroups[app.id]" class="w-3.5 h-3.5" />
              <ChevronDown v-else class="w-3.5 h-3.5" />
            </button>

            <span
              class="w-5 h-5 rounded-[5px] flex items-center justify-center text-white text-[10.5px] font-bold shrink-0"
              :style="{ backgroundColor: app.color || '#166EE1' }"
            >
              {{ (app.title || 'I').slice(0, 1).toUpperCase() }}
            </span>

            <span class="text-[13px] font-medium truncate">
              {{ app.title }}
            </span>

            <span
              v-if="!app.published_at"
              class="px-1.5 py-0 leading-[16px] rounded text-[10px] font-medium shrink-0"
              :style="{
                backgroundColor: 'var(--nc-bg-subtle)',
                color: 'var(--nc-text-muted)',
              }"
            >
              {{ $t('interfaces.draftBadge') }}
            </span>

            <span
              v-if="app.draft_state_json?.hiddenFromNav"
              class="px-1.5 py-0 leading-[16px] rounded text-[10px] font-medium shrink-0"
              :style="{
                backgroundColor: 'var(--nc-bg-subtle)',
                color: 'var(--nc-text-muted)',
              }"
            >
              {{ $t('interfaces.hiddenBadge') }}
            </span>
          </div>

          <!-- Hover Actions: + (Add Page) & ... (Interface Menu) -->
          <div
            class="hidden group-hover:flex group-focus-within:flex items-center gap-0.5 shrink-0"
            @click.stop
          >
            <button
              type="button"
              class="rt-interface-add-page-btn w-6 h-6 rounded-[4px] border-0 bg-transparent hover:bg-[var(--nc-bg-subtle)] flex items-center justify-center cursor-pointer"
              :style="{ color: 'var(--nc-text-secondary)' }"
              :title="$t('interfaces.addPage')"
              @click="$emit('add-page', app)"
            >
              <Plus class="w-3.5 h-3.5" />
            </button>

            <a-dropdown :trigger="['click']" placement="bottomRight">
              <button
                type="button"
                class="rt-interface-more-btn w-6 h-6 rounded-[4px] border-0 bg-transparent hover:bg-[var(--nc-bg-subtle)] flex items-center justify-center cursor-pointer"
                :style="{ color: 'var(--nc-text-secondary)' }"
                :aria-label="$t('common.more')"
              >
                <MoreHorizontal class="w-3.5 h-3.5" />
              </button>
              <template #overlay>
                <a-menu class="rt-interface-context-menu min-w-[210px]">
                  <a-menu-item key="rename" @click="$emit('rename-interface', app)">
                    <div class="flex items-center gap-2 text-[13px]">
                      <Pencil class="w-3.5 h-3.5 opacity-75" />
                      <span>{{ $t('interfaces.rename') }}</span>
                    </div>
                  </a-menu-item>
                  <a-menu-item key="style" @click="$emit('customize-interface', app)">
                    <div class="flex items-center gap-2 text-[13px]">
                      <Palette class="w-3.5 h-3.5 opacity-75" />
                      <span>{{ $t('interfaces.changeIconColor') }}</span>
                    </div>
                  </a-menu-item>
                  <a-menu-item key="duplicate" @click="$emit('duplicate-interface', app)">
                    <div class="flex items-center gap-2 text-[13px]">
                      <Copy class="w-3.5 h-3.5 opacity-75" />
                      <span>{{ $t('interfaces.duplicate') }}</span>
                    </div>
                  </a-menu-item>
                  <a-menu-item key="hide" @click="$emit('toggle-hide-interface', app)">
                    <div class="flex items-center gap-2 text-[13px]">
                      <EyeOff v-if="!app.draft_state_json?.hiddenFromNav" class="w-3.5 h-3.5 opacity-75" />
                      <Eye v-else class="w-3.5 h-3.5 opacity-75" />
                      <span>
                        {{
                          app.draft_state_json?.hiddenFromNav
                            ? $t('interfaces.showInNav')
                            : $t('interfaces.hideFromNav')
                        }}
                      </span>
                    </div>
                  </a-menu-item>
                  <a-menu-item
                    key="unpublish"
                    :disabled="!app.published_at"
                    @click="$emit('unpublish-interface', app)"
                  >
                    <div class="flex items-center gap-2 text-[13px]">
                      <Undo2 class="w-3.5 h-3.5 opacity-75" />
                      <span>{{ $t('interfaces.unpublish') }}</span>
                    </div>
                  </a-menu-item>
                  <a-menu-divider />
                  <a-menu-item key="delete" danger @click="$emit('delete-interface', app)">
                    <div class="flex items-center gap-2 text-[13px]">
                      <Trash2 class="w-3.5 h-3.5" />
                      <span>{{ $t('interfaces.delete') }}</span>
                    </div>
                  </a-menu-item>
                </a-menu>
              </template>
            </a-dropdown>
          </div>
        </div>

        <!-- Indented Pages List -->
        <div v-if="!collapsedGroups[app.id]" class="pl-5 space-y-0.5">
          <div
            v-for="pg in app.pages || []"
            :key="pg.id"
            class="rt-interface-page-row group h-[32px] px-2.5 rounded-[6px] flex items-center justify-between gap-2 cursor-pointer transition-colors hover:bg-[var(--nc-hover-bg)]"
            :style="
              activePageId === pg.id
                ? {
                    backgroundColor: 'rgba(22, 110, 225, 0.10)',
                    color: '#166EE1',
                    fontWeight: 500,
                  }
                : { color: 'var(--nc-text-primary)' }
            "
            @click="$emit('select-page', app, pg)"
          >
            <div class="flex items-center gap-2 min-w-0 flex-1">
              <component
                :is="layoutIcon(pg.layout)"
                class="w-3.5 h-3.5 shrink-0 opacity-75"
              />
              <span class="text-[13px] truncate">{{ pg.title || $t('interfaces.untitledPage') }}</span>
            </div>

            <div class="flex items-center gap-1 shrink-0">
              <span
                v-if="activePageId === pg.id"
                class="w-1.5 h-1.5 rounded-full bg-[#166EE1] shrink-0"
              />

              <a-dropdown :trigger="['click']" placement="bottomRight">
                <button
                  type="button"
                  class="w-5 h-5 rounded-[4px] border-0 bg-transparent hover:bg-[var(--nc-bg-subtle)] flex items-center justify-center cursor-pointer opacity-0 group-hover:opacity-100 transition-opacity"
                  :style="{ color: 'var(--nc-text-secondary)' }"
                  @click.stop
                >
                  <MoreHorizontal class="w-3.5 h-3.5" />
                </button>
                <template #overlay>
                  <a-menu class="min-w-[160px]">
                    <a-menu-item key="rename-page" @click="$emit('rename-page', app, pg)">
                      <div class="flex items-center gap-2 text-[13px]">
                        <Pencil class="w-3.5 h-3.5 opacity-75" />
                        <span>{{ $t('interfaces.rename') }}</span>
                      </div>
                    </a-menu-item>
                    <a-menu-item key="duplicate-page" @click="$emit('duplicate-page', app, pg)">
                      <div class="flex items-center gap-2 text-[13px]">
                        <Copy class="w-3.5 h-3.5 opacity-75" />
                        <span>{{ $t('interfaces.duplicate') }}</span>
                      </div>
                    </a-menu-item>
                    <a-menu-divider />
                    <a-menu-item key="delete-page" danger @click="$emit('delete-page', app, pg)">
                      <div class="flex items-center gap-2 text-[13px]">
                        <Trash2 class="w-3.5 h-3.5" />
                        <span>{{ $t('interfaces.delete') }}</span>
                      </div>
                    </a-menu-item>
                  </a-menu>
                </template>
              </a-dropdown>
            </div>
          </div>
        </div>
      </div>
    </div>
  </aside>
</template>

<script setup lang="ts">
import {
  Calendar,
  ChevronDown,
  ChevronRight,
  Columns3,
  Copy,
  Eye,
  EyeOff,
  FileText,
  GanttChart,
  LayoutDashboard,
  LayoutGrid,
  List,
  MoreHorizontal,
  Palette,
  PanelLeft,
  Pencil,
  Plus,
  Table2,
  Trash2,
  Undo2,
} from 'lucide-vue-next';
import type { ClassicAppDto, ClassicAppPageDto } from '@nc/shared';

defineProps<{
  baseTitle: string;
  apps: ClassicAppDto[];
  activeAppId: string | null;
  activePageId: string | null;
}>();

const emit = defineEmits<{
  'create-interface': [];
  'select-interface': [app: ClassicAppDto];
  'select-page': [app: ClassicAppDto, page: ClassicAppPageDto];
  'add-page': [app: ClassicAppDto];
  'rename-interface': [app: ClassicAppDto];
  'customize-interface': [app: ClassicAppDto];
  'duplicate-interface': [app: ClassicAppDto];
  'toggle-hide-interface': [app: ClassicAppDto];
  'unpublish-interface': [app: ClassicAppDto];
  'delete-interface': [app: ClassicAppDto];
  'rename-page': [app: ClassicAppDto, page: ClassicAppPageDto];
  'duplicate-page': [app: ClassicAppDto, page: ClassicAppPageDto];
  'delete-page': [app: ClassicAppDto, page: ClassicAppPageDto];
}>();

const collapsedGroups = reactive<Record<string, boolean>>({});

function toggleGroup(appId: string) {
  collapsedGroups[appId] = !collapsedGroups[appId];
}

function onGroupClick(app: ClassicAppDto) {
  emit('select-interface', app);
}

function layoutIcon(layout: string) {
  switch (layout) {
    case 'grid':
      return Table2;
    case 'list':
      return List;
    case 'gallery':
      return LayoutGrid;
    case 'kanban':
      return Columns3;
    case 'calendar':
      return Calendar;
    case 'timeline':
      return GanttChart;
    case 'dashboard':
    case 'overview':
      return LayoutDashboard;
    case 'record_review':
    case 'record_detail':
      return PanelLeft;
    case 'form':
      return FileText;
    default:
      return Table2;
  }
}
</script>
