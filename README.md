<div align="center">
  <img src="./packages/assets/logo.svg" width="116" height="116" alt="SoloDrama" />
  <h1>SoloDrama</h1>
  <p><strong>本地优先的 AI 短剧创作与制作工作台</strong></p>
  <p>剧本 · 资产 · 分镜 · Tela 工作流视频 · 首帧 · 长视频接缝 · Take · 声音 · 时间轴 · 成片</p>
  <p><a href="./README.en.md">English</a> | <strong>简体中文</strong></p>
</div>

SoloDrama 是一套面向竖屏短剧、漫剧和连续内容生产的桌面 AI 制作平台。它把剧本理解、角色与场景资产、分镜设计、图片和视频生成、Take 版本管理、配音、时间轴拼接与成片导出放进同一个本地项目空间。

你可以从一个创意开始做单集短片，也可以按剧集维护稳定资产和制作记录。项目文件、参考素材、生成结果、模型参数、任务状态和人工确认都会保留下来，不依赖某一次模型调用。当前版本同时提供生产治理、批量执行、项目预算、单用户远程控制和外部 Agent MCP 控制能力。

> 当前版本 2.3.0：完成 Production Control、CanvasBridge、Batch Execution、Project Budget 与正式交付治理，恢复漫画工作室、互动影游、宣发素材和视频配音能力，并统一长篇短剧视频提示词规范。完整更新说明见 [SoloDrama 2.3.0 更新文章](./docs/updates/solodramaV230Update.md)。
> 持续保留 Tela 工作流视频、长视频接缝、本机单用户创作、设备互联远程控制和 WorkBuddy、Codex 等外部 Agent 的 MCP 控制能力。

## 这一版重点

- **Tela 工作流视频**：新增 `MiniMax H3 均衡加速（Tela）`，默认 768P，可切换 480P / 768P / 1088P；复用 ONEDRAMA 云端镜像验证过的 8 步加速配置和均衡版 Hybrid INT8 底模，避免镜像重复存放多套 H3 底模。
- **完整短剧工作台**：按“故事剧本 → 角色 → 道具 → 场景 → 分镜 → 合成视频”组织制作阶段，左下“本集配置”可直接调整画幅、分段时长、分镜数量、生成方式和全局画风。
- **画布工具恢复**：高清放大同时支持图片和视频，补齐图片裁剪、宫格图分割；节点工具条改为紧凑胶囊，不再出现横贯节点的空白白条。
- **画风预览统一**：首页、短剧全局画风、漫画风格库与画布画风库共用 12 张预览图和配色。
- **统一浅色主题**：短剧、漫画、首页、任务中心、技能面板、时间线和资产弹窗统一使用 Studio 浅色 token，保留漫画纸张与视频播放器自身区域。
- **持续短剧流水线**：插件只负责监督生成与断点恢复，创作由 Agent 调用 `longDramaWorkflow` 完成；审核清单和节奏建议保留为控制提示，不作为阻断生产的门禁。
- **统一视频提示词结构**：长篇短剧制作技能 `longDramaWorkflow` 以片段为单位输出一份视频提示词，片段内逐镜统一填写时段、景别、焦距、视角、机位、主体锁、运镜、光影、朝向、表演、台词、动作/音效、画外锚点、末帧衔接和场景尾帧状态，不再按视频模型拆分提示词格式。
- **REST 占位模型默认隐藏**：`solodramaRest` 仅在显式启用并填写服务地址后出现在模型选择器中。
- **正式生产治理**：ApprovalEvent、结构化 QcRun、Review Package 核验历史和 DeliveryRecord 绑定 Production revision、内容 Hash 与输出 Hash；生成完成不等于正式交付。
- **批量执行与项目预算**：BatchJob / BatchItem / Attempt 持久化队列支持并发、取消、失败重试和恢复；Project Budget 与 Wallet 分离，提供原子预占、结算、释放和核对。
- **本地与远程控制**：单用户项目由本机 owner 运行；通过设备互联配对的远程控制请求映射为同一 owner，并记录 `remoteControl` 来源。
- **外部 Agent 控制 Skill**：设置 → MCP 可复制 HTTP/stdio 配置，并查看、复制或导出供 WorkBuddy、Codex 等 Agent 使用的外部控制 Skill。

