# SoloDrama 流水线修复阶段交接

更新时间：2026-12-03（Asia/Hong_Kong）

## 1. 对话中断根因

两条相关会话最终都因同一个上游限制失败：

```text
decoded body exceeds 50331648 bytes
```

即单次请求解码后的请求体超过 48 MiB，不是业务代码异常，也不是 SSH 或 GPU 故障。

对应证据：

- 原会话：`C:\Users\15274\.codex\sessions\2026\12\03\rollout-2026-12-03T16-24-27-01a23b01-3fc1-7480-a5d4-5d71ac572601.jsonl`
  - 会话标题：接管仙宫云镜像并推进流水线
  - 在 `task_complete` 事件中连续出现同一 48 MiB 错误；最后一次“请给我一份交接文档”也没有成功执行。
- 接管会话：`C:\Users\15274\.codex\sessions\2026\12\03\rollout-2026-12-03T17-53-09-01a23b52-73f7-7d12-a845-73ec5ce9579c.jsonl`
  - 会话标题：继续修复 SoloDrama 流水线
  - `ordinal 692` 的 `task_complete` 错误为同一 48 MiB 限制。

主要放大因素：多次把 10 MB 左右的整帧 PNG 直接送入模型上下文，以及读取并保留了较长命令输出/会话原文。后续必须压缩图片、裁剪区域、限制输出长度，并在阶段完成后写文件检查点。

## 2. 用户要求

1. 修复 TikTok Drama Center / SoloDrama 流水线的通用字幕烧录问题：
   - 字号过大；
   - 字幕放在画面垂直中间、水平居中；
   - 上下左右安全区以 1080×1920 为基准为 64px；
   - 字幕基于实际成片音频对齐，而不是只按计划片段时长；
   - 避免整集连续字幕，减少 TikTok 风控风险；
   - 消除黑边，避免字幕遮挡画面。
2. 增加流水线管理台账，至少记录剧名、题材、集数、单集时长、总时长、完成时间、GPU 占用时长、发行情况；原计划接入飞书文档，目前本地台账先落地。
3. 按新逻辑重烧前两部剧：
   - `120101-El Jardín de los Ecos`
   - `120102-La Casa que Presta los Días`
4. 检查并补齐第三部 `120103-Mi esposo pobre es un magnate` 的不完整归档。
5. 本地工作副本、仙宫云镜像运行目录、GitHub 仓库保持一致。
6. 分批继续剩余短剧生产，并把完成记录写入台账。

## 3. 当前已落地的本地代码

工作目录：`D:\编程\SoloDrama`

相关未提交文件：

- `packages/tools/tiktokDramaCenter/src/subtitles.ts`（新增）
  - 真实音频区间解析、字幕对齐、最小间隔、覆盖率审计；
  - ASS 固定 `PlayResX/PlayResY`；
  - 字幕字号和安全边距按 1080p 基准缩放；
  - 当前样式为 `Alignment=5`（画面居中），不是贴底。
- `packages/tools/tiktokDramaCenter/src/render.ts`
  - 读取实际媒体时长、音轨和尺寸；
  - 基于实际音频生成/对齐字幕；
  - 黑边检测与裁切；
  - 字幕间隔、覆盖率、单条时长、最终尺寸/音轨/时长校验；
  - 生成 `.subtitle-audit.json`。
- `packages/tools/tiktokDramaCenter/src/production.ts`
  - `postprocessVersion` 从 1 升到 2，强制旧成片重新进入后期；
  - 字幕改为基于已拼接、可用的基础视频生成。
- `packages/tools/tiktokDramaCenter/src/ledger.ts`（新增）
  - 本地 JSON / CSV / Markdown 三种台账；
  - 记录批次、剧名、题材、语言、集数、时长、完成时间、GPU 时长上界、发行路径等；
  - 当前先写本地台账，飞书接入尚未完成。
