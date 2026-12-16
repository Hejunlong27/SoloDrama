<template>
  <el-dialog v-model="visible" title="全局画风" width="min(1180px, 94vw)" alignCenter appendToBody destroyOnClose>
    <div class="styleToolbar">
      <el-input v-model="search" clearable placeholder="搜索风格" aria-label="搜索风格" />
      <el-segmented v-model="group" :options="groupOptions" aria-label="画风分组" />
      <el-button type="primary" :loading="saving" @click="save">应用全局画风</el-button>
    </div>
    <p v-if="currentStyle" class="currentStyle">当前画风：{{ currentStyle.nameZh }}</p>
    <el-scrollbar maxHeight="44vh">
      <div v-if="filteredStyles.length" class="styleGrid">
        <button
          v-for="(style, index) in filteredStyles"
          :key="style.key"
          type="button"
          class="styleCard"
          :class="{ active: form.styleKey === style.key }"
          :aria-pressed="form.styleKey === style.key"
          @click="selectStyle(style.key)">
          <span class="stylePreview" :style="styleCardBackground(style.key, style.groupKey, index)">
            <img v-if="stylePreviewImages[style.key]" :src="stylePreviewImages[style.key]" :alt="`${style.nameZh}展示样图`" loading="lazy" />
            <span class="styleGroup">{{ style.groupLabel }}</span>
            <span v-if="form.styleKey === style.key" class="selectedBadge">已选择</span>
          </span>
          <span class="styleBody">
            <strong>{{ style.nameZh }}</strong>
            <small>{{ compact(style.promptZh, 68) }}</small>
            <i>{{ form.styleKey === style.key ? '当前项目画风' : '点击选择' }}</i>
          </span>
        </button>
      </div>
      <el-empty v-else description="没有匹配的画风" :imageSize="64" />
    </el-scrollbar>
    <el-form labelPosition="top" class="stylePrompt">
      <el-form-item label="画风提示词">
        <el-input v-model="form.stylePrompt" type="textarea" :rows="3" resize="vertical" />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="saving" @click="save">保存</el-button>
    </template>
  </el-dialog>
</template>
<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from "vue";
import { ElMessage } from "element-plus";
import { enabledStyleGroups, getStylePrompt, readEnabledStyleKeys, styleByKey, stylePreferenceEvent, type StyleLibraryItem } from "@solodrama/node-shared/styleLibrary";
import { projectSettingsPath, readSoloDramaProject, type SoloDramaProjectSettings } from "@solodrama/node-shared/projectSettings";
import useWorkspaceFiles from "@/lib/workspaceFiles";
import { buildProjectSettings } from "@/lib/projectDefaults";
import { stylePreviewImages, stylePreviewStyle } from "@/lib/stylePreviews";

const visible = defineModel<boolean>({ default: false });
const props = defineProps<{ directory: string }>();
const emit = defineEmits<{ saved: [settings: SoloDramaProjectSettings] }>();
const files = useWorkspaceFiles(() => props.directory);
const project = ref<SoloDramaProjectSettings>();
const search = ref("");
const group = ref("all");
const saving = ref(false);
const form = reactive({ styleKey: "", stylePrompt: "" });
const groups = ref(enabledStyleGroups());
const groupOptions = computed(() => [{ label: "全部", value: "all" }, ...groups.value.map(item => ({ label: item.label, value: item.key }))]);
const currentStyle = computed(() => styleByKey.get(form.styleKey));
const filteredStyles = computed(() => {
  const query = search.value.trim().toLowerCase();
  return groups.value.flatMap(item => item.styles).filter(item => (group.value === "all" || item.groupKey === group.value)
    && (!query || [item.nameZh, item.nameEn, item.promptZh, item.promptEn].some(value => value.toLowerCase().includes(query))));
});
function refreshGroups() { groups.value = enabledStyleGroups(readEnabledStyleKeys()); }
onMounted(() => window.addEventListener(stylePreferenceEvent, refreshGroups));
onBeforeUnmount(() => window.removeEventListener(stylePreferenceEvent, refreshGroups));
watch(visible, async value => {
  if (!value || !props.directory) return;
  try {
    project.value = await readSoloDramaProject(files);
    if (!project.value) {
      const name = props.directory.split(/[\\/]/).filter(Boolean).at(-1) || "SoloDrama 项目";
      project.value = buildProjectSettings({ name, aspectRatio: "9:16", resolution: "1080P", width: 1080, height: 1920, styleKey: "", stylePrompt: "", language: "zh-CN", directorSkill: "", episodeCount: 1, episodeSeconds: 90, fps: 30, tts: { voice: "", speed: 1 } });
    }
    form.styleKey = project.value.styleKey || "";
    form.stylePrompt = project.value.stylePrompt || getStylePrompt(form.styleKey);
  } catch (error) { ElMessage.error(error instanceof Error ? error.message : "读取项目画风失败"); }
}, { immediate: true });

