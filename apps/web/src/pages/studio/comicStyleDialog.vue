<template>
  <el-dialog v-model="visible" title="漫画风格库" width="min(980px, 94vw)" alignCenter appendToBody destroyOnClose>
    <div class="styleToolbar"><el-input v-model="search" clearable placeholder="搜索漫画风格" /><el-select v-model="category" aria-label="风格分类"><el-option value="all" label="全部分类" /><el-option v-for="item in categories" :key="item" :value="item" :label="item" /></el-select><el-button type="primary" :loading="saving" @click="save">应用漫画风格</el-button></div>
    <el-scrollbar maxHeight="68vh">
      <div class="styleGrid">
        <button v-for="style in filteredStyles" :key="style.key" type="button" class="styleCard" :class="{ active: selectedId === style.key }" @click="selectedId = style.key">
          <span>{{ style.groupLabel }}</span><strong>{{ style.nameZh }}</strong><small>{{ style.nameEn }}</small><i>{{ selectedId === style.key ? "已选择" : "选择" }}</i>
        </button>
      </div>
      <el-empty v-if="!filteredStyles.length" description="没有匹配的漫画风格" />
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
.styleToolbar { display: grid; grid-template-columns: minmax(200px, 1fr) 180px auto; gap: 10px; margin-bottom: 14px; }.styleGrid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; padding-right: 8px; }.styleCard { display: grid; min-height: 130px; align-content: end; gap: 5px; padding: 14px; border: 1px solid #303037; border-radius: 12px; color: #f2f2f4; background: linear-gradient(145deg, #242631, #151518 72%); text-align: left; cursor: pointer; }.styleCard:hover, .styleCard.active { border-color: #69b9eb; box-shadow: 0 0 0 2px #69b9eb22; }.styleCard span { color: #78bde8; font-size: 9px; }.styleCard strong { font-size: 15px; }.styleCard small { color: #85858c; font-size: 9px; }.styleCard i { color: #aaaab1; font-size: 9px; font-style: normal; }@media (max-width: 900px) { .styleGrid { grid-template-columns: repeat(2, minmax(0, 1fr)); }.styleToolbar { grid-template-columns: 1fr; } }@media (max-width: 560px) { .styleGrid { grid-template-columns: 1fr; } }
</style>