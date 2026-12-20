# SoloDrama 生产流程与内部控制架构基线（Phase 0）

> 基线日期：2026-12-21
> 当前分支：`codex/workbenchVideoModels`
> 当前 HEAD：`4f784ba9358a1de2d4c771adf3238e211e59d780`
> 执行依据：`SoloDrama_Codex_Technical_Implementation_Plan.md` v1.0
> 状态：Phase 0 只读复核完成，未修改业务代码

## 1. 仓库状态与环境基线

- 当前工作区没有已跟踪文件改动；`git diff --name-only` 为 0 项。
- 工作区存在 53 项未跟踪文件/目录，属于本次调查前的既有状态；本轮未删除、移动或修改它们。
- 已完整阅读技术方案，并同时核对仓库 `AGENTS.md`、`.agent/multiTenantContext.md`、`.agent/multiTenant.md`、`README.md`、`docs/development.md`、Production 架构/审计/验收文档及 `docs/projectNaming.md`。
- Node 侧使用 Bun 1.4.3；当前仓库没有测试框架、测试配置或 `test` 脚本，也没有 `.test.*` / `.spec.*` 文件。

### 1.1 可执行检查结果

| 检查 | 命令 | 结果 |
| --- | --- | --- |
| 全仓类型检查 | `bun run typecheck` | 通过，全部 workspace 返回 0 |
| Server 构建 | `bun run build`（`apps/server`） | 通过，生成 `build/server/index.js` 等产物 |
| Web 构建 | `bun run build`（`apps/web`） | 通过；存在 Vite configLoader 与 >500 kB chunk 既有警告 |
| 路由回归 | 未执行 `bun run routes` | 本轮无路由改动，且该命令会写 `src/router.ts`；为保持“不修改代码”未运行 |
| 单元/集成/E2E 测试 | 无可用命令 | 仓库没有测试框架与测试文件 |
| 真实供应商、FFmpeg、多租户数据库验证 | 未执行 | 本轮只做静态基线与本地构建，不连接线上资源 |

### 1.2 仓库约束与技术方案的执行冲突

技术方案多处要求“新增回归测试/fixture/测试入口”，但仓库 `AGENTS.md` 明确规定软件测试由软测人员负责，禁止在项目代码中新增测试模块、测试框架、测试依赖、测试脚本或 fixture。该冲突在实施前必须确认：

- 默认执行方式：不新增测试文件或测试脚本，使用现有 typecheck、构建和显式手动/HTTP 验证证明改动；如实报告未覆盖项。
- 如要求严格按方案新增回归测试，需要用户明确授权放宽仓库测试边界，再单独规划测试目录与命令。

## 2. 当前真实入口与调用链

### 2.1 Studio / 工作台入口

- `/`、`/home`、`/studio` 由 `apps/web/src/router/index.ts` 路由。
- `/studio/project/:projectId/:section?` 由 `apps/web/src/pages/studio/studioWorkbench.vue` 按项目 `studioKind` 分派：
  - 短剧：`shortDramaWorkbench.vue` -> `productionPanel.vue` + `studioTaskCenter.vue` + `agent`。
  - 漫画：`comicStudioWorkbench.vue`，直接复用 `shotStoryboard.vue`、`productionTimeline.vue`、`reviewPackagePanel.vue` 等 Production 子组件。
- `/workspace` 已重定向到 Studio；`/legacy/workspace` 仍加载 `apps/web/src/pages/workspace/index.vue`，承载旧 Canvas 与兼容操作。
- 新版短剧工作台点击“画布”仍跳转 `/legacy/workspace?panel=canvas`，因此新旧入口并存。

### 2.2 Production 数据与持久化

- 领域 Schema：`packages/production/schema.ts`。
  - 当前 `schemaVersion` 接受 1 或 2，新建文档为 2。
  - Production 文档包含 `episodes/scenes/shots/takes/assets/timeline/canvasBindings/generationJobs/storyboardSheets/episodeVideoJobs/revisions/confirmedSections`。
  - 通用 `status` 枚举为 `draft | generating | completed | failed | confirmed | rejected`，被 GenerationJob、Take、Scene、Episode 共用，尚未拆分执行、采用、审批和交付语义。
- 存储：`apps/server/src/utils/production/store.ts`。
  - 索引：`.solodrama/production.json`。
  - 外置正文：`.solodrama/content/production.json`。
  - 历史快照：`.solodrama/history/production/rev-*.json`，保留最多 20 条。
  - `loadProduction()` 缺文件时自动创建空文档；`saveProduction()` 校验 `expectedRevision`、文件锁、解析 Schema、写历史快照、递增 revision、外置正文索引。
  - 现有读取可兼容 schemaVersion 1/2，但尚无独立的版本迁移函数；对需要改变枚举或新增持久业务状态的阶段 3/4，必须先设计显式迁移与回滚。

