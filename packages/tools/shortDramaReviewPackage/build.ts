import { createToolConfig } from "@solodrama/tools-scaffold";

await createToolConfig({
  name: "shortDramaReviewPackage",
  displayName: "短剧提审包",
  description: "从 Production 制作数据生成平台提审资料：3:4 剧壳封面、权利声明、可校验的工作台 AI 创作记录截图，以及角色、场景、道具和剧本原始资料。",
  author: "SoloDrama",
  github: "",
  prompt: `短剧提审包用于把当前项目的真实 Production 数据整理成可提交给短剧平台的审核资料，不负责生成新的剧情或素材。
准备提审包前先调用 getReviewPackagePlatformSpecs，确认目标平台、封面尺寸和材料数量。默认 TikTok Drama Center 使用 3:4 封面；公开渠道未检索到稳定的官方像素规范时，工具采用 1080×1440，并要求用户以后台最新字段为准。TikTok 提审界面截图中明确要求：AI 生成过程截图至少 4 张、最多 20 张，需展示提示词、操作过程和生成结果；原始文件或素材文件信息至少 4 张、最多 20 张。
调用 inspectShortDramaReviewPackage 检查剧本、角色、分镜、生成结果和原始素材是否足够。资料不足时明确列出缺失项，不截空白页面，不伪造内容，不把占位符当作完成材料。
调用 prepareShortDramaReviewPackage 时默认自动打开本机工作台取证视图，逐张检查文本非空、图片加载成功和像素非空白后才保存截图。截图必须对应真实 Production 实体、提示词和生成结果。若宿主没有浏览器能力，工具会失败并保留取证计划，不得改用空界面截图冒充完成。
权利声明只生成未签章模板或复制用户提供的签章文件，不核验签章真实性。输出目录默认必须为空；重跑时不要删除既有提审包，先让用户确认新目录或明确允许覆盖。
输出后检查 review-package.json、封面、权利声明、AI 创作记录截图、原始资料和文件清单均真实存在。`,
  configRules: [
    { type: "input", field: "defaultOutputDirectory", title: "默认输出目录（工作区相对路径）", value: "09-发行/短剧提审包" },
    { type: "select", field: "defaultPlatform", title: "默认平台", value: "tiktokDramaCenter", options: [
      { label: "TikTok Drama Center", value: "tiktokDramaCenter" },
      { label: "ReelShort", value: "reelShort" },
      { label: "DramaBox", value: "dramaBox" },
      { label: "ShortMax", value: "shortMax" },
      { label: "通用 3:4", value: "generic3x4" }
    ] },
    { type: "inputNumber", field: "coverWidth", title: "封面宽度", value: 1080, props: { min: 720, max: 2160, step: 2 } },
    { type: "inputNumber", field: "coverHeight", title: "封面高度", value: 1440, props: { min: 960, max: 2880, step: 2 } },
    { type: "inputNumber", field: "screenshotLimit", title: "AI 创作记录截图上限", value: 12, props: { min: 4, max: 20, step: 1 } },
    { type: "input", field: "browserBaseUrl", title: "本机创作端地址", value: "http://127.0.0.1:10888", props: { placeholder: "例如 http://127.0.0.1:10888" } },
    { type: "input", field: "fontPath", title: "封面字体文件（可留空）", value: "C:/Windows/Fonts/msyhbd.ttc" },
    { type: "input", field: "licenseeName", title: "权利声明甲方/发行方名称（可留空）", value: "" },
    { type: "input", field: "licensorName", title: "权利声明乙方/承制方名称（可留空）", value: "" },
    { type: "input", field: "contractName", title: "承制合同名称（可留空）", value: "" }
  ],
}, import.meta.url);
