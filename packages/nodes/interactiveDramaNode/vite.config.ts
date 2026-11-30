import { createNodeConfig } from "@solodrama/nodes-scaffold";

export default createNodeConfig({
  name: "interactiveDramaNode",
  displayName: "互动影游",
  author: "SoloDrama",
  github: "",
  configRules: [
    { type: "inputNumber", field: "width", title: "导出宽度", value: 1080, props: { min: 240, max: 7680, step: 2 } },
    { type: "inputNumber", field: "height", title: "导出高度", value: 1920, props: { min: 240, max: 7680, step: 2 } },
    { type: "inputNumber", field: "fps", title: "导出帧率", value: 30, props: { min: 1, max: 120, step: 1 } },
    { type: "input", field: "outputDirectory", title: "导出目录", value: "互动影游" },
    { type: "input", field: "androidPackageName", title: "Android 包名", value: "com.solodrama.interactivegame" },
    { type: "input", field: "androidAppName", title: "Android 应用名（留空使用剧情标题）", value: "" },
  ],
}, import.meta.url);
