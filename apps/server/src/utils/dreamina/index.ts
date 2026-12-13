import {
  dreaminaAccount,
  dreaminaCanvasList,
  dreaminaCurrentCanvas,
  dreaminaModelList,
  dreaminaNodeList,
  dreaminaOperationStatus,
  dreaminaResourceGet,
  dreaminaVersion,
  dreaminaVoiceList,
} from "@/utils/dreamina/cli";

export * from "@/utils/dreamina/cli";

function failureMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

export async function status(signal?: AbortSignal) {
  const [version, account, canvas] = await Promise.allSettled([
    dreaminaVersion(signal),
    dreaminaAccount(signal),
    dreaminaCurrentCanvas(signal),
  ]);
  const accountData = account.status === "fulfilled" ? account.value.data : undefined;
  const canvasData = canvas.status === "fulfilled" ? canvas.value.data : undefined;
  const errors = [account, canvas].flatMap(result => result.status === "rejected" ? [failureMessage(result.reason)] : []);
  return {
    available: version.status === "fulfilled",
    authenticated: account.status === "fulfilled",
    version: version.status === "fulfilled" ? version.value.data : undefined,
    account: accountData,
    currentCanvas: canvasData,
    errors,
  };
}

export function canvasList(signal?: AbortSignal) {
  return dreaminaCanvasList(signal);
}

export function modelList(type: "image" | "video" | "audio" | "model3d" | undefined, signal?: AbortSignal) {
  return dreaminaModelList(type, signal);
}

export async function voiceList(query: string | undefined, signal?: AbortSignal) {
  const result = await dreaminaVoiceList(signal);
  const needle = query?.trim().toLocaleLowerCase();
  if (!needle) return result;
  const data = result.data as { models?: Record<string, { items?: unknown[]; [key: string]: unknown }>; [key: string]: unknown };
  if (!data.models || typeof data.models !== "object") return result;
  const models = Object.fromEntries(Object.entries(data.models).map(([name, value]) => [
    name,
    value && typeof value === "object" && Array.isArray(value.items)
      ? { ...value, items: value.items.filter(item => JSON.stringify(item).toLocaleLowerCase().includes(needle)) }
      : value,
  ]));
  return { ...result, data: { ...data, models } };
}

export function nodeList(input: { projectId: string; query?: string; types?: string[]; limit?: number; offset?: number }, signal?: AbortSignal) {
  return dreaminaNodeList(input, signal);
}

export function resourceGet(input: { resourceId: string; projectId?: string }, signal?: AbortSignal) {
  return dreaminaResourceGet(input, signal);
}

export function operationStatus(input: { operationRef: string; projectId?: string }, signal?: AbortSignal) {
  return dreaminaOperationStatus(input, signal);
}