import type { DramaIssue, DramaProject, DramaScene } from "./dramaModel";
import { bilibiliTextUnits } from "./dramaModel";

export type ExportedScene = {
  scene: DramaScene;
  partNumber: number;
  videoPath: string;
  duration: number;
};

export type GameManifest = {
  kind: "solodramaInteractiveDramaGame";
  version: 1;
  title: string;
  startSceneId: string;
  width: number;
  height: number;
  fps: number;
  scenes: {
    id: string;
    title: string;
    videoPath: string;
    duration: number;
    nextSceneId?: string;
    choices: { id: string; label: string; targetSceneId: string }[];
  }[];
};

export type BilibiliPlan = {
  kind: "solodramaBilibiliPlan";
  version: 1;
  title: string;
  publishable: boolean;
  warnings: DramaIssue[];
  parts: {
    partNumber: number;
    sceneId: string;
    title: string;
    file: string;
    moduleTextUnits: number;
    choices: { id: string; label: string; units: number; targetPartNumber?: number }[];
    nextPartNumber?: number;
  }[];
};

export function buildGameManifest(
  project: DramaProject,
  exportedScenes: ExportedScene[],
  settings: { width: number; height: number; fps: number },
): GameManifest {
  return {
    kind: "solodramaInteractiveDramaGame",
    version: 1,
    title: project.title,
    startSceneId: project.startSceneId,
    width: settings.width,
    height: settings.height,
    fps: settings.fps,
    scenes: exportedScenes.map(({ scene, videoPath, duration }) => ({
      id: scene.id,
      title: scene.title,
      videoPath,
      duration,
      ...(scene.nextSceneId ? { nextSceneId: scene.nextSceneId } : {}),
      choices: scene.choices.map(choice => ({ id: choice.id, label: choice.label, targetSceneId: choice.targetSceneId })),
    })),
  };
}

export function buildBilibiliPlan(project: DramaProject, exportedScenes: ExportedScene[], warnings: DramaIssue[]): BilibiliPlan {
  const partBySceneId = new Map(exportedScenes.map(item => [item.scene.id, item.partNumber]));
  return {
    kind: "solodramaBilibiliPlan",
    version: 1,
    title: project.title,
    publishable: project.scenes.length >= 3 && project.scenes.length <= 200 && !warnings.some(item => item.level === "error"),
    warnings,
    parts: exportedScenes.map(({ scene, partNumber, videoPath }) => ({
      partNumber,
      sceneId: scene.id,
      title: scene.title,
      file: videoPath,
      moduleTextUnits: bilibiliTextUnits(scene.title),
      choices: scene.choices.map(choice => ({
        id: choice.id,
        label: choice.label,
        units: bilibiliTextUnits(choice.label),
        ...(partBySceneId.has(choice.targetSceneId) ? { targetPartNumber: partBySceneId.get(choice.targetSceneId) } : {}),
      })),
      ...(scene.nextSceneId && partBySceneId.has(scene.nextSceneId) ? { nextPartNumber: partBySceneId.get(scene.nextSceneId) } : {}),
    })),
  };
}

function csvCell(value: unknown) {
  const text = String(value ?? "");
  return `"${text.replaceAll('"', '""')}"`;
}

export function buildBilibiliChecklist(plan: BilibiliPlan) {
  const rows: string[][] = [["分P", "场景", "文件", "模块文案字数", "选项文案与跳转"]];
  for (const part of plan.parts) {
    const choices = part.choices.map(choice => `${choice.label} → P${choice.targetPartNumber ?? "?"}（${choice.units}字）`).join("；");
    const next = part.nextPartNumber ? `自动续接 → P${part.nextPartNumber}` : "";
    rows.push([`P${part.partNumber}`, part.title, part.file, String(part.moduleTextUnits), choices || next || "结局"]);
  }
  return rows.map(row => row.map(csvCell).join(",")).join("\r\n");
}

function markdownCell(value: unknown) {
  return String(value ?? "").replaceAll("|", "\\|").replaceAll("\n", " ");
}

