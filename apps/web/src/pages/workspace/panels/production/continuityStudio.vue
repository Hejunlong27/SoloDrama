<template>
  <div class="continuityStudio">
    <header class="studioHero">
      <div><p class="eyebrow">LONG-FORM CONTINUITY DIRECTOR</p><h2>长视频接缝</h2><p>把每个分段的参考图和视频提示词绑定成连续生成链，用上一段尾部帧锁定下一段空间与运动，一键生成 1 分钟以上的整集视频。</p></div>
      <div class="heroTags"><el-tag effect="plain">连续生成</el-tag><el-tag type="success" effect="plain">H3 / Tela / ComfyUI</el-tag></div>
    </header>

    <section class="directorControls">
      <el-form-item label="分集"><el-select v-model="selectedEpisodeId" filterable><el-option v-for="episode in document.episodes" :key="episode.id" :label="`第${episode.number}集 · ${episode.title || '未命名'}`" :value="episode.id" /></el-select></el-form-item>
      <el-form-item label="H3 视频工作流"><el-select v-model="videoModelKey" filterable><el-option v-for="model in h3VideoModels" :key="modelKey(model)" :label="model.label" :value="modelKey(model)" /></el-select></el-form-item>
      <el-form-item label="分辨率"><el-select v-model="videoResolution" :disabled="!videoResolutionOptions.length || generating" aria-label="视频分辨率"><el-option v-for="item in videoResolutionOptions" :key="item" :label="item" :value="item" /></el-select></el-form-item>
      <el-form-item label="接缝预设"><el-select v-model="presetKey"><el-option v-for="preset in continuityPresets" :key="preset.value" :label="preset.label" :value="preset.value" /></el-select></el-form-item>
      <el-form-item label="生成范围"><el-select v-model="segmentLimit"><el-option label="整集全部镜头" value="all" /><el-option label="前 2 段" :value="2" /><el-option label="前 5 段" :value="5" /><el-option label="前 10 段" :value="10" /></el-select></el-form-item>
      <el-button type="primary" size="large" :loading="generating" :disabled="!canGenerate" @click="generateEpisode">{{ segmentLimit === 'all' ? '一键生成连续剧集' : `生成前 ${segmentLimit} 段` }}</el-button>
    </section>

    <section class="directorSummary">
      <div><span>连续分段</span><strong>{{ targetShots.length }}</strong></div>
      <div><span>预计时长</span><strong>{{ totalDuration.toFixed(1) }} 秒</strong></div>
      <div><span>接缝上下文</span><strong>{{ selectedPreset.frames }} 帧</strong></div>
      <div><span>接缝策略</span><strong>{{ selectedPreset.shortLabel }}</strong></div>
      <p>{{ selectedPreset.description }}</p>
    </section>

    <section class="segmentSection">
      <div class="sectionHeader"><div><h3>连续分段脚本</h3><p>每张参考图是对应分段的锁定起点；下一段会同时读取上一段尾部帧上下文。</p></div><span>{{ missingReferences ? `${missingReferences} 段缺少参考图` : '全部参考图已绑定' }}</span></div>
      <div class="segmentChain">
        <article v-for="(shot, index) in targetShots" :key="shot.id" class="segmentCard">
          <div class="segmentIndex"><span>{{ String(index + 1).padStart(2, "0") }}</span><i v-if="index < targetShots.length - 1">↓</i></div>
          <div class="segmentContent">
            <header><div><strong>{{ shot.title || `镜头 ${index + 1}` }}</strong><small>{{ shot.duration }} 秒 · 第 {{ index + 1 }} 段</small></div><el-tag v-if="shotReferenceUrl(shot)" size="small" type="success">参考图已绑定</el-tag><el-tag v-else size="small" type="warning">缺少参考图</el-tag></header>
            <div class="segmentBody">
              <div class="referenceArea"><img v-if="shotReferenceUrl(shot)" :src="shotReferenceUrl(shot)" :alt="shot.title" /><icon-photo v-else :size="28" /><el-select :modelValue="shot.firstFrameAssetId" filterable placeholder="选择本段参考图" @change="selectReference(shot, String($event))"><el-option v-for="asset in imageAssets" :key="asset.id" :label="asset.name || asset.path" :value="asset.id" /></el-select></div>
              <div class="promptArea"><div class="promptHeader"><strong>视频提示词</strong><el-button text size="small" :icon="IconCopy" @click="copyPrompt(shot)">复制</el-button></div><el-input :modelValue="shotPrompt(shot)" type="textarea" :rows="7" maxlength="100000" placeholder="填写该连续分段的动作、表演、运镜和接缝要求" @input="updatePrompt(shot, String($event))" /></div>
            </div>
          </div>
        </article>
        <el-empty v-if="!targetShots.length" description="当前分集没有可接缝的镜头" />
      </div>
    </section>

    <section v-if="activeJob" class="jobSection">
      <div class="sectionHeader"><div><h3>连续生成进度</h3><p>{{ activeJob.contextFrames }} 帧上下文 · {{ jobStatusLabel(activeJob.status) }}</p></div><span>{{ progressPercent }}%</span></div>
      <el-progress :percentage="progressPercent" :status="activeJob.status === 'failed' ? 'exception' : activeJob.status === 'completed' ? 'success' : undefined" />
      <div class="jobSegments"><div v-for="segment in activeJob.segments" :key="segment.shotId" class="jobSegment" :class="segment.status"><span>{{ segment.index + 1 }}</span><strong>{{ shotLabel(segment.shotId) }}</strong><el-tag size="small" :type="jobTagType(segment.status)">{{ segmentStatusLabel(segment.status) }}</el-tag><small>{{ segment.error || (segment.assetId ? '视频片段已完成' : '') }}</small></div></div>
      <p v-if="activeJob.error" class="jobError">{{ activeJob.error }}</p>
      <video v-if="jobOutputUrl" :src="jobOutputUrl" controls class="episodeOutput" />
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onScopeDispose, ref, watch } from "vue";
import type { ProductionDocument, ProductionEpisodeVideoJob, ProductionShot } from "@solodrama/production";
import { IconCopy, IconPhoto } from "@tabler/icons-vue";
import { ElMessage } from "element-plus";
import http from "@/lib/http";
import { useProductionAssetUrls } from "./useProductionAssetUrls";

