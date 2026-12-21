<template>
  <el-dialog v-model="visible" title="批量生产" width="min(1080px, 96vw)" top="4vh" appendToBody destroyOnClose>
    <div class="batchDialog">
      <div class="batchModeTabs" role="tablist" aria-label="批量生产类型">
        <button type="button" :class="{ active: mode === 'shotVideo' }" @click="mode = 'shotVideo'">多镜头视频</button>
        <button type="button" :class="{ active: mode === 'assetReference' }" @click="mode = 'assetReference'">多素材参考图</button>
        <button type="button" :class="{ active: mode === 'episodeScriptImport' }" @click="mode = 'episodeScriptImport'">多分集剧本</button>
      </div>

      <div v-if="mode !== 'episodeScriptImport'" class="batchConfig">
        <el-form labelPosition="top">
          <div class="batchConfigGrid">
            <el-form-item label="生成模型">
              <el-select v-model="selectedModelKey" filterable placeholder="选择生成模型" class="fullWidth">
                <el-option v-for="model in currentModels" :key="modelKey(model)" :label="`${model.providerLabel} / ${model.label}`" :value="modelKey(model)" />
              </el-select>
            </el-form-item>
            <el-form-item label="最大并发">
              <el-input-number v-model="concurrency" :min="1" :max="32" controlsPosition="right" />
            </el-form-item>
          </div>
          <el-form-item label="统一提示词（可选）">
            <el-input v-model="prompt" type="textarea" :rows="2" maxlength="100000" placeholder="留空时使用目标镜头或素材自身的提示词" />
          </el-form-item>
          <el-form-item label="统一负面提示词（可选）">
            <el-input v-model="negativePrompt" type="textarea" :rows="2" maxlength="100000" placeholder="可选" />
          </el-form-item>
          <el-checkbox v-if="mode === 'shotVideo'" v-model="continueFromPreviousShot">后续镜头依赖上一镜头的视频输出</el-checkbox>
        </el-form>
      </div>

      <div v-if="mode === 'shotVideo'" class="batchTargetPane">
        <div class="batchTargetHeader"><strong>选择镜头</strong><span>已选 {{ shotSelection.selectedIds.value.length }} 项</span></div>
        <div class="batchTargetList">
          <label v-for="entry in shotEntries" :key="entry.shot.id" class="batchTargetRow">
            <el-checkbox :modelValue="shotSelection.has(entry.shot.id)" @change="toggleShot(entry.shot.id)" />
            <span class="targetPrimary">第{{ entry.episode.number }}集 · 第{{ entry.scene.number }}场 · 镜{{ entry.shot.number }} {{ entry.shot.title || "未命名镜头" }}</span>
            <small>{{ entry.shot.duration }} 秒 · {{ entry.shot.confirmed ? "已确认" : "草稿" }}</small>
          </label>
          <el-empty v-if="!shotEntries.length" description="当前项目还没有镜头" :imageSize="56" />
        </div>
      </div>

      <div v-else-if="mode === 'assetReference'" class="batchTargetPane">
        <div class="batchTargetHeader"><strong>选择角色、场景或道具</strong><span>已选 {{ assetSelection.selectedIds.value.length }} 项</span></div>
        <div class="batchTargetList">
          <label v-for="entry in assetEntries" :key="`${entry.targetType}:${entry.item.id}`" class="batchTargetRow">
            <el-checkbox :modelValue="assetSelection.has(entry.item.id)" @change="toggleAsset(entry.item.id)" />
            <span class="targetPrimary">{{ entry.label }} · {{ entry.item.name }}</span>
            <small>{{ entry.item.confirmed ? "已确认" : "草稿" }} · {{ entry.item.referenceImages.length }} 张参考图</small>
          </label>
          <el-empty v-if="!assetEntries.length" description="当前项目还没有可生成参考图的素材" :imageSize="56" />
        </div>
      </div>

      <div v-else class="batchTargetPane">
        <div class="batchTargetHeader"><strong>选择分集并填写正文</strong><span>已选 {{ episodeSelection.selectedIds.value.length }} 项</span></div>
        <div class="batchTargetList">
          <label v-for="episode in sortedEpisodes" :key="episode.id" class="batchTargetRow episodeSelectRow">
            <el-checkbox :modelValue="episodeSelection.has(episode.id)" @change="toggleEpisode(episode.id)" />
            <span class="targetPrimary">第{{ episode.number }}集 · {{ episode.title || "未命名分集" }}</span>
            <small>{{ episode.confirmed ? "已确认" : "草稿" }} · {{ episode.script.length.toLocaleString() }} 字</small>
          </label>
        </div>
        <div v-if="selectedEpisodes.length" class="episodeScriptEditors">
          <article v-for="episode in selectedEpisodes" :key="episode.id" class="episodeScriptEditor">
            <header><strong>第{{ episode.number }}集</strong><small>批量提交会替换该集正文，不会修改场次、镜头、Take 或时间轴</small></header>
            <el-input v-model="scriptDrafts[episode.id]" type="textarea" :rows="8" maxlength="2000000" placeholder="输入这一集的剧本正文" />
          </article>
        </div>
        <el-empty v-else description="选择至少一集后填写剧本正文" :imageSize="56" />
      </div>

      <div v-if="plan" class="batchPlan">
        <div class="batchPlanHeader">
          <strong>服务端预览</strong>
          <span>新增 {{ plan.summary.create }} · 更新 {{ plan.summary.update }} · 未变化 {{ plan.summary.unchanged }} · 冲突 {{ plan.summary.conflict }} · 无效 {{ plan.summary.invalid }}</span>
        </div>
        <div class="batchPlanItems">
          <div v-for="(item, index) in plan.items" :key="index" class="batchPlanItem" :class="item.action">
            <span>#{{ index + 1 }} · {{ item.action }}</span>
            <small v-if="item.conflict">冲突：{{ item.conflict.reason }}</small>
            <small v-else-if="item.error">{{ item.error }}</small>
            <small v-else-if="item.changes.length">{{ item.changes.join("、") }}</small>
          </div>
        </div>
      </div>

      <footer class="batchDialogFooter">
        <el-button @click="visible = false">取消</el-button>
        <el-button :loading="previewing" @click="preview">预览批量计划</el-button>
        <el-button type="primary" :loading="submitting" :disabled="!canSubmit" @click="submit">{{ mode === 'episodeScriptImport' ? '提交批量写入' : '提交批量任务' }}</el-button>
      </footer>
    </div>
  </el-dialog>
