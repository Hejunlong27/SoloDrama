import { Router } from "express";
import { lstat, mkdir, readFile } from "@solodrama/file";
import { relative } from "node:path";
import { z } from "zod";
import { validateFields } from "@/lib/middleware";
import { success } from "@/lib/responseFormat";
import u from "@/utils";
import { resolveWorkspacePath, writeWorkspaceFile, lockWorkspaceFiles } from "@/utils/workspace/files";

const localizationConfigSchema = z.object({
  schemaVersion: z.literal(1).optional(),
  mode: z.enum(["translate", "redraw"]),
  sourceLanguage: z.string().min(1).max(64),
  targetLanguage: z.string().min(1).max(64),
  sourceVideoPath: z.string().min(1).max(4096),
  outputDirectory: z.string().max(4096).optional(),
}).passthrough();

type LocalizationConfig = z.infer<typeof localizationConfigSchema>;
type ProviderRef = { providerId: string; modelId: string };

function readJson(root: string, path: string) {
  return readFile(`${root}/${path}`, "utf8").then(value => JSON.parse(value) as unknown);
}

function providerRef(value: unknown): ProviderRef | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const item = value as Record<string, unknown>;
  return typeof item.providerId === "string" && item.providerId && typeof item.modelId === "string" && item.modelId
    ? { providerId: item.providerId, modelId: item.modelId }
    : undefined;
}

function outputDirectory(value: string | undefined) {
  const target = (value || "05_成片/本土化").trim().replaceAll("\\", "/").replace(/^\/+|\/+$/g, "");
  if (!target || target.split("/").some(part => part === ".." || !part)) throw Object.assign(new Error("结果目录无效"), { status: 400 });
  return target;
}

function markdownFor(config: LocalizationConfig, sourceSize: number, project: Record<string, unknown>, tasks: Record<string, unknown>[]) {
  const stages = tasks.map((task, index) => `${index + 1}. **${String(task.label)}** — ${String(task.description)}`).join("\n");
  const mode = config.mode === "redraw" ? "视频转绘" : "视频翻译";
  return `# SoloDrama 一键出海执行方案\n\n- 项目：${String(project.name ?? "当前项目")}\n- 输入视频：${config.sourceVideoPath}\n- 文件大小：${(sourceSize / 1024 / 1024).toFixed(2)} MB\n- 语言方向：${config.sourceLanguage} → ${config.targetLanguage}\n- 处理方式：${mode}\n- 结果目录：${outputDirectory(config.outputDirectory)}\n\n## 执行顺序\n\n${stages}\n\n## 执行边界\n\n- 转写、翻译、配音、转绘和合成分别使用 SoloDrama 当前项目配置的 Provider。\n- 每个阶段完成后都必须回填任务 ID、真实资产路径和失败原因；只有媒体文件落盘并校验通过，才可标记完成。\n- 本方案是 Provider 交接单，不替代媒体生成任务。生成前仍需由用户确认模型、价格和实例。\n- 不调用即梦的翻译、配音、转绘或其他生成接口。\n`;
}

