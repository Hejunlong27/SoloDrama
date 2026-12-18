<template>
  <div class="episodeVideoLab">
    <header class="labHeader">
      <div><p class="eyebrow">STORYBOARD SUBMODULE</p><h2>{{ sheetModeLabel }} · 首帧生视频</h2><p>先生成并切割{{ sheetMode === "9" ? " 1080P 3×3 轻量参考分镜" : " 4K 5×5 执行分镜" }}，锁定镜头首帧，再按视频任务组提示词生成并合成本集。</p></div>
      <div class="headerActions"><el-tag effect="plain">首帧模块</el-tag><el-tag type="success" effect="plain">仅 H3 · 工作流 / 闭源 API</el-tag></div>
    </header>

    <section class="controlCard">
      <div class="controlGrid">
        <el-form-item label="分集"><el-select v-model="selectedEpisodeId" filterable><el-option v-for="episode in document.episodes" :key="episode.id" :label="`第${episode.number}集 · ${episode.title || '未命名'}`" :value="episode.id" /></el-select></el-form-item>
        <el-form-item label="分镜组"><el-select v-model="selectedSheetId" :disabled="!sheets.length"><el-option v-for="item in sheets" :key="item.id" :label="`第 ${item.index} 组 · ${item.shotIds.length}/${item.rows * item.columns} 镜头`" :value="item.id" /></el-select></el-form-item>
        <el-form-item label="参考模式"><el-radio-group v-model="sheetMode" size="small" class="referenceMode"><el-radio-button value="25">25宫格 · 4K</el-radio-button><el-radio-button value="9">9宫格 · 1080P</el-radio-button></el-radio-group></el-form-item>
        <el-form-item label="分镜图模型"><el-select v-model="imageModelKey" filterable placeholder="选择真真 AI、RunningHub、本地工作流等"><el-option v-for="model in imageModelOptions" :key="modelKey(model)" :label="model.providerLabel ? `${model.providerLabel} / ${model.label}` : model.label" :value="modelKey(model)" /></el-select></el-form-item>
        <div class="sheetActions"><el-button :loading="sheetBusy" :disabled="!selectedEpisodeId || !imageModelKey" @click="generateSheet">生成 {{ sheetModeLabel }}</el-button><el-button :disabled="!sheet?.assetId || sheetBusy" @click="sliceSheet">切割并绑定首帧</el-button></div>
      </div>
      <div class="sheetMeta"><span v-if="sheet">第 {{ sheet.index }} 组 · {{ sheet.rows }}×{{ sheet.columns }} · {{ sheet.width }}×{{ sheet.height }} · {{ sheet.shotIds.length }}/{{ sheet.rows * sheet.columns }} 镜头</span><span v-else>当前分集尚未创建分镜总图</span><el-tag v-if="sheet" size="small" :type="sheet.status === 'completed' ? 'success' : sheet.status === 'failed' ? 'danger' : 'info'">{{ sheetStatusLabel(sheet.status) }}</el-tag></div>
    </section>

    <section class="sheetSection">
      <div class="sectionTitle"><div><h3>{{ sheetGridLabel }} · 16:9 参考分镜</h3><p>{{ sheetMode === "9" ? "9 宫格使用 1920×1080 轻量参考，适合镜头较少的段落" : "25 宫格使用 3840×2160 执行图，适合完整段落与逐镜首帧" }}；切割结果直接写入对应镜头。</p></div><span>{{ mappedShots }}/{{ episodeShots.length }} 镜头已映射</span></div>
      <div class="sheetWorkspace">
        <div class="sheetPreview" :class="{ empty: !sheetImageUrl }" :style="{ aspectRatio: sheetAspectRatio }">
          <img v-if="sheetImageUrl" :src="sheetImageUrl" :alt="`${sheetGridLabel}分镜总图`" />
          <div v-else class="emptyVisual"><icon-photo :size="34" /><span>生成后在这里检查 {{ sheetCellCount }} 格分镜总图</span></div>
          <div v-if="sheetImageUrl" class="gridOverlay" :style="{ gridTemplateColumns: `repeat(${sheetColumns}, 1fr)`, gridTemplateRows: `repeat(${sheetRows}, 1fr)` }"><span v-for="index in sheetCellCount" :key="index">{{ index }}</span></div>
        </div>
        <div class="cellGrid" :style="{ '--cell-aspect': sheetAspectRatio, '--grid-columns': sheetColumns }">
          <article v-for="cell in displayCells" :key="cell.index" class="cellCard">
            <div class="cellVisual"><img v-if="cellImageUrl(cell)" :src="cellImageUrl(cell)" :alt="`分镜格 ${cell.index + 1}`" /><span v-else>{{ cell.index + 1 }}</span></div>
            <div class="cellInfo"><strong>{{ shotLabel(cell.shotId) }}</strong><small v-if="cell.assetId">首帧已锁定</small><small v-else>待切割</small></div>
          </article>
        </div>
      </div>
    </section>

    <section class="shotConfigSection">
      <div class="sectionTitle"><div><h3>镜头接缝配置</h3><p>为每个镜头绑定首帧参考图并维护视频提示词，生成时逐镜头锁定首帧。</p></div><span>{{ episodeShots.length }} 个镜头</span></div>
      <div class="shotConfigList">
        <article v-for="(shot, index) in episodeShots" :key="shot.id" class="shotConfigCard">
          <div class="shotConfigVisual"><img v-if="shotReferenceUrl(shot)" :src="shotReferenceUrl(shot)" :alt="shot.title" /><icon-photo v-else :size="24" /></div>
          <div class="shotConfigFields">
            <div class="shotConfigTop"><strong>镜头 {{ index + 1 }} · {{ shot.title || '未命名镜头' }}</strong><el-tag size="small" effect="plain">{{ shot.duration }} 秒</el-tag></div>
            <el-select :modelValue="shot.firstFrameAssetId" filterable placeholder="选择镜头参考图" @change="selectShotReference(shot, String($event))"><el-option v-for="asset in imageAssets" :key="asset.id" :label="asset.name || asset.path" :value="asset.id" /></el-select>
            <el-input :modelValue="shotPromptValue(shot)" type="textarea" :rows="5" maxlength="100000" placeholder="填写该镜头的视频提示词" @input="updateShotPrompt(shot, String($event))" />
          </div>
        </article>
      </div>
    </section>

    <section class="generationSection">
      <div class="sectionTitle"><div><h3>首帧生视频</h3><p>按顺序逐镜头生成，所有镜头完成后自动合成本集成片。</p></div><el-tag v-if="activeJob" :type="jobTagType(activeJob.status)">{{ jobStatusLabel(activeJob.status) }}</el-tag></div>
      <div class="generationGrid">
        <el-form-item label="H3 视频模型"><el-select v-model="videoModelKey" filterable><el-option v-for="model in h3VideoModels" :key="modelKey(model)" :label="model.providerLabel ? `${model.providerLabel} / ${model.label}` : model.label" :value="modelKey(model)" /></el-select></el-form-item>
        <el-form-item label="分辨率"><el-select v-model="videoResolution" :disabled="!videoResolutionOptions.length || episodeBusy" aria-label="视频分辨率"><el-option v-for="item in videoResolutionOptions" :key="item" :label="item" :value="item" /></el-select></el-form-item>
        <el-form-item label="测试范围"><el-select v-model="segmentLimit"><el-option label="整集全部镜头" value="all" /><el-option label="前 2 个镜头" :value="2" /><el-option label="前 5 个镜头" :value="5" /><el-option label="前 10 个镜头" :value="10" /></el-select></el-form-item>
        <div class="generateAction"><el-button v-if="selectedVideoModel?.rules?.length" @click="videoParametersVisible = true">模型参数</el-button><el-button type="primary" :loading="episodeBusy" :disabled="!canStartEpisode" @click="startEpisode">{{ segmentLimit === 'all' ? '生成整集（首帧生视频）' : `生成前 ${segmentLimit} 段首帧视频` }}</el-button></div>
      </div>
      <el-alert v-if="missingFirstFrames" type="warning" :closable="false" showIcon :title="`还有 ${missingFirstFrames} 个镜头没有锁定首帧，请先完成切割绑定`" />
      <el-alert v-else type="info" :closable="false" showIcon title="首帧生视频模式会为每个 H3 镜头提交独立视频任务，镜头之间按剪辑点直接拼接。" /><el-alert type="warning" :closable="false" showIcon title="本模块只执行 H3 逐镜首帧流程；HappyWan 等 45 秒多镜合生模型请在分镜工作台的视频任务组中生成，不套用 H3 首帧节奏。" />

      <div v-if="activeJob" class="jobPanel">
        <div class="progressHeader"><strong>第 {{ Math.min(activeJob.currentIndex + 1, activeJob.totalSegments) }} / {{ activeJob.totalSegments }} 段</strong><span>{{ progressPercent }}%</span></div>
        <el-progress :percentage="progressPercent" :status="activeJob.status === 'failed' ? 'exception' : activeJob.status === 'completed' ? 'success' : undefined" />
        <div class="segmentList"><article v-for="segment in activeJob.segments" :key="segment.shotId" class="segmentRow" :class="segment.status"><span>{{ segment.index + 1 }}</span><strong>{{ shotLabel(segment.shotId) }}</strong><el-tag size="small" :type="jobTagType(segment.status)">{{ segmentStatusLabel(segment.status) }}</el-tag><small>{{ segment.error || (segment.assetId ? '分段视频已生成' : '') }}</small></article></div>
        <p v-if="activeJob.error" class="jobError">{{ activeJob.error }}</p>
        <video v-if="jobOutputUrl" :src="jobOutputUrl" controls class="episodePlayer" />
      </div>
    </section>
    <el-dialog v-model="videoParametersVisible" :title="`${selectedVideoModel?.label || 'H3 视频模型'} · 模型参数`" width="min(560px, 94vw)" alignCenter appendToBody>
      <el-alert type="info" :closable="false" showIcon title="参数作用于本集逐镜首帧任务，例如单任务 CNY 上限、是否允许费用未知提交或种子。" />
      <modelForm v-model="videoOther" :rules="selectedVideoModel?.rules" :disabled="episodeBusy" />
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { resolveMediaProviderId } from "@solodrama/tools-scaffold/mediaCompat";
import { computed, onScopeDispose, ref, watch } from "vue";
import { modelParameterValues, resolveVideoModelCapability, setShotPromptForMode, shotPromptForMode, type ProductionDocument, type ProductionEpisodeVideoJob, type ProductionShot, type ProductionStoryboardCell } from "@solodrama/production";
import { IconPhoto } from "@tabler/icons-vue";
import { ElMessage } from "element-plus";
import modelForm from "@solodrama/node-shared/modelForm";
import type { NodeMediaModel } from "@solodrama/nodes-scaffold/runtime";
import http from "@/lib/http";
import { useProductionAssetUrls } from "./useProductionAssetUrls";

