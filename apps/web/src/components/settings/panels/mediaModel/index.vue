<template>
  <div class="providerList">
    <header class="providerHubHeader">
      <div>
        <p class="eyebrow">GENERATION SOURCES</p>
        <h3>媒体模型</h3>
        <p>管理媒体供应商（Provider）及其图片、视频、音频模型。工作流类接入填写工作流，闭源 API 填写凭据；这里不是模型能力设置，也不是创作技能。</p>
      </div>
      <div class="providerFamilyTabs" role="tablist" aria-label="供应商接入方式">
        <button type="button" :class="{ active: providerFamily === 'all' }" @click="providerFamily = 'all'">全部 <span>{{ providers.length }}</span></button>
        <button type="button" :class="{ active: providerFamily === 'comfyui' }" @click="providerFamily = 'comfyui'">工作流 <span>{{ comfyProviderCount }}</span></button>
        <button type="button" :class="{ active: providerFamily === 'closed' }" @click="providerFamily = 'closed'">闭源 API <span>{{ closedProviderCount }}</span></button>
      </div>
    </header>
    <div v-if="providerFamily !== 'closed'" class="providerGuide">
      <div>
        <strong>{{ providerFamily === 'all' ? '工作流视频优先' : '直接运行工作流' }}</strong>
        <span>本地 Tela 与云端 ComfyUI 共用工作流入口；旧版直连配置仅在排障或迁移时展开。</span>
      </div>
      <el-button v-if="legacyProviderCount" text @click="legacyExpanded = !legacyExpanded">
        {{ legacyExpanded ? '收起兼容配置' : `展开兼容配置 ${legacyProviderCount}` }}
      </el-button>
    </div>
    <div class="itemList">
      <el-card v-for="item in visibleProviders" :key="item.fileName" class="providerItem" shadow="never">
        <div class="providerHeader">
          <div v-if="item.icon" class="providerMark" aria-hidden="true">
            <img class="providerLogo" :src="item.icon" alt="" />
          </div>
          <div class="providerInfo">
            <div class="providerHeading">
              <el-text class="providerName" tag="strong">{{ item.label }}</el-text>
            </div>
            <el-text class="providerId" size="small" type="info" :title="item.fileName">{{ item.fileName }}</el-text>
          </div>
        </div>
        <el-alert v-if="item.loadError" :title="item.loadError" type="error" :closable="false" showIcon />
        <div class="providerFooter">
          <div class="providerMeta">
            <el-tag size="small" :type="providerFamilyOf(item) === 'comfyui' ? 'primary' : 'warning'" effect="plain">{{ providerFamilyLabel(item) }}</el-tag>
            <el-tag v-if="item.version" size="small" type="info" effect="plain">v{{ item.version }}</el-tag>
            <el-text size="small" type="info">{{ item.models.length }} 个模型</el-text>
          </div>
          <el-space class="itemActions" wrap>
            <el-button v-if="item.modelsUrl" text :icon="IconDownload" :loading="fetchingFile === item.fileName" :disabled="!!fetchingFile || !!deletingFile || !!item.loadError || !item.revision" @click="fetchModels(item)">获取模型</el-button>
            <el-button text :icon="IconEdit" :disabled="!!fetchingFile || !!deletingFile || !!item.loadError" @click="editProvider(item)">编辑模型</el-button>
            <el-button text :icon="IconCode" :disabled="!!fetchingFile || !!deletingFile || !item.revision" @click="editProviderCode(item)">编辑代码</el-button>
            <el-popconfirm title="确定删除此供应商及其模型？" confirmButtonText="删除" cancelButtonText="取消" @confirm="deleteProvider(item)">
              <template #reference><el-button text type="danger" :icon="IconTrash" :loading="deletingFile === item.fileName" :disabled="!!fetchingFile || !!deletingFile || !item.revision">删除</el-button></template>
            </el-popconfirm>
          </el-space>
        </div>
      </el-card>
    </div>
    <div class="providerActions">
      <el-button class="addButton" :icon="IconPlus" @click="openAdd('builtin')">添加供应商</el-button>
      <el-button class="addButton" :icon="IconSettings" @click="openAdd('custom')">添加自定义供应商</el-button>
    </div>
    <component :is="mediaProviderDialog" v-model="providerDialogVisible" :mode="addMode" :provider="editingSourceProvider" @added="saveProviderItem" @saved="saveProviderItem" />
    <component :is="editProviderDialog" v-model="editorVisible" :provider="editingProvider" @saved="saveProviderItem" />
  </div>
</template>

<script setup lang="ts">
import { translate } from "@solodrama/i18n/vue";
import axios from "axios";
import { computed, defineAsyncComponent, onMounted, onBeforeUnmount, ref, shallowRef, type Component } from "vue";
import { ElMessage } from "element-plus";
import { IconPlus, IconSettings, IconEdit, IconTrash, IconDownload, IconCode } from "@tabler/icons-vue";
import type { MediaProvider } from "@solodrama/provider-web/types";
import { saveSettings } from "@/stores/settings";
import { invalidateNodeModels } from "@solodrama/nodes-scaffold/nodeAi";

