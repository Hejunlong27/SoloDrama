<template>
  <div class="continuityStudio">
    <header class="studioHero">
      <div>
        <p class="eyebrow">UNIFIED LONG VIDEO PIPELINE</p>
        <h2>整集长视频</h2>
        <p>一套 H3/Tela 流程完成 60–90 秒短剧：公共母参考、每段独有参考、硬切/连续衔接、整集拼接和断点恢复；HappyWan 45 秒多镜合生在分镜视频任务组直出，不混入本接缝器。</p>
      </div>
      <div class="heroTags">
        <el-tag effect="plain">Tela 统一执行</el-tag>
        <el-tag type="success" effect="plain">{{ quality === "turbo4" ? "4 步加速" : "8 步质量" }}</el-tag>
      </div>
    </header>

    <section class="directorControls">
      <el-form-item label="分集">
        <el-select v-model="selectedEpisodeId" filterable>
          <el-option v-for="episode in document.episodes" :key="episode.id" :label="`第${episode.number}集 · ${episode.title || '未命名'}`" :value="episode.id" />
        </el-select>
      </el-form-item>
      <el-form-item label="Tela 工作流">
        <el-select v-model="videoModelKey" filterable :disabled="generating || jobRunning || !telaModels.length">
          <el-option v-for="model in telaModels" :key="modelKey(model)" :label="model.label" :value="modelKey(model)" />
        </el-select>
      </el-form-item>
      <el-form-item label="生成档位">
        <el-radio-group v-model="quality" :disabled="generating || jobRunning">
          <el-radio-button value="quality8">8 步质量</el-radio-button>
          <el-radio-button value="turbo4" :disabled="turbo4Disabled">4 步加速</el-radio-button>
        </el-radio-group>
      </el-form-item>
      <el-form-item label="分辨率">
        <el-select v-model="videoResolution" :disabled="generating || jobRunning || !videoResolutionOptions.length" aria-label="视频分辨率">
          <el-option v-for="item in videoResolutionOptions" :key="item" :label="item" :value="item" />
        </el-select>
      </el-form-item>
      <el-form-item label="接缝上下文">
        <el-select v-model="presetKey" :disabled="generating || jobRunning">
          <el-option v-for="preset in continuityPresets" :key="preset.value" :label="preset.label" :value="preset.value" />
        </el-select>
      </el-form-item>
      <el-form-item label="生成范围">
        <el-select v-model="segmentLimit" :disabled="generating || jobRunning">
          <el-option label="整集全部镜头" value="all" />
          <el-option label="前 2 段" :value="2" />
          <el-option label="前 5 段" :value="5" />
          <el-option label="前 10 段" :value="10" />
        </el-select>
      </el-form-item>
      <el-button type="primary" size="large" :loading="generating || jobRunning" :disabled="!canGenerate" @click="generateEpisode">
        {{ segmentLimit === "all" ? "生成整集" : `生成前 ${segmentLimit} 段` }}
      </el-button>
    </section>

    <p v-if="qualityHint" class="qualityHint">{{ qualityHint }}</p>

    <section class="directorSummary">
      <div><span>连续分段</span><strong>{{ targetShots.length }}</strong></div>
      <div><span>预计时长</span><strong>{{ totalDuration.toFixed(1) }} 秒</strong></div>
      <div><span>公共母参考</span><strong>{{ masterReferences.length }} 张</strong></div>
      <div><span>连续组</span><strong>{{ plannedGroupCount }}</strong></div>
      <p>{{ selectedPreset.description }} 系统会自动将连续段用尾部锚点衔接，将长镜头转为 Tela 窗口。</p>
      <div v-if="masterReferences.length" class="masterReferenceRow">
        <span>公共母参考</span>
        <el-tag v-for="reference in masterReferences" :key="reference.key" size="small" effect="plain">{{ reference.role }} · {{ reference.name }}</el-tag>
      </div>
    </section>

    <section class="segmentSection">
      <div class="sectionHeader">
        <div>
          <h3>分段计划</h3>
          <p>默认相邻镜头硬切；标记“连续衔接”的镜头会使用上一段尾部和上下文帧衔接。每段可绑定首帧和本段独有参考图。</p>
        </div>
        <span>{{ targetShots.length }} 段 · {{ masterReferences.length }} 张公共母参考</span>
      </div>
      <div class="segmentChain">
        <article v-for="(shot, index) in targetShots" :key="shot.id" class="segmentCard">
          <div class="segmentIndex"><span>{{ String(index + 1).padStart(2, "0") }}</span><i v-if="index < targetShots.length - 1">↓</i></div>
          <div class="segmentContent">
            <header>
              <div>
                <strong>{{ shot.title || `镜头 ${index + 1}` }}</strong>
                <small>{{ shot.duration }} 秒 · 第 {{ index + 1 }} 段</small>
              </div>
              <div class="segmentActions">
                <el-select v-if="index > 0" :modelValue="transitionValue(shot)" class="transitionSelect" :disabled="generating || jobRunning" aria-label="镜头衔接方式" @change="updateTransition(shot, $event)">
                  <el-option label="硬切" value="cut" />
                  <el-option label="连续衔接" value="continue" />
                </el-select>
                <el-tag size="small" :type="segmentTagType(shot, index)">{{ segmentModeLabel(shot, index) }}</el-tag>
              </div>
            </header>
            <div class="segmentBody">
              <div class="referenceArea">
                <img v-if="shotReferenceUrl(shot)" :src="shotReferenceUrl(shot)" :alt="shot.title || `镜头 ${index + 1}`" />
                <icon-photo v-else :size="28" />
                <el-select :modelValue="shot.firstFrameAssetId" filterable clearable placeholder="本段首帧（可选）" :disabled="generating || jobRunning" aria-label="选择本段首帧" @change="selectFirstFrame(shot, $event)">
                  <el-option v-for="asset in imageAssets" :key="asset.id" :label="asset.name || asset.path" :value="asset.id" />
                </el-select>
                <el-select :modelValue="shot.videoReferenceAssetIds ?? []" multiple collapseTags filterable clearable placeholder="本段独有参考图" :disabled="generating || jobRunning" aria-label="选择本段独有参考图" @change="selectSegmentReferences(shot, $event)">
                  <el-option v-for="asset in imageAssets" :key="asset.id" :label="asset.name || asset.path" :value="asset.id" />
                </el-select>
              </div>
              <div class="promptArea">
                <div class="promptHeader">
                  <strong>视频提示词</strong>
                  <el-button text size="small" :icon="IconCopy" @click="copyPrompt(shot)">复制</el-button>
                </div>
                <el-input :modelValue="shotPrompt(shot)" type="textarea" :rows="7" maxlength="100000" placeholder="填写本段动作、表演、运镜和连续性要求" :disabled="generating || jobRunning" @input="updatePrompt(shot, String($event))" />
              </div>
            </div>
          </div>
        </article>
        <el-empty v-if="!targetShots.length" description="当前分集没有可生成的镜头" />
      </div>
    </section>

    <section v-if="activeJob" class="jobSection">
      <div class="sectionHeader">
        <div>
          <h3>整集生成进度</h3>
          <p>{{ activeJob.contextFrames }} 帧上下文 · {{ activeJob.quality === "turbo4" ? "4 步加速" : "8 步质量" }} · {{ jobStatusLabel(activeJob.status) }}</p>
        </div>
        <span>{{ progressPercent }}%</span>
      </div>
      <el-progress :percentage="progressPercent" :status="activeJob.status === 'failed' ? 'exception' : activeJob.status === 'completed' ? 'success' : undefined" />
      <div class="jobActions" v-if="jobRunning || activeJob.status === 'failed' || activeJob.status === 'cancelled'">
        <el-button v-if="jobRunning" :loading="cancelling" @click="cancelJob">取消任务</el-button>
        <el-button v-if="!jobRunning" type="primary" :loading="retrying" @click="retryIncompleteSegments">重试未完成分段</el-button>
      </div>
      <div class="jobSegments">
        <div v-for="segment in activeJob.segments" :key="segment.shotId" class="jobSegment" :class="segment.status">
          <span>{{ segment.index + 1 }}</span>
          <strong>{{ shotLabel(segment.shotId) }}</strong>
          <el-tag size="small" :type="jobTagType(segment.status)">{{ segmentStatusLabel(segment.status) }}</el-tag>
          <small>{{ segment.error || (segment.assetId ? "视频片段已完成" : "") }}</small>
        </div>
      </div>
      <p v-if="activeJob.error" class="jobError">{{ activeJob.error }}</p>
      <video v-if="jobOutputUrl" :src="jobOutputUrl" controls class="episodeOutput" />
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onScopeDispose, ref, watch } from "vue";
import type { ProductionDocument, ProductionEpisodeVideoJob, ProductionShot } from "@solodrama/production";
import { IconCopy, IconPhoto } from "@tabler/icons-vue";
import { ElMessage } from "element-plus";
import http from "@/lib/http";
import { useProductionAssetUrls } from "./useProductionAssetUrls";

