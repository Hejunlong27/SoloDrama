<template>
  <section class="treePanel" aria-label="剧情树">
    <div class="treeToolbar">
      <div>
        <strong>剧情树</strong>
        <span>{{ project.scenes.length }} 个场景 · 入口「{{ startScene?.title || '未设置' }}」</span>
      </div>
      <el-button type="primary" :icon="IconPlus" @click="emit('addScene')">新增场景</el-button>
    </div>
    <div class="treeViewport">
      <div class="treeCanvas" :style="{ width: `${layout.width}px`, height: `${layout.height}px` }">
        <svg class="treeLinks" :width="layout.width" :height="layout.height" aria-hidden="true">
          <defs>
            <marker id="dramaArrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
              <path d="M0,0 L8,4 L0,8 z" fill="currentColor" />
            </marker>
          </defs>
          <path
            v-for="edge in layout.edges"
            :key="edge.id"
            :d="edge.path"
            class="treeLink"
            :class="{ choiceLink: edge.kind === 'choice' }"
            markerEnd="url(#dramaArrow)" />
          <text
            v-for="edge in layout.edges.filter(item => item.label)"
            :key="`${edge.id}-label`"
            :x="edge.labelX"
            :y="edge.labelY"
            class="treeLinkLabel">
            {{ edge.label }}
          </text>
        </svg>
        <button
          v-for="item in layout.nodes"
          :key="item.scene.id"
          type="button"
          class="sceneCard"
          :class="{
            selected: item.scene.id === selectedSceneId,
            startScene: item.scene.id === project.startSceneId,
            warning: statuses[item.scene.id]?.error,
          }"
          :style="{ left: `${item.x}px`, top: `${item.y}px` }"
          @click="emit('selectScene', item.scene.id)">
          <span class="sceneBadge">
            {{ item.scene.id === project.startSceneId ? '入口' : `第 ${item.order + 1} 场` }}
          </span>
          <strong>{{ item.scene.title || '未命名场景' }}</strong>
          <span class="sceneMeta">
            {{ statuses[item.scene.id]?.ready || 0 }}/{{ statuses[item.scene.id]?.total || item.scene.clips.length }} 片段
            · {{ item.scene.choices.length ? `${item.scene.choices.length} 个选项` : item.scene.nextSceneId ? '自动续接' : '结局' }}
          </span>
          <span v-if="statuses[item.scene.id]?.generating" class="sceneState generating">生成中</span>
          <span v-else-if="statuses[item.scene.id]?.missing" class="sceneState missing">缺 {{ statuses[item.scene.id]?.missing }} 段</span>
          <span v-else-if="item.scene.clips.length" class="sceneState ready">已就绪</span>
          <span v-else class="sceneState">未配置</span>
        </button>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { ElButton } from "element-plus";
import { IconPlus } from "@tabler/icons-vue";
import type { DramaProject, DramaScene, SceneRuntimeStatus } from "../dramaModel";
import { getReachableSceneIds, getSceneTargets } from "../dramaModel";

const props = defineProps<{
  project: DramaProject;
  selectedSceneId?: string;
  statuses: Record<string, SceneRuntimeStatus>;
}>();

const emit = defineEmits<{
  selectScene: [sceneId: string];
  addScene: [];
}>();

const startScene = computed(() => props.project.scenes.find(scene => scene.id === props.project.startSceneId));
const cardWidth = 230;
const cardHeight = 128;
const columnGap = 110;
const rowGap = 48;

