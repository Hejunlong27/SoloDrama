# CanvasBridge 统一管理与双向同步设计（Phase 2.0）

> 执行分支：`codex/canvasBridge`
> 基线：`codex/productionControl` 的 Phase 1 最终提交 `6112bbfbf63aa4ad94ed6f97a06eae11b9e015a3`
> 状态：Phase 2.0 现状复核与设计

## 1. 架构结论

Production 是正式剧本、角色、场景、道具、镜头、Take、时间轴和交付素材的唯一权威来源。Canvas 是自由创作和实验空间，节点输出只有在用户显式导入后才成为 Production 数据。自动扫描只负责发现与差异计算，不得自动确认、替换或删除正式内容。

Phase 2 建立唯一的服务端 `canvasBridge`：

- `previewCanvasSync()`：只读扫描 Canvas 来源和既有绑定结果。
- `diffCanvasSync()`：按规范化内容 Hash 计算未变化、单向变化、双向冲突、来源缺失和目标缺失。
- `importCanvasChanges()`：显式把 Canvas 来源导入 Production，和绑定在同一次 Production 原子保存中提交。
- `publishProductionChanges()`：把正式 Production 实体发布到指定 Canvas，并记录来源身份、版本和双方基线 Hash。
- `resolveCanvasConflict()`：按明确策略采用 Canvas、保留 Production、创建安全副本或人工合并。

旧 `previewCanvasSources`、`importCanvasSource` 只作为兼容适配入口委托该服务；`projectSync` 不再处理 Canvas 来源。

## 2. 复核后的三条真实通道

### 2.1 Canvas → Production 显式导入

调用链：

`POST /api/production/canvas/import` → `routes/production/canvas/import.ts` → `utils/production/canvasImport.ts::importCanvasSource()` → `store.ts::mutateProduction()` → `saveProduction()`。

`GET /api/production/canvas/sources` → `previewCanvasSources()`，读取项目内最多 4000 个、单文件不超过 8 MiB 的 JSON，识别 `solodramaCanvas: true` 及文本、图片、视频、音频节点。

旧绑定字段：

```ts
{
  id; sourceId; entityType: "episode" | "character" | "location" | "prop" | "shot" | "asset";
  entityId; canvasPath; nodeId; relation: "source" | "reference" | "output";
  sourceHash; importedAt;
}
```

旧 `sourceId` 是 `sha256(canvasPath, nodeId)`，旧 `sourceHash` 把节点 JSON、媒体路径和预览文本一起序列化，容易受到布局和路径变化影响，不能可靠代表实际内容。

### 2.2 Canvas / 项目文件自动扫描

调用链：

`POST /api/production/pack/sync` → `routes/production/pack/sync.ts` → `packImport.ts::syncPackProduction()` → `projectSync.ts::syncProjectFiles()` → `saveProduction()`。

自动扫描原逻辑会把 Canvas 分镜总图创建为 `confirmed: true` 的 Asset/StoryboardSheet/Cell，并把 Canvas 角色图自动创建为 `confirmed: true` 的 Asset/Reference/Variant/提示词；成片视频也会自动创建 `confirmed: true` Asset、选中 Take 和时间轴项。这些写入会改变正式 Production 语义，必须取消。自动扫描默认入口改为只读，显式用户同步才能进入兼容 apply 路径，且 Canvas 来源不再由 `projectSync` 写入。

### 2.3 Production → Canvas 发布

旧调用位于 `apps/web/src/pages/workspace/index.vue` 的 `publishProductionAssetToCanvas()` 与 `syncProductionToCanvas()`，直接操作 Vue Flow 运行时节点并按 label 找重复项；节点重命名后会重复创建，也没有 Production 实体 ID、revision 或同步 Hash。漫画工作台 `comicStudioWorkbench.vue` 也有同类素材发送逻辑。Phase 2 改为服务端 Publish 及兼容前端适配器，不保留第二套绑定判断。

## 3. 统一身份和内容 Hash

- `sourceId` 仍由规范化 `canvasPath` 与 `nodeId` 计算，作为来源定位身份，不因节点内容变化而变化。
- 新增 `canvasPath + nodeId + entityType + entityId + relation` 联合绑定身份；同一来源可记录显式来源关系和 Production 输出关系，避免覆盖旧记录。
- Canvas 内容 Hash 只覆盖实际业务内容：
  - 文本：规范化换行后的正文；
  - 图片/视频/音频：媒体文件字节 SHA-256、MIME、标签以及会影响导入结果的相关提示词；不使用绝对路径、mtime、布局坐标或生成时间。
  - 文件缺失时记录显式缺失标记，不用路径替代内容。
- Production 内容 Hash 基于绑定目标的可比较业务字段和实际媒体内容，忽略数组/对象键顺序及运行时时间戳。
- Hash 使用稳定 JSON 序列化后 SHA-256（64 位小写十六进制）。