## 产品入口

| 入口 | 用途 |
| --- | --- |
| 画布 | 自由组合文本、图片、视频、音频、生成节点和 3D 导演台 |
| 工作台 | 完整短剧生产控制台：剧本、角色、道具、场景、分镜、视频提示词、合成视频与成本台账 |
| 提审与交付 | Review Package、材料核验、QC findings、Approval 历史、正式交付成片和 Delivery 状态 |
| 文档 | 编辑项目文本、剧本、说明和创作记录 |
| 设置 | 配置模型、Provider、ComfyUI、插件、技能、画风和界面 |

## 从故事到成片

```text
故事创意 / 小说 / 剧本
  → 剧本编制与结构化解析
  → 角色、场景、道具、音色与全局画风
  → 导演规划与分镜
  → 25 宫格分镜图 / 单镜头首帧
  → 图片、视频与参考素材生成
  → Take 选择与连续性检查
  → 配音、旁白、字幕与音乐
  → 时间轴拼接
  → 放大、字幕烧录与成片导出
  → 剪映草稿或发行素材
```

所有正式实体使用稳定 ID。AI 生成新增版本或 Take，不自动覆盖已经确认的剧本、资产和镜头。

## 核心模块

### 短剧工作台

- 短剧项目进入后固定在左侧显示“1 故事剧本、2 角色、3 道具、4 场景、5 分镜、6 合成视频”完整流程，右侧只显示当前阶段的主工作区。
- 顶部保留任务、Agent、AI 工具、画布、保存和更多操作；阶段切换会同步 URL，刷新后仍停留在当前阶段。
- 左下“本集配置”可操作画面比例、每段时长、分镜数量、分镜生成方式和全局画风，并提供“一键生成（资产 / 分镜）”。
- 漫画工作室保留独立入口和独立的章节、画格、动态漫画工作台，不与短剧流程混用。

### 剧本与结构化理解

- 输入一句话创意、大纲、小说或完整剧本。
- 支持 TXT、Markdown、DOCX、PDF、EPUB 等长文来源。
- 先识别章节和结构，再分段解析，避免一次提交整本小说。
- 生成简介、世界观、人物关系、时间线、分集、场次和镜头结构。
- 支持人工编辑、局部重生成、来源追溯和确认状态。

### 角色、场景与道具

- 角色档案覆盖面部、发型、体型、年龄、服装、配饰和辨识特征。
- 角色与资产以矩阵式图片列表呈现，打开后查看主图、提示词、变体和关联内容。
- 角色变体以主图为参考，通过图像编辑模型生成，保持外貌和服装连续性。
- 角色生成默认加入标准四视图构图，不再额外显示独立提示词下拉入口。
- 场景维护空间结构、时间、光线、色彩和氛围；道具维护结构、材质和多视图参考。
- 音色设计与真实 TTS 任务绑定到角色。

### 分镜与镜头

- 从场次拆解镜头，也可人工合并、拆分和调整顺序。
- 每个镜头可维护参考图、画面描述、视频提示词、首帧、尾帧和多个 Take。
- 故事板、站位图、首帧图和视频分段使用独立素材，不混用预览。
- 只有选定的正式 Take 进入后续时间轴，旧 Take 仍保留。
- 支持从上一段视频提取尾帧继续生成。

### 首帧生视频（试验模块）

- 按集生成 4K 分镜总图，默认使用 16:9 的 5×5 二十五宫格。
- 可自定义生成模型，包括真真 AI、RunningHub 和本地/云端 ComfyUI 工作流。
- 自动切割分镜图并把每个画格绑定到对应镜头首帧。
- 每个镜头可单独选择参考图、视频提示词、模型和参数。
- 适合逐镜头锁定首帧后再生成视频。

### 长视频接缝（试验模块）

- 与首帧生视频分开的独立界面，不混在同一套镜头配置里。
- 为每个连续分段绑定参考图和视频提示词。
- 支持标准 22 帧和短 5 帧等接缝上下文，用上一段尾部画面锁定下一段空间与运动。
- 选择接缝预设后可连续提交多个分段，用于生成 1 分钟甚至更长的剧集视频。
- 兼容预设的 MiniMax H3 工作流。

