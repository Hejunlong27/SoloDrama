<template>
  <section class="connectorPanel" aria-label="连接器">
    <div class="panelIntro">
      <div>
        <strong>连接器</strong>
        <p>设置场景播放结束后自动进入哪个场景。自动续接与互动选项在同一个场景中二选一。</p>
      </div>
      <el-tag type="info">{{ links.length }} 条连接</el-tag>
    </div>

    <el-alert
      v-if="conflicts.length"
      type="warning"
      :closable="false"
      show-icon
      title="存在同时设置自动续接和互动选项的场景">
      <p>{{ conflicts.map(scene => scene.title || scene.id).join("、") }}</p>
    </el-alert>

    <div class="sceneLinks">
      <article v-for="scene in project.scenes" :key="scene.id" class="linkRow" :class="{ selected: scene.id === selectedSceneId }">
        <div class="sceneTitle">
          <span class="index">{{ scene.id === project.startSceneId ? '入口' : '场景' }}</span>
          <strong>{{ scene.title || '未命名场景' }}</strong>
          <span class="choices">{{ scene.choices.length ? `${scene.choices.length} 个互动选项` : '无互动选项' }}</span>
        </div>
        <el-select
          :modelValue="scene.nextSceneId ?? ''"
          clearable
          filterable
          :disabled="scene.choices.length > 0"
          :placeholder="scene.choices.length ? '已有互动选项，不能自动续接' : '选择下一个场景'"
          @update:modelValue="value => emit('setNextScene', scene.id, String(value || ''))">
          <el-option label="不自动续接" value="" />
          <el-option
            v-for="target in project.scenes.filter(item => item.id !== scene.id)"
            :key="target.id"
            :label="target.title || target.id"
            :value="target.id" />
        </el-select>
        <span class="linkState" :class="{ connected: scene.nextSceneId }">
          {{ scene.nextSceneId ? `→ ${sceneName(scene.nextSceneId)}` : scene.choices.length ? '由选择器分流' : '结局节点' }}
        </span>
      </article>
    </div>

    <div class="connectorLegend">
      <span><i class="dot next" /> 自动续接</span>
      <span><i class="dot choice" /> 互动选项</span>
      <span><i class="dot end" /> 结局</span>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { ElAlert, ElOption, ElSelect, ElTag } from "element-plus";
import type { DramaProject } from "../dramaModel";

const props = defineProps<{
  project: DramaProject;
  selectedSceneId?: string;
}>();

const emit = defineEmits<{
  setNextScene: [sceneId: string, targetSceneId: string];
}>();

const links = computed(() => props.project.scenes.filter(scene => scene.nextSceneId));
const conflicts = computed(() => props.project.scenes.filter(scene => scene.nextSceneId && scene.choices.length));

function sceneName(sceneId: string) {
  return props.project.scenes.find(scene => scene.id === sceneId)?.title || sceneId;
}
</script>

<style scoped lang="scss">
.connectorPanel {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-height: 0;
  padding: 18px;
  overflow: auto;
  border: 1px solid var(--el-border-color-light);
  border-radius: var(--el-border-radius-base);
  background: var(--el-bg-color);
}

.panelIntro {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  p { margin: 6px 0 0; color: var(--el-text-color-secondary); font-size: 12px; line-height: 1.6; }
}

.sceneLinks { display: grid; gap: 8px; }

.linkRow {
  display: grid;
  grid-template-columns: minmax(180px, 1fr) minmax(220px, 1fr) minmax(150px, max-content);
  align-items: center;
  gap: 14px;
  padding: 12px 14px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
  background: var(--el-fill-color-blank);
  &.selected { border-color: var(--el-color-primary-light-5); }
}

.sceneTitle { display: grid; grid-template-columns: auto 1fr; align-items: center; gap: 4px 8px; }
.sceneTitle strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.index { color: var(--el-color-primary); font-size: 11px; }
.choices { grid-column: 2; color: var(--el-text-color-secondary); font-size: 11px; }
.linkState { color: var(--el-text-color-placeholder); font-size: 12px; text-align: right; &.connected { color: var(--el-color-primary); } }
.connectorLegend { display: flex; gap: 16px; color: var(--el-text-color-secondary); font-size: 12px; }
.connectorLegend span { display: inline-flex; align-items: center; gap: 6px; }
.dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: var(--el-text-color-placeholder); }
.dot.next { background: var(--el-color-success); }
.dot.choice { background: var(--el-color-primary); }
.dot.end { background: var(--el-text-color-placeholder); }

@media (max-width: 900px) {
  .linkRow { grid-template-columns: 1fr; }
  .linkState { text-align: left; }
}
</style>
