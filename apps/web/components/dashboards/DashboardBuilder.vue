<template>
  <div class="nc-dashboard-builder flex-1 min-h-0 flex flex-col overflow-hidden">
    <!-- Top Dashboard Action Bar (44px, hidden when embedded inside Interface) -->
    <div
      v-if="!embedded"
      class="h-[44px] px-4 border-b flex items-center justify-between gap-2 shrink-0 text-xs"
      :style="{
        backgroundColor: editMode ? 'rgba(22,110,225,0.06)' : 'var(--nc-bg-elevated)',
        borderColor: 'var(--nc-grid-line)',
      }"
    >
      <div class="flex items-center gap-2 min-w-0">
        <a-input
          v-if="editMode"
          v-model:value="localTitle"
          size="small"
          style="width: 220px"
          class="font-semibold"
          @blur="saveDashboardMeta"
        />
        <span v-else class="font-semibold text-sm truncate">{{ localTitle }}</span>
        <a-tag v-if="editMode" color="blue" class="!m-0">{{ $t('phase6.dashboards.editingBanner') }}</a-tag>
        <a-tag v-if="dashboard?.is_public" color="green" class="!m-0">Public</a-tag>
      </div>

      <div class="flex items-center gap-2 shrink-0">
        <a-button size="small" @click="refreshAllWidgets">{{ $t('common.refresh') }}</a-button>
        <a-button size="small" @click="shareOpen = true">{{ $t('shell.topbar.share') }}</a-button>
        <a-button v-if="!editMode" size="small" type="primary" @click="editMode = true">
          {{ $t('phase6.dashboards.editDashboard') }}
        </a-button>
        <a-button v-else size="small" type="primary" @click="finishEditing">
          {{ $t('phase6.dashboards.finish') }}
        </a-button>
      </div>
    </div>

    <!-- Edit-Mode 9-Widget Palette Bar (32px) -->
    <div
      v-if="editMode && !readOnly"
      class="px-3 py-1.5 border-b flex items-center gap-1.5 overflow-x-auto shrink-0 text-xs"
      :style="{ backgroundColor: 'var(--nc-bg-elevated)', borderColor: 'var(--nc-border-subtle)' }"
    >
      <span class="text-[11px] font-semibold opacity-65 shrink-0 mr-1">
        + {{ $t('phase6.dashboards.addWidget') }}:
      </span>
      <a-button
        v-for="w in DASHBOARD_WIDGET_TYPES"
        :key="w.type"
        size="small"
        @click="addWidget(w.type)"
      >
        {{ widgetTypeLabel(w) }}
      </a-button>
    </div>

    <!-- Main Grid Canvas + 351px Widget Config Inspector -->
    <div class="flex-1 min-h-0 flex overflow-hidden">
      <div class="flex-1 overflow-y-auto p-4" :style="{ backgroundColor: 'var(--nc-bg-subtler)' }">
        <div v-if="layoutItems.length === 0" class="py-20 text-center text-xs opacity-60 space-y-2">
          <div>{{ $t('phase6.dashboards.emptyCanvas') }}</div>
          <a-button v-if="!editMode" size="small" type="primary" @click="editMode = true">
            {{ $t('phase6.dashboards.editDashboard') }}
          </a-button>
        </div>

        <ClientOnly>
          <GridLayout
            v-if="layoutItems.length > 0"
            v-model:layout="layoutItems"
            :col-num="12"
            :row-height="54"
            :is-draggable="editMode"
            :is-resizable="editMode"
            :vertical-compact="true"
            :use-css-transforms="true"
            :margin="[12, 12]"
            @layout-updated="onLayoutUpdated"
          >
            <GridItem
              v-for="item in layoutItems"
              :key="item.i"
              :x="item.x"
              :y="item.y"
              :w="item.w"
              :h="item.h"
              :i="item.i"
              class="widget-container"
            >
              <div
                v-if="widgetMap[item.i]"
                class="h-full w-full rounded-[6px] border flex flex-col overflow-hidden transition-all"
                :style="{ ...cardStyle(widgetMap[item.i]), boxShadow: 'var(--elevation-low)' }"
                @click="editMode && selectWidget(item.i)"
              >
                <!-- Widget Card Header -->
                <div
                  class="px-3 py-2 border-b flex items-center justify-between gap-2 shrink-0 text-xs"
                  :style="{ borderColor: 'var(--nc-border-subtle)' }"
                >
                  <div class="min-w-0">
                    <div class="font-semibold truncate">{{ widgetMap[item.i].title }}</div>
                    <div v-if="widgetMap[item.i].description" class="text-[10.5px] opacity-60 truncate">
                      {{ widgetMap[item.i].description }}
                    </div>
                  </div>
                  <div v-if="editMode" class="flex items-center gap-1 shrink-0" @click.stop>
                    <a-button size="small" type="text" @click="duplicateWidget(item.i)">⧉</a-button>
                    <a-button size="small" type="text" danger @click="deleteWidget(item.i)">×</a-button>
                  </div>
                </div>

                <!-- Widget Body -->
                <div class="flex-1 min-h-0 p-3 flex flex-col justify-center overflow-hidden">
                  <!-- Text Widget -->
                  <div
                    v-if="widgetMap[item.i].type === 'text'"
                    class="text-xs whitespace-pre-wrap leading-relaxed overflow-y-auto h-full"
                  >
                    {{ widgetMap[item.i].data_config_json?.text || 'Edit text widget in inspector...' }}
                  </div>

                  <!-- Number / KPI Widget -->
                  <div
                    v-else-if="widgetMap[item.i].type === 'number'"
                    class="flex flex-col items-center justify-center h-full text-center"
                  >
                    <div
                      class="text-4xl font-bold tracking-tight"
                      :style="{
                        color:
                          widgetMap[item.i].appearance_json?.colorMode === 'text'
                            ? widgetMap[item.i].appearance_json?.color || 'var(--at-blue)'
                            : 'inherit',
                      }"
                    >
                      {{ formatKpi(widgetMap[item.i], widgetData[item.i]?.kpiValue) }}
                    </div>
                    <div class="text-[11px] opacity-65 mt-1">
                      {{ widgetData[item.i]?.totalRecords ?? 0 }} records
                    </div>
                  </div>

                  <!-- iFrame Widget -->
                  <iframe
                    v-else-if="widgetMap[item.i].type === 'iframe'"
                    :src="widgetMap[item.i].data_config_json?.url || 'about:blank'"
                    class="w-full h-full border-0 rounded-lg"
                  />

                  <!-- Native Pivot Table Widget (Airtable Pro Parity: Row x Column + Row/Col/Grand Totals) -->
                  <div
                    v-else-if="widgetMap[item.i].type === 'pivot'"
                    class="w-full h-full overflow-auto text-[12px]"
                    data-testid="dashboard-pivot-table"
                  >
                    <table
                      v-if="(widgetData[item.i] as any)?.pivot?.rowLabels?.length"
                      class="w-full border-collapse text-left"
                    >
                      <thead>
                        <tr class="border-b" :style="{ borderColor: 'var(--nc-border-subtle)', backgroundColor: 'var(--nc-bg-subtler)' }">
                          <th class="py-1.5 px-2.5 font-semibold text-[11px] opacity-75">
                            {{ (widgetData[item.i] as any).pivot.rowField || 'Row' }}
                            <template v-if="(widgetData[item.i] as any).pivot.colField">
                              / {{ (widgetData[item.i] as any).pivot.colField }}
                            </template>
                          </th>
                          <th
                            v-for="ck in (widgetData[item.i] as any).pivot.colLabels"
                            :key="ck"
                            class="py-1.5 px-2.5 font-semibold text-right text-[11px]"
                          >
                            {{ ck }}
                          </th>
                          <th class="py-1.5 px-2.5 font-bold text-right text-[11px]" :style="{ backgroundColor: 'var(--nc-bg-muted)' }">
                            {{ $t('pivotPro.total') }}
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr
                          v-for="rk in (widgetData[item.i] as any).pivot.rowLabels"
                          :key="rk"
                          class="border-b hover:bg-black/[0.02]"
                          :style="{ borderColor: 'var(--nc-border-subtle)' }"
                        >
                          <td class="py-1.5 px-2.5 font-medium">{{ rk }}</td>
                          <td
                            v-for="ck in (widgetData[item.i] as any).pivot.colLabels"
                            :key="`${rk}-${ck}`"
                            class="py-1.5 px-2.5 text-right tabular-nums"
                          >
                            {{ formatPivotNum((widgetData[item.i] as any).pivot.matrix[rk]?.[ck] ?? 0) }}
                          </td>
                          <td
                            class="py-1.5 px-2.5 text-right font-semibold tabular-nums"
                            :style="{ backgroundColor: 'var(--nc-bg-muted)' }"
                          >
                            {{ formatPivotNum((widgetData[item.i] as any).pivot.rowTotals[rk] ?? 0) }}
                          </td>
                        </tr>
                      </tbody>
                      <tfoot>
                        <tr
                          class="border-t-2 font-bold"
                          :style="{ borderColor: 'var(--nc-border-default)', backgroundColor: 'var(--nc-bg-muted)' }"
                        >
                          <td class="py-1.5 px-2.5">{{ $t('pivotPro.total') }}</td>
                          <td
                            v-for="ck in (widgetData[item.i] as any).pivot.colLabels"
                            :key="`tot-${ck}`"
                            class="py-1.5 px-2.5 text-right tabular-nums"
                          >
                            {{ formatPivotNum((widgetData[item.i] as any).pivot.colTotals[ck] ?? 0) }}
                          </td>
                          <td class="py-1.5 px-2.5 text-right tabular-nums text-[#166ee1]" data-testid="pivot-grand-total">
                            {{ formatPivotNum((widgetData[item.i] as any).pivot.grandTotal ?? 0) }}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                    <div v-else class="h-full flex items-center justify-center opacity-60 text-xs">
                      {{ $t('pivotPro.emptyHint') }}
                    </div>
                  </div>

                  <!-- Apache ECharts (Bar, Line w/ Secondary Y-Axis, Pie, Donut, Scatter, Funnel) -->
                  <VChart
                    v-else
                    class="w-full h-full"
                    :option="buildChartOption(widgetMap[item.i], widgetData[item.i])"
                    autoresize
                  />
                </div>
              </div>
            </GridItem>
          </GridLayout>
        </ClientOnly>
      </div>

      <!-- Right 351px Widget Config Inspector (Data / Appearance) -->
      <aside
        v-if="editMode && selectedWidget"
        class="w-[351px] shrink-0 border-l flex flex-col overflow-hidden text-xs"
        :style="{ backgroundColor: 'var(--nc-bg-elevated)', borderColor: 'var(--nc-grid-line)' }"
      >
        <header
          class="h-[44px] px-4 border-b flex items-center justify-between shrink-0"
          :style="{ borderColor: 'var(--nc-border-subtle)' }"
        >
          <span class="font-semibold">{{ $t('phase6.dashboards.widgetSettings') }}</span>
          <a-button size="small" type="text" @click="selectedWidgetId = null">×</a-button>
        </header>

        <div class="px-4 pt-3 shrink-0">
          <a-segmented
            v-model:value="inspectorTab"
            block
            size="small"
            :options="[
              { label: $t('phase6.dashboards.dataTab'), value: 'data' },
              { label: $t('phase6.dashboards.appearanceTab'), value: 'appearance' },
            ]"
          />
        </div>

        <div class="flex-1 overflow-y-auto p-4 space-y-3">
          <template v-if="inspectorTab === 'data'">
            <div>
              <label class="block opacity-70 mb-1">{{ $t('pivotPro.widgetTypeLabel') }}</label>
              <a-select v-model:value="selectedWidget.type" size="small" style="width: 100%" @change="saveSelectedWidget">
                <a-select-option v-for="t in DASHBOARD_WIDGET_TYPES" :key="t.type" :value="t.type">
                  {{ widgetTypeLabel(t) }}
                </a-select-option>
              </a-select>
            </div>

            <div>
              <label class="block opacity-70 mb-1">{{ $t('pivotPro.widgetTitleLabel') }}</label>
              <a-input v-model:value="selectedWidget.title" size="small" @blur="saveSelectedWidget" />
            </div>

            <div>
              <label class="block opacity-70 mb-1">{{ $t('pivotPro.widgetDescLabel') }}</label>
              <a-input v-model:value="selectedWidget.description" size="small" @blur="saveSelectedWidget" />
            </div>

            <!-- Text Widget Config -->
            <div v-if="selectedWidget.type === 'text'">
              <label class="block opacity-70 mb-1">Text Content</label>
              <a-textarea
                v-model:value="selectedWidget.data_config_json.text"
                :rows="5"
                @blur="saveSelectedWidget"
              />
            </div>

            <!-- iFrame Widget Config -->
            <div v-else-if="selectedWidget.type === 'iframe'">
              <label class="block opacity-70 mb-1">Embed URL</label>
              <a-input
                v-model:value="selectedWidget.data_config_json.url"
                size="small"
                placeholder="https://..."
                @blur="saveSelectedWidget"
              />
            </div>

            <!-- Data-Bound Widgets (KPI & All 6 Charts) -->
            <template v-else>
              <div>
                <label class="block opacity-70 mb-1">{{ $t('pivotPro.widgetTableLabel') }}</label>
                <a-select
                  v-model:value="selectedWidget.data_config_json.tableId"
                  size="small"
                  style="width: 100%"
                  @change="saveSelectedWidget"
                >
                  <a-select-option v-for="t in baseStore.tables" :key="t.id" :value="t.id">
                    {{ t.title }}
                  </a-select-option>
                </a-select>
              </div>

              <!-- KPI Specific -->
              <template v-if="selectedWidget.type === 'number'">
                <div>
                  <label class="block opacity-70 mb-1">Display</label>
                  <a-select
                    v-model:value="selectedWidget.data_config_json.displayMode"
                    size="small"
                    style="width: 100%"
                    @change="saveSelectedWidget"
                  >
                    <a-select-option value="count">Record Count</a-select-option>
                    <a-select-option value="summary">Field Summary</a-select-option>
                  </a-select>
                </div>
                <template v-if="selectedWidget.data_config_json.displayMode === 'summary'">
                  <div>
                    <label class="block opacity-70 mb-1">Summary Field</label>
                    <a-select
                      v-model:value="selectedWidget.data_config_json.summaryField"
                      size="small"
                      style="width: 100%"
                      @change="saveSelectedWidget"
                    >
                      <a-select-option v-for="f in selectedTableFields" :key="f.id" :value="f.title">
                        {{ f.title }}
                      </a-select-option>
                    </a-select>
                  </div>
                  <div>
                    <label class="block opacity-70 mb-1">Aggregate</label>
                    <a-select
                      v-model:value="selectedWidget.data_config_json.aggregation"
                      size="small"
                      style="width: 100%"
                      @change="saveSelectedWidget"
                    >
                      <a-select-option value="sum">Sum</a-select-option>
                      <a-select-option value="avg">Average</a-select-option>
                      <a-select-option value="min">Min</a-select-option>
                      <a-select-option value="max">Max</a-select-option>
                      <a-select-option value="count">Count</a-select-option>
                    </a-select>
                  </div>
                </template>
              </template>

              <!-- Pivot Table Config (Row Grouping, Column Grouping, Metric, Summary Field) -->
              <template v-else-if="selectedWidget.type === 'pivot'">
                <div>
                  <label class="block opacity-70 mb-1">{{ $t('pivotPro.rowGrouping') }}</label>
                  <a-select
                    v-model:value="selectedWidget.data_config_json.rowField"
                    size="small"
                    style="width: 100%"
                    @change="saveSelectedWidget"
                  >
                    <a-select-option v-for="f in selectedTableFields" :key="f.id" :value="f.title">
                      {{ f.title }}
                    </a-select-option>
                  </a-select>
                </div>
                <div>
                  <label class="block opacity-70 mb-1">{{ $t('pivotPro.colGrouping') }}</label>
                  <a-select
                    v-model:value="selectedWidget.data_config_json.colField"
                    size="small"
                    style="width: 100%"
                    allow-clear
                    @change="saveSelectedWidget"
                  >
                    <a-select-option v-for="f in selectedTableFields" :key="f.id" :value="f.title">
                      {{ f.title }}
                    </a-select-option>
                  </a-select>
                </div>
                <div>
                  <label class="block opacity-70 mb-1">{{ $t('pivotPro.summaryMetric') }}</label>
                  <a-select
                    v-model:value="selectedWidget.data_config_json.aggregation"
                    size="small"
                    style="width: 100%"
                    @change="saveSelectedWidget"
                  >
                    <a-select-option value="count">{{ $t('timelinePro.fnCount') }}</a-select-option>
                    <a-select-option value="sum">{{ $t('timelinePro.fnSum') }}</a-select-option>
                    <a-select-option value="avg">{{ $t('timelinePro.fnAvg') }}</a-select-option>
                    <a-select-option value="min">Min</a-select-option>
                    <a-select-option value="max">Max</a-select-option>
                  </a-select>
                </div>
                <div v-if="selectedWidget.data_config_json.aggregation && selectedWidget.data_config_json.aggregation !== 'count'">
                  <label class="block opacity-70 mb-1">{{ $t('pivotPro.summaryField') }}</label>
                  <a-select
                    v-model:value="selectedWidget.data_config_json.summaryField"
                    size="small"
                    style="width: 100%"
                    @change="saveSelectedWidget"
                  >
                    <a-select-option v-for="f in selectedTableFields" :key="f.id" :value="f.title">
                      {{ f.title }}
                    </a-select-option>
                  </a-select>
                </div>
              </template>

              <!-- Chart X & Y Axes -->
              <template v-else>
                <div>
                  <label class="block opacity-70 mb-1">X-Axis / Category Field</label>
                  <a-select
                    v-model:value="selectedWidget.data_config_json.xField"
                    size="small"
                    style="width: 100%"
                    @change="saveSelectedWidget"
                  >
                    <a-select-option v-for="f in selectedTableFields" :key="f.id" :value="f.title">
                      {{ f.title }}
                    </a-select-option>
                  </a-select>
                </div>

                <div>
                  <label class="block opacity-70 mb-1">Y-Axis Value Field (optional for Count)</label>
                  <a-select
                    v-model:value="selectedWidget.data_config_json.yField"
                    size="small"
                    style="width: 100%"
                    allow-clear
                    @change="saveSelectedWidget"
                  >
                    <a-select-option v-for="f in selectedTableFields" :key="f.id" :value="f.title">
                      {{ f.title }}
                    </a-select-option>
                  </a-select>
                </div>

                <div class="grid grid-cols-2 gap-2">
                  <div>
                    <label class="block opacity-70 mb-1">Aggregate</label>
                    <a-select
                      v-model:value="selectedWidget.data_config_json.aggregation"
                      size="small"
                      style="width: 100%"
                      @change="saveSelectedWidget"
                    >
                      <a-select-option value="count">Count</a-select-option>
                      <a-select-option value="sum">Sum</a-select-option>
                      <a-select-option value="avg">Average</a-select-option>
                      <a-select-option value="min">Min</a-select-option>
                      <a-select-option value="max">Max</a-select-option>
                    </a-select>
                  </div>
                  <div>
                    <label class="block opacity-70 mb-1">Sort Order</label>
                    <a-select
                      v-model:value="selectedWidget.data_config_json.sortOrder"
                      size="small"
                      style="width: 100%"
                      @change="saveSelectedWidget"
                    >
                      <a-select-option value="desc">Descending</a-select-option>
                      <a-select-option value="asc">Ascending</a-select-option>
                    </a-select>
                  </div>
                </div>

                <div class="flex items-center justify-between">
                  <span>Include empty records</span>
                  <a-switch
                    v-model:checked="selectedWidget.data_config_json.includeEmpty"
                    size="small"
                    @change="saveSelectedWidget"
                  />
                </div>
              </template>
            </template>
          </template>

          <!-- Appearance Tab -->
          <template v-else>
            <div>
              <label class="block opacity-70 mb-1">Colour Mode</label>
              <a-segmented
                v-model:value="selectedWidget.appearance_json.colorMode"
                size="small"
                block
                :options="[
                  { label: 'Default', value: 'default' },
                  { label: 'Filled', value: 'filled' },
                  { label: 'Text', value: 'text' },
                ]"
                @change="saveSelectedWidget"
              />
            </div>

            <div>
              <label class="block opacity-70 mb-1">Accent Colour</label>
              <div class="flex flex-wrap gap-1.5">
                <button
                  v-for="sw in colorSwatches"
                  :key="sw"
                  type="button"
                  class="w-6 h-6 rounded-full border-2 cursor-pointer"
                  :style="{
                    backgroundColor: sw,
                    borderColor: selectedWidget.appearance_json.color === sw ? '#111' : 'transparent',
                  }"
                  @click="
                    selectedWidget.appearance_json.color = sw;
                    saveSelectedWidget();
                  "
                />
              </div>
            </div>

            <div class="grid grid-cols-2 gap-2">
              <div>
                <label class="block opacity-70 mb-1">Prefix</label>
                <a-input
                  v-model:value="selectedWidget.appearance_json.prefix"
                  size="small"
                  placeholder="$"
                  @blur="saveSelectedWidget"
                />
              </div>
              <div>
                <label class="block opacity-70 mb-1">Suffix</label>
                <a-input
                  v-model:value="selectedWidget.appearance_json.suffix"
                  size="small"
                  placeholder="%"
                  @blur="saveSelectedWidget"
                />
              </div>
            </div>

            <div class="flex items-center justify-between">
              <span>Compact numbers (1.2K)</span>
              <a-switch
                v-model:checked="selectedWidget.appearance_json.compact"
                size="small"
                @change="saveSelectedWidget"
              />
            </div>
            <div class="flex items-center justify-between">
              <span>Show values on chart</span>
              <a-switch
                v-model:checked="selectedWidget.appearance_json.showValue"
                size="small"
                @change="saveSelectedWidget"
              />
            </div>
            <div class="flex items-center justify-between">
              <span>Show legend</span>
              <a-switch
                v-model:checked="selectedWidget.appearance_json.showLegend"
                size="small"
                @change="saveSelectedWidget"
              />
            </div>
          </template>
        </div>
      </aside>
    </div>

    <!-- Public Share Modal -->
    <a-modal v-model:open="shareOpen" :title="$t('shell.topbar.share')" :footer="null">
      <div class="space-y-3 text-xs pt-2">
        <div class="flex items-center justify-between">
          <span class="font-medium">{{ $t('phase6.dashboards.enablePublicShare') }}</span>
          <a-switch :checked="Boolean(dashboard?.is_public)" @change="togglePublicShare" />
        </div>
        <div v-if="dashboard?.is_public && dashboard?.share_slug" class="space-y-1">
          <label class="block opacity-70">Public Dashboard URL</label>
          <a-input :value="publicDashboardUrl" readonly />
        </div>
      </div>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import {
  DASHBOARD_WIDGET_TYPES,
  type DashboardDto,
  type DashboardWidgetDto,
  type DashboardWidgetQueryResult,
  type DashboardWidgetType,
} from '@nc/shared';
import { message } from 'ant-design-vue';
import { BarChart, FunnelChart, LineChart, PieChart, ScatterChart } from 'echarts/charts';
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components';
import { use } from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { GridItem, GridLayout } from 'grid-layout-plus';
import VChart from 'vue-echarts';

