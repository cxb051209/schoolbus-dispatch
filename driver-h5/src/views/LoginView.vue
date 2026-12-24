<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { BusFront } from 'lucide-vue-next';
import { api, setToken } from '../lib/api';

const router = useRouter();
const username = ref('driver1');
const password = ref('123456');
const error = ref('');
const loading = ref(false);

async function submit() {
  error.value = '';
  loading.value = true;
  try {
    const data = await api<{ token: string; user: any }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username: username.value, password: password.value }),
    });
    if (data.user.role !== 'driver') {
      error.value = '请使用司机账号登录移动端';
      return;
    }
    setToken(data.token);
    router.push('/');
  } catch (e) {
    error.value = (e as Error).message;
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <div class="min-h-screen bg-white flex flex-col px-6 pt-16">
    <div class="flex items-center gap-3 mb-8">
      <div class="w-11 h-11 rounded-xl bg-brand-600 text-white flex items-center justify-center">
        <BusFront :size="24" />
      </div>
      <div>
        <h1 class="text-lg font-semibold text-slate-900">校车接送 · 司机端</h1>
        <p class="text-xs text-slate-500">扫码认定 · 路线跟踪 · 签名交单</p>
      </div>
    </div>

    <form @submit.prevent="submit" class="space-y-4">
      <div>
        <label class="block text-xs font-medium text-slate-600 mb-1.5">司机账号</label>
        <input v-model="username" class="d-input" placeholder="如 driver1" />
      </div>
      <div>
        <label class="block text-xs font-medium text-slate-600 mb-1.5">密码</label>
        <input v-model="password" type="password" class="d-input" placeholder="请输入密码" />
      </div>
      <p v-if="error" class="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{{ error }}</p>
      <button type="submit" :disabled="loading" class="d-btn-primary w-full py-3">
        {{ loading ? '登录中...' : '登录' }}
      </button>
    </form>

    <div class="mt-8 pt-6 border-t border-slate-100 text-xs text-slate-500 space-y-2">
      <div class="font-medium text-slate-700">演示司机账号（密码均为 123456）</div>
      <div class="flex flex-wrap gap-2">
        <button v-for="u in ['driver1', 'driver2', 'driver3', 'driver4']" :key="u" class="px-2.5 py-1 rounded border border-slate-200" @click="username = u; password = '123456'">{{ u }}</button>
      </div>
      <div class="pt-2"><a href="/" class="text-brand-600">前往后台管理端 →</a></div>
    </div>
  </div>
</template>
