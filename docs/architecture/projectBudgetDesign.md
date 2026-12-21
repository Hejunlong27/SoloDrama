# Phase 3 Project Budget 设计文档

## 0. 文档状态

- 设计日期：2026-12-20
- 基线分支：`codex/projectBudget`
- 基线提交：`d71c66b3ac79d61a7848143e16bb7dcbcff02668`（Phase 2.5 最终提交）
- 本阶段目标：建立服务端唯一的 Project Budget（项目预算）账本、原子预占机制和统一费用门禁，覆盖所有实际产生费用的 AI/媒体生成入口。
- 不在本阶段实现：完整 Phase 4 审批事件、Delivery Record、跨实例分布式数据库迁移、线上线下历史账本删除或重置。

## 1. Phase 3.0 现状复核

### 1.1 当前项目预算存储方式与数据结构

当前仓库中的项目预算事实来源是工作区文件：

```text
.solodrama/budget.json
```

它目前由两套彼此独立的客户端逻辑读写：

1. `packages/tools/projectBudget/src/index.ts`
   - Agent 工具 `projectBudget` 的 `summary`、`setBudget`、`record`、`recordUnknown`、`removeEntry`。
   - 文件结构为单币种字段 `currency`、`budget` 和 `entries[]`。
   - `entries[]` 是普通记录数组，缺少 status、attempt、reservation、wallet 和 batch 关联。
   - `removeEntry` 直接删除历史条目，不能保证不可变审计。
   - `summary` 将所有已知金额直接相加，没有按币种分组；不同币种会混合计算。
   - 写入直接使用工具上下文的 `files.writeFile`，没有 `revision`/CAS，也没有显式项目锁。
2. `packages/nodeShared/src/components/budgetControl.vue`
   - 节点面板直接通过 `useNodeFiles().writeJson(".solodrama/budget.json", ...)` 保存项目总预算。
   - 直接读取 `entries` 求和，仍按单一 `spent` 计算，没有按币种、状态、未知费用拆分。
   - 没有服务端权限校验、revision 校验、并发保护或操作人记录。

因此当前 `.solodrama/budget.json` 只是“前端/Agent 成本登记文件”，不是服务端费用门禁，不能作为正式预算预占来源。

### 1.2 当前 Wallet 实际扣费流程

Wallet 位于 `packages/multiTenant/billing/index.ts`，由 `modelGateway` 在 `packages/multiTenant/gateway/index.ts` 中调用：

```text
modelGateway.enabled()
→ gateway.resolve/capture 模型路由和价格快照
→ billing.reserve
→ 返回 chargeId / reserved 余额
→ 执行模型或媒体任务
→ modelGateway.finalize
→ billing.settle 或 release
```

`mediaTasks` 的 `prepareCharge` 使用 `modelGateway.reserveSnapshot`，并把 `taskId` 同时作为计费 requestId；`finishTask`/`settleCharge` 使用 `modelGateway.finalize`；`releaseCharge` 在明确未提交、失败、取消等情况下释放预占。`mediaTasks` 会把 charge 状态记录为 `settled`、`released` 或 `pendingReview`。

关键限制：

- Wallet 仅在 `modelGateway.enabled()` 且 owner 为 `user` 时实际参与结算。
- `admin` 和本地独立模式通常没有 Wallet 扣费。
- Wallet 只表达用户/租户实际支付余额，不表达项目费用上限。
- 当前没有 Project Budget ledger，因此不能从 Wallet 余额推导项目预算。

### 1.3 当前已扣费入口

已存在 Wallet 结算路径的入口：

- `/api/ai/media/generate`
  - 带 `taskId` 的路径：`mediaTasks.start`，在 modelGateway 开启时为 user owner 预占/结算/释放。
  - 不带 `taskId` 且 modelGateway 开启：创建 `executionTaskId` 后也进入 `mediaTasks`。
- Production 单项媒体生成：
  - `startProductionGeneration` → `mediaTasks.start`。
- 整集逐镜视频生成：
  - `runEpisodeJob` 每个分段调用 `startProductionGeneration`，因此每段是独立媒体任务。
