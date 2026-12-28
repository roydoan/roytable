<template>
  <div class="h-full flex flex-col">
    <!-- Top Controls -->
    <div
      class="px-4 py-2.5 border-b flex items-center justify-between gap-2 shrink-0"
      :style="{ borderColor: 'var(--nc-border-subtle)' }"
    >
      <div class="text-xs opacity-70">
        {{ graph?.nodes.length || 0 }} {{ $t('cleanup.tablesUnit') }} · {{ graph?.edges.length || 0 }} {{ $t('cleanup.relationsUnit') }}
      </div>
      <div class="flex items-center gap-2">
        <a-button size="small" @click="refresh">{{ $t('common.refresh') }}</a-button>
        <a-button type="primary" size="small" @click="addModal = true">
          + {{ $t('tools.addRelation') }}
        </a-button>
      </div>
    </div>

    <!-- Interactive SVG + Draggable Node ERD Canvas -->
    <div
      ref="canvasRef"
      class="flex-1 relative overflow-auto select-none"
      :style="{
        backgroundColor: 'var(--nc-bg-canvas)',
        backgroundImage: 'radial-gradient(var(--nc-grid-line) 1px, transparent 1px)',
        backgroundSize: '20px 20px',
      }"
      @mousemove="onMouseMove"
      @mouseup="draggingNode = null"
    >
      <svg class="absolute inset-0 w-full h-full pointer-events-none" style="min-width: 1100px; min-height: 640px">
        <g v-for="edge in renderedEdges" :key="edge.id">
          <path
            :d="edge.path"
            fill="none"
            stroke="#166EE1"
            stroke-width="2"
            stroke-dasharray="0"
          />
          <rect
            :x="edge.midX - 22"
            :y="edge.midY - 11"
            width="44"
            height="22"
            rx="11"
            fill="#166EE1"
          />
          <text
            :x="edge.midX"
            :y="edge.midY + 4"
            text-anchor="middle"
            fill="#ffffff"
            font-size="10.5"
            font-weight="700"
          >
            {{ edge.label }}
          </text>
        </g>
      </svg>

      <!-- Table Nodes -->
      <div
        v-for="node in graph?.nodes || []"
        :key="node.id"
        class="absolute w-[230px] rounded-xl border shadow-md overflow-hidden cursor-grab active:cursor-grabbing"
        :style="{
          left: `${positions[node.id]?.x ?? 40}px`,
          top: `${positions[node.id]?.y ?? 40}px`,
          backgroundColor: 'var(--nc-bg-elevated)',
          borderColor: 'var(--nc-border-subtle)',
        }"
        @mousedown="startDrag(node.id, $event)"
      >
        <div
          class="px-3 py-2 border-b font-semibold text-xs flex items-center justify-between"
          :style="{ backgroundColor: 'var(--nc-grid-header-bg)', borderColor: 'var(--nc-grid-line)' }"
        >
          <span class="truncate">{{ node.title }}</span>
          <span class="text-[10px] font-mono opacity-60">{{ node.table_name }}</span>
        </div>
        <div class="p-2 space-y-1 max-h-[200px] overflow-y-auto">
          <div class="flex items-center justify-between text-[11.5px] px-1.5 py-0.5 rounded opacity-75">
            <span class="font-mono">id</span>
            <span class="text-[10px] text-[#166EE1] font-semibold">PK</span>
          </div>
          <div
            v-for="f in node.fields"
            :key="f.id"
            class="flex items-center justify-between gap-2 text-[11.5px] px-1.5 py-0.5 rounded"
          >
            <span class="truncate">{{ f.title }}</span>
            <span class="text-[10px] opacity-60 shrink-0">{{ fieldTypeLabel(f.uidt) }}</span>
          </div>
        </div>
      </div>

      <div
        v-if="!graph || graph.edges.length === 0"
        class="absolute bottom-4 left-4 px-3 py-2 rounded-lg border text-xs"
        :style="{
          backgroundColor: 'var(--nc-bg-elevated)',
          borderColor: 'var(--nc-border-subtle)',
          color: 'var(--nc-text-muted)',
        }"
      >
        {{ $t('tools.noRelations') }}
      </div>
    </div>

    <!-- Add Relation Modal -->
    <a-modal
      v-model:open="addModal"
      :title="$t('tools.addRelation')"
      :confirm-loading="creating"
      centered
      @ok="handleCreateRelation"
    >
      <div class="space-y-3 py-2">
        <div>
          <label class="block text-xs font-medium mb-1">{{ $t('toolsCleanup.erdSourceTable') }}</label>
          <a-select v-model:value="srcTable" style="width: 100%">
            <a-select-option v-for="t in baseStore.tables" :key="t.id" :value="t.id">
              {{ t.title }}
            </a-select-option>
          </a-select>
        </div>
        <div>
          <label class="block text-xs font-medium mb-1">{{ $t('fields.relationType') }}</label>
          <a-select v-model:value="relType" style="width: 100%">
            <a-select-option value="bt">{{ $t('toolsCleanup.erdManyToOne') }}</a-select-option>
            <a-select-option value="hm">{{ $t('toolsCleanup.erdOneToMany') }}</a-select-option>
            <a-select-option value="mm">{{ $t('toolsCleanup.erdManyToMany') }}</a-select-option>
            <a-select-option value="oo">{{ $t('toolsCleanup.erdOneToOne') }}</a-select-option>
          </a-select>
        </div>
        <div>
          <label class="block text-xs font-medium mb-1">{{ $t('fields.targetTable') }}</label>
          <a-select v-model:value="tgtTable" style="width: 100%">
            <a-select-option v-for="t in baseStore.tables" :key="t.id" :value="t.id">
              {{ t.title }}
            </a-select-option>
          </a-select>
        </div>
        <div>
          <label class="block text-xs font-medium mb-1">{{ $t('fields.fieldName') }}</label>
          <a-input v-model:value="srcFieldTitle" placeholder="Project" />
        </div>
      </div>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import type { RelationType } from '@nc/shared';