### 2.3 正式 Production 写入链路

- 路由写入：`/api/production/save`、`/api/production/ai/apply`、`/api/production/entity/confirm`、`/api/production/asset/reference`、`/api/production/take/select`、`/api/production/canvas/import`、`/api/production/pack/sync`、`/api/production/reviewPackage/*` 等。
- AI 理解：`routes/production/ai/understand.ts` -> `production/ai.ts::understandScript()` -> `utils/ai/index.ts::streamAi()`；结果由 `/api/production/ai/apply` -> `store.ts::applyUnderstanding()` 写入。
- 提示词优化：`routes/production/shot/optimizePrompt.ts` -> `production/ai.ts::optimizeShotPrompt()` -> `streamAi()`；成功后前端通过保存接口写入 Production。
- 生成状态同步：`routes/production/generation/status.ts` -> `pipeline.ts::syncProductionGeneration()`，按媒体任务状态回填 Take/Asset/GenerationJob/Timeline。
- 取消：`routes/production/generation/cancel.ts` -> `pipeline.ts::cancelProductionGeneration()` -> `mediaTasks.cancel()`，随后另一次 `mutateProduction` 写 Production 状态。

### 2.4 所有可收费生成入口

| 入口 | 调用链 | 现有控制 |
| --- | --- | --- |
| Production 图片/视频/音频 | `routes/production/generation/start.ts` -> `pipeline.ts::startProductionGeneration()` -> `mediaTasks.start()` | revision 检查、模型能力校验；钱包扣费由 `modelGateway` 在启用时处理；无项目预算门禁 |
| 整集逐镜生成 | `routes/production/episode/start.ts` -> `episode.ts::startEpisodeVideoGeneration()` -> `startProductionGeneration()` | 复用媒体任务；每个镜头完成后自动 `selectProductionTake()` |
| 整集长视频（Tela） | `episode.ts` -> `longVideo/executor.ts::startLongVideoEpisode()` -> `runLongVideoJob()` -> Tela Serve Session | 有 revision、计划、分段和取消；未接入 `mediaTasks`、钱包扣费或项目预算 |
| AI 媒体路由 / Canvas 节点 | `routes/ai/media/generate.ts` -> `mediaTasks.start()` 或 `mediaGeneration.generateMedia()` | 多租户开启时可走钱包/Gateway；无项目预算 |
| Agent 媒体工具 | `agent/tools/index.ts` -> `mediaTasks.start()` / `generateMedia()` | 与 Canvas 路径相同，无项目预算 |
| 文本模型通用路由 | `routes/ai/generate.ts` -> `modelGateway.run()` 或 `streamAi()` | 启用 Gateway 时有钱包预留/结算；无项目预算 |
| 剧本理解 / 提示词优化 | `production/ai.ts` -> `streamAi()` | 多租户开启时被 `requireDirectModelAccess()` 拒绝；本地模式无钱包无项目预算 |
| Agent 项目预算工具 | `packages/tools/projectBudget/src/index.ts` | 直接读写 `.solodrama/budget.json`；仅 Agent 约定，无服务端强制门禁 |

### 2.5 Take 选择与时间轴

- `pipeline.ts::selectProductionTake()`：校验 Take 有输出 -> 修改 Shot 全部 Take 的 `selected` -> 写 `selectedTakeId` -> 将 Take 状态设为 `confirmed` -> 删除全部 `kind === "video"` 的时间轴条目 -> 遍历所有 Shot 重建视频轨道。
- `episode.ts::runEpisodeJob()`：每个逐镜生成完成后自动调用 `selectProductionTake()`，因此会触发上述重建。
- `longVideo/executor.ts`：每个分段生成后直接把 Take 写为 `status: "confirmed"`、`selected: true`，并更新 `selectedTakeId`，绕过统一选择服务。
- `projectSync.ts`：扫描到交付视频时会创建 `status: "completed"`、`selected: true` 的 Take，并直接改 `selectedTakeId` 与追加视频时间轴条目。

### 2.6 提审包与正式导出

