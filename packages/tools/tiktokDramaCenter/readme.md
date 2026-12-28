# 短剧流水线

面向英语、拉美西语或中文的单语言短剧持续生产流水线。每部剧集数不设上限，不再限制 100 集。Agent 使用 v1.1.1.8 长篇短剧制作技能（`longDramaWorkflow`）完成剧本、分集、资产、分镜、运镜和视频提示词；本插件只负责生产监督与执行，包括批次、计划落盘、ComfyUI/Tela 媒体任务调度、重试与断点恢复、工作台/画布同步、字幕和发行。旧工具名 `startTikTokDramaBatch` 继续兼容。

## 职责边界与持续监督协议

- 用户提供剧本正文、剧本文件或剧本文件夹后，先调用 `startShortDramaPipeline` 登记来源，再立即调用 `getShortDramaCreationSkill` 读取 `longDramaWorkflow`。插件不会代替 Agent 创作，也不会在未保存计划时直接开工。
- Agent 按 `longDramaWorkflow` 完成创作后，通过 `saveTikTokDramaPlan` / `saveTikTokDramaEpisodes` 写入计划；审核清单和节奏建议只作提示，不构成生产门禁。
- 关键工具返回 `nextAction`、`nextTool`、`continueWithoutUserConfirmation`、`progress`、`completedDramas` 和 `remainingDramas`。当 `nextAction` 为 `continue` 或 `recover` 时，Agent 必须立即按 `nextTool` 继续调用，不等待用户确认。
- 单个媒体任务失败时，插件会继续执行其他可执行任务并保留断点；`nextAction: "recover"` 时立即按返回的 `dramaIndex` 重试 `runTikTokDramaProduction`。只有 `blocked`（配置、权限或用户停止）或 `done` 才停止循环并汇报。
- 新流程禁止调用旧题材 Skill；旧题材 Skill 只用于恢复旧批次或用户明确要求兼容旧流程。

## 启动

1. 调用 `startShortDramaPipeline`，可以直接传入 `scriptText`、`scriptPath` 或 `sourceDirectory`；有剧本时不需要选题材。没有剧本时才选择题材。随后确认英语/西语/中文、画风、总剧数、每部集数、输出目录和并行数。
2. 未明确指定工作流时，自动使用以下全局默认工作流：
   - 文生图：`Moss 文生图`（`solodramaComfyHub::91966584-48b2-4f01-9d9c-d94329ae8001`）
   - 图像编辑：`Qwen Image 2.1 Turbo 图生图（4 图）`（`solodramaComfyHub::a1f8b493-8656-4f11-bf2b-7f4e9ab43002`）
   - 视频：默认 `MiniMax H3 短剧视频（均衡版）`（`solodramaComfyHub::48a45365-af1d-46d8-b0fd-98d35fdc3de0`）；本地部署也可选择 `Tela 视频工作流`（`solodramaTela::minimaxH3Balanced`），云端 API 可选择 `晨羽智云` 的 MiniMax H3 / Seedance 模型（例如 `chenyu::minimax-h3-comfyui-max-10021`）
3. 启动时填写已签章权利声明路径；没有则留空，交付时会生成未签章 DOCX 并明确标记。

## 单部生产