function selectStyle(key: string) {
  form.styleKey = key;
  form.stylePrompt = getStylePrompt(key);
}
function compact(value: string, max: number) {
  return value.length > max ? `${value.slice(0, max)}…` : value;
}
function styleCardBackground(key: string, groupKey: StyleLibraryItem["groupKey"], index: number) {
  return stylePreviewStyle(key, groupKey, index);
}
async function save() {
  if (!project.value || saving.value) return;
  saving.value = true;
  try {
    project.value = { ...project.value, styleKey: form.styleKey, stylePrompt: form.stylePrompt.trim(), updatedAt: new Date().toISOString() };
    await files.writeJson(projectSettingsPath, project.value);
    emit("saved", project.value);
    ElMessage.success("全局画风已保存");
    visible.value = false;
  } catch (error) { ElMessage.error(error instanceof Error ? error.message : "保存全局画风失败"); }
  finally { saving.value = false; }
}
</script>
<style scoped lang="scss">
.styleToolbar { display: grid; grid-template-columns: minmax(180px, 1fr) auto auto; gap: 10px; margin-bottom: 12px; }
.currentStyle { margin: 0 0 10px; color: var(--el-color-primary); font-size: 12px; font-weight: 600; }
.styleGrid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; padding: 0 6px 4px 0; }
.styleCard { display: flex; min-width: 0; flex-direction: column; padding: 0; overflow: hidden; border: 1px solid var(--studio-border); border-radius: 13px; color: var(--studio-text); background: var(--studio-surface); box-shadow: 0 2px 10px rgb(31 43 64 / 5%); text-align: left; cursor: pointer; transition: border-color .16s ease, box-shadow .16s ease, transform .16s ease; }
.styleCard:hover { transform: translateY(-2px); border-color: color-mix(in srgb, var(--el-color-primary) 40%, var(--studio-border)); box-shadow: 0 8px 22px rgb(31 43 64 / 10%); }
.styleCard:focus-visible { outline: 2px solid var(--el-color-primary); outline-offset: 2px; }
.styleCard.active { border-color: var(--el-color-primary); box-shadow: 0 0 0 2px color-mix(in srgb, var(--el-color-primary) 22%, transparent), 0 8px 22px rgb(31 43 64 / 10%); }
.stylePreview { position: relative; display: block; overflow: hidden; aspect-ratio: 16 / 10; background: linear-gradient(150deg, var(--stylePreviewStart), var(--stylePreviewMid) 62%, var(--stylePreviewAccent)); }
.stylePreview::before { position: absolute; inset: 0; background: radial-gradient(circle at 78% 22%, rgb(255 255 255 / 24%), transparent 36%); content: ""; pointer-events: none; }
.stylePreview img { position: relative; display: block; width: 100%; height: 100%; object-fit: cover; }
.styleGroup { position: absolute; left: 9px; top: 9px; padding: 3px 7px; border-radius: 6px; color: #fff; background: rgb(20 24 32 / 54%); font-size: 10px; backdrop-filter: blur(6px); }
.selectedBadge { position: absolute; right: 9px; top: 9px; padding: 3px 7px; border-radius: 6px; color: #fff; background: var(--el-color-primary); font-size: 10px; font-weight: 650; }
.styleBody { display: grid; min-width: 0; gap: 5px; padding: 11px 12px 12px; }
.styleBody strong { overflow: hidden; font-size: 14px; text-overflow: ellipsis; white-space: nowrap; }
.styleBody small { display: -webkit-box; min-height: 32px; overflow: hidden; color: var(--studio-text-muted); font-size: 10px; line-height: 1.55; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.styleBody i { color: var(--studio-text-muted); font-size: 10px; font-style: normal; }
.styleCard.active .styleBody i { color: var(--el-color-primary); font-weight: 650; }
.stylePrompt { margin-top: 14px; }
@media (max-width: 980px) { .styleGrid { grid-template-columns: repeat(3, minmax(0, 1fr)); } .styleToolbar { grid-template-columns: 1fr; } }
@media (max-width: 640px) { .styleGrid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (prefers-reduced-motion: reduce) { .styleCard { transition: none; } }
</style>