- `packages/tools/tiktokDramaCenter/src/index.ts`
  - 每部归档后写入台账；
  - 对已交付剧目执行台账补录。

注意：`D:\编程\SoloDrama` 当前有大量其他未提交修改，上述流水线文件不能直接认定全部属于本任务；提交前需按文件范围审查并拆分。

## 4. 已知远端路径

远端实例仍在监听，但尚未确认当前实例是否保留原工作区：

```text
root@kl2p84asur6mp8b4.ssh.x-gpu.com:45163
```

密码仅在原会话用户消息中提供，本文档不复制凭据。

已从旧会话确认的云端路径：

```text
镜像代码目录：~/solodramaCloudWorkbench/packages/tools/tiktokDramaCenter
批次工作区：/root/cloud/solodrama/workspaces/tiktokDramaCenter10EsV2
第二部 RTX 成片：.../drama/002-la-casa-que-presta-los-dias/07-成片/29/Episode29.rtx1080.mp4
第二部发行成片：.../drama/002-la-casa-que-presta-los-dias/09-发行/剧集/Episode29.mp4
```

上一次远端验证的 `cropdetect` 结果约为 `1072:1920:2:0`，说明画面仍存在极窄边缘；新代码中的黑边校验会以实际检测结果决定是否拦截。

## 5. 尚未完成

- 在 `D:\编程\SoloDrama` 执行 `bun run typecheck` 和 tiktokDramaCenter 包构建；当前工作区构建状态需要在接管后重新确认。
- 将本地改动同步到云端镜像运行目录；先备份/比对，再部署。
- 用新渲染器重烧 `120101` 和 `120102`，检查抽帧、音轨、字幕安全区、黑边和时长。
- 检查 `120103` 的 release manifest、本地交付目录和百度网盘实际目录，定位遗漏并补齐。
- 将台账扩展到飞书文档/表格；当前没有确认可用的飞书应用凭据，不能假装已完成。
- 重新启动或继续第 3 部之后的流水线；生产前确认没有旧任务在写同一工作区。
- 本地、云端、GitHub 三端一致性验证。
- 推送时遵循仓库 AGENTS.md 的 HTTPS PAT 凭据辅助脚本规范。

## 6. 防中断约定

后续接管必须遵守：

1. 不直接 `view_image` 10 MB PNG；先缩到最长边约 1280px，或只裁字幕区域。
2. 单次命令输出控制在 8 KB 到 20 KB；大日志先写文件，再分页查看摘要。
3. 不批量打印会话 JSONL 原文；只按 ordinal、事件类型和短摘要读取。
4. 每完成一个阶段，更新本文件并停止等待用户确认，不把长日志继续堆入上下文。
5. 连接远端后保持一个可复用 SSH 会话，避免反复登录和反复传输大图。
6. 改动前先执行只读检查，禁止未经确认删除线上 OSS、数据库、网盘对象或业务记录。

## 7. 新会话启动步骤

1. 阅读本文件。
2. 读取上述两个会话文件中最后 50 个事件，确认没有新的代码或生产状态变更。
3. 在本地执行：

```powershell
bun run typecheck
bun run --filter '@solodrama/tool-tiktok-drama-center' build
```

4. 只读连接远端，检查进程、批次状态、GPU、磁盘和正在运行的 ffmpeg/ComfyUI 任务。
5. 先验证代码和渲染抽帧，再恢复生产；不要直接重跑整批。

## 8. 接管后的实际进度（2026-12-03 20:33）

- 已在本地执行并通过：
  - un run typecheck（全仓）
  - un run --filter '@solodrama/tool-tiktok-drama-center' typecheck
  - un run --filter '@solodrama/tool-tiktok-drama-center' build
