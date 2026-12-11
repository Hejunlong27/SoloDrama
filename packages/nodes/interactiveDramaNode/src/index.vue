<template>
  <nodeSkeleton
    v-bind="nodeProps"
    v-model:bottomVisible="node.selected"
    :topVisible="node.selected"
    topWidth="max-content"
    :downloadUrl="gameDownloadUrl"
    downloadName="game.json"
    @fullscreen="openEditor">
    <template #topActions>
      <el-button :icon="IconEdit" text @click.stop="openEditor">打开编辑器</el-button>
      <el-button :icon="IconPlayerPlay" text :disabled="!project.scenes.some(scene => scene.clips.length)" @click.stop="openPreview">预览</el-button>
      <el-button :icon="IconSparkles" text :loading="generationState.status === 'running'" :disabled="!missingGenerationCount" @click.stop="confirmGenerate">生成缺失视频</el-button>
      <el-button :icon="IconPackageExport" text :loading="exportState.status === 'running'" @click.stop="confirmExport">导出互动游戏包</el-button>
    </template>

    <div class="dramaSummary">
      <div class="summaryHero">
        <div class="summaryIcon"><icon-affiliate :size="24" stroke="1.6" /></div>
        <div>
          <strong>{{ project.title }}</strong>
          <span>{{ project.scenes.length }} 个场景 · 入口「{{ startScene?.title || '未设置' }}」</span>
        </div>
      </div>
      <div class="summaryStats">
        <span><b>{{ readySceneCount }}</b> 就绪场景</span>
        <span><b>{{ choiceCount }}</b> 互动选项</span>
        <span><b>{{ connectorCount }}</b> 自动连接</span>
      </div>
      <el-alert
        v-if="validation.errors.length"
        :title="`剧情结构有 ${validation.errors.length} 个错误，导出前需要修复`"
        type="error"
        :closable="false"
        show-icon />
      <el-alert
        v-else-if="validation.warnings.length"
        :title="`剧情结构有 ${validation.warnings.length} 个提醒`"
        type="warning"
        :closable="false"
        show-icon />
      <div class="summaryActions">
        <el-button type="primary" :icon="IconLayoutDashboard" @click="openEditor">编辑剧情</el-button>
        <el-button :icon="IconPlayerPlay" @click="openPreview">互动预览</el-button>
      </div>
      <div v-if="generationState.status === 'running'" class="runtimeState">
        <span>{{ generationState.message || '正在调度视频生成…' }}</span>
        <el-progress :percentage="generationProgress" :showText="false" />
      </div>
      <div v-if="exportState.status === 'running'" class="runtimeState">
        <span>{{ exportState.message || '正在导出互动游戏包…' }}</span>
        <el-progress :percentage="exportProgress" :showText="false" />
      </div>
    </div>
  </nodeSkeleton>

  <el-dialog
    v-model="editorVisible"
    class="interactiveDramaDialog"
    title="互动影游编辑器"
    width="min(1500px, calc(100vw - 24px))"
    top="2vh"
    appendToBody
    destroyOnClose>
    <div class="editorShell">
      <header class="editorHeader">
        <div class="titleArea">
          <el-input :modelValue="project.title" maxlength="200" aria-label="剧情标题" @update:modelValue="updateProjectTitle" />
          <span>{{ project.scenes.length }} 个场景 · {{ project.startSceneId ? '入口已连接' : '入口未连接' }}</span>
        </div>
        <div class="editorActions">
          <el-button :icon="IconPlus" @click="addSceneNode">新增场景节点</el-button>
          <el-button :icon="IconSparkles" :loading="generationState.status === 'running'" :disabled="!missingGenerationCount" @click="confirmGenerate">生成缺失视频</el-button>
          <el-button v-if="generationState.status === 'running'" type="danger" plain @click="cancelGeneration">取消生成</el-button>
          <el-button type="primary" :icon="IconPackageExport" :loading="exportState.status === 'running'" @click="confirmExport">导出</el-button>
          <el-button v-if="exportState.status === 'running'" type="danger" plain @click="cancelExport">取消导出</el-button>
        </div>
      </header>

      <el-alert
        v-if="validation.errors.length"
        type="error"
        :closable="false"
        show-icon
        title="剧情结构需要修复">
        <ul class="issueList">
          <li v-for="issue in validation.errors.slice(0, 6)" :key="`${issue.code}-${issue.sceneId}-${issue.choiceId}`">{{ issue.message }}</li>
          <li v-if="validation.errors.length > 6">另有 {{ validation.errors.length - 6 }} 项错误</li>
        </ul>
      </el-alert>
      <el-alert
        v-else-if="validation.warnings.length || bilibiliWarnings.length"
        type="warning"
        :closable="false"
        show-icon
        :title="`${validation.warnings.length + bilibiliWarnings.length} 个制作提醒`">
        <ul class="issueList">
          <li v-for="issue in [...validation.warnings, ...bilibiliWarnings].slice(0, 6)" :key="`${issue.code}-${issue.message}`">{{ issue.message }}</li>
          <li v-if="validation.warnings.length + bilibiliWarnings.length > 6">另有 {{ validation.warnings.length + bilibiliWarnings.length - 6 }} 项提醒</li>
        </ul>
      </el-alert>
      <el-alert
        v-if="generationState.status === 'running' || generationState.status === 'failed' || generationState.status === 'interrupted' || generationState.error"
        :type="generationState.status === 'failed' ? 'error' : 'warning'"
        :closable="false"
        show-icon
        :title="generationState.error || generationState.message || '视频生成中'">
        <el-progress v-if="generationState.status === 'running'" :percentage="generationProgress" />
      </el-alert>
      <el-alert
        v-if="exportState.outputPath"
        type="success"
        :closable="false"
        show-icon
        :title="exportState.status === 'running' ? '正在导出互动游戏包' : `已导出：${exportState.outputPath}`">
        <el-progress v-if="exportState.status === 'running'" :percentage="exportProgress" />
      </el-alert>

      <el-tabs v-model="activeTab" class="editorTabs">
        <el-tab-pane label="剧情树" name="tree">
          <div class="treeWorkspace">
            <storyTree
              :project="project"
              :selectedSceneId="selectedSceneId"
              :statuses="sceneStatuses"
              @selectScene="selectScene"
              @addScene="addSceneNode" />
            <aside class="canvasHint">
              <strong>在画布中编辑剧情</strong>
              <p>场景标题、结束方式和选项文案在“互动影游 · 场景”节点中编辑。场景之间的连接、视频输入和入口关系直接使用画布端口连线。</p>
              <p>把入口场景的“入口”端口连接到本节点的“入口场景”端口，导出时才会识别为故事起点。</p>
            </aside>
          </div>
        </el-tab-pane>
        <el-tab-pane label="连接器" name="connector">
          <div class="overviewPanel">
            <div v-for="scene in project.scenes" :key="scene.id" class="overviewRow">
              <strong>{{ scene.title || scene.id }}</strong>
              <span v-if="scene.nextSceneId">自动续接 → {{ sceneName(scene.nextSceneId) }}</span>
              <span v-else-if="scene.choices.length">{{ scene.choices.map(choice => `${choice.label || '选项'} → ${choice.targetSceneId ? sceneName(choice.targetSceneId) : '未连接'}`).join('；') }}</span>
              <span v-else>结局</span>
            </div>
            <el-empty v-if="!project.scenes.length" description="画布中还没有互动场景节点" :imageSize="72" />
          </div>
        </el-tab-pane>
        <el-tab-pane label="选择器" name="choice">
          <div class="overviewPanel">
            <div v-for="scene in project.scenes.filter(item => item.choices.length)" :key="scene.id" class="overviewRow choiceOverview">
              <strong>{{ scene.title || scene.id }}</strong>
              <div v-for="choice in scene.choices" :key="choice.id" class="choiceRow">
                <span>{{ choice.label || '未命名选项' }}</span>
                <span :class="{ missing: !choice.targetSceneId }">{{ choice.targetSceneId ? `→ ${sceneName(choice.targetSceneId)}` : '未连接目标场景' }}</span>
              </div>
            </div>
            <el-empty v-if="!project.scenes.some(item => item.choices.length)" description="画布中还没有互动选项" :imageSize="72" />
          </div>
        </el-tab-pane>
        <el-tab-pane label="第一人称" name="firstPerson">
          <div class="overviewPanel firstPersonPanel">
            <el-alert type="warning" :closable="false" show-icon title="互动影游固定采用玩家第一人称视角。全局契约用于约束所有场景和镜头。" />
            <div class="fieldGrid">
              <el-input v-model="firstPerson.protagonist" placeholder="玩家角色说明" aria-label="玩家角色说明" />
              <el-input v-model="firstPerson.eyeHeight" placeholder="眼睛高度" aria-label="全局眼睛高度" />
              <el-select v-model="firstPerson.handedness" aria-label="惯用手">
                <el-option label="右手" value="right" />
                <el-option label="左手" value="left" />
                <el-option label="双手" value="both" />
                <el-option label="不显示手" value="none" />
              </el-select>
              <el-input v-model="firstPerson.visibleBodyParts" placeholder="允许出现的身体部位" aria-label="允许出现的身体部位" />
            <el-input v-model="firstPerson.playerOutfit" placeholder="玩家固定服装、袖口和饰品" aria-label="玩家固定服装" />
            </div>
          <div class="sectionTitleRow">
            <span class="sectionTitle">角色四视图与连续性参考</span>
            <el-button text :icon="IconPlus" @click="addCharacterReference">添加参考</el-button>
          </div>
          <div v-for="reference in firstPerson.characterReferences" :key="reference.id" class="characterReferenceRow">
            <el-input v-model="reference.name" placeholder="角色名" aria-label="角色参考名称" />
            <el-select v-model="reference.role" aria-label="角色参考类型" @change="updateCharacterReferenceRole(reference)">
              <el-option label="玩家" value="player" />
              <el-option label="角色" value="character" />
              <el-option label="环境" value="environment" />
              <el-option label="道具" value="prop" />
            </el-select>
            <el-input v-model="reference.sheetPath" placeholder="四视图/参考图工作区路径" aria-label="角色参考图路径" />
            <el-input v-model="reference.costume" placeholder="固定服装与饰品" aria-label="角色固定服装" />
            <el-button text type="danger" :icon="IconTrash" aria-label="删除角色参考" @click="removeCharacterReference(reference.id)" />
            <el-input v-model="reference.referencePrompt" class="referencePromptInput" type="textarea" :autosize="{ minRows: 3, maxRows: 6 }" placeholder="四视图生成提示词" aria-label="四视图生成提示词" />
          </div>
          <el-input v-model="firstPerson.cameraStyle" type="textarea" :autosize="{ minRows: 2, maxRows: 4 }" placeholder="第一人称相机风格" aria-label="第一人称相机风格" />
            <el-input v-model="firstPerson.movementRules" type="textarea" :autosize="{ minRows: 2, maxRows: 4 }" placeholder="身体与头部运动规则" aria-label="身体与头部运动规则" />
            <el-input v-model="firstPerson.audioPerspective" type="textarea" :autosize="{ minRows: 2, maxRows: 4 }" placeholder="第一人称听觉视角" aria-label="第一人称听觉视角" />
            <el-input v-model="forbiddenBreaksText" type="textarea" :autosize="{ minRows: 2, maxRows: 4 }" placeholder="禁止镜头或表述，每行一项" aria-label="第一人称禁止项" />
            <div class="sectionTitle">场景分镜覆盖</div>
            <div v-for="item in firstPersonShotStats" :key="item.sceneId" class="overviewRow">
              <strong>{{ item.title }}</strong>
              <span :class="{ missing: item.shots !== item.videos || !item.povReady }">
                {{ item.shots }}/{{ item.videos }} 分镜 · {{ item.promptReady }} 份提示词 · {{ item.povReady ? 'POV 已填写' : 'POV 未填写' }}
              </span>
            </div>
            <el-empty v-if="!firstPersonShotStats.length" description="画布中还没有互动场景节点" :imageSize="72" />
          </div>
        </el-tab-pane>        <el-tab-pane label="预览器" name="preview">
          <interactivePreviewer :project="project" :resolveClip="resolveClipMedia" />
        </el-tab-pane>
      </el-tabs>
    </div>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, reactive, ref, watch } from "vue";
