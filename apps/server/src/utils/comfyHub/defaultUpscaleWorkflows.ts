import type { RuntimeComfyWorkflow } from "./store";

const createdAt = 1;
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
const relayVsrVideoApiWorkflow = {
  "1": { class_type: "LoadVideo", inputs: { file: "" }, _meta: { title: "加载原视频" } },
  "2": { class_type: "GetVideoComponents", inputs: { video: ["1", 0] }, _meta: { title: "拆分视频组件" } },
  "3": { class_type: "UNETLoader", inputs: { unet_name: "relayvsr_x2_lightx2v_int8_convrot.safetensors", weight_dtype: "default" }, _meta: { title: "RelayVSR 2x 模型" } },
  "4": { class_type: "VAELoader", inputs: { vae_name: "relayvsr_flash_vae_x2_fp32.safetensors" }, _meta: { title: "RelayVSR Flash VAE" } },
  "5": { class_type: "RelayVSRConditioning", inputs: { model: ["3", 0], images: ["2", 0] }, _meta: { title: "RelayVSR 条件与潜空间" } },
  "6": { class_type: "KSampler", inputs: { model: ["3", 0], seed: 313772812650022, steps: 1, cfg: 1, sampler_name: "euler", scheduler: "simple", positive: ["5", 0], negative: ["5", 0], latent_image: ["5", 1], denoise: 1 }, _meta: { title: "RelayVSR 单步采样" } },
  "7": { class_type: "VSRDecode", inputs: { vae: ["4", 0], samples: ["6", 0], images: ["2", 0], detail: 1 }, _meta: { title: "VSR 解码" } },
  "8": { class_type: "CreateVideo", inputs: { images: ["7", 0], fps: ["2", 2], audio: ["2", 1], bit_depth: "auto", color_space: "sRGB", chroma_subsampling: "auto", codec: "none" }, _meta: { title: "合成 2x 放大视频" } },
  "9": { class_type: "FrameInterpolationModelLoader", inputs: { model_name: "rife_v4.25.safetensors" }, _meta: { title: "加载 RIFE v4.25" } },
  "10": { class_type: "GetVideoComponents", inputs: { video: ["8", 0] }, _meta: { title: "拆分放大结果" } },
  "11": { class_type: "PrimitiveInt", inputs: { value: 2 }, _meta: { title: "补帧倍率" } },
  "12": { class_type: "FrameInterpolate", inputs: { interp_model: ["9", 0], images: ["10", 0], multiplier: ["11", 0] }, _meta: { title: "RIFE 补帧" } },
  "13": { class_type: "ComfyMathExpression", inputs: { expression: "min(abs(b), 16) * a", "values.a": ["10", 2], "values.b": ["11", 0] }, _meta: { title: "计算输出帧率" } },
  "14": { class_type: "PrimitiveBoolean", inputs: { value: true }, _meta: { title: "按倍率调整帧率" } },
  "15": { class_type: "ComfySwitchNode", inputs: { switch: ["14", 0], on_false: ["10", 2], on_true: ["13", 0] }, _meta: { title: "选择输出帧率" } },
  "16": { class_type: "CreateVideo", inputs: { images: ["12", 0], fps: ["15", 0], audio: ["10", 1], bit_depth: "auto", color_space: "sRGB", chroma_subsampling: "auto", codec: "none" }, _meta: { title: "合成补帧视频" } },
  "17": { class_type: "ComfySwitchNode", inputs: { switch: true, on_false: ["8", 0], on_true: ["16", 0] }, _meta: { title: "选择补帧输出" } },
  "18": { class_type: "SaveVideo", inputs: { video: ["17", 0], filename_prefix: "solodrama_relayvsr", format: "auto" }, _meta: { title: "保存放大视频" } },
};
const relayVsrVideoMapping = {
  videos: [["1", "file"]],
  prefix: ["18", "filename_prefix"],
  extra: {
    enableInterpolation: ["17", "switch"],
    interpolationMultiplier: ["11", "value"],
    detail: ["7", "detail"],
  },
  configRules: [
    { type: "switch", field: "enableInterpolation", title: "RIFE 补帧（帧率×2）", value: true },
    { type: "inputNumber", field: "interpolationMultiplier", title: "补帧倍率", value: 2, props: { min: 2, max: 4, step: 1 } },
    { type: "inputNumber", field: "detail", title: "放大细节", value: 1, props: { min: 0, max: 1, step: 0.05 } },
  ],
};
const upscaleWorkflows: RuntimeComfyWorkflow[] = [
  { id: "9f5c2f10-3d4b-4f8a-b7c1-2e6a8d0f4a31", name: "SoloDrama RTX 图像高清放大", description: "使用 NVIDIA RTX Video Super Resolution 处理单张图片，保留原构图和色彩，可按目标短边放大。", category: "高清放大", type: "image", format: "api", apiWorkflow: JSON.stringify(rtxImageApiWorkflow, null, 2), sourceWorkflow: JSON.stringify(rtxImageApiWorkflow, null, 2), mapping: JSON.stringify(rtxImageMapping, null, 2), requiredNodes: ["LoadImage", "SolodramaRtxImageUpscale", "SaveImage"], requiredModels: [], sourceType: "local", sourceRef: "SoloDrama 高清放大工作流", version: 1, versions: [], createdAt, updatedAt: createdAt },
  { id: "e5c7a1b3-9f4d-4c28-8a61-3b2e7d0f5c94", name: "SoloDrama RTX VSR 视频高清放大", description: "使用 NVIDIA RTX Video Super Resolution 流式放大视频，保留原音轨，支持 1080P、1440P 和 2160P 输出。", category: "高清放大", type: "video", format: "api", apiWorkflow: JSON.stringify(rtxVideoApiWorkflow, null, 2), sourceWorkflow: JSON.stringify(rtxVideoApiWorkflow, null, 2), mapping: JSON.stringify(rtxVideoMapping, null, 2), requiredNodes: ["SolodramaRtxVsr"], requiredModels: [], sourceType: "local", sourceRef: "SoloDrama RTX VSR 工作流", version: 2, versions: [], createdAt, updatedAt: createdAt },
  { id: "b6f1a7d2-8c4e-4a19-9e3b-7d5c0a2f6b84", name: "SoloDrama SeedVR2 视频高清放大", description: "使用 SeedVR2 3B FP8 与 FP16 VAE 放大视频，保留音轨并输出 H.265 视频，支持 1080P、1440P 和 2160P。", category: "高清放大", type: "video", format: "api", apiWorkflow: JSON.stringify(seedvrVideoApiWorkflow, null, 2), sourceWorkflow: JSON.stringify(seedvrVideoApiWorkflow, null, 2), mapping: JSON.stringify(seedvrVideoMapping, null, 2), requiredNodes: ["LoadVideo", "GetVideoComponents", "SeedVR2LoadDiTModel", "SeedVR2LoadVAEModel", "SeedVR2VideoUpscaler", "VHS_VideoCombine"], requiredModels: ["seedvr2_ema_3b_fp8_e4m3fn.safetensors", "ema_vae_fp16.safetensors"], sourceType: "local", sourceRef: "SoloDrama SeedVR2 视频放大工作流", version: 2, versions: [], createdAt, updatedAt: createdAt },
  { id: "d8a4e2c6-1f7b-4c39-8a52-6e0d3b9f7c15", name: "SoloDrama RelayVSR 视频高清放大", description: "使用 RelayVSR 2x（LightX2V INT8）与 Flash VAE 放大视频并保留原音轨，可选用 RIFE v4.25 补帧并同步提升输出帧率。", category: "高清放大", type: "video", format: "api", apiWorkflow: JSON.stringify(relayVsrVideoApiWorkflow, null, 2), sourceWorkflow: JSON.stringify(relayVsrVideoApiWorkflow, null, 2), mapping: JSON.stringify(relayVsrVideoMapping, null, 2), requiredNodes: ["LoadVideo", "GetVideoComponents", "UNETLoader", "VAELoader", "RelayVSRConditioning", "KSampler", "VSRDecode", "CreateVideo", "FrameInterpolationModelLoader", "PrimitiveInt", "FrameInterpolate", "ComfyMathExpression", "PrimitiveBoolean", "ComfySwitchNode", "SaveVideo"], requiredModels: ["relayvsr_x2_lightx2v_int8_convrot.safetensors", "relayvsr_flash_vae_x2_fp32.safetensors", "rife_v4.25.safetensors"], sourceType: "local", sourceRef: "用户提供：RelayVSR_2x4x_补帧.json", version: 8, versions: [], createdAt, updatedAt: createdAt },
];
export default upscaleWorkflows;
