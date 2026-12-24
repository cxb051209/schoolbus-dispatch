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
  { waypoints: () => [], position: null, tracking: () => [], height: '360px', zoom: 13 }
);

const container = ref<HTMLElement | null>(null);
const sdkReady = ref(false);
const sdkError = ref('');
let map: any = null;
let polyline: any = null;
let trail: any = null;
let markers: any = null;

const points = computed(() => [...props.waypoints, ...(props.position ? [props.position] : [])]);
const center = computed(() => props.waypoints[0] || props.position || { lat: 22.54, lng: 113.94 });

// SVG 示意坐标（腾讯地图未加载时的降级视图，仅展示路线拓扑，不替代底图）
const svg = computed(() => {
  const pts = points.value.map((p) => ({ ...p }));
  if (!pts.length) return { w: 800, h: 360, stops: [], track: '', route: '', bus: null };
  const lats = pts.map((p) => p.lat);
  const lngs = pts.map((p) => p.lng);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);
  const pad = 60;
  const w = 800;
  const h = 360;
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

function drawSdkMap() {
  const TMap = window.TMap;
  if (!TMap || !container.value) return;
  if (map) {
    map.destroy();
    map = null;
  }
  const c = center.value;
  map = new TMap.Map(container.value, {
    zoom: props.zoom,
    center: new TMap.LatLng(c.lat, c.lng),
  });
  if (props.waypoints.length >= 2) {
    polyline = new TMap.MultiPolyline({
      map,
      styles: {
        route: new TMap.PolylineStyle({ color: '#2563eb', width: 6, borderWidth: 1, borderColor: '#ffffff', lineCap: 'round' }),
      },
      geometries: [{ id: 'planned', styleId: 'route', paths: props.waypoints.map((w) => new TMap.LatLng(w.lat, w.lng)) }],
    });
  }
  if (props.tracking.length >= 2) {
    trail = new TMap.MultiPolyline({
      map,
      styles: { trail: new TMap.PolylineStyle({ color: '#10b981', width: 4, lineCap: 'round' }) },
      geometries: [{ id: 'trail', styleId: 'trail', paths: props.tracking.map((w) => new TMap.LatLng(w.lat, w.lng)) }],
    });
  }
  const geometries: any[] = props.waypoints.map((w, i) => ({
    id: `stop-${i}`,
    styleId: 'stop',
    position: new TMap.LatLng(w.lat, w.lng),
    properties: { title: w.name || `站点${i + 1}` },
  }));
  if (props.position) {
    geometries.push({
      id: 'bus',
      styleId: props.position.alarm ? 'alarm' : 'bus',
      position: new TMap.LatLng(props.position.lat, props.position.lng),
    });
  }
  markers = new TMap.MultiMarker({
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
  try {
    await loadTMap();
    sdkReady.value = true;
    await nextTick();
    drawSdkMap();
  } catch (e) {
    sdkError.value = (e as Error).message;
  }
});

watch(
  () => [props.waypoints, props.position, props.tracking],
  () => {
    if (sdkReady.value) drawSdkMap();
  },
  { deep: true }
);

onBeforeUnmount(() => {
  if (map) map.destroy();
});
</script>

<template>
  <div class="relative w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-100" :style="{ height }">
    <div v-show="sdkReady" ref="container" class="w-full h-full"></div>
    <div v-if="!sdkReady" class="w-full h-full">
      <svg :viewBox="`0 0 ${svg.w} ${svg.h}`" class="w-full h-full" preserveAspectRatio="xMidYMid meet">
        <defs>
          <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#e2e8f0" stroke-width="1" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="#f8fafc" />
        <rect width="100%" height="100%" fill="url(#grid)" />
        <path v-if="svg.route" :d="svg.route" fill="none" stroke="#bfdbfe" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" />
        <path v-if="svg.route" :d="svg.route" fill="none" stroke="#2563eb" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" />
        <path v-if="svg.track" :d="svg.track" fill="none" stroke="#10b981" stroke-width="3" stroke-dasharray="6 4" />
        <g v-for="s in svg.stops" :key="s.idx">
          <circle :cx="s.x" :cy="s.y" r="8" fill="#2563eb" stroke="#fff" stroke-width="2" />
          <text :x="s.x" :y="s.y - 14" text-anchor="middle" font-size="12" fill="#334155">{{ s.name }}</text>
        </g>
        <g v-if="svg.bus">
          <circle :cx="svg.bus.x" :cy="svg.bus.y" r="14" :fill="svg.bus.alarm ? '#fee2e2' : '#dbeafe'" />
          <circle :cx="svg.bus.x" :cy="svg.bus.y" r="8" :fill="svg.bus.alarm ? '#dc2626' : '#0f172a'" stroke="#fff" stroke-width="2" />
          <text :x="svg.bus.x" :y="svg.bus.y + 28" text-anchor="middle" font-size="12" font-weight="600" :fill="svg.bus.alarm ? '#dc2626' : '#0f172a'">
            {{ svg.bus.alarm ? `偏离 ${svg.bus.deviation}m` : '校车当前位置' }}
          </text>
        </g>
      </svg>
    </div>
    <div class="absolute bottom-2 right-2 px-2 py-1 text-[11px] rounded bg-white/90 border border-slate-200 text-slate-500">
      {{ sdkReady ? '腾讯地图 · GCJ-02' : '路线示意图（配置腾讯地图 Key 后显示底图）' }}
    </div>
  </div>
</template>
