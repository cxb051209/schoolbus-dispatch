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
    pickable?: boolean;
    activeIndex?: number;
  }>(),
  { waypoints: () => [], position: null, tracking: () => [], height: '360px', zoom: 13, pickable: false, activeIndex: -1 }
);

const emit = defineEmits<{ (e: 'pick', point: { lat: number; lng: number }): void }>();

const container = ref<HTMLElement | null>(null);
const sdkReady = ref(false);
const sdkError = ref('');
const gridId = `map-grid-${Math.random().toString(36).slice(2, 8)}`;
let map: any = null;
let polyline: any = null;
let trail: any = null;
let markers: any = null;
let labels: any = null;
let clickHandler: any = null;

const points = computed(() => [...props.waypoints, ...(props.position ? [props.position] : [])]);
const center = computed(() => props.waypoints[0] || props.position || { lat: 22.54, lng: 113.94 });

// SVG 示意坐标（腾讯地图未加载时的降级视图，仅展示路线拓扑，不替代底图）
const svg = computed(() => {
  const pts = points.value.map((p) => ({ ...p }));
  const pad = 62;
  const w = 800;
  const h = 360;
  if (!pts.length) {
    return { w, h, pad, minLng: 113.94, minLat: 22.54, spanLng: 0.008, spanLat: 0.008, stops: [], track: '', route: '', bus: null, span: '0.0' };
  }
  const lats = pts.map((p) => p.lat);
  const lngs = pts.map((p) => p.lng);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);
  const spanLat = Math.max(maxLat - minLat, 0.008);
  const spanLng = Math.max(maxLng - minLng, 0.008);
  const xy = (p: { lat: number; lng: number }) => ({
    x: pad + ((p.lng - minLng) / spanLng) * (w - pad * 2),
    y: h - pad - ((p.lat - minLat) / spanLat) * (h - pad * 2),
  });
  const route = props.waypoints.map((p, i) => `${i ? 'L' : 'M'}${xy(p).x.toFixed(1)},${xy(p).y.toFixed(1)}`).join(' ');
  const track = props.tracking.map((p, i) => `${i ? 'L' : 'M'}${xy(p).x.toFixed(1)},${xy(p).y.toFixed(1)}`).join(' ');
  const stops = props.waypoints.map((p, i) => ({
    ...xy(p),
    name: p.name || `站点${i + 1}`,
    idx: i + 1,
    first: i === 0,
    last: i === props.waypoints.length - 1,
  }));
  const bus = props.position ? { ...xy(props.position), alarm: props.position.alarm, deviation: props.position.deviation } : null;
  const span = Math.max(spanLng * 103, spanLat * 111).toFixed(1);
  return { w, h, pad, minLng, minLat, spanLng, spanLat, stops, route, track, bus, span };
});

/** 降级示意图下点击取点：按 viewBox 的 xMidYMid meet 换算回经纬度 */
function onSvgClick(e: MouseEvent) {
  if (!props.pickable) return;
  const el = e.currentTarget as SVGSVGElement;
  const rect = el.getBoundingClientRect();
  const s = svg.value;
  const scale = Math.min(rect.width / s.w, rect.height / s.h);
  const offX = (rect.width - s.w * scale) / 2;
  const offY = (rect.height - s.h * scale) / 2;
  const x = (e.clientX - rect.left - offX) / scale;
  const y = (e.clientY - rect.top - offY) / scale;
  const lng = s.minLng + ((x - s.pad) / (s.w - s.pad * 2)) * s.spanLng;
  const lat = s.minLat + ((s.h - s.pad - y) / (s.h - s.pad * 2)) * s.spanLat;
  emit('pick', { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) });
}

