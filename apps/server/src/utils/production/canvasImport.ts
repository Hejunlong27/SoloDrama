import type { ProductionCanvasBinding } from "@solodrama/production";
import {
  importCanvasChanges,
  inspectCanvasSources,
  publicCanvasSource,
  type CanvasBridgeActor,
  type CanvasBridgeSource,
  type CanvasImportResult,
  type CanvasSourceKind,
  type CanvasSuggestedTarget,
} from "./canvasBridge";

export type { CanvasSourceKind, CanvasSuggestedTarget };
export type { CanvasImportResult };

export type CanvasSource = Omit<CanvasBridgeSource, "contentText" | "mediaMissing" | "bindings" | "sourceId"> & {
  binding?: ProductionCanvasBinding;
};

export async function previewCanvasSources(cwd: string) {
  const inspection = await inspectCanvasSources(cwd);
  return {
    sources: inspection.sources.map(publicCanvasSource) as CanvasSource[],
    canvasCount: inspection.canvasCount,
    boundCount: inspection.boundCount,
    skippedFiles: inspection.skippedFiles,
  };
}

export type CanvasImportOptions = {
  targetType?: CanvasSuggestedTarget;
  targetId?: string;
  expectedSourceHash?: string;
  requestId?: string;
  actor?: CanvasBridgeActor;
};

export async function importCanvasSource(cwd: string, expectedRevision: number, sourceId: string, options: CanvasImportOptions = {}): Promise<CanvasImportResult> {
  return importCanvasChanges(cwd, expectedRevision, {
    sourceId,
    ...(options.targetType ? { targetType: options.targetType } : {}),
    ...(options.targetId ? { targetId: options.targetId } : {}),
    ...(options.expectedSourceHash ? { expectedSourceHash: options.expectedSourceHash } : {}),
    ...(options.requestId ? { requestId: options.requestId } : {}),
  }, options.actor);
}