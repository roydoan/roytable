<template>
  <div class="min-h-screen p-6" :style="{ backgroundColor: 'var(--nc-bg-subtler)', color: 'var(--nc-text-primary)' }">
    <div v-if="dashboard" class="max-w-6xl mx-auto space-y-4">
      <div class="flex items-center justify-between">
        <h1 class="text-xl font-bold m-0">{{ dashboard.title }}</h1>
        <a-tag color="green">Public Live Dashboard</a-tag>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        <div
          v-for="w in dashboard.widgets || []"
          :key="w.id"
          class="rounded-[6px] border p-4 min-h-[220px] flex flex-col"
          :style="{
            backgroundColor: 'var(--nc-bg-elevated)',
            borderColor: 'var(--nc-border-subtle)',
            boxShadow: 'var(--elevation-low)',
          }"
        >
          <div class="font-semibold text-sm mb-2">{{ w.title }}</div>
          <div v-if="w.type === 'number'" class="flex-1 flex items-center justify-center text-4xl font-bold text-[#166EE1]">
            {{ widgetData[w.id]?.kpiValue ?? 0 }}
          </div>
          <div v-else-if="w.type === 'text'" class="text-xs whitespace-pre-wrap">
            {{ w.data_config_json?.text || '' }}
          </div>
          <div v-else class="flex-1 text-xs space-y-1">
            <div v-for="pt in widgetData[w.id]?.pieData || []" :key="pt.name" class="flex justify-between">
              <span>{{ pt.name }}</span>
              <span class="font-mono font-semibold">{{ pt.value }}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
    <div v-else class="text-center py-20 opacity-65 text-sm">
      {{ errorMsg || $t('common.loading') }}
    </div>
  </div>
</template>

<script setup lang="ts">
import type { DashboardDto, DashboardWidgetQueryResult } from '@nc/shared';

const route = useRoute();
const api = useApi();
const dashboard = ref<DashboardDto | null>(null);
const widgetData = ref<Record<string, DashboardWidgetQueryResult>>({});
const errorMsg = ref('');

onMounted(async () => {
  try {
    const slug = route.params.slug as string;
    const d = await api.get<DashboardDto>(`/api/v1/public/dashboards/${slug}`);
    dashboard.value = d;
    for (const w of d.widgets || []) {
      widgetData.value[w.id] = await api
        .post<DashboardWidgetQueryResult>(`/api/v1/public/dashboards/${slug}/widgets/${w.id}/query`, {})
        .catch(() => ({ widgetId: w.id, type: w.type, totalRecords: 0 }));
    }
  } catch (e: any) {
    errorMsg.value = e?.data?.message || 'Dashboard not found or not public';
  }
});
</script>