type MediaModel = { providerId: string; providerLabel?: string; modelId: string; label: string; type: "image" | "video" | "audio"; durationResolutionMap?: { duration: number[]; resolution: string[] }[] };
type StartResult = { document: ProductionDocument; job: ProductionEpisodeVideoJob };
const props = defineProps<{ directory: string; document: ProductionDocument; videoModels: MediaModel[]; initialEpisodeId?: string }>();
const emit = defineEmits<{ changed: [document: ProductionDocument]; dirty: [] }>();
const continuityPresets = [
  { value: "fast", label: "快速衔接 · 5 帧", shortLabel: "快速", frames: 5 as const, description: "上下文更短、生成负担更低，适合动作幅度小、切点较硬的连续片段。" },
  { value: "standard", label: "标准接缝 · 22 帧（推荐）", shortLabel: "标准", frames: 22 as const, description: "默认 H3 运动上下文，兼顾空间连续性、动作衔接和生成稳定性。" },
  { value: "long", label: "长运动衔接 · 39 帧", shortLabel: "长运动", frames: 39 as const, description: "保留更长运动轨迹，适合运镜、走位和连续表演较多的分段。" },
  { value: "max", label: "最大上下文 · 56 帧", shortLabel: "最大", frames: 56 as const, description: "上下文最长，空间锁定更强，但会占用更多显存和生成时间。" },
] as const;
const selectedEpisodeId = ref(props.initialEpisodeId || props.document.episodes[0]?.id || "");
const videoModelKey = ref("");
const videoResolution = ref("");
const presetKey = ref<(typeof continuityPresets)[number]["value"]>("standard");
const segmentLimit = ref<"all" | number>("all");
const generating = ref(false);
const localDirty = ref(false);
const activeJobId = ref("");
const { assetUrls } = useProductionAssetUrls(() => props.directory, () => props.document.assets, ["image", "video"]);
const h3VideoModels = computed(() => props.videoModels.filter(model => (model.providerId === "solodramaComfyHub" || model.providerId === "solodramaTela") && /h3|minimax/i.test(model.label)));

