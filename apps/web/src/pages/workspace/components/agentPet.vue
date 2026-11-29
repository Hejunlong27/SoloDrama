<template>
  <button
    class="agentPet"
    :class="{ active, dragging }"
    type="button"
    :style="{ left: `${position.x}px`, top: `${position.y}px` }"
    :aria-label="active ? '收起 AI 对话' : '打开 AI 对话'"
    :aria-pressed="active"
    @pointerdown="startDrag"
    @pointermove="moveDrag"
    @pointerup="stopDrag"
    @pointercancel="cancelDrag"
    @click="toggle">
    <span class="soloHalo" aria-hidden="true" />
    <span class="soloOrbit" aria-hidden="true"><i /><i /></span>
    <span class="soloCore" aria-hidden="true"><b>S</b></span>
    <span class="soloLabel">Solo</span>
    <span class="soloBadge">AI</span>
  </button>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, reactive, ref } from "vue";

const props = defineProps<{ active: boolean }>();
const emit = defineEmits<{ toggle: [] }>();
const storageKey = "solodrama.agentPetPosition";
const position = reactive({ x: 0, y: 0 });
const dragging = ref(false);
let drag: { pointerId: number; startX: number; startY: number; x: number; y: number; moved: boolean } | undefined;
let suppressClickUntil = 0;
function clampPosition(x: number, y: number) {
  position.x = Math.max(8, Math.min(window.innerWidth - 104, x));
  position.y = Math.max(8, Math.min(window.innerHeight - 68, y));
}
function restore() {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey) ?? "");
    if (Number.isFinite(value.x) && Number.isFinite(value.y)) return clampPosition(value.x, value.y);
  } catch { /* ACT: 首次使用时显示在左下角，避开右侧生成与导出操作。 */ }
  clampPosition(20, window.innerHeight - 100);
}
function startDrag(event: PointerEvent) {
  if (event.button !== 0) return;
  drag = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, x: position.x, y: position.y, moved: false };
  dragging.value = true;
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
}
function moveDrag(event: PointerEvent) {
  if (!drag || drag.pointerId !== event.pointerId) return;
  const dx = event.clientX - drag.startX;
  const dy = event.clientY - drag.startY;
  if (Math.abs(dx) + Math.abs(dy) > 5) drag.moved = true;
  clampPosition(drag.x + dx, drag.y + dy);
}
function finishPointer(event: PointerEvent, toggleWhenStill: boolean) {
  if (!drag || drag.pointerId !== event.pointerId) return;
  const moved = drag.moved;
  drag = undefined;
  dragging.value = false;
  suppressClickUntil = performance.now() + 300;
  if (moved) {
    localStorage.setItem(storageKey, JSON.stringify(position));
    return;
  }
  if (toggleWhenStill) emit("toggle");
}
function stopDrag(event: PointerEvent) { finishPointer(event, true); }
function cancelDrag(event: PointerEvent) { finishPointer(event, false); }
function toggle() {
  if (performance.now() < suppressClickUntil) return;
  emit("toggle");
}
function onResize() { clampPosition(position.x, position.y); localStorage.setItem(storageKey, JSON.stringify(position)); }
onMounted(() => { restore(); window.addEventListener("resize", onResize); });
onBeforeUnmount(() => window.removeEventListener("resize", onResize));
</script>

<style scoped lang="scss">
.agentPet {
  position: fixed;
  z-index: 80;
  display: grid;
  grid-template-columns: 42px minmax(0, 1fr);
  grid-template-rows: 1fr;
  align-items: center;
  width: 92px;
  height: 56px;
  padding: 6px 9px 6px 7px;
  border: 1px solid color-mix(in srgb, var(--el-color-primary) 22%, var(--el-border-color));
  border-radius: 18px;
  color: var(--el-text-color-primary);
  background: color-mix(in srgb, var(--el-bg-color-overlay) 88%, transparent);
  box-shadow: 0 12px 30px #0000002b, inset 0 1px 0 #ffffff14;
  backdrop-filter: blur(14px);
  cursor: grab;
  touch-action: none;
  transition: border-color .18s ease, background .18s ease, box-shadow .18s ease;

  &.dragging { cursor: grabbing; }
  &:hover { border-color: color-mix(in srgb, var(--el-color-primary) 48%, var(--el-border-color)); background: color-mix(in srgb, var(--el-bg-color-overlay) 96%, transparent); }
  &:focus-visible { outline: 2px solid var(--el-color-primary); outline-offset: 3px; }
  &.active { border-color: color-mix(in srgb, var(--el-color-primary) 65%, var(--el-border-color)); box-shadow: 0 0 0 3px color-mix(in srgb, var(--el-color-primary) 12%, transparent), 0 14px 32px #00000038; }
}
.soloHalo { position: absolute; inset: 4px auto auto 4px; width: 42px; height: 42px; border-radius: 50%; background: radial-gradient(circle, color-mix(in srgb, var(--el-color-primary) 34%, transparent), transparent 68%); filter: blur(5px); opacity: .7; pointer-events: none; }
.soloOrbit { position: relative; z-index: 1; display: grid; width: 42px; height: 42px; place-items: center; border: 1px solid color-mix(in srgb, var(--el-color-primary) 48%, transparent); border-radius: 50%; transform: rotate(-22deg); i { position: absolute; width: 5px; height: 5px; border-radius: 50%; background: var(--el-color-primary); box-shadow: 0 0 8px color-mix(in srgb, var(--el-color-primary) 58%, transparent); &:first-child { top: -3px; left: 17px; } &:last-child { right: -2px; bottom: 10px; width: 3px; height: 3px; opacity: .72; } } }
.soloCore { position: absolute; z-index: 2; left: 12px; top: 13px; display: grid; width: 32px; height: 32px; place-items: center; border: 1px solid color-mix(in srgb, var(--el-color-primary) 60%, #ffffff26); border-radius: 50%; color: #f8ffec; background: linear-gradient(145deg, color-mix(in srgb, var(--el-color-primary) 70%, #1b211f), #1b1d20 68%); box-shadow: inset 0 1px 1px #ffffff38, inset 0 -5px 8px #00000040; b { font-size: 15px; font-weight: 700; letter-spacing: -.08em; transform: translateX(-1px); } }
.soloLabel { position: relative; z-index: 2; align-self: center; margin-left: 5px; font-size: 12px; font-weight: 650; letter-spacing: -.02em; }
.soloBadge { position: absolute; right: 6px; bottom: 5px; color: var(--el-text-color-secondary); font-size: 7px; font-weight: 700; letter-spacing: .14em; }
@keyframes soloFloat { 0%, 100% { transform: translateY(0) rotate(-22deg); } 50% { transform: translateY(-2px) rotate(-22deg); } }
@keyframes soloGlow { 0%, 100% { opacity: .55; } 50% { opacity: .92; } }
.agentPet:not(.dragging) .soloOrbit { animation: soloFloat 4s ease-in-out infinite; }
.agentPet:not(.dragging) .soloHalo { animation: soloGlow 3.6s ease-in-out infinite; }
@media (prefers-reduced-motion: reduce) { .soloOrbit, .soloHalo { animation: none !important; } }
</style>
