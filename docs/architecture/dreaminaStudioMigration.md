# 即梦短剧工作室迁移方案

## 1. 目标

把即梦“短剧工作室”的信息架构和关键创作流程迁入 SoloDrama，并替换当前工作台的默认入口，同时保留现有 Production 文档、画布、媒体任务和项目文件格式。

本方案不复制即梦的私有 UI、未知接口、会员与积分体系，也不把桌面端内部动态 MCP 作为正式生产依赖。

## 2. 已确认事实

REA 对即梦桌面端 `1.2.550` 的静态和运行时分析确认：

- 桌面端内部把 `novel` 标记为 Short Drama Studio。
- 短剧工作室入口为 `/ai-tool/novel`。
- 内部子路由包括 `/novel/list`、`/novel/edit`、`/novel/detail/*` 和 `/novel/detail/canvas`。
- 当前首页模块包括剧本创作、短剧画布、3D 虚拟片场、角色创作工坊、剪辑工作台、剧集配音、音频编辑、音色库、剧本拆分镜、智能预演、片段重拍、重制转绘、超分和视频拉片。
- 桌面端 Agent 使用运行时注入的 `DREAMINA_DESKTOP_MCP_URL` 与 `DREAMINA_DESKTOP_MCP_TOKEN` 连接内部 `streamable-http` MCP。该入口随桌面端会话变化，不支持作为稳定外部接口。

## 3. 接入架构

正式接入使用：

```text
SoloDrama MCP / Agent
  → Dreamina 只读工具层
    → dreamina-canvas CLI
      → 即梦画布、模型目录和任务查询
```

CLI 可通过 `DREAMINA_CANVAS_COMMAND` 指定绝对路径；缺省使用 PATH 中的 `dreamina-canvas`。

第一阶段只开放只读能力：

- `dreaminaStatus`
- `dreaminaCanvasList`
- `dreaminaModelList`
- `dreaminaVoiceList`
- `dreaminaNodeList`
- `dreaminaResourceGet`
- `dreaminaOperationStatus`

这些工具不会提交生成、上传素材、修改节点或消耗积分。

生成写入必须在下一阶段单独实现，并满足：

- 调用前明确用户意图和费用上限。
- 保留 `projectId`、`nodeId`、`submitId`、`operationId`。
- 超时后只查询原操作，不重复提交。
- 不把 Token、签名 URL、内部存储标识写入 Production 文档。

## 4. 工作台替换

本版 UI 以即梦当前短剧工作室和漫画工作室为唯一视觉与信息架构基准，不再沿用旧 SoloDrama 首页、`productionPanel.vue` 或旧工作台的布局、视觉、导航和交互方式。

复刻边界：

- 复刻页面骨架、信息层级、操作路径、工具入口、Agent 协作区和画布布局。
- 使用 SoloDrama 自有品牌标识、图标资源和视觉资产，不复制即梦私有源码、受保护图片或其他受保护资源。
- 生成能力继续接 SoloDrama Provider；即梦只读能力不进入生成 Provider Registry。

工作台骨架：

- 极窄左侧图标栏：剧本、制作资产库、分镜、剪辑及交付工具。
- 顶部项目栏：项目名、当前工作区、画幅、风格、任务和 Agent 开关。
- 中央创作区：点阵画布、角色与场景起点卡、快捷创建、技能工具分页。
- 右侧 Agent 栏：项目会话、技能、模型偏好、素材引用与输入区。
- 分镜、剪辑和其他专业工作区后续按即梦对应页面逐一替换，不再嵌入旧工作台视觉。

旧 `productionPanel.vue` 仅作为业务逻辑与接口能力的兼容来源保留，不再作为默认界面，也不作为新页面的视觉参考。

## 4.1 深度 REA 产物

