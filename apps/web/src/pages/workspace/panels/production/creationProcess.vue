<template>
  <div class="creationProcess">
    <header class="creationHeader">
      <div><p class="eyebrow">AI CREATION RECORD</p><h2>{{ section === "assets" ? "资产创作记录" : "分镜与视频创作记录" }}</h2><p>{{ section === "assets" ? "按角色、场景、道具查看参考图、生成提示词与资产结果。" : "逐个镜头查看参考图、分镜提示词、视频提示词和最终视频片段。" }}</p></div>
      <div class="headerActions"><el-tag v-if="document.creationContext?.source === 'solodramaPack'" type="success" effect="plain">已识别创作包</el-tag><el-button :icon="IconDownload" :loading="downloading" @click="exportRecord">导出 AI 创作记录</el-button></div>
    </header>

    <section class="flowStrip" aria-label="正向创作顺序">
      <span>剧本</span><i>→</i><span>资产参考图</span><i>→</i><span>资产提示词</span><i>→</i><span>分镜参考图</span><i>→</i><span>视频提示词</span><i>→</i><span>视频片段</span>
    </section>

    <section v-if="section === 'assets'" class="assetCreationGrid">
      <article v-for="item in assetItems" :key="`${item.kind}-${item.id}`" class="creationCard">
        <header class="cardHeader"><div><span>{{ assetKindLabel(item.kind) }} · {{ item.id.slice(0, 8) }}</span><h3>{{ item.name }}</h3></div><el-tag size="small" :type="item.confirmed ? 'success' : 'info'">{{ item.confirmed ? '已确认' : '草稿' }}</el-tag></header>
        <div class="assetCreationBody">
          <div class="referenceHero"><img v-if="mainReferenceUrl(item)" :src="mainReferenceUrl(item)" :alt="item.name" /><div v-else class="emptyMedia"><icon-photo :size="30" /><span>暂无参考图</span></div></div>
          <div class="referenceRail"><div v-for="reference in item.referenceImages" :key="reference.id" class="referenceMini"><img v-if="assetUrls[reference.assetId]" :src="assetUrls[reference.assetId]" :alt="item.name" /><span>{{ reference.kind }}</span></div></div>
        </div>
        <div class="assetPromptList">
          <section v-for="(variant, index) in item.variants ?? []" :key="variant.id" class="promptBlock">
            <div class="promptTitle"><strong>{{ variant.name || `变体 ${index + 1}` }}</strong><el-button text size="small" :icon="IconCopy" @click="copyText(variant.prompt)">复制提示词</el-button></div>
            <p>{{ variant.prompt || '未填写提示词' }}</p>
            <div v-if="variant.assetId && assetUrls[variant.assetId]" class="variantOutput"><img :src="assetUrls[variant.assetId]" :alt="variant.name" /><span>生成结果</span></div>
          </section>
          <div v-if="!item.variants?.length" class="emptyPrompt">暂无资产提示词</div>
        </div>
      </article>
    </section>

    <section v-else class="storyboardCreation">
      <div class="storyboardToolbar"><el-select v-model="selectedEpisodeId" filterable><el-option v-for="episode in document.episodes" :key="episode.id" :label="`第${episode.number}集 · ${episode.title || '未命名'}`" :value="episode.id" /></el-select><span>{{ shotRows.length }} 个镜头</span></div>
      <article v-for="row in shotRows" :key="row.shot.id" class="shotCreationCard">
        <header class="shotHeader"><div><span>第 {{ row.episode.number }} 集 · 场 {{ row.scene.number }}</span><h3>镜头 {{ row.shot.number }} · {{ row.shot.title || '未命名镜头' }}</h3></div><el-tag effect="plain">{{ row.shot.duration }} 秒</el-tag></header>
        <div class="shotCreationGrid">
          <section class="shotReferences">
            <div class="boardPreview"><img v-if="shotBoardUrl(row.shot)" :src="shotBoardUrl(row.shot)" :alt="row.shot.title" /><div v-else class="emptyMedia"><icon-photo :size="28" /><span>暂无分镜图</span></div></div>
            <div class="shotReferenceRail"><figure v-for="reference in shotReferences(row)" :key="reference.id"><img v-if="reference.url" :src="reference.url" :alt="reference.name" /><figcaption>{{ reference.name }}</figcaption></figure></div>
          </section>
          <section class="shotPrompts">
            <div class="promptTitle"><strong>分镜提示词</strong><el-button text size="small" :icon="IconCopy" @click="copyText(row.shot.firstFramePrompt)">复制</el-button></div>
            <p class="promptText">{{ row.shot.firstFramePrompt || '未填写分镜提示词' }}</p>
            <div class="promptTitle videoPromptTitle"><strong>视频提示词</strong><el-button text size="small" :icon="IconCopy" @click="copyText(selectedTake(row.shot)?.prompt || row.shot.h3VideoPrompt || row.shot.videoPrompt)">复制</el-button></div>
            <p class="promptText videoPrompt">{{ selectedTake(row.shot)?.prompt || row.shot.h3VideoPrompt || row.shot.videoPrompt || '未填写视频提示词' }}</p>
          </section>
          <section class="shotVideo">
            <video v-if="shotVideoUrl(row.shot)" :src="shotVideoUrl(row.shot)" controls preload="metadata" />
            <div v-else class="emptyMedia"><icon-video :size="30" /><span>暂无视频片段</span></div>
            <small v-if="selectedTake(row.shot)">{{ selectedTake(row.shot)?.providerId }} / {{ selectedTake(row.shot)?.modelId }}</small>
          </section>
        </div>
      </article>
      <el-empty v-if="!shotRows.length" description="当前分集没有镜头创作数据" />
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import axios from "axios";
import { buildVideoGroupTakeByShot, type ProductionCharacter, type ProductionDocument, type ProductionLocation, type ProductionProp, type ProductionScene, type ProductionShot, type ShotTake } from "@solodrama/production";
import { IconCopy, IconDownload, IconPhoto, IconVideo } from "@tabler/icons-vue";
import { ElMessage } from "element-plus";
import { useProductionAssetUrls } from "./useProductionAssetUrls";

