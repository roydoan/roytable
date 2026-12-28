<template>
  <div class="nc-map-container flex-1 min-h-0 flex flex-col relative overflow-hidden">
    <!-- Floating Airtable-style Controls Card (elevation-medium, 6px radius) -->
    <div
      class="absolute top-3 left-14 right-3 z-[400] max-w-[680px] rounded-[6px] border px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[12.5px]"
      :style="{
        backgroundColor: 'var(--nc-bg-elevated)',
        borderColor: 'var(--nc-border-subtle)',
        boxShadow: 'var(--elevation-medium)',
      }"
    >
      <div class="flex items-center gap-2 flex-wrap">
        <span :style="{ color: 'var(--nc-text-muted)' }">Mapped By:</span>
        <a-select v-model:value="geoFieldTitle" size="small" style="width: 145px">
          <a-select-option v-for="gf in geoFields" :key="gf.id" :value="gf.title">
            {{ gf.title }}
          </a-select-option>
        </a-select>
        <a-input
          v-model:value="mapSearch"
          size="small"
          allow-clear
          placeholder="Search pins..."
          style="width: 140px"
        />
        <span
          class="h-[22px] px-2 rounded-full text-[11.5px] font-semibold inline-flex items-center tabular-nums"
          :style="{ backgroundColor: 'var(--at-blue-light2)', color: '#1D1F25' }"
        >
          {{ plottedCount }} pins
        </span>
      </div>
      <a-button size="small" type="primary" @click="setLocationModal = true">
        + Set Location
      </a-button>
    </div>

    <!-- Leaflet OpenStreetMap Container (0 <canvas>, OSM tiles, 40x40 clusters) -->
    <div
      v-if="geoFields.length === 0"
      class="flex-1 flex items-center justify-center p-6 text-center"
      :style="{ backgroundColor: 'var(--nc-bg-canvas)' }"
    >
      <div class="max-w-sm space-y-3">
        <div class="text-sm font-semibold">{{ $t('p2.map.requiresGeoData') }}</div>
        <p class="text-xs opacity-65 m-0">
          Add a <code>GeoData</code> field (format <code>lat;lng</code>, e.g. <code>10.7769;106.7009</code>) to plot pins on OpenStreetMap.
        </p>
        <div class="pt-1">
          <a-button
            type="primary"
            class="nc-map-add-geodata-btn"
            @click="uiStore.openAddFieldPopover(null, UITypes.GeoData)"
          >
            + {{ $t('p2.map.addGeoDataBtn') }}
          </a-button>
        </div>
      </div>
    </div>

    <div
      v-else
      ref="mapEl"
      role="application"
      aria-label="Map view"
      class="flex-1 w-full h-full z-1"
    />

    <!-- Set Location Modal -->
    <a-modal
      v-model:open="setLocationModal"
      title="Set location (GeoData)"
      centered
      @ok="createGeoRecord"
    >
      <div class="space-y-3 py-2">
        <div>
          <label class="block text-xs font-medium mb-1">{{ displayFieldTitle }}</label>
          <a-input v-model:value="locTitle" placeholder="Saigon HQ" />
        </div>
        <div class="grid grid-cols-2 gap-2">
          <div>
            <label class="block text-xs font-medium mb-1">Latitude</label>
            <a-input v-model:value="locLat" placeholder="10.7769" />
          </div>
          <div>
            <label class="block text-xs font-medium mb-1">Longitude</label>
            <a-input v-model:value="locLng" placeholder="106.7009" />
          </div>
        </div>
      </div>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import 'leaflet/dist/leaflet.css';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import { UITypes, type FieldDto, type RecordDto } from '@nc/shared';

const props = defineProps<{
  fields: FieldDto[];
  records: RecordDto[];
}>();

const emit = defineEmits<{
  (e: 'expand-record', record: RecordDto): void;
  (e: 'create-record', payload: Record<string, any>): void;
}>();

const uiStore = useUiStore();
const mapEl = ref<HTMLElement | null>(null);
const geoFieldTitle = ref<string>('');
const mapSearch = ref('');
const setLocationModal = ref(false);
const locTitle = ref('');
const locLat = ref('10.7769');
const locLng = ref('106.7009');

