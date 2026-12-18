/**
 * 历史版本把真真 AI 保存成了自定义供应商 zhenzhenAi；当前由内置 solodramaZhenzhen 提供。
 * 兼容层保留旧 ID 的解析能力，但供应商和模型目录只展示内置目标，避免同一厂商出现两个接口。
 */
export const legacyMediaProviderAliases: Readonly<Record<string, string>> = Object.freeze({
  zhenzhenAi: "solodramaZhenzhen",
});

export function canonicalMediaProviderId(providerId: string): string {
  return legacyMediaProviderAliases[providerId] ?? providerId;
}

export function resolveMediaProviderId(providerId: string, availableProviderIds: Iterable<string>): string {
  const canonicalId = canonicalMediaProviderId(providerId);
  if (canonicalId === providerId) return providerId;
  for (const availableId of availableProviderIds) {
    if (availableId === canonicalId) return canonicalId;
  }
  return providerId;
}

export function mediaProviderConfig(configs: unknown, providerId: string): Record<string, unknown> {
  if (!configs || typeof configs !== "object" || Array.isArray(configs)) return {};
  const source = configs as Record<string, unknown>;
  const canonicalId = canonicalMediaProviderId(providerId);
  const result: Record<string, unknown> = {};
  const merge = (value: unknown) => {
    if (value && typeof value === "object" && !Array.isArray(value)) Object.assign(result, value);
  };
  for (const [legacyId, target] of Object.entries(legacyMediaProviderAliases)) {
    if (target === canonicalId) merge(source[legacyId]);
  }
  merge(source[canonicalId]);
  return result;
}
