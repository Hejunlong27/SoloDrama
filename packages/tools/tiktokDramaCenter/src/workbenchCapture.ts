import { randomUUID } from "node:crypto";
import { dirname } from "node:path";
import { writeAtomic } from "@solodrama/file";
import { canonicalMediaProviderId } from "@solodrama/tools-scaffold/mediaCompat";
import type { ToolContext } from "@solodrama/tools-scaffold/runtime";
import type { BatchConfig, DramaPlan } from "./types";
import { ensureImageWithinLimit } from "./mediaLimits";

export type BrowserExecutionContext = { sessionManager?: { getSessionId(): string } };
type BrowserResult = { details?: Record<string, unknown> };

export type EvidenceScreenshot = {
  path: string; title: string; section: string; width: number; height: number; bytes: number; compressed: boolean; capturedAt: string;
};

type CaptureTarget = {
  key: string; title: string;
  section: "overview" | "script" | "characters" | "locations" | "props" | "storyboard" | "timeline";
  expectedSection: string; episodeNumber?: number; shotNumber?: number; entityName?: string;
};

function browserResult(value: unknown): BrowserResult {
  if (!value || typeof value !== "object") throw new Error("浏览器工具没有返回有效结果");
  return value as BrowserResult;
}
function stringDetail(result: BrowserResult, key: string) { return typeof result.details?.[key] === "string" ? result.details[key] as string : ""; }
function numberDetail(result: BrowserResult, key: string) { const value = result.details?.[key]; return typeof value === "number" && Number.isFinite(value) ? value : 0; }
function pathJoin(...parts: string[]) { return parts.filter(Boolean).map(part => part.replaceAll("\\", "/").replace(/^\/+|\/+$/g, "")).join("/"); }
function safeFileName(value: string) { return value.replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_").replace(/[. ]+$/g, "").trim().slice(0, 80) || "工作台截图"; }
function pad(value: number, size = 2) { return String(value).padStart(size, "0"); }
function expectedSection(section: CaptureTarget["section"]) {
  if (section === "characters") return "assets:character";
  if (section === "locations") return "assets:location";
  if (section === "props") return "assets:prop";
  return section;
}
function modelKey(value: string | undefined) {
  if (!value?.trim()) return undefined;
  const [providerId, modelId] = value.includes("::") ? value.split("::", 2) : ["", value];
  return { providerId: providerId ? canonicalMediaProviderId(providerId) : "", modelId };
}
function languageCode(language: BatchConfig["language"]) { return language === "es" ? "es" : language === "en" ? "en" : "zh-CN"; }

async function readWorkspaceJson(context: ToolContext, relativePath: string) {
  const absolute = await context.resolvePath(relativePath, true).catch(() => undefined);
  if (!absolute) return undefined;
  try {
    await context.files.access(absolute, true);
    const bytes = await context.files.readFile(absolute, true, { maxBytes: 8 * 1024 * 1024 });
    return JSON.parse(bytes.toString("utf8").replace(/^\uFEFF/, "")) as Record<string, unknown>;
  } catch { return undefined; }
}
async function writeWorkspaceJson(context: ToolContext, relativePath: string, value: unknown) {
  const absolute = await context.resolvePath(relativePath);
  await context.files.mkdir(dirname(absolute), true);
  await writeAtomic(absolute, `${JSON.stringify(value, null, 2)}\n`);
}

export async function ensureStudioProjectMetadata(context: ToolContext, plan: DramaPlan, config: BatchConfig) {
  const existing = await readWorkspaceJson(context, ".solodrama/project.json");
  if (existing && typeof existing.id === "string" && existing.id.trim()) return existing.id.trim();
  const production = await readWorkspaceJson(context, ".solodrama/production.json");
  const productionId = typeof production?.id === "string" && production.id.trim() ? production.id.trim() : "";
  const id = productionId || randomUUID();
  const now = new Date().toISOString();
  const productionOutput = production?.output && typeof production.output === "object" && !Array.isArray(production.output) ? production.output as Record<string, unknown> : {};
  const width = Number(productionOutput.width) || config.width;
  const height = Number(productionOutput.height) || config.height;
  const fps = Number(productionOutput.fps) || config.fps;
  const generationModels = {
    ...(modelKey(config.textToImageModel) ? { image: modelKey(config.textToImageModel) } : {}),
    ...(modelKey(config.videoModel) ? { video: modelKey(config.videoModel) } : {}),
    ...(modelKey(config.ttsModel) ? { audio: modelKey(config.ttsModel) } : {}),
  };
  const settings = {
    version: 1, id, studioKind: "shortDrama",
    name: typeof existing?.name === "string" && existing.name.trim() ? existing.name.trim() : plan.title,
    createdAt: typeof existing?.createdAt === "string" ? existing.createdAt : now, updatedAt: now,
    aspectRatio: typeof productionOutput.aspectRatio === "string" ? productionOutput.aspectRatio : config.videoRatio,
    resolution: "1080P", width, height,
    styleKey: typeof existing?.styleKey === "string" ? existing.styleKey : config.styleKey || "",
    stylePrompt: typeof existing?.stylePrompt === "string" ? existing.stylePrompt : plan.stylePrompt || "",
    language: typeof existing?.language === "string" ? existing.language : languageCode(config.language),
    directorSkill: existing?.directorSkill === "v118workflow" ? "longDramaWorkflow" : typeof existing?.directorSkill === "string" ? existing.directorSkill : "longDramaWorkflow",
    episodeCount: plan.episodes.length, episodeSeconds: config.episodeSeconds, fps, generationModels,
    shortDrama: { creationMode: "scriptCreation" },
    tts: { voice: "default", speed: 1, language: languageCode(config.language), format: "mp3", sampleRate: 44100, volume: 0 },
    jianying: { mode: "episode", includeCover: true, includeSubtitles: true, includeBgm: false, bgmPath: "", bgmVolume: 0.18, coverSeconds: 0.06 },
    pipeline: { includeSubtitles: true, includeCover: false, includeBgm: false, bgmPath: "", bgmVolume: 0.18 },
    cover: { platform: config.videoRatio, fontPath: "", titleSize: Math.max(48, Math.round(width * 0.095)), subtitleSize: Math.max(28, Math.round(width * 0.042)), textPosition: "bottom", safeArea: 0.12, outline: 3, shadow: 1 },
  };
  const merged = existing ? { ...settings, ...existing, id, studioKind: existing.studioKind ?? "shortDrama", updatedAt: now } : settings;
  await writeWorkspaceJson(context, ".solodrama/project.json", merged);
  return id;
}

function buildCaptureTargets(plan: DramaPlan): CaptureTarget[] {
  const seen = new Set<string>();
  const targets: CaptureTarget[] = [];
  const add = (target: Omit<CaptureTarget, "expectedSection">) => {
    if (seen.has(target.key)) return;
    seen.add(target.key);
    targets.push({ ...target, expectedSection: expectedSection(target.section) });
  };
  add({ key: "overview", title: "项目总览", section: "overview" });
  for (const episode of plan.episodes.slice(0, 2)) {
    add({ key: `script:${episode.number}`, title: `故事剧本-第${pad(episode.number)}集`, section: "script", episodeNumber: episode.number });
  }
  for (const character of plan.characters.slice(0, 2)) {
    add({ key: `character:${character.key}`, title: `角色资产-${character.name}`, section: "characters", entityName: character.name });
  }
  for (const location of plan.locations.slice(0, 2)) {
    add({ key: `location:${location.key}`, title: `场景资产-${location.name}`, section: "locations", entityName: location.name });
  }
  for (const prop of plan.props.slice(0, 1)) {
    add({ key: `prop:${prop.key}`, title: `道具资产-${prop.name}`, section: "props", entityName: prop.name });
  }
  const allShots = plan.episodes.flatMap(episode => episode.shots.slice().sort((left, right) => left.number - right.number).map(shot => ({
    episodeNumber: episode.number, shotNumber: shot.number, title: `镜头${shot.number}`,
  })));
  const storyboardTarget = (shot: { episodeNumber: number; shotNumber: number; title: string }) => ({
    key: `storyboard:${shot.episodeNumber}:${shot.shotNumber}`,
    title: `分镜-第${pad(shot.episodeNumber)}集-镜${pad(shot.shotNumber)}-${shot.title}`,
    section: "storyboard" as const, episodeNumber: shot.episodeNumber, shotNumber: shot.shotNumber,
  });
  for (const shot of allShots.slice(0, 4)) add(storyboardTarget(shot));
  for (const shot of allShots.slice(4)) { if (targets.length >= 9) break; add(storyboardTarget(shot)); }
  for (const character of plan.characters.slice(2)) { if (targets.length >= 9) break; add({ key: `character:${character.key}`, title: `角色资产-${character.name}`, section: "characters", entityName: character.name }); }
  for (const location of plan.locations.slice(2)) { if (targets.length >= 9) break; add({ key: `location:${location.key}`, title: `场景资产-${location.name}`, section: "locations", entityName: location.name }); }
  for (const prop of plan.props.slice(1)) { if (targets.length >= 9) break; add({ key: `prop:${prop.key}`, title: `道具资产-${prop.name}`, section: "props", entityName: prop.name }); }
  if (targets.length < 9) throw new Error(`可用于最新 SoloDrama 工作台版权截图的目标不足：当前 ${targets.length + 1} 张（含合成视频），至少需要 10 张。请先补齐分集、资产或分镜。`);
  add({ key: "timeline", title: "合成视频-总览", section: "timeline" });
  return targets;
}

function captureUrl(baseUrl: string, projectId: string, target: CaptureTarget) {
  const query = new URLSearchParams();
  if (target.episodeNumber) query.set("episode", String(target.episodeNumber));
  if (target.shotNumber) query.set("shot", String(target.shotNumber));
  if (target.entityName) query.set("entity", target.entityName);
  const suffix = [...query.keys()].length ? `?${query.toString()}` : "";
  return `${baseUrl}/#/studio/project/${encodeURIComponent(projectId)}/${target.section}${suffix}`;
}

function waitSelectorFor(target: CaptureTarget) {
  const base = `.productionPage[data-capture-ready="true"][data-capture-section="${target.expectedSection}"]`;
  if (target.section === "script") return `${base} .scriptWorkspace[data-script-ready="true"]`;
  if (target.section === "storyboard") return `${base} .shotStudio`;
  return base;
}

export async function captureLatestWorkbenchEvidence(
  context: ToolContext,
  outputDirectory: string,
  plan: DramaPlan,
  config: BatchConfig,
  signal: AbortSignal,
  executionContext?: BrowserExecutionContext,
) {
  if (!context.browser) throw new Error("当前宿主没有提供浏览器能力，无法采集最新 SoloDrama 工作台截图。请使用桌面端/本机服务，或在云端服务设置 SOLODRAMA_HEADLESS_BROWSER=1 并安装 Chrome。");
  const sessionId = executionContext?.sessionManager?.getSessionId();
  if (!sessionId) throw new Error("最新工作台截图必须在 Agent 对话中执行");
  const projectId = await ensureStudioProjectMetadata(context, plan, config);
  const targets = buildCaptureTargets(plan);
  const rawBaseUrl = config.workbenchBaseUrl?.trim() || `http://127.0.0.1:${process.env.SOLODRAMA_SERVER_PORT || 3000}`;
  const parsedBase = new URL(rawBaseUrl);
  if (!["http:", "https:"].includes(parsedBase.protocol)) throw new Error("workbenchBaseUrl 必须是 HTTP/HTTPS 地址");
  const baseUrl = rawBaseUrl.replace(/\/+$/, "");
  const opened = browserResult(await context.browser.execute(sessionId, { action: "open" }, {}, signal));
  const browserSessionId = stringDetail(opened, "browserSessionId");
  if (!browserSessionId) throw new Error("浏览器会话创建失败，没有返回 browserSessionId");
  let tabId = "";
  let activeTitle = "";
  const screenshots: EvidenceScreenshot[] = [];
  try {
    for (const [index, target] of targets.entries()) {
      signal.throwIfAborted();
      activeTitle = target.title;
      const url = captureUrl(baseUrl, projectId, target);
      if (index === 0) {
        const tab = browserResult(await context.browser.execute(sessionId, { action: "newTab", browserSessionId, url }, {}, signal));
        tabId = stringDetail(tab, "tabId");
      } else {
        await context.browser.execute(sessionId, { action: "navigate", browserSessionId, url }, {}, signal);
      }
      const relativePath = pathJoin(outputDirectory, `${pad(index + 1)}-${safeFileName(target.title)}.png`);
      const captured = browserResult(await context.browser.execute(sessionId, {
        action: "screenshot", browserSessionId, selector: ".productionPage", waitForSelector: waitSelectorFor(target),
        viewportWidth: 1600, viewportHeight: 1000, settleMs: 800, outputPath: relativePath, rejectBlank: true,
      }, {}, signal));
      const outputPath = stringDetail(captured, "outputPath") || relativePath;
      const limited = await ensureImageWithinLimit(context, outputPath, signal);
      screenshots.push({
        path: limited.path, title: target.title, section: target.expectedSection,
        width: numberDetail(captured, "width"), height: numberDetail(captured, "height"),
        bytes: limited.bytes, compressed: limited.compressed, capturedAt: new Date().toISOString(),
      });
    }
    return { projectId, screenshots, targets: targets.length };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`最新 SoloDrama 工作台截图失败（${activeTitle || "准备页面"}）：${message}`, { cause: error });
  } finally {
    if (tabId) await context.browser.execute(sessionId, { action: "closeTab", browserSessionId, tabId }, {}, AbortSignal.timeout(15_000)).catch(() => {});
  }
}
