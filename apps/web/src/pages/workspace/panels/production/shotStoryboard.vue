<template>
  <section class="shotStudio">
    <header class="studioHeader">
      <div class="shotSelector">
        <div class="shotHeading">
          <span>当前视频任务</span>
          <strong>{{ currentVideoTask?.label || shotOptionLabel }}</strong>
          <el-tag size="small" effect="plain">{{ formatDuration(currentVideoTask?.duration || shot.duration) }}</el-tag>
        </div>
        <el-select v-model="currentEpisodeId" filterable size="small" class="shotSelect" aria-label="按集选择视频任务">
          <el-option v-for="group in shotGroups" :key="group.id" :label="group.label" :value="group.id" />
        </el-select>
        <small>{{ currentVideoTask ? `对应镜 ${currentVideoTask.start}-${currentVideoTask.end} · ${groupShots.length} 个分镜` : scene.title }}</small>
      </div>
      <div class="headerActions">
        <el-button class="generationToggleButton" size="small" :title="generationSettingsSummary" :aria-label="`生成参数：${generationSettingsSummary}`" @click="generationSettingsExpanded = !generationSettingsExpanded">{{ generationSettingsExpanded ? "收起生成参数" : `生成参数 · ${generationSettingsButtonLabel}` }}</el-button>
        <el-button size="small" @click="emit('move', -1)">上移</el-button>
        <el-button size="small" @click="emit('move', 1)">下移</el-button>
        <el-button size="small" @click="emit('split')">拆分</el-button>
        <el-button size="small" @click="emit('merge')">合并下一镜</el-button>
        <el-switch :modelValue="shot.confirmed" activeText="镜头已确认" @change="emit('confirm', Boolean($event))" />
      </div>
    </header>

    <div class="shotNavigator">
      <div v-show="generationSettingsExpanded" class="capabilityBar">
        <section class="capabilitySection">
          <div class="capabilitySectionHead"><strong>视频生成</strong><span>当前视频任务组共用</span></div>
          <label class="capabilityField capabilityModelField">
            <span>视频模型</span>
            <el-select v-model="videoModelKey" filterable size="small" aria-label="视频模型"><el-option v-for="model in videoModels" :key="modelKey(model)" :label="`${model.providerLabel} / ${model.label}`" :value="modelKey(model)" /></el-select>
          </label>
          <label class="capabilityField capabilityOption">
            <span>视频画幅</span>
            <el-select v-model="videoRatio" size="small" aria-label="视频画幅"><el-option v-for="ratio in videoRatioOptions" :key="ratio" :label="ratio" :value="ratio" /></el-select>
          </label>
          <label class="capabilityField capabilityOption">
            <span>视频分辨率</span>
            <el-select v-model="videoResolution" size="small" aria-label="视频分辨率"><el-option v-for="resolution in videoResolutionOptions" :key="resolution" :label="resolution" :value="resolution" /></el-select>
          </label>
          <div class="capabilityFoot">
            <el-tag size="small" effect="plain">{{ selectedVideoCapability.label }}</el-tag>
            <el-tag size="small" effect="plain">单段上限 {{ maxSegmentDuration }} 秒</el-tag>
            <el-tag size="small" type="success" effect="plain">{{ referenceModeLabel }}</el-tag>
            <small>{{ referenceModeHint }}</small>
          </div>
        </section>
        <section class="capabilitySection">
          <div class="capabilitySectionHead"><strong>图片生成</strong><span>{{ blockingVisible ? "站位、首帧与参考图共用" : "首帧与参考图共用" }}</span></div>
          <label class="capabilityField capabilityModelField">
            <span>图片模型</span>
            <el-select v-model="imageModelKey" filterable size="small" aria-label="图片模型"><el-option v-for="model in imageModels" :key="modelKey(model)" :label="`${model.providerLabel} / ${model.label}`" :value="modelKey(model)" /></el-select>
          </label>
          <label class="capabilityField capabilityOption">
            <span>图片画幅</span>
            <el-select v-model="imageRatio" size="small" aria-label="图片画幅"><el-option v-for="ratio in imageRatioOptions" :key="ratio" :label="ratio" :value="ratio" /></el-select>
          </label>
          <label class="capabilityField capabilityOption">
            <span>图片分辨率</span>
            <el-select v-model="imageSize" size="small" aria-label="图片分辨率"><el-option v-for="size in imageSizeOptions" :key="size" :label="size" :value="size" /></el-select>
          </label>
          <div class="capabilityFoot"><small>{{ blockingVisible ? "仅作用于当前镜头的首帧、站位和参考图。" : "仅作用于当前镜头的首帧和参考图。" }}</small></div>
        </section>
      </div>
      <div class="navigatorHead">
        <strong>{{ currentEpisodeGroup?.label || `第${episode.number}集` }} · 视频任务 {{ currentVideoTaskIndex + 1 }} / {{ videoTaskGroups.length }}</strong>
        <span>{{ currentVideoTask?.label }} · 镜 {{ currentVideoTask?.start }}-{{ currentVideoTask?.end }} · {{ formatDuration(currentVideoTask?.duration || 0) }}</span>
      </div>
      <el-slider class="taskSlider" :modelValue="currentVideoTaskIndex" :min="0" :max="Math.max(0, videoTaskGroups.length - 1)" :showTooltip="false" @update:modelValue="selectTaskSlider" />
      <div class="shotFilmstrip">
        <button v-for="group in videoTaskGroups" :key="group.key" type="button" :class="{ active: group.key === currentVideoTask?.key }" :title="`${group.label} · 镜${group.start}-${group.end}`" @click="group.shots[0] && emit('selectShot', group.shots[0].id)">
          <span>{{ group.label }}</span>
          <small>{{ formatDuration(group.duration) }}</small>
        </button>
      </div>
      <div class="groupShotStrip">
        <span>组内分镜</span>
        <button v-for="item in groupShots" :key="item.id" type="button" :class="{ active: item.id === shot.id }" @click="selectShotInGroup(item.id)">
          镜{{ item.number }} · {{ formatDuration(item.duration) }}<span v-if="item.storyboardCellIndex !== undefined"> · {{ storyboardCellLabel(item) }}</span>
        </button>
      </div>
    </div>

    <div class="studioGrid">
      <aside class="assetColumn">
        <section class="infoCard">
          <div class="cardTitle"><strong>镜头参考</strong><span>自动关联 Production</span></div>
          <div class="infoBlock">
            <div class="blockTitle"><strong>出镜角色</strong><span>{{ characterRefs.length }}</span></div>
            <div v-for="character in characterRefs" :key="character.id" class="castRow">
              <div class="castThumb"><img v-if="character.image" :src="character.image" :alt="character.name" /><icon-user v-else :size="22" /></div>
              <div class="castMain"><strong>{{ character.name }}</strong><span>{{ character.visual || '未填写形象描述' }}</span></div>
              <div class="voiceRow"><span>▶</span><span>{{ character.voice || '未绑定音色' }}</span></div>
            </div>
            <el-empty v-if="!characterRefs.length" description="尚未关联角色" :imageSize="52" />
          </div>
          <div class="infoSplit">
            <div class="infoBlock">
              <div class="blockTitle"><strong>场景</strong><span>{{ locationRef ? 1 : 0 }}</span></div>
              <div v-if="locationRef" class="sceneRow"><div class="sceneThumb"><img v-if="locationRef.image" :src="locationRef.image" :alt="locationRef.name" /><icon-building v-else :size="22" /></div><div><strong>{{ locationRef.name }}</strong><span>{{ locationRef.description }}</span></div></div>
              <el-empty v-else description="尚未关联场景" :imageSize="46" />
            </div>
            <div class="infoBlock">
              <div class="blockTitle"><strong>道具</strong><span>{{ propRefs.length }}</span></div>
              <div v-for="item in propRefs" :key="item.id" class="propRow"><div class="propThumb"><img v-if="item.image" :src="item.image" :alt="item.name" /><icon-box v-else :size="22" /></div><div><strong>{{ item.name }}</strong><span>{{ compact(item.description, 80) }}</span></div></div>
              <span v-if="!propRefs.length" class="emptyHint">暂无分镜道具</span>
            </div>
          </div>
        </section>

        <section class="artifactCard storyboardArtifact">
          <div class="cardTitle"><strong>{{ storyboardCardTitle }}</strong><el-tag size="small" effect="plain">{{ storyboardGridLabel }}</el-tag></div>
          <div class="artifactPreview"><img v-if="storyboardUrl" :src="storyboardUrl" :alt="`${storyboardCardTitle}首帧`" /><span v-else><icon-photo :size="30" /><small>尚未从{{ storyboardCellCount }}宫格切割当前镜头首帧</small></span></div>
          <div v-if="groupFrameItems.some(item => item.url)" class="frameStrip">
            <button v-for="item in groupFrameItems" :key="item.shot.id" type="button" :class="{ active: item.shot.id === shot.id }" @click="selectShotInGroup(item.shot.id)">
              <img v-if="item.url" :src="item.url" :alt="`镜${item.shot.number}`" /><span v-else>镜{{ item.shot.number }}</span>
              <small>镜{{ item.shot.number }}<template v-if="item.cellIndex !== undefined"> · 格{{ item.cellIndex + 1 }}</template></small>
            </button>
          </div>
          <div class="artifactMeta"><span>{{ storyboardResolutionLabel }} 16:9 总图</span><span>{{ shot.storyboardCellIndex === undefined ? "待切割" : `第 ${shot.storyboardCellIndex + 1} 格` }}</span></div>
          <div class="artifactActions"><el-checkbox v-model="options.useStoryboardReference">锁定首帧作视频参考</el-checkbox><el-button size="small" type="primary" plain @click="sheetDialogVisible = true">管理 {{ storyboardCellCount }} 宫格</el-button></div>
          <div class="artifactModelCard">
            <div><span>图片生成参数</span><strong>{{ selectedImageModel?.label || "未选择图片模型" }}</strong></div>
            <small>{{ imageRatio }} · {{ imageSize }} · 在页面上方“图片生成”调整</small>
          </div>
        </section>

        <section v-if="blockingVisible" class="artifactCard">
          <div class="cardTitle"><strong>站位图</strong><el-switch v-model="options.blockingEnabled" size="small" /></div>
          <div class="artifactPreview"><img v-if="artifactUrl('blocking')" :src="artifactUrl('blocking')" alt="站位图" /><span v-else><icon-map :size="30" /><small>生成或上传站位参考图</small></span></div>
          <div class="artifactActions"><el-checkbox v-model="options.useBlockingReference">作为视频参考</el-checkbox><el-button size="small" :disabled="!options.blockingEnabled" :loading="artifactBusy('blocking')" @click="generateArtifact('blocking')">生成站位参考</el-button></div>
        </section>
      </aside>      <main class="promptColumn">
        <div class="promptColumnHeader"><div><strong>视频 / 分镜提示词</strong><span>{{ selectedVideoCapability.label }} · 当前视频任务组统一使用这份提示词生成分镜参考、首帧和视频</span></div><div class="promptActions"><el-button size="small" @click="emit('analyzeEpisode', currentEpisode?.id || episode.id)">解析本集分镜</el-button><el-button v-if="selectedVideoCapability.family === 'general'" size="small" :loading="optimizing === 'general'" @click="optimize('general')">通用优化</el-button><el-button size="small" type="primary" plain :loading="!!optimizing" @click="optimizeForModel">按当前模型重写提示词</el-button></div></div>
        <div class="promptEditor"><el-input v-model="commonPrompt" class="promptFullInput" type="textarea" maxlength="100000" resize="none" showWordLimit @input="emit('dirty')" /></div>
        <div class="generationBar">
          <label v-if="!isHappyWanVideoModel" class="continuationToggle"><el-switch v-model="continueFromPreviousShot" @change="updateContinuation" /><span>长视频接缝</span></label>
          <span v-else class="continuationHint">HappyWan 使用多镜时间分段衔接，不启用 H3 尾帧续接</span>
          <el-button @click="continuityDialogVisible = true">整集接缝</el-button>
          <el-button v-if="selectedVideoModel?.rules?.length" @click="videoParametersVisible = true">模型参数</el-button>
          <el-button type="primary" :loading="generating" @click="generateVideo">生成当前镜头</el-button>
        </div>
      </main>

      <aside class="outputColumn">
        <div class="cardTitle"><strong>视频片段预览</strong><el-button size="small" text @click="emit('sync')">同步任务</el-button></div>
        <div class="videoPreview"><video v-if="displayVideoUrl" :src="displayVideoUrl" controls preload="metadata" /><div v-else><icon-video :size="38" /><span>当前视频任务尚无片段</span><small>生成或同步现有成片后会在这里播放</small></div></div>
        <div v-if="selectedTake" class="selectedVideoMeta"><strong>Take {{ selectedTake.number }}</strong><span>{{ selectedTake.providerId }} / {{ selectedTake.modelId }}</span><small>{{ selectedTake.outputAssetId ? assetName(selectedTake.outputAssetId) : selectedTake.error || '等待视频输出' }}</small></div>
        <div class="takeStrip"><div class="cardTitle"><strong>Take 版本</strong><el-button size="small" text @click="emit('sync')">同步</el-button></div><div class="takeList"><article v-for="entry in groupTakeEntries" :key="entry.take.id" class="takeCard" :class="{ selected: entry.take.id === selectedTake?.id }"><div><strong>Take {{ entry.take.number }}<el-tag v-if="entry.take.id === selectedTake?.id" size="small" type="success" effect="dark">当前正式</el-tag></strong><small>镜{{ takeOwnerShotNumber(entry.ownerShotId) }} · {{ entry.take.providerId }} / {{ entry.take.modelId }}</small></div><el-tag size="small" :type="entry.take.status === 'completed' || entry.take.status === 'confirmed' ? 'success' : entry.take.status === 'failed' ? 'danger' : 'warning'">{{ entry.take.status }}</el-tag><small>{{ entry.take.outputAssetId ? assetName(entry.take.outputAssetId) : entry.take.error || '等待任务' }}</small><div class="takeActions"><el-button v-if="entry.take.outputAssetId && entry.take.id !== selectedTake?.id" size="small" type="primary" plain @click="selectGroupTake(entry.take.id)">设为正式</el-button><el-button v-if="entry.take.status === 'generating' && entry.take.taskId" size="small" type="danger" @click="emit('cancelTask', entry.take.taskId)">取消</el-button></div></article><el-empty v-if="!groupTakeEntries.length" description="当前视频任务尚未生成 Take" :imageSize="52" /></div></div>
      </aside>
    </div>

    <el-dialog v-model="sheetDialogVisible" class="storyboardDialog" width="min(1680px, 97vw)" top="1vh" alignCenter appendToBody destroyOnClose>
      <episodeVideoLab v-if="sheetDialogVisible" :key="episode.id" :directory="directory" :document="document" :imageModels="imageModels" :videoModels="videoModels" :initialEpisodeId="episode.id" @changed="onChildDocumentChanged" @refresh="emit('refresh')" @dirty="emit('dirty')" />
    </el-dialog>
    <el-dialog v-model="continuityDialogVisible" class="storyboardDialog" width="min(1680px, 97vw)" top="1vh" alignCenter appendToBody destroyOnClose>
      <continuityStudio v-if="continuityDialogVisible" :key="episode.id" :directory="directory" :document="document" :videoModels="videoModels" :initialEpisodeId="episode.id" @changed="onChildDocumentChanged" @dirty="emit('dirty')" />
    </el-dialog>
    <el-dialog v-model="videoParametersVisible" :title="`${selectedVideoModel?.label || '视频模型'} · 模型参数`" width="min(560px, 94vw)" alignCenter appendToBody destroyOnClose>
      <el-alert type="info" :closable="false" showIcon title="参数只作用于当前视频任务组，例如单任务 CNY 上限、是否允许费用未知提交或种子；不会改动供应商全局配置。" />
      <modelForm v-model="groupVideoOther" :rules="selectedVideoModel?.rules" :disabled="generating" />
    </el-dialog>
  </section>