### 声音与后期

- 对白、旁白、音乐和音效进入统一音频轨。
- 支持字幕生成、人工改字和时长调整。
- 时间轴支持视频 Take、图片、音频和预渲染片段。
- 支持 MP4/MOV 输出、NVIDIA RTX VSR 放大、字幕烧录和剪映草稿。
- 流水线模式按“片段拼接 → 放大 → 字幕烧录”生成交付母版。

### 成本台账

- 工作台提供独立的“成本台账”页签。
- 按项目查看预算、预估成本、实际核验成本、任务数量和差额。
- 每个生成任务可以关联具体费用记录。
- 供应商未返回报价时显示未知，不按 0 或虚假金额入账。
- 成本记录只新增，不自动删除或静默回滚。

### 画布工具

- `高清放大（图片 / 视频）`：同一个节点接收图片或视频，分别输出放大后的图片或视频。
- `图片裁剪`：支持保持原比例、9:16、16:9、1:1、3:4、4:3，以及裁剪范围和锚点选择。
- `宫格图分割`：支持 2×2、3×3、4×4、5×5 和自定义行列，逐行生成图片节点并保留原图透传。
- 节点顶部工具条改为紧凑胶囊布局，按内容自适应宽度，溢出时显示细滚动条。

## 生产治理、批量任务与预算

### 正式审批与交付

- `ApprovalEvent` 采用追加式记录，绑定目标对象、Production revision、内容 Hash、服务端 actor 和 `operationId` 幂等键。
- `QcRun` 输出结构化 `blocking / warning / info` findings；正式导出复用同一 QC 规则，不再只返回布尔结果。
- `DeliveryRecord` 绑定源版本、登记后版本、Timeline / Selection Hash、QC、Review Package、费用引用和输出文件 SHA-256；输出文件、Production 或 Review Package 变化后自动派生 `stale`。
- 生成完成、Take Adoption、用户内容确认、正式审批和正式交付是不同语义。`renderProduction` 或 `renderRoughCut` 成功不等于正式交付。
- `PUT /api/production/save` 保护 `confirmed`、`confirmedSections`、`selectedTakeId` 和 `take.selected`，避免完整文档保存绕过确认与采用接口。

### CanvasBridge 与 Batch Execution

- CanvasBridge 统一处理来源扫描、Preview、Diff、Import、Publish、冲突处理和旧接口兼容；正式 Production 数据仍是唯一权威来源。
- Batch Execution 使用独立 `.solodrama/batch/` Store 持久化父任务、子任务、Attempt、租约和运行状态，支持排队、最大并发、取消、失败项重试、重启恢复和成本核对。
- 批量数据写入先完整验证、展示新增/更新/冲突/无效项，再一次原子提交；不会留下写入一半的 Production 数据。
- 媒体批量任务复用现有生成服务与 Wallet 执行，不允许前端循环调用单项 API 冒充批量系统。

### Project Budget

- Project Budget 与 Wallet 独立管理：Wallet 是实际支付余额，Project Budget 是项目级费用上限。
- 支持币种隔离、原子预占、结算、释放、冲正、`pendingReview` / `unknown` 状态和 append-only 账本；未知费用不会写成 0。
- Production、Batch、Episode、长视频、Canvas、Agent、AI Media 和文本模型收费入口统一经过服务端预算门禁。
- BatchBudgetPort 通过正式 Project Budget 服务汇总父子任务预估、预占、结算和实际费用。

### 本地运行与远程控制

- 当前按单用户项目运行，不实施项目级 RBAC；本机页面使用 `local-owner / localHost`。
- 通过设备互联网关验证已配对设备令牌的远程请求映射为同一个本机 owner，并记录 `actorSource: "remoteControl"`。
- 设备配对、撤销和共享目录配置仍只允许本机页面管理；远程控制只能访问已授权共享目录中的创作和治理接口。
- 详细设计见 [生产控制基线](./docs/architecture/productionControlBaseline.md)、[CanvasBridge 设计](./docs/architecture/canvasBridgeDesign.md)、[Batch Execution 设计](./docs/architecture/batchExecutionDesign.md)、[Project Budget 设计](./docs/architecture/projectBudgetDesign.md) 和 [Phase 4 治理设计](./docs/architecture/phase4GovernanceDesign.md)。