export function buildBilibiliGuide(plan: BilibiliPlan) {
  const lines = [
    `# ${plan.title} · B 站互动视频制作说明`,
    "",
    "本文件用于辅助人工上传和重新连线，不是 B 站官方可导入格式。B 站当前公开流程仍要求网页端上传分 P，再进入剧情树编辑器手工提交。",
    "",
    `- 分 P 数量：${plan.parts.length}`,
    `- 可直接按当前结构提交：${plan.publishable ? "是" : "否，请先处理下列限制"}`,
    "- 每个分 P 的互动选项只能放在该分 P 最后一帧，选择后跳转到其他分 P。",
    "- 模块文案上限约 30 个全角字符，选项文案上限约 20 个全角字符。",
    "",
    "## 分 P 与连线",
    "",
    "| 分P | 场景 | 视频文件 | 结束方式 |",
    "| --- | --- | --- | --- |",
  ];
  for (const part of plan.parts) {
    const ending = part.choices.length
      ? part.choices.map(choice => `${markdownCell(choice.label)} → P${choice.targetPartNumber ?? "?"}`).join("；")
      : part.nextPartNumber ? `自动续接 → P${part.nextPartNumber}` : "结局";
    lines.push(`| P${part.partNumber} | ${markdownCell(part.title)} | ${markdownCell(part.file)} | ${ending} |`);
  }
  if (plan.warnings.length) {
    lines.push("", "## 平台检查", "");
    for (const warning of plan.warnings) lines.push(`- ${markdownCell(warning.message)}`);
  }
  lines.push(
    "",
    "## 上传步骤",
    "",
    "1. 在 B 站创作中心选择互动视频投稿。",
    "2. 按上表顺序上传至少 3 个分 P。",
    "3. 分 P 审核通过后进入剧情树管理，按上表创建模块和选项。",
    "4. 提交剧情树后才算完成互动视频投稿。",
    "",
    "不要将本文件中的 JSON 视为 B 站官方导入文件；平台接口或编辑器变化时，以 B 站最新官方说明为准。",
  );
  return lines.join("\n");
}

