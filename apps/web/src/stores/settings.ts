import axios from "axios";
import { normalizeLocale } from "@solodrama/i18n";
import { computed, nextTick, ref, watch } from "vue";
import { ElMessage } from "element-plus";
import { getNodeModelKey, invalidateNodeModels, readNodeModels, subscribeNodeModels } from "@solodrama/nodes-scaffold/nodeAi";
import { canvasShortcutFields, defaultCanvasShortcuts, getShortcutBindings, isShortcutAllowed, normalizeShortcut, type CanvasShortcuts } from "@/lib/canvasShortcuts";
import { normalizeNodeMenu, type StoredNodeMenuItem } from "@solodrama/server/nodeMenu";
import { nodeToolPermissionsSchema } from "@solodrama/tool-canvas/runtime";
import type { ReasoningEfforts, ThinkingLevel } from "@solodrama/server/modelReasoning";
import type { ProviderApiKeyEntry } from "@solodrama/providers/providerKeys";
import { currentUser, publicWeb } from "@/stores/multiTenant";
import { defaultEnabledStyleKeys, migrateEnabledStyleKeys, normalizeCustomStyles, normalizeEnabledStyleKeys, presetStyleRevision, registerCustomStyles, writeEnabledStyleKeys } from "@solodrama/node-shared/styleLibrary";
import "element-plus/es/components/message/style/css";

export const settings = ref<Record<string, unknown>>({});
export const agentNodeToolPermissions = computed(() => nodeToolPermissionsSchema.parse(settings.value.agentNodeTools ?? {}));
// ACT: 页面在 loadSettings 完成后才挂载，加载标记仅保留在设置初始化与自动保存内部。
let settingsReady = false;
let saveQueue = Promise.resolve();
let applyingSettings = false;
let multiTenantVersion = 0;
let settingsRevision: number | undefined;

export const multiTenantEnabled = computed(() => settings.value.multiTenantEnabled === true);

export function applyMultiTenantEnabled(enabled: boolean) {
  multiTenantVersion++;
  if (settings.value.multiTenantEnabled === enabled) return;
  const previous = applyingSettings;
  applyingSettings = true;
  try { settings.value = { ...settings.value, multiTenantEnabled: enabled }; }
  finally { applyingSettings = previous; }
}

export const settingsStorage = {
  getItem(key: string) {
    const stores = settings.value.stores as Record<string, unknown> | undefined;
    if (stores && Object.hasOwn(stores, key)) return JSON.stringify(stores[key]);
    if (publicWeb.value) return null;
    // ACT: 只迁移当前来源可读取的旧缓存，保留原值；不同端口的 localStorage 不能互读。
    const value = localStorage.getItem(key);
    if (value !== null) settingsStorage.setItem(key, value);
    return value;
  },
  setItem(key: string, value: string) {
    settings.value.stores = { ...(settings.value.stores as Record<string, unknown> | undefined), [key]: JSON.parse(value) };
  },
};

export const defaultUiSettings = { theme: "dark", language: "system", primaryColor: "#409eff", fontScale: 100, mobileScale: 75, radius: 8, startupAnimation: true };
export type ComfyHubCompatibilityCheck = {
  instanceId: string;
  workflowVersion?: number;
  compatible: boolean;
  missingNodes: string[];
  missingModels: string[];
  checkedAt: number;
};
export type ComfyHubCompatibilitySettings = {
  defaultInstanceId?: string;
  checks: Record<string, ComfyHubCompatibilityCheck>;
};

