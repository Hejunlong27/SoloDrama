import {
  qcFindingSchema,
  qcRunSchema,
  type ProductionDocument,
  type ProductionExportProfile,
  type ProductionShot,
  type QcFinding,
  type QcRun,
  type QcRunStatus,
  type QcScope,
  type GovernanceFile,
} from "@solodrama/production";
import { hashCanonical } from "@/utils/production/canvasBridge";
import { readProduction } from "@/utils/production/store";
import { formalQc, inspectWorkspaceFile } from "@/utils/production/export";
import { getReviewPackageSnapshot, type ReviewPackageSnapshot } from "@/utils/production/reviewPackage";
import { governanceActorForBudget, type GovernanceActor } from "../governance/actor";
import { mutateGovernanceFile, readGovernanceFile, resolveGovernanceScope, type GovernanceScope } from "../governance/store";
import { resolveApprovalTarget, timelineHash as computeTimelineHash } from "../governance/hash";
import { qcRunInputSchema, qcRunQuerySchema, type QcRunInput, type QcRunQuery } from "./schema";

export const productionQcRuleSetVersion = "production-qc-v1";
export const defaultQcReviewPackageDirectory = "09-发行/短剧提审包";

export type QcRunResult = {
  run: QcRun;
  effectiveStatus: QcRunStatus | "stale";
  reused: boolean;
  governanceRevision: number;
};

export type QcRunView = {
  run: QcRun;
  effectiveStatus: QcRunStatus | "stale";
  currentProductionRevision: number | null;
  governanceRevision: number;
};

type QcTarget = {
  targetType: QcRun["targetType"];
  targetId: string | null;
  targetRevision: number | null;
  sourceHash: string;
  timelineHash: string | null;
  reviewPackage?: ReviewPackageSnapshot;
};

function invalid(message: string, status = 400, code?: string): never {
  throw Object.assign(new Error(message), { status, ...(code ? { code } : {}) });
}

function actorOf(actor: GovernanceActor | null): GovernanceActor {
  return actor ?? { id: "system", userName: "系统", role: "system", source: "system" };
}

function requestHash(input: QcRunInput, scope: GovernanceScope, actor: GovernanceActor) {
  return hashCanonical({
    operationId: input.operationId,
    requestId: input.requestId ?? null,
    projectId: scope.projectId,
    tenantId: scope.tenantId,
    expectedProductionRevision: input.expectedProductionRevision,
    scope: input.scope,
    targetId: input.targetId ?? null,
    exportProfile: input.exportProfile ?? null,
    ruleSetVersion: input.ruleSetVersion ?? productionQcRuleSetVersion,
    actorId: actor.id,
    actorRole: actor.role,
    actorSource: actor.source,
  });
}

function defaultProfile(document: ProductionDocument): ProductionExportProfile {
  return {
    version: "production-export-v1",
    width: document.output.width,
    height: document.output.height,
    fps: document.output.fps,
    format: document.output.format,
    requireAudio: false,
    requireSubtitle: false,
  };
}

function finding(input: {
  code: string;
  severity?: QcFinding["severity"];
  targetType: QcFinding["targetType"];
  targetId?: string | null;
  targetRevision?: number | null;
  targetHash?: string | null;
  message: string;
  remediation?: string | null;
}): QcFinding {
  return qcFindingSchema.parse({
    code: input.code,
    severity: input.severity ?? "blocking",
    targetType: input.targetType,
    targetId: input.targetId ?? null,
    targetRevision: input.targetRevision ?? null,
    targetHash: input.targetHash ?? null,
    message: input.message,
    remediation: input.remediation ?? null,
  });
}