type MediaModel = { providerId: string; providerLabel?: string; modelId: string; label: string; type: "image" | "video" | "audio"; durationResolutionMap?: { duration: number[]; resolution: string[] }[]; rules?: NodeMediaModel["rules"] };
type StartResult = { document: ProductionDocument; job: ProductionEpisodeVideoJob };
const props = defineProps<{ directory: string; document: ProductionDocument; imageModels: MediaModel[]; videoModels: MediaModel[]; initialEpisodeId?: string }>();
const emit = defineEmits<{ changed: [document: ProductionDocument]; refresh: []; dirty: [] }>();
const selectedEpisodeId = ref(props.initialEpisodeId || props.document.episodes[0]?.id || "");
const selectedSheetId = ref("");
const sheetMode = ref<"9" | "25">("25");
const imageModelKey = ref("");
const videoModelKey = ref("");
const videoResolution = ref("");
const videoParametersVisible = ref(false);
const videoOther = ref<Record<string, unknown>>({});
const segmentLimit = ref<"all" | number>("all");
const sheetBusy = ref(false);
const episodeBusy = ref(false);
const activeJobId = ref("");
const localDirty = ref(false);
const { assetUrls } = useProductionAssetUrls(() => props.directory, () => props.document.assets);
const imageModelOptions = computed(() => props.imageModels);
const h3VideoModels = computed(() => props.videoModels.filter(model => resolveVideoModelCapability(model).family === "h3"));