- Agent 媒体生成：
  - `modelGateway.enabled()` 时 Agent 通过 `mediaTasks.start`；本地模式直接 `generateMedia`，不扣 Wallet。
- Batch Worker：
  - Worker 通过 `mediaTasks.start` 启动单个子项；modelGateway 开启时存在 Wallet 结算。
- 文本模型路由入口：
  - `/api/ai/generate` 和 Agent 运行时在存在 `configured.execution` 时走 `modelGateway.run`。

### 1.4 当前未统一扣费/预算控制的入口

当前没有进入统一 Project Budget 的入口包括：

- `utils/production/ai.ts` 的 `generateText` 直接调用 `streamAi`，没有经过 `modelGateway.run`，在路由模式/本地模式下都没有统一 Project Budget ledger；这是需要优先修复的文本费用缺口。
- `apps/server/src/routes/ai/media/generate.ts` 不带 taskId 且 modelGateway 关闭时直接调用 `generateMedia`，不进入 `mediaTasks`。
- `apps/server/src/agent/tools/index.ts` 在 modelGateway 关闭时直接调用 `generateMedia`。
- `utils/production/longVideo/executor.ts` 使用 Tela serve session 的 `session.render`，是本地 GPU 执行路径，不经过 `mediaTasks`/Wallet，也没有项目预算记录。
- Canvas 节点的媒体生成最终通过 `/api/ai/media/generate` 或 Agent 工具进入，但当前没有统一项目预算服务，因此无法保证所有来源都被同一门禁覆盖。
- `packages/nodeShared/src/components/budgetControl.vue` 与 Agent `projectBudget` 工具直接修改项目预算文件，不属于服务端统一预算服务。

### 1.5 当前可能的重复扣费/重复任务风险

- `/api/ai/media/generate` 不带 `taskId` 时由服务端随机生成 `executionTaskId`，同一用户重复点击会生成新的 taskId；Wallet 侧不能自动识别这是同一个业务请求。
- Production 单项生成没有统一 `requestId` 幂等；调用方重试会创建新的 media task。
- 媒体任务的 retry 使用新 taskId，旧任务可能已结算；若上层批处理没有把 Attempt 与业务操作关联，容易在费用报表中重复计算。
- 文本 `generateText` 直接调用 `streamAi` 时可能拿到 `configured.execution` 但未调用 `modelGateway.run`，没有统一计费结算。
- `mediaTasks` 的 `chargeId` 和 taskId 幂等保护只覆盖单个媒体任务；Batch 父任务、Production 记录和 Project Budget 之间还没有统一 operationId。

### 1.6 预算与报价重复计算情况

- `mediaTasks.start` 通过 `getMediaPrice` 写入 `quote`，随后 `prepareCharge` 再通过 `modelGateway.reserveSnapshot` 预占；两者分别属于“展示报价”和“钱包预占”，但如果再加入 Project Budget 报价，必须避免把三者简单相加。
- `getMediaPrice` 在 modelGateway 模式下返回模型路由价格；本地 provider 的 `getPrice` 文本可能为 `"¥0（本地）"`、`"未知"` 或供应商自定义字符串，不能假设是可解析的十进制金额。
- 当前没有统一的 quote → reserve → settle → release 状态机；新设计必须保证同一 operationId 只产生一条有效预占和一个终态。

### 1.7 并发任务可能突破项目预算

当前 `.solodrama/budget.json` 没有服务端原子预占：

```text
请求 A 读取 spent = 1000，remaining = 1000
请求 B 同时读取 spent = 1000，remaining = 1000
A 通过检查，B 也通过检查
两个任务同时提交 → 超出项目预算
```

即使后续简单增加“检查后写文件”，在检查与写入之间仍有竞态。前端按钮和内存 Map 都不能代替服务端原子性。

### 1.8 BatchBudgetPort 当前实现状态

当前 `apps/server/src/utils/production/batch/budget.ts` 只有接口边界：

