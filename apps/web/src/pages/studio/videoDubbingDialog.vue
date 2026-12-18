<template>
  <el-dialog v-model="visible" title="视频配音" width="min(1120px, 96vw)" appendToBody destroyOnClose>
    <div class="dubbingLayout">
      <section class="videoPanel">
        <header class="panelHeader"><div><span>VIDEO DUBBING</span><h3>参考视频</h3><p>读取视频原声后编辑台词，再交给 SoloDrama 音频 Provider 配音。</p></div><el-tag effect="plain">{{ videoAssets.length }} 个视频</el-tag></header>
        <el-select v-model="selectedVideoAssetId" filterable clearable placeholder="选择项目视频素材" aria-label="视频素材"><el-option v-for="asset in videoAssets" :key="asset.id" :label="asset.name || asset.path" :value="asset.id" /></el-select>
        <div class="videoStage"><video v-if="videoUrl" :src="videoUrl" controls preload="metadata" /><div v-else class="stageEmpty"><icon-video :size="30" /><strong>选择视频素材</strong><span>只读取当前工作区内的视频</span></div></div>
        <div class="transcribeRow"><el-button :loading="transcribing" :disabled="!videoUrl" @click="transcribeVideo">读取视频对白</el-button><span>浏览器本地识别只读取已选视频的声音，不调用即梦。</span></div>
        <el-input v-model="text" type="textarea" :rows="7" maxlength="100000" showWordLimit placeholder="可手动输入台词，或点击“读取视频对白”后修改" />
      </section>
      <aside class="voicePanel">
        <header class="panelHeader"><div><span>VOICE PRODUCTION</span><h3>配音参数</h3><p>使用项目现有音频模型，结果写入任务中心和时间线。</p></div></header>
        <el-form labelPosition="top">
          <el-form-item label="音频模型"><el-select v-model="modelKey" filterable aria-label="音频模型"><el-option v-for="model in audioModels" :key="modelKeyOf(model)" :label="`${model.providerLabel} / ${model.label}`" :value="modelKeyOf(model)" /></el-select></el-form-item>
          <el-form-item label="音色"><el-select v-if="selectedModel?.voices?.length" v-model="voice" filterable allowCreate aria-label="音色"><el-option v-for="option in selectedModel.voices" :key="option.voice" :label="option.title" :value="option.voice" /></el-select><el-input v-else v-model="voice" placeholder="音色 ID，可留空" /></el-form-item>
          <div class="formGrid"><el-form-item label="语速"><el-input-number v-model="speed" :min="0.25" :max="4" :step="0.05" /></el-form-item><el-form-item label="语言"><el-input v-model="language" placeholder="zh-CN" /></el-form-item></div>
          <el-form-item label="情绪"><el-input v-model="emotion" placeholder="冷静、克制、紧张……" /></el-form-item>
          <el-form-item label="表演说明"><el-input v-model="instructions" type="textarea" :rows="3" placeholder="停连、重音、呼吸和表演气质" /></el-form-item>
        </el-form>
        <el-alert title="提交后会调用所选音频 Provider，可能消耗该模型额度；不会调用即梦。" type="info" :closable="false" showIcon />
        <el-button class="generateButton" type="primary" :loading="submitting" :disabled="!canSubmit" @click="submit">提交视频配音</el-button>
        <section class="resultPanel"><header><strong>最近配音结果</strong><span v-if="latestJob">{{ latestJob.status }}</span></header><audio v-if="latestAudioUrl" :src="latestAudioUrl" controls preload="metadata" /><div v-else class="resultEmpty">提交后在这里试听真实生成结果。</div><small v-if="latestJob?.error">{{ latestJob.error }}</small></section>
      </aside>
    </div>
    <template #footer><el-button @click="visible = false">关闭</el-button></template>
  </el-dialog>
</template>
<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { ElMessage } from "element-plus";
import { transcribeBrowserAudio } from "@solodrama/asr";
import { resolveMediaProviderId } from "@solodrama/tools-scaffold/mediaCompat";
import type { ProductionAsset, ProductionDocument, ProductionGenerationJob } from "@solodrama/production";
import { useProductionAssetUrls } from "@/pages/workspace/panels/production/useProductionAssetUrls";

