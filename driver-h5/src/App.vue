<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { ClipboardList, Bot, User } from 'lucide-vue-next';

const route = useRoute();
const showTab = computed(() => ['/', '/ai', '/mine'].includes(route.path));
const tabs = [
  { path: '/', label: '接送任务', icon: ClipboardList },
  { path: '/ai', label: 'AI 查询', icon: Bot },
  { path: '/mine', label: '我的', icon: User },
];
</script>

<template>
  <div class="min-h-screen bg-slate-200/70 flex justify-center">
    <div class="w-full max-w-[440px] min-h-screen bg-slate-50 flex flex-col relative border-x border-slate-200">
      <div class="flex-1 pb-16">
        <router-view />
      </div>
      <nav v-if="showTab" class="fixed bottom-0 w-full max-w-[440px] bg-white border-t border-slate-200 grid grid-cols-3 z-30">
        <router-link
          v-for="t in tabs"
          :key="t.path"
          :to="t.path"
          class="flex flex-col items-center justify-center py-2.5 text-xs gap-1"
          :class="route.path === t.path ? 'text-brand-600 font-medium' : 'text-slate-400'"
        >
          <component :is="t.icon" :size="19" />
          {{ t.label }}
        </router-link>
      </nav>
    </div>
  </div>
</template>