type AssetItem = (ProductionCharacter | ProductionLocation | ProductionProp) & { kind: "character" | "location" | "prop" };
const props = defineProps<{ directory: string; document: ProductionDocument; section: "assets" | "storyboard" }>();
const { assetUrls, resetUrls } = useProductionAssetUrls(() => props.directory, () => props.document.assets, ["image", "video"]);
const selectedEpisodeId = ref(props.document.episodes[0]?.id ?? "");
const downloading = ref(false);
const assetItems = computed<AssetItem[]>(() => [
  ...props.document.characters.map(item => ({ ...item, kind: "character" as const })),
  ...props.document.locations.map(item => ({ ...item, kind: "location" as const })),
  ...props.document.props.map(item => ({ ...item, kind: "prop" as const })),
]);
const shotRows = computed(() => props.document.episodes
  .filter(episode => !selectedEpisodeId.value || episode.id === selectedEpisodeId.value)
  .flatMap(episode => episode.scenes.flatMap(scene => scene.shots.map(shot => ({ episode, scene, shot })))));
const videoGroupTakeByShot = computed(() => buildVideoGroupTakeByShot(shotRows.value.map(row => row.shot)));
watch(selectedEpisodeId, () => resetUrls());
watch(() => props.document.episodes.map(episode => episode.id).join("|"), () => {
  if (!props.document.episodes.some(episode => episode.id === selectedEpisodeId.value)) selectedEpisodeId.value = props.document.episodes[0]?.id ?? "";
});
function assetKindLabel(kind: AssetItem["kind"]) { return ({ character: "角色", location: "场景", prop: "道具" })[kind]; }
function mainReferenceUrl(item: AssetItem) { return assetUrls.value[item.masterImageAssetId ?? item.referenceImages[0]?.assetId ?? ""]; }
function shotBoardUrl(shot: ProductionShot) { return shot.storyboardAssetId ? assetUrls.value[shot.storyboardAssetId] : undefined; }
function selectedTake(shot: ProductionShot): ShotTake | undefined { return shot.takes.find(take => take.id === shot.selectedTakeId) ?? shot.takes.find(take => take.outputAssetId) ?? videoGroupTakeByShot.value.get(shot.id); }
function shotVideoUrl(shot: ProductionShot) { const id = selectedTake(shot)?.outputAssetId; return id ? assetUrls.value[id] : undefined; }
function shotReferences(row: { scene: ProductionScene; shot: ProductionShot }) {
  const references: Array<{ id: string; name: string; url?: string }> = [];
  for (const id of row.shot.characterIds) {
    const character = props.document.characters.find(item => item.id === id);
    const assetId = character?.masterImageAssetId ?? character?.referenceImages[0]?.assetId;
    if (character && assetId) references.push({ id: `${id}-reference`, name: character.name, url: assetUrls.value[assetId] });
  }
  const location = row.scene.locationId ? props.document.locations.find(item => item.id === row.scene.locationId) : undefined;
  const locationAssetId = location?.masterImageAssetId ?? location?.referenceImages[0]?.assetId;
  if (location && locationAssetId) references.push({ id: `${location.id}-reference`, name: location.name, url: assetUrls.value[locationAssetId] });
  for (const id of row.shot.propIds) {
    const prop = props.document.props.find(item => item.id === id);
    const assetId = prop?.masterImageAssetId ?? prop?.referenceImages[0]?.assetId;
    if (prop && assetId) references.push({ id: `${id}-reference`, name: prop.name, url: assetUrls.value[assetId] });
  }
  return references.filter(item => item.url);
}
async function copyText(value: string) {
  if (!value.trim()) return ElMessage.warning("没有可复制的提示词");
  try { await navigator.clipboard.writeText(value); ElMessage.success("提示词已复制"); }
  catch { ElMessage.error("复制失败"); }
}
async function exportRecord() {
  downloading.value = true;
  try {
    const response = await axios.get<Blob>("/api/production/creation/export", {
      params: { directory: props.directory }, responseType: "blob",
      headers: { "x-solodrama-workspace": "1" }, timeout: 30 * 60 * 1000,
    });
    const disposition = String(response.headers["content-disposition"] ?? "");
    const match = /filename\*=UTF-8''([^;]+)/i.exec(disposition);
    const filename = match ? decodeURIComponent(match[1]!) : "AI创作记录.zip";
    const url = URL.createObjectURL(response.data);
    const anchor = document.createElement("a");
    anchor.href = url; anchor.download = filename; anchor.click();
    URL.revokeObjectURL(url);
    ElMessage.success("AI 创作记录已导出");
  } catch (cause) { ElMessage.error(cause instanceof Error ? cause.message : "创作记录导出失败"); }
  finally { downloading.value = false; }
}
</script>

