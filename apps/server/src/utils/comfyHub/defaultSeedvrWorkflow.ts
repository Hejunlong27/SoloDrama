const seedvrApiWorkflow = {
  "1": {
    class_type: "LoadImage",
    inputs: { image: "" },
    _meta: { title: "加载参考图" },
  },
  "2": {
    class_type: "ImageScaleToTotalPixels",
    inputs: { image: ["1", 0], upscale_method: "lanczos", megapixels: 0.3, resolution_steps: 1 },
    _meta: { title: "参考图预缩放" },
  },
  "3": {
    class_type: "SeedVR2LoadDiTModel",
    inputs: {
      model: "seedvr2_ema_3b_fp8_e4m3fn.safetensors",
      device: "cuda:0",
      blocks_to_swap: 32,
      swap_io_components: true,
      offload_device: "cpu",
      cache_model: false,
      attention_mode: "sdpa",
    },
    _meta: { title: "SeedVR2 DiT 3B FP8" },
  },
  "4": {
    class_type: "SeedVR2LoadVAEModel",
    inputs: {
      model: "ema_vae_fp16.safetensors",
      device: "cuda:0",
      encode_tiled: true,
      encode_tile_size: 1024,
      encode_tile_overlap: 128,
      decode_tiled: true,
      decode_tile_size: 1024,
      decode_tile_overlap: 128,
      tile_debug: "false",
      offload_device: "cpu",
      cache_model: false,
    },
    _meta: { title: "SeedVR2 VAE" },
  },
  "5": {
    class_type: "SeedVR2VideoUpscaler",
    inputs: {
      image: ["2", 0],
      dit: ["3", 0],
      vae: ["4", 0],
      seed: 42,
      resolution: 2160,
      max_resolution: 6000,
      batch_size: 1,
      uniform_batch_size: false,
      color_correction: "lab",
      temporal_overlap: 0,
      prepend_frames: 0,
      input_noise_scale: 0,
      latent_noise_scale: 0,
      offload_device: "cpu",
      enable_debug: false,
    },
    _meta: { title: "SeedVR2 参考图 2K 放大" },
  },
  "6": {
    class_type: "SaveImage",
    inputs: { images: ["5", 0], filename_prefix: "seedvr2_reference_2k" },
    _meta: { title: "保存 2K 参考图" },
  },
};

const seedvrMapping = {
  images: [["1", "image"]],
  prefix: ["6", "filename_prefix"],
  extra: {
    resolution: ["5", "resolution"],
    maxResolution: ["5", "max_resolution"],
    batchSize: ["5", "batch_size"],
    colorCorrection: ["5", "color_correction"],
    inputNoiseScale: ["5", "input_noise_scale"],
    latentNoiseScale: ["5", "latent_noise_scale"],
    temporalOverlap: ["5", "temporal_overlap"],
    prependFrames: ["5", "prepend_frames"],
  },
  configRules: [
    { type: "select", field: "resolution", title: "目标短边", value: 2160, options: [{ label: "1080P", value: 1080 }, { label: "1440P", value: 1440 }, { label: "2160P", value: 2160 }, { label: "3840P", value: 3840 }] },
    { type: "inputNumber", field: "maxResolution", title: "最大输出边", value: 6000, props: { min: 1080, max: 12000, step: 64 } },
  ],
};

export default { seedvrApiWorkflow, seedvrMapping };
