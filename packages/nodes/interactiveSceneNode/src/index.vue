<template>
  <nodeSkeleton
    v-bind="nodeProps"
    :topVisible="node.selected"
    :bottomVisible="false"
    topWidth="max-content"
    :style="{ width: '340px' }"
>
    <div class="sceneContent">
      <div class="sceneHeader">
        <div class="sceneTitle">
          <strong>{{ scene.title || '未命名场景' }}</strong>
          <span>{{ incomingVideos.length + scene.manualClips.length }} 个视频片段</span>
        </div>
        <el-tag :type="modeType" size="small">{{ modeLabel }}</el-tag>
      </div>

      <el-input :modelValue="scene.title" maxlength="200" placeholder="场景标题" aria-label="场景标题" @update:modelValue="updateTitle" />

      <el-radio-group :modelValue="scene.mode" size="small" aria-label="场景结束方式" @update:modelValue="setMode">
        <el-radio-button value="end">结局</el-radio-button>
        <el-radio-button value="next">自动续接</el-radio-button>
        <el-radio-button value="choices">互动选项</el-radio-button>
      </el-radio-group>

      <div class="videoSection">
        <div class="sectionHeader">
          <span>视频片段</span>
          <el-button text :icon="IconPlus" @click="addManualClip">工作区文件</el-button>
        </div>
        <div v-if="incomingVideos.length" class="videoList">
          <div v-for="video in incomingVideos" :key="video.edgeId" class="videoItem">
            <icon-video :size="14" />
            <span>{{ video.label }}</span>
            <el-tag v-if="video.ready" size="small" type="success">已就绪</el-tag>
            <el-tag v-else size="small" type="warning">待生成</el-tag>
          </div>
        </div>
        <div v-for="(clip, index) in scene.manualClips" :key="clip.id" class="manualClip">
          <el-input :modelValue="clip.path" placeholder="工作区视频路径" aria-label="工作区视频路径" @update:modelValue="value => updateManualClip(clip.id, value)" />
          <el-button text type="danger" :icon="IconTrash" aria-label="删除工作区片段" @click="removeManualClip(clip.id)" />
          <span class="clipIndex">{{ index + 1 }}</span>
        </div>
        <span v-if="!incomingVideos.length && !scene.manualClips.length" class="emptyHint">把视频节点的输出连到左侧“视频片段”端口</span>
      </div>

      <div class="povSection">
        <div class="sectionHeader">
          <span>第一人称分镜</span>
          <el-button text :icon="IconUser" @click="shotEditorVisible = true">编辑分镜</el-button>
        </div>
        <div class="povStatus">
          <span>{{ scene.shots.length }} 个分镜 / {{ videoCount }} 个视频片段</span>
          <span>{{ scene.povState.eyeHeight || '未填写眼睛高度' }} · {{ scene.povState.bodyState || '未填写身体状态' }}</span>
        </div>
        <span class="emptyHint">固定玩家 POV；每个分镜必须写清视线、动作、手部状态和 H3 音画提示词。</span>
      </div>
      <div v-if="scene.mode === 'next'" class="routeSection">
        <div class="sectionHeader"><span>自动续接</span></div>
        <div class="routeStatus" :class="{ connected: nextTargetLabel }">
          {{ nextTargetLabel ? `→ ${nextTargetLabel}` : '从右侧“自动续接”端口连到目标场景的“剧情输入”' }}
        </div>
      </div>

      <div v-if="scene.mode === 'choices'" class="choiceSection">
        <div class="sectionHeader">
          <span>互动选项</span>
          <el-button text :icon="IconPlus" :disabled="scene.choices.length >= 8" @click="addChoice">添加选项</el-button>
        </div>
        <div v-for="choice in scene.choices" :key="choice.id" class="choiceItem">
          <span class="choiceDot" />
          <el-input :modelValue="choice.label" maxlength="500" placeholder="选项文案" aria-label="选项文案" @update:modelValue="value => updateChoice(choice.id, value)" />
          <span class="choiceTarget" :class="{ connected: choiceTargetLabel(choice.id) }" :title="choiceTargetLabel(choice.id) || '尚未连接目标场景'">
            {{ choiceTargetLabel(choice.id) || '未连接' }}
          </span>
          <el-button text type="danger" :icon="IconTrash" aria-label="删除选项" @click="removeChoice(choice.id)" />
        </div>
        <span v-if="!scene.choices.length" class="emptyHint">添加选项后，从节点右侧对应的选项端口连接到目标场景。</span>
      </div>

      <div v-if="connections.length" class="connectionSummary">
        <span v-for="connection in connections" :key="connection.id">{{ connection.label }}</span>
      </div>
    </div>
  </nodeSkeleton>
  <firstPersonEditor v-model:visible="shotEditorVisible" :scene="scene" :videoCount="videoCount" />
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { useVueFlow } from "@vue-flow/core";
import { ElButton, ElInput, ElRadioButton, ElRadioGroup, ElTag } from "element-plus";
import { IconGitBranch, IconPlus, IconTrash, IconUser } from "@tabler/icons-vue";
import { isNodeOutput, nodeSkeleton, nodeTools, useNode, z, type NodeHandle } from "@solodrama/nodes-scaffold/runtime";
import {
  createFirstPersonPovState,
  createInteractiveSceneData,
  interactiveSceneNodeType,
  type InteractiveSceneChoice,
  type InteractiveSceneData,
  type InteractiveSceneMode,
} from "@solodrama/node-shared/interactiveDrama";
import firstPersonEditor from "./components/firstPersonEditor.vue";