import { useVueFlow } from "@vue-flow/core";
import { ElAlert, ElButton, ElDialog, ElEmpty, ElInput, ElMessage, ElMessageBox, ElOption, ElProgress, ElSelect, ElTabPane, ElTabs } from "element-plus";
import { IconAffiliate, IconEdit, IconLayoutDashboard, IconPackageExport, IconPlayerPlay, IconPlus, IconSparkles, IconTrash } from "@tabler/icons-vue";
import { isNodeOutput, nodeSkeleton, nodeTools, useNode, useNodeFfmpeg, useNodeToolsContext, z, type NodeHandle, type NodeMediaValue } from "@solodrama/nodes-scaffold/runtime";
import { useNodePersistence } from "@solodrama/nodes-scaffold/nodeDocument";
import { createFirstPersonCharacterReference, createFirstPersonPovState, createInteractiveSceneData, defaultCharacterFourViewPrompt, defaultPlayerFourViewPrompt, interactiveSceneNodeType, type FirstPersonCharacterReference, type FirstPersonProjectSettings, type InteractiveSceneData } from "@solodrama/node-shared/interactiveDrama";
import storyTree from "./components/storyTree.vue";
import interactivePreviewer from "./components/interactivePreviewer.vue";
import {
  composeFirstPersonH3Prompt,
  dramaProjectSchema,
  getBilibiliWarnings,
  getSceneOrder,
  snapshotProject,
  validateDramaProject,
  type DramaClip,
  type DramaProject,
  type DramaScene,
  type SceneRuntimeStatus,
  type VideoSourceNode,
} from "./dramaModel";
import { normalizeWorkspacePath, renderSceneVideo, safeOutputName } from "./mediaAssembly";
import {
  buildBilibiliChecklist,
  buildBilibiliGuide,
  buildBilibiliPlan,
  buildGameHtml,
  buildGameManifest,
  buildAndroidProjectFiles,
  type ExportedScene,
} from "./gameExporter";

