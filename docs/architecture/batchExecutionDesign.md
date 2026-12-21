# Batch Execution 批量任务系统诊断与设计（Phase 2.5）

> 基线分支：`codex/canvasBridge`
> 基线 HEAD：`bbd5afe`
> 设计分支：`codex/batchExecution`
> 状态：第一轮诊断与设计完成，未修改业务代码
> 约束：Production 是正式数据唯一权威来源；批量执行状态不能代替 Take 采用、审批或交付状态。

## 1. 结论摘要

当前工作台无法真正提交批量任务，不是单一前端缺一个“多选”控件，而是三层限制叠加：

1. **前端交互层**：大部分页面只保存一个 `selectedEpisodeId`、`selectedShotId` 或 `selectedEntityId`；资产页虽有复选框，但最终仍在浏览器中 `for` 循环调用单项生成接口。
2. **HTTP API 层**：生产生成入口都按一个 `targetType + targetId` 接收、校验和写入；没有批量提交、父子关系、批次并发数、批次取消、批次重试和批次成本汇总接口。
3. **服务端执行层**：没有一个持久化的 Batch Orchestrator。现有 `mediaTasks` 解决的是单条媒体任务的提交、检查点、恢复和扣费；`GenerationJob`、`ShotTake`、`EpisodeVideoJob` 解决的是 Production 实体状态；整集和长视频执行器又各自保有内存 `activeJobs`、轮询恢复和独立循环。它们可以复用为执行适配器，但都不是通用批量调度器。

因此，Phase 2.5 应该新增“批次记录与编排层”，而不是新增一套媒体生成系统，也不应让前端循环调用 `/api/production/generation/start` 冒充批量任务。

---

## 2. 当前实际根因诊断

### 2.1 工作台前端限制

#### `apps/web/src/pages/studio/studioWorkbench.vue` / `shortDramaWorkbench.vue`

- `studioWorkbench.vue` 根据项目类型分派 `shortDramaWorkbench.vue` 或 `comicStudioWorkbench.vue`。
- `shortDramaWorkbench.vue` 把工作台主体委托给 `productionPanel.vue`，任务中心只作为右侧抽屉挂载。
- 这两层本身不负责多选或批量提交，真正限制在 `productionPanel.vue` 及其子面板。

#### `apps/web/src/pages/workspace/panels/production/productionPanel.vue`

当前状态以单对象为中心：

- `selectedShotId`、`selectedShotContext`、`selectedScene`、`selectedEntityId` 等均维护单个当前对象。
- 分集/场景/镜头列表的点击语义是“切换当前选中对象”，没有供批量提交使用的稳定多选集合。
- 素材页 `assetOverview.vue` 已有复选框和“生成已选 N”按钮，但它发出的 `generateSelectedAssets(items)` 仍是：

```text
点击一次生成
→ for (const item of items)
→ POST /api/production/generation/start（每次一个 targetId）
→ 每次再 GET /api/production/get 刷新整份文档
→ 下一个 item 再调用
```

现有“批量”函数均表现为前端串行循环：

- `generateSelectedAssets()`：逐个资产调用 `startGeneration()`。
- `generateMissingAssets()`：生成缺失参考图列表后交给 `generateSelectedAssets()` 循环。
- `batchStoryboards()`：遍历镜头，逐个请求 `/api/production/generation/start`，每项后重新拉取 Production。
- `batchShotVideos()`：按前端分组遍历，逐个请求 `/api/production/generation/start`，每项后重新拉取 Production。
- `generateMissingVideoPrompts()`：遍历提示词组，逐个调用 `/api/production/shot/optimizePrompt`。
- `runOneClickGeneration()`：依次调用资产、提示词、分镜三个前端循环。

这些循环只带来“按钮上看起来能批量”的体验，不提供：

- 一个稳定的父任务 ID；
- 服务端统一的参数快照和任务拆解；
- 批次级并发限制和队列；
- 一个子任务失败不影响其他任务；
- 失败项独立重试和批次恢复；
- 批次级估算成本/实际成本；
- 单次提交的幂等性；
- 一次 Production 修订内创建全部子记录。

#### `apps/web/src/pages/studio/comicStudioWorkbench.vue`

同样以单个 `selectedEpisodeId`、`selectedShotId` 和单个生成按钮为主；`startGeneration()`、`generateComicPanel()`、`generateComicVoice()` 等直接调用单项 `/api/production/generation/start`。没有批次输入结构。

#### `apps/web/src/pages/studio/studioTaskCenter.vue`

现状是可复用的**任务展示投影**，不是批量队列：

- 只读取 `/api/ai/media/tasks/list` 的媒体任务、Production 的 `generationJobs` 和技能运行文件。
- 不读取 `episodeVideoJobs` 的父子/分段任务结构。
- 只投影 `generationJobs`，没有把 `ShotTake`、`EpisodeVideoJob`、批次关系统一显示。
- 展示的状态来自 `studioTasks.ts` 的纯投影，支持单任务取消和媒体任务重试，但没有批次、子项、汇总进度、批次级取消/重试和成本汇总。
- `canRetry` 对 Production job 固定为 `false`，不能作为批量失败恢复入口。
- 没有批次级 `requestId` 或父子任务记录，无法防止用户在 Task Center 重复重试造成重复生成和重复扣费。

### 2.2 当前服务端生成入口与调用链

#### 入口 A：Production 单目标生成

```text
工作台 / Agent / Practice 工具
→ POST /api/production/generation/start
→ routes/production/generation/start.ts
→ utils/production/pipeline.ts::startProductionGeneration(cwd, expectedRevision, input, owner)
→ loadProduction() 校验 revision
→ 校验单个 target
→ mutateProduction(..., "generation:start")
   ├─ targetType === "shot"：向单个 Shot 增加一个 ShotTake（status=generating, executionStatus=generating）
   └─ 其他 target：向 document.generationJobs 增加一个 ProductionGenerationJob
→ utils/media/tasks.ts::start(cwd, taskId, mediaType, request, attachment, owner)
→ mediaTasks.launch() → 异步执行供应商请求
→ 客户端轮询 POST /api/production/generation/status
→ syncProductionGeneration() 批量扫描当前 generating 的 Take/Job 和 media status
→ 再整份 mutateProduction 同步结果
```

事实：

- 输入只能包含一个 `targetId`。
- 每次 start 都会产生一个随机 `itemId` 和一个随机 `taskId`。
- `expectedRevision` 是单个提交的 CAS 输入；批量并行提交相同 revision 时，最多一个成功，其余收到 409。
- 没有 `batchId`、`batchItemId`、批次并发数或批次级状态。
- 成功后的 `ShotTake` 默认 `selected:false`，不会自动成为正式 Take；结果同步会更新输出，但不自动选中，符合 Phase 1/2 保护原则。

#### 入口 B：整集逐镜生成

```text
POST /api/production/episode/start
→ utils/production/episode.ts::startEpisodeVideoGeneration()
→ mode === "longVideo" → startLongVideoEpisode()
→ 否则创建一个 ProductionEpisodeVideoJob（segments 为每个镜头）
→ void runEpisodeJob()
→ 对 segments 串行循环：
   → startProductionGeneration() 生成单个 Shot Take
   → waitMediaTask()
   → syncProductionGeneration()
   → selectProductionTake() 选中该 Take
   → 更新 segment 状态
→ 所有 segment 后再拼接整集
```