- 已修复静音检测尾段边界：音频末尾存在 silence_start 但没有 silence_end 时，不再把尾部静音误判为对白。
- 已用真实 120102 Episode29 素材生成新的 ASS 并抽帧验证：字号 64、Alignment=5、字幕位于垂直中心；抽帧压缩为 42 KB，未再把大图放入上下文。
- 已同步云端 packages/tools/tiktokDramaCenter/src 全部 14 个 TypeScript 文件到：
  - /root/solodramaCloudWorkbench/packages/tools/tiktokDramaCenter/src
  - 旧源码备份：/root/solodramaCloudWorkbench/backup/20261203-subtitle-fix/src
- 云端已生成新构建产物：
  - /root/solodramaCloudWorkbench/build/tools/tiktokDramaCenter.tool.js
- 本地流水线代码已提交并推送：
  - 提交：d695e9c
  - 分支：codex/interactiveDramaFirstPerson
  - 远端：https://github.com/Hejunlong27/SoloDrama.git
- 云端服务进程尚未重启，因此当前正在运行的 SoloDrama 应用仍可能加载旧构建；重启前需确认后台生产链状态和是否存在活跃 ffmpeg/ComfyUI 任务。

## 9. 120103 归档核查结果

百度网盘路径：

`	ext
/apps/bdpan/短剧/120103-Mi esposo pobre es un magnate
`

当前实际内容只有：

`	ext
09-发行/
  S01E01_final_1080p.mp4
  ...
  S01E60_final_1080p.mp4
`

共 60 个最终视频文件，没有：

- .solodrama 制作状态；
-  0-创作、 3-剧本、 4-资产、 5-分镜、 6-提示词、 7-成片、 8-合规；
- elease-manifest.json；
- 发行文案、封面、字幕源文件、权利声明、发布清单。

对照 120101 和 120102，二者的网盘根目录都有完整制作目录树。因此 120103 不是 SoloDrama 标准发行包，只是把 60 个最终视频放进了  9-发行。本地 D:\编程\SoloDrama 和云端当前工作区也没有找到该剧标题对应的源目录，无法只靠现有工作区补齐制作资料。

## 10. 当前后台生产状态

云端仍有一条既有后台链在运行：

`	ext
/tmp/chain-s02-rest.sh
/tmp/run_batch.py /tmp/s02-segments-e20.json s02e20
`

它只把重烧结果写入 /tmp，没有覆盖网盘或正式发行目录。不要杀进程、不要重启 ComfyUI、不要改动批次状态。

## 11. 下次恢复时的安全顺序

1. 等待后台链完成或确认无活跃生产任务。
2. 重启 SoloDrama 服务以加载新的 uild/tools/tiktokDramaCenter.tool.js。
3. 在 /tmp 或独立 staging 目录先重烧一集，检查中心字幕、黑边、音轨和时长。
4. 通过后再批量重烧 120101、120102；优先保留旧版本，不直接覆盖网盘正式文件。
5. 120103 需要先找到原始制作源，或由用户确认是否允许以“仅有最终视频”的现状补齐发行资料；不得伪造缺失资产。
6. 飞书台账仍未接入，当前只有本地 JSON/CSV/Markdown 台账。

## 12. 接管进度（2026-12-03 20:47）

- 已复核两条中断会话尾部：第二部会话在 10:31 UTC 后无新的生产或发布提交。
- 远端当前仍有独立重烧链运行：`/tmp/chain-s02-b3guard.sh` 正在顺序处理 S02E21–E60，当前为 S02E21；产物只写 `/tmp`，不覆盖正式目录。GPU 4090D 占用约 22.7/24.6 GB，b4–b6 守卫进程仍存活。
- SoloDrama 服务 PID 222745 从 12 月 1 日 23:00 UTC 启动，仍加载旧构建；新工具构建时间为 12 月 3 日 12:26 UTC。未在活跃生产期间重启服务。
- 百度网盘只读核查确认：
  - 120101 和 120102 的 `09-发行` 均完整包含 README、release-manifest、剧集、发布清单、封面、文案和版权资料；
  - 两份 manifest 均为旧版，无 `postprocessVersion`，30 集 × 60 秒，1080×1920/30fps，字幕标记为 burned，权利状态 unsigned；
  - 120103 根目录仍只有 `09-发行`，其中仅 60 个 `S01E01_final_1080p.mp4`–`S01E60_final_1080p.mp4`。本地、云端工作区和百度网盘均未找到该剧原始制作源，不能补齐标准制作归档。