- `reviewPackage.ts::prepareReviewPackage()`：只按 `cover.path / rights.path / titleConfirmation.path / aiCreation.count` 判断 `requirements.ready`；未判断权利声明是否为 `unsigned`、用户提供稿是否核验。
- `saveReviewPackageInfo()`：可区分 `provided` 并另存编辑稿，但仍会无条件写入 `剧名确认书（未签章）.docx`，且刷新时存在覆盖用户正式材料的风险。
- `reviewPackagePanel.vue`：主要展示“已准备/待准备”，没有完整展示 `模板已生成 / 待签章 / 已提供 / 已核验`。
- `routes/production/timeline/export.ts` -> `production/export.ts::exportProduction()`：
  - 不区分粗剪/预览导出与正式成片导出。
  - 优先读取时间轴视频条目，没有时回退到所有 Shot 的已选 Take。
  - 不执行必需镜头、Take 终态、文件存在/可读、孤立引用、字幕/音频策略等 QC。
  - 输出 Asset 记录来源 ID，但未记录 Production revision、时间轴快照/哈希或源素材哈希清单。
- `routes/production/creation/export.ts` 导出的是创作记录包，不是成片导出。
- `timeline/jianying.ts` 导出剪映草稿，同样没有正式 QC 门禁。

### 2.7 Canvas 与 Production 三条通道

1. 显式导入：`routes/production/canvas/sources.ts` / `import.ts` -> `canvasImport.ts`。
   - 扫描画布 JSON 节点，来源 ID 为 `sha256(canvasPath + nodeId)`，用 `canvasBindings` 去重。
   - 新导入实体默认 `confirmed: false`，导入 Take 默认 `selected: false`，整体方向正确。
   - 但来源身份不包含 `sourceHash`，文件改名或节点 ID 变化会生成新来源；没有独立 diff / publish 能力。
2. 项目文件扫描：`packages/projectSync.ts`。
   - 扫描到 Canvas 分镜图后直接创建 `confirmed: true` 的 Asset、StoryboardSheet、Cell。
   - 扫描到 Canvas 角色资产后直接创建 `confirmed: true` 的 Asset/Reference/Variant。
   - 工作台监听 `solodrama:canvas-mutated` 事件并自动调用 `/api/production/pack/sync`，因此 Canvas 变化可静默改正式 Production。
3. Legacy Production -> Canvas：`apps/web/src/pages/workspace/index.vue::publishProductionAssetToCanvas()` / `syncProductionToCanvas()`。
   - 按节点 label 去重，使用 `remote-*Node` 写入媒体路径。
   - 未记录 Production ID、实体 ID、revision、Hash、binding 或冲突状态；节点重命名会重复创建，重新同步会覆盖同名节点内容。

### 2.8 审批与交付

- 审批目前主要为布尔字段：实体 `confirmed`、文档 `confirmedSections`、Take/Asset `confirmed`。
- `pipeline.ts::confirmProductionEntity()` 直接改布尔值，没有操作人、目标 revision、时间、意见或不可变事件记录。
- 对象更新后没有自动使旧 revision 审批失效的检查。
- 没有独立 Delivery Record 或 QC Result 模型。

### 2.9 工作台分镜中的站位图（新增要求）

- 站位图内容位于共享组件 `apps/web/src/pages/workspace/panels/production/shotStoryboard.vue`：
  - 模板卡片“站位图”及开关、上传/生成按钮；
  - 默认 `generationOptions.blockingEnabled`；
  - 图片/视频参考筛选和 `generateArtifact("blocking")` 逻辑；
  - 图片生成区提示文字也提到“站位”。
- `shotStoryboard.vue` 同时被短剧 `productionPanel.vue` 和 `comicStudioWorkbench.vue` 使用。直接移除会同时影响两套工作台分镜。
- `ProductionShot.blockingAssetId`、`generationOptions.blockingEnabled/useBlockingReference`、`generationJobs.kind === "blocking"` 仍存在于 schema、旧数据和部分历史逻辑中，不能直接从 schema 删除。

## 3. 风险差异清单（按阶段）

### Phase 1（P0）