const selectedVideoModel = computed(() => pickModel(h3VideoModels.value, videoModelKey.value));
const videoResolutionOptions = computed(() => [...new Set((selectedVideoModel.value?.durationResolutionMap ?? []).flatMap(item => item.resolution))]);
function preferredVideoResolution(model?: MediaModel) {
  const options = [...new Set((model?.durationResolutionMap ?? []).flatMap(item => item.resolution))];
  if (model?.providerId === "solodramaTela" && options.includes("768P")) return "768P";
  return options[0] || "";
}
const selectedEpisode = computed(() => props.document.episodes.find(episode => episode.id === selectedEpisodeId.value));
const episodeShots = computed(() => selectedEpisode.value?.scenes.slice().sort((left, right) => left.number - right.number).flatMap(scene => scene.shots.slice().sort((left, right) => left.number - right.number)) ?? []);
const targetShots = computed(() => segmentLimit.value === "all" ? episodeShots.value : episodeShots.value.slice(0, segmentLimit.value));
const selectedPreset = computed(() => continuityPresets.find(preset => preset.value === presetKey.value) ?? continuityPresets[1]);
const imageAssets = computed(() => props.document.assets.filter(asset => asset.type === "image"));
const totalDuration = computed(() => targetShots.value.reduce((sum, shot) => sum + shot.duration, 0));
const missingReferences = computed(() => targetShots.value.filter(shot => !shot.firstFrameAssetId || shot.firstFrameLocked !== true).length);
const canGenerate = computed(() => !!selectedEpisodeId.value && !!videoModelKey.value && !missingReferences.value && !generating.value);
const activeJob = computed(() => {
  const jobs = props.document.episodeVideoJobs.filter(job => job.episodeId === selectedEpisodeId.value && job.mode === "continuity");
  return jobs.find(job => job.id === activeJobId.value) ?? jobs.slice().sort((left, right) => right.createdAt - left.createdAt)[0];
});
const progressPercent = computed(() => {
  if (!activeJob.value?.totalSegments) return 0;
  if (activeJob.value.status === "completed") return 100;
  return Math.round(activeJob.value.segments.filter(segment => segment.status === "completed").length / activeJob.value.totalSegments * 100);
});
const jobOutputUrl = computed(() => activeJob.value?.outputAssetId ? assetUrls.value[activeJob.value.outputAssetId] : undefined);
function modelKey(model: MediaModel) { return JSON.stringify([model.providerId, model.modelId]); }
function pickModel(models: MediaModel[], key: string) { try { const [providerId, modelId] = JSON.parse(key) as [string, string]; return models.find(model => model.providerId === providerId && model.modelId === modelId); } catch { return undefined; } }
function shotPrompt(shot: ProductionShot) { return shot.h3VideoPrompt || shot.videoPrompt || ""; }
function shotReferenceUrl(shot: ProductionShot) { return shot.firstFrameAssetId ? assetUrls.value[shot.firstFrameAssetId] : undefined; }
function shotLabel(shotId: string) { const index = episodeShots.value.findIndex(shot => shot.id === shotId); return index >= 0 ? `第 ${index + 1} 段` : "分段"; }
function updatePrompt(shot: ProductionShot, value: string) { shot.videoPrompt = value; shot.h3VideoPrompt = value; localDirty.value = true; emit("dirty"); }
function selectReference(shot: ProductionShot, assetId: string) { shot.firstFrameAssetId = assetId; shot.firstFrameSource = "manual"; shot.firstFrameLocked = true; delete shot.firstFrameSourceHash; localDirty.value = true; emit("dirty"); }
async function persistChanges() { if (!localDirty.value) return props.document; const saved = await http<ProductionDocument>({ method: "PUT", url: "/api/production/save", data: { directory: props.directory, expectedRevision: props.document.revision, document: props.document } }); localDirty.value = false; emit("changed", saved); return saved; }
async function generateEpisode() {
  const model = pickModel(h3VideoModels.value, videoModelKey.value);
  if (!model) return ElMessage.warning("请选择 H3 视频工作流");
  if (missingReferences.value) return ElMessage.warning("请先为所有分段绑定参考图");
  generating.value = true;
  try {
    const current = await persistChanges();
    const result = await http<StartResult>({ method: "POST", url: "/api/production/episode/start", data: {
      directory: props.directory, expectedRevision: current.revision, episodeId: selectedEpisodeId.value,
      mode: "continuity", providerId: model.providerId, modelId: model.modelId,
      ...(videoResolution.value ? { resolution: videoResolution.value } : {}),
      contextFrames: selectedPreset.value.frames, ...(segmentLimit.value === "all" ? {} : { segmentLimit: segmentLimit.value }),
    } });
    activeJobId.value = result.job.id; emit("changed", result.document); ElMessage.success("长视频接缝任务已启动");
  } catch (cause) { ElMessage.error(cause instanceof Error ? cause.message : "长视频接缝启动失败"); }
  finally { generating.value = false; }
}
async function copyPrompt(shot: ProductionShot) { try { await navigator.clipboard.writeText(shotPrompt(shot)); ElMessage.success("视频提示词已复制"); } catch { ElMessage.error("复制失败"); } }
function jobStatusLabel(status: string) { return ({ queued: "排队中", running: "连续生成中", completed: "已完成", failed: "失败", cancelled: "已取消" } as Record<string, string>)[status] ?? status; }
function segmentStatusLabel(status: string) { return ({ queued: "待生成", running: "生成中", completed: "已完成", failed: "失败" } as Record<string, string>)[status] ?? status; }
function jobTagType(status: string): "success" | "danger" | "warning" | "info" { return status === "completed" ? "success" : status === "failed" ? "danger" : status === "running" ? "warning" : "info"; }
watch(h3VideoModels, models => { if (!videoModelKey.value) { const preferred = models.find(model => model.modelId === "f3f7c7d7-6f6f-4a6d-9b1a-2c4d5e6f7081") ?? models[0]; if (preferred) videoModelKey.value = modelKey(preferred); } }, { immediate: true });
watch(selectedVideoModel, model => {
  if (!videoResolutionOptions.value.includes(videoResolution.value)) videoResolution.value = preferredVideoResolution(model);
}, { immediate: true });
watch(() => [props.initialEpisodeId, props.document.episodes.map(episode => episode.id).join("|")], () => { const preferred = props.initialEpisodeId && props.document.episodes.some(episode => episode.id === props.initialEpisodeId) ? props.initialEpisodeId : ""; if (preferred) selectedEpisodeId.value = preferred; else if (!props.document.episodes.some(episode => episode.id === selectedEpisodeId.value)) selectedEpisodeId.value = props.document.episodes[0]?.id ?? ""; }, { immediate: true });
watch(selectedEpisodeId, () => { activeJobId.value = ""; });
let pollTimer: ReturnType<typeof setInterval> | undefined;
watch(activeJob, job => {
  if (pollTimer) { clearInterval(pollTimer); pollTimer = undefined; }
  if (!job || !["queued", "running"].includes(job.status)) return;
  pollTimer = setInterval(async () => { try { const result = await http<StartResult>({ method: "POST", url: "/api/production/episode/status", data: { directory: props.directory, jobId: job.id } }); activeJobId.value = result.job.id; emit("changed", result.document); } catch { /* ACT: 下一轮继续轮询。 */ } }, 4000);
}, { immediate: true });
onScopeDispose(() => { if (pollTimer) clearInterval(pollTimer); });
</script>