defineOptions({
  inheritAttrs: false,
  icon: IconAffiliate,
  handles: [
    { id: "start", type: "target", dataType: "STORY", label: "入口场景" },
    { id: "game", type: "source", dataType: "FILE", label: "互动游戏清单" },
  ] satisfies NodeHandle[],
});

type RuntimeState = {
  status: "idle" | "running" | "interrupted" | "succeeded" | "failed" | "cancelled";
  message: string;
  error: string;
  errorSceneId: string;
  queueId: string;
  currentSceneId: string;
  currentSourceNodeId: string;
  total: number;
  completed: number;
  startedAt: number;
  finishedAt: number;
};


type DramaRuntimeData = { generation?: RuntimeState; export?: RuntimeState & { outputPath: string } };
type DramaNodeData = { label?: string; runtime?: DramaRuntimeData; firstPerson?: FirstPersonProjectSettings };

const { id, node, config, nodeProps, outputs, nodeEvent, files } = useNode({ label: "互动影游" });
const flow = useVueFlow();
const getNodeTools = useNodeToolsContext();
const createFfmpeg = useNodeFfmpeg();
const getPersistence = useNodePersistence();

const nodeData = computed(() => node.data as DramaNodeData);
if (!nodeData.value.firstPerson) {
  nodeData.value.firstPerson = {
    perspective: "firstPerson",
    protagonist: "",
    eyeHeight: "约 1.65m",
    handedness: "right",
    visibleBodyParts: "双手和双臂，必要时允许鞋尖或衣物边缘；不显示玩家面部",
    playerOutfit: "黑色修身西装外套、象牙白丝质内搭、银色袖扣、右手无名指细银戒",
    cameraStyle: "固定玩家眼睛视角，轻微呼吸和头部运动，不切换为第三人称",
    movementRules: "身体移动带动镜头；避免无来源的漂移、环绕和无人机式运动",
    audioPerspective: "以玩家双耳位置为听觉中心，保留呼吸、衣料摩擦和空间遮挡",
    characterReferences: [],
    forbiddenBreaks: ["第三人称", "反打", "过肩", "客观机位", "玩家全身可见"],
  } satisfies FirstPersonProjectSettings;
}

function buildCanvasProject(): DramaProject {
  const sceneNodes = flow.getNodes.value.filter(sceneNode => sceneNode.type === interactiveSceneNodeType);
  const sceneNodeIds = new Set(sceneNodes.map(sceneNode => sceneNode.id));
  const edges = flow.getEdges.value;
  const startEdge = edges.find(edge => edge.target === id && edge.targetHandle === "start" && sceneNodeIds.has(edge.source));
  const scenes = sceneNodes.map(sceneNode => {
    const sceneData = sceneNode.data?.scene as InteractiveSceneData | undefined;
    const povState = { ...createFirstPersonPovState(), ...(sceneData?.povState ?? {}) };
    const shots = (sceneData?.shots ?? []).map(shot => ({
      ...shot,
      generationMode: shot.generationMode || "T2VA",
      references: shot.references || [],
      dialogue: shot.dialogue || [],
    }));
    const videoClips: DramaClip[] = edges
      .filter(edge => edge.target === sceneNode.id && edge.targetHandle === "video")
      .flatMap((edge, index) => {
        const sourceNode = flow.findNode(edge.source);
        const output = sourceNode?.data?.outputs?.video;
        if (!output || !isNodeOutput(output) || output.dataType !== "VIDEO") return [];
        return [{
          id: edge.id,
          title: shots[index]?.title || String(sourceNode?.data?.label || sourceNode?.label || edge.source),
          sourceNodeId: edge.source,
          mimeType: output.value.mimeType,
          prompt: shots[index] ? composeFirstPersonH3Prompt(nodeData.value.firstPerson, povState, shots[index]) : "",
        }];
      });
    const manualClips: DramaClip[] = (sceneData?.manualClips ?? []).filter(clip => clip.path.trim()).map((clip, index) => ({
      id: clip.id,
      title: clip.title,
      path: clip.path,
      mimeType: clip.mimeType || "video/mp4",
      prompt: shots[videoClips.length + index] ? composeFirstPersonH3Prompt(nodeData.value.firstPerson, povState, shots[videoClips.length + index]!) : "",
    }));
    const nextEdge = sceneData?.mode === "next"
      ? edges.find(edge => edge.source === sceneNode.id && edge.sourceHandle === "next" && sceneNodeIds.has(edge.target))
      : undefined;
    const choices = sceneData?.mode === "choices"
      ? (sceneData.choices ?? []).map(choice => {
        const edge = edges.find(item => item.source === sceneNode.id && item.sourceHandle === `choice:${choice.id}` && sceneNodeIds.has(item.target));
        return { id: choice.id, label: choice.label, targetSceneId: edge?.target ?? "" };
      })
      : [];
    return {
      id: sceneNode.id,
      title: sceneData?.title || String(sceneNode.data?.label || sceneNode.label || "未命名场景"),
      clips: [...videoClips, ...manualClips],
      ...(nextEdge ? { nextSceneId: nextEdge.target } : {}),
      choices,
      povState,
      shots,
    };
  });
  return {
    kind: "solodramaInteractiveDrama",
    version: 1,
    revision: 0,
    title: String(node.data.label || "互动影游"),
    startSceneId: startEdge?.source ?? "",
    scenes,
    ...(nodeData.value.firstPerson ? { firstPerson: nodeData.value.firstPerson } : {}),
    updatedAt: Date.now(),
  };
}

const project = computed(buildCanvasProject);
const editorVisible = ref(false);
const activeTab = ref<"tree" | "connector" | "choice" | "firstPerson" | "preview">("tree");
const selectedSceneId = ref(project.value.startSceneId);