import { message } from 'ant-design-vue';

const route = useRoute();
const baseStore = useBaseStore();
const uiStore = useUiStore();
const { t } = useI18n();

const positions = reactive<Record<string, { x: number; y: number }>>({});
const draggingNode = ref<string | null>(null);
const dragOffset = reactive({ x: 0, y: 0 });

const addModal = ref(false);
const srcTable = ref('');
const tgtTable = ref('');
const relType = ref<RelationType>('bt');
const srcFieldTitle = ref('');
const creating = ref(false);

const graph = computed(() => {
  const erd = baseStore.erdGraph;
  if (erd && Array.isArray(erd.nodes) && erd.nodes.length > 0) {
    return erd;
  }
  if (baseStore.tables.length > 0) {
    return {
      base_id: String(route.params.bid || baseStore.currentBase?.id || ''),
      nodes: baseStore.tables.map((tbl) => ({
        id: tbl.id,
        title: tbl.title,
        table_name: tbl.table_name,
        fields: (tbl.fields || []).map((f) => ({
          id: f.id,
          title: f.title,
          column_name: f.column_name,
          uidt: f.uidt,
          is_pk: Boolean(f.is_pk),
          is_display_value: Boolean(f.is_display_value),
          is_unique: Boolean(f.is_unique),
        })),
      })),
      edges: erd?.edges || [],
    };
  }
  return erd;
});

function fieldTypeLabel(uidt: string): string {
  const key = `fields.types.${uidt}`;
  const translated = t(key);
  return translated === key ? uidt : translated;
}

function layoutNodes() {
  const nodes = graph.value?.nodes || [];
  nodes.forEach((n, idx) => {
    if (!positions[n.id]) {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      positions[n.id] = { x: 48 + col * 310, y: 40 + row * 260 };
    }
  });
}

const badgeMap: Record<RelationType, string> = {
  oo: '1:1',
  hm: '1:M',
  bt: 'M:1',
  mm: 'M:M',
};

const renderedEdges = computed(() => {
  const edges = graph.value?.edges || [];
  return edges.map((e) => {
    const p1 = positions[e.source_table_id] || { x: 40, y: 40 };
    const p2 = positions[e.target_table_id] || { x: 340, y: 40 };
    const x1 = p1.x + 230;
    const y1 = p1.y + 44;
    const x2 = p2.x;
    const y2 = p2.y + 44;
    const cx = (x1 + x2) / 2;
    return {
      id: e.id,
      label: badgeMap[e.relation_type] || e.relation_type,
      path: `M ${x1} ${y1} C ${cx} ${y1}, ${cx} ${y2}, ${x2} ${y2}`,
      midX: (x1 + x2) / 2,
      midY: (y1 + y2) / 2,
    };
  });
});

function startDrag(nodeId: string, e: MouseEvent) {
  draggingNode.value = nodeId;
  const pos = positions[nodeId] || { x: 40, y: 40 };
  dragOffset.x = e.clientX - pos.x;
  dragOffset.y = e.clientY - pos.y;
}

function onMouseMove(e: MouseEvent) {
  if (!draggingNode.value) return;
  positions[draggingNode.value] = {
    x: Math.max(12, e.clientX - dragOffset.x),
    y: Math.max(12, e.clientY - dragOffset.y),
  };
}

async function refresh() {
  const bid = String(route.params.bid || baseStore.currentBase?.id || '');
  if (!bid) return;
  try {
    await baseStore.fetchErd(bid);
  } catch {
    // Fallback to baseStore.tables handled in computed `graph`
  }
  layoutNodes();
}

watch(
  () => [route.params.bid, baseStore.currentBase?.id, baseStore.tables.length, uiStore.tableToolsOpen],
  async () => {
    layoutNodes();
    if (uiStore.tableToolsOpen && uiStore.tableToolsTab === 'relation') {
      await refresh();
    }
  },
  { immediate: true },
);

async function handleCreateRelation() {
  const wid = route.params.wid as string;
  const bid = route.params.bid as string;
  if (!srcTable.value || !tgtTable.value || !srcFieldTitle.value.trim()) {
    message.warning('Fill in source table, target table, and field name');
    return;
  }
  creating.value = true;
  try {
    await baseStore.createRelation(wid, bid, {
      source_table_id: srcTable.value,
      target_table_id: tgtTable.value,
      relation_type: relType.value,
      source_field_title: srcFieldTitle.value.trim(),
    });
    layoutNodes();
    addModal.value = false;
    srcFieldTitle.value = '';
    message.success('Relation created');
  } catch (err: any) {
    message.error(err?.data?.message || err?.message || 'Failed to create relation');
  } finally {
    creating.value = false;
  }
}

onMounted(async () => {
  await refresh();
  srcTable.value = baseStore.tables[0]?.id || '';
  tgtTable.value = baseStore.tables[1]?.id || baseStore.tables[0]?.id || '';
});
</script>