function remediationFor(code: string) {
  return ({
    no_shots: "请先创建至少一个可导出的镜头。",
    shot_take_missing: "请为该镜头选择已完成且具有视频输出的正式 Take。",
    take_not_completed: "请等待生成任务完成，或重新生成该 Take。",
    take_output_missing: "请为 Take 关联有效的视频输出 Asset。",
    take_output_file_invalid: "请检查输出文件是否存在、可读且非空。",
    timeline_asset_missing: "请修复时间轴引用的 Asset，或重新编排时间轴。",
    timeline_asset_file_invalid: "请修复时间轴素材文件，或替换为有效文件。",
    timeline_shot_missing: "请从时间轴移除或修复不存在的镜头引用。",
    timeline_take_missing: "请从时间轴移除或修复不存在的 Take 引用。",
    timeline_selected_take_mismatch: "请重新同步或重建时间轴，使视频轨与当前正式 Take 一致。",
    timeline_selected_asset_mismatch: "请重新同步或重建时间轴，使视频轨与正式 Take 输出一致。",
    shot_timeline_missing: "请将该镜头编排到有效视频轨。",
    no_video_clips: "请先创建有效的视频时间轴片段。",
    audio_track_missing: "请添加有效音频轨或取消正式导出的音频要求。",
    subtitle_track_missing: "请添加有效字幕轨或取消正式导出的字幕要求。",
    review_package_missing: "请先准备 review-package.json 和权利/剧名材料。",
    review_package_not_ready: "请根据 missing 列表补齐 Review Package 材料。",
    review_material_not_verified: "请核验对应的权利声明或剧名确认书。",
    review_material_stale: "文件内容已变化，请重新核验材料。",
    episode_script_missing: "请为分集补充剧本正文后再进入正式生产。",
    scene_episode_mismatch: "请修复场次所属分集引用。",
    shot_scene_mismatch: "请修复镜头所属场次引用。",
  } as Record<string, string>)[code] ?? "请修复该问题后重新运行 QC。";
}

function findingTarget(document: ProductionDocument, targetId: string | undefined, fallbackHash: string): Pick<QcFinding, "targetType" | "targetId" | "targetRevision" | "targetHash"> {
  if (!targetId) return { targetType: "production", targetId: null, targetRevision: document.revision, targetHash: fallbackHash };
  if (targetId === "production") return { targetType: "production", targetId: null, targetRevision: document.revision, targetHash: fallbackHash };
  for (const episode of document.episodes) {
    if (episode.id === targetId) return { targetType: "episode", targetId, targetRevision: episode.revision, targetHash: fallbackHash };
    for (const scene of episode.scenes) {
      if (scene.id === targetId) return { targetType: "scene", targetId, targetRevision: scene.revision, targetHash: fallbackHash };
      for (const shot of scene.shots) {
        if (shot.id === targetId) return { targetType: "shot", targetId, targetRevision: shot.revision, targetHash: fallbackHash };
        const take = shot.takes.find(item => item.id === targetId);
        if (take) return { targetType: "take", targetId, targetRevision: null, targetHash: fallbackHash };
      }
    }
  }
  const asset = document.assets.find(item => item.id === targetId);
  if (asset) return { targetType: "asset", targetId, targetRevision: asset.version, targetHash: fallbackHash };
  return { targetType: "production", targetId, targetRevision: document.revision, targetHash: fallbackHash };
}

function blockerFindings(document: ProductionDocument, blocker: { code: string; message: string; targetId?: string }, severity: QcFinding["severity"], fallbackHash: string): QcFinding {
  const target = findingTarget(document, blocker.targetId, fallbackHash);
  return finding({ code: blocker.code, severity, message: blocker.message, ...target, remediation: remediationFor(blocker.code) });
}

async function fileFinding(root: string, document: ProductionDocument, assetId: string, targetType: QcFinding["targetType"], targetId: string, targetRevision: number | null, fallbackHash: string) {
  const asset = document.assets.find(item => item.id === assetId);
  if (!asset) return finding({ code: "asset_missing", targetType, targetId, targetRevision, targetHash: fallbackHash, message: "引用的 Asset 不存在", remediation: remediationFor("timeline_asset_missing") });
  const info = await inspectWorkspaceFile(root, asset.path);
  if (!info.ok) return finding({ code: "asset_file_invalid", targetType, targetId, targetRevision, targetHash: fallbackHash, message: `Asset 文件不存在、为空或不可读：${asset.path}`, remediation: remediationFor("take_output_file_invalid") });
  return undefined;
}

