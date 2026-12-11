<template>
  <main class="reviewCapturePage">
    <section v-show="!ready" class="captureStatus" aria-live="polite">
      <strong>{{ statusText }}</strong>
      <p>{{ detailText }}</p>
      <div v-if="progressTotal" class="progressTrack"><i :style="{ width: `${Math.round(progressCurrent / progressTotal * 100)}%` }" /></div>
      <small>{{ progressCurrent }} / {{ progressTotal }}</small>
    </section>

    <section ref="captureRoot" class="captureFrame" :data-review-capture-item-ready="ready ? 'true' : 'false'">
      <header class="captureHeader">
        <div>
          <p class="eyebrow">SOLO STUDIO · AI CREATION RECORD</p>
          <h1>{{ projectName || "短剧提审取证" }}</h1>
        </div>
        <div class="captureMeta">
          <span>{{ currentLabel }}</span>
          <time>{{ new Date().toLocaleString("zh-CN", { hour12: false }) }}</time>
        </div>
      </header>

      <div v-if="currentKind === 'ai' && currentAi" class="captureBody">
        <template v-if="currentAi.kind === 'script'">
          <section class="sectionHead">
            <div><span>WORKBENCH · SCRIPT</span><h2>{{ currentAi.title }}</h2></div>
            <b>{{ currentEpisode ? `${currentEpisode.scenes.length} 场 · ${currentScript.length.toLocaleString()} 字` : "" }}</b>
          </section>
          <article class="scriptPaper">
            <div class="paperHead"><span>第{{ currentEpisode?.number }}集</span><strong>{{ currentEpisode?.title || "剧本正文" }}</strong></div>
            <pre>{{ currentScript }}</pre>
          </article>
        </template>

        <template v-else-if="currentAi.kind === 'storyboard'">
          <section class="sectionHead">
            <div><span>WORKBENCH · STORYBOARD</span><h2>{{ currentAi.title }}</h2></div>
            <b>{{ currentShots.length }} 个镜头</b>
          </section>
          <div class="storyboardGrid" :class="{ singleShot: currentShots.length === 1 }">
            <article v-for="shot in currentShots" :key="shot.id" class="shotCard">
              <header><div><span>SHOT {{ String(shot.number).padStart(2, "0") }}</span><h3>{{ shot.title || "未命名镜头" }}</h3></div><b>{{ shot.duration }}s</b></header>
              <div class="shotContent">
                <div class="shotImage">
                  <img v-if="imageUrl(primaryShotAssetId(shot))" :data-capture-image="primaryShotAssetId(shot)" :src="imageUrl(primaryShotAssetId(shot))" alt="" />
                  <p v-else>没有可展示的分镜图</p>
                </div>
                <div class="promptColumn">
                  <section><span>分镜提示词</span><p>{{ shot.firstFramePrompt || "未填写" }}</p></section>
                  <section><span>视频提示词</span><p>{{ shot.h3VideoPrompt || shot.videoPrompt || "未填写" }}</p></section>
                  <section v-if="shot.dialogue"><span>对白</span><p>{{ shot.dialogue }}</p></section>
                </div>
              </div>
            </article>
          </div>
        </template>

        <template v-else>
          <section class="sectionHead">
            <div><span>WORKBENCH · ASSET GENERATION</span><h2>{{ currentAi.title }}</h2></div>
            <b>{{ currentEntityKindLabel }} · {{ currentEntity?.confirmed ? "已确认" : "草稿" }}</b>
          </section>
          <div class="assetGrid">
            <section class="assetVisual">
              <div class="heroImage">
                <img v-if="imageUrl(primaryEntityAssetId())" :data-capture-image="primaryEntityAssetId()" :src="imageUrl(primaryEntityAssetId())" alt="" />
                <p v-else>没有可展示的生成图</p>
              </div>
              <div class="referenceRail">
                <figure v-for="assetId in currentAi.assetIds.slice(0, 5)" :key="assetId">
                  <img v-if="imageUrl(assetId)" :data-capture-image="assetId" :src="imageUrl(assetId)" alt="" />
                </figure>
              </div>
            </section>
            <section class="assetInfo">
              <div class="assetDescription">
                <span>实体说明</span>
                <p>{{ currentEntity?.description || "未填写实体说明" }}</p>
              </div>
              <article v-for="(variant, index) in currentVariants" :key="`${variant.name}-${index}`" class="promptBlock">
                <header><span>生成提示词 · {{ variant.name || `变体 ${index + 1}` }}</span><b>{{ variant.confirmed ? "已确认" : "草稿" }}</b></header>
                <p>{{ variant.prompt || "未填写提示词" }}</p>
                <div v-if="variant.assetId && imageUrl(variant.assetId)" class="variantResult">
                  <img :data-capture-image="variant.assetId" :src="imageUrl(variant.assetId)" alt="" />
                  <span>生成结果</span>
                </div>
              </article>
            </section>
          </div>
        </template>
      </div>

      <div v-else-if="currentKind === 'rawInfo' && currentRaw" class="captureBody rawInfoBody">
        <section class="sectionHead">
          <div><span>WORKBENCH · SOURCE FILE INFORMATION</span><h2>{{ currentRaw.title }}</h2></div>
          <b>{{ currentRaw.files.length }} 个文件</b>
        </section>
        <div class="fileTable" :class="{ singleFile: currentRaw.files.length === 1 }">
          <article v-for="file in currentRaw.files" :key="file.path" class="fileRow">
            <div class="filePreview" :class="{ noPreview: !file.previewAssetId || !imageUrl(file.previewAssetId) }">
              <img v-if="file.previewAssetId && imageUrl(file.previewAssetId)" :data-capture-image="file.previewAssetId" :src="imageUrl(file.previewAssetId)" alt="" />
              <pre v-else-if="file.previewText" class="fileTextPreview">{{ file.previewText }}</pre>
              <div v-else class="filePlaceholder"><strong>{{ file.kind }}</strong><span>原始文件</span></div>
            </div>
            <div class="fileIdentity">
              <strong>{{ file.name }}</strong>
              <span>{{ file.path }}</span>
              <small>源文件：{{ file.sourcePath }}</small>
            </div>
            <div class="fileFacts">
              <span>{{ formatBytes(file.bytes) }}</span>
              <code>{{ file.sha256.slice(0, 24) }}…</code>
            </div>
          </article>
        </div>
      </div>

      <div v-else class="loadingFrame">
        <h2>正在准备真实工作台内容</h2>
        <p>只有内容加载完成并通过非空白检查后才会保存截图。</p>
      </div>

      <footer class="captureFooter">
        <span>Production revision {{ production?.revision ?? "-" }}</span>
        <span>截图经过文本、图片与像素三重校验</span>
      </footer>
    </section>
  </main>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute } from "vue-router";
