<template>
  <div class="projectOpenPage">
    <el-card class="projectOpenCard" shadow="never">
      <div class="openState" v-loading="loading">
        <template v-if="error">
          <icon-alert-triangle :size="32" />
          <strong>无法打开项目</strong>
          <p>{{ error }}</p>
          <el-button type="primary" @click="goStudio">返回工作室</el-button>
        </template>
        <template v-else>
          <icon-loader-2 class="spin" :size="32" />
          <strong>正在打开项目</strong>
          <p>{{ projectId }}</p>
        </template>
      </div>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { ElButton, ElCard } from "element-plus";
import { IconAlertTriangle, IconLoader2 } from "@tabler/icons-vue";
import { useWorkspaceStore } from "@/stores/workspace";

const route = useRoute();
const router = useRouter();
const workspaceStore = useWorkspaceStore();
const loading = ref(true);
const error = ref("");
const projectId = String(route.params.projectId || "");

function goStudio() {
  void router.replace("/studio");
}

onMounted(async () => {
  try {
    await workspaceStore.discoverProjects();
    const project = workspaceStore.projectList.find(item => item.id === projectId);
    if (!project) {
      error.value = "项目不存在、未注册，或当前工作区不可访问。";
      return;
    }
    await workspaceStore.openProject(project.directory);
    await router.replace(project.id ? `/studio/project/${project.id}/assets` : "/studio");
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : "项目打开失败";
  } finally {
    loading.value = false;
  }
});
</script>

<style scoped lang="scss">
.projectOpenPage { display: grid; min-height: 100dvh; place-items: center; padding: 24px; background: var(--el-bg-color); }
.projectOpenCard { width: min(460px, 100%); border-radius: 16px; }
.openState { display: grid; justify-items: center; gap: 10px; min-height: 240px; align-content: center; padding: 28px; color: var(--el-text-color-secondary); text-align: center; strong { color: var(--el-text-color-primary); font-size: 17px; } p { max-width: 360px; margin: 0 0 8px; line-height: 1.7; overflow-wrap: anywhere; } }
.spin { animation: spin 1s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .spin { animation: none; } }
</style>