特点与风险：

- 它是一个“分集内半批量”执行器，但父级是 `ProductionEpisodeVideoJob`，不是通用 `BatchJob`。
- segment 串行执行，任一异常进入整个 job 的 catch，任务整体标为 failed，不能把每段作为独立失败项继续执行。
- 执行循环会调用 `selectProductionTake()` 自动选中 Take；这与 Phase 2.5 “批量完成不代表正式采用、不得自动选择所有 Take、不得覆盖人工时间轴”的目标冲突。新增批量路径不得复用这条自动选中语义。
- `activeJobs` 是进程内 `Set`，没有持久租约；进程重启后的恢复依赖后续调用 `episode/status` 懒触发。

#### 入口 C：长视频整集生成

```text
POST /api/production/episode/start (mode=longVideo)
 或 POST /api/ai/media/longVideo/start（画布长视频）
→ longVideo/executor.ts::startLongVideoEpisode() / longVideo/canvas.ts
→ 创建 ProductionEpisodeVideoJob 或画布 longVideo job
→ void runLongVideoJob() / runCanvasLongVideoJob()
→ runExclusiveLocalGpu() 串行整批
→ 逐 segment 生成、提取连续性上下文、登记输出、拼接
```

特点：

- 具备 segment 级 `queued/running/completed/failed/cancelled` 和 `planSnapshot`，是值得复用的分段计划思想。
- `activeJobs` 是进程内 Map；GPU 执行通过 `gpuLease.ts` 的进程内 Promise 队列串行。
- 状态恢复依赖 `getEpisodeVideoStatus()` 或长视频 status 再次调用 `resumeLongVideoJobIfNeeded()`。
- 与普通媒体任务不是同一个调度器，也没有统一父任务、批次并发或 Task Center 子项视图。

#### 入口 D：Canvas / Agent / 通用媒体生成

```text
Canvas 节点 / Agent 工具 / 通用媒体接口
→ POST /api/ai/media/generate
→ routes/ai/media/generate.ts
→ u.mediaTasks.start()（多租户模型网关开启或带 taskId 时）
   或 u.mediaGeneration.generateMedia()（未开启模型网关时直接流式生成）
→ POST /api/ai/media/tasks/status / cancel / retry
```

特点：

- `mediaTasks.start()` 支持持久 taskId、检查点、供应商任务恢复、取消和单独重试。
- 多租户关闭时，Agent 的 `generate()` 直接调用 `generateMedia()`，不进入 `mediaTasks`，Task Center 看不到也没有持久恢复记录。
- 这些入口没有 Production 目标，不能直接产生正式 Take、GenerationJob 或 BatchItem 关系；需要由批量适配器决定是否登记为 Production 输出。

#### 入口 E：Agent Production 工具与长视频节点

- `packages/tools/productionPipeline/src/index.ts` 的 `startProductionGeneration` 最终仍调用 `startProductionGeneration` 单目标 API。
- 画布长视频节点调用 `/api/ai/media/longVideo/start`。
- 节点侧 `generationState.generate()` 属于 Canvas 媒体实验，不自动成为 Production 正式数据。

### 2.3 现有任务基础设施可复用能力

#### `apps/server/src/utils/media/tasks.ts`

可复用的能力：

- 以 `taskId` 为键的持久任务记录，存放在隔离的 `mediaTasks/workspace<hash>/task<uuid>.json`。
- `locked(key, action)` 对单任务操作串行化，`writeAtomic` 写任务记录。
- `MediaGenerationCheckpoint`：`submissionState`、`providerData`、`assets`、`assetCount`、`files`。
- `start()/status()/cancel()/retry()/wait()`。
- `resume` 和 `resume_task`：只在有可恢复凭据时继续，不重新提交已确认的任务。
- `activeCount` 全局并发保护（最多 1000），但这是安全上限，不是批次并发调度。
- `prepareCharge()` / `settleCharge()` / `releaseCharge()`：
  - 使用模型网关按 `taskId` 作为 `requestId` 做预占。
  - 以价格快照和实际用量结算。
  - 失败时区分 `notSubmitted`、`failed`、`cancelled`、`pendingReview`。
  - 供应商已接单但结果未知时保留预占，不能自动退款或自动重提。

限制：

- 不维护 BatchJob/BatchItem，不知道批次并发数、批次取消和批次整体进度。
- `start()` 会立即 `launch()`；不能先为批次所有子任务统一预占费用，再统一开始执行。
- 幂等键是单一 `taskId + request`；每次单目标生产生成都会创建新的随机 `taskId`，所以重复点击不会被识别为同一批次请求。
- 内存 `tasks`/`operations`/`activeCount` 只在当前进程一致；多实例需要共享任务状态和租约。

#### `packages/production/schema.ts`

现有 Production 类型：

- `ProductionGenerationJob`：`id/taskId/kind/mediaType/targetId/variantId/providerId/modelId/status/executionStatus/assetId/error/createdAt/updatedAt`。
- `ShotTake`：挂在 `Shot.takes` 下，包含 `taskId/status/executionStatus/selected/outputAssetId/...`。
- `ProductionEpisodeVideoJob`：`episodeId/mode/status/providerId/modelId/planSnapshot/segments/outputAssetId/...`。
- `ProductionEpisodeVideoSegment`：`shotId/index/status/taskId/takeId/assetId/error/...`。

复用结论：

- `ProductionGenerationJob` 可以继续表示“非 Shot 目标”的 Production 侧子结果。
- `ShotTake` 必须继续表示 Shot 目标，不应硬塞进 `GenerationJob`（两者输出、选择、时间轴语义不同）。
- `EpisodeVideoJob` 和 `segment` 继续表示分集/长视频专用计划与分段，不复制其计划逻辑。
- 不再新建第二套 `BatchMediaTask`；BatchItem 本身只保存批次引用和汇总，真实执行 taskId 统一指向 `mediaTasks`。
- 建议父任务及子项通过可选 `batchId`/`batchItemId` 关联现有 Production 记录，但状态仍由原实体和 media task 驱动。

#### `store.ts` 的 revision、CAS、文件锁与原子写入

- `loadProduction()` 读取并解析完整文档；缺失时创建空文档。
- `saveProduction()`：
  - 校验 `parsed.revision === expectedRevision`；
  - `lockWorkspaceFiles([productionPath])`；
  - 重新读取当前文档并再次校验 revision；
  - 生成历史快照，正文外置，使用 `writeWorkspaceFile`（底层 `writeAtomic`）写正文和索引；
  - revision 递增 1。
- `mutateProduction()` 在内存中变更后调用 `saveProduction()`。

因此：

- 多个独立 start 并行调用相同 `expectedRevision` 必然产生 409；单线程串行循环则产生 N 次完整 Production 写入、N 次历史快照和可能的 UI 刷新风暴。
- 批量提交不能在后端直接复用“N 次 start”；必须先交验证生成一个批次计划，再在一次 `mutateProduction` 中创建所有 Production 子记录，再用无锁的短状态更新/重试更新子项。
- 不能在等待供应商返回期间持有 Production 文件锁。
- Production 文件是权威数据；Batch 记录若独立存储，必须有可恢复的批次提交顺序和幂等机制。

