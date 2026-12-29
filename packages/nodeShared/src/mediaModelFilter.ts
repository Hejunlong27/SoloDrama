type ModelLike = { providerId: string; label: string; category?: string };

const upscaleNamePattern = /(?:高清放大|超分|RTX\s*(?:VSR|图像|视频)?.*放大|SeedVR2?.*放大|RelayVSR.*放大)/i;

export function isUpscaleMediaModel(model: ModelLike) {
  return model.providerId === "solodramaComfyHub" && (model.category === "高清放大" || upscaleNamePattern.test(model.label));
}

export function filterGenerationModels<T extends ModelLike>(models: T[]) {
  return models.filter(model => !isUpscaleMediaModel(model));
}
