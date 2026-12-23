import axios from "axios";
import useWorkspaceFiles from "@/lib/workspaceFiles";
import { buildProjectSettings, type ProjectSetupValue } from "@/lib/projectDefaults";
import { normalizeProjectSettings, projectSettingsPath, type SoloDramaProjectSettings } from "@solodrama/node-shared/projectSettings";
import { useWorkspaceStore, type Project } from "@/stores/workspace";

type ProductionMetadata = {
  id?: string;
  name?: string;
  studioKind?: string;
  output?: { aspectRatio?: string; width?: number; height?: number; fps?: number };
  episodes?: unknown[];
};

async function readProductionMetadata(files: ReturnType<typeof useWorkspaceFiles>) {
  const { entries } = await files.list(".solodrama").catch(() => ({ entries: [] as { name: string; type: "file" | "directory" }[] }));
  if (!entries.some(entry => entry.name === "production.json" && entry.type === "file")) return undefined;
  return files.readJson<ProductionMetadata>(".solodrama/production.json");
}

async function ensureProjectMetadata(directory: string, name?: string, studioKind?: "shortDrama" | "comic") {
  const files = useWorkspaceFiles(directory);
  const root = await files.list().catch(() => ({ entries: [] as { name: string; type: "file" | "directory" }[] }));
  const hasSolodramaDirectory = root.entries.some(entry => entry.name === ".solodrama" && entry.type === "directory");
  const { entries } = await files.list(".solodrama").catch(() => ({ entries: [] as { name: string; type: "file" | "directory" }[] }));
  const hasProjectFile = entries.some(entry => entry.name === "project.json" && entry.type === "file");
  const production = await readProductionMetadata(files).catch(() => undefined);
  let settings: SoloDramaProjectSettings | undefined;
  if (hasProjectFile) settings = normalizeProjectSettings(await files.readJson<SoloDramaProjectSettings>(projectSettingsPath));
  if (!settings) {
    const projectName = name?.trim() || production?.name?.trim() || directory.split(/[\/]/).filter(Boolean).at(-1) || "SoloDrama";
    const kind = studioKind ?? (production?.studioKind === "comic" ? "comic" : "shortDrama");
    const output = production?.output;
    const setup: ProjectSetupValue = {
      name: projectName,
      studioKind: kind,
      aspectRatio: output?.aspectRatio || "9:16",
      resolution: "1080P",
      width: Number(output?.width) || 1080,
      height: Number(output?.height) || 1920,
      styleKey: "",
      stylePrompt: "",
      language: "zh-CN",
      directorSkill: "",
      episodeCount: Array.isArray(production?.episodes) && production.episodes.length ? production.episodes.length : kind === "comic" ? 10 : 1,
      episodeSeconds: kind === "comic" ? 0 : 90,
      fps: Number(output?.fps) || 30,
      tts: { voice: "default", speed: 1 },
      ...(kind === "comic" ? { comic: { styleId: "", styleName: "", audience: "general" as const, genreIds: [], chapterCount: 10 } } : { shortDrama: { creationMode: "scriptCreation" as const } }),
    };
    settings = buildProjectSettings(setup);
    if (production?.id) settings.id = production.id;
    if (!hasSolodramaDirectory) await files.mkdir(".solodrama");
    await files.writeJson(projectSettingsPath, settings, true).catch(async error => {
      const code = axios.isAxiosError<{ data?: { code?: string } }>(error) ? error.response?.data?.data?.code : undefined;
      if (code !== "EEXIST") throw error;
      settings = normalizeProjectSettings(await files.readJson<SoloDramaProjectSettings>(projectSettingsPath));
    });
  } else if (!settings.id || !settings.studioKind) {
    settings = {
      ...settings,
      id: settings.id || production?.id || crypto.randomUUID(),
      studioKind: settings.studioKind ?? (production?.studioKind === "comic" ? "comic" : studioKind ?? "shortDrama"),
      updatedAt: new Date().toISOString(),
    };
    await files.writeJson(projectSettingsPath, settings);
  }
  return settings;
}

export async function openStudioProject(projectId: string): Promise<Project> {
  const workspaceStore = useWorkspaceStore();
  await workspaceStore.discoverProjects();
  const project = workspaceStore.projectList.find(item => item.id === projectId);
  if (!project) throw new Error("项目不存在、未注册，或当前工作区不可访问。");
  await workspaceStore.openProject(project.directory);
  await ensureProjectMetadata(project.directory, project.name, project.studioKind);
  return project;
}

export async function enterStudioProject(directory: string, name?: string) {
  const workspaceStore = useWorkspaceStore();
  const opened = await workspaceStore.openProject(directory, directory, undefined, name);
  await ensureProjectMetadata(opened.directory, opened.name, opened.studioKind);
  await workspaceStore.discoverProjects();
  return workspaceStore.projectList.find(item => item.directory === opened.directory) ?? opened;
}