### 2.4 重复提交与重复扣费判断

当前重复提交路径：

1. 用户双击/网络重试 `/api/production/generation/start`：服务端每次生成新的 `taskId` 和 `itemId`，创建新的 Take/GenerationJob，再调用 `mediaTasks.start()`；同一用户重复请求会创建新的媒体任务，模型网关按新 taskId 预占并可能扣费。
2. 历史前端单次循环中每个 item 后 `GET /api/production/get`，通常串行成功；若第 N 项开始失败，前面的任务已经创建并扣费，没有父任务可用，也无法从任务中心重试剩余项。
3. `mediaTasks.retry()` 对失败任务创建新的 `taskId`，这是设计上的新尝试；若没有批次 Item attempt 记录，旧失败和新尝试无法被聚合成一个“批次中的第 N 项”。
4. 同一 `mediaTasks` taskId 再次 `start()` 会进行请求序列化比较并复用已有任务/扣费，但 Production 生成入口从不复用 taskId。
5. 整集任务有“同一分集已有 running/queued job”检查，能阻挡部分并发重复提交；但该检查依赖 Production revision CAS，失败返回 409，不等于批次级幂等键。
6. `modelGateway` 的 `requestId` 幂等只能保护同一 taskId 的重复提交，不能保护不同随机 taskId 的用户重复提交。

结论：当前存在“重复生成/重复扣费”风险，Phase 2.5 必须在 BatchItem 的 attempt 层引入稳定的请求幂等键，并继续使用现有 wallet requestId 幂等。

---

## 3. 架构决策

### 3.1 推荐分工

| 层 | 职责 | 不负责 |
|---|---|---|
| 工作台 | 多选对象、配置共用参数、展示预览/冲突/估算、一次提交、显示批次概览 | 计算正式状态、循环调用单项 API、修改确认/Take |
| Batch Planner | 目标校验、依赖校验、参数快照、差异/冲突、费用预估输入、幂等计划 hash | 启动模型、直接写 Production |
| Batch Orchestrator | 创建 BatchJob/BatchItem、拆解依赖、持久化、并发/队列、父状态派生、取消/重试/恢复 | 决定作品采用、审批 |
| Batch Worker | 领取子项租约、调用 Execution Adapter、写短期租约状态 | 直接持有长事务或覆盖 Production |
| Execution Adapter | 复用 `mediaTasks` / `ProductionGenerationJob` / `ShotTake` / `EpisodeVideoJob` | 维护独立批次队列 |
| Production Store | 权威实体、revision、CAS、快照、锁和原子写入 | 维护模型供应商生命周期 |
| Task Center | 显示父子进度、子项错误、成本、执行取消/重试入口 | 替代 Production 审批或自动选 Take |

### 3.2 为什么复用现有媒体任务，而不是再造一套

`mediaTasks` 已经具备单任务最关键的能力：持久 taskId、提交状态、供应商恢复凭据、输出文件检查点、取消、单任务钱包预占与结算。Batch 系统缺的是“多个任务的父级编排”，不是“再写一份供应商生成器”。

因此新系统只新增：

- `BatchJob` / `BatchItem` / `BatchItemAttempt` 记录；
- 批次计划、幂等、依赖、父状态派生和调度器；
- 对现有 `mediaTasks` 的适配与批量预检；
- 对 `GenerationJob` / `ShotTake` / `EpisodeVideoJob` 的引用和结果映射。

不新增第二批模型供应商调用框架、不新增第二个钱包账本、不把 BatchItem 变成正式 Take。

---

## 4. BatchJob / BatchItem 数据模型

推荐把批次运行时类型放在 `packages/production/batch.ts`（共享 Zod schema/类型），把文件/数据库持久化放在 `apps/server/src/utils/production/batch/store.ts`。Batch 记录不写入 `production.json` 的主业务数组，避免高频子任务状态反复生成 Production revision 和历史快照。Production 仍保存正式对象，Batch 只保存执行索引、快照、成本和操作结果。

### 4.1 BatchJob

```ts
type BatchJob = {
  schemaVersion: 1;
  batchId: string;                  // UUID，服务端生成，不接受客户端伪造
  projectId: string;                // ProductionDocument.id，服务端从 workspace 解析
  tenantId: string | null;          // 服务端认证/租户上下文；当前 AuthIdentity 无 tenantId 时必须为 null，不可信客户端值
  workspaceKey?: string;            // 本地模式的规范化工作区身份；不保存绝对路径作为授权凭据
  operationType: "write" | "mediaGeneration";
  generationType?:                       // operationType=mediaGeneration 时
    | "shotVideo"
    | "shotImage"
    | "assetReference"
    | "storyboard"
    | "storyboardSheet"
    | "comicPanelImage"
    | "voice"
    | "voiceDesign"
    | "videoDubbing"
    | "music"
    | "sfx"
    | "episodeVideo"
    | "longVideo"
    | "canvasMedia";
  requestId: string;                // 项目内幂等键，唯一
  planHash: string;                 // 规范化计划内容 hash
  status: "queued" | "running" | "completed" | "failed" | "cancelled" | "interrupted" | "timeout"; // 服务端派生
  total: number;
  queued: number;
  running: number;
  succeeded: number;
  failed: number;
  cancelled: number;
  interrupted: number;
  timeout: number;
  concurrency: number;              // 1..服务端上限
  progress: number;                 // 0..1，服务端派生；terminal/total
  cancelRequested: boolean;          // 取消请求标记，不等于外部任务已停止
  costEstimate: BatchCostSummary | null;
  costActual: BatchCostSummary | null;
  createdBy: string;                // 认证身份 ID；本地独立模式可为 "local"
  createdAt: number;
  updatedAt: number;
  startedAt?: number;
  completedAt?: number;
  revision: number;                 // BatchStore CAS 修订；不是 Production revision
};
```

`BatchCostSummary` 不保存单个浮点数，沿用钱包的十进制定额字符串和币种：

```ts
type BatchCostSummary = {
  byCurrency: {
    [currency: "CNY" | "USD"]?: {
      estimated: string;       // 来自 quote
      reserved: string;        // 预占中
      settled: string;         // 实际已结算
      released: string;        // 已释放
      pendingReview: string;   // 供应商已接单但状态/交付未知
      unknownCount: number;    // 不得把未知成本写成 0
    };
  };
};
```

解释：

- `costEstimate` 是提交前/提交时的预估价，`costActual` 是已完成结算和待核对的状态汇总。
- 父级不把 `reserved` 当 `actual`；`failed` 且 `notSubmitted` 的释放不记为实际成本。
- 如果 `costLimit` 不在本阶段执行，必须显式标记 `budgetEnforcement: "unavailable"`，不能假装限额生效。

### 4.2 BatchItem