- 修复黑边检测边界：`render.ts` 原来仅当检测到至少 16px 缺失才裁切/拦截，会放过已知的左右各 2px 黑边；现已改为 cropdetect 最小可判定值 2px。
- 已验证：
  - `bun run --filter '@solodrama/tool-tiktok-drama-center' typecheck`
  - `bun run --filter '@solodrama/tool-tiktok-drama-center' build`
- 全仓 `bun run typecheck` 已通过；修复提交为 `d45ceed`，已推送到 `origin/codex/interactiveDramaFirstPerson`。
- 云端 `render.ts` 已同步（SHA-256 `aab7566213eb718a5559c4ef6b9b68aa696b7ffced909d989531ec59de25bde1`），并重建 `build/tools/tiktokDramaCenter.tool.js`（SHA-256 `b01ee94e75ac9de03f34af9123720ceb4625516573489fb538192d8e58588a57`）；服务尚未重启。
- 下一步仍是等待 S02 重烧链结束，再重启服务并做单集 staging 验证。不要在当前 GPU 占用期间重启或覆盖正式发行目录。

## 13. GPU 暂停与 staging 重烧进度（2026-12-03 22:28）

- 用户已明确允许暂停 GPU。S02 独立重烧链的守卫与批处理 PID 已用 SIGSTOP 冻结：407042、408552、409929、410774、462387；GPU 已降至 0%，本地 ComfyUI 队列为空。续跑命令为 `kill -CONT 407042 408552 409929 410774 462387`。
- 已把暂停时的 703 个文件（约 1.3 GB）打包并上传百度网盘：`短剧/S02重烧暂存-20261203-1255/s02-reburn-checkpoint-20261203-1255.tar.gz`，含文件清单、逐文件 SHA-256、进程状态和续跑说明。
- SoloDrama 服务已重启并加载最新构建，当前服务 PID 472198。最新提交：
  - `b621764 fix: correct residual video borders`
  - `230e060 fix: constrain aligned subtitle cues`
- 单集 Episode29 验证通过：音频对齐、字幕居中、安全区 64px、11 条字幕、覆盖率 67.3%、最小间隔 0.22 秒、最终 cropdetect 全部帧为 1080×1920:0:0；验证产物已上传到 `短剧/S02重烧暂存-20261203-1255/staging-e29`。
- 120101 已完成 30/30 集 staging 重烧并通过全量校验：
  - 30 集全部 1080×1920、60 秒、H.264 + AAC；
  - 最大字幕覆盖率 81.1%，最小间隔 0.22 秒，最长单条 11.39 秒；
  - 最终黑边检测全部通过；
  - 已上传到 `短剧/S02重烧暂存-20261203-1255/reburn-drama001`，远端确认 30 个正式 MP4 和 validation-summary.json。
- 120102 正在同一 staging 批次中继续重烧，GPU 保持空闲；完成后由 `watchDrama002Upload.sh` 自动上传到 `短剧/S02重烧暂存-20261203-1255/reburn-drama002`。
- 过程中发现并修复两个根因：
  - HEVC 转 x264 后才稳定出现的 2px 黑边，通过一次受控二次校正编码消除；
  - 语音全局分组会把相距数秒的对白合并成 19 秒长字幕，现限制相邻语音间隔、单条跨度并保证最低可读时长。
- 所有 staging 产物均位于工作区 `.solodrama/tiktokDramaCenter/staging/reburn-20261203`，未覆盖正式 `07-成片`、`09-发行` 或网盘现有发行目录。
- 120103 仍只有 60 个最终 MP4，原始制作源仍未找到，不能补齐标准归档。
## 14. staging 完成并恢复旧生产链（2026-12-03 22:57）

