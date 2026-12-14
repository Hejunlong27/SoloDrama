import { lstat, readFile, readdir, stat } from "@solodrama/file";
import { resolve } from "node:path";
import { Router } from "express";
import u from "@/utils";
import { success } from "@/lib/responseFormat";

const maxProductionBytes = 64 * 1024 * 1024;
const maxProjects = 200;

function stringValue(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : "";
}

function projectName(value: unknown, fallback: string) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return fallback;
  return stringValue((value as Record<string, unknown>).name).slice(0, 200) || fallback;
}

function studioKind(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return "shortDrama" as const;
  return (value as Record<string, unknown>).studioKind === "comic" ? "comic" as const : "shortDrama" as const;
}

type StudioModule = "shortDrama" | "ecommerce" | "comic";

function studioModule(value: unknown): StudioModule {
  if (studioKind(value) === "comic") return "comic";
  if (!value || typeof value !== "object" || Array.isArray(value)) return "shortDrama";
  const shortDrama = (value as Record<string, unknown>).shortDrama;
  if (!shortDrama || typeof shortDrama !== "object" || Array.isArray(shortDrama)) return "shortDrama";
  return (shortDrama as Record<string, unknown>).creationMode === "ecommerce" ? "ecommerce" : "shortDrama";
}

function projectId(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return "";
  return stringValue((value as Record<string, unknown>).id);
}

async function readJsonFile(path: string, maxBytes: number) {
  const info = await lstat(path).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return null;
    throw error;
  });
  if (!info) return undefined;
  if (!info.isFile() || info.isSymbolicLink() || info.size > maxBytes) throw new Error("项目元数据文件无效");
  return { info, value: JSON.parse(await readFile(path, "utf8")) as unknown };
}

export default Router().get("/", async (req, res) => {
  const root = await u.workspace.getWorkspaceRoot(req);
  const entries = await readdir(root, { withFileTypes: true });
  const projects: { id: string; directory: string; name: string; studioKind: "shortDrama" | "comic"; studioModule: StudioModule; lastOpenedAt: number; revision?: number }[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith(".")) continue;
    const directory = resolve(root, entry.name);
    try {
      const [projectFile, productionFile] = await Promise.all([
        readJsonFile(resolve(directory, ".solodrama", "project.json"), maxProductionBytes).catch(() => undefined),
        readJsonFile(resolve(directory, ".solodrama", "production.json"), maxProductionBytes).catch(() => undefined),
      ]);
      if (!projectFile && !productionFile) continue;
      const id = projectId(projectFile?.value) || projectId(productionFile?.value);
      if (!id) continue;
      const directoryInfo = await stat(directory);
      const lastOpenedAt = Math.max(
        Number(productionFile?.info.mtimeMs) || 0,
        Number(projectFile?.info.mtimeMs) || 0,
        Number(directoryInfo.mtimeMs) || 0,
      );
      const revisionValue = productionFile?.value && typeof productionFile.value === "object" && !Array.isArray(productionFile.value)
        ? (productionFile.value as Record<string, unknown>).revision : undefined;
      projects.push({
        id,
        directory,
        name: projectName(projectFile?.value, projectName(productionFile?.value, entry.name)),
        studioKind: studioKind(projectFile?.value),
        studioModule: studioModule(projectFile?.value),
        lastOpenedAt,
        ...(typeof revisionValue === "number" && Number.isSafeInteger(revisionValue) && revisionValue >= 0 ? { revision: revisionValue } : {}),
      });
    } catch {
      // ACT: 单个损坏项目不阻断最近项目列表；项目本体仍保留，交由打开流程给出具体恢复提示。
    }
  }
  projects.sort((left, right) => right.lastOpenedAt - left.lastOpenedAt || left.name.localeCompare(right.name, "zh-CN"));
  res.set("Cache-Control", "no-store").json(success(projects.slice(0, maxProjects)));
});