import type { ProductionCharacter, ProductionDocument, ProductionLocation, ProductionProp, ProductionShot, ProductionVariant } from "@solodrama/production";
import useWorkspaceFiles from "@/lib/workspaceFiles";

type CaptureAsset = { id: string; path: string; mimeType: string; type: string; label: string };
type AiItem = { id: string; kind: "script" | "character" | "location" | "prop" | "storyboard"; title: string; outputPath: string; episodeId?: string; entityId?: string; shotIds?: string[]; assetIds: string[] };
type RawInfoItem = { id: string; title: string; outputPath: string; files: Array<{ name: string; kind: string; path: string; sourcePath: string; bytes: number; sha256: string; previewAssetId?: string; previewText?: string }> };
type CapturePlan = { version: 1; projectName: string; outputRoot: string; resultPath: string; aiItems: AiItem[]; rawInfoItems: RawInfoItem[]; assets: CaptureAsset[]; generatedAt: string };
type Entity = ProductionCharacter | ProductionLocation | ProductionProp;

const route = useRoute();
const directory = ref("");
const files = useWorkspaceFiles(() => directory.value);
const captureRoot = ref<HTMLElement>();
const production = ref<ProductionDocument>();
const projectName = ref("");
const statusText = ref("REVIEW_CAPTURE_STARTING");
const detailText = ref("正在读取提审取证计划");
const progressCurrent = ref(0);
const progressTotal = ref(1);
const ready = ref(false);
const currentKind = ref<"ai" | "rawInfo">();
const currentAi = ref<AiItem>();
const currentRaw = ref<RawInfoItem>();
const assetUrls = ref<Record<string, string>>({});
const releases: Array<() => void> = [];