const generationState = reactive<RuntimeState>({
  status: "idle", message: "", error: "", errorSceneId: "", queueId: "", currentSceneId: "", currentSourceNodeId: "",
  total: 0, completed: 0, startedAt: 0, finishedAt: 0,
});
const savedGeneration = nodeData.value.runtime?.generation;
const savedExport = nodeData.value.runtime?.export;
const exportState = reactive<RuntimeState & { outputPath: string }>({
  status: "idle", message: "", error: "", errorSceneId: "", queueId: "", currentSceneId: "", currentSourceNodeId: "",
  total: 0, completed: 0, startedAt: 0, finishedAt: 0, outputPath: "",
});
if (savedGeneration) Object.assign(generationState, savedGeneration, {
  status: savedGeneration.status === "running" ? "interrupted" : savedGeneration.status,
  message: savedGeneration.status === "running" ? "上次生成在页面关闭时中断，请重新调度以复查绑定节点" : savedGeneration.message,
});
if (savedExport) Object.assign(exportState, savedExport, {
  status: savedExport.status === "running" ? "interrupted" : savedExport.status,
  message: savedExport.status === "running" ? "上次导出在页面关闭时中断，已写出的文件保留" : savedExport.message,
});
let generationController: AbortController | undefined;
let exportController: AbortController | undefined;

const startScene = computed(() => project.value.scenes.find(scene => scene.id === project.value.startSceneId));
const choiceCount = computed(() => project.value.scenes.reduce((total, scene) => total + scene.choices.length, 0));
const connectorCount = computed(() => project.value.scenes.filter(scene => scene.nextSceneId).length);
const firstPerson = computed(() => nodeData.value.firstPerson!);

function addCharacterReference() {
  firstPerson.value.characterReferences.push(createFirstPersonCharacterReference());
}

function removeCharacterReference(referenceId: string) {
  firstPerson.value.characterReferences = firstPerson.value.characterReferences.filter(reference => reference.id !== referenceId);
}

function updateCharacterReferenceRole(reference: FirstPersonCharacterReference) {
  reference.referencePrompt = reference.role === "player" ? defaultPlayerFourViewPrompt : reference.role === "character" ? defaultCharacterFourViewPrompt : "";
}
const forbiddenBreaksText = computed({
  get: () => firstPerson.value.forbiddenBreaks.join("\n"),
  set: value => { firstPerson.value.forbiddenBreaks = value.split(/\r?\n/).map(item => item.trim()).filter(Boolean); },
});
const firstPersonShotStats = computed(() => project.value.scenes.map(scene => ({
  sceneId: scene.id,
  title: scene.title || scene.id,
  shots: scene.shots.length,
  videos: scene.clips.length,
  promptReady: scene.shots.filter(shot => shot.prompt.integratedMultimodalDescription.trim()).length,
  povReady: !!scene.povState?.eyeHeight.trim(),
})));
const validation = computed(() => validateDramaProject(project.value));
const bilibiliWarnings = computed(() => getBilibiliWarnings(project.value));
const gameOutput = computed(() => {
  const output = outputs.value.game;
  return output?.dataType === "FILE" ? output.value : undefined;
});
const gameDownloadUrl = computed(() => gameOutput.value?.url || "");

function exportedSettings() {
  return {
    width: Math.max(2, Number(config.value.width) || 1080),
    height: Math.max(2, Number(config.value.height) || 1920),
    fps: Math.max(1, Number(config.value.fps) || 30),
    outputDirectory: typeof config.value.outputDirectory === "string" && config.value.outputDirectory.trim() ? config.value.outputDirectory.trim() : "互动影游",
    androidPackageName: typeof config.value.androidPackageName === "string" && config.value.androidPackageName.trim() ? config.value.androidPackageName.trim() : "com.solodrama.interactivegame",
    androidAppName: typeof config.value.androidAppName === "string" ? config.value.androidAppName.trim() : "",
  };
}
async function persistRuntime(signal?: AbortSignal) {
  nodeData.value.runtime = {
    generation: JSON.parse(JSON.stringify(generationState)) as RuntimeState,
    export: JSON.parse(JSON.stringify(exportState)) as RuntimeState & { outputPath: string },
  };
  await getPersistence?.()?.save(signal).catch(() => {});
}
if (savedGeneration?.status === "running" || savedExport?.status === "running") void persistRuntime();

function getVideoOutput(nodeId: string): NodeMediaValue | undefined {
  const sourceNode = flow.findNode(nodeId);
  const output = sourceNode?.data?.outputs?.video;
  if (!output || !isNodeOutput(output) || output.dataType !== "VIDEO") return;
  return output.value;
}

const nodeToolVersion = computed(() => getNodeTools().version);
const videoSourceNodes = computed<VideoSourceNode[]>(() => {
  void nodeToolVersion.value;
  return flow.getNodes.value.flatMap(sourceNode => {
    if (sourceNode.id === id) return [];
    const output = sourceNode.data?.outputs?.video;
    const video = output && isNodeOutput(output) && output.dataType === "VIDEO" ? output.value : undefined;
    const tools = [...getNodeTools().list([sourceNode.id])];
    const canGenerate = tools.some(tool => tool.name === "node:generateVideo");
    if (!video && !canGenerate) return [];
    const mediaTask = (sourceNode.data as { mediaTask?: { state?: string; error?: string } }).mediaTask;
    return [{
      id: sourceNode.id,
      label: String(sourceNode.data?.label || sourceNode.label || sourceNode.id),
      path: video?.url,
      mimeType: video?.mimeType,
      canGenerate,
      generating: !!mediaTask?.state && ["submitting", "submitted", "running", "interrupted", "unknown"].includes(mediaTask.state),
      error: typeof mediaTask?.error === "string" ? mediaTask.error : undefined,
    } satisfies VideoSourceNode];
  });
});

function resolveClipMedia(clip: DramaClip): NodeMediaValue | undefined {
  if (clip.sourceNodeId) return getVideoOutput(clip.sourceNodeId);
  const path = clip.path?.trim();
  return path ? { url: path, mimeType: clip.mimeType || "video/mp4" } : undefined;
}

const sceneStatuses = computed<Record<string, SceneRuntimeStatus>>(() => Object.fromEntries(project.value.scenes.map(scene => {
  const ready = scene.clips.filter(clip => !!resolveClipMedia(clip)).length;
  const total = scene.clips.length;
  return [scene.id, {
    ready,
    total,
    generating: generationState.status === "running" && generationState.currentSceneId === scene.id,
    missing: Math.max(0, total - ready),
    ...(generationState.errorSceneId === scene.id && generationState.error ? { error: generationState.error } : {}),
  }];
})));

const readySceneCount = computed(() => Object.values(sceneStatuses.value).filter(status => status.total > 0 && status.ready === status.total).length);
const missingGenerationCount = computed(() => project.value.scenes.reduce((total, scene) => total + scene.clips.filter(clip => clip.sourceNodeId && !resolveClipMedia(clip)).length, 0));
const generationProgress = computed(() => generationState.total ? Math.round(generationState.completed / generationState.total * 100) : 0);
const exportProgress = computed(() => exportState.total ? Math.round(exportState.completed / exportState.total * 100) : 0);

