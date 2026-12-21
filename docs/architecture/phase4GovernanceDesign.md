# Phase 4 审批治理、质量门禁与正式交付架构审计（P4-00）

> 基线分支：`codex/projectBudget`  
> 基线 HEAD：`ef0c076bc9e775e9abbf5d4f30941e7a8cb37867`  
> Phase 3 基线：`d71c66b3ac79d61a7848143e16bb7dcbcff02668`  
> 状态：P4-00 只读审计与实施设计；未修改业务代码，未执行数据迁移，未创建提交

## 1. 当前分支、工作区与审计边界

- 当前分支为 `codex/projectBudget`，HEAD 为 `ef0c076bc9e775e9abbf5d4f30941e7a8cb37867`，与任务要求的 Phase 3 完成基线一致。
- `git status --short` 没有已跟踪文件修改；工作区有 53 项任务开始前已存在的未跟踪文件/目录。本轮没有清理、移动、覆盖或提交这些文件。
- 本轮只读取源码、架构文档和仓库配置，没有启动会连接真实供应商、真实 Wallet 或线上数据库的服务，没有执行业务迁移或删除操作。
- 本报告中的“已存在”均来自当前源码静态阅读；“建议新增”尚未进入代码；“待验证”是仅凭静态代码推断、尚未通过本轮动态执行验证的行为。P4-00 没有新增测试文件、测试脚本、框架或 fixture。

任务映射：P4-00-01 现有系统盘点见第 2、4 节；P4-00-02 状态与职责边界见第 5 节；P4-00-03 数据模型见第 6 节；P4-00-04 API 与服务边界见第 7 节；P4-00-05 前端职责见第 7、12 节；P4-00-06 分阶段实施计划见第 12 节。

## 2. 已审计的真实文件与关键函数

### 2.1 Production 数据、Revision 与快照

| 文件 | 关键符号 | 当前事实 |
| --- | --- | --- |
| `packages/production/schema.ts` | `productionDocumentSchema`、`shotSchema`、`takeSchema`、`timelineItemSchema`、`productionAssetSchema`、`generationJobSchema`、`episodeVideoJobSchema` | `revision` 是整份 Production 文档的 CAS 版本；`confirmed` 布尔字段分布在资产、角色、场景、道具、分集、场次、镜头、分镜格、参考图、服装版本等位置；`Shot.selectedTakeId` 与 `Take.selected` 表达采用；`Take.status` 历史上混用了执行/确认语义；`creationContext.delivery` 只是自由 JSON，不构成交付历史。 |
| `packages/production/status.ts` | `resolveGenerationExecutionStatus()` | 旧数据没有 `executionStatus` 时，从历史 `status` 只读推导 `queued/generating/completed/failed/cancelled/interrupted/timeout`。 |
| `packages/production/stages.ts` | `summarizeProductionStages()`、`StageSummary`、`StageStatus` | 阶段状态是纯派生 UI selector；`approved` 目前主要由 `confirmed` 布尔和内容条目推导，不能当作正式审批状态。 |
| `packages/production/timeline.ts` | `isManagedTimelineVideo()`、`planTimelineRebuild()` | 区分自动管理的视频条目与人工修改条目；重建计划保留 `userModified` 和 `origin`，当前仍以数组和 JSON 序列化生成计划哈希。 |
| `apps/server/src/utils/production/store.ts` | `loadProduction()`、`readProduction()`、`saveProduction()`、`mutateProduction()`、`restoreProductionRevision()` | 使用 `.solodrama/production.json`、外置正文 `.solodrama/content/production.json`、历史快照 `.solodrama/history/production/`；写入时校验 `expectedRevision`，用 `lockWorkspaceFiles()` 和 `writeWorkspaceFile()`，保留最多 20 条 `revisions` 快照。 |
| `apps/server/src/utils/production/store.ts` | `saveProduction()` 第 135–166 行 | 先写外置正文，再写 Production 索引；两个文件不是单一原子文件。`revisions` 保存快照 JSON 和 action，但没有独立的文档内容 Hash，也没有不可变审批/交付事件。 |
| `apps/server/src/routes/production/save.ts` | `PUT /api/production/save` | 接受完整 `ProductionDocument` 和 `expectedRevision`，最终委托 `saveProduction()`；当前没有阻止客户端在完整文档中修改 `confirmed`、`selectedTakeId`、`Take.selected` 等字段。 |
| `apps/server/src/routes/production/head.ts`、`apps/server/src/routes/production/documents/source.ts` | 读取 Production 元数据/源文档 | 现有读取路由使用 `resolveWorkspace()`，但未像大多数 Production 路由那样显式调用 `assertAppRequest()`；新治理查询不能复制此缺口。 |
| `apps/server/src/utils/production/canvasBridge.ts` | `canonicalJson()`、`hashCanonical()`、`assetProjection()`、`hashProductionEntityWithHasher()`、`mediaHasher()` | 当前仓库已有稳定 JSON 序列化和 SHA-256 工具，可复用于 Phase 4 的规范化内容 Hash；但它们目前服务于 Canvas 绑定，不能未经抽象直接当成正式审批 Hash。 |

### 2.2 审批、确认与采用

| 文件/API | 关键符号 | 当前事实 |
| --- | --- | --- |
| `apps/server/src/routes/production/entity/confirm.ts` | `POST /api/production/entity/confirm` | 只接受 `targetType`、`targetId`、`confirmed`；没有 actor、operationId、内容 Hash 或 Approval Event。 |
| `apps/server/src/utils/production/pipeline.ts` | `confirmProductionEntity()`（约第 807–852 行） | 只写入 section/实体布尔 `confirmed`；索引/分集/镜头等内容变化后没有自动的版本化审批失效机制。 |
| `apps/server/src/routes/production/take/select.ts` | `POST /api/production/take/select` | 接受 `shotId`、`takeId`、`expectedRevision`；没有 actor 参数，也没有 Take Adoption 事件。 |
| `apps/server/src/utils/production/pipeline.ts` | `selectProductionTake()`（约第 760–776 行） | 校验 Take 有视频输出且执行完成，更新 `Take.selected`、`Shot.selectedTakeId`，只更新受管时间轴条目；这是当前正式的 Take 采用入口，不是 Approval。 |
| `apps/server/src/utils/production/episode.ts` | `runEpisodeJob()`（约第 198–292 行） | 旧整集逐镜生成完成后自动调用 `selectProductionTake()`；这是与新 Batch 不自动采用策略不同的历史兼容路径。 |
| `apps/server/src/utils/production/longVideo/executor.ts` | 约第 320–366 行 | 长视频分段完成后直接写入 `status: "confirmed"`、`selected: true`、`selectedTakeId`，绕过统一的 `selectProductionTake()`。 |
| `apps/server/src/utils/production/projectSync.ts` | `syncProjectFiles()` apply 分支第 474–519 行 | 手动 apply 同步磁盘交付视频时，会把 Asset/Take 写成 `confirmed: true`/`selected: true`，并直接设置 `selectedTakeId`、追加时间轴条目。 |
| `apps/server/src/utils/production/packImport.ts` | `importPackProduction()` 第 155–201 行 | 首次导入兼容包时会写入 `status: "confirmed"`、`selected: true`、`selectedTakeId`、镜头/场次/分集 `confirmed: true`；这是历史包导入兼容路径。 |
| `apps/server/src/utils/production/storyboard.ts` | `sliceStoryboardSheet()` 第 139–180 行 | 切割分镜总图时会写 `asset.confirmed = true` 和 `sheet.confirmed = true`；这是历史分镜加工路径，不能当作正式审批证据。 |
| `apps/server/src/utils/production/canvasBridge.ts` | `resolveCanvasConflict()` 第 1688–1703 行 | 显式冲突采用画布版本时会创建/更新 Take 并设置 `selectedTakeId`，同时把镜头 `confirmed` 置为 `false`；它不是正式审批，但会改变采用状态。 |
| `apps/server/src/utils/production/batch/worker.ts`、`batch/state.ts` | Batch Worker、`patchBatchItem()` | 新 Batch 路径只执行媒体任务并登记输出，不自动调用 `selectProductionTake()`；Attempt 身份字段不可变，重试追加新 Attempt。 |

现有仓库没有独立的 ApprovalEvent 模型、审批服务、审批路由或审批角色表。`confirmed` 是历史兼容的用户确认字段，不能作为正式审批证据。

### 2.3 Review Package 与权利证明

| 文件/API | 关键符号 | 当前事实 |
| --- | --- | --- |
| `apps/server/src/utils/production/reviewPackage.ts` | `getReviewPackageInfo()`、`prepareReviewPackage()`、`saveReviewPackageInfo()`、`verifyReviewMaterial()` | 使用项目工作区内 `review-package.json` 和 `01-剧壳`、`02-权利声明` 等文件目录。 |
| `apps/server/src/utils/production/reviewPackage.ts` | `ReviewMaterialStatus`、`materialPolicy()`、`inspectMaterial()`、`normalizeReviewManifest()` | 已区分 `missing/draft/unsigned/provided/verified/rejected`；`rights` 默认要求 `verified`，`titleConfirmation` 支持 `template` 或 `verified` 策略；未签章模板不计为正式材料。 |
| `apps/server/src/utils/production/reviewPackage.ts` | `inspectMaterial()` 第 134–158 行 | 读取正式材料当前文件，若 manifest 记录 `verified` 则重新计算 SHA-256 并与 `material.fileHash` 比对；不匹配时降级为 `provided` 并设置 `verificationStale`。 |
| `apps/server/src/utils/production/reviewPackage.ts` | `verifyReviewMaterial()` 第 356–385 行 | 计算文件 SHA-256，写入 `verifiedBy/verifiedByName/verifiedByRole/verifiedAt/version/fileHash`；`actor` 由 route 传入 `requestIdentity(req)`，但服务内部在 actor 为空时回退为 `local-user`、`role: "admin"`。 |
| `apps/server/src/routes/production/reviewPackage/verify.ts` | `POST /api/production/reviewPackage/verify` | 传入 `u.multiTenant.requestIdentity(req)`，但没有 `expectedManifestRevision`、操作幂等键或独立验证事件。 |
| `apps/web/src/pages/workspace/panels/production/reviewPackagePanel.vue` | 材料状态、核验时间、核验人、SHA-256 展示 | 已展示模板/待核验/已核验/已退回等状态，但核验结果仍是可变 manifest 字段，不是 append-only 历史。 |