export default Router().post("/", validateFields({
  directory: z.string().min(1).max(4096),
}), async (req, res) => {
  u.mcpControl.assertAppRequest(req);
  const cwd = await u.workspace.resolveWorkspace(req, req.body.directory);
  const configPath = await resolveWorkspacePath(cwd, ".solodrama/localization.json");
  let config: LocalizationConfig;
  try {
    config = localizationConfigSchema.parse(JSON.parse(await readFile(configPath.path, "utf8")));
  } catch {
    throw Object.assign(new Error("一键出海配置不存在或格式无效，请先保存任务配置"), { status: 400 });
  }
  const sourcePath = await resolveWorkspacePath(cwd, config.sourceVideoPath);
  const sourceInfo = await lstat(sourcePath.path);
  if (!sourceInfo.isFile() || sourceInfo.isSymbolicLink()) throw Object.assign(new Error("源视频必须是工作区内的普通文件"), { status: 400 });
  if (!/\.(?:mp4|mov)$/i.test(config.sourceVideoPath)) throw Object.assign(new Error("一键出海只接受 MP4 或 MOV 视频"), { status: 400 });
  if (sourceInfo.size <= 0) throw Object.assign(new Error("源视频为空"), { status: 400 });

  const projectValue = await readJson(cwd, ".solodrama/project.json").catch(() => ({}));
  const project = projectValue && typeof projectValue === "object" && !Array.isArray(projectValue) ? projectValue as Record<string, unknown> : {};
  const generationModels = project.generationModels && typeof project.generationModels === "object" && !Array.isArray(project.generationModels)
    ? project.generationModels as Record<string, unknown> : {};
  const textProvider = providerRef(generationModels.text);
  const audioProvider = providerRef(generationModels.audio);
  const videoProvider = providerRef(generationModels.video);
  const createdAt = Date.now();
  const baseTask = {
    status: "pending",
    createdAt,
    updatedAt: createdAt,
    sourceVideoPath: config.sourceVideoPath,
    sourceLanguage: config.sourceLanguage,
    targetLanguage: config.targetLanguage,
    outputDirectory: outputDirectory(config.outputDirectory),
  };
  const tasks: Record<string, unknown>[] = [
    {
      ...baseTask, id: "transcribe", label: "原片转写与时间轴", kind: "transcription",
      description: "读取原片音轨，产出带时间码的台词 JSON；无法识别时保留待补录状态。",
      providerType: "audio", provider: audioProvider ?? null,
    },
    {
      ...baseTask, id: "translate", label: `${config.targetLanguage}翻译与口语化`, kind: "translation",
      description: "按角色、场景和时长翻译台词，保留情绪、停顿、专有名词和字幕换行预算。",
      providerType: "text", provider: textProvider ?? null,
    },
    {
      ...baseTask, id: "voice", label: "角色分轨配音", kind: "tts",
      description: "按角色建立独立音色和情绪轨道，生成逐句音频、静音区间和音画对齐清单。",
      providerType: "audio", provider: audioProvider ?? null,
    },
    {
      ...baseTask, id: "subtitle", label: "字幕与口型校对", kind: "subtitle",
      description: "生成目标语言 SRT/ASS，检查断句、阅读速度、角色名称和字幕安全区。",
      providerType: "text", provider: textProvider ?? null,
    },
    ...(config.mode === "redraw" ? [{
      ...baseTask, id: "redraw", label: "分镜转绘与连续性校验", kind: "videoRedraw",
      description: "按镜头拆分原片，建立首尾帧、角色、场景和运动参考，生成转绘任务并保留源时间码。",
      providerType: "video", provider: videoProvider ?? null,
    }] : []),
    {
      ...baseTask, id: "compose", label: "音画合成与交付校验", kind: "compose",
      description: "合成视频、目标语言音轨和字幕，校验时长、响度、黑帧、缺帧和最终文件摘要。",
      providerType: "video", provider: videoProvider ?? null,
    },
  ];
  const plan = {
    schemaVersion: 1,
    kind: "shortDramaLocalizationPlan",
    status: "readyForProviderExecution",
    mode: config.mode,
    sourceVideo: { path: config.sourceVideoPath, bytes: sourceInfo.size },
    sourceLanguage: config.sourceLanguage,
    targetLanguage: config.targetLanguage,
    outputDirectory: outputDirectory(config.outputDirectory),
    tasks,
    createdAt,
  };
  const planDirectory = await resolveWorkspacePath(cwd, ".solodrama", true);
  await mkdir(planDirectory.path, { recursive: true });
  const planPath = `${planDirectory.path}/localizationPlan.json`;
  const markdownPath = `${planDirectory.path}/localizationPlan.md`;
  const tasksPath = `${planDirectory.path}/localizationTasks.json`;
  const release = lockWorkspaceFiles([planPath, markdownPath, tasksPath, configPath.path]);
  try {
    await writeWorkspaceFile(planPath, `${JSON.stringify(plan, null, 2)}\n`);
    await writeWorkspaceFile(markdownPath, markdownFor(config, sourceInfo.size, project, tasks));
    await writeWorkspaceFile(tasksPath, `${JSON.stringify({ schemaVersion: 1, kind: "shortDramaLocalizationTasks", tasks, updatedAt: Date.now() }, null, 2)}\n`);
    await writeWorkspaceFile(configPath.path, `${JSON.stringify({ ...config, planPath: relative(cwd, planPath).replaceAll("\\", "/"), tasksPath: relative(cwd, tasksPath).replaceAll("\\", "/"), planStatus: plan.status, updatedAt: Date.now() }, null, 2)}\n`);
  } finally {
    release();
  }
  res.set("Cache-Control", "no-store").json(success({ plan, planPath: relative(cwd, planPath).replaceAll("\\", "/"), tasksPath: relative(cwd, tasksPath).replaceAll("\\", "/"), markdownPath: relative(cwd, markdownPath).replaceAll("\\", "/") }));
});