```ts
type BatchItem = {
  itemId: string;                   // 服务端稳定 UUID；同一 requestId 重放不变
  batchId: string;
  index: number;                    // 确定性执行顺序
  targetType: "episode" | "scene" | "shot" | "asset" | "character" | "location" | "prop" | "comicPanel" | "comicVoice" | "productionDocument" | "canvasNode";
  targetEntityId: string;
  targetRevision?: number;          // 稳定目标快照 revision
  inputSnapshot: BatchItemInputSnapshot;
  inputSnapshotHash: string;
  executionStatus: "queued" | "generating" | "completed" | "failed" | "cancelled" | "interrupted" | "timeout";
  generationKind?: "generationJob" | "shotTake" | "episodeVideoJob" | "canvasMedia" | "none";
  generationJobId?: string;         // ProductionGenerationJob.id（适用于非 Shot 目标）
  takeId?: string;                  // ShotTake.id（适用于 Shot 目标）
  episodeVideoJobId?: string;       // 分集/长视频复用
  mediaTaskId?: string;             // 当前尝试的 mediaTasks taskId
  outputAssetId?: string;           // 第一输出，兼容要求
  outputAssetIds?: string[];
  retryCount: number;
  currentAttemptId?: string;
  error?: string;
  costActual?: BatchItemCost;
  chargeStatus?: "none" | "reserved" | "settled" | "released" | "pendingReview" | "unknown";
  dependsOn?: string[];             // 依赖的 itemId；如连续性分段
  leaseOwner?: string;              // 仅监控/运行态；持久租约用于恢复
  leaseExpiresAt?: number;
  createdAt: number;
  updatedAt: number;
  completedAt?: number;
  attempts: BatchItemAttempt[];     // 追加式历史，最多有界保留
};

type BatchItemInputSnapshot = {
  schemaVersion: 1;
  targetType: string;
  targetEntityId: string;
  targetRevision?: number;
  providerId?: string;
  modelId?: string;
  mediaType?: "image" | "video" | "audio";
  prompt?: string;
  negativePrompt?: string;
  referenceAssetIds?: string[];
  referenceAssetHashes?: string[];
  parameters?: Record<string, unknown>; // 规范化生成参数，不放 API Key/秘密
  multiple?: number;
  sourceRevision: number;
  targetHash?: string;              // 目标当前内容 Hash，用于提交后冲突检测
  operationData?: Record<string, unknown>; // write 模式的受控业务输入
};
```

### 4.3 BatchItemAttempt

每次重试都追加一条，旧尝试不覆盖：

```ts
type BatchItemAttempt = {
  attemptId: string;                 // UUID，稳定关联 taskId/walletRequestId
  attemptNo: number;                 // 从 1 开始
  taskId: string;                    // mediaTasks 的持久 taskId
  walletRequestId: string;           // 与 taskId 相同的幂等计费请求 ID
  state: "queued" | "running" | "succeeded" | "failed" | "cancelled" | "interrupted" | "timeout";
  submissionState?: "submitting" | "submitted" | "accepted" | "unknown";
  outputAssetId?: string;
  costActual?: BatchItemCost;
  error?: string;
  startedAt?: number;
  completedAt?: number;
  leaseOwner?: string;
  leaseExpiresAt?: number;
};
```

### 4.4 兼容扩展

建议在现有 Production schema 中只增加可选关联字段，不提升 `schemaVersion`：

- `ProductionGenerationJob`：`batchId?`、`batchItemId?`
- `ShotTake`：`batchId?`、`batchItemId?`
- `ProductionEpisodeVideoJob`：`batchId?`、`batchItemId?`

旧文档缺失这些字段时仍按原逻辑读取。BatchStore 中的 `generationJobId`/`takeId` 仍必须存在，不能仅依赖 Production 里的可选反向字段。

---

## 5. 状态模型与派生规则

状态枚举沿用 Phase 1：

```text
queued | generating | completed | failed | cancelled | interrupted | timeout
```

映射规则：

- BatchItem 的 `queued` 对应未领取/未提交。
- BatchItem 的 `generating` 对应服务端已执行或已领取租约、正在调用媒体任务/执行器。
- `completed` 表示子项输出已登记且无执行错误，**不表示 Take 已被采用**。
- `cancelled` 表示明确取消且没有未确认的供应商提交；若供应商已接单但未知，使用 `interrupted`/`timeout` 并保留预占。
- `interrupted` 表示进程/任务中断，或供应商提交状态未知需要核对。
- `timeout` 表示明确超过超时阈值；不自动等同于未扣费。

### 父状态纯派生

父任务状态由服务端从子项集合派生，前端不得通过写接口覆盖：

1. 若存在 `queued` 或 `generating` 子项：
   - 有 `generating`：父状态 `running`
   - 否则：父状态 `queued`
2. 所有子项为终态：
   - 存在 `failed`/`timeout`/`interrupted` 且无未完成项：父状态 `failed`（具体异常计数保留在 `timeout`/`interrupted` 字段）
   - 否则若存在 `cancelled`：父状态 `cancelled`
   - 否则全部 `completed`：父状态 `completed`
3. `cancelRequested=true` 时：
   - 仍有 `generating`：父状态 `running`，同时 `cancelRequested` 展示“正在取消”
   - 已无 `generating`/`queued`：按终态聚合，不把已完成子项改为失败
4. `progress = 终态子项数 / total`；成功数独立显示，不能用 `progress=1` 暗示全部成功。

BatchItem 合法转移：

```text
queued → generating → completed | failed | cancelled | interrupted | timeout
queued → cancelled
generating → cancelled（确认停止）
generating → interrupted（进程中断/恢复待核对）
generating → timeout
failed/cancelled/timeout/interrupted → queued（仅显式 retry 创建新 attempt）
```

禁止：

- 前端直接 PUT `status`、`succeeded`、`failed`、`progress`。
- 子项未完成时由前端将父任务写成完成。
- 把父任务完成当作 Take 采用、审批通过或最终导出通过。
- 生成完成后批量把 `selectedTakeId`、`selected` 或 timeline 改成某种状态。

---

## 6. 两种批量模式

### 6.1 A：批量数据写入

#### 范围

MVP 首批支持：

- 批量导入多集剧本；
- 一次创建多个角色、场景或道具；
- 批量导入多组非 Canvas 分镜和镜头数据；
- Canvas 来源通过 Phase 2 `CanvasBridge` 的批量 Preview/Import 计划进入，不绕过 Bridge。

#### 预览/差异

`POST /api/production/batch/preview` 返回：

```ts
type BatchWritePlan = {
  operationType: "write";
  planHash: string;
  sourceRevision: number;
  summary: { total; create; update; unchanged; conflict; invalid };
  items: Array<{
    itemId?: string;
    targetType: string;
    targetId?: string;
    action: "create" | "update" | "unchanged" | "conflict" | "invalid";
    changes: string[];
    conflict?: { reason: string; existingRevision?: number; existingConfirmed?: boolean };
    error?: string;
  }>;
};
```

校验至少包括：

- Zod/shape 校验、名称重复、ID 引用完整、父级引用存在；
- `resolveWorkspacePath` 路径边界、符号链接、绝对路径和 `..` 拒绝；
- 所有目标 revision 与目标内容 Hash；
- 已确认实体/人工编辑保护：默认不允许覆盖 `confirmed=true` 或人工锁定内容，冲突必须显式处理；
- Canvas 来源必须调用 `CanvasBridge` 的 Diff/身份规则，不允许直接读取并写入 `confirmed:true`；
- 所有项目必须属于当前 workspace/project，禁止跨项目引用；
- 限制批次条目数、快照大小和请求体大小。