const geoFields = computed(() => props.fields.filter((f) => f.uidt === UITypes.GeoData));
const displayFieldTitle = computed(
  () => props.fields.find((f) => f.is_display_value)?.title || props.fields[0]?.title || 'Title',
);

watch(
  geoFields,
  (list) => {
    if (!geoFieldTitle.value && list.length > 0) {
      geoFieldTitle.value = list[0].title;
    }
  },
  { immediate: true },
);

function parseCoords(raw: any): [number, number] | null {
  if (!raw) return null;
  const parts = String(raw).split(/[;,]/).map((s) => Number(s.trim()));
  if (parts.length !== 2 || Number.isNaN(parts[0]) || Number.isNaN(parts[1])) return null;
  return [parts[0], parts[1]];
}

const plottedRecords = computed(() => {
  if (!geoFieldTitle.value) return [];
  const q = mapSearch.value.trim().toLowerCase();
  return props.records
    .map((r) => ({ record: r, coords: parseCoords(r[geoFieldTitle.value]) }))
    .filter((item): item is { record: RecordDto; coords: [number, number] } => {
      if (!item.coords) return false;
      if (!q) return true;
      const title = String(item.record[displayFieldTitle.value] || item.record.id).toLowerCase();
      return title.includes(q);
    });
});

const plottedCount = computed(() => plottedRecords.value.length);

let L: any = null;
let mapInstance: any = null;
let clusterGroup: any = null;

async function initMap() {
  if (!import.meta.client || !mapEl.value || geoFields.value.length === 0) return;
  if (!L) {
    const leafletMod = await import('leaflet');
    L = leafletMod.default || leafletMod;
    (window as any).L = L;
    await import('leaflet.markercluster');
  }
  if (!mapInstance) {
    mapInstance = L.map(mapEl.value, { zoomControl: true }).setView([10.7769, 106.7009], 5);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
    }).addTo(mapInstance);
  }
  renderMarkers();
}

function renderMarkers() {
  if (!L || !mapInstance) return;
  if (clusterGroup) {
    mapInstance.removeLayer(clusterGroup);
  }
  clusterGroup = L.markerClusterGroup({
    iconCreateFunction: (cluster: any) => {
      return L.divIcon({
        html: `<div style="width:40px;height:40px;border-radius:9999px;background:#166EE1;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:13px;border:2px solid #fff;box-shadow:0 2px 8px rgba(22,110,225,0.45);">${cluster.getChildCount()}</div>`,
        className: 'geo-map-marker-cluster',
        iconSize: [40, 40],
      });
    },
  });

  const bounds: Array<[number, number]> = [];
  for (const { record, coords } of plottedRecords.value) {
    bounds.push(coords);
    const marker = L.marker(coords, {
      icon: L.divIcon({
        html: `<div style="width:24px;height:24px;border-radius:9999px;background:#166EE1;border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.35);"></div>`,
        className: 'nc-map-pin',
        iconSize: [24, 24],
        iconAnchor: [12, 12],
      }),
    });

    const title = record[displayFieldTitle.value] || `Record #${record.id}`;
    marker.bindTooltip(
      `<div style="font-family:var(--nc-font-sans,sans-serif);padding:2px 4px;"><div style="font-size:11px;opacity:0.68;">${displayFieldTitle.value}</div><div style="font-size:13px;font-weight:600;">${title}</div></div>`,
      { className: 'nc-map-marker-tooltip', direction: 'top', offset: [0, -10] },
    );

    // Click pin opens Expanded Record modal directly (no popup)
    marker.on('click', () => emit('expand-record', record));
    clusterGroup.addLayer(marker);
  }

  mapInstance.addLayer(clusterGroup);
  if (bounds.length > 0) {
    mapInstance.fitBounds(bounds, { padding: [40, 40], maxZoom: 12 });
  }
}

function createGeoRecord() {
  if (!geoFieldTitle.value) return;
  emit('create-record', {
    [displayFieldTitle.value]: locTitle.value.trim() || 'Pinned Location',
    [geoFieldTitle.value]: `${locLat.value};${locLng.value}`,
  });
  setLocationModal.value = false;
  locTitle.value = '';
}

watch(plottedRecords, () => renderMarkers());
watch(geoFields, () => nextTick(() => initMap()));

onMounted(() => nextTick(() => initMap()));

onBeforeUnmount(() => {
  mapInstance?.remove();
  mapInstance = null;
});
</script>