function normalizeComfyHubCompatibility(value: unknown): ComfyHubCompatibilitySettings {
  const source = value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
  const checksSource = source.checks && typeof source.checks === "object" && !Array.isArray(source.checks)
    ? source.checks as Record<string, unknown> : {};
  const checks: Record<string, ComfyHubCompatibilityCheck> = {};
  for (const [workflowId, raw] of Object.entries(checksSource)) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
    const item = raw as Record<string, unknown>;
    if (typeof item.instanceId !== "string" || !item.instanceId || typeof item.compatible !== "boolean" || typeof item.checkedAt !== "number") continue;
    checks[workflowId] = {
      instanceId: item.instanceId,
      ...(typeof item.workflowVersion === "number" ? { workflowVersion: item.workflowVersion } : {}),
      compatible: item.compatible,
      missingNodes: Array.isArray(item.missingNodes) ? item.missingNodes.filter((node): node is string => typeof node === "string") : [],
      missingModels: Array.isArray(item.missingModels) ? item.missingModels.filter((model): model is string => typeof model === "string") : [],
      checkedAt: item.checkedAt,
    };
  }
  return {
    ...(typeof source.defaultInstanceId === "string" && source.defaultInstanceId ? { defaultInstanceId: source.defaultInstanceId } : {}),
    checks,
  };
}

export const uiSettings = computed(() => {
  const raw = settings.value.ui;
  const ui = raw && typeof raw === "object" && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
  return {
    language: normalizeLocale(ui.language) ?? "system" as const,
    theme: ui.theme === "light" || ui.theme === "dark" || ui.theme === "system" ? ui.theme : defaultUiSettings.theme,
    primaryColor: typeof ui.primaryColor === "string" && /^#[\da-f]{6}$/i.test(ui.primaryColor) ? ui.primaryColor : defaultUiSettings.primaryColor,
    fontScale: typeof ui.fontScale === "number" && Number.isFinite(ui.fontScale) ? Math.min(125, Math.max(85, ui.fontScale)) : defaultUiSettings.fontScale,
    mobileScale: typeof ui.mobileScale === "number" && Number.isFinite(ui.mobileScale) ? Math.min(100, Math.max(50, ui.mobileScale)) : defaultUiSettings.mobileScale,
    radius: typeof ui.radius === "number" && Number.isFinite(ui.radius) ? Math.min(16, Math.max(0, ui.radius)) : defaultUiSettings.radius,
    startupAnimation: ui.startupAnimation !== false,
  };
});

export function updateUiSettings(patch: Partial<typeof defaultUiSettings>) {
  const current = settings.value.ui;
  settings.value = { ...settings.value, ui: { ...(current && typeof current === "object" && !Array.isArray(current) ? current : {}), ...patch } };
}

export const generalSettings = computed(() => {
  const raw = settings.value.general;
  const general = raw && typeof raw === "object" && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
  const shortcuts = general.canvasShortcuts && typeof general.canvasShortcuts === "object" && !Array.isArray(general.canvasShortcuts)
    ? general.canvasShortcuts as Record<string, unknown> : {};
  const savedBindings = new Map(canvasShortcutFields.flatMap(field => {
    const value = shortcuts[field.id];
    const binding = typeof value === "string" ? normalizeShortcut(value) : undefined;
    return binding !== undefined && isShortcutAllowed(field, binding) ? [[field.id, binding] as const] : [];
  }));
  return {
    nodeMenu: normalizeNodeMenu(general.nodeMenu),
    agentNotificationsEnabled: general.agentNotificationsEnabled !== false,
    customStyles: normalizeCustomStyles(general.customStyles),
    enabledStyleKeys: normalizeEnabledStyleKeys(general.enabledStyleKeys ?? defaultEnabledStyleKeys),
    canvasCompositingEnabled: general.canvasCompositingEnabled === true,
    canvasEdgeAnimationEnabled: general.canvasEdgeAnimationEnabled !== false,
    canvasEdgeColorMode: general.canvasEdgeColorMode === "none" || general.canvasEdgeColorMode === "custom" ? general.canvasEdgeColorMode : "theme",
    canvasEdgeColor: typeof general.canvasEdgeColor === "string" && /^#[\da-f]{6}$/i.test(general.canvasEdgeColor) ? general.canvasEdgeColor : defaultUiSettings.primaryColor,
    comfyHubCompatibility: normalizeComfyHubCompatibility(general.comfyHubCompatibility),
    canvasShortcuts: Object.fromEntries(canvasShortcutFields.map(field => {
      if (savedBindings.has(field.id)) return [field.id, savedBindings.get(field.id)];
      const binding = defaultCanvasShortcuts[field.id];
      const conflicts = canvasShortcutFields.some(other => other.gesture === field.gesture
        && getShortcutBindings(savedBindings.get(other.id) ?? "").some(value => getShortcutBindings(binding).includes(value)));
      return [field.id, conflicts ? "" : binding];
    })) as CanvasShortcuts,
  };
});