- 短剧工作室完整分析：[shortDramaStudio.md](../reverseEngineering/shortDramaStudio.md)
- 漫画工作室完整分析：[comicStudio.md](../reverseEngineering/comicStudio.md)
- 全量 REA 记录：[fullStudioRea.md](../reverseEngineering/fullStudioRea.md)
- 可复用目录：`packages/nodeShared/src/studioCatalog.ts`

目录中已固化：

- 短剧 74 个风格
- 漫画 50 个风格
- 短剧六类题材标签
- 漫画题材与受众
- 短剧技能、电商模板、出海语言和创作模式
- 漫画分类、受众和详情字段

## 4.2 当前已落地

- 新建项目可选择短剧工作室或漫画工作室。
- 短剧项目可选择剧本创作、上传剧本、本土化/出海、电商短剧模式。
- 本土化项目可设置转绘/翻译、原片语言和目标语言。
- 电商短剧项目可选择复刻视频、商品或角色入口。
- 漫画项目可设置风格、题材、受众和章节数。
- 漫画分镜页签已替换为章 → 页 → 画格编辑器。
- 画格支持景别、角度、画面描述、对白和视觉提示词编辑。
- 画格可显示已关联的 Production 图片素材。
- 工作台标题、阶段名称和操作文案会按工作室类型切换。
- 本土化/出海工作区可选择工作区视频、配置翻译/转绘和语言方向，并保存 `.solodrama/localization.json`。
- 电商短剧工作区可配置模板、商品、卖点、Hook、创意和风格偏好，并保存 `.solodrama/ecommerce.json`。
- 工作室配置和生产数据共用“保存修改”入口。
- Dreamina MCP 保持只读：账号、画布、模型、音色、节点、资源和操作状态查询。
- 不新增 Dreamina 生成 Provider，不调用即梦图片、视频、音频、翻译或转绘生成。
- SoloDrama 生成 API 继续使用原有本地/仙宫云 ComfyUI、真真 AI 等媒体 Provider。
- 漫画工作区增加页面布局、画格形状、旁白、拟声词和阅读预览。
- 本土化工作区只负责视频选择、语言/模式配置和 `.solodrama/localization.json` 保存。
- 电商短剧 Brief 可交给所选语言模型生成完整策划与分镜方案，并保存到 `.solodrama/ecommercePlan.md`。

## 4.2.1 漫画工作室闭环进度

2026-12-13 已实际接入并完成浏览器验证：

- 漫画项目继续使用 Production v2 作为唯一业务索引，新增 `ComicDocument / ComicChapter / ComicPage / ComicPanel / ComicBubble / ComicMotionItem / ComicAudioClip / ComicSubtitleClip`。
- 章节、页面、画格、对白、旁白和拟声词可编辑并保存恢复。
- 画格支持自由拖动和右下角缩放，几何数据保存为页面内归一化坐标。
- 画格图片生成进入现有 Production 生成任务与媒体任务体系，新增目标类型 `comicPanelImage`；生成成功后自动登记 Production 资产并回填画格。
- 画格生成自动读取已关联角色、场景、道具和当前画格图片作为一致性参考，不新增第二套 Provider 或任务系统。
- 画格属性支持选择项目图片资产、图片模型、画幅、分辨率、负面提示词和生成任务取消。
- 阅读预览支持滚动、逐页和动态漫画三种模式。
- 动态漫画时间轴支持页面/画格片段、停留时长、起始时间、推近、拉远、平移、切、淡入淡出和滑动。
- 动态漫画支持多轨音频编排，可从项目音频资产加入对白、音乐和音效，并设置轨道、起始时间、时长、偏移、音量、静音和淡入淡出。
- 画格对白、旁白和拟声词支持选择音频模型、音色、语速和语言，通过 `comicVoice` 进入统一 Production/媒体任务；生成成功后自动创建动态漫画音频片段。
- 音频属性支持真实波形分析、点击波形设置播放偏移，以及手动重新分析。
- 动态漫画支持独立字幕轨，字幕可设置对白、旁白、拟声词类型、起始时间和持续时长，并在预览与导出阅读版中按时间轴叠加。
- 复用 Production 自动快照实现项目级版本历史，可查看保存记录并恢复历史版本；恢复前会把当前状态保存为新的可回滚快照。
- 导出阅读版会生成独立 `index.html` 和 `comic.json`，复制引用图片和音频，并支持滚动、翻页、动态播放、音频播放和时间轴字幕。
- 工作台动态漫画计数和交付统计已切换为漫画领域数据，不再读取短剧镜头或成片时间线。