</template>
<script setup lang="ts">
import { resolveMediaProviderId } from "@solodrama/tools-scaffold/mediaCompat";
import { computed, ref, watch } from "vue";
import { ElMessage } from "element-plus";
import { buildVideoGroupTakeByShot, groupVideoShots, modelParameterValues, normalizeVideoTaskDuration, resolveVideoModelCapability, setShotPromptForMode, shotPromptForMode, type ProductionCharacter, type ProductionDocument, type ProductionEpisode, type ProductionLocation, type ProductionProp, type ProductionScene, type ProductionShot, type ShotTake, type VideoPromptMode } from "@solodrama/production";
import { IconBox, IconBuilding, IconMap, IconPhoto, IconUser, IconVideo } from "@tabler/icons-vue";
import { filterGenerationModels } from "@solodrama/node-shared/mediaModelFilter";
import modelForm from "@solodrama/node-shared/modelForm";
import type { NodeMediaModel } from "@solodrama/nodes-scaffold/runtime";
import http from "@/lib/http";
import continuityStudio from "./continuityStudio.vue";
import episodeVideoLab from "./episodeVideoLab.vue";
import { useProductionAssetUrls } from "./useProductionAssetUrls";

type Model = { providerId: string; providerLabel?: string; modelId: string; label: string; type?: "image" | "video" | "audio"; category?: string; imageSizes?: string[]; imageRatios?: string[]; durationResolutionMap?: { duration: number[]; resolution: string[] }[]; rules?: NodeMediaModel["rules"] };
type ShotOption = { id: string; label: string; sceneTitle: string; episodeId?: string; episodeNumber?: number; episodeTitle?: string; shotNumber?: number };
type ShotGroup = { id: string; label: string; episodeNumber: number; shots: ShotOption[] };
type VideoTaskGroup = { key: string; label: string; start: number; end: number; duration: number; prompt: string; shots: ProductionShot[]; regeneratePrompt?: boolean };
type GroupTake = { take: ShotTake; ownerShotId: string };
const props = defineProps<{
  directory: string; document: ProductionDocument; shot: ProductionShot; scene: ProductionScene; episode: ProductionEpisode;
  languageModels: Model[]; mediaModels: (Model & { type: "image" | "video" | "audio" })[]; shotOptions: ShotOption[];
  defaultImageModelKey?: string; defaultVideoModelKey?: string; segmentDuration?: number; generating: boolean; showBlocking?: boolean;
}>();
const emit = defineEmits<{
  dirty: []; changed: [document: ProductionDocument]; refresh: []; confirm: [confirmed: boolean]; move: [direction: -1 | 1]; split: []; merge: []; sync: [];
  selectShot: [shotId: string]; selectTake: [takeId: string]; selectGroupTake: [shotId: string, takeId: string]; cancelTask: [taskId: string];
  generateShot: [payload: Record<string, unknown>]; generateArtifact: [payload: Record<string, unknown>]; analyzeEpisode: [episodeId: string];
}>();
const defaults = () => ({ storyboardEnabled: true, shotImageEnabled: false, blockingEnabled: false, useStoryboardReference: true, useShotImageReference: true, useBlockingReference: true, continueFromPreviousShot: false });
const ensureOptions = (shot: ProductionShot) => { if (!shot.generationOptions) shot.generationOptions = defaults(); };
ensureOptions(props.shot);
const options = computed(() => props.shot.generationOptions!);
const blockingVisible = computed(() => props.showBlocking !== false);
const { assetUrls, resetUrls } = useProductionAssetUrls(() => props.directory, () => props.document.assets, ["image", "video"]);
const promptModelKey = ref("");
const videoModelKey = ref("");
const imageModelKey = ref("");
const optimizing = ref<VideoPromptMode | "">("");
const sheetDialogVisible = ref(false);
const continuityDialogVisible = ref(false);
const generationSettingsExpanded = ref(false);
const videoParametersVisible = ref(false);
const imageModels = computed(() => filterGenerationModels(props.mediaModels.filter(model => model.type === "image")));
const videoModels = computed(() => filterGenerationModels(props.mediaModels.filter(model => model.type === "video")));
const shotOptionLabel = computed(() => `${props.scene.number}-${props.shot.number}`);
const shotGroups = computed<ShotGroup[]>(() => {
  const groups = new Map<string, ShotGroup>();
  for (const item of props.shotOptions) {
    const id = item.episodeId || props.episode.id;
    const episodeNumber = item.episodeNumber || props.episode.number;
    const group = groups.get(id) ?? { id, label: `第${episodeNumber}集 · ${item.episodeTitle || props.episode.title || "未命名"}`, episodeNumber, shots: [] };
    group.shots.push(item);
    groups.set(id, group);
  }
  return [...groups.values()].sort((left, right) => left.episodeNumber - right.episodeNumber);
});
const currentEpisodeGroup = computed(() => shotGroups.value.find(group => group.shots.some(item => item.id === props.shot.id)));
const currentEpisodeId = computed({ get: () => currentEpisodeGroup.value?.id || "", set: (id: string) => { const target = shotGroups.value.find(group => group.id === id)?.shots[0]; if (target) emit("selectShot", target.id); } });
const currentEpisode = computed(() => props.document.episodes.find(episode => episode.id === (currentEpisodeGroup.value?.id || props.episode.id)));
const currentEpisodeShots = computed(() => currentEpisode.value?.scenes.slice().sort((left, right) => left.number - right.number).flatMap(scene => scene.shots.slice().sort((left, right) => left.number - right.number)) ?? []);
const videoGroupTakeByShot = computed(() => buildVideoGroupTakeByShot(currentEpisodeShots.value));
watch(() => currentEpisode.value?.id, () => resetUrls());
const formalVideoTaskGroups = computed<VideoTaskGroup[]>(() => {
  const groups = new Map<string, VideoTaskGroup>();
  for (const shot of currentEpisodeShots.value) {
    const prompt = shotPromptForMode(shot, "h3");
    const match = prompt.split(/\r?\n/)[0]?.match(/^(G\d+)｜对应镜(\d+)-(\d+)镜｜([\d.]+)s/);
    const key = match?.[1] || `SHOT-${shot.number}`;
    const start = Number(match?.[2] || shot.number);
    const end = Number(match?.[3] || shot.number);
    const duration = Number(match?.[4] || shot.duration);
    const group = groups.get(key) ?? { key, label: key, start, end, duration: Number.isFinite(duration) ? duration : shot.duration, prompt, shots: [] };
    group.shots.push(shot);
    group.prompt ||= prompt;
    groups.set(key, group);
  }
  return [...groups.values()].sort((left, right) => left.start - right.start);
});
const selectedVideoModel = computed(() => pickModel(videoModels.value, videoModelKey.value));
const selectedVideoCapability = computed(() => resolveVideoModelCapability(selectedVideoModel.value));
const selectedImageModel = computed(() => pickModel(imageModels.value, imageModelKey.value));
const uniqueValues = (values: string[]) => [...new Set(values.filter(Boolean))];
const videoResolutionOptions = computed(() => uniqueValues((selectedVideoModel.value?.durationResolutionMap ?? []).flatMap(item => item.resolution)));
const videoRatioOptions = computed(() => uniqueValues(selectedVideoModel.value?.imageRatios ?? []));
const imageSizeOptions = computed(() => uniqueValues(selectedImageModel.value?.imageSizes ?? []));
const imageRatioOptions = computed(() => uniqueValues(selectedImageModel.value?.imageRatios ?? []));
const preferredVideoResolution = computed(() => {
  const capability = selectedVideoCapability.value;
  const label = selectedVideoModel.value?.label || "";
  if (selectedVideoModel.value?.providerId === "solodramaTela" && videoResolutionOptions.value.includes("768P")) return "768P";
  if (capability.family === "happywan" && videoResolutionOptions.value.includes("480p")) return "480p";
  if (capability.family === "h3" && /均衡版/.test(label) && videoResolutionOptions.value.includes("0.5MP")) return "0.5MP";
  if (capability.family === "h3" && videoResolutionOptions.value.includes("0.8MP")) return "0.8MP";
  if (videoResolutionOptions.value.includes("1080p")) return "1080p";
  return videoResolutionOptions.value[0] || "";
});
const preferredVideoRatio = computed(() => videoRatioOptions.value.includes(props.document.output.aspectRatio) ? props.document.output.aspectRatio : videoRatioOptions.value[0] || props.document.output.aspectRatio);
const preferredImageSize = computed(() => imageSizeOptions.value[0] || "");
const preferredImageRatio = computed(() => imageRatioOptions.value.includes(props.document.output.aspectRatio) ? props.document.output.aspectRatio : imageRatioOptions.value[0] || props.document.output.aspectRatio);
function setGroupGenerationOption(field: "videoResolution" | "videoRatio", value: string) {
  for (const item of groupShots.value) {
    item.generationOptions ??= defaults();
    item.generationOptions[field] = value;
  }
  emit("dirty");
}
function setShotGenerationOption(field: "imageSize" | "imageRatio", value: string) {
  options.value[field] = value;
  emit("dirty");
}
const videoResolution = computed({
  get: () => {
    const stored = groupShots.value.map(item => item.generationOptions?.videoResolution).find(value => value && videoResolutionOptions.value.includes(value));
    return stored || preferredVideoResolution.value;
  },
  set: (value: string) => setGroupGenerationOption("videoResolution", value),
});
const videoRatio = computed({
  get: () => {
    const stored = groupShots.value.map(item => item.generationOptions?.videoRatio).find(value => value && videoRatioOptions.value.includes(value));
    return stored || preferredVideoRatio.value;
  },
  set: (value: string) => setGroupGenerationOption("videoRatio", value),
});
const imageSize = computed({
  get: () => options.value.imageSize && imageSizeOptions.value.includes(options.value.imageSize) ? options.value.imageSize : preferredImageSize.value,
  set: (value: string) => setShotGenerationOption("imageSize", value),
});
const imageRatio = computed({
  get: () => options.value.imageRatio && imageRatioOptions.value.includes(options.value.imageRatio) ? options.value.imageRatio : preferredImageRatio.value,
  set: (value: string) => setShotGenerationOption("imageRatio", value),
});
const isH3VideoModel = computed(() => selectedVideoCapability.value.family === "h3");
const isHappyWanVideoModel = computed(() => selectedVideoCapability.value.family === "happywan");
const usesWholeGridReference = computed(() => selectedVideoCapability.value.referenceMode === "wholeGrid");
const maxSegmentDuration = computed(() => {
  const capability = selectedVideoCapability.value;
  if (capability.family === "happywan") return capability.maxDurationSeconds;
  const preferred = Number(props.segmentDuration);
  return capability.family === "h3" && Number.isFinite(preferred) && preferred > 0 ? Math.min(capability.maxDurationSeconds, preferred) : capability.maxDurationSeconds;
});
function buildHappyWanVideoTaskGroups(): VideoTaskGroup[] {
  const units = currentEpisodeShots.value.map(shot => ({ shot, sceneId: shot.sceneId, duration: shot.duration }));
  return groupVideoShots(units, selectedVideoCapability.value).map((items, index) => {
    const shots = items.map(item => item.shot);
    const prompts = shots.map(shot => shot.generationOptions?.videoPromptMode === "happywan" ? shot.happywanVideoPrompt?.trim() ?? "" : "");
    const ready = prompts.length > 0 && prompts.every(Boolean) && prompts.every(prompt => prompt === prompts[0]);
    const groupNumber = String(index + 1).padStart(2, "0");
    return {
      key: `HW${groupNumber}`,
      label: `HW${groupNumber}`,
      start: shots[0]?.number ?? 0,
      end: shots.at(-1)?.number ?? 0,
      duration: shots.reduce((sum, shot) => sum + shot.duration, 0),
      prompt: ready ? prompts[0]! : "",
      regeneratePrompt: !ready,
      shots,
    };
  });
}
function buildGeneralVideoTaskGroups(): VideoTaskGroup[] {
  return currentEpisodeShots.value.map((shot, index) => {
    const prompt = shot.generationOptions?.videoPromptMode === "general" ? shot.videoPrompt?.trim() ?? "" : "";
    const groupNumber = String(index + 1).padStart(2, "0");
    return {
      key: `S${groupNumber}`,
      label: `S${groupNumber}`,
      start: shot.number,
      end: shot.number,
      duration: shot.duration,
      prompt,
      regeneratePrompt: !prompt,
      shots: [shot],
    };
  });
}
const videoTaskGroups = computed<VideoTaskGroup[]>(() => {
  if (isHappyWanVideoModel.value) return buildHappyWanVideoTaskGroups();
  if (!isH3VideoModel.value) return buildGeneralVideoTaskGroups();
  const formal = formalVideoTaskGroups.value;
  if (!formal.length) return [];
  const formalShotCount = formal.filter(group => /^G\d+$/i.test(group.key)).reduce((sum, group) => sum + group.shots.length, 0);
  if (formalShotCount < Math.max(2, Math.ceil(currentEpisodeShots.value.length * 0.5))) return autoGroupVideoTasks(currentEpisodeShots.value);
  return formal.map(group => {
    const compatible = group.shots.every(shot => (shot.generationOptions?.videoPromptMode ?? "h3") === "h3");
    return compatible ? group : { ...group, prompt: "", regeneratePrompt: true };
  });
});
function autoGroupVideoTasks(shots: ProductionShot[]) {
  const groups: VideoTaskGroup[] = [];
  let bucket: ProductionShot[] = [];
  let duration = 0;
  const flush = () => {
    if (!bucket.length) return;
    const groupNumber = groups.length + 1;
    const prompts = bucket.map(shot => shotPromptForMode(shot, "h3"));
    const h3Ready = prompts.every(Boolean) && bucket.every(shot => (shot.generationOptions?.videoPromptMode ?? "h3") === "h3");
    groups.push({
      key: `V${String(groupNumber).padStart(2, "0")}`,
      label: `V${String(groupNumber).padStart(2, "0")}`,
      start: bucket[0]!.number,
      end: bucket.at(-1)!.number,
      duration: bucket.reduce((sum, shot) => sum + shot.duration, 0),
      prompt: h3Ready ? [...new Set(prompts)].join("\n\n---\n\n") : "",
      regeneratePrompt: !h3Ready,
      shots: bucket,
    });
    bucket = [];
    duration = 0;
  };
  for (const shot of shots) {
    if (bucket.length && (bucket.length >= 5 || duration + shot.duration > 12)) flush();
    bucket.push(shot);
    duration += shot.duration;
    if (duration >= 8) flush();
  }
  flush();
  if (groups.length > 1 && groups.at(-1)!.duration < 8) {
    const last = groups.pop()!;
    const previous = groups.at(-1)!;
    if (previous.duration + last.duration <= maxSegmentDuration.value + 0.05) {
      previous.end = last.end;
      previous.duration += last.duration;
      const mergedReady = !previous.regeneratePrompt && !last.regeneratePrompt && !!previous.prompt && !!last.prompt;
      previous.prompt = mergedReady ? [previous.prompt, last.prompt].join("\n\n---\n\n") : "";
      previous.regeneratePrompt = !mergedReady;
      previous.shots = [...previous.shots, ...last.shots];
    } else {
      groups.push(last);
    }
  }
  return groups;
}
function formatDuration(value: number) {
  return `${(Number.isFinite(value) ? Math.max(0, value) : 0).toFixed(2)}s`;
}
const currentVideoTask = computed(() => videoTaskGroups.value.find(group => group.shots.some(shot => shot.id === props.shot.id)) ?? videoTaskGroups.value[0]);
const currentVideoTaskIndex = computed(() => Math.max(0, videoTaskGroups.value.findIndex(group => group.key === currentVideoTask.value?.key)));
const generationSettingsSummary = computed(() => {
  const label = selectedVideoModel.value?.label || "未选择模型";
  return `${videoResolution.value || "默认分辨率"} · ${label}`;
});
const generationSettingsButtonLabel = computed(() => {
  const resolution = videoResolution.value || "默认";
  const model = selectedVideoModel.value;
  if (model?.providerId === "solodramaTela") return `${resolution} · Tela H3`;
  const label = selectedVideoCapability.value.label;
  return `${resolution} · ${label.length > 14 ? `${label.slice(0, 14)}…` : label}`;
});
const groupShots = computed(() => currentVideoTask.value?.shots ?? [props.shot]);
const groupTakeEntries = computed<GroupTake[]>(() => {
  const entries: GroupTake[] = [];
  const seen = new Set<string>();
  const add = (take: ShotTake, ownerShotId: string) => {
    if (seen.has(take.id)) return;
    seen.add(take.id);
    entries.push({ take, ownerShotId });
  };
  for (const shot of groupShots.value) {
    for (const take of shot.takes) add(take, shot.id);
    const grouped = videoGroupTakeByShot.value.get(shot.id);
    if (grouped) add(grouped, grouped.shotId || shot.id);
  }
  return entries;
});
const selectedTakeEntry = computed(() => {
  const selectedById = groupTakeEntries.value.find(entry => {
    const owner = currentEpisodeShots.value.find(shot => shot.id === entry.ownerShotId) ?? groupShots.value.find(shot => shot.id === entry.ownerShotId);
    return !!owner?.selectedTakeId && owner.selectedTakeId === entry.take.id;
  });
  return selectedById
    ?? groupTakeEntries.value.find(entry => entry.take.selected)
    ?? groupTakeEntries.value.find(entry => !!entry.take.outputAssetId);
});
const groupFrameItems = computed(() => groupShots.value.map(shot => ({ shot, url: shot.firstFrameAssetId ? assetUrls.value[shot.firstFrameAssetId] : undefined, cellIndex: shot.storyboardCellIndex })));watch([() => props.languageModels, () => props.mediaModels, () => props.defaultImageModelKey, () => props.defaultVideoModelKey], () => {
  promptModelKey.value ||= props.languageModels[0] ? modelKey(props.languageModels[0]) : "";
  videoModelKey.value ||= props.defaultVideoModelKey || (videoModels.value[0] ? modelKey(videoModels.value[0]) : "");
  imageModelKey.value ||= props.defaultImageModelKey || (imageModels.value[0] ? modelKey(imageModels.value[0]) : "");
  if (props.defaultVideoModelKey) videoModelKey.value = props.defaultVideoModelKey;
  if (props.defaultImageModelKey) imageModelKey.value = props.defaultImageModelKey;
}, { immediate: true });
watch(() => props.shot, shot => ensureOptions(shot), { immediate: true, flush: "sync" });
const groupReferenceText = computed(() => groupShots.value.map(shot => [shotPromptForMode(shot, selectedVideoCapability.value.promptMode), shot.description, shot.action, shot.positions, shot.expressions].filter(Boolean).join(" ")).join(" "));
const characterRefs = computed(() => [...new Set(groupShots.value.flatMap(shot => shot.characterIds))].flatMap(id => props.document.characters.filter(item => item.id === id)).map(item => characterReference(item, groupReferenceText.value)));
const locationRef = computed(() => { const location = props.scene.locationId ? props.document.locations.find(item => item.id === props.scene.locationId) : undefined; return location ? locationReference(location) : undefined; });
const propRefs = computed(() => [...new Set(groupShots.value.flatMap(shot => shot.propIds))].flatMap(id => props.document.props.filter(item => item.id === id)).map(item => propReference(item)));
function currentGroupSharedPrompt(mode: VideoPromptMode) {
  const prompts = groupShots.value.map(shot => {
    const storedMode = shot.generationOptions?.videoPromptMode;
    if (storedMode && storedMode !== mode) return "";
    return shotPromptForMode(shot, mode);
  });
  if (!prompts.length || !prompts.every(Boolean)) return "";
  return prompts.every(prompt => prompt === prompts[0]) ? prompts[0]! : "";
}
const commonPrompt = computed({
  get: () => {
    const task = currentVideoTask.value;
    if (task?.prompt && !task.regeneratePrompt) return task.prompt;
    if (task?.regeneratePrompt && !task.prompt) return "";
    const capability = selectedVideoCapability.value;
    if (capability.family === "general") return groupShots.value.length === 1 ? shotPromptForMode(groupShots.value[0]!, "general") : "";
    return currentGroupSharedPrompt(capability.promptMode);
  },
  set: (value: string) => {
    const mode = selectedVideoCapability.value.promptMode;
    for (const shot of groupShots.value) {
      shot.generationOptions ??= defaults();
      shot.generationOptions.videoPromptMode = mode;
      setShotPromptForMode(shot, mode, value);
    }
  },
});
const groupVideoOther = computed({
  get: () => {
    const stored = groupShots.value.map(shot => shot.generationOptions?.videoOther).find(value => value && typeof value === "object") as Record<string, unknown> | undefined;
    return modelParameterValues(selectedVideoModel.value?.rules, stored);
  },
  set: (value: Record<string, unknown>) => {
    for (const shot of groupShots.value) {
      shot.generationOptions ??= defaults();
      shot.generationOptions.videoOther = { ...(value ?? {}) } as NonNullable<ProductionShot["generationOptions"]>["videoOther"];
    }
    emit("dirty");
  },
});
const continueFromPreviousShot = computed({ get: () => options.value.continueFromPreviousShot, set: (value: boolean) => { options.value.continueFromPreviousShot = value; } });
const selectedTake = computed(() => selectedTakeEntry.value?.take);
const selectedVideoUrl = computed(() => selectedTake.value?.outputAssetId ? assetUrls.value[selectedTake.value.outputAssetId] : undefined);
const displayVideoUrl = computed(() => selectedVideoUrl.value);
const storyboardUrl = computed(() => { const id = props.shot.firstFrameAssetId || props.shot.storyboardAssetId || currentStoryboardSheet.value?.assetId; return id ? assetUrls.value[id] : undefined; });
const currentStoryboardSheet = computed(() => props.document.storyboardSheets.find(sheet => sheet.id === props.shot.storyboardSheetId)
  ?? props.document.storyboardSheets.filter(sheet => sheet.episodeId === currentEpisode.value?.id && sheet.shotIds.includes(props.shot.id)).sort((left, right) => right.index - left.index)[0]);
