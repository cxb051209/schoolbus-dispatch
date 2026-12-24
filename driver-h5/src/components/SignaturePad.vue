<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { Eraser } from 'lucide-vue-next';

const canvas = ref<HTMLCanvasElement | null>(null);
const drawing = ref(false);
const hasStroke = ref(false);
let ctx: CanvasRenderingContext2D | null = null;

function init() {
  const el = canvas.value;
  if (!el) return;
  const rect = el.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  el.width = rect.width * dpr;
  el.height = rect.height * dpr;
  ctx = el.getContext('2d');
  if (ctx) {
    ctx.scale(dpr, dpr);
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0f172a';
  }
}
onMounted(init);

function pos(e: PointerEvent) {
  const r = canvas.value!.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}
function start(e: PointerEvent) {
  if (!ctx) return;
  canvas.value?.setPointerCapture(e.pointerId);
  drawing.value = true;
  hasStroke.value = true;
  const p = pos(e);
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  ctx.lineTo(p.x + 0.1, p.y + 0.1);
  ctx.stroke();
}
function move(e: PointerEvent) {
  if (!drawing.value || !ctx) return;
  const p = pos(e);
  ctx.lineTo(p.x, p.y);
  ctx.stroke();
}
function end() {
  drawing.value = false;
}
function clear() {
  const el = canvas.value;
  if (ctx && el) ctx.clearRect(0, 0, el.width, el.height);
  hasStroke.value = false;
}
function getData(): string {
  return hasStroke.value && canvas.value ? canvas.value.toDataURL('image/png') : '';
}
defineExpose({ clear, getData, hasStroke });
</script>

<template>
  <div>
    <div class="relative border-2 border-dashed border-slate-300 rounded-lg bg-white overflow-hidden">
      <canvas
        ref="canvas"
        class="w-full h-44 block touch-none cursor-crosshair"
        @pointerdown="start"
        @pointermove="move"
        @pointerup="end"
        @pointerleave="end"
      ></canvas>
      <div v-if="!hasStroke" class="absolute inset-0 flex items-center justify-center pointer-events-none text-sm text-slate-400">
        请在此处手写签名
      </div>
      <div class="absolute bottom-2 left-4 right-4 border-b border-slate-200 pointer-events-none"></div>
    </div>
    <div class="flex items-center justify-between mt-2">
      <span class="text-xs text-slate-400">签名将作为任务完成凭证上传存档</span>
      <button class="text-xs text-slate-600 inline-flex items-center gap-1 hover:text-brand-600" @click="clear">
        <Eraser :size="14" /> 清除重签
      </button>
    </div>
  </div>
</template>