use([
  CanvasRenderer,
  BarChart,
  LineChart,
  PieChart,
  ScatterChart,
  FunnelChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
]);

const props = withDefaults(
  defineProps<{
    dashboardId: string;
    embedded?: boolean;
    readOnly?: boolean;
  }>(),
  {
    embedded: false,
    readOnly: false,
  },
);

const api = useApi();
const baseStore = useBaseStore();
const { t } = useI18n();

function widgetTypeLabel(item: { type: DashboardWidgetType; label: string }) {
  return item.type === 'pivot' ? t('pivotPro.widgetLabel') : item.label;
}

const dashboard = ref<DashboardDto | null>(null);
const localTitle = ref('');
const editMode = ref(!props.readOnly);

watch(
  () => props.readOnly,
  (ro) => {
    if (ro) editMode.value = false;
  },
);
const widgets = ref<DashboardWidgetDto[]>([]);
const layoutItems = ref<Array<{ x: number; y: number; w: number; h: number; i: string }>>([]);
const widgetData = ref<Record<string, DashboardWidgetQueryResult>>({});
const selectedWidgetId = ref<string | null>(null);
const inspectorTab = ref<'data' | 'appearance'>('data');
const shareOpen = ref(false);

const colorSwatches = [
  '#166EE1',
  '#7C3AED',
  '#10B981',
  '#F59E0B',
  '#EF4444',
  '#EC4899',
  '#06B6D4',
  '#0EA5E9',
  '#475569',
];