type MediaModel = { providerId: string; providerLabel?: string; modelId: string; label: string; type: "image" | "video" | "audio"; durationResolutionMap?: { duration: number[]; resolution: string[] }[] };
type StartResult = { document: ProductionDocument; job: ProductionEpisodeVideoJob };
type TelaReadiness = {
  ready: boolean;
  reason: string;
  qualities?: {
    quality8?: { ready: boolean; reason: string };
    turbo4?: { ready: boolean; reason: string };
  };
};
const props = defineProps<{ directory: string; document: ProductionDocument; videoModels: MediaModel[]; initialEpisodeId?: string }>();
const emit = defineEmits<{ changed: [document: ProductionDocument]; dirty: [] }>();
const continuityPresets = [
  { value: "fast", label: "快速衔接 · 5 帧", frames: 5 as const, description: "上下文更短，适合动作幅度小、切点较硬的连续镜头。" },
  { value: "standard", label: "标准衔接 · 22 帧（推荐）", frames: 22 as const, description: "默认运动上下文，兼顾空间连续性、动作衔接和生成稳定性。" },
  { value: "long", label: "长运动衔接 · 39 帧", frames: 39 as const, description: "保留更长运动轨迹，适合运镜、走位和连续表演较多的镜头。" },
  { value: "max", label: "最大上下文 · 56 帧", frames: 56 as const, description: "上下文最长，空间锁定更强，但会占用更多显存和生成时间。" },
] as const;