当前 Review Package 的优点：已经具备文件存在性、未签章识别、材料 Hash 重算和 `verificationStale` 计算。主要缺口：

1. `review-package.json` 是可变文件，`verifyReviewMaterial()` 会覆盖上一次 `verifiedBy/fileHash/version` 信息；不能追溯历史上的每次核验、退回或失效。
2. `prepareReviewPackage()`、`saveReviewPackageInfo()`、`verifyReviewMaterial()` 都采用读—改—写，没有 manifest revision/CAS 或显式文件锁；并发编辑可能互相覆盖。
3. `getReviewPackageInfo()` 会在内存中 normalize manifest，但不会把 `verificationStale` 持久化回文件；直接读取旧 manifest 的消费者可能仍看到旧的 `verified` 字段。
4. 当前 `exportProduction()` 不读取 Review Package，不检查权利声明或剧名确认书是否已核验，也不把 Review Package 证据绑定到正式导出。
5. 没有把 Review Package 的 `packageDirectory`、material version、文件 Hash 和核验事件作为 Delivery Record 的强制引用。
### 2.4 QC 与正式导出

| 文件/API | 关键符号 | 当前事实 |
| --- | --- | --- |
| `apps/server/src/utils/production/export.ts` | `ProductionExportMode`、`ProductionExportQc`、`ProductionExportQcError`、`formalQc()`、`exportProduction()` | 已区分 `draft` 与 `formal`；正式导出前有结构化 blockers/warnings 和阻断错误。 |
| `apps/server/src/utils/production/export.ts` | `formalQc()` 第 122–202 行 | 检查输出规格、镜头数量、`selectedTakeId`、Take 执行完成状态、视频输出 Asset、时间轴引用/素材类型/文件存在、镜头时间轴覆盖、视频片段、可选音频/字幕、源文件 Hash。 |
| `apps/server/src/utils/production/export.ts` | `exportProduction()` 第 204–319 行 | 使用 FFmpeg 生成输出，计算 `outputHash`、`timelineSnapshotHash`、`selectionSnapshotHash`、`sourceFiles`，再把输出登记为 Production Asset，metadata 保存 `exportMode`、`productionRevision`、哈希和 `qc`。 |
| `apps/server/src/routes/production/timeline/export.ts` | `POST /api/production/timeline/export` | 将 `ProductionExportQcError` 映射为 HTTP 409，`data.code = "PRODUCTION_QC_BLOCKED"`，并返回 blockers/qc。 |
| `apps/server/src/routes/production/creation/export.ts` | `GET /api/production/creation/export` | 调用 `exportCreationRecord()`，直接返回 AI 创作记录 ZIP 字节；没有导出历史或 Delivery Record。 |
| `apps/server/src/utils/production/creationRecord.ts` | `exportCreationRecord()` | 收集剧本、资产、镜头、来源任务和文件，计算导出媒体文件 SHA-256，生成 `aiCreationRecord.json/md/csv` ZIP；返回值只有内存字节和下载文件名。 |
| `apps/server/src/utils/production/jianying.ts` | `exportJianyingDraft()` | 生成剪映草稿目录和字幕文件，属于 draft/编辑辅助输出，没有正式交付门禁或交付记录。 |

现有正式导出 QC 是“请求期间执行的临时 QC”，不是统一 QC 服务：

- `ProductionExportQc` 只有 `{ ready, mode, checkedRevision, checkedAt, blockers, warnings }`；blocker 只有 `{ code, message, targetId? }`，没有 `severity`、`targetType`、`targetRevision`、`targetHash`、修复建议或正式 `qcRunId`。
- QC 结果只在当前响应和输出 Asset metadata 中出现，没有独立、可查询、可引用的 `QcRun` 记录。
- `formalQc()` 不检查 `confirmedSections`、实体 `confirmed`、正式 Approval Event、Review Package/权利证明或 Delivery 状态；它只覆盖技术和内容参考完整性的一部分。
- `formalQc()` 没有校验时间轴视频项是否与 `Shot.selectedTakeId` 对应的 Take/Asset 一致；仅检查 `takeId` 是否存在。
- `timelineSnapshotHash` 和 `selectionSnapshotHash` 使用原始 `JSON.stringify(document.timeline)` 和 `JSON.stringify(selectedTakes)`，没有规范化键顺序、过滤易变字段或包含外置内容，不能保证跨进程/跨编辑器稳定。
- `exportProduction()` 先产生输出文件，再检查最终 Production revision，再 `mutateProduction()` 登记 Asset；如果 FFmpeg 成功但 revision 已变化或登记失败，输出文件会留在磁盘却没有有效 Delivery Record。当前没有 orphan/pending 状态和恢复扫描。
- 更关键的是：`metadata.productionRevision` 使用的是**登记 Asset 之前的** `document.revision`，随后 `mutateProduction()` 会把 Production revision 增加 1。因此返回的 `productionRevision` 与实际包含导出 Asset 的 Production revision 存在一个版本的偏差；Phase 4 不能把这个旧返回值直接当作 Delivery 的最终绑定版本。
- 正式导出不要求 `expectedRevision` 入参；它依赖服务端读取当前文档，但只有在导出完成后才检查 revision 是否变化，不能提前区分“用户明确针对的版本”与“导出开始时碰巧读取的版本”。

### 2.5 Production Revision / Hash / CAS 机制

- `saveProduction()` 与 `mutateProduction()` 使用 `expectedRevision` 检查当前文档 revision，并在 `lockWorkspaceFiles([productionPath])` 内完成短临界区写入。
- `revisions` 只保留最多 20 条 Production 快照；`action` 记录 `manual:save`、`take:select`、`timeline:export` 等粗粒度动作，不包含 actor、operationId、审批或 QC 证据。
- 现有 `canvasBridge.ts` 的 `canonicalJson()`/`hashCanonical()` 和 `assetProjection()` 已经展示了一种可复用的规范化 Hash 方向；`batch/state.ts::hashBatchValue()` 和 `batch/state.ts::computeBatchPlanHash()` 也使用了稳定 JSON 哈希。
- 当前没有统一的“Production 语义内容 Hash”或“Timeline Hash”导出函数；不同模块各自使用 `JSON.stringify`，时间轴计划、正式导出快照和审批绑定必须统一到同一 Hash 规范。
- Production 的大文本正文和部分提示词存放在 `.solodrama/content/production.json`，读取时由 `applyProductionContent()` 回填。任何审批/QC/交付 Hash 必须基于回填后的业务内容，不能只对 `.solodrama/production.json` 索引文件计算。

### 2.6 Delivery / Export 历史

- 仓库没有 `DeliveryRecord`、Delivery Event、正式交付 API 或交付状态表。
- `ProductionDocument.creationContext.delivery` 只是 `Record<string, unknown>` 配置/导入上下文字段；`packImport.ts` 会把它作为普通 JSON 写入，`productionPanel.vue` 只保留既有值，它不是交付历史。
- 当前最接近交付证据的是导出 Asset 的 `metadata`：`exportMode`、`productionRevision`、`timelineSnapshotHash`、`selectionSnapshotHash`、`outputHash`、`sourceFiles`、`selectedTakes`、`qc`。这是可变 Production 文档里的 Asset 元数据，不是 append-only Delivery Record，也没有交付审批和实际交付确认。
- `exportCreationRecord()` 只生成下载 ZIP；`exportJianyingDraft()` 只生成草稿目录；两者都没有持久化导出操作和不可变记录。
- `ProductionDocument.revisions` 可能提供历史快照，但最多 20 条、会被后续保存截断，且不包含正式审批/QC/交付语义，不能替代治理事件存储。

### 2.7 用户身份、角色与项目权限

| 文件/API | 当前事实 |
| --- | --- |
| `packages/multiTenant/auth/index.ts` | `AuthIdentity` 只有 `{ id, userName, role: "admin" | "user" }`；有管理员/普通用户、Web Session 和禁用状态，但没有项目级成员、审批人、审片人、复核人或租户角色表。 |
| `apps/server/src/utils/multiTenant/runtime.ts` | `requestIdentity(req)` 从 `res.locals.multiTenantUser` 返回可信身份；`multiTenantAccess` 中 admin 直接放行，普通 user 只放行工作区文件、设置、特定 `userReadRoutes`、POST `modelWriteRoutes` 和 PUT `budgetWriteRoutes`。Production 路由当前大多不在普通 user 白名单内。 |
| `apps/server/src/utils/mcp/control.ts` | `assertAppRequest()` 校验页面来源与 `x-solodrama-workspace: 1`；`assertControlRequest()` 另外校验 MCP 授权。 |
| `apps/server/src/utils/workspace/index.ts` | `resolveWorkspace()` 解析真实目录，校验本地/管理员/普通用户工作区边界；`getWorkspaceRoot()` 对普通用户限制到 `data/multiTenant/workspaces/<userId>`。 |
| `apps/server/src/utils/production/reviewPackage.ts` | `verifyReviewMaterial()` 在 actor 为空时使用 `local-user`/`admin` 回退；正式审批不能复用这个回退。 |
| `apps/server/src/routes/production/entity/confirm.ts`、`take/select.ts` | 当前没有把 `requestIdentity(req)` 传入 `confirmProductionEntity()`/`selectProductionTake()`，因此没有可信审批/采用操作人。 |
| `apps/server/src/routes/production/save.ts` | 允许完整 `ProductionDocument` 覆盖保存；当前没有阻止客户端直接改写 `confirmed`/`selectedTakeId`/`Take.selected`。 |