1. 调用 `getShortDramaCreationSkill` 读取 v1.1.1.8 `longDramaWorkflow` 的 `SKILL.md`，再按技能引用读取当前阶段资料。
2. Agent 按 `longDramaWorkflow` 生成整部结构化制作计划；插件题材 Skill 仅作为旧版兼容入口，不作为默认创作引擎。
3. 先调用 `saveTikTokDramaPlan` 写入元数据、角色、场景、道具和已有剧集，再用 `saveTikTokDramaEpisodes` 分批补充。每次保存会生成 `00-创作/审核清单.md`，列出集数、时长、镜头与剧情检查提示，但不会拒绝后续生产。默认节奏建议：每集一般 65 秒左右、单镜建议不超过 6 秒、单集平均镜头建议 2–3 秒、视频任务一般按 8–12 秒相邻镜头分组；这些仅作为审核建议，不强制把所有镜头切成 3 秒。历史已完成的分组继续复用，不重新生成。
4. 调用 `runTikTokDramaProduction` 生成角色四视图、场景和道具参考资产。每个角色只生成一张标准四视图，不再生成定妆照或独立基础图。统一流程为：Moss 文生图 → SeedVR2 2K 高清放大；参考图生成链不使用图像编辑模型。视频任务可使用 ComfyUI 或 Tela：分镜图写入镜头或视频任务的 `referenceImagePaths`，音色参考写入角色 `voiceReferencePath` 或视频任务 `audioReferencePaths`，视频参考写入 `referenceVideoPaths`；参考数量按所选模型能力裁剪。每集按“片段拼接 → NVIDIA RTX VSR 放大到 1080p → 字幕烧录”生成发行母版，并继续制作剧壳封面和版权资料。
5. 整部剧目录生成后，必须通过镜像内置 `bdpan` 将整个剧目录上传到 `SOLODRAMA_BAIDU_REMOTE_ROOT/<MMDD+剧序号-剧名>`；上传内容包含创作记录、资产、提示词、成片和发行资料。上传失败不会标记为 `delivered`。
6. 该部标记 `delivered` 后继续下一部，不等待逐部人工验收。

## Tela 工作流视频配置

- 模型：`solodramaTela::minimaxH3Balanced`，显示为“工作流视频”，默认 768P，可切换 480P / 1088P；镜头生成默认 768P。
- 方案：复用 ONEDRAMA 云端镜像已跑通的 8 步 turbo、Spark、24fps、`sampler=euler`、`cfg=1.0`、`shift=6/3`、`dit=int8`、`vae-video-dec=int8` 设置；底模优先使用 Solodrama 均衡版的 `minimax_h3_hybrid_fl2va_ref2va_b25-49-int8.safetensors`，避免镜像再放一套 H3 底模。
- 镜像路径：Linux 默认 `TELA_HOME=/opt/tela`、`TELA_MODELS=/data/tela/models`、`TELA_CACHE=/data/tela/cache`；也兼容环境变量 `TELA_HOME`、`TELA_MODELS`、`TELA_CACHE`、`TELA_QUANT_TEXT`、`TELA_VRAM_BUDGET`。若镜像同时放置 int4/int8 文本编码器且需要 int8，请设置 `TELA_QUANT_TEXT=int8`（与 ONEDRAMA 部署一致）。插件会自动生成指向均衡底模的临时 preset，不要依赖 ONEDRAMA 的 `TELA_PRESET` 覆盖底模；确需排障覆盖时只设置 `SOLODRAMA_TELA_PRESET`。
- 参考能力：支持文本、首帧、多参考图、视频参考和音色参考；Tela 的视频编辑能力（`--canvas` / `--mask` / `--facefix` / `--dub`）可作为后续二创、复刻视频功能的扩展基础，当前先接通参考视频生成链路。
- 状态协议：成功、失败与恢复都以工具返回的 `nextAction` 为准；单部或单任务失败不结束批次，断点和任务 ID 继续保留。

## 晨羽智云视频 API 配置

- 供应商：`chenyu`。在“设置 → 闭源模型接口 → 晨羽智云”填写 API Key 后，模型列表会显示当前可用的 MiniMax H3 与 Seedance 视频模型。
- 标准流水线：`videoExecution: "standard"` 可直接选择 `chenyu::minimax-h3-comfyui-max-10021` 等模型；参考图和角色音色参考会先上传到 `/v1/assets`，再提交 `/v1/videos` 异步任务，并保存任务 ID 以支持恢复查询。
- 默认分辨率：H3 模型优先 768P、Seedance 优先 720p；实际可用档位和时长以模型能力为准。
- `videoExecution: "longVideo"` 的整集长视频执行器仍使用 Tela 工作流。

## 工作台与画布

工作台是正式制作数据源，画布是工作台实体的索引，不是第二套制作数据。画布 Agent 可以直接用“用这个剧本启动短剧流水线”触发本插件。