const widgetMap = computed<Record<string, DashboardWidgetDto>>(() => {
  const m: Record<string, DashboardWidgetDto> = {};
  for (const w of widgets.value) m[w.id] = w;
  return m;
});

const selectedWidget = computed(() =>
  selectedWidgetId.value ? widgetMap.value[selectedWidgetId.value] || null : null,
);

const selectedTableFields = computed(() => {
  const tid = selectedWidget.value?.data_config_json?.tableId;
  return baseStore.tables.find((t) => t.id === tid)?.fields || [];
});

const publicDashboardUrl = computed(() =>
  import.meta.client && dashboard.value?.share_slug
    ? `${window.location.origin}/shared/dashboard/${dashboard.value.share_slug}`
    : '',
);

function cardStyle(w: DashboardWidgetDto) {
  const app = w.appearance_json || {};
  const isSelected = editMode.value && selectedWidgetId.value === w.id;
  if (app.colorMode === 'filled' && app.color) {
    return {
      backgroundColor: app.color,
      color: '#ffffff',
      borderColor: isSelected ? '#111827' : app.color,
    };
  }
  return {
    backgroundColor: 'var(--nc-bg-elevated)',
    color: 'var(--nc-text-primary)',
    borderColor: isSelected ? '#166EE1' : 'var(--nc-border-subtle)',
  };
}