async function contentFindings(root: string, document: ProductionDocument, scope: QcScope, targetId: string | null, targetHash: string): Promise<QcFinding[]> {
  const findings: QcFinding[] = [];
  for (const episode of document.episodes) {
    if (!episode.script.trim()) {
      findings.push(finding({ code: "episode_script_missing", severity: "warning", targetType: "episode", targetId: episode.id, targetRevision: episode.revision, targetHash, message: `第${episode.number}集剧本正文为空`, remediation: remediationFor("episode_script_missing") }));
    }
    for (const scene of episode.scenes) {
      if (scene.episodeId !== episode.id) findings.push(finding({ code: "scene_episode_mismatch", targetType: "scene", targetId: scene.id, targetRevision: scene.revision, targetHash, message: "场次所属分集引用不一致", remediation: remediationFor("scene_episode_mismatch") }));
      for (const shot of scene.shots) {
        if (shot.sceneId !== scene.id) findings.push(finding({ code: "shot_scene_mismatch", targetType: "shot", targetId: shot.id, targetRevision: shot.revision, targetHash, message: "镜头所属场次引用不一致", remediation: remediationFor("shot_scene_mismatch") }));
      }
    }
  }
  const selectedTakeByShot = new Map<string, ProductionShot>();
  for (const episode of document.episodes) for (const scene of episode.scenes) for (const shot of scene.shots) selectedTakeByShot.set(shot.id, shot);
  for (const item of document.timeline) {
    if ((item.kind !== "video" && item.kind !== "remotion") || !item.shotId) continue;
    const shot = selectedTakeByShot.get(item.shotId);
    if (!shot?.selectedTakeId) continue;
    if (item.takeId && item.takeId !== shot.selectedTakeId) {
      findings.push(finding({ code: "timeline_selected_take_mismatch", targetType: "timeline", targetId: item.id, targetRevision: shot.revision, targetHash, message: `时间轴镜头${shot.number}仍引用非当前正式 Take`, remediation: remediationFor("timeline_selected_take_mismatch") }));
    }
    const take = shot.takes.find(entry => entry.id === shot.selectedTakeId);
    if (take?.outputAssetId && item.assetId && item.assetId !== take.outputAssetId) {
      findings.push(finding({ code: "timeline_selected_asset_mismatch", targetType: "timeline", targetId: item.id, targetRevision: shot.revision, targetHash, message: `时间轴镜头${shot.number}引用的 Asset 与当前正式 Take 输出不一致`, remediation: remediationFor("timeline_selected_asset_mismatch") }));
    }
  }
  if (scope === "episode" || scope === "shot" || scope === "take") {
    for (const episode of document.episodes) {
      if (scope === "episode" && targetId && episode.id !== targetId) continue;
      for (const scene of episode.scenes) for (const shot of scene.shots) {
        if (scope === "shot" && targetId && shot.id !== targetId) continue;
        const take = scope === "take" && targetId ? shot.takes.find(item => item.id === targetId) : shot.takes.find(item => item.id === shot.selectedTakeId);
        if (scope === "take" && !take) {
          findings.push(finding({ code: "take_missing", targetType: "take", targetId, targetRevision: null, targetHash, message: "指定 Take 不存在", remediation: remediationFor("take_output_missing") }));
          continue;
        }
        if (scope !== "take" && !take) {
          findings.push(finding({ code: "shot_take_missing", targetType: "shot", targetId: shot.id, targetRevision: shot.revision, targetHash, message: `镜头${shot.number}尚未选择正式 Take`, remediation: remediationFor("shot_take_missing") }));
          continue;
        }
        if (take && take.executionStatus && take.executionStatus !== "completed" && take.status !== "completed") {
          findings.push(finding({ code: "take_not_completed", targetType: "take", targetId: take.id, targetRevision: null, targetHash, message: "Take 尚未完成", remediation: remediationFor("take_not_completed") }));
        }
        if (take && !take.outputAssetId) {
          findings.push(finding({ code: "take_output_missing", targetType: "take", targetId: take.id, targetRevision: null, targetHash, message: "Take 缺少视频输出", remediation: remediationFor("take_output_missing") }));
        } else if (take?.outputAssetId) {
          const fileProblem = await fileFinding(root, document, take.outputAssetId, "take", take.id, null, targetHash);
          if (fileProblem) findings.push(fileProblem);
        }
      }
    }
  }
  return findings;
}

