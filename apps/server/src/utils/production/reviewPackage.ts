import { createHash } from "node:crypto";
import { dirname, join, relative } from "node:path";
import { lstat, mkdir, readFile, realpath } from "@solodrama/file";
import { strToU8, zipSync } from "fflate";
import { reviewVerificationEventSchema, type ReviewVerificationEvent } from "@solodrama/production";
import { hashCanonical } from "@/utils/production/canvasBridge";
import { resolveWorkspacePath, writeWorkspaceFile } from "@/utils/workspace/files";
import { loadProduction } from "./store";
import { mutateGovernanceFile, readGovernanceFile, resolveGovernanceScope } from "./governance/store";

export type ReviewPackageInfoInput = {
  packageDirectory: string;
  title: string;
  licenseeName?: string;
  licensorName?: string;
  contractName?: string;
  statementDate?: string;
  rightsMarkdown?: string;
  titleMarkdown?: string;
};

export type ReviewMaterialKey = "rights" | "titleConfirmation";

export type ReviewMaterialStatus = "missing" | "draft" | "unsigned" | "provided" | "verified" | "rejected";
export type ReviewMaterialPolicy = {
  rights: "verified";
  titleConfirmation: "template" | "verified";
};

type ReviewMaterialRecord = Record<string, unknown> & {
  path?: string;
  editablePath?: string;
  editableDocxPath?: string;
  status?: ReviewMaterialStatus;
  verifiedBy?: string;
  verifiedByName?: string;
  verifiedByRole?: string;
  verifiedAt?: string;
  version?: number;
  fileHash?: string;
  note?: string;
};

