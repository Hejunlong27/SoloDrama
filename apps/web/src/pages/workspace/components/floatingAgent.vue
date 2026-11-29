<template>
  <teleport to="body">
    <aside
      v-bind="$attrs"
      v-show="visible"
      id="agentPanel"
      class="floatingAgent"
      :class="{ docked, dragging: interaction?.mode === 'move' }"
      :style="panelStyle"
      aria-label="AI 对话"
      @pointerdown="startMenuMove"
      @pointermove="moveInteraction"
      @pointerup="stopInteraction"
      @pointercancel="stopInteraction"
      @lostpointercapture="stopInteraction">
      <div
        v-for="handle in resizeHandles"
        :key="handle.edge"
        class="resizeHandle"
        :class="handle.edge"
        role="separator"
        :aria-label="handle.label"
        :aria-orientation="handle.edge === 'top' || handle.edge === 'bottom' ? 'horizontal' : handle.edge === 'left' || handle.edge === 'right' ? 'vertical' : undefined"
        :aria-valuemin="handle.edge.includes('Top') || handle.edge.includes('Bottom') ? minimumHeight() : minimumWidth()"
        :aria-valuemax="handle.edge.includes('Top') || handle.edge.includes('Bottom') ? viewport.height - gap * 2 : maxWidth"
        :aria-valuenow="handle.edge.includes('Top') || handle.edge.includes('Bottom') ? height : width"
        tabindex="0"
        @pointerdown.stop="startInteraction($event, handle.edge)"
        @keydown="resizeWithKeyboard($event, handle.edge)" />
      <agent v-model="visible">
        <template #menuActions>
          <el-button
            text
            circle
            :aria-label="docked ? '切换为悬浮' : '停靠到右侧'"
            :title="docked ? '切换为悬浮' : '停靠到右侧'"
            @click="docked = !docked">
            <icon-app-window-bottom-right v-if="docked" :size="17" aria-hidden="true" />
            <icon-layout-sidebar-right v-else :size="17" aria-hidden="true" />
          </el-button>
        </template>
      </agent>
    </aside>
  </teleport>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, shallowRef, watch } from "vue";
import { IconLayoutSidebarRight, IconAppWindowBottomRight } from "@tabler/icons-vue";
import agent from "@/components/agent/index.vue";

const visible = defineModel<boolean>({ default: false });
const emit = defineEmits<{ resize: [width: number] }>();
const docked = ref(false);
const viewport = reactive({ width: window.innerWidth, height: window.innerHeight });
const gap = computed(() => Math.min(15, viewport.width / 2, viewport.height / 2));
const maxWidth = computed(() => Math.max(0, docked.value ? viewport.width * 0.45 : viewport.width - gap.value * 2));
const preferredWidth = ref(420);
const width = computed(() => Math.min(preferredWidth.value, maxWidth.value));
const preferredHeight = ref<number>();
const height = computed(() =>
  docked.value ? viewport.height : Math.min(preferredHeight.value ?? viewport.height * 0.8, viewport.height - gap.value * 2)
);
const resizeHandles = computed<{ edge: ResizeEdge; label: string }[]>(() => docked.value
  ? [{ edge: "left", label: "从左侧调整对话宽度" }]
  : [
      { edge: "topLeft", label: "从左上角调整对话大小" },
      { edge: "top", label: "从上方调整对话高度" },
      { edge: "topRight", label: "从右上角调整对话大小" },
      { edge: "right", label: "从右侧调整对话宽度" },
      { edge: "bottomRight", label: "从右下角调整对话大小" },
      { edge: "bottom", label: "从下方调整对话高度" },
      { edge: "bottomLeft", label: "从左下角调整对话大小" },
      { edge: "left", label: "从左侧调整对话宽度" },
    ]);
const right = ref(15);
const bottom = ref(15);
const left = computed(() => Math.max(gap.value, Math.min(viewport.width - width.value - right.value, viewport.width - gap.value - width.value)));
const top = computed(() => Math.max(gap.value, Math.min(viewport.height - height.value - bottom.value, viewport.height - gap.value - height.value)));
const panelStyle = computed(() => ({
  left: `${docked.value ? viewport.width - width.value : left.value}px`,
  top: `${docked.value ? 0 : top.value}px`,
  width: `${width.value}px`,
  height: `${height.value}px`,
}));
const interaction = shallowRef<{
  mode: "move" | ResizeEdge;
  pointerId: number;
  element: HTMLElement;
  x: number;
  y: number;
  left: number;
  top: number;
  width: number;
  height: number;
}>();
type ResizeEdge = "left" | "right" | "top" | "bottom" | "topLeft" | "topRight" | "bottomLeft" | "bottomRight";

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(Math.max(value, minimum), Math.max(minimum, maximum));
}