function reviewPackageFindings(snapshot: ReviewPackageSnapshot, fallbackHash: string): QcFinding[] {
  const findings: QcFinding[] = [];
  const hash = snapshot.manifestSha256 ?? fallbackHash;
  if (!snapshot.exists) {
    findings.push(finding({ code: "review_package_missing", targetType: "reviewPackage", targetId: snapshot.packageDirectory, targetHash: fallbackHash, message: "Review Package 尚未准备", remediation: remediationFor("review_package_missing") }));
    return findings;
  }
  if (!snapshot.requirements.ready) {
    findings.push(finding({ code: "review_package_not_ready", targetType: "reviewPackage", targetId: snapshot.packageDirectory, targetHash: hash, message: `Review Package 尚未通过：${snapshot.requirements.missing.join("、") || "存在缺失材料"}`, remediation: remediationFor("review_package_not_ready") }));
  }
  if (snapshot.rights.status !== "verified") {
    findings.push(finding({ code: "rights_material_not_verified", targetType: "reviewPackage", targetId: snapshot.packageDirectory, targetHash: hash, message: `权利声明当前状态：${snapshot.rights.status}`, remediation: remediationFor("review_material_not_verified") }));
  }
  if (snapshot.requirements.materialPolicy.titleConfirmation === "verified" && snapshot.titleConfirmation.status !== "verified") {
    findings.push(finding({ code: "title_material_not_verified", targetType: "reviewPackage", targetId: snapshot.packageDirectory, targetHash: hash, message: `剧名确认书当前状态：${snapshot.titleConfirmation.status}`, remediation: remediationFor("review_material_not_verified") }));
  }
  for (const [key, material] of [["rights", snapshot.rights], ["titleConfirmation", snapshot.titleConfirmation]] as const) {
    if (material.verificationStale) findings.push(finding({ code: "review_material_stale", targetType: "reviewPackage", targetId: snapshot.packageDirectory, targetHash: hash, message: `${key === "rights" ? "权利声明" : "剧名确认书"}文件 Hash 已变化，需要重新核验`, remediation: remediationFor("review_material_stale") }));
  }
  return findings;
}

async function resolveQcTarget(scope: GovernanceScope, document: ProductionDocument, input: QcRunInput): Promise<QcTarget> {
  if (input.scope === "reviewPackage") {
    const packageDirectory = input.targetId ?? defaultQcReviewPackageDirectory;
    const snapshot = await getReviewPackageSnapshot(scope.cwd, packageDirectory);
    return {
      targetType: "reviewPackage",
      targetId: snapshot.packageDirectory,
      targetRevision: null,
      sourceHash: hashCanonical({ packageDirectory, manifestSha256: snapshot.manifestSha256, rights: snapshot.rights, titleConfirmation: snapshot.titleConfirmation }),
      timelineHash: null,
      reviewPackage: snapshot,
    };
  }
  if (input.scope === "production" || input.scope === "export" || input.scope === "delivery") {
    const resolved = await resolveApprovalTarget(scope.cwd, document, "production", null);
    return { targetType: "production", targetId: null, targetRevision: resolved.targetRevision, sourceHash: resolved.targetHash, timelineHash: computeTimelineHash(document) };
  }
  if (input.scope === "timeline") {
    const resolved = await resolveApprovalTarget(scope.cwd, document, "timeline", null);
    return { targetType: "timeline", targetId: null, targetRevision: resolved.targetRevision, sourceHash: resolved.targetHash, timelineHash: computeTimelineHash(document) };
  }
  if (!input.targetId) invalid("该 QC scope 必须提供 targetId", 400, "QC_TARGET_REQUIRED");
  const resolved = await resolveApprovalTarget(scope.cwd, document, input.scope, input.targetId);
  return { targetType: input.scope, targetId: input.targetId, targetRevision: resolved.targetRevision, sourceHash: resolved.targetHash, timelineHash: computeTimelineHash(document) };
}