defineOptions({
  inheritAttrs: false,
  icon: IconGitBranch,
  handles: [
    { id: "in", type: "target", dataType: "STORY", label: "剧情输入" },
    { id: "video", type: "target", dataType: "VIDEO", label: "视频片段" },
    { id: "entry", type: "source", dataType: "STORY", label: "入口" },
    { id: "next", type: "source", dataType: "STORY", label: "自动续接" },
  ] satisfies NodeHandle[],
});

type SceneNodeData = { label?: string; scene?: InteractiveSceneData };
const { id, node, nodeProps, handles, nodeEvent, updateNodeInternals } = useNode({ label: "互动场景" });
const flow = useVueFlow();
const data = computed(() => node.data as SceneNodeData);
data.value.scene ??= createInteractiveSceneData(String(node.data.label || "新场景"));
data.value.scene.povState = { ...createFirstPersonPovState(), ...(data.value.scene.povState ?? {}) };
if (!data.value.scene.shots) data.value.scene.shots = [];
for (const shot of data.value.scene.shots) {
  shot.generationMode ||= "T2VA";
  shot.references ||= [];
}
const scene = computed(() => data.value.scene!);
const shotEditorVisible = ref(false);

const modeLabel = computed(() => ({ end: "结局", next: "自动续接", choices: "互动选项" })[scene.value.mode]);
const modeType = computed(() => scene.value.mode === "end" ? "info" : scene.value.mode === "next" ? "success" : "primary");

const incomingVideoEdges = computed(() => flow.getEdges.value.filter(edge => edge.target === id && edge.targetHandle === "video"));
const videoCount = computed(() => incomingVideos.value.length + scene.value.manualClips.length);
const incomingVideos = computed(() => incomingVideoEdges.value.flatMap(edge => {
  const sourceNode = flow.findNode(edge.source);
  const output = sourceNode?.data?.outputs?.video;
  const video = output && isNodeOutput(output) && output.dataType === "VIDEO" ? output.value : undefined;
  return [{
    edgeId: edge.id,
    label: String(sourceNode?.data?.label || sourceNode?.label || edge.source),
    ready: !!video,
  }];
}));

