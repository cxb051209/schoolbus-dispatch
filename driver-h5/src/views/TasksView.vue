<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { RefreshCw, ChevronRight, BusFront, Clock, MapPin } from 'lucide-vue-next';
import { api, fmtTime, STATUS } from '../lib/api';

const router = useRouter();
const tasks = ref<any[]>([]);
const tab = ref('all');
const loading = ref(false);

const tabs = [
  { key: 'all', label: '全部' },
  { key: 'pending', label: '待认定' },
  { key: 'in_progress', label: '接送中' },
  { key: 'completed', label: '已完成' },
];
const filtered = computed(() => (tab.value === 'all' ? tasks.value : tasks.value.filter((t) => t.status === tab.value)));

async function load() {
  loading.value = true;
  try {
    tasks.value = (await api('/tasks?limit=100')).items || [];
  } finally {
    loading.value = false;
  }
}
onMounted(load);
</script>

<template>
  <div class="min-h-screen">
    <header class="bg-brand-600 text-white px-5 pt-6 pb-5">
      <div class="flex items-center justify-between">
        <div>
          <h1 class="text-lg font-semibold">我的接送任务</h1>
          <p class="text-xs text-blue-100 mt-1">扫码认定 · 路线跟踪 · 手写签名</p>
        </div>
        <button class="p-2 rounded-lg bg-white/15" @click="load"><RefreshCw :size="17" :class="loading ? 'animate-spin' : ''" /></button>
      </div>
      <div class="grid grid-cols-3 gap-2 mt-4">
        <div class="bg-white/15 rounded-lg px-3 py-2">
          <div class="text-[11px] text-blue-100">待认定</div>
          <div class="text-lg font-semibold">{{ tasks.filter((t) => t.status === 'pending').length }}</div>
        </div>
        <div class="bg-white/15 rounded-lg px-3 py-2">
          <div class="text-[11px] text-blue-100">接送中</div>
          <div class="text-lg font-semibold">{{ tasks.filter((t) => t.status === 'in_progress').length }}</div>
        </div>
        <div class="bg-white/15 rounded-lg px-3 py-2">
          <div class="text-[11px] text-blue-100">已完成</div>
          <div class="text-lg font-semibold">{{ tasks.filter((t) => t.status === 'completed').length }}</div>
        </div>
      </div>
    </header>

    <div class="px-4 -mt-3">
      <div class="flex gap-1.5 bg-white p-1 rounded-lg border border-slate-200 shadow-sm">
        <button
          v-for="t in tabs"
          :key="t.key"
          class="flex-1 py-2 text-xs rounded-md transition-colors"
          :class="tab === t.key ? 'bg-brand-600 text-white font-medium' : 'text-slate-500'"
          @click="tab = t.key"
        >
          {{ t.label }}
        </button>
      </div>
    </div>

    <div class="p-4 space-y-3">
      <button
        v-for="t in filtered"
        :key="t.id"
        class="w-full text-left d-card p-4 active:bg-slate-50"
        @click="router.push(`/task/${t.id}`)"
      >
        <div class="flex items-start justify-between">
          <div class="flex items-center gap-2">
            <BusFront :size="16" class="text-brand-600" />
            <span class="text-sm font-semibold text-slate-900">{{ t.plate_no }}</span>
          </div>
          <span class="d-badge" :class="STATUS[t.status]?.cls">{{ STATUS[t.status]?.label }}</span>
        </div>
        <div class="mt-2.5 flex items-start gap-1.5 text-sm text-slate-700">
          <MapPin :size="15" class="text-slate-400 mt-0.5 shrink-0" />
          <span>{{ t.route_name }}</span>
        </div>
        <div class="mt-2 flex items-center gap-1.5 text-xs text-slate-500">
          <Clock :size="14" class="text-slate-400" />
          <span>{{ fmtTime(t.planned_start) }} ~ {{ fmtTime(t.planned_end) }} · {{ t.direction }}</span>
        </div>
        <div class="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs">
          <span class="font-mono text-slate-400">{{ t.task_no }}</span>
          <span class="text-brand-600 inline-flex items-center gap-0.5">查看详情 <ChevronRight :size="14" /></span>
        </div>
      </button>
      <p v-if="!filtered.length" class="text-center text-xs text-slate-400 py-12">暂无符合条件的任务</p>
    </div>
  </div>
</template>