watch(() => project.value.scenes, scenes => {
  if (!scenes.some(scene => scene.id === selectedSceneId.value)) selectedSceneId.value = scenes[0]?.id || "";
}, { deep: false });
watch(() => generationState.status, status => {
  if (status === "failed" && generationState.error) ElMessage.error(generationState.error);
  if (status === "succeeded") ElMessage.success(generationState.message || "视频生成完成");
});
watch(() => exportState.status, status => {
  if (status === "failed" && exportState.error) ElMessage.error(exportState.error);
  if (status === "succeeded") ElMessage.success(exportState.message || "互动游戏包导出完成");
});

function updateProjectTitle(value: string) {
  node.data.label = value;
}

function selectScene(sceneId: string) {
  selectedSceneId.value = sceneId;
}

function sceneName(sceneId: string) {
  return project.value.scenes.find(scene => scene.id === sceneId)?.title || sceneId;
}

function openEditor() {
  if (!project.value.scenes.some(scene => scene.id === selectedSceneId.value)) selectedSceneId.value = project.value.startSceneId || project.value.scenes[0]?.id || "";
  editorVisible.value = true;
}

function openPreview() {
  editorVisible.value = true;
  activeTab.value = "preview";
}

function addSceneNode() {
  const sceneId = crypto.randomUUID();
  const title = `场景 ${project.value.scenes.length + 1}`;
  flow.addNodes({
    id: sceneId,
    type: interactiveSceneNodeType,
    position: { x: node.computedPosition.x + 520, y: node.computedPosition.y + project.value.scenes.length * 260 },
    data: { label: title, scene: createInteractiveSceneData(title) },
  });
  if (!project.value.startSceneId) {
    flow.addEdges({ id: crypto.randomUUID(), source: sceneId, sourceHandle: "entry", target: id, targetHandle: "start" });
  }
  selectedSceneId.value = sceneId;
}

async function applyStoryPlan(plan: DramaProject) {
  if (flow.getNodes.value.some(sceneNode => sceneNode.type === interactiveSceneNodeType)) {
    throw new Error("画布中已经有互动场景节点；为避免覆盖用户连线，请先在新的画布中应用剧情母版");
  }
  const sceneIds = new Set(plan.scenes.map(scene => scene.id));
  const depth = new Map<string, number>([[plan.startSceneId, 0]]);
  const queue = [plan.startSceneId];
  const byId = new Map(plan.scenes.map(scene => [scene.id, scene]));
  while (queue.length) {
    const currentId = queue.shift()!;
    const current = byId.get(currentId);
    if (!current) continue;
    const targets = [...(current.nextSceneId ? [current.nextSceneId] : []), ...current.choices.map(choice => choice.targetSceneId)];
    for (const target of targets) {
      if (!sceneIds.has(target) || depth.has(target)) continue;
      depth.set(target, (depth.get(currentId) ?? 0) + 1);
      queue.push(target);
    }
  }
  const rows = new Map<number, number>();
  const nodes = plan.scenes.map(scene => {
    const level = depth.get(scene.id) ?? 0;
    const row = rows.get(level) ?? 0;
    rows.set(level, row + 1);
    return {
      id: scene.id,
      type: interactiveSceneNodeType,
      position: { x: node.computedPosition.x + 520 + level * 380, y: node.computedPosition.y + row * 280 },
      data: {
        label: scene.title || "未命名场景",
        scene: {
          title: scene.title || "未命名场景",
          mode: scene.choices.length ? "choices" as const : scene.nextSceneId ? "next" as const : "end" as const,
          choices: scene.choices.map(choice => ({ id: choice.id, label: choice.label })),
          manualClips: scene.clips.filter(clip => !clip.sourceNodeId && clip.path).map(clip => ({ id: clip.id, title: clip.title, path: clip.path!, mimeType: clip.mimeType || "video/mp4" })),
          povState: scene.povState ?? createInteractiveSceneData(scene.title).povState,
          shots: scene.shots ?? [],
        },
      },
    };
  });
  nodeData.value.firstPerson = plan.firstPerson;
  flow.addNodes(nodes);
  await nextTick();
  await nextTick();
  const edges = [
    ...(plan.startSceneId ? [{ id: crypto.randomUUID(), source: plan.startSceneId, sourceHandle: "entry", target: id, targetHandle: "start" }] : []),
    ...plan.scenes.flatMap(scene => [
      ...(scene.nextSceneId ? [{ id: crypto.randomUUID(), source: scene.id, sourceHandle: "next", target: scene.nextSceneId, targetHandle: "in" }] : []),
      ...scene.choices.filter(choice => choice.targetSceneId).map(choice => ({ id: crypto.randomUUID(), source: scene.id, sourceHandle: `choice:${choice.id}`, target: choice.targetSceneId, targetHandle: "in" })),
    ]),
  ];
  if (edges.length) flow.addEdges(edges);
  selectedSceneId.value = plan.startSceneId;
}
async function confirmGenerate() {
  if (generationState.status === "running") return;
  const candidates = project.value.scenes.flatMap(scene => scene.clips.filter(clip => clip.sourceNodeId && !resolveClipMedia(clip)).map(clip => ({ scene, clip })));
  if (!candidates.length) {
    ElMessage.info("没有需要生成的视频片段");
    return;
  }
  try {
    await ElMessageBox.confirm(
      `将按照剧情树顺序调度 ${candidates.length} 个视频生成任务。生成会调用现有视频节点，可能产生供应商费用，是否继续？`,
      "生成缺失视频",
      { confirmButtonText: "开始生成", cancelButtonText: "取消", type: "warning" },
    );
  } catch { return; }
  void startGeneration(undefined, false);
}

function assertGenerationReady(scenes: DramaScene[]) {
  const sceneIds = new Set(scenes.map(scene => scene.id));
  const issues = validateDramaProject(project.value).errors.filter(issue => !issue.sceneId || sceneIds.has(issue.sceneId));
  if (!issues.length) return;
  const details = issues.slice(0, 8).map(issue => issue.sceneId ? `${sceneName(issue.sceneId)}：${issue.message}` : issue.message);
  if (issues.length > details.length) details.push(`另有 ${issues.length - details.length} 个错误`);
  throw new Error(`第一人称生成门禁未通过，已阻止启动生成：\n${details.join("\n")}`);
}