<style scoped lang="scss">
.creationProcess { display: grid; gap: 14px; padding-bottom: 24px; }
.creationHeader, .flowStrip, .creationCard, .shotCreationCard { border: 1px solid var(--el-border-color-light); border-radius: 15px; background: var(--el-bg-color-overlay); }
.creationHeader { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 17px 19px; }.creationHeader p, .creationHeader h2 { margin: 0; }.creationHeader .eyebrow { color: var(--el-color-primary); font-size: 9px; font-weight: 700; letter-spacing: .14em; }.creationHeader h2 { margin-top: 4px; font-size: 20px; }.creationHeader div > p:last-child { margin-top: 5px; color: var(--el-text-color-secondary); font-size: 11px; }.headerActions { display: flex; gap: 7px; }
.flowStrip { display: flex; align-items: center; justify-content: center; gap: 8px; padding: 10px 14px; color: var(--el-text-color-secondary); font-size: 10px; overflow-x: auto; }.flowStrip span { padding: 4px 8px; border-radius: 6px; background: var(--el-fill-color-lighter); white-space: nowrap; }.flowStrip i { color: var(--el-color-primary); font-style: normal; }
.assetCreationGrid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }.creationCard { overflow: hidden; }.cardHeader, .shotHeader { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 13px 15px; border-bottom: 1px solid var(--el-border-color-lighter); }.cardHeader span, .shotHeader span { color: var(--el-color-primary); font-size: 9px; }.cardHeader h3, .shotHeader h3 { margin: 3px 0 0; font-size: 15px; }
.assetCreationBody { display: grid; grid-template-columns: minmax(240px, 1fr) 68px; gap: 9px; padding: 12px; border-bottom: 1px solid var(--el-border-color-lighter); }.referenceHero { display: grid; min-height: 220px; place-items: center; overflow: hidden; border-radius: 10px; background: var(--el-fill-color-lighter); }.referenceHero img { width: 100%; height: 100%; max-height: 320px; object-fit: contain; }.referenceRail { display: grid; align-content: start; gap: 5px; max-height: 320px; overflow: auto; }.referenceMini { overflow: hidden; border-radius: 6px; background: var(--el-fill-color-lighter); }.referenceMini img { width: 100%; aspect-ratio: 1; object-fit: contain; }.referenceMini span { display: block; padding: 2px 4px; color: var(--el-text-color-secondary); font-size: 8px; text-align: center; }
.assetPromptList { display: grid; gap: 1px; background: var(--el-border-color-lighter); }.promptBlock { padding: 12px 15px; background: var(--el-bg-color-overlay); }.promptTitle { display: flex; align-items: center; justify-content: space-between; gap: 8px; }.promptBlock p { max-height: 220px; overflow: auto; margin: 8px 0 0; color: var(--el-text-color-regular); font: 10px/1.7 ui-monospace, SFMono-Regular, Consolas, monospace; white-space: pre-wrap; }.variantOutput { display: grid; grid-template-columns: 72px minmax(0, 1fr); align-items: center; gap: 8px; margin-top: 9px; color: var(--el-color-success); font-size: 10px; }.variantOutput img { width: 72px; height: 72px; object-fit: contain; border-radius: 7px; background: var(--el-fill-color-lighter); }.emptyPrompt { padding: 18px; background: var(--el-bg-color-overlay); color: var(--el-text-color-secondary); font-size: 11px; text-align: center; }
.emptyMedia { display: grid; width: 100%; min-height: 150px; place-items: center; align-content: center; gap: 7px; color: var(--el-text-color-placeholder); font-size: 10px; }
.storyboardCreation { display: grid; gap: 12px; }.storyboardToolbar { display: flex; align-items: center; gap: 10px; }.storyboardToolbar .el-select { width: 260px; }.storyboardToolbar span { color: var(--el-text-color-secondary); font-size: 11px; }.shotCreationCard { overflow: hidden; }.shotCreationGrid { display: grid; grid-template-columns: minmax(280px, .9fr) minmax(320px, 1.1fr) minmax(300px, .9fr); gap: 12px; padding: 12px; }.shotReferences { display: grid; gap: 8px; }.boardPreview { display: grid; min-height: 300px; place-items: center; overflow: hidden; border-radius: 10px; background: var(--el-fill-color-lighter); }.boardPreview img { width: 100%; height: 100%; max-height: 420px; object-fit: contain; }.shotReferenceRail { display: flex; gap: 6px; overflow-x: auto; }.shotReferenceRail figure { width: 72px; flex: 0 0 72px; margin: 0; }.shotReferenceRail img { width: 72px; height: 72px; object-fit: contain; border-radius: 7px; background: var(--el-fill-color-lighter); }.shotReferenceRail figcaption { overflow: hidden; margin-top: 3px; color: var(--el-text-color-secondary); font-size: 8px; text-overflow: ellipsis; white-space: nowrap; }
.shotPrompts { min-width: 0; padding: 11px; border-radius: 10px; background: var(--el-fill-color-lighter); }.promptText { max-height: 330px; overflow: auto; margin: 7px 0 12px; color: var(--el-text-color-regular); font: 10px/1.7 ui-monospace, SFMono-Regular, Consolas, monospace; white-space: pre-wrap; }.videoPromptTitle { padding-top: 10px; border-top: 1px solid var(--el-border-color-lighter); }.videoPrompt { margin-bottom: 0; }.shotVideo { display: grid; min-height: 300px; align-content: center; gap: 7px; }.shotVideo video { width: 100%; max-height: 420px; border-radius: 10px; background: #000; }.shotVideo small { overflow: hidden; color: var(--el-text-color-secondary); font-size: 9px; text-overflow: ellipsis; white-space: nowrap; }
@media (max-width: 1200px) { .assetCreationGrid { grid-template-columns: 1fr; }.shotCreationGrid { grid-template-columns: 1fr 1fr; }.shotVideo { grid-column: 1 / -1; }.shotVideo video { max-height: 520px; } }
@media (max-width: 760px) { .creationHeader { align-items: flex-start; flex-direction: column; }.flowStrip { justify-content: flex-start; }.assetCreationBody, .shotCreationGrid { grid-template-columns: 1fr; }.referenceRail { grid-template-columns: repeat(5, 1fr); }.shotVideo { grid-column: auto; } }
</style>
