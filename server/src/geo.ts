import type { Waypoint } from './db.js';

const R = 6371000;

export function haversine(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

/** 点到线段的最短距离（米） */
export function distanceToSegment(
  p: { lat: number; lng: number },
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const ax = a.lng * 111320 * Math.cos((a.lat * Math.PI) / 180);
  const ay = a.lat * 110540;
  const bx = b.lng * 111320 * Math.cos((b.lat * Math.PI) / 180);
  const by = b.lat * 110540;
  const px = p.lng * 111320 * Math.cos((p.lat * Math.PI) / 180);
  const py = p.lat * 110540;
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** 到整条路线的最短距离（米） */
export function distanceToRoute(point: { lat: number; lng: number }, waypoints: Waypoint[]): number {
  if (!waypoints.length) return 0;
  if (waypoints.length === 1) return haversine(point, waypoints[0]);
  let min = Infinity;
  for (let i = 0; i < waypoints.length - 1; i++) {
    min = Math.min(min, distanceToSegment(point, waypoints[i], waypoints[i + 1]));
  }
  return Math.round(min);
}

/** 按进度 0~1 在路线上插值，offsetMeters 模拟横向偏离 */
export function interpolateRoute(
  waypoints: Waypoint[],
  progress: number,
  offsetMeters = 0
): { lat: number; lng: number } {
  if (!waypoints.length) return { lat: 22.54, lng: 113.94 };
  const t = Math.max(0, Math.min(1, progress));
  const segCount = waypoints.length - 1;
  if (segCount === 0) return { lat: waypoints[0].lat, lng: waypoints[0].lng };
  const scaled = t * segCount;
  const idx = Math.min(segCount - 1, Math.floor(scaled));
  const k = scaled - idx;
  const a = waypoints[idx];
  const b = waypoints[idx + 1];
  const lat = a.lat + (b.lat - a.lat) * k;
  const lng = a.lng + (b.lng - a.lng) * k;
  if (!offsetMeters) return { lat, lng };
  // 垂直方向偏移（米 → 经纬度）
  const dLat = ((b.lat - a.lat) * 110540);
  const dLng = ((b.lng - a.lng) * 111320 * Math.cos((lat * Math.PI) / 180));
  const len = Math.hypot(dLat, dLng) || 1;
  const nx = -dLat / len;
  const ny = dLng / len;
  return {
    lat: lat + (nx * offsetMeters) / 110540,
    lng: lng + (ny * offsetMeters) / (111320 * Math.cos((lat * Math.PI) / 180)),
  };
}
