import type { Request } from "express";
import { getRuntimePlatform } from "@/lib/platform";
import { isLocalHostRequest } from "@/utils/workspace";
import { requestIdentity } from "@/utils/multiTenant/runtime";
import type { ApprovalAction } from "@solodrama/production";

export type GovernanceActor = {
  id: string;
  userName: string;
  role: "user" | "admin" | "system";
  source: "session" | "localHost" | "system";
};

export function resolveGovernanceActor(req: Request): GovernanceActor | null {
  const identity = requestIdentity(req);
  if (identity) return { id: identity.id, userName: identity.userName, role: identity.role, source: "session" };
  // ACT: 本机独立模式没有登录会话；仅在服务端确认本机宿主请求后使用显式 local-host principal，不接受客户端传入 role/actorId。
  if (getRuntimePlatform().local && isLocalHostRequest(req)) {
    return { id: "local-owner", userName: "本机用户", role: "admin", source: "localHost" };
  }
  return null;
}

export function assertApprovalAuthority(actor: GovernanceActor | null, action: ApprovalAction) {
  if (!actor) throw Object.assign(new Error("正式治理操作需要服务端身份"), { status: 403, code: "APPROVAL_ACTOR_REQUIRED" });
  if (actor.role === "system") throw Object.assign(new Error("系统身份不能代替审批人"), { status: 403, code: "APPROVAL_ROLE_UNAVAILABLE" });
  if (action !== "request" && actor.role !== "admin") {
    throw Object.assign(new Error("当前权限体系尚未配置正式审批人，仅管理员可执行审批动作"), { status: 403, code: "APPROVAL_ROLE_UNAVAILABLE" });
  }
}

export function governanceActorForBudget(actor: GovernanceActor | null) {
  return actor ? { id: actor.id, role: actor.role } : null;
}