const selectedEpisodeId = ref(props.initialEpisodeId || props.document.episodes[0]?.id || "");
const videoModelKey = ref("");
const videoResolution = ref("");
const quality = ref<"quality8" | "turbo4">("quality8");
const presetKey = ref<(typeof continuityPresets)[number]["value"]>("standard");
const segmentLimit = ref<"all" | number>("all");
const generating = ref(false);
const cancelling = ref(false);
const retrying = ref(false);
const localDirty = ref(false);
const activeJobId = ref("");
const telaReadiness = ref<TelaReadiness | null>(null);
const { assetUrls } = useProductionAssetUrls(() => props.directory, () => props.document.assets, ["image", "video"]);

const telaModels = computed(() => props.videoModels.filter(model => model.type === "video" && model.providerId === "solodramaTela"));
const selectedVideoModel = computed(() => pickModel(telaModels.value, videoModelKey.value));
const videoResolutionOptions = computed(() => {
  const options = [...new Set((selectedVideoModel.value?.durationResolutionMap ?? []).flatMap(item => item.resolution))];
  return options.length ? options : ["768P", "480P", "1088P"];
});
const turbo4Disabled = computed(() => telaReadiness.value?.qualities?.turbo4?.ready === false);
const qualityHint = computed(() => {
  if (quality.value === "turbo4" && telaReadiness.value?.qualities?.turbo4?.ready === false) return telaReadiness.value.qualities.turbo4.reason;
  if (quality.value === "quality8" && telaReadiness.value?.qualities?.quality8?.ready === false) return telaReadiness.value.qualities.quality8.reason;
  return "";
});
const selectedEpisode = computed(() => props.document.episodes.find(episode => episode.id === selectedEpisodeId.value));
const episodeShotItems = computed(() => selectedEpisode.value?.scenes
  .slice()
  .sort((left, right) => left.number - right.number)
  .flatMap(scene => scene.shots.slice().sort((left, right) => left.number - right.number).map(shot => ({ shot, scene }))) ?? []);
