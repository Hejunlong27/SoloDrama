import { mkdir, writeAtomic } from "@solodrama/file";
import { dirname } from "node:path";
import type { ToolContext } from "@solodrama/tools-scaffold/runtime";
import type { CapturePlan, CaptureResult } from "./types";

type BrowserResult = {
  content?: Array<{ type: string; text?: string }>;
  details?: Record<string, unknown>;
};

type BrowserExecutionContext = { sessionManager?: { getSessionId(): string } };

function browserResult(value: unknown): BrowserResult {
  if (!value || typeof value !== "object") throw new Error("浏览器工具没有返回有效结果");
  return value as BrowserResult;
}

function stringDetail(result: BrowserResult, key: string) {
  const value = result.details?.[key];
  return typeof value === "string" ? value : "";
}

function numberDetail(result: BrowserResult, key: string) {
  const value = result.details?.[key];
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function captureItemUrl(baseUrl: string, directory: string, planPath: string, itemId: string) {
  const base = baseUrl.replace(/\/+$/g, "");
  const hash = `#/reviewCapture?directory=${encodeURIComponent(directory)}&planPath=${encodeURIComponent(planPath)}&itemId=${encodeURIComponent(itemId)}`;
  return `${base}/${hash}`;
}

async function writeCaptureResult(context: ToolContext, plan: CapturePlan, result: CaptureResult) {
  const absolute = await context.resolvePath(plan.resultPath);
  await mkdir(dirname(absolute), { recursive: true });
  await writeAtomic(absolute, `${JSON.stringify(result, null, 2)}\n`);
}

export async function captureReviewScreenshots(context: ToolContext, plan: CapturePlan, planPath: string, baseUrl: string, signal: AbortSignal, executionContext: BrowserExecutionContext) {
  if (!context.browser) throw new Error("当前宿主没有提供浏览器能力，无法自动生成工作台截图。请升级桌面客户端后重试；工具已保留取证计划，不会用空白截图冒充完成");
  const sessionId = executionContext.sessionManager?.getSessionId();
  if (!sessionId) throw new Error("短剧提审包截图需要在 Agent 对话中运行");
  const opened = browserResult(await context.browser.execute(sessionId, { action: "open" }, {}, signal));
  const browserSessionId = stringDetail(opened, "browserSessionId");
  if (!browserSessionId) throw new Error("浏览器会话创建失败，没有返回 browserSessionId");
  const items = [
    ...plan.aiItems.map(item => ({ kind: "ai" as const, item })),
    ...plan.rawInfoItems.map(item => ({ kind: "rawInfo" as const, item })),
  ];
  const files: CaptureResult["files"] = [];
  let tabId = "";
  let activeItem = "";
  try {
    for (const [index, entry] of items.entries()) {
      signal.throwIfAborted();
      activeItem = entry.item.title;
      const url = captureItemUrl(baseUrl, context.cwd, planPath, entry.item.id);
      if (index === 0) {
        const openedTab = browserResult(await context.browser.execute(sessionId, {
          action: "newTab",
          browserSessionId,
          url,
        }, {}, signal));
        tabId = stringDetail(openedTab, "tabId");
      } else {
        await context.browser.execute(sessionId, {
          action: "navigate",
          browserSessionId,
          url,
        }, {}, signal);
      }
      const captured = browserResult(await context.browser.execute(sessionId, {
        action: "screenshot",
        browserSessionId,
        selector: ".captureFrame",
        waitForSelector: '.captureFrame[data-review-capture-item-ready="true"]',
        waitForText: "SOLO STUDIO",
        settleMs: 350,
        outputPath: entry.item.outputPath,
        rejectBlank: true,
      }, {}, signal));
      const outputPath = stringDetail(captured, "outputPath");
      if (!outputPath) throw new Error(`浏览器没有保存截图：${entry.item.title}`);
      files.push({
        kind: entry.kind,
        id: entry.item.id,
        title: entry.item.title,
        path: outputPath.replaceAll("\\", "/"),
        bytes: numberDetail(captured, "bytes"),
        width: numberDetail(captured, "width"),
        height: numberDetail(captured, "height"),
      });
    }
    const result: CaptureResult = { status: "completed", files, completedAt: new Date().toISOString() };
    await writeCaptureResult(context, plan, result);
    return result;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await writeCaptureResult(context, plan, { status: "failed", error: message, files, completedAt: new Date().toISOString() }).catch(() => {});
    throw new Error(`工作台截图失败（${activeItem || "准备页面"}）：${message}`, { cause: error });
  } finally {
    if (tabId) await context.browser.execute(sessionId, {
      action: "closeTab",
      browserSessionId,
      tabId,
    }, {}, AbortSignal.timeout(15_000)).catch(() => {});
  }
}