const currentLabel = computed(() => currentAi.value?.title || currentRaw.value?.title || "准备取证");
const currentEpisode = computed(() => production.value?.episodes.find(item => item.id === currentAi.value?.episodeId));
const currentScript = computed(() => currentEpisode.value?.script.trim() || "");
const currentShots = computed(() => {
  const shots = production.value?.episodes.flatMap(episode => episode.scenes.flatMap(scene => scene.shots)) ?? [];
  return (currentAi.value?.shotIds ?? []).flatMap(id => shots.find(shot => shot.id === id) ?? []);
});
const currentEntity = computed<Entity | undefined>(() => {
  const document = production.value;
  const item = currentAi.value;
  if (!document || !item?.entityId) return;
  if (item.kind === "character") return document.characters.find(entity => entity.id === item.entityId);
  if (item.kind === "location") return document.locations.find(entity => entity.id === item.entityId);
  if (item.kind === "prop") return document.props.find(entity => entity.id === item.entityId);
});
const currentEntityKindLabel = computed(() => currentAi.value?.kind === "character" ? "角色" : currentAi.value?.kind === "location" ? "场景" : "道具");
const currentVariants = computed<ProductionVariant[]>(() => currentEntity.value?.variants ?? []);

let initialized = false;
watch(() => [route.query.directory, route.query.planPath, route.query.itemId].join("|"), () => { if (initialized) void run(); });
onMounted(() => { initialized = true; void run(); });
onBeforeUnmount(() => { releaseAssets(); });

function imageUrl(assetId?: string) {
  return assetId ? assetUrls.value[assetId] : undefined;
}

function primaryEntityAssetId() {
  return currentAi.value?.assetIds.find(id => Boolean(imageUrl(id)));
}

