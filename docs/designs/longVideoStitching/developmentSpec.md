# SoloDrama 长视频处理与整集生产方案（开发说明书）

> 基线：`v2.2.0`
> 开发分支：`codex/longVideoStitching`
> 编写日期：2026-12-16
> 文档状态：待评审，本文只定义方案，不代表功能已实现
> 目标场景：单集 60–90 秒竖屏短剧，支持继续扩展到更长集数

## 1. 结论与方案定位

本方案只做**一套统一的长视频处理流水线**，不是在 SoloDrama 中并列开发两套 H3 导演台/Tela 后端，也不要求用户选择两套工作流。

统一方案吸收两类外部经验：

- **从 H3 导演台吸收“怎么组织整集”**：公共参数、分段素材组、稳定引用编号、段间连续性、分段缓存、选择运行和局部重跑。
- **从 Tela 吸收“怎么高效生成和接长”**：常驻推理、长镜头上下文窗口、分段参考作用域、续接扩展、17k+5 帧对齐、8 步/4 步加速。

落地到 SoloDrama 后，用户只看到一条路径：

```text
分集计划 + 公共母参考 + 每段独有参考
  → 一次任务派发
  → SoloDrama 自动规划硬切、连续组、窗口和帧数
  → 统一执行器生成各段并处理连续性
  → 帧级拼接、音频归一化、运行时校验
  → 整集成片
```

一期由 SoloDrama 自己实现编排核心，并以现有 Tela 能力作为执行引擎；H3 导演台只作为设计参考，不接入为独立后端，也不在界面增加“H3 导演台 / Tela”二选一。

> 术语说明：用户所说的“公共 mu 参考”，下文按“公共母参考”理解，指整集共享的角色、场景、道具、画风与音色母版参考；每段独有参考指分镜首帧、关键姿态、局部场景、道具状态等只作用于指定分段的素材。

## 2. 目标与非目标

### 2.1 本阶段目标

- 单次任务派发完成一集 60–90 秒视频：计划、参考调度、生成、断点恢复、拼接、校验、输出。
- 整集共享同一套角色、场景、道具和画风母参考，同时按分段调度独有参考图。
- 在 SoloDrama 核心中实现三段式连续性：
  - 硬切段：独立生成、干净拼接；
  - 连续段：上一段尾部作为延续锚点，处理前缀重叠后衔接；
  - 长连续镜头：自动转为上下文窗口生成，避免单次推理超过模型/显存边界。
- 接入 Tela 0.5.20+ 的长视频窗口、分段参考、扩展和常驻服务能力。
- 接入 ONEDRAMA 的 Tela 4 步加速 preset，作为可选加速档；8 步仍是默认质量档。
- 工作台、画布节点、TikTok 流水线共用这同一套服务端核心和数据结构。
- 兼容 `v2.2.0` 已有项目、已有 `episodeVideoJobs` 和已生成的素材，不删除或迁移旧文件。

### 2.2 本阶段非目标

- 不让模型一次性直出 60 秒单窗口；当前 H3/Tela 的能力边界决定了必须经过分段或窗口编排。
- 不把 ComfyUI MiniMax H3 Director 接入为独立运行时后端，也不在 UI 暴露两套后端选择；只吸收它的参考组织和分段生产思路。
- 不重做剧本、分镜、角色资产和提示词创作链路，继续复用现有 Production 与创作 Agent。
- 不自动承诺 100% 角色一致性；方案通过公共母参考、分段参考、提示词、连续性锚点和运行时校验提高稳定性，最终仍需人工抽检。
- 不在本期扩展字幕、配乐、剪映草稿和发行包装；这些继续由现有时间线和 TikTok 插件完成。
- 不执行任何线上文件或数据删除；新输出采用新文件、原子写入和可追溯版本。

## 3. 外部方案与现状调研

### 3.1 H3 导演台：`AIMixer/ComfyUI_MiniMaxH3_Director`