async function startGeneration(sceneIds?: string[], force = false) {
  if (generationState.status === "running") throw new Error("视频生成队列正在运行");
  const targetSceneIds = sceneIds?.length ? new Set(sceneIds) : undefined;
  const scenes = getSceneOrder(project.value)
    .map(sceneId => project.value.scenes.find(scene => scene.id === sceneId))
    .filter((scene): scene is DramaScene => !!scene && (!targetSceneIds || targetSceneIds.has(scene.id)));
  assertGenerationReady(scenes);
  const candidates = scenes.flatMap(scene => scene.clips.filter(clip => clip.sourceNodeId && (force || !resolveClipMedia(clip))).map(clip => ({ scene, clip })));
  if (!candidates.length) throw new Error("没有可调度的视频片段");
  const controller = new AbortController();
  generationController = controller;
  Object.assign(generationState, {
    status: "running", message: "准备调度视频生成", error: "", errorSceneId: "", queueId: crypto.randomUUID(),
    currentSceneId: "", currentSourceNodeId: "", total: candidates.length, completed: 0, startedAt: Date.now(), finishedAt: 0,
  });
  await persistRuntime();
  void runGeneration(scenes, force, controller.signal).catch(error => {
    if (controller.signal.aborted) {
      generationState.status = "cancelled";
      generationState.message = "视频生成已取消";
      generationState.finishedAt = Date.now();
       void persistRuntime();
      return;
    }
    generationState.status = "failed";
    generationState.error = error instanceof Error ? error.message : "视频生成失败";
    generationState.errorSceneId = generationState.currentSceneId;
    generationState.message = "视频生成失败";
    generationState.finishedAt = Date.now();
     void persistRuntime();
  }).finally(() => {
    if (generationController === controller) generationController = undefined;
  });
  return getGenerationStatus();
}

async function runGeneration(scenes: DramaScene[], force: boolean, signal: AbortSignal) {
  for (const scene of scenes) {
    generationState.currentSceneId = scene.id;
    generationState.message = `生成场景：${scene.title || scene.id}`;
    for (const [clipIndex, clip] of scene.clips.entries()) {
      signal.throwIfAborted();
      if (!clip.sourceNodeId) continue;
      if (!force && resolveClipMedia(clip)) continue;
      generationState.currentSourceNodeId = clip.sourceNodeId;
      const sourceNode = flow.findNode(clip.sourceNodeId);
      if (!sourceNode) throw new Error(`场景“${scene.title}”绑定的生成节点不存在`);
      const tools = getNodeTools();
      const available = [...tools.list([clip.sourceNodeId], ["node:generateVideo", "node:getGenerationStatus", "node:setPrompt", "node:setConfig"])].map(tool => tool.name);
      if (!available.includes("node:generateVideo") || !available.includes("node:getGenerationStatus")) {
        throw new Error(`节点“${sourceNode.data?.label || sourceNode.id}”不支持视频生成调度`);
      }
      const current = await tools.call({ nodeId: clip.sourceNodeId, name: "node:getGenerationStatus", args: {} }, signal) as { status?: string; error?: string; task?: { state?: string } };
      const hasRunningTask = current.status === "running" || !!current.task && !["failed", "cancelled"].includes(current.task.state || "");
      if (!force && resolveClipMedia(clip) && !hasRunningTask) {
        generationState.completed++;
        await persistRuntime(signal);
        continue;
      }
      if (!hasRunningTask) {
        const shot = scene.shots[clipIndex];
        if (shot && available.includes("node:setConfig")) {
          await tools.call({ nodeId: clip.sourceNodeId, name: "node:setConfig", args: { duration: shot.duration } }, signal);
        }
        if (clip.prompt.trim() && available.includes("node:setPrompt")) {
          await tools.call({ nodeId: clip.sourceNodeId, name: "node:setPrompt", args: { prompt: clip.prompt } }, signal);
        }
        await tools.call({ nodeId: clip.sourceNodeId, name: "node:generateVideo", args: {} }, signal);
      }
      await waitForSourceVideo(clip.sourceNodeId, signal);
      generationState.completed++;
      generationState.message = `已完成 ${generationState.completed}/${generationState.total} 个片段`;
      await persistRuntime(signal);
    }
  }
  generationState.status = "succeeded";
  generationState.message = `已完成 ${generationState.completed} 个视频片段生成`;
  generationState.currentSceneId = "";
  generationState.currentSourceNodeId = "";
  generationState.finishedAt = Date.now();
   void persistRuntime();
}

async function waitForSourceVideo(nodeId: string, signal: AbortSignal) {
  const deadline = Date.now() + 2 * 60 * 60 * 1000;
  while (Date.now() < deadline) {
    signal.throwIfAborted();
    const tools = getNodeTools();
    const status = await tools.call({ nodeId, name: "node:getGenerationStatus", args: {} }, signal) as { status?: string; error?: string; task?: { state?: string } };
    if (resolveClipMediaForNode(nodeId)) return;
    if (status.status === "failed") throw new Error(status.error || "视频生成失败");
    if (status.task?.state === "cancelled") throw new DOMException("视频生成已取消", "AbortError");
    await delay(2000, signal);
  }
  throw new Error("视频生成等待超过 2 小时，请检查生成节点状态");
}

function resolveClipMediaForNode(nodeId: string) {
  const sourceNode = flow.findNode(nodeId);
  const output = sourceNode?.data?.outputs?.video;
  return output && isNodeOutput(output) && output.dataType === "VIDEO" ? output.value : undefined;
}

function delay(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    const abort = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    signal.addEventListener("abort", abort, { once: true });
    if (signal.aborted) abort();
  });
}

async function cancelGeneration() {
  const activeNodeId = generationState.currentSourceNodeId;
  generationController?.abort();
  if (activeNodeId) {
    await getNodeTools().call({ nodeId: activeNodeId, name: "node:cancelGeneration", args: {} }).catch(() => {});
  }
  generationState.status = "cancelled";
  generationState.message = "视频生成已取消";
  generationState.finishedAt = Date.now();
   void persistRuntime();
}

function getGenerationStatus() {
  return {
    ...generationState,
    scenes: Object.fromEntries(Object.entries(sceneStatuses.value).map(([sceneId, status]) => [sceneId, status])),
  };
}

async function confirmExport() {
  if (exportState.status === "running") return;
  if (validation.value.errors.length) {
    ElMessage.error("请先修复剧情结构错误");
    return;
  }
  if (!project.value.scenes.length || project.value.scenes.some(scene => !scene.clips.length)) {
    ElMessage.error("每个场景至少需要一个视频片段");
    return;
  }
  const missing = project.value.scenes.flatMap(scene => scene.clips.filter(clip => !resolveClipMedia(clip)).map(clip => `${scene.title || scene.id}/${clip.title || clip.id}`));
  if (missing.length) {
    ElMessage.error(`还有 ${missing.length} 个片段没有可用视频`);
    return;
  }
  try {
    await ElMessageBox.confirm(
      `将导出一个自包含互动游戏包${bilibiliWarnings.value.length ? `，并附带 ${bilibiliWarnings.value.length} 项 B 站平台提醒` : ""}。是否继续？`,
      "导出互动游戏包",
      { confirmButtonText: "开始导出", cancelButtonText: "取消", type: "info" },
    );
  } catch { return; }
  void startExport();
}