## 外部 Agent 与云端镜像控制

- 在 **设置 → MCP** 开启 MCP，复制 HTTP 或 stdio 配置并添加到 WorkBuddy、Codex 或其他支持 MCP 的客户端。
- 在 **设置 → MCP → 外部 Agent 控制 Skill** 中查看、复制或导出 `SKILL.md`，发送给同一个外部 Agent。Skill 会指导 Agent 使用 `getAppState`、工作区工具、`productionPipeline` 工具和按需的 `runAgent` 完成创作。
- 云端镜像通过 `https://<镜像地址>/mcp` 提供 Streamable HTTP MCP，访问凭证只放在 `Authorization: Bearer <token>` 请求头中。
- 镜像没有打开的 SoloDrama 页面时，外部 Agent 可使用 `target.directory` 指定 `data/workspaces` 下的项目目录；画布、节点和当前文档工具仍需要打开的页面。
- 正式交付仍必须经过 QC、Review Package、Approval 和 Delivery 控制；外部 Agent 不应把本地合成成功报告为“已正式交付”。
- Skill 源文件维护在 [packages/mcp/skills/solodrama/SKILL.md](./packages/mcp/skills/solodrama/SKILL.md)，MCP 连接说明见 [packages/mcp/README.md](./packages/mcp/README.md)。
## 短剧技能

SoloDrama 内置两套主要制作技能，减少重复技能对模型注意力的干扰：

| 技能 | 适用范围 |
| --- | --- |
| 单集短片制作技能 | 单集、短片、预告、局部片段和快速验证 |
| 长篇短剧制作技能 | 小说改编、多集连续剧、续作和分集生产 |

两套技能都要求先读取已有项目内容，再把阶段成果写回画布或 Production，不能只用聊天摘要代替真实成果。

长篇短剧制作技能（`longDramaWorkflow`）的视频提示词按已确认片段编写：一份提示词包含片段内全部镜头，逐个镜头使用统一字段结构；已有项目与正在生产的已确认单镜片段保持兼容，不追溯拆分。

## 持续短剧生产流水线

- 流水线入口先接收用户提供的剧本正文、剧本文件或目录，再调用 `longDramaWorkflow` 完成创作；插件不替代 Agent 创作，也不会在计划未落盘时直接开工。
- Agent 按长篇短剧制作技能完成剧本、分集、资产、分镜和视频提示词后，由流水线负责任务调度、Tela / ComfyUI 媒体执行、失败重试、断点恢复、工作台同步和交付。
- 审核清单与节奏建议只作为审核和修改提示，不构成否定项门禁：每集一般 65 秒左右、单镜建议不超过 6 秒、单集平均 2–3 秒、视频任务一般按 8–12 秒相邻镜头分组。
- 流水线持续返回下一步动作，单个任务失败后继续执行其他可执行任务，只有配置、权限或用户停止等阻塞条件才停止。

## ComfyUI 工作流中心

SoloDrama 的 ComfyUI 中心统一管理实例、工作流、节点能力、模型依赖和任务恢复。

- 支持本地、局域网和云端 ComfyUI。
- 支持 UI Workflow JSON 与 API Workflow。
- 一个工作流可选择“自动选择”或指定运行实例，图片和视频节点都能使用已配置工作流。
- 支持参考图、首帧、尾帧、视频和音频输入映射。
- 视频工作流在节点中提供时长、分辨率和采样步数编辑。
- 分辨率会按画幅换算为模型可用的宽高，并对齐到 64 像素倍数。
- 内置工作流包含 MiniMax H3 图片、Moss、Qwen Image、SeedVR2、RTX VSR 和 MiniMax H3 短剧视频等。
- `MiniMax H3 短剧视频 Pika 6步加速（种子锁定版）`使用 9 个参考图槽、可编辑分辨率与采样步数，并保留固定 Seed 和输出前缀。

