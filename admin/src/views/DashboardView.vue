<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { ClipboardList, CheckCircle2, AlertTriangle, Bus, Users, Route } from 'lucide-vue-next';
import { api, fmtTime, STATUS } from '../lib/api';
import MapView from '../components/MapView.vue';

const summary = ref<any>({});
const tasks = ref<any[]>([]);
const activeTask = ref<any>(null);
const loading = ref(true);

async function load() {
  loading.value = true;
  try {
    const [s, t] = await Promise.all([api('/tasks/analytics/summary'), api('/tasks?limit=10')]);
    summary.value = s;
    tasks.value = t.items || [];
    const detail = await api('/tasks?status=in_progress&limit=1');
    if (detail.items?.[0]) activeTask.value = await api(`/tasks/${detail.items[0].id}`);
  } finally {
    loading.value = false;
  }
}
onMounted(load);
</script>

<template>
  <div class="space-y-6">
    <div class="flex items-center justify-between">
      <div>
        <h2 class="text-lg font-semibold text-slate-900">运行总览</h2>
        <p class="text-xs text-slate-500 mt-1">实时掌握校车接送任务、车辆位置与路线偏离情况</p>
      </div>
      <button class="btn-ghost" @click="load">刷新数据</button>
    </div>

    <div class="grid grid-cols-2 lg:grid-cols-6 gap-4">
      <div class="card p-4">
        <div class="flex items-center justify-between text-xs text-slate-500"><span>任务总数</span><ClipboardList :size="16" class="text-brand-600" /></div>
        <div class="text-2xl font-semibold mt-2">{{ summary.total ?? 0 }}</div>
      </div>
      <div class="card p-4">
        <div class="flex items-center justify-between text-xs text-slate-500"><span>待认定</span><ClipboardList :size="16" class="text-amber-500" /></div>
        <div class="text-2xl font-semibold mt-2 text-amber-600">{{ summary.pending ?? 0 }}</div>
      </div>
      <div class="card p-4">
        <div class="flex items-center justify-between text-xs text-slate-500"><span>接送中</span><Route :size="16" class="text-blue-600" /></div>
        <div class="text-2xl font-semibold mt-2 text-blue-600">{{ summary.in_progress ?? 0 }}</div>
      </div>
      <div class="card p-4">
        <div class="flex items-center justify-between text-xs text-slate-500"><span>已完成</span><CheckCircle2 :size="16" class="text-emerald-600" /></div>
        <div class="text-2xl font-semibold mt-2 text-emerald-600">{{ summary.completed ?? 0 }}</div>
      </div>
      <div class="card p-4">
        <div class="flex items-center justify-between text-xs text-slate-500"><span>偏离报警</span><AlertTriangle :size="16" class="text-red-600" /></div>
        <div class="text-2xl font-semibold mt-2 text-red-600">{{ summary.alarm_total ?? 0 }}</div>
      </div>
      <div class="card p-4">
        <div class="flex items-center justify-between text-xs text-slate-500"><span>校车 / 司机</span><Bus :size="16" class="text-slate-500" /></div>
        <div class="text-2xl font-semibold mt-2">{{ summary.bus_total ?? 0 }} <span class="text-slate-300">/</span> {{ summary.driver_total ?? 0 }}</div>
      </div>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-3 gap-5">
      <div class="card p-5 lg:col-span-2">
        <div class="flex items-center justify-between mb-4">
          <div>
            <h3 class="text-sm font-semibold">校车路线运行跟踪</h3>
            <p class="text-xs text-slate-500 mt-0.5">
              {{ activeTask ? `${activeTask.task_no} · ${activeTask.plate_no} · ${activeTask.driver_name} · ${activeTask.route_name}` : '当前没有进行中的任务' }}
            </p>
          </div>
          <router-link to="/monitor" class="text-xs text-brand-600 hover:underline">进入运行监控 →</router-link>
        </div>
        <MapView
          :waypoints="activeTask?.waypoints || []"
          :position="activeTask?.last_position || null"
          :tracking="activeTask?.tracking || []"
          height="340px"
        />
      </div>

      <div class="card p-5">
        <h3 class="text-sm font-semibold mb-4">最近偏离报警</h3>
        <div class="space-y-3">
          <div v-for="a in (summary.recent_alarms || []).slice(0, 5)" :key="a.id" class="p-3 rounded border border-red-100 bg-red-50/60">
            <div class="flex items-center justify-between">
              <span class="text-xs font-semibold text-red-700">{{ a.plate_no }} · {{ a.driver_name }}</span>
              <span class="text-[11px] text-red-500">{{ fmtTime(a.created_at) }}</span>
            </div>
            <p class="text-xs text-slate-700 mt-1">{{ a.message }}</p>
          </div>
          <p v-if="!(summary.recent_alarms || []).length" class="text-xs text-slate-400 py-8 text-center">暂无偏离报警</p>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
        <h3 class="text-sm font-semibold">最新接送任务</h3>
        <router-link to="/tasks" class="text-xs text-brand-600 hover:underline">查看全部 →</router-link>
      </div>
      <div class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead class="bg-slate-50 text-xs text-slate-500">
            <tr>
              <th class="text-left px-5 py-3 font-medium">任务编号</th>
              <th class="text-left px-4 py-3 font-medium">运行路线</th>
              <th class="text-left px-4 py-3 font-medium">校车 / 司机</th>
              <th class="text-left px-4 py-3 font-medium">计划时间</th>
              <th class="text-left px-4 py-3 font-medium">状态</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr v-for="t in tasks.slice(0, 8)" :key="t.id" class="hover:bg-slate-50">
              <td class="px-5 py-3 font-mono text-xs">{{ t.task_no }}</td>
              <td class="px-4 py-3">{{ t.route_name }}</td>
              <td class="px-4 py-3">{{ t.plate_no }} / {{ t.driver_name }}</td>
              <td class="px-4 py-3 text-xs text-slate-500">{{ fmtTime(t.planned_start) }} ~ {{ fmtTime(t.planned_end) }}</td>
              <td class="px-4 py-3"><span class="badge" :class="STATUS[t.status]?.cls">{{ STATUS[t.status]?.label }}</span></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>