const layout = computed(() => {
  const byId = new Map(props.project.scenes.map(scene => [scene.id, scene]));
  const depth = new Map<string, number>();
  const queue = byId.has(props.project.startSceneId) ? [props.project.startSceneId] : [];
  while (queue.length) {
    const sceneId = queue.shift()!;
    const currentDepth = depth.get(sceneId) ?? 0;
    const scene = byId.get(sceneId);
    if (!scene) continue;
    for (const target of getSceneTargets(scene)) {
      if (!byId.has(target) || depth.has(target)) continue;
      depth.set(target, currentDepth + 1);
      queue.push(target);
    }
  }
  const reachable = getReachableSceneIds(props.project);
  const maxDepth = Math.max(0, ...[...depth.values()]);
  const columns = new Map<number, DramaScene[]>();
  for (const scene of props.project.scenes) {
    const level = reachable.has(scene.id) ? depth.get(scene.id) ?? 0 : maxDepth + 1;
    const list = columns.get(level) ?? [];
    list.push(scene);
    columns.set(level, list);
  }
  const positions = new Map<string, { x: number; y: number; order: number }>();
  let order = 0;
  const nodes: { scene: DramaScene; x: number; y: number; order: number }[] = [];
  for (const [level, scenes] of [...columns.entries()].sort(([left], [right]) => left - right)) {
    scenes.forEach((scene, row) => {
      const item = {
        scene,
        x: 36 + level * (cardWidth + columnGap),
        y: 36 + row * (cardHeight + rowGap),
        order: order++,
      };
      positions.set(scene.id, item);
      nodes.push(item);
    });
  }
  const edges: { id: string; path: string; kind: "next" | "choice"; label?: string; labelX: number; labelY: number }[] = [];
  for (const scene of props.project.scenes) {
    const source = positions.get(scene.id);
    if (!source) continue;
    const targets = [
      ...(scene.nextSceneId ? [{ id: scene.nextSceneId, kind: "next" as const, label: "自动续接" }] : []),
      ...scene.choices.map(choice => ({ id: choice.targetSceneId, kind: "choice" as const, label: choice.label })),
    ];
    for (const [index, target] of targets.entries()) {
      const targetPosition = positions.get(target.id);
      if (!targetPosition) continue;
      const x1 = source.x + cardWidth;
      const y1 = source.y + cardHeight / 2;
      const x2 = targetPosition.x;
      const y2 = targetPosition.y + cardHeight / 2;
      const bend = Math.max(48, Math.abs(x2 - x1) * 0.45);
      const path = x2 > x1
        ? `M ${x1} ${y1} C ${x1 + bend} ${y1}, ${x2 - bend} ${y2}, ${x2} ${y2}`
        : `M ${x1} ${y1} C ${x1 + bend} ${y1 + index * 24}, ${x2 - bend} ${y2 + index * 24}, ${x2} ${y2}`;
      edges.push({ id: `${scene.id}-${target.kind}-${index}`, path, kind: target.kind, label: target.label, labelX: (x1 + x2) / 2, labelY: (y1 + y2) / 2 - 6 });
    }
  }
  return {
    nodes,
    edges,
    width: Math.max(760, ...nodes.map(item => item.x + cardWidth + 36)),
    height: Math.max(420, ...nodes.map(item => item.y + cardHeight + 36)),
  };
});
</script>

<style scoped lang="scss">
.treePanel {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  border: 1px solid var(--el-border-color-light);
  border-radius: var(--el-border-radius-base);
  background: var(--el-bg-color);
}

.treeToolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 14px 16px;
  border-bottom: 1px solid var(--el-border-color-lighter);

  > div { display: grid; gap: 4px; }
  span { color: var(--el-text-color-secondary); font-size: 12px; }
}

.treeViewport {
  flex: 1;
  min-height: 0;
  overflow: auto;
  background-image: radial-gradient(var(--el-border-color-lighter) 1px, transparent 1px);
  background-size: 20px 20px;
}

.treeCanvas {
  position: relative;
  min-width: 100%;
  min-height: 100%;
}

.treeLinks {
  position: absolute;
  inset: 0;
  overflow: visible;
  color: var(--el-text-color-placeholder);
  pointer-events: none;
}

.treeLink {
  fill: none;
  stroke: currentColor;
  stroke-width: 1.5;

  &.choiceLink { color: var(--el-color-primary); }
}

.treeLinkLabel {
  fill: var(--el-text-color-secondary);
  font-size: 10px;
  text-anchor: middle;
}

.sceneCard {
  position: absolute;
  display: grid;
  grid-template-rows: auto auto 1fr auto;
  gap: 6px;
  width: 230px;
  min-height: 128px;
  padding: 12px 14px;
  border: 1px solid var(--el-border-color);
  border-radius: 12px;
  background: var(--el-bg-color-overlay);
  color: var(--el-text-color-primary);
  text-align: left;
  cursor: pointer;
  box-shadow: var(--el-box-shadow-lighter);

  &:hover { border-color: var(--el-color-primary-light-5); }
  &.selected { border-color: var(--el-color-primary); box-shadow: 0 0 0 2px var(--el-color-primary-light-8); }
  &.startScene::before { content: ""; position: absolute; inset: 0 auto 0 0; width: 4px; border-radius: 12px 0 0 12px; background: var(--el-color-primary); }
  &.warning { border-color: var(--el-color-danger-light-5); }
  > strong { font-size: 14px; line-height: 1.4; overflow-wrap: anywhere; }
}

.sceneBadge {
  color: var(--el-text-color-secondary);
  font-size: 10px;
  letter-spacing: .04em;
}

.sceneMeta {
  color: var(--el-text-color-secondary);
  font-size: 11px;
  line-height: 1.45;
}

.sceneState {
  justify-self: start;
  padding: 2px 7px;
  border-radius: 999px;
  background: var(--el-fill-color);
  color: var(--el-text-color-secondary);
  font-size: 10px;

  &.ready { background: var(--el-color-success-light-9); color: var(--el-color-success); }
  &.missing { background: var(--el-color-warning-light-9); color: var(--el-color-warning); }
  &.generating { background: var(--el-color-primary-light-9); color: var(--el-color-primary); }
}
</style>
