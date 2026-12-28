<template>
  <div class="providerList">
    <header class="providerHubHeader">
      <div>
        <p class="eyebrow">CLOSED MODEL APIS</p>
        <h3>闭源模型接口</h3>
        <p>按供应商管理 API Key、模型和连接配置。真真 AI、RunningHub CN / AI 站等接口在这里接入；ComfyUI 实例、工作流与运行统一在“ComfyUI 连接中心”管理。</p>
      </div>
    </header>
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
            <el-tag size="small" type="warning" effect="plain">模型接口</el-tag>
            <el-tag v-if="item.version" size="small" type="info" effect="plain">v{{ item.version }}</el-tag>
            <el-text size="small" type="info">{{ item.models.length }} 个模型</el-text>
          </div>
          <el-space class="itemActions" wrap>
            <el-button v-if="item.modelsUrl" text :icon="IconDownload" :loading="fetchingFile === item.fileName" :disabled="!!fetchingFile || !!deletingFile || !!item.loadError || !item.revision" @click="fetchModels(item)">获取模型</el-button>
            <el-button v-if="supportsApiKey(item)" text :icon="IconKey" :disabled="!!fetchingFile || !!deletingFile || !!item.loadError" @click="openProviderKeys(item)">API Key</el-button>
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
    <providerKeyManager
      v-model="keyManagerVisible"
      :providerName="keyManagerProvider?.label ?? ''"
      :models="keyManagerModels"
      :config="keyManagerConfig"
      @save="saveProviderKeys" />
  </div>
</template>

<script setup lang="ts">
import { translate } from "@solodrama/i18n/vue";
import axios from "axios";
import { computed, defineAsyncComponent, onMounted, onBeforeUnmount, ref, shallowRef, type Component } from "vue";
import { ElMessage } from "element-plus";
import { IconPlus, IconSettings, IconEdit, IconTrash, IconDownload, IconCode, IconKey } from "@tabler/icons-vue";
import type { MediaProvider } from "@solodrama/provider-web/types";
import type { ProviderApiKeyEntry } from "@solodrama/providers/providerKeys";
import { saveSettings, settings } from "@/stores/settings";
import { invalidateNodeModels } from "@solodrama/nodes-scaffold/nodeAi";
import providerKeyManager from "../../providerKeyManager.vue";

defineProps<{ visible?: boolean }>();
const mediaProviderDialog = shallowRef<Component>();
const editProviderDialog = shallowRef<Component>();
const providers = ref<MediaProvider[]>([]);
const comfyProviderIds = new Set(["solodramaComfyHub", "solodramaComfy", "solodramaComfyCloud"]);
const visibleProviders = computed(() => providers.value.filter(provider => !comfyProviderIds.has(provider.id) && !provider.label.toLowerCase().includes("comfyui")));
const providerDialogVisible = ref(false);
const editorVisible = ref(false);
const keyManagerVisible = ref(false);
const keyManagerProvider = ref<MediaProvider>();
const keyManagerConfig = ref<Record<string, unknown>>({});
const addMode = ref<"builtin" | "custom">("builtin");
const editingProvider = ref<MediaProvider>();
const editingSourceProvider = ref<MediaProvider>();
const deletingFile = ref("");
const fetchingFile = ref("");
let loadRequest = 0;

function supportsApiKey(provider: MediaProvider) {
  return provider.rules?.some(rule => rule && typeof rule === "object" && (rule as Record<string, unknown>).field === "apiKey") === true;
}

function providerConfig(providerId: string) {
  const configs = settings.value.mediaProviderConfigs;
  if (!configs || typeof configs !== "object" || Array.isArray(configs)) return {};
  const value = (configs as Record<string, unknown>)[providerId];
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

const keyManagerModels = computed(() => (keyManagerProvider.value?.models ?? []).map(model => ({ id: model.id, label: model.label })));

function openProviderKeys(provider: MediaProvider) {
  keyManagerProvider.value = provider;
  keyManagerConfig.value = structuredClone(providerConfig(provider.id));
  keyManagerVisible.value = true;
}

async function saveProviderKeys(apiKeys: ProviderApiKeyEntry[]) {
  const provider = keyManagerProvider.value;
  if (!provider) return;
  try {
    await saveSettings(currentSettings => {
      const configs = currentSettings.mediaProviderConfigs;
      if (configs !== undefined && (!configs || typeof configs !== "object" || Array.isArray(configs))) throw new Error("媒体供应商配置格式无效");
      const current = providerConfig(provider.id);
      return {
        mediaProviderConfigs: {
          ...(configs as Record<string, unknown> | undefined),
          [provider.id]: { ...current, apiKeys, apiKey: apiKeys[0]?.apiKey ?? "" },
        },
      };
    });
    keyManagerVisible.value = false;
    ElMessage.success("API Key 已保存");
  } catch (error) {
    ElMessage.error(axios.isAxiosError(error) ? error.response?.data?.message || error.message : error instanceof Error ? error.message : "保存 API Key 失败，请重试");
  }
}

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
