<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { User, LogOut, ExternalLink, ShieldCheck } from 'lucide-vue-next';
import { api, clearToken } from '../lib/api';

const router = useRouter();
const user = ref<any>(null);
const logs = ref<any[]>([]);

onMounted(async () => {
  user.value = (await api('/auth/me')).user;
  logs.value = (await api('/agent/logs')).items || [];
});

function logout() {
  clearToken();
  router.push('/login');
}
</script>

<template>
  <div class="min-h-screen">
    <header class="bg-brand-600 text-white px-5 pt-6 pb-8">
      <div class="flex items-center gap-3">
        <div class="w-12 h-12 rounded-full bg-white/20 flex items-center justify-center"><User :size="24" /></div>
        <div>
          <div class="text-base font-semibold">{{ user?.displayName || '司机' }}</div>
          <div class="text-xs text-blue-100">账号 {{ user?.username }} · 司机身份</div>
        </div>
      </div>
    </header>

    <div class="p-4 -mt-4 space-y-3">
      <div class="d-card p-4 flex items-center gap-2 text-xs text-slate-600">
        <ShieldCheck :size="16" class="text-emerald-600" />
        身份已认证，仅可查看与操作分派给本人的接送任务
      </div>
      <div class="d-card p-4">
        <div class="text-xs font-semibold text-slate-700 mb-3">最近 AI 查询记录</div>
        <div v-for="l in logs.slice(0, 5)" :key="l.id" class="py-2 border-b border-slate-100 last:border-0 text-xs">
          <div class="text-slate-800">{{ l.question }}</div>
          <div class="text-slate-400 text-[11px] mt-0.5">{{ String(l.created_at).slice(5, 16) }}</div>
        </div>
        <p v-if="!logs.length" class="text-xs text-slate-400">暂无查询记录</p>
      </div>
      <a href="/" class="d-card p-4 flex items-center justify-between text-sm text-slate-700">
        <span>打开后台管理端</span><ExternalLink :size="16" class="text-slate-400" />
      </a>
      <button class="d-card p-4 w-full flex items-center justify-between text-sm text-red-600" @click="logout">
        <span>退出登录</span><LogOut :size="16" />
      </button>
    </div>
  </div>
</template>
