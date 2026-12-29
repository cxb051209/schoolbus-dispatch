<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch, nextTick } from 'vue';
import { dotIcon, loadTMap } from '../lib/tmap';

export interface MapPoint {
  name?: string;
  lat: number;
  lng: number;
}

const props = withDefaults(
  defineProps<{
    waypoints?: MapPoint[];
    position?: { lat: number; lng: number; alarm?: number; deviation?: number } | null;
    tracking?: Array<{ lat: number; lng: number; alarm?: number }>;
    height?: string;
    zoom?: number;
  }>(),
  { waypoints: () => [], position: null, tracking: () => [], height: '280px', zoom: 14 }
);

const container = ref<HTMLElement | null>(null);
const sdkReady = ref(false);
const gridId = `map-grid-${Math.random().toString(36).slice(2, 8)}`;
let map: any = null;

const center = computed(() => props.waypoints[0] || props.position || { lat: 22.54, lng: 113.94 });
const svg = computed(() => {
  const pts = [...props.waypoints, ...(props.position ? [props.position] : [])];
  if (!pts.length) return { w: 600, h: 280, stops: [], route: '', track: '', bus: null };
  const lats = pts.map((p) => p.lat);
  const lngs = pts.map((p) => p.lng);
  const minLat = Math.min(...lats), maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs), maxLng = Math.max(...lngs);
  const pad = 48, w = 600, h = 280;
  const spanLat = Math.max(maxLat - minLat, 0.008);
  const spanLng = Math.max(maxLng - minLng, 0.008);
  const xy = (p: { lat: number; lng: number }) => ({
    x: pad + ((p.lng - minLng) / spanLng) * (w - pad * 2),
    y: h - pad - ((p.lat - minLat) / spanLat) * (h - pad * 2),
  });
  const route = props.waypoints.map((p, i) => `${i ? 'L' : 'M'}${xy(p).x.toFixed(1)},${xy(p).y.toFixed(1)}`).join(' ');
  const track = props.tracking.map((p, i) => `${i ? 'L' : 'M'}${xy(p).x.toFixed(1)},${xy(p).y.toFixed(1)}`).join(' ');
  const stops = props.waypoints.map((p, i) => ({ ...xy(p), name: p.name || `站点${i + 1}`, idx: i + 1 }));
  const bus = props.position ? { ...xy(props.position), alarm: props.position.alarm, deviation: props.position.deviation } : null;
  return { w, h, stops, route, track, bus };
});

function draw() {
  const TMap = window.TMap;
  if (!TMap || !container.value) return;
  if (map) { map.destroy(); map = null; }
  const c = center.value;
  map = new TMap.Map(container.value, {
    zoom: props.zoom,
    center: new TMap.LatLng(c.lat, c.lng),
    viewMode: '2D',
    showControl: false,
  });
  if (props.waypoints.length >= 2) {
    new TMap.MultiPolyline({
      map,
      styles: { route: new TMap.PolylineStyle({ color: '#2563eb', width: 6, borderWidth: 1, borderColor: '#ffffff', lineCap: 'round' }) },
      geometries: [{ id: 'planned', styleId: 'route', paths: props.waypoints.map((w) => new TMap.LatLng(w.lat, w.lng)) }],
    });
  }
  if (props.tracking.length >= 2) {
    new TMap.MultiPolyline({
      map,
      styles: { trail: new TMap.PolylineStyle({ color: '#10b981', width: 4, lineCap: 'round' }) },
      geometries: [{ id: 'trail', styleId: 'trail', paths: props.tracking.map((w) => new TMap.LatLng(w.lat, w.lng)) }],
    });
  }
  const geometries: any[] = props.waypoints.map((w, i) => ({
    id: `stop-${i}`, styleId: 'stop', position: new TMap.LatLng(w.lat, w.lng),
  }));
  if (props.position) {
    geometries.push({
      id: 'bus', styleId: props.position.alarm ? 'alarm' : 'bus',
      position: new TMap.LatLng(props.position.lat, props.position.lng),
    });
  }
  new TMap.MultiMarker({
    map,
    styles: {
      stop: new TMap.MarkerStyle({ width: 20, height: 20, anchor: { x: 10, y: 10 }, src: dotIcon('#2563eb') }),
      bus: new TMap.MarkerStyle({ width: 28, height: 28, anchor: { x: 14, y: 14 }, src: dotIcon('#0f172a') }),
      alarm: new TMap.MarkerStyle({ width: 28, height: 28, anchor: { x: 14, y: 14 }, src: dotIcon('#dc2626') }),
    },
    geometries,
  });
}

