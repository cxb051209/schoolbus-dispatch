<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { Plus, Pencil, Trash2, MapPin, Undo2, RotateCcw, Calculator, X } from 'lucide-vue-next';
import { api } from '../lib/api';
import MapView from '../components/MapView.vue';
import { reverseGeocode } from '../lib/tmap';

interface Waypoint {
  name: string;
  lat: number;
  lng: number;
  address?: string;
}

const items = ref<any[]>([]);
const showForm = ref(false);
const editing = ref<number | null>(null);
const form = reactive({
  name: '',
  description: '',
  distance_km: 10,
  estimated_minutes: 30,
  waypoints: [] as Waypoint[],
});
const activeIndex = ref(-1);
const picking = ref(false);
const pickStatus = ref('');
const error = ref('');

async function load() {
  items.value = (await api('/routes')).items || [];
}
onMounted(load);

function openCreate() {
  editing.value = null;
  Object.assign(form, {
    name: '',
    description: '',
    distance_km: 10,
    estimated_minutes: 30,
    waypoints: [],
  });
  activeIndex.value = -1;
  pickStatus.value = '在右侧地图依次点击起点、途经点与终点，系统自动识别地点名称与经纬度';
  error.value = '';
  showForm.value = true;
}
function openEdit(r: any) {
  editing.value = r.id;
  Object.assign(form, {
    name: r.name,
    description: r.description,
    distance_km: r.distance_km,
    estimated_minutes: r.estimated_minutes,
    waypoints: r.waypoints.map((w: any) => ({ name: w.name, lat: w.lat, lng: w.lng, address: '' })),
  });
  activeIndex.value = -1;
  pickStatus.value = '点击地图可继续追加站点，也可直接修改站点名称';
  error.value = '';
  showForm.value = true;
}

/** 点击地图拾取站点：先落点，再异步逆地理编码识别名称与地址 */
async function onMapPick(p: { lat: number; lng: number }) {
  const idx = form.waypoints.length;
  const wp: Waypoint = { name: `站点${idx + 1}`, lat: p.lat, lng: p.lng, address: '' };
  form.waypoints.push(wp);
  activeIndex.value = idx;
  pickStatus.value = `已拾取第 ${idx + 1} 个站点（${p.lat.toFixed(6)}, ${p.lng.toFixed(6)}），正在识别地点名称…`;
  picking.value = true;
  const info = await reverseGeocode(p.lat, p.lng);
  if (info && form.waypoints[idx] === wp) {
    wp.name = info.name;
    wp.address = info.address;
    pickStatus.value = `第 ${idx + 1} 个站点：${info.name}（${info.address || '详细地址不可用'}）`;
  } else if (form.waypoints[idx] === wp) {
    pickStatus.value = `已拾取第 ${idx + 1} 个站点，地点名称识别失败，可手动修改名称`;
  }
  picking.value = false;
}

function removeWaypoint(i: number) {
  form.waypoints.splice(i, 1);
  activeIndex.value = -1;
}
function undoWaypoint() {
  form.waypoints.pop();
  activeIndex.value = -1;
}
function clearWaypoints() {
  form.waypoints = [];
  activeIndex.value = -1;
  pickStatus.value = '已清空，请在地图上重新点击添加站点';
}
function estimateByWaypoints() {
  if (form.waypoints.length < 2) {
    error.value = '至少需要 2 个站点才能估算里程';
    return;
  }
  let km = 0;
  for (let i = 1; i < form.waypoints.length; i++) {
    const a = form.waypoints[i - 1];
    const b = form.waypoints[i];
    const dLat = (b.lat - a.lat) * 111;
    const dLng = (b.lng - a.lng) * 103;
    km += Math.sqrt(dLat * dLat + dLng * dLng);
  }
  form.distance_km = Number((km * 1.25).toFixed(1));
  form.estimated_minutes = Math.max(5, Math.round((form.distance_km / 25) * 60));
  error.value = '';
}
async function save() {
  error.value = '';
  if (form.waypoints.length < 2) {
    error.value = '请先在地图上点击至少 2 个站点';
    return;
  }
  try {
    const payload = {
      ...form,
      waypoints: form.waypoints.map((w) => ({ name: w.name, lat: w.lat, lng: w.lng })),
    };
    if (editing.value) await api(`/routes/${editing.value}`, { method: 'PUT', body: JSON.stringify(payload) });
    else await api('/routes', { method: 'POST', body: JSON.stringify(payload) });
    showForm.value = false;
    await load();
  } catch (e) {
    error.value = (e as Error).message;
  }
}
async function remove(id: number) {
  if (!confirm('确认删除该路线？')) return;
  try {
    await api(`/routes/${id}`, { method: 'DELETE' });
    await load();
  } catch (e) {
    alert((e as Error).message);
  }
}
</script>