function minimumWidth() {
  return Math.min(320, maxWidth.value);
}

function minimumHeight() {
  return Math.min(240, viewport.height - gap.value * 2);
}

function movePanel(x: number, y: number) {
  right.value = viewport.width - width.value - clamp(x, gap.value, viewport.width - gap.value - width.value);
  bottom.value = viewport.height - height.value - clamp(y, gap.value, viewport.height - gap.value - height.value);
}

function applyPanelBounds(nextLeft: number, nextTop: number, nextWidth: number, nextHeight: number) {
  preferredWidth.value = nextWidth;
  right.value = viewport.width - nextLeft - nextWidth;
  if (docked.value) return;
  preferredHeight.value = nextHeight;
  bottom.value = viewport.height - nextTop - nextHeight;
}

function resizeFromBounds(edge: ResizeEdge, bounds: { left: number; top: number; width: number; height: number }, dx: number, dy: number) {
  const startRight = bounds.left + bounds.width;
  const startBottom = bounds.top + bounds.height;
  let nextLeft = bounds.left;
  let nextTop = bounds.top;
  let nextWidth = bounds.width;
  let nextHeight = bounds.height;

  const edgeName = edge.toLowerCase();
  if (edgeName.includes("left")) {
    nextWidth = clamp(bounds.width - dx, minimumWidth(), Math.min(maxWidth.value, startRight - gap.value));
    nextLeft = startRight - nextWidth;
    if (docked.value) nextLeft = viewport.width - nextWidth;
  } else if (edgeName.includes("right")) {
    nextWidth = clamp(bounds.width + dx, minimumWidth(), viewport.width - gap.value - bounds.left);
  }

  if (!docked.value) {
    if (edgeName.includes("top")) {
      nextHeight = clamp(bounds.height - dy, minimumHeight(), startBottom - gap.value);
      nextTop = startBottom - nextHeight;
    } else if (edgeName.includes("bottom")) {
      nextHeight = clamp(bounds.height + dy, minimumHeight(), viewport.height - gap.value - bounds.top);
    }
  }

  applyPanelBounds(nextLeft, nextTop, nextWidth, nextHeight);
}

function resizeWithKeyboard(event: KeyboardEvent, edge: ResizeEdge) {
  let dx = 0;
  let dy = 0;
  if (edge.toLowerCase().includes("Left".toLowerCase()) && event.key === "ArrowLeft") dx = -16;
  if (edge.toLowerCase().includes("Left".toLowerCase()) && event.key === "ArrowRight") dx = 16;
  if (edge.toLowerCase().includes("Right".toLowerCase()) && event.key === "ArrowRight") dx = 16;
  if (edge.toLowerCase().includes("Right".toLowerCase()) && event.key === "ArrowLeft") dx = -16;
  if (edge.toLowerCase().includes("Top".toLowerCase()) && event.key === "ArrowUp") dy = -16;
  if (edge.toLowerCase().includes("Top".toLowerCase()) && event.key === "ArrowDown") dy = 16;
  if (edge.toLowerCase().includes("Bottom".toLowerCase()) && event.key === "ArrowDown") dy = 16;
  if (edge.toLowerCase().includes("Bottom".toLowerCase()) && event.key === "ArrowUp") dy = -16;
  if (!dx && !dy) return;
  event.preventDefault();
  resizeFromBounds(edge, { left: left.value, top: top.value, width: width.value, height: height.value }, dx, dy);
}
function startMenuMove(event: PointerEvent) {
  const target = event.target as HTMLElement;
  if (!target.closest(".agentMenu") || target.closest("button, input, textarea, select, a, [contenteditable], .el-input, .conversationTitle")) return;
  startInteraction(event, "move");
}

function startInteraction(event: PointerEvent, mode: "move" | ResizeEdge) {
  if (event.button !== 0 || interaction.value || (docked.value && mode !== "left")) return;
  event.preventDefault();
  const element = event.currentTarget as HTMLElement;
  element.setPointerCapture(event.pointerId);
  interaction.value = {
    mode,
    pointerId: event.pointerId,
    element,
    x: event.clientX,
    y: event.clientY,
    left: left.value,
    top: top.value,
    width: width.value,
    height: height.value,
  };
}