- `capability()`：
  - modelGateway 开启返回 `walletOnly`；
  - 否则返回 `unavailable`；
  - 尚不会返回 `projectBudget`。
- `quoteBatch()`：
  - 仅在 walletOnly 时逐个调用 `getMediaPrice`；
  - 结果未接入批量媒体计划金额汇总。
- `reserveBatch()`：返回 `delegatedToMediaTasks: true` 占位结果。
- `reserveAttempt()`、`settleAttempt()`、`releaseAttempt()`：明确抛出“由 mediaTasks 负责”的边界错误。
- `reconcileAttempt()`：返回 `"unknown"`。
- `summarize()`：返回空成本汇总。

因此当前 BatchBudgetPort 不能被宣称已经接入 Project Budget；Batch 提交仍会因 `costLimit` 得到 `BATCH_BUDGET_UNAVAILABLE`。

### 1.9 取消、超时和未知供应商提交状态

现有 mediaTasks 行为：

- 成功结果：`modelGateway.finalize` 结算，`chargeStatus=settled`；有 checkpoint 文件但结算无法确认时保留 `pendingReview`。
- 明确未提交/失败：`releaseCharge` 释放预占；`notSubmitted` 与 `failed` 有区别。
- 取消：先落盘 `cancelled`，再释放未使用预占；已有 checkpoint 文件时不能当成全额退款。
- 中断：`state=interrupted` 保留预占；如果提交状态未知，`checkpoint.submissionState` 变为 `unknown`，不能自动重新提交。
- 超时/待核对：不一定释放预占；费用可能已由供应商产生但金额未知。

Project Budget 必须复用这一语义，不把 `failed` 一律当作 0，也不把未知提交当成未扣费。

### 1.10 多租户与项目归属

- 媒体任务使用 `owner`/`ownerUserId` 校验用户归属；`modelGateway` 的计费上下文使用 actor。
- BatchStore 使用 `workspaceKey`、`projectId`、`tenantId`、`actorId` 进行作用域校验。
- 现有 `.solodrama/budget.json` 不存储租户/项目元数据，前端可以按工作区文件路径直接改写，缺少服务端项目归属校验。
- 新 Project Budget 必须在服务端根据当前 workspace/Production 文档解析 `projectId`，从服务端认证上下文获取 actor/tenant，不接受客户端伪造字段。

## 2. 设计原则

1. **Wallet 与 Project Budget 独立**
   - Wallet：用户或租户实际支付余额，由 `modelGateway`/`@solodrama/multi-tenant-billing` 管理。
   - Project Budget：项目级上限和费用流水，由服务端 ProjectBudgetStore 管理。
   - 两者不能合并，Wallet 余额不能代替项目预算，项目预算不能代替 Wallet 预占。
2. **服务端唯一权威**
   - 所有预算读取、限额修改、预占、结算、释放和核对必须经过服务端 `ProjectBudgetService`。
   - 前端、Agent 工具和插件不能直接写正式预算账本。
3. **先预占后执行**
   - 任何可能产生供应商费用的操作，在提交供应商/耗时执行器前完成预算 reserve。
   - 预占失败不得调用供应商。
4. **不可变历史 + 关联冲正**
   - 已结算/已释放/待核对记录不覆盖；状态变化追加新的关联流水。
   - 冲正追加 `reversed` 记录并关联被冲正记录，不删除旧记录。
5. **未知不为零**
   - 无可靠报价或实际金额时使用 `unknown`/`pendingReview`，不写成 0。
   - 不同币种独立汇总，不做跨币种相加。
6. **单文件、短临界区**
   - 预算文件通过 `lockWorkspaceFiles` + 原子写入 + revision CAS 保护。
   - 不在等待供应商期间持有预算文件锁。
7. **不破坏历史**
   - 旧 `.solodrama/budget.json` 的 `currency`、`budget`、`entries` 继续可读；不删除旧 entries，不重置已有预算文件。
   - 旧 API、旧媒体任务、旧 GenerationJob 和旧 Wallet 记录兼容。

## 3. 数据模型

### 3.1 预算文件兼容结构

