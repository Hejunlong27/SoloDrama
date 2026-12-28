# Studio 工作台简化与统一主题方案

## 1. 背景与目标

本轮调整解决三个问题：

1. 漫画工作室继续保留现有能力，不因短剧工作台调整发生功能回退。
2. 短剧工作室回到上一版 `productionPanel` 的可读结构：顶部项目栏、左侧创作阶段、右侧单工作区，不再默认进入点阵画布式工作台。
3. 统一 Studio 首页、短剧工作台、漫画工作台、任务中心与弹窗的视觉 token，消除“全白 / 全黑 / 黑白相间”的混用问题。

数据层保持不变：`ProductionDocument`、`.solodrama/project.json`、`.solodrama/production.json`、资源目录和现有 API 均不迁移。

## 2. 参考项目（GitHub 调研 2026-12-15）

仅借鉴结构、信息层级与交互模式，不复制第三方代码。

| 项目 | 调研时 Star | 许可 | 借鉴点 |
| --- | ---: | --- | --- |
| [HBAI-Ltd/Toonflow-app](https://github.com/HBAI-Ltd/Toonflow-app) | 约 24.5k | MIT | 短剧/漫剧项目入口、素材库分类、参考素材 + 提示词 + 结果预览的节点式表达 |
| [harry0703/MoneyPrinterTurbo](https://github.com/harry0703/MoneyPrinterTurbo) | 约 149k | MIT | 极简“配置 → 生成 → 预览”主线，减少非必要层级，突出单一主操作 |
| [invoke-ai/InvokeAI](https://github.com/invoke-ai/InvokeAI) | 约 29k | Apache-2.0 | 一个统一 workbench 框架内的统一面板、资产库与一致的界面 token |
| [OpenCut-app/OpenCut](https://github.com/OpenCut-app/OpenCut) | 约 100k | MIT | 成片阶段的素材区、预览区、时间线关系 |
| [chatfire-AI/huobao-drama](https://github.com/chatfire-AI/huobao-drama) | 约 18k | CC BY-NC-SA 4.0 | 仅参考短剧业务阶段：剧本、角色/场景/道具、分镜、视频、合成 |
| [Forget-C/Jellyfish](https://github.com/Forget-C/Jellyfish) | 约 7.7k | Apache-2.0 | 浅色点阵画布、紧凑工具栏与卡片式节点 |
| [Comfy-Org/ComfyUI](https://github.com/Comfy-Org/ComfyUI) | 约 151k | GPL-3.0 | 将节点画布保留为高级入口，而不是短剧制作的默认首页 |

客户提供的展示视频进一步明确了目标体验：浅色统一界面、项目卡片进入、左侧阶段导航、缩略图资产浏览、分镜提示词与视频预览并排展示。

## 3. 结构兼容策略

### 3.1 路由兼容

保留以下路由，不改变外部链接：

- `/studio`：Studio 首页
- `/studio/project/:projectId/:section?`：项目工作入口
  - `studioKind === "shortDrama"` → 简化的短剧工作台（复用 `productionPanel`）
  - `studioKind === "comic"` → 现有漫画工作台（原 `studioWorkbench` 逻辑保留）
- `/legacy/workspace`：旧工作区与完整画布，继续可用
- `/home`：继续重定向到 `/studio`

### 3.2 短剧工作台结构

短剧工作台复用上一版 `productionPanel` 的业务能力，避免重写 API 与数据逻辑，只重构外壳和导航：

| 左侧阶段 | 旧 Tab | 复用组件 |
| --- | --- | --- |
| 项目总览 | `overview` | `productionOverview` |
| 故事剧本 / 当前创作模式 | `script` | `scriptReader`、`localizationWorkspace`、`ecommerceWorkspace` |
| 角色 | `assets` + `character` | `assetOverview`、`assetDesigner` |
| 道具 | `assets` + `prop` | `assetOverview`、`assetDesigner` |
| 场景 | `assets` + `location` | `assetOverview`、`assetDesigner` |
| 分镜与预演 | `storyboard` | `shotStoryboard`、`creationProcess` |
| 剪辑与成片 | `timeline` | `productionTimeline` |
| 画布来源 / 成本台账 / 提审包 | `canvas` / `cost` / `review` | `canvasSources`、`costLedger`、`reviewPackagePanel` |

顶部保留低频管理能力，但收进菜单：同步项目文档、同步画布、通用模型、全局画风、刷新。高频生成操作移到左侧“项目配置”卡片底部。

### 3.3 漫画工作室兼容

- 漫画项目继续由 `comicStudioWorkbench` 渲染，保留章节、页面、画格、动态漫画、阅读与导出逻辑。
- 漫画编辑器只调整颜色 token，不改数据结构、交互流程和导出格式。
- 旧项目若缺少 `project.json`，读取 `production.json` 中的 `studioKind` 作为分发兜底。

### 3.4 画布与 Agent 兼容

- 短剧工作台顶部保留 Agent 入口，使用抽屉挂载现有 `agent` 组件。
- 画布按钮进入 `/studio/project/:projectId/canvas`，在同一 Studio 工作台壳层内按需挂载完整画布、节点与同步能力。
- `productionPanel` 在独立工作台模式下内嵌画布并复用同一套画布来源、发布和节点定位通道；`/legacy/workspace` 仅保留为旧入口兼容。

### 3.5 Tela H3 视频生成分辨率适配

- Tela 模型通过 `durationResolutionMap` 声明 `768P / 480P / 1088P`，默认 768P。
- 画布视频生成节点保留模型声明的分辨率顺序，默认选中 768P；下拉按 480P、768P、1088P 展示，切换模型时会自动回退到有效分辨率。
- 工作台的逐镜分镜、整集首帧和连续视频均提供分辨率选择，并把 `resolution` 随生成请求提交。
- 服务端整集任务持久化 `resolution`，在每个分段生成时透传到 `ProductionGenerationInput`，最终由 Tela 映射到 480p、768p、1088p 对应的 ONEDRAMA 输出尺寸。

## 4. 统一 Studio 主题

统一 token 定义在 `apps/web/src/assets/main.scss` 的 `body.studioTheme` 中，供 Studio 首页、短剧工作台、漫画工作台、任务中心与 append-to-body 弹窗共同使用。

核心 token：

- `--studio-bg`：页面底色
- `--studio-surface`：主面板
- `--studio-surface-soft` / `--studio-surface-muted`：次级区域
- `--studio-border` / `--studio-border-soft`：边框
- `--studio-text` / `--studio-text-soft` / `--studio-text-muted`：文字层级
- `--studio-primary` / `--studio-primary-soft`：品牌主色，跟随全局主色设置
- `--studio-success` / `--studio-warning` / `--studio-danger`：状态色

规则：

1. 新工作台不再硬编码白色或黑色色块，统一使用 `--studio-*` 与 `--el-*` 变量。
2. 主色不覆盖全局 `--el-color-primary`，只根据它生成浅色变体，保留用户设置的主题色。
3. 弹窗、下拉、抽屉沿用 `body.studioTheme`，避免“页面白色、弹窗黑色”。
4. 漫画编辑器保留漫画纸张与作品预览自身的纸色，但编辑外壳、表单、按钮、边框统一走 Studio token。

## 5. 验收点

- 漫画项目仍可打开章节/页面/画格、阅读与导出。
- 短剧项目打开后回到左侧阶段 + 单工作区结构，所有旧 Tab 能力可从新导航访问。
- `角色 / 道具 / 场景` 进入对应资产筛选，并能打开原有资产生成器。
- 保存、刷新、同步文档、全局画风、模型设置、AI 解析、提取资产、解析分镜、生成缺失资产/提示词均有入口。
- 画布与 Agent 仍可进入。
- Studio 各页面与弹窗不再出现黑白混用。
- 通过 Web 类型检查与构建检查。
## 6. 最终落地（2026-12-16）

### 6.1 短剧工作台结构

短剧项目默认从 `/studio/project/:projectId/script` 进入，工作台固定为三段结构：

1. 顶部项目栏：项目名、当前集、短剧/漫画模式、任务、Agent、AI 工具、画布、保存和更多菜单。
2. 左侧导航：1 故事剧本、2 角色、3 道具、4 场景、5 分镜、6 合成视频；下方为交付工具和“本集配置”。
3. 右侧主工作区：剧本编辑、资产卡、分镜/提示词/视频三栏预览、合成时间线，以及项目总览、画布来源、成本台账和提审包。

“本集配置”是可操作区：画面比例和每段时长写回项目配置并影响输出设置/分镜任务分段；分镜数量与生成方式可直接进入分镜；视频风格打开全局画风库。一键生成同时补齐缺失资产图、视频提示词和分镜图。

阶段切换会同步 `/studio/project/:projectId/:section`，角色/道具/场景分别使用 `characters` / `props` / `locations`，刷新后仍保留当前阶段。

### 6.2 画布节点恢复

- 高清放大：保留单一 `upscaleNode`，同时支持图片和视频输入，菜单显示“高清放大（图片 / 视频）”。
- 图片裁剪：新增 `cropNode`，支持原比例、9:16、16:9、1:1、3:4、4:3、保留范围和锚点，结果上传到节点样本目录并输出新图片。
- 宫格图分割：新增 `gridSplitNode`，支持 2×2、3×3、4×4、5×5 和自定义行列，切分结果生成独立图片节点，原图透传保留。
- 图像/视频节点原有的高清放大、宫格切分、裁剪片段入口继续保留；节点顶部工具条改为 `max-content` 紧凑胶囊，不再使用 20vw 空白白条，溢出时显示细滚动条。

### 6.3 REST 与画风库

- `solodramaRest` 是内置声明式 REST 占位 Provider，不是某个外部模型；增加“启用自定义 REST 模型”开关（默认关闭），未显式启用并填写服务地址时不会出现在模型选择器中。
- 首页、短剧工作台全局画风弹窗、漫画风格库共用 `apps/web/src/lib/stylePreviews.ts` 的 12 张预览图和配色，避免重复维护。
- 漫画资产默认页不再自动隐藏创作起点，卡片占位改为浅色主题；漫画剧本、画格、动态漫画保持独立工作台。

### 6.4 浅色主题与复核记录

`body.studioTheme` 统一提供 `--studio-*` 与 Element Plus 变量，覆盖首页、短剧工作台、漫画工作室、画布、任务中心、技能面板、资产弹窗、时间线和画风弹窗。视频预览本身保留深色播放器，空态改为浅色卡片。

本轮验收记录：

- 第一轮：完成 Tela 分辨率透传、工作台结构改造、节点注册、REST 过滤、共享画风预览；发现左侧配置裁切、资产页函数误显示、分镜首屏过高。
- 第二轮：修复上述问题，补充 1024px 响应式与浅色时间线/漫画资产页，并通过 Web/Server/节点类型检查与构建。
- 第三轮：由 AI 漫剧制作过程审核师复核有效性与完整性，发现本集配置只读、漫画资产页深色占位、REST 过滤条件不足、分镜/时间线首屏拥挤、画风弹窗溢出、路由不同步等问题。
- 第四轮：逐项修复并复核，包括可操作本集配置、REST 显式启用、漫画浅色占位、三栏自适应、时间线空态浅色、画风弹窗紧凑布局、阶段路由同步和漫画风格库预览图。