const targetShotItems = computed(() => segmentLimit.value === "all" ? episodeShotItems.value : episodeShotItems.value.slice(0, segmentLimit.value));
const targetShots = computed(() => targetShotItems.value.map(item => item.shot));
const selectedPreset = computed(() => continuityPresets.find(preset => preset.value === presetKey.value) ?? continuityPresets[1]);
const imageAssets = computed(() => props.document.assets.filter(asset => asset.type === "image"));
const totalDuration = computed(() => targetShots.value.reduce((sum, shot) => sum + shot.duration, 0));
const masterReferences = computed(() => {
  const references: Array<{ key: string; role: string; name: string }> = [];
  const characterIds = [...new Set(targetShots.value.flatMap(shot => shot.characterIds))];
  for (const characterId of characterIds) {
    const character = props.document.characters.find(item => item.id === characterId);
    if (!character) continue;
    const assetId = character.masterImageAssetId ?? character.referenceImages[0]?.assetId;
    if (!assetId || !imageAssets.value.some(asset => asset.id === assetId)) continue;
    references.push({ key: `character-${character.id}`, role: "角色", name: character.name });
  }
  const locationIds = [...new Set(targetShotItems.value.map(item => item.scene.locationId).filter((value): value is string => !!value))];
  for (const locationId of locationIds) {
    const location = props.document.locations.find(item => item.id === locationId);
    if (!location) continue;
    const assetId = location.masterImageAssetId ?? location.referenceImages[0]?.assetId;
    if (!assetId || !imageAssets.value.some(asset => asset.id === assetId)) continue;
    references.push({ key: `location-${location.id}`, role: "场景", name: location.name });
  }
  return references;
});
const plannedGroupCount = computed(() => {
  let count = 0;
  targetShots.value.forEach((shot, index) => {
    if (index === 0 || shot.videoTransition !== "continue") count += 1;
  });
  return count;
});
const activeJob = computed(() => {
  const jobs = props.document.episodeVideoJobs.filter(job => job.episodeId === selectedEpisodeId.value && job.mode === "longVideo");
  return jobs.find(job => job.id === activeJobId.value) ?? jobs.slice().sort((left, right) => right.createdAt - left.createdAt)[0];
});
const jobRunning = computed(() => !!activeJob.value && ["queued", "running"].includes(activeJob.value.status));
const canGenerate = computed(() => !!selectedEpisodeId.value && !!videoModelKey.value && targetShots.value.length > 0 && !generating.value && !jobRunning.value);
const progressPercent = computed(() => {
  if (!activeJob.value?.totalSegments) return 0;
  if (activeJob.value.status === "completed") return 100;
  return Math.round(activeJob.value.segments.filter(segment => segment.status === "completed").length / activeJob.value.totalSegments * 100);
});
const jobOutputUrl = computed(() => activeJob.value?.outputAssetId ? assetUrls.value[activeJob.value.outputAssetId] : undefined);