- 120102 已完成 30/30 集 staging 重烧并通过全量校验：1080×1920、60 秒、H.264 + AAC，最大字幕覆盖率 56.1%，最长单条 4.35 秒，无最终黑边。
- 120102 的 30 个正式 MP4、字幕/审计文件和 `validation-summary.json` 已上传到 `短剧/S02重烧暂存-20261203-1255/reburn-drama002`，远端复核为 30 个正式 MP4。
- 120101 与 120102 的 staging 均未覆盖正式 `07-成片`、`09-发行` 或网盘现有发行包。
- 之前的 S02 生产链已于 2026-12-03 14:56 UTC 恢复：PID 407042、408552、409929、410774、462387 已执行 SIGCONT。E21 的最后一个片段已完成，当前正在执行 E21 拼接/放大/字幕后处理，完成后继续 E22。
- 恢复瞬间 GPU 为 0%，因为当前处于 CPU 后处理阶段；进入下一段视频生成后会重新占用 GPU。

## 15. v1 字幕回退与 ASR v2 重制（2026-12-03 23:56）

- 用户复核后确认 120101/120102 的 v1 staging 字幕与音频没有真正对齐。v1 目录保留，但不应继续作为交付版本。
- 根因：VAD 只能得到语音区间，不能得到每句实际文本的起止；计划文本与全局语音区间配对后会错位。E29 的 ASR 对照显示 v1 多条字幕会在句子说完前提前消失。
- 新方案：
  - 使用镜像已有 `transformers + torch` 中的 `openai/whisper-small`，从实际成片音频提取词级时间戳；
  - 用动态规划把计划字幕文本与实际 ASR 词序列对齐，保留计划文案但使用真实发音起止；
  - 没有 ASR 时回退计划时间轴，不再使用全局 VAD 分组；
  - 所有路径继续执行 82% 覆盖率上限，避免整集连续字幕。
- 字幕位置已根据参考图改为区域底部约 68.39%：ASS 使用底部居中 `Alignment=2`，`verticalMargin=607`（1080×1920），左右安全边距 64px。
- 已完成 E28/E29 的 ASR 对齐和烧录抽样验证，字幕位置和实际语音区间符合参考。
- v2 后台流程正在运行：
  - `asrBatchV2`：为 120101/120102 共 60 集生成词级 ASR JSON；
  - `asrV2Pipeline`：ASR 完成后自动重烧、全量校验并上传；
  - 目标网盘路径：`短剧/S02重烧暂存-20261203-1255/reburn-asr-drama001` 和 `reburn-asr-drama002`；
  - 日志：`/root/cloud/solodrama/archive/20261203-asr-v2/`。
- 旧 S02 生产链仍在 GPU 上继续运行，未与 CPU ASR/重烧批次共用输出目录。
- 本地提交 `6e5927a fix: align subtitles from ASR word timestamps` 已完成全仓 typecheck；GitHub 推送连续遇到 HTTPS 连接重置，按规范重试后仍未成功，需要网络恢复后重新推送。
- 已上传 ASR 预览：`短剧/S02重烧暂存-20261203-1255/asr-preview`，包含 Episode28、Episode29 的 v2 MP4、SRT 和审计文件。
## 16. 回退第一版字幕对齐（2026-12-04 01:32）

- 根据用户实际观看反馈，ASR 方案不再采用；ASR 重烧批次已停止，未上传的 `asr-v2` 半成品不作为交付版本。网盘 `asr-preview` 仅保留为实验预览，不应作为最终发行版本。
- 对齐逻辑已恢复到最初版本：
  - 按每个分镜的计划时长生成字幕；
  - 有台词的分镜一条字幕，起点跟随分镜累计时间；
  - 连续字幕间保留 0.22 秒最小间隔；
  - 总覆盖率仍限制在 82% 以内，避免整集连续字幕。
