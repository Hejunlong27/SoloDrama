<template>
  <section class="sceneEditor" aria-label="场景设置">
    <div class="editorHeader">
      <div>
        <strong>场景设置</strong>
        <span>{{ status.ready }}/{{ status.total }} 片段就绪</span>
      </div>
      <div class="headerActions">
        <el-tag v-if="isStart" size="small" type="primary">入口场景</el-tag>
        <el-button v-else text @click="emit('setStart')">设为入口</el-button>
        <el-button type="danger" text :icon="IconTrash" @click="emit('deleteScene')">删除场景</el-button>
        <el-button :icon="IconPlus" text @click="emit('addClip')">添加片段</el-button>
      </div>
    </div>

    <el-alert v-if="status.error" :title="status.error" type="error" :closable="false" show-icon />
    <el-empty v-if="!scene" description="请选择场景" :imageSize="72" />
    <template v-else>
      <el-form label-position="top" class="sceneForm">
        <el-form-item label="场景标题">
          <el-input :modelValue="scene.title" maxlength="200" placeholder="例如：第一场 · 雨夜相遇" @update:modelValue="emit('changeTitle', $event)" />
        </el-form-item>
      </el-form>

      <div class="clipList">
        <article v-for="(clip, index) in scene.clips" :key="clip.id" class="clipCard">
          <div class="clipHeader">
            <div>
              <strong>片段 {{ index + 1 }}</strong>
              <el-tag v-if="clipStatus(clip)" :type="clipStatus(clip)!.ready ? 'success' : 'warning'" size="small">
                {{ clipStatus(clip)!.ready ? "已就绪" : "待生成" }}
              </el-tag>
            </div>
            <div class="clipActions">
              <el-button text :icon="IconArrowUp" :disabled="index === 0" @click="emit('moveClip', clip.id, -1)" />
              <el-button text :icon="IconArrowDown" :disabled="index === scene.clips.length - 1" @click="emit('moveClip', clip.id, 1)" />
              <el-button text type="danger" :icon="IconTrash" @click="emit('removeClip', clip.id)" />
            </div>
          </div>

          <div class="fieldGrid">
            <label class="fieldLabel">
              <span>生成节点</span>
              <el-select
                :modelValue="clipSourceValue(clip)"
                clearable
                filterable
                placeholder="选择画布中的视频节点"
                @update:modelValue="value => emit('updateClip', clip.id, bindSource(clip, value))">
                <el-option v-for="source in sourceNodes" :key="source.id" :label="source.label" :value="source.id">
                  <span class="sourceOption">
                    <span>{{ source.label }}</span>
                    <span>{{ source.path ? '已有输出' : source.canGenerate ? '可生成' : '无视频输出' }}</span>
                  </span>
                </el-option>
                <el-option label="使用工作区文件" value="__workspaceFile" />
              </el-select>
            </label>
            <label v-if="!clip.sourceNodeId" class="fieldLabel">
              <span>工作区视频路径</span>
              <el-input :modelValue="clip.path || ''" placeholder="例如：videos/scene01.mp4" @update:modelValue="value => emit('updateClip', clip.id, { path: value })" />
            </label>
          </div>

          <label class="fieldLabel">
            <span>生成提示词</span>
            <el-input
              :modelValue="clip.prompt"
              type="textarea"
              :autosize="{ minRows: 2, maxRows: 5 }"
              maxlength="100000"
              placeholder="用于驱动绑定的视频生成节点；已有视频可留空"
              @update:modelValue="value => emit('updateClip', clip.id, { prompt: value })" />
          </label>

          <span v-if="clip.sourceNodeId && sourceById(clip.sourceNodeId)?.error" class="clipError">{{ sourceById(clip.sourceNodeId)?.error }}</span>
          <span v-else-if="clip.sourceNodeId && sourceById(clip.sourceNodeId)?.generating" class="clipState">生成节点正在运行</span>
        </article>
        <el-empty v-if="!scene.clips.length" description="这个场景还没有视频片段" :imageSize="72">
          <el-button type="primary" @click="emit('addClip')">添加第一个片段</el-button>
        </el-empty>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { ElAlert, ElButton, ElEmpty, ElForm, ElFormItem, ElInput, ElOption, ElSelect, ElTag } from "element-plus";
import { IconArrowDown, IconArrowUp, IconPlus, IconTrash } from "@tabler/icons-vue";
import type { DramaClip, DramaScene, SceneRuntimeStatus, VideoSourceNode } from "../dramaModel";

const props = defineProps<{
  scene?: DramaScene;
  isStart: boolean;
  status: SceneRuntimeStatus;
  sourceNodes: VideoSourceNode[];
}>();

const emit = defineEmits<{
  changeTitle: [title: string];
  setStart: [];
  deleteScene: [];
  addClip: [];
  updateClip: [clipId: string, patch: Partial<DramaClip>];
  removeClip: [clipId: string];
  moveClip: [clipId: string, direction: -1 | 1];
}>();

const sourceMap = computed(() => new Map(props.sourceNodes.map(source => [source.id, source])));

function sourceById(id: string) {
  return sourceMap.value.get(id);
}

function clipSourceValue(clip: DramaClip) {
  return clip.sourceNodeId ?? (clip.path ? "__workspaceFile" : "");
}

function bindSource(clip: DramaClip, value: string): Partial<DramaClip> {
  if (!value) return { sourceNodeId: undefined, path: clip.path || undefined };
  if (value === "__workspaceFile") return { sourceNodeId: undefined, path: clip.path || "" };
  return { sourceNodeId: value, path: undefined };
}

function clipStatus(clip: DramaClip) {
  if (clip.sourceNodeId) {
    const source = sourceById(clip.sourceNodeId);
    return { ready: !!source?.path, pending: !!source?.generating };
  }
  return { ready: !!clip.path?.trim(), pending: false };
}
</script>

<style scoped lang="scss">
.sceneEditor {
  display: flex;
  flex-direction: column;
  min-height: 0;
  padding: 14px;
  overflow: auto;
  border: 1px solid var(--el-border-color-light);
  border-radius: var(--el-border-radius-base);
  background: var(--el-bg-color);
}

.editorHeader,
.clipHeader {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.editorHeader {
  margin-bottom: 14px;
  > div:first-child { display: grid; gap: 4px; }
  span { color: var(--el-text-color-secondary); font-size: 12px; }
}

.headerActions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 4px; }

.sceneForm { margin-bottom: 8px; }
.clipList { display: grid; gap: 12px; }

.clipCard {
  display: grid;
  gap: 12px;
  padding: 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
  background: var(--el-fill-color-blank);
}

.clipHeader > div:first-child { display: flex; align-items: center; gap: 8px; }
.clipActions { display: flex; gap: 2px; }
.fieldGrid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 10px; }
.fieldLabel { display: grid; gap: 6px; color: var(--el-text-color-regular); font-size: 12px; }
.sourceOption { display: flex; justify-content: space-between; gap: 20px; width: 100%; color: var(--el-text-color-secondary); }
.clipError { color: var(--el-color-danger); font-size: 12px; }
.clipState { color: var(--el-text-color-secondary); font-size: 12px; }

@media (max-width: 820px) {
  .fieldGrid { grid-template-columns: 1fr; }
}
</style>
