import { Router } from "express";
import { z } from "zod";
import { readFile, readdir, realpath } from "@solodrama/file";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { validateFields } from "@/lib/middleware";
import { success } from "@/lib/responseFormat";
import u from "@/utils";

const maxTotalBytes = 1800000;
const knownFiles = ["short-drama-project/00_source_map.md", "short-drama-project/01_story_analysis.md", "short-drama-project/02_episode_outline.md", "short-drama-project/05_image_prompts.md"];
const knownDirectories = ["short-drama-project/03_scripts", "short-drama-project/04_assets", "short-drama-project/06_storyboards", "short-drama-project/07_video_prompts"];

async function markdownFiles(directory: string) {
  try {
    const entries = await readdir(directory, { withFileTypes: true });
    return entries.filter(entry => entry.isFile() && entry.name.toLowerCase().endsWith(".md")).map(entry => entry.name).sort((left, right) => left.localeCompare(right, "zh-CN", { numeric: true }));
  } catch { return []; }
}

export default Router().get("/", validateFields({ directory: z.string().min(1).max(4096) }, "query"), async (req, res) => {
  u.mcpControl.assertAppRequest(req);
  const cwd = await realpath(await u.workspace.resolveWorkspace(req, req.query.directory as string));
  const paths = [...knownFiles];
  for (const directory of knownDirectories) for (const name of await markdownFiles(join(cwd, directory))) paths.push(`${directory}/${name}`);
  const documents: Array<{ path: string; bytes: number; sha256: string }> = [];
  const chunks: string[] = [];
  let imagePromptText = "";
  let total = 0;
  for (const path of paths) {
    try {
      const bytes = await readFile(join(cwd, path));
      if (total + bytes.length > maxTotalBytes) continue;
      total += bytes.length;
      const text = bytes.toString("utf8");
      if (path.endsWith("05_image_prompts.md")) imagePromptText = text.slice(0, 6000);
      documents.push({ path, bytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") });
      chunks.push(`===== ${path} =====\n${text}`);
    } catch { /* ACT: 缺失或不支持的文档跳过，由返回的 files 清单明确覆盖范围。 */ }
  }
  let projectStyle = "";
  try { projectStyle = String((JSON.parse(await readFile(join(cwd, ".solodrama/project.json"), { encoding: "utf8" })) as Record<string, unknown>).stylePrompt ?? ""); } catch { /* ACT: 项目画风缺失时仍返回源文档。 */ }
  const conflicts: Array<{ type: string; message: string }> = [];
  if (projectStyle && imagePromptText) {
    const project3d = /3D|三维|国漫|二次元/i.test(projectStyle);
    const documentRealistic = /写实电影|真人影视|非国漫|非二次元/i.test(imagePromptText);
    const projectRealistic = /写实电影|真人影视|非国漫|非二次元/i.test(projectStyle);
    const document3d = /3D|三维|国漫|二次元/i.test(imagePromptText);
    if ((project3d && documentRealistic) || (projectRealistic && document3d)) conflicts.push({ type: "style", message: "project.json 的全局画风与 05_image_prompts.md 的画风描述冲突，请先统一后再同步生产。" });
  }
  res.set("Cache-Control", "no-store").json(success({ text: chunks.join("\n\n"), files: documents, bytes: total, truncated: total >= maxTotalBytes, conflicts }));
});
