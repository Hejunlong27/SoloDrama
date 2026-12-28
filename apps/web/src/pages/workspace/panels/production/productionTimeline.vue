<template>
  <div class="timelineWorkspace">
    <section class="workspaceCard timelineStudioCard">
      <div class="timelineHead">
        <div><p class="eyebrow">EDITORIAL TIMELINE</p><h2>画面 · 字幕 · 音频</h2><p>{{ document.output.aspectRatio === "16:9" ? "横屏短剧" : "竖屏短剧" }} · {{ document.output.width }}×{{ document.output.height }} · {{ document.output.fps }}fps</p></div>
        <div class="headActions"><el-button @click="emit('addSubtitle')">从镜头对白加字幕</el-button><el-button :loading="rebuilding" @click="previewRebuild">重建视频轨</el-button><el-button @click="emit('sync')">同步任务</el-button></div>
      </div>
      <div class="previewArea" :class="document.output.aspectRatio === '16:9' ? 'horizontal' : 'vertical'">
        <div class="previewFrame" :class="{ hasVideo: !!previewUrl }" :style="{ aspectRatio: `${document.output.width} / ${document.output.height}` }">
          <video v-if="previewUrl" ref="videoRef" :key="selectedItem?.id" :src="previewUrl" controls preload="metadata" @play="playing = true" @pause="playing = false" />
          <div v-else class="previewEmpty"><icon-video :size="42" /><strong>选择时间轴片段预览</strong><span>画面、字幕和音频共用这条时间线</span></div>
          <div v-if="document.output.subtitle.enabled && previewSubtitle" class="subtitleOverlay" :style="subtitleStyle">{{ previewSubtitle.text }}</div>
        </div>
      </div>
      <div class="transport">
        <el-button circle :icon="playing ? IconPlayerPause : IconPlayerPlay" @click="togglePlayback" />
        <strong>{{ formatTime(selectedItem?.start || 0) }} / {{ formatTime(totalDuration) }}</strong>
        <span>{{ videoItems.length }} 画面 · {{ subtitleItems.length }} 字幕 · {{ audioItems.length }} 音频</span>
        <div class="composer"><el-select v-model="assetKind"><el-option label="画面片段" value="remotion" /><el-option label="旁白 / 音频" value="audio" /></el-select><el-select v-model="assetId" filterable placeholder="选择已登记素材"><el-option v-for="asset in addableAssets" :key="asset.id" :label="asset.name || asset.path" :value="asset.id" /></el-select><el-button :disabled="!assetId" @click="addAsset">加入轨道</el-button></div>
      </div>
      <div class="editor">
        <div class="ruler"><span v-for="tick in ticks" :key="tick" :style="{ left: `${tick}%` }">{{ formatTime(totalDuration * tick / 100) }}</span></div>
        <div class="lane"><div class="laneLabel">画面</div><div class="laneContent"><button v-for="item in videoItems" :key="item.id" class="clip" :class="{ active: item.id === selectedItem?.id }" :style="itemStyle(item)" @click="selectedItemId = item.id"><strong>{{ item.assetId ? assetName(item.assetId) : "画面片段" }}</strong><small>{{ formatTime(item.duration) }}</small></button></div></div>
        <div class="lane subtitleLane"><div class="laneLabel">字幕</div><div class="laneContent"><button v-for="item in subtitleItems" :key="item.id" class="clip subtitleClip" :class="{ active: item.id === selectedItem?.id }" :style="itemStyle(item)" @click="selectedItemId = item.id">{{ item.text || "空字幕" }}</button></div></div>
        <div class="lane audioLane"><div class="laneLabel">音频</div><div class="laneContent"><button v-for="item in audioItems" :key="item.id" class="clip audioClip" :class="{ active: item.id === selectedItem?.id }" :style="itemStyle(item)" @click="selectedItemId = item.id"><span class="wave" /><strong>{{ kindLabel(item.kind) }}</strong><small>{{ item.assetId ? assetName(item.assetId) : "音频片段" }}</small></button></div></div>
        <el-empty v-if="!document.timeline.length" description="同步正式 Take 后在这里编排画面、字幕和音频" :imageSize="60" />
      </div>
    </section>
    <aside class="workspaceCard inspector">
      <section><div class="sectionTitle"><div><h3>字幕预设</h3><span>作用于预览和字幕轨</span></div><el-switch v-model="document.output.subtitle.enabled" @change="emit('dirty')" /></div><div class="presetButtons"><button :class="{ active: document.output.subtitle.preset === 'tiktok' }" @click="applyPreset('tiktok')"><strong>TikTok</strong><span>粗体白字 · 居中安全区</span></button><button :class="{ active: document.output.subtitle.preset === 'hongguo' }" @click="applyPreset('hongguo')"><strong>红果</strong><span>高对比描边 · 下方留白</span></button></div><el-form labelPosition="top" class="subtitleForm"><el-form-item label="字体"><el-select v-model="document.output.subtitle.fontFamily" @change="emit('dirty')"><el-option label="思源黑体" value="思源黑体" /><el-option label="阿里巴巴普惠体" value="阿里巴巴普惠体" /><el-option label="宋体" value="宋体" /></el-select></el-form-item><el-form-item label="字号"><el-input-number v-model="document.output.subtitle.fontSize" :min="16" :max="120" /></el-form-item><el-form-item label="文字颜色"><el-color-picker v-model="document.output.subtitle.textColor" @change="emit('dirty')" /></el-form-item><el-form-item label="描边颜色"><el-color-picker v-model="document.output.subtitle.strokeColor" @change="emit('dirty')" /></el-form-item><el-form-item label="安全区"><el-slider v-model="document.output.subtitle.safeArea" :min="0" :max="0.4" :step="0.01" /></el-form-item></el-form></section>
      <section v-if="selectedItem"><div class="sectionTitle"><div><h3>片段属性</h3><span>{{ kindLabel(selectedItem.kind) }}</span></div><el-button text type="danger" @click="removeItem(selectedItem.id)">移除</el-button></div><el-form labelPosition="top"><div class="inlineFields"><el-form-item label="开始"><el-input-number v-model="selectedItem.start" :min="0" :step="0.1" @change="markItemModified(selectedItem)" @input="markItemModified(selectedItem)" /></el-form-item><el-form-item label="时长"><el-input-number v-model="selectedItem.duration" :min="0.1" :step="0.1" @change="markItemModified(selectedItem)" @input="markItemModified(selectedItem)" /></el-form-item></div><el-form-item v-if="selectedItem.kind === 'subtitle'" label="字幕文本"><el-input v-model="selectedItem.text" type="textarea" :rows="5" @input="markItemModified(selectedItem)" /></el-form-item></el-form></section>
      <section><div class="sectionTitle"><div><h3>输出规格</h3><span>{{ document.output.aspectRatio === "16:9" ? "横屏" : "竖屏" }}</span></div></div><div class="formatButtons"><button :class="{ active: document.output.aspectRatio === '9:16' }" @click="setAspect('9:16')">竖屏 9:16</button><button :class="{ active: document.output.aspectRatio === '16:9' }" @click="setAspect('16:9')">横屏 16:9</button></div><el-form labelPosition="top"><el-form-item label="分辨率"><el-input v-model="outputSize" /></el-form-item><el-form-item label="帧率"><el-input-number v-model="document.output.fps" :min="1" :max="120" /></el-form-item><el-form-item label="输出文件名"><el-input v-model="exportPath" /></el-form-item></el-form></section>
      <section><div class="sectionTitle"><div><h3>音乐与音效</h3><span>生成后加入音频轨</span></div></div><div class="soundCreate"><el-select v-model="soundKind"><el-option label="背景音乐" value="music" /><el-option label="音效" value="sfx" /></el-select><el-input v-model="soundPrompt" placeholder="描述音乐或音效" /><el-button :loading="generating" @click="emit('generateSound', { kind: soundKind, prompt: soundPrompt })">生成音频</el-button></div></section>
      <section class="exportSection"><el-button class="wideButton" type="primary" :loading="exporting" @click="emit('exportMovie', exportPath)">生成交付成片（进入审批）</el-button><el-button class="wideButton" :loading="exporting" @click="emit('exportRoughCut', exportPath)">导出粗剪</el-button><el-button class="wideButton" :loading="exportingDraft" @click="emit('exportDraft', exportPath)">导出剪映草稿</el-button><p v-if="exportResult">{{ exportResult.mode === 'draft' ? "粗剪" : "交付成片" }}已生成，待提审与交付审核 {{ exportResult.outputPath }}</p><p v-if="jianyingResult">草稿已生成 {{ jianyingResult.draftPath }}</p></section>
      <div class="stats"><div><strong>{{ shotCount }}</strong><span>镜头</span></div><div><strong>{{ takeCount }}</strong><span>Take</span></div><div><strong>{{ successfulTakeCount }}</strong><span>可用</span></div><div><strong>{{ document.assets.length }}</strong><span>素材</span></div></div>
    </aside>
  </div>
