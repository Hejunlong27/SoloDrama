import { createHash, randomUUID } from "node:crypto";
import { planTimelineRebuild, type TimelineRebuildPreview } from "@solodrama/production";
import { loadProduction, mutateProduction } from "./store";

function invalid(message: string, status = 400): never {
  throw Object.assign(new Error(message), { status });
}
function digestPlan(revision: number, plan: TimelineRebuildPreview) {
  return createHash("sha256").update(JSON.stringify({ revision, plan })).digest("hex");
}

export async function previewTimelineRebuild(cwd: string) {
  const document = await loadProduction(cwd);
  const plan = planTimelineRebuild(document);
  return { revision: document.revision, planHash: digestPlan(document.revision, plan), ...plan };
}

export async function rebuildProductionTimeline(cwd: string, expectedRevision: number, planHash: string) {
  const document = await loadProduction(cwd);
  if (document.revision !== expectedRevision) invalid("制作数据已更新，请重新预览后重建时间轴", 409);
  const plan = planTimelineRebuild(document);
  if (digestPlan(document.revision, plan) !== planHash) invalid("时间轴重建预览已过期，请重新预览", 409);
  if (plan.blockers.length) invalid(`时间轴重建存在阻塞项：${plan.blockers.map(item => item.message).join("；")}`, 409);
  if (!plan.additions.length && !plan.updates.length && !plan.removals.length) return document;
  return mutateProduction(cwd, expectedRevision, "timeline:rebuild", latest => {
    const updates = new Map(plan.updates.map(item => [item.itemId, item.next]));
    const removals = new Set(plan.removals.map(item => item.itemId));
    for (const item of latest.timeline) {
      const next = updates.get(item.id);
      if (next) Object.assign(item, next, { origin: "shot_selection", userModified: false });
    }
    if (removals.size) latest.timeline = latest.timeline.filter(item => !removals.has(item.id));
    for (const addition of plan.additions) {
      latest.timeline.push({
        id: randomUUID(), kind: "video", shotId: addition.shotId, takeId: addition.takeId, assetId: addition.assetId,
        start: addition.start, duration: addition.duration, track: addition.track, volume: 1, muted: false, transition: "cut",
        origin: "shot_selection", userModified: false,
      });
    }
  });
}