export function updateGeneralSettings(patch: Omit<Partial<typeof generalSettings.value>, "nodeMenu"> & { nodeMenu?: StoredNodeMenuItem[] }) {
  const current = settings.value.general;
  if (Object.hasOwn(patch, "customStyles")) registerCustomStyles(patch.customStyles);
  settings.value = { ...settings.value, general: { ...(current && typeof current === "object" && !Array.isArray(current) ? current : {}), ...patch } };
}

export type CustomProviderModel = { id: string; label: string; contextWindow?: number; maxOutputTokens?: number; reasoningEfforts?: ReasoningEfforts };
export type CustomProvider = { id: string; label: string; icon?: string; version?: string; website?: string; apiUrl: string; apiKey: string; apiKeys?: ProviderApiKeyEntry[]; headers?: Record<string, string>; protocol: string; models: CustomProviderModel[] };
export const customProviders = computed<CustomProvider[]>(() => {
  const providers = Array.isArray(settings.value.customProviders) ? [...settings.value.customProviders] : [];
  return providers.filter((item): item is CustomProvider => !!item && typeof item.id === "string" && typeof item.label === "string" && Array.isArray(item.models)
    && item.models.every((model: CustomProviderModel) => !!model && typeof model.id === "string" && typeof model.label === "string"));
});
type ResolvedAiModel = { providerId: string; providerLabel: string; modelId: string; routeId?: string; label: string; contextWindow: number; reasoningLevels: ThinkingLevel[] };
const availableModels = ref<ResolvedAiModel[]>([]);
export const modelChoices = computed(() => availableModels.value.map(model => ({ ...model, value: getNodeModelKey(model) })));

function applyModelReasoning(models: ResolvedAiModel[]) {
  availableModels.value = models;
}

export async function refreshModelChoices(fresh = false, signal?: AbortSignal) {
  const version = multiTenantVersion;
  const models = await readNodeModels<ResolvedAiModel>("language", signal, fresh);
  if (version === multiTenantVersion) applyModelReasoning(models);
}

subscribeNodeModels(type => {
  if (type !== "language" || !settingsReady) return;
  void refreshModelChoices().catch(error => { ElMessage.error(error instanceof Error ? error.message : "读取模型推理等级失败"); });
});

export async function loadSettings() {
  if (settingsReady) return;
  const { data, headers } = await axios.get("/api/settings/get", { headers: { "Cache-Control": "no-cache", "x-solodrama-workspace": "1" } });
  if (settingsReady) return;
  if (data.code !== 200 || !data.data || typeof data.data !== "object" || Array.isArray(data.data)) {
    throw new Error("读取设置失败");
  }
  const general = data.data.general && typeof data.data.general === "object" && !Array.isArray(data.data.general)
    ? data.data.general as Record<string, unknown> : {};
  const customStyles = normalizeCustomStyles(general.customStyles);
  registerCustomStyles(customStyles);
  const styleRevision = Number(general.styleLibraryRevision) || 0;
  const enabledStyleKeys = migrateEnabledStyleKeys(general.enabledStyleKeys ?? defaultEnabledStyleKeys, styleRevision);
  settings.value = {
    ...data.data,
    general: { ...general, customStyles, enabledStyleKeys, styleLibraryRevision: presetStyleRevision },
  };
  writeEnabledStyleKeys(enabledStyleKeys);
  settingsRevision = headers["x-solodrama-settings-revision"] === undefined ? undefined : Number(headers["x-solodrama-settings-revision"]);
  await refreshModelChoices();
  // 等初始化引发的监听执行完，再允许自动保存。
  await nextTick();
  settingsReady = true;
  if (styleRevision < presetStyleRevision) void saveSettings();
}

