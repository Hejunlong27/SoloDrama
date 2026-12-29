type GenerationModel = { providerId: string; label: string; category?: string };

const activeVideoWorkflowKey = "solodramaComfyHub::e09f2611-0dcc-4633-a3e1-1392a9e9df59";
const retiredWorkflowKeys: Record<string, string> = {
  "solodramaComfyHub::7a2f5d31-9c6e-4b8a-8d24-6f1e3c9b0a57": activeVideoWorkflowKey,
  "solodramaComfyHub::48a45365-af1d-46d8-b0fd-98d35fdc3de0": activeVideoWorkflowKey,
  "solodramaComfyHub::f3f7c7d7-6f6f-4a6d-9b1a-2c4d5e6f7081": activeVideoWorkflowKey,
};

export function normalizeWorkflowKey(value: string) {
  const key = value.trim();
  return retiredWorkflowKeys[key] ?? key;
}

export function filterGenerationModels<T extends GenerationModel>(models: T[]) {
  return models.filter(model => !(model.providerId === "solodramaComfyHub" && (model.category === "高清放大" || /(?:高清放大|超分|RTX\s*(?:VSR|图像|视频)?.*放大|SeedVR2?.*放大|RelayVSR.*放大)/i.test(model.label))));
}