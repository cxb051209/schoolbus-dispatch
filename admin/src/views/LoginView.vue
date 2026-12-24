<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { BusFront } from 'lucide-vue-next';
import { useAuthStore } from '../stores/auth';

const auth = useAuthStore();
const router = useRouter();
const username = ref('admin');
const password = ref('admin123');
const error = ref('');
const loading = ref(false);

async function submit() {
  error.value = '';
  loading.value = true;
  try {
    const user = await auth.login(username.value, password.value);
    if (user.role === 'driver') window.location.href = '/driver/';
    else router.push('/');
  } catch (e) {
    error.value = (e as Error).message;
  } finally {
    loading.value = false;
  }
}

function quick(u: string, p: string) {
  username.value = u;
  password.value = p;
}
</script>

<template>
  <div class="min-h-screen flex items-center justify-center bg-slate-50 p-6">
    <div class="w-full max-w-md card p-8">
      <div class="flex items-center gap-3 mb-6">
        <div class="w-10 h-10 rounded-lg bg-brand-600 text-white flex items-center justify-center">
          <BusFront :size="22" />
        </div>
        <div>
          <h1 class="text-lg font-semibold text-slate-900">校车接送任务管理系统</h1>
          <p class="text-xs text-slate-500">后台管理员 PC 操作端</p>
        </div>
      </div>
      <form @submit.prevent="submit" class="space-y-4">
        <div>
          <label class="label">账号</label>
          <input v-model="username" class="input" placeholder="请输入管理员账号" autocomplete="username" />
        </div>
        <div>
          <label class="label">密码</label>
          <input v-model="password" type="password" class="input" placeholder="请输入密码" autocomplete="current-password" />
        </div>
        <p v-if="error" class="text-sm text-red-600 bg-red-50 border border-red-200 rounded px-3 py-2">{{ error }}</p>
        <button type="submit" :disabled="loading" class="btn-primary w-full py-2.5">
          {{ loading ? '登录中...' : '登录系统' }}
        </button>
      </form>
      <div class="mt-6 pt-5 border-t border-slate-200 text-xs text-slate-500">
        <div class="font-medium text-slate-600 mb-2">演示账号</div>
        <div class="flex flex-wrap gap-2">
          <button class="px-2.5 py-1 rounded border border-slate-200 hover:bg-slate-50" @click="quick('admin', 'admin123')">管理员 admin / admin123</button>
          <button class="px-2.5 py-1 rounded border border-slate-200 hover:bg-slate-50" @click="quick('driver1', '123456')">司机 driver1 / 123456</button>
        </div>
        <div class="mt-3">
          <a href="/driver/" class="text-brand-600 hover:underline">前往司机移动端 →</a>
        </div>
      </div>
    </div>
  </div>
</template>