结论：当前权限体系只足以做“管理员 vs 普通用户 + 工作区边界”，不足以支持正式审批角色授权。Phase 4 不得从请求体读取 `role=admin` 或 `actorId` 来补足权限；必须先建立服务端可验证的审批权限边界，或在权限未建立时对正式审批明确失败闭合。

### 2.8 Project Budget 与 Cost Ledger 复用基础

| 文件/API | 关键事实 |
| --- | --- |
| `packages/production/projectBudget.ts` | `ProjectBudgetLedgerEntry` 已包含 `projectId`、`tenantId`、`operationId`、`operationType`、`batchId`、`batchItemId`、`episodeId`、`shotId`、`generationJobId`、`episodeVideoJobId`、`mediaTaskId`、`attemptId`、`walletRequestId`、`provider`、`model`、`currency`、estimated/reserved/settled/released、`status`、`actorId`、`requestId`、`budgetRevision` 等。 |
| `apps/server/src/utils/projectBudget/operations.ts` | `reserveProjectBudget()`、`settleProjectBudget()`、`releaseProjectBudget()`、`reconcileProjectBudget()` 使用 append-only ledger、`operationId` 幂等、请求 Hash 和终态保护；不得在交付流程重复扣费或创建第二套账本。 |
| `apps/server/src/utils/projectBudget/store.ts` | 使用 `.solodrama/budget.json`、`lockWorkspaceFiles()`、`expectedRevision`/CAS、`writeAtomic`；只提供单进程本地文件边界，不是分布式锁或跨 Store 事务。 |
| `apps/server/src/utils/projectBudget/index.ts` | `queryProjectBudgetLedger()` 可按币种、Batch、Episode、Shot、GenerationJob、Attempt、Provider、Model 和时间统计；可作为 Delivery 成本引用的只读查询服务。 |
| `apps/server/src/utils/production/batch/budget.ts` | `BatchBudgetPort` 已把 Batch 父任务、Attempt 和 Project Budget 关联；Delivery 无需新增 Batch 账本。 |
| `apps/server/src/utils/media/budget.ts`、`apps/server/src/utils/ai/budget.ts`、`apps/server/src/utils/production/longVideo/budget.ts` | 生成、Agent/文本、长视频已有预算门禁和 Wallet 协调；Phase 4 只读取其稳定关联，不修改历史费用记录。 |

重要边界：

- `ProjectBudgetLedgerEntry.projectRevision` 在共享 Schema 中已经存在，但当前搜索不到正式写入方；本阶段不能假定已有 ledger entry 已绑定 Production revision。
- Cost Ledger 没有 `deliveryId`、`qcRunId`、`approvalEventId`、`timelineHash` 字段；Phase 4 应让 `DeliveryRecord` 引用稳定的 `operationId`/ledger entry ID/GenerationJob/MediaTask/Attempt/Wallet request 关联，而不是把交付信息反向写进历史成本流水。
- 成本状态 `pendingReview`、`unknown` 和 `reserved` 不能被正式 QC 伪装成 `settled`；成本异常可以形成独立的 `costTraceability` advisory 或独立的交付风险项，不能改变 Project Budget 状态。
## 3. 当前 Approval / QC / Delivery 架构图

```text
Studio / Production / Review Package UI
  ├─ PUT /api/production/save
  │    └─ production/store.ts::saveProduction()
  │         ├─ parse ProductionDocument + expectedRevision CAS
  │         ├─ write .solodrama/content/production.json
  │         └─ write .solodrama/production.json + 20 条快照
  ├─ POST /api/production/entity/confirm
  │    └─ pipeline.ts::confirmProductionEntity() -> boolean confirmed
  ├─ POST /api/production/take/select
  │    └─ pipeline.ts::selectProductionTake()
  │         ├─ Shot.selectedTakeId / Take.selected
  │         └─ 受管 timeline 条目更新
  ├─ POST /api/production/timeline/export
  │    └─ export.ts::exportProduction()
  │         ├─ formalQc()（请求期临时 QC，非持久化 QcRun）
  │         ├─ FFmpeg -> output file
  │         ├─ hash output / timeline / selection / source files
  │         └─ mutateProduction() -> 输出 Asset.metadata
  ├─ GET /api/production/creation/export -> ZIP bytes（无 DeliveryRecord）
  ├─ /api/production/reviewPackage/*
  │    └─ review-package.json + 权利/剧名材料文件
  │         └─ verifyReviewMaterial() -> 可变 verified/fileHash 字段
  └─ /api/production/batch/* + /api/ai/media/* + /api/production/generation/*
       └─ BatchStore / MediaTasks / modelGateway / ProjectBudget

Project Budget:
  .solodrama/budget.json
    ├─ ProjectBudgetService（append-only ledger、CAS、锁定、冲正/核对）
    └─ BatchBudgetPort / MediaTasks / AI / LongVideo budget adapters

当前缺失：
  ApprovalEvent / 审批权限 / 审批派生状态
  统一 QcRuleEngine / QcRun / structured findings
  DeliveryRecord / Delivery 状态机 / 跨 Store 恢复
  统一 canonical Production/Timeline Hash
```

## 4. 现有能力、缺失能力与重复能力

### 4.1 已存在的能力

1. **Production revision/CAS 与文件锁**：`store.ts::saveProduction()`/`mutateProduction()`、`restoreProductionRevision()`；Production 写入有 revision 检查和文件锁。
2. **独立 Project Budget Store 与 append-only ledger**：Phase 3 已具备 `reserve/settle/release/reconcile/reverse`、币种隔离、`operationId` 幂等、CAS、审计流水和成本查询。
3. **Batch 父子任务与 Attempt 隔离**：`BatchStore` 已有持久化批次、租约、重试、取消、恢复和不可变 Attempt 身份；Delivery 不应重复实现任务队列。
4. **执行状态与人工采用的部分分离**：Phase 1 已新增 `executionStatus`，`selectProductionTake()` 只更新受管时间轴条目，保护 `userModified`；Batch Worker 不自动采用 Take。
5. **Review Package 基础状态与文件 Hash 校验**：已有 `missing/draft/unsigned/provided/verified/rejected`、文件 SHA-256 重算、`verificationStale` 和未签章保护。
6. **正式导出临时 QC**：`export.ts::formalQc()` 已有 blockers/warnings、draft/formal 区分、源文件 Hash 和输出 Hash；可作为统一 QC Engine 的初始规则来源。
7. **Canonical JSON 和媒体 Hash 基础**：`canvasBridge.ts`、`batch/state.ts`、`export.ts` 已有可复用的规范化序列化或文件哈希实现。
8. **CanvasBridge 与 Phase 2.5 的不自动确认原则**：Batch 新路径不会自动 `selectedTakeId`/`confirmed`；Canvas 导入/冲突需显式动作。

### 4.2 缺失能力

| 缺失项 | 影响 |
| --- | --- |
| `ApprovalEvent` 与有效审批派生 | 当前只有可变布尔 `confirmed`，无法追溯谁在哪个 revision/hash 上批准、驳回或撤销。 |
| 项目/审批权限模型 | 只有 `admin`/`user`，没有项目成员、审片人、正式批准人或租户级权限；正式审批可能无人可授权。 |
| Revision/Hash 绑定和失效规则 | 编辑内容后旧 `confirmed` 不会自动证明失效；不同模块 Hash 算法不统一。 |
| 统一 `QcRuleEngine` / `QcRun` | 正式导出 QC 只在请求内执行，不持久化、不可按 run 引用、findings 信息不足。 |
| 统一 Review Package 校验链 | 正式导出不读取权利/剧名核验，旧 manifest `verified` 可被直接读取而不是重新校验。 |
| `DeliveryRecord` 与状态机 | 导出成功不等于交付；没有 Draft/Formal/DeliveryReady/DeliveryApproved/Delivered 的明确记录。 |
| 输出文件与 Production/治理记录恢复 | FFmpeg 输出已生成但 revision 变化或 Asset 登记失败时没有 orphan/pending 状态。 |
| 服务端保护旧字段 | `/api/production/save` 可让客户端直接改写 `confirmed`、`selectedTakeId`、`Take.selected`；即使新增审批 API 也可被绕过。 |
| 跨 Store 操作记录/恢复扫描 | Production、Review Package、Budget、Batch、Wallet、输出文件不存在跨 Store ACID；无统一 `operationId`/pending/reconcile 设计。 |
| 治理 UI | Review Package 只有证据准备界面；没有审批历史、QC findings、交付状态和受控交付操作界面。 |

### 4.3 重复或相邻能力及处理原则

| 现有能力 | 关系 | Phase 4 处理原则 |
| --- | --- | --- |
| `StageSummary` / `summarizeProductionStages()` | 只读派生阶段 UI | 保留，但不得把 `StageStatus.approved` 当成正式审批状态；UI 明确显示“阶段完成/待确认”，正式审批从 ApprovalEvent 派生。 |
| `confirmed` / `confirmedSections` | 历史用户确认与旧 UI 兼容 | 保留读写兼容；不得作为正式审批唯一依据。新正式门禁读取 ApprovalEvent + revision/hash。 |
| `selectProductionTake()` / `selectedTakeId` | Take Adoption | 保留为独立采用语义；不得写成 ApprovalEvent。Delivery 绑定 `selectedTakeId`/`selectionHash`，但不自动采用。 |
| `executionStatus` / GenerationJob / EpisodeVideoJob / BatchItem | Execution Completion | 保留执行状态；完成只表示任务输出可用，不表示审批、采用或交付。 |
| `formalQc()` | 当前正式导出临时检查 | 抽取/扩展为统一 QC 引擎的实现来源，避免新建一份完全重复的检查器；旧响应字段先保留兼容映射。 |
| `reviewPackage.verifyReviewMaterial()` | 材料核验与文件 Hash | 保留材料状态和兼容字段；如需审计历史，追加独立 `ReviewVerificationEvent`，不把核验当作正式审批。 |
| `ProductionDocument.revisions` | Production 内容快照 | 继续作为内容恢复/审计辅助，不作为 Approval/QC/Delivery 的 append-only 事件存储。 |
| `ProjectBudgetLedgerEntry` | 预算和成本 | 只读引用 `operationId`/关联 ID；不创建第二套成本台账，不在 Delivery 流程中重复扣费。 |
| `BatchStore` / `MediaTasks` | 任务执行、恢复与计费 | 继续负责执行；Delivery 仅引用 `batchId/batchItemId/attemptId/mediaTaskId/generationJobId`，不新建任务系统。 |
| `Asset.metadata` 的当前导出信息 | 旧导出兼容投影 | 可继续写入以兼容旧客户端，但正式交付以独立 `DeliveryRecord` 为准，不再只依赖 Asset metadata。 |
## 5. 关键状态机与语义边界