function drawSdkMap() {
  const TMap = window.TMap;
  if (!TMap || !container.value) return;
  const prevCenter = map ? map.getCenter?.() : null;
  const prevZoom = map ? map.getZoom?.() : null;
  if (clickHandler && map) {
    try { map.off('click', clickHandler); } catch { /* ignore */ }
  }
  if (map) {
    map.destroy();
    map = null;
  }
  const c: any = prevCenter || center.value;
  const cLat = typeof c.getLat === 'function' ? c.getLat() : c.lat;
  const cLng = typeof c.getLng === 'function' ? c.getLng() : c.lng;
  map = new TMap.Map(container.value, {
    zoom: prevZoom || props.zoom,
    center: new TMap.LatLng(cLat, cLng),
    viewMode: '2D',
    showControl: false,
  });
  // 点击地图拾取坐标
  if (props.pickable) {
    clickHandler = (evt: any) => {
      const latLng = evt?.latLng;
      if (!latLng) return;
      emit('pick', { lat: Number(latLng.getLat().toFixed(6)), lng: Number(latLng.getLng().toFixed(6)) });
    };
    map.on('click', clickHandler);
  }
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
    styleId: props.pickable && i === props.activeIndex ? 'active' : 'stop',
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
      stop: new TMap.MarkerStyle({ width: 22, height: 22, anchor: { x: 11, y: 11 }, src: dotIcon('#2563eb') }),
      active: new TMap.MarkerStyle({ width: 30, height: 30, anchor: { x: 15, y: 15 }, src: dotIcon('#dc2626') }),
      bus: new TMap.MarkerStyle({ width: 28, height: 28, anchor: { x: 14, y: 14 }, src: dotIcon('#0f172a') }),
      alarm: new TMap.MarkerStyle({ width: 28, height: 28, anchor: { x: 14, y: 14 }, src: dotIcon('#dc2626') }),
    },
    geometries,
  });
  if (props.waypoints.length) {
    labels = new TMap.MultiLabel({
      map,
      styles: {
        num: new TMap.LabelStyle({
          color: '#ffffff',
          size: 12,
          offset: { x: 0, y: 0 },
          alignment: 'center',
        }),
      },
      geometries: props.waypoints.map((w, i) => ({
        id: `label-${i}`,
        styleId: 'num',
        position: new TMap.LatLng(w.lat, w.lng),
        content: String(i + 1),
      })),
    });
  }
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
  () => [props.waypoints, props.position, props.tracking, props.pickable, props.activeIndex],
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
  <div class="relative isolate w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-100" :style="{ height }">
    <div v-show="sdkReady" ref="container" class="map-sdk-host w-full h-full" :class="{ 'map-picking': pickable }"></div>
    <div v-if="!sdkReady" class="w-full h-full" :class="{ 'cursor-crosshair': pickable }">
      <svg :viewBox="`0 0 ${svg.w} ${svg.h}`" class="w-full h-full" preserveAspectRatio="xMidYMid meet" @click="onSvgClick">
        <defs>
          <pattern :id="gridId" width="64" height="64" patternUnits="userSpaceOnUse">
            <rect width="64" height="64" fill="#eef2f7" />
            <rect x="4" y="4" width="24" height="24" rx="2" fill="#e6ecf4" />
            <rect x="36" y="36" width="24" height="24" rx="2" fill="#e6ecf4" />
            <path d="M0 32 H64 M32 0 V64" stroke="#ffffff" stroke-width="7" />
            <path d="M0 0 H64 M0 0 V64" stroke="#dbe3ee" stroke-width="1" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" :fill="`url(#${gridId})`" />
        <rect x="0" y="0" :width="svg.w" :height="svg.h" fill="none" stroke="#e2e8f0" stroke-width="1" />
        <path v-if="svg.route" :d="svg.route" fill="none" stroke="#ffffff" stroke-width="14" stroke-linecap="round" stroke-linejoin="round" />
        <path v-if="svg.route" :d="svg.route" fill="none" stroke="#93c5fd" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" />
        <path v-if="svg.route" :d="svg.route" fill="none" stroke="#2563eb" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" />
        <path v-if="svg.track" :d="svg.track" fill="none" stroke="#10b981" stroke-width="3" stroke-dasharray="6 4" stroke-linecap="round" />
        <g v-for="s in svg.stops" :key="s.idx">
          <circle :cx="s.x" :cy="s.y" r="13" :fill="s.first ? '#0f766e' : s.last ? '#dc2626' : '#2563eb'" stroke="#ffffff" stroke-width="3" />
          <text :x="s.x" :y="s.y + 4" text-anchor="middle" font-size="11" font-weight="700" fill="#ffffff">{{ s.idx }}</text>
          <rect :x="s.x - Math.max(30, s.name.length * 7)" :y="s.y - 36" :width="Math.max(60, s.name.length * 14)" height="20" rx="4" fill="#ffffff" stroke="#e2e8f0" />
          <text :x="s.x" :y="s.y - 22" text-anchor="middle" font-size="12" font-weight="600" fill="#1e293b">{{ s.name }}</text>
        </g>
        <g v-if="svg.bus">
          <circle :cx="svg.bus.x" :cy="svg.bus.y" r="15" :fill="svg.bus.alarm ? '#fee2e2' : '#dbeafe'" />
          <circle :cx="svg.bus.x" :cy="svg.bus.y" r="8" :fill="svg.bus.alarm ? '#dc2626' : '#0f172a'" stroke="#fff" stroke-width="2" />
          <text :x="svg.bus.x" :y="svg.bus.y + 30" text-anchor="middle" font-size="12" font-weight="600" :fill="svg.bus.alarm ? '#dc2626' : '#0f172a'">
            {{ svg.bus.alarm ? `偏离 ${svg.bus.deviation}m` : '校车当前位置' }}
          </text>
        </g>
        <g transform="translate(754, 34)" aria-label="指北针">
          <circle cx="0" cy="0" r="16" fill="#ffffff" stroke="#d6dce5" />
          <path d="M0 -11 L4 3 L0 0 L-4 3 Z" fill="#dc2626" />
          <text x="0" y="12" text-anchor="middle" font-size="8" font-weight="700" fill="#475569">N</text>
        </g>
        <g transform="translate(20, 326)" aria-label="比例尺">
          <path d="M0 0 H72 M0 -4 V4 M72 -4 V4" stroke="#475569" stroke-width="2" />
          <text x="80" y="4" font-size="11" fill="#475569">跨度约 {{ svg.span }} km</text>
        </g>
      </svg>
    </div>
    <div
      v-if="pickable"
      class="absolute top-2 left-2 px-2.5 py-1.5 text-[11px] font-medium rounded bg-brand-600/95 text-white shadow pointer-events-none"
    >
      点击地图任意位置添加站点 · 自动识别地点名称与经纬度
    </div>
    <div
      class="absolute bottom-2 right-2 px-2 py-1 text-[11px] rounded bg-white/90 border border-slate-200 text-slate-500"
      :title="sdkReady ? '' : '配置 VITE_TMAP_KEY 后显示腾讯地图底图'"
    >
      {{ sdkReady ? '腾讯地图 · GCJ-02' : '路线示意图 · GCJ-02' }}
    </div>
  </div>
</template>

<style scoped>
/* 禁用 SDK 默认指北针/缩放控件，避免多地图叠加时遮挡弹窗 */
.map-sdk-host :deep([class*='tmap-control']),
.map-sdk-host :deep([class*='tmap-compass']),
.map-sdk-host :deep([class*='tmap-zoom']) {
  display: none !important;
}
.map-picking {
  cursor: crosshair;
}
</style>
