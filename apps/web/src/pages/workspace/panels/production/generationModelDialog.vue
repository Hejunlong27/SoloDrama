<template>
  <el-dialog v-model="visible" title="项目默认生成模型" width="min(1120px, 94vw)" alignCenter appendToBody destroyOnClose>
    <p class="intro">从当前已连接的生成式模型中读取。Agent 与工作台在未单独指定模型时，使用这里保存的项目默认值。</p>
    <div class="modelTabs" role="tablist" aria-label="生成模型类型">
      <button v-for="tab in tabs" :key="tab.value" type="button" role="tab" :aria-selected="kind === tab.value" :class="{ active: kind === tab.value }" @click="kind = tab.value">{{ tab.label }}</button>
    </div>
    <div class="modelTable" v-loading="loading">
      <button v-for="model in currentModels" :key="modelKey(model)" type="button" class="modelRow" :class="{ active: selectedKeys[kind] === modelKey(model) }" @click="selectedKeys[kind] = modelKey(model)">
        <span class="modelMark">{{ model.label.slice(0, 1) }}</span>
        <span class="modelInfo"><strong>{{ model.label }}</strong><small>{{ model.providerLabel || model.providerId }}</small></span>
        <span class="capability">{{ capabilityLabel(model) }}</span>
        <span class="balance">{{ balanceText(model.providerId) }}</span>
        <span class="radio">{{ selectedKeys[kind] === modelKey(model) ? '✓' : '' }}</span>
      </button>
      <el-empty v-if="!currentModels.length" description="当前类型还没有已连接模型" :imageSize="54" />
    </div>
    <div class="hint">模型列表和供应商额度会随设置及供应商连接状态刷新；供应商未提供额度接口时显示“额度未提供”，不会伪造成 0。</div>
    <template #footer><el-button @click="visible = false">取消</el-button><el-button type="primary" :loading="saving" @click="save">保存项目默认模型</el-button></template>
  </el-dialog>
</template>

<script setup lang="ts">
import { resolveMediaProviderId } from "@solodrama/tools-scaffold/mediaCompat";
import { computed, reactive, ref, watch } from "vue";
import { ElMessage } from "element-plus";
import type { ProjectGenerationModel, SoloDramaProjectSettings } from "@solodrama/node-shared/projectSettings";
import { projectSettingsPath, readSoloDramaProject } from "@solodrama/node-shared/projectSettings";
import { filterGenerationModels } from "@solodrama/node-shared/mediaModelFilter";
import { providerBalances, useProviderBalances } from "@/lib/providerBilling";
import { buildProjectSettings } from "@/lib/projectDefaults";
import useWorkspaceFiles from "@/lib/workspaceFiles";

type ModelKind = "text" | "image" | "video" | "audio";
type Model = { providerId: string; providerLabel?: string; modelId: string; label: string; type?: "image" | "video" | "audio"; category?: string };
const props = defineProps<{ directory: string; mediaModels: Model[]; languageModels: Model[] }>();
const visible = defineModel<boolean>({ default: false });
const emit = defineEmits<{ saved: [settings: SoloDramaProjectSettings] }>();
const files = useWorkspaceFiles(() => props.directory);
const kind = ref<ModelKind>("image");
const loading = ref(false);
const saving = ref(false);
const project = ref<SoloDramaProjectSettings>();
const selectedKeys = reactive<Record<ModelKind, string>>({ text: "", image: "", video: "", audio: "" });
const tabs = [{ label: "生图模型", value: "image" }, { label: "视频模型", value: "video" }, { label: "音频模型", value: "audio" }, { label: "文本模型", value: "text" }] as const;
useProviderBalances();
function modelsFor(type: ModelKind) {
  return type === "text" ? props.languageModels : filterGenerationModels(props.mediaModels.filter(model => model.type === type));
}
function providerIdsFor(type: ModelKind) {
  return new Set(modelsFor(type).map(model => model.providerId));
}
const currentModels = computed(() => modelsFor(kind.value));
watch(visible, async value => {
  if (!value || !props.directory) return;
  loading.value = true;
  try {
    project.value = await readSoloDramaProject(files);
    if (!project.value) {
      const name = props.directory.split(/[\/]/).filter(Boolean).at(-1) || "SoloDrama 项目";
      project.value = buildProjectSettings({ name, aspectRatio: "9:16", resolution: "1080P", width: 1080, height: 1920, styleKey: "", stylePrompt: "", language: "zh-CN", directorSkill: "", episodeCount: 1, episodeSeconds: 90, fps: 30, tts: { voice: "", speed: 1 } });
    }
    for (const tab of tabs) selectedKeys[tab.value] = selectionKey(project.value.generationModels?.[tab.value], tab.value);
  } catch (error) { ElMessage.error(error instanceof Error ? error.message : "读取项目模型设置失败"); }
  finally { loading.value = false; }
}, { immediate: true });