type AudioModel = { providerId: string; providerLabel: string; modelId: string; label: string; voices?: { title: string; voice: string }[] };
type DubbingPayload = { targetType: "videoDubbing"; targetId: string; mediaType: "audio"; providerId: string; modelId: string; prompt: string; voice?: string; speed?: number; language?: string; emotion?: string; instructions?: string; format?: string };
const props = defineProps<{ modelValue: boolean; directory: string; document: ProductionDocument; audioModels: AudioModel[]; defaultAudioModelKey?: string; generating?: boolean }>();
const emit = defineEmits<{ "update:modelValue": [value: boolean]; generate: [payload: DubbingPayload] }>();
const visible = computed({ get: () => props.modelValue, set: (value: boolean) => emit("update:modelValue", value) });
const selectedVideoAssetId = ref("");
const text = ref("");
const modelKey = ref(props.defaultAudioModelKey || "");
const voice = ref("");
const speed = ref(1);
const language = ref("zh-CN");
const emotion = ref("");
const instructions = ref("");
const transcribing = ref(false);
const submitting = ref(false);
const videoAssets = computed(() => props.document.assets.filter((asset): asset is ProductionAsset & { type: "video" } => asset.type === "video"));
const selectedVideo = computed(() => videoAssets.value.find(asset => asset.id === selectedVideoAssetId.value));
const audioModels = computed(() => props.audioModels);
const selectedModel = computed(() => props.audioModels.find(model => modelKeyOf(model) === resolveModelKey(modelKey.value, props.audioModels)));
const { assetUrls } = useProductionAssetUrls(() => props.directory, () => props.document.assets, ["video", "audio"]);
const videoUrl = computed(() => selectedVideo.value ? assetUrls.value[selectedVideo.value.id] : "");
const latestJob = computed<ProductionGenerationJob | undefined>(() => [...props.document.generationJobs].filter(job => job.kind === "videoDubbing" && job.targetId === selectedVideoAssetId.value).sort((left, right) => right.updatedAt - left.updatedAt)[0]);
const latestAudioUrl = computed(() => latestJob.value?.assetId ? assetUrls.value[latestJob.value.assetId] : "");
const canSubmit = computed(() => !!selectedVideo.value && !!text.value.trim() && !!selectedModel.value && !transcribing.value && !submitting.value);
watch(() => props.audioModels, models => {
  const next = resolveModelKey(modelKey.value, models)
    || resolveModelKey(props.defaultAudioModelKey || "", models)
    || (models[0] ? modelKeyOf(models[0]) : "");
  if (modelKey.value !== next) modelKey.value = next;
}, { immediate: true });
watch(() => props.document.assets, assets => {
  if (!assets.some(asset => asset.id === selectedVideoAssetId.value && asset.type === "video")) selectedVideoAssetId.value = videoAssets.value[0]?.id ?? "";
}, { immediate: true });
function modelKeyOf(model: AudioModel) { return JSON.stringify([model.providerId, model.modelId]); }
function resolveModelKey(value: string, models: AudioModel[]) {
  try {
    const [providerId, modelId] = JSON.parse(value) as [string, string];
    const providerIds = new Set(models.map(model => model.providerId));
    const resolvedProviderId = resolveMediaProviderId(providerId, providerIds);
    const model = models.find(item => resolveMediaProviderId(item.providerId, providerIds) === resolvedProviderId && item.modelId === modelId);
    return model ? modelKeyOf(model) : "";
  } catch { return ""; }
}
async function transcribeVideo() {
  if (!videoUrl.value || transcribing.value) return;
  transcribing.value = true;
  try {
    text.value = await transcribeBrowserAudio(videoUrl.value, { lang: language.value });
    if (!text.value.trim()) ElMessage.warning("视频中没有识别到清晰的人声，请手动补充台词");
  } catch (cause) {
    ElMessage.error(cause instanceof Error ? cause.message : "视频对白读取失败，请手动输入台词");
  } finally { transcribing.value = false; }
}
function submit() {
  const model = selectedModel.value;
  const asset = selectedVideo.value;
  if (!model || !asset || !text.value.trim()) return ElMessage.warning("请选择视频、音频模型并填写台词");
  submitting.value = true;
  try {
    emit("generate", { targetType: "videoDubbing", targetId: asset.id, mediaType: "audio", providerId: model.providerId, modelId: model.modelId, prompt: text.value.trim(), voice: voice.value || undefined, speed: speed.value, language: language.value || undefined, emotion: emotion.value || undefined, instructions: instructions.value || undefined, format: "mp3" });
  } finally { submitting.value = false; }
}
</script>
<style scoped lang="scss">
.dubbingLayout { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(320px, .85fr); gap: 16px; }.videoPanel, .voicePanel { display: grid; min-width: 0; align-content: start; gap: 12px; padding: 15px; border: 1px solid #29292f; border-radius: 12px; background: #151518; }.panelHeader { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }.panelHeader span { color: #64b9e9; font-size: 9px; font-weight: 700; letter-spacing: .14em; }.panelHeader h3 { margin: 4px 0 0; font-size: 18px; }.panelHeader p { margin: 5px 0 0; color: #85858b; font-size: 10px; line-height: 1.6; }.videoStage { display: grid; min-height: 300px; place-items: center; overflow: hidden; border: 1px solid #29292f; border-radius: 9px; background: #09090b; }.videoStage video { width: 100%; max-height: 430px; object-fit: contain; }.stageEmpty, .resultEmpty { display: grid; min-height: 150px; place-items: center; align-content: center; gap: 6px; color: #77777e; font-size: 10px; text-align: center; }.stageEmpty strong { color: #bbb; font-size: 12px; }.transcribeRow { display: flex; align-items: center; gap: 8px; }.transcribeRow span { color: #77777e; font-size: 9px; }.formGrid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }.voicePanel :deep(.el-form-item) { margin-bottom: 10px; }.generateButton { width: 100%; }.resultPanel { display: grid; gap: 8px; padding-top: 12px; border-top: 1px solid #29292f; }.resultPanel header { display: flex; align-items: center; justify-content: space-between; gap: 8px; }.resultPanel header strong { font-size: 11px; }.resultPanel header span { color: #85858b; font-size: 9px; }.resultPanel audio { width: 100%; }.resultPanel small { color: #ff9a9a; overflow-wrap: anywhere; }.resultEmpty { min-height: 76px; padding: 12px; border: 1px dashed #303037; border-radius: 8px; }@media (max-width: 820px) { .dubbingLayout { grid-template-columns: 1fr; } }
</style>