</template>
<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import { IconPlayerPause, IconPlayerPlay, IconVideo } from "@tabler/icons-vue";
import { episodeDeliverablePath, resolveGenerationExecutionStatus, type ProductionDocument, type ProductionTimelineItem, type TimelineRebuildPreview } from "@solodrama/production";
import http from "@/lib/http";
import { useProductionAssetUrls } from "./useProductionAssetUrls";

type ExportResult = { outputPath: string; bytes: number; assetId?: string | null; mode?: "draft" | "formal"; deliveryId?: string; deliveryEffectiveStatus?: string };
type JianyingResult = { draftPath: string };
const props = defineProps<{
  document: ProductionDocument;
  directory: string;
  episodeNumber?: number;
  generating: boolean;
  exporting: boolean;
  exportingDraft: boolean;
  exportResult?: ExportResult;
  jianyingResult?: JianyingResult;
  flushSave?: () => Promise<boolean>;
}>();
const emit = defineEmits<{
  dirty: []; addSubtitle: []; sync: []; generateSound: [payload: { kind: "music" | "sfx"; prompt: string }];
  exportMovie: [path: string]; exportRoughCut: [path: string]; exportDraft: [path: string];
}>();
const { assetUrls } = useProductionAssetUrls(() => props.directory, () => props.document.assets, ["video", "audio", "image"]);
const selectedItemId = ref("");
const playing = ref(false);
const videoRef = ref<HTMLVideoElement>();
const assetKind = ref<"remotion" | "audio">("remotion");
const assetId = ref("");
const rebuilding = ref(false);
type TimelineRebuildResponse = TimelineRebuildPreview & { revision: number; planHash: string };
const soundKind = ref<"music" | "sfx">("music");
const soundPrompt = ref("");
function defaultExportPath() {
  const episode = props.episodeNumber ?? [...props.document.episodes].sort((left, right) => left.number - right.number)[0]?.number ?? 1;
  const extension = props.document.output.format === "mov" ? "mov" : "mp4";
  return episodeDeliverablePath(episode, extension);
}
const exportPath = ref(defaultExportPath());
const defaultOutputPath = computed(defaultExportPath);
const lastDefaultOutputPath = ref("");
watch(defaultOutputPath, value => {
  if (!exportPath.value || exportPath.value === lastDefaultOutputPath.value) exportPath.value = value;
  lastDefaultOutputPath.value = value;
}, { immediate: true });
const ticks = Array.from({ length: 11 }, (_, index) => index * 10);
const sorted = computed(() => [...props.document.timeline].sort((left, right) => left.start - right.start));
const videoItems = computed(() => sorted.value.filter(item => item.kind === "video" || item.kind === "remotion"));
const subtitleItems = computed(() => sorted.value.filter(item => item.kind === "subtitle"));
const audioItems = computed(() => sorted.value.filter(item => item.kind === "audio" || item.kind === "music" || item.kind === "sfx"));
const totalDuration = computed(() => Math.max(1, ...sorted.value.map(item => item.start + item.duration)));
const selectedItem = computed(() => sorted.value.find(item => item.id === selectedItemId.value) ?? videoItems.value[0] ?? subtitleItems.value[0]);
const previewAsset = computed(() => selectedItem.value?.assetId ? props.document.assets.find(asset => asset.id === selectedItem.value?.assetId) : undefined);
const previewUrl = computed(() => previewAsset.value?.type === "video" ? assetUrls.value[previewAsset.value.id] : undefined);
const previewSubtitle = computed(() => subtitleItems.value.find(item => item.id === selectedItem.value?.id)
  ?? subtitleItems.value.find(item => item.start <= (selectedItem.value?.start ?? 0) && item.start + item.duration >= (selectedItem.value?.start ?? 0))
  ?? subtitleItems.value[0]);
