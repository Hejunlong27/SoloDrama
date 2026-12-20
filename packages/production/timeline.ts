import type { ProductionDocument, ProductionShot, ProductionTimelineItem, ShotTake } from "./schema";
import { resolveGenerationExecutionStatus } from "./status";

export type TimelineRebuildBlocker = { code: string; message: string; targetId?: string };
export type TimelineRebuildSnapshot = { shotId: string; takeId: string; assetId: string; start: number; duration: number; track: string };
export type TimelineRebuildUpdate = { itemId: string; shotId: string; previous: TimelineRebuildSnapshot; next: TimelineRebuildSnapshot };
export type TimelineRebuildRemoval = { itemId: string; shotId?: string; takeId?: string; assetId?: string; start: number; duration: number };
export type TimelineRebuildPreview = {
  additions: TimelineRebuildSnapshot[];
  updates: TimelineRebuildUpdate[];
  removals: TimelineRebuildRemoval[];
  preservedCount: number;
  blockers: TimelineRebuildBlocker[];
};

type OrderedShot = { shot: ProductionShot; start: number };

function orderedShots(document: ProductionDocument): OrderedShot[] {
  const result: OrderedShot[] = [];
  let start = 0;
  for (const episode of [...document.episodes].sort((left, right) => left.number - right.number)) {
    for (const scene of [...episode.scenes].sort((left, right) => left.number - right.number)) {
      for (const shot of [...scene.shots].sort((left, right) => left.number - right.number)) {
        result.push({ shot, start });
        start += shot.duration;
      }
    }
  }
  return result;
}
function selectedTake(shot: ProductionShot): ShotTake | undefined {
  const byId = shot.selectedTakeId ? shot.takes.find(take => take.id === shot.selectedTakeId) : undefined;
  if (byId) return byId;
  if (shot.selectedTakeId) return undefined;
  const legacy = shot.takes.filter(take => take.selected);
  return legacy.length === 1 ? legacy[0] : undefined;
}
function managedLegacyItem(item: ProductionTimelineItem, ordered: OrderedShot[]) {
  if (item.origin || item.userModified) return false;
  if (item.kind !== "video" || !item.shotId || !item.takeId || item.track !== "video") return false;
  const target = ordered.find(entry => entry.shot.id === item.shotId);
  if (!target) return false;
  return Math.abs(item.start - target.start) < 0.001 && Math.abs(item.duration - target.shot.duration) < 0.001;
}
export function isManagedTimelineVideo(document: ProductionDocument, item: ProductionTimelineItem) {
  if (item.kind !== "video" || !item.shotId || item.userModified === true) return false;
  if (item.origin === "shot_selection" || item.origin === "generation_sync") return true;
  if (item.origin) return false;
  return managedLegacyItem(item, orderedShots(document));
}
function snapshot(item: ProductionTimelineItem): TimelineRebuildSnapshot {
  return { shotId: item.shotId ?? "", takeId: item.takeId ?? "", assetId: item.assetId ?? "", start: item.start, duration: item.duration, track: item.track };
}
function sameSnapshot(left: TimelineRebuildSnapshot, right: TimelineRebuildSnapshot) {
  return left.shotId === right.shotId && left.takeId === right.takeId && left.assetId === right.assetId
    && Math.abs(left.start - right.start) < 0.001 && Math.abs(left.duration - right.duration) < 0.001 && left.track === right.track;
}

export function planTimelineRebuild(document: ProductionDocument): TimelineRebuildPreview {
  const ordered = orderedShots(document);
  const managed = document.timeline.filter(item => isManagedTimelineVideo(document, item));
  const managedIds = new Set(managed.map(item => item.id));
  const byShot = new Map<string, ProductionTimelineItem[]>();
  for (const item of managed) {
    if (!item.shotId) continue;
    const items = byShot.get(item.shotId) ?? [];
    items.push(item);
    byShot.set(item.shotId, items);
  }
  const additions: TimelineRebuildSnapshot[] = [];
  const updates: TimelineRebuildUpdate[] = [];
  const removals: TimelineRebuildRemoval[] = [];
  const blockers: TimelineRebuildBlocker[] = [];
  const processed = new Set<string>();
  for (const { shot, start } of ordered) {
    const existing = (byShot.get(shot.id) ?? []).slice().sort((left, right) => left.start - right.start || left.id.localeCompare(right.id));
    const take = selectedTake(shot);
    if (!take) {
      for (const item of existing) {
        processed.add(item.id);
        removals.push({ itemId: item.id, shotId: item.shotId, takeId: item.takeId, assetId: item.assetId, start: item.start, duration: item.duration });
      }
      continue;
    }
    const output = take.outputAssetId ? document.assets.find(asset => asset.id === take.outputAssetId) : undefined;
    if (resolveGenerationExecutionStatus(take) !== "completed" || !output || output.type !== "video") {
      blockers.push({ code: "shot_take_output_invalid", message: `镜头${shot.number}的已选 Take 不是有效完成的视频输出`, targetId: shot.id });
      for (const item of existing) processed.add(item.id);
      continue;
    }
    const next: TimelineRebuildSnapshot = { shotId: shot.id, takeId: take.id, assetId: output.id, start, duration: shot.duration, track: "video" };
    const [primary, ...duplicates] = existing;
    if (primary) {
      processed.add(primary.id);
      if (!sameSnapshot(snapshot(primary), next)) updates.push({ itemId: primary.id, shotId: shot.id, previous: snapshot(primary), next });
    } else {
      additions.push(next);
    }
    for (const item of duplicates) {
      processed.add(item.id);
      removals.push({ itemId: item.id, shotId: item.shotId, takeId: item.takeId, assetId: item.assetId, start: item.start, duration: item.duration });
    }
  }
  for (const item of managed) {
    if (processed.has(item.id)) continue;
    removals.push({ itemId: item.id, shotId: item.shotId, takeId: item.takeId, assetId: item.assetId, start: item.start, duration: item.duration });
  }
  return {
    additions,
    updates,
    removals,
    preservedCount: document.timeline.filter(item => !managedIds.has(item.id)).length,
    blockers,
  };
}
