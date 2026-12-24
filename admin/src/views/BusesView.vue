<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { Plus, QrCode, Pencil, Trash2 } from 'lucide-vue-next';
import { api } from '../lib/api';

const items = ref<any[]>([]);
const showForm = ref(false);
const editing = ref<number | null>(null);
const form = reactive({ plate_no: '', model: '', capacity: 40, status: 'normal' });
const qr = ref<{ qr: string; qrToken: string; plateNo: string } | null>(null);
const error = ref('');

async function load() {
  items.value = (await api('/buses')).items || [];
}
onMounted(load);

function openCreate() {
  editing.value = null;
  Object.assign(form, { plate_no: '', model: '', capacity: 40, status: 'normal' });
  error.value = '';
  showForm.value = true;
}
function openEdit(b: any) {
  editing.value = b.id;
  Object.assign(form, { plate_no: b.plate_no, model: b.model, capacity: b.capacity, status: b.status });
  error.value = '';
  showForm.value = true;
}
async function save() {
  error.value = '';
  try {
    if (editing.value) await api(`/buses/${editing.value}`, { method: 'PUT', body: JSON.stringify(form) });
    else await api('/buses', { method: 'POST', body: JSON.stringify(form) });
    showForm.value = false;
    await load();
  } catch (e) {
    error.value = (e as Error).message;
  }
}
async function remove(id: number) {
  if (!confirm('确认删除该车辆？')) return;
  try {
    await api(`/buses/${id}`, { method: 'DELETE' });
    await load();
  } catch (e) {
    alert((e as Error).message);
  }
}
async function showQr(id: number) {
  qr.value = await api(`/buses/${id}/qr`);
}
</script>

<template>
  <div class="space-y-5">
    <div class="flex items-center justify-between">
      <div>
        <h2 class="text-lg font-semibold">校车管理</h2>
        <p class="text-xs text-slate-500 mt-1">维护校车档案与车载二维码，司机扫码认定任务时校验</p>
      </div>
      <button class="btn-primary" @click="openCreate"><Plus :size="16" /> 新增校车</button>
    </div>

    <div class="card overflow-hidden">
      <table class="w-full text-sm">
        <thead class="bg-slate-50 text-xs text-slate-500">
          <tr>
            <th class="text-left px-5 py-3 font-medium">车牌号</th>
            <th class="text-left px-4 py-3 font-medium">车型</th>
            <th class="text-left px-4 py-3 font-medium">核载人数</th>
            <th class="text-left px-4 py-3 font-medium">二维码标识</th>
            <th class="text-left px-4 py-3 font-medium">状态</th>
            <th class="text-left px-4 py-3 font-medium">执行中任务</th>
            <th class="text-right px-5 py-3 font-medium">操作</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100">
          <tr v-for="b in items" :key="b.id" class="hover:bg-slate-50">
            <td class="px-5 py-3 font-medium">{{ b.plate_no }}</td>
            <td class="px-4 py-3">{{ b.model }}</td>
            <td class="px-4 py-3">{{ b.capacity }} 人</td>
            <td class="px-4 py-3 font-mono text-xs text-slate-500">{{ b.qr_token }}</td>
            <td class="px-4 py-3">
              <span class="badge" :class="b.status === 'normal' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'">
                {{ b.status === 'normal' ? '正常' : '维修中' }}
              </span>
            </td>
            <td class="px-4 py-3">{{ b.active_tasks }}</td>
            <td class="px-5 py-3 text-right space-x-2">
              <button class="text-brand-600 text-xs inline-flex items-center gap-1 hover:underline" @click="showQr(b.id)"><QrCode :size="14" /> 二维码</button>
              <button class="text-slate-600 text-xs inline-flex items-center gap-1 hover:underline" @click="openEdit(b)"><Pencil :size="13" /> 编辑</button>
              <button class="text-red-600 text-xs inline-flex items-center gap-1 hover:underline" @click="remove(b.id)"><Trash2 :size="13" /> 删除</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- 新增/编辑弹窗 -->
    <div v-if="showForm" class="fixed inset-0 bg-slate-900/40 flex items-center justify-center z-50 p-4">
      <div class="card w-full max-w-md p-6">
        <h3 class="text-base font-semibold mb-4">{{ editing ? '编辑校车' : '新增校车' }}</h3>
        <div class="space-y-3">
          <div><label class="label">车牌号</label><input v-model="form.plate_no" class="input" placeholder="如 粤B·D2105" /></div>
          <div><label class="label">车型</label><input v-model="form.model" class="input" placeholder="如 宇通 ZK6108" /></div>
          <div class="grid grid-cols-2 gap-3">
            <div><label class="label">核载人数</label><input v-model.number="form.capacity" type="number" class="input" /></div>
            <div>
              <label class="label">状态</label>
              <select v-model="form.status" class="input"><option value="normal">正常</option><option value="maintenance">维修中</option></select>
            </div>
          </div>
        </div>
        <p v-if="error" class="text-xs text-red-600 mt-3">{{ error }}</p>
        <div class="flex justify-end gap-2 mt-6">
          <button class="btn-ghost" @click="showForm = false">取消</button>
          <button class="btn-primary" @click="save">保存</button>
        </div>
      </div>
    </div>

    <!-- 二维码弹窗 -->
    <div v-if="qr" class="fixed inset-0 bg-slate-900/40 flex items-center justify-center z-50 p-4">
      <div class="card w-full max-w-xs p-6 text-center">
        <h3 class="text-base font-semibold">{{ qr.plateNo }} · 车载二维码</h3>
        <img :src="qr.qr" alt="校车二维码" class="mx-auto my-4 w-52 h-52 border border-slate-200 rounded p-2" />
        <p class="font-mono text-xs text-slate-500">{{ qr.qrToken }}</p>
        <p class="text-xs text-slate-400 mt-2">司机扫码后与任务分配车辆比对完成认定</p>
        <button class="btn-primary w-full mt-5" @click="qr = null">关闭</button>
      </div>
    </div>
  </div>
</template>