#### 应用

`POST /api/production/batch/apply`：

1. 使用 `requestId + planHash + expectedRevision` 幂等校验。
2. 服务端重新计算计划，不能信任客户端回传的 `planHash` 或客户端计算结果。
3. 在**一次** `mutateProduction()` 中应用所有 create/update/unchanged，复用 CAS、文件锁、历史快照和外置内容写入。
4. 任一 invalid/未解决 conflict 时不提交，Production 不产生半套数据。
5. 更新只允许非确认字段；新建业务对象 `confirmed:false`，不会被批量层自动确认。
6. 生成 `BatchJob` 执行记录（`operationType:"write"`）；成功时所有 item 为 `completed`，父状态 `completed`。写入型任务通常无供应商费用，`costActual` 为空/0，但保留成本接口。

注意：如果写入操作必须同时修改多个独立持久文件（例如多个 Canvas JSON），不能宣称单文件系统事务；必须按 Phase 2 CanvasBridge 的两阶段恢复原则处理并记录 pending binding；MVP 优先把批量写入限定为 Production 单文档原子提交，Canvas 批量导入以 Bridge 计划在同一次 Production mutation 中提交，不自动发布多个 Canvas 文件。

### 6.2 B：批量媒体生成

#### 范围

MVP 支持：

- 多镜头视频生成；
- 多素材参考图/变体生成；
- 多分镜图/分镜总图生成；
- 多漫画画格图片/配音；
- 多镜头配音、音乐、音效；
- 多分集逐镜生成可作为一个 `episodeVideo` 批次，分集/分段作为子项或子项内执行计划；
- 长视频节点/整集长视频作为 `longVideo` 批次适配器，不另建长视频执行器。

不把“整集自动选中 Take”带入批量路径。

#### 计划与依赖

提交前服务端必须把用户选择转换为确定性计划：

- 共享参数只保存一次在 BatchJob 的 `planSnapshot`/`commonInput`，每个 BatchItem 保存不可变的 `inputSnapshot`；
- 同一输入组的 HappyWan 多镜合生、分镜组、连续性 `continue` 关系必须由服务端转换为一组子项和 `dependsOn`，不能由前端分组后随意循环；
- 依赖链中的子项按依赖顺序执行；失败依赖可让依赖项成为 `failed`（错误码 `DEPENDENCY_FAILED`）且不调用供应商，避免无意义费用；
- 目标必须仍存在、revision/内容 Hash 未变化，否则提交 409 或条目标记冲突。

#### 提交与执行

```text
工作台多选
→ Batch Planner 预览/生成计划
→ Batch Orchestrator 创建 BatchJob + BatchItem（相同 requestId 幂等）
→ 初次 Production mutation 为所有需要留痕的 ShotTake/GenerationJob/EpisodeVideoJob 建立 queued 记录
→ BatchStore 持久化父子记录
→ Worker 按 parent.concurrency 和依赖领取 queued 子项
→ 调用 mediaTasks / 现有适配器（不直接暴露供应商逻辑）
→ 子项更新独立执行状态、输出资产、错误和成本
→ 父状态由服务端派生并返回 Task Center
```

每个子项相互独立：

- 一个子项失败只更新该 item 的 `executionStatus/error/chargeStatus`；其他已运行子项继续运行。
- 队列中尚未出队的项可以取消为 `cancelled`，不产生供应商调用或预占。
- 重试只针对失败/超时/可确认未提交的子项；`submissionState=accepted/unknown` 的项必须先走恢复/核对，不得直接重新提交。
- 生成成功只登记 Asset/Take/Job 输出；不自动选择 Take、不重建人工时间轴、不改变 `confirmed` 人工审批。

#### 并发、取消和依赖

- 父 `concurrency` 限制同一批同时处于 `generating` 的子项数。
- 服务端还要有全局并发上限、供应商/模型/GPU 资源和 `runExclusiveLocalGpu` 约束；取 `min(parent.concurrency, globalLimit, resourceLimit)`。
- 连续性依赖永远串行，且上下文输出必须来自同一 attempt；重试依赖项时下游旧 attempt 不得静默复用失效输出。
- 取消先设置 `cancelRequested=true`，Worker 停止领取新项；运行中的项调用 `mediaTasks.cancel`/执行器取消并等待明确结果；已完成项不回滚、不删除。

---

## 7. API 设计

所有路由沿用现有 `validateFields`、`assertAppRequest`、`resolveWorkspace` 和 `requestIdentity(req)`，不接收客户端伪造的 tenantId/userId/projectId。路由一接口一文件，新增后运行 `bun run routes`。

### 7.1 预览

```text
POST /api/production/batch/preview
{
  "directory": "...",
  "expectedRevision": 12,
  "operationType": "write" | "mediaGeneration",
  "generationType": "shotVideo" | "assetReference" | ...,
  "targets": [
    { "targetType": "shot", "targetId": "..." },
    { "targetType": "shot", "targetId": "..." }
  ],
  "commonParameters": { "providerId": "...", "modelId": "...", "duration": 5 },
  "concurrency": 2,
  "costLimit": { "currency": "CNY", "amount": "10.00" }
}
```

返回 `BatchPlan`，包含逐项 `create/update/conflict/invalid`、输入快照 hash、依赖、每组费用估算和 `planHash`；只读，不创建 Production 或媒体任务。

### 7.2 提交

```text
POST /api/production/batch/submit
```

请求体必须包含：

- `directory`、`expectedRevision`；
- `operationType`、`generationType`、`targets` 或受控写入 payload；
- `commonParameters`；
- `concurrency`（1..上限）；
- `planHash`（预览 hash，服务端重新计算）；
- `requestId`（项目内幂等键，UUID/长度限制）；
- 可选 `costLimit`（Phase 3 预算接口未就绪时返回显式 `BATCH_BUDGET_UNAVAILABLE`，不得静默忽略）。

返回 `BatchJob` 摘要（HTTP 200 或 202，保持统一响应 `{code,data,message}`）；重复 `requestId` 且 payload 相同直接返回原 BatchJob。

### 7.3 查询、取消、重试

```text
GET  /api/production/batch/get?directory=...&batchId=...   // 父 + 分页子项
GET  /api/production/batch/list?directory=...&limit=...    // 项目批次列表
POST /api/production/batch/cancel                          // batchId, itemIds?, expectedBatchRevision
POST /api/production/batch/retry                           // batchId, itemIds?, expectedBatchRevision, requestId
```

- 查询只读，不触发任何供应商执行。
- 取消/重试使用 BatchStore revision CAS，不覆盖 Production revision。
- `retry` 只允许满足状态策略的项，返回新建 attempt 和预计预占/释放信息。
- 列表默认按 `updatedAt desc` 分页，不让前端为了汇总拉取全部子任务。

### 7.4 旧 API 保留

