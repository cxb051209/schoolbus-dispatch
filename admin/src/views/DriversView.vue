<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { Plus, Pencil, Trash2 } from 'lucide-vue-next';
import { api } from '../lib/api';

const items = ref<any[]>([]);
const showForm = ref(false);
const editing = ref<number | null>(null);
const form = reactive({ name: '', phone: '', license_no: '', employee_no: '', status: 'active', username: '', password: '' });
const error = ref('');

async function load() {
  items.value = (await api('/drivers')).items || [];
}
onMounted(load);

function openCreate() {
  editing.value = null;
  Object.assign(form, { name: '', phone: '', license_no: '', employee_no: '', status: 'active', username: '', password: '123456' });
  error.value = '';
  showForm.value = true;
}
function openEdit(d: any) {
  editing.value = d.id;
  Object.assign(form, { name: d.name, phone: d.phone, license_no: d.license_no, employee_no: d.employee_no, status: d.status, username: d.username || '', password: '' });
  error.value = '';
  showForm.value = true;
}
async function save() {
  error.value = '';
  if (editing.value && form.status === 'inactive') {
    const old = items.value.find((d) => d.id === editing.value);
    if (old && old.status === 'active'
      && !confirm('停用后该司机将立即无法登录，已登录会话失效，且不能再分派新任务；历史任务记录保留。确认停用？')) {
      return;
    }
  }
  try {
    if (editing.value) {
      await api(`/drivers/${editing.value}`, { method: 'PUT', body: JSON.stringify(form) });
    } else {
      await api('/drivers', { method: 'POST', body: JSON.stringify(form) });
    }
    showForm.value = false;
    await load();
  } catch (e) {
    error.value = (e as Error).message;
  }
}
async function remove(id: number) {
  if (!confirm('确认删除该司机及其登录账号？')) return;
  try {
    await api(`/drivers/${id}`, { method: 'DELETE' });
    await load();
  } catch (e) {
    alert((e as Error).message);
  }
}
</script>

<template>
  <div class="space-y-5">
    <div class="flex items-center justify-between">
      <div>
        <h2 class="text-lg font-semibold">司机管理</h2>
        <p class="text-xs text-slate-500 mt-1">维护司机档案与移动端登录账号，新司机创建后自动生成登录账号</p>
      </div>
      <button class="btn-primary" @click="openCreate"><Plus :size="16" /> 新增司机</button>
    </div>

    <div class="card overflow-hidden">
      <table class="w-full text-sm">
        <thead class="bg-slate-50 text-xs text-slate-500">
          <tr>
            <th class="text-left px-5 py-3 font-medium">姓名</th>
            <th class="text-left px-4 py-3 font-medium">工号</th>
            <th class="text-left px-4 py-3 font-medium">联系电话</th>
            <th class="text-left px-4 py-3 font-medium">驾驶证号</th>
            <th class="text-left px-4 py-3 font-medium">登录账号</th>
            <th class="text-left px-4 py-3 font-medium">任务 / 完成</th>
            <th class="text-left px-4 py-3 font-medium">状态</th>
            <th class="text-right px-5 py-3 font-medium">操作</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100">
          <tr v-for="d in items" :key="d.id" class="hover:bg-slate-50">
            <td class="px-5 py-3 font-medium">{{ d.name }}</td>
            <td class="px-4 py-3 font-mono text-xs">{{ d.employee_no }}</td>
            <td class="px-4 py-3">{{ d.phone }}</td>
            <td class="px-4 py-3 font-mono text-xs text-slate-500">{{ d.license_no }}</td>
            <td class="px-4 py-3 text-xs">{{ d.username || '—' }}</td>
            <td class="px-4 py-3">{{ d.task_count }} / {{ d.completed_count }}</td>
            <td class="px-4 py-3">
              <span class="badge" :class="d.status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'">
                {{ d.status === 'active' ? '在岗' : '停用' }}
              </span>
            </td>
            <td class="px-5 py-3 text-right space-x-2">
              <button class="text-slate-600 text-xs inline-flex items-center gap-1 hover:underline" @click="openEdit(d)"><Pencil :size="13" /> 编辑</button>
              <button class="text-red-600 text-xs inline-flex items-center gap-1 hover:underline" @click="remove(d.id)"><Trash2 :size="13" /> 删除</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-if="showForm" class="fixed inset-0 bg-slate-900/40 flex items-center justify-center z-50 p-4">
      <div class="card w-full max-w-lg p-6">
        <h3 class="text-base font-semibold mb-4">{{ editing ? '编辑司机' : '新增司机' }}</h3>
        <div class="grid grid-cols-2 gap-3">
          <div><label class="label">姓名</label><input v-model="form.name" class="input" /></div>
          <div><label class="label">工号</label><input v-model="form.employee_no" class="input" placeholder="DRV-005" /></div>
          <div><label class="label">联系电话</label><input v-model="form.phone" class="input" /></div>
          <div><label class="label">驾驶证号</label><input v-model="form.license_no" class="input" /></div>
          <div><label class="label">状态</label><select v-model="form.status" class="input"><option value="active">在岗</option><option value="inactive">停用</option></select></div>
          <div v-if="!editing"><label class="label">登录账号</label><input v-model="form.username" class="input" placeholder="driver5" /></div>
          <div v-if="!editing"><label class="label">初始密码</label><input v-model="form.password" class="input" /></div>
        </div>
        <p class="text-xs text-slate-500 mt-3">停用后司机无法登录，已登录会话立即失效，且不能分派新任务；已产生的任务与轨迹记录保留。</p>
        <p v-if="error" class="text-xs text-red-600 mt-3">{{ error }}</p>
        <div class="flex justify-end gap-2 mt-6">
          <button class="btn-ghost" @click="showForm = false">取消</button>
          <button class="btn-primary" @click="save">保存</button>
        </div>
      </div>
    </div>
  </div>
</template>