async function startExport() {
  if (exportState.status === "running") throw new Error("导出任务正在运行");
  if (validation.value.errors.length) throw new Error("剧情结构存在错误，不能导出");
  if (project.value.scenes.some(scene => !scene.clips.length)) throw new Error("每个场景至少需要一个视频片段");
  const settings = exportedSettings();
  const controller = new AbortController();
  exportController = controller;
  Object.assign(exportState, {
    status: "running", message: "准备导出", error: "", errorSceneId: "", queueId: crypto.randomUUID(),
    currentSceneId: "", currentSourceNodeId: "", total: project.value.scenes.length, completed: 0,
    startedAt: Date.now(), finishedAt: 0, outputPath: "",
  });
  await persistRuntime();
  void runExport(settings, controller.signal).catch(error => {
    if (controller.signal.aborted) {
      exportState.status = "cancelled";
      exportState.message = "导出已取消";
      exportState.finishedAt = Date.now();
       void persistRuntime();
      return;
    }
    exportState.status = "failed";
    exportState.error = error instanceof Error ? error.message : "导出失败";
    exportState.message = "导出失败";
    exportState.finishedAt = Date.now();
     void persistRuntime();
  }).finally(() => {
    if (exportController === controller) exportController = undefined;
  });
  return getExportStatus();
}

async function runExport(settings: ReturnType<typeof exportedSettings>, signal: AbortSignal) {
  const workspace = files.getWorkspaceFiles();
  if (!/^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)+$/.test(settings.androidPackageName)) throw new Error("Android 包名格式无效");
  const root = `${normalizeOutputDirectory(settings.outputDirectory)}/${safeOutputName(project.value.title)}-${timestampId()}`;
  await ensureDirectory(workspace, `${root}/segments`);
  await ensureDirectory(workspace, `${root}/bilibili`);
  const order = getSceneOrder(project.value).filter(sceneId => validation.value.reachableSceneIds.includes(sceneId));
  const ffmpeg = await createFfmpeg(signal);
  const exported: ExportedScene[] = [];
  for (const [index, sceneId] of order.entries()) {
    const scene = project.value.scenes.find(item => item.id === sceneId);
    if (!scene) continue;
    exportState.currentSceneId = scene.id;
    exportState.message = `合成场景 ${index + 1}/${order.length}：${scene.title || scene.id}`;
    const clips = scene.clips.map(clip => {
      const media = resolveClipMedia(clip);
      if (!media) throw new Error(`场景“${scene.title || scene.id}”存在未就绪视频`);
      return { ...media, id: clip.id, title: clip.title };
    });
    const videoPath = `segments/P${String(index + 1).padStart(2, "0")}.mp4`;
    const result = await renderSceneVideo(ffmpeg, clips, `${root}/${videoPath}`, settings, signal);
    exported.push({ scene, partNumber: index + 1, videoPath, duration: result.duration });
    exportState.completed = index + 1;
     await persistRuntime(signal);
  }
  const warnings = [...validation.value.warnings, ...bilibiliWarnings.value];
  const manifest = buildGameManifest(project.value, exported, settings);
  const bilibili = buildBilibiliPlan(project.value, exported, warnings);
  await workspace.writeJson(`${root}/game.json`, manifest, true);
  await workspace.write(`${root}/index.html`, buildGameHtml(manifest), true);
  await workspace.writeJson(`${root}/project.json`, snapshotProject(project.value), true);
  await workspace.writeJson(`${root}/bilibili/bilibiliPlan.json`, bilibili, true);
  await workspace.write(`${root}/bilibili/bilibiliGuide.md`, buildBilibiliGuide(bilibili), true);
  await workspace.write(`${root}/bilibili/bilibiliChecklist.csv`, buildBilibiliChecklist(bilibili), true);
  for (const file of buildAndroidProjectFiles({
    title: project.value.title,
    appName: settings.androidAppName,
    packageName: settings.androidPackageName,
    orientation: settings.width >= settings.height ? "landscape" : "portrait",
  })) {
    await ensureDirectory(workspace, `${root}/android/${file.path.split("/").slice(0, -1).join("/")}`);
    await workspace.write(`${root}/android/${file.path}`, file.content, true);
  }
  exportState.outputPath = root;
  exportState.message = `互动游戏包已导出：${root}`;
  exportState.status = "succeeded";
  exportState.completed = exported.length;
  exportState.finishedAt = Date.now();
   void persistRuntime();
  outputs.value.game = { dataType: "FILE", value: { url: `${root}/game.json`, mimeType: "application/json" } };
}

function cancelExport() {
  exportController?.abort();
  exportState.status = "cancelled";
  exportState.message = "导出已取消";
  exportState.finishedAt = Date.now();
   void persistRuntime();
}

function getExportStatus() {
  return { ...exportState };
}

function normalizeOutputDirectory(value: string) {
  const normalized = normalizeWorkspacePath(value);
  if (normalized.split("/").includes("..")) throw new Error("导出目录必须是工作区内的相对路径");
  return normalized;
}

function timestampId() {
  const stamp = new Date().toISOString().replace(/[-:TZ.]/g, "").slice(0, 14);
  return `${stamp}-${crypto.randomUUID().slice(0, 8)}`;
}

function isEexist(error: unknown) {
  const response = (error as { response?: { status?: number; data?: { code?: string | number; message?: string; data?: { code?: string } } } }).response;
  return response?.status === 409
    || response?.data?.data?.code === "EEXIST"
    || response?.data?.code === "EEXIST"
    || response?.data?.message?.includes("EEXIST") === true;
}

async function ensureDirectory(workspace: ReturnType<typeof files.getWorkspaceFiles>, path: string) {
  let current = "";
  for (const part of path.split("/")) {
    current = current ? `${current}/${part}` : part;
    await workspace.mkdir(current).catch(error => { if (!isEexist(error)) throw error; });
  }
}

nodeTools.register({
  name: "getStory",
  description: "读取当前互动影游剧情母版、校验结果、生成状态、导出状态和可绑定的视频节点。",
  parameters: z.strictObject({}),
  execute() {
    return {
      project: snapshotProject(project.value),
      validation: validation.value,
      bilibiliWarnings: bilibiliWarnings.value,
      generation: getGenerationStatus(),
      export: getExportStatus(),
      sources: videoSourceNodes.value,
    };
  },
});