function primaryShotAssetId(shot: ProductionShot) {
  const ids = [shot.storyboardAssetId, shot.firstFrameAssetId, shot.shotImageAssetId, shot.blockingAssetId].filter((id): id is string => Boolean(id));
  return ids.find(id => Boolean(imageUrl(id)));
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

async function run() {
  ready.value = false;
  progressCurrent.value = 0;
  releaseAssets();
  currentAi.value = undefined;
  currentRaw.value = undefined;
  try {
    const queryDirectory = typeof route.query.directory === "string" ? route.query.directory : "";
    const planPath = typeof route.query.planPath === "string" ? route.query.planPath.replaceAll("\\", "/") : "";
    const itemId = typeof route.query.itemId === "string" ? route.query.itemId : "";
    if (!queryDirectory) throw new Error("缺少工作区目录");
    if (!itemId) throw new Error("缺少取证项目 ID");
    if (!planPath.startsWith(".solodrama/shortDramaReviewPackage/") || !planPath.endsWith("/.capture/plan.json")) throw new Error("取证计划路径无效");
    directory.value = queryDirectory;
    const loadedPlan = await files.readJson<CapturePlan>(planPath);
    const loadedProduction = await files.readJson<ProductionDocument>(".solodrama/production.json");
    production.value = loadedProduction;
    projectName.value = loadedProduction.name || loadedPlan.projectName;
    const ai = loadedPlan.aiItems.find(item => item.id === itemId);
    const raw = loadedPlan.rawInfoItems.find(item => item.id === itemId);
    if (!ai && !raw) throw new Error("取证计划中没有指定项目");
    statusText.value = "REVIEW_CAPTURE_RUNNING";
    detailText.value = "正在加载工作台内容和生成图片";
    currentKind.value = ai ? "ai" : "rawInfo";
    currentAi.value = ai;
    currentRaw.value = raw;
    await nextTick();
    await waitForCaptureStyles();
    await loadAssets(loadedPlan.assets);
    await nextTick();
    await document.fonts.ready;
    if (!captureRoot.value) throw new Error("取证视图尚未加载");
    await waitForImages(captureRoot.value);
    if (ai) await assertItemContent(ai);
    if (raw && !raw.files.length) throw new Error("原始文件信息截图为空");
    await new Promise(resolve => setTimeout(resolve, 180));
    progressCurrent.value = 1;
    ready.value = true;
    statusText.value = "REVIEW_CAPTURE_ITEM_READY";
    detailText.value = "内容、图片和样式已就绪，等待浏览器原生截图";
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    statusText.value = "REVIEW_CAPTURE_ERROR";
    detailText.value = message;
    ready.value = false;
  }
}

async function waitForCaptureStyles() {
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    const style = captureRoot.value ? getComputedStyle(captureRoot.value).getPropertyValue("--reviewCaptureStyle").trim() : "";
    if (style === "ready") return;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error("取证视图样式加载超时，已拒绝保存未完成渲染的截图");
}

function releaseAssets() {
  for (const release of releases) release();
  releases.length = 0;
  assetUrls.value = {};
}

async function loadAssets(assets: CaptureAsset[]) {
  for (const asset of assets) {
    const shared = files.acquireUrl(asset.path, asset.mimeType);
    releases.push(shared.release);
    try {
      assetUrls.value[asset.id] = await shared.url;
    } catch {
      shared.release();
      releases.pop();
    }
  }
}

async function assertItemContent(item: AiItem) {
  if (!captureRoot.value) throw new Error("取证视图尚未加载");
  if (item.kind === "script" && currentScript.value.length < 20) throw new Error(`剧本截图内容为空：${item.title}`);
  if (item.kind === "storyboard" && (!currentShots.value.length || currentShots.value.every(shot => !primaryShotAssetId(shot) && !shot.firstFramePrompt && !shot.videoPrompt))) throw new Error(`分镜截图没有真实图片或提示词：${item.title}`);
  if (["character", "location", "prop"].includes(item.kind) && !primaryEntityAssetId()) throw new Error(`${currentEntityKindLabel.value}截图没有真实生成图：${item.title}`);
  const textLength = captureRoot.value.innerText.replace(/\s+/g, "").length;
  if (textLength < 80) throw new Error(`截图文本内容不足，拒绝保存空白页面：${item.title}`);
}

async function waitForImages(root: HTMLElement) {
  const images = [...root.querySelectorAll("img")];
  if (!images.length) return;
  await Promise.all(images.map(image => {
    if (image.complete && image.naturalWidth > 0) return image.decode().catch(() => {});
    return new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("工作台图片加载超时，已拒绝保存空白截图")), 15000);
      image.addEventListener("load", () => { clearTimeout(timeout); resolve(); }, { once: true });
      image.addEventListener("error", () => { clearTimeout(timeout); reject(new Error("工作台图片加载失败，已拒绝保存空白截图")); }, { once: true });
    });
  }));
}
</script>

