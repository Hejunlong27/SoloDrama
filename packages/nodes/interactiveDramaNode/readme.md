# 互动影游

互动影游总控节点。剧情由画布中的多个“互动影游 · 场景”节点组成：用户直接连接视频输入、入口端口、自动续接端口和互动选项端口。本节点负责识别整张画布剧情图、校验、预览、生成调度以及 H5、B 站和 Android 工程导出。

## 使用

1. 在画布中添加“互动影游”节点。
2. 打开编辑器，建立场景并绑定现有视频生成节点的输出。
3. 用连接器设置自动续接，或用选择器配置互动分支。
4. 生成缺失视频后，在预览器中走查分支。
5. 导出游戏包。输出目录包含网页播放器、剧情清单、规范化场景视频和 B 站人工连线资料。

B 站剧情树需要按其官方编辑器手工连线；本插件不自动投稿或修改平台账号数据。

## 故事策划 Skill

本插件配套 `interactiveDrama` Skill，用于按题材、风格和目标平台策划剧情树。Skill 只生成和校验剧情母版，通过节点函数写入画布，不直接调用视频生成或修改画布 JSON。

Agent 需要先查询 `remote-interactiveDramaNode` 的 `getNodeTools`，再调用 `node:getStory`、`node:applyStoryPlan`、`node:startGeneration`、`node:getGenerationStatus`、`node:startExport` 和 `node:getExportStatus`，以真实工具返回为准。`applyStoryPlan` 只在空剧情画布上创建节点和连线，不覆盖用户已有连接。

## Android/TapTap

导出目录还会生成 `android/` WebView 工程。工程通过 Gradle 任务把 `index.html`、`game.json` 和 `segments/` 复制到 APK 本地 assets，适合继续构建 TapTap 移动端需要的 APK。插件只生成工程和构建说明，正式签名、上架资质、备案与审核仍需按平台流程完成。
