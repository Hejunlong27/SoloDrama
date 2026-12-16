<template>
  <section class="comicWorkspace">
    <aside class="chapterRail">
      <header class="railHeader">
        <div><span class="eyebrow">COMIC CHAPTERS</span><strong>章节目录</strong></div>
        <el-button size="small" type="primary" plain @click="addChapter">新增章节</el-button>
      </header>
      <div class="chapterList">
        <button v-for="chapter in chapters" :key="chapter.id" type="button" class="chapterItem" :class="{ active: chapter.id === selectedChapterId }" @click="selectedChapterId = chapter.id">
          <span class="chapterNumber">第{{ chapter.number }}章</span>
          <span class="chapterTitle">{{ chapter.title || "未命名章节" }}</span>
          <span class="chapterMeta">{{ chapter.scenes.length }} 页 · {{ panelCount(chapter) }} 格</span>
        </button>
        <el-empty v-if="!chapters.length" description="还没有章节" :imageSize="52" />
      </div>
    </aside>

    <main class="comicMain">
      <header class="comicHeader">
        <div class="comicIdentity">
          <span class="eyebrow">COMIC WORKSPACE</span>
          <h2>{{ selectedChapter ? `第${selectedChapter.number}章 · ${selectedChapter.title || "未命名章节"}` : "漫画画格" }}</h2>
          <p>{{ styleName || "未设置漫画风格" }} · {{ audienceLabel }} · {{ genres.length ? genres.join(" / ") : "未设置题材" }}</p>
        </div>
        <div class="comicHeaderActions">
          <el-tag v-if="selectedChapter" effect="plain" size="small">{{ selectedChapter.scenes.length }} 页</el-tag>
          <el-tag v-if="selectedChapter" effect="plain" size="small">{{ panelCount(selectedChapter) }} 个画格</el-tag>
          <el-button size="small" :disabled="!selectedChapter" @click="addPage">新增页面</el-button>
          <el-button size="small" :disabled="!selectedChapter" @click="readerOpen = true">阅读预览</el-button>
        </div>
      </header>

      <div v-if="selectedChapter" class="chapterEditor">
        <div class="chapterFields">
          <el-input v-model="selectedChapter.title" placeholder="章节标题" @input="markDirty" />
          <el-input v-model="selectedChapter.synopsis" type="textarea" :rows="3" placeholder="章节梗概" @input="markDirty" />
        </div>

        <div class="pageWorkspace">
          <aside class="pageRail">
            <header><strong>页面</strong><span>{{ pages.length }}</span></header>
            <button v-for="page in pages" :key="page.id" type="button" class="pageItem" :class="{ active: page.id === selectedPageId }" @click="selectedPageId = page.id">
              <span class="pageNumber">P{{ page.number }}</span>
              <span class="pageTitle">{{ page.title || `第${page.number}页` }}</span>
              <span class="pageMeta">{{ page.shots.length }} 格</span>
            </button>
            <button type="button" class="addPageButton" @click="addPage">+ 新增页面</button>
          </aside>

          <section v-if="selectedPage" class="pageCanvas">
            <header class="pageHeader">
              <div class="pageMetaFields">
                <div>
                  <span class="eyebrow">PAGE {{ selectedPage.number }}</span>
                  <el-input v-model="selectedPage.title" placeholder="页面标题" @input="markDirty" />
                </div>
                <el-select v-model="selectedPage.comicLayout" aria-label="页面布局" @change="markDirty">
                  <el-option label="两栏画格" value="grid2" />
                  <el-option label="三栏画格" value="grid3" />
                  <el-option label="电影宽幅" value="cinematic" />
                  <el-option label="纵向条漫" value="vertical" />
                </el-select>
              </div>
              <el-input v-model="selectedPage.description" type="textarea" :rows="2" placeholder="页面说明、构图或节奏备注" @input="markDirty" />
            </header>

            <div class="panelGrid">
              <article v-for="panel in sortedPanels" :key="panel.id" class="panelCard">
                <div class="panelVisual">
                  <img v-if="panelAssetUrl(panel)" :src="panelAssetUrl(panel)" :alt="panel.title || `画格 ${panel.number}`" />
                  <div v-else class="panelPlaceholder"><strong>{{ panel.number }}</strong><span>画格</span></div>
                  <span class="panelBadge">PANEL {{ panel.number }}</span>
                </div>
                <div class="panelEditor">
                  <el-input v-model="panel.title" placeholder="画格标题" @input="markDirty" />
                  <div class="compactFields">
                    <el-select v-model="panel.shotSize" aria-label="画格景别" @change="markDirty">
                      <el-option v-for="item in shotSizes" :key="item" :label="item" :value="item" />
                    </el-select>
                    <el-select v-model="panel.cameraAngle" aria-label="画格角度" @change="markDirty">
                      <el-option v-for="item in cameraAngles" :key="item" :label="item" :value="item" />
                    </el-select>
                    <el-select v-model="panel.comicShape" aria-label="画格形状" @change="markDirty">
                      <el-option label="宽画格" value="wide" />
                      <el-option label="方形画格" value="square" />
                      <el-option label="竖画格" value="tall" />
                    </el-select>
                  </div>
                  <el-input v-model="panel.description" type="textarea" :rows="3" placeholder="画面描述" @input="markDirty" />
                  <el-input v-model="panel.dialogue" type="textarea" :rows="2" placeholder="对白 / 旁白" @input="markDirty" />
                  <el-input v-model="panel.comicCaption" type="textarea" :rows="2" placeholder="画面旁白 / 字幕" @input="markDirty" />
                  <el-input v-model="panel.comicSfx" placeholder="拟声词 / 音效字" @input="markDirty" />
                  <el-input v-model="panel.videoPrompt" type="textarea" :rows="3" placeholder="画面提示词" @input="markDirty" />
                  <small>{{ assetLabel(panel) }}</small>
                </div>
              </article>

              <button type="button" class="addPanelCard" @click="addPanel">
                <span>＋</span>
                <strong>添加画格</strong>
              </button>
            </div>
          </section>
          <el-empty v-else class="pageEmpty" description="先添加或选择一个页面" />
        </div>
      </div>
      <el-empty v-else class="chapterEmpty" description="先新增一个章节" />
    </main>

    <el-dialog v-model="readerOpen" class="comicReaderDialog" width="min(920px, 96vw)" top="3vh" appendToBody destroyOnClose>
      <template #header>
        <div class="readerDialogHeader">
          <div><span class="eyebrow">COMIC READER</span><h3>{{ selectedChapter?.title || "章节预览" }}</h3></div>
          <span>{{ pages.length }} 页</span>
        </div>
      </template>
      <div class="readerPages">
        <section v-for="page in pages" :key="page.id" class="readerPage" :class="`layout-${page.comicLayout || 'grid2'}`">
          <header><span>P{{ page.number }}</span><strong>{{ page.title || `第${page.number}页` }}</strong></header>
          <div class="readerPanelGrid">
            <article v-for="panel in sortedPanelsFor(page)" :key="panel.id" class="readerPanel" :class="`shape-${panel.comicShape || 'wide'}`">
              <img v-if="panelAssetUrl(panel)" :src="panelAssetUrl(panel)" :alt="panel.title" />
              <div v-else class="readerPanelEmpty">{{ panel.number }}</div>
              <p v-if="panel.comicCaption" class="readerCaption">{{ panel.comicCaption }}</p>
              <p v-if="panel.dialogue" class="readerDialogue">{{ panel.dialogue }}</p>
              <strong v-if="panel.comicSfx" class="readerSfx">{{ panel.comicSfx }}</strong>
            </article>
          </div>
        </section>
      </div>
    </el-dialog>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type { ProductionDocument, ProductionEpisode, ProductionScene, ProductionShot } from "@solodrama/production";
