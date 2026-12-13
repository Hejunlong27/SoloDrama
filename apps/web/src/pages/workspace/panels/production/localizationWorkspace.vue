<template>
  <section class="localizationWorkspace">
    <header class="workspaceHeader">
      <div>
        <span class="eyebrow">LOCALIZATION STUDIO</span>
        <h2>短剧本土化 / 出海</h2>
        <p>选择本地视频，配置翻译或转绘方式和语言方向，保存为可恢复的本土化任务。</p>
      </div>
      <el-button type="primary" :loading="saving" @click="saveTask">保存配置</el-button>
    </header>

    <div class="workspaceGrid">
      <section class="workspaceCard settingsCard">
        <header class="cardHeader"><div><span class="eyebrow">PROJECT SETUP</span><h3>任务配置</h3></div><el-tag effect="plain">{{ taskSaved ? "已保存" : "未保存" }}</el-tag></header>
        <el-form labelPosition="top">
          <el-form-item label="本土化方式">
            <el-radio-group v-model="shortDrama.localizationMode" @change="markDirty">
              <el-radio-button v-for="item in shortDramaLocalizationModes" :key="item.id" :value="item.id">{{ item.label }}</el-radio-button>
            </el-radio-group>
          </el-form-item>
          <div class="formGrid">
            <el-form-item label="原片语言">
              <el-select v-model="shortDrama.sourceLanguage" @change="markDirty">
                <el-option label="中文" value="中文" />
                <el-option label="英语" value="英语" />
              </el-select>
            </el-form-item>
            <el-form-item label="目标语言">
              <el-select v-model="shortDrama.targetLanguage" filterable @change="markDirty">
                <el-option v-for="item in shortDramaLocalizationLanguages" :key="item" :label="item" :value="item" />
              </el-select>
            </el-form-item>
          </div>
          <el-form-item label="项目视频">
            <el-select v-model="shortDrama.sourceVideoPath" filterable clearable :loading="scanning" placeholder="选择工作区中的 MP4 / MOV" @change="markDirty">
              <el-option v-for="item in videos" :key="item.path" :label="item.path" :value="item.path" />
            </el-select>
          </el-form-item>
          <el-form-item label="结果目录">
            <el-input v-model="shortDrama.outputDirectory" placeholder="例如 05_成片/本土化" @input="markDirty" />
          </el-form-item>
          <el-button size="small" :loading="scanning" @click="scanVideos">重新扫描视频</el-button>
        </el-form>
      </section>

      <section class="workspaceCard previewCard">
        <header class="cardHeader"><div><span class="eyebrow">SOURCE PREVIEW</span><h3>源视频</h3></div><el-tag v-if="shortDrama.sourceVideoPath" size="small" effect="plain">{{ shortDrama.sourceVideoPath }}</el-tag></header>
        <div class="videoStage">
          <video v-if="videoUrl" :src="videoUrl" controls preload="metadata" />
          <el-empty v-else description="选择工作区视频后显示预览" :imageSize="72" />
        </div>
        <div class="directionPanel">
          <div><span>原片语言</span><strong>{{ shortDrama.sourceLanguage || "中文" }}</strong></div>
          <i>→</i>
          <div><span>目标语言</span><strong>{{ shortDrama.targetLanguage || "英语" }}</strong></div>
          <div class="modeBadge">{{ shortDrama.localizationMode === "redraw" ? "转绘" : "翻译" }}</div>
        </div>
      </section>
    </div>

    <section class="workspaceCard taskCard">
      <header class="cardHeader"><div><span class="eyebrow">TASK FILE</span><h3>配置记录</h3></div></header>
      <div class="taskSummary">
        <div><span>输入</span><strong>{{ shortDrama.sourceVideoPath || "未选择视频" }}</strong></div>
        <div><span>方向</span><strong>{{ shortDrama.sourceLanguage || "中文" }} → {{ shortDrama.targetLanguage || "英语" }}</strong></div>
        <div><span>配置</span><code>.solodrama/localization.json</code></div>
      </div>
      <p>SoloDrama 生成 API 继续使用本地或云端 ComfyUI、真真 AI 等既有 Provider。即梦只用于工作室功能分析，不在此提交翻译、转绘或任何付费生成。</p>
    </section>
  </section>
</template>

<script setup lang="ts">
import { computed, onScopeDispose, ref, watch } from "vue";
import { ElMessage } from "element-plus";
import type { SoloDramaProjectSettings } from "@solodrama/node-shared/projectSettings";
import { shortDramaLocalizationLanguages, shortDramaLocalizationModes } from "@solodrama/node-shared/studioCatalog";
import useWorkspaceFiles from "@/lib/workspaceFiles";

const props = defineProps<{ directory: string; settings: SoloDramaProjectSettings }>();
const emit = defineEmits<{ dirty: [] }>();
const files = useWorkspaceFiles(() => props.directory);
const videos = ref<{ name: string; path: string }[]>([]);
const scanning = ref(false);
const saving = ref(false);
const taskSaved = ref(false);
const videoUrl = ref("");
let releaseVideo: (() => void) | undefined;
const shortDrama = computed(() => props.settings.shortDrama ??= { creationMode: "localization", localizationMode: "translate", sourceLanguage: "中文", targetLanguage: "英语", sourceVideoPath: "", outputDirectory: "05_成片/本土化" });