继续使用工作区文件：

```text
.solodrama/budget.json
```

在保留旧字段的基础上扩展：

```ts
type ProjectBudgetFile = {
  schemaVersion: 1;
  revision: number;                    // 服务端 CAS 修订，从 0 开始
  currency: "CNY" | "USD";             // 旧字段，保留并作为主显示币种
  budget: number | null;               // 旧字段，保留；更新主币种时同步
  entries: LegacyBudgetEntry[];        // 旧手工/Agent 记录，保留不删除
  limits: Array<{ currency: "CNY" | "USD"; amount: string }>; // 新多币种上限，十进制字符串
  ledger: ProjectBudgetLedgerEntry[];  // 新不可变流水
  history: ProjectBudgetChange[];      // 限额修改审计
  updatedAt: number;
};
```

兼容规则：

- 旧文件只有 `currency`/`budget`/`entries` 时，读取器自动把它们解释为：
  - 该 currency 的初始上限；
  - `entries` 作为只读 legacy 历史成本。
- 新服务首次写入时保留旧字段和 legacy entries，不删除、不覆盖旧成本。
- 新预算上限使用 `limits`；如果 `limits` 中没有某币种而上限仍存在旧 `budget`/`currency`，读取时按兼容规则提供该币种上限。
- 金额统一保存为十进制字符串，计算使用最小货币单位的 BigInt，避免浮点累计误差。

### 3.2 ProjectBudgetLedgerEntry

新流水为追加式事件，而不是覆盖式对象：

```ts
type ProjectBudgetLedgerStatus =
  | "estimated"
  | "reserved"
  | "settled"
  | "released"
  | "pendingReview"
  | "unknown"
  | "reversed";

type ProjectBudgetLedgerEntry = {
  id: string;                         // 服务端 UUID
  operationId: string;                // 业务幂等键：taskId/attemptId/requestId
  projectId: string;
  tenantId: string | null;
  operationType:
    | "mediaTask"
    | "productionMedia"
    | "episodeVideo"
    | "longVideo"
    | "canvasMedia"
    | "agentMedia"
    | "textModel"
    | "other";

  batchId?: string;
  batchItemId?: string;
  episodeId?: string;
  shotId?: string;
  generationJobId?: string;
  mediaTaskId?: string;
  attemptId?: string;
  walletRequestId?: string;

  provider?: string;
  model?: string;
  currency: "CNY" | "USD";

  estimatedAmount?: string;
  reservedAmount?: string;
  settledAmount?: string;
  releasedAmount?: string;

  status: ProjectBudgetLedgerStatus;
  relatedEntryId?: string;           // settled/released/reversed 关联的预占/原流水
  reversalOf?: string;                // reversed 流水指向被冲正流水
  actorId?: string;
  requestId?: string;
  error?: string;

  createdAt: number;
  settledAt?: number;
  updatedAt: number;
};
```

字段按需写入；不为不存在的信息制造 0 或空关联。

### 3.3 事件语义

- `estimated`：报价快照，记录 quote，不代表占用。
- `reserved`：创建活动预占，必须有 `operationId`、currency 和 reservedAmount（如果报价已知）。
- `settled`：实际结算；关联原 reserved 流水，记录 settledAmount；差额可作为 releasedAmount。
- `released`：释放未使用预占；关联 reserved 流水。
- `pendingReview`：供应商已接单/结果或金额待核对，保留预占，不记为 settled。
- `unknown`：无法可靠确认费用，保留 unknown 计数，不写 0。
- `reversed`：冲正；关联被冲正的 settled/reserved 流水，不删除原记录。

同一 `operationId` 的 summary 以事件重放得到当前有效状态。重复 request 不能产生第二条有效预占。

## 4. ProjectBudgetService API

新增服务端模块：

```text
apps/server/src/utils/projectBudget/
  index.ts        # 对外服务、查询和操作
  store.ts        # budget.json 读取、锁、revision/CAS、原子写入
  schema.ts       # 服务端预算输入/输出 schema
```

共享类型放在：

```text
packages/production/projectBudget.ts
```