</template>
<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import { ElMessage } from "element-plus";
import type { BatchWritePlan, MediaBatchPlan, ProductionDocument } from "@solodrama/production";
import http from "@/lib/http";
import useBatchSelection from "./useBatchSelection";

type MediaModel = { providerId: string; providerLabel: string; modelId: string; label: string; type: "image" | "video" | "audio" };
type BatchMode = "shotVideo" | "assetReference" | "episodeScriptImport";
type BatchPlan = BatchWritePlan | MediaBatchPlan;
type AssetEntry = { targetType: "character" | "location" | "prop"; label: string; item: ProductionDocument["characters"][number] | ProductionDocument["locations"][number] | ProductionDocument["props"][number] };
type BatchWritePayload = { operationType: "write"; operationKind: "episodeScriptImport"; items: Array<{ clientItemId: string; episodeId: string; episodeNumber: number; script: string }> };
type BatchMediaPayload = { operationType: "mediaGeneration"; generationType: "shotVideo" | "assetReference"; targets: Array<{ targetType: "shot" | "character" | "location" | "prop"; targetId: string }>; commonParameters?: Record<string, unknown>; concurrency: number };

const visible = defineModel<boolean>({ default: false });
const props = defineProps<{ directory: string; document: ProductionDocument; mediaModels: MediaModel[] }>();
const emit = defineEmits<{ submitted: [] }>();

const mode = ref<BatchMode>("shotVideo");
const prompt = ref("");
const negativePrompt = ref("");
const concurrency = ref(2);
const continueFromPreviousShot = ref(false);
const selectedModelKey = ref("");
const previewing = ref(false);
const submitting = ref(false);
const plan = ref<BatchPlan>();
const scriptDrafts = reactive<Record<string, string>>({});
const shotSelection = useBatchSelection();
const assetSelection = useBatchSelection();
const episodeSelection = useBatchSelection();

