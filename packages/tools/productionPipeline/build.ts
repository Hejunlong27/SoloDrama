import { createToolConfig } from "@solodrama/tools-scaffold";

await createToolConfig({
  name: "productionPipeline",
  displayName: "Production 制作工具",
  description: "管理短剧 Production 数据、创作资产和媒体生成任务，并将镜头合成为成片；不是技能、模型或短剧流水线插件。",
  author: "SoloDrama",
  github: "",
  prompt: `productionPipeline 是短剧工作台 Production 数据的工具层，不是模型、供应商、技能或短剧流水线插件。所有短剧生产优先使用本工具的 Production 能力，不要另建平行资产清单。getProduction 读取真实 revision、实体 ID、镜头和待同步任务；applyScriptUnderstanding 增量写入剧本理解、角色、场景、道具、分集、场次和镜头；buildAssetPromptPreset 提供统一的角色四视图提示词；createProductionStoryboardSheet 创建 9 宫格（3×3、1920×1080）或 25 宫格（5×5、3840×2160）分镜组；startProductionGeneration 为参考图、分镜图、站位图、镜头图片/视频和声音启动持久任务；syncProductionGeneration 将结果登记 Asset 并回填实体/Take；sliceProductionStoryboardSheet 按实际行列切割并绑定镜头首帧。角色、场景、道具参考图完成后必须同步，不能只把文件留在 ComfyUI 输出目录。通过画布新增或替换角色素材、九宫格/25 宫格分镜、视频节点后，必须调用 syncProductionProjectFiles 回读工作台；用户要求工作台与画布一致时，不得只更新其中一侧。
generateCreativeImage/generateCreativeVideo 是对话内直接生成工具，返回工作区正式相对路径，不自动回填 Production；正式参考图、分镜和镜头任务使用 startProductionGeneration。禁止用 web_fetch、浏览器截图、read 读取 ComfyUI output 目录或本机 /view 地址取回生成结果。若用户要求操作具体画布节点，先用 getNodeTools/nodeTools 复用画布能力；高层制作需求优先使用本工具。用户要求出片、合成，或流水线进入成片阶段时即可使用。先 inspect 或读取粗剪清单确认真实视频路径，再 render；素材时长、镜头数量和风格以用户与项目设置为准，不增加额外门禁。
画幅、分辨率、帧率、BGM 和画风规格优先继承项目 .solodrama/project.json；调用参数可以覆盖。audioMode 支持 clip（镜头原声）、narration（旁白替换）、mix（原声+旁白）和 none。
render 会统一分辨率、帧率和像素格式后串联合成，不会修改源文件。可加入封面、BGM 和 SRT/ASS 字幕烧录；没有可用音频时不得声称已自动配音。
输出使用新文件名，除非用户明确要求覆盖。生成后检查文件真实存在。模型与模型能力以 listCreativeModels 或节点工具返回为准；模型选择优先级为：本轮明确指定 → 项目默认生成模型 → Agent 默认媒体模型 → 可用列表首个匹配。`,
  configRules: [
    { type: "inputNumber", field: "width", title: "默认宽度", value: 1080, props: { min: 240, max: 7680, step: 2 } },
    { type: "inputNumber", field: "height", title: "默认高度", value: 1920, props: { min: 240, max: 7680, step: 2 } },
    { type: "inputNumber", field: "fps", title: "默认帧率", value: 30, props: { min: 1, max: 120, step: 1 } },
    { type: "input", field: "outputDirectory", title: "默认成片目录", value: "09-发行/剧集" },
    { type: "input", field: "bgmPath", title: "默认 BGM 路径（可留空）", value: "" },
    { type: "inputNumber", field: "bgmVolume", title: "BGM 音量（0-2）", value: 0.18, props: { min: 0, max: 2, step: 0.01 } },
  ],
}, import.meta.url);