const storyboardRows = computed(() => currentStoryboardSheet.value?.rows ?? 5);
const storyboardColumns = computed(() => currentStoryboardSheet.value?.columns ?? 5);
const storyboardCellCount = computed(() => storyboardRows.value * storyboardColumns.value);
const storyboardGridLabel = computed(() => `${storyboardRows.value} × ${storyboardColumns.value}`);
const storyboardResolutionLabel = computed(() => storyboardCellCount.value === 9 ? "1080P" : "4K");
const storyboardCardTitle = computed(() => `${storyboardResolutionLabel.value} ${storyboardGridLabel.value} ${storyboardCellCount.value === 9 ? "九宫格参考分镜" : "25 宫格执行分镜"}`);
const referenceModeLabel = computed(() => {
  const capability = selectedVideoCapability.value;
  if (capability.family === "happywan") return "HappyWan 整张宫格参考";
  if (capability.family === "h3") return "H3 逐镜首帧参考";
  return "通用逐镜参考";
});
const referenceModeHint = computed(() => {
  const capability = selectedVideoCapability.value;
  if (capability.family === "happywan") return "整张宫格优先；按时间分段一次生成最多 45 秒，不套用 H3 六段式提示词";
  if (capability.family === "h3") return "使用组内逐镜首帧与 H3 六段式提示词，参考图上限 9 张";
  return "按镜头独立生成，使用通用提示词";
});
function storyboardCellLabel(shot: ProductionShot) { const sheet = props.document.storyboardSheets.find(item => item.id === shot.storyboardSheetId); const cells = sheet ? sheet.rows * sheet.columns : storyboardCellCount.value; return `${cells}宫格 ${(shot.storyboardCellIndex ?? 0) + 1}`; }
function modelKey(model: Model) { return JSON.stringify([model.providerId, model.modelId]); }
function pickModel(models: Model[], key: string) {
  try {
    const value = JSON.parse(key);
    const providerIds = new Set(models.map(model => model.providerId));
    const resolvedProviderId = resolveMediaProviderId(value[0], providerIds);
    return models.find(model => resolveMediaProviderId(model.providerId, providerIds) === resolvedProviderId && model.modelId === value[1]);
  } catch { return undefined; }
}
function referenceImage(ids: string[]) { return ids.map(id => assetUrls.value[id]).find(Boolean) ?? ""; }
function characterReference(item: ProductionCharacter, context = "") {
  const normalizedContext = context.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
  const candidates = [
    ...(item.variants ?? []).flatMap(variant => variant.assetId ? [{ assetId: variant.assetId, name: variant.name, prompt: variant.prompt }] : []),
    ...item.clothingVersions.flatMap(version => version.assetIds.map(assetId => ({ assetId, name: version.name, prompt: version.description }))),
  ].map(candidate => {
    const shortName = candidate.name.replace(item.name, "").replace(/^[_\s·・-]+/, "");
    const tokens = [shortName, candidate.name, candidate.prompt].map(value => value.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "")).filter(Boolean);
    const score = Math.max(0, ...tokens.map(value => normalizedContext.includes(value) ? value.length * 10 : 0), ...tokens.flatMap(value => value.match(/[\p{Script=Han}]{2,8}/gu) ?? []).map(value => normalizedContext.includes(value) ? value.length : 0));
    return { ...candidate, score };
  }).sort((left, right) => right.score - left.score);
  const preferredId = candidates[0]?.score ? candidates[0].assetId : item.masterImageAssetId || item.referenceImages[0]?.assetId;
  const image = preferredId ? assetUrls.value[preferredId] : referenceImage(item.referenceImages.map(reference => reference.assetId));
  const variantLabel = candidates[0]?.score ? candidates[0].name.replace(item.name, "").replace(/^[_\s·・-]+/, "") : "";
  return { id: item.id, assetId: preferredId, name: item.name, voice: [item.voice.providerId, item.voice.voiceId].filter(Boolean).join(" · "), visual: [variantLabel ? `当前变体：${variantLabel}` : "", item.visualDescription || [item.appearance, item.visualProfile.face, item.visualProfile.hair].filter(Boolean).join("，")].filter(Boolean).join(" · "), image };
}
function locationReference(item: ProductionLocation) { return { id: item.id, assetId: item.masterImageAssetId || item.referenceImages[0]?.assetId, name: item.name, description: [item.description, item.lighting, item.colorPalette].filter(Boolean).join(" · "), image: referenceImage(item.referenceImages.map(reference => reference.assetId)) }; }
function propReference(item: ProductionProp) { return { id: item.id, assetId: item.masterImageAssetId || item.referenceImages[0]?.assetId, name: item.name, description: item.description, image: referenceImage(item.referenceImages.map(reference => reference.assetId)) }; }
function compact(value: string, max: number) { return value.length > max ? `${value.slice(0, max)}…` : value; }
function selectTaskSlider(value: number | number[]) {
  if (typeof value !== "number") return;
  const target = videoTaskGroups.value[value]?.shots[0];
  if (target) emit("selectShot", target.id);
}
function selectShotInGroup(shotId: string) { if (shotId !== props.shot.id) emit("selectShot", shotId); }
function assetName(assetId: string) { const asset = props.document.assets.find(item => item.id === assetId); return asset?.name || asset?.path || assetId.slice(0, 8); }
function artifactAsset(targetType: "storyboard" | "shotImage" | "blocking") { if (targetType === "blocking" && !blockingVisible.value) return undefined; const id = targetType === "storyboard" ? (props.shot.firstFrameAssetId || props.shot.storyboardAssetId) : targetType === "shotImage" ? props.shot.shotImageAssetId : props.shot.blockingAssetId; return id ? props.document.assets.find(item => item.id === id) : undefined; }
function artifactUrl(targetType: "storyboard" | "shotImage" | "blocking") { const asset = artifactAsset(targetType); return asset ? assetUrls.value[asset.id] : undefined; }
function artifactBusy(targetType: "storyboard" | "shotImage" | "blocking") { if (targetType === "blocking" && !blockingVisible.value) return false; return props.document.generationJobs.some(job => job.kind === targetType && job.targetId === props.shot.id && job.status === "generating"); }
function updateContinuation() { options.value.continueFromPreviousShot = continueFromPreviousShot.value; emit("dirty"); }
function artifactReferences() {
  if (usesWholeGridReference.value && currentStoryboardSheet.value?.assetId) return [currentStoryboardSheet.value.assetId];
  const ids = groupShots.value.flatMap(shot => [
    options.value.useStoryboardReference ? (shot.firstFrameAssetId || shot.storyboardAssetId) : undefined,
    options.value.useShotImageReference ? shot.shotImageAssetId : undefined,
    blockingVisible.value && options.value.useBlockingReference ? shot.blockingAssetId : undefined,
  ]).filter((id): id is string => !!id);
  return [...new Set(ids)].slice(0, 9);
}
function videoReferences() {
  const capability = selectedVideoCapability.value;
  const ids: string[] = [];
  if (usesWholeGridReference.value && currentStoryboardSheet.value?.assetId) {
    ids.push(currentStoryboardSheet.value.assetId);
  } else {
    for (const shot of groupShots.value) {
      if (options.value.useStoryboardReference) {
        const id = shot.firstFrameAssetId || shot.storyboardAssetId;
        if (id) ids.push(id);
      }
      if (options.value.useShotImageReference && shot.shotImageAssetId) ids.push(shot.shotImageAssetId);
      if (blockingVisible.value && options.value.useBlockingReference && shot.blockingAssetId) ids.push(shot.blockingAssetId);
    }
  }
  for (const item of characterRefs.value) if (item.assetId) ids.push(item.assetId);
  if (locationRef.value?.assetId) ids.push(locationRef.value.assetId);
  for (const item of propRefs.value) if (item.assetId) ids.push(item.assetId);
  return [...new Set(ids)].slice(0, capability.maxImageReferences);
}
function artifactPrompt(targetType: "blocking" | "shotImage") { if (targetType === "blocking") return ["俯视站位图，平面构图，标清人物、场景和机位关系", props.shot.positions, props.shot.action, props.shot.description].filter(Boolean).join("\n"); return [props.shot.firstFramePrompt, props.shot.description, props.shot.positions, props.shot.expressions].filter(Boolean).join("\n"); }
function generateVideo() {
  const model = pickModel(videoModels.value, videoModelKey.value);
  if (!model) return ElMessage.warning("请选择视频模型");
  const capability = selectedVideoCapability.value;
  const targetShot = groupShots.value[0] ?? props.shot;
  const firstFrameShot = groupShots.value.find(shot => shot.firstFrameLocked && shot.firstFrameAssetId) ?? targetShot;
  const groupDuration = currentVideoTask.value?.duration || groupShots.value.reduce((sum, shot) => sum + shot.duration, 0);
  const prompt = commonPrompt.value.trim();
  const references = videoReferences();
  if (capability.family === "happywan") {
    if (!prompt) return ElMessage.warning("请先按 HappyWan 重写当前视频任务组提示词，不能复用 H3 提示词");
    if (!references.length) return ElMessage.warning("HappyWan 参考生视频至少需要一张参考图，请先生成分镜首帧或绑定角色、场景参考资产");
    if (groupDuration > capability.maxDurationSeconds + 0.05) return ElMessage.warning(`HappyWan 单个视频任务上限 ${capability.maxDurationSeconds} 秒，请调整当前视频任务组`);
  } else if (capability.family === "general" && !prompt) {
    return ElMessage.warning("请先按通用视频模型重写当前镜头提示词，不能复用 H3 或 HappyWan 提示词");
  }
  const duration = normalizeVideoTaskDuration(groupDuration, capability);
  const other = groupVideoOther.value;
  emit("generateShot", {
    targetType: "shot", targetId: targetShot.id, videoGroupShotIds: groupShots.value.map(shot => shot.id), mediaType: "video", providerId: model.providerId, modelId: model.modelId,
    duration, prompt: prompt || undefined,
    ...(Object.keys(other).length ? { other } : {}),
    ratio: videoRatio.value || undefined, resolution: videoResolution.value || undefined,
    firstFrameAssetId: capability.family === "happywan" ? undefined : (firstFrameShot.firstFrameLocked ? firstFrameShot.firstFrameAssetId : undefined),
    referenceAssetIds: references,
    continueFromPreviousShot: capability.family === "happywan" ? false : options.value.continueFromPreviousShot,
  });
}
function generateArtifact(targetType: "blocking" | "shotImage") { if (targetType === "blocking" && !blockingVisible.value) return; const model = pickModel(imageModels.value, imageModelKey.value); if (!model) return ElMessage.warning("请选择图片模型"); emit("generateArtifact", { targetType, targetId: props.shot.id, mediaType: "image", providerId: model.providerId, modelId: model.modelId, prompt: artifactPrompt(targetType), referenceAssetIds: artifactReferences(), ratio: imageRatio.value || undefined, size: imageSize.value || undefined }); }
function takeOwnerShotNumber(shotId: string) { return currentEpisodeShots.value.find(item => item.id === shotId)?.number ?? groupShots.value.find(item => item.id === shotId)?.number ?? "?"; }
function selectGroupTake(takeId: string) { const entry = groupTakeEntries.value.find(item => item.take.id === takeId); if (entry) emit("selectGroupTake", entry.ownerShotId, takeId); }function onChildDocumentChanged(document: ProductionDocument) { emit("changed", document); }
async function optimize(mode: VideoPromptMode) {
  if (mode !== selectedVideoCapability.value.promptMode) return ElMessage.warning("请先切换到对应视频模型，再按该模型重写提示词");
  const model = pickModel(props.languageModels, promptModelKey.value);
  if (!model) return ElMessage.warning("请选择提示词优化模型");
  const taskDuration = currentVideoTask.value?.duration || groupShots.value.reduce((sum, shot) => sum + shot.duration, 0);
  const instructions = mode === "happywan"
    ? `按 HappyWan 多镜合生节奏重写当前视频任务组提示词：共 ${groupShots.value.length} 个镜头、${taskDuration} 秒。必须按时间分段并使用图N参考编号，不要套用 H3 六段式、<Picture N> 或旧 H3 提示词。`
    : mode === "h3"
      ? `按 H3 全参考六段式重写当前视频任务组提示词：共 ${groupShots.value.length} 个镜头、${taskDuration} 秒。必须使用 subject_definitions 等 H3 结构，不要把旧的 HappyWan 或通用提示词直接拼接汇总。`
      : `按通用逐镜视频节奏重写当前视频任务组提示词：共 ${groupShots.value.length} 个镜头、${taskDuration} 秒。不要套用 H3 六段式或 HappyWan 时间分段格式。`;
  optimizing.value = mode;
  try {
    const result = await http<{ prompt: string }>({
      method: "POST", url: "/api/production/shot/optimizePrompt",
      data: {
        directory: props.directory, providerId: model.providerId, modelId: model.modelId,
        shotId: props.shot.id, shotIds: groupShots.value.map(shot => shot.id), mode,
        referenceAssetIds: videoReferences(),
        instructions,
      },
      timeout: 5 * 60 * 1000,
    });
    for (const shot of groupShots.value) {
      shot.generationOptions ??= defaults();
      shot.generationOptions.videoPromptMode = mode;
      setShotPromptForMode(shot, mode, result.prompt);
    }
    commonPrompt.value = result.prompt;
    emit("dirty");
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : "提示词优化失败");
  } finally { optimizing.value = ""; }
}
function optimizeForModel() {
  void optimize(selectedVideoCapability.value.promptMode);
}
</script>
<style scoped lang="scss">
.shotStudio { display: flex; flex-direction: column; gap: 14px; min-height: 760px; font-size: 14px; }
.studioHeader, .headerActions, .shotSelector, .cardTitle, .blockTitle, .artifactActions, .takeActions, .generationBar { display: flex; align-items: center; }
.studioHeader { justify-content: space-between; gap: 14px; padding: 14px 16px; border: 1px solid var(--el-border-color-light); border-radius: 12px; background: var(--el-bg-color-overlay); }
.shotSelector { min-width: 0; gap: 12px; }.shotHeading { display: flex; align-items: center; gap: 9px; white-space: nowrap; }.shotHeading span { color: var(--el-text-color-secondary); font-size: 13px; }.shotHeading strong { font-size: 16px; }.shotSelector > small { overflow: hidden; max-width: 280px; color: var(--el-text-color-secondary); font-size: 12px; text-overflow: ellipsis; white-space: nowrap; }.shotSelect { width: min(420px, 42vw); }.headerActions { flex-shrink: 0; gap: 7px; }
.shotNavigator { display: grid; gap: 7px; padding: 12px 16px; border: 1px solid var(--el-border-color-light); border-radius: 12px; background: var(--el-bg-color-overlay); }
.capabilityBar { display: grid; grid-template-columns: minmax(0, 1.08fr) minmax(0, 0.92fr); gap: 10px; padding-bottom: 10px; border-bottom: 1px solid var(--el-border-color-lighter); }.capabilitySection { display: grid; grid-template-columns: minmax(0, 1fr) 112px 118px; align-items: end; gap: 8px; padding: 10px 11px; border: 1px solid var(--el-border-color-lighter); border-radius: 10px; background: var(--el-fill-color-extra-light); }.capabilitySectionHead { grid-column: 1 / -1; display: flex; align-items: center; justify-content: space-between; gap: 8px; }.capabilitySectionHead strong { font-size: 14px; }.capabilitySectionHead span { color: var(--el-text-color-secondary); font-size: 11px; }.capabilityField { display: grid; min-width: 0; gap: 4px; }.capabilityField > span { color: var(--el-text-color-regular); font-size: 12px; font-weight: 600; }.capabilityField :deep(.el-select) { width: 100%; }.capabilityFoot { grid-column: 1 / -1; display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; }.capabilityFoot small { flex: 1 1 220px; color: var(--el-text-color-secondary); font-size: 11px; }.navigatorHead { display: flex; align-items: center; justify-content: space-between; gap: 12px; }.navigatorHead strong { font-size: 14px; }.navigatorHead span { color: var(--el-text-color-secondary); font-size: 12px; }.shotFilmstrip { display: flex; gap: 7px; overflow-x: auto; padding-bottom: 3px; }.shotFilmstrip button { display: grid; flex: 0 0 112px; min-width: 112px; height: 62px; grid-template-rows: 26px 18px; gap: 3px; place-items: center; padding: 7px 10px; border: 1px solid var(--el-border-color-lighter); border-radius: 9px; color: var(--el-text-color-secondary); background: var(--el-fill-color-lighter); white-space: nowrap; cursor: pointer; }.shotFilmstrip button.active { border-color: var(--el-color-primary); color: var(--el-color-primary); background: var(--el-color-primary-light-9); }.shotFilmstrip span { max-width: 100%; overflow: hidden; font-size: 14px; font-weight: 700; text-overflow: ellipsis; white-space: nowrap; }.shotFilmstrip small { font-size: 11px; white-space: nowrap; }
.groupShotStrip { display: flex; align-items: center; gap: 7px; overflow-x: auto; padding-top: 3px; }.groupShotStrip > span { flex: 0 0 auto; color: var(--el-text-color-secondary); font-size: 12px; }.groupShotStrip button { flex: 0 0 auto; padding: 6px 9px; border: 1px solid var(--el-border-color-lighter); border-radius: 8px; color: var(--el-text-color-secondary); background: var(--el-fill-color-lighter); font-size: 12px; cursor: pointer; }.groupShotStrip button.active { border-color: var(--el-color-primary); color: var(--el-color-primary); background: var(--el-color-primary-light-9); }
.frameStrip { display: flex; gap: 7px; overflow-x: auto; margin-top: 8px; }.frameStrip button { display: grid; flex: 0 0 76px; gap: 3px; padding: 4px; overflow: hidden; border: 1px solid var(--el-border-color-lighter); border-radius: 7px; background: var(--el-fill-color-lighter); color: var(--el-text-color-secondary); cursor: pointer; }.frameStrip button.active { border-color: var(--el-color-primary); box-shadow: 0 0 0 1px var(--el-color-primary-light-5); }.frameStrip img, .frameStrip button > span { display: grid; width: 100%; aspect-ratio: 16/9; place-items: center; object-fit: contain; background: var(--el-bg-color); }.frameStrip small { overflow: hidden; font-size: 10px; text-overflow: ellipsis; white-space: nowrap; }
.studioGrid { flex: 1; min-height: 0; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; align-items: stretch; }
.assetColumn, .promptColumn, .outputColumn { min-width: 0; min-height: 0; border: 1px solid var(--el-border-color-light); border-radius: 12px; background: var(--el-bg-color-overlay); }.assetColumn { display: grid; grid-auto-rows: minmax(0, 1fr); gap: 12px; padding: 12px; max-height: 840px; }.infoCard, .artifactCard { display: flex; min-height: 0; flex-direction: column; padding: 13px; overflow: auto; border: 1px solid var(--el-border-color-lighter); border-radius: 10px; background: var(--el-fill-color-lighter); }.cardTitle { justify-content: space-between; gap: 8px; margin-bottom: 10px; }.cardTitle strong { font-size: 14px; }.cardTitle > span { color: var(--el-text-color-secondary); font-size: 11px; }
.infoBlock { margin-top: 8px; padding: 10px; border: 1px solid var(--el-border-color-lighter); border-radius: 8px; background: var(--el-bg-color-overlay); }.infoSplit { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }.blockTitle { justify-content: space-between; margin-bottom: 8px; color: var(--el-text-color-secondary); font-size: 12px; }.blockTitle strong { color: var(--el-text-color-primary); font-size: 13px; }.castRow { display: grid; grid-template-columns: 64px minmax(0, 1fr); gap: 8px; margin-bottom: 9px; }.castThumb, .sceneThumb, .propThumb { display: grid; place-items: center; overflow: hidden; border-radius: 6px; background: var(--el-fill-color); color: var(--el-text-color-placeholder); }.castThumb { width: 64px; height: 54px; }.castThumb img, .sceneThumb img, .propThumb img { width: 100%; height: 100%; object-fit: contain; }.castMain { min-width: 0; padding: 8px; border: 1px solid var(--el-border-color-lighter); border-radius: 6px; background: var(--el-fill-color-light); }.castMain strong, .castMain span, .sceneRow strong, .sceneRow span, .propRow strong, .propRow span { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }.castMain strong, .sceneRow strong, .propRow strong { font-size: 13px; }.castMain span, .sceneRow span, .propRow span { margin-top: 3px; color: var(--el-text-color-secondary); font-size: 11px; }.voiceRow { display: flex; grid-column: 2; align-items: center; gap: 6px; height: 30px; padding: 0 8px; border-radius: 6px; background: var(--el-fill-color-light); color: var(--el-text-color-secondary); font-size: 11px; }.sceneRow { display: grid; grid-template-columns: 96px minmax(0, 1fr); gap: 8px; align-items: center; }.sceneThumb { width: 96px; height: 60px; }.propRow { display: grid; grid-template-columns: 48px minmax(0, 1fr); gap: 8px; margin-top: 7px; }.propThumb { width: 48px; height: 40px; }.emptyHint { color: var(--el-text-color-placeholder); font-size: 12px; }
.artifactPreview { display: grid; min-height: 160px; flex: 1; place-items: center; overflow: hidden; padding: 0; border: 1px dashed var(--el-border-color); border-radius: 8px; background: repeating-conic-gradient(var(--el-fill-color-light) 0 25%, var(--el-fill-color-lighter) 0 50%) 50% / 20px 20px; color: var(--el-text-color-placeholder); }.artifactPreview img { width: 100%; height: 100%; object-fit: contain; }.artifactPreview span { display: grid; place-items: center; gap: 7px; padding: 16px; font-size: 12px; text-align: center; }.artifactMeta { display: flex; justify-content: space-between; gap: 8px; margin-top: 8px; color: var(--el-text-color-secondary); font-size: 11px; }.artifactActions { justify-content: space-between; gap: 8px; margin-top: 9px; }.artifactModelCard { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-top: 9px; padding-top: 9px; border-top: 1px solid var(--el-border-color-lighter); }.artifactModelCard > div { display: grid; min-width: 0; gap: 3px; }.artifactModelCard span { color: var(--el-text-color-secondary); font-size: 11px; }.artifactModelCard strong { overflow: hidden; font-size: 12px; text-overflow: ellipsis; white-space: nowrap; }.artifactModelCard > small { flex: 0 0 auto; color: var(--el-text-color-secondary); font-size: 11px; }
.promptColumn { display: flex; flex-direction: column; height: 840px; }.promptColumnHeader { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; padding: 15px 17px; border-bottom: 1px solid var(--el-border-color-lighter); }.promptColumnHeader > div:first-child { display: grid; gap: 4px; }.promptColumnHeader strong { font-size: 16px; }.promptColumnHeader span { color: var(--el-text-color-secondary); font-size: 12px; }.promptActions { display: flex; gap: 7px; }.promptEditor { display: flex; min-height: 0; flex: 1; padding: 16px; }.promptFullInput { display: flex; width: 100%; height: 100%; }.promptFullInput :deep(.el-textarea) { display: flex; width: 100%; height: 100%; }.promptFullInput :deep(.el-textarea__inner) { min-height: 0 !important; height: 100%; font: 15px/1.8 ui-monospace, SFMono-Regular, Consolas, monospace; resize: none; }.generationBar { flex-wrap: wrap; gap: 9px; padding: 13px 15px; border-top: 1px solid var(--el-border-color-lighter); background: var(--el-fill-color-lighter); }.videoModel { width: 260px; }.continuationToggle { display: flex; align-items: center; gap: 7px; font-size: 13px; }
.continuationHint { color: var(--el-color-warning); font-size: 12px; }
.outputColumn { display: flex; flex-direction: column; height: 840px; padding: 13px; }.outputTabs { display: flex; gap: 4px; margin-bottom: 8px; }.outputPreview { display: grid; min-height: 250px; flex: 1; place-items: center; overflow: hidden; border: 1px dashed var(--el-border-color); border-radius: 8px; background: repeating-conic-gradient(var(--el-fill-color-light) 0 25%, var(--el-fill-color-lighter) 0 50%) 50% / 20px 20px; color: var(--el-text-color-placeholder); text-align: center; }.videoPreview { position: relative; display: grid; min-height: 390px; flex: 1; place-items: center; overflow: hidden; border-radius: 10px; background: repeating-conic-gradient(var(--el-fill-color-light) 0 25%, var(--el-fill-color-lighter) 0 50%) 50% / 20px 20px; }.videoPreview video { width: 100%; height: 100%; max-height: 620px; object-fit: contain; background: #000; }.videoPreview > div { display: grid; place-items: center; gap: 8px; color: var(--el-text-color-secondary); text-align: center; }
.videoPreview .previewNotice { position: absolute; left: 18px; top: 18px; display: block; padding: 5px 9px; border-radius: 6px; color: #fff; background: #000000a8; font-size: 11px; }.videoPreview span { font-size: 14px; }.videoPreview small { color: var(--el-text-color-placeholder); font-size: 11px; }.selectedVideoMeta { display: grid; gap: 3px; margin-top: 10px; padding: 10px 12px; border-radius: 8px; background: var(--el-fill-color-lighter); font-size: 12px; }.selectedVideoMeta span, .selectedVideoMeta small { overflow: hidden; color: var(--el-text-color-secondary); text-overflow: ellipsis; white-space: nowrap; }
.takeStrip { margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--el-border-color-lighter); }.takeList { display: grid; max-height: 210px; overflow: auto; gap: 8px; }.takeCard { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 6px; padding: 10px; border: 1px solid var(--el-border-color-lighter); border-radius: 8px; }.takeCard.selected { border-color: var(--el-color-success); background: var(--el-color-success-light-9); }.takeCard strong, .takeCard small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }.takeCard strong { display: flex; align-items: center; gap: 6px; font-size: 13px; }.takeCard small { display: block; }.takeCard small { margin-top: 2px; color: var(--el-text-color-secondary); font-size: 10px; }.takeCard > small, .takeActions { grid-column: 1 / -1; }.takeActions { display: flex; gap: 6px; }
.storyboardDialog :deep(.el-dialog__body) { max-height: 94vh; overflow: auto; padding: 10px; }
@media (max-width: 1500px) { .studioGrid { grid-template-columns: repeat(3, minmax(0, 1fr)); }.shotSelect { width: min(340px, 36vw); } }
@media (max-width: 1180px) { .capabilityBar { grid-template-columns: 1fr; }.studioGrid { grid-template-columns: 1fr; }.assetColumn, .promptColumn, .outputColumn { height: auto; max-height: none; }.assetColumn { grid-auto-rows: minmax(260px, auto); }.infoSplit { grid-template-columns: 1fr; } }

