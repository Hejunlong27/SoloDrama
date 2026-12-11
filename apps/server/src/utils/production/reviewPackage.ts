import { join } from "node:path";
import { lstat, mkdir, readFile } from "@solodrama/file";
import { strToU8, zipSync } from "fflate";
import { resolveWorkspacePath, writeWorkspaceFile } from "@/utils/workspace/files";
import { loadProduction } from "./store";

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

const defaultPackageDirectory = "09-发行/短剧提审包";

function xml(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&apos;");
}

function markdownDocx(markdown: string) {
  const paragraphs = markdown.split(/\r?\n/).map(line => {
    const value = line.trim();
    if (!value) return '<w:p><w:pPr><w:spacing w:after="120" w:line="360" w:lineRule="auto"/></w:pPr></w:p>';
    const heading = value.match(/^(#{1,3})\s+(.+)$/);
    const text = heading?.[2] || value.replace(/^[-*]\s+/, "");
    const bold = heading ? "<w:b/>" : "";
    const size = heading ? '<w:sz w:val="32"/><w:szCs w:val="32"/>' : "";
    return `<w:p><w:pPr><w:spacing w:after="120" w:line="360" w:lineRule="auto"/></w:pPr><w:r><w:rPr>${bold}${size}</w:rPr><w:t xml:space="preserve">${xml(text)}</w:t></w:r></w:p>`;
  }).join("");
  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paragraphs}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`;
  const relations = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;
  return zipSync({ "[Content_Types].xml": strToU8(contentTypes), "_rels/.rels": strToU8(relations), "word/document.xml": strToU8(document) }, { level: 6 });
}

async function readJson(path: string) {
  return JSON.parse((await readFile(path, "utf8")).replace(/^\uFEFF/, "")) as Record<string, unknown>;
}

async function packagePaths(cwd: string, packageDirectory = defaultPackageDirectory) {
  const packageRoot = await resolveWorkspacePath(cwd, packageDirectory || defaultPackageDirectory, true);
  const manifest = join(packageRoot.path, "review-package.json");
  return { packageRoot: packageRoot.path, manifest };
}

export async function getReviewPackageInfo(cwd: string, packageDirectory = defaultPackageDirectory) {
  const paths = await packagePaths(cwd, packageDirectory);
  const info = await lstat(paths.manifest).catch((error: NodeJS.ErrnoException) => error.code === "ENOENT" ? null : Promise.reject(error));
  if (!info?.isFile()) return { packageDirectory: packageDirectory || defaultPackageDirectory, manifest: null, editable: null };
  const manifest = await readJson(paths.manifest);
  const infoPath = join(paths.packageRoot, "02-权利声明", "权利声明信息.json");
  const infoFile = await lstat(infoPath).catch(() => null);
  const editable = infoFile?.isFile() ? await readJson(infoPath) : null;
  return { packageDirectory: packageDirectory || defaultPackageDirectory, manifest, editable };
}

export async function saveReviewPackageInfo(cwd: string, input: ReviewPackageInfoInput) {
  const paths = await packagePaths(cwd, input.packageDirectory);
  const manifestInfo = await lstat(paths.manifest).catch((error: NodeJS.ErrnoException) => error.code === "ENOENT" ? null : Promise.reject(error));
  if (!manifestInfo?.isFile()) throw Object.assign(new Error("当前目录没有 review-package.json，请先生成短剧提审包"), { status: 409 });
  const manifest = await readJson(paths.manifest);
  const title = input.title.trim();
  if (!title) throw Object.assign(new Error("剧名不能为空"), { status: 400 });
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
  const rightsDocxPath = join(rightsDirectory, "权利声明（未签章）.docx");
  const titleMarkdownPath = join(shellDirectory, "剧名确认书.md");
  const titleDocxPath = join(shellDirectory, "剧名确认书（未签章）.docx");
  const rightsMarkdown = input.rightsMarkdown?.trim() || `# 权利声明\n\n- 项目：${String(manifest.title || title)}\n- 剧名：《${title}》\n- 甲方／发行方：${values.licenseeName || "【甲方／发行方名称】"}\n- 乙方／承制方：${values.licensorName || "【承制方名称】"}\n- 合同名称：${values.contractName || "【短剧承制合同名称】"}\n- 确认日期：${values.statementDate || "【　　　】年【　　】月【　　】日"}\n\n本公司${values.licensorName || "【承制方名称】"}与贵方已签署《${values.contractName || "【短剧承制合同名称】"}》，依约负责短剧的拍摄、制作等服务，并确认短剧成果不存在侵权、违法有害或违背公序良俗的内容；短剧成果的相关著作权及权益按双方协议归甲方永久独占所有。\n\n本声明自签章之日起生效并永久有效。未签章版本不构成已签署或已盖章文件。\n`;
  const titleMarkdown = input.titleMarkdown?.trim() || `# 剧名确认书\n\n- 项目名称：${String(manifest.title || title)}\n- 确认剧名：《${title}》\n- 甲方／发行方：${values.licenseeName || "【甲方／发行方名称】"}\n- 乙方／承制方：${values.licensorName || "【承制方名称】"}\n- 确认日期：${values.statementDate || "【　　　】年【　　】月【　　】日"}\n\n双方确认上述剧名为本项目用于提审及上线申报的剧名，信息真实、准确，并同意以该版本提交平台审核。后续如变更剧名，应重新确认并更新提审资料。\n\n（甲方签章）（乙方签章）\n`;
  await writeWorkspaceFile(rightsInfoPath, `${JSON.stringify(values, null, 2)}\n`);
  await writeWorkspaceFile(rightsMarkdownPath, rightsMarkdown);
  await writeWorkspaceFile(titleMarkdownPath, titleMarkdown);  const rights = manifest.rights && typeof manifest.rights === "object" ? manifest.rights as Record<string, unknown> : {};
  const rightsProvided = rights.status === "provided" && typeof rights.path === "string" && !/未签章/.test(rights.path);
  if (!rightsProvided) {
    await writeWorkspaceFile(rightsDocxPath, markdownDocx(rightsMarkdown));
    rights.path = rightsDocxPath.slice(cwd.length + 1).replaceAll("\\", "/");
    rights.status = "unsigned";
  }
  rights.editablePath = rightsMarkdownPath.slice(cwd.length + 1).replaceAll("\\", "/");
  rights.editableDocxPath = (rightsProvided ? join(rightsDirectory, "权利声明（工作台编辑）.docx") : rightsDocxPath).slice(cwd.length + 1).replaceAll("\\", "/");
  if (rightsProvided) await writeWorkspaceFile(join(rightsDirectory, "权利声明（工作台编辑）.docx"), markdownDocx(rightsMarkdown));
  await writeWorkspaceFile(titleDocxPath, markdownDocx(titleMarkdown));
  manifest.rights = rights;
  manifest.titleConfirmation = {
    path: titleDocxPath.slice(cwd.length + 1).replaceAll("\\", "/"),
    editablePath: titleMarkdownPath.slice(cwd.length + 1).replaceAll("\\", "/"),
  };
  manifest.title = title;
  manifest.updatedAt = values.updatedAt;
  await writeWorkspaceFile(paths.manifest, `${JSON.stringify(manifest, null, 2)}\n`);
  return { packageDirectory: input.packageDirectory, manifest, editable: values };
}

export type ReviewPackagePrepareInput = {
  packageDirectory: string;
  title?: string;
  enabled?: boolean;
};

export async function prepareReviewPackage(cwd: string, input: ReviewPackagePrepareInput) {
  const packageDirectory = input.packageDirectory || defaultPackageDirectory;
  const paths = await packagePaths(cwd, packageDirectory);
  const production = await loadProduction(cwd);
  const title = input.title?.trim() || String(production.name || "未命名短剧");
  await Promise.all([
    "00-剧壳", "01-剧壳", "02-权利声明", "03-AI创作记录", "04-原始资料", "05-平台材料",
  ].map(name => mkdir(join(paths.packageRoot, name), { recursive: true })));
  const info = await lstat(paths.manifest).catch((error: NodeJS.ErrnoException) => error.code === "ENOENT" ? null : Promise.reject(error));
  const manifest = info?.isFile() ? await readJson(paths.manifest) : {};
  const rawFiles = [
    ...production.episodes.filter(episode => episode.script.trim()).map(episode => ({
      id: episode.id, kind: "剧本", name: `第${String(episode.number).padStart(3, "0")}集`, sourceType: "productionEpisode", sourceId: episode.id, episodeNumber: episode.number, path: "",
    })),
    ...production.assets.map(asset => ({
      id: asset.id, kind: asset.type === "image" ? "图片" : asset.type === "video" ? "视频" : "音频", name: asset.name || asset.path, sourceType: "productionAsset", sourceId: asset.id, path: asset.path,
    })),
  ];
  const aiCreation = manifest.aiCreation && typeof manifest.aiCreation === "object" && !Array.isArray(manifest.aiCreation) ? manifest.aiCreation as Record<string, unknown> : {};
  const rights = manifest.rights && typeof manifest.rights === "object" && !Array.isArray(manifest.rights) ? manifest.rights as Record<string, unknown> : {};
  const cover = manifest.cover && typeof manifest.cover === "object" && !Array.isArray(manifest.cover) ? manifest.cover as Record<string, unknown> : {};
  const titleConfirmation = manifest.titleConfirmation && typeof manifest.titleConfirmation === "object" && !Array.isArray(manifest.titleConfirmation) ? manifest.titleConfirmation as Record<string, unknown> : {};
  const missing = [
    !cover.path ? "剧壳封面" : "",
    !rights.path ? "权利声明" : "",
    !titleConfirmation.path ? "剧名确认书" : "",
    Number(aiCreation.count || 0) < 4 ? "至少 4 张 AI 创作记录" : "",
  ].filter(Boolean);
  const updated = {
    ...manifest,
    title,
    preparationStarted: input.enabled !== false,
    cover,
    rights,
    titleConfirmation,
    aiCreation: { ...aiCreation, count: Number(aiCreation.count || (Array.isArray(aiCreation.screenshots) ? aiCreation.screenshots.length : 0)) },
    rawMaterials: { files: rawFiles },
    requirements: { ready: missing.length === 0, missing },
    modules: [
      { id: "cover", label: "剧壳与剧名", status: cover.path ? "ready" : "draft", editable: true },
      { id: "rights", label: "权利声明", status: rights.path ? "ready" : "draft", editable: true },
      { id: "aiCreation", label: "AI 创作记录", status: Number(aiCreation.count || 0) >= 4 ? "ready" : "draft", editable: false },
      { id: "rawMaterials", label: "原始资料", status: rawFiles.length ? "ready" : "draft", editable: false },
      { id: "platform", label: "平台材料", status: missing.length ? "draft" : "ready", editable: true },
    ],
    updatedAt: new Date().toISOString(),
  };
  await writeWorkspaceFile(paths.manifest, `${JSON.stringify(updated, null, 2)}\n`);
  let current: Record<string, unknown> = updated;
  if (input.enabled !== false && (!rights.path || !titleConfirmation.path)) {
    const saved = await saveReviewPackageInfo(cwd, { packageDirectory, title });
    current = saved.manifest;
    const currentRights = current.rights && typeof current.rights === "object" && !Array.isArray(current.rights) ? current.rights as Record<string, unknown> : {};
    const currentTitle = current.titleConfirmation && typeof current.titleConfirmation === "object" && !Array.isArray(current.titleConfirmation) ? current.titleConfirmation as Record<string, unknown> : {};
    const currentCover = current.cover && typeof current.cover === "object" && !Array.isArray(current.cover) ? current.cover as Record<string, unknown> : {};
    const currentAi = current.aiCreation && typeof current.aiCreation === "object" && !Array.isArray(current.aiCreation) ? current.aiCreation as Record<string, unknown> : {};
    const currentMissing = [
      !currentCover.path ? "剧壳封面" : "",
      !currentRights.path ? "权利声明" : "",
      !currentTitle.path ? "剧名确认书" : "",
      Number(currentAi.count || 0) < 4 ? "至少 4 张 AI 创作记录" : "",
    ].filter(Boolean);
    current.requirements = { ready: currentMissing.length === 0, missing: currentMissing };
    current.modules = [
      { id: "cover", label: "剧壳与剧名", status: currentCover.path && currentTitle.path ? "ready" : "draft", editable: true },
      { id: "rights", label: "权利声明", status: currentRights.path ? "ready" : "draft", editable: true },
      { id: "aiCreation", label: "AI 创作记录", status: Number(currentAi.count || 0) >= 4 ? "ready" : "draft", editable: false },
      { id: "rawMaterials", label: "原始资料", status: rawFiles.length ? "ready" : "draft", editable: false },
      { id: "platform", label: "平台材料", status: currentMissing.length ? "draft" : "ready", editable: true },
    ];
    await writeWorkspaceFile(paths.manifest, `${JSON.stringify(current, null, 2)}\n`);
  }
  return { packageDirectory, manifest: current, editable: null };
}