- `/api/production/generation/start`、`/generation/status`、`/generation/cancel` 保留兼容。
- `/api/production/episode/start/status/retry/cancel` 保留兼容。
- `/api/ai/media/generate`、`/api/ai/media/tasks/*`、`/api/ai/media/longVideo/*` 保留兼容。
- 旧单项目入口在后续实现中逐步委托给同一个 `BatchExecutionService` 的单项包装，不复制 batch 的状态机。
- 旧 Production 数据和旧媒体任务 JSON 不迁移、不删除。

---

## 8. 并发、幂等与恢复机制

### 8.1 持久化与锁

推荐分层：

1. **Production 正式数据**：仍由 `production.json` + `mutateProduction/saveProduction` 管理。
2. **Batch 运行数据**：`BatchStore` 管理 `BatchJob/BatchItem/BatchItemAttempt`；MVP 使用工作区 `.solodrama/batch/<batchId>.json` + 项目内 requestId index，使用 `lockWorkspaceFiles` 和 `writeAtomic`；接口为未来数据库/ORM 保留实现。
3. **Single media task**：继续由 `mediaTasks` 的 workspace 隔离任务文件管理。

BatchStore 必须提供：

- `get(batchId)` / `list(projectId)`；
- `createIfAbsent(requestId, payloadHash, draft)`；
- `updateWithRevision(batchId, expectedRevision, mutate)`；
- `claimNext(workerId, now)`（带租约）；
- `renewLease(itemId, owner, expiresAt)`；
- `finishAttempt(...)` / `requestCancel(...)`。

未来多实例不要把本地 JSON 文件锁当分布式锁；SQL 实现应使用数据库条件更新/租约/`SKIP LOCKED` 等价事务，保持相同 BatchStore 语义。

### 8.2 提交阶段的原子边界

提交分三步，明确每步可恢复点：

1. **校验与快照**：读取 Production，按 `expectedRevision` 校验所有目标，生成 `planHash` 和 `inputSnapshot`；不写模型、不发请求。
2. **建立运行记录**：
   - BatchStore 用 `requestId` 幂等创建 `BatchJob` 和 `queued` items；
   - 对需要 Production 留痕的项，在一次 `mutateProduction` 中创建所有 `queued` `GenerationJob`/`ShotTake`/`EpisodeVideoJob` 子记录；
   - 若 Production CAS 失败，整个批次不进入执行队列，释放已有 Batch 记录或标记为失败；重试同 requestId 继续。
3. **启动 Worker**：只领取已持久化且 Production 引用有效的 `queued` item；禁止在第一步或 HTTP handler 中直接发供应商请求。

写入型批次不需要 Worker 和媒体任务；在一次 `mutateProduction` 成功后，把 Batch 记录直接标记为 completed。

### 8.3 子项执行、恢复和失败窗口

执行项时：

1. Worker 在 BatchStore 原子领取 `queued` 项，写 `leaseOwner/leaseExpiresAt`，状态置 `generating`。
2. 用稳定 `batchItemAttemptId` 推导 media taskId；为 attempt 做一次费用预检/预占。
3. 调用 `mediaTasks.start()` 或现有 Production adapter；调用时只在短临界区更新 Production 子记录状态，不持文件锁等待模型。
4. 轮询/收到任务结果后：
   - 先让 `mediaTasks` 保存结果文件和计费结算；
   - 再以最新 revision + CAS 重试更新 Production 输出；
   - 最后写 BatchItem/Attempt 状态和 `costActual`。
5. 任何一步失败只影响当前 item，不取消同批其他 item。

崩溃恢复：

- Worker 租约过期后，`BatchWorker` 扫描 `generating` 项：
  - 若 media task `submissionState` 为未提交/明确未接单：可安全重新派发或标记 failed，并释放预占；
  - 若 `accepted/submitted/unknown`：不得新提交；用同一 media task/taskId 调 `mediaTasks.status(..., resume:true)` 或 supplier recovery；无法核对时置 `interrupted`/`pendingReview`，保留预占；
  - 若输出文件/Production 引用已写完但 Batch 状态未写完：从 media task 的结果和 Production 目标做幂等重建，不再次调用供应商。
- `mediaTasks` 的内存 `activeJobs` 不是分布式租约；进程重启后通过持久 taskId、checkpoint 和 BatchItem lease 恢复，不把进程内 Map 当唯一事实。

### 8.4 Production revision 竞争

批量执行不允许：

- 每个 Worker 持有同一个旧 `ProductionDocument` 再覆盖写回；
- 在等待供应商期间持有 `production.json` 文件锁；
- 用一个批次的批量结果覆盖另一个用户的修改。

实现约束：

- 初始子记录创建使用一次 `mutateProduction`，失败整体 409。
- 完成同步采用 `loadProduction → 仅修改本子项 → mutateProduction(expectedRevision)`，409 时有界重试（更新最新 revision 后只重放幂等状态投影，不重新生成、不重新扣费）。
- 若目标在批次执行期间被用户编辑，按 `targetHash/targetRevision` 检测冲突，不覆盖新增人工修改；冲突项暂停为 `interrupted`/`failed`，保留输出 Asset 供用户处理。
- 同一项目只保留一个或少数几个 Worker 写 Production；不并行启动数百个直接 `saveProduction`。

### 8.5 幂等键

- 批次提交：`(projectId, requestId)` 唯一；相同 `requestId + planHash` 返回同一 BatchJob，不同 payload 返回 409。
- 子项：`batchId + itemId` 唯一；同一 item 的 retry 建立新 attempt，旧 attempt 不可变。
- media task：`attemptId → taskId` 确定性映射；`walletRequestId = taskId`。
- 取消/重试：自身也有 `requestId` 或 `operationId`，重复请求返回原操作结果。
- 退避与重试只针对可证明未提交的操作；未知提交状态绝不盲目重试。

---

## 9. 钱包与 Phase 3 项目预算衔接

### 9.1 当前钱包事实

当前 `modelGateway` / `@solodrama/multi-tenant-billing` 已具备：

- `reserve`：按 `requestId + requestHash` 创建 `reserved` 账本记录，并在 SQLite/MySQL 事务中增加 `reservedMicros`。
- `quote`/`maximumUsage`：按模型价格快照估算最大费用。
- 结算：按实际 `BillingUsage` 计算金额，不能超过预占金额，结算成功写 `settled`。
- 释放：明确 `notSubmitted/cancelled/failed` 时释放 `reservedMicros`，写 `released`。
- 幂等：同一 `requestId` 重复调用会校验原 `requestHash` 并复用/冲突；SQLite/MySQL 以 ledger 主键和事务保护。
- `mediaTasks` 已经把 `taskId` 作为计费请求 ID，并具有 `settleCharge`/`releaseCharge`/`pendingReview` 处理。

### 9.2 批次级预算接口（必须留给 Phase 3）

不新增第二套临时预算账本。定义可由 Phase 3 注入的 `BatchBudgetPort`：

```ts
interface BatchBudgetPort {
  capability(): "unavailable" | "walletOnly" | "projectBudget";
  quoteBatch(plan: BatchPlan): Promise<BatchQuote>;
  reserveBatch(plan: BatchPlan, requestId: string): Promise<BatchReservation>;
  reserveAttempt(itemId: string, attemptId: string, quote: BatchItemQuote): Promise<BillingChargeReceipt>;
  settleAttempt(attemptId: string, usage: BillingUsage): Promise<BillingSettlement>;
  releaseAttempt(attemptId: string, reason: string): Promise<void>;
  reconcileAttempt(attemptId: string): Promise<"settled" | "released" | "pendingReview" | "unknown">;
  summarize(batchId: string): Promise<BatchCostSummary>;
}
```

