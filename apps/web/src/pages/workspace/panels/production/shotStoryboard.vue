<template>
  <section class="shotStudio">
    <header class="studioHeader">
      <div class="shotSelector">
        <div class="shotHeading"><span>镜头号</span><strong>{{ shotOptionLabel }}</strong><el-tag size="small" effect="plain">{{ shot.duration }} 秒</el-tag></div>
        <el-select v-model="selectedShotId" filterable size="small" class="shotSelect" aria-label="切换镜头">
          <el-option v-for="item in shotOptions" :key="item.id" :label="item.label" :value="item.id" />
        </el-select>
        <small>{{ scene.title }}</small>
      </div>
      <div class="headerActions"><el-button size="small" @click="emit('move', -1)">上移</el-button><el-button size="small" @click="emit('move', 1)">下移</el-button><el-button size="small" @click="emit('split')">拆分</el-button><el-button size="small" @click="emit('merge')">合并下一镜</el-button><el-switch :modelValue="shot.confirmed" activeText="镜头已确认" @change="emit('confirm', Boolean($event))" /></div>
    </header>

    <div class="studioGrid">
      <aside class="assetColumn">
        <section class="infoCard">
          <div class="cardTitle"><strong>镜头信息</strong><span>自动关联 Production</span></div>
          <div class="infoBlock">
            <div class="blockTitle"><strong>出镜角色</strong><span>{{ characterRefs.length }}</span></div>
            <div v-for="character in characterRefs" :key="character.id" class="castRow">
              <div class="castThumb"><img v-if="character.image" :src="character.image" :alt="character.name" /><icon-user v-else :size="18" /></div>
              <div class="castMain"><strong>{{ character.name }}</strong><span>{{ character.visual || '未填写形象描述' }}</span></div>
              <div class="voiceRow"><span>▶</span><span>{{ character.voice || '未绑定音色' }}</span></div>
            </div>
            <el-empty v-if="!characterRefs.length" description="尚未关联角色" :imageSize="42" />
          </div>
          <div class="infoBlock">
            <div class="blockTitle"><strong>分镜场景</strong><span>{{ locationRef ? 1 : 0 }}</span></div>
            <div v-if="locationRef" class="sceneRow"><div class="sceneThumb"><img v-if="locationRef.image" :src="locationRef.image" :alt="locationRef.name" /><icon-building v-else :size="20" /></div><div><strong>{{ locationRef.name }}</strong><span>{{ locationRef.description }}</span></div></div>
            <el-empty v-else description="尚未关联场景" :imageSize="42" />
          </div>
          <div class="infoBlock">
            <div class="blockTitle"><strong>分镜道具</strong><span>{{ propRefs.length }}</span></div>
            <div v-for="item in propRefs" :key="item.id" class="propRow"><div class="propThumb"><img v-if="item.image" :src="item.image" :alt="item.name" /><icon-box v-else :size="18" /></div><div><strong>{{ item.name }}</strong><span>{{ compact(item.description, 60) }}</span></div></div>
            <span v-if="!propRefs.length" class="emptyHint">暂无分镜道具</span>
          </div>
        </section>

        <section class="artifactCard">
          <div class="cardTitle"><strong>故事板 / 分镜图</strong><el-switch v-model="options.storyboardEnabled" size="small" /></div>
          <div class="artifactPreview"><img v-if="artifactUrl('storyboard')" :src="artifactUrl('storyboard')" alt="故事板" /><span v-else><icon-photo :size="25" /><small>生成或上传故事板参考图</small></span></div>
          <div class="artifactActions"><el-checkbox v-model="options.useStoryboardReference">作为视频参考</el-checkbox><el-button size="small" :disabled="!options.storyboardEnabled" :loading="artifactBusy('storyboard')" @click="generateArtifact('storyboard')">生成参考</el-button></div>
        </section>

        <section class="artifactCard">
          <div class="cardTitle"><strong>站位图</strong><el-switch v-model="options.blockingEnabled" size="small" /></div>
          <div class="artifactPreview"><img v-if="artifactUrl('blocking')" :src="artifactUrl('blocking')" alt="站位图" /><span v-else><icon-map :size="25" /><small>生成或上传站位参考图</small></span></div>
          <div class="artifactActions"><el-checkbox v-model="options.useBlockingReference">作为视频参考</el-checkbox><el-button size="small" :disabled="!options.blockingEnabled" :loading="artifactBusy('blocking')" @click="generateArtifact('blocking')">生成参考</el-button></div>
        </section>
        <section class="artifactModelCard"><span>参考图生成模型</span><el-select v-model="imageModelKey" filterable size="small" placeholder="图像模型"><el-option v-for="model in imageModels" :key="modelKey(model)" :label="`${model.providerLabel} / ${model.label}`" :value="modelKey(model)" /></el-select></section>
      </aside>

      <main class="promptColumn">
        <div class="cardTitle"><strong>画面与提示词</strong><el-tag effect="plain">引用自动关联</el-tag></div>
        <div class="promptScroll">
          <div class="styleLine"><el-tag size="small" effect="plain">项目画风</el-tag><span>统一继承全局画风与资产锚点</span></div>
          <el-form labelPosition="top">
            <el-form-item label="镜头标题"><el-input v-model="shot.title" maxlength="200" @input="emit('dirty')" /></el-form-item>
            <el-form-item label="画面描述"><el-input v-model="shot.description" type="textarea" :rows="3" @input="emit('dirty')" /></el-form-item>
            <div class="inlineFields"><el-form-item label="人物动作"><el-input v-model="shot.action" type="textarea" :rows="2" @input="emit('dirty')" /></el-form-item><el-form-item label="站位关系"><el-input v-model="shot.positions" type="textarea" :rows="2" @input="emit('dirty')" /></el-form-item></div>
            <div class="inlineFields"><el-form-item label="表情"><el-input v-model="shot.expressions" type="textarea" :rows="2" @input="emit('dirty')" /></el-form-item><el-form-item label="对白"><el-input v-model="shot.dialogue" type="textarea" :rows="2" @input="emit('dirty')" /></el-form-item></div>
            <div class="promptBlock">
              <div class="promptTitle"><div><strong>视频 / 分镜提示词</strong><small>生成视频和图像参考时统一使用这份提示词</small></div><div class="promptActions"><el-button size="small" :loading="optimizing === 'general'" @click="optimize('general')">通用优化</el-button><el-button size="small" type="primary" plain :loading="optimizing === 'h3'" @click="optimize('h3')">H3 优化</el-button></div></div>
              <el-input v-model="commonPrompt" type="textarea" :rows="7" maxlength="100000" showWordLimit @input="emit('dirty')" />
            </div>
            <el-form-item label="提示词优化模型"><el-select v-model="promptModelKey" filterable placeholder="选择语言模型"><el-option v-for="model in languageModels" :key="modelKey(model)" :label="`${model.providerLabel} / ${model.label}`" :value="modelKey(model)" /></el-select></el-form-item>
          </el-form>
        </div>
        <div class="generationBar"><el-select v-model="videoModelKey" filterable placeholder="视频模型" class="videoModel"><el-option v-for="model in videoModels" :key="modelKey(model)" :label="`${model.providerLabel} / ${model.label}`" :value="modelKey(model)" /></el-select><el-input v-model="workflowId" placeholder="Workflow ID" /><el-input v-model="instanceId" placeholder="实例 ID" /><label class="continuationToggle"><el-switch v-model="continueFromPreviousShot" @change="updateContinuation" /><span>尾帧续画</span></label><el-button type="primary" :loading="generating" @click="generateVideo">生成视频</el-button></div>
      </main>

      <aside class="outputColumn">
        <div class="cardTitle"><strong>视频片段预览</strong><el-button size="small" text @click="emit('sync')">同步任务</el-button></div>
        <div class="videoPreview"><video v-if="selectedVideoUrl" :src="selectedVideoUrl" controls preload="metadata" /><div v-else><icon-video :size="34" /><span>当前镜头尚无视频片段</span><small>完成视频生成后，选中 Take 的视频会在这里播放</small></div></div>
        <div v-if="selectedTake" class="selectedVideoMeta"><strong>Take {{ selectedTake.number }}</strong><span>{{ selectedTake.providerId }} / {{ selectedTake.modelId }}</span><small>{{ selectedTake.outputAssetId ? assetName(selectedTake.outputAssetId) : selectedTake.error || '等待视频输出' }}</small></div>
        <div class="takeStrip"><div class="cardTitle"><strong>Take 版本</strong><el-button size="small" text @click="emit('sync')">同步</el-button></div><div class="takeList"><article v-for="take in shot.takes" :key="take.id" class="takeCard" :class="{ selected: take.id === shot.selectedTakeId }"><div><strong>Take {{ take.number }}</strong><small>{{ take.providerId }} / {{ take.modelId }}</small></div><el-tag size="small" :type="take.status === 'completed' || take.status === 'confirmed' ? 'success' : take.status === 'failed' ? 'danger' : 'warning'">{{ take.status }}</el-tag><small>{{ take.outputAssetId ? assetName(take.outputAssetId) : take.error || '等待任务' }}</small><div class="takeActions"><el-button v-if="take.outputAssetId" size="small" :disabled="take.id === shot.selectedTakeId" @click="emit('selectTake', take.id)">设为正式</el-button><el-button v-if="take.status === 'generating' && take.taskId" size="small" type="danger" @click="emit('cancelTask', take.taskId)">取消</el-button></div></article><el-empty v-if="!shot.takes.length" description="尚未生成 Take" :imageSize="46" /></div></div>
      </aside>
    </div>
  </section>