const selectedVideoModel = computed(() => pickModel(h3VideoModels.value, videoModelKey.value));
const videoResolutionOptions = computed(() => [...new Set((selectedVideoModel.value?.durationResolutionMap ?? []).flatMap(item => item.resolution))]);
function preferredVideoResolution(model?: MediaModel) {
  const options = [...new Set((model?.durationResolutionMap ?? []).flatMap(item => item.resolution))];
  if (model?.providerId === "solodramaTela" && options.includes("768P")) return "768P";
  return options[0] || "";
}
const selectedEpisode = computed(() => props.document.episodes.find(episode => episode.id === selectedEpisodeId.value));
const episodeShots = computed(() => selectedEpisode.value?.scenes.slice().sort((left, right) => left.number - right.number).flatMap(scene => scene.shots.slice().sort((left, right) => left.number - right.number)) ?? []);
const imageAssets = computed(() => props.document.assets.filter(asset => asset.type === "image"));
const targetShots = computed(() => segmentLimit.value === "all" ? episodeShots.value : episodeShots.value.slice(0, segmentLimit.value));
const gridSize = computed<9 | 25>(() => sheetMode.value === "9" ? 9 : 25);
const sheets = computed(() => props.document.storyboardSheets.filter(sheet => sheet.episodeId === selectedEpisodeId.value && (gridSize.value === 9 ? sheet.rows === 3 && sheet.columns === 3 : sheet.rows === 5 && sheet.columns === 5)).sort((left, right) => right.index - left.index));
const sheet = computed(() => sheets.value.find(item => item.id === selectedSheetId.value));
const sheetRows = computed(() => sheet.value?.rows ?? (gridSize.value === 9 ? 3 : 5));
const sheetColumns = computed(() => sheet.value?.columns ?? (gridSize.value === 9 ? 3 : 5));
const sheetCellCount = computed(() => sheetRows.value * sheetColumns.value);
const sheetModeLabel = computed(() => gridSize.value === 9 ? "9 宫格 1080P" : "25 宫格 4K");
const sheetGridLabel = computed(() => sheet.value ? `${sheet.value.rows}×${sheet.value.columns} ${sheetCellCount.value} 宫格` : `${sheetMode.value} 宫格`);
const sheetImageUrl = computed(() => sheet.value?.assetId ? assetUrls.value[sheet.value.assetId] : undefined);
const sheetAspectRatio = computed(() => sheet.value ? `${sheet.value.width} / ${sheet.value.height}` : "16 / 9");
const displayCells = computed<ProductionStoryboardCell[]>(() => sheet.value?.cells ?? Array.from({ length: sheetCellCount.value }, (_, index) => ({
  id: String(index), index, row: Math.floor(index / sheetColumns.value), column: index % sheetColumns.value, confirmed: false,
  crop: { x: 0, y: 0, width: 1, height: 1 }, createdAt: 0, updatedAt: 0,
})));
const mappedShots = computed(() => episodeShots.value.filter(shot => shot.firstFrameLocked && shot.firstFrameAssetId).length);
const missingFirstFrames = computed(() => targetShots.value.filter(shot => !shot.firstFrameLocked || !shot.firstFrameAssetId).length);
const activeJob = computed(() => {
  const jobs = props.document.episodeVideoJobs.filter(job => job.episodeId === selectedEpisodeId.value && job.mode === "firstFrame");
  return jobs.find(job => job.id === activeJobId.value) ?? jobs.slice().sort((left, right) => right.createdAt - left.createdAt)[0];
});
const jobOutputUrl = computed(() => activeJob.value?.outputAssetId ? assetUrls.value[activeJob.value.outputAssetId] : undefined);
const progressPercent = computed(() => {
  if (!activeJob.value?.totalSegments) return 0;
  if (activeJob.value.status === "completed") return 100;
  const completed = activeJob.value.segments.filter(segment => segment.status === "completed").length;
  return Math.round(completed / activeJob.value.totalSegments * 100);
});
const canStartEpisode = computed(() => !!selectedEpisodeId.value && !!videoModelKey.value && missingFirstFrames.value === 0 && !episodeBusy.value);

