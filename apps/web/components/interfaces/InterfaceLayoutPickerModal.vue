<template>
  <a-modal
    :open="open"
    :width="820"
    :footer="null"
    centered
    :destroy-on-close="false"
    @cancel="$emit('update:open', false)"
  >
    <div class="rt-layout-picker-modal pt-1">
      <!-- Header -->
      <div class="pb-4 border-b" :style="{ borderColor: 'var(--nc-border-subtle)' }">
        <h3 class="text-[19px] font-bold m-0" :style="{ color: 'var(--nc-text-primary)' }">
          {{ $t('interfaces.layoutPicker.chooseLayoutTitle') }}
        </h3>
        <p class="text-[13px] mt-1 mb-0" :style="{ color: 'var(--nc-text-muted)' }">
          {{ $t('interfaces.layoutPicker.chooseLayoutSubtitle') }}
        </p>
      </div>

      <!-- 2-Column Body: 280px Left Layout List + Flex-1 Right Wireframe Preview & Config -->
      <div class="flex flex-col md:flex-row gap-5 py-4 min-h-[430px]">
        <!-- Left Column (280px): Scrollable Layout Catalog (ZERO tier badges) -->
        <div class="w-full md:w-[280px] shrink-0 max-h-[430px] overflow-y-auto pr-1 space-y-1">
          <button
            v-for="item in layoutItems"
            :key="item.key"
            type="button"
            class="rt-layout-picker-item w-full text-left px-3 py-2.5 rounded-[8px] border transition-colors flex items-start gap-2.5 cursor-pointer"
            :style="
              selectedLayout === item.key
                ? {
                    backgroundColor: 'rgba(22, 110, 225, 0.08)',
                    borderColor: '#166EE1',
                    color: 'var(--nc-text-primary)',
                  }
                : {
                    backgroundColor: 'transparent',
                    borderColor: 'transparent',
                    color: 'var(--nc-text-primary)',
                  }
            "
            @click="selectedLayout = item.key"
          >
            <span
              class="w-7 h-7 rounded-[6px] flex items-center justify-center shrink-0 mt-0.5"
              :style="
                selectedLayout === item.key
                  ? { backgroundColor: '#166EE1', color: '#FFFFFF' }
                  : { backgroundColor: 'var(--nc-bg-subtler)', color: 'var(--nc-text-secondary)' }
              "
            >
              <component :is="item.icon" class="w-4 h-4" />
            </span>
            <div class="min-w-0 flex-1">
              <div class="text-[13.5px] font-semibold leading-snug truncate">
                {{ $t(`interfaces.layouts.${item.key}`) }}
              </div>
              <div
                class="text-[12px] leading-snug line-clamp-2 mt-0.5"
                :style="{ color: 'var(--nc-text-muted)' }"
              >
                {{ $t(`interfaces.layoutDescs.${item.key}`) }}
              </div>
            </div>
          </button>
        </div>

        <!-- Right Column (Flex-1): Visual Wireframe Preview + Page Title & Source Table -->
        <div class="flex-1 min-w-0 flex flex-col justify-between gap-4">
          <!-- Wireframe Preview Stage -->
          <div
            class="rt-layout-preview-stage rounded-[10px] border p-5 flex flex-col items-center justify-center min-h-[250px]"
            :style="{
              backgroundColor: 'var(--nc-bg-subtler)',
              borderColor: 'var(--nc-border-subtle)',
            }"
          >
            <!-- Mini App Chrome Frame -->
            <div
              class="w-full max-w-[420px] rounded-[8px] border shadow-sm overflow-hidden"
              :style="{
                backgroundColor: 'var(--nc-bg-elevated)',
                borderColor: 'var(--nc-border-subtle)',
              }"
            >
              <!-- Mini Blue Header -->
              <div
                class="h-[22px] px-2.5 flex items-center justify-between"
                :style="{ backgroundColor: accentColor || '#166EE1' }"
              >
                <div class="flex items-center gap-1.5">
                  <span class="w-2.5 h-2.5 rounded-[3px] bg-white/35" />
                  <span class="w-16 h-1.5 rounded-full bg-white/80" />
                </div>
                <span class="w-3.5 h-3.5 rounded-full bg-white/30" />
              </div>

              <!-- Layout-Specific Mini Wireframe -->
              <div class="p-3 h-[168px]">
                <!-- 1. Record Review (2-pane master detail) -->
                <div v-if="selectedLayout === 'record_review'" class="h-full flex gap-2.5">
                  <div class="w-[105px] border-r pr-2 space-y-1.5" :style="{ borderColor: 'var(--nc-border-subtle)' }">
                    <div class="h-4 rounded bg-gray-100 dark:bg-gray-800" />
                    <div class="p-1.5 rounded bg-blue-50 dark:bg-blue-950/40 space-y-1">
                      <div class="h-2 w-16 rounded bg-gray-700/70" />
                      <div class="h-2.5 w-10 rounded-full bg-emerald-200" />
                    </div>
                    <div class="p-1.5 rounded space-y-1">
                      <div class="h-2 w-14 rounded bg-gray-400/50" />
                      <div class="h-2.5 w-12 rounded-full bg-amber-200" />
                    </div>
                    <div class="p-1.5 rounded space-y-1">
                      <div class="h-2 w-16 rounded bg-gray-400/50" />
                      <div class="h-2.5 w-9 rounded-full bg-rose-200" />
                    </div>
                  </div>
                  <div class="flex-1 space-y-2.5 pt-1">
                    <div class="h-4 w-32 rounded bg-gray-800/80 dark:bg-gray-200/80" />
                    <div class="border-t pt-2 space-y-2" :style="{ borderColor: 'var(--nc-border-subtle)' }">
                      <div v-for="n in 4" :key="n" class="flex items-center gap-3">
                        <div class="h-2 w-14 rounded bg-gray-300 dark:bg-gray-700" />
                        <div class="h-2.5 rounded" :class="n === 2 ? 'w-14 rounded-full bg-emerald-200' : 'w-28 bg-gray-200 dark:bg-gray-700'" />
                      </div>
                    </div>
                  </div>
                </div>

                <!-- 2. Grid -->
                <div v-else-if="selectedLayout === 'grid'" class="h-full flex flex-col gap-1.5">
                  <div class="grid grid-cols-4 gap-1.5 pb-1 border-b" :style="{ borderColor: 'var(--nc-border-subtle)' }">
                    <div v-for="c in 4" :key="c" class="h-2.5 rounded bg-gray-300 dark:bg-gray-700" />
                  </div>
                  <div v-for="r in 5" :key="r" class="grid grid-cols-4 gap-1.5 items-center py-0.5">
                    <div class="h-2 rounded bg-gray-500/60" />
                    <div class="h-3 w-12 rounded-full" :class="r % 2 === 0 ? 'bg-emerald-200' : 'bg-amber-200'" />
                    <div class="h-2 rounded bg-gray-200 dark:bg-gray-700" />
                    <div class="w-3 h-3 rounded-[3px] border border-emerald-500 bg-emerald-50 mx-auto" />
                  </div>
                </div>

                <!-- 3. List -->
                <div v-else-if="selectedLayout === 'list'" class="h-full space-y-2">
                  <div class="flex items-center gap-1.5">
                    <span class="h-3.5 w-14 rounded-full bg-emerald-200" />
                    <span class="h-2 w-4 rounded bg-gray-300" />
                  </div>
                  <div class="ml-2 pl-3 border-l space-y-2" :style="{ borderColor: '#D1D5DB' }">
                    <div v-for="r in 3" :key="r" class="flex items-center justify-between py-1 border-b" :style="{ borderColor: 'var(--nc-border-subtle)' }">
                      <div class="h-2 w-28 rounded bg-gray-600/70" />
                      <div class="flex items-center gap-2">
                        <div class="h-3 w-12 rounded-full bg-blue-100" />
                        <div class="w-3 h-3 rounded-[3px] border border-emerald-500 bg-emerald-50" />
                      </div>
                    </div>
                  </div>
                </div>

                <!-- 4. Kanban -->
                <div v-else-if="selectedLayout === 'kanban'" class="h-full grid grid-cols-3 gap-2">
                  <div
                    v-for="(col, idx) in ['bg-rose-200', 'bg-amber-200', 'bg-emerald-200']"
                    :key="idx"
                    class="rounded-[6px] p-1.5 space-y-1.5"
                    :style="{ backgroundColor: 'var(--nc-bg-subtler)' }"
                  >
                    <div class="h-3 w-12 rounded-full" :class="col" />
                    <div class="rounded bg-white dark:bg-gray-800 p-1.5 shadow-xs space-y-1">
                      <div class="h-2 w-16 rounded bg-gray-600/70" />
                      <div class="h-1.5 w-10 rounded bg-gray-300" />
                    </div>
                    <div class="rounded bg-white dark:bg-gray-800 p-1.5 shadow-xs space-y-1">
                      <div class="h-2 w-14 rounded bg-gray-600/70" />
                      <div class="h-1.5 w-12 rounded bg-gray-300" />
                    </div>
                  </div>
                </div>

                <!-- 5. Gallery -->
                <div v-else-if="selectedLayout === 'gallery'" class="h-full grid grid-cols-3 gap-2">
                  <div
                    v-for="c in 3"
                    :key="c"
                    class="rounded-[6px] border overflow-hidden flex flex-col"
                    :style="{ borderColor: 'var(--nc-border-subtle)' }"
                  >
                    <div class="h-16 bg-gradient-to-br from-blue-100 to-indigo-100 dark:from-blue-950 dark:to-indigo-950" />
                    <div class="p-2 space-y-1.5">
                      <div class="h-2 w-16 rounded bg-gray-600/70" />
                      <div class="h-2.5 w-10 rounded-full bg-emerald-200" />
                    </div>
                  </div>
                </div>

                <!-- 6. Calendar -->
                <div v-else-if="selectedLayout === 'calendar'" class="h-full flex flex-col gap-1">
                  <div class="grid grid-cols-7 gap-1">
                    <div v-for="d in 7" :key="d" class="h-2 rounded bg-gray-300 dark:bg-gray-700" />
                  </div>
                  <div class="flex-1 grid grid-cols-7 gap-1">
                    <div
                      v-for="cell in 21"
                      :key="cell"
                      class="rounded-[3px] border p-0.5"
                      :style="{ borderColor: 'var(--nc-border-subtle)' }"
                    >
                      <div v-if="cell === 3 || cell === 10 || cell === 16" class="h-2 rounded bg-blue-500/80 mt-2" />
                      <div v-if="cell === 6 || cell === 12" class="h-2 rounded bg-emerald-500/75 mt-1" />
                    </div>
                  </div>
                </div>

                <!-- 7. Timeline -->
                <div v-else-if="selectedLayout === 'timeline'" class="h-full space-y-2.5 pt-2">
                  <div class="grid grid-cols-6 gap-2 pb-1 border-b" :style="{ borderColor: 'var(--nc-border-subtle)' }">
                    <div v-for="t in 6" :key="t" class="h-1.5 rounded bg-gray-300 dark:bg-gray-700" />
                  </div>
                  <div class="h-4 w-36 rounded-full bg-blue-500/80 ml-4" />
                  <div class="h-4 w-44 rounded-full bg-emerald-500/75 ml-16" />
                  <div class="h-4 w-32 rounded-full bg-amber-400/85 ml-10" />
                  <div class="h-4 w-40 rounded-full bg-indigo-500/75 ml-24" />
                </div>

                <!-- 8. Form -->
                <div v-else-if="selectedLayout === 'form'" class="h-full flex items-center justify-center">
                  <div class="w-[220px] space-y-2">
                    <div class="h-3 w-24 rounded bg-gray-700/75" />
                    <div class="h-6 rounded border bg-gray-50 dark:bg-gray-800" :style="{ borderColor: 'var(--nc-border-subtle)' }" />
                    <div class="h-6 rounded border bg-gray-50 dark:bg-gray-800" :style="{ borderColor: 'var(--nc-border-subtle)' }" />
                    <div class="h-6 w-20 rounded bg-[#166EE1] ml-auto" />
                  </div>
                </div>

                <!-- 9. Dashboard / Overview -->
                <div v-else class="h-full flex flex-col gap-2">
                  <div class="grid grid-cols-3 gap-2">
                    <div
                      v-for="k in 3"
                      :key="k"
                      class="rounded-[6px] border p-2 space-y-1"
                      :style="{ borderColor: 'var(--nc-border-subtle)' }"
                    >
                      <div class="h-1.5 w-10 rounded bg-gray-300" />
                      <div class="h-4 w-8 rounded bg-[#166EE1]/80" />
                    </div>
                  </div>
                  <div
                    class="flex-1 rounded-[6px] border p-2 flex items-end justify-around gap-2"
                    :style="{ borderColor: 'var(--nc-border-subtle)' }"
                  >
                    <div class="w-8 h-[45%] rounded-t bg-blue-400/80" />
                    <div class="w-8 h-[85%] rounded-t bg-[#166EE1]" />
                    <div class="w-8 h-[60%] rounded-t bg-emerald-500/80" />
                    <div class="w-8 h-[35%] rounded-t bg-amber-400/85" />
                  </div>
                </div>
              </div>
            </div>

            <div class="text-[12px] mt-3 text-center" :style="{ color: 'var(--nc-text-muted)' }">
              {{ $t(`interfaces.layoutDescs.${selectedLayout}`) }}
            </div>
          </div>

          <!-- Page Title & Source Table Config -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[13px]">
            <div>
              <label class="block font-medium mb-1">
                {{ $t('interfaces.pageTitleLabel') }}
              </label>
              <a-input
                v-model:value="localPageTitle"
                :placeholder="$t('interfaces.pageTitlePlaceholder')"
              />
            </div>
            <div>
              <label class="block font-medium mb-1">
                {{ $t('interfaces.sourceTableLabel') }}
              </label>
              <a-select v-model:value="localTableId" style="width: 100%" allow-clear>
                <a-select-option v-for="tbl in tables" :key="tbl.id" :value="tbl.id">
                  {{ tbl.title }}
                </a-select-option>
              </a-select>
            </div>
          </div>
        </div>
      </div>

      <!-- Footer -->
      <div
        class="flex items-center justify-between pt-3 border-t"
        :style="{ borderColor: 'var(--nc-border-subtle)' }"
      >
        <a-button v-if="showBack" @click="$emit('back')">
          {{ $t('interfaces.back') }}
        </a-button>
        <span v-else />

        <div class="flex items-center gap-2">
          <a-button @click="$emit('update:open', false)">
            {{ $t('common.cancel') }}
          </a-button>
          <a-button type="primary" :loading="submitting" @click="handleConfirm">
            {{ $t('common.create') }}
          </a-button>
        </div>
      </div>
    </div>
  </a-modal>
