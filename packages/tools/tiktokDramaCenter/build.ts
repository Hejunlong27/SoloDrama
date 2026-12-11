import { createToolConfig } from "@solodrama/tools-scaffold";

await createToolConfig({
  name: "tiktokDramaCenter",
  displayName: "TikTok Drama Center",
  description: "英语、西语或中文单语言短剧持续生产流水线：选题材与画风、确认多条 ComfyUI 工作流、逐部生成剧集与剧壳封面，并按发行目录交付。",
  author: "SoloDrama",
  github: "",
  prompt: `TikTok Drama Center 用于用户明确要求批量制作英语或西语短剧、使用仙宫云或其他 ComfyUI 工作流、持续生产到完成的场景。
启动时调用 startTikTokDramaBatch，由插件询问题材、单条语言线、总数和输出目录。只做英语、西语或中文中的一种，不做双语版本。未单独指定工作流时，文生图默认使用 Moss 文生图，图像编辑默认使用 Qwen Image 2.1 Turbo，视频默认使用 MiniMax H3 短剧视频（均衡版）；用户明确覆盖时才切换。多实例默认交给云端 ComfyUI Hub 调度，也可用 setTikTokDramaInstances 固定实例列表并轮转派发。
启动后持续执行，不按单部等待验收：读取当前状态，调用 getTikTokDramaThemeSkill 取得完整题材 Skill。参考图生成链不使用图像编辑模型：每个角色只生成一张标准四视图，不生成定妆照或基础图；角色四视图、场景和道具都按“Moss 文生图 → SeedVR2 2K 高清放大”生成。先调用 saveTikTokDramaPlan 保存元数据、角色、场景、道具和第 1-10 集，再调用 saveTikTokDramaEpisodes 按每批最多 10 集补齐剩余剧集；全部 60 集完整后再调用 runTikTokDramaProduction。完成后立即进入下一部，直到所有剧集 delivered。
制作计划必须包含真实角色、场景、道具、分集、镜头、对白、字幕、提示词和封面文案；不能只写摘要。角色、场景和道具描述只写内容、外貌、材质和叙事信息，不写构图、视图数量、背景或排版。全集计划必须分批保存，禁止在一个模型输出中重复生成 60 集完整 JSON。镜头总时长必须回到每集目标秒数，单镜头不超过 6 秒、平均 2-3 秒。视频生成任务默认 8-12 秒，可自动拼接前后连续镜头；每个任务图片参考合计不超过 9 张，H3 默认使用真真图片 G v2.6 低价版、1K 生成的 3×3 九宫格分镜切分图；镜头较多或需要 4K 逐镜首帧时，用户可切换为 5×5 25 宫格。视频工作流自带声音作为默认音频，不另做 TTS。每集先拼接无字幕片段，再通过 NVIDIA RTX VSR 流式放大到 1080p，最后烧录字幕；不得用普通缩放冒充 RTX VSR。
版权资料按每部生成：01 权利声明、4 张真实 AI 生成过程材料、4 张未加工角色/场景资产。启动时询问用户是否提供已签章权利声明；提供则登记路径并在交付包复制，未提供则交付未签章版本并在发布清单明确标记。
不得伪造生成结果、UI 截图、文件路径、签章或完成状态。只有实际文件存在才可报告交付。遇到失败先读取状态并继续该部断点，不重新提交结果未知的任务。`,
  configRules: [
    { type: "input", field: "defaultOutputDirectory", title: "默认输出目录（工作区相对路径）", value: "tiktokDramaCenter" },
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
