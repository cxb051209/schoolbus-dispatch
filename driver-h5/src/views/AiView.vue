<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { Bot, Send, Sparkles, Wrench, User } from 'lucide-vue-next';
import { api, STATUS } from '../lib/api';

const input = ref('');
const busy = ref(false);
const messages = ref<Array<{ role: 'user' | 'ai'; text: string; tasks?: any[]; toolCalls?: any[]; mode?: string }>>([]);
const quick = [
  '我有哪些待认定的任务？',
  '查询我所有的接送任务',
  '我已经完成了哪些任务？',
  '我有哪些路线偏离报警？',
  '统计我的任务完成情况',
];

onMounted(() => {
  messages.value.push({
    role: 'ai',
    text: '你好，我是校车接送任务智能查询助手。我可以通过数据库 Agent 查询你本人的接送任务、路线与偏离报警，试试下面的问题吧。',
  });
});

async function ask(q?: string) {
  const question = (q || input.value).trim();
  if (!question || busy.value) return;
  input.value = '';
  messages.value.push({ role: 'user', text: question });
  busy.value = true;
  try {
    const res = await api('/agent/query', { method: 'POST', body: JSON.stringify({ question }) });
    messages.value.push({
      role: 'ai',
      text: res.answer,
      tasks: res.tasks || [],
      toolCalls: res.toolCalls || [],
      mode: res.mode,
    });
  } catch (e) {
    messages.value.push({ role: 'ai', text: '查询失败：' + (e as Error).message });
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="min-h-screen flex flex-col">
    <header class="bg-brand-600 text-white px-4 pt-5 pb-4">
      <div class="flex items-center gap-2">
        <Bot :size="20" />
        <div>
          <h1 class="text-sm font-semibold">AI 智能查询</h1>
          <p class="text-[11px] text-blue-100">大模型 Agent 调用数据库 API 查询本人任务</p>
        </div>
      </div>
    </header>

    <div class="flex-1 p-4 space-y-4 overflow-auto">
      <div v-for="(m, i) in messages" :key="i" class="flex gap-2" :class="m.role === 'user' ? 'justify-end' : 'justify-start'">
        <div v-if="m.role === 'ai'" class="w-7 h-7 rounded-full bg-brand-600 text-white flex items-center justify-center shrink-0 mt-0.5">
          <Bot :size="15" />
        </div>
        <div class="max-w-[82%] space-y-2">
          <div
            class="px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-line rounded-xl"
            :class="m.role === 'user' ? 'bg-brand-600 text-white rounded-tr-sm' : 'bg-white border border-slate-200 text-slate-700 rounded-tl-sm'"
          >
            {{ m.text }}
          </div>

          <div v-if="m.toolCalls?.length" class="flex flex-wrap gap-1 items-center">
            <span class="text-[10px] text-slate-400 inline-flex items-center gap-1"><Wrench :size="11" /> Agent 调用：</span>
            <span v-for="(tc, j) in m.toolCalls" :key="j" class="text-[10px] px-1.5 py-0.5 rounded bg-slate-200 text-slate-600 font-mono">
              {{ tc.endpoint }}
            </span>
          </div>

          <button
            v-for="t in (m.tasks || []).slice(0, 5)"
            :key="t.id"
            class="w-full text-left d-card p-3 text-xs"
            @click="$router.push(`/task/${t.id}`)"
          >
            <div class="flex items-center justify-between">
              <span class="font-mono font-semibold text-slate-800">{{ t.task_no }}</span>
              <span class="d-badge" :class="STATUS[t.status]?.cls">{{ STATUS[t.status]?.label }}</span>
            </div>
            <div class="text-slate-600 mt-1">{{ t.route_name }} · {{ t.plate_no }}</div>
            <div class="text-slate-400 mt-0.5">{{ String(t.planned_start || '').slice(5, 16) }} ~ {{ String(t.planned_end || '').slice(11, 16) }}</div>
          </button>
        </div>
        <div v-if="m.role === 'user'" class="w-7 h-7 rounded-full bg-slate-300 text-slate-600 flex items-center justify-center shrink-0 mt-0.5">
          <User :size="15" />
        </div>
      </div>

      <div v-if="messages.length === 1" class="pt-2">
        <div class="text-[11px] text-slate-400 mb-2 flex items-center gap-1"><Sparkles :size="13" /> 快捷提问</div>
        <div class="flex flex-wrap gap-2">
          <button v-for="q in quick" :key="q" class="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-full text-slate-600 active:bg-brand-50" @click="ask(q)">
            {{ q }}
          </button>
        </div>
      </div>
    </div>

    <div class="p-3 bg-white border-t border-slate-200 flex gap-2">
      <input v-model="input" class="d-input flex-1" placeholder="输入问题，如：我有哪些待认定任务？" @keyup.enter="ask()" />
      <button class="d-btn-primary px-3" :disabled="busy" @click="ask()"><Send :size="16" /></button>
    </div>
  </div>
</template>
