<template>
  <el-dialog v-model="visible" title="漫画风格库" width="min(980px, 94vw)" alignCenter appendToBody destroyOnClose>
    <div class="styleToolbar"><el-input v-model="search" clearable placeholder="搜索漫画风格" /><el-select v-model="category" aria-label="风格分类"><el-option value="all" label="全部分类" /><el-option v-for="item in categories" :key="item" :value="item" :label="item" /></el-select><el-button type="primary" :loading="saving" @click="save">应用漫画风格</el-button></div>
    <el-scrollbar maxHeight="64vh">
      <div v-if="filteredStyles.length" class="styleGrid">
        <button v-for="style in filteredStyles" :key="style.key" type="button" class="styleCard" :class="{ active: selectedId === style.key }" :aria-pressed="selectedId === style.key" @click="selectedId = style.key">
          <span class="stylePreview">
            <img v-if="stylePreviewImages[style.key]" :src="stylePreviewImages[style.key]" :alt="`${style.nameZh}展示样图`" loading="lazy" />
            <span class="styleGroup">{{ style.groupLabel }}</span>
            <span v-if="selectedId === style.key" class="selectedBadge">已选择</span>
          </span>
          <span class="styleBody"><strong>{{ style.nameZh }}</strong><small>{{ style.nameEn }}</small><i>{{ selectedId === style.key ? "当前风格" : "点击选择" }}</i></span>
        </button>
      </div>
      <el-empty v-else description="没有匹配的漫画风格" />
    </el-scrollbar>
    <template #footer><el-button @click="visible = false">取消</el-button><el-button type="primary" :loading="saving" @click="save">保存</el-button></template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { ElButton, ElDialog, ElEmpty, ElInput, ElMessage, ElOption, ElScrollbar, ElSelect } from "element-plus";
import { styleLibrary } from "@solodrama/node-shared/styleLibrary";
import { projectSettingsPath, readSoloDramaProject, type SoloDramaProjectSettings } from "@solodrama/node-shared/projectSettings";
import useWorkspaceFiles from "@/lib/workspaceFiles";
import { stylePreviewImages } from "@/lib/stylePreviews";

const visible = defineModel<boolean>({ default: false });
const props = defineProps<{ directory: string }>();
const emit = defineEmits<{ saved: [settings: SoloDramaProjectSettings] }>();
const search = ref("");
const category = ref("all");
const selectedId = ref("");
const saving = ref(false);
const project = ref<SoloDramaProjectSettings>();
const categories = [...new Set(styleLibrary.map(item => item.groupLabel))];
const filteredStyles = computed(() => {
  const query = search.value.trim().toLowerCase();
  return styleLibrary.filter(item => (category.value === "all" || item.groupLabel === category.value)
    && (!query || [item.nameZh, item.nameEn, item.promptZh, item.key].some(value => value.toLowerCase().includes(query))));
});
watch(visible, async value => {
  if (!value || !props.directory) return;
  try {
    project.value = await readSoloDramaProject(useWorkspaceFiles(props.directory));
    selectedId.value = [project.value?.comic?.styleId, project.value?.styleKey].find(id => styleLibrary.some(item => item.key === id)) || styleLibrary[0]?.key || "";
  } catch (error) { ElMessage.error(error instanceof Error ? error.message : "读取漫画风格失败"); }
}, { immediate: true });
async function save() {
  if (!project.value || saving.value) return;
  const style = styleLibrary.find(item => item.key === selectedId.value);
  if (!style) return;
  saving.value = true;
  try {
    project.value = {
      ...project.value,
      styleKey: style.key,
      stylePrompt: style.promptZh,
      comic: project.value.comic ? { ...project.value.comic, styleId: style.key, styleName: style.nameZh } : { styleId: style.key, styleName: style.nameZh, audience: "general", genreIds: [], chapterCount: 10 },
      updatedAt: new Date().toISOString(),
    };
    await useWorkspaceFiles(props.directory).writeJson(projectSettingsPath, project.value);
    emit("saved", project.value);
    ElMessage.success("漫画风格已保存");
    visible.value = false;
  } catch (error) { ElMessage.error(error instanceof Error ? error.message : "保存漫画风格失败"); }
  finally { saving.value = false; }
}
</script>

<style scoped lang="scss">
.styleToolbar { display: grid; grid-template-columns: minmax(200px, 1fr) 180px auto; gap: 10px; margin-bottom: 14px; }
.styleGrid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; padding-right: 8px; }
.styleCard { display: flex; min-width: 0; flex-direction: column; padding: 0; overflow: hidden; border: 1px solid var(--studio-border); border-radius: 13px; color: var(--studio-text); background: var(--studio-surface); box-shadow: 0 2px 10px rgb(31 43 64 / 5%); text-align: left; cursor: pointer; transition: border-color .16s ease, box-shadow .16s ease, transform .16s ease; }
.styleCard:hover { transform: translateY(-2px); border-color: color-mix(in srgb, var(--el-color-primary) 40%, var(--studio-border)); box-shadow: 0 8px 22px rgb(31 43 64 / 10%); }
.styleCard:focus-visible { outline: 2px solid var(--el-color-primary); outline-offset: 2px; }
.styleCard.active { border-color: var(--el-color-primary); box-shadow: 0 0 0 2px color-mix(in srgb, var(--el-color-primary) 22%, transparent); }
.stylePreview { position: relative; display: block; overflow: hidden; aspect-ratio: 16 / 10; background: linear-gradient(145deg, var(--studio-surface-muted), var(--studio-surface-soft)); }
.stylePreview img { display: block; width: 100%; height: 100%; object-fit: cover; }
.styleGroup { position: absolute; left: 9px; top: 9px; padding: 3px 7px; border-radius: 6px; color: #fff; background: rgb(20 24 32 / 54%); font-size: 10px; backdrop-filter: blur(6px); }
.selectedBadge { position: absolute; right: 9px; top: 9px; padding: 3px 7px; border-radius: 6px; color: #fff; background: var(--el-color-primary); font-size: 10px; font-weight: 650; }
.styleBody { display: grid; min-width: 0; gap: 4px; padding: 11px 12px 12px; }
.styleBody strong { overflow: hidden; font-size: 14px; text-overflow: ellipsis; white-space: nowrap; }
.styleBody small { overflow: hidden; color: var(--studio-text-muted); font-size: 10px; text-overflow: ellipsis; white-space: nowrap; }
.styleBody i { color: var(--studio-text-muted); font-size: 10px; font-style: normal; }
.styleCard.active .styleBody i { color: var(--el-color-primary); font-weight: 650; }
@media (max-width: 900px) { .styleGrid { grid-template-columns: repeat(2, minmax(0, 1fr)); } .styleToolbar { grid-template-columns: 1fr; } }
@media (max-width: 560px) { .styleGrid { grid-template-columns: 1fr; } }
@media (prefers-reduced-motion: reduce) { .styleCard { transition: none; } }
</style>