</template>

<script setup lang="ts">
import {
  Calendar,
  Columns3,
  FileText,
  GanttChart,
  LayoutDashboard,
  LayoutGrid,
  List,
  PanelLeft,
  Sparkles,
  Table2,
} from 'lucide-vue-next';
import type { ClassicAppPageLayout } from '@nc/shared';

const { t } = useI18n();

const props = withDefaults(
  defineProps<{
    open: boolean;
    tables: Array<{ id: string; title: string }>;
    defaultTableId?: string;
    defaultLayout?: ClassicAppPageLayout;
    defaultPageTitle?: string;
    accentColor?: string;
    showBack?: boolean;
    submitting?: boolean;
  }>(),
  {
    defaultTableId: undefined,
    defaultLayout: 'record_review',
    defaultPageTitle: '',
    accentColor: '#166EE1',
    showBack: false,
    submitting: false,
  },
);

const emit = defineEmits<{
  'update:open': [val: boolean];
  back: [];
  confirm: [payload: { layout: ClassicAppPageLayout; pageTitle: string; tableId?: string }];
}>();

const layoutItems: Array<{ key: ClassicAppPageLayout; icon: any }> = [
  { key: 'record_review', icon: PanelLeft },
  { key: 'grid', icon: Table2 },
  { key: 'list', icon: List },
  { key: 'kanban', icon: Columns3 },
  { key: 'gallery', icon: LayoutGrid },
  { key: 'calendar', icon: Calendar },
  { key: 'timeline', icon: GanttChart },
  { key: 'form', icon: FileText },
  { key: 'dashboard', icon: LayoutDashboard },
  { key: 'overview', icon: Sparkles },
];

const selectedLayout = ref<ClassicAppPageLayout>(props.defaultLayout);
const localPageTitle = ref(props.defaultPageTitle);
const localTableId = ref<string | undefined>(props.defaultTableId);

watch(
  () => props.open,
  (isOpen) => {
    if (!isOpen) return;
    selectedLayout.value = props.defaultLayout || 'record_review';
    localPageTitle.value = props.defaultPageTitle || t(`interfaces.layouts.${selectedLayout.value}`);
    localTableId.value = props.defaultTableId || props.tables[0]?.id;
  },
);

function handleConfirm() {
  emit('confirm', {
    layout: selectedLayout.value,
    pageTitle: localPageTitle.value.trim() || t(`interfaces.layouts.${selectedLayout.value}`),
    tableId: localTableId.value,
  });
}
</script>