### 5.1 语义边界

| 语义 | 当前状态来源 | 改变者 | 是否自动推导 | 是否可作为正式交付门禁 |
| --- | --- | --- | --- | --- |
| 用户确认 | 实体/分区 `confirmed`、`confirmedSections` | 已认证用户或本地兼容操作 | 旧 UI 可以人工切换 | 否；仅用于用户确认/兼容显示 |
| 正式审批 | **建议新增** `ApprovalEvent` | 具备审批权限的可信服务端身份 | 有效状态由事件 + 当前 revision/hash 派生 | 是，但必须针对当前版本/hash |
| Take Adoption | `Shot.selectedTakeId`、`Take.selected` | 用户通过 `selectProductionTake()` 或兼容导入路径 | 不自动推导为审批 | 否；Delivery 记录采用 snapshot，不自动批准 |
| Execution Completion | `executionStatus`（Take/GenerationJob/EpisodeVideoJob/BatchItem） | Worker / 执行器 / 同步函数 | 由任务终态推导 | 否；只证明任务完成，不证明内容可用 |
| 权利材料核验 | `review-package.json` 的 material status/fileHash | 核验材料 API / 核验人 | 当前文件 Hash 不匹配时 stale/provided | 作为交付前的独立证据，不替代正式审批 |
| Delivery Approval | **建议新增** `ApprovalEvent(targetType="delivery")` | 具备交付审批权限的身份 | 绑定 DeliveryRecord snapshot hash | 是；只是交付前的审批，不自动完成交付 |
| Delivered | **建议新增** `DeliveryRecord` 状态 | 显式交付动作，经服务端再次校验 | 不自动从导出成功推导 | 是；必须同时有输出 Hash、QC、审批和当前 revision 校验 |

**禁止推导关系**：

- `confirmed=true` 不得自动产生 `approved`；
- `selectedTakeId` 变更不得自动清除/创建正式审批；
- `executionStatus=completed` 不得自动设置 `selectedTakeId` 或 `DeliveryApproved`；
- 导出文件存在不得自动设置 `Delivered`；
- `QC passed` 不得自动批准交付；
- `DeliveryApproved` 不得自动写 `Delivered`，必须有实际交付动作和输出 Hash 复核。

### 5.2 Approval 状态机

建议最小持久模型为 `ApprovalEvent`，事件只追加，不覆盖；目标有效状态由服务端派生：

```text
not_requested
  ├─ request -> pending
  ├─ approve -> approved
  └─ reject  -> rejected
pending
  ├─ approve -> approved
  ├─ reject  -> rejected
  └─ revoke  -> revoked
approved
  ├─ reject  -> rejected
  └─ revoke  -> revoked
rejected / revoked
  └─ 新 request 或 approve -> 新事件产生 pending/approved
任意已记录状态
  ├─ 内容 revision/hash 改变 -> 派生 stale（不覆盖旧事件）
  └─ 重新审批 -> 追加新 approved 事件
```

- 持久化：`ApprovalEvent` 全部追加保留；不能更新旧 events。
- 派生：`effectiveApproval` 根据最新同 target/revision/hash 的事件和当前 Production snapshot 计算；当前 hash 与事件 `targetHash` 不同则 `stale`。
- `approved`/`rejected`/`revoked` 只能由服务端可信 actor 产生；system 只能写派生的失效检查或调用 reconciliation，不得冒充审批人。
- `request` 可以作为可选事件；没有 request 事件时，UI 的 pending 只是待审批队列派生，不应持久化为伪造的批准。

### 5.3 QC 状态机

```text
requested
  └─ running
       ├─ passed   (无 blocking finding)
       ├─ blocked  (至少一个 blocking finding)
       ├─ failed   (规则执行/文件读取异常)
       └─ cancelled
任意完成状态
  └─ Production revision/目标的 canonical hash 改变 -> 派生 stale
```

- `QcRun` 持久化 `productionRevision`、`sourceHash`/`timelineHash`、`ruleSetVersion`、findings 和 checkedAt。
- `findings` 每条保留 `code`、`severity`、`targetType`、`targetId`、`targetRevision`、`targetHash`、message、remediation；`blocking`、`warning`、`info` 严格区分。
- `stale` 是派生状态，不覆盖旧 run；新版本必须产生新 run。
- QC 规则必须是确定性代码规则；AI 结果不能写入 `passed`，最多作为人工参考信息，不能作为正式门禁。

### 5.4 Export 与 Delivery 状态机

建议把“导出文件”和“正式交付”拆成两层：

```text
Draft Export:
  draft_requested -> exporting -> completed | failed | cancelled
  （不要求正式审批/权利门禁，不产生 Delivery Approved）

Formal Export:
  requested
    -> qc_running
       ├─ qc_blocked
       └─ exporting
            ├─ failed
            ├─ stale（导出期间 Production revision/hash 改变）
            └─ prepared（输出文件哈希已计算，尚未满足全部交付条件）

Delivery:
  prepared
    ├─ qcBlocked / stale（由当前 QC/revision/file hash 派生）
    ├─ deliveryReady（QC 通过 + 权利材料有效 + 必需审批有效 + 输出 Hash 有效）
    ├─ deliveryApproved（新增 ApprovalEvent targetType=delivery）
    ├─ rejected / revoked（显式事件或当前快照失效）
    └─ delivered（显式交付动作，再次校验当前快照与文件 Hash）
```

- `Draft Export`、`Formal Export`、`Delivery` 不能压缩为一个 `completed`。
- 导出成功但 QC/审批/权利/版本无效时，只能保留为 `prepared`/`stale`/`qcBlocked`，明确说明不可成为正式交付的原因。
- `Delivered` 必须同时满足：当前 Production revision/hash 匹配、Timeline/selection snapshot 匹配、输出文件 SHA-256 匹配、`QcRun` 有效、权利材料有效、Delivery Approval 有效、`DeliveryRecord` 幂等键匹配。
- `DeliveryRecord` 引用的是 `QcRun` 和 `ApprovalEvent` 的稳定 ID；状态更新必须带 CAS/revision，不删除历史状态；重新交付使用新 `operationId`/新记录。

## 6. 建议的数据模型

建议新增一个独立的 **Governance Store**（与 Production Store、Budget Store、BatchStore 分离），保存审批事件、QC Run、交付记录与小型恢复/操作索引。首版可落在一个带 revision/CAS、文件锁和原子写入的治理文件中；每个集合也应按 ID 可寻址、可分页，避免高频 BatchItem 状态进入 Production 或 Budget。无论文件布局如何，下面三个逻辑模型必须独立于生产索引。

### 6.1 ApprovalEvent

```text
id: uuid
projectId: uuid
tenantId: string | null
operationId: string
requestHash: sha256
targetType: "production" | "episode" | "scene" | "shot" | "take" | "asset"
          | "timeline" | "reviewPackage" | "delivery"
targetId: string | null
productionRevision: number
targetRevision: number | null
targetHash: sha256
action: "request" | "approve" | "reject" | "revoke"
comment: string | null
actorId: string
actorRole: "user" | "admin" | "system"
source: "studio" | "review" | "delivery" | "api" | "legacy"
createdAt: number
```

设计规则：

- 主键 `id`；幂等键 `(projectId, operationId)`；相同 `operationId` 和相同规范化请求返回原事件，不同请求返回冲突。
- `targetHash` 由服务端计算，不接受客户端声称 Hash；`productionRevision` 在服务端锁定/校验时读取。
- actor 只来自 `requestIdentity(req)` 或显式、经服务端验证的本地宿主 principal；不读取请求体 actor/role/tenant。
- `targetType="delivery"` 用于 Delivery Approval；`targetType="reviewPackage"` 不表示权利材料核验，后者如需独立历史使用下面的 `ReviewVerificationEvent`。
- 旧 `confirmed` 不写入 ApprovalEvent 的 `approve` 动作；若需要把旧字段迁移为用户确认事件，必须明确标记 `source="legacy"`，并禁止将其视为正式批准。

### 6.2 ReviewVerificationEvent（建议在 P4-03 前补齐）

当前 `verifyReviewMaterial()` 会覆盖 manifest 上的 `verifiedBy/fileHash/version`。若要求权利证明可审计，最小修复是追加验证事件，同时把原 manifest 字段保留为兼容投影：

```text
id: uuid
projectId: uuid
tenantId: string | null
operationId: string
requestHash: sha256
packageDirectory: string             // 经 resolveWorkspacePath 校验后的项目相对路径
material: "rights" | "titleConfirmation"
filePath: string                     // 项目相对路径
fileHash: sha256
status: "verified" | "rejected" | "stale"
actorId: string
actorRole: "user" | "admin" | "system"
comment: string | null
createdAt: number
```