1. 工作台 Agent 发起创作，结构化计划先通过 `syncTikTokDramaWorkbench` 同步到 `.solodrama/production.json`。
2. 同步内容包含简介、世界观、角色、场景、道具、当前计划剧集、分场、分镜、H3 视频提示词和分组视频 Take。
3. 工作台“角色与场景”“分镜与 Take”页签负责审阅和编辑正式实体。
4. 画布节点通过 `canvasBindings` 指向角色、场景、道具、镜头或素材；节点只承担索引、预览和定位。
5. `runTikTokDramaProduction` 在开始前自动同步工作台，并在每集完成后回写 Take、素材和阶段状态。
6. 同步不启动媒体任务，不删除资产、旧视频或 taskId；未知提交状态继续保留。
## 发行目录

```text
00-创作
03-剧本
04-资产
05-分镜
06-提示词
07-成片
08-合规
09-发行
  版权资料
    AI生成过程
    原始文件
  封面
  剧集
  文案
  README.md
  release-manifest.json
  发布清单.md
```

## 百度网盘归档

- 目标根路径由环境变量 `SOLODRAMA_BAIDU_REMOTE_ROOT` 配置，上传目录为 `目标根路径/<MMDD+剧序号-剧名>`，例如 `120101-El Jardín de los Ecos`。
- 使用镜像内置 `/root/.local/bin/bdpan`，首次使用必须先完成百度网盘官方授权。
- 每部剧在完整生成后上传整个剧目录，不只是 `09-发行`；上传失败时该部保持失败状态，修复授权或网络后可从同一部重试。

## 多实例

- 未设置实例列表时，任务交给云端 ComfyUI Hub，按实例兼容性、优先级和队列自动选择。
- 调用 `setTikTokDramaInstances` 可固定本批次使用的实例 ID；任务按轮转顺序派发，并继续受 `concurrency` 总并发限制。
- 已提交任务使用原实例的 `promptId` 恢复，不在失败后自动换实例重复提交。

## 凭据

- 插件不保存仙宫云或 ComfyUI 令牌。实例地址、Token 和 Header 统一在“设置 → ComfyUI 连接中心”配置，由宿主加密存储。
- 插件只引用已确认的 `providerId::modelId`，不读取令牌明文。

## 参考图 2K 前置放大

- 默认工作流：`SeedVR2 参考图 2K 前置放大`（`solodramaComfyHub::3c5f8f42-9d37-4f2c-8b1a-7e6d5c4b3a21`）。
- 模型：`seedvr2_ema_3b_fp8_e4m3fn.safetensors`、`ema_vae_fp16.safetensors`。
- 自定义节点：`SeedVR2 Video Upscaler`，固定提交 `912ab4a5da8bb3590c4659f8f19160a7bd88a656`。
- 角色只生成一张标准四视图：左侧40%脸部特写，右侧60%三等分为正面、侧面、背面全身；不再生成定妆照或基础图。
- 角色四视图、场景图和道具图都必须经过一次 SeedVR2 放大；不再使用 FFmpeg 普通缩放作为 2K 兜底。
- 场景构图统一保留前景纵深画框、中景开阔平坦站位区、背景空间层次、对称三分法、汇聚引导线和柔和明亮主光。
- 道具构图统一为纯色米白背景的单张正面主视图：只展示一个完整居中的道具，不生成侧面、背面、三视图或四视图。

## 画布高清放大

- 图片节点和图片生成节点提供「高清放大」：RTX 图像放大需要 ComfyUI 安装 `SolodramaRtxImageUpscale` 自定义节点与 `nvidia-vfx`；SeedVR2 图像放大复用镜像已有 SeedVR2 模型。
- 视频节点和视频生成节点提供「高清放大」：RTX VSR 使用 `SolodramaRtxVsr`，SeedVR2 使用镜像已有 3B FP8 + FP16 VAE，Topaz 使用社区 `TopazVideoAI` 节点，要求已安装并登录授权的 Topaz Video，默认 Proteus `prob-4`，支持 1080P/1440P/2160P 目标分辨率和可选 30fps/45fps 补帧。
- 所有模式都创建下游节点并保留原节点；Agent 可对图片或视频节点调用 `node:upscaleImage` / `node:upscaleVideo`。
- 只有在使用社区 `ComfyUI-TopazVideoAI` 本地节点时，才需要已授权的 Topaz Video 和 `prob-4` 模型文件；从 `资源整合包/topaz1.6.1/models/topaz-models` 只复制 `prob-4.json` 及其引用的 `.tz3/.tz` 权重，不要复制整套模型。

