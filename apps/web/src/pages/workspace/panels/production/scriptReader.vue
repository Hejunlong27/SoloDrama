<template>
  <section class="scriptReader" v-loading="loading">
    <aside class="episodeRail">
      <div class="railHead"><strong>剧本目录</strong><span>{{ episodes.length }} 集</span></div>
      <div class="episodeList">
        <button v-for="episode in episodes" :key="episode.id" type="button" class="episodeItem" :class="{ active: episode.id === selectedEpisodeId }" @click="selectedEpisodeId = episode.id">
          <span class="episodeNumber">第{{ episode.number }}集</span>
          <span class="episodeTitle">{{ episode.title || "未命名" }}</span>
          <span class="episodeState">{{ episode.confirmed ? "已确认" : episode.scenes.length ? "已拆分" : "草稿" }}</span>
        </button>
        <el-empty v-if="!episodes.length" description="Production 中还没有剧集" :imageSize="52" />
      </div>
    </aside>
    <main class="readerMain">
      <header class="readerHead">
        <div><span class="eyebrow">SCRIPT READER</span><h2>{{ selectedEpisode ? `第${selectedEpisode.number}集 · ${selectedEpisode.title || "未命名"}` : "剧本阅读" }}</h2></div>
        <div class="readerActions"><el-tag v-if="sourcePath" effect="plain" size="small">{{ sourcePath }}</el-tag><el-button :loading="loading" size="small" @click="loadScript">重新读取</el-button><el-button type="primary" size="small" :disabled="!scriptText.trim()" @click="analyze">AI 解析当前剧集</el-button></div>
      </header>
      <div class="scriptPaper">
        <div v-if="scriptText.trim()" class="scriptContent">{{ scriptText }}</div>
        <el-empty v-else description="当前剧集还没有剧本正文" :imageSize="64" />
      </div>
      <footer class="readerFooter"><span v-if="selectedEpisode">{{ selectedEpisode.scenes.length }} 个场次 · {{ scriptText.length.toLocaleString() }} 字 · {{ selectedEpisode.confirmed ? "剧本已确认" : "当前为草稿" }}</span><span v-else>选择左侧剧集开始阅读</span><span>只读展示，结构化字段仍以 Production 为准</span></footer>
    </main>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { ElMessage } from "element-plus";
import { episodeScriptPath, type ProductionDocument } from "@solodrama/production";
import useWorkspaceFiles from "@/lib/workspaceFiles";

const props = defineProps<{ directory: string; document: ProductionDocument }>();
const emit = defineEmits<{ analyze: [payload: { text: string; title: string; episodeNumber: number }] }>();
const files = useWorkspaceFiles(() => props.directory);
const loading = ref(false);
const selectedEpisodeId = ref("");
const scriptText = ref("");
const sourcePath = ref("");
const episodes = computed(() => [...props.document.episodes].sort((left, right) => left.number - right.number));
const selectedEpisode = computed(() => episodes.value.find(item => item.id === selectedEpisodeId.value));
watch(episodes, items => {
  if (!items.some(item => item.id === selectedEpisodeId.value)) selectedEpisodeId.value = items[0]?.id ?? "";
}, { immediate: true });
watch([selectedEpisodeId, () => props.document.revision], loadScript, { immediate: true });
async function loadScript() {
  const episode = selectedEpisode.value;
  if (!episode) { scriptText.value = ""; sourcePath.value = ""; return; }
  loading.value = true;
  try {
    if (episode.script.trim()) { scriptText.value = episode.script; sourcePath.value = "Production"; return; }
    const path = episodeScriptPath(episode.number);
    scriptText.value = await files.readText(path);
    sourcePath.value = path;
  } catch {
    scriptText.value = "";
    sourcePath.value = "";
    ElMessage.warning("当前剧集没有 Production 正文，也未找到规范路径下的剧本；请先在工作台点击“同步项目文档”");
  } finally { loading.value = false; }
}
function analyze() {
  const episode = selectedEpisode.value;
  if (!episode || !scriptText.value.trim()) return;
  emit("analyze", { text: scriptText.value, title: episode.title || `第${episode.number}集`, episodeNumber: episode.number });
}
onMounted(loadScript);
</script>

<style scoped lang="scss">
.scriptReader { display: grid; grid-template-columns: 260px minmax(0, 1fr); gap: 14px; min-height: 720px; }.episodeRail, .readerMain { min-width: 0; overflow: hidden; border: 1px solid var(--el-border-color-light); border-radius: 12px; background: var(--el-bg-color-overlay); }.episodeRail { display: flex; flex-direction: column; }.railHead { display: flex; align-items: center; justify-content: space-between; padding: 15px; border-bottom: 1px solid var(--el-border-color-lighter); }.railHead strong { font-size: 14px; }.railHead span { color: var(--el-text-color-secondary); font-size: 10px; }.episodeList { min-height: 0; overflow: auto; padding: 8px; }.episodeItem { display: grid; grid-template-columns: 58px minmax(0, 1fr) auto; gap: 7px; align-items: center; width: 100%; margin-bottom: 4px; padding: 10px; border: 1px solid transparent; border-radius: 7px; color: inherit; background: transparent; text-align: left; cursor: pointer; }.episodeItem:hover, .episodeItem.active { border-color: var(--el-color-primary-light-5); background: var(--el-color-primary-light-9); }.episodeNumber { color: var(--el-color-primary); font-size: 10px; }.episodeTitle { overflow: hidden; font-size: 11px; text-overflow: ellipsis; white-space: nowrap; }.episodeState { color: var(--el-text-color-secondary); font-size: 9px; }.readerMain { display: flex; flex-direction: column; }.readerHead { display: flex; align-items: flex-start; justify-content: space-between; gap: 14px; padding: 16px 18px; border-bottom: 1px solid var(--el-border-color-lighter); }.eyebrow { color: var(--el-color-primary); font-size: 9px; letter-spacing: .14em; }.readerHead h2 { margin: 5px 0 0; font-size: 19px; }.readerActions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 7px; }.scriptPaper { min-height: 0; flex: 1; overflow: auto; padding: 24px 32px; }.scriptContent { max-width: 1100px; margin: 0 auto; padding: 28px 36px; border: 1px solid var(--el-border-color-lighter); border-radius: 9px; color: var(--el-text-color-regular); background: var(--el-fill-color-lighter); font-family: "Songti SC", "SimSun", serif; font-size: 13px; line-height: 2; white-space: pre-wrap; }.readerFooter { display: flex; justify-content: space-between; gap: 12px; padding: 12px 18px; border-top: 1px solid var(--el-border-color-lighter); color: var(--el-text-color-secondary); font-size: 11px; }.scriptReader { height: calc(100vh - 230px); min-height: 620px; overflow: hidden; }.episodeRail, .readerMain { min-height: 0; height: 100%; }.episodeList { flex: 1; overscroll-behavior: contain; }.scriptPaper { overscroll-behavior: contain; scrollbar-gutter: stable; }.scriptContent { font-size: 14px; line-height: 1.95; }@media (max-width: 900px) { .scriptReader { grid-template-columns: 1fr; }.episodeRail { max-height: 280px; }.readerHead { flex-direction: column; }.readerActions { justify-content: flex-start; }.scriptPaper { padding: 14px; } }
</style>
