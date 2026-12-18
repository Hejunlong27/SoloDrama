import { strToU8, zipSync, type ZipOptions } from "fflate";
import type { ComicDocument, ProductionAsset } from "@solodrama/production";

export type ComicArchiveFormat = "zip" | "epub";
export type ComicArchiveFile = Uint8Array | [Uint8Array, ZipOptions];

type BuildComicArchiveOptions = {
  comic: ComicDocument;
  projectName: string;
  styleName?: string;
  assets: ProductionAsset[];
  readAsset: (path: string) => Promise<ArrayBuffer>;
  format: ComicArchiveFormat;
};

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);
}

function uniqueName(baseName: string, used: Set<string>) {
  let name = baseName;
  let suffix = 2;
  while (used.has(name)) {
    const dot = baseName.lastIndexOf(".");
    name = dot > 0 ? `${baseName.slice(0, dot)}_${suffix}${baseName.slice(dot)}` : `${baseName}_${suffix}`;
    suffix += 1;
  }
  used.add(name);
  return name;
}

export function packComicArchive(files: Record<string, ComicArchiveFile>) {
  return zipSync(files, { level: 6, mtime: new Date(2026, 0, 1) });
}

export async function buildComicArchive(options: BuildComicArchiveOptions) {
  const files: Record<string, ComicArchiveFile> = {};
  const imagePaths: Record<string, string> = {};
  const audioPaths: Record<string, string> = {};
  const usedNames = new Set<string>();
  for (const panel of options.comic.chapters.flatMap(chapter => chapter.pages.flatMap(page => page.panels))) {
    if (!panel.imageAssetId || imagePaths[panel.imageAssetId]) continue;
    const asset = options.assets.find(item => item.id === panel.imageAssetId && item.type === "image");
    if (!asset) continue;
    const name = uniqueName(asset.path.split(/[\\/]/).at(-1) || `${asset.id}.png`, usedNames);
    files[`assets/${name}`] = new Uint8Array(await options.readAsset(asset.path));
    imagePaths[asset.id] = `assets/${name}`;
  }
  for (const clip of options.comic.audioClips) {
    if (!clip.assetId || audioPaths[clip.assetId]) continue;
    const asset = options.assets.find(item => item.id === clip.assetId && item.type === "audio");
    if (!asset) continue;
    const name = uniqueName(asset.path.split(/[\\/]/).at(-1) || `${asset.id}.mp3`, usedNames);
    files[`assets/${name}`] = new Uint8Array(await options.readAsset(asset.path));
    audioPaths[asset.id] = `assets/${name}`;
  }
  const data = {
    version: 1,
    title: options.projectName,
    styleName: options.styleName || "",
    readingMode: options.comic.readingMode,
    exportedAt: Date.now(),
    chapters: options.comic.chapters.map(chapter => ({ ...chapter, pages: chapter.pages.map(page => ({ ...page, panels: page.panels.map(panel => ({ ...panel, imagePath: panel.imageAssetId ? imagePaths[panel.imageAssetId] || "" : "" })) })) })),
    motionItems: options.comic.motionItems,
    audioClips: options.comic.audioClips.map(clip => ({ ...clip, audioPath: clip.assetId ? audioPaths[clip.assetId] || "" : "" })),
    subtitleClips: options.comic.subtitleClips,
  };
  files["comic.json"] = strToU8(JSON.stringify(data, null, 2));
  if (options.format === "epub") {
    files["mimetype"] = [strToU8("application/epub+zip"), { level: 0 }];
    files["META-INF/container.xml"] = strToU8(`<?xml version="1.0" encoding="UTF-8"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`);
    const manifest = options.comic.chapters.flatMap((chapter, chapterIndex) => [
      `<item id="chapter-${chapterIndex + 1}" href="chapter-${chapterIndex + 1}.xhtml" media-type="application/xhtml+xml"/>`,
      ...chapter.pages.flatMap(page => page.panels.flatMap(panel => panel.imageAssetId && imagePaths[panel.imageAssetId] ? [`<item id="image-${panel.id}" href="${imagePaths[panel.imageAssetId].replace("assets/", "")}" media-type="image/png"/>`] : [])),
    ]).join("");
    files["OEBPS/content.opf"] = strToU8(`<?xml version="1.0" encoding="UTF-8"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="book-id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="book-id">${escapeHtml(options.projectName)}</dc:identifier><dc:title>${escapeHtml(options.projectName)}</dc:title><dc:language>zh-CN</dc:language></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml"/>${manifest}</manifest><spine>${options.comic.chapters.map((_, index) => `<itemref idref="chapter-${index + 1}"/>`).join("")}</spine></package>`);
    files["OEBPS/nav.xhtml"] = strToU8(`<?xml version="1.0" encoding="UTF-8"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>目录</title></head><body><nav epub:type="toc" xmlns:epub="http://www.idpf.org/2007/ops"><h1>${escapeHtml(options.projectName)}</h1><ol>${options.comic.chapters.map((chapter, index) => `<li><a href="chapter-${index + 1}.xhtml">第${chapter.number}章 ${escapeHtml(chapter.title || "未命名")}</a></li>`).join("")}</ol></nav></body></html>`);
    for (const [chapterIndex, chapter] of options.comic.chapters.entries()) {
      const pages = chapter.pages.map(page => `<section class="page"><h2>第${page.number}页</h2>${page.panels.map(panel => {
        const source = panel.imageAssetId && imagePaths[panel.imageAssetId] ? `<img src="${imagePaths[panel.imageAssetId].replace("assets/", "")}" alt="${escapeHtml(panel.description)}"/>` : `<div class="empty">画格待生成</div>`;
        const bubbles = panel.bubbles.map(bubble => `<p class="${bubble.kind}">${escapeHtml(bubble.text)}</p>`).join("");
        return `<figure>${source}<figcaption>${escapeHtml(panel.description || `画格 ${panel.number}`)}</figcaption>${bubbles}</figure>`;
      }).join("")}</section>`).join("");
      files[`OEBPS/chapter-${chapterIndex + 1}.xhtml`] = strToU8(`<?xml version="1.0" encoding="UTF-8"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>${escapeHtml(chapter.title || "未命名")}</title><style>body{font-family:sans-serif;background:#f5f2e9;color:#111;margin:0;padding:18px}.page{margin:0 auto 28px;max-width:720px}figure{margin:0 0 18px}img{display:block;width:100%;height:auto;border:2px solid #111}figcaption{margin-top:6px;color:#555}.dialogue,.narration{border:1px solid #111;border-radius:10px;padding:8px}.sfx{color:#a52a2a;font-weight:800;font-size:24px}</style></head><body><h1>第${chapter.number}章 ${escapeHtml(chapter.title || "未命名")}</h1>${pages}</body></html>`);
    }
  }
  return { files, data };
}