const addableAssets = computed(() => props.document.assets.filter(asset => assetKind.value === "remotion" ? asset.type === "video" : asset.type === "audio"));
const shotCount = computed(() => props.document.episodes.reduce((sum, episode) => sum + episode.scenes.reduce((count, scene) => count + scene.shots.length, 0), 0));
const takeCount = computed(() => props.document.episodes.reduce((sum, episode) => sum + episode.scenes.reduce((count, scene) => count + scene.shots.reduce((shotSum, shot) => shotSum + shot.takes.length, 0), 0), 0));
const successfulTakeCount = computed(() => props.document.episodes.reduce((sum, episode) => sum + episode.scenes.reduce((count, scene) => count + scene.shots.reduce((shotSum, shot) => shotSum + shot.takes.filter(take => resolveGenerationExecutionStatus(take) === "completed").length, 0), 0), 0));
const outputSize = computed({ get: () => `${props.document.output.width}x${props.document.output.height}`, set: (value: string) => { const match = /^(\d+)x(\d+)$/i.exec(value.trim()); if (!match) return; props.document.output.width = Number(match[1]); props.document.output.height = Number(match[2]); emit("dirty"); } });
const subtitleStyle = computed(() => ({ fontFamily: props.document.output.subtitle.fontFamily, fontSize: `${props.document.output.subtitle.fontSize}px`, color: props.document.output.subtitle.textColor, WebkitTextStroke: `2px ${props.document.output.subtitle.strokeColor}`, bottom: `${props.document.output.subtitle.safeArea * 100}%` }));
watch(sorted, items => { if (!items.some(item => item.id === selectedItemId.value)) selectedItemId.value = items[0]?.id ?? ""; }, { immediate: true });
function formatTime(value: number) { const total = Math.max(0, value); const minutes = Math.floor(total / 60); const seconds = Math.floor(total % 60); return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${Math.floor((total % 1) * 10)}`; }
function kindLabel(kind: string) { return ({ video: "画面", audio: "旁白", subtitle: "字幕", music: "音乐", sfx: "音效", remotion: "画面" } as Record<string, string>)[kind] ?? kind; }
function assetName(id: string) { return props.document.assets.find(asset => asset.id === id)?.name || "未命名素材"; }
function itemStyle(item: ProductionTimelineItem) { return { left: `${item.start / totalDuration.value * 100}%`, width: `${Math.max(item.duration / totalDuration.value * 100, 2.5)}%` }; }
function togglePlayback() { const video = videoRef.value; if (!video) return; if (video.paused) void video.play(); else video.pause(); }
function markItemModified(item?: ProductionTimelineItem) { if (!item) return; item.userModified = true; item.origin ??= "manual"; emit("dirty"); }
function addAsset() { const asset = props.document.assets.find(item => item.id === assetId.value); if (!asset) return; const expected = assetKind.value === "remotion" ? "video" : "audio"; if (asset.type !== expected) return ElMessage.warning("素材类型与轨道不一致"); const duration = Number(asset.metadata?.duration); props.document.timeline.push({ id: crypto.randomUUID(), kind: assetKind.value, assetId: asset.id, start: totalDuration.value, duration: Number.isFinite(duration) && duration > 0 ? duration : 5, track: assetKind.value === "remotion" ? "video" : "narration", volume: 1, muted: false, transition: "cut", origin: "manual", userModified: true }); assetId.value = ""; emit("dirty"); }
function removeItem(id: string) { props.document.timeline = props.document.timeline.filter(item => item.id !== id); emit("dirty"); }
async function previewRebuild() {
  if (rebuilding.value) return;
  rebuilding.value = true;
  try {
    if (props.flushSave && !await props.flushSave()) return;
    await nextTick();
    const preview = await http<TimelineRebuildResponse>({ method: "GET", url: "/api/production/timeline/rebuild/preview", params: { directory: props.directory }, timeout: 30000 });
    if (preview.blockers.length) {
      ElMessage.warning(preview.blockers.map(item => item.message).join("；"));
      return;
    }
    if (!preview.additions.length && !preview.updates.length && !preview.removals.length) {
      ElMessage.info(`没有需要重建的自动视频轨；已保留 ${preview.preservedCount} 条人工或未知条目`);
      return;
    }
    const confirmed = await ElMessageBox.confirm(
      `将新增 ${preview.additions.length} 条、更新 ${preview.updates.length} 条、移除 ${preview.removals.length} 条自动视频轨，并保留 ${preview.preservedCount} 条人工或未知条目。确认后才会写入 Production。`,
      "重建视频轨",
      { confirmButtonText: "确认重建", cancelButtonText: "取消", type: "warning" },
    ).then(() => true).catch(() => false);
    if (!confirmed) return;
    const document = await http<ProductionDocument>({ method: "POST", url: "/api/production/timeline/rebuild/apply", data: {
      directory: props.directory, expectedRevision: preview.revision, planHash: preview.planHash, confirmed: true,
    }, timeout: 30000 });
    Object.assign(props.document, document);
    ElMessage.success("视频轨已按已选 Take 重建");
  } catch (cause) {
    ElMessage.error(cause instanceof Error ? cause.message : "重建视频轨失败");
  } finally {
    rebuilding.value = false;
  }
}function applyPreset(preset: "tiktok" | "hongguo") { const subtitle = props.document.output.subtitle; subtitle.preset = preset; if (preset === "tiktok") Object.assign(subtitle, { fontFamily: "思源黑体", fontSize: 42, textColor: "#FFFFFF", strokeColor: "#111111", backgroundColor: "transparent", safeArea: 0.12 }); else Object.assign(subtitle, { fontFamily: "阿里巴巴普惠体", fontSize: 46, textColor: "#FFF4D6", strokeColor: "#3A1111", backgroundColor: "transparent", safeArea: 0.16 }); emit("dirty"); }
function setAspect(value: "9:16" | "16:9") { props.document.output.aspectRatio = value; if (value === "16:9") [props.document.output.width, props.document.output.height] = [1920, 1080]; else [props.document.output.width, props.document.output.height] = [1080, 1920]; emit("dirty"); }
</script>
<style scoped lang="scss">
.timelineWorkspace { display: grid; grid-template-columns: minmax(0, 1fr) 320px; gap: 14px; align-items: start; }.timelineStudioCard, .inspector { min-width: 0; padding: 14px; }.timelineHead, .sectionTitle, .transport { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }.timelineHead h2, .timelineHead p { margin: 0; }.timelineHead h2 { margin-top: 4px; font-size: 20px; }.timelineHead p { margin-top: 5px; color: var(--el-text-color-secondary); font-size: 12px; }.eyebrow { color: var(--el-color-primary); font-size: 10px; letter-spacing: .14em; }.headActions, .composer, .formatButtons, .presetButtons { display: flex; gap: 7px; }
.previewArea { display: grid; min-height: 420px; place-items: center; margin-top: 12px; padding: 18px; border-radius: 14px; background: #050505; }.previewFrame { position: relative; height: 100%; max-height: 560px; overflow: hidden; border-radius: 8px; background: #000; }.previewArea.vertical .previewFrame { width: min(360px, 100%); }.previewArea.horizontal .previewFrame { width: min(820px, 100%); }.previewFrame video { width: 100%; height: 100%; object-fit: contain; background: #000; }.previewEmpty { display: grid; width: 100%; height: 100%; min-height: 420px; place-items: center; align-content: center; gap: 9px; color: #8d8d8d; text-align: center; }.previewEmpty strong { color: #d7d7d7; font-size: 15px; }.previewEmpty span { font-size: 12px; }.subtitleOverlay { position: absolute; left: 8%; right: 8%; transform: translateY(50%); padding: 6px 10px; text-align: center; line-height: 1.35; text-shadow: 0 2px 3px #000; }
.transport { align-items: center; margin-top: 10px; }.transport > strong { font: 600 13px/1 ui-monospace, monospace; }.transport > span { color: var(--el-text-color-secondary); font-size: 11px; }.composer { margin-left: auto; align-items: center; }.composer :deep(.el-select:first-child) { width: 120px; }.composer :deep(.el-select:nth-child(2)) { width: 190px; }
.editor { position: relative; min-height: 260px; margin-top: 12px; padding: 24px 0 0; overflow-x: auto; border-radius: 12px; background: #101114; }.ruler { position: relative; height: 22px; margin: 0 12px; border-bottom: 1px solid #2b2d33; }.ruler span { position: absolute; top: 0; color: #777; font: 9px/1 ui-monospace, monospace; transform: translateX(-50%); }.lane { display: grid; grid-template-columns: 56px minmax(760px, 1fr); min-height: 58px; border-bottom: 1px solid #24262b; }.laneLabel { display: grid; place-items: center; color: #888; background: #15161a; font-size: 11px; }.laneContent { position: relative; margin: 6px 10px; border-radius: 7px; background: #17191e; }.clip { position: absolute; top: 4px; bottom: 4px; display: grid; min-width: 28px; align-content: center; gap: 2px; overflow: hidden; padding: 5px 7px; border: 1px solid #3c4655; border-radius: 7px; color: #dce5ef; background: #253141; text-align: left; cursor: pointer; }.clip.active { border-color: var(--el-color-primary); box-shadow: 0 0 0 1px var(--el-color-primary) inset; }.clip strong, .clip small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }.clip strong { font-size: 11px; }.clip small { color: #aab5c2; font-size: 9px; }.subtitleClip { border-color: #6d5523; background: #3a301c; color: #f5d98f; }.audioClip { border-color: #24533d; background: #173326; color: #9de1bd; }.wave { position: absolute; inset: 6px; opacity: .22; background: repeating-linear-gradient(90deg, #9de1bd 0 2px, transparent 2px 7px); }
.inspector { display: grid; gap: 12px; }.inspector section { display: grid; gap: 9px; padding-bottom: 12px; border-bottom: 1px solid var(--el-border-color-lighter); }.sectionTitle h3, .sectionTitle span { margin: 0; }.sectionTitle h3 { font-size: 14px; }.sectionTitle span { color: var(--el-text-color-secondary); font-size: 10px; }.presetButtons button, .formatButtons button { display: grid; flex: 1; gap: 3px; padding: 9px; border: 1px solid var(--el-border-color-light); border-radius: 9px; color: inherit; background: var(--el-fill-color-lighter); text-align: left; cursor: pointer; }.presetButtons button.active, .formatButtons button.active { border-color: var(--el-color-primary); color: var(--el-color-primary); background: var(--el-color-primary-light-9); }.presetButtons strong { font-size: 12px; }.presetButtons span { color: var(--el-text-color-secondary); font-size: 9px; }.subtitleForm { display: grid; grid-template-columns: 1fr 1fr; gap: 0 8px; }.inlineFields { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }.soundCreate { display: grid; gap: 7px; }.wideButton { width: 100%; margin: 0; }.exportSection p { margin: 0; color: var(--el-text-color-secondary); font-size: 11px; overflow-wrap: anywhere; }.stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 5px; }.stats div { display: grid; place-items: center; gap: 2px; padding: 7px 3px; border-radius: 8px; background: var(--el-fill-color-lighter); }.stats strong { font-size: 14px; }.stats span { color: var(--el-text-color-secondary); font-size: 9px; }
@media (max-width: 1180px) { .timelineWorkspace { grid-template-columns: 1fr; }.inspector { grid-template-columns: repeat(2, minmax(0, 1fr)); } }

.timelineWorkspace .previewArea { border: 1px solid var(--studio-border); background: var(--studio-surface-muted); }
.timelineWorkspace .previewFrame { background: #111319; box-shadow: 0 10px 26px rgb(31 43 64 / 14%); }
.timelineWorkspace .previewEmpty { color: var(--studio-text-muted); }
.timelineWorkspace .previewEmpty strong { color: var(--studio-text); }
.timelineWorkspace .editor { border: 1px solid var(--studio-border); background: var(--studio-surface-soft); }
.timelineWorkspace .ruler { border-bottom-color: var(--studio-border); }
.timelineWorkspace .ruler span { color: var(--studio-text-muted); }
.timelineWorkspace .lane { border-bottom-color: var(--studio-border-soft); }
.timelineWorkspace .laneLabel { color: var(--studio-text-muted); background: var(--studio-surface-muted); }
.timelineWorkspace .laneContent { border: 1px solid var(--studio-border-soft); background: var(--studio-surface); }
.timelineWorkspace .clip { border-color: color-mix(in srgb, var(--el-color-primary) 28%, var(--studio-border)); color: var(--studio-text); background: var(--el-color-primary-light-9); }
.timelineWorkspace .clip small { color: var(--studio-text-muted); }
.timelineWorkspace .clip.active { border-color: var(--el-color-primary); box-shadow: 0 0 0 1px var(--el-color-primary) inset; }
.timelineWorkspace .subtitleClip { border-color: #dfc386; color: #73541a; background: #fbf3e2; }
.timelineWorkspace .audioClip { border-color: #a6d5be; color: #28684d; background: #ebf7f1; }
.timelineWorkspace .wave { background: repeating-linear-gradient(90deg, #4a9c77 0 2px, transparent 2px 7px); opacity: .3; }
.timelineWorkspace .workspaceCard { border-color: var(--studio-border); background: var(--studio-surface); box-shadow: 0 4px 16px rgb(31 43 64 / 4%); }

/* 第二轮验收：压缩预览高度，720px 首屏内直接露出时间轴编辑器。 */
.timelineWorkspace .previewArea { min-height: 300px; padding: 12px; }
.timelineWorkspace .previewEmpty { min-height: 270px; }
.timelineWorkspace .previewArea.vertical .previewFrame,
.timelineWorkspace .previewArea.horizontal .previewFrame { width: auto; height: 330px; max-height: 330px; max-width: 100%; }
.timelineWorkspace .transport { margin-top: 8px; }
.timelineWorkspace .editor { margin-top: 10px; }

/* 修复窄工作区下播放控制与素材选择器互相挤压导致文字竖排。 */
.timelineWorkspace .transport { flex-wrap: wrap; gap: 7px 10px; }
.timelineWorkspace .transport > strong,
.timelineWorkspace .transport > span { white-space: nowrap; }
.timelineWorkspace .transport .composer { flex: 1 1 340px; justify-content: flex-end; min-width: 0; }
.timelineWorkspace .transport .composer :deep(.el-select:first-child) { width: 104px; }
.timelineWorkspace .transport .composer :deep(.el-select:nth-child(2)) { width: min(180px, 100%); }

/* 第三轮审核修复：空态不显示纯黑大块，预览随视口收缩，让时间线轨道更早进入首屏。 */
.timelineWorkspace .previewArea { min-height: 260px; }
.timelineWorkspace .previewFrame:not(.hasVideo) { border: 1px dashed var(--studio-border); background: var(--studio-surface-soft); }
.timelineWorkspace .previewArea.vertical .previewFrame,
.timelineWorkspace .previewArea.horizontal .previewFrame { height: clamp(220px, 34dvh, 320px); max-height: clamp(220px, 34dvh, 320px); }
.timelineWorkspace .previewEmpty { min-height: 220px; }
</style>