const sortedEpisodes = computed(() => [...props.document.episodes].sort((left, right) => left.number - right.number));
const shotEntries = computed(() => sortedEpisodes.value.flatMap(episode => episode.scenes.flatMap(scene => scene.shots.map(shot => ({ episode, scene, shot })))));
const assetEntries = computed<AssetEntry[]>(() => [
  ...props.document.characters.map(item => ({ targetType: "character" as const, label: "角色", item })),
  ...props.document.locations.map(item => ({ targetType: "location" as const, label: "场景", item })),
  ...props.document.props.map(item => ({ targetType: "prop" as const, label: "道具", item })),
]);
const currentModels = computed(() => props.mediaModels.filter(model => model.type === (mode.value === "shotVideo" ? "video" : "image")));
const selectedEpisodes = computed(() => sortedEpisodes.value.filter(episode => episodeSelection.has(episode.id)));
const selectedModel = computed(() => currentModels.value.find(model => modelKey(model) === selectedModelKey.value));
const canSubmit = computed(() => !!plan.value && plan.value.summary.conflict === 0 && plan.value.summary.invalid === 0);
const batchPayload = computed<BatchWritePayload | BatchMediaPayload>(() => {
  if (mode.value === "episodeScriptImport") {
    return {
      operationType: "write",
      operationKind: "episodeScriptImport",
      items: selectedEpisodes.value.map(episode => ({ clientItemId: episode.id, episodeId: episode.id, episodeNumber: episode.number, script: scriptDrafts[episode.id] ?? episode.script })),
    };
  }
  const model = selectedModel.value;
  const commonParameters = model ? {
    providerId: model.providerId,
    modelId: model.modelId,
    ...(prompt.value.trim() ? { prompt: prompt.value.trim() } : {}),
    ...(negativePrompt.value.trim() ? { negativePrompt: negativePrompt.value.trim() } : {}),
    ...(mode.value === "shotVideo" && continueFromPreviousShot.value ? { continueFromPreviousShot: true } : {}),
  } : undefined;
  const targets: BatchMediaPayload["targets"] = mode.value === "shotVideo"
    ? shotSelection.selectedIds.value.map(id => ({ targetType: "shot" as const, targetId: id }))
    : assetSelection.selectedIds.value.flatMap(id => assetEntries.value.filter(entry => entry.item.id === id).map(entry => ({ targetType: entry.targetType, targetId: entry.item.id })));
  return { operationType: "mediaGeneration", generationType: mode.value === "shotVideo" ? "shotVideo" : "assetReference", targets, commonParameters, concurrency: concurrency.value };
});

function modelKey(model: MediaModel) {
  return `${model.providerId}:${model.modelId}`;
}
function toggleShot(id: string) { shotSelection.toggle(id); }
function toggleAsset(id: string) { assetSelection.toggle(id); }
function toggleEpisode(id: string) {
  episodeSelection.toggle(id);
  if (!scriptDrafts[id]) scriptDrafts[id] = props.document.episodes.find(episode => episode.id === id)?.script ?? "";
}
function resetPlan() { plan.value = undefined; }
function previewInvalidMessage() {
  if (mode.value === "shotVideo") return "请选择至少一个镜头";
  if (mode.value === "assetReference") return "请选择至少一个素材";
  return "请选择至少一集并填写剧本正文";
}
async function preview() {
  if (previewing.value) return;
  if (mode.value !== "episodeScriptImport" && !selectedModel.value) return ElMessage.warning("请先选择生成模型");
  const payload = batchPayload.value;
  if (payload.operationType === "write" ? !payload.items.length : !payload.targets.length) return ElMessage.warning(previewInvalidMessage());
  previewing.value = true;
  try {
    plan.value = await http<BatchPlan>({ method: "POST", url: "/api/production/batch/preview", data: { directory: props.directory, expectedRevision: props.document.revision, ...batchPayload.value } });
  } catch (error) { ElMessage.error(error instanceof Error ? error.message : "生成批量计划失败"); }
  finally { previewing.value = false; }
}
async function submit() {
  if (!plan.value || !canSubmit.value || submitting.value) return;
  submitting.value = true;
  try {
    const requestId = crypto.randomUUID();
    if (plan.value.operationType === "write") {
      await http<unknown>({ method: "POST", url: "/api/production/batch/apply", data: { directory: props.directory, expectedRevision: props.document.revision, ...batchPayload.value, planHash: plan.value.planHash, requestId } });
    } else {
      await http<unknown>({ method: "POST", url: "/api/production/batch/submit", data: { directory: props.directory, expectedRevision: props.document.revision, ...batchPayload.value, planHash: plan.value.planHash, requestId } });
    }
    ElMessage.success(plan.value.operationType === "write" ? "批量写入已完成" : "批量任务已提交");
    emit("submitted");
    visible.value = false;
  } catch (error) { ElMessage.error(error instanceof Error ? error.message : "提交批量任务失败"); }
  finally { submitting.value = false; }
}