核心接口：

```ts
getProjectBudget(cwd, options?)
updateProjectBudget(cwd, expectedRevision, input, actor?)
quoteProjectOperation(cwd, input)
reserveProjectBudget(cwd, input)
settleProjectBudget(cwd, input)
releaseProjectBudget(cwd, input)
reconcileProjectBudget(cwd, input)
getProjectBudgetSummary(cwd, options?)
```

### 4.1 报价

`quoteProjectOperation` 是只读的（或显式 `persistEstimate: true` 才追加 estimated 流水）：

- 输入：operationId、operationType、provider/model、媒体/文本报价来源、currency、可选 batch/task 关联。
- 输出：`estimatedAmount`、currency、limit、是否可预占、是否缺少报价。
- 没有可靠报价时返回 `available: false`/`unknown: true`，不返回 0 作为伪报价。
- 不在 quote 内调用任何供应商执行函数；只读取 modelGateway/Provider 的价格能力。

### 4.2 原子预占

`reserveProjectBudget` 在一个预算文件锁临界区内完成：

1. 读取当前 budget.json 和 revision；
2. 若 `operationId` 已存在有效预占：
   - 请求指纹一致：幂等返回原流水；
   - 指纹不一致：返回 `PROJECT_BUDGET_IDEMPOTENCY_CONFLICT`；
3. 重放该币种 ledger，计算：
   - `settled`；
   - 活动 `reserved`；
   - `pendingReview` 保留预占；
   - `unknown` 计数；
   - `available = limit - settled - activeReserved - pendingReview`（如果 limit 已设置）；
4. 如果设置了 limit 且 `requiredAmount` 超过 available，返回 `PROJECT_BUDGET_EXCEEDED`，不追加流水；
5. 追加一条 `reserved`（或必要时的 `estimated` + `reserved`）流水；
6. 增加 revision，原子写入并返回新的 summary/entry。

预占必须使用同一个 operationId，不依赖调用方先单独“查询再修改”。

### 4.3 结算、释放和核对

- `settleProjectBudget` 只接受已有 reserved/pendingReview 的操作；追加 `settled` 关联流水；重复调用幂等。
- `releaseProjectBudget` 只释放未结算预占；追加 `released` 关联流水；重复调用幂等。
- `reconcileProjectBudget` 支持：
  - `notSubmitted` → `released`；
  - `usage/actual` → `settled`；
  - `acceptedUnknown` → `pendingReview`；
  - `unknown` → `unknown`；
  - `reverse` → 追加 `reversed` 关联流水。
- 同一 operationId 的最终状态不可静默改写；不同结果需要显式冲正流水。

### 4.4 预算调整

`updateProjectBudget`：

- 必须携带 `expectedRevision`；
- 校验 actor、项目/租户归属；
- 校验限额为非负十进制金额；
- 只更新指定 currency 的 limit（可清空）；
- 保留旧 `entries`/`ledger`，追加 `history` 记录 actor、旧/新限额和时间；
- 更新旧 `currency`/`budget` 镜像以兼容旧 UI/工具；
- 不允许前端直接写 `.solodrama/budget.json`。

## 5. 并发、CAS、锁和恢复

### 5.1 单进程本地文件边界

当前仓库本地项目使用 `lockWorkspaceFiles` + `writeAtomic`。ProjectBudgetStore 复用这两个原语：

```text
lockWorkspaceFiles([budgetPath])
→ read budget.json
→ 检查 revision / 重放 ledger / 计算 available
→ 追加不可变事件
→ revision + 1
→ writeAtomic
→ finally release
```

锁只覆盖短临界区，不覆盖 AI/供应商等待时间。

### 5.2 恢复窗口

由于 Wallet（SQL/多租户）和预算文件（工作区文件）不能形成单一 ACID 事务，必须定义恢复顺序：

1. 先完成 Project Budget reserve（或记录显式唯一 operationId）；
2. 再执行 Wallet reserve；
3. 若 Wallet reserve 明确失败，立即 release Project Budget 预占；
4. 若执行器在两者之间崩溃，恢复扫描发现 reservation 没有 Wallet charge/媒体任务：
   - 可证明未提交：release；
   - 无法确认：pendingReview/unknown，不自动再次预占；
