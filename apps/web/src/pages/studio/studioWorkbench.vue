<template>
  <div v-if="loading" class="studioRouteState" v-loading="true">
    <span>正在读取项目</span>
  </div>
  <div v-else-if="error" class="studioRouteState studioRouteError">
    <strong>无法打开项目</strong>
    <p>{{ error }}</p>
    <button type="button" @click="goStudio">返回工作室</button>
  </div>
  <shortDramaWorkbench
    v-else-if="project && studioKind === 'shortDrama'"
    :key="project.id || project.directory"
    :project="project"
    :initialSection="initialSection" />
  <comicStudioWorkbench v-else-if="project" />
</template>
<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { readSoloDramaProject } from "@solodrama/node-shared/projectSettings";
import { useWorkspaceStore, type Project } from "@/stores/workspace";
import useWorkspaceFiles from "@/lib/workspaceFiles";
import shortDramaWorkbench from "./shortDramaWorkbench.vue";
import comicStudioWorkbench from "./comicStudioWorkbench.vue";

const route = useRoute();
const router = useRouter();
const workspaceStore = useWorkspaceStore();
const project = ref<Project>();
const studioKind = ref<"shortDrama" | "comic">("shortDrama");
const loading = ref(true);
const error = ref("");
let resolveToken = 0;

const initialSection = computed(() => String(route.params.section || "script"));

function goStudio() {
  void router.replace("/studio");
}

async function resolveProject() {
  const token = ++resolveToken;
  loading.value = true;
  error.value = "";
  project.value = undefined;
  try {
    await workspaceStore.discoverProjects();
    const found = workspaceStore.projectList.find(item => item.id === String(route.params.projectId || ""));
    if (!found) throw new Error("项目不存在、未注册，或当前工作区不可访问。");
    let kind: "shortDrama" | "comic" = found.studioKind === "comic" ? "comic" : "shortDrama";
    if (kind !== "comic") {
      const files = useWorkspaceFiles(found.directory);
      const settings = await readSoloDramaProject(files).catch(() => undefined);
      if (settings?.studioKind === "comic") {
        kind = "comic";
      } else if (!settings?.studioKind) {
        const production = await files.readJson<{ studioKind?: string }>(".solodrama/production.json").catch(() => undefined);
        if (production?.studioKind === "comic") kind = "comic";
      }
    }
    if (token !== resolveToken) return;
    studioKind.value = kind;
    project.value = found;
  } catch (cause) {
    if (token !== resolveToken) return;
    error.value = cause instanceof Error ? cause.message : "无法读取项目";
  } finally {
    if (token === resolveToken) loading.value = false;
  }
}

watch(() => route.params.projectId, () => { void resolveProject(); }, { immediate: true });
</script>
<style scoped lang="scss">
.studioRouteState { display: grid; min-height: 100dvh; place-items: center; align-content: center; gap: 10px; padding: 24px; color: var(--studio-text-muted); background: var(--studio-bg); text-align: center; }
.studioRouteError { strong { color: var(--studio-text); font-size: 16px; } p { max-width: 520px; margin: 0 0 8px; line-height: 1.7; overflow-wrap: anywhere; } button { min-height: 34px; padding: 0 14px; border: 1px solid var(--studio-border); border-radius: 8px; color: var(--studio-text-soft); background: var(--studio-surface); font: inherit; cursor: pointer; } button:hover { border-color: var(--el-color-primary); color: var(--el-color-primary); } }
</style>