| 风险 | 当前证据 | 影响 |
| --- | --- | --- |
| 未签章材料被判准备完成 | `reviewPackage.ts` 仅判断 `path` 是否存在 | 正式提审门禁失效，模板冒充正式材料 |
| 用户材料可能被刷新覆盖 | `saveReviewPackageInfo()` 无条件写未签章剧名确认书 | 用户签章/提供文件可能丢失 |
| 阶段状态误判 | `productionPanel.vue::shortDramaStages` 用 `done` 布尔；任意剧本、任意 timeline 条目即完成 | “有内容”被当成“已批准/已完成” |
| 取消被写成失败 | `cancelProductionGeneration()` 写 `failed`；`syncProductionGeneration()` 把 `cancelled` 映射成 `failed` | Task Center 与 Production 混淆主动取消和异常 |
| 通用 status 混用 | `takeSchema.status` 同时被用作执行状态和采用状态，选择 Take 时写 `confirmed` | 无法可靠统计成功/失败/取消/中断/超时 |
| Take 选择破坏时间轴 | `selectProductionTake()` 删除全部视频轨并重建；整集生成自动调用 | 覆盖人工编排、手动视频和时长位置 |
| 正式导出无门禁 | `exportProduction()` 无 Draft/Formal 区分、无 QC、无 revision/哈希快照 | 不完整成片可被当正式交付 |
| 工作台分镜仍显示站位图 | `shotStoryboard.vue` 卡片、切换、生成与引用逻辑 | 与本次新增产品要求不符；需 UI 移除并保留旧数据兼容 |

### Phase 2

| 风险 | 当前证据 |
| --- | --- |
| 自动扫描自动批准正式对象 | `projectSync.ts` 对 Canvas 分镜、角色资产写 `confirmed: true` |
| Canvas 变化可静默写 Production | `canvas-mutated` -> 延时自动 `/api/production/pack/sync` |
| 生产发布到 Canvas 无版本 | Legacy 同步仅写媒体路径，无 Production revision/Hash/binding |
| 缺少 Diff/冲突处理 | 显式导入只能新增，不能预览已存在对象的差异；Legacy 按 label 覆盖 |
| 来源去重不足 | `sourceId` 只由 canvasPath + nodeId 生成，未包含 sourceHash/文件身份 |

### Phase 3

| 风险 | 当前证据 |
| --- | --- |
| 项目预算不是后端门禁 | 预算逻辑仅在 Agent 工具和成本页；`mediaTasks.start()` 不读取 `.solodrama/budget.json` |
| 长视频完全绕过媒体任务账务 | `runLongVideoJob()` 直接调用 Tela，无 `mediaTasks` / `modelGateway` / 项目预算记录 |
| 预算写入无并发控制 | UI 和 Agent 工具直接覆盖 JSON；无 revision/CAS/锁队列 |
| 无幂等预占/结算/释放模型 | 只有普通 `entries`，无法区分 reserved/settled/released/unknown/adjustment |
| 货币与未知金额不完整 | 台账 UI 对多币种直接聚合，`amount === null` 未参与剩余额/风险计算，缺少按币种隔离 |
| 删除记录无审计 | Agent `removeEntry` 直接过滤数组，没有追加式冲正或审计字段 |

### Phase 4

| 风险 | 当前证据 |
| --- | --- |
| 无结构化审批记录 | 只有 boolean `confirmed` / `confirmedSections` |
| 审批不绑定 revision | 对象编辑后旧批准仍可能被视为有效 |
| 无 Shot/Take QC | 未校验 selectedTakeId 指向、执行终态、Asset 文件有效性 |
| 无 Delivery Record | 导出成功即写 Asset，未记录 QC、revision、审批、输出哈希与来源快照 |

### Phase 5

| 风险 | 当前证据 |
| --- | --- |
| 单页面职责过重 | `productionPanel.vue` 约 2111 行，兼具加载/保存、生成、Canvas、导出、编辑、轮询 |
| 多入口并存 | `/studio` 新入口与 `/legacy/workspace` 兼容入口并存，画布仍跳 Legacy |
| 文档未收敛 | README 与架构文档尚未完整描述生产控制门禁、CanvasBridge 与交付边界 |

## 4. 数据兼容原则

1. 旧 `.solodrama/production.json`（schemaVersion 1/2）、外置正文、历史快照、`budget.json`、Canvas JSON、已有任务与输出文件必须继续可读。
2. Phase 1 优先采用新增可选字段与读取时推导，不改变旧字段含义；不能直接删除 `selected`、`confirmed`、`blockingAssetId` 等历史字段。
3. 需要改变存储语义时，先提供显式、幂等迁移函数、备份与回滚说明，再升级 schemaVersion；保留原字段作为兼容读入来源。
4. 迁移不得删除历史文件、审批、成本或任务记录；未知费用不得记为 0，cancelled 不得统计为 failed。
5. 每个阶段先更新快照/备份策略，再执行可写迁移；迁移前后均需在临时目录和旧 fixture 数据上验证。

## 5. 分阶段实施计划（待确认后执行）

### Phase 1：P0 流程控制修复（建议首先执行）