参考项目：[AIMixer/ComfyUI_MiniMaxH3_Director](https://github.com/AIMixer/ComfyUI_MiniMaxH3_Director)。
核对基线：`main` 分支 commit `6aad6da`（2026-12-14），许可证 Apache-2.0，要求 ComfyUI ≥ 0.30.0。

它是基于 ComfyUI 官方 MiniMax-H3 的多段音视频导演台，把分段计划、条件编码、采样解码和导出整合在一个节点内。其与本项目高度相关的不是某个 ComfyUI 节点本身，而是分段生产的数据组织方式：

| H3 导演台机制 | 具体做法 | 本方案吸收方式 |
| --- | --- | --- |
| 公共参数 | R2V 模式下统一配置共享参考图/音频与公共提示词，公共提示词与每组提示词拼接 | 作为 SoloDrama 的“公共母参考 + 公共连续性提示词” |
| 每组独有参考 | 每个素材组可再挂图片 1–9、音频 1–3、视频 1–3，同槽位覆盖公共素材 | 作为“每段独有参考图”的分段调度模型 |
| 稳定引用编号 | 使用 `<Picture N>` / `<Video K>` / `<Audio J>` 或 `@` 引用；公共参数占槽后组内顺延 | 每段保存固定的引用编号、角色和资产快照，不运行时乱序 |
| 段间引导 | 开启后把上一段末尾运动及生成音频钉入下一段采样，再把衔接前缀裁掉；支持 5/22/39/56 帧，默认推荐 22 | 抽象成 SoloDrama 的“连续段延续锚点 + 前缀裁切”，但由统一执行器实现，不依赖 H3 导演台插件 |
| 多段时间轴 | 每段可设提示词、时长和首尾帧，帧数按 `17k+5` 对齐 | 作为整集分段计划与帧桶规划的基础 |
| 选择运行 | 只采样勾选的片段/素材组，其余段复用缓存或源画面 | 作为失败分段重试、局部改稿和快速试片机制 |
| 分段缓存 | 可配置的分段缓存目录，按段保存生成结果 | 作为 SoloDrama 分段产物、输入哈希和断点恢复的设计依据 |
| 多任务模式 | t2v、i2v、fl2v、r2v、v2v、rv2v | 本期短剧主路径采用首帧/参考图驱动的视频生成；其他模式后续复用同一计划结构 |
| 二采 / Refine | 先一采，再接二采精修/放大，保留一采与成片两路结果 | 作为“快速试片 → 选定分段正式重生成”的参考，不引入第二套引擎 |

边界：

- H3 导演台的核心是**多段计划、公共/分段参考、段间引导、选择运行和缓存**，不是单窗口 60 秒连续生成。
- 它处理连续段的方式是“上一段尾部作为下一段条件并裁掉前缀”；这正好可以成为 SoloDrama 连续组的概念模型。
- 它不提供 Tela 的 MultiDiffusion 窗口或 4 步 ONEDRAMA 加速；所以 SoloDrama 不照搬其 ComfyUI 节点，只把它最合适的分段组织思路融入自己的核心。

### 3.2 Tela 的长视频执行能力

核对 [sfumato-ai/tela](https://github.com/sfumato-ai/tela) 主线文档，并用本机 `tela 0.5.20` 的 `render --help` 验证能力。Tela 0.5.20 已提供：

- `--window-frames`、`--window-overlap`、`--window-blend`、`--window-rope`
- `:w0`、`:w0-2`、`:w0,2` 的参考作用域
- `--extend`、`--shots @storyboard.json`
- `--refmod`、`--spark-reblock-reuse`
- `tela serve` 常驻服务

Tela 的长视频能力按场景选择：

| 场景 | Tela 方案 | 关键限制 |
| --- | --- | --- |
| 约 27 秒以内单镜头 | Spark 单次生成，最多 651 帧（24fps 约 27.1 秒） | 超出显存会自动转窗口，不能假定总是单次 |
| 10–30 秒以上连续段 | `--window-frames 124 --window-overlap 22 --window-blend warmup:4:5` | `warmup` 只支持 0-history 采样器；8 步 Euler 适用 |
| 口播、多人对话或需更强接续锁定 | `--window-blend pin` | 重叠帧冻结为干净历史，带约 75ms 音频接缝淡入淡出 |
| 30–60 秒以上长段 | 固定窗口 + 逐窗口提示词 + `:w<spec>` 局部参考 | 只支持图像/视频参考限定窗口，音频参考不能用 `:w` |
| 续接已有视频+音频 | `--extend clip.mp4:frames` | 默认锁定已有片段和音轨，硬切不能用扩展来模拟 |
| 多镜头硬切 | `--shots @storyboard.json` 或同一服务逐镜提交 | `--shots` 只产出一个拼接文件，逐镜重试和断点语义较弱 |
| 角色身份复用 | `--refmod` 预先编码角色参考 latent | 需要预先执行 `tela refmod`，适合同一角色反复出现 |

必须纳入实现的限制：

1. **4 步窗口渲染必须关闭 `spark-reblock-reuse`**。Tela 文档实测，4 步窗口运行若保持默认开启，从第 4 个窗口起可能丢失主体；`--steps <= 4` 时应传 `--spark-reblock-reuse off`。
2. **4 步 `warmup:4:5` 不会留下混合尾步**。`warmup:4:5` 在 4 步下四个步骤全部走顺序预热；4 步窗口更适合 `pin` 或 `warmup:2:5`。
3. **窗口和帧数按 `17k+5` 对齐**。不能逐镜各自向上取整后直接拼接，否则多镜头累计会多出数秒。
4. `tela serve` 只负责常驻推理和任务提交，不能替代 SoloDrama 自己的分段计划、参考调度、连续性判断和断点恢复。

### 3.3 ONEDRAMA 已验证的 Tela 4 步加速方案

本机 `D:\编程\ONEDRAMA` 已完成实机验证，相关文件：

- `config/tela_onedrama4step.txt`
- `autodrama/providers/video/tela.py`
- `autodrama/providers/video/tela_serve.py`
- `docs/W12_TELA_SERVE.md`

核心 preset：

```ini
checkpoint=minimax_h3_fl2va_pruned_int8_convrot.safetensors
lora=minimax_h3_fl2v_turbo_4step_v1.2_768p_comfyui_bf16.safetensors:1.0:fold
steps=4
spark=on
```

ONEDRAMA 实测结果（RTX 4060 Laptop 8GB、480×864、24fps、124 帧≈5.17 秒）：

| 配置 | DiT 耗时 | 端到端/墙钟 | 说明 |
| --- | --- | --- | --- |
| 8 步 `onedrama` | 约 120 秒 | 已预热约 151 秒/镜 | 质量优先 |
| 4 步 `onedrama4step` | 65.45 秒 | 任务 81.2 秒，首条含启动 123.1 秒 | 单镜约 1.8–1.9 倍加速 |

同镜抽帧显示人物、服装、道具稳定，运动量接近；但这只是单个场景的 A/B 结果。Tela 官方也提示 4 步通常比高步数更软，皮肤、牙齿等细节可能下降。因此：

- **4 步作为“快速档/试片档”接入，默认不替代 8 步成片档。**
- 4 步预设绑定其验证过的 FL2VA checkpoint 和指定 LoRA，不强套当前 8 步 Hybrid 底模。
- 后续把 LoRA 上传到镜像的 `models/loras/` 后，能力检查识别到文件即可启用，不在代码中内置权重，也不自动联网下载。
- 4 步窗口渲染强制附加 `--spark-reblock-reuse off`。

### 3.4 SoloDrama 2.2.0 当前实现与差距

| 位置 | 当前实现 | 差距 |
| --- | --- | --- |
| `apps/server/src/utils/production/episode.ts` | 逐镜生成，`continuity` 模式提取上一段尾帧和接触表，再调用普通视频生成，最后 FFmpeg 拼接 | 是“逐镜接尾再拼”，不是统一长视频处理；没有公共母参考、分段参考槽位、延续锚点、分段缓存和局部重跑 |
| `continuityStudio.vue` | 已有“长视频接缝”面板，每段绑定首帧和提示词后启动 `episodeVideoJobs` | 没有公共母参考与分段参考分离，没有 8/4 步切换，没有连续组/窗口规划和失败段单独重试 |
| `packages/production/schema.ts` | 已有 `episodeVideoJobs`、`take.seam`、`mode: firstFrame / continuity` | 需要扩展长视频计划、连续组、参考快照、加速档和分段执行状态，并保持旧数据兼容 |
| `apps/server/src/utils/tela/index.ts` | 单次 CLI 渲染，1–15 秒，9 图/3 视频/3 音频，8 步 | 不支持 60 秒窗口、4 步 preset、`tela serve` 复用、`:w` 分段参考和 `--extend` |
| 分段编排能力 | 尚无独立编排层，H3 导演台的公共参数/素材组/段间引导经验尚未吸收 | 需要新增 `LongVideoPlan`、参考解析、连续组规划、连续锚点和分段缓存 |
| `packages/nodes/videoGenerationNode` | 单次模型调用型视频节点 | 模型时长上限 15 秒；长视频应是独立任务节点，不应把现有节点改造成复杂编排器 |
| `codex/tiktokDramaCenter` 分支 | Tool 插件自己逐镜生成视频，再用 FFmpeg 拼接，然后做字幕和发行打包 | 还没有调用共享长视频核心；需要宿主提供统一长视频能力，避免插件复制调度逻辑 |

## 4. 产品形态

### 4.1 短剧工作台：复用现有“长视频接缝”面板

不新建第二个长视频页面，直接升级 `continuityStudio.vue`：

- 选择分集、目标时长（默认由镜头总时长计算，显示 60–90 秒校验）。
- 展示“公共母参考”：角色母图、场景母图、道具母图、画风。
- 展示每段：时长、提示词、首帧/分段参考、进入本段的关系（硬切/连续）、所属连续组、预计窗口数。
- 生成档位只有一套流程的两个质量档：
  - `8 步质量档`（默认）
  - `4 步加速档`（LoRA 就绪后可用）
- 不提供“H3 导演台 / Tela”双后端选择；系统内部自动决定硬切独立生成、连续段锚点衔接或长镜头窗口生成。
- 点击一次“生成本集成片”，只创建一个 `episodeVideoJob`。
- 进度按“连续组 / 分段”展示；失败分段可单独重试；完成后预览整集成片。
- 保留现有 `segmentLimit` 能力用于试跑前 2/5/10 段，但正式模式以一个整集任务呈现。

### 4.2 画布：新增长视频生成节点

新增独立节点包 `packages/nodes/longVideoGenerationNode`，显示名称“长视频生成 / 整集生成”。不要把所有逻辑塞进现有 `videoGenerationNode`。

连线形态：

```mermaid
flowchart LR
  script[文本节点<br/>分集计划 / 剧本 / 分段提示词] --> longVideo[长视频生成节点]
  chars[角色母图 / 多图节点] --> longVideo
  scene[场景母图 / 道具母图] --> longVideo
  refs[分段参考图 / 分镜首帧节点] --> longVideo
  longVideo --> video[视频节点 / 成片]
```

节点交互契约：

- 输入：
  - `masterRefs`：多输入，接收 IMAGE / VIDEO / AUDIO / STRING；自动应用到整集所有分段。
  - `segmentRefs`：多输入，接收 IMAGE / VIDEO；只在分段计划引用时生效。
  - `plan`：STRING，接受分集/分镜计划或结构化 JSON；可由文本节点传入，也可在节点内编辑。
  - 可选 `firstFrame`：整集首帧或指定单元首帧。
- 输出：
  - `video`：整集成片。
- 节点数据：
  - 分段列表：顺序、目标时长、提示词、进入方式（`cut` / `continue`）、引用的分段参考序号。
  - 生成参数：8/4 步档位、分辨率、画幅、seed。
- 引用方式沿用现有视频节点的可理解方式：节点内显示每个已连接素材的顺序号，分段配置用 `{{ref N}}` 或 `segmentRefs: [N]` 绑定；公共母参考不需要每段重复选择。
- 状态与恢复：
  - 提交后保存任务身份，刷新或重开画布只查询任务，不重复提交。
  - 复用现有 `useNodeGeneration` 的任务持久化、取消、恢复模式，不新建画布任务队列。
  - 任务输出仍是普通 VIDEO，可直接连接视频节点、时间线和后续放大工具。

### 4.3 TikTok 流水线：作为整集视频生产能力接入

可以做，而且推荐通过共享核心接入，而不是让 TikTok 插件自己再实现一套长视频调度。

分工保持清晰：

| 层 | 责任 |
| --- | --- |
| TikTok 插件 | 题材 Skill、整部制作计划、剧本、分镜提示词、角色/场景/道具规划、字幕、封面、合规材料和发行打包 |
| 共享长视频核心 | 公共母参考与分段参考解析、连续组编排、连续锚点/窗口生成、断点恢复、帧级拼接与校验 |
| 宿主适配层 | 把插件提供的独立 `LongVideoPlan` 转成服务端长视频任务，返回最终视频与分段产物 |

接入后的单集流程：

1. TikTok 插件生成结构和资产规划，得到角色、场景、道具、分镜和每镜首帧参考。
2. 把整集整理成 `LongVideoPlan`：公共母参考 + 各镜分段参考 + 时长 + 硬切/连续关系。
3. 调用宿主长视频能力，一次任务产出整集成片。
4. TikTok 插件继续做字幕烧录、封面、权利材料和发行目录。

当前 `codex/tiktokDramaCenter` 还是未合并分支。本分支不顺手合并它；先在新分支完成统一长视频核心与宿主能力，再在后续阶段把 TikTok 插件的逐镜视频循环替换为一次长视频调用。这样两件事可以独立验证，也避免把不相关改动带进 `v2.2.0` 基线。

## 5. 技术架构

### 5.1 分层结构

```mermaid
flowchart TB
  subgraph Entry[入口]
    WB[短剧工作台 continuityStudio]
    Canvas[画布 longVideoGenerationNode]
    TikTok[TikTok 插件宿主能力]
  end
  subgraph Core[统一长视频处理核心]
    Plan[LongVideoPlan 编排与归一化]
    Ref[公共母参考 / 分段参考解析器]
    Group[连续组与帧桶规划器]
    Continuity[连续锚点 / 窗口策略选择器]
    Runner[任务执行器 / 断点恢复]
    Stitch[帧级拼接与运行时校验]
  end
  subgraph Exec[执行层]
    Tela[Tela 执行器<br/>serve + windows + extend + 4step]
  end
  Entry --> Plan
  Plan --> Ref --> Group --> Continuity --> Runner
  Runner --> Tela
  Runner --> Stitch
  Stitch --> Output[ProductionAsset / 输出视频]
```

原则：

- `LongVideoPlan` 是唯一内部协议，Production 模式与画布/TikTok 独立模式都先归一化为它。
- 用户不选择两套后端；系统根据分段关系自动选择“独立段 / 连续锚点 / 长镜头窗口”执行策略。
- 执行层本期只使用 Tela 能力；后续如有其他执行器，也只能替换 `runner` 内部的执行调用，不改变产品入口和业务计划。
- 继续使用 `@solodrama/file`、`@solodrama/ffmpeg`、现有媒体任务恢复和 GPU 互斥，不新建文件层或任务系统。

### 5.2 建议代码边界

新增服务端核心目录（文件名全部小驼峰）：

```text
apps/server/src/utils/production/longVideo/
  plan.ts                 # LongVideoPlan 归一化与序列化
  referenceResolver.ts    # 公共母参考 + 分段参考解析、限额与优先级
  groupPlanner.ts         # 硬切/连续分组、帧桶分配、窗口映射
  continuityPlanner.ts    # 连续锚点、长镜头窗口和局部重跑策略
  continuityLedger.ts     # 角色/场景/道具/时间/光线状态与连续性指标
  promptBuilder.ts        # 公共提示词 + 分段提示词与 H3 六段式快照
  runner.ts               # 一个整集任务的执行、恢复、取消
  stitch.ts               # 锚点裁切、单元拼接、音频归一化、输出校验
  telaExecutor.ts         # Tela 常驻服务、窗口、扩展和 4 步 preset 调用
```

现有文件的调整：

- `apps/server/src/utils/production/episode.ts`：成为兼容入口，内部转调统一长视频核心；旧 `mode: continuity` 仍可执行，新任务走长视频逻辑。
- `apps/server/src/utils/tela/index.ts`：保留单次视频能力，新增 4 步 preset、`tela serve` 会话、窗口/扩展参数和任务状态能力；它只负责执行，不负责整集编排。
- `packages/production/schema.ts`：扩展 `episodeVideoJobSchema`、`episodeVideoSegmentSchema` 和 `take.seam`，只增加可选字段和兼容默认值。
- 路由遵守“一接口一文件”：在 `apps/server/src/routes/production/longVideo/` 下分别放 `start.ts`、`status.ts`、`cancel.ts`、`retrySegment.ts`；旧的 `/api/production/episode/*` 保留为兼容入口。
- 新增自动生成的路由名继续由 `bun run routes` 维护，不手工改 `router.ts`。
- 画布新增 `packages/nodes/longVideoGenerationNode`，复用 `nodeSkeleton`、`useNodeGeneration`、`videoPlayer` 和现有引用组件。
- TikTok 插件通过 `context` 的宿主长视频能力调用核心，不直接导入服务端内部文件。

### 5.3 核心数据结构

`LongVideoPlan` 的最小字段：

```ts
type LongVideoPlan = {
  version: 1;
  source: "production" | "canvas" | "plugin";
  episodeId?: string;
  title: string;
  targetDurationSeconds: number;
  aspectRatio: "9:16" | "16:9" | "1:1";
  fps: 24;
  resolution: string;
  quality: "quality8" | "turbo4";
  masterPrompt: string;
  masterReferences: LongVideoReference[];
  segments: LongVideoSegment[];
  seed?: number;
};

type LongVideoReference = {
  id: string;
  assetId?: string;
  path: string;
  mediaType: "image" | "video" | "audio";
  role: "character" | "location" | "prop" | "style" | "audio" | "keyframe" | "pose";
  name: string;
  slot: number;
};

type LongVideoSegment = {
  id: string;
  index: number;
  durationSeconds: number;
  prompt: string;
  transition: "cut" | "continue";
  characterIds: string[];
  locationId?: string;
  propIds: string[];
  referenceIds: string[];
  firstFrameId?: string;
  dialogue?: string;
  contextFrames?: 5 | 22 | 39 | 56;
};
```

执行时会把计划快照写入任务，保证用户在任务运行期间修改 Production 不会让同一任务前半段和后半段使用不同提示词或参考图。

`episodeVideoJobSchema` 兼容扩展方向：

- `mode` 增加 `"longVideo"`，保留 `"firstFrame"` 和 `"continuity"`。
- 增加可选字段：`quality`、`planHash`、`planSnapshot`、`groups`、`targetDurationSeconds`。
- `segments` 继续记录每个镜头状态，并补充 `groupId`、`transition`、`resolvedReferenceIds`、`contextFrames`、`generationSpec`、`outputHash`。
- `take.seam` 增加 `segmentGuide`、`window`、`extend` 等模式，以及 `groupId`、`contextFrames`、`windowFrames`、`windowOverlap`、`windowBlend` 等可选信息。

旧项目 JSON 不需要迁移脚本；所有新字段可选，读取后按默认值补全。

## 6. 公共母参考与分段参考调度

### 6.1 两类参考的职责

| 参考类型 | 来源 | 作用范围 | 示例 |
| --- | --- | --- | --- |
| 公共母参考 | 角色 `masterImageAssetId` / 主参考、场景母图、道具母图、全局画风、音色 | 整集，必要时限定到某一连续组 | 女主正面身份图、主场景空间布局图、固定道具图 |
| 分段独有参考 | 镜头 `firstFrameAssetId`、分镜格、分镜图、关键姿态图、局部道具状态、换装版本 | 仅所属分段/连续单元 | 本镜头锁定首帧、手部动作参考、受伤后的服装状态 |

重要区分：

- **精确首帧**放到 `firstFrame` 参数，不混进普通参考图，避免模型把首帧当作“构图参考”而不是精确起点。
- **人物/场景身份图**放到普通参考，并在提示词中声明只锁身份、服装、空间和光线，不照搬参考图构图。
- 场景母参考只表达空间结构、地标、光线和画面色调，不把机位锁死；分镜首帧才负责本镜构图。
- 公共母参考在所有分段保持同一槽位，分段独有参考在公共槽位之后分配；每个分段保存实际绑定快照。

### 6.2 参考解析顺序、槽位和调度

借鉴 H3 导演台“公共参数 + 每组独有参考”的组织方式，但不依赖其 ComfyUI 节点：

1. 先固定本轮公共母参考槽位：角色身份、主场景、关键道具、画风/音色。
2. 再为每个分段追加独有参考，生成稳定的 `slot` 编号。
3. 提示词使用显式引用编号（`<Picture N>` / `<Video K>` / `<Audio J>` 或 SoloDrama 内部等价标记）；公共提示词与分段提示词拼接时编号不重排。
4. 调度规则：

   1. 分段精确首帧 `firstFrame`。
   2. 本段出场角色身份参考（每个角色优先一个清晰主参考；换装时选对应服装版本）。
   3. 本段场景母参考。
   4. 本段关键道具参考。
   5. 分段独有参考（分镜、姿态、局部状态）。
   6. 剩余槽位放全局画风/补充母参考。

规则：

- 不让未出场角色或无关场景进入本段参考，避免“参考图污染”。
- 每个角色默认只选一个最清晰的身份参考；多视图设定图可另外保留为原始资产，但进入视频前优先使用适合视频的身份图/头像裁切。
- 参考总数不得超过执行上限；超限时派发前报可读错误并列出被挤掉的资产，不随机静默丢弃。
- 同一分段单独渲染时，参考直接随任务提交；同一连续组长镜头窗口渲染时，公共母参考全局沿用，分段独有参考通过 Tela `:w<spec>` 限定到对应窗口。
- 音频参考不能使用 `:w`，因此音频母参考放在全局或独立音轨。
- 解析结果写入任务快照和 `take.seam.contextAssetIds`，让用户能追溯每个镜头实际用了哪些参考。

### 6.3 H3 提示词稳定块

每个连续组维护一个不变的“连续性头部”，每个分段只改变“本段动作与台词”：

```text
subject_definitions:       固定角色/场景/道具身份与参考图编号
summary:                   本连续组发生的连续动作与最终状态
retention_analysis:        哪些角色必须 fully_preserved，场景只复用空间与光线
detailed_description:      本段机位、动作、台词、进入和离开状态
overall_soundscape:        环境声连续描述
non_diegetic_music:        音乐策略
```

约束：

- 角色、服装、场景空间、时间、光线在每个分段/窗口都写全，不能假设模型记得上一段。
- 台词按真实发生时间绑定到对应分段/窗口，不重复写进重叠窗口。
- 连续组内保持相同角色、场景、道具标签和参考序号；硬切后允许重编排，但公共母参考仍保持一致。
- 公共提示词只放跨段不变的身份和风格，分段提示词只放本段变化，避免重复描述造成冲突。
- 对白、动作、镜头时长在派发前做一次节奏校验；时长不足时提前回报，不靠拼接后硬裁。

## 7. 连续性与接缝设计

### 7.1 两类接缝和三种执行单元

```text
整集
├─ 连续组 A
│  ├─ 段 1（cut 起组）
│  ├─ 段 2（continue）
│  └─ 段 3（continue）
├─ 硬切
└─ 连续组 B
   ├─ 段 4（cut 起组）
   └─ 段 5（continue）
```

系统自动把计划划分为三类执行单元：

| 单元类型 | 触发条件 | 处理方式 |
| --- | --- | --- |
| 独立段 | 前一段与本段是硬切 | 单独生成、单独缓存、最后干净硬切拼接，不做尾帧融合 |
| 连续段链 | 相邻分段标记 `continue`，且组总时长适合分段生成 | 上一段尾部作为延续锚点，生成下一段并裁掉衔接前缀；默认使用 22 帧上下文 |
| 长连续镜头/长组 | 单个连续镜头的时长超过单次安全范围，或显存预算要求窗口化 | 转为 Tela 固定窗口，使用 `pin`/`warmup` 和 `:w` 局部参考，避免单次超长推理 |

默认相邻分镜按硬切处理，只有明确标记 `continue` 的连续镜头才进入同一连续组。这样不会把本来应该切镜的地方强行糊在一起。

### 7.2 统一执行策略

| 场景 | 统一策略 |
| --- | --- |
| 连续剧情段，8 步质量档 | 从上一段尾部截取延续锚点（含音频），下一段生成后裁掉锚点前缀；长连续镜头自动切换 Tela 窗口 `warmup:4:5` |
| 口播/多人对话/需要锁定重叠帧 | 连续锚点配合 Tela `pin`，冻结重叠帧并保留约 75ms 音频接缝过渡 |
| 4 步加速档 | 连续段使用锚点 + `pin` 或 `warmup:2:5`；Tela 窗口任务必须 `--spark-reblock-reuse off` |
| 接着已有片段继续 | 优先把已有片段尾部作为延续锚点；长段使用 Tela `--extend` |
| 明确硬切的多镜头 | 同一 `tela serve` 会话中顺序提交独立段，每段独立产物和重试，最后无转场拼接 |
| 单个长连续镜头 | 使用 Tela 固定窗口 + `pin`/`warmup`；必要时加 `--extend` 分段续接 |
| 某段人工不满意 | 只重跑该段或该连续组，复用其他分段缓存；默认保持原计划和 seed 规则 |

说明：

- H3 导演台的“段间引导”在此被抽象为执行器内的**延续锚点**，不是绑定 ComfyUI 导演台节点。
- 延续锚点的具体参数在实现阶段用 Tela 0.5.20 实测校准：优先用 `--extend` 或尾段锚点窗口把上一段尾部作为条件，输出后按计划裁掉锚点前缀。不得在未验证前声称 Tela 与某 ComfyUI 节点逐位等价。
- `--shots` 可作为单机一次性试片优化项，但正式整集任务采用 `tela serve` 逐连续单元提交，保留分段重试和断点恢复。

### 7.3 帧桶与 60–90 秒时长控制

H3 模型/Tela/导演台都使用 `17k + 5` 帧网格。24fps 下合法时长约为 0.2、0.9、1.6、2.3、3.0… 秒的离散桶。不能对每个镜头独立向上取整后直接拼接，否则镜头越多累计误差越大。

实现要求：

1. 先将目标时长换算为总帧数，例如 60 秒=1440 帧、90 秒=2160 帧。
2. 为每个分段从合法帧桶中选时长，使总和落在目标区间并尽量接近用户目标；必要时使用小型整数规划/动态规划求解。
3. 连续组以“组总帧数”为主规划，再映射到 Tela 窗口或连续段。
4. 最终成片允许存在不超过一个帧桶的误差，但必须在任务报告中明确记录目标时长与实际时长；若明显超出 60–90 秒范围，派发前阻断并给出调整建议。

### 7.4 角色、场景、分镜一致性保障

- **角色**：固定角色身份描述和公共母参考；换装、受伤、年龄变化通过角色状态账本显式记录，不能靠模型猜。
- **场景**：固定空间布局、地标方向、光线和色调；场景母图只提供空间与材质，不复制构图。
- **分镜**：保留镜头顺序、景别、机位、动作和台词预算；每个分段只声明本段变化。
- **硬切**：硬切不需要上一镜的尾帧，避免把两个不相关场景强行混合。
- **连续**：连续段使用尾部锚点和前缀裁切；长连续镜头使用窗口接续。
- **漂移**：记录每段的亮度、对比度、饱和度、颜色和锐度特征。优先依赖连续锚点/窗口接续；若检测到持续漂移，再在低清或最终片段上做受限校正，并记录校正前后数据。不得用已经漂移的上一段作为唯一锚点，必要时以连续组第一段或显式锚点为准。

### 7.5 运行时校验

任务完成前执行以下业务校验，并写入任务结果：

- 分段数量、顺序、首尾帧、参考绑定与计划一致。
- 输出帧率、分辨率、画幅、音频轨、每段时长与总时长。
- 连续段是否确实使用延续锚点，硬切段是否确实没有引用上一段。
- 每个连续组内是否出现意外黑帧、零时长或明显超时。
- 所有分段是否都能追溯到 `ProductionAsset`、Take、提示词快照和参考快照。
- 记录边界帧与漂移指标；指标超阈值时把任务标记为“需抽检”，不伪装为全自动通过。

这些是产品运行时校验与人工验收依据，不新增测试代码或自检脚本。

## 8. Tela 8 步与 4 步加速实现

### 8.1 两个显式档位

| 档位 | 底模 | LoRA / 步数 | 使用场景 |
| --- | --- | --- | --- |
| `quality8`（默认） | 沿用当前偏好的 H3 Hybrid/FL2VA INT8 与 8 步配置 | 8 步 Turbo、Spark、Euler、CFG 1.0、`shift=6/3` | 正式成片、复杂动作、口型和高细节场景 |
| `turbo4`（可选） | `minimax_h3_fl2va_pruned_int8_convrot.safetensors` | `minimax_h3_fl2v_turbo_4step_v1.2_768p_comfyui_bf16.safetensors:1.0:fold`，4 步、Spark | 试片、快速预览、算力有限时的加速生成 |

禁止把 4 步 LoRA 强行叠加到未验证的 8 步 Hybrid 底模上。两个档位分别解析自己的 checkpoint 与 LoRA，互不覆盖。

### 8.2 LoRA 就绪与配置

- 镜像内约定目录：`$TELA_MODELS/loras/`。
- 默认文件名：`minimax_h3_fl2v_turbo_4step_v1.2_768p_comfyui_bf16.safetensors`。
- Provider 设置增加 `lora4Step` 配置项，允许用户上传后文件名不同；留空时按默认文件名检测。
- 能力检查只读检查：可执行文件、底模、LoRA、preset 能力；可选执行 `tela --version` 和 `render --help` 做参数能力探针，不做耗时推理探针。
- 4 步 LoRA 缺失时：
  - UI 显示“4 步加速不可用：未找到指定 LoRA”。
  - 不自动回退到 8 步后仍标记为 4 步成功。
  - 用户确认可选择 8 步档继续。

### 8.3 Tela serve 生命周期

- 一个整集长视频任务最多启动一个 `tela serve` 进程。
- 启动时绑定工作区允许的模型与缓存目录，自动选择空闲端口，等待健康检查成功。
- 同任务内连续组/分段按顺序提交，复用已加载权重和 `<Picture 1..N>` 前缀缓存。
- 任务完成、取消或异常退出时调用 `/free` 并终止本任务拥有的服务进程，释放显存。
- 服务启动失败时，可在任务开始前回退到单次 CLI 模式；已提交任务不可重复提交。回退原因写入任务结果。
- 与本地 ComfyUI 等 GPU 任务继续走现有本地 GPU 互斥机制，避免两套引擎同时抢占同一张卡。

### 8.4 参数安全规则

- `--steps` 与 `--knots` 互斥；`quality8` 使用已验证的 8 步阶梯，`turbo4` 使用 `--steps 4`，合并参数时做最终冲突检查。
- 4 步窗口任务强制 `--spark-reblock-reuse off`。
- `warmup` 只允许与 0-history 采样器组合；当前默认 Euler 满足，若后续切换采样器由能力层阻断不兼容组合。
- `--extend` 不用于硬切，不把两个无连续关系的镜头交给扩展模式。
- 任何参考数量、尺寸、帧数、显存预算和目标时长超限都在派发前拦截，不等到 GPU 中途 OOM。

### 8.5 试片与正式成片的统一关系

H3 导演台的“选择运行/二采”与 Tela 的 4 步加速，在本方案中统一为同一条流水线的两档质量：

- 先用 `4 步加速档` 生成整集或前若干段，作为快速试片。
- 用户只选择不满意的分段，用同一 `LongVideoPlan` 切回 `8 步质量档` 重生成；未选分段继续使用已有产物。
- 每次重生成都保留原计划哈希、参考快照和种子策略，失败/废弃产物不覆盖已生成的历史结果。

## 9. 一次任务派发与恢复流程

### 9.1 状态流

```text
queued
  → preparing（解析参考、建组、帧桶规划、窗口/锚点规划、预检）
  → running（Tela serve 按连续组/分段执行）
  → stitching（锚点裁切、帧级拼接、统一封装、运行时校验）
  → completed
失败可进入 failed / retryable；用户取消进入 cancelled。
```

为兼容旧 schema，上述详细阶段可写入任务进度字段，`status` 仍保持现有枚举。

### 9.2 断点与幂等

- 每个连续组和分段都有稳定 ID、计划哈希、输出路径和输出哈希。
- 已完成且输入哈希未变化的分段直接复用，不重复调用模型。
- 修改某一分段的提示词或参考图只使其所在连续组及其后的拼接失效，不强制整集重跑。
- 分段缓存按任务/计划哈希隔离，便于失败重试、人工局部改稿和 4 步试片后的 8 步重生成。
- 任务因应用重启或连接中断恢复时：
  - 先读取已保存任务身份和分段状态；
  - 已完成分段直接跳过；
  - 未提交分段重新排队；
  - 已提交但结果未知的分段先核实，不直接重复提交。
- 取消只停止本任务拥有的生成和服务进程，保留已完成产物和状态，便于之后继续。
- 输出文件先写临时文件，再原子替换目标；不覆盖已有历史输出，不在失败时删除用户已有文件。

### 9.3 多租户与安全边界

- 任务必须沿用当前工作区解析、请求身份和模型路由机制，记录所属工作区与身份。
- 参考图、视频和音频只能来自已授权工作区，不把任意本机绝对路径暴露给画布节点或插件。
- 所有文件写入继续经过 `@solodrama/file` 和现有工作区路径校验；插件通过宿主能力访问，不直接穿透服务端目录。
- 不记录密钥或 Token 到计划、任务、日志或输出目录。

## 10. 输出与文件命名

- 内部生成素材继续使用 `ProductionAsset` 记录和内容寻址/任务目录，业务关联只使用稳定 Production ID。
- 用户可见的分段和成片遵循 `docs/projectNaming.md`：
  - 分段示例：`EP001_G01_镜01-03_片段.mp4`
  - 整集成片：`EP001_成片.mp4`
- 内部临时路径可以按任务 ID 隔离；导出到项目标准目录时必须生成人类可读名称和来源信息，不把 UUID 当作最终文件名。
- 最终成片登记为 `ProductionAsset`，保留：
  - `episodeVideoJobId`
  - 分段资产 ID 列表
  - 参考资产 ID 列表
  - `planHash`、`sourceHash`
  - 质量档、分辨率、时长和实际帧数

## 11. 实施阶段

### 阶段 1：统一长视频核心 + Tela 执行 + 工作台整集生成

- 扩展 Production schema 与兼容字段。
- 实现 `LongVideoPlan`、公共母参考/分段参考解析、硬切与连续分组、帧桶规划、连续性账本和分段缓存。
- 在核心中吸收 H3 导演台的关键设计：
  - 公共母参考与公共提示词；
  - 每段独有参考及稳定槽位编号；
  - 连续段上一段尾部锚点、前缀裁切；
  - 选择分段重跑与分段缓存。
- 增强 Tela 执行器：
  - 8 步质量档
  - 4 步加速档与 LoRA 就绪检查
  - `tela serve` 会话
  - 窗口、`:w` 分段参考、`--extend`
  - 4 步窗口安全参数
- 一个 `episodeVideoJob` 完成整集生成、拼接、恢复与运行时校验。
- 升级现有 `continuityStudio.vue`：公共母参考、分段参考、硬切/连续标记、8/4 步选择、一次派发与分段重试。
- 保留旧 `mode: continuity` 接口兼容。

### 阶段 2：画布长视频节点

- 新增 `packages/nodes/longVideoGenerationNode`。
- 接入 `masterRefs`、`segmentRefs`、`plan` 输入和 `video` 输出。
- 复用任务持久化、恢复、取消模式。
- 在画布节点菜单、空画布引导和节点搜索中注册；不改变现有 `videoGenerationNode` 的语义。

### 阶段 3：TikTok 流水线接入

- 在合并 `codex/tiktokDramaCenter` 后，为其增加宿主长视频能力调用。
- 用一次长视频任务替换插件内“逐镜生成 + FFmpeg 拼接视频”的阶段。
- 保留插件现有字幕、封面、合规资料和发行目录逻辑。
- 只有在长视频执行器就绪且任务成功时才把整集记为完成；失败时保留分段进度供重试。

## 12. 验收标准

本方案完成后，至少满足：

1. 在工作台选择一集 60 秒和 90 秒的短剧，绑定公共母参考与分段参考后，一次点击启动一个整集任务并得到最终 MP4。
2. 任务结果包含每个分段的实际提示词、参考绑定、生成参数、输出资产、时长和连续性报告。
3. 角色与场景母参考在整集复用，分段参考只作用于指定分段/窗口；超限或缺失时在派发前给出明确错误。
4. 硬切镜头不混入尾帧；连续段使用尾部锚点并裁掉前缀；长连续镜头能自动切换窗口生成。
5. 应用重启后任务能恢复，已完成分段不重跑；失败分段或人工选定分段可以单独重试。
6. Tela 8 步档正常运行；4 步档在 LoRA 就绪后可选，缺失时明确禁用；4 步窗口任务使用安全参数且结果可追溯。
7. 同一 `LongVideoPlan` 可以先按 4 步试片，再只对选定问题分段按 8 步重生成，最终拼接不重复或丢失片段。
8. 画布中通过“文本计划 + 公共母参考 + 分段参考 → 长视频生成节点”能产出同一类整集成片。
9. TikTok 插件能调用共享能力生成整集视频，并继续完成字幕与发行打包，不重复实现长视频调度。

## 13. 风险与约束

| 风险 | 处理 |
| --- | --- |
| 60 秒不是单次推理 | 明确分段/窗口架构，产品文案不宣称“一次模型直出 60 秒” |
| H3 导演台经验不等于可直接复用其 ComfyUI 节点 | 本期只吸收编排与连续性思路，统一由 SoloDrama 核心 + Tela 执行器实现，避免维护两套后端 |
| 8GB 显存和大量参考 | 派发前做预算与参考限额检查；使用 `tela serve` 复用权重；必要时降低分辨率或分组 |
| 4 步画质下降 | 默认 8 步；4 步仅作为加速档并允许目标机 A/B 后再用于最终成片 |
| LoRA 文件名或版本变化 | 通过配置项指定并显式校验，不静默切换 |
| 角色/场景仍可能漂移 | 使用公共母参考、分段参考、连续性账本、边界指标和人工抽检，不承诺绝对一致 |
| 延续锚点与 Tela 实际参数存在实现差异 | 阶段 1 先做 3 个连续段和 1 个长镜头的最小实机校验，固定 `--extend`/窗口参数后再扩展到整集 |
| Tela 许可证 | Tela 为 BUSL-1.1，按当前许可规则先确认部署与商业使用边界；不在代码仓库或镜像中打包其权重 |
| TikTok 分支尚未合并 | 先完成共享核心，再单独集成，避免把两个未验证分支混在一起 |
| 线上资源保护 | 不删除线上 OSS、数据库或已有素材；失败保留现场和可恢复进度 |

## 14. 已确认与待确认决策

**已确认：**

- 只做一套 SoloDrama 长视频处理方案；不并行开发 H3 导演台与 Tela 两套独立后端。
- 阶段 1 同时吸收 H3 导演台的分段编排经验与 Tela 的窗口、常驻推理和 4 步加速能力。

**待确认：**

1. “公共 mu 参考”按“公共母参考（角色/场景/道具/画风/音色母版）”理解，是否符合预期？
2. 默认采用 `8 步质量档`，`4 步` 作为显式加速档，是否同意？
3. 4 步 LoRA 上传到镜像 `models/loras/` 后是否沿用 `minimax_h3_fl2v_turbo_4step_v1.2_768p_comfyui_bf16.safetensors` 文件名，还是会在上传时改成其他名称？
4. TikTok 流水线是等核心完成后再合并现有 `codex/tiktokDramaCenter` 分支，还是先以独立适配器形式接入？
5. 画布长视频节点是否接受“文本计划 + 多图输入 + 分段引用编号”的交互方式，还是需要专门的逐段素材卡编辑面板？

## 15. 参考来源

- H3 导演台：[AIMixer/ComfyUI_MiniMaxH3_Director](https://github.com/AIMixer/ComfyUI_MiniMaxH3_Director)，commit `6aad6da`（2026-12-14）；主要参考 README 及 `director/h3_motion_context.py`、`director/segment_continuity.py`、`director/plan.py`。该项目仅作为设计参考，不作为本期独立运行时后端。
- Tela：<https://github.com/sfumato-ai/tela>，`docs/cli.md`、`skills/tela/tasks/minimax-h3/long-video.md`、`docs/refmod.md`，以及本机 `tela 0.5.20 render --help`。
- ONEDRAMA 本机资料：`D:\编程\ONEDRAMA\config\tela_onedrama4step.txt`、`docs\W12_TELA_SERVE.md`、`autodrama\providers\video\tela.py`、`autodrama\providers\video\tela_serve.py`。
- SoloDrama 现有实现：`apps/server/src/utils/production/episode.ts`、`apps/server/src/utils/tela/index.ts`、`packages/production/schema.ts`、`apps/web/src/pages/workspace/panels/production/continuityStudio.vue`、`packages/nodes/videoGenerationNode`。
- TikTok 流水线现有分支：`codex/tiktokDramaCenter`，`packages/tools/tiktokDramaCenter`。