function markDirty() {
  taskSaved.value = false;
  emit("dirty");
}

async function scanVideos() {
  scanning.value = true;
  const found: { name: string; path: string }[] = [];
  const visited = new Set<string>();
  async function walk(path: string, depth: number) {
    if (depth < 0 || visited.has(path) || found.length >= 200) return;
    visited.add(path);
    const result = await files.list(path).catch(() => undefined);
    if (!result) return;
    for (const entry of result.entries) {
      if (found.length >= 200) break;
      if (entry.type === "file" && /\.(?:mp4|mov)$/i.test(entry.name)) found.push({ name: entry.name, path: entry.path });
      else if (entry.type === "directory" && depth > 0) await walk(entry.path, depth - 1);
    }
  }
  try { await walk("", 1); videos.value = found; }
  finally { scanning.value = false; }
}

watch(() => shortDrama.value.sourceVideoPath, async path => {
  releaseVideo?.();
  releaseVideo = undefined;
  videoUrl.value = "";
  if (!path) return;
  const video = files.acquireUrl(path, "video/mp4");
  releaseVideo = video.release;
  try { videoUrl.value = await video.url; }
  catch { releaseVideo(); releaseVideo = undefined; }
}, { immediate: true });

async function saveTask() {
  saving.value = true;
  try {
    await files.writeJson(".solodrama/localization.json", {
      schemaVersion: 1,
      kind: "shortDramaLocalization",
      mode: shortDrama.value.localizationMode,
      sourceLanguage: shortDrama.value.sourceLanguage,
      targetLanguage: shortDrama.value.targetLanguage,
      sourceVideoPath: shortDrama.value.sourceVideoPath,
      outputDirectory: shortDrama.value.outputDirectory,
      updatedAt: Date.now(),
    });
    taskSaved.value = true;
    ElMessage.success("本土化任务已保存");
  } catch (cause) {
    ElMessage.error(cause instanceof Error ? cause.message : "本土化任务保存失败");
  } finally {
    saving.value = false;
  }
}

void scanVideos();
onScopeDispose(() => releaseVideo?.());
</script>

<style scoped lang="scss">
.localizationWorkspace { display: grid; gap: 14px; }.workspaceHeader { display: flex; align-items: flex-start; justify-content: space-between; gap: 18px; padding: 18px; border: 1px solid var(--el-border-color-light); border-radius: 14px; background: linear-gradient(120deg, color-mix(in srgb, var(--el-color-primary) 8%, var(--el-bg-color-overlay)), var(--el-bg-color-overlay)); }.workspaceHeader h2, .workspaceHeader p { margin: 0; }.workspaceHeader h2 { margin-top: 4px; font-size: 22px; }.workspaceHeader p { margin-top: 5px; color: var(--el-text-color-secondary); font-size: 12px; }.eyebrow { color: var(--el-color-primary); font-size: 9px; font-weight: 800; letter-spacing: .15em; }
.workspaceGrid { display: grid; grid-template-columns: minmax(340px, .75fr) minmax(0, 1.25fr); gap: 14px; }.workspaceCard { padding: 16px; border: 1px solid var(--el-border-color-light); border-radius: 14px; background: var(--el-bg-color-overlay); }.cardHeader { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; margin-bottom: 14px; }.cardHeader h3 { margin: 4px 0 0; font-size: 16px; }.formGrid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }.settingsCard :deep(.el-form-item) { margin-bottom: 15px; }.settingsCard :deep(.el-select) { width: 100%; }
.videoStage { display: grid; min-height: 420px; place-items: center; overflow: hidden; border: 1px dashed var(--el-border-color); border-radius: 11px; background: #000; }.videoStage video { width: 100%; max-height: 560px; background: #000; }.videoStage :deep(.el-empty) { color: #fff; }.directionPanel { display: grid; grid-template-columns: 1fr auto 1fr auto; align-items: center; gap: 14px; margin-top: 12px; padding: 12px; border-radius: 10px; background: var(--el-fill-color-lighter); }.directionPanel > div:not(.modeBadge) { display: grid; gap: 2px; }.directionPanel span { color: var(--el-text-color-secondary); font-size: 10px; }.directionPanel strong { font-size: 13px; }.directionPanel i { color: var(--el-color-primary); font-style: normal; }.modeBadge { padding: 5px 9px; border-radius: 999px; color: var(--el-color-primary); background: var(--el-color-primary-light-9); font-size: 11px; }
.taskSummary { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }.taskSummary > div { display: grid; gap: 4px; padding: 10px; border-radius: 9px; background: var(--el-fill-color-lighter); }.taskSummary span { color: var(--el-text-color-secondary); font-size: 10px; }.taskSummary strong, .taskSummary code { overflow: hidden; font-size: 11px; text-overflow: ellipsis; white-space: nowrap; }.taskCard > p { margin: 12px 0 0; color: var(--el-text-color-secondary); font-size: 11px; line-height: 1.6; }
@media (max-width: 980px) { .workspaceGrid { grid-template-columns: 1fr; }.taskSummary { grid-template-columns: 1fr; } }
</style>