async function evaluateQc(scope: GovernanceScope, document: ProductionDocument, input: QcRunInput, profile: ProductionExportProfile, target: QcTarget): Promise<QcFinding[]> {
  const findings: QcFinding[] = [];
  if (target.reviewPackage) {
    findings.push(...reviewPackageFindings(target.reviewPackage, target.sourceHash));
  } else {
    if (input.scope === "production" || input.scope === "export" || input.scope === "delivery") {
      const legacy = await formalQc(document, scope.cwd, profile.width, profile.height, profile.fps, { requireAudio: profile.requireAudio, requireSubtitle: profile.requireSubtitle });
      for (const blocker of legacy.blockers) findings.push(blockerFindings(document, blocker, "blocking", target.sourceHash));
      for (const warning of legacy.warnings) findings.push(blockerFindings(document, warning, "warning", target.sourceHash));
      if (input.scope === "delivery") findings.push(...reviewPackageFindings(await getReviewPackageSnapshot(scope.cwd), target.sourceHash));
    } else if (input.scope === "timeline") {
      const legacy = await formalQc(document, scope.cwd, profile.width, profile.height, profile.fps, { requireAudio: profile.requireAudio, requireSubtitle: profile.requireSubtitle });
      for (const blocker of legacy.blockers) if (blocker.code.startsWith("timeline_") || blocker.code === "no_video_clips" || blocker.code === "audio_track_missing" || blocker.code === "subtitle_track_missing") findings.push(blockerFindings(document, blocker, "blocking", target.sourceHash));
    }
    findings.push(...await contentFindings(scope.cwd, document, input.scope, input.targetId ?? null, target.sourceHash));
  }
  const seen = new Set<string>();
  return findings.filter(item => {
    const key = `${item.code}:${item.severity}:${item.targetType}:${item.targetId ?? ""}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function effectiveRunStatus(run: QcRun, currentRevision: number | null, currentSourceHash: string | null): QcRunStatus | "stale" {
  if (currentRevision === null || currentSourceHash === null) return "stale";
  if (currentRevision !== run.productionRevision || currentSourceHash !== run.sourceHash) return "stale";
  return run.status;
}

async function currentTargetHash(scope: GovernanceScope, document: ProductionDocument, run: QcRun) {
  if (run.scope === "reviewPackage") {
    const snapshot = await getReviewPackageSnapshot(scope.cwd, run.targetId ?? defaultQcReviewPackageDirectory);
    return hashCanonical({ packageDirectory: snapshot.packageDirectory, manifestSha256: snapshot.manifestSha256, rights: snapshot.rights, titleConfirmation: snapshot.titleConfirmation });
  }
  if (run.targetType === "production") return (await resolveApprovalTarget(scope.cwd, document, "production", null)).targetHash;
  if (run.targetType === "timeline") return (await resolveApprovalTarget(scope.cwd, document, "timeline", null)).targetHash;
  return (await resolveApprovalTarget(scope.cwd, document, run.targetType, run.targetId)).targetHash;
}

export async function runProjectQc(cwd: string, rawInput: unknown, actor: GovernanceActor | null): Promise<QcRunResult> {
  const input = qcRunInputSchema.parse(rawInput);
  const ruleSetVersion = input.ruleSetVersion ?? productionQcRuleSetVersion;
  if (ruleSetVersion !== productionQcRuleSetVersion) invalid("QC 规则版本不受支持", 409, "QC_RULE_VERSION_UNSUPPORTED");
  const trustedActor = actorOf(actor);
  const scope = await resolveGovernanceScope(cwd, governanceActorForBudget(actor));
  const hash = requestHash(input, scope, trustedActor);
  const loaded = await readGovernanceFile(scope);
  const previous = loaded.file.qcRuns.find(run => run.operationId === input.operationId);
  if (previous) {
    if (previous.requestHash !== hash) invalid("相同 operationId 已用于不同 QC 请求", 409, "QC_IDEMPOTENCY_CONFLICT");
    const document = await readProduction(scope.cwd).catch(() => null);
    let currentSource: string | null = null;
    if (document) {
      try { currentSource = await currentTargetHash(scope, document, previous); } catch { currentSource = null; }
    }
    return { run: previous, effectiveStatus: effectiveRunStatus(previous, document?.revision ?? null, currentSource), reused: true, governanceRevision: loaded.file.revision };
  }
  const document = await readProduction(scope.cwd);
  if (!document) invalid("Production 数据不存在，无法运行 QC", 409, "QC_PRODUCTION_NOT_READY");
  if (document.revision !== input.expectedProductionRevision) invalid("Production revision 已变化，请重新运行 QC", 409, "QC_REVISION_CONFLICT");
  const target = await resolveQcTarget(scope, document, input);
  const profile = input.exportProfile ? { ...defaultProfile(document), ...input.exportProfile } : defaultProfile(document);
  let findings: QcFinding[];
  try {
    findings = await evaluateQc(scope, document, input, profile, target);
  } catch (cause) {
    findings = [finding({ code: "qc_execution_failed", targetType: target.targetType, targetId: target.targetId, targetRevision: target.targetRevision, targetHash: target.sourceHash, message: cause instanceof Error ? cause.message : "QC 执行失败", remediation: "请检查项目文件和规则输入后重试。" })];
  }
  const status: QcRunStatus = findings.some(item => item.severity === "blocking") ? "blocked" : "passed";
  let created: QcRun | undefined;
  const result = await mutateGovernanceFile(scope, async (current, context) => {
    const duplicate = current.qcRuns.find(run => run.operationId === input.operationId);
    if (duplicate) {
      if (duplicate.requestHash !== hash) invalid("相同 operationId 已用于不同 QC 请求", 409, "QC_IDEMPOTENCY_CONFLICT");
      created = duplicate;
      return null;
    }
    const latest = await readProduction(scope.cwd);
    if (!latest || latest.revision !== input.expectedProductionRevision) invalid("Production revision 已变化，请重新运行 QC", 409, "QC_REVISION_CONFLICT");
    const run = qcRunSchema.parse({
      id: crypto.randomUUID(),
      projectId: scope.projectId,
      tenantId: scope.tenantId,
      operationId: input.operationId,
      requestHash: hash,
      scope: input.scope,
      targetType: target.targetType,
      targetId: target.targetId,
      productionRevision: document.revision,
      targetRevision: target.targetRevision,
      sourceHash: target.sourceHash,
      timelineHash: target.timelineHash,
      ...(input.scope === "reviewPackage" ? {} : { exportProfile: profile }),
      ruleSetVersion,
      status,
      checkedBy: actor?.id ?? "system",
      checkedAt: context.now,
      findings,
    });
    created = run;
    const next = structuredClone(current) as GovernanceFile;
    next.qcRuns.push(run);
    return next;
  });
  if (!created) invalid("QC Run 写入失败", 503, "GOVERNANCE_STORE_INVALID");
  return { run: created, effectiveStatus: status, reused: result.written === false, governanceRevision: result.file.revision };
}

export async function getProjectQcRun(cwd: string, rawQuery: unknown, actor: GovernanceActor | null): Promise<QcRunView> {
  if (!actor) invalid("QC 查询需要服务端身份", 403, "QC_ACTOR_REQUIRED");
  const query = qcRunQuerySchema.parse(rawQuery) as QcRunQuery;
  const scope = await resolveGovernanceScope(cwd, governanceActorForBudget(actor));
  const loaded = await readGovernanceFile(scope);
  const run = loaded.file.qcRuns.find(item => item.id === query.runId);
  if (!run) invalid("QC Run 不存在", 404, "QC_RUN_NOT_FOUND");
  const document = await readProduction(scope.cwd).catch(() => null);
  let source: string | null = null;
  if (document) {
    try { source = await currentTargetHash(scope, document, run); } catch { source = null; }
  }
  return { run, effectiveStatus: effectiveRunStatus(run, document?.revision ?? null, source), currentProductionRevision: document?.revision ?? null, governanceRevision: loaded.file.revision };
}