<template>
  <div class="space-y-5">
    <div class="flex items-center justify-between">
      <div>
        <h2 class="text-lg font-semibold">运行路线管理</h2>
        <p class="text-xs text-slate-500 mt-1">在地图上点击拾取站点，自动识别地点名称与经纬度（GCJ-02），用于路线跟踪与偏离判定</p>
      </div>
      <button class="btn-primary" @click="openCreate"><Plus :size="16" /> 新增路线</button>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      <div v-for="r in items" :key="r.id" class="card p-4 flex flex-col">
        <div class="flex items-start justify-between">
          <div>
            <h3 class="text-sm font-semibold">{{ r.name }}</h3>
            <p class="text-xs text-slate-500 mt-1">{{ r.description }}</p>
          </div>
          <span class="badge bg-brand-50 text-brand-700">{{ r.waypoints.length }} 个站点</span>
        </div>
        <MapView :waypoints="r.waypoints" height="180px" :zoom="12" />
        <div class="flex items-center justify-between mt-3 text-xs text-slate-500">
          <span>{{ r.distance_km }} km · 约 {{ r.estimated_minutes }} 分钟</span>
          <div class="space-x-2">
            <button class="text-slate-600 hover:underline inline-flex items-center gap-1" @click="openEdit(r)"><Pencil :size="12" /> 编辑</button>
            <button class="text-red-600 hover:underline inline-flex items-center gap-1" @click="remove(r.id)"><Trash2 :size="12" /> 删除</button>
          </div>
        </div>
      </div>
    </div>

    <div v-if="showForm" class="fixed inset-0 bg-slate-900/40 flex items-center justify-center z-50 p-4 overflow-auto">
      <div class="card w-full max-w-4xl p-6 my-4">
        <h3 class="text-base font-semibold mb-4">{{ editing ? '编辑路线' : '新增路线' }}</h3>
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div class="space-y-3">
            <div><label class="label">路线名称</label><input v-model="form.name" class="input" placeholder="如 海岸城—南山实验学校线" /></div>
            <div><label class="label">路线说明</label><input v-model="form.description" class="input" /></div>
            <div class="grid grid-cols-2 gap-3">
              <div><label class="label">里程 (km)</label><input v-model.number="form.distance_km" type="number" step="0.1" class="input" /></div>
              <div><label class="label">预计用时 (分钟)</label><input v-model.number="form.estimated_minutes" type="number" class="input" /></div>
            </div>
            <div class="flex items-center justify-between pt-1">
              <span class="text-xs font-medium text-slate-600 flex items-center gap-1"><MapPin :size="14" /> 站点 (按点击顺序)</span>
              <div class="flex items-center gap-3 text-xs">
                <button class="text-slate-500 inline-flex items-center gap-1 hover:underline" @click="undoWaypoint"><Undo2 :size="13" /> 撤销</button>
                <button class="text-slate-500 inline-flex items-center gap-1 hover:underline" @click="clearWaypoints"><RotateCcw :size="13" /> 清空</button>
                <button class="text-brand-600 inline-flex items-center gap-1 hover:underline" @click="estimateByWaypoints"><Calculator :size="13" /> 估算里程</button>
              </div>
            </div>
            <p class="text-[11px] text-brand-700 bg-brand-50 rounded px-2 py-1.5 leading-relaxed">
              {{ picking ? '正在识别地点名称…' : '' }}{{ pickStatus }}
            </p>
            <div class="space-y-2 max-h-64 overflow-auto pr-1">
              <div
                v-for="(w, i) in form.waypoints"
                :key="i"
                class="p-2 rounded border cursor-pointer transition"
                :class="activeIndex === i ? 'border-brand-500 bg-brand-50/50' : 'border-slate-200 bg-slate-50'"
                @click="activeIndex = i"
              >
                <div class="flex items-center gap-2">
                  <span class="w-5 h-5 rounded-full bg-brand-600 text-white text-[11px] flex items-center justify-center shrink-0">{{ i + 1 }}</span>
                  <input v-model="w.name" class="input py-1 px-2 flex-1" placeholder="站点名称（可修改）" @click.stop />
                  <button class="text-slate-400 hover:text-red-600" @click.stop="removeWaypoint(i)"><X :size="15" /></button>
                </div>
                <div class="mt-1 pl-7 text-[11px] text-slate-500 flex flex-wrap gap-x-2">
                  <span class="font-mono">{{ w.lat.toFixed(6) }}, {{ w.lng.toFixed(6) }}</span>
                  <span v-if="w.address" class="truncate max-w-full" :title="w.address">· {{ w.address }}</span>
                </div>
              </div>
              <div v-if="!form.waypoints.length" class="text-center text-xs text-slate-400 py-10 border border-dashed border-slate-200 rounded">
                暂无站点，请在右侧地图点击添加
              </div>
            </div>
          </div>
          <div>
            <label class="label">点击地图选点</label>
            <MapView
              :waypoints="form.waypoints"
              height="410px"
              :zoom="13"
              :pickable="true"
              :active-index="activeIndex"
              @pick="onMapPick"
            />
          </div>
        </div>
        <p v-if="error" class="text-xs text-red-600 mt-3">{{ error }}</p>
        <div class="flex justify-end gap-2 mt-5">
          <button class="btn-ghost" @click="showForm = false">取消</button>
          <button class="btn-primary" @click="save">保存路线</button>
        </div>
      </div>
    </div>
  </div>
</template>