const nextEdge = computed(() => flow.getEdges.value.find(edge => edge.source === id && edge.sourceHandle === "next"));
const nextTargetLabel = computed(() => {
  const target = nextEdge.value ? flow.findNode(nextEdge.value.target) : undefined;
  return target && target.type === interactiveSceneNodeType ? String(target.data?.label || target.label || target.id) : "";
});

function choiceEdge(choiceId: string) {
  return flow.getEdges.value.find(edge => edge.source === id && edge.sourceHandle === `choice:${choiceId}`);
}

function choiceTargetLabel(choiceId: string) {
  const edge = choiceEdge(choiceId);
  const target = edge ? flow.findNode(edge.target) : undefined;
  return target && target.type === interactiveSceneNodeType ? String(target.data?.label || target.label || target.id) : "";
}

const connections = computed(() => {
  const list: { id: string; label: string }[] = [];
  if (nextTargetLabel.value) list.push({ id: "next", label: `自动续接 → ${nextTargetLabel.value}` });
  for (const choice of scene.value.choices) {
    const target = choiceTargetLabel(choice.id);
    if (target) list.push({ id: choice.id, label: `${choice.label || "选项"} → ${target}` });
  }
  return list;
});

function syncHandles() {
  const list: NodeHandle[] = [
    { id: "in", type: "target", dataType: "STORY", label: "剧情输入" },
    { id: "video", type: "target", dataType: "VIDEO", label: "视频片段" },
    { id: "entry", type: "source", dataType: "STORY", label: "入口" },
  ];
  if (scene.value.mode === "next") list.push({ id: "next", type: "source", dataType: "STORY", label: "自动续接" });
  if (scene.value.mode === "choices") {
    for (const choice of scene.value.choices) list.push({ id: `choice:${choice.id}`, type: "source", dataType: "STORY", label: choice.label || "选项" });
  }
  handles.value = list;
  void nextTick(() => updateNodeInternals());
}

watch(() => [scene.value.mode, scene.value.choices.map(choice => `${choice.id}:${choice.label}`).join("|")], syncHandles, { immediate: true });

function updateTitle(value: string) {
  scene.value.title = value;
  node.data.label = value;
}

function removeEdgeByHandle(handle: string) {
  const ids = flow.getEdges.value.filter(edge => edge.source === id && edge.sourceHandle === handle).map(edge => edge.id);
  if (ids.length) flow.removeEdges(ids);
}

function setMode(value: string | number | boolean | undefined) {
  const nextMode = String(value) as InteractiveSceneMode;
  if (!(["end", "next", "choices"] as string[]).includes(nextMode)) return;
  if (nextMode !== "next") removeEdgeByHandle("next");
  if (nextMode !== "choices") for (const choice of scene.value.choices) removeEdgeByHandle(`choice:${choice.id}`);
  scene.value.mode = nextMode;
  if (nextMode === "choices" && !scene.value.choices.length) addChoice();
}

function addChoice() {
  if (scene.value.choices.length >= 8) return;
  const choice: InteractiveSceneChoice = { id: crypto.randomUUID(), label: `选项 ${scene.value.choices.length + 1}` };
  scene.value.choices.push(choice);
  scene.value.mode = "choices";
}

function updateChoice(choiceId: string, label: string) {
  const choice = scene.value.choices.find(item => item.id === choiceId);
  if (choice) choice.label = label;
}

function removeChoice(choiceId: string) {
  removeEdgeByHandle(`choice:${choiceId}`);
  scene.value.choices = scene.value.choices.filter(choice => choice.id !== choiceId);
}

function addManualClip() {
  scene.value.manualClips.push({ id: crypto.randomUUID(), title: "", path: "", mimeType: "video/mp4" });
}

function updateManualClip(clipId: string, path: string) {
  const clip = scene.value.manualClips.find(item => item.id === clipId);
  if (clip) clip.path = path;
}

function removeManualClip(clipId: string) {
  scene.value.manualClips = scene.value.manualClips.filter(clip => clip.id !== clipId);
}