5. 成功结果以 mediaTasks/Wallet 终态为准，更新 Project Budget 为 settled；
6. 明确未提交/取消/失败以 release 收口；已接单但结果未知保留 pendingReview/unknown。

### 5.3 多实例边界

`lockWorkspaceFiles` 是单进程锁；`writeAtomic`/revision 可检测部分竞争，但不能替代共享事务。当前阶段必须明确：

- 本地独立运行和单 server 进程可保证预检与预占原子性；
- 多实例/云端部署必须把 ProjectBudgetStore 替换为统一的 SQLite/MySQL ORM 事务实现，使用条件更新、唯一 operationId 和 `FOR UPDATE`/等价并发控制；
- 在未实现共享事务前，不得宣称多实例并发预算安全，也不得将本地锁作为分布式锁。

## 6. Wallet 与 Project Budget 协调

### 6.1 顺序

```text
报价
→ Project Budget reserve（项目上限）
→ Wallet reserve（用户实际余额，modelGateway）
→ 调用模型/媒体执行器
→ Wallet settle/release
→ Project Budget settle/release/pendingReview/unknown
```

Project Budget 和 Wallet 各自记录独立状态，不共享账本。

### 6.2 失败处理

- Project Budget 拒绝：不调用 Wallet，不调用供应商。
- Wallet 拒绝（余额不足/账号禁用）：释放 Project Budget 预占，不调用供应商。
- Wallet 已预占但执行器明确未提交：释放 Wallet，释放 Project Budget。
- Wallet 已结算：Project Budget 以实际结算金额 settled；不得按预计金额重复结算。
- Wallet 返回 pendingReview/unknown：Project Budget 保留 pendingReview 或 unknown，不能记 0。
- 取消：已完成子任务保留结算；未提交子任务释放；未知供应商任务进入待核对。
- 重试：新 Attempt/新 taskId/新 walletRequestId 对应新 operationId；旧预占/结算保留历史。

### 6.3 本地模式

本地模式没有多租户 Wallet 时：

- 仍必须经过 Project Budget reserve；
- provider 返回 `"¥0（本地）"` 或明确本地无费用时，可以按 0 记录并标记本地来源；
- provider 返回未知时，记录 unknown/pendingReview，不按 0；
- 不允许“没有 Wallet 所以直接跳过 Project Budget”。

## 7. 所有收费入口的接入矩阵

| 入口 | 当前执行器 | 接入方式 |
|---|---|---|
| Production 单项媒体生成 | `mediaTasks.start` | mediaTasks 统一预算适配器，传入 production target/batch 关联 |
| Batch Worker 媒体项 | `mediaTasks.start` | BatchBudgetPort 转真实 ProjectBudgetService，使用 batchId/batchItemId/attemptId |
| 多分集逐镜视频 | `startProductionGeneration` → mediaTasks | 每段 Attempt 独立 Project Budget 预占，父 episodeVideoJob 关联 |
| Tela 长视频 | `tela` serve session 直接渲染 | 新增 LongVideoBudgetAdapter：分段渲染前后预留/结算/释放，关联 jobId/segmentIndex |
| Canvas 媒体节点 | `/api/ai/media/generate` 或 Agent | 统一进入 mediaTasks 或预算适配器，传 canvasPath/nodeId |
| Agent 媒体生成 | `mediaTasks` 或本地 `generateMedia` | 移除直接 `generateMedia` 绕过，全部经过统一媒体预算适配器 |
| `/api/ai/media/generate` | mediaTasks 或本地 generateMedia | 不带 taskId 也走统一 mediaTasks/预算路径 |
| 文本模型路由 | `modelGateway.run` 或直接 `streamAi` | `utils/production/ai.ts` 改为统一文本预算/网关适配器；所有正式 text 调用经过服务端门禁 |
| Canvas/Agent 文本调用 | `streamAi` 入口 | 统一文本预算适配器，按 requestId 预占/结算 |
| 旧 Agent `projectBudget` 工具 | 直接写 budget.json | 改为调用服务端 Project Budget API/上下文，不再直接覆盖权威文件 |