## 规则

- 一次只生产英语、西语或中文中的一种，不做双语版本。
- 视频工作流自带声音优先；同一集先完成无字幕片段拼接，再通过 RTX VSR 流式放大到 1080p，最后用 FFmpeg 烧录字幕。
- RTX VSR 使用 `SoloDrama RTX VSR 视频放大 1080p` 默认工作流；输出分辨率不符合 1080p 时该集会报错，不把普通缩放结果冒充 RTX 结果。
- 成功镜头持久化到进度文件；已有完整视频分组优先复用，重跑时跳过已真实存在的文件。
- 单个 H3 视频任务图片参考合计不超过 9 张；超过时优先保留关键分镜，再按镜头顺序保留场景、角色和道具，不得因超限重置已完成剧集。
- `resetTikTokDramaMediaProgress` 必须明确指定 `episodeNumbers`；生产报错时禁止自动重置、拆分镜头、修改分组或清理任务。
- 签章文件只做复制和登记，不核验真实性、不伪造签章。
- AI 生成过程材料必须抓取最新 SoloDrama 工作台真实页面截图，不使用旧版 UI、静态仿页面或合成图板。
- 版权资料包含至少 10 张最新工作台截图和至少 10 张原始角色/场景/道具资产图片；单张版权资料图片不得超过 10MB，超限时只压缩版权副本，不改工作区原始资产。
- 插件交付时同时输出 `09-发行/创作包`（含 `pack.json`、`layout.json`、资产、分镜、视频与分集脚本），可直接导入最新 SoloDrama 工作台。
- 默认创作技能为 `longDramaWorkflow` 长篇短剧制作技能；旧题材 Skill 继续保留用于兼容已有批次。

## 统一长视频模式

- 启动配置传入 `videoExecution: "longVideo"` 时，插件的资产、分镜、字幕和发行职责不变，整集视频改由宿主 `context.longVideo` 统一长视频能力生成。
- `longVideoQuality` 可选 `quality8`（默认）或 `turbo4`；4 步加速档需要目标镜像的 4 步 LoRA 就绪，缺失时宿主会明确报错。
- 该模式跳过插件内按镜头分组生成与基础拼接；统一长视频输出继续进入现有 RTX VSR 放大、字幕烧录和发行目录。
- 每个分段只传入该镜头出场角色、场景和道具对应的公共母参考，避免未出场角色污染构图；相邻分段默认硬切，显式 `videoTransition: "continue"` 才续接上一段尾部，硬切可使用本镜头分镜图作为精确首帧。
- `audioMode` 支持 `generate` / `tts` / `none`。设为 `tts` 时关闭 Tela 自动音频，使用 Qwen3-TTS VoiceDesign 设计音色、IndexTTS 2.5 生成对白，并按镜头时间轴混入视频；也可设为 `none` 仅生成画面。
- 默认 `standard` 保持原有逐组视频生成行为，不影响已有批次和断点。

## 音色设计与对白配音（ONEDRAMA 方案）

- 角色可通过 `voiceReferencePath` 直接提供参考音频；未提供且配置了 `voiceDesignModel` 时，插件调用 Qwen3-TTS VoiceDesign 按 `voiceDesignPrompt`（或角色设定）生成参考音频并缓存到进度文件。
- 对白配音使用 IndexTTS 2.5：传入角色参考音频、台词、语言、语速/情绪向量，按镜头实测时长混入整集音轨。
- 本地默认服务：Qwen3-TTS `http://127.0.0.1:9890/design`，IndexTTS 2.5 `http://127.0.0.1:9880/tts`。
- 云端服务需设置 `SOLODRAMA_HEADLESS_BROWSER=1` 才能为版权资料抓取最新工作台真实截图。
