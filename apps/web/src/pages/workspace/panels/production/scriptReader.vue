<template>
  <section class="scriptWorkspace" v-loading="loading" :data-script-ready="loading ? 'false' : 'true'">
    <header class="scriptWorkspaceHeader">
      <div class="scriptHeading">
        <p class="eyebrow">STORY SCRIPT</p>
        <h2>{{ title || "故事剧本" }}</h2>
        <p>选择分集直接编辑正文；保存后同步进入后续资产提取、分镜和视频提示词流程。</p>
      </div>
      <div class="scriptActions">
        <el-button size="small" :loading="loading" @click="loadScript">重新读取</el-button>
        <el-button size="small" type="primary" :loading="saving || loading" :disabled="!selectedEpisode || !draftText.trim()" @click="saveCurrent">保存当前集</el-button>
      </div>
    </header>
    <div v-if="episodes.length" class="episodeTabs" role="tablist" aria-label="剧集列表">
      <button v-for="episode in episodes" :key="episode.id" type="button" role="tab" class="episodeTab" :class="{ active: episode.id === selectedEpisodeId, confirmed: episode.confirmed }" :aria-selected="episode.id === selectedEpisodeId" @click="selectedEpisodeId = episode.id">
        <span>第{{ episode.number }}集</span><i v-if="episode.confirmed" aria-label="已确认">✓</i>
      </button>
    </div>
    <div class="scriptEditorCard">
      <template v-if="selectedEpisode">
        <div class="editorTitleRow">
          <div><strong>第{{ selectedEpisode.number }}集 · {{ selectedEpisode.title || "未命名" }}</strong><small>{{ selectedEpisode.scenes.length }} 个场次 · {{ sourcePath || "尚未保存到规范路径" }}</small></div>
          <el-tag size="small" effect="plain" :type="selectedEpisode.confirmed ? 'success' : 'info'">{{ selectedEpisode.confirmed ? "已确认" : "草稿" }}</el-tag>
        </div>
        <el-input v-model="draftText" class="scriptInput" type="textarea" resize="none" :autosize="false" placeholder="输入这一集的剧本正文，或切换上方其他剧集继续编辑。" aria-label="当前集剧本正文" @input="handleInput" />
        <footer class="editorFooter">
          <span>{{ draftText.length.toLocaleString() }} 字 · {{ episodeStateLabel }}</span>
          <div class="footerActions"><el-button size="small" :disabled="!draftText.trim()" :icon="IconSparkles" @click="analyze">AI 解析当前剧集</el-button></div>
        </footer>
      </template>
      <el-empty v-else description="当前项目还没有剧集，请先在工作台总览或 Agent 中创建分集" :imageSize="64" />
    </div>
  </section>
</template>
<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { IconSparkles } from "@tabler/icons-vue";
import { episodeScriptPath, type ProductionDocument } from "@solodrama/production";
import useWorkspaceFiles from "@/lib/workspaceFiles";