`DeliveryRecord` 必须引用当前有效的验证事件或重新核验后的文件 Hash，不能只读取 manifest 上过期的 `verified=true`。如 MVP 暂不增加该模型，则至少应把 `review-package.json` 的 verification 字段版本化并禁止静默覆盖，同时在读取时重新计算 Hash；这仍不如独立事件可审计。

### 6.3 QcRun 与 QcFinding

```text
QcRun:
  id: uuid
  projectId: uuid
  tenantId: string | null
  operationId: string
  requestHash: sha256
  productionRevision: number
  scope: "production" | "export" | "delivery" | "episode" | "shot"
       | "take" | "timeline" | "reviewPackage"
  targetId: string | null
  sourceHash: sha256                 // 检查对象/Production 的 canonical hash
  timelineHash: sha256 | null
  profile: ExportProfile | null
  ruleSetVersion: string
  status: "passed" | "blocked" | "failed" | "cancelled"
  checkedBy: string | null           // 服务端 actor；system 表示系统执行
  checkedAt: number
  findings: QcFinding[]

QcFinding:
  code: string                       // 稳定 code，例如 shot_take_missing
  severity: "blocking" | "warning" | "info"
  targetType: "production" | "episode" | "scene" | "shot" | "take"
            | "asset" | "timeline" | "reviewPackage" | "delivery" | "cost"
  targetId: string | null
  targetRevision: number | null
  targetHash: string | null
  message: string
  remediation: string | null
```

- `ruleSetVersion` 与被检查对象版本分离；规则更新不修改历史 run。
- `status` 只由服务端规则执行结果写入；blocking finding 存在时不能为 `passed`。
- `stale` 是读取时根据当前 Production revision/canonical hash 与 run 的绑定值派生，不覆盖历史 run。
- 现有 `ProductionExportQc` 的 blockers/warnings 可兼容映射为 `QcFinding[]`，但不保留“只有 passed 布尔值”作为权威数据。

### 6.4 DeliveryRecord 与 DeliveryTransition

```text
DeliveryRecord:
  id: uuid
  projectId: uuid
  tenantId: string | null
  operationId: string
  requestHash: sha256
  status: "prepared" | "deliveryReady" | "deliveryApproved" | "delivered"
        | "stale" | "rejected" | "revoked"
  productionRevision: number         // 本次 QC/导出的源版本（source revision）
  registeredProductionRevision: number | null // 若登记输出 Asset 后的版本
  timelineHash: sha256
  selectionHash: sha256
  output: {
    assetId: uuid | null
    path: string
    mimeType: string
    bytes: number
    sha256: sha256
    exportedAt: number
  }
  exportProfile: {
    version: string
    width: number
    height: number
    fps: number
    format: "mp4" | "mov"
    requireAudio: boolean
    requireSubtitle: boolean
  }
  target: {
    episodeIds: string[]
    shotIds: string[]
    selectedTakes: Array<{ shotId: string; takeId: string; assetId: string | null }>
  }
  qcRunId: uuid
  qcSummary: {
    status: "passed" | "blocked" | "failed" | "cancelled"
    ruleSetVersion: string
    blockingCount: number
    warningCount: number
  }
  deliveryApprovalEventId: uuid | null
  reviewPackage: {
    packageDirectory: string
    manifestSha256: sha256
    rightsFileHash: sha256 | null
    titleFileHash: sha256 | null
    verificationStatus: "valid" | "missing" | "stale" | "rejected"
  }
  costReferences: Array<{
    operationId: string
    ledgerEntryIds: string[]
    currency: string
    status: "estimated" | "reserved" | "settled" | "released"
          | "pendingReview" | "unknown" | "reversed"
    amount: string | null
  }>
  supportingArtifacts: Array<{
    kind: "creationRecord" | "reviewPackage" | "document"
    path: string
    sha256: sha256
  }>
  createdBy: string
  createdAt: number
  deliveredBy: string | null
  deliveredAt: number | null
  updatedAt: number
  revision: number                    // GovernanceRecord 自身的 CAS 版本

DeliveryTransition:
  id: uuid
  deliveryId: uuid
  operationId: string
  fromStatus: string | null
  toStatus: string
  actorId: string
  actorRole: "user" | "admin" | "system"
  reason: string | null
  createdAt: number
```

设计约束：

- `productionRevision` 与 `registeredProductionRevision` 必须分开：现有 `exportProduction()` 会先以 revision N 生成文件、再以 `mutateProduction()` 把输出 Asset 登记到 revision N+1；正式 Delivery 不能继续使用旧逻辑中含糊的 `productionRevision` 单字段。
- `output.sha256` 必须由服务端重新计算；`DeliveryRecord` 的 `output.path` 是项目相对路径，必须是工作区内普通文件，禁止绝对路径、`..` 和符号链接逃逸。
- `costReferences` 只引用 Project Budget ledger 的稳定 `operationId`/entry ID/已有金额/状态；不写入第二套成本账本，不把 `pendingReview`/`unknown` 变成 `settled`。
- `DeliveryTransition` 只追加，不删除；`DeliveryRecord.status` 更新要通过 Governance Store revision/CAS 并同时追加 transition，不能在客户端随意覆盖。
- 旧 `Asset.metadata` 可以继续写入兼容信息，但不得作为唯一交付记录；新记录应保留旧 metadata 的读取回退。

### 6.5 哪些字段复用、哪些新增、哪些不应新增

**应复用**：

- Production 的 `id`、`revision`、`episodes/scenes/shots/takes/timeline/assets`、`selectedTakeId`、`executionStatus`；
- Review Package 的 material policy、fileHash/verified 信息、`verificationStale`；
- BatchStore 的 `batchId/batchItemId/attemptId`、MediaTasks/GenerationJob/EpisodeVideoJob 的稳定任务 ID；
- Project Budget 的 `operationId`、ledger entry ID、币种/金额/状态/关联字段；
- 现有 `canonicalJson`/Hash 思路与 `ProductionExportQc` 的规则 code。

**应新增**：

- `ApprovalEvent`、`QcRun/QcFinding`、`DeliveryRecord/DeliveryTransition`；
- 服务端统一的 canonical Production/Timeline/Selection Hash；
- 审批权限/actor 解析边界和 Governance Store 的 revision/CAS/幂等/recovery；
- `ReviewVerificationEvent`（若不希望 manifest 覆盖历史，建议在 P4-03 前补齐）。

**不应新增**：

- 第二套 Project Budget/Cost Ledger 或第二个 Wallet 结算入口；
- 第二套媒体任务/队列系统来替代 BatchStore/MediaTasks；
- 把正式审批状态直接塞进每个 Production 实体的新布尔字段并允许客户端任意覆盖；
- 将 `creationContext.delivery` 当作正式 DeliveryRecord；
- 为交付流程自动修改或删除历史 `GenerationJob`、`Take`、`Asset`、`ApprovalEvent`、`QcRun`、`DeliveryRecord`。
## 7. API 与服务边界设计

所有新接口继续遵守仓库 Server 规范：一个接口一个文件、`bun run routes` 生成路由；每个接口显式执行 `assertAppRequest(req)`、`resolveWorkspace(req, directory)`，从 `requestIdentity(req)` 或经服务端验证的本地宿主上下文获取 actor；不接受客户端传入的 `projectId`、`tenantId`、`actorId` 作为授权依据。

### 7.1 Approval API

| 方法与路径 | 请求 | 响应与行为 |
| --- | --- | --- |
| `GET /api/production/approval/list` | `directory`、`targetType?`、`targetId?`、`includeHistory?` | 返回当前 Production revision/hash 下的派生有效审批状态与按时间排序的事件历史；只读，不写 Production。 |
| `POST /api/production/approval/event` | `directory`、`operationId`、`requestId?`、`targetType`、`targetId?`、`expectedProductionRevision`、`expectedTargetHash`、`action`、`comment?`、`source?` | 服务端重新加载 Production，校验 revision 与目标 canonical hash；执行权限检查；追加 ApprovalEvent，返回事件、派生状态和当前 revision/hash。相同 operationId + 相同请求返回原事件。 |

`POST /api/production/approval/event` 的服务端步骤：

1. 验证请求身份和项目访问边界。
2. 读取当前 Production（不信任客户端 revision 作为当前值，只将它作为 expected 比较）。
3. 计算目标 canonical hash；与 `expectedTargetHash` 不一致时返回 `APPROVAL_TARGET_CHANGED` / `APPROVAL_HASH_STALE`。
4. 校验 action 与目标类型/审批权限；校验 `targetType="delivery"` 时 DeliveryRecord 必须存在且 snapshot 有效。
5. 在 Governance Store 锁内以 `operationId` 做幂等检查，追加事件，不修改旧事件。
6. 返回新事件和派生状态；不在审批请求中修改 Production 内容。

建议错误码：

- `APPROVAL_ACTOR_REQUIRED`：没有可信 actor，或只有未验证的客户端 actor。
- `APPROVAL_UNAUTHORIZED`：当前身份没有该目标/动作的审批权限。
- `APPROVAL_ROLE_UNAVAILABLE`：仓库尚未配置正式审批权限；失败闭合，不伪造 admin。
- `APPROVAL_TARGET_NOT_FOUND`、`APPROVAL_TARGET_CHANGED`、`APPROVAL_HASH_STALE`。
- `APPROVAL_IDEMPOTENCY_CONFLICT`、`APPROVAL_ACTION_INVALID`。
- 兼容旧路径时保留 `PRODUCTION_REVISION_CONFLICT` 作为 409 的兼容语义，但新接口返回稳定新 code。

### 7.2 QC API

| 方法与路径 | 请求 | 响应与行为 |
| --- | --- | --- |
| `POST /api/production/qc/run` | `directory`、`operationId`、`requestId?`、`expectedProductionRevision`、`scope`、`targetId?`、`exportProfile?`、`ruleSetVersion?` | 运行确定性规则，追加 QcRun/QcFinding；即使 `blocked` 也返回 200 和完整 findings，调用方可用 `status` 判断是否阻断。 |
| `GET /api/production/qc/get` | `directory`、`runId` | 返回 QcRun、findings 以及相对当前 Production 的派生 `effectiveStatus`（`stale` 不覆盖旧 run）。 |

