import { dirname, extname } from "node:path";
import { writeAtomic } from "@solodrama/file";
import type { ToolContext } from "@solodrama/tools-scaffold/runtime";
import type { BatchConfig, DramaPlan } from "./types";
import type { DramaProgress } from "./production";
import { createUnsignedRightsDocx } from "./rights";
import { renderEvidenceBoard } from "./render";

function pathJoin(...parts: string[]) {
  return parts.filter(Boolean).map(part => part.replaceAll("\\", "/").replace(/^\/+|\/+$/g, "")).join("/");
}

async function writeText(context: ToolContext, path: string, content: string) {
  const absolute = await context.resolvePath(path);
  await context.files.mkdir(dirname(absolute), true);
  await writeAtomic(absolute, content);
}

async function writeJson(context: ToolContext, path: string, value: unknown) {
  await writeText(context, path, `${JSON.stringify(value, null, 2)}\n`);
}

async function exists(context: ToolContext, path: string) {
  return context.files.access(await context.resolvePath(path, true), true).then(() => true).catch(() => false);
}

async function fileSize(context: ToolContext, path: string) {
  const info = await context.files.stat(await context.resolvePath(path, true), true).catch(() => undefined);
  return info?.size ?? 0;
}

function languageLabel(language: "en" | "es" | "zh") {
  return language === "es" ? "西语（拉美）" : language === "zh" ? "中文" : "英语（美式）";
}

function markdownTable(rows: string[][]) {
  if (!rows.length) return "";
  const [head, ...body] = rows;
  return [`| ${head.join(" | ")} |`, `| ${head.map(() => "---").join(" | ")} |`, ...body.map(row => `| ${row.join(" | ")} |`)].join("\n");
}

function storyboardDocument(plan: DramaPlan, episodeNumber: number) {
  const episode = plan.episodes.find(item => item.number === episodeNumber);
  if (!episode) return "";
  return `# 第${String(episode.number).padStart(2, "0")}集分镜\n\n## ${episode.title}\n\n${episode.synopsis}\n\n${markdownTable([
    ["镜号", "时长", "场景", "角色", "动作", "对白"],
    ...episode.shots.map(shot => [String(shot.number), `${shot.duration}s`, shot.locationKey ?? "", shot.characterKeys.join("、"), shot.action, shot.dialogue]),
  ])}\n`;
}

export async function writeDramaDocuments(context: ToolContext, directory: string, plan: DramaPlan, config: BatchConfig) {
  const assetLines = [
    ...plan.characters.map(item => `- 角色 ${item.key}：${item.name}｜${item.basePrompt}`),
    ...plan.locations.map(item => `- 场景 ${item.key}：${item.name}｜${item.prompt}`),
    ...plan.props.map(item => `- 道具 ${item.key}：${item.name}｜${item.prompt}`),
  ].join("\n");
  await writeText(context, pathJoin(directory, "00-创作/01-企划案.md"), `# ${plan.title}\n\n- 语言：${languageLabel(config.language)}\n- 集数：${plan.episodes.length}\n- 每集目标：${config.episodeSeconds} 秒\n- 画幅：${config.width}×${config.height} / ${config.fps}fps\n\n## 一句话故事\n\n${plan.logline}\n\n## 故事梗概\n\n${plan.synopsis}\n\n## 受众\n\n${plan.audience}\n\n## 视觉风格\n\n${plan.stylePrompt}\n`);
  await writeText(context, pathJoin(directory, "00-创作/02-资产库.md"), `# ${plan.title} · 资产库\n\n${assetLines}\n`);
  await writeText(context, pathJoin(directory, "00-创作/03-分集剧本.md"), `# ${plan.title} · 分集剧本\n\n${plan.episodes.map(episode => `## 第${String(episode.number).padStart(2, "0")}集 ${episode.title}\n\n${episode.script || episode.synopsis || ""}\n`).join("\n")}`);
  await writeText(context, pathJoin(directory, "03-剧本/blueprint.md"), `# ${plan.title} · 剧本总蓝图\n\n${plan.synopsis}\n`);
  for (const episode of plan.episodes) {
    await writeText(context, pathJoin(directory, `03-剧本/ep_${String(episode.number).padStart(2, "0")}.md`), `# 第${String(episode.number).padStart(2, "0")}集 ${episode.title}\n\n${episode.script || episode.synopsis || ""}\n`);
    await writeText(context, pathJoin(directory, `05-分镜/ep${String(episode.number).padStart(2, "0")}_storyboard.md`), storyboardDocument(plan, episode.number));
    await writeJson(context, pathJoin(directory, `06-提示词/ep${String(episode.number).padStart(2, "0")}/prompts.json`), episode.shots.map(shot => ({ number: shot.number, duration: shot.duration, prompt: shot.prompt, negativePrompt: shot.negativePrompt, dialogue: shot.dialogue, subtitle: shot.subtitle, camera: shot.camera, action: shot.action, characterKeys: shot.characterKeys, locationKey: shot.locationKey, propKeys: shot.propKeys })));
  }
  await writeText(context, pathJoin(directory, "03-剧本/README.md"), "# 03-剧本\n\n本剧分集剧本与蓝图。\n");
  await writeText(context, pathJoin(directory, "04-资产/README.md"), "# 04-资产\n\n角色、场景、道具的生成资产。\n");
  await writeText(context, pathJoin(directory, "05-分镜/README.md"), "# 05-分镜\n\n逐集分镜图与分镜说明。\n");
  await writeText(context, pathJoin(directory, "06-提示词/README.md"), "# 06-提示词\n\n逐集镜头提示词与参数。\n");
  await writeText(context, pathJoin(directory, "07-成片/README.md"), "# 07-成片\n\n逐集镜头、字幕和母版。\n");
  await writeText(context, pathJoin(directory, "08-合规/README.md"), `# 08-合规\n\n- AI 生成披露：${plan.aigcDisclosure}\n- 发布前必须人工复核内容、版权、字幕和平台规则。\n`);
}

async function runBaiduUpload(localRoot: string, remotePath: string, signal?: AbortSignal) {
  const command = process.env.SOLODRAMA_BAIDU_BIN?.trim() || "/root/.local/bin/bdpan";
  const child = Bun.spawn([command, "--json", "--no-check-update", "upload", localRoot, remotePath], {
    stdout: "pipe", stderr: "pipe", ...(signal ? { signal } : {}),
  });
  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited,
  ]);
  return { stdout, stderr, exitCode };
}