- 保留当前视觉设置：字号 64（1080×1920）、底部居中、底部约 68.39%、左右安全边距 64px、黑边二次校正。
- E29 第一版重烧已通过抽样：字幕时间 `0–2.78s`、`3–5.78s` 等严格跟随分镜，位置和大小符合当前参考。
- 第一版 60 集完整重烧正在后台运行，完成后自动校验并上传：
  - `短剧/S02重烧暂存-20261203-1255/reburn-first-drama001`
  - `短剧/S02重烧暂存-20261203-1255/reburn-first-drama002`
  - 日志：`/root/cloud/solodrama/archive/20261204-first-version/`
- 代码提交 `1900855 revert: use first-version subtitle timing` 已通过全仓 typecheck，并已推送到 `origin/codex/interactiveDramaFirstPerson`。
- SoloDrama 服务已重启，当前 PID 1037705，加载第一版字幕构建。之前的 S02 生产链继续运行。

## 17. 第一版局部 ASR 漂移校正（2026-12-04 01:48）

- 用户指出 `reburn-first-drama001` Episode01 从约 33 秒开始字幕与音频漂移。
- 对照结果：第一版在 `40–42.78s` 显示“No necesito esposa”，实际音频约在 `42.16–43.00s`；累计漂移约 2.1 秒。
- 解决方案改为“第一版文本与顺序 + 有限局部校正”：
  - 仍以第一版分镜时间轴为基准；
  - 只有 ASR 提示起点或终点偏差超过 0.45 秒时才调整；
  - 每条字幕最多整体移动 2.5 秒，不做全局重排；
  - 保持 0.22 秒间隔、82% 覆盖率上限、当前字号与底部位置。
- Episode01 校正后关键时间：
  - `Es el hijo...`：`31.82–33.76s`
  - `Trae una esposa...`：`38.66–40.94s`
  - `No necesito esposa`：`42.12–43.00s`
  - `El contrato...`：`43.22–45.28s`
- 校正版 Episode01 已覆盖上传到 `短剧/S02重烧暂存-20261203-1255/reburn-first-drama001`。
- 60 集局部校正批次正在后台运行，完成后自动校验并上传两个 `reburn-first-*` 目录。
- 代码提交 `f7defd1 fix: bound first-version subtitle drift with ASR` 已通过全仓 typecheck 并推送。
- SoloDrama 服务已重启，当前 PID 1042564，加载局部校正构建。

## 18. 音频识别与字幕匹配最终方案（2026-12-04 02:10）

### 复盘

1. 第一版按分镜计划时长直接生成字幕，文本顺序正确，但生成视频的实际对白位置会发生累计漂移。
2. VAD 方案只能识别“有声区间”，无法知道该区间说的是哪一句，容易把计划文本配到错误语音段。
3. 全局 ASR 词序列对齐在重复台词、漏识别、额外旁白时会跨句错配，导致局部看似正确、整体被拉偏。

### 最终链路

- 使用 `openai/whisper-small` 对每集实际成片音频生成词级时间戳。
- 保留第一版每分镜一条字幕的文本、顺序和基础时间轴。
- 对每条字幕独立在附近 ASR 词序列中搜索最佳连续片段：
  - 使用词级 LCS 计算文本相似度和覆盖率；
  - 同时考虑与计划起点的距离；
  - 不做全局串行重排；
  - 短句允许更大搜索窗口，长句限制在局部范围。
- 高置信匹配使用识别片段的真实起止时间。
- 无法匹配的字幕使用前后已匹配字幕的实测漂移量做限幅修正，不使用静态计划时间。
- 每条字幕输出匹配审计：计划时间、识别时间、相似度、匹配词数、是否回退、回退偏移。
- 后处理继续执行：0.22 秒最小间隔、82% 覆盖率上限、最长 12 秒、字号 64、底部约 68.39%、左右 64px、安全区和黑边校正。