当前仍未完成，不能标记为等价验收：

- 漫画章节、页面和画格的实体级版本对比、命名快照与逐字段回滚；当前已完成项目级自动快照恢复。
- 动态漫画多轨音频、字幕轨、波形分析和配音任务提交已完成；真实音频 Provider 端到端产物验收仍待执行。
- 外部平台发布流程；当前只有本地阅读版导出。
- 漫画画格生成的真实 Provider 端到端产物验收；本轮只验证模型目录、估价接口、任务路由、保存恢复和导出，未主动提交可能产生费用的生成任务。
## 4.2.2 本版 UI 基线修正

2026-12-13 用户明确本版界面 UI 完全以即梦为准，旧 SoloDrama 工作台不再作为视觉或交互参考。

已实际完成：

- Studio 首页切换为即梦式深色左侧导航、中央创作卡和最近项目网格。
- Studio 工作台切换为即梦式极窄图标栏、顶部项目栏、中央点阵画布、技能工具分页和右侧 Agent 栏。
- 默认工作台不再渲染 `productionPanel.vue`。
- 工作台读取真实 Production 数据，脚本、分镜、时间线、任务和交付页展示真实项目状态。
- 剧本页支持正文编辑、取消和保存，保存继续走 Production v2。
- 创作入口通过现有项目 Agent 执行，不以静态卡片冒充已实现生成。

尚未完成：

- 分镜故事板的完整编辑交互。
- 多轨剪辑器的完整时间线交互。
- 角色设定卡、服化道、场景设定板和画格编辑器的完整即梦等价交互。
- 这些页面继续按后续阶段逐页复刻，不复用旧工作台视觉。

## 4.2.3 统一任务中心

已新增 Studio 任务中心，不建立第二套任务引擎：

- 聚合现有 `/api/ai/media/tasks/list` 媒体任务。
- 聚合 Production `generationJobs`。
- 统一投影为等待、进行中、完成、失败、取消和待核对状态。
- 支持刷新、状态筛选、取消媒体或 Production 任务。
- 失败、取消或中断的媒体任务可调用 `/api/ai/media/tasks/retry` 创建新的任务 ID，原任务记录保留。
- Production 任务当前支持查看与取消；重试仍需由对应资产、镜头或 Timeline 页面重新发起。

## 4.2.4 声明式 REST 媒体 Provider

已新增 `packages/providers/src/media/solodramaRest.ts`，继续复用现有 Provider Registry 和插件安装机制。

- 支持图片、视频和音频模型。
- 支持模型级 `rest` 配置：endpoint、method、headers、auth、query、request 模板和 response 映射。
- 支持同步响应、异步任务 ID、状态轮询、成功/失败状态和结果 URL/base64。
- 支持通过 `saveTaskData` 与 `resumeTask` 恢复异步任务。
- 支持模板变量：prompt、model、images、videos、audios、firstFrame、lastFrame、ratio、size、duration、resolution、voice、speed、format 等。
- 用户在模型编辑器的“更多配置（JSON）”中维护 `rest`，不需要建立第二套 Provider 注册表。

## 4.2.5 Production v2

Production JSON 仍是唯一业务索引，但大文本和历史快照已从主索引外置：