## 8. BatchBudgetPort 正式映射

Phase 2.5 已有接口保留，不新建第二套预算账本。Phase 3 实现真实端口：

```text
capability()          → "projectBudget"（ProjectBudgetService 可用）
quoteBatch()          → 汇总每个子项报价，按 currency 分组；未知项单列
reserveBatch()        → 对批次计划做整批预占，或持久化批次父级预占索引
reserveAttempt()      → 每个 Attempt 独立 operationId 预占
settleAttempt()       → 使用 mediaTasks/Wallet 实际金额结算到 Project Budget
releaseAttempt()      → 子项明确失败/取消后释放未使用预占
reconcileAttempt()    → 根据 mediaTasks checkpoint 决定 settled/released/pendingReview/unknown
summarize()           → 按 batchId 汇总父任务 ledger
```

父子汇总规则：

- 父批次 `costEstimate` 来自子项报价按币种汇总；
- 父批次实际成本来自子项已结算/pendingReview/unknown 状态，不用客户端计算；
- 父任务失败不自动把已结算子项释放；
- 重试 Attempt 形成新的预算流水，旧 Attempt 保留；
- `BatchBudgetPort` 不直接操作 Wallet，仍由 `mediaTasks`/`modelGateway` 负责钱包。

## 9. 工作台、成本台账与 API

服务端新增接口建议：

```text
GET  /api/production/budget/get?directory=...
PUT  /api/production/budget/update
GET  /api/production/budget/summary?directory=...&currency=...
GET  /api/production/budget/ledger?directory=...&batchId=...&limit=...&offset=...
```

接口要求：

- `resolveWorkspace` + `requestIdentity`；
- `expectedRevision` 更新预算；
- 任何预算修改保留 actor/operation history；
- 返回数据按 currency 分组，不允许把 CNY 与 USD 相加；
- 成本台账读取只读，不触发供应商或钱包操作；
- 工作台保留现有视觉结构，只把预算卡片和成本页数据源切换到服务端 API，不进行 `productionPanel.vue` 大规模拆分。

成本页至少展示：

- 项目总预算（按币种）；
- 已结算；
- 活动预占；
- 可用预算；
- pendingReview；
- unknown 数量；
- 分集 / Shot / Asset / Batch 父任务 / Attempt 费用；
- provider/model/time 统计。

## 10. 安全、多租户和资金保护

- 服务端根据 `resolveWorkspace` 解析实际项目目录，再读取 Production 文档获取 `projectId`。
- tenantId 来自服务端认证上下文；不接受客户端传入的 projectId/tenantId/actorId。
- ledger entry 保留 actorId、请求 ID、batch/item/attempt 关联，供 Phase 4 审计使用。
- 预算文件不执行删除性迁移；旧 entries 只读保留。
- 不把前端成本估算或 `budget.json` 旧 entries 当作业钱包结算凭据。
- 供应商已提交但未知时，保留预占/pendingReview，不自动重试或退款。
- 任何收费入口缺预算上下文时必须拒绝，而不是静默放行。

## 11. 历史兼容与迁移

- 旧 `.solodrama/budget.json` 可继续读取；新字段全部可选/default。
- 旧 `entries` 不删除；legacy unknown 保持 unknown 计数。
- 旧 `packages/tools/projectBudget` 工具保留兼容读取能力；写操作必须改为服务端上下文或明确拒绝直接写权威账本。
- 旧 `budgetControl.vue` 改为服务端读取/更新；旧项目中未设置 `budgets` 时使用旧 `currency/budget` 作为主币种上限。
- 不迁移、不覆盖旧媒体任务、Wallet 账目、GenerationJob、ShotTake、EpisodeVideoJob、Canvas binding 或 Production revision。
- 回滚策略：停止新 ProjectBudgetService 写入口后，旧 `.solodrama/budget.json` 仍可读；新 ledger 不删除，供审计或后续版本处理。

