<div align="center">
  <img src="./packages/assets/logo.svg" width="116" height="116" alt="SoloDrama" />
  <h1>SoloDrama</h1>
  <p><strong>本地优先的 AI 短剧创作与制作工作台</strong></p>
  <p>剧本 · 资产 · 分镜 · 首帧 · 长视频接缝 · Take · 声音 · 时间轴 · 成片</p>
  <p><a href="./README.en.md">English</a> | <strong>简体中文</strong></p>
</div>

SoloDrama 是一套面向竖屏短剧、漫剧和连续内容生产的桌面 AI 制作平台。它把剧本理解、角色与场景资产、分镜设计、图片和视频生成、Take 版本管理、配音、时间轴拼接与成片导出放进同一个本地项目空间。

你可以从一个创意开始做单集短片，也可以按剧集维护稳定资产和制作记录。项目文件、参考素材、生成结果、模型参数、任务状态和人工确认都会保留下来，不依赖某一次模型调用。

> 当前重点：本地一键启动、可视化制作工作台、单集与长篇两套制作技能、ComfyUI 本地/云端工作流、角色变体、首帧生视频、长视频接缝和项目成本台账。

## 这一版重点

- **Windows 一键启动**：双击 `solodramaLauncher.exe` 启动，不要求用户打开终端；源码更新后会重新构建，避免继续运行旧页面。
- **统一工作台**：在“画布 / 工作台 / 文档 / 设置”之间切换，制作流程和自由画布共用同一批项目文件。
- **两套制作技能**：`单集短片制作技能`面向单集、短片和局部片段；`长篇短剧制作技能`面向多集连续生产。
- **角色资产矩阵**：角色、场景、道具以资产图矩阵展示；角色支持主图、变体、四视图、服装与声音设计。
- **分镜子模块**：分镜工作区包含“首帧生视频”和“长视频接缝”两个独立试验模块。
- **ComfyUI 工作流中心**：同一套工作流可选择本地、局域网或云端实例，支持图片、视频、音频和多参考图映射。
- **成本台账**：按项目和任务记录预估、实际核验成本、预算与异常差额，费用未知时不会按 0 计算。
- **任务可恢复**：已提交的云端任务保存 taskId 和 ProviderTaskData，重启后可以继续核实或恢复。

## 产品入口

| 入口 | 用途 |
| --- | --- |
| 画布 | 自由组合文本、图片、视频、音频、生成节点和 3D 导演台 |
| 工作台 | 按剧本、资产、分镜、短片、成本台账组织正式制作 |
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

## 短剧技能

SoloDrama 内置两套主要制作技能，减少重复技能对模型注意力的干扰：

| 技能 | 适用范围 |
| --- | --- |
| 单集短片制作技能 | 单集、短片、预告、局部片段和快速验证 |
| 长篇短剧制作技能 | 小说改编、多集连续剧、续作和分集生产 |

两套技能都要求先读取已有项目内容，再把阶段成果写回画布或 Production，不能只用聊天摘要代替真实成果。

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

## Provider 与模型

| 类型 | 当前支持 |
| --- | --- |
| 文本模型 | OpenCode Go、Command Code、DeepSeek、OpenAI Chat Completions 兼容服务、Ollama 和本地模型 |
| ComfyUI | 本地、局域网、云端实例；UI/API 工作流；多实例调度；图片、视频和音频任务 |
| RunningHub | AI App、闭源模型、国内站、国际站、任务恢复和余额查询 |
| 真真 AI | 图片、Muse Video、MiniMax H3 ComfyUI Max、费用探测与预算上限 |
| 优云智算 | 图片、视频、多模态模型和多通道配置 |
| TTS | OpenAI TTS 兼容接口、本地/自建 IndexTTS、第三方语音 API |
| 后期 | FFmpeg、NVIDIA RTX VSR、剪映草稿、封面设计和流水线出片 |

Provider 注册入口：

- [仙宫云](https://www.xiangongyun.com/register/PNLH4L)
- [优云智算](https://passport.compshare.cn/register?referral_code=2UZNw7j4pcEExqFlumDrU)
- [RunningHub 国内站](https://www.runninghub.cn?inviteCode=cn-v1122)
- [RunningHub 国际站](https://www.runninghub.ai/zh-cn?inviteCode=rh-v1727)

## 界面预览

### 项目首页

![SoloDrama 项目首页](./docs/images/solodrama/home.png)

### 无限画布

![SoloDrama 无限画布](./docs/images/solodrama/canvas.png)

### 工作区文档与剧本

![SoloDrama 工作区文档与剧本](./docs/images/solodrama/scriptStudio.png)

### 工作台

![SoloDrama 工作台](./docs/images/solodrama/workbench.png)

### 资产创作记录

![SoloDrama 资产创作记录](./docs/images/solodrama/assetStudio.png)

### 分镜、首帧与长视频接缝

![SoloDrama 分镜、首帧与长视频接缝](./docs/images/solodrama/shotStudio.png)

### 时间轴与成片导出

![SoloDrama 时间轴与成片导出](./docs/images/solodrama/timelineStudio.png)

### 项目成本台账

![SoloDrama 项目成本台账](./docs/images/solodrama/costLedger.png)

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
- 生成素材：默认 `assets/production/*`
- 用户项目：由工作区目录管理，不写入可被升级替换的程序资源
- ComfyUI 配置：数据目录下的 `comfyHub/*`
- 运行日志：由启动器写入独立日志目录
- Provider 配置与密钥：使用设置和密钥管理机制保存

升级、修复和重启不会自动清理项目、工作流、Provider 配置、素材和日志。已经提交的云端任务会保存任务身份，下次启动后可以继续核实和恢复。

## 文档

- [短剧制作指南](./docs/guides/SOLODRAMA-PRODUCTION-GUIDE.md)
- [ComfyUI 连接指南](./docs/guides/CLOUD-COMFYUI-CONNECTION-GUIDE.md)
- [工作流导入与同步指南](./docs/guides/WORKFLOW-IMPORT-AND-SYNC-GUIDE.md)
- [Launcher 用户指南](./docs/guides/SOLODRAMA-LAUNCHER-USER-GUIDE.md)
- [Provider 接入说明](./docs/SOLODRAMA-PROVIDERS.md)
- [生产架构设计](./docs/architecture/SOLODRAMA-3.0-PRODUCTION-DESIGN.md)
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
