<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { Plus, Pencil, Trash2, MapPin, PlusCircle, X } from 'lucide-vue-next';
import { api } from '../lib/api';
import MapView from '../components/MapView.vue';

const items = ref<any[]>([]);
const showForm = ref(false);
const editing = ref<number | null>(null);
const form = reactive({
  name: '',
  description: '',
  distance_km: 10,
  estimated_minutes: 30,
  waypoints: [] as Array<{ name: string; lat: number; lng: number }>,
});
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
    waypoints: [
      { name: '起点', lat: 22.5186, lng: 113.9348 },
      { name: '终点', lat: 22.5471, lng: 113.9463 },
    ],
  });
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
    waypoints: r.waypoints.map((w: any) => ({ ...w })),
  });
  error.value = '';
  showForm.value = true;
}
function addWaypoint() {
  const last = form.waypoints[form.waypoints.length - 1];
  form.waypoints.push({
    name: `途经点${form.waypoints.length + 1}`,
    lat: Number(((last?.lat || 22.54) + 0.004).toFixed(6)),
    lng: Number(((last?.lng || 113.94) + 0.004).toFixed(6)),
  });
}
function removeWaypoint(i: number) {
  if (form.waypoints.length <= 2) return;
  form.waypoints.splice(i, 1);
}
async function save() {
  error.value = '';
  try {
    if (editing.value) await api(`/routes/${editing.value}`, { method: 'PUT', body: JSON.stringify(form) });
    else await api('/routes', { method: 'POST', body: JSON.stringify(form) });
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
        <p class="text-xs text-slate-500 mt-1">配置校车行驶路线与途经站点（GCJ-02 坐标），用于路线跟踪与偏离判定</p>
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
      <div class="card w-full max-w-3xl p-6 my-4">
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
              <span class="text-xs font-medium text-slate-600 flex items-center gap-1"><MapPin :size="14" /> 途经站点 (按顺序)</span>
              <button class="text-xs text-brand-600 inline-flex items-center gap-1 hover:underline" @click="addWaypoint"><PlusCircle :size="14" /> 添加站点</button>
            </div>
            <div class="space-y-2 max-h-64 overflow-auto pr-1">
              <div v-for="(w, i) in form.waypoints" :key="i" class="flex items-center gap-2 p-2 rounded border border-slate-200 bg-slate-50">
                <span class="w-5 h-5 rounded-full bg-brand-600 text-white text-[11px] flex items-center justify-center shrink-0">{{ i + 1 }}</span>
                <input v-model="w.name" class="input py-1 px-2 flex-1" placeholder="站点名称" />
                <input v-model.number="w.lat" type="number" step="0.000001" class="input py-1 px-2 w-28" placeholder="纬度" />
                <input v-model.number="w.lng" type="number" step="0.000001" class="input py-1 px-2 w-28" placeholder="经度" />
                <button class="text-slate-400 hover:text-red-600" @click="removeWaypoint(i)"><X :size="15" /></button>
              </div>
            </div>
          </div>
          <div>
            <label class="label">路线预览</label>
            <MapView :waypoints="form.waypoints" height="410px" :zoom="13" />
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
