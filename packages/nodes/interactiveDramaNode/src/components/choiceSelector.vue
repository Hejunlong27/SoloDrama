<template>
  <section class="choicePanel" aria-label="选择器">
    <div class="panelHeader">
      <div>
        <strong>选择器</strong>
        <p>配置场景最后一帧后的互动选项。每个选项必须指向另一个场景。</p>
      </div>
      <el-select :modelValue="selectedSceneId" filterable placeholder="选择场景" @update:modelValue="emit('selectScene', $event)">
        <el-option v-for="scene in project.scenes" :key="scene.id" :label="scene.title || scene.id" :value="scene.id" />
      </el-select>
    </div>

    <el-empty v-if="!selectedScene" description="请选择要编辑的场景" :imageSize="80" />
    <template v-else>
      <el-alert
        v-if="selectedScene.nextSceneId"
        type="warning"
        :closable="false"
        show-icon
        title="当前场景已经设置自动续接">
        <p>互动选项和自动续接不能同时存在；请先在连接器中清除自动续接。</p>
      </el-alert>

      <div class="choiceList">
        <article v-for="(choice, index) in selectedScene.choices" :key="choice.id" class="choiceCard">
          <div class="choiceIndex">{{ index + 1 }}</div>
          <div class="choiceFields">
            <el-input
              :modelValue="choice.label"
              maxlength="500"
              placeholder="选项文案，例如：追上去"
              @update:modelValue="value => emit('updateChoice', choice.id, { label: value })" />
            <div class="targetRow">
              <el-select
                :modelValue="choice.targetSceneId"
                filterable
                placeholder="选择目标场景"
                @update:modelValue="value => emit('updateChoice', choice.id, { targetSceneId: value })">
                <el-option
                  v-for="scene in project.scenes"
                  :key="scene.id"
                  :label="scene.title || scene.id"
                  :value="scene.id" />
              </el-select>
              <el-tag :type="bilibiliTextUnits(choice.label) > 20 ? 'danger' : 'info'" size="small">
                B 站 {{ bilibiliTextUnits(choice.label).toFixed(1) }}/20
              </el-tag>
            </div>
          </div>
          <el-button text type="danger" :icon="IconTrash" aria-label="删除选项" @click="emit('removeChoice', choice.id)" />
        </article>
        <el-empty v-if="!selectedScene.choices.length" description="当前场景没有互动选项" :imageSize="72">
          <el-button type="primary" :icon="IconPlus" :disabled="!!selectedScene.nextSceneId" @click="emit('addChoice')">添加选项</el-button>
        </el-empty>
      </div>

      <el-button v-if="selectedScene.choices.length" class="addChoiceButton" :icon="IconPlus" :disabled="!!selectedScene.nextSceneId" @click="emit('addChoice')">继续添加选项</el-button>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { ElAlert, ElButton, ElEmpty, ElInput, ElOption, ElSelect, ElTag } from "element-plus";
import { IconPlus, IconTrash } from "@tabler/icons-vue";
import type { DramaChoice, DramaProject } from "../dramaModel";
import { bilibiliTextUnits } from "../dramaModel";

const props = defineProps<{
  project: DramaProject;
  selectedSceneId?: string;
}>();

const emit = defineEmits<{
  selectScene: [sceneId: string];
  addChoice: [];
  updateChoice: [choiceId: string, patch: Partial<DramaChoice>];
  removeChoice: [choiceId: string];
}>();

const selectedScene = computed(() => props.project.scenes.find(scene => scene.id === props.selectedSceneId));
</script>

<style scoped lang="scss">
.choicePanel {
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

.panelHeader {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  p { margin: 6px 0 0; color: var(--el-text-color-secondary); font-size: 12px; line-height: 1.6; }
  :deep(.el-select) { width: 240px; }
}

.choiceList { display: grid; gap: 10px; }

.choiceCard {
  display: grid;
  grid-template-columns: 32px minmax(0, 1fr) auto;
  align-items: start;
  gap: 12px;
  padding: 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
  background: var(--el-fill-color-blank);
}

.choiceIndex {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 8px;
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
  font-size: 12px;
  font-weight: 600;
}

.choiceFields { display: grid; gap: 8px; }
.targetRow { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 8px; }
.addChoiceButton { align-self: flex-start; }

@media (max-width: 760px) {
  .panelHeader { flex-direction: column; }
  .panelHeader :deep(.el-select) { width: 100%; }
}
</style>