nodeTools.register({
  name: "getScene",
  description: "读取场景标题、结束方式、选项、视频输入和画布连接状态。",
  parameters: z.strictObject({}),
  execute() {
    return {
      scene: JSON.parse(JSON.stringify(scene.value)) as InteractiveSceneData,
      incomingVideos: incomingVideos.value,
      nextTarget: nextTargetLabel.value,
      choices: scene.value.choices.map(choice => ({ ...choice, target: choiceTargetLabel(choice.id) })),
    };
  },
});

nodeTools.register({
  name: "setScene",
  description: "修改场景标题、结束方式和选项文案；连接关系仍通过画布端口操作。",
  parameters: z.strictObject({
    title: z.string().max(200).optional(),
    mode: z.enum(["end", "next", "choices"]).optional(),
    choices: z.array(z.strictObject({ id: z.string().min(1).max(128).optional(), label: z.string().max(500) })).max(8).optional(),
  }),
  execute(input) {
    if (input.title !== undefined) updateTitle(input.title);
    if (input.choices) scene.value.choices = input.choices.map(choice => ({ id: choice.id || crypto.randomUUID(), label: choice.label }));
    if (input.mode) setMode(input.mode);
    else if (input.choices) setMode("choices");
    return { scene: JSON.parse(JSON.stringify(scene.value)) as InteractiveSceneData };
  },
});

nodeTools.register({
  name: "setManualClips",
  description: "设置场景直接引用的工作区视频路径；已连接视频节点的片段由画布连线提供。",
  parameters: z.strictObject({
    clips: z.array(z.strictObject({ path: z.string().min(1).max(4096), mimeType: z.string().min(1).max(256).optional(), title: z.string().max(120).optional() })).max(64),
  }),
  execute({ clips }) {
    scene.value.manualClips = clips.map(clip => ({ id: crypto.randomUUID(), path: clip.path, mimeType: clip.mimeType || "video/mp4", title: clip.title || "" }));
    return { clips: scene.value.manualClips };
  },
});

nodeEvent.on("copy", () => ({ scene: JSON.parse(JSON.stringify(scene.value)) as InteractiveSceneData }));
</script>

<style scoped lang="scss">
.sceneContent { display: grid; gap: 10px; padding: 2px; }
.sceneHeader { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
.sceneTitle { display: grid; gap: 3px; min-width: 0; }
.sceneTitle strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 14px; }
.sceneTitle span { color: var(--el-text-color-secondary); font-size: 11px; }
.videoSection, .povSection, .routeSection, .choiceSection { display: grid; gap: 7px; padding-top: 8px; border-top: 1px solid var(--el-border-color-lighter); }
.sectionHeader { display: flex; align-items: center; justify-content: space-between; gap: 8px; color: var(--el-text-color-secondary); font-size: 11px; }
.videoList { display: grid; gap: 4px; }
.videoItem { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 6px; font-size: 11px; }
.videoItem span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.manualClip { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; align-items: center; gap: 4px; }
.clipIndex { color: var(--el-text-color-placeholder); font-size: 10px; }
.povStatus { display: grid; gap: 3px; color: var(--el-text-color-secondary); font-size: 11px; line-height: 1.5; }
.emptyHint, .routeStatus { color: var(--el-text-color-placeholder); font-size: 11px; line-height: 1.5; }
.routeStatus.connected { color: var(--el-color-success); }
.choiceItem { display: grid; grid-template-columns: 8px minmax(0, 1fr) minmax(80px, auto) auto; align-items: center; gap: 6px; }
.choiceDot { width: 6px; height: 6px; border-radius: 50%; background: var(--el-color-primary); }
.choiceTarget { overflow: hidden; color: var(--el-text-color-placeholder); font-size: 10px; text-overflow: ellipsis; white-space: nowrap; }
.choiceTarget.connected { color: var(--el-color-success); }
.connectionSummary { display: flex; flex-wrap: wrap; gap: 4px; color: var(--el-color-success); font-size: 10px; }
</style>