const defaultPackageDirectory = "09-发行/短剧提审包";
const maxReviewMaterialBytes = 64 * 1024 * 1024;
const materialStatuses = new Set<ReviewMaterialStatus>(["missing", "draft", "unsigned", "provided", "verified", "rejected"]);
// ACT: 历史 manifest 没有规则字段时使用保守兼容规则；新写入的 manifest 会显式固化 materialPolicy。
const legacyMaterialPolicy: ReviewMaterialPolicy = { rights: "verified", titleConfirmation: "template" };
const reviewPaths = {
  rightsInfo: "02-权利声明/权利声明信息.json",
  rightsUnsigned: "02-权利声明/权利声明（未签章）.docx",
  rightsEditable: "02-权利声明/权利声明.md",
  rightsEditableDocx: "02-权利声明/权利声明（工作台编辑）.docx",
  titleUnsigned: "01-剧壳/剧名确认书（未签章）.docx",
  titleEditable: "01-剧壳/剧名确认书.md",
  titleEditableDocx: "01-剧壳/剧名确认书（工作台编辑）.docx",
};

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}
function invalid(message: string, status = 400): never {
  throw Object.assign(new Error(message), { status });
}
function relativePath(root: string, path: string) {
  return relative(root, path).replaceAll("\\", "/");
}
function unsignedPath(path: string) {
  return /未签章/.test(path);
}
function materialStatus(value: unknown): ReviewMaterialStatus | undefined {
  return typeof value === "string" && materialStatuses.has(value as ReviewMaterialStatus) ? value as ReviewMaterialStatus : undefined;
}
function materialPolicy(manifest: Record<string, unknown>): ReviewMaterialPolicy {
  const configured = record(record(manifest.requirements).materialPolicy);
  return {
    rights: "verified",
    titleConfirmation: configured.titleConfirmation === "verified" ? "verified" : configured.titleConfirmation === "template" ? "template" : legacyMaterialPolicy.titleConfirmation,
  };
}
function xml(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&apos;");
}
function markdownDocx(markdown: string) {
  const paragraphs = markdown.split(/\r?\n/).map(line => {
    const value = line.trim();
    if (!value) return '<w:p><w:pPr><w:spacing w:after="120" w:line="360" w:lineRule="auto"/></w:pPr></w:p>';
    const heading = value.match(/^(#{1,3})\s+(.+)$/);
    const content = heading?.[2] || value.replace(/^[-*]\s+/, "");
    const bold = heading ? "<w:b/>" : "";
    const size = heading ? '<w:sz w:val="32"/><w:szCs w:val="32"/>' : "";
    return `<w:p><w:pPr><w:spacing w:after="120" w:line="360" w:lineRule="auto"/></w:pPr><w:r><w:rPr>${bold}${size}</w:rPr><w:t xml:space="preserve">${xml(content)}</w:t></w:r></w:p>`;
  }).join("");
  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paragraphs}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`;
  const relations = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;
  return zipSync({ "[Content_Types].xml": strToU8(contentTypes), "_rels/.rels": strToU8(relations), "word/document.xml": strToU8(document) }, { level: 6 });
}
function defaultRightsMarkdown(title: string, values: Partial<ReviewPackageInfoInput> = {}) {
  return `# 权利声明\n\n- 项目：${values.title || title}\n- 剧名：《${values.title || title}》\n- 甲方／发行方：${values.licenseeName || "【甲方／发行方名称】"}\n- 乙方／承制方：${values.licensorName || "【承制方名称】"}\n- 合同名称：${values.contractName || "【短剧承制合同名称】"}\n- 确认日期：${values.statementDate || "【　　　】年【　　】月【　　】日"}\n\n本公司${values.licensorName || "【承制方名称】"}与贵方已签署《${values.contractName || "【短剧承制合同名称】"}》，依约负责短剧的拍摄、制作等服务，并确认短剧成果不存在侵权、违法有害或违背公序良俗的内容；短剧成果的相关著作权及权益按双方协议归甲方永久独占所有。\n\n本声明自签章之日起生效并永久有效。未签章版本不构成已签署或已盖章文件。\n`;
}
function defaultTitleMarkdown(title: string, values: Partial<ReviewPackageInfoInput> = {}) {
  return `# 剧名确认书\n\n- 项目名称：${values.title || title}\n- 确认剧名：《${values.title || title}》\n- 甲方／发行方：${values.licenseeName || "【甲方／发行方名称】"}\n- 乙方／承制方：${values.licensorName || "【承制方名称】"}\n- 确认日期：${values.statementDate || "【　　　】年【　　】月【　　】日"}\n\n双方确认上述剧名为本项目用于提审及上线申报的剧名，信息真实、准确，并同意以该版本提交平台审核。后续如变更剧名，应重新确认并更新提审资料。\n\n（甲方签章）（乙方签章）\n`;
}
async function readJson(path: string) {
  return JSON.parse((await readFile(path, "utf8")).replace(/^\uFEFF/, "")) as Record<string, unknown>;
}
async function packagePaths(cwd: string, packageDirectory = defaultPackageDirectory) {
  const root = await realpath(cwd);
  const packageRoot = await resolveWorkspacePath(root, packageDirectory || defaultPackageDirectory, true);
  return { root, packageRoot: packageRoot.path, manifest: join(packageRoot.path, "review-package.json") };
}
async function fileInfo(root: string, path: string) {
  if (!path) return { exists: false, path: "", size: 0 };
  try {
    const resolved = await resolveWorkspacePath(root, path);
    const info = await lstat(resolved.path).catch((error: NodeJS.ErrnoException) => error.code === "ENOENT" ? null : Promise.reject(error));
    if (!info?.isFile() || info.isSymbolicLink() || info.size <= 0) return { exists: false, path: resolved.path, size: 0 };
    return { exists: true, path: resolved.path, size: info.size };
  } catch {
    return { exists: false, path: "", size: 0 };
  }
}
async function fileHash(root: string, path: string) {
  const info = await fileInfo(root, path);
  if (!info.exists || info.size > maxReviewMaterialBytes) return undefined;
  try {
    return createHash("sha256").update(await readFile(info.path)).digest("hex");
  } catch {
    return undefined;
  }
}
async function inspectMaterial(root: string, value: unknown, key: ReviewMaterialKey) {
  const material = structuredClone(record(value)) as ReviewMaterialRecord;
  const path = text(material.path);
  const info = await fileInfo(root, path);
  const editable = await fileInfo(root, text(material.editablePath));
  const currentStatus = materialStatus(material.status);
  let status: ReviewMaterialStatus;
  if (info.exists) {
    if (unsignedPath(path)) status = "unsigned";
    else if (currentStatus === "rejected") status = "rejected";
    else if (currentStatus === "verified") {
      const expectedHash = text(material.fileHash);
      const actualHash = expectedHash ? await fileHash(root, path) : undefined;
      status = expectedHash && actualHash === expectedHash ? "verified" : "provided";
    } else status = "provided";
  } else {
    status = currentStatus === "rejected" ? "rejected" : editable.exists ? "draft" : "missing";
  }
  material.status = status;
  material.fileExists = info.exists;
  if (currentStatus === "verified" && status !== "verified") material.verificationStale = true;
  else delete material.verificationStale;
  if (key === "rights" && status === "unsigned") delete material.verificationStale;
  return material;
}
function materialMissingMessage(key: ReviewMaterialKey, status: ReviewMaterialStatus, policy: ReviewMaterialPolicy) {
  const label = key === "rights" ? "权利声明" : "剧名确认书";
  if (key === "titleConfirmation" && policy.titleConfirmation === "template") {
    return status === "unsigned" || status === "provided" || status === "verified" ? "" : status === "rejected" ? `${label}已退回` : `${label}模板缺失`;
  }
  if (status === "verified") return "";
  if (status === "unsigned") return `${label}尚未签章`;
  if (status === "provided") return `${label}已提供但尚未核验`;
  if (status === "rejected") return `${label}已退回`;
  if (status === "draft") return `${label}仅有编辑稿`;
  return `${label}缺失`;
}
async function normalizeReviewManifest(root: string, input: Record<string, unknown>) {
  const manifest = structuredClone(input);
  const policy = materialPolicy(manifest);
  const rights = await inspectMaterial(root, manifest.rights, "rights");
  const titleConfirmation = await inspectMaterial(root, manifest.titleConfirmation, "titleConfirmation");
  const cover = structuredClone(record(manifest.cover));
  const coverInfo = await fileInfo(root, text(cover.path));
  cover.status = coverInfo.exists ? "provided" : "missing";
  cover.fileExists = coverInfo.exists;
  const aiCreation = structuredClone(record(manifest.aiCreation));
  const screenshots = Array.isArray(aiCreation.screenshots) ? aiCreation.screenshots : undefined;
  const aiCount = screenshots ? screenshots.length : Number(aiCreation.count) || 0;
  const requirements = structuredClone(record(manifest.requirements));
  const aiEvidence = record(requirements.aiEvidence);
  const minAiEvidence = Number.isFinite(Number(aiEvidence.min)) ? Math.max(1, Number(aiEvidence.min)) : Number.isFinite(Number(aiCreation.min)) ? Math.max(1, Number(aiCreation.min)) : 4;
  aiCreation.count = aiCount;
  aiCreation.min = minAiEvidence;
  aiCreation.status = aiCount >= minAiEvidence ? "provided" : "missing";
  const rawMaterials = structuredClone(record(manifest.rawMaterials));
  const rawFiles = Array.isArray(rawMaterials.files) ? rawMaterials.files : [];
  rawMaterials.count = rawFiles.length;
  rawMaterials.status = rawFiles.length > 0 ? "provided" : "missing";
  const missing = [
    coverInfo.exists ? "" : "剧壳封面",
    materialMissingMessage("rights", rights.status as ReviewMaterialStatus, policy),
    materialMissingMessage("titleConfirmation", titleConfirmation.status as ReviewMaterialStatus, policy),
    aiCount < minAiEvidence ? `至少 ${minAiEvidence} 张 AI 创作记录` : "",
    rawFiles.length ? "" : "原始资料",
  ].filter(Boolean);
  const ready = missing.length === 0;
  const titleReady = policy.titleConfirmation === "verified" ? titleConfirmation.status === "verified" : ["unsigned", "provided", "verified"].includes(String(titleConfirmation.status));
  manifest.title = text(manifest.title) || "";
  manifest.cover = cover;
  manifest.rights = rights;
  manifest.titleConfirmation = titleConfirmation;
  manifest.aiCreation = aiCreation;
  manifest.rawMaterials = rawMaterials;
  manifest.requirements = { ...requirements, ready, missing, materialPolicy: policy };
  manifest.modules = [
    { id: "cover", label: "剧壳与剧名", status: coverInfo.exists && titleReady ? "ready" : "draft", coverStatus: cover.status, titleStatus: titleConfirmation.status, editable: true },
    { id: "rights", label: "权利声明", status: rights.status === "verified" ? "ready" : "draft", materialStatus: rights.status, editable: true },
    { id: "aiCreation", label: "AI 创作记录", status: aiCount >= minAiEvidence ? "ready" : "draft", materialStatus: aiCreation.status, editable: false },
    { id: "rawMaterials", label: "原始资料", status: rawFiles.length ? "ready" : "draft", materialStatus: rawMaterials.status, editable: false },
    { id: "platform", label: "平台材料", status: ready ? "ready" : "draft", editable: true },
  ];
  return manifest;
}
async function ensureUnsignedTemplate(root: string, value: unknown, unsignedRelative: string, editableRelative: string, editableDocxRelative: string, content: Uint8Array) {
  const material = structuredClone(record(value)) as ReviewMaterialRecord;
  const currentPath = text(material.path);
  const target = currentPath || unsignedRelative;
  const currentStatus = materialStatus(material.status);
  const canUseUnsignedPath = !currentPath || currentStatus === "unsigned" || currentStatus === "draft" || !currentStatus;
  if (canUseUnsignedPath && unsignedPath(target)) {
    const resolved = await resolveWorkspacePath(root, target, true);
    const existing = await lstat(resolved.path).catch((error: NodeJS.ErrnoException) => error.code === "ENOENT" ? null : Promise.reject(error));
    if (!existing) {
      await mkdir(dirname(resolved.path), { recursive: true });
      await writeWorkspaceFile(resolved.path, content, true).catch((error: NodeJS.ErrnoException) => { if (error.code !== "EEXIST") throw error; });
    }
    const info = await fileInfo(root, target);
    if (info.exists) {
      material.path = target;
      material.status = "unsigned";
    }
  }
  if (!text(material.editablePath)) material.editablePath = editableRelative;
  if (!text(material.editableDocxPath)) material.editableDocxPath = editableDocxRelative;
  return material;
}

export type ReviewPackageMaterialSnapshot = {
  status: ReviewMaterialStatus;
  path: string;
  fileHash: string | null;
  fileExists: boolean;
  verificationStale: boolean;
  verifiedAt: string | null;
  verifiedBy: string | null;
  version: number;
};

export type ReviewPackageSnapshot = {
  packageDirectory: string;
  manifestPath: string;
  manifestSha256: string | null;
  exists: boolean;
  requirements: {
    ready: boolean;
    missing: string[];
    materialPolicy: ReviewMaterialPolicy;
  };
  rights: ReviewPackageMaterialSnapshot;
  titleConfirmation: ReviewPackageMaterialSnapshot;
};

function materialSnapshot(material: ReviewMaterialRecord): ReviewPackageMaterialSnapshot {
  return {
    status: materialStatus(material.status) ?? "missing",
    path: text(material.path),
    fileHash: text(material.fileHash) || null,
    fileExists: material.fileExists === true,
    verificationStale: material.verificationStale === true,
    verifiedAt: text(material.verifiedAt) || null,
    verifiedBy: text(material.verifiedBy) || null,
    version: Number.isFinite(Number(material.version)) ? Math.max(0, Math.trunc(Number(material.version))) : 0,
  };
}

export async function getReviewPackageSnapshot(cwd: string, packageDirectory = defaultPackageDirectory): Promise<ReviewPackageSnapshot> {
  const paths = await packagePaths(cwd, packageDirectory);
  const manifestLabel = relativePath(paths.root, paths.manifest);
  const info = await lstat(paths.manifest).catch((error: NodeJS.ErrnoException) => error.code === "ENOENT" ? null : Promise.reject(error));
  if (!info?.isFile() || info.isSymbolicLink()) {
    return {
      packageDirectory: relativePath(paths.root, paths.packageRoot) || defaultPackageDirectory,
      manifestPath: manifestLabel,
      manifestSha256: null,
      exists: false,
      requirements: { ready: false, missing: ["review-package.json"], materialPolicy: legacyMaterialPolicy },
      rights: { status: "missing", path: "", fileHash: null, fileExists: false, verificationStale: false, verifiedAt: null, verifiedBy: null, version: 0 },
      titleConfirmation: { status: "missing", path: "", fileHash: null, fileExists: false, verificationStale: false, verifiedAt: null, verifiedBy: null, version: 0 },
    };
  }
  const bytes = await readFile(paths.manifest);
  const manifest = await normalizeReviewManifest(paths.root, JSON.parse(bytes.toString("utf8").replace(/^\uFEFF/, "")) as Record<string, unknown>);
  const requirements = record(manifest.requirements);
  return {
    packageDirectory: relativePath(paths.root, paths.packageRoot) || defaultPackageDirectory,
    manifestPath: manifestLabel,
    manifestSha256: createHash("sha256").update(bytes).digest("hex"),
    exists: true,
    requirements: {
      ready: requirements.ready === true,
      missing: Array.isArray(requirements.missing) ? requirements.missing.flatMap(item => typeof item === "string" ? [item] : []) : [],
      materialPolicy: materialPolicy(manifest),
    },
    rights: materialSnapshot(record(manifest.rights)),
    titleConfirmation: materialSnapshot(record(manifest.titleConfirmation)),
  };
}

export async function getReviewPackageInfo(cwd: string, packageDirectory = defaultPackageDirectory) {
  const paths = await packagePaths(cwd, packageDirectory);
  const info = await lstat(paths.manifest).catch((error: NodeJS.ErrnoException) => error.code === "ENOENT" ? null : Promise.reject(error));
  if (!info?.isFile()) return { packageDirectory: packageDirectory || defaultPackageDirectory, manifest: null, editable: null };
  const raw = await readJson(paths.manifest);
  const manifest = await normalizeReviewManifest(paths.root, raw);
  const infoPath = join(paths.packageRoot, "02-权利声明", "权利声明信息.json");
  const infoFile = await lstat(infoPath).catch(() => null);
  const editable = infoFile?.isFile() ? await readJson(infoPath) : null;
  return { packageDirectory: packageDirectory || defaultPackageDirectory, manifest, editable };
}

export async function saveReviewPackageInfo(cwd: string, input: ReviewPackageInfoInput) {
  const paths = await packagePaths(cwd, input.packageDirectory);
  const manifestInfo = await lstat(paths.manifest).catch((error: NodeJS.ErrnoException) => error.code === "ENOENT" ? null : Promise.reject(error));
  if (!manifestInfo?.isFile()) invalid("当前目录没有 review-package.json，请先生成短剧提审包", 409);
  const manifest = await readJson(paths.manifest);
  const title = input.title.trim();
  if (!title) invalid("剧名不能为空", 400);
  const values = {
    packageDirectory: input.packageDirectory,
    title,
    licenseeName: input.licenseeName?.trim() || "",
    licensorName: input.licensorName?.trim() || "",
    contractName: input.contractName?.trim() || "",
    statementDate: input.statementDate?.trim() || "",
    updatedAt: new Date().toISOString(),
  };
  const rightsDirectory = join(paths.packageRoot, "02-权利声明");
  const shellDirectory = join(paths.packageRoot, "01-剧壳");
  await Promise.all([mkdir(rightsDirectory, { recursive: true }), mkdir(shellDirectory, { recursive: true })]);
  const rightsInfoPath = join(rightsDirectory, "权利声明信息.json");
  const rightsMarkdownPath = join(rightsDirectory, "权利声明.md");
  const rightsDocxPath = join(rightsDirectory, "权利声明（工作台编辑）.docx");
  const titleMarkdownPath = join(shellDirectory, "剧名确认书.md");
  const titleDocxPath = join(shellDirectory, "剧名确认书（工作台编辑）.docx");
  const rightsMarkdown = input.rightsMarkdown?.trim() || defaultRightsMarkdown(title, { ...values, title });
  const titleMarkdown = input.titleMarkdown?.trim() || defaultTitleMarkdown(title, { ...values, title });
  await writeWorkspaceFile(rightsInfoPath, `${JSON.stringify(values, null, 2)}\n`);
  await writeWorkspaceFile(rightsMarkdownPath, rightsMarkdown);
  await writeWorkspaceFile(rightsDocxPath, markdownDocx(rightsMarkdown));
  await writeWorkspaceFile(titleMarkdownPath, titleMarkdown);
  await writeWorkspaceFile(titleDocxPath, markdownDocx(titleMarkdown));
  manifest.rights = {
    ...record(manifest.rights),
    editablePath: relativePath(paths.root, rightsMarkdownPath),
    editableDocxPath: relativePath(paths.root, rightsDocxPath),
  };
  manifest.titleConfirmation = {
    ...record(manifest.titleConfirmation),
    editablePath: relativePath(paths.root, titleMarkdownPath),
    editableDocxPath: relativePath(paths.root, titleDocxPath),
  };
  manifest.title = title;
  manifest.updatedAt = values.updatedAt;
  const normalized = await normalizeReviewManifest(paths.root, manifest);
  await writeWorkspaceFile(paths.manifest, `${JSON.stringify(normalized, null, 2)}\n`);
  return { packageDirectory: input.packageDirectory, manifest: normalized, editable: values };
}

export type ReviewPackagePrepareInput = {
  packageDirectory: string;
  title?: string;
  enabled?: boolean;
};

export async function prepareReviewPackage(cwd: string, input: ReviewPackagePrepareInput) {
  const packageDirectory = input.packageDirectory || defaultPackageDirectory;
  const paths = await packagePaths(cwd, packageDirectory);
  const production = await loadProduction(paths.root);
  const title = input.title?.trim() || String(production.name || "未命名短剧");
  await Promise.all([
    "00-剧壳", "01-剧壳", "02-权利声明", "03-AI创作记录", "04-原始资料", "05-平台材料",
  ].map(name => mkdir(join(paths.packageRoot, name), { recursive: true })));
  const info = await lstat(paths.manifest).catch((error: NodeJS.ErrnoException) => error.code === "ENOENT" ? null : Promise.reject(error));
  const manifest = info?.isFile() ? await readJson(paths.manifest) : {};
  const editableInfoPath = join(paths.packageRoot, reviewPaths.rightsInfo);
  const editableInfoFile = await lstat(editableInfoPath).catch(() => null);
  const editableInfo = editableInfoFile?.isFile() ? await readJson(editableInfoPath) : {};
  const templateValues: Partial<ReviewPackageInfoInput> = {
    title,
    licenseeName: text(editableInfo.licenseeName),
    licensorName: text(editableInfo.licensorName),
    contractName: text(editableInfo.contractName),
    statementDate: text(editableInfo.statementDate),
  };
  manifest.rights = await ensureUnsignedTemplate(paths.root, manifest.rights, reviewPaths.rightsUnsigned, reviewPaths.rightsEditable, reviewPaths.rightsEditableDocx, markdownDocx(defaultRightsMarkdown(title, templateValues)));
  manifest.titleConfirmation = await ensureUnsignedTemplate(paths.root, manifest.titleConfirmation, reviewPaths.titleUnsigned, reviewPaths.titleEditable, reviewPaths.titleEditableDocx, markdownDocx(defaultTitleMarkdown(title, templateValues)));
  const rawFiles = [
    ...production.episodes.filter(episode => episode.script.trim()).map(episode => ({
      id: episode.id, kind: "剧本", name: `第${String(episode.number).padStart(3, "0")}集`, sourceType: "productionEpisode", sourceId: episode.id, episodeNumber: episode.number, path: "",
    })),
    ...production.assets.map(asset => ({
      id: asset.id, kind: asset.type === "image" ? "图片" : asset.type === "video" ? "视频" : "音频", name: asset.name || asset.path, sourceType: "productionAsset", sourceId: asset.id, path: asset.path,
    })),
  ];
  const aiCreation = record(manifest.aiCreation);
  const screenshots = Array.isArray(aiCreation.screenshots) ? aiCreation.screenshots : undefined;
  manifest.aiCreation = { ...aiCreation, count: screenshots ? screenshots.length : Number(aiCreation.count) || 0 };
  manifest.rawMaterials = { ...record(manifest.rawMaterials), files: rawFiles };
  manifest.title = title;
  manifest.preparationStarted = input.enabled !== false;
  manifest.updatedAt = new Date().toISOString();
  const normalized = await normalizeReviewManifest(paths.root, manifest);
  await writeWorkspaceFile(paths.manifest, `${JSON.stringify(normalized, null, 2)}\n`);
  return { packageDirectory, manifest: normalized, editable: null };
}

export type ReviewMaterialVerifyInput = {
  packageDirectory: string;
  material: ReviewMaterialKey;
  note?: string;
  operationId?: string;
};

export type ReviewVerificationActor = {
  id: string;
  userName: string;
  role: "admin" | "user" | "system";
  source?: "session" | "localHost" | "remoteControl" | "system";
};

export async function verifyReviewMaterial(cwd: string, input: ReviewMaterialVerifyInput, actor?: ReviewVerificationActor | null) {
  const paths = await packagePaths(cwd, input.packageDirectory);
  const manifestInfo = await lstat(paths.manifest).catch((error: NodeJS.ErrnoException) => error.code === "ENOENT" ? null : Promise.reject(error));
  if (!manifestInfo?.isFile()) invalid("当前目录没有 review-package.json，请先生成短剧提审包", 409);
  const rawManifest = await readJson(paths.manifest);
  const manifest = await normalizeReviewManifest(paths.root, rawManifest);
  const material = record(manifest[input.material]);
  const path = text(material.path);
  if (!path) invalid("该材料没有可核验的正式文件，请先提供文件", 409);
  if (unsignedPath(path)) invalid("未签章模板不能标记为已核验", 409);
  const resolved = await resolveWorkspacePath(paths.root, path);
  const info = await lstat(resolved.path).catch((error: NodeJS.ErrnoException) => error.code === "ENOENT" ? null : Promise.reject(error));
  if (!info?.isFile() || info.isSymbolicLink() || info.size <= 0) invalid("待核验材料文件不存在或为空", 409);
  if (info.size > maxReviewMaterialBytes) invalid("待核验材料文件超过 64 MB 上限", 413);
  const hash = createHash("sha256").update(await readFile(resolved.path)).digest("hex");
  const reviewer = actor ?? { id: "local-user", userName: "本机用户", role: "admin" as const, source: "localHost" as const };
  const packageDirectory = relativePath(paths.root, paths.packageRoot) || defaultPackageDirectory;
  const scope = await resolveGovernanceScope(paths.root, { id: reviewer.id, role: reviewer.role });
  const operationId = input.operationId?.trim() || `review:${input.material}:${hash}`;
  const requestHash = hashCanonical({
    operationId,
    projectId: scope.projectId,
    packageDirectory,
    material: input.material,
    filePath: relativePath(paths.root, resolved.path),
    fileHash: hash,
    status: "verified",
    actorId: reviewer.id,
    actorRole: reviewer.role,
    actorSource: reviewer.source ?? "session",
    comment: input.note?.trim() ?? null,
  });
  const governance = await readGovernanceFile(scope);
  let verificationEvent: ReviewVerificationEvent | undefined = governance.file.reviewVerificationEvents.find(event => event.operationId === operationId);
  if (verificationEvent) {
    if (verificationEvent.requestHash !== requestHash) invalid("相同 operationId 已用于不同材料核验请求", 409);
    return { packageDirectory: input.packageDirectory, manifest, editable: null, verificationEvent };
  }
  const version = Number.isFinite(Number(material.version)) ? Math.max(0, Math.trunc(Number(material.version))) + 1 : 1;
  const nextManifest = structuredClone(manifest) as Record<string, unknown>;
  nextManifest[input.material] = {
    ...material,
    status: "verified",
    verifiedBy: reviewer.id,
    verifiedByName: reviewer.userName,
    verifiedByRole: reviewer.role,
    verifiedAt: new Date().toISOString(),
    version,
    fileHash: hash,
    ...(input.note?.trim() ? { note: input.note.trim() } : {}),
  };
  const normalized = await normalizeReviewManifest(paths.root, nextManifest);
  await writeWorkspaceFile(paths.manifest, `${JSON.stringify(normalized, null, 2)}\n`);
  await mutateGovernanceFile(scope, (current, context) => {
    const duplicate = current.reviewVerificationEvents.find(event => event.operationId === operationId);
    if (duplicate) {
      if (duplicate.requestHash !== requestHash) invalid("相同 operationId 已用于不同材料核验请求", 409);
      verificationEvent = duplicate;
      return null;
    }
    const event = reviewVerificationEventSchema.parse({
      id: crypto.randomUUID(),
      projectId: scope.projectId,
      tenantId: scope.tenantId,
      operationId,
      requestHash,
      packageDirectory,
      material: input.material,
      filePath: relativePath(paths.root, resolved.path),
      fileHash: hash,
      status: "verified",
      actorId: reviewer.id,
      actorRole: reviewer.role,
      actorSource: reviewer.source ?? "session",
      ...(input.note?.trim() ? { comment: input.note.trim() } : {}),
      createdAt: context.now,
    });
    verificationEvent = event;
    const next = structuredClone(current) as typeof current;
    next.reviewVerificationEvents.push(event);
    return next;
  });
  if (!verificationEvent) invalid("材料核验事件写入失败", 503);
  return { packageDirectory: input.packageDirectory, manifest: normalized, editable: null, verificationEvent };
}
export async function listReviewVerificationEvents(cwd: string, packageDirectory = defaultPackageDirectory, actor?: ReviewVerificationActor | null) {
  const paths = await packagePaths(cwd, packageDirectory);
  const normalizedDirectory = relativePath(paths.root, paths.packageRoot) || defaultPackageDirectory;
  const scope = await resolveGovernanceScope(paths.root, actor ? { id: actor.id, role: actor.role } : null);
  const governance = await readGovernanceFile(scope);
  return {
    governanceRevision: governance.file.revision,
    packageDirectory: normalizedDirectory,
    events: governance.file.reviewVerificationEvents
      .filter(event => event.packageDirectory === normalizedDirectory)
      .sort((left, right) => right.createdAt - left.createdAt),
  };
}