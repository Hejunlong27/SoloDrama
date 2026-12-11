import type { RuntimeComfyWorkflow } from "./store";

const createdAt = 1;
const topazDefaultInstallPath = "C:\\Program Files\\Topaz Labs LLC\\Topaz Video";
const rtxImageApiWorkflow = {
  "1": { class_type: "LoadImage", inputs: { image: "" }, _meta: { title: "加载原图" } },
  "2": { class_type: "SolodramaRtxImageUpscale", inputs: { image: ["1", 0], resolution: 1080, quality: "ULTRA" }, _meta: { title: "RTX 图像超分" } },
  "3": { class_type: "SaveImage", inputs: { images: ["2", 0], filename_prefix: "solodrama_rtx_image" }, _meta: { title: "保存放大图" } },
};
const rtxImageMapping = {
  images: [["1", "image"]],
  prefix: ["3", "filename_prefix"],
  extra: { resolution: ["2", "resolution"], quality: ["2", "quality"] },
  configRules: [
    { type: "select", field: "resolution", title: "目标短边", value: 1080, options: [{ label: "1080P", value: 1080 }, { label: "1440P", value: 1440 }, { label: "2160P", value: 2160 }, { label: "3840P", value: 3840 }] },
    { type: "select", field: "quality", title: "RTX 画质", value: "ULTRA", options: [{ label: "ULTRA", value: "ULTRA" }, { label: "HIGH", value: "HIGH" }, { label: "MEDIUM", value: "MEDIUM" }] },
  ],
};
const rtxVideoApiWorkflow = {
  "1": { class_type: "SolodramaRtxVsr", inputs: { video: "", width: 1080, height: 1920, fps: 30, quality: "ULTRA", crf: 18, filename_prefix: "solodrama_rtx_vsr" }, _meta: { title: "RTX VSR 视频放大" } },
};
const rtxVideoMapping = {
  videos: [["1", "video"]],
  prefix: ["1", "filename_prefix"],
  extra: { outputWidth: ["1", "width"], outputHeight: ["1", "height"], fps: ["1", "fps"], quality: ["1", "quality"], crf: ["1", "crf"] },
  configRules: [
    { type: "inputNumber", field: "outputWidth", title: "输出宽度", value: 1080, props: { min: 240, max: 7680, step: 8 } },
    { type: "inputNumber", field: "outputHeight", title: "输出高度", value: 1920, props: { min: 240, max: 7680, step: 8 } },
    { type: "select", field: "quality", title: "RTX 画质", value: "ULTRA", options: [{ label: "ULTRA", value: "ULTRA" }, { label: "HIGH", value: "HIGH" }, { label: "MEDIUM", value: "MEDIUM" }] },
  ],
};
const seedvrVideoApiWorkflow = {
  "1": { class_type: "LoadVideo", inputs: { file: "" }, _meta: { title: "加载原视频" } },
  "2": { class_type: "GetVideoComponents", inputs: { video: ["1", 0] }, _meta: { title: "拆分视频组件" } },
  "3": { class_type: "SeedVR2LoadDiTModel", inputs: { model: "seedvr2_ema_3b_fp8_e4m3fn.safetensors", device: "cuda:0", blocks_to_swap: 32, swap_io_components: true, offload_device: "cpu", cache_model: false, attention_mode: "sdpa" }, _meta: { title: "SeedVR2 DiT 3B FP8" } },
  "4": { class_type: "SeedVR2LoadVAEModel", inputs: { model: "ema_vae_fp16.safetensors", device: "cuda:0", encode_tiled: true, encode_tile_size: 1024, encode_tile_overlap: 128, decode_tiled: true, decode_tile_size: 1024, decode_tile_overlap: 128, tile_debug: "false", offload_device: "cpu", cache_model: false }, _meta: { title: "SeedVR2 VAE" } },
  "5": { class_type: "SeedVR2VideoUpscaler", inputs: { image: ["2", 0], dit: ["3", 0], vae: ["4", 0], seed: 42, resolution: 2160, max_resolution: 6000, batch_size: 1, uniform_batch_size: false, color_correction: "lab", temporal_overlap: 0, prepend_frames: 0, input_noise_scale: 0, latent_noise_scale: 0, offload_device: "cpu", enable_debug: false }, _meta: { title: "SeedVR2 视频放大" } },
  "6": { class_type: "VHS_VideoCombine", inputs: { images: ["5", 0], audio: ["2", 1], frame_rate: ["2", 2], loop_count: 0, filename_prefix: "solodrama_seedvr_video", format: "video/h265-mp4", pingpong: false, save_output: true, pix_fmt: "yuv420p10le", crf: 18, save_metadata: true }, _meta: { title: "保存放大视频" } },
};
const seedvrVideoMapping = {
  videos: [["1", "file"]],
  prefix: ["6", "filename_prefix"],
  extra: { resolution: ["5", "resolution"], maxResolution: ["5", "max_resolution"], batchSize: ["5", "batch_size"], colorCorrection: ["5", "color_correction"], inputNoiseScale: ["5", "input_noise_scale"], latentNoiseScale: ["5", "latent_noise_scale"], temporalOverlap: ["5", "temporal_overlap"], prependFrames: ["5", "prepend_frames"] },
  configRules: [
    { type: "select", field: "resolution", title: "目标短边", value: 2160, options: [{ label: "1080P", value: 1080 }, { label: "1440P", value: 1440 }, { label: "2160P", value: 2160 }] },
    { type: "inputNumber", field: "maxResolution", title: "最大输出边", value: 6000, props: { min: 1080, max: 12000, step: 64 } },
  ],
};
const topazVideoApiWorkflow = {
  "1": { class_type: "LoadVideo", inputs: { file: "" }, _meta: { title: "加载原视频" } },
  "2": { class_type: "GetVideoComponents", inputs: { video: ["1", 0] }, _meta: { title: "拆分视频组件" } },
  "3": { class_type: "TopazVideoAI", inputs: { images: ["2", 0], audio: ["2", 1], enable_upscale: true, upscale_factor: 2, upscale_model: "prob-4", compression: 1, noise: 0, details: 0, halo: 0, blur: 0, preblur: 0, enable_interpolation: false, input_fps: 30, interpolation_multiplier: ["7", 0], interpolation_model: "apo-8", use_gpu: true, topaz_ffmpeg_path: topazDefaultInstallPath, force_topaz_ffmpeg: true, save_video: false, filename_prefix: "solodrama_topaz_upscale" }, _meta: { title: "Topaz 放大与补帧" } },
  "4": { class_type: "ImageScale", inputs: { image: ["3", 0], upscale_method: "lanczos", width: 1080, height: 1920, crop: "disabled" }, _meta: { title: "校正到目标分辨率" } },
  "5": { class_type: "ComfyMathExpression", inputs: { "values.a": ["2", 2], "values.b": 0, expression: "max(a, b)" }, _meta: { title: "校正输出帧率" } },
  "6": { class_type: "VHS_VideoCombine", inputs: { images: ["4", 0], audio: ["2", 1], frame_rate: ["5", 0], loop_count: 0, filename_prefix: "solodrama_topaz_upscale", format: "video/h265-mp4", pingpong: false, save_output: true, pix_fmt: "yuv420p10le", crf: 18, save_metadata: true }, _meta: { title: "保存 Topaz 放大视频" } },
  "7": { class_type: "ComfyMathExpression", inputs: { "values.a": ["2", 2], "values.b": 30, expression: "max(1, b / max(a, 1))" }, _meta: { title: "按源帧率计算补帧倍率" } },
};
const topazVideoMapping = {
  videos: [["1", "file"]],
  prefix: ["6", "filename_prefix"],
  width: ["4", "width"],
  height: ["4", "height"],
  resolutionOptions: ["1080", "1440", "2160"],
  extra: {
    upscaleFactor: ["3", "upscale_factor"],
    upscaleModel: ["3", "upscale_model"],
    enableInterpolation: ["3", "enable_interpolation"],
    interpolationFps: ["7", "values.b"],
    targetFrameRate: ["5", "values.b"],
    outputWidth: ["4", "width"],
    outputHeight: ["4", "height"],
    compression: ["3", "compression"],
    noise: ["3", "noise"],
    details: ["3", "details"],
    halo: ["3", "halo"],
    blur: ["3", "blur"],
    preblur: ["3", "preblur"],
    topazInstallPath: ["3", "topaz_ffmpeg_path"],
  },
  configRules: [
    { type: "select", field: "upscaleModel", title: "Topaz 模型", value: "prob-4", options: [{ label: "Proteus（prob-4）", value: "prob-4" }] },
    { type: "switch", field: "enableInterpolation", title: "Topaz 补帧", value: false },
    { type: "select", field: "interpolationFps", title: "目标帧率", value: 30, options: [{ label: "30 fps", value: 30 }, { label: "45 fps", value: 45 }] },
    { type: "input", field: "topazInstallPath", title: "Topaz 安装目录", value: topazDefaultInstallPath, info: "目录中需包含 ffmpeg.exe；标准安装位置通常无需修改。", props: { placeholder: topazDefaultInstallPath } },
  ],
};const upscaleWorkflows: RuntimeComfyWorkflow[] = [
  { id: "9f5c2f10-3d4b-4f8a-b7c1-2e6a8d0f4a31", name: "SoloDrama RTX 图像高清放大", description: "使用 NVIDIA RTX Video Super Resolution 处理单张图片，保留原构图和色彩，可按目标短边放大。", category: "高清放大", type: "image", format: "api", apiWorkflow: JSON.stringify(rtxImageApiWorkflow, null, 2), sourceWorkflow: JSON.stringify(rtxImageApiWorkflow, null, 2), mapping: JSON.stringify(rtxImageMapping, null, 2), requiredNodes: ["LoadImage", "SolodramaRtxImageUpscale", "SaveImage"], requiredModels: [], sourceType: "local", sourceRef: "SoloDrama 高清放大工作流", version: 1, versions: [], createdAt, updatedAt: createdAt },
  { id: "e5c7a1b3-9f4d-4c28-8a61-3b2e7d0f5c94", name: "SoloDrama RTX VSR 视频高清放大", description: "使用 NVIDIA RTX Video Super Resolution 流式放大视频，保留原音轨，支持 1080P、1440P 和 2160P 输出。", category: "高清放大", type: "video", format: "api", apiWorkflow: JSON.stringify(rtxVideoApiWorkflow, null, 2), sourceWorkflow: JSON.stringify(rtxVideoApiWorkflow, null, 2), mapping: JSON.stringify(rtxVideoMapping, null, 2), requiredNodes: ["SolodramaRtxVsr"], requiredModels: [], sourceType: "local", sourceRef: "SoloDrama RTX VSR 工作流", version: 2, versions: [], createdAt, updatedAt: createdAt },
  { id: "b6f1a7d2-8c4e-4a19-9e3b-7d5c0a2f6b84", name: "SoloDrama SeedVR2 视频高清放大", description: "使用 SeedVR2 3B FP8 与 FP16 VAE 放大视频，保留音轨并输出 H.265 视频，支持 1080P、1440P 和 2160P。", category: "高清放大", type: "video", format: "api", apiWorkflow: JSON.stringify(seedvrVideoApiWorkflow, null, 2), sourceWorkflow: JSON.stringify(seedvrVideoApiWorkflow, null, 2), mapping: JSON.stringify(seedvrVideoMapping, null, 2), requiredNodes: ["LoadVideo", "GetVideoComponents", "SeedVR2LoadDiTModel", "SeedVR2LoadVAEModel", "SeedVR2VideoUpscaler", "VHS_VideoCombine"], requiredModels: ["seedvr2_ema_3b_fp8_e4m3fn.safetensors", "ema_vae_fp16.safetensors"], sourceType: "local", sourceRef: "SoloDrama SeedVR2 视频放大工作流", version: 2, versions: [], createdAt, updatedAt: createdAt },
  { id: "d8a4e2c6-1f7b-4c39-8a52-6e0d3b9f7c15", name: "SoloDrama Topaz 视频高清放大", description: "使用社区 ComfyUI-TopazVideoAI 节点调用已授权的 Topaz Video，支持 1080P、1440P、2160P 目标分辨率，以及可选 30fps/45fps 补帧。", category: "高清放大", type: "video", format: "api", apiWorkflow: JSON.stringify(topazVideoApiWorkflow, null, 2), sourceWorkflow: JSON.stringify(topazVideoApiWorkflow, null, 2), mapping: JSON.stringify(topazVideoMapping, null, 2), requiredNodes: ["LoadVideo", "GetVideoComponents", "TopazVideoAI", "ImageScale", "ComfyMathExpression", "VHS_VideoCombine"], requiredModels: [], sourceType: "local", sourceRef: "https://github.com/sh570655308/ComfyUI-TopazVideoAI", version: 7, versions: [], createdAt, updatedAt: createdAt },
];
export default upscaleWorkflows;