onMounted(async () => {
  try { await loadTMap(); sdkReady.value = true; await nextTick(); draw(); } catch {}
});
watch(() => [props.waypoints, props.position, props.tracking], () => { if (sdkReady.value) draw(); }, { deep: true });
onBeforeUnmount(() => { if (map) map.destroy(); });
</script>

<template>
  <div class="relative isolate w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-100" :style="{ height }">
    <div v-show="sdkReady" ref="container" class="map-sdk-host w-full h-full"></div>
    <div v-if="!sdkReady" class="w-full h-full">
      <svg :viewBox="`0 0 ${svg.w} ${svg.h}`" class="w-full h-full" preserveAspectRatio="xMidYMid meet">
        <defs>
          <pattern :id="gridId" width="56" height="56" patternUnits="userSpaceOnUse">
            <rect width="56" height="56" fill="#eef2f7" />
            <rect x="4" y="4" width="20" height="20" rx="2" fill="#e6ecf4" />
            <rect x="32" y="32" width="20" height="20" rx="2" fill="#e6ecf4" />
            <path d="M0 28 H56 M28 0 V56" stroke="#ffffff" stroke-width="6" />
            <path d="M0 0 H56 M0 0 V56" stroke="#dbe3ee" stroke-width="1" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" :fill="`url(#${gridId})`" />
        <path v-if="svg.route" :d="svg.route" fill="none" stroke="#ffffff" stroke-width="12" stroke-linecap="round" stroke-linejoin="round" />
        <path v-if="svg.route" :d="svg.route" fill="none" stroke="#93c5fd" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" />
        <path v-if="svg.route" :d="svg.route" fill="none" stroke="#2563eb" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" />
        <path v-if="svg.track" :d="svg.track" fill="none" stroke="#10b981" stroke-width="3" stroke-dasharray="6 4" />
        <g v-for="s in svg.stops" :key="s.idx">
          <circle :cx="s.x" :cy="s.y" r="11" :fill="s.idx === 1 ? '#0f766e' : s.idx === svg.stops.length ? '#dc2626' : '#2563eb'" stroke="#fff" stroke-width="2.5" />
          <text :x="s.x" :y="s.y + 4" text-anchor="middle" font-size="10" font-weight="700" fill="#fff">{{ s.idx }}</text>
          <text :x="s.x" :y="s.y - 16" text-anchor="middle" font-size="11" font-weight="600" fill="#334155">{{ s.name }}</text>
        </g>
        <g v-if="svg.bus">
          <circle :cx="svg.bus.x" :cy="svg.bus.y" r="13" :fill="svg.bus.alarm ? '#fee2e2' : '#dbeafe'" />
          <circle :cx="svg.bus.x" :cy="svg.bus.y" r="7" :fill="svg.bus.alarm ? '#dc2626' : '#0f172a'" stroke="#fff" stroke-width="2" />
          <text :x="svg.bus.x" :y="svg.bus.y + 26" text-anchor="middle" font-size="11" font-weight="600" :fill="svg.bus.alarm ? '#dc2626' : '#0f172a'">
            {{ svg.bus.alarm ? `偏离 ${svg.bus.deviation}m` : '校车位置' }}
          </text>
        </g>
      </svg>
    </div>
    <div class="absolute bottom-1.5 right-1.5 px-2 py-0.5 text-[10px] rounded bg-white/90 border border-slate-200 text-slate-500">
      {{ sdkReady ? '腾讯地图 · GCJ-02' : '路线示意图' }}
    </div>
  </div>
</template>

<style scoped>
.map-sdk-host :deep([class*='tmap-control']),
.map-sdk-host :deep([class*='tmap-compass']),
.map-sdk-host :deep([class*='tmap-zoom']) {
  display: none !important;
}
</style>
