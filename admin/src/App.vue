<script setup lang="ts">
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { LayoutDashboard, Bus, Users, Route, ClipboardList, Radio, BarChart3, LogOut, BusFront } from 'lucide-vue-next';
import { useAuthStore } from './stores/auth';

const auth = useAuthStore();
const route = useRoute();
const router = useRouter();

const nav = [
  { path: '/', label: '工作台', icon: LayoutDashboard },
  { path: '/tasks', label: '接送任务', icon: ClipboardList },
  { path: '/monitor', label: '运行监控', icon: Radio },
  { path: '/routes', label: '运行路线', icon: Route },
  { path: '/buses', label: '校车管理', icon: Bus },
  { path: '/drivers', label: '司机管理', icon: Users },
  { path: '/analytics', label: '任务分析', icon: BarChart3 },
];

const title = computed(() => route.meta.title || '工作台');
function logout() {
  auth.logout();
  router.push('/login');
}
</script>

<template>
  <div v-if="route.path === '/login'" class="min-h-screen">
    <router-view />
  </div>
  <div v-else class="min-h-screen flex bg-slate-50">
    <aside class="w-56 shrink-0 bg-white border-r border-slate-200 flex flex-col">
      <div class="h-16 px-5 flex items-center gap-2.5 border-b border-slate-200">
        <div class="w-8 h-8 rounded-md bg-brand-600 text-white flex items-center justify-center">
          <BusFront :size="18" />
        </div>
        <div class="leading-tight">
          <div class="text-sm font-semibold text-slate-900">校车接送管理</div>
          <div class="text-[10px] text-slate-400">后台管理端</div>
        </div>
      </div>
      <nav class="flex-1 p-3 space-y-1">
        <router-link
          v-for="item in nav"
          :key="item.path"
          :to="item.path"
          class="flex items-center gap-2.5 px-3 py-2.5 text-sm rounded-md transition-colors"
          :class="route.path === item.path ? 'bg-brand-50 text-brand-700 font-medium' : 'text-slate-600 hover:bg-slate-100'"
        >
          <component :is="item.icon" :size="17" />
          {{ item.label }}
        </router-link>
      </nav>
      <div class="p-4 border-t border-slate-200 text-xs text-slate-500 flex items-center justify-between">
        <div>
          <div class="font-medium text-slate-700">{{ auth.user?.displayName || '管理员' }}</div>
          <div class="text-[11px]">系统管理员</div>
        </div>
        <button class="p-1.5 rounded hover:bg-slate-100 text-slate-500" title="退出登录" @click="logout">
          <LogOut :size="16" />
        </button>
      </div>
    </aside>
    <div class="flex-1 min-w-0 flex flex-col">
      <header class="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between">
        <h1 class="text-base font-semibold text-slate-900">{{ title }}</h1>
        <div class="flex items-center gap-3">
          <a href="/driver/" target="_blank" class="text-xs text-brand-600 hover:underline">打开司机端 →</a>
          <span class="text-xs px-2.5 py-1 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">服务在线</span>
        </div>
      </header>
      <main class="flex-1 p-6 overflow-auto">
        <router-view />
      </main>
    </div>
  </div>
</template>