function formatPivotNum(v: number) {
  if (!Number.isFinite(v)) return '0';
  return Number.isInteger(v) ? v.toLocaleString() : Number(v.toFixed(2)).toLocaleString();
}

function formatKpi(w: DashboardWidgetDto, raw: number | null | undefined): string {
  const val = Number(raw ?? 0);
  const app = w.appearance_json || {};
  const formatted = app.compact
    ? new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(val)
    : val.toLocaleString();
  return `${app.prefix || ''}${formatted}${app.suffix || ''}`;
}

function buildChartOption(w: DashboardWidgetDto, data?: DashboardWidgetQueryResult) {
  const accent = w.appearance_json?.color || '#166EE1';
  const showLegend = w.appearance_json?.showLegend !== false;
  const showValue = Boolean(w.appearance_json?.showValue);

  if (w.type === 'pie' || w.type === 'donut') {
    return {
      color: ['#166EE1', '#048A0E', '#D54401', '#7C37EF', '#DC043B', '#0F68A2', '#17726E', '#DD04A8', '#FFBA05', '#616670'],
      tooltip: { trigger: 'item' },
      legend: showLegend
        ? { bottom: 2, type: 'scroll', itemWidth: 10, itemHeight: 10, textStyle: { fontSize: 10 } }
        : undefined,
      series: [
        {
          type: 'pie',
          center: ['50%', showLegend ? '43%' : '50%'],
          radius: w.type === 'donut' ? ['36%', '62%'] : '60%',
          data: data?.pieData || [],
          label: { show: showValue, fontSize: 10 },
        },
      ],
    };
  }

  if (w.type === 'funnel') {
    return {
      color: ['#166EE1', '#0F68A2', '#17726E', '#048A0E', '#D54401', '#7C37EF', '#DC043B'],
      tooltip: { trigger: 'item' },
      legend: showLegend
        ? { bottom: 2, type: 'scroll', itemWidth: 10, itemHeight: 10, textStyle: { fontSize: 10 } }
        : undefined,
      series: [
        {
          type: 'funnel',
          top: 8,
          bottom: showLegend ? 38 : 12,
          left: '8%',
          width: '62%',
          label: { show: true, position: 'right', fontSize: 10, color: '#64748b' },
          data: data?.pieData || [],
        },
      ],
    };
  }

  if (w.type === 'scatter') {
    return {
      tooltip: { trigger: 'item' },
      grid: { top: 18, right: 18, bottom: 28, left: 42 },
      xAxis: { type: 'value' },
      yAxis: { type: 'value' },
      series: (data?.series || []).map((s) => ({
        name: s.name,
        type: 'scatter',
        itemStyle: { color: accent },
        data: s.data,
      })),
    };
  }

  const hasSecondaryY = (data?.series || []).some((s) => s.yAxisIndex === 1);
  const cats = data?.categories || [];
  const rotateLabels = cats.length > 5 ? 24 : 0;
  return {
    tooltip: { trigger: 'axis' },
    legend: showLegend
      ? { bottom: 2, type: 'scroll', itemWidth: 10, itemHeight: 10, textStyle: { fontSize: 10 } }
      : undefined,
    grid: {
      top: 18,
      right: hasSecondaryY ? 46 : 16,
      bottom: showLegend ? (rotateLabels ? 58 : 44) : rotateLabels ? 40 : 24,
      left: 48,
      containLabel: false,
    },
    xAxis: {
      type: 'category',
      data: cats,
      axisLabel: { fontSize: 10, rotate: rotateLabels, interval: 0 },
    },
    yAxis: hasSecondaryY
      ? [
          { type: 'value', axisLabel: { fontSize: 10 } },
          { type: 'value', axisLabel: { fontSize: 10 } },
        ]
      : { type: 'value', axisLabel: { fontSize: 10 } },
    series: (data?.series || []).map((s, idx) => {
      const palette = [accent || '#166EE1', '#048A0E', '#D54401', '#7C37EF', '#DC043B', '#0F68A2', '#17726E', '#DD04A8'];
      return {
        name: s.name,
        type: w.type === 'line' ? 'line' : 'bar',
        smooth: w.type === 'line',
        yAxisIndex: s.yAxisIndex || 0,
        itemStyle: { color: palette[idx % palette.length] },
        label: { show: showValue, position: 'top', fontSize: 10 },
        data: s.data,
      };
    }),
  };
}