defineProps<{ visible?: boolean }>();
const mediaProviderDialog = shallowRef<Component>();
const editProviderDialog = shallowRef<Component>();
const providers = ref<MediaProvider[]>([]);
type ProviderFamily = "all" | "comfyui" | "closed";
const providerFamily = ref<ProviderFamily>("comfyui");
const workflowProviderIds = new Set(["solodramaComfyHub", "solodramaTela", "solodramaRunningHub"]);
const legacyProviderIds = new Set(["solodramaComfy", "solodramaComfyCloud"]);
const comfyProviderIds = new Set([...workflowProviderIds, ...legacyProviderIds]);
const legacyExpanded = ref(false);
function providerFamilyOf(provider: MediaProvider): Exclude<ProviderFamily, "all"> {
  return comfyProviderIds.has(provider.id) || provider.label.toLowerCase().includes("comfyui") ? "comfyui" : "closed";
}
function providerFamilyLabel(provider: MediaProvider) {
  if (provider.id === "solodramaTela") return "工作流视频";
  if (workflowProviderIds.has(provider.id)) return "ComfyUI / 工作流";
  if (legacyProviderIds.has(provider.id)) return "旧版 ComfyUI 直连";
  return "闭源模型 API";
}
const comfyProviderCount = computed(() => providers.value.filter(provider => providerFamilyOf(provider) === "comfyui").length);
const closedProviderCount = computed(() => providers.value.filter(provider => providerFamilyOf(provider) === "closed").length);
const legacyProviderCount = computed(() => providers.value.filter(provider => legacyProviderIds.has(provider.id)).length);
const visibleProviders = computed(() => {
  const familyProviders = providerFamily.value === "all" ? providers.value : providers.value.filter(provider => providerFamilyOf(provider) === providerFamily.value);
  return providerFamily.value === "comfyui" && !legacyExpanded.value ? familyProviders.filter(provider => !legacyProviderIds.has(provider.id)) : familyProviders;
});
const providerDialogVisible = ref(false);
const editorVisible = ref(false);
const addMode = ref<"builtin" | "custom">("builtin");
const editingProvider = ref<MediaProvider>();
const editingSourceProvider = ref<MediaProvider>();
const deletingFile = ref("");
const fetchingFile = ref("");
let loadRequest = 0;

function refreshInstalled(event: WindowEventMap["solodrama:plugin-installed"]) {
  if (event.detail.type === "provider") void loadProviders();
}
onMounted(() => {
  void loadProviders();
  window.addEventListener("solodrama:plugin-installed", refreshInstalled);
});
onBeforeUnmount(() => {
  loadRequest++;
  window.removeEventListener("solodrama:plugin-installed", refreshInstalled);
});

async function loadProviders() {
  const request = ++loadRequest;
  try {
    const { data } = await axios.get<{ data: MediaProvider[] }>("/api/providers/media/list");
    if (request === loadRequest) providers.value = data.data;
  } catch (error) {
    if (request === loadRequest) ElMessage.error(axios.isAxiosError(error) ? error.response?.data?.message || error.message : "读取媒体供应商失败");
  }
}

function openAdd(mode: "builtin" | "custom") {
  mediaProviderDialog.value ??= defineAsyncComponent(() => import("./addCustomProviderDialog.vue"));
  editingSourceProvider.value = undefined;
  addMode.value = mode;
  providerDialogVisible.value = true;
}

function editProviderCode(provider: MediaProvider) {
  if (provider.id === "solodrama" || fetchingFile.value || deletingFile.value || !provider.revision) return;
  openAdd("custom");
  editingSourceProvider.value = provider;
}

function editProvider(provider: MediaProvider) {
  if (provider.id === "solodrama" || fetchingFile.value || deletingFile.value || provider.loadError) return;
  editProviderDialog.value ??= defineAsyncComponent(() => import("./editProviderDialog.vue"));
  editingProvider.value = provider;
  editorVisible.value = true;
}

async function fetchModels(provider: MediaProvider) {
  if (provider.id === "solodrama" || fetchingFile.value || deletingFile.value || !provider.modelsUrl || !provider.revision || provider.loadError) return;
  fetchingFile.value = provider.fileName;
  try {
    const { data } = await axios.post<{ code: number; data: MediaProvider; message: string }>("/api/providers/media/models", {
      fileName: provider.fileName, revision: provider.revision,
    }, { timeout: 35000, headers: { "x-solodrama-workspace": "1" } });
    if (data.code !== 200 || !data.data) throw new Error(data.message || "获取模型失败");
    saveProviderItem(data.data);
    invalidateNodeModels("media");
    ElMessage.success("模型列表已更新");
  } catch (error) {
    ElMessage.error(axios.isAxiosError(error) ? error.response?.data?.message || error.message : error instanceof Error ? error.message : "获取模型失败，请重试");
  } finally { fetchingFile.value = ""; }
}

async function deleteProvider(provider: MediaProvider) {
  if (provider.id === "solodrama" || fetchingFile.value || deletingFile.value || !provider.revision) return;
  deletingFile.value = provider.fileName;
  let deleted = false;
  try {
    await axios.delete("/api/providers/media/delete", { data: { fileName: provider.fileName, revision: provider.revision }, headers: { "x-solodrama-workspace": "1" } });
    deleted = true;
    loadRequest++;
    invalidateNodeModels("media");
    providers.value = providers.value.filter(item => item.fileName !== provider.fileName);
    await saveSettings(settings => {
      const configs = settings.mediaProviderConfigs;
      if (!configs || typeof configs !== "object" || Array.isArray(configs) || !Object.hasOwn(configs, provider.id)) return;
      const current = { ...configs } as Record<string, unknown>;
      delete current[provider.id];
      return { mediaProviderConfigs: current };
    });
  } catch (error) {
    const message = axios.isAxiosError(error) ? error.response?.data?.message || error.message : error instanceof Error ? error.message : translate("删除失败，请重试");
    ElMessage.error(deleted ? `供应商已删除，但相关连接配置清理失败：${message}` : message);
  } finally { deletingFile.value = ""; }
}

function saveProviderItem(provider: MediaProvider) {
  loadRequest++;
  const index = providers.value.findIndex(item => item.fileName === provider.fileName);
  if (index < 0) providers.value.push(provider);
  else providers.value.splice(index, 1, provider);
}
</script>

<style lang="scss" scoped src="../../providerList.scss"></style>