- QC 规则不在前端计算；前端只展示服务端 findings 和处理入口。
- `scope="export"` 的检查使用当前 Production revision、canonical timeline hash、selection snapshot、资产文件和可选 `exportProfile`。
- `scope="reviewPackage"` 必须重新读取 Review Package 文件并重算权利/剧名材料 Hash；不能仅相信 `verified=true`。
- 正式导出端点调用同一 QC service，不复制 `formalQc()` 规则。

### 7.3 Export 与 Delivery API

为兼容旧 API，建议**不删除**现有 `POST /api/production/timeline/export` 和 `GET /api/production/creation/export`：

| 方法与路径 | 请求 | 响应与兼容关系 |
| --- | --- | --- |
| `POST /api/production/timeline/export` | 保持旧字段 `directory`、`outputPath`、`mode`、`width`、`height`、`fps`、`requireAudio`、`requireSubtitle`；新增 `operationId?`、`expectedProductionRevision?`、`qcRunId?` | `mode="draft"` 保持旧行为；`mode="formal"` 委托统一 Delivery/QC 服务，缺少有效 QC/审批/权利证据时返回 409，不再产生“可正式交付”的假象。旧响应字段保留兼容投影。 |
| `POST /api/production/delivery/export` | `directory`、`operationId`、`requestId?`、`expectedProductionRevision`、`outputPath`、`exportProfile` | 新建正式导出操作：先绑定验证版本/快照，运行统一 QC，输出文件并计算 Hash，追加 `DeliveryRecord(status="prepared")`；不自动 Approval/Delivered。 |
| `GET /api/production/delivery/get` | `directory`、`deliveryId` | 返回 DeliveryRecord、transition 历史、当前派生 readiness/stale 原因、QC/Approval/Review/Package/cost 引用。 |
| `POST /api/production/delivery/deliver` | `directory`、`deliveryId`、`expectedDeliveryRevision`、`operationId`、`note?` | 在服务端重新校验当前 Production revision/hash、output Hash、QC、Review Package、Delivery Approval；通过后追加 transition 并设置 `delivered`；不得由前端直接拼状态。 |

补充约束：

- `POST /api/production/timeline/export` 的 `mode="draft"` 保持草稿语义；Formal 导出必须经过 `GovernanceService`，不能仅在 UI 隐藏“正式导出”按钮。
- 旧响应中的 `productionRevision` 若保留，必须明确是 `sourceProductionRevision`；如果同时登记 Asset，返回 `registeredProductionRevision`，避免现有一个版本偏差继续误导调用方。
- 新 `DeliveryRecord` 的 `operationId` 同时是导出和交付幂等键；重复请求不能创建第二个输出文件或无归属 Asset。
- 草稿导出、剪映草稿和 AI 创作记录 ZIP 不自动生成 `Delivered`；正式交付必须显式调用 Delivery API。

### 7.4 对旧 API 的保护和兼容

- `PUT /api/production/save` 保留完整文档保存能力以兼容旧项目，但服务端应识别并从请求中保护/拒绝未经治理接口的权威字段变更（至少 `confirmedSections`、实体 `confirmed`、`selectedTakeId`、`Take.selected`、与正式审批/交付相关的新增字段）；具体策略可在 P4-01 以兼容开关和明确错误码落地，不能静默接受客户端伪造。
- `POST /api/production/reviewPackage/verify` 继续兼容旧响应，但在 P4-03 前追加不可变验证事件和 manifest revision/CAS；旧的 `verifiedBy/fileHash` 字段保留为当前投影。
- `POST /api/production/take/select` 继续作为 Take Adoption 入口，不把它改造成 Approval；P4-01 至少传入可信 actor 并记录兼容/审计关联。
- `POST /api/production/entity/confirm` 继续作为用户确认兼容入口；正式审批只能走 Approval API，不能让旧接口的 `confirmed=true` 自动满足 Delivery Approval。
- 所有新接口都在路由级显式调用 `assertAppRequest`；当前 `production/head.ts` 和 `production/documents/source.ts` 的省略只能作为既有问题记录，不复制到治理接口。

## 8. Revision / Hash / CAS / 幂等性设计

### 8.1 Hash 分层

建议新增共享、只读的 canonical hash 模块（例如 `apps/server/src/utils/production/hash.ts`，名称按小驼峰规范），复用 `canvasBridge.ts` 的 `canonicalJson()` 思路，不直接从 Canvas 模块反向引用：

1. **Production Content Hash**：基于 `loadProduction()`/`applyProductionContent()` 回填后的完整业务内容，包含故事、分集、镜头、Take、Timeline、Asset 引用与文件 SHA-256；排除仅表示编辑时间的 `updatedAt`、`revision`、历史 `revisions`、临时错误信息等易变字段，具体排除清单必须在实现前固定并写入规则版本。
2. **Target Content Hash**：按 `targetType` 选取目标对象和直接关联内容，例如 Shot 的内容 + 当前采用/待审批的 Take 输出 Hash；Episode 的剧本和场次；Timeline 的完整有序片段；Review Package 的 manifest + 权利/剧名材料文件 Hash。
3. **Timeline Hash**：保留时间轴语义顺序（按 `start`、track、id 稳定排序），覆盖 `kind/shotId/takeId/assetId/text/start/duration/track/volume/muted/transition/origin/userModified` 等影响编辑/输出的字段；不要直接使用原始 `JSON.stringify(document.timeline)`。
4. **Selection Hash**：按 episode/scene/shot 顺序记录每个 Shot 的 `selectedTakeId`、Take/输出 Asset ID 和文件 SHA-256；不能只记录 Take ID。
5. **Output Hash**：对实际输出文件流式计算 SHA-256；输出文件必须在工作区内、普通文件、非符号链接；正式交付前重新计算并与 DeliveryRecord 比对。
6. **Source/Audit Hash**：引用 Review Package 文件的 SHA-256、输入源文件 Hash、规则集版本/规则 Hash；Hash 不替代金额和币种。

文件 Hash 应流式读取，避免整文件读入内存；已存在媒体文件读取失败必须产生明确 blocker，不能静默当作空内容或 0 成本。

### 8.2 Revision/失效规则

- ApprovalEvent、QcRun、DeliveryRecord 均保存 `productionRevision` 与所需 canonical hash；读取时重新加载当前 Production 并计算当前 hash。
- 当前 revision 或目标 hash 与记录不匹配时，派生 `stale`/`invalidated`；不删除旧事件、不将旧批准自动复制到新版本。
- Production 内容修改、Timeline 重排、Take 重新采用、输出 Asset 文件替换、Review Package 材料替换、输出文件变化都必须使相关旧 QC/审批/交付失效。
- 采用 `expectedRevision` 的写接口在 Governance Store 锁内再次读取 Production 检查；不能只检查请求开始时后就直接写入。
- `revision`、hash 与 file mtime 不能互相替代：mtime 不是内容身份，Hash 必须来自内容/文件字节。

### 8.3 CAS 与锁顺序

- Production：`lockWorkspaceFiles([productionPath])` → 读取 → revision 检查 → mutate → writeAtomic；沿用现有 `saveProduction()`。
- Governance Store：独立锁文件 + `revision` CAS → 读取 → `operationId` 幂等检查 → 校验当前 Production/hash/QC/Approval → 追加事件或更新 DeliveryRecord/transition → writeAtomic。
- Budget Store：独立的 `.solodrama/budget.json` 锁与 CAS；Delivery 不写 Budget，只读 ledger。
- 锁顺序必须固定，不能持 Production 锁等待 Provider/FFmpeg/用户操作；长耗时输出在锁外完成，短提交临界区只做状态/Hash/记录写入。
- 禁止承诺跨文件原子事务。`saveProduction()` 的正文与索引、Review Package 的 manifest 与材料文件、Budget 与 Production 都不能被视为单一 ACID 事务。

### 8.4 幂等策略

- 所有治理写请求必须有服务端校验的 `operationId`/`requestId`；`operationId` 唯一键为 `(projectId, tenantId, operationId)`。
- 记录 `requestHash`：规范化 target、expected revision/hash、action/profile 等请求内容；相同操作 ID、相同 Hash 重放返回原记录，Hash 不同返回 409 `*_IDEMPOTENCY_CONFLICT`。
- ApprovalEvent/ReviewVerificationEvent/QcRun 使用 append-only 幂等；DeliveryRecord 使用 `operationId` 幂等并在重放时校验输出 Hash/当前状态。
- 不得用“先查询再无锁写入”代替幂等；不能以重试为由重复创建生成任务、重复输出文件或重复计费。
- 交付输出路径冲突必须拒绝覆盖；已经存在的无归属输出文件只能标记为 orphan/pendingReview，不能自动删除。

## 9. 多租户与权限风险

1. **权限模型不足**：`AuthIdentity.role` 只有 `admin|user`，没有项目成员、审片人、正式批准人、交付责任人。Phase 4 不能在请求体接受 `actorId/role/tenantId` 作为补丁；正式审批端点应在没有服务端可验证权限时返回 `APPROVAL_ROLE_UNAVAILABLE`/`APPROVAL_UNAUTHORIZED`。
2. **本地回退风险**：`reviewPackage.verifyReviewMaterial()` 的 `local-user/admin` 回退只可作为旧本地兼容行为，不得被正式 Approval/Delivery 复用；应新增 `resolveTrustedActor(req)`，对认证身份、管理员和本机宿主分别明确来源，不能把所有无身份请求升级成 admin。
3. **普通用户路由边界**：当前 `multiTenantAccess` 只对白名单放行普通用户，Production 路由大多未开放；P4 新 API 必须显式设计路由权限，不能仅把路径加入通用白名单而不做项目级授权。
4. **完整 Production 保存旁路**：`PUT /api/production/save` 可改写 `confirmed`/`selectedTakeId`/`Take.selected`；即使新增 Approval/Delivery API，客户端仍可通过旧保存接口绕过，P4-01 必须保护权威字段或将其派生/拒绝变更。
5. **现有读取缺口**：`production/head.ts`、`production/documents/source.ts` 缺 `assertAppRequest()`；新审批/QC/Delivery 查询和写入必须统一调用 `assertAppRequest`、`resolveWorkspace`、`requestIdentity`，并验证项目/租户归属。
6. **多租户数据库/多实例**：当前多租户 SQL、普通用户会话与本地文件 Store 未在本轮动态联调；文件锁不是分布式锁，不能对外宣称跨实例审批/交付事务安全。
## 10. Project Budget 和 Cost Ledger 复用方案

