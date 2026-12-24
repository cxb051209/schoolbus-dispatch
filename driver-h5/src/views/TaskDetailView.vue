<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import jsQR from 'jsqr';
import { ArrowLeft, QrCode, Camera, Image as ImageIcon, Navigation, AlertTriangle, CheckCircle2, PenTool, MapPin, Clock } from 'lucide-vue-next';
import { api, fmtTime, STATUS } from '../lib/api';
import MapView from '../components/MapView.vue';
import SignaturePad from '../components/SignaturePad.vue';

const route = useRoute();
const router = useRouter();
const task = ref<any>(null);
const qrToken = ref('');
const scanError = ref('');
const message = ref('');
const error = ref('');
const busy = ref(false);
const progress = ref(0.08);
const scanning = ref(false);
const video = ref<HTMLVideoElement | null>(null);
const signaturePad = ref<InstanceType<typeof SignaturePad> | null>(null);
let stream: MediaStream | null = null;
let scanTimer: number | undefined;

const id = () => Number(route.params.id);

async function load() {
  task.value = await api(`/tasks/${id()}`);
  if (task.value?.tracking?.length) progress.value = Math.min(0.92, 0.08 + task.value.tracking.length * 0.06);
}
onMounted(load);
onBeforeUnmount(stopCamera);

function stopCamera() {
  window.clearInterval(scanTimer);
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  scanning.value = false;
}

async function startCamera() {
  scanError.value = '';
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    scanning.value = true;
    await new Promise((r) => setTimeout(r, 100));
    if (video.value) {
      video.value.srcObject = stream;
      await video.value.play();
    }
    const canvas = document.createElement('canvas');
    scanTimer = window.setInterval(() => {
      if (!video.value || video.value.readyState < 2) return;
      canvas.width = video.value.videoWidth;
      canvas.height = video.value.videoHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(video.value, 0, 0, canvas.width, canvas.height);
      const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(img.data, img.width, img.height);
      if (code?.data) {
        qrToken.value = code.data.trim();
        stopCamera();
        message.value = `已识别二维码：${qrToken.value}`;
      }
    }, 400);
  } catch {
    scanError.value = '无法打开摄像头，请上传二维码图片或手动输入编码';
  }
}

function onQrFile(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0];
  if (!file) return;
  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const code = jsQR(data.data, data.width, data.height);
    if (code?.data) {
      qrToken.value = code.data.trim();
      message.value = `已识别二维码：${qrToken.value}`;
    } else {
      scanError.value = '图片中未识别到二维码';
    }
  };
  img.src = URL.createObjectURL(file);
}

async function verify() {
  error.value = '';
  busy.value = true;
  try {
    const res = await api(`/tasks/${id()}/verify`, { method: 'POST', body: JSON.stringify({ qrToken: qrToken.value }) });
    message.value = res.message;
    await load();
  } catch (e) {
    error.value = (e as Error).message;
  } finally {
    busy.value = false;
  }
}

async function reportPosition(offsetMeters = 0) {
  error.value = '';
  message.value = '';
  busy.value = true;
  try {
    const res = await api(`/tasks/${id()}/simulate`, {
      method: 'POST',
      body: JSON.stringify({ progress: progress.value, offsetMeters }),
    });
    if (res.alarm) {
      message.value = `⚠ ${res.alarmMessage}`;
    } else {
      message.value = `位置已上报，当前偏离 ${res.deviation} 米（阈值内）`;
    }
    progress.value = Math.min(0.95, progress.value + 0.08);
    await load();
  } catch (e) {
    error.value = (e as Error).message;
  } finally {
    busy.value = false;
  }
}

function useGps() {
  if (!navigator.geolocation) {
    reportPosition(0);
    return;
  }
  error.value = '';
  busy.value = true;
  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      try {
        const res = await api(`/tasks/${id()}/tracking`, {
          method: 'POST',
          body: JSON.stringify({ lat: pos.coords.latitude, lng: pos.coords.longitude, speed: pos.coords.speed || 0 }),
        });
        message.value = res.alarm ? `⚠ ${res.alarmMessage}` : `GPS 已上报，偏离 ${res.deviation} 米`;
        await load();
      } catch (e) {
        error.value = (e as Error).message;
      } finally {
        busy.value = false;
      }
    },
    () => {
      busy.value = false;
      reportPosition(0);
    },
    { enableHighAccuracy: true, timeout: 6000 }
  );
}

