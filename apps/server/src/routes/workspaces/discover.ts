import { lstat, readFile, readdir, stat } from "@solodrama/file";
import { resolve } from "node:path";
import { Router } from "express";
import u from "@/utils";
import { success } from "@/lib/responseFormat";

const maxProductionBytes = 64 * 1024 * 1024;
const maxProjects = 200;

function projectName(value: unknown, fallback: string) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return fallback;
  const name = (value as Record<string, unknown>).name;
  return typeof name === "string" && name.trim() ? name.trim().slice(0, 200) : fallback;
}

export default Router().get("/", async (req, res) => {
  const root = await u.workspace.getWorkspaceRoot(req);
  const entries = await readdir(root, { withFileTypes: true });
  const projects: { directory: string; name: string; lastOpenedAt: number }[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith(".")) continue;
    const directory = resolve(root, entry.name);
    const productionPath = resolve(directory, ".solodrama", "production.json");
    try {
      const productionInfo = await lstat(productionPath);
      if (!productionInfo.isFile() || productionInfo.isSymbolicLink() || productionInfo.size > maxProductionBytes) continue;
      const parsed: unknown = JSON.parse(await readFile(productionPath, "utf8"));
      const directoryInfo = await stat(directory);
      projects.push({
        directory,
        name: projectName(parsed, entry.name),
        lastOpenedAt: Math.max(Number(productionInfo.mtimeMs) || 0, Number(directoryInfo.mtimeMs) || 0),
      });
    } catch {
      // 没有有效 production.json 的目录不是可恢复的 SoloDrama 项目。
    }
  }
  projects.sort((left, right) => right.lastOpenedAt - left.lastOpenedAt || left.name.localeCompare(right.name, "zh-CN"));
  res.set("Cache-Control", "no-store").json(success(projects.slice(0, maxProjects)));
});