### 审计结果

- E1：14/14 条匹配成功，相似度 0.923–1.0；33 秒后关键句已对齐。
- 全量 60 集：671 条字幕，644 条直接匹配，27 条回退并记录相邻漂移修正，直接匹配率约 95.9%。
- 最终 60 集正在 `audio-matched-final` 生成，校验通过后上传：
  - `短剧/S02重烧暂存-20261203-1255/reburn-first-drama001`
  - `短剧/S02重烧暂存-20261203-1255/reburn-first-drama002`
- 代码提交 `bd1a005 fix: match each subtitle to local ASR words` 已完成全仓 typecheck 并推送。
- SoloDrama 服务已重启，当前 PID 1048244。

## 19. 视频组粒度的字幕流程（2026-12-04 02:28）

- 明确字幕流程的两个节点：
  1. 内容来源：分镜中的 `subtitle`/`dialogue` 对应到具体镜头，再通过 `progress.episodes[n].videos` 的 `"起镜-止镜"` 键对应到具体视频提示词组；
  2. 时间来源：只在该视频组的时间窗口内读取实际音频 ASR 词，找每句台词的开口词和结束词。
- 代码现在从 `progress.json` 的 `videos` 键生成视频组窗口，例如 E1 的组为 `1-3`、`4-6`、`7-9`、`10-13`、`14-16`、`17-19`。
- 每条字幕的 ASR 搜索被限制在所属视频组窗口内，跨组不会互相干扰。
- 组内匹配失败时优先使用该组第一个实际语音词作为开口锚点；其余回退再使用同组相邻匹配漂移，不跨组传播。
- E1 已验证：7 个视频组、14/14 条字幕匹配成功；`No necesito esposa` 为 `42.12–43.26s`，33 秒后的漂移已消除。
- 最终 60 集批次正在 `audio-matched-grouped` 中生成，校验通过后上传：
  - `短剧/S02重烧暂存-20261203-1255/reburn-first-drama001`
  - `短剧/S02重烧暂存-20261203-1255/reburn-first-drama002`
- 代码提交 `bbc16dc fix: constrain subtitle matching to video groups` 已完成包级 typecheck/build 并推送。
- SoloDrama 服务已重启，当前 PID 1052720。

## 20. 镜像更新后的生产链恢复（2026-12-04 10:40）

- 镜像更新后旧 S02 批处理进程全部丢失：SoloDrama 服务正常，但 GPU 为 0%，生产链未运行。
- 已确认生产断点：S02E01–E42 的 RTX 1080p 成片均已在 ComfyUI 输出目录；E43 从 seg1 开始恢复。
- `/tmp/run_batch.py`、`post_batch.py`、E43–E60 分段 JSON 和 SRT 仍在，但 `/tmp/video-wf.json` 模板丢失。
- 已从 `data/comfyHub/workflows.json` 恢复 MiniMax H3 Pika 2 API 工作流模板，并移除无效的旧参考图节点 283/286，使模板与旧批处理的 5 个参考图槽位一致。
- `run_batch.py` 已增加已有分段自动跳过；E43 seg1 已确认完成，当前从 E43 seg2 继续，screen 会话：`s02Restore`。
- 恢复批次会继续 E43–E60，日志：`/tmp/chain-s02-restored.log`。
- 恢复资料已保存到：
  - 云端：`/root/cloud/solodrama/archive/20261204-restore/`
  - 百度网盘：`短剧/S02重烧暂存-20261203-1255/solodrama-s02-restore-20261204.tar.gz`
- 已在镜像 `/root/.ssh/authorized_keys` 恢复本机公钥；`ssh -o BatchMode=yes solodrama-x-gpu` 已验证通过。
- SoloDrama 服务当前监听 8788；恢复后的生产任务已重新占用 GPU。