实例健康检查会读取节点与模型能力。排队任务可以精确取消；运行中任务没有可靠定向取消能力时，只停止本地等待，不发送无目标 ID 的全局中断。


## Tela 工作流视频

Tela 作为可选的“工作流视频”能力接入画布视频节点、短剧工作台逐镜分镜、整集首帧和连续视频流程，默认使用 768P。

- 模型显示：`MiniMax H3 均衡加速（Tela）`，分类为“工作流视频”。
- 分辨率：默认 `768P`，支持 `480P / 768P / 1088P`。
- 配套设置：复用 ONEDRAMA 云端镜像验证过的 8 步 turbo、Spark、24fps、`sampler=euler`、`cfg=1.0`、`shift=6/3`、`dit=int8`、`vae-video-dec=int8`。
- 底模策略：优先使用均衡版 `minimax_h3_hybrid_fl2va_ref2va_b25-49-int8.safetensors`，避免仙宫云镜像额外保存一套 H3 底模。
- 输入能力：支持文本、首帧、多参考图（模型声明上限 9 张）、视频参考（3 个）和音色参考（3 个）；当前主流程重点使用分镜图、角色、场景、道具和音色参考。
- 部署配置：支持通过 `TELA_HOME`、`TELA_MODELS`、`TELA_CACHE`、`TELA_QUANT_TEXT` 指定安装、模型、缓存和文本编码器量化路径。
- 后续扩展：视频参考输入已保留，视频编辑、二创和复刻将在此基础上继续开发独立工作流。

## Provider 与模型

| 类型 | 当前支持 |
| --- | --- |
| 文本模型 | OpenCode Go、Command Code、DeepSeek、OpenAI Chat Completions 兼容服务、Ollama 和本地模型 |
| ComfyUI | 本地、局域网、云端实例；UI/API 工作流；多实例调度；图片、视频和音频任务 |
| Tela | 本地 MiniMax H3 均衡加速工作流；480P / 768P / 1088P；图片、视频和音色参考 |
| RunningHub | AI App、闭源模型、国内站、国际站、任务恢复和余额查询 |
| 真真 AI | 图片、Muse Video、MiniMax H3 ComfyUI Max、费用探测与预算上限 |
| 优云智算 | 图片、视频、多模态模型和多通道配置 |
| TTS | OpenAI TTS 兼容接口、本地/自建 IndexTTS、第三方语音 API |
| 后期 | FFmpeg、NVIDIA RTX VSR、剪映草稿、封面设计和流水线出片 |

`REST 视频模型 / REST 图片模型` 是内置的 `solodramaRest` 声明式 REST 适配器占位，不是具体模型。默认关闭，未显式启用并填写 `baseUrl` 时不会出现在模型选择器中。

Provider 注册入口：