1. **提审材料状态**：拆分 `missing/draft/unsigned/provided/verified/rejected`；`requirements.ready` 改为由状态与平台规则计算；保护用户提供/核验文件不被刷新覆盖；UI 展示完整状态。
2. **StageSummary**：在 `packages/production` 增加纯派生 selector，输出 `status/progress/blockers/warnings`；`shortDramaStages` 改为消费 selector，不以数组长度或 `takes.length > 0` 判断完成。
3. **执行状态分离**：为生成任务/Take 引入独立执行状态（至少 `queued/generating/completed/failed/cancelled/interrupted/timeout`）；取消写 `cancelled`；Task Center 与 Production 映射一致；保留旧 `status` 读取兼容。
4. **非破坏性 Take 选择**：为 Timeline item 增加可选来源/人工编辑标记；选择 Take 仅更新对应 Shot 与未人工修改的自动条目；新增显式“重建视频轨”差异预览命令；整集生成不再直接重建全局时间轴。
5. **正式导出 QC**：区分 Draft 与 Formal 导出；Formal 导出前置结构化 blockers；记录 Production revision、timeline 快照哈希、Take/Asset 清单与输出哈希；保留不覆盖已有输出文件策略。
6. **站位图 UI 收敛（新增要求）**：从共享 `shotStoryboard.vue` 分镜中移除“站位图”卡片、开关、生成按钮和相关参考勾选/生成逻辑，并清理对应说明文案；保留 schema 字段与旧数据读取，不删除历史资产。若确认只移除短剧而不影响漫画，则需按调用方增加显式区分；否则默认共享移除。

### Phase 2：统一 CanvasBridge

- 抽出服务端 `canvasBridge`（Preview / Diff / Import / Publish/Change detection）。
- `projectSync` 扫描结果只生成候选/待导入状态，不自动确认正式实体。
- 显式导入复用同一映射与来源身份；补充 sourceHash/revision、冲突与重复导入保护。
- Legacy Production -> Canvas 发布记录 Production ID、实体 ID、revision、Hash 与 binding；节点被修改时给冲突而非覆盖。
- 旧 API 保留为兼容委托层。

### Phase 3：项目预算与成本台账

- 新增服务端 Project Budget Guard 与账本服务，统一读取/写入/并发控制。
- 账本按币种区分 `reserved/settled/released/unknown/adjustment`，用 taskId/requestId 幂等，实际成本与报价不重复计入。
- 所有可收费入口接入：Production 生成、Episode（含 Tela 长视频）、Canvas 媒体、Agent 媒体/文本、通用模型路由与 Production AI route。
- 与多租户 Wallet 保持独立：钱包管账户余额，项目预算管项目上限。
- 旧 `budget.json` 先兼容读取，再根据确认结果设计显式迁移；禁止自动按 0 清零未知金额。
- 成本页只展示服务端账本结果，Agent `projectBudget` 改为调用服务端语义，不再旁路覆盖文件。

### Phase 4：审批、QC 与交付记录

- 增加 append-only ApprovalEvent（actor 来自认证上下文，绑定 targetRevision，编辑后旧批准失效）。
- 实现 Asset Bible / Shot / Take / Timeline 的 QC 检查。
- 增加 Delivery Record，关联 revision、timeline 快照、审批、QC、源文件与输出哈希。
- `confirmProductionEntity()` 等入口统一调用审批服务，保留 `confirmed` 兼容字段。

### Phase 5：入口收敛与页面拆分

- 盘点 `/studio`、`/legacy/workspace`、书签和内部跳转后收敛默认 Production 入口，不删除 Legacy 兼容能力。
- 渐进从 `productionPanel.vue` 抽离 `useProductionDocument`、`useProductionStage`、`useGenerationOrchestrator`、`useCanvasBridge`、`useProductionApproval`、`useProductionExport`。
- 更新 README、Production 指南与架构文档。

## 6. 待确认事项

1. 是否按本基线确认进入 Phase 1（建议先建立独立小驼峰分支，例如 `codex/productionControl`，不直接在当前分支混入大规模改动）。
2. 仓库禁止新增测试与技术方案要求新增回归测试冲突：确认默认“不新增测试文件，执行现有检查 + 显式手动/HTTP 验证”，还是明确授权新增测试模块。
3. 站位图移除范围：`shotStoryboard.vue` 为短剧与漫画共享组件；默认按共享工作台分镜统一移除，是否仅限短剧需确认。
4. Phase 1 的取图/时间轴字段可先做可选字段兼容；Phase 3/4 若需改变 `budget.json` 与 Production schemaVersion，须在实施前再次确认迁移与回滚方案。