nodeTools.register({
  name: "applyStoryPlan",
  description: "把一个完整的第一人称互动剧情母版落地为画布中的多个“互动影游 · 场景”节点和真实连线，包含 POV 世界状态、H3 分镜和参考标签。仅当画布还没有互动场景节点时允许执行，避免覆盖用户已经调整的连接；视频输入仍需用户连接或由后续生成调度绑定。",
  parameters: z.strictObject({ project: dramaProjectSchema }),
  async execute({ project: incoming }) {
    const parsed = dramaProjectSchema.parse(incoming);
    const validationResult = validateDramaProject(parsed);
    if (validationResult.errors.length) {
      throw new Error(JSON.stringify({ message: "剧情母版存在结构错误，未写入画布", errors: validationResult.errors }, null, 2));
    }
    await applyStoryPlan(parsed);
    await nextTick();
    return {
      project: snapshotProject(buildCanvasProject()),
      validation: validateDramaProject(buildCanvasProject()),
      sceneNodeCount: flow.getNodes.value.filter(sceneNode => sceneNode.type === interactiveSceneNodeType).length,
    };
  },
});

nodeTools.register({
  name: "validateStory",
  description: "校验剧情起点、连接器、选择器、第一人称契约、POV 状态、H3 分镜数量与提示词、不可达场景、回跳和平台限制。",
  parameters: z.strictObject({}),
  execute() {
    return { ...validation.value, bilibiliWarnings: bilibiliWarnings.value };
  },
});

nodeTools.register({
  name: "startGeneration",
  description: "在第一人称生成门禁通过后，按剧情顺序调度绑定的现有视频生成节点；同步分镜时长与提示词，只对缺失片段启动生成，立即返回队列状态，用 getGenerationStatus 查询。",
  parameters: z.strictObject({
    sceneIds: z.array(z.string().min(1).max(128)).max(200).optional(),
    force: z.boolean().default(false),
  }),
  async execute({ sceneIds, force }) {
    return startGeneration(sceneIds, force);
  },
});

nodeTools.register({
  name: "getGenerationStatus",
  description: "读取互动影游视频生成队列和每个场景的片段就绪状态。",
  parameters: z.strictObject({}),
  execute: getGenerationStatus,
});

nodeTools.register({
  name: "cancelGeneration",
  description: "停止当前互动影游生成队列等待，并请求取消当前绑定生成节点任务；不会删除已有视频。",
  parameters: z.strictObject({}),
  async execute() {
    await cancelGeneration();
    return getGenerationStatus();
  },
});

nodeTools.register({
  name: "startExport",
  description: "校验并后台导出 H5 互动游戏包和 B 站制作资料；立即返回状态，用 getExportStatus 查询。",
  parameters: z.strictObject({}),
  async execute() {
    return startExport();
  },
});

nodeTools.register({
  name: "getExportStatus",
  description: "读取互动影游导出进度、错误和输出目录。",
  parameters: z.strictObject({}),
  execute: getExportStatus,
});

nodeTools.register({
  name: "cancelExport",
  description: "取消当前互动影游导出，不删除已经写出的部分文件。",
  parameters: z.strictObject({}),
  execute() {
    cancelExport();
    return getExportStatus();
  },
});

nodeEvent.on("delete", () => {
  generationController?.abort();
  exportController?.abort();
});

onBeforeUnmount(() => {
  generationController?.abort();
  exportController?.abort();
});
</script>

<style scoped lang="scss">
.dramaSummary {
  display: grid;
  gap: 12px;
  min-width: 320px;
  padding: 4px;
}

.summaryHero {
  display: flex;
  align-items: center;
  gap: 10px;
  > div:last-child { display: grid; gap: 3px; min-width: 0; }
  strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 14px; }
  span { color: var(--el-text-color-secondary); font-size: 11px; }
}

.summaryIcon {
  display: grid;
  place-items: center;
  width: 42px;
  height: 42px;
  border-radius: 12px;
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
}

.summaryStats {
  display: flex;
  gap: 12px;
  color: var(--el-text-color-secondary);
  font-size: 11px;
  b { color: var(--el-text-color-primary); font-size: 13px; }
}

.summaryActions { display: flex; gap: 8px; }
.runtimeState { display: grid; gap: 6px; color: var(--el-text-color-secondary); font-size: 11px; }

.interactiveDramaDialog {
  :global(.el-dialog__body) { padding: 0 20px 20px; }
}

.editorShell { display: flex; flex-direction: column; gap: 12px; height: min(84vh, 980px); min-height: 620px; }
.editorHeader { display: flex; align-items: flex-start; justify-content: space-between; gap: 20px; }
.titleArea { display: grid; gap: 4px; min-width: 260px; max-width: 520px; }
.titleArea span { color: var(--el-text-color-secondary); font-size: 12px; }
.editorActions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }
.editorTabs { flex: 1; min-height: 0; }
.editorTabs :deep(.el-tabs__content) { height: calc(100% - 42px); }
.editorTabs :deep(.el-tab-pane) { height: 100%; min-height: 0; }
.treeWorkspace { display: grid; grid-template-columns: minmax(0, 1fr) minmax(360px, 460px); gap: 12px; height: 100%; min-height: 0; }
.issueList { margin: 6px 0 0; padding-left: 18px; line-height: 1.7; }
.firstPersonPanel { gap: 10px; }
.firstPersonPanel .fieldGrid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.firstPersonPanel .characterReferenceRow { display: grid; grid-template-columns: 140px 110px minmax(220px, 1fr) minmax(180px, 1fr) auto; gap: 8px; align-items: center; }
.firstPersonPanel .referencePromptInput { grid-column: 1 / -1; }
.sectionTitle { font-size: 13px; font-weight: 600; }
.overviewRow .missing { color: var(--el-color-danger); }
.canvasHint { display: grid; align-content: start; gap: 10px; padding: 16px; overflow: auto; border: 1px solid var(--el-border-color-light); border-radius: var(--el-border-radius-base); background: var(--el-fill-color-blank); }
.canvasHint p { margin: 0; color: var(--el-text-color-secondary); font-size: 12px; line-height: 1.75; }
.overviewPanel { display: grid; align-content: start; gap: 8px; height: 100%; padding: 16px; overflow: auto; border: 1px solid var(--el-border-color-light); border-radius: var(--el-border-radius-base); background: var(--el-bg-color); }
.overviewRow { display: flex; align-items: center; justify-content: space-between; gap: 20px; padding: 12px 14px; border: 1px solid var(--el-border-color-lighter); border-radius: 9px; }
.overviewRow > span { color: var(--el-text-color-secondary); font-size: 12px; text-align: right; }
.choiceOverview { display: grid; justify-items: stretch; }
.choiceRow { display: flex; justify-content: space-between; gap: 16px; padding-top: 6px; color: var(--el-text-color-secondary); font-size: 12px; }
.choiceRow .missing { color: var(--el-color-danger); }

@media (max-width: 900px) {
  .editorShell { height: 88vh; }
  .treeWorkspace { grid-template-columns: 1fr; overflow: auto; }
  .editorHeader { flex-direction: column; }
  .editorActions { justify-content: flex-start; }
}
</style>