- [仙宫云](https://www.xiangongyun.com/register/PNLH4L)
- [优云智算](https://passport.compshare.cn/register?referral_code=2UZNw7j4pcEExqFlumDrU)
- [RunningHub 国内站](https://www.runninghub.cn?inviteCode=cn-v1122)
- [RunningHub 国际站](https://www.runninghub.ai/zh-cn?inviteCode=rh-v1727)

## 界面预览

### 项目首页

![SoloDrama 项目首页](./docs/images/solodrama/home.png)

### 短剧工作台：故事剧本与本集配置

![SoloDrama 短剧工作台](./docs/images/solodrama/scriptStudio.png)

### 分镜与视频提示词

![SoloDrama 分镜与视频提示词](./docs/images/solodrama/workbench.png)

### Tela 工作流视频与分辨率选择

![SoloDrama Tela 工作流视频](./docs/images/solodrama/shotStudio.png)

### 角色与资产设计

![SoloDrama 角色与资产设计](./docs/images/solodrama/assetStudio.png)

### 资产创作记录

![SoloDrama 资产创作记录](./docs/images/solodrama/assetRecords.png)

### 合成视频与成片导出

![SoloDrama 合成视频与成片导出](./docs/images/solodrama/timelineStudio.png)

### 项目成本台账

![SoloDrama 项目成本台账](./docs/images/solodrama/costLedger.png)

### 无限画布与新增工具

![SoloDrama 无限画布与新增工具](./docs/images/solodrama/canvas.png)

### 画风库预览

![SoloDrama 画风库预览](./docs/images/solodrama/styleLibrary.png)

### 漫画工作室

![SoloDrama 漫画工作室](./docs/images/solodrama/comicStudio.png)

## 快速开始

### Windows 一键启动

在仓库根目录双击：

```text
solodramaLauncher.exe
```

也可以双击 `launch.cmd`。启动器会检查依赖和构建产物，服务就绪后自动打开：

```text
http://127.0.0.1:3000
```

启动器不会清理项目、配置、素材或已保存工作流。

### 安装版桌面客户端

从 GitHub Releases 下载对应平台的安装包。安装后双击 SoloDrama 图标启动，首次启动或启动失败时可打开启动控制中心查看状态和日志。

### 源码运行

环境要求：

- Bun 1.4.3
- 可选 FFmpeg，用于音频处理、视频拼接和成片导出

```powershell
bun install --frozen-lockfile
bun run dev
```

构建后启动独立服务：

```powershell
bun install --frozen-lockfile
bun run build
bun run start:server
```

`start:server` 以本机工作区模式启动，可访问用户选择的本地项目目录。纯服务器部署请改用 `bun --cwd apps/server run start:deploy`，此时只能访问 `data/workspaces` 内的工作区。

## 数据与升级

- 项目领域数据：工作区内 `.solodrama/production.json`
- 成本预算与核验：工作区内 `.solodrama/budget.json`
- 正式审批、QC 与交付记录：工作区内 `.solodrama/governance.json`
- 批量任务与 Attempt：工作区内 `.solodrama/batch/`
- 生成素材：默认 `assets/production/*`
- 用户项目：由工作区目录管理，不写入可被升级替换的程序资源
- ComfyUI 配置：数据目录下的 `comfyHub/*`
- 运行日志：由启动器写入独立日志目录
- Provider 配置与密钥：使用设置和密钥管理机制保存

升级、修复和重启不会自动清理项目、工作流、Provider 配置、素材和日志。已经提交的云端任务会保存任务身份，下次启动后可以继续核实和恢复。

## 文档

- [SoloDrama 2.3.0 更新文章](./docs/updates/solodramaV230Update.md)
- [SoloDrama 2.2.0 更新文章](./docs/updates/solodramaV220Update.md)
- [短剧制作指南](./docs/guides/SOLODRAMA-PRODUCTION-GUIDE.md)
- [ComfyUI 连接指南](./docs/guides/CLOUD-COMFYUI-CONNECTION-GUIDE.md)
- [工作流导入与同步指南](./docs/guides/WORKFLOW-IMPORT-AND-SYNC-GUIDE.md)
- [Launcher 用户指南](./docs/guides/SOLODRAMA-LAUNCHER-USER-GUIDE.md)
- [Provider 接入说明](./docs/SOLODRAMA-PROVIDERS.md)
- [生产架构设计](./docs/architecture/SOLODRAMA-3.0-PRODUCTION-DESIGN.md)
- [生产控制基线](./docs/architecture/productionControlBaseline.md)
- [CanvasBridge 设计](./docs/architecture/canvasBridgeDesign.md)
- [Batch Execution 设计](./docs/architecture/batchExecutionDesign.md)
- [Project Budget 设计](./docs/architecture/projectBudgetDesign.md)
- [Phase 4 审批治理与正式交付设计](./docs/architecture/phase4GovernanceDesign.md)
- [MCP 外部 Agent 控制说明](./packages/mcp/README.md)
- [验收报告](./docs/quality/SOLODRAMA-3.0-ACCEPTANCE-REPORT.md)

## 旧项目导入

可以把旧 SoloDrama 项目中的剧本、分镜、角色、场景、道具、分镜图、视频和参考图关系导入为新的画布项目。

```powershell
python migration/import-solodrama-project.py `
  --source "D:\path\to\old-solodrama" `
  --output "D:\path\to\new-solodrama-project"
```

导入是单向迁移，不会回写旧项目。

## 许可证

Apache-2.0