export function saveSettings(update?: (current: Record<string, unknown>) => Record<string, unknown> | undefined, signal?: AbortSignal) {
  // ACT: 队列内读取最新配置再计算变更，确认成功后发布；仅协调当前页面的保存。
  const saving = saveQueue.then(async () => {
    signal?.throwIfAborted();
    const patch = update?.(settings.value);
    if (update && !patch) return false;
    const requestedSettings = { ...settings.value, ...patch };
    const requestedMultiTenantVersion = multiTenantVersion;
    const providerFields = ["customProviders", "mediaProviderConfigs"] as const;
    const requestedProviders = providerFields.map(field => JSON.stringify(requestedSettings[field]));
    const requestedNodeMenu = JSON.stringify(((patch?.general ?? settings.value.general) as { nodeMenu?: unknown } | undefined)?.nodeMenu);
    const { data, headers } = await axios.put<{ code: number; data: { customProviders?: CustomProvider[]; mediaProviderConfigs?: Record<string, unknown>; nodeMenu?: StoredNodeMenuItem[] | null; aiModels?: ResolvedAiModel[]; multiTenantEnabled?: boolean } | null }>(
      "/api/settings/save", { settings: requestedSettings, ...(settingsRevision === undefined ? {} : { expectedRevision: settingsRevision }) }, { signal, headers: { "x-solodrama-workspace": "1" } },
    );
    signal?.throwIfAborted();
    if (data.code !== 200) throw new Error("保存设置失败");
    if (headers["x-solodrama-settings-revision"] !== undefined) settingsRevision = Number(headers["x-solodrama-settings-revision"]);
    if (typeof data.data?.multiTenantEnabled === "boolean" && requestedMultiTenantVersion === multiTenantVersion) {
      applyMultiTenantEnabled(data.data.multiTenantEnabled);
    }
    const savedPatch = { ...patch };
    delete savedPatch.multiTenantEnabled;
    providerFields.forEach((field, index) => {
      const value = data.data?.[field];
      const current = JSON.stringify(settings.value[field]);
      const changed = Object.hasOwn(savedPatch, field);
      if (value !== undefined && (changed || current === requestedProviders[index])
        && JSON.stringify(changed ? savedPatch[field] : settings.value[field]) !== JSON.stringify(value)) savedPatch[field] = value;
    });
    if (Object.keys(savedPatch).length) {
      applyingSettings = true;
      try { settings.value = { ...settings.value, ...savedPatch }; }
      finally { applyingSettings = false; }
    }
    if (data.data && Object.hasOwn(data.data, "nodeMenu")
      && requestedNodeMenu === JSON.stringify((settings.value.general as { nodeMenu?: unknown } | undefined)?.nodeMenu)
      && requestedNodeMenu !== JSON.stringify(data.data.nodeMenu ?? undefined)) {
      applyingSettings = true;
      try {
        const general = { ...(settings.value.general as Record<string, unknown> | undefined) };
        if (data.data.nodeMenu?.length) general.nodeMenu = data.data.nodeMenu;
        else delete general.nodeMenu;
        settings.value = { ...settings.value, general };
      } finally { applyingSettings = false; }
    }
    if (Object.hasOwn(savedPatch, "customProviders")) invalidateNodeModels("language");
    if (Object.hasOwn(savedPatch, "mediaProviderConfigs")) {
      invalidateNodeModels("media");
      window.dispatchEvent(new Event("solodrama:provider-config-changed"));
    }
    return true;
  });
  saveQueue = saving.then(() => {}, () => {});
  return saving;
}

watch(settings, () => {
  if (!settingsReady || applyingSettings) return;
  void saveSettings().catch(error => {
    ElMessage.error(axios.isAxiosError(error) && error.response?.status === 409
      ? "设置已更新，请重新读取后保存" : "设置保存失败，请稍后重试");
  });
}, { deep: true, flush: "sync" });