## 12. 已知风险和行为边界

1. 当前本地文件锁不是分布式锁；多实例部署前必须替换为数据库事务/条件更新。
2. Wallet 与预算文件是跨存储协调，存在可恢复窗口，不宣称跨 Store ACID。
3. 价格能力因 provider 而异；无可靠金额必须进入 unknown/pendingReview，不能强行用报价替代实际结算。
4. Tela 本地 GPU、本地 TTS 等本地执行器可能是 0 成本或未知成本，必须依据 provider 真实价格声明，不按“未调用 Wallet”推导 0。
5. 长视频当前执行器直接使用 Tela，不是 mediaTasks；必须通过专用预算适配器接入，不得直接放过。
6. 文本模型 `generateText` 当前绕过 `modelGateway.run`，需要作为 PB-05 的硬修复项。
7. 旧 Agent `projectBudget` 工具和 `budgetControl.vue` 的直写路径必须在 PB-05/PB-07 收口，否则仍存在绕过。
8. 预算文件 ledger 会随历史增长，本阶段采用有界/可审计读取和分页；不通过删除历史控制文件大小。
9. 多币种必须按 currency 分别计算；无跨币种汇率换算，不自动合并不同币种。

## 13. 实施批次

| 批次 | 内容 | 验收 |
|---|---|---|
| PB-01 | 现状复核与本设计文档 | 本文件完成；不修改业务行为 |
| PB-02 | Project Budget Store、兼容 budget.json、基础 ledger/schema | 旧 budget.json 可读；revision/CAS/原子写入；ledger 追加不覆盖 |
| PB-03 | 原子预占、结算、释放、核对、幂等和并发控制 | 并发请求不能突破限额；重复 operationId 不重复预占；未知不为 0 |
| PB-04 | Production、Batch、Episode、Long Video 接入 | 所有入口在供应商/渲染前经过预算门禁；父子费用可汇总 |
| PB-05 | Canvas、Agent、AI 媒体、文本模型和旧预算工具收口 | 无直接 generateMedia/streamAi/本地渲染绕过；旧工具不能直接篡改权威账本 |
| PB-06 | BatchBudgetPort 正式接入和多级成本汇总 | capability=projectBudget；Batch/Attempt/父子成本准确；重试/取消/未知正确 |
| PB-07 | 成本台账 UI、预算 API、权限和最终回归 | 项目预算/已结算/预占/可用/待核对/unknown/分集/Shot/Batch/Attempt 展示；权限和旧项目兼容 |

每批遵守仓库规范：不新增测试文件、测试脚本、框架或 fixture；使用已有 typecheck/build/routes 和临时目录手动验证（HTTP/服务层）；每批独立提交。

## 14. 最终验收标准

- 同一项目并发提交不能突破预算。
- 同一幂等请求不会重复预占或重复扣费。
- 重试使用新 Attempt ID，不重复结算旧 Attempt。
- 取消正确释放未使用预算，已产生费用保留。
- 未知费用进入 pendingReview/unknown，不变成 0。
- CNY/USD 相互隔离，不跨币种求和。
- 所有收费入口都有服务端 Project Budget 控制。
- Batch 父子费用汇总准确。
- Wallet 与 Project Budget 不重复扣费。
- 多租户、项目权限和操作人无法绕过。
- 旧 `.solodrama/budget.json`、旧 API、旧任务和旧项目数据可继续使用。

## 15. 与 Phase 4 的审计关联

为 Phase 4 预留：

- `actorId`
- `operationId` / `requestId`
- `projectRevision`（可选）
- `budgetRevision`
- `batchId` / `batchItemId` / `attemptId`
- `sourceTaskId` / `mediaTaskId` / `walletRequestId`
- `settledAmount` / `releasedAmount` / `unknown` / `pendingReview`
- `reversalOf` / `relatedEntryId`

本阶段不提前实现完整审批事件或 Delivery Record；只确保费用流水字段和关联可以支撑后续审计。