## 4. 绑定模型（兼容扩展，不提升 schemaVersion）

`canvasBindingSchema` 保留全部旧字段，并增加可选字段：

```ts
{
  productionEntityId?: string;       // 新写入与 entityId 相同，兼容读取时回退 entityId
  productionRevision?: number;       // 末次同步后的 Production revision
  entityRevision?: number;           // 目标实体自身 revision
  canvasHash?: string;               // 末次同步确认的 Canvas 内容 Hash
  productionHash?: string;           // 末次同步确认的 Production 内容 Hash
  syncStatus?: "synced" | "canvasChanged" | "productionChanged" | "conflict" | "sourceMissing" | "targetMissing";
  lastSyncedAt?: number;
  updatedAt?: number;
}
```

旧绑定只有 `sourceHash` 时仍可由 Zod 直接读取。缺省解释为：

- `canvasHash` 回退旧 `sourceHash`；
- `productionHash` 缺失时不得假定无变化，Diff 标为 `legacyBaselineUnknown` 并保守处理；
- `productionEntityId` 回退 `entityId`；
- `syncStatus` 在读取时动态计算，不批量改写历史记录。

Production 级 `schemaVersion` 维持 1/2；新字段均为可选或有默认值。回滚到旧版只会忽略新增字段，不会丢失旧绑定。新增操作记录同样采用可选默认数组，并限制长度，不改变既有索引与快照格式。

## 5. Diff 与冲突状态机

| Canvas 实际 Hash | Production 实际 Hash | 结论 | 建议动作 |
|---|---|---|---|
| 等于基线 | 等于基线 | unchanged | 无需同步 |
| 变化 | 等于基线 | canvasChanged | import |
| 等于基线 | 变化 | productionChanged | publish |
| 变化 | 变化 | conflict | 必须显式选择策略 |
| 来源不存在 | 目标存在 | sourceMissing | 不自动删除目标 |
| 来源存在 | 目标不存在 | targetMissing | 重新绑定或创建候选 |

冲突处理策略：

- `useCanvas`：显式以 Canvas 内容更新绑定目标。
- `keepProduction`：显式把 Production 内容重新发布到对应 Canvas 节点。
- `createCopy`：保留原 Production 目标，创建未确认副本实体并把绑定转到副本。
- `merge`：仅对安全文本类型接受人工合并结果，同时更新两端并刷新基线。

不允许 last-write-wins。来源缺失不触发删除。

## 6. 原子性、并发和权限

- Production 写入统一经 `mutateProduction()` / `saveProduction()`，复用 revision CAS、文件锁、历史快照、正文外置和 `writeAtomic`。
- Import/Conflict 的单次请求先在内存预计算完整结果，再调用一次 Production 原子提交；中途失败不留下半套实体。
- Publish 先完整验证 Production 修订和全部 Canvas 路径，再原子写 Canvas，最后以 CAS 原子写 Production 绑定。Production CAS 失败时，Canvas 上的新节点携带 bridge 元数据，重试可原地完成绑定，不重复创建；绝不部分写入 Production。
- 所有文件路径相对工作区，经 `resolveWorkspacePath()` 阻止绝对路径、`..`、符号链接和越界。`resolveWorkspace()` 完成租户/用户工作区授权；操作人从 `requestIdentity()` 获取，不信任请求体。
- 幂等：相同来源、相同内容、相同目标重复 Import 返回既有文档和绑定；请求可携带 `requestId`，已完成的同一请求直接返回。Publish 按绑定身份复用节点。

## 7. API 与模块边界

新增接口（每文件一个 HTTP 方法）：

- `GET /api/production/canvas/sources`：兼容 Preview。
- `GET /api/production/canvas/diff`：统一 Diff。
- `POST /api/production/canvas/import`：兼容 Import 并委托 Bridge。
- `POST /api/production/canvas/publish`：正式实体/文档 Publish。
- `POST /api/production/canvas/conflict/resolve`：冲突处理。

统一实现位于 `apps/server/src/utils/production/canvasBridge.ts`；`canvasImport.ts` 只保留旧导出和响应适配。前端只负责选择目录/节点和展示冲突，不再自行决定 confirmed、Hash 或绑定。

## 8. 兼容与回滚

- 不删除旧 API、旧 Canvas 节点、历史 Canvas binding 或 Production Asset。
- 不批量重置历史 `confirmed` 或用户人工时间轴。
- 不主动改写旧绑定；首次同步时才补齐新基线字段，并保留原有 `id/sourceHash/importedAt`。
- 新操作记录和绑定字段均为向后兼容扩展。回滚后旧代码可继续读取旧字段；不会自动撤销 Phase 2 前写入的历史业务数据。
- 若后续必须执行破坏性迁移，先给出独立迁移与回滚方案并等待明确确认。