function modelKey(model: Model) { return JSON.stringify([resolveMediaProviderId(model.providerId, providerIdsFor(kind.value)), model.modelId]); }
function selectionKey(value: ProjectGenerationModel | undefined, type: ModelKind) {
  return value ? JSON.stringify([resolveMediaProviderId(value.providerId, providerIdsFor(type)), value.modelId]) : "";
}
function pickModel(key: string, type: ModelKind = kind.value) {
  try {
    const value = JSON.parse(key);
    const providerIds = providerIdsFor(type);
    const providerId = resolveMediaProviderId(value[0], providerIds);
    return modelsFor(type).find(model => resolveMediaProviderId(model.providerId, providerIds) === providerId && model.modelId === value[1]);
  }
  catch { return undefined; }
}
function capabilityLabel(model: Model) {
  if (kind.value === "text") return "文本理解";
  if (model.type === "image") return "图像生成 / 编辑";
  if (model.type === "video") return model.category === "工作流视频" || model.providerId === "solodramaTela" ? "工作流视频" : "视频生成";
  return "音频生成";
}
function balanceText(providerId: string) {
  const entry = providerBalances.value.find(item => item.id === providerId);
  if (entry?.loading) return "额度查询中";
  if (entry?.error) return "额度不可用";
  if (entry?.balance) {
    const value = entry.balance.keyBalance == null ? entry.balance.balance : Math.min(entry.balance.balance, entry.balance.keyBalance);
    return `余额 ${new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 2 }).format(value)} ${entry.balance.unit}`;
  }
  return entry ? "额度未提供" : "按量计费 / 未提供";
}
async function save() {
  if (!project.value || saving.value) return;
  saving.value = true;
  try {
    const generationModels = { ...(project.value.generationModels ?? {}) };
    for (const tab of tabs) {
      const model = pickModel(selectedKeys[tab.value], tab.value);
      if (selectedKeys[tab.value] && !model) throw new Error(`请选择有效的${tab.label}`);
      if (model) generationModels[tab.value] = { providerId: model.providerId, modelId: model.modelId };
      else delete generationModels[tab.value];
    }
    project.value = { ...project.value, generationModels, updatedAt: new Date().toISOString() };
    await files.writeJson(projectSettingsPath, project.value);
    emit("saved", project.value);
    ElMessage.success("项目默认生成模型已保存");
    visible.value = false;
  } catch (error) { ElMessage.error(error instanceof Error ? error.message : "保存项目模型设置失败"); }
  finally { saving.value = false; }
}
</script>

<style scoped lang="scss">
.intro { margin: 0 0 14px; color: var(--el-text-color-secondary); font-size: 12px; line-height: 1.7; }
.modelTabs { display: flex; gap: 4px; padding: 4px; border-radius: 9px; background: var(--el-fill-color-lighter); }
.modelTabs button { height: 30px; padding: 0 12px; border: 0; border-radius: 6px; background: transparent; color: var(--el-text-color-secondary); font: inherit; font-size: 12px; cursor: pointer; }
.modelTabs button.active { color: var(--el-color-primary); background: var(--el-bg-color-overlay); box-shadow: 0 1px 4px #0000001f; }
.modelTable { display: grid; gap: 7px; min-height: 220px; margin-top: 14px; }
.modelRow { display: grid; grid-template-columns: 34px minmax(0, 1fr) 120px 150px 24px; gap: 12px; align-items: center; width: 100%; padding: 11px 12px; border: 1px solid var(--el-border-color-lighter); border-radius: 9px; color: inherit; background: var(--el-bg-color-overlay); text-align: left; cursor: pointer; }
.modelRow:hover, .modelRow.active { border-color: var(--el-color-primary); background: var(--el-color-primary-light-9); }
.modelMark { display: grid; width: 30px; height: 30px; place-items: center; border-radius: 7px; color: var(--el-color-primary); background: var(--el-fill-color-light); font-size: 12px; font-weight: 700; }
.modelInfo { min-width: 0; }.modelInfo strong, .modelInfo small { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }.modelInfo strong { font-size: 13px; }.modelInfo small { margin-top: 3px; color: var(--el-text-color-secondary); font-size: 10px; }
.capability, .balance { padding: 4px 7px; border-radius: 5px; color: var(--el-text-color-secondary); background: var(--el-fill-color-light); font-size: 10px; text-align: center; }.balance { color: var(--el-color-primary); background: var(--el-color-primary-light-9); }
.radio { display: grid; width: 20px; height: 20px; place-items: center; border: 1px solid var(--el-border-color); border-radius: 50%; color: transparent; font-size: 10px; }.modelRow.active .radio { border-color: var(--el-color-primary); color: #fff; background: var(--el-color-primary); }
.hint { margin-top: 12px; padding: 9px 10px; border-radius: 7px; color: var(--el-text-color-secondary); background: var(--el-fill-color-lighter); font-size: 11px; line-height: 1.6; }
@media (max-width: 760px) { .modelRow { grid-template-columns: 34px minmax(0, 1fr) 24px; }.capability, .balance { display: none; } }
</style>