export async function archiveDramaRelease(context: ToolContext, directory: string, archiveName: string, signal?: AbortSignal) {
  const remoteRoot = process.env.SOLODRAMA_BAIDU_REMOTE_ROOT?.trim().replace(/^\/+|\/+$/g, "");
  if (!remoteRoot) throw new Error("未配置 SOLODRAMA_BAIDU_REMOTE_ROOT，无法归档到百度网盘");
  const localRoot = await context.resolvePath(directory, true);
  const remotePath = `${remoteRoot}/${archiveName}`;
  let lastDetail = "";
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const { stdout, stderr, exitCode } = await runBaiduUpload(localRoot, remotePath, signal);
    if (exitCode === 0) return { remotePath, uploadedAt: Date.now(), output: stdout.trim().slice(0, 4000) };
    lastDetail = [stdout, stderr].filter(Boolean).join("\n").trim().slice(0, 4000);
    const retryable = /context deadline exceeded|connection reset|timeout|temporar/i.test(lastDetail) && !/勿重复上传/.test(lastDetail);
    if (!retryable || attempt === 1) break;
    await Bun.sleep(5000);
  }
  throw new Error(`百度网盘上传失败：${lastDetail || "bdpan 未返回错误信息"}`);
}

export async function packageDramaRelease(context: ToolContext, directory: string, plan: DramaPlan, config: BatchConfig, progress: DramaProgress, signal?: AbortSignal) {
  const releaseRoot = pathJoin(directory, "09-发行");
  const rightsRoot = pathJoin(releaseRoot, "版权资料");
  for (const item of [rightsRoot, pathJoin(rightsRoot, "原始文件"), pathJoin(rightsRoot, "AI生成过程"), pathJoin(releaseRoot, "封面"), pathJoin(releaseRoot, "剧集"), pathJoin(releaseRoot, "文案"), pathJoin(releaseRoot, "文案", "subtitles")]) {
    await context.files.mkdir(await context.resolvePath(item), true);
  }
  const rightsStatus = config.signedRightsPath ? "provided" : "unsigned";
  let rightsFile = "";
  if (config.signedRightsPath) {
    const source = await context.resolvePath(config.signedRightsPath, true);
    const extension = extname(config.signedRightsPath) || ".pdf";
    rightsFile = pathJoin(rightsRoot, `01-权利声明（承制方·何俊龙）${extension}`);
    await context.files.copyFile(source, await context.resolvePath(rightsFile));
  } else {
    rightsFile = pathJoin(rightsRoot, "01-权利声明（承制方·何俊龙·未签章）.docx");
    await writeAtomic(await context.resolvePath(rightsFile), createUnsignedRightsDocx(plan, config.language));
  }

  const candidates: { source: string; key: string; kind: "character" | "scene" }[] = [
    ...plan.characters.flatMap(character => {
      const item = progress.characters[character.key];
      return [item?.basePath ? { source: item.basePath, key: character.key, kind: "character" as const } : undefined, item?.sheetPath ? { source: item.sheetPath, key: character.key, kind: "character" as const } : undefined].filter((entry): entry is { source: string; key: string; kind: "character" } => !!entry);
    }),
    ...plan.locations.flatMap(location => progress.locations[location.key] ? [{ source: progress.locations[location.key]!, key: location.key, kind: "scene" as const }] : []),
  ];
  const sourceAssets = candidates.filter((item, index, list) => list.findIndex(entry => entry.source === item.source) === index).slice(0, 4).map((item, index) => ({
    source: item.source,
    target: pathJoin(rightsRoot, "原始文件", `src-${String(index + 1).padStart(2, "0")}-${item.kind}-${item.key}.png`),
  }));
  if (sourceAssets.length < 4) throw new Error("可用于版权资料的原始角色/场景资产不足 4 张");
  for (const item of sourceAssets) {
    if (!await exists(context, item.target)) await context.files.copyFile(await context.resolvePath(item.source, true), await context.resolvePath(item.target));
  }

  const evidencePool = [
    ...plan.characters.flatMap(character => {
      const source = progress.characters[character.key]?.basePath;
      return source ? [{ source, prompt: character.basePrompt, key: character.key, kind: "character" as const }] : [];
    }),
    ...plan.locations.flatMap(location => {
      const source = progress.locations[location.key];
      return source ? [{ source, prompt: location.prompt, key: location.key, kind: "scene" as const }] : [];
    }),
    ...plan.props.flatMap(prop => {
      const source = progress.props[prop.key];
      return source ? [{ source, prompt: prop.prompt, key: prop.key, kind: "prop" as const }] : [];
    }),
  ];
  const uniqueEvidence = evidencePool.filter((item, index, list) => list.findIndex(entry => entry.source === item.source) === index);
  if (uniqueEvidence.length < 4) throw new Error("可用于版权资料的真实生成结果不足 4 张，无法完成 AI 生成过程材料");
  const selected: typeof uniqueEvidence = [];
  for (let index = 0; index < 4; index++) {
    const position = Math.floor(index * (uniqueEvidence.length - 1) / 3);
    const item = uniqueEvidence[position]!;
    if (!selected.some(existing => existing.source === item.source)) selected.push(item);
  }
  for (const item of uniqueEvidence) {
    if (selected.length >= 4) break;
    if (!selected.some(existing => existing.source === item.source)) selected.push(item);
  }
  const evidenceFiles: string[] = [];
  for (const [index, item] of selected.entries()) {
    const output = pathJoin(rightsRoot, "AI生成过程", `ai-gen-${String(index + 1).padStart(2, "0")}-${item.kind}-${item.key}.png`);
    const label = `${item.kind.toUpperCase()} · ${item.key.toUpperCase()} · AI GENERATION PROCESS`;
    if (!await exists(context, output)) await renderEvidenceBoard(context, item.source, [plan.stylePrompt, item.prompt].filter(Boolean).join("\n"), label, output, signal);
    evidenceFiles.push(output);
  }
  const copyJson = {
    title: plan.coverTitle,
    subtitle: plan.coverSubtitle,
    logline: plan.logline,
    tags: plan.tags,
    descriptions: { short: plan.descriptionShort, medium: plan.descriptionMedium, long: plan.descriptionLong },
    aigcDisclosure: plan.aigcDisclosure,
    language: config.language === "es" ? "es-LA" : "en-US",
    episodes: plan.episodes.length,
    episodeSeconds: config.episodeSeconds,
    aspect: config.videoRatio,
  };
  await writeJson(context, pathJoin(releaseRoot, "文案/copy.json"), copyJson);
  await writeText(context, pathJoin(releaseRoot, "文案/copy.md"), `# 文案\n\n| 槽位 | 内容 |\n|---|---|\n| 发行标题 | ${plan.coverTitle} |\n| 副标题 | ${plan.coverSubtitle} |\n| 一句话 | ${plan.logline} |\n| 短描述 | ${plan.descriptionShort} |\n| 中描述 | ${plan.descriptionMedium} |\n| 长描述 | ${plan.descriptionLong} |\n| 标签 | ${plan.tags.join("、")} |\n| AIGC 披露 | ${plan.aigcDisclosure} |\n`);
  for (const episode of plan.episodes) {
    const srt = progress.episodes[String(episode.number)]?.srtPath;
    if (!srt || !await exists(context, srt)) continue;
    const target = pathJoin(releaseRoot, "文案/subtitles", `Episode${String(episode.number).padStart(2, "0")}.srt`);
    if (!await exists(context, target)) await context.files.copyFile(await context.resolvePath(srt, true), await context.resolvePath(target));
  }

  const cover = pathJoin(releaseRoot, "封面/cover.jpg");
  if (!await exists(context, cover)) throw new Error("发行封面不存在，不能完成交付");
  const episodeFiles = plan.episodes.map(episode => pathJoin(releaseRoot, "剧集", `Episode${String(episode.number).padStart(2, "0")}.mp4`));
  for (const file of episodeFiles) if (!await exists(context, file)) throw new Error(`缺少发行剧集：${file}`);

  const manifest = {
    version: 1,
    kind: "solodrama-tiktok-drama-release",
    title: plan.title,
    language: config.language === "es" ? "es-LA" : "en-US",
    themeId: config.themeId,
    episodes: plan.episodes.length,
    episodeSeconds: config.episodeSeconds,
    aspect: config.videoRatio,
    resolution: "1080x1920",
    fps: config.fps,
    postprocess: { upscale: { method: "nvidia-rtx-vsr", quality: "ULTRA", resolution: "1080x1920" }, subtitles: "burned" },
    models: { textToImage: config.textToImageModel, imageEdit: config.imageEditModel, video: config.videoModel, videoMode: config.videoMode, videoDuration: config.videoDuration },
    rightsStatus,
    rightsFile,
    episodesFiles: episodeFiles.map(path => ({ path, bytes: 0 })),
    cover,
    evidenceFiles,
    sourceAssets: sourceAssets.map(item => item.target),
    aiDisclosure: plan.aigcDisclosure,
    createdAt: new Date().toISOString(),
  };
  for (const item of manifest.episodesFiles) item.bytes = await fileSize(context, item.path);
  await writeJson(context, pathJoin(releaseRoot, "release-manifest.json"), manifest);

  const episodeRows = plan.episodes.map(episode => `| ${String(episode.number).padStart(2, "0")} | Episode${String(episode.number).padStart(2, "0")}.mp4 | ${config.episodeSeconds}s |`);
  const evidenceRows = evidenceFiles.map((file, index) => `| ${String(index + 1).padStart(2, "0")} | \`AI生成过程/${file.split("/").at(-1)}\` | 真实提示词 + 真实生成结果 |`);
  const sourceRows = sourceAssets.map((item, index) => `| ${String(index + 1).padStart(2, "0")} | \`原始文件/${item.target.split("/").at(-1)}\` | 未加工的角色/场景资产 |`);
  await writeText(context, pathJoin(rightsRoot, "版权资料清单.md"), `# 版权资料清单 · ${plan.title}\n\n## AI 生成过程（4 张）\n\n| 序号 | 文件 | 说明 |\n|---|---|---|\n${evidenceRows.join("\n")}\n\n## 原始文件（4 张）\n\n| 序号 | 文件 | 说明 |\n|---|---|---|\n${sourceRows.join("\n")}\n\n## 权利声明\n\n- 文件：\`${rightsFile.split("/").at(-1)}\`\n- 状态：${rightsStatus === "provided" ? "用户已提供签章文件" : "未签章，交付时需人工补签"}\n`);
  await writeText(context, pathJoin(releaseRoot, "发布清单.md"), `# 发布清单 · ${plan.title}\n\n- [x] 剧集 ${plan.episodes.length} 集（拼接后 RTX VSR 放大到 1080p，再烧录字幕）\n- [x] 封面\n- [x] 文案\n- [x] 4 张 AI 生成过程材料\n- [x] 4 张原始资产\n- [${rightsStatus === "provided" ? "x" : " "}] 权利声明签章\n\n## 剧集\n\n| 集号 | 文件 | 时长 |\n|---|---|---|\n${episodeRows.join("\n")}\n\n> ${rightsStatus === "provided" ? "权利声明由用户提供并已纳入发行包；未对签章真实性作法律核验。" : "权利声明尚未签章，发行前必须由承制方签署并盖章。"}\n`);
  await writeText(context, pathJoin(releaseRoot, "README.md"), `# ${plan.title} · 09-发行\n\n- 语言：${languageLabel(config.language)}\n- 画幅：${config.videoRatio} / 1080×1920 / ${config.fps}fps\n- 后期：片段拼接 → NVIDIA RTX VSR 1080p → 字幕烧录\n- 剧集：\`剧集/Episode01.mp4 … Episode${String(plan.episodes.length).padStart(2, "0")}.mp4\`\n- 封面：\`封面/cover.jpg\`\n- 文案：\`文案/copy.json\`、\`文案/copy.md\`\n- 版权资料：\`版权资料/\`\n\n> ${plan.aigcDisclosure}\n>\n> 权利声明状态：${rightsStatus === "provided" ? "已提供" : "未签章"}。\n`);
  return { releaseRoot, rightsStatus, rightsFile, cover, episodeFiles, evidenceFiles, sourceAssets: sourceAssets.map(item => item.target), manifestPath: pathJoin(releaseRoot, "release-manifest.json") };
}