function modelKey(model: MediaModel) { return JSON.stringify([model.providerId, model.modelId]); }
function pickModel(models: MediaModel[], key: string) {
  try {
    const [providerId, modelId] = JSON.parse(key) as [string, string];
    const providerIds = new Set(models.map(model => model.providerId));
    const resolvedProviderId = resolveMediaProviderId(providerId, providerIds);
    return models.find(model => resolveMediaProviderId(model.providerId, providerIds) === resolvedProviderId && model.modelId === modelId);
  } catch { return undefined; }
}
function shotLabel(shotId?: string) {
  const shot = episodeShots.value.find(item => item.id === shotId);
  return shot ? `镜头 ${shot.number}` : "空白格";
}
function cellImageUrl(cell: ProductionStoryboardCell) { return cell.assetId ? assetUrls.value[cell.assetId] : undefined; }
function shotReferenceUrl(shot: ProductionShot) { return shot.firstFrameAssetId ? assetUrls.value[shot.firstFrameAssetId] : undefined; }
function shotPromptValue(shot: ProductionShot) { return shotPromptForMode(shot, "h3"); }
function updateShotPrompt(shot: ProductionShot, value: string) {
  shot.generationOptions ??= {
    storyboardEnabled: true, shotImageEnabled: false, blockingEnabled: false,
    useStoryboardReference: true, useShotImageReference: true, useBlockingReference: true, continueFromPreviousShot: false,
  };
  shot.generationOptions.videoPromptMode = "h3";
  setShotPromptForMode(shot, "h3", value);
  localDirty.value = true;
  emit("dirty");
}
function selectShotReference(shot: ProductionShot, assetId: string) {
  shot.firstFrameAssetId = assetId;
  shot.firstFrameSource = "manual";
  shot.firstFrameLocked = true;
  delete shot.firstFrameSourceHash;
  localDirty.value = true;
  emit("dirty");
}
async function persistLocalChanges() {
  if (!localDirty.value) return props.document;
  const saved = await http<ProductionDocument>({ method: "PUT", url: "/api/production/save", data: { directory: props.directory, expectedRevision: props.document.revision, document: props.document } });
  localDirty.value = false;
  emit("changed", saved);
  return saved;
}
function sheetStatusLabel(status: string) { return ({ draft: "待生成", generating: "生成中", completed: "可切割", failed: "生成失败" } as Record<string, string>)[status] ?? status; }
function jobStatusLabel(status: string) { return ({ queued: "排队中", running: "生成中", completed: "已完成", failed: "失败", cancelled: "已取消" } as Record<string, string>)[status] ?? status; }
function segmentStatusLabel(status: string) { return ({ queued: "待生成", running: "生成中", completed: "已完成", failed: "失败" } as Record<string, string>)[status] ?? status; }
function jobTagType(status: string): "success" | "danger" | "warning" | "info" { return status === "completed" ? "success" : status === "failed" ? "danger" : status === "running" ? "warning" : "info"; }
function imageSize() {
  return gridSize.value === 9 ? "1920x1080" : "3840x2160";
}
watch(imageModelOptions, (models) => {
  if (imageModelKey.value) return;
  const preferred = models.find(model => model.modelId === "8f2b4d61-7c3a-4e9b-9a10-5f6d21b8c4e2") ?? models.find(model => /h3\s*image/i.test(model.label)) ?? models[0];
  if (preferred) imageModelKey.value = modelKey(preferred);
}, { immediate: true });
watch(h3VideoModels, (models) => {
  if (videoModelKey.value) return;
  const preferred = models.find(model => model.modelId === "f3f7c7d7-6f6f-4a6d-9b1a-2c4d5e6f7081") ?? models.find(model => /h3/i.test(model.label)) ?? models[0];
  if (preferred) videoModelKey.value = modelKey(preferred);
}, { immediate: true });
watch(selectedVideoModel, model => {
  if (!videoResolutionOptions.value.includes(videoResolution.value)) videoResolution.value = preferredVideoResolution(model);
  videoOther.value = modelParameterValues(model?.rules);
}, { immediate: true });
watch(() => [props.initialEpisodeId, props.document.episodes.map(episode => episode.id).join("|")], () => {
  const preferred = props.initialEpisodeId && props.document.episodes.some(episode => episode.id === props.initialEpisodeId) ? props.initialEpisodeId : "";
  if (preferred) selectedEpisodeId.value = preferred;
  else if (!props.document.episodes.some(episode => episode.id === selectedEpisodeId.value)) selectedEpisodeId.value = props.document.episodes[0]?.id ?? "";
}, { immediate: true });
watch(selectedEpisodeId, () => { activeJobId.value = ""; });
watch(sheet, (value) => { if (value) sheetMode.value = value.rows === 3 ? "9" : "25"; }, { immediate: true });
watch(sheets, (items) => {
  if (!items.some(item => item.id === selectedSheetId.value)) selectedSheetId.value = items[0]?.id ?? "";
}, { immediate: true, deep: true });