<style scoped lang="scss">
.continuityStudio { display: grid; gap: 14px; padding-bottom: 24px; }.studioHero, .directorControls, .directorSummary, .segmentSection, .jobSection { border: 1px solid var(--el-border-color-light); border-radius: 15px; background: var(--el-bg-color-overlay); }.studioHero { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 17px 19px; }.studioHero p, .studioHero h2 { margin: 0; }.studioHero .eyebrow { color: var(--el-color-primary); font-size: 11px; font-weight: 700; letter-spacing: .14em; }.studioHero h2 { margin-top: 6px; font-size: 24px; }.studioHero div > p:last-child { max-width: 900px; margin-top: 6px; color: var(--el-text-color-secondary); font-size: 13px; line-height: 1.7; }.heroTags { display: flex; gap: 6px; }
.directorControls { display: grid; grid-template-columns: repeat(5, minmax(140px, 1fr)) auto; align-items: end; gap: 10px; padding: 14px; }.directorControls :deep(.el-form-item) { margin: 0; }.directorSummary { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 1px; overflow: hidden; background: var(--el-border-color-lighter); }.directorSummary > div { display: grid; gap: 3px; padding: 12px 14px; background: var(--el-bg-color-overlay); }.directorSummary span { color: var(--el-text-color-secondary); font-size: 10px; }.directorSummary strong { font-size: 20px; }.directorSummary > p { grid-column: 1 / -1; margin: 0; padding: 10px 14px; color: var(--el-text-color-secondary); background: var(--el-bg-color-overlay); font-size: 10px; }
.segmentSection, .jobSection { padding: 15px; }.sectionHeader { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; margin-bottom: 12px; }.sectionHeader h3, .sectionHeader p { margin: 0; }.sectionHeader h3 { font-size: 17px; }.sectionHeader p, .sectionHeader > span { margin-top: 5px; color: var(--el-text-color-secondary); font-size: 12px; }
.segmentChain { display: grid; gap: 8px; }.segmentCard { display: grid; grid-template-columns: 46px minmax(0, 1fr); gap: 10px; }.segmentIndex { display: flex; align-items: center; flex-direction: column; gap: 5px; }.segmentIndex span { display: grid; width: 34px; height: 34px; place-items: center; border-radius: 50%; color: var(--el-color-primary); background: var(--el-color-primary-light-9); font-size: 11px; font-weight: 700; }.segmentIndex i { color: var(--el-color-primary); font-style: normal; }.segmentContent { min-width: 0; padding: 12px; border: 1px solid var(--el-border-color-lighter); border-radius: 11px; background: var(--el-fill-color-lighter); }.segmentContent > header { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 10px; }.segmentContent header div { display: grid; gap: 2px; }.segmentContent header strong { font-size: 15px; }.segmentContent header small { color: var(--el-text-color-secondary); font-size: 11px; }.segmentBody { display: grid; grid-template-columns: 210px minmax(0, 1fr); gap: 12px; }.referenceArea { display: grid; min-height: 190px; align-content: start; gap: 7px; }.referenceArea > img { width: 210px; height: 150px; object-fit: contain; border-radius: 9px; background: var(--el-fill-color); }.referenceArea > svg { justify-self: center; margin: 42px 0 16px; color: var(--el-text-color-placeholder); }.promptArea { display: grid; gap: 6px; }.promptHeader { display: flex; align-items: center; justify-content: space-between; }.promptHeader strong { font-size: 11px; }
.jobSection { display: grid; gap: 9px; }.jobSegments { display: grid; gap: 5px; max-height: 280px; overflow: auto; }.jobSegment { display: grid; grid-template-columns: 28px minmax(0, 1fr) auto minmax(140px, .7fr); align-items: center; gap: 7px; padding: 7px; border-radius: 7px; background: var(--el-fill-color-lighter); font-size: 10px; }.jobSegment > span { display: grid; width: 24px; height: 24px; place-items: center; border-radius: 50%; background: var(--el-bg-color); }.jobSegment.completed > span { color: var(--el-color-success); }.jobSegment.failed > span { color: var(--el-color-danger); }.jobSegment small { overflow: hidden; color: var(--el-text-color-secondary); text-overflow: ellipsis; white-space: nowrap; }.jobError { margin: 0; color: var(--el-color-danger); font-size: 11px; }.episodeOutput { width: 100%; max-height: 560px; border-radius: 10px; background: #000; }
@media (max-width: 1200px) { .directorControls { grid-template-columns: repeat(2, minmax(0, 1fr)); }.directorSummary { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 760px) { .studioHero, .sectionHeader { align-items: flex-start; flex-direction: column; }.directorControls, .directorSummary, .segmentBody { grid-template-columns: 1fr; }.referenceArea > img { width: 100%; } }
</style>