import { useProductionAssetUrls } from "./useProductionAssetUrls";

const props = defineProps<{
  directory: string;
  document: ProductionDocument;
  styleName?: string;
  genres?: string[];
  audience?: "male" | "female" | "general";
}>();
const emit = defineEmits<{ dirty: [] }>();
const { assetUrls } = useProductionAssetUrls(() => props.directory, () => props.document.assets, ["image"]);
const selectedChapterId = ref("");
const selectedPageId = ref("");
const readerOpen = ref(false);
const chapters = computed(() => [...props.document.episodes].sort((left, right) => left.number - right.number));
const selectedChapter = computed(() => chapters.value.find(item => item.id === selectedChapterId.value));
const pages = computed(() => selectedChapter.value ? [...selectedChapter.value.scenes].sort((left, right) => left.number - right.number) : []);
const selectedPage = computed(() => pages.value.find(item => item.id === selectedPageId.value));
const sortedPanels = computed(() => selectedPage.value ? [...selectedPage.value.shots].sort((left, right) => left.number - right.number) : []);
const genres = computed(() => props.genres ?? []);
const audienceLabel = computed(() => ({ male: "男频", female: "女频", general: "通用" })[props.audience ?? "general"]);
const shotSizes = ["远景", "全景", "中景", "近景", "特写", "大特写"];
const cameraAngles = ["平视", "俯视", "仰视", "侧面", "过肩", "主观视角"];

