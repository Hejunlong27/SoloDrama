import { defineStore } from "pinia";
import { ref } from "vue";
import axios from "axios";
import type { AgentAttachment } from "@/components/agent/types";

export type Project = {
  id?: string;
  directory: string;
  name: string;
  studioKind?: "shortDrama" | "comic";
  studioModule?: "shortDrama" | "comic";
  lastOpenedAt: number;
  revision?: number;
};

export const useWorkspaceStore = defineStore("workspace", () => {
  const project = ref<Project | null>(null);
  const projectList = ref<Project[]>([]);
  const projectLoading = ref(false);
  const projectLoadingDrawn = ref(false);
  const projectLoadingVisible = ref(false);
  const pendingAgentMessage = ref<{ directory: string; prompt: string; attachments?: AgentAttachment[]; model: string; reasoningEffort: string; studioScene?: string } | null>(null);

  async function addProject(path: string, name?: string, signal?: AbortSignal, previousDirectory = path) {
    const { data } = await axios.get<{ code: number; data?: { directory: string }; message?: string }>("/api/workspaces/check", {
      params: { directory: path }, headers: { "x-solodrama-workspace": "1" }, signal,
    });
    signal?.throwIfAborted();
    if (data.code !== 200 || !data.data?.directory) throw new Error(data.message || "工作目录校验失败");
    const checkedDirectory = data.data.directory;
    const existing = projectList.value.find(project => project.directory === previousDirectory)
      ?? projectList.value.find(project => project.directory === checkedDirectory);
    const added = {
      id: existing?.id,
      directory: checkedDirectory,
      name: name?.trim() || existing?.name || checkedDirectory.split(/[\\/]/).filter(Boolean).at(-1) || checkedDirectory,
      studioKind: existing?.studioKind,
      studioModule: existing?.studioModule,
      lastOpenedAt: Date.now(),
      revision: existing?.revision,
    };
    projectList.value = [
      added,
      ...projectList.value.filter(item => item.directory !== previousDirectory && item.directory !== checkedDirectory),
    ];
    return added;
  }

  async function discoverProjects(signal?: AbortSignal) {
    const { data } = await axios.get<{ code: number; data?: Project[]; message?: string }>("/api/workspaces/discover", {
      headers: { "x-solodrama-workspace": "1" }, signal,
    });
    if (data.code !== 200 || !Array.isArray(data.data)) throw new Error(data.message || "读取服务器项目失败");
    const existing = new Map(projectList.value.map(project => [project.directory, project]));
    const discovered = new Map<string, Project>();
    const discoveredById = new Map<string, Project | null>();
    for (const project of data.data) {
      const previous = existing.get(project.directory);
      const item: Project = {
        id: project.id,
        directory: project.directory,
        name: project.name || previous?.name || project.directory.split(/[\\/]/).filter(Boolean).at(-1) || project.directory,
        studioKind: project.studioKind,
        studioModule: project.studioModule,
        lastOpenedAt: Math.max(previous?.lastOpenedAt ?? 0, project.lastOpenedAt ?? 0),
        revision: project.revision,
      };
      discovered.set(project.directory, item);
      if (item.id) discoveredById.set(item.id, discoveredById.has(item.id) ? null : item);
    }
    for (const project of projectList.value) {
      if (discovered.has(project.directory)) continue;
      // ACT: 项目目录改名后，持久化列表可能仍保留同 ID 的旧路径；以服务端实际发现的目录为准，并保留最近打开时间。
      const moved = project.id ? discoveredById.get(project.id) : undefined;
      if (moved) {
        moved.lastOpenedAt = Math.max(moved.lastOpenedAt, project.lastOpenedAt ?? 0);
        continue;
      }
      discovered.set(project.directory, project);
    }
    projectList.value = [...discovered.values()].sort((left, right) => right.lastOpenedAt - left.lastOpenedAt);
    if (project.value) {
      const current = project.value;
      project.value = projectList.value.find(item => item.directory === current.directory)
        ?? projectList.value.find(item => current.id && item.id === current.id)
        ?? current;
    }
    return projectList.value.length;
  }

  async function ensureAssetsDirectory(directory: string) {
    // ACT: 动态导入避免 workspaceFiles 与本 Store 的初始化循环；assets 是画布和素材库的保留目录。
    const { default: useWorkspaceFiles } = await import("@/lib/workspaceFiles");
    const files = useWorkspaceFiles(directory);
    const { entries } = await files.list().catch(() => ({ entries: [] as { name: string; type: "file" | "directory" }[] }));
    if (entries.some(item => item.name === "assets" && item.type === "directory")) return;
    await files.mkdir("assets").catch((error: { response?: { data?: { data?: { code?: string } } } }) => {
      if (error.response?.data?.data?.code !== "EEXIST") throw error;
    });
  }

  async function openProject(path: string, previousDirectory = path, signal?: AbortSignal, name?: string) {
    const added = await addProject(path, name, signal, previousDirectory);
    await ensureAssetsDirectory(added.directory);
    project.value = added;
    pendingAgentMessage.value = null;
    return added;
  }

  function renameProject(path: string, name: string) {
    const target = projectList.value.find(item => item.directory === path);
    if (!target || !name.trim()) return;
    target.name = name.trim();
    if (project.value?.directory === path) project.value = target;
  }

  function removeProject(path: string) {
    projectList.value = projectList.value.filter(item => item.directory !== path);
    if (project.value?.directory === path) project.value = null;
  }

  return { project, projectList, projectLoading, projectLoadingDrawn, projectLoadingVisible, pendingAgentMessage, addProject, discoverProjects, openProject, renameProject, removeProject };
}, {
  persist: {
    key: "solodrama.projectList",
    pick: ["project", "projectList"],
  },
});