function modelKey(model: MediaModel) {
  return JSON.stringify([model.providerId, model.modelId]);
}
function pickModel(models: MediaModel[], key: string) {
  try {
    const [providerId, modelId] = JSON.parse(key) as [string, string];
    return models.find(model => model.providerId === providerId && model.modelId === modelId);
  } catch {
    return undefined;
  }
}
function preferredVideoResolution(model?: MediaModel) {
  const options = [...new Set((model?.durationResolutionMap ?? []).flatMap(item => item.resolution))];
  if (options.includes("768P")) return "768P";
  return options[0] || "768P";
}
function shotPrompt(shot: ProductionShot) {
  return shot.h3VideoPrompt || shot.videoPrompt || "";
}
function shotReferenceUrl(shot: ProductionShot) {
  return shot.firstFrameAssetId ? assetUrls.value[shot.firstFrameAssetId] : undefined;
}
function shotLabel(shotId: string) {
  const index = episodeShotItems.value.findIndex(item => item.shot.id === shotId);
  return index >= 0 ? `第 ${index + 1} 段` : "分段";
}
function transitionValue(shot: ProductionShot) {
  return shot.videoTransition === "continue" ? "continue" : "cut";
}
function segmentModeLabel(shot: ProductionShot, index: number) {
  if (index > 0 && shot.videoTransition === "continue") return "延续上一段";
  if (shot.duration >= 8.7) return "长镜头窗口";
  return "独立硬切";
}
function segmentTagType(shot: ProductionShot, index: number): "success" | "warning" | "info" {
  if (index > 0 && shot.videoTransition === "continue") return "success";
  if (shot.duration >= 8.7) return "warning";
  return "info";
}
function updatePrompt(shot: ProductionShot, value: string) {
  shot.videoPrompt = value;
  shot.h3VideoPrompt = value;
  localDirty.value = true;
  emit("dirty");
}
function updateTransition(shot: ProductionShot, value: unknown) {
  shot.videoTransition = value === "continue" ? "continue" : "cut";
  localDirty.value = true;
  emit("dirty");
}
function selectFirstFrame(shot: ProductionShot, value: unknown) {
  const assetId = typeof value === "string" ? value : "";
  if (!assetId) {
    delete shot.firstFrameAssetId;
    delete shot.firstFrameSource;
    delete shot.firstFrameLocked;
    delete shot.firstFrameSourceHash;
  } else {
    shot.firstFrameAssetId = assetId;
    shot.firstFrameSource = "manual";
    shot.firstFrameLocked = true;
    delete shot.firstFrameSourceHash;
  }
  localDirty.value = true;
  emit("dirty");
}
function selectSegmentReferences(shot: ProductionShot, value: unknown) {
  shot.videoReferenceAssetIds = Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
  localDirty.value = true;
  emit("dirty");
}
async function persistChanges() {
  if (!localDirty.value) return props.document;
  const saved = await http<ProductionDocument>({
    method: "PUT",
    url: "/api/production/save",
    data: { directory: props.directory, expectedRevision: props.document.revision, document: props.document },
  });
  localDirty.value = false;
  emit("changed", saved);
  return saved;
}
async function loadTelaReadiness() {
  try {
    telaReadiness.value = await http<TelaReadiness>({ method: "GET", url: "/api/ai/media/telaReadiness" });
  } catch {
    telaReadiness.value = null;
  }
}
async function generateEpisode() {
  const model = pickModel(telaModels.value, videoModelKey.value);
  if (!model) return ElMessage.warning("请选择 Tela 工作流");
  if (quality.value === "turbo4" && turbo4Disabled.value) {
    return ElMessage.warning(telaReadiness.value?.qualities?.turbo4?.reason || "4 步加速档当前不可用");
  }
  generating.value = true;
  try {
    const current = await persistChanges();
    const result = await http<StartResult>({
      method: "POST",
      url: "/api/production/episode/start",
      data: {
        directory: props.directory,
        expectedRevision: current.revision,
        episodeId: selectedEpisodeId.value,
        mode: "longVideo",
        providerId: model.providerId,
        modelId: model.modelId,
        quality: quality.value,
        ...(videoResolution.value ? { resolution: videoResolution.value } : {}),
        contextFrames: selectedPreset.value.frames,
        ...(segmentLimit.value === "all" ? {} : { segmentLimit: segmentLimit.value }),
      },
    });
    activeJobId.value = result.job.id;
    emit("changed", result.document);
    ElMessage.success("整集长视频任务已启动");
  } catch (cause) {
    ElMessage.error(cause instanceof Error ? cause.message : "整集长视频启动失败");
  } finally {
    generating.value = false;
  }
}
async function retryIncompleteSegments() {
  if (!activeJob.value) return;
  retrying.value = true;
  try {
    const current = await persistChanges();
    const segmentIndexes = activeJob.value.segments.filter(segment => segment.status !== "completed").map(segment => segment.index);
    const result = await http<StartResult>({
      method: "POST",
      url: "/api/production/episode/retry",
      data: {
        directory: props.directory,
        expectedRevision: current.revision,
        jobId: activeJob.value.id,
        ...(segmentIndexes.length ? { segmentIndexes } : {}),
        quality: quality.value,
      },
    });
    activeJobId.value = result.job.id;
    emit("changed", result.document);
    ElMessage.success("未完成分段已重新排队");
  } catch (cause) {
    ElMessage.error(cause instanceof Error ? cause.message : "重试失败");
  } finally {
    retrying.value = false;
  }
}
async function cancelJob() {
  if (!activeJob.value) return;
  cancelling.value = true;
  try {
    const result = await http<StartResult>({
      method: "POST",
      url: "/api/production/episode/cancel",
      data: { directory: props.directory, expectedRevision: props.document.revision, jobId: activeJob.value.id },
    });
    activeJobId.value = result.job.id;
    emit("changed", result.document);
    ElMessage.success("任务已取消，已完成分段会保留");
  } catch (cause) {
    ElMessage.error(cause instanceof Error ? cause.message : "取消失败");
  } finally {
    cancelling.value = false;
  }
}
async function copyPrompt(shot: ProductionShot) {
  try {
    await navigator.clipboard.writeText(shotPrompt(shot));
    ElMessage.success("视频提示词已复制");
  } catch {
    ElMessage.error("复制失败");
  }
}
function jobStatusLabel(status: string) {
  return ({ queued: "排队中", running: "整集生成中", completed: "已完成", failed: "失败", cancelled: "已取消" } as Record<string, string>)[status] ?? status;
}
function segmentStatusLabel(status: string) {
  return ({ queued: "待生成", running: "生成中", completed: "已完成", failed: "失败" } as Record<string, string>)[status] ?? status;
}
function jobTagType(status: string): "success" | "danger" | "warning" | "info" {
  if (status === "completed") return "success";
  if (status === "failed") return "danger";
  if (status === "running") return "warning";
  return "info";
}