<style scoped lang="scss">
.reviewCapturePage { min-height: 100vh; padding: 16px; background: #080b10; color: #edf2f7; }
.captureStatus { position: sticky; top: 0; z-index: 2; display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 4px 18px; align-items: center; margin: 0 auto 14px; padding: 11px 16px; border: 1px solid #26303d; border-radius: 10px; background: #111722f2; backdrop-filter: blur(10px); }
.captureStatus strong { color: #e7ca8b; font: 700 13px/1.4 ui-monospace, Consolas, monospace; }
.captureStatus p { grid-column: 1; margin: 0; color: #aeb9c7; font-size: 12px; }
.captureStatus small { grid-column: 2; grid-row: 1 / span 2; color: #7f8b9c; font: 11px/1.4 ui-monospace, Consolas, monospace; }
.progressTrack { grid-column: 1; height: 3px; overflow: hidden; border-radius: 99px; background: #26303d; }
.progressTrack i { display: block; height: 100%; background: #d7b86e; transition: width .2s ease; }
.captureFrame { --reviewCaptureStyle: ready; position: relative; width: 1440px; height: 900px; margin: 0 auto; overflow: hidden; border: 1px solid #232d3b; border-radius: 16px; background: radial-gradient(circle at 85% 12%, #1d2a3a 0, #0f151e 34%, #0b1017 100%); box-shadow: 0 20px 70px #0008; }
.captureHeader { display: flex; align-items: flex-start; justify-content: space-between; gap: 24px; height: 92px; padding: 24px 30px 18px; border-bottom: 1px solid #ffffff12; }
.eyebrow { margin: 0 0 5px; color: #d8bc7c; font: 700 10px/1.4 ui-monospace, Consolas, monospace; letter-spacing: .16em; }
.captureHeader h1 { margin: 0; color: #f7f1e5; font: 700 23px/1.25 "Microsoft YaHei", "PingFang SC", sans-serif; }
.captureMeta { display: grid; justify-items: end; gap: 5px; color: #8e9aab; font: 11px/1.4 ui-monospace, Consolas, monospace; }
.captureMeta span { padding: 5px 9px; border: 1px solid #ffffff17; border-radius: 999px; color: #dfe7f0; }
.captureBody { height: 748px; padding: 20px 28px 16px; }
.sectionHead { display: flex; align-items: flex-end; justify-content: space-between; gap: 20px; margin-bottom: 14px; }
.sectionHead span { color: #91a1b6; font: 700 9px/1.4 ui-monospace, Consolas, monospace; letter-spacing: .12em; }
.sectionHead h2 { margin: 4px 0 0; color: #fff7e8; font-size: 20px; }
.sectionHead b { color: #d9be83; font: 600 11px/1.4 ui-monospace, Consolas, monospace; }
.scriptPaper { height: 638px; overflow: hidden; padding: 22px 28px; border: 1px solid #ffffff14; border-radius: 12px; background: #111821d9; }
.paperHead { display: flex; align-items: center; gap: 10px; padding-bottom: 12px; border-bottom: 1px solid #ffffff12; }
.paperHead span { color: #d9bd7c; font: 700 10px/1.4 ui-monospace, Consolas, monospace; }
.paperHead strong { font-size: 15px; }
.scriptPaper pre { height: 560px; overflow: hidden; margin: 16px 0 0; color: #d8e1eb; font: 15px/1.85 "Songti SC", "SimSun", serif; white-space: pre-wrap; }
.storyboardGrid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
.shotCard { height: 642px; overflow: hidden; border: 1px solid #ffffff14; border-radius: 12px; background: #111821d9; }
.shotCard header { display: flex; justify-content: space-between; gap: 12px; padding: 12px 14px; border-bottom: 1px solid #ffffff12; }
.shotCard header span { color: #d9bd7c; font: 700 9px/1.4 ui-monospace, Consolas, monospace; }
.shotCard h3 { margin: 3px 0 0; font-size: 14px; }
.shotCard header b { color: #9eacbd; font: 11px/1.4 ui-monospace, Consolas, monospace; }
.shotContent { display: grid; grid-template-rows: 300px minmax(0, 1fr); }
.storyboardGrid.singleShot { grid-template-columns: 1fr; }
.storyboardGrid.singleShot .shotContent { grid-template-rows: 556px; grid-template-columns: 900px minmax(0, 1fr); gap: 12px; padding: 12px; }.storyboardGrid.singleShot .shotImage { margin: 0; }.storyboardGrid.singleShot .promptColumn { padding: 0; }
.shotImage { display: grid; min-height: 0; place-items: center; margin: 12px; overflow: hidden; border-radius: 9px; background: #080c12; }
.shotImage img { width: 100%; height: 100%; object-fit: contain; }
.shotImage p { color: #758295; font-size: 12px; }
.promptColumn { display: grid; align-content: start; gap: 10px; padding: 0 12px 12px; }
.promptColumn section { padding: 10px; border-radius: 8px; background: #ffffff08; }
.promptColumn span, .assetDescription span, .promptBlock header span { color: #d9bd7c; font: 700 9px/1.4 ui-monospace, Consolas, monospace; letter-spacing: .06em; }
.promptColumn p, .assetDescription p, .promptBlock p { display: -webkit-box; overflow: hidden; margin: 6px 0 0; color: #d4dce7; font: 11px/1.65 ui-monospace, Consolas, monospace; white-space: pre-wrap; -webkit-box-orient: vertical; -webkit-line-clamp: 5; }
.assetGrid { display: grid; grid-template-columns: 620px minmax(0, 1fr); gap: 16px; height: 642px; }
.assetVisual { display: grid; grid-template-rows: minmax(0, 1fr) 82px; gap: 10px; min-height: 0; }
.heroImage { display: grid; min-height: 0; place-items: center; overflow: hidden; border: 1px solid #ffffff14; border-radius: 12px; background: #080c12; }
.heroImage img { width: 100%; height: 100%; object-fit: contain; }
.heroImage p { color: #7d8999; font-size: 13px; }
.referenceRail { display: grid; grid-auto-flow: column; grid-auto-columns: 82px; gap: 8px; overflow: hidden; }
.referenceRail figure { margin: 0; overflow: hidden; border-radius: 8px; background: #111821; }
.referenceRail img { width: 100%; height: 100%; object-fit: contain; }
.assetInfo { display: grid; align-content: start; gap: 10px; min-height: 0; overflow: hidden; }
.assetDescription, .promptBlock { padding: 12px 14px; border: 1px solid #ffffff12; border-radius: 10px; background: #111821d9; }
.assetDescription p, .promptBlock p { -webkit-line-clamp: 4; }
.promptBlock header { display: flex; justify-content: space-between; gap: 10px; }
.promptBlock header b { color: #93a2b4; font-size: 9px; }
.variantResult { display: flex; align-items: center; gap: 9px; margin-top: 10px; color: #d9bd7c; font-size: 10px; }
.variantResult img { width: 78px; height: 78px; object-fit: contain; border-radius: 7px; background: #080c12; }
.rawInfoBody { padding-top: 24px; }
.fileTable { display: grid; gap: 10px; }
.fileRow { display: grid; grid-template-columns: 112px minmax(0, 1fr) 230px; gap: 16px; align-items: center; min-height: 118px; padding: 12px 16px; border: 1px solid #ffffff13; border-radius: 11px; background: #111821d9; }.fileTable.singleFile .fileRow { grid-template-columns: 560px minmax(0, 1fr) 280px; min-height: 548px; padding: 24px; }.fileTable.singleFile .filePreview { height: 500px; }.fileTable.singleFile .fileIdentity strong { font-size: 20px; }.fileTable.singleFile .fileIdentity span { font-size: 13px; }.fileTable.singleFile .fileFacts { font-size: 14px; }
.filePreview { display: grid; height: 92px; place-items: center; overflow: hidden; border-radius: 8px; background: #080c12; }
.filePreview img { width: 100%; height: 100%; object-fit: contain; }
.fileTextPreview { width: 100%; height: 100%; overflow: hidden; margin: 0; padding: 22px; color: #d8e1eb; background: #0d131c; font: 12px/1.8 "Songti SC", "SimSun", serif; white-space: pre-wrap; }.filePlaceholder { display: grid; place-items: center; gap: 8px; color: #8190a3; }.filePlaceholder strong { color: #e4d4ad; font-size: 22px; }.filePlaceholder span { color: #8290a2; font-size: 10px; }
.fileIdentity { display: grid; gap: 5px; min-width: 0; }
.fileIdentity strong { overflow: hidden; color: #f3ead9; font-size: 14px; text-overflow: ellipsis; white-space: nowrap; }
.fileIdentity span, .fileIdentity small { overflow: hidden; color: #a3afbe; font: 10px/1.4 ui-monospace, Consolas, monospace; text-overflow: ellipsis; white-space: nowrap; }
.fileFacts { display: grid; justify-items: end; gap: 7px; color: #d9bd7c; font: 11px/1.4 ui-monospace, Consolas, monospace; }
.fileFacts code { max-width: 100%; overflow: hidden; color: #8694a7; font-size: 9px; text-overflow: ellipsis; }
.loadingFrame { display: grid; height: 748px; place-content: center; justify-items: center; color: #b3bfcd; }
.loadingFrame h2 { color: #f4ead8; }
.captureFooter { position: absolute; right: 30px; bottom: 12px; left: 30px; display: flex; justify-content: space-between; color: #6f7c8e; font: 9px/1.4 ui-monospace, Consolas, monospace; }
</style>













