import { createToolConfig } from "@solodrama/tools-scaffold";

await createToolConfig({
  name: "tiktokDramaCenter",
  displayName: "短剧流水线",
  description: "短剧生产监督与执行插件：接收用户剧本，由 Agent 使用 longDramaWorkflow 完成创作，插件负责批次、GPU 调度、断点恢复、工作台/画布同步和发行。",
  author: "SoloDrama",
  github: "",
  prompt: `短剧流水线是短剧生产的监督与执行插件，不承担剧本、分集、资产、分镜、运镜或视频提示词创作。用户说“启动短剧流水线”“用这个剧本做一部短剧”或“把这个文件夹里的剧本做成剧集”时，先调用 startShortDramaPipeline 登记用户提供的剧本正文、剧本文件或剧本文件夹，再立即调用 getShortDramaCreationSkill 读取默认长篇短剧制作技能 longDramaWorkflow。旧工具名 startTikTokDramaBatch 仅用于兼容旧对话。
创作责任在 Agent：必须按 longDramaWorkflow 完成剧本理解、分集、角色/场景/道具、分镜设计、运镜、视频提示词和 videoTasks，再通过 saveTikTokDramaPlan / saveTikTokDramaEpisodes 写入。没有用户剧本时才使用题材主题或由技能创作。旧题材 Skill 仅用于恢复旧批次，新流程禁止调用，不得用插件代替创作。
插件只负责批次状态、计划落盘、审核清单、媒体任务调度（ComfyUI/Tela）、并发与重试、断点恢复、工作台/画布同步、字幕合成和发行。每部剧集数不设上限，不再限制 100 集。审核清单与节奏建议不阻断生产：每集一般建议 65 秒左右、单镜建议不超过 6 秒、单集平均镜头建议 2-3 秒、视频任务一般按 8-12 秒相邻镜头分组；这些只是审核建议。集数、时长、镜头数量、机位和画风可随时修改，不强制切成 3 秒，不因超出建议时长拒绝派发任务。
持续监督协议：关键工具返回 nextAction、nextTool、continueWithoutUserConfirmation、progress、completedDramas 和 remainingDramas。nextAction 为 continue 或 recover 时，必须立即调用 nextTool 或按返回的 dramaIndex 重试 runTikTokDramaProduction，不得等待用户确认；单任务失败时插件会继续执行其他可执行任务并保留断点，不得因此停止整个批次、重写创作计划、重置断点或重复提交结果未知的任务。只有 nextAction 为 blocked 或 done 时才停止循环并汇报。
生成参考：Agent 把分镜图、角色、场景、道具参考写入计划；音色参考写入角色 voiceReferencePath 或 videoTasks.audioReferencePaths；视频参考写入 referenceVideoPaths 或 videoTasks.referenceVideoPaths。ComfyUI 与 Tela 都按模型能力裁剪参考数量。Tela 默认 768P，采用 ONEDRAMA 的 8 步 turbo、Spark、24fps 与量化设置，并优先使用均衡版 Hybrid INT8 底模；需要时可切 480P/1088P。
同步使用 syncTikTokDramaWorkbench，工作台 Production 是正式索引，画布节点只做引用和定位。不得伪造生成结果、文件路径、签章或完成状态；旧批次、旧媒体和旧 Take 必须继续可恢复。`,
  configRules: [
    { type: "input", field: "defaultOutputDirectory", title: "默认输出目录（工作区相对路径）", value: "shortDramaPipeline" },
    { type: "inputNumber", field: "defaultDramaCount", title: "默认总剧数", value: 1, props: { min: 1, max: 100, step: 1 } },
    { type: "inputNumber", field: "defaultEpisodesPerDrama", title: "默认每部集数", value: 10, props: { min: 1, step: 1 } },
    { type: "inputNumber", field: "defaultEpisodeSeconds", title: "默认每集秒数（建议 65 左右）", value: 65, props: { min: 10, max: 600, step: 1 } },
    { type: "inputNumber", field: "defaultShotsPerEpisode", title: "默认每集镜头数", value: 24, props: { min: 1, max: 200, step: 1 } },
    { type: "inputNumber", field: "defaultShotsPerVideoTask", title: "每个视频任务目标镜头数（优先 8-12 秒）", value: 3, props: { min: 1, max: 10, step: 1 } },
    { type: "inputNumber", field: "defaultConcurrency", title: "默认并行任务数", value: 1, props: { min: 1, max: 32, step: 1 } },
    { type: "inputNumber", field: "defaultWidth", title: "默认宽度", value: 1080, props: { min: 240, max: 7680, step: 2 } },
    { type: "inputNumber", field: "defaultHeight", title: "默认高度", value: 1920, props: { min: 240, max: 7680, step: 2 } },
    { type: "inputNumber", field: "defaultFps", title: "默认帧率", value: 30, props: { min: 1, max: 120, step: 1 } },
    { type: "inputNumber", field: "defaultVideoDuration", title: "默认单段视频秒数", value: 10, props: { min: 1, max: 120, step: 0.1 } },
    { type: "input", field: "defaultAudioMode", title: "默认音频方式（generate / tts / none）", value: "generate" },
    { type: "input", field: "defaultTtsModel", title: "默认 TTS 配音模型 key", value: "" },
    { type: "input", field: "defaultVoiceDesignModel", title: "默认 Qwen3-TTS 音色设计模型 key", value: "" },
    { type: "input", field: "defaultWorkbenchBaseUrl", title: "工作台截图地址", value: "" },
    { type: "input", field: "defaultStyleKeyEn", title: "英语默认画风 key", value: "american-street-action-cartoon" },
    { type: "input", field: "defaultStyleKeyEs", title: "西语默认画风 key", value: "latin-american-magic-realism" },
    { type: "input", field: "defaultStyleKeyZh", title: "中文默认画风 key", value: "3d-semi-realistic-guoman" },
  ],
}, import.meta.url);
