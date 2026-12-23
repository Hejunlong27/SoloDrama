import { t } from "@/lib/i18n";
import { existsSync, mkdir, readFile, readFileSync, realpath, stat } from "@solodrama/file";
import { basename, dirname, join, relative, sep } from "node:path";
import { loadSkills, parseFrontmatter } from "@earendil-works/pi-coding-agent";
import type { SkillContext, SkillLocation, SkillScope } from "@solodrama/tools-scaffold/runtime";
import conf from "@/utils/conf";
import { canonicalSkillName, directory, isEnabled, visibleInstalledSkills } from "@/utils/skills/files";
import { isWithin, lockWorkspaceFiles, resolveWorkspacePath, writeWorkspaceFile } from "@/utils/workspace/files";

export type StudioSkillAccessScope = {
  studioKind?: "shortDrama" | "comic";
  studioScene?: string;
};

function skillMatchesStudioScope(filePath: string, access?: StudioSkillAccessScope) {
  if (!access?.studioKind && !access?.studioScene) return true;
  const { frontmatter } = parseFrontmatter(readFileSync(filePath, "utf8"));
  const metadata = frontmatter.metadata && typeof frontmatter.metadata === "object" && !Array.isArray(frontmatter.metadata)
    ? frontmatter.metadata as Record<string, unknown> : {};
  const studioKind = typeof metadata.studioKind === "string" ? metadata.studioKind : "";
  const studioScene = typeof metadata.studioScene === "string" ? metadata.studioScene : "";
  if (access.studioKind && studioKind !== access.studioKind) return false;
  if (access.studioScene && studioScene !== access.studioScene) return false;
  return true;
}

export function loadAgentSkills(cwd: string, scope?: SkillScope, studioScope?: StudioSkillAccessScope) {
  if (scope !== undefined && scope !== "workspace" && scope !== "global") throw new Error("技能范围无效");
  const result = loadSkills({
    cwd,
    agentDir: join(cwd, ".agent"),
    includeDefaults: false,
    // 同名技能由工作区优先，列表与运行时共用 SDK 的扫描规则。
    skillPaths: [
      ...(scope !== "global" ? [join(cwd, "skill")] : []),
      ...(scope !== "workspace" ? [join(dirname(conf.path), "skills")] : []),
    ].filter(existsSync),
  });
  result.skills = visibleInstalledSkills(result.skills).filter(skill => isEnabled(skill.name) && skillMatchesStudioScope(skill.filePath, studioScope));
  return result;
}

export function createSkillContext(cwd: string, studioScope?: StudioSkillAccessScope): SkillContext {
  const skillScope = (filePath: string): SkillScope => isWithin(join(cwd, "skill"), filePath) ? "workspace" : "global";

  async function locate(request: SkillLocation, create = false) {
    const requestedName = create ? request.name : canonicalSkillName(request.name);
    const scope = create ? request.scope ?? "workspace" : request.scope;
    const skill = loadAgentSkills(cwd, scope, studioScope).skills.find(skill => skill.name === requestedName);
    if (!skill && !create) throw new Error(t`技能不存在：${request.name}`);
    if (!skill && (requestedName.length > 64 || !/^[a-z][a-zA-Z0-9]*$/.test(requestedName))) throw new Error("新技能名称必须为不超过 64 字符的小驼峰");
    const targetScope = scope ?? skillScope(skill!.filePath);
    const root = await realpath(targetScope === "workspace" ? cwd : dirname(conf.path));
    const { path: scopeDirectory } = await resolveWorkspacePath(root, targetScope === "workspace" ? "skill" : "skills", true);
    const baseDirectory = skill?.baseDir ?? join(scopeDirectory, requestedName);
    if (!isWithin(scopeDirectory, baseDirectory)) throw new Error("技能目录超出指定范围");
    const { path: skillDirectory } = await resolveWorkspacePath(scopeDirectory, relative(scopeDirectory, baseDirectory), true);
    const path = request.path ?? (skill ? basename(skill.filePath) : "SKILL.md");
    const { path: target } = await resolveWorkspacePath(skillDirectory, path, true);
    const filePath = relative(skillDirectory, target).split(sep).join("/");
    if (!skill && filePath !== "SKILL.md") throw new Error("请先创建技能的 SKILL.md，再添加参考资料");
    return { name: requestedName, scope: targetScope, path: filePath, target, manifest: basename(target).toLowerCase() === "skill.md" || target === skill?.filePath };
  }

  async function write(request: SkillLocation & { content: string }, create: boolean, signal?: AbortSignal) {
    signal?.throwIfAborted();
    const requestedName = create ? request.name : canonicalSkillName(request.name);
    const { target, manifest, ...document } = await locate({ ...request, name: requestedName }, create);
    if (manifest) {
      const { frontmatter } = parseFrontmatter(request.content);
      if (frontmatter.name !== requestedName || typeof frontmatter.description !== "string" || !frontmatter.description.trim()) {
        throw new Error("SKILL.md 必须包含匹配的 name 和非空 description");
      }
    }
    const release = lockWorkspaceFiles([target]);
    try {
      if (!create && !(await stat(target)).isFile()) throw new Error("只能修改已有的普通文件");
      signal?.throwIfAborted();
      if (create) await mkdir(dirname(target), { recursive: true });
      signal?.throwIfAborted();
      await writeWorkspaceFile(target, request.content, create);
      return document;
    } finally { release(); }
  }

  return {
    list: scope => loadAgentSkills(cwd, scope, studioScope).skills.map(({ name, description, filePath, disableModelInvocation }) => ({
      name, description, filePath, disableModelInvocation, scope: skillScope(filePath),
    })),
    async read(request, signal) {
      signal?.throwIfAborted();
      const { target, manifest, ...document } = await locate(request);
      if (!(await stat(target)).isFile()) throw new Error("只能读取普通文件");
      return { ...document, content: await readFile(target, { encoding: "utf8", signal }) };
    },
    create: (request, signal) => write(request, true, signal),
    update: (request, signal) => write(request, false, signal),
  };
}
