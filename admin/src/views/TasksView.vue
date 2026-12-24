<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { Plus, Search, Eye, X, Ban } from 'lucide-vue-next';
import { api, fmtTime, STATUS } from '../lib/api';
import MapView from '../components/MapView.vue';

const items = ref<any[]>([]);
const buses = ref<any[]>([]);
const drivers = ref<any[]>([]);
const routes = ref<any[]>([]);
const filter = reactive({ status: 'all', keyword: '', driver_id: '' });
const showForm = ref(false);
const detail = ref<any>(null);
const error = ref('');
const form = reactive({
  bus_id: 1,
  driver_id: 1,
  route_id: 1,
  direction: '接学生',
  planned_start: '',
  planned_end: '',
  notes: '',
});

function localDateTime(offsetMin = 0) {
  const d = new Date(Date.now() + offsetMin * 60000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
function toSql(v: string) {
  return v.replace('T', ' ') + ':00';
}

async function load() {
  const q = new URLSearchParams();
  if (filter.status !== 'all') q.set('status', filter.status);
  if (filter.keyword) q.set('keyword', filter.keyword);
  if (filter.driver_id) q.set('driver_id', filter.driver_id);
  items.value = (await api(`/tasks?${q.toString()}`)).items || [];
}
onMounted(async () => {
  const [b, d, r] = await Promise.all([api('/buses'), api('/drivers'), api('/routes')]);
  buses.value = b.items || [];
  drivers.value = d.items || [];
  routes.value = r.items || [];
  await load();
});

function openCreate() {
  Object.assign(form, {
    bus_id: buses.value[0]?.id || 1,
    driver_id: drivers.value[0]?.id || 1,
    route_id: routes.value[0]?.id || 1,
    direction: '接学生',
    planned_start: localDateTime(30),
    planned_end: localDateTime(90),
    notes: '',
  });
  error.value = '';
  showForm.value = true;
}
async function save() {
  error.value = '';
  try {
    await api('/tasks', {
      method: 'POST',
      body: JSON.stringify({ ...form, planned_start: toSql(form.planned_start), planned_end: toSql(form.planned_end) }),
    });
    showForm.value = false;
    await load();
  } catch (e) {
    error.value = (e as Error).message;
  }
}
async function openDetail(id: number) {
  detail.value = await api(`/tasks/${id}`);
}
async function cancelTask(id: number) {
  if (!confirm('确认取消该待认定任务？')) return;
  await api(`/tasks/${id}/cancel`, { method: 'POST' });
  await load();
  if (detail.value?.id === id) await openDetail(id);
}
</script>

<template>
  <div class="space-y-5">
    <div class="flex items-center justify-between">
      <div>
        <h2 class="text-lg font-semibold">接送任务管理</h2>
        <p class="text-xs text-slate-500 mt-1">创建任务并分派校车、司机与运行路线，查看任务执行全过程</p>
      </div>
      <button class="btn-primary" @click="openCreate"><Plus :size="16" /> 创建接送任务</button>
    </div>

    <div class="card p-4 flex flex-wrap items-center gap-3">
      <div class="relative w-64">
        <Search :size="15" class="absolute left-3 top-2.5 text-slate-400" />
        <input v-model="filter.keyword" class="input pl-9" placeholder="搜索任务编号/车牌/司机/路线" @keyup.enter="load" />
      </div>
      <select v-model="filter.status" class="input w-36" @change="load">
        <option value="all">全部状态</option>
        <option value="pending">待认定</option>
        <option value="in_progress">接送中</option>
        <option value="completed">已完成</option>
        <option value="cancelled">已取消</option>
      </select>
      <select v-model="filter.driver_id" class="input w-36" @change="load">
        <option value="">全部司机</option>
        <option v-for="d in drivers" :key="d.id" :value="d.id">{{ d.name }}</option>
      </select>
      <button class="btn-ghost" @click="load">查询</button>
      <span class="ml-auto text-xs text-slate-500">共 {{ items.length }} 条任务</span>
    </div>

    <div class="card overflow-hidden">
      <div class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead class="bg-slate-50 text-xs text-slate-500">
            <tr>
              <th class="text-left px-5 py-3 font-medium">任务编号</th>
              <th class="text-left px-4 py-3 font-medium">运行路线</th>
              <th class="text-left px-4 py-3 font-medium">校车</th>
              <th class="text-left px-4 py-3 font-medium">司机</th>
              <th class="text-left px-4 py-3 font-medium">计划起止时间</th>
              <th class="text-left px-4 py-3 font-medium">偏离</th>
              <th class="text-left px-4 py-3 font-medium">状态</th>
              <th class="text-right px-5 py-3 font-medium">操作</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr v-for="t in items" :key="t.id" class="hover:bg-slate-50">
              <td class="px-5 py-3 font-mono text-xs">{{ t.task_no }}</td>
              <td class="px-4 py-3">{{ t.route_name }}<span class="ml-1.5 text-[11px] text-slate-400">{{ t.direction }}</span></td>
              <td class="px-4 py-3">{{ t.plate_no }}</td>
              <td class="px-4 py-3">{{ t.driver_name }}</td>
              <td class="px-4 py-3 text-xs text-slate-500">{{ fmtTime(t.planned_start) }} ~ {{ fmtTime(t.planned_end) }}</td>
              <td class="px-4 py-3">
                <span v-if="t.deviation_count" class="text-red-600 font-medium">{{ t.deviation_count }} 次</span>
                <span v-else class="text-slate-400">0</span>
              </td>
              <td class="px-4 py-3"><span class="badge" :class="STATUS[t.status]?.cls">{{ STATUS[t.status]?.label }}</span></td>
              <td class="px-5 py-3 text-right space-x-2">
                <button class="text-brand-600 text-xs inline-flex items-center gap-1 hover:underline" @click="openDetail(t.id)"><Eye :size="13" /> 详情</button>
                <button v-if="t.status === 'pending'" class="text-red-600 text-xs inline-flex items-center gap-1 hover:underline" @click="cancelTask(t.id)"><Ban :size="13" /> 取消</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- 创建任务 -->
    <div v-if="showForm" class="fixed inset-0 bg-slate-900/40 flex items-center justify-center z-50 p-4">
      <div class="card w-full max-w-lg p-6">
        <h3 class="text-base font-semibold mb-4">创建校车接送任务</h3>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="label">接送校车</label>
            <select v-model.number="form.bus_id" class="input">
              <option v-for="b in buses" :key="b.id" :value="b.id">{{ b.plate_no }}（{{ b.status === 'normal' ? '正常' : '维修中' }}）</option>
            </select>
          </div>
          <div>
            <label class="label">指派司机</label>
            <select v-model.number="form.driver_id" class="input">
              <option v-for="d in drivers" :key="d.id" :value="d.id">{{ d.name }} · {{ d.employee_no }}</option>
            </select>
          </div>
          <div class="col-span-2">
            <label class="label">运行路线</label>
            <select v-model.number="form.route_id" class="input">
              <option v-for="r in routes" :key="r.id" :value="r.id">{{ r.name }}（{{ r.distance_km }}km / {{ r.waypoints.length }}站）</option>
            </select>
          </div>
          <div>
            <label class="label">任务类型</label>
            <select v-model="form.direction" class="input"><option>接学生</option><option>送学生</option></select>
          </div>
          <div><label class="label">备注</label><input v-model="form.notes" class="input" placeholder="可选" /></div>
          <div><label class="label">起始时间</label><input v-model="form.planned_start" type="datetime-local" class="input" /></div>
          <div><label class="label">结束时间</label><input v-model="form.planned_end" type="datetime-local" class="input" /></div>
        </div>
        <p v-if="error" class="text-xs text-red-600 mt-3">{{ error }}</p>
        <div class="flex justify-end gap-2 mt-6">
          <button class="btn-ghost" @click="showForm = false">取消</button>
          <button class="btn-primary" @click="save">创建并分派</button>
        </div>
      </div>
    </div>

    <!-- 任务详情抽屉 -->
    <div v-if="detail" class="fixed inset-0 bg-slate-900/40 flex justify-end z-50">
      <div class="w-full max-w-2xl bg-white h-full overflow-auto p-6">
        <div class="flex items-center justify-between mb-5">
          <div>
            <h3 class="text-base font-semibold">{{ detail.task_no }} · {{ detail.route_name }}</h3>
            <p class="text-xs text-slate-500 mt-1">{{ detail.plate_no }} / {{ detail.driver_name }} / {{ detail.direction }}</p>
          </div>
          <button class="p-1.5 rounded hover:bg-slate-100" @click="detail = null"><X :size="18" /></button>
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5 text-xs">
          <div class="p-3 rounded border border-slate-200"><div class="text-slate-400">状态</div><div class="mt-1 font-semibold">{{ STATUS[detail.status]?.label }}</div></div>
          <div class="p-3 rounded border border-slate-200"><div class="text-slate-400">计划开始</div><div class="mt-1">{{ fmtTime(detail.planned_start) }}</div></div>
          <div class="p-3 rounded border border-slate-200"><div class="text-slate-400">扫码认定</div><div class="mt-1">{{ fmtTime(detail.verified_at) }}</div></div>
          <div class="p-3 rounded border border-slate-200"><div class="text-slate-400">完成时间</div><div class="mt-1">{{ fmtTime(detail.completed_at) }}</div></div>
        </div>
        <MapView :waypoints="detail.waypoints || []" :position="detail.last_position || null" :tracking="detail.tracking || []" height="300px" />
        <div class="mt-5">
          <h4 class="text-sm font-semibold mb-2">偏离报警（{{ (detail.alarms || []).length }}）</h4>
          <div v-for="a in detail.alarms || []" :key="a.id" class="text-xs p-2.5 rounded border border-red-100 bg-red-50 mb-2 text-red-700">
            {{ a.created_at }} · {{ a.message }}
          </div>
          <p v-if="!(detail.alarms || []).length" class="text-xs text-slate-400">本次任务无偏离报警</p>
        </div>
        <div v-if="detail.signature_data" class="mt-5">
          <h4 class="text-sm font-semibold mb-2">司机手写签名</h4>
          <img :src="detail.signature_data" alt="司机签名" class="border border-slate-200 rounded max-h-36 bg-white" />
        </div>
        <div v-if="detail.status === 'pending'" class="mt-6">
          <button class="btn-danger" @click="cancelTask(detail.id)">取消任务</button>
        </div>
      </div>
    </div>
  </div>
</template>