watch(chapters, items => {
  if (!items.some(item => item.id === selectedChapterId.value)) selectedChapterId.value = items[0]?.id ?? "";
}, { immediate: true });
watch(pages, items => {
  if (!items.some(item => item.id === selectedPageId.value)) selectedPageId.value = items[0]?.id ?? "";
}, { immediate: true });

function now() {
  return Date.now();
}

function markDirty() {
  emit("dirty");
}

function panelCount(chapter: ProductionEpisode) {
  return chapter.scenes.reduce((total, page) => total + page.shots.length, 0);
}

function sortedPanelsFor(page: ProductionScene) {
  return [...page.shots].sort((left, right) => left.number - right.number);
}

function addChapter() {
  const timestamp = now();
  const chapter: ProductionEpisode = {
    id: crypto.randomUUID(),
    number: chapters.value.length + 1,
    title: `第${chapters.value.length + 1}章`,
    synopsis: "",
    script: "",
    status: "draft",
    scenes: [],
    confirmed: false,
    revision: 0,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  props.document.episodes.push(chapter);
  selectedChapterId.value = chapter.id;
  markDirty();
}

function addPage() {
  const chapter = selectedChapter.value;
  if (!chapter) return;
  const timestamp = now();
  const page: ProductionScene = {
    id: crypto.randomUUID(),
    episodeId: chapter.id,
    number: chapter.scenes.length + 1,
    title: `第${chapter.scenes.length + 1}页`,
    description: "",
    characterIds: [],
    propIds: [],
    comicLayout: "grid2",
    status: "draft",
    shots: [],
    confirmed: false,
    revision: 0,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  chapter.scenes.push(page);
  selectedPageId.value = page.id;
  markDirty();
}

function addPanel() {
  const page = selectedPage.value;
  if (!page) return;
  const timestamp = now();
  const panel: ProductionShot = {
    id: crypto.randomUUID(),
    sceneId: page.id,
    number: page.shots.length + 1,
    title: `画格 ${page.shots.length + 1}`,
    duration: 3,
    shotSize: "中景",
    cameraAngle: "平视",
    cameraMovement: "固定",
    description: "",
    action: "",
    positions: "",
    expressions: "",
    dialogue: "",
    ambientSound: "",
    characterIds: [],
    propIds: [],
    firstFramePrompt: "",
    lastFramePrompt: "",
    videoPrompt: "",
    comicShape: "wide",
    comicCaption: "",
    comicSfx: "",
    takes: [],
    confirmed: false,
    revision: 0,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  page.shots.push(panel);
  markDirty();
}

function panelAssetId(panel: ProductionShot) {
  return panel.storyboardAssetId || panel.shotImageAssetId || panel.firstFrameAssetId;
}

function panelAssetUrl(panel: ProductionShot) {
  const assetId = panelAssetId(panel);
  return assetId ? assetUrls.value[assetId] : "";
}

function assetLabel(panel: ProductionShot) {
  const assetId = panelAssetId(panel);
  return assetId ? `已关联素材 ${assetId.slice(0, 8)}` : "尚未关联画格素材";
}
</script>

<style scoped lang="scss">
.comicWorkspace { display: grid; grid-template-columns: 248px minmax(0, 1fr); gap: 14px; min-height: 760px; }
.chapterRail, .comicMain { min-width: 0; overflow: hidden; border: 1px solid var(--el-border-color-light); border-radius: 14px; background: var(--el-bg-color-overlay); }
.chapterRail { display: flex; flex-direction: column; }
.railHeader { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 15px; border-bottom: 1px solid var(--el-border-color-lighter); }
.railHeader > div { display: grid; gap: 4px; }.railHeader strong { font-size: 15px; }.eyebrow { color: var(--el-color-primary); font-size: 9px; font-weight: 800; letter-spacing: .14em; }
.chapterList { min-height: 0; overflow: auto; padding: 8px; }
.chapterItem { display: grid; width: 100%; gap: 3px; padding: 10px; border: 1px solid transparent; border-radius: 10px; color: inherit; background: transparent; text-align: left; cursor: pointer; }
.chapterItem:hover, .chapterItem.active { border-color: var(--el-color-primary-light-7); background: var(--el-color-primary-light-9); }
.chapterNumber { color: var(--el-color-primary); font-size: 10px; font-weight: 700; }.chapterTitle { font-size: 13px; font-weight: 600; }.chapterMeta { color: var(--el-text-color-secondary); font-size: 10px; }
.comicMain { display: flex; flex-direction: column; }
.comicHeader { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; padding: 16px 18px; border-bottom: 1px solid var(--el-border-color-lighter); }
.comicIdentity { display: grid; gap: 4px; }.comicIdentity h2, .comicIdentity p { margin: 0; }.comicIdentity h2 { font-size: 19px; }.comicIdentity p { color: var(--el-text-color-secondary); font-size: 11px; }
.comicHeaderActions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 6px; }
.chapterEditor { display: flex; min-height: 0; flex: 1; flex-direction: column; }
.chapterFields { display: grid; grid-template-columns: minmax(220px, .35fr) minmax(0, 1fr); gap: 10px; padding: 13px 16px; border-bottom: 1px solid var(--el-border-color-lighter); background: var(--el-fill-color-extra-light); }
.pageWorkspace { display: grid; min-height: 0; flex: 1; grid-template-columns: 168px minmax(0, 1fr); }
.pageRail { display: flex; flex-direction: column; gap: 4px; padding: 12px 8px; overflow: auto; border-right: 1px solid var(--el-border-color-lighter); }
.pageRail header { display: flex; align-items: center; justify-content: space-between; padding: 2px 6px 8px; }.pageRail header span { color: var(--el-text-color-secondary); font-size: 10px; }
.pageItem { display: grid; width: 100%; grid-template-columns: 38px minmax(0, 1fr); gap: 2px 7px; padding: 8px; border: 1px solid transparent; border-radius: 8px; color: inherit; background: transparent; text-align: left; cursor: pointer; }
.pageItem:hover, .pageItem.active { border-color: var(--el-color-primary-light-7); background: var(--el-color-primary-light-9); }.pageNumber { grid-row: span 2; color: var(--el-color-primary); font-size: 10px; font-weight: 800; }.pageTitle { overflow: hidden; font-size: 12px; text-overflow: ellipsis; white-space: nowrap; }.pageMeta { color: var(--el-text-color-secondary); font-size: 9px; }
.addPageButton, .addPanelCard { border: 1px dashed var(--el-border-color); border-radius: 9px; color: var(--el-text-color-secondary); background: transparent; cursor: pointer; }.addPageButton { margin-top: 6px; padding: 9px; font: inherit; font-size: 11px; }.addPageButton:hover, .addPanelCard:hover { border-color: var(--el-color-primary); color: var(--el-color-primary); }
.pageCanvas { min-width: 0; overflow: auto; padding: 16px; }.pageHeader { display: grid; grid-template-columns: minmax(180px, .25fr) minmax(0, 1fr); gap: 12px; margin-bottom: 14px; }.pageHeader > div { display: grid; gap: 5px; }
.panelGrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(245px, 1fr)); gap: 12px; align-items: start; }
.panelCard { overflow: hidden; border: 1px solid var(--el-border-color-light); border-radius: 12px; background: var(--el-bg-color-overlay); }
.panelVisual { position: relative; display: grid; min-height: 150px; place-items: center; overflow: hidden; background-color: var(--el-fill-color); background-image: repeating-conic-gradient(#00000008 0 25%, transparent 0 50%); background-size: 16px 16px; }
.panelVisual img { width: 100%; height: 190px; object-fit: contain; }.panelPlaceholder { display: grid; place-items: center; color: var(--el-text-color-placeholder); }.panelPlaceholder strong { font-size: 34px; }.panelPlaceholder span { font-size: 10px; letter-spacing: .12em; }.panelBadge { position: absolute; left: 9px; top: 9px; padding: 4px 7px; border-radius: 5px; color: #fff; background: #00000095; font-size: 9px; letter-spacing: .08em; }
.panelEditor { display: grid; gap: 8px; padding: 11px; }.compactFields { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }.panelEditor small { color: var(--el-text-color-secondary); font-size: 9px; }
.addPanelCard { display: grid; min-height: 180px; place-items: center; align-content: center; gap: 5px; font: inherit; }.addPanelCard span { font-size: 28px; }.addPanelCard strong { font-size: 12px; }
.pageMetaFields { display: grid; grid-template-columns: minmax(160px, 1fr) 120px; gap: 8px; }.compactFields { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.readerDialogHeader { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }.readerDialogHeader h3 { margin: 4px 0 0; font-size: 20px; }.readerDialogHeader > span { color: var(--el-text-color-secondary); font-size: 11px; }
.readerPages { display: grid; gap: 22px; }.readerPage { padding: 18px; border: 1px solid var(--studio-border); border-radius: 16px; background: var(--studio-surface-soft); color: var(--studio-text); }.readerPage > header { display: flex; align-items: center; gap: 9px; margin-bottom: 12px; }.readerPage > header span { color: var(--studio-text-muted); font-size: 10px; letter-spacing: .12em; }.readerPage > header strong { font-size: 14px; }
.readerPanelGrid { display: grid; gap: 10px; }.layout-grid2 .readerPanelGrid { grid-template-columns: 1fr 1fr; }.layout-grid3 .readerPanelGrid { grid-template-columns: repeat(3, 1fr); }.layout-cinematic .readerPanelGrid { grid-template-columns: 1fr; }.layout-vertical .readerPanelGrid { grid-template-columns: 1fr; max-width: 520px; margin: 0 auto; }
.readerPanel { position: relative; min-height: 200px; overflow: hidden; border: 2px solid #e9e5d8; border-radius: 4px; background: #f6f3ea; color: #171717; }.readerPanel.shape-square { aspect-ratio: 1; }.readerPanel.shape-tall { min-height: 290px; }.readerPanel img { width: 100%; height: 100%; min-height: inherit; object-fit: contain; background: #fff; }.readerPanelEmpty { display: grid; min-height: 200px; place-items: center; color: #8b8b8b; font-size: 32px; }.readerCaption, .readerDialogue { position: absolute; left: 10px; right: 10px; margin: 0; padding: 4px 6px; background: #fffdf5e8; font-size: 11px; line-height: 1.45; }.readerCaption { top: 8px; }.readerDialogue { bottom: 8px; border: 1px solid #171717; border-radius: 12px; background: #fff; }.readerSfx { position: absolute; right: 10px; top: 10px; color: #b33939; font-size: 22px; font-style: italic; text-shadow: 1px 1px 0 #fff, -1px -1px 0 #fff; }
.pageEmpty, .chapterEmpty { flex: 1; }
@media (max-width: 1050px) { .comicWorkspace { grid-template-columns: 200px minmax(0, 1fr); }.chapterFields, .pageHeader { grid-template-columns: 1fr; }.pageMetaFields { grid-template-columns: 1fr; } }
@media (max-width: 760px) { .comicWorkspace, .pageWorkspace { grid-template-columns: 1fr; }.chapterRail { max-height: 260px; }.pageRail { border-right: 0; border-bottom: 1px solid var(--el-border-color-lighter); }.compactFields { grid-template-columns: 1fr; }.layout-grid2 .readerPanelGrid, .layout-grid3 .readerPanelGrid { grid-template-columns: 1fr; } }
</style>