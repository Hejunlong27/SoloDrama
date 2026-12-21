import type { Request } from "express";
import { getRuntimePlatform } from "@/lib/platform";
import { isLocalHostRequest } from "@/utils/workspace";
import { isMobileLinkRequest } from "@/utils/mobileLink";
import { requestIdentity } from "@/utils/multiTenant/runtime";
import type { ApprovalAction } from "@solodrama/production";

export type GovernanceActor = {
  id: string;
  userName: string;
  role: "user" | "admin" | "system";
  source: "session" | "localHost" | "remoteControl" | "system";
};

export function resolveGovernanceActor(req: Request): GovernanceActor | null {
  const identity = requestIdentity(req);
  if (identity) return { id: identity.id, userName: identity.userName, role: identity.role, source: "session" };
  // ACT: 本机独立模式没有登录会话；仅在服务端确认本机宿主请求后使用显式 local-host principal，不接受客户端传入 role/actorId。
  if (getRuntimePlatform().local && isLocalHostRequest(req)) {
    return { id: "local-owner", userName: "本机用户", role: "admin", source: "localHost" };
  }
  // ACT: 单用户本地项目的远程控制只认设备互联网关已校验的配对设备令牌，并映射为同一个本机 owner；不建立项目级 RBAC。
  if (getRuntimePlatform().local && isMobileLinkRequest(req)) {
    return { id: "local-owner", userName: "本机用户（远程控制）", role: "admin", source: "remoteControl" };
  }
  return null;
}

export function assertApprovalAuthority(actor: GovernanceActor | null, action: ApprovalAction) {
  if (!actor) throw Object.assign(new Error("正式治理操作需要服务端身份"), { status: 403, code: "APPROVAL_ACTOR_REQUIRED" });
  if (actor.role === "system") throw Object.assign(new Error("系统身份不能代替审批人"), { status: 403, code: "APPROVAL_ROLE_UNAVAILABLE" });
  if (action !== "request" && actor.role !== "admin") {
    throw Object.assign(new Error("当前单用户模式仅项目所有者（本机管理员或受信任远程控制设备）可执行审批动作"), { status: 403, code: "APPROVAL_ROLE_UNAVAILABLE" });
  }
}

export function governanceActorForBudget(actor: GovernanceActor | null) {
  return actor ? { id: actor.id, role: actor.role } : null;
}
