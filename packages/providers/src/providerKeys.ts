export type ProviderApiKeyEntry = {
  id: string;
  name: string;
  apiKey: string;
  models: string[];
};

function text(value: unknown, maxLength: number) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function record(value: unknown) {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}

export function normalizeProviderApiKeys(value: unknown, fallbackApiKey?: unknown): ProviderApiKeyEntry[] {
  const entries: ProviderApiKeyEntry[] = [];
  if (Array.isArray(value)) {
    value.forEach((item, index) => {
      const source = record(item);
      const apiKey = text(source?.apiKey, 8192);
      if (!source || !apiKey) return;
      const models = Array.isArray(source.models)
        ? [...new Set(source.models.map(model => text(model, 256)).filter(Boolean))]
        : [];
      entries.push({
        id: text(source.id, 96) || `key${index + 1}`,
        name: text(source.name, 128) || `Key ${index + 1}`,
        apiKey,
        models,
      });
    });
  }
  if (entries.length) return entries.slice(0, 50);
  const fallback = text(fallbackApiKey, 8192);
  return fallback ? [{ id: "default", name: "Key 1", apiKey: fallback, models: [] }] : [];
}

export function resolveProviderApiKey(value: unknown, modelId: string, fallbackApiKey?: unknown) {
  const hasExplicitEntries = Array.isArray(value) && value.some(item => !!record(item));
  const entries = normalizeProviderApiKeys(value);
  if (!entries.length) {
    return hasExplicitEntries
      ? { configured: true, apiKey: "" }
      : { configured: false, apiKey: text(fallbackApiKey, 8192) };
  }
  const model = text(modelId, 256);
  const matched = entries.find(entry => model && entry.models.includes(model))
    ?? entries.find(entry => entry.models.length === 0);
  return { configured: true, apiKey: matched?.apiKey ?? "" };
}

export function syncPrimaryProviderApiKey(value: unknown, apiKey: unknown, defaultName = "Key 1"): ProviderApiKeyEntry[] {
  const key = text(apiKey, 8192);
  const entries = normalizeProviderApiKeys(value);
  if (!key) return entries;
  if (!entries.length) return [{ id: "default", name: defaultName, apiKey: key, models: [] }];
  if (entries[0]!.apiKey === key) return entries;
  return entries.map((entry, index) => index === 0 ? { ...entry, apiKey: key } : entry);
}
