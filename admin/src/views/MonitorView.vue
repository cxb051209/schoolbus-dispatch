<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { Radio, AlertTriangle, Check } from 'lucide-vue-next';
import { api, fmtTime, STATUS } from '../lib/api';
import MapView from '../components/MapView.vue';

const running = ref<any[]>([]);
const selected = ref<any>(null);
const alarms = ref<any[]>([]);
let timer: number | undefined;

async function load() {
  const [r, a] = await Promise.all([api('/tasks?status=in_progress'), api('/alarms')]);
  running.value = r.items || [];
  alarms.value = (a.items || []).slice(0, 20);
  if (running.value.length) {
    const id = selected.value?.id && running.value.some((t) => t.id === selected.value.id) ? selected.value.id : running.value[0].id;
    selected.value = await api(`/tasks/${id}`);
  } else {
    selected.value = null;
  }
}
async function select(id: number) {
  selected.value = await api(`/tasks/${id}`);
}
async function resolve(id: number) {
  await api(`/alarms/${id}/resolve`, { method: 'POST' });
  await load();
}
onMounted(() => {
  load();
  timer = window.setInterval(load, 5000);
});
onBeforeUnmount(() => window.clearInterval(timer));
</script>

<template>
  <div class="space-y-5">
    <div class="flex items-center justify-between">
      <div>
        <h2 class="text-lg font-semibold">校车运行监控</h2>
        <p class="text-xs text-slate-500 mt-1">每 5 秒自动刷新车辆位置与路线偏离报警</p>
      </div>
      <span class="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded inline-flex items-center gap-1.5">
        <Radio :size="14" /> 自动刷新中
      </span>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-4 gap-5">
      <div class="card p-4 lg:col-span-1">
        <h3 class="text-sm font-semibold mb-3">执行中任务（{{ running.length }}）</h3>
        <div class="space-y-2">
          <button
            v-for="t in running"
            :key="t.id"
            class="w-full text-left p-3 rounded border transition-colors"
            :class="selected?.id === t.id ? 'border-brand-500 bg-brand-50' : 'border-slate-200 hover:bg-slate-50'"
            @click="select(t.id)"
          >
            <div class="flex items-center justify-between">
              <span class="text-xs font-semibold">{{ t.plate_no }}</span>
              <span class="badge" :class="STATUS[t.status]?.cls">{{ STATUS[t.status]?.label }}</span>
            </div>
            <div class="text-xs text-slate-600 mt-1">{{ t.driver_name }} · {{ t.route_name }}</div>
            <div class="text-[11px] text-slate-400 mt-1">{{ t.task_no }}</div>
          </button>
          <p v-if="!running.length" class="text-xs text-slate-400 py-8 text-center">暂无进行中的任务</p>
        </div>
      </div>

      <div class="card p-5 lg:col-span-3">
        <div class="flex items-center justify-between mb-4">
          <div>
            <h3 class="text-sm font-semibold">实时路线跟踪</h3>
            <p class="text-xs text-slate-500 mt-1">
              {{ selected ? `${selected.plate_no} · ${selected.driver_name} · ${selected.route_name}` : '请选择执行中的任务' }}
            </p>
          </div>
          <div v-if="selected?.last_position" class="text-xs text-right">
            <div>当前偏离：<span :class="selected.last_position.alarm ? 'text-red-600 font-semibold' : 'text-emerald-600'">{{ selected.last_position.deviation }} m</span></div>
            <div class="text-slate-400">上报时间 {{ fmtTime(selected.last_position.recorded_at) }}</div>
          </div>
        </div>
        <MapView
          :waypoints="selected?.waypoints || []"
          :position="selected?.last_position || null"
          :tracking="selected?.tracking || []"
          height="420px"
        />
      </div>
    </div>

    <div class="card">
      <div class="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
        <AlertTriangle :size="16" class="text-red-600" />
        <h3 class="text-sm font-semibold">路线偏离报警记录</h3>
      </div>
      <div class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead class="bg-slate-50 text-xs text-slate-500">
            <tr>
              <th class="text-left px-5 py-3 font-medium">时间</th>
              <th class="text-left px-4 py-3 font-medium">任务 / 校车 / 司机</th>
              <th class="text-left px-4 py-3 font-medium">报警内容</th>
              <th class="text-left px-4 py-3 font-medium">处理状态</th>
              <th class="text-right px-5 py-3 font-medium">操作</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr v-for="a in alarms" :key="a.id">
              <td class="px-5 py-3 text-xs text-slate-500">{{ fmtTime(a.created_at) }}</td>
              <td class="px-4 py-3 text-xs">{{ a.task_no }} · {{ a.plate_no }} · {{ a.driver_name }}</td>
              <td class="px-4 py-3 text-xs text-red-700">{{ a.message }}</td>
              <td class="px-4 py-3">
                <span class="badge" :class="a.resolved ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'">
                  {{ a.resolved ? '已处理' : '待处理' }}
                </span>
              </td>
              <td class="px-5 py-3 text-right">
                <button v-if="!a.resolved" class="text-xs text-brand-600 inline-flex items-center gap-1 hover:underline" @click="resolve(a.id)">
                  <Check :size="13" /> 标记已处理
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>
