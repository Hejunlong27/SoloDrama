import { createToolConfig } from "@solodrama/tools-scaffold";

await createToolConfig({
  name: "shortDramaReviewPackage",
  displayName: "短剧提审包",
  description: "从 Production 制作数据生成平台提审资料：闭源图生图含字剧壳、权利声明、工作台 AI 创作记录截图，以及角色、场景、道具和剧本原始资料。",
  author: "SoloDrama",
  github: "",
  prompt: `短剧提审包用于把当前项目的真实 Production 数据整理成可提交给短剧平台的审核资料。
封面必须按以下顺序完成，不能跳过：1）确认语种（英语、西语或中文）；2）确认题材和人物/背景构图；3）确认标题位置和文字安全区；4）确认字体设计与画面风格；5）调用 planShortDramaCover 输出完整方案；6）调用 generateShortDramaCover，用闭源图片模型的图生图能力生成一张已经把标题、字体效果和文字排版烘焙进画面的成品封面。
封面文字只能由生图模型直接生成，禁止用 FFmpeg、Canvas、SVG、drawtext 或任何插件代码二次叠字。插件只允许在模型生成后做尺寸归一化，不得修改、补写或重新排版文字。若模型没有生成正确文字，必须重试或报错，不能拿无字底图冒充成品。
学习参考：爆款短剧封面通常人物占据上半区、背景有明确题材符号、强情绪和高对比光效；标题集中在下方约 25%-35% 安全区，中文偏厚重书法/立体金属字，英语偏高对比衬线/电影感大字，西语偏拉美剧集式优雅衬线。根据婚恋、亲情、豪门复仇、玄幻、都市、悬疑、轻喜、古装等题材选择不同构图和字体设计，不能所有剧共用一套模板。
默认闭源模型为 solodramaRunningHubClosed::gptImage26Flare。提交闭源模型前必须向用户说明可能产生未知费用，取得明确同意后才可设置 allowUnknownCostSubmit=true。参考图只用于人物身份、服装和场景连续性，不复制其他作品构图、标题或水印。
封面完成后把真实成图路径传给 prepareShortDramaReviewPackage。prepareShortDramaReviewPackage 不生成封面文字，只校验并归一化到平台 3:4 尺寸，然后自动打开本机工作台取证视图，逐张检查文本非空、图片加载成功和像素非空白后才保存 AI 创作记录截图。
调用 inspectShortDramaReviewPackage 检查剧本、角色、分镜、生成结果和原始素材是否足够。资料不足时明确列出缺失项，不截空白页面，不伪造内容。权利声明只生成未签章模板或复制用户提供的签章文件，不核验签章真实性。输出目录默认必须为空；重跑时不要删除既有提审包，先让用户确认新目录或明确允许覆盖。
输出后检查 review-package.json、模型生成封面、权利声明、AI 创作记录截图、原始资料和文件清单均真实存在。`,
  configRules: [
    { type: "input", field: "defaultOutputDirectory", title: "默认输出目录（工作区相对路径）", value: "09-发行/短剧提审包" },
    { type: "select", field: "defaultPlatform", title: "默认平台", value: "tiktokDramaCenter", options: [
      { label: "TikTok Drama Center", value: "tiktokDramaCenter" },
      { label: "ReelShort", value: "reelShort" },
      { label: "DramaBox", value: "dramaBox" },
      { label: "ShortMax", value: "shortMax" },
      { label: "通用 3:4", value: "generic3x4" }
    ] },
    { type: "select", field: "defaultCoverStyle", title: "默认封面题材", value: "romance", options: [
      { label: "情感婚恋", value: "romance" },
      { label: "亲情萌宝", value: "family" },
      { label: "豪门复仇", value: "revenge" },
      { label: "玄幻仙侠", value: "fantasy" },
      { label: "都市职场", value: "urban" },
      { label: "悬疑秘密", value: "suspense" },
      { label: "轻喜反差", value: "comedy" },
      { label: "古装权谋", value: "costume" }
    ] },
    { type: "input", field: "defaultCoverModelKey", title: "默认闭源图片模型", value: "solodramaRunningHubClosed::gptImage26Flare" },
    { type: "switch", field: "allowUnknownCostSubmit", title: "默认允许未知费用提交（仍须用户确认）", value: false },
    { type: "inputNumber", field: "coverWidth", title: "封面目标宽度", value: 1080, props: { min: 720, max: 2160, step: 2 } },
    { type: "inputNumber", field: "coverHeight", title: "封面目标高度", value: 1440, props: { min: 960, max: 2880, step: 2 } },
    { type: "inputNumber", field: "screenshotLimit", title: "AI 创作记录截图上限", value: 12, props: { min: 4, max: 20, step: 1 } },
    { type: "input", field: "browserBaseUrl", title: "本机创作端地址", value: "http://127.0.0.1:10888", props: { placeholder: "例如 http://127.0.0.1:10888" } },
    { type: "input", field: "licenseeName", title: "权利声明甲方/发行方名称（可留空）", value: "" },
    { type: "input", field: "licensorName", title: "权利声明乙方/承制方名称（可留空）", value: "" },
    { type: "input", field: "contractName", title: "承制合同名称（可留空）", value: "" }
  ],
}, import.meta.url);