### 10.1 只读复用，不建立第二套账本

- Project Budget 仍是 `.solodrama/budget.json` + `apps/server/src/utils/projectBudget/*` 的唯一服务；Phase 4 不新增预算 Store、不新增第二套成本表、不重复扣费。
- DeliveryRecord 通过稳定的 `operationId`、ledger entry ID 和已有 link 字段引用成本：
  - `batchId`、`batchItemId`、`attemptId`、`mediaTaskId`；
  - `generationJobId`、`episodeVideoJobId`、`episodeId`、`shotId`；
  - `provider`、`model`；
  - `currency`、estimated/reserved/settled/released/pendingReview/unknown 状态。
- `ProjectBudgetLedgerEntry` 的 `status` 必须按原义展示：`reserved`/`pendingReview`/`unknown` 不是已结算；Cost 关联不能在 DeliveryRecord 中改写为 `settled`。
- `projectBudget` 的 `projectRevision` 目前只有共享 Schema 字段、未发现正式写入方；P4 不应假设历史 ledger 已经绑定 Production revision。若未来要写入该字段，应由 Budget 服务在新建 operation 时显式接收并验证，不能批量重写历史流水。

### 10.2 成本追溯的最小字段

DeliveryRecord 只保存**引用快照**，不复制完整成本账本：

```text
costReferences: [{
  operationId,
  ledgerEntryIds: string[],
  currency,
  status: "estimated"|"reserved"|"settled"|"released"|"pendingReview"|"unknown"|"reversed",
  amount: string | null,
  batchId?, batchItemId?, attemptId?, mediaTaskId?, generationJobId?, episodeVideoJobId?
}]
```

- 若找不到关联成本，保留空关联并标记 `costAssociationStatus: "unlinked"`，不能补造 operationId 或写成 0。
- 成本异常可以作为 QC 的独立 `severity: "warning"`/`info` 问题或 Delivery 的 `costPendingReviewCount`，但不能把 `pendingReview`/`unknown` 自动变成 `passed` 或 `settled`。
- 如果正式交付策略要求“成本已核对”，应明确 `blocking` 规则和产品确认，不应在 P4-02 擅自把所有未结算成本设为硬阻断。

## 11. 跨 Store 一致性、恢复与审计

### 11.1 Store 边界

| Store | 现有实现 | 事务边界 |
| --- | --- | --- |
| Production | `.solodrama/production.json`、`.solodrama/content/production.json`、历史快照 | `lockWorkspaceFiles` + revision/CAS；正文与索引分步写入，不是跨文件 ACID。 |
| Review Package | `review-package.json`、权利/剧名/剧壳文件 | 当前读—改—写，无 revision/CAS/锁；材料 Hash 需要按内容重新计算。 |
| Project Budget | `.solodrama/budget.json` | `lockWorkspaceFiles` + revision/CAS + `writeAtomic`；append-only ledger；单进程边界。 |
| BatchStore | `.solodrama/batchJobs/*.json`（Phase 2.5） | 自有 revision/CAS、租约、恢复；Delivery 只引用，不另造任务队列。 |
| MediaTasks / Wallet | 数据目录任务记录、多租户 Wallet DB | 媒体任务检查点与 Wallet 预留/结算；不把 Wallet 与 Budget 合并。 |
| Output / Media 文件 | 工作区文件 | 文件写入与 Hash 计算独立；不能与 JSON Store 原子提交。 |

### 11.2 可恢复提交顺序

**正式导出/交付（建议）**：

1. **预检（只读）**：读取 Production revision、计算 canonical source/timeline/selection hash、读取 Review Package 当前文件 Hash、读取有效 QcRun/ApprovalEvent、读取 Project Budget 只读 cost references。
2. **创建 Governance operation（短锁）**：写入/确认 `operationId` intent 和待执行状态；相同 operationId 若已完成直接返回原结果，若同 ID 不同请求返回幂等冲突。
3. **执行导出（锁外）**：使用独立输出路径，拒绝覆盖已有文件；FFmpeg/文件写入完成后重新计算实际 output SHA-256。长耗时期间不持有 Production 或 Governance 锁。
4. **最终复核**：重新读取 Production；若 revision 或 canonical hash 改变，记录 `stale`/`failed`（保留输出文件），不创建可交付记录；若不变，运行/复用有效 QC，校验 Review Package、Approval（如要求）和输出 Hash。
5. **追加 DeliveryRecord**：以 `status="prepared"`、源 revision/hash、output hash、QcRun/Review/cost references 写入 Governance Store；如果 Output Asset 需要写回 Production，使用 `expectedRevision` CAS，并在记录中分别保存 `registeredProductionRevision`；CAS 失败则记录仍为 `prepared`/待恢复，不谎称已登记。
6. **交付审批/交付动作**：Delivery Approval 是独立 ApprovalEvent；`POST delivery/deliver` 再次读取当前 Production/文件 Hash/QC/Review/Approval，全部匹配才追加 `delivered` transition。

允许短暂不一致的状态：

- 输出文件已存在，但 DeliveryRecord 尚未写入（orphan 文件）：不允许自动删除；恢复扫描将其识别为待核对/orphan，人工决定重新关联或保留。
- DeliveryRecord 已写入，但 Production 输出 Asset 登记失败：记录保留 `prepared`/`pendingReview`，可通过 `operationId` 重试 CAS 登记；不重复生成文件。
- Approval/QC 记录存在，但 Production 随后被编辑：读取时派生 `stale`，不覆盖旧事件；要求重新 QC/审批。
- Budget 状态与 Delivery 记录短期不同步：Delivery 只读引用 Budget，不修改 Budget；`pendingReview/unknown` 保留原状态，等待成本核对。

### 11.3 恢复操作

建议提供只读/受控恢复接口或在独立服务任务中提供 `reconcileGovernance()`：

- 扫描 `ApprovalEvent/QcRun/DeliveryRecord` 中 `prepared`/`pendingReview`/interrupted 操作，按 `operationId` 幂等去重。
- 重新计算当前 Production revision/hash、输出文件 SHA-256、Review Package material Hash；只追加 reconciliation 记录或 transition，不删除文件/事件。
- 无法确认供应商提交状态或文件归属时标记 `pendingReview`/`unknown`，禁止自动重试外部导出/付费动作。
- 恢复扫描不持有长锁，不连接线上供应商；不在用户未确认时清理临时文件或输出文件。

## 12. P4-01 至 P4-05 实施计划

### P4-01：Approval Event、审批派生与兼容保护

**文件范围（建议）**：

- 新增 `packages/production/governance.ts`（ApprovalEvent/派生状态类型与共享 Schema）；
- 新增 `apps/server/src/utils/production/governance/store.ts`、`approval.ts`、`hash.ts`、`actor.ts`；
- 新增 `apps/server/src/routes/production/approval/event.ts`、`list.ts`；
- 调整 `apps/server/src/utils/production/pipeline.ts`、`store.ts`、`routes/production/entity/confirm.ts`、`take/select.ts`：传入可信 actor、保护权威字段、保留旧 `confirmed` 兼容；
- 必要时在 `apps/server/src/utils/multiTenant/runtime.ts` 增加明确的审批路由权限策略。

**主要改动**：

- 建立 append-only ApprovalEvent、`operationId`/requestHash 幂等、revision/hash 绑定和有效状态派生。
- 定义 `resolveTrustedActor(req)`，正式审批无权限/无 actor 时 fail closed；不复用 `local-user/admin` 回退。
- `PUT /api/production/save` 保护/拒绝客户端直接改写的权威审批字段；旧 `confirmed` 仅作兼容投影。
- 保留 `confirmProductionEntity`/`selectProductionTake` 旧语义，不自动创建正式批准。

**风险**：旧 UI 依赖 `confirmed`；普通用户在 `multiTenantAccess` 下尚无 Production 权限；旧整集/长视频/项目同步/包导入会直接写 `confirmed/selected`。

**验收**：临时 HTTP 验证 actor 注入无效、revision/hash 变化后旧批准派生 stale、同 operationId 幂等冲突、旧 `confirmed` 仍可读；typecheck/build/routes；不新增测试文件。

**回滚边界**：仅新增 Governance 文件/路由与兼容保护；不删除旧字段、不改历史数据；回退提交后 Production/Batch/Budget 旧接口仍可用，已写入的 ApprovalEvent 保留但可忽略。

### P4-02：统一 QC Rule Engine 与 QcRun

**文件范围**：

- `packages/production/governance.ts` 增加 QcFinding/QcRun/规则版本类型；
- 新增 `apps/server/src/utils/production/qc/`（规则注册、canonical hash、执行器、finding 映射）；
- 新增 `apps/server/src/routes/production/qc/run.ts`、`get.ts`；
- 将 `apps/server/src/utils/production/export.ts::formalQc()` 的现有检查抽取为规则实现或适配器，保留旧 `ProductionExportQc` 兼容映射；
- `reviewPackage.ts` 暴露只读材料快照/当前文件 Hash，供 QC 使用。