async function completeTask() {
  error.value = '';
  const signature = signaturePad.value?.getData() || '';
  if (!signature) {
    error.value = '请先手写签名，签名是完成任务的必要凭证';
    return;
  }
  busy.value = true;
  try {
    const res = await api(`/tasks/${id()}/complete`, { method: 'POST', body: JSON.stringify({ signature }) });
    message.value = res.message;
    await load();
  } catch (e) {
    error.value = (e as Error).message;
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div v-if="task" class="min-h-screen pb-6">
    <header class="bg-brand-600 text-white px-4 pt-5 pb-4 flex items-center gap-3">
      <button class="p-1.5 rounded-lg bg-white/15" @click="router.push('/')"><ArrowLeft :size="18" /></button>
      <div class="flex-1 min-w-0">
        <div class="text-sm font-semibold truncate">{{ task.route_name }}</div>
        <div class="text-[11px] text-blue-100 font-mono">{{ task.task_no }}</div>
      </div>
      <span class="d-badge bg-white/20 text-white border border-white/30">{{ STATUS[task.status]?.label }}</span>
    </header>

    <div class="p-4 space-y-4">
      <div v-if="message" class="p-3 rounded-lg text-xs leading-relaxed" :class="message.includes('⚠') ? 'bg-red-50 text-red-700 border border-red-200' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'">
        {{ message }}
      </div>
      <div v-if="error" class="p-3 rounded-lg text-xs bg-red-50 text-red-700 border border-red-200">{{ error }}</div>

      <!-- 任务信息 -->
      <div class="d-card p-4">
        <div class="grid grid-cols-2 gap-3 text-xs">
          <div><div class="text-slate-400">接送校车</div><div class="font-semibold text-slate-800 mt-0.5">{{ task.plate_no }}</div></div>
          <div><div class="text-slate-400">指派司机</div><div class="font-semibold text-slate-800 mt-0.5">{{ task.driver_name }}</div></div>
          <div class="col-span-2"><div class="text-slate-400">计划时间 · {{ task.direction }}</div><div class="flex items-center gap-1 mt-0.5"><Clock :size="13" class="text-slate-400" /> {{ fmtTime(task.planned_start) }} ~ {{ fmtTime(task.planned_end) }}</div></div>
          <div class="col-span-2"><div class="text-slate-400">车载二维码标识</div><div class="font-mono text-[11px] text-slate-600 mt-0.5">{{ task.qr_token }}</div></div>
        </div>
      </div>

      <!-- 步骤 1：扫码认定 -->
      <div v-if="task.status === 'pending'" class="d-card p-4">
        <h2 class="text-sm font-semibold flex items-center gap-2"><QrCode :size="17" class="text-brand-600" /> 第一步：扫描校车二维码认定任务</h2>
        <p class="text-xs text-slate-500 mt-1.5">司机需扫描分配给本任务的校车二维码，系统校验一致后方可开始接送</p>

        <div class="mt-3 flex gap-2">
          <button class="d-btn-ghost flex-1 text-xs" @click="scanning ? stopCamera() : startCamera()">
            <Camera :size="15" /> {{ scanning ? '关闭摄像头' : '打开摄像头扫码' }}
          </button>
          <label class="d-btn-ghost flex-1 text-xs cursor-pointer">
            <ImageIcon :size="15" /> 上传二维码
            <input type="file" accept="image/*" class="hidden" @change="onQrFile" />
          </label>
        </div>
        <video v-if="scanning" ref="video" class="w-full h-44 rounded-lg bg-black object-cover mt-3" muted playsinline></video>
        <p v-if="scanError" class="text-xs text-amber-600 mt-2">{{ scanError }}</p>

        <div class="mt-3">
          <label class="block text-xs text-slate-600 mb-1.5">二维码内容（可扫码自动填入或手动输入）</label>
          <input v-model="qrToken" class="d-input font-mono text-xs" placeholder="如 SB-BUS-2026-003" />
        </div>
        <button class="text-xs text-brand-600 mt-2 hover:underline" @click="qrToken = task.qr_token; message = '已模拟扫描车载二维码：' + task.qr_token">
          模拟扫码（演示：填入本任务校车二维码）
        </button>
        <button class="d-btn-primary w-full mt-4" :disabled="busy" @click="verify">确认认定并启动路线跟踪</button>
      </div>

      <!-- 步骤 2 & 3：路线跟踪与签名 -->
      <template v-if="task.status === 'in_progress'">
        <div class="d-card p-4">
          <h2 class="text-sm font-semibold flex items-center gap-2"><Navigation :size="17" class="text-brand-600" /> 第二步：路线跟踪与偏离报警</h2>
          <div class="mt-2 flex items-center justify-between text-xs">
            <span class="text-slate-500">当前偏离距离</span>
            <span class="font-semibold" :class="task.last_position?.alarm ? 'text-red-600' : 'text-emerald-600'">
              {{ task.last_position?.deviation ?? 0 }} m <span class="text-slate-400 font-normal">(阈值 80m)</span>
            </span>
          </div>
          <div class="mt-2">
            <MapView :waypoints="task.waypoints || []" :position="task.last_position || null" :tracking="task.tracking || []" height="260px" />
          </div>
          <div class="grid grid-cols-2 gap-2 mt-3">
            <button class="d-btn-primary text-xs" :disabled="busy" @click="reportPosition(0)">正常行驶上报</button>
            <button class="d-btn-ghost text-xs text-red-600 border-red-200" :disabled="busy" @click="reportPosition(220)">
              <AlertTriangle :size="14" /> 模拟偏离行驶
            </button>
          </div>
          <button class="d-btn-ghost w-full text-xs mt-2" :disabled="busy" @click="useGps">使用设备 GPS 定位上报</button>
          <div v-if="task.alarms?.length" class="mt-3 space-y-1.5">
            <div v-for="a in task.alarms.slice(0, 3)" :key="a.id" class="text-[11px] p-2 rounded bg-red-50 text-red-700 border border-red-100">
              {{ fmtTime(a.created_at) }} · {{ a.message }}
            </div>
          </div>
        </div>

        <div class="d-card p-4">
          <h2 class="text-sm font-semibold flex items-center gap-2"><PenTool :size="17" class="text-brand-600" /> 第三步：手写签名完成任务</h2>
          <p class="text-xs text-slate-500 mt-1.5">完成接送后必须手写签名，签名将随任务存档</p>
          <div class="mt-3"><SignaturePad ref="signaturePad" /></div>
          <button class="d-btn-primary w-full mt-4" :disabled="busy" @click="completeTask">提交签名并结束任务</button>
        </div>
      </template>

      <!-- 已完成 -->
      <div v-if="task.status === 'completed'" class="d-card p-4">
        <h2 class="text-sm font-semibold flex items-center gap-2 text-emerald-700"><CheckCircle2 :size="17" /> 任务已完成</h2>
        <div class="text-xs text-slate-500 mt-1.5">完成时间：{{ task.completed_at }} · 偏离报警 {{ task.alarms?.length || 0 }} 次</div>
        <MapView :waypoints="task.waypoints || []" :position="task.last_position || null" :tracking="task.tracking || []" height="240px" />
        <div v-if="task.signature_data" class="mt-4">
          <div class="text-xs font-medium text-slate-600 mb-2">已存档手写签名</div>
          <img :src="task.signature_data" alt="手写签名" class="border border-slate-200 rounded-lg bg-white max-h-32" />
        </div>
      </div>

      <div v-if="task.status === 'pending' || task.status === 'in_progress'" class="d-card p-4">
        <div class="flex items-center gap-2 text-xs font-medium text-slate-600"><MapPin :size="15" class="text-brand-600" /> 运行路线站点</div>
        <div class="mt-2.5 space-y-2">
          <div v-for="(w, i) in task.waypoints || []" :key="i" class="flex items-center gap-2.5 text-xs">
            <span class="w-5 h-5 rounded-full bg-brand-600 text-white text-[10px] flex items-center justify-center">{{ i + 1 }}</span>
            <span>{{ w.name }}</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