- `.solodrama/production.json`：业务索引、资产、章节/剧集、镜头、任务、绑定和结构字段。
- `.solodrama/content/production.json`：长故事创意、剧集剧本、镜头提示词和供应商原始响应。
- `.solodrama/history/production/rev-*.json`：历史版本完整快照。
- `production.json` 通过 `externalizedContent` 引用外置内容；读取时自动水合为完整 `ProductionDocument`。
- v1 项目可直接读取；下一次保存自动迁移为 v2。
- 对前端和生产业务继续保持原有 `ProductionDocument` 形态，避免页面层重复适配。

## 5. 模块对应

| 即梦模块 | SoloDrama 复用 |
| --- | --- |
| 我的短剧 | 项目列表、工作区文件 |
| 短剧 Agent | 现有 Agent、Skills、MCP |
| 剧本创作 | `scriptReader.vue`、Production AI |
| 角色创作工坊 | `assetOverview.vue`、`assetDesigner.vue` |
| 剧集画布 | Vue Flow 画布、`canvasBindings` |
| 剧本拆分镜 | `shotStoryboard.vue` |
| 智能预演 | 分镜、首帧、Take 和媒体任务 |
| 3D 虚拟片场 | `director3dNode` |
| 剧集配音 | `voiceDesignDialog.vue`、音频 Provider |
| 剪辑工作台 | `productionTimeline.vue`、FFmpeg、剪映导出 |
| 片段重拍、重制转绘、超分、视频拉片 | 后续接入现有媒体 Provider 或本地媒体工具，不使用即梦生成 API |

## 6. 数据与兼容边界

- `production.json` 仍是唯一短剧业务索引。
- `solodramaCanvas` 画布格式不变。
- 不新增第二套媒体任务状态机。
- 旧 `workbenchPanel.vue` 保留作兼容参考，不删除。
- 新文件、目录、组件和标识继续使用小驼峰命名。
- 未经用户明确确认，不删除线上 OSS、数据库记录或用户工作区文件。

## 4.3 阶段 0 认证态复核

2026-12-13 通过本机 Dreamina 桌面端 `1.2.550` 的只读 CDP 补齐了以下事实：

- 真实短剧项目工作区为“剧本 / 制作资产库 / 分镜 / 剪辑”四个主面板，另有项目记忆、灵感库、生成历史和帮助中心。
- 制作资产库是带节点快捷创建和五页工具流的画布，不应只实现为资产卡片列表。
- 使用技能面板分为短剧剧本、画布创作、分镜编辑、3D导演、智能剪辑五类；冻结文档中的 20 条目录不是当前完整集合。
- 分镜页有独立的空状态、字符消耗提示、分镜故事板入口和镜头优化/分镜打分/剧本拆分镜/参考短剧拉片 Agent 起步入口。
- 剪辑页是独立的多轨剪辑器，包含资产库、字幕、音乐库、预览、分割/删除、整片配音、添加字幕和 AI 剪辑入口。
- 项目记忆为同项目所有会话共享、用户手动维护的 Markdown，界面上限 `16384` 字节。
- “模型与偏好”按视频、图片、剧本、3D、推理、剪辑分别选择，不能把模型配置压成一个全局模型。
- 漫画首页当前确认 7 类风格、15 个题材快捷项、6 种画面比例和默认 10 章。
- 漫画公开模板详情确认章节、逐页阅读、动画/漫画、七段式故事大纲和引用剧本改编，但没有已有漫画项目可只读打开，因此章/页/画格编辑器和生成/导出版本仍需后续证据补齐。

阶段 0 的架构约束：

1. 新工作台必须采用多面板工作室结构，不能继续把全部能力塞进单个 `productionPanel.vue`。
2. Skill 目录必须动态、可分类、可版本化，不能写死为 20 条。
3. 任务中心必须覆盖媒体任务、Agent/Skill、渲染和导出，但底层继续复用现有任务引擎。
4. 漫画数据必须有显式的 chapter/page/panel 模型，不能继续用 episode/scene/shot 伪装。
5. Dreamina 只读能力不进入生成 Provider Registry。