function moveInteraction(event: PointerEvent) {
  const current = interaction.value;
  if (!current || current.pointerId !== event.pointerId) return;
  const dx = event.clientX - current.x;
  const dy = event.clientY - current.y;
  if (current.mode === "move") movePanel(current.left + dx, current.top + dy);
  else resizeFromBounds(current.mode, current, dx, dy);
}

function stopInteraction(event?: PointerEvent) {
  const current = interaction.value;
  if (event && current?.pointerId !== event.pointerId) return;
  interaction.value = undefined;
  if (current?.element.hasPointerCapture(current.pointerId)) current.element.releasePointerCapture(current.pointerId);
  if (current?.element === document.activeElement) current.element.blur();
}

function resizeViewport() {
  stopInteraction();
  viewport.width = window.innerWidth;
  viewport.height = window.innerHeight;
}

watch([visible, docked], () => stopInteraction());
watch(
  () => (visible.value && docked.value ? width.value : 0),
  (value) => emit("resize", value),
  { immediate: true }
);
window.addEventListener("resize", resizeViewport);
onBeforeUnmount(() => {
  stopInteraction();
  window.removeEventListener("resize", resizeViewport);
});
</script>

<style scoped lang="scss">
.floatingAgent {
  position: fixed;
  z-index: 1001;
  box-sizing: border-box;
  max-width: 100vw;
  max-height: 100dvh;
  border: 1px solid var(--el-border-color-light);
  border-radius: var(--ui-radius-large, 12px);
  background: color-mix(in srgb, var(--el-bg-color-overlay) 70%, transparent);
  backdrop-filter: blur(6px);
  box-shadow: var(--el-box-shadow-light);

  &.docked {
    border-width: 0 0 0 1px;
    border-radius: 0;
    background: var(--el-bg-color-overlay);
    box-shadow: none;
  }

  :deep(.agent) {
    border-radius: inherit;
  }
  &:not(.docked) :deep(.agentMenu) {
    cursor: grab;
    touch-action: none;
  }

  &.dragging {
    user-select: none;
    :deep(.agentMenu) {
      cursor: grabbing;
    }
  }

  .resizeHandle {
    position: absolute;
    z-index: 4;
    touch-action: none;
    opacity: 0;
    transition: opacity .14s ease, background .14s ease;

    &.left,
    &.right {
      top: 10px;
      bottom: 10px;
      width: 7px;
      cursor: ew-resize;
    }
    &.top,
    &.bottom {
      right: 10px;
      left: 10px;
      height: 7px;
      cursor: ns-resize;
    }
    &.left { left: -1px; }
    &.right { right: -1px; }
    &.top { top: -1px; }
    &.bottom { bottom: -1px; }
    &.topLeft,
    &.topRight,
    &.bottomLeft,
    &.bottomRight {
      z-index: 5;
      width: 16px;
      height: 16px;
      opacity: .55;
    }
    &.topLeft { top: -1px; left: -1px; cursor: nwse-resize; }
    &.topRight { top: -1px; right: -1px; cursor: nesw-resize; }
    &.bottomLeft { bottom: -1px; left: -1px; cursor: nesw-resize; }
    &.bottomRight { right: -1px; bottom: -1px; cursor: nwse-resize; }

    &.topLeft::after,
    &.topRight::after,
    &.bottomLeft::after,
    &.bottomRight::after {
      content: "";
      position: absolute;
      width: 6px;
      height: 6px;
      border: 1px solid var(--el-text-color-placeholder);
      opacity: .8;
    }
    &.topLeft::after { top: 3px; left: 3px; border-right: 0; border-bottom: 0; }
    &.topRight::after { top: 3px; right: 3px; border-left: 0; border-bottom: 0; }
    &.bottomLeft::after { bottom: 3px; left: 3px; border-top: 0; border-right: 0; }
    &.bottomRight::after { right: 3px; bottom: 3px; border-top: 0; border-left: 0; }

    &:hover,
    &:focus-visible {
      opacity: 1;
      background: var(--el-color-primary-light-5);
      &::after { border-color: var(--el-color-primary); }
    }
  }
  &:hover .resizeHandle { opacity: .72; }
  &:hover .resizeHandle:hover { opacity: 1; }
}
</style>