分阶段语义：

- **Phase 2.5（当前阶段）**：实现 `walletOnly`/`unavailable` 适配器，只记录 `quote`、现有 `modelGateway` 预占/结算/释放结果和 `costActual`，不创建项目预算表，不宣称项目上限生效。
- **Phase 3**：注入 `projectBudget` 实现，统一覆盖 Production 生成、整集、长视频、Canvas、Agent、批量任务和模型路由；Batch 层不感知其账本细节。
- 提交时先聚合 `quoteBatch`；若 `costLimit` 传入而 adapter 能力为 `unavailable`，返回明确 `BATCH_BUDGET_UNAVAILABLE`，不得静默忽略。
- 为避免部分预占后才发现余额不足，先对所有待执行子项做预检和可撤销预占；任一预占失败时释放该批次已预占但尚未提交的项，不调用供应商；已提交/已接单的旧 attempt 不解约、不自动退款。
- 子项失败：
  - `notSubmitted`/明确未接单：释放预占，`costActual` 增加 0，记录释放状态。
  - 已接单但输出失败：按 wallet/Provider 结果保留 `pendingReview` 或结算实际费用，不把未知费用写成 0。
  - `cancelled` 时已完成子项保留结算，未执行项释放。
- 重试：必须创建新 `attemptId`、新 taskId、新 wallet requestId；旧 attempt 的 settled/released ledger 保留，不能重复结算旧 chargeId。
- `costActual` 只汇总可确定币种的实际金额，未知/待核对单列；不跨 CNY/USD 强行相加。

### 9.3 费用入口统一清单

Phase 3 接入目标：

- `/api/production/generation/start`（所有 Production GenerationJob/ShotTake）；
- `/api/production/episode/start`、`retry`（整集逐镜和长视频）；
- `/api/ai/media/generate`、`/api/ai/media/tasks/*`；
- `/api/ai/media/longVideo/start` 与画布长视频节点；
- Agent 媒体生成工具、Production Pipeline、Canvas 节点生成；
- 本阶段新增的 `/api/production/batch/*`（只通过 BatchBudgetPort）。

当前 Agent 在非模型网关模式下直接 `generateMedia()` 的路径不进入 `mediaTasks`；Phase 3 必须统一到任务/预算适配器后才能声称“所有收费执行都受预算门禁”。

---

## 10. 工作台与 Task Center 改造设计

### 10.1 工作台

保持 `productionPanel.vue` 主体结构，不在本阶段大规模拆分；把批量能力收敛为可复用组合逻辑，后续 Phase 5 再物理拆分：

- 新增 `useBatchSelection`：维护分集、场景、镜头、素材的多选集合，切换单个编辑对象不改变批量选择。
- 复用现有 `assetOverview.vue` 的复选框选择，不重复设计资产页多选。
- 为分集/场景/镜头列表增加“选择模式/全选当前筛选”，不改变默认单击编辑语义。
- 新增 `batchExecutionDialog.vue` 或同类小型组件：
  1. 显示目标和分组；
  2. 共用模型/参数；
  3. 服务端 Preview 结果（invalid/conflict/summary）；
  4. 批次并发数、预估费用、可选 costLimit；
  5. 一次提交按钮；
  6. 提交后显示 BatchJob 进度概览和跳转 Task Center。
- 工作台不再执行前端 `for` 循环；多选请求只发一次 `/batch/preview` 和一次 `/batch/submit`。
- 提交成功后本地 Production 只刷新一次；不要把批次父状态写入 Production 主体，也不要自动选择 Take/覆盖时间轴。
- 用户修改后的目标在提交前通过 revision/hash 校验；遇到冲突显示明确条目和原因，不静默覆盖。

### 10.2 Task Center

在 `studioTaskCenter.vue` 中增加批次视图，建议扩展 `packages/nodeShared/src/studioTasks.ts` 的投影层，而不是在组件内拼接业务状态：

- 新数据源：`GET /api/production/batch/list`、`GET /api/production/batch/get`。
- 父行：
  - 批次名称/类型/创建时间；
  - `status`、`progress`、`succeeded/failed/queued/running/cancelled`；
  - 预估与实际费用（按币种）；
  - 取消、重试失败项操作。
- 展开子行：
  - 目标实体、当前状态、attempt 次数；
  - `mediaTaskId`、`generationJobId`/`takeId`/output Asset 链接；
  - 错误原因、提交状态、费用状态；
  - 单项重试/取消。
- 避免重复展示：
  - 媒体任务被 BatchItem 引用时，将其标为某批次子项，不重复算作独立任务；
  - 现有独立媒体任务、ProductionGenerationJob、EpisodeVideoJob 继续可查；
  - Task Center 不新增“设为正式 Take”按钮；输出查看链接可以保留。
- `StudioTask` 投影可新增 `source:"batch"` 与 `parentBatchId`，或单独的 `BatchTask` 类型；不要把一个批次父行伪装成单个媒体任务，避免 `canRetry/canCancel` 语义混乱。
- 状态展示只用服务端返回值，不根据浏览器定时器自行推算或覆盖状态。

### 10.3 职责边界

| 能力 | 工作台 | Batch Orchestrator | Task Center |
|---|---|---|---|
| 多选与参数配置 | 是 | 不负责 | 不负责 |
| Preview/Diff | 展示结果 | 计算并返回 | 不负责 |
| 创建父/子记录 | 不直接写 | 是 | 不负责 |
| 供应商调用 | 不直接调用 | 调度适配器 | 不负责 |
| 进度状态 | 只读展示 | 服务端派生 | 只读展示 |
| 取消/重试 | 可发起 | 校验并执行 | 发起并查看结果 |
| 费用预估/实际 | 展示 | 汇总 | 展示 |
| Take 采用/审批 | 不负责 | 不自动选择 | 不提供替代入口 |

---

## 11. 风险、历史兼容、实施批次和 MVP 验收

### 11.1 主要风险

1. **批次记录与 Production 不在同一文件**：BatchStore 写入和 Production 初次 mutation 存在跨存储窗口；通过 `requestId`、`planHash`、Production 子记录 `batchItemId` 和恢复扫描处理，不宣称跨文件 ACID。
2. **多实例与旧 JSON 锁**：现有 `production.json` 文件锁适合单进程，不等于分布式锁；MVP 必须标记单进程 Worker，未来 DB/租约实现不得绕过 BatchStore 接口。
3. **供应商提交未知**：中断/超时不能自动重试或退款；必须沿用 `mediaTasks` checkpoint/submissionState。
4. **现有疑似重复扣费**：旧 API 仍可能因用户重复点击产生新 taskId；本阶段先在 Batch 路径解决幂等，旧单目标入口的 requestId 统一列入 Phase 3/后续收口。
5. **既有 episode 执行器自动选 Take**：`runEpisodeJob` 会调用 `selectProductionTake()`；批量适配器不得直接复用它，必须使用不外选 Take 的新执行/结果适配路径。
6. **非多租户直生成旁路**：Agent 非模型网关模式直接 `generateMedia`，不进入 `mediaTasks`，无法在 Task Center/成本中追踪；Phase 3 预算接入前不得宣称全入口受控。
7. **项目预算尚未实现**：本阶段只能提供 `BatchBudgetPort` 和费用估计/实际汇总，不能把项目 costLimit 当成已生效门禁。
8. **任务中心旧数据不完整**：部分旧媒体任务没有 owner/charge/checkpoint；展示按未知处理，不补造成功、费用或确认。
9. **批量写入冲突**：已确认内容、人工编辑、跨项目引用和来源缺失必须阻止或标记冲突；不得为了降低失败率自动跳过或覆盖。