**主要改动**：确定性规则版本、结构化 findings（severity/code/target/revision/hash/remediation）、QC Run 持久化、Production revision/hash 变更后的 stale 派生；覆盖剧本/分集、Shot/Take 关联、Timeline/Asset、执行状态、Review Package、导出参数和成本关联提示；不引入 AI 自动批准。

**验收**：blocked 必须有 blocking finding；同一 revision 的 QC 可复用/新 run 可追溯；Production 修改后旧 run 变 stale；正式导出与 QC API 结果一致；旧导出响应兼容。

**风险**：抽取 `formalQc()` 规则可能改变旧导出的 blocker 文案/顺序；规则版本或 stale 处理不当会误放行/误阻断；持久 QC 流水增长需要容量边界。

**回滚边界**：保留 `export.ts` 旧行为和响应字段；QC Store 可停用，历史 QC 数据不删除；回退不改变 Production 业务内容。

### P4-03：Delivery Record、版本绑定与正式交付

**文件范围**：

- `packages/production/governance.ts` 增加 DeliveryRecord/DeliveryTransition/ExportProfile/Review 快照类型；
- 新增 `apps/server/src/utils/production/governance/delivery.ts`、`exportOperation.ts`；
- 新增 `apps/server/src/routes/production/delivery/export.ts`、`get.ts`、`deliver.ts`；
- 修改 `apps/server/src/routes/production/timeline/export.ts` 和 `utils/production/export.ts`，让 Formal 导出委托统一 gateway，Draft 保持兼容；
- 扩展 `reviewPackage.ts` 的核验历史/当前 Hash 快照；必要时新增 ReviewVerificationEvent；
- 明确 `sourceProductionRevision` 与 `registeredProductionRevision`，修复现有导出版本偏差。

**风险**：输出文件、Production Asset、Governance Store 跨 Store 无法 ACID；导出 Asset 登记会使 revision 前进；Delivery 派生错误可能把已导出文件误判为可交付。

**验收**：输出 Hash、Timeline/Selection Hash、QC Run、Review Package Hash、Approval 和 costReferences 可核对；导出成功但 revision 变化不得 `deliveryReady/delivered`；重复请求不重复输出；旧 `creationRecord`/剪映草稿仍可用；历史 Asset metadata 只读兼容。

**回滚边界**：Delivery Store append-only；旧 Draft 导出不依赖 Delivery；Formal 旧 API 退回到受保护网关或保留只读旧记录；绝不删除输出文件/Production Asset/历史记录。

### P4-04：Studio / Production / Review & Delivery UI 整合

**文件范围**：`apps/web/src/pages/workspace/panels/production/reviewPackagePanel.vue`、`productionTimeline.vue`、`productionPanel.vue`（只做入口/事件适配）、`assetOverview.vue`、`shotStoryboard.vue`、`apps/web/src/pages/studio/studioTaskCenter.vue`、必要时新增 `deliveryPanel.vue`/`qcSummary.vue`（小驼峰）。

**职责拆分**：

- Studio：项目级入口、阶段概览、打开 Review & Delivery；不自行计算审批/交付状态。
- Production：内容编辑、用户确认、Take Adoption、Timeline 编辑；显示当前目标的有效审批/QC 摘要，不提供绕过门禁的正式交付按钮。
- Task Center：执行状态、进度、失败重试/取消、成本、QC Run 状态只读摘要；不在 Task Center 做正式 Approval/Take Adoption/Delivery 操作。
- Review & Delivery：Review Package 资料、ReviewVerification、QC findings、Approval 历史、Formal Export、DeliveryReady/Approved/Delivered 状态和受控交付动作；不重复编辑 Production 内容。
- Asset Library：资产选择和用户确认；不承担正式审批/交付。

**风险**：旧 `confirmed` UI 与新正式审批并存会产生双入口；Task Center 与 Review & Delivery 的职责可能重叠；避免借 Phase 4 扩大 `productionPanel.vue` 重构范围。

**验收**：同一语义只有一个入口/状态源；`confirmed` 与正式批准在 UI 明确区分；QC blockers 逐条可见；没有多个隐藏写入口；不扩大 `productionPanel.vue` 大规模拆分的范围。

**回滚边界**：新增面板可独立卸载；旧 Production/Review Package UI 继续读取旧字段；不回滚/删除已生成的治理事件。

### P4-05：跨模块集成、恢复、兼容与安全复核

**文件范围**：`apps/server/src/utils/production/governance/reconcile.ts`、必要的 `routes/production/governance/reconcile.ts`、`batch`/`projectSync`/`packImport`/`longVideo` 兼容适配、`apps/server/src/utils/multiTenant/runtime.ts`、相关文档。

**主要改动**：

- 加入 pending/interrupted/orphan 恢复扫描、幂等重放、stale 派生和只读诊断；
- 对 `projectSync` apply、`packImport`、`longVideo/executor`、`episode.runEpisodeJob` 等历史自动 `confirmed/selected` 路径做明确兼容标记或迁移策略，禁止绕过新正式审批；
- 完成多租户/项目权限、输入校验、路径、静态 Hash、错误码与旧 API 回归；
- 加入延迟/跨版本失效、输出文件替换、重复请求、取消/中断和旧项目兼容检查。

**风险**：历史兼容路径自动写入 `confirmed/selected` 与治理门禁冲突；恢复扫描若重试外部动作会造成重复输出/费用；多租户角色和路由权限尚未真实联调。

**验收**：P4-01–P4-04 全部通过；旧 Production/Review Package/Batch/Budget/Canvas 数据可读；不删除任何历史记录；所有收费入口仍走原 Phase 3 预算门禁；正式交付链路可恢复且不重复执行外部动作。

**回滚边界**：兼容开关可关闭新治理写入；旧接口继续工作；治理事件/交付记录保留为只读；回滚不得触发自动清理。

## 13. 每阶段验收与上线前限制

### 13.1 每阶段通用验收

- 现有 `typecheck`、`build`、`bun run routes` 通过；路由变更重新生成 `src/router.ts`。
- 临时目录 HTTP/服务函数验证包含：成功路径、revision/hash 冲突、幂等重放、同 operationId 不同请求、跨项目/租户拒绝、旧数据读取、未签名/已替换文件、取消/恢复；不新增测试文件或脚本。
- `git diff --check` 通过；不提交运行时临时目录、输出文件、构建产物或既有未跟踪用户文件。

### 13.2 P4-00 尚未动态验证的事项

- 未启动真实 HTTP 服务执行 P4 新接口（因为 P4-00 尚未实现接口）；本报告的接口/状态机是设计结论，不是运行证据。
- 未执行真实 FFmpeg 导出、Review Package 文件替换、多租户登录/SQL 数据库、真实 Wallet/供应商或跨实例并发验证。
- 未验证 `production/head.ts` 等缺 `assertAppRequest` 路由在实际部署模式下的全部边界；该结论来自路由源码静态审计。
- 未验证前端审批/QC/交付 UI（当前代码没有对应界面）。

### 13.3 上线前必须解决

1. 明确审批权限：项目成员、审片人、正式批准人、交付责任人；没有真实权限时正式审批必须 fail closed，不能使用客户端角色或本机回退冒充。
2. 建立统一 canonical Production/Timeline/Selection Hash，并固定纳入/排除字段清单。
3. 保护 `PUT /api/production/save` 以及 projectSync/packImport/longVideo/episode 等旧写入路径，避免绕过正式审批/采用/交付语义。
4. 将 Review Package 文件核验改为可重算、可追溯的事件/版本，并让 Formal Export/Delivery 强制引用当前有效材料。
5. 完成跨 Store pending/reconciliation 和输出文件 orphan/pendingReview 处理；不得自动删除历史/输出文件。
6. 复核多租户普通用户 Production 路由权限与 `assertAppRequest` 覆盖，明确本地宿主 actor 策略。
7. 明确历史 `confirmed/selectedTakeId` 的兼容解释和迁移策略；迁移不得删除、覆盖或批量重写历史 Production/Asset/Take/Budget 记录。

## 14. P4-00 结论

当前系统已经具备 Production revision/CAS、受管 Timeline、Take Adoption、Review Package 基础 Hash 校验、正式导出临时 QC、Batch 持久任务和 Project Budget append-only ledger，这些都应复用。真正缺口是：

- **治理语义缺失**：`confirmed` 不是正式审批，导出成功不是交付；
- **版本绑定缺失**：没有统一的 Production/Timeline/Selection canonical hash 与审批/QC/Delivery stale 规则；
- **追踪链缺失**：没有 ApprovalEvent、QcRun、DeliveryRecord 及跨 Store 恢复记录；
- **权限缺口**：没有项目级审批角色，旧完整保存和部分历史同步路径可绕过权威字段；
- **证据链缺口**：Review Package 已有文件 Hash 校验，但没有不可覆盖的核验历史和 Delivery 引用，正式导出当前也不检查权利材料。

建议严格按 P4-01 → P4-05 分阶段实施，每批独立提交、先保证旧数据可读和治理门禁失败闭合，再逐步接入 UI；不得在 P4-01 同时重写 `productionPanel.vue`、BatchStore、Project Budget 或 CanvasBridge。

## 15. 实施补充：单用户本地与远程控制

- 当前产品阶段不实施项目级 RBAC；项目由单一所有者创作，后续有真实协作需求再单独设计项目成员和审批角色。
- 本机直连请求继续映射为 `local-owner / localHost`。
- 通过设备互联网关校验了已配对设备令牌的远程控制请求，映射为同一个 `local-owner`，并以 `actorSource: "remoteControl"` 记录来源；不会接受客户端传入的 actorId、role 或 tenantId。
- 设备配对、撤销和共享目录配置仍只允许本机页面管理；远程控制只能访问已授权共享目录中的创作和治理接口。
- 正式审批与正式交付仍保留服务端权限校验和事件审计，但不再以“缺少项目级 RBAC”作为阻断单用户本地项目的理由。