watch(telaModels, models => {
  if (videoModelKey.value && pickModel(models, videoModelKey.value)) return;
  const preferred = models.find(model => model.modelId === "minimaxH3Balanced") ?? models[0];
  videoModelKey.value = preferred ? modelKey(preferred) : "";
}, { immediate: true });
watch(selectedVideoModel, model => {
  if (!videoResolutionOptions.value.includes(videoResolution.value)) videoResolution.value = preferredVideoResolution(model);
}, { immediate: true });
watch(() => [props.initialEpisodeId, props.document.episodes.map(episode => episode.id).join("|")], () => {
  const preferred = props.initialEpisodeId && props.document.episodes.some(episode => episode.id === props.initialEpisodeId) ? props.initialEpisodeId : "";
  if (preferred) selectedEpisodeId.value = preferred;
  else if (!props.document.episodes.some(episode => episode.id === selectedEpisodeId.value)) selectedEpisodeId.value = props.document.episodes[0]?.id ?? "";
}, { immediate: true });
watch(selectedEpisodeId, () => { activeJobId.value = ""; });
let pollTimer: ReturnType<typeof setInterval> | undefined;
watch(activeJob, job => {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = undefined;
  }
  if (!job || !["queued", "running"].includes(job.status)) return;
  pollTimer = setInterval(async () => {
    try {
      const result = await http<StartResult>({ method: "POST", url: "/api/production/episode/status", data: { directory: props.directory, jobId: job.id } });
      activeJobId.value = result.job.id;
      emit("changed", result.document);
    } catch {
      // ACT: 下一轮继续轮询。
    }
  }, 4000);
}, { immediate: true });
onMounted(() => { void loadTelaReadiness(); });
onScopeDispose(() => { if (pollTimer) clearInterval(pollTimer); });
</script>