function serializeForScript(value: unknown) {
  return JSON.stringify(value).replaceAll("<", "\\u003c").replaceAll(">", "\\u003e").replaceAll("&", "\\u0026");
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function buildGameHtml(manifest: GameManifest) {
  const data = serializeForScript(manifest);
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
  <link rel="icon" href="data:,">
  <title>${escapeHtml(manifest.title)}</title>
  <style>
    :root { color-scheme: dark; font-family: system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif; background: #090a0d; color: #fff; }
    * { box-sizing: border-box; }
    html, body, #game { width: 100%; height: 100%; margin: 0; }
    body { overflow: hidden; background: #090a0d; }
    #game { position: relative; display: grid; place-items: center; }
    .stage { position: absolute; inset: 0; display: grid; place-items: center; background: #090a0d; }
    .stageVideo { width: 100%; height: 100%; object-fit: contain; background: #000; }
    .startScreen, .endScreen { position: absolute; inset: 0; display: grid; place-items: center; padding: 24px; background: radial-gradient(circle at 50% 20%, #252b3c 0, #090a0d 62%); text-align: center; }
    .startCard, .endCard { max-width: 520px; }
    .kicker { margin: 0 0 10px; color: #96a6c7; font-size: 12px; letter-spacing: .18em; text-transform: uppercase; }
    h1 { margin: 0 0 14px; font-size: clamp(26px, 7vw, 54px); line-height: 1.08; }
    p { margin: 0 0 22px; color: #b8c2d8; line-height: 1.7; }
    button { border: 1px solid rgba(255,255,255,.22); border-radius: 999px; padding: 12px 22px; background: rgba(255,255,255,.12); color: #fff; font: inherit; cursor: pointer; }
    button:hover { background: rgba(255,255,255,.2); }
    .choicePanel { position: absolute; inset: auto 0 0; padding: min(8vh, 56px) 20px calc(20px + env(safe-area-inset-bottom)); background: linear-gradient(transparent, rgba(0,0,0,.86)); }
    .choiceList { display: grid; gap: 10px; max-width: 620px; margin: 0 auto; }
    .choiceButton { width: 100%; padding: 14px 18px; text-align: left; line-height: 1.45; }
    .toolbar { position: absolute; top: calc(12px + env(safe-area-inset-top)); right: 12px; display: flex; gap: 8px; }
    .toolbar button { padding: 8px 12px; font-size: 12px; }
    @media (max-aspect-ratio: 3/4) { .stageVideo { object-fit: cover; } }
  </style>
</head>
<body>
  <main id="game" aria-live="polite"></main>
  <script>
    const gameData = ${data};
    const root = document.getElementById("game");
    const scenes = new Map(gameData.scenes.map(scene => [scene.id, scene]));
    let currentScene;
    let currentClip = 0;
    let video;
    let played = false;

    function button(label, onClick, className = "") {
      const element = document.createElement("button");
      element.type = "button";
      element.textContent = label;
      if (className) element.className = className;
      element.addEventListener("click", onClick);
      return element;
    }

    function clearStage() {
      if (video) { video.pause(); video.removeAttribute("src"); video.load(); video = null; }
      root.replaceChildren();
    }

    function start() {
      played = true;
      goTo(gameData.startSceneId);
    }

    function goTo(sceneId) {
      const scene = scenes.get(sceneId);
      if (!scene) return showEnd("剧情场景缺失");
      currentScene = scene;
      currentClip = 0;
      playClip();
    }

    function playClip() {
      clearStage();
      const clip = currentScene.videoPath;
      if (!clip) return showEnd("场景缺少视频");
      const stage = document.createElement("div");
      stage.className = "stage";
      video = document.createElement("video");
      video.className = "stageVideo";
      video.src = clip;
      video.playsInline = true;
      video.controls = false;
      video.addEventListener("ended", onClipEnded);
      video.addEventListener("click", () => video.paused ? video.play().catch(() => {}) : video.pause());
      stage.append(video);
      const toolbar = document.createElement("div");
      toolbar.className = "toolbar";
      toolbar.append(button("重新开始", () => start()));
      stage.append(toolbar);
      root.append(stage);
      video.play().catch(() => {
        const resume = button("点击继续播放", () => video.play().catch(() => {}), "choiceButton");
        resume.style.position = "absolute";
        resume.style.left = "50%";
        resume.style.top = "50%";
        resume.style.transform = "translate(-50%, -50%)";
        stage.append(resume);
      });
    }

    function onClipEnded() {
      if (currentScene.choices.length) return showChoices();
      if (currentScene.nextSceneId) return goTo(currentScene.nextSceneId);
      showEnd("");
    }

    function showChoices() {
      const panel = document.createElement("section");
      panel.className = "choicePanel";
      const list = document.createElement("div");
      list.className = "choiceList";
      for (const choice of currentScene.choices) {
        list.append(button(choice.label || "继续", () => goTo(choice.targetSceneId), "choiceButton"));
      }
      panel.append(list);
      root.append(panel);
    }

    function showEnd(message = "") {
      clearStage();
      const screen = document.createElement("section");
      screen.className = "endScreen";
      const card = document.createElement("div");
      card.className = "endCard";
      const kicker = document.createElement("p");
      kicker.className = "kicker";
      kicker.textContent = "THE END";
      const title = document.createElement("h1");
      title.textContent = currentScene?.title || gameData.title;
      const description = document.createElement("p");
      description.textContent = message || "本次互动剧情已结束。";
      card.append(kicker, title, description, button("重新开始", () => start()));
      screen.append(card);
      root.append(screen);
    }

    function showStart() {
      clearStage();
      const screen = document.createElement("section");
      screen.className = "startScreen";
      const card = document.createElement("div");
      card.className = "startCard";
      const kicker = document.createElement("p");
      kicker.className = "kicker";
      kicker.textContent = "INTERACTIVE STORY";
      const title = document.createElement("h1");
      title.textContent = gameData.title;
      const description = document.createElement("p");
      description.textContent = "你的每次选择都会改变故事走向。";
      card.append(kicker, title, description, button(played ? "重新开始" : "开始故事", start));
      screen.append(card);
      root.append(screen);
    }

    showStart();
  </script>
</body>
</html>`;
}