### 11.2 历史数据兼容

- 不修改现有 `ProductionGenerationJob`、`ShotTake`、`EpisodeVideoJob`、`MediaTask` 的已有字段含义。
- 新 `BatchJob/BatchItem` 独立存储，不要求旧文档迁移。
- 新增的 `batchId/batchItemId` 仅可选；旧项目读取时缺失即为无批次来源。
- 旧 API 保留兼容；旧任务记录不删除、不改写、不重新计费。
- 旧任务的 `status` 到 `executionStatus` 推导继续使用 Phase 1 的 `resolveGenerationExecutionStatus()`；未知状态不自动映射成成功。
- 回滚方案：停止 Batch Worker/不启动批次接口，旧 API 和 Production 数据仍可正常使用；BatchStore 文件保留只读，不清理用户历史任务。

### 11.3 实施批次（待确认后执行）

| 批次 | 范围 | 独立验收 |
|---|---|---|
| 2.5-01 | Batch schema、纯状态机、BatchStore 接口、幂等键/计划 hash、可选关联字段 | 父状态由子项派生；旧文档可读；重复 requestId 稳定；无供应商调用 |
| 2.5-02 | 批量数据写入 Preview/Apply、单 Production CAS 原子提交、冲突保护 | invalid/conflict 不入库；一次 revision；旧 confirmed/人工数据不变 |
| 2.5-03 | 媒体批量 Plan/Submit、批次和子项创建、依赖/分组/并发配置 | 一次创建所有 queued 子记录；不循环单项 API；不自动选 Take |
| 2.5-04 | Worker 调度、mediaTasks 适配、并发、取消、重试、恢复 | 失败隔离、最大并发、崩溃窗口恢复、同 attempt 不重复扣费 |
| 2.5-05 | 工作台多选/批量配置、Task Center 父子进度/日志/成本 | 多选一次提交；进度只读；取消/重试从 Task Center 发起 |
| 2.5-06 | BudgetPort、Canvas 批量导入 Bridge 适配、全入口收口与最终回归 | budget 未实现时显式返回不可用；Canvas 不绕过 Bridge；旧 API/数据兼容 |

每批遵守仓库规范：不新增测试文件、测试脚本、框架或 fixture；使用现有 typecheck/build/routes + 临时目录 HTTP/手动验证；每批独立提交并汇报文件、数据结构、旧数据影响和验证证据。

### 11.4 MVP 范围

MVP 必须包含：

- 批量数据写入：多集剧本、多角色/场景/道具、多组分镜/镜头；
- 批量媒体生成：多镜头视频/图片、多素材参考图、多分镜图/总图、多漫画画格/配音；
- 服务端 BatchJob/BatchItem/Attempt 持久化；
- 一次预览、一次提交、父状态服务端派生；
- 每批最大并发、失败隔离、取消 queued/running、失败项独立重试；
- 进程重启可恢复/可标记中断，不重复提交和重复扣费；
- 父/子成本估算、实际、预占、释放、待核对汇总；
- 工作台多选和 Task Center 父子展示；
- Production revision/CAS、文件路径/租户/项目权限、禁止自动选 Take/时间轴。

MVP 暂缓：

- 跨项目/跨租户批次合并；
- 真实多实例分布式 Worker（本阶段通过 BatchStore/lease 接口准备，单进程先验证）；
- Phase 3 项目预算强制门禁和钱包外项目预算账本；
- 将任意 Canvas 节点批量发布到多个独立画布文件的分布式事务（CanvasBridge 负责后续绑定恢复）；
- 大规模 1000 项以上压测和跨云队列迁移。

### 11.5 最终验收标准

| 编号 | 验收标准 |
|---|---|
| BE-01 | 多个分集/镜头/素材可在一次请求中预览和提交，Service 不再由客户端循环调用单项 API |
| BE-02 | BatchJob/BatchItem 持久化，父状态由服务端子项状态派生，前端不能直接覆盖 |
| BE-03 | Preview 返回 create/update/unchanged/conflict/invalid，invalid/冲突不会部分写入 Production |
| BE-04 | 一次提交在一个 Production revision/CAS 内创建所有需要留痕的子记录，失败无半套 Production |
| BE-05 | 子项并发受 `concurrency`、全局资源上限和依赖约束，单子项失败不取消其他子项 |
| BE-06 | queued 可取消，running 可请求取消；已完成输出不删除、不回滚 |
| BE-07 | 失败项通过新 attempt 重试；未知提交状态先恢复/核对，不重复生成或重复扣费 |
| BE-08 | 重启/租约超时后可从持久任务和检查点恢复，无法确认时标记 interrupted/pendingReview |
| BE-09 | 同一 batch requestId、子项 attempt 和 wallet requestId 重放幂等，不重复创建任务/费用 |
| BE-10 | 批次成本按币种汇总 estimate/reserved/settled/released/pendingReview/unknown，失败不把未知费用写 0 |
| BE-11 | 批量完成不自动设置 `selectedTakeId/selected/take`，不改人工时间轴或 `confirmed` |
| BE-12 | 所有路径、项目、租户、操作人和 expected revision 由服务端校验，错误有明确 code |
| BE-13 | 旧媒体任务、GenerationJob、ShotTake、EpisodeVideoJob、旧 API 和历史 Production 数据保持可读 |
| BE-14 | Task Center 展示父子进度、错误、成本和取消/重试状态，不新增替代审批入口 |
| BE-15 | 未实现 Phase 3 预算时，costLimit 明确返回不可用，不伪造预算门禁 |

---

## 12. 第一轮结论与待确认项

第一轮只完成诊断和设计，不修改业务代码；下一轮进入实现前建议确认：

1. 是否按上述 2.5-01 至 2.5-06 顺序分批实施。
2. MVP 是否优先覆盖“多镜头视频 + 多资产参考图 + 多分集剧本写入”，再扩展漫画/长视频批次。
3. BatchJob/BatchItem 是否按推荐放在独立 BatchStore（不把高频子状态写入 `production.json`）。
4. `costLimit` 在 Phase 3 未接入前采用“显式拒绝 `BATCH_BUDGET_UNAVAILABLE`”还是仅在 Preview 返回 advisory；推荐显式拒绝，避免用户误以为限额已生效。
5. 旧 `runEpisodeJob()` 的自动 Take 选择是否在后续实现阶段改为复用新的无自动采用适配器；这会影响既有整集生成行为，必须单独确认。