watch([visible, mode, () => props.mediaModels], () => {
  if (!currentModels.value.some(model => modelKey(model) === selectedModelKey.value)) selectedModelKey.value = currentModels.value[0] ? modelKey(currentModels.value[0]) : "";
}, { immediate: true });
watch([mode, selectedModelKey, prompt, negativePrompt, concurrency, continueFromPreviousShot, shotSelection.selectedIds, assetSelection.selectedIds, episodeSelection.selectedIds], resetPlan);
watch(scriptDrafts, resetPlan, { deep: true });
watch(visible, open => {
  if (!open) { plan.value = undefined; shotSelection.clear(); assetSelection.clear(); episodeSelection.clear(); prompt.value = ""; negativePrompt.value = ""; continueFromPreviousShot.value = false; }
});
</script>
<style scoped lang="scss">
.batchDialog { display: grid; gap: 14px; }
.batchModeTabs { display: flex; flex-wrap: wrap; gap: 6px; }
.batchModeTabs button { min-height: 32px; padding: 0 14px; border: 1px solid var(--el-border-color); border-radius: 8px; color: var(--el-text-color-regular); background: var(--el-bg-color); cursor: pointer; }
.batchModeTabs button.active { border-color: var(--el-color-primary); color: var(--el-color-primary); background: var(--el-color-primary-light-9); }
.batchConfig { padding: 12px 14px; border: 1px solid var(--el-border-color-lighter); border-radius: 10px; }
.batchConfigGrid { display: grid; grid-template-columns: minmax(0, 1fr) 160px; gap: 12px; }
.fullWidth { width: 100%; }
.batchTargetPane { display: grid; gap: 8px; }
.batchTargetHeader { display: flex; align-items: center; justify-content: space-between; gap: 12px; font-size: 13px; color: var(--el-text-color-regular); }
.batchTargetList { max-height: 270px; overflow: auto; border: 1px solid var(--el-border-color-lighter); border-radius: 10px; }
.batchTargetRow { display: grid; grid-template-columns: 28px minmax(0, 1fr) auto; align-items: center; gap: 8px; min-height: 42px; padding: 0 12px; border-bottom: 1px solid var(--el-border-color-lighter); cursor: pointer; }
.batchTargetRow:last-child { border-bottom: 0; }
.batchTargetRow:hover { background: var(--el-fill-color-light); }
.targetPrimary { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.batchTargetRow small { color: var(--el-text-color-secondary); font-size: 11px; white-space: nowrap; }
.episodeScriptEditors { display: grid; gap: 10px; max-height: 340px; overflow: auto; }
.episodeScriptEditor { display: grid; gap: 8px; padding: 12px; border: 1px solid var(--el-border-color-lighter); border-radius: 10px; }
.episodeScriptEditor header { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; }
.episodeScriptEditor small { color: var(--el-text-color-secondary); font-size: 11px; }
.batchPlan { display: grid; gap: 8px; padding: 12px; border: 1px solid var(--el-color-primary-light-7); border-radius: 10px; background: var(--el-color-primary-light-9); }
.batchPlanHeader { display: flex; justify-content: space-between; gap: 12px; font-size: 12px; }
.batchPlanItems { display: grid; max-height: 180px; gap: 4px; overflow: auto; }
.batchPlanItem { display: flex; flex-wrap: wrap; gap: 8px; padding: 6px 8px; border-radius: 6px; font-size: 11px; background: var(--el-bg-color); }
.batchPlanItem small { color: var(--el-text-color-secondary); }
.batchPlanItem.conflict, .batchPlanItem.invalid { color: var(--el-color-danger); }
.batchDialogFooter { display: flex; justify-content: flex-end; gap: 8px; }
@media (max-width: 760px) { .batchConfigGrid { grid-template-columns: 1fr; } .batchPlanHeader { flex-direction: column; } }
</style>
