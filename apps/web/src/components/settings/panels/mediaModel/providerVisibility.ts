const nonClosedModelProviderIds = new Set([
  "solodramaComfyHub",
  "solodramaComfy",
  "solodramaComfyCloud",
  "solodramaTts",
  "solodramaQwen3Tts",
  "solodramaRest",
]);

export function isClosedModelProvider(provider: { id: string; label?: string }) {
  return !nonClosedModelProviderIds.has(provider.id)
    && !(provider.label ?? "").toLowerCase().includes("comfyui");
}