async function createSheet() {
  if (!selectedEpisodeId.value) return undefined;
  if (sheet.value) return { document: props.document, sheet: sheet.value };
  const document = await http<ProductionDocument>({ method: "POST", url: "/api/production/storyboard/sheet/create", data: { directory: props.directory, expectedRevision: props.document.revision, episodeId: selectedEpisodeId.value, gridSize: gridSize.value } });
  emit("changed", document);
  const created = document.storyboardSheets.filter(item => item.episodeId === selectedEpisodeId.value && (gridSize.value === 9 ? item.rows === 3 && item.columns === 3 : item.rows === 5 && item.columns === 5)).sort((left, right) => right.index - left.index)[0];
  if (created) selectedSheetId.value = created.id;
  return { document, sheet: created };
}
async function generateSheet() {
  const model = pickModel(imageModelOptions.value, imageModelKey.value);
  if (!model) return ElMessage.warning("请选择图像生成模型或本地工作流");
  sheetBusy.value = true;
  try {
    const current = await createSheet();
    if (!current?.sheet) return ElMessage.warning("当前分集没有可生成的镜头");
    const other = modelParameterValues(model.rules);
    await http({ method: "POST", url: "/api/production/generation/start", data: {
      directory: props.directory, expectedRevision: current.document.revision, targetType: "storyboardSheet", targetId: current.sheet.id,
      mediaType: "image", providerId: model.providerId, modelId: model.modelId, size: imageSize(),
      ...(Object.keys(other).length ? { other } : {}),
    } });
    emit("refresh");
    ElMessage.success(`${sheetModeLabel.value}任务已提交`);
  } catch (cause) { ElMessage.error(cause instanceof Error ? cause.message : "分镜总图生成失败"); }
  finally { sheetBusy.value = false; }
}
async function sliceSheet() {
  if (!sheet.value?.assetId) return ElMessage.warning("请先生成当前模式的分镜总图");

  sheetBusy.value = true;
  try {
    const document = await http<ProductionDocument>({ method: "POST", url: "/api/production/storyboard/sheet/slice", data: { directory: props.directory, expectedRevision: props.document.revision, sheetId: sheet.value.id } });
    emit("changed", document);
    ElMessage.success("分镜图已切割，镜头首帧已锁定");
  } catch (cause) { ElMessage.error(cause instanceof Error ? cause.message : "分镜切割失败"); }
  finally { sheetBusy.value = false; }
}
async function startEpisode() {
  const model = pickModel(h3VideoModels.value, videoModelKey.value);
  if (!model) return ElMessage.warning("请选择 H3 视频模型");
  if (missingFirstFrames.value) return ElMessage.warning("请先为所有镜头绑定首帧");
  episodeBusy.value = true;
  try {
    const currentDocument = await persistLocalChanges();
    const result = await http<StartResult>({ method: "POST", url: "/api/production/episode/start", data: {
      directory: props.directory, expectedRevision: currentDocument.revision, episodeId: selectedEpisodeId.value, sheetId: sheet.value?.id,
      mode: "firstFrame", providerId: model.providerId, modelId: model.modelId,
      ...(videoResolution.value ? { resolution: videoResolution.value } : {}),
      ...(segmentLimit.value === "all" ? {} : { segmentLimit: segmentLimit.value }),
      ...(Object.keys(videoOther.value).length ? { other: videoOther.value } : {}),
    } });
    activeJobId.value = result.job.id;
    emit("changed", result.document);
    ElMessage.success("整集生成任务已启动");
  } catch (cause) { ElMessage.error(cause instanceof Error ? cause.message : "整集生成启动失败"); }
  finally { episodeBusy.value = false; }
}