</template>
<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { ElMessage } from "element-plus";
import type { ProductionCharacter, ProductionDocument, ProductionEpisode, ProductionLocation, ProductionProp, ProductionScene, ProductionShot } from "@solodrama/production";
import { IconBox, IconBuilding, IconMap, IconPhoto, IconUser, IconVideo } from "@tabler/icons-vue";
import http from "@/lib/http";
import { useProductionAssetUrls } from "./useProductionAssetUrls";

type Model = { providerId: string; providerLabel?: string; modelId: string; label: string; type?: "image" | "video" | "audio" };
type ShotOption = { id: string; label: string; sceneTitle: string };
const props = defineProps<{
  directory: string; document: ProductionDocument; shot: ProductionShot; scene: ProductionScene; episode: ProductionEpisode;
  languageModels: Model[]; mediaModels: (Model & { type: "image" | "video" | "audio" })[]; shotOptions: ShotOption[];
  defaultImageModelKey?: string; defaultVideoModelKey?: string; generating: boolean;
}>();
const emit = defineEmits<{
  dirty: []; confirm: [confirmed: boolean]; move: [direction: -1 | 1]; split: []; merge: []; sync: [];
  selectShot: [shotId: string]; selectTake: [takeId: string]; cancelTask: [taskId: string];
  generateShot: [payload: Record<string, unknown>]; generateArtifact: [payload: Record<string, unknown>];
}>();
const defaults = () => ({ storyboardEnabled: true, shotImageEnabled: false, blockingEnabled: false, useStoryboardReference: true, useShotImageReference: true, useBlockingReference: true, continueFromPreviousShot: false });
if (!props.shot.generationOptions) props.shot.generationOptions = defaults();
const options = computed(() => props.shot.generationOptions!);
const { assetUrls } = useProductionAssetUrls(() => props.directory, () => props.document.assets, ["image", "video"]);
const promptModelKey = ref("");
const videoModelKey = ref("");
const imageModelKey = ref("");
const workflowId = ref("");
const instanceId = ref("");
const optimizing = ref<"general" | "h3" | "">("");
const imageModels = computed(() => props.mediaModels.filter(model => model.type === "image"));
const videoModels = computed(() => props.mediaModels.filter(model => model.type === "video"));
const selectedShotId = computed({ get: () => props.shot.id, set: (value: string) => { if (value !== props.shot.id) emit("selectShot", value); } });
const shotOptionLabel = computed(() => `${props.scene.number}-${props.shot.number}`);
watch([() => props.languageModels, () => props.mediaModels, () => props.defaultImageModelKey, () => props.defaultVideoModelKey], () => {
  promptModelKey.value ||= props.languageModels[0] ? modelKey(props.languageModels[0]) : "";
  videoModelKey.value ||= props.defaultVideoModelKey || (videoModels.value[0] ? modelKey(videoModels.value[0]) : "");
  imageModelKey.value ||= props.defaultImageModelKey || (imageModels.value[0] ? modelKey(imageModels.value[0]) : "");
  if (props.defaultVideoModelKey) videoModelKey.value = props.defaultVideoModelKey;
  if (props.defaultImageModelKey) imageModelKey.value = props.defaultImageModelKey;
}, { immediate: true });
watch(() => props.shot.id, () => { if (!props.shot.generationOptions) props.shot.generationOptions = defaults(); });
const characterRefs = computed(() => props.shot.characterIds.flatMap(id => props.document.characters.filter(item => item.id === id)).map(item => characterReference(item)));
const locationRef = computed(() => { const location = props.scene.locationId ? props.document.locations.find(item => item.id === props.scene.locationId) : undefined; return location ? locationReference(location) : undefined; });
const propRefs = computed(() => props.shot.propIds.flatMap(id => props.document.props.filter(item => item.id === id)).map(item => propReference(item)));
const commonPrompt = computed({ get: () => props.shot.h3VideoPrompt || props.shot.videoPrompt || "", set: (value: string) => { props.shot.videoPrompt = value; props.shot.h3VideoPrompt = value; } });
const continueFromPreviousShot = computed({ get: () => options.value.continueFromPreviousShot, set: (value: boolean) => { options.value.continueFromPreviousShot = value; } });
const selectedTake = computed(() => props.shot.takes.find(take => take.id === props.shot.selectedTakeId) ?? props.shot.takes.find(take => !!take.outputAssetId));
const selectedVideoUrl = computed(() => selectedTake.value?.outputAssetId ? assetUrls.value[selectedTake.value.outputAssetId] : undefined);
function modelKey(model: Model) { return JSON.stringify([model.providerId, model.modelId]); }
function pickModel(models: Model[], key: string) { try { const value = JSON.parse(key); return models.find(model => model.providerId === value[0] && model.modelId === value[1]); } catch { return undefined; } }
function referenceImage(ids: string[]) { return ids.map(id => assetUrls.value[id]).find(Boolean) ?? ""; }
function characterReference(item: ProductionCharacter) { return { id: item.id, name: item.name, voice: [item.voice.providerId, item.voice.voiceId].filter(Boolean).join(" · "), visual: item.visualDescription || [item.appearance, item.visualProfile.face, item.visualProfile.hair].filter(Boolean).join("，"), image: referenceImage(item.referenceImages.map(reference => reference.assetId)) }; }
function locationReference(item: ProductionLocation) { return { id: item.id, name: item.name, description: [item.description, item.lighting, item.colorPalette].filter(Boolean).join(" · "), image: referenceImage(item.referenceImages.map(reference => reference.assetId)) }; }
function propReference(item: ProductionProp) { return { id: item.id, name: item.name, description: item.description, image: referenceImage(item.referenceImages.map(reference => reference.assetId)) }; }
function compact(value: string, max: number) { return value.length > max ? `${value.slice(0, max)}…` : value; }
function assetName(assetId: string) { const asset = props.document.assets.find(item => item.id === assetId); return asset?.name || asset?.path || assetId.slice(0, 8); }
function artifactAsset(targetType: "storyboard" | "shotImage" | "blocking") { const id = targetType === "storyboard" ? props.shot.storyboardAssetId : targetType === "shotImage" ? props.shot.shotImageAssetId : props.shot.blockingAssetId; return id ? props.document.assets.find(item => item.id === id) : undefined; }
function artifactUrl(targetType: "storyboard" | "shotImage" | "blocking") { const asset = artifactAsset(targetType); return asset ? assetUrls.value[asset.id] : undefined; }
function artifactBusy(targetType: "storyboard" | "shotImage" | "blocking") { return props.document.generationJobs.some(job => job.kind === targetType && job.targetId === props.shot.id && job.status === "generating"); }
function updateContinuation() { options.value.continueFromPreviousShot = continueFromPreviousShot.value; emit("dirty"); }
function artifactReferences() { return [options.value.useStoryboardReference ? props.shot.storyboardAssetId : undefined, options.value.useShotImageReference ? props.shot.shotImageAssetId : undefined, options.value.useBlockingReference ? props.shot.blockingAssetId : undefined].filter((id): id is string => !!id); }
function artifactPrompt(targetType: "storyboard" | "shotImage" | "blocking") {
  if (targetType === "blocking") return ["俯视站位图，平面构图，标清人物、场景和机位关系", props.shot.positions, props.shot.action, props.shot.description].filter(Boolean).join("\n");
  if (targetType === "shotImage") return [props.shot.firstFramePrompt, props.shot.description, props.shot.positions, props.shot.expressions].filter(Boolean).join("\n");
  return ["电影故事板参考图，只生成单个镜头画面", props.shot.description, props.shot.positions, props.shot.expressions, props.shot.firstFramePrompt].filter(Boolean).join("\n");
}
function generateVideo() { const model = pickModel(videoModels.value, videoModelKey.value); if (!model) return ElMessage.warning("请选择视频模型"); emit("generateShot", { targetType: "shot", targetId: props.shot.id, mediaType: "video", providerId: model.providerId, modelId: model.modelId, duration: props.shot.duration, workflowId: workflowId.value || undefined, instanceId: instanceId.value || undefined, prompt: commonPrompt.value || undefined, firstFrameAssetId: props.shot.firstFrameLocked ? props.shot.firstFrameAssetId : undefined, referenceAssetIds: artifactReferences(), continueFromPreviousShot: options.value.continueFromPreviousShot }); }
function generateArtifact(targetType: "storyboard" | "shotImage" | "blocking") { const model = pickModel(imageModels.value, imageModelKey.value); if (!model) return ElMessage.warning("请选择图片模型"); emit("generateArtifact", { targetType, targetId: props.shot.id, mediaType: "image", providerId: model.providerId, modelId: model.modelId, prompt: artifactPrompt(targetType), referenceAssetIds: artifactReferences() }); }
async function optimize(mode: "general" | "h3") { const model = pickModel(props.languageModels, promptModelKey.value); if (!model) return ElMessage.warning("请选择提示词优化模型"); optimizing.value = mode; try { const result = await http<{ prompt: string }>({ method: "POST", url: "/api/production/shot/optimizePrompt", data: { directory: props.directory, providerId: model.providerId, modelId: model.modelId, shotId: props.shot.id, mode }, timeout: 5 * 60 * 1000 }); commonPrompt.value = result.prompt; emit("dirty"); } catch (error) { ElMessage.error(error instanceof Error ? error.message : "提示词优化失败"); } finally { optimizing.value = ""; } }
</script>
<style scoped lang="scss">
.shotStudio { display: flex; flex-direction: column; gap: 12px; min-height: 720px; }
.studioHeader, .headerActions, .shotSelector, .cardTitle, .blockTitle, .artifactActions, .takeActions, .generationBar, .imageGenerationBar { display: flex; align-items: center; }
.studioHeader { justify-content: space-between; gap: 14px; padding: 10px 12px; border: 1px solid var(--el-border-color-light); border-radius: 10px; background: var(--el-bg-color-overlay); }
.shotSelector { min-width: 0; gap: 10px; }.shotHeading { display: flex; align-items: center; gap: 8px; white-space: nowrap; }.shotHeading span { color: var(--el-text-color-secondary); font-size: 11px; }.shotHeading strong { font-size: 14px; }.shotSelector > small { overflow: hidden; max-width: 240px; color: var(--el-text-color-secondary); font-size: 10px; text-overflow: ellipsis; white-space: nowrap; }.shotSelect { width: 250px; }.headerActions { flex-shrink: 0; gap: 6px; }
.studioGrid { flex: 1; min-height: 0; display: grid; grid-template-columns: 340px minmax(0, 1fr) 540px; gap: 12px; align-items: start; }
.assetColumn, .promptColumn, .outputColumn { min-width: 0; min-height: 0; border: 1px solid var(--el-border-color-light); border-radius: 11px; background: var(--el-bg-color-overlay); }.assetColumn { display: grid; gap: 10px; padding: 10px; max-height: 760px; overflow: auto; }.infoCard, .artifactCard { padding: 10px; border: 1px solid var(--el-border-color-lighter); border-radius: 9px; background: var(--el-fill-color-lighter); }.cardTitle { justify-content: space-between; gap: 8px; margin-bottom: 9px; }.cardTitle strong { font-size: 11px; }.cardTitle > span { color: var(--el-text-color-secondary); font-size: 9px; }
.infoBlock { margin-top: 8px; padding: 9px; border: 1px solid var(--el-border-color-lighter); border-radius: 7px; background: var(--el-bg-color-overlay); }.blockTitle { justify-content: space-between; margin-bottom: 7px; color: var(--el-text-color-secondary); font-size: 9px; }.blockTitle strong { color: var(--el-text-color-primary); font-size: 10px; }.castRow { display: grid; grid-template-columns: 46px minmax(0, 1fr); gap: 7px; margin-bottom: 8px; }.castThumb, .sceneThumb, .propThumb { display: grid; place-items: center; overflow: hidden; border-radius: 5px; background: var(--el-fill-color); color: var(--el-text-color-placeholder); }.castThumb { width: 46px; height: 38px; }.castThumb img, .sceneThumb img, .propThumb img { width: 100%; height: 100%; object-fit: contain; }.castMain { min-width: 0; padding: 6px 7px; border: 1px solid var(--el-border-color-lighter); border-radius: 5px; background: var(--el-fill-color-light); }.castMain strong, .castMain span, .sceneRow strong, .sceneRow span, .propRow strong, .propRow span { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }.castMain strong, .sceneRow strong, .propRow strong { font-size: 10px; }.castMain span, .sceneRow span, .propRow span { margin-top: 2px; color: var(--el-text-color-secondary); font-size: 8px; }.voiceRow { display: flex; grid-column: 2; align-items: center; gap: 6px; height: 25px; padding: 0 7px; border-radius: 5px; background: var(--el-fill-color-light); color: var(--el-text-color-secondary); font-size: 8px; }.sceneRow { display: grid; grid-template-columns: 86px minmax(0, 1fr); gap: 7px; align-items: center; }.sceneThumb { width: 86px; height: 52px; }.propRow { display: grid; grid-template-columns: 40px minmax(0, 1fr); gap: 7px; margin-top: 6px; }.propThumb { width: 40px; height: 32px; }.emptyHint { color: var(--el-text-color-placeholder); font-size: 9px; }
.artifactPreview { display: grid; width: 100%; height: 136px; place-items: center; overflow: hidden; padding: 0; border: 1px dashed var(--el-border-color); border-radius: 7px; background: repeating-conic-gradient(var(--el-fill-color-light) 0 25%, var(--el-fill-color-lighter) 0 50%) 50% / 18px 18px; color: var(--el-text-color-placeholder); cursor: pointer; }.artifactPreview.active { border-color: var(--el-color-primary); }.artifactPreview img { width: 100%; height: 100%; object-fit: contain; }.artifactPreview span { display: grid; place-items: center; gap: 5px; font-size: 9px; }.artifactActions { justify-content: space-between; gap: 6px; margin-top: 7px; }
.promptColumn { display: flex; flex-direction: column; height: 760px; }.promptColumn > .cardTitle { margin: 0; padding: 12px 14px 0; }.promptScroll { min-height: 0; flex: 1; overflow: auto; padding: 12px 14px; }.styleLine { display: flex; align-items: center; gap: 8px; margin-bottom: 10px; color: var(--el-text-color-secondary); font-size: 9px; }.inlineFields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 10px; }.promptBlock { margin-bottom: 12px; padding: 10px; border: 1px solid var(--el-border-color-lighter); border-radius: 8px; background: var(--el-fill-color-lighter); }.promptTitle { display: flex; align-items: center; justify-content: space-between; gap: 9px; margin-bottom: 8px; }.promptTitle > div:first-child { display: grid; gap: 2px; }.promptTitle strong { font-size: 11px; }.promptTitle small { color: var(--el-text-color-secondary); font-size: 9px; }.promptActions { display: flex; gap: 5px; }.generationBar { flex-wrap: wrap; gap: 7px; padding: 10px 12px; border-top: 1px solid var(--el-border-color-lighter); background: var(--el-fill-color-lighter); }.generationBar .el-input { width: 120px; }.videoModel { width: 220px; }.continuationToggle { display: flex; align-items: center; gap: 5px; font-size: 9px; }
.outputColumn { display: flex; flex-direction: column; height: 760px; padding: 11px; }.outputTabs { display: flex; gap: 4px; margin-bottom: 8px; }.outputTabs button, .textButton { height: 27px; padding: 0 8px; border: 1px solid var(--el-border-color-lighter); border-radius: 5px; color: var(--el-text-color-secondary); background: var(--el-fill-color-lighter); font-size: 9px; cursor: pointer; }.outputTabs button.active { border-color: var(--el-color-primary); color: var(--el-color-primary); background: var(--el-color-primary-light-9); }.textButton { border: 0; background: transparent; }.outputPreview { display: grid; min-height: 250px; flex: 1; place-items: center; overflow: hidden; border: 1px dashed var(--el-border-color); border-radius: 8px; background: repeating-conic-gradient(var(--el-fill-color-light) 0 25%, var(--el-fill-color-lighter) 0 50%) 50% / 20px 20px; color: var(--el-text-color-placeholder); text-align: center; }.outputPreview img { width: 100%; height: 100%; object-fit: contain; }.outputPreview > div { display: grid; place-items: center; gap: 7px; }.outputPreview span { color: var(--el-text-color-secondary); font-size: 10px; }.outputPreview small { font-size: 8px; }.imageGenerationBar { gap: 7px; margin-top: 8px; }.imageGenerationBar .el-select { flex: 1; }.takeStrip { margin-top: 10px; padding-top: 10px; border-top: 1px solid var(--el-border-color-lighter); }.takeList { display: grid; max-height: 180px; overflow: auto; gap: 7px; }.takeCard { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 5px; padding: 8px; border: 1px solid var(--el-border-color-lighter); border-radius: 7px; }.takeCard.selected { border-color: var(--el-color-success); background: var(--el-color-success-light-9); }.takeCard strong, .takeCard small { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }.takeCard strong { font-size: 10px; }.takeCard small { margin-top: 2px; color: var(--el-text-color-secondary); font-size: 8px; }.takeCard > small, .takeActions { grid-column: 1 / -1; }.takeActions { display: flex; gap: 5px; }
@media (max-width: 1500px) { .studioGrid { grid-template-columns: 310px minmax(0, 1fr) 420px; } }@media (max-width: 1180px) { .studioGrid { grid-template-columns: 1fr; }.assetColumn, .promptColumn, .outputColumn { height: auto; max-height: none; }.inlineFields { grid-template-columns: 1fr; } }
.castRow { grid-template-columns: 58px minmax(0, 1fr); }
.castThumb { width: 58px; height: 50px; }
.castThumb img, .sceneThumb img, .propThumb img { background: var(--el-bg-color); object-fit: contain; }
.artifactModelCard { display: grid; gap: 6px; padding: 10px; border: 1px solid var(--el-border-color-lighter); border-radius: 9px; background: var(--el-fill-color-lighter); }
.artifactModelCard > span { color: var(--el-text-color-secondary); font-size: 9px; }
.videoPreview { display: grid; min-height: 360px; flex: 1; place-items: center; overflow: hidden; border-radius: 9px; background: repeating-conic-gradient(var(--el-fill-color-light) 0 25%, var(--el-fill-color-lighter) 0 50%) 50% / 20px 20px; }
.videoPreview video { width: 100%; height: 100%; max-height: 560px; object-fit: contain; background: #000; }
.videoPreview > div { display: grid; place-items: center; gap: 7px; color: var(--el-text-color-secondary); text-align: center; }
.videoPreview span { font-size: 11px; }.videoPreview small { color: var(--el-text-color-placeholder); font-size: 8px; }
.selectedVideoMeta { display: grid; gap: 2px; padding: 8px 10px; border-radius: 8px; background: var(--el-fill-color-lighter); font-size: 9px; }.selectedVideoMeta span, .selectedVideoMeta small { overflow: hidden; color: var(--el-text-color-secondary); text-overflow: ellipsis; white-space: nowrap; }
</style>