/* 第二轮验收：默认收起参数区，首屏直接看到参考资产、提示词和视频三栏。 */
.shotStudio { gap: 10px; }
.shotStudio .studioHeader { padding: 10px 14px; }
.generationToggleButton { max-width: 290px; }
.generationToggleButton :deep(> span) { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.shotStudio .shotNavigator { gap: 5px; padding: 8px 12px; }
.shotStudio .capabilityBar { gap: 8px; padding-bottom: 6px; }
.shotStudio .capabilitySection { grid-template-columns: minmax(0, 1.15fr) minmax(0, .85fr) minmax(0, .85fr); gap: 6px 8px; padding: 8px 10px; }
.shotStudio .capabilityField { grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 6px; }
.shotStudio .capabilityField > span { color: var(--el-text-color-secondary); font-size: 10px; font-weight: 500; white-space: nowrap; }
.shotStudio .capabilityFoot { gap: 4px 6px; }
.shotStudio .capabilityFoot small { font-size: 10px; }
.shotStudio .taskSlider { display: none; }
.shotStudio .shotFilmstrip button { flex-basis: 88px; min-width: 88px; height: 46px; grid-template-rows: 18px 14px; gap: 1px; padding: 5px 8px; }
.shotStudio .shotFilmstrip span { font-size: 12px; }
.shotStudio .shotFilmstrip small { font-size: 10px; }
.shotStudio .groupShotStrip { padding-top: 0; }
.shotStudio .groupShotStrip button { padding: 4px 7px; font-size: 10px; }
.shotStudio .studioGrid { gap: 12px; }

/* 第二轮复核：修复任务栏挤压与提示词列标题竖排问题。 */
.shotStudio .studioHeader { flex-wrap: wrap; align-items: center; gap: 8px 12px; }
.shotStudio .shotSelector { flex: 1 1 420px; gap: 8px; }
.shotStudio .shotSelect { flex: 1 1 180px; width: auto; min-width: 150px; max-width: 260px; }
.shotStudio .shotSelector > small { display: none; }
.shotStudio .headerActions { flex: 1 1 auto; flex-wrap: wrap; justify-content: flex-end; gap: 6px; }
.shotStudio .generationToggleButton { max-width: 190px; }
.shotStudio .promptColumnHeader { flex-direction: column; align-items: stretch; gap: 8px; padding: 12px 14px; }
.shotStudio .promptColumnHeader > div:first-child { min-width: 0; }
.shotStudio .promptActions { flex-wrap: wrap; justify-content: flex-start; gap: 6px; }

/* 1024 宽度仍保留参考资产、提示词、视频片段三栏并列，避免关键控制点上下拆散。 */
@media (min-width: 960px) and (max-width: 1180px) {
  .shotStudio .studioGrid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .shotStudio .assetColumn, .shotStudio .promptColumn, .shotStudio .outputColumn { height: auto; max-height: none; }
}

/* 第三轮审核修复：三栏高度随视口收敛，避免固定 840px 导致首屏看不到视频结果。 */
.shotStudio .assetColumn, .shotStudio .promptColumn, .shotStudio .outputColumn { height: clamp(520px, calc(100dvh - 360px), 840px); }
.shotStudio .assetColumn, .shotStudio .outputColumn { overflow: auto; }
.shotStudio .outputColumn .videoPreview { min-height: 260px; }
</style>