let pollTimer: ReturnType<typeof setInterval> | undefined;
watch(activeJob, (job) => {
  if (pollTimer) { clearInterval(pollTimer); pollTimer = undefined; }
  if (!job || !["queued", "running"].includes(job.status)) return;
  pollTimer = setInterval(async () => {
    try {
      const result = await http<StartResult>({ method: "POST", url: "/api/production/episode/status", data: { directory: props.directory, jobId: job.id } });
      activeJobId.value = result.job.id;
      emit("changed", result.document);
    } catch { /* ACT: 轮询失败不覆盖页面状态，下一轮继续。 */ }
  }, 4000);
}, { immediate: true });
onScopeDispose(() => { if (pollTimer) clearInterval(pollTimer); });
</script>

<style scoped lang="scss">
.episodeVideoLab { display: grid; gap: 14px; padding-bottom: 24px; }
.labHeader, .controlCard, .sheetSection, .shotConfigSection, .generationSection { border: 1px solid var(--el-border-color-light); border-radius: 15px; background: var(--el-bg-color-overlay); }
.labHeader { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 17px 19px; }
.labHeader p, .labHeader h2 { margin: 0; }.labHeader .eyebrow { color: var(--el-color-primary); font-size: 11px; font-weight: 700; letter-spacing: .14em; }.labHeader h2 { margin-top: 6px; font-size: 24px; }.labHeader div > p:last-child { margin-top: 6px; color: var(--el-text-color-secondary); font-size: 13px; line-height: 1.6; }.headerActions { display: flex; gap: 6px; }
.controlCard { padding: 14px; }.controlGrid { display: grid; grid-template-columns: minmax(190px, .8fr) minmax(160px, .65fr) auto minmax(260px, 1fr) auto; gap: 10px; align-items: end; } .referenceMode { display: grid !important; gap: 4px; }.referenceMode :deep(.el-radio-button__inner) { width: 128px; border-left: 1px solid var(--el-border-color); border-radius: 6px; }.controlGrid :deep(.el-form-item) { margin: 0; }.sheetActions { display: flex; gap: 7px; }.sheetMeta { display: flex; align-items: center; gap: 9px; margin-top: 10px; color: var(--el-text-color-secondary); font-size: 10px; }
.sheetSection, .shotConfigSection, .generationSection { padding: 15px; }.sectionTitle { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; margin-bottom: 12px; }.sectionTitle h3, .sectionTitle p { margin: 0; }.sectionTitle h3 { font-size: 17px; }.sectionTitle p, .sectionTitle > span { margin-top: 5px; color: var(--el-text-color-secondary); font-size: 12px; }
.shotConfigList { display: grid; gap: 9px; max-height: 620px; overflow: auto; }.shotConfigCard { display: grid; grid-template-columns: 180px minmax(0, 1fr); gap: 12px; padding: 11px; border: 1px solid var(--el-border-color-lighter); border-radius: 10px; background: var(--el-fill-color-lighter); }.shotConfigVisual { display: grid; min-height: 132px; place-items: center; overflow: hidden; border-radius: 8px; color: var(--el-text-color-placeholder); background: var(--el-fill-color); }.shotConfigVisual img { width: 100%; height: 100%; max-height: 220px; object-fit: contain; }.shotConfigFields { display: grid; min-width: 0; gap: 8px; }.shotConfigTop { display: flex; align-items: center; justify-content: space-between; gap: 8px; }.shotConfigTop strong { font-size: 14px; }
.sheetWorkspace { display: grid; grid-template-columns: minmax(340px, .9fr) minmax(0, 1.1fr); gap: 14px; align-items: start; }.sheetPreview { position: relative; width: 100%; align-self: start; overflow: hidden; border-radius: 12px; background: repeating-conic-gradient(#18191e 0 25%, #111217 0 50%) 50% / 22px 22px; }.sheetPreview img { width: 100%; height: 100%; object-fit: contain; }.emptyVisual { display: grid; width: 100%; height: 100%; place-items: center; align-content: center; gap: 8px; color: var(--el-text-color-placeholder); font-size: 11px; }.gridOverlay { position: absolute; inset: 0; display: grid; grid-template-columns: repeat(5, 1fr); grid-template-rows: repeat(5, 1fr); pointer-events: none; }.gridOverlay span { border-right: 1px solid color-mix(in srgb, var(--el-color-primary) 38%, transparent); border-bottom: 1px solid color-mix(in srgb, var(--el-color-primary) 38%, transparent); padding: 3px; color: color-mix(in srgb, var(--el-color-primary) 70%, white); font-size: 9px; text-shadow: 0 1px 2px #000; }
.cellGrid { display: grid; grid-template-columns: repeat(var(--grid-columns, 5), minmax(0, 1fr)); gap: 6px; }.cellCard { overflow: hidden; border: 1px solid var(--el-border-color-lighter); border-radius: 8px; background: var(--el-fill-color-lighter); }.cellVisual { display: grid; aspect-ratio: var(--cell-aspect, 16 / 9); place-items: center; overflow: hidden; color: var(--el-text-color-placeholder); font-size: 10px; background: var(--el-fill-color); }.cellVisual img { width: 100%; height: 100%; object-fit: contain; background: var(--el-bg-color); }.cellInfo { display: grid; gap: 1px; padding: 5px; }.cellInfo strong, .cellInfo small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }.cellInfo strong { font-size: 11px; }.cellInfo small { color: var(--el-text-color-secondary); font-size: 10px; }
.generationGrid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 10px; align-items: end; margin-bottom: 10px; }.generationGrid :deep(.el-form-item) { margin: 0; }.generateAction { display: flex; align-items: end; gap: 6px; }.jobPanel { display: grid; gap: 9px; margin-top: 14px; padding: 13px; border-radius: 10px; background: var(--el-fill-color-lighter); }.progressHeader { display: flex; justify-content: space-between; gap: 10px; }.progressHeader span { color: var(--el-text-color-secondary); font-size: 11px; }.segmentList { display: grid; gap: 5px; max-height: 260px; overflow: auto; }.segmentRow { display: grid; grid-template-columns: 28px minmax(0, 1fr) auto minmax(120px, .7fr); align-items: center; gap: 7px; padding: 7px; border-radius: 7px; background: var(--el-bg-color-overlay); font-size: 10px; }.segmentRow > span { display: grid; width: 24px; height: 24px; place-items: center; border-radius: 50%; color: var(--el-text-color-secondary); background: var(--el-fill-color); }.segmentRow.completed > span { color: var(--el-color-success); background: var(--el-color-success-light-9); }.segmentRow.running > span { color: var(--el-color-warning); background: var(--el-color-warning-light-9); }.segmentRow.failed > span { color: var(--el-color-danger); background: var(--el-color-danger-light-9); }.segmentRow small { overflow: hidden; color: var(--el-text-color-secondary); text-overflow: ellipsis; white-space: nowrap; }.jobError { margin: 0; color: var(--el-color-danger); font-size: 11px; }.episodePlayer { width: 100%; max-height: 520px; margin-top: 4px; border-radius: 10px; background: #000; }
@media (max-width: 1200px) { .controlGrid, .generationGrid { grid-template-columns: 1fr 1fr; }.sheetWorkspace { grid-template-columns: 1fr; } }
@media (max-width: 760px) { .labHeader, .sectionTitle { align-items: flex-start; flex-direction: column; }.controlGrid, .generationGrid { grid-template-columns: 1fr; }.cellGrid { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
@media (max-width: 760px) { .shotConfigCard { grid-template-columns: 1fr; }.shotConfigVisual { min-height: 180px; } }
</style>