const props = defineProps<{ directory: string; document: ProductionDocument; saving?: boolean; title?: string; initialEpisodeNumber?: number }>();
const emit = defineEmits<{ analyze: [payload: { text: string; title: string; episodeNumber: number }]; change: [payload: { episodeId: string; text: string }]; save: [] }>();
const files = useWorkspaceFiles(() => props.directory);
const loading = ref(false);
const selectedEpisodeId = ref("");
const draftText = ref("");
const sourcePath = ref("");
const dirty = ref(false);
const episodes = computed(() => [...props.document.episodes].sort((left, right) => left.number - right.number));
const selectedEpisode = computed(() => episodes.value.find(item => item.id === selectedEpisodeId.value));
const episodeStateLabel = computed(() => !selectedEpisode.value ? "" : dirty.value ? "有未保存修改" : selectedEpisode.value.confirmed ? "剧本已确认" : "当前为草稿");
watch([episodes, () => props.initialEpisodeNumber], ([items, episodeNumber]) => {
  const requested = episodeNumber ? items.find(item => item.number === episodeNumber) : undefined;
  if (requested) selectedEpisodeId.value = requested.id;
  else if (!items.some(item => item.id === selectedEpisodeId.value)) selectedEpisodeId.value = items[0]?.id ?? "";
}, { immediate: true });
watch([selectedEpisodeId, () => props.document.revision], loadScript, { immediate: true });
watch(() => props.document.revision, () => { dirty.value = false; });
async function loadScript() {
  const episode = selectedEpisode.value;
  dirty.value = false;
  if (!episode) { draftText.value = ""; sourcePath.value = ""; return; }
  loading.value = true;
  try {
    if (episode.script.trim()) { draftText.value = episode.script; sourcePath.value = "Production"; return; }
    const path = episodeScriptPath(episode.number);
    draftText.value = await files.readText(path);
    sourcePath.value = path;
  } catch {
    draftText.value = episode.script || "";
    sourcePath.value = "";
  } finally { loading.value = false; }
}
function handleInput() {
  const episode = selectedEpisode.value;
  if (!episode) return;
  dirty.value = true;
  emit("change", { episodeId: episode.id, text: draftText.value });
}
function saveCurrent() { if (selectedEpisode.value) emit("save"); }
function analyze() {
  const episode = selectedEpisode.value;
  if (!episode || !draftText.value.trim()) return;
  emit("analyze", { text: draftText.value, title: episode.title || `第${episode.number}集`, episodeNumber: episode.number });
}
onMounted(loadScript);
</script>
<style scoped lang="scss">
.scriptWorkspace { display: flex; min-height: 0; flex: 1; flex-direction: column; gap: 14px; }
.scriptWorkspaceHeader { display: flex; align-items: flex-start; justify-content: space-between; gap: 18px; }
.scriptHeading .eyebrow { margin: 0; color: var(--el-color-primary); font-size: 10px; font-weight: 700; letter-spacing: .14em; }
.scriptHeading h2 { margin: 4px 0 0; font-size: 20px; letter-spacing: -.02em; }
.scriptHeading p:last-child { margin: 5px 0 0; color: var(--studio-text-muted); font-size: 12px; line-height: 1.55; }
.scriptActions { display: flex; flex: 0 0 auto; gap: 7px; }
.episodeTabs { display: flex; flex-wrap: wrap; gap: 6px; max-height: 112px; overflow: auto; padding: 3px 2px 4px; }
.episodeTab { display: inline-flex; align-items: center; gap: 5px; min-height: 30px; padding: 0 12px; border: 1px solid var(--studio-border); border-radius: 999px; color: var(--studio-text-soft); background: var(--studio-surface); font: inherit; font-size: 12px; cursor: pointer; }
.episodeTab:hover { border-color: color-mix(in srgb, var(--el-color-primary) 35%, var(--studio-border)); color: var(--el-color-primary); }
.episodeTab.active { border-color: var(--el-color-primary); color: #fff; background: var(--el-color-primary); box-shadow: 0 4px 12px color-mix(in srgb, var(--el-color-primary) 25%, transparent); }
.episodeTab.confirmed:not(.active) { border-color: color-mix(in srgb, var(--el-color-success) 35%, var(--studio-border)); }
.episodeTab i { font-size: 10px; font-style: normal; }
.scriptEditorCard { display: flex; min-height: 0; flex: 1; flex-direction: column; overflow: hidden; border: 1px solid var(--studio-border); border-radius: 14px; background: var(--studio-surface); }
.editorTitleRow { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 13px 16px; border-bottom: 1px solid var(--studio-border-soft); }
.editorTitleRow > div { display: grid; gap: 3px; min-width: 0; }
.editorTitleRow strong { overflow: hidden; font-size: 13px; text-overflow: ellipsis; white-space: nowrap; }
.editorTitleRow small { overflow: hidden; color: var(--studio-text-muted); font-size: 11px; text-overflow: ellipsis; white-space: nowrap; }
.scriptInput { flex: 1; min-height: 420px; padding: 0; }
.scriptInput :deep(.el-textarea__inner) { min-height: 420px !important; height: 100%; padding: 20px 22px; border: 0; border-radius: 0; color: var(--studio-text); background: var(--studio-surface); box-shadow: none; font-family: "Songti SC", "SimSun", serif; font-size: 14px; line-height: 1.95; }
.scriptInput :deep(.el-textarea__inner:focus) { box-shadow: none; }
.editorFooter { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 16px; border-top: 1px solid var(--studio-border-soft); background: var(--studio-surface-soft); color: var(--studio-text-muted); font-size: 11px; }
.footerActions { display: flex; gap: 7px; }
@media (max-width: 900px) { .scriptWorkspaceHeader { flex-direction: column; } .scriptActions { width: 100%; } .scriptInput, .scriptInput :deep(.el-textarea__inner) { min-height: 360px !important; } }
</style>