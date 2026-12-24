<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { api, fmtTime } from '../lib/api';

const s = ref<any>({});
onMounted(async () => {
  s.value = await api('/tasks/analytics/summary');
});

function pct(v: number, total: number) {
  return total ? Math.round((v / total) * 100) : 0;
}
</script>

<template>
  <div class="space-y-6">
    <div>
      <h2 class="text-lg font-semibold">任务统计分析</h2>
      <p class="text-xs text-slate-500 mt-1">基于数据库实时统计任务完成情况、司机绩效、路线负载与偏离报警</p>
    </div>

    <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
      <div class="card p-5">
        <div class="text-xs text-slate-500">任务总数</div>
        <div class="text-3xl font-semibold mt-2">{{ s.total ?? 0 }}</div>
        <div class="text-xs text-slate-400 mt-1">已完成 {{ s.completed ?? 0 }} / 进行中 {{ s.in_progress ?? 0 }}</div>
      </div>
      <div class="card p-5">
        <div class="text-xs text-slate-500">任务完成率</div>
        <div class="text-3xl font-semibold mt-2 text-emerald-600">{{ s.completion_rate ?? 0 }}%</div>
        <div class="h-1.5 bg-slate-100 rounded mt-3"><div class="h-full bg-emerald-500 rounded" :style="{ width: (s.completion_rate || 0) + '%' }"></div></div>
      </div>
      <div class="card p-5">
        <div class="text-xs text-slate-500">累计偏离报警</div>
        <div class="text-3xl font-semibold mt-2 text-red-600">{{ s.alarm_total ?? 0 }}</div>
        <div class="text-xs text-slate-400 mt-1">阈值 80 米触发</div>
      </div>
      <div class="card p-5">
        <div class="text-xs text-slate-500">资源规模</div>
        <div class="text-3xl font-semibold mt-2">{{ s.bus_total ?? 0 }} / {{ s.driver_total ?? 0 }}</div>
        <div class="text-xs text-slate-400 mt-1">校车 {{ s.bus_total ?? 0 }} 辆 · 司机 {{ s.driver_total ?? 0 }} 名 · 路线 {{ s.route_total ?? 0 }} 条</div>
      </div>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <div class="card p-5">
        <h3 class="text-sm font-semibold mb-4">司机任务完成对比</h3>
        <div class="space-y-4">
          <div v-for="d in s.by_driver || []" :key="d.name">
            <div class="flex justify-between text-xs mb-1.5">
              <span class="font-medium">{{ d.name }}</span>
              <span class="text-slate-500">完成 {{ d.completed || 0 }} / {{ d.total }} · 偏离 {{ d.deviations || 0 }}</span>
            </div>
            <div class="h-2.5 bg-slate-100 rounded overflow-hidden flex">
              <div class="bg-brand-600 h-full" :style="{ width: pct(d.completed || 0, Math.max(d.total, 1)) + '%' }"></div>
            </div>
          </div>
        </div>
      </div>
      <div class="card p-5">
        <h3 class="text-sm font-semibold mb-4">路线任务分布</h3>
        <div class="space-y-4">
          <div v-for="r in s.by_route || []" :key="r.name">
            <div class="flex justify-between text-xs mb-1.5">
              <span class="font-medium">{{ r.name }}</span>
              <span class="text-slate-500">{{ r.total }} 次 · 偏离 {{ r.deviations || 0 }}</span>
            </div>
            <div class="h-2.5 bg-slate-100 rounded overflow-hidden flex">
              <div class="bg-teal-500 h-full" :style="{ width: pct(r.total, Math.max(s.total, 1)) + '%' }"></div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="px-5 py-4 border-b border-slate-200">
        <h3 class="text-sm font-semibold">最近偏离明细</h3>
      </div>
      <div class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead class="bg-slate-50 text-xs text-slate-500">
            <tr>
              <th class="text-left px-5 py-3 font-medium">时间</th>
              <th class="text-left px-4 py-3 font-medium">任务</th>
              <th class="text-left px-4 py-3 font-medium">司机 / 校车</th>
              <th class="text-left px-4 py-3 font-medium">偏离距离</th>
              <th class="text-left px-4 py-3 font-medium">说明</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr v-for="a in s.recent_alarms || []" :key="a.id">
              <td class="px-5 py-3 text-xs text-slate-500">{{ fmtTime(a.created_at) }}</td>
              <td class="px-4 py-3 text-xs font-mono">{{ a.task_no }}</td>
              <td class="px-4 py-3 text-xs">{{ a.driver_name }} / {{ a.plate_no }}</td>
              <td class="px-4 py-3 text-xs text-red-600 font-medium">{{ a.distance_m }} m</td>
              <td class="px-4 py-3 text-xs text-slate-600">{{ a.message }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>
