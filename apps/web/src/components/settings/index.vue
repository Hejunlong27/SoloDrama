<template>
  <el-dialog v-model="visible" title="设置" class="settingsDialog" width="min(1120px, calc(100vw - 32px))" alignCenter appendToBody :show-close="false">
    <template #header>
      <header class="settingsHeader">
        <div><span>STUDIO SETTINGS</span><h2>设置</h2></div>
        <button type="button" aria-label="关闭设置" title="关闭设置" @click="visible = false"><icon-x :size="18" /></button>
      </header>
    </template>
    <div class="settings">
      <aside class="sidebar" aria-label="设置分类">
        <template v-for="(item, index) in settingsPanels" :key="item.id">
          <h3 v-if="item.groupLabel && settingsPanels[index - 1]?.groupLabel !== item.groupLabel" class="settingsGroupLabel">{{ item.groupLabel }}</h3>
          <button
            class="settingsItem"
            type="button"
            :aria-label="item.id === 'about' && hasDesktopUpdate ? `${item.label}，有新版本可用` : item.label"
            :aria-pressed="activePanel.id === item.id"
            @click="activePanel = item">
            <el-badge class="panelIcon" isDot :hidden="item.id !== 'about' || !hasDesktopUpdate">
              <component :is="item.icon" :size="18" aria-hidden="true" />
            </el-badge>
            <span>{{ item.label }}</span>
          </button>
        </template>
      </aside>
      <section class="content" :aria-label="activePanel.label" tabindex="0">
        <h2 class="panelTitle">{{ activePanel.label }}</h2>
        <div class="panelContent">
          <transition name="el-fade-in" mode="out-in">
            <keep-alive include="personalization">
              <userAccount v-if="publicWeb && activePanel.id === 'account'" :request="http" :userName="currentUser?.userName ?? ''" :role="currentUser?.role" @loggedOut="loggedOut" />
              <component
                v-else
                :is="activePanel.component"
                v-bind="
                  ['skills', 'pluginMarket', 'languageModel', 'mediaModel', 'cloudCompute', 'personalization'].includes(activePanel.id) ? { visible } : {}
                " />
            </keep-alive>
          </transition>
        </div>
      </section>
    </div>
  </el-dialog>
</template>

<script setup lang="ts">
import { translate } from "@solodrama/i18n/vue";
import { computed, defineAsyncComponent, shallowRef, watch, type Component } from "vue";
import userAccount from "@solodrama/multi-tenant-user-web/account";
import { hasDesktopUpdate } from "@/stores/desktopUpdate";
import { multiTenantEnabled } from "@/stores/settings";
import { currentUser, publicWeb } from "@/stores/multiTenant";
import http from "@/lib/http";

import {
  IconSettings,
  IconPhotoVideo,
  IconBuildingStore,
  IconInfoCircle,
  IconCode,
  IconPlugConnected,
  IconUserCog,
  IconSubtitlesAi,
  IconNetwork,
  IconUserCircle,
  IconBook,
  IconCloud,
  IconX,
} from "@tabler/icons-vue";

type SettingsPanel = { id: string; label: string; icon: Component; component: Component; groupLabel?: string };
const allSettingsPanels: SettingsPanel[] = [
  { id: "general", label: "通用设置", icon: IconSettings, component: defineAsyncComponent(() => import("./panels/general/index.vue")) },
  {
    id: "languageModel",
    label: "文本模型",
    icon: IconSubtitlesAi,
    groupLabel: "第三方模型",
    component: defineAsyncComponent(() => import("./panels/languageModel/index.vue")),
  },
  { id: "mediaModel", label: "闭源模型接口", icon: IconPhotoVideo, component: defineAsyncComponent(() => import("./panels/mediaModel/index.vue")) },
  {
    id: "cloudCompute",
    label: "ComfyUI 连接中心",
    icon: IconCloud,
    groupLabel: "算力与工作流",
    component: defineAsyncComponent(() => import("./panels/cloudCompute/index.vue")),
  },
  {
    id: "skills",
    label: "Skills",
    icon: IconBook,
    groupLabel: "插件与工具",
    component: defineAsyncComponent(() => import("./panels/skills/index.vue")),
  },
  {
    id: "pluginMarket",
    label: "插件管理",
    icon: IconBuildingStore,
    groupLabel: "插件与工具",
    component: defineAsyncComponent(() => import("./panels/pluginMarket/index.vue")),
  },
  { id: "mcp", label: "MCP", icon: IconPlugConnected, groupLabel: "通讯", component: defineAsyncComponent(() => import("./panels/mcp/index.vue")) },
  { id: "network", label: "网络设置", icon: IconNetwork, component: defineAsyncComponent(() => import("./panels/network/index.vue")) },

  {
    id: "personalization",
    label: "个性化",
    icon: IconUserCog,
    groupLabel: "其他",
    component: defineAsyncComponent(() => import("./panels/personalization/index.vue")),
  },
  { id: "developer", label: "开发者选项", icon: IconCode, component: defineAsyncComponent(() => import("./panels/developer/index.vue")) },
  { id: "about", label: "关于", icon: IconInfoCircle, component: defineAsyncComponent(() => import("./panels/about/index.vue")) },
];
const publicAccountPanel: SettingsPanel = { id: "account", label: translate("账号"), icon: IconUserCircle, component: userAccount };
const settingsPanels = computed(() => {
  if (publicWeb.value && currentUser.value?.role === "user") {
    return [publicAccountPanel, ...allSettingsPanels.filter(item => ["general", "about"].includes(item.id))];
  }
  return allSettingsPanels.filter(item => {
    if (publicWeb.value && ["network", "mcp", "developer", "pluginMarket"].includes(item.id)) return false;
    return !multiTenantEnabled.value || !["languageModel", "mediaModel", "developer"].includes(item.id);
  });
});
const activePanel = shallowRef(settingsPanels.value[0]!);
const visible = defineModel<boolean>({ default: false });