async function loadDashboard() {
  if (!props.dashboardId) return;
  const d = await api.get<DashboardDto>(`/api/v1/dashboards/${props.dashboardId}`);
  dashboard.value = d;
  localTitle.value = d.title;
  widgets.value = d.widgets || [];
  editMode.value = widgets.value.length === 0;
  layoutItems.value = widgets.value.map((w) => ({
    i: w.id,
    x: w.grid_pos_json?.x ?? 0,
    y: w.grid_pos_json?.y ?? 0,
    w: w.grid_pos_json?.w ?? 4,
    h: w.grid_pos_json?.h ?? 4,
  }));
  await refreshAllWidgets();
}

async function refreshWidget(widgetId: string) {
  try {
    widgetData.value[widgetId] = await api.post<DashboardWidgetQueryResult>(
      `/api/v1/dashboard-widgets/${widgetId}/query`,
      {},
    );
  } catch {
    // ignore unconfigured widget
  }
}

async function refreshAllWidgets() {
  await Promise.all(widgets.value.map((w) => refreshWidget(w.id)));
}

async function addWidget(type: DashboardWidgetType) {
  if (!dashboard.value) return;
  const defaultTableId = baseStore.activeTable?.id || baseStore.tables[0]?.id;
  const created = await api.post<DashboardWidgetDto>(
    `/api/v1/dashboards/${dashboard.value.id}/widgets`,
    {
      type,
      data_config_json:
        type === 'text'
          ? { text: 'Executive notes & key takeaways...' }
          : type === 'iframe'
            ? { url: '' }
            : { tableId: defaultTableId, displayMode: 'count', aggregation: 'count', includeEmpty: true },
    },
  );
  widgets.value.push(created);
  layoutItems.value.push({
    i: created.id,
    x: created.grid_pos_json.x,
    y: created.grid_pos_json.y,
    w: created.grid_pos_json.w,
    h: created.grid_pos_json.h,
  });
  selectedWidgetId.value = created.id;
  await refreshWidget(created.id);
}