<style scoped lang="scss">
.continuityStudio {
  display: grid;
  gap: 14px;
  padding-bottom: 24px;

  .studioHero,
  .directorControls,
  .directorSummary,
  .segmentSection,
  .jobSection {
    border: 1px solid var(--el-border-color-light);
    border-radius: 15px;
    background: var(--el-bg-color-overlay);
  }

  .studioHero {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding: 17px 19px;

    p,
    h2 { margin: 0; }

    .eyebrow {
      color: var(--el-color-primary);
      font-size: 11px;
      font-weight: 700;
      letter-spacing: .14em;
    }

    h2 { margin-top: 6px; font-size: 24px; }

    div > p:last-child {
      max-width: 900px;
      margin-top: 6px;
      color: var(--el-text-color-secondary);
      font-size: 13px;
      line-height: 1.7;
    }
  }

  .heroTags { display: flex; gap: 6px; }

  .qualityHint {
    margin: 0;
    padding: 8px 12px;
    border-radius: 10px;
    color: var(--el-color-warning);
    background: var(--el-color-warning-light-9);
    font-size: 12px;
  }

  .directorControls {
    display: grid;
    grid-template-columns: repeat(6, minmax(130px, 1fr)) auto;
    align-items: end;
    gap: 10px;
    padding: 14px;

    :deep(.el-form-item) { margin: 0; }
  }

  .directorSummary {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 1px;
    overflow: hidden;
    background: var(--el-border-color-lighter);

    > div {
      display: grid;
      gap: 3px;
      padding: 12px 14px;
      background: var(--el-bg-color-overlay);
    }

    span { color: var(--el-text-color-secondary); font-size: 10px; }
    strong { font-size: 20px; }
    > p {
      grid-column: 1 / -1;
      margin: 0;
      padding: 10px 14px;
      color: var(--el-text-color-secondary);
      background: var(--el-bg-color-overlay);
      font-size: 10px;
    }

    .masterReferenceRow {
      grid-column: 1 / -1;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
      padding: 10px 14px;
      background: var(--el-bg-color-overlay);
    }
  }

  .segmentSection,
  .jobSection { padding: 15px; }

  .sectionHeader {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 12px;

    h3,
    p { margin: 0; }
    h3 { font-size: 17px; }
    p,
    > span { margin-top: 5px; color: var(--el-text-color-secondary); font-size: 12px; }
  }

  .segmentChain { display: grid; gap: 8px; }

  .segmentCard {
    display: grid;
    grid-template-columns: 46px minmax(0, 1fr);
    gap: 10px;
  }

  .segmentIndex {
    display: flex;
    align-items: center;
    flex-direction: column;
    gap: 5px;

    span {
      display: grid;
      width: 34px;
      height: 34px;
      place-items: center;
      border-radius: 50%;
      color: var(--el-color-primary);
      background: var(--el-color-primary-light-9);
      font-size: 11px;
      font-weight: 700;
    }

    i { color: var(--el-color-primary); font-style: normal; }
  }

  .segmentContent {
    min-width: 0;
    padding: 12px;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 11px;
    background: var(--el-fill-color-lighter);

    > header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 10px;

      div:first-child { display: grid; gap: 2px; }
      strong { font-size: 15px; }
      small { color: var(--el-text-color-secondary); font-size: 11px; }
    }

    .segmentActions { display: flex; align-items: center; gap: 8px; }
    .transitionSelect { width: 112px; }
  }

  .segmentBody {
    display: grid;
    grid-template-columns: 230px minmax(0, 1fr);
    gap: 12px;
  }

  .referenceArea {
    display: grid;
    min-height: 190px;
    align-content: start;
    gap: 7px;

    > img {
      width: 230px;
      height: 150px;
      object-fit: contain;
      border-radius: 9px;
      background: var(--el-fill-color);
    }

    > svg {
      justify-self: center;
      margin: 42px 0 16px;
      color: var(--el-text-color-placeholder);
    }
  }

  .promptArea { display: grid; gap: 6px; }
  .promptHeader { display: flex; align-items: center; justify-content: space-between; }
  .promptHeader strong { font-size: 11px; }

  .jobSection { display: grid; gap: 9px; }
  .jobActions { display: flex; justify-content: flex-end; gap: 8px; }

  .jobSegments {
    display: grid;
    gap: 5px;
    max-height: 280px;
    overflow: auto;
  }

  .jobSegment {
    display: grid;
    grid-template-columns: 28px minmax(0, 1fr) auto minmax(140px, .7fr);
    align-items: center;
    gap: 7px;
    padding: 7px;
    border-radius: 7px;
    background: var(--el-fill-color-lighter);
    font-size: 10px;

    > span {
      display: grid;
      width: 24px;
      height: 24px;
      place-items: center;
      border-radius: 50%;
      background: var(--el-bg-color);
    }

    &.completed > span { color: var(--el-color-success); }
    &.failed > span { color: var(--el-color-danger); }
    small { overflow: hidden; color: var(--el-text-color-secondary); text-overflow: ellipsis; white-space: nowrap; }
  }

  .jobError { margin: 0; color: var(--el-color-danger); font-size: 11px; }
  .episodeOutput { width: 100%; max-height: 560px; border-radius: 10px; background: #000; }

  @media (max-width: 1200px) {
    .directorControls { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .directorSummary { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }

  @media (max-width: 760px) {
    .studioHero,
    .sectionHeader { align-items: flex-start; flex-direction: column; }
    .directorControls,
    .directorSummary,
    .segmentBody { grid-template-columns: 1fr; }
    .referenceArea > img { width: 100%; }
  }
}
</style>