watch(settingsPanels, panels => {
  activePanel.value = panels.find(item => item.id === activePanel.value.id) ?? panels[0]!;
});

function loggedOut() { window.location.reload(); }

function openPanel(id: string) {
  const panel = settingsPanels.value.find(item => item.id === id);
  if (!panel) return false;
  activePanel.value = panel;
  visible.value = true;
  return true;
}

defineExpose({ openPanel });
</script>

<style lang="scss" scoped>
:global(.settingsDialog) {
  color: #20242a;
  background: #fff !important;
  border-radius: 16px;
  --el-bg-color: #fff;
  --el-bg-color-overlay: #fff;
  --el-fill-color-lighter: #f5f7fa;
  --el-fill-color-light: #eef2f6;
  --el-text-color-primary: #20242a;
  --el-text-color-regular: #515862;
  --el-text-color-secondary: #7d858f;
  --el-border-color-lighter: #e8ebf0;
}

.settingsHeader {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;

  div { display: grid; gap: 3px; }
  span { color: #7d858f; font-size: 10px; font-weight: 700; letter-spacing: .14em; }
  h2 { margin: 0; font-size: 20px; letter-spacing: -.03em; }
  button { display: grid; width: 32px; height: 32px; place-items: center; border: 0; border-radius: 8px; color: var(--el-text-color-secondary); background: transparent; cursor: pointer; }
  button:hover { color: var(--el-text-color-primary); background: var(--el-fill-color); }
  button:focus-visible { outline: 2px solid #63b9ea; outline-offset: 2px; }
}

.settings {
  display: grid;
  grid-template-columns: 184px minmax(0, 1fr);
  height: min(74vh, calc(100dvh - 150px));
  overflow: hidden;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 12px;
  background: #fff;

  .sidebar {
    min-height: 0;
    overflow-y: auto;
    padding: 8px;
    border-right: 1px solid var(--el-border-color-lighter);
    background: #f8fafc;

    .settingsGroupLabel {
      margin: 14px 12px 6px;
      color: var(--el-text-color-secondary);
      font-size: 12px;
      font-weight: 400;
      line-height: 1.5;
    }

    .settingsItem {
      display: flex;
      align-items: center;
      gap: 10px;
      width: 100%;
      padding: 10px 12px;
      margin-bottom: 4px;
      border: 0;
      border-radius: var(--el-border-radius-base);
      background: transparent;
      color: var(--el-text-color-regular);
      font: inherit;
      text-align: start;
      cursor: pointer;

      .panelIcon {
        display: inline-flex;
        flex-shrink: 0;
      }

      > span {
        min-width: 0;
        overflow-wrap: anywhere;
      }

      &:hover {
        background: var(--el-fill-color-light);
      }

      &[aria-pressed="true"] {
        background: var(--el-color-primary-light-9);
        color: var(--el-color-primary);
      }

      &:focus-visible {
        outline: 2px solid var(--el-color-primary);
      }
    }
  }

  .content {
    display: flex;
    flex-direction: column;
    min-height: 0;
    padding: 0 20px;
    overflow: hidden;
    background: #fff;

    .panelTitle {
      flex-shrink: 0;
      margin: 0;
      padding: 18px 0 14px;
      border-bottom: 1px solid var(--el-border-color-lighter);
      font-size: 18px;
      letter-spacing: -.02em;
    }

    .panelContent {
      flex: 1;
      min-height: 0;
      overflow-x: hidden;
      overflow-y: auto;
      overscroll-behavior: contain;
      padding: 18px 5px 50px;

      > :deep(.el-fade-in-enter-active),
      > :deep(.el-fade-in-leave-active) {
        transition-duration: 100ms;
      }
    }
  }

  @media (max-width: 700px) {
    grid-template-columns: 48px minmax(0, 1fr);

    .sidebar {
      .settingsGroupLabel {
        margin: 12px 0 6px;
        text-align: center;
      }

      .settingsItem {
        justify-content: center;
        padding: 12px;
        span {
          display: none;
        }
      }
    }

    .content {
      padding: 0 8px 0 16px;
    }
  }
}
</style>
