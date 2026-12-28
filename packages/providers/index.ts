/// <reference path="./types.d.ts" />

import opencodeGo from "./src/language/opencodeGo";
import commandCode from "./src/language/commandCode";
import deepSeek from "./src/language/deepSeek";
import zhenzhenLlm from "./src/language/zhenzhenLlm";
import chenyu from "./src/media/chenyu";
import solodramaComfy from "./src/media/solodramaComfy";
import solodramaComfyCloud from "./src/media/solodramaComfyCloud";
import solodramaComfyHub from "./src/media/solodramaComfyHub";
import solodramaTela from "./src/media/solodramaTela";
import solodramaRunningHub from "./src/media/solodramaRunningHub";
import solodramaRunningHubClosed from "./src/media/solodramaRunningHubClosed";
import solodramaZhenzhen from "./src/media/solodramaZhenzhen";
import solodramaRest from "./src/media/solodramaRest";
import solodramaTts from "./src/media/solodramaTts";
import solodramaQwen3Tts from "./src/media/solodramaQwen3Tts";

export type Provider = ProviderDefinition;
export type ProviderPrice = NonNullable<Awaited<ReturnType<NonNullable<Provider["getPrice"]>>>>;
export type ProviderPriceRequest = Parameters<NonNullable<Provider["getPrice"]>>[0];
export type ProviderPriceReference = NonNullable<ProviderPriceRequest["images"]>[number];
export type ProviderBalance = Awaited<ReturnType<NonNullable<Provider["getBalance"]>>>;
export type ProviderTools = ProviderContext["tool"];
export type ProviderTaskData = Parameters<NonNullable<ProviderContext["saveTaskData"]>>[0];
export type AudioConvertOptions = Parameters<ProviderTools["audio"]["convert"]>[1];
export { inferComfyMapping, parseComfyJson, parseComfyJsonWithReport } from "./comfyWorkflow";
export type { ComfyNodeTarget, ComfyWorkflowConversion, ComfyWorkflowMapping } from "./comfyWorkflow";
export type { ProviderDiagnosticCheck, ProviderDiagnosticCheckStatus, ProviderDiagnosticResult, ProviderDiagnosticStatus, ProviderDiagnostics } from "./diagnostics";
export type { ProviderErrorCode, ProviderErrorDetails, ProviderSubmissionState } from "./errors";
export { annotateProviderError, classifyProviderError, isProviderErrorCode, providerErrorMessage } from "./errors";
export type { ProviderApiKeyEntry } from "./src/providerKeys";
export { normalizeProviderApiKeys, resolveProviderApiKey, syncPrimaryProviderApiKey } from "./src/providerKeys";
export type { FfmpegFactory, FfmpegCommand } from "@solodrama/ffmpeg/types";

export const languageProviders = [opencodeGo, commandCode, deepSeek, zhenzhenLlm] as const;
export const mediaProviders = [chenyu, solodramaComfy, solodramaComfyCloud, solodramaComfyHub, solodramaTela, solodramaRunningHub, solodramaRunningHubClosed, solodramaZhenzhen, solodramaTts, solodramaQwen3Tts, solodramaRest] as const;