function selectWidget(id: string) {
  selectedWidgetId.value = id;
}

async function saveSelectedWidget() {
  const w = selectedWidget.value;
  if (!w) return;
  await api.patch(`/api/v1/dashboard-widgets/${w.id}`, {
    type: w.type,
    title: w.title,
    description: w.description,
    data_config_json: w.data_config_json,
    appearance_json: w.appearance_json,
  });
  await refreshWidget(w.id);
}

async function duplicateWidget(id: string) {
  const copy = await api.post<DashboardWidgetDto>(`/api/v1/dashboard-widgets/${id}/duplicate`, {});
  widgets.value.push(copy);
  layoutItems.value.push({
    i: copy.id,
    x: copy.grid_pos_json.x,
    y: copy.grid_pos_json.y,
    w: copy.grid_pos_json.w,
    h: copy.grid_pos_json.h,
  });
  await refreshWidget(copy.id);
}

async function deleteWidget(id: string) {
  await api.del(`/api/v1/dashboard-widgets/${id}`);
  widgets.value = widgets.value.filter((w) => w.id !== id);
  layoutItems.value = layoutItems.value.filter((l) => l.i !== id);
  if (selectedWidgetId.value === id) selectedWidgetId.value = null;
}

async function onLayoutUpdated(newLayout: Array<{ x: number; y: number; w: number; h: number; i: string }>) {
  if (!dashboard.value || !editMode.value) return;
  await api
    .patch(`/api/v1/dashboards/${dashboard.value.id}/layout`, {
      items: newLayout.map((l) => ({ id: l.i, x: l.x, y: l.y, w: l.w, h: l.h })),
    })
    .catch(() => undefined);
}

async function saveDashboardMeta() {
  if (!dashboard.value) return;
  dashboard.value = await api.patch<DashboardDto>(`/api/v1/dashboards/${dashboard.value.id}`, {
    title: localTitle.value,
  });
}

async function finishEditing() {
  await saveDashboardMeta();
  editMode.value = false;
  selectedWidgetId.value = null;
  message.success('Dashboard saved');
}

async function togglePublicShare(checked: any) {
  if (!dashboard.value) return;
  dashboard.value = await api.patch<DashboardDto>(`/api/v1/dashboards/${dashboard.value.id}`, {
    is_public: Boolean(checked),
  });
}

watch(
  () => props.dashboardId,
  () => loadDashboard(),
  { immediate: true },
);
</script>
