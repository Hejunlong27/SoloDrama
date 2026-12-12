import { createToolConfig } from "@solodrama/tools-scaffold";

await createToolConfig({
  name: "tiktokDramaCenter",
  displayName: "短剧流水线",
  description: "把指定剧本、剧本文件夹或创作主题接入默认长篇短剧制作技能，持续完成分集剧本、资产、分镜、视频与发行交付。",
  author: "SoloDrama",
  github: "",
  prompt: `短剧流水线用于把用户指定的剧本正文、剧本文件、剧本文件夹或创作主题接入默认长篇短剧制作技能，并持续完成分集剧本、资产、分镜、视频和发行交付。用户说“启动短剧流水线”“用这个剧本做一部短剧”或“把这个文件夹里的剧本做成剧集”时，直接调用 startShortDramaPipeline；旧工具名 startTikTokDramaBatch 仅用于兼容旧对话。
创作阶段默认使用 v1.1.1.8 长篇短剧制作技能（技能名 v118workflow）。必须先调用 getShortDramaCreationSkill 读取 SKILL.md，再按其要求读取 references；不要用插件内置题材摘要替代该技能。插件只负责批次状态、计划落盘、ComfyUI 媒体任务、断点恢复、工作台/画布同步和发行，不另建第二套创作流程。
如果用户提供 scriptText、scriptPath 或 sourceDirectory，不强制问题材；先让 Agent 读取指定来源并按 v118workflow 改编。没有剧本时才使用题材主题。计划按 v118workflow 阶段完成，再通过 saveTikTokDramaPlan/saveTikTokDramaEpisodes 分批落盘；创作完成后调用 runTikTokDramaProduction。同步使用 syncTikTokDramaWorkbench，工作台 Production 是正式索引，画布节点只做引用和定位。
视频默认遵循当前离线能力和 v118workflow 的 H3 规则：单段约 8-12 秒、图片参考合计不超过 9 张、优先 3×3 九宫格，镜头较多或用户要求时使用 25 宫格。发行默认使用已配置的 ComfyUI 工作流，版权资料和百度归档规则保持不变。
不得伪造生成结果、文件路径、签章或完成状态。遇到失败先读取任务和断点状态，不重复提交结果未知的任务；旧批次、旧媒体和旧 Take 必须继续可恢复。`,
  configRules: [
    { type: "input", field: "defaultOutputDirectory", title: "默认输出目录（工作区相对路径）", value: "shortDramaPipeline" },
    { type: "inputNumber", field: "defaultDramaCount", title: "默认总剧数", value: 60, props: { min: 1, max: 100, step: 1 } },
    { type: "inputNumber", field: "defaultEpisodesPerDrama", title: "默认每部集数", value: 60, props: { min: 1, max: 100, step: 1 } },
    { type: "inputNumber", field: "defaultEpisodeSeconds", title: "默认每集秒数", value: 60, props: { min: 60, max: 90, step: 1 } },
    { type: "inputNumber", field: "defaultShotsPerEpisode", title: "默认每集镜头数", value: 24, props: { min: 10, max: 60, step: 1 } },
    { type: "inputNumber", field: "defaultShotsPerVideoTask", title: "每个视频任务目标镜头数", value: 3, props: { min: 2, max: 5, step: 1 } },
    { type: "inputNumber", field: "defaultConcurrency", title: "默认并行任务数", value: 1, props: { min: 1, max: 32, step: 1 } },
    { type: "inputNumber", field: "defaultWidth", title: "默认宽度", value: 1080, props: { min: 240, max: 7680, step: 2 } },
    { type: "inputNumber", field: "defaultHeight", title: "默认高度", value: 1920, props: { min: 240, max: 7680, step: 2 } },
    { type: "inputNumber", field: "defaultFps", title: "默认帧率", value: 30, props: { min: 1, max: 120, step: 1 } },
    { type: "inputNumber", field: "defaultVideoDuration", title: "默认单段视频秒数（8-12）", value: 10, props: { min: 8, max: 12, step: 0.1 } },
  ],
}, import.meta.url);
