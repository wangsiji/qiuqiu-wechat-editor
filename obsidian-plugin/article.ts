import { getFrontMatterInfo, type App, type TFile } from "obsidian";
import { detectPortrait, imageSrcs } from "../lib/client";
import { headingWarnings } from "../lib/diagnostics";

const formats: Record<string, string> = {
  png: "png", jpg: "jpeg", jpeg: "jpeg", gif: "gif", webp: "webp", svg: "svg+xml", avif: "avif",
};

function base64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

export async function prepareArticle(app: App, file: TFile, source: string) {
  const body = source.slice(getFrontMatterInfo(source).contentStart);
  const count = body.replace(/!\[\[.*?\]\]|!\[.*?\]\(.*?\)/g, "").replace(/\]\(.*?\)/g, "]")
    .match(/[\u3400-\u9fff]|[a-zA-Z0-9_]+/g)?.length ?? 0;
  const images = new Map<TFile, string>();
  const parts: string[] = [];
  let last = 0, missing = 0;
  const pattern = /!\[\[([^\]|#\n]+)(?:[|#][^\]\n]*)?\]\]|!\[([^\]\n]*)\]\(([^)\n]+)\)/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(body))) {
    let target = (match[1] || match[3]).trim();
    if (/^(?:https?:\/\/|data:image\/)/i.test(target)) continue;
    try { target = decodeURIComponent(target); } catch { /* literal % in a filename */ }
    const image = app.metadataCache.getFirstLinkpathDest(target, file.path);
    const format = image && formats[image.extension.toLowerCase()];
    if (image && !format) continue;
    parts.push(body.slice(last, match.index));
    last = pattern.lastIndex;
    if (image && format && !images.has(image)) {
      try {
        const data = await app.vault.readBinary(image);
        images.set(image, "data:image/" + format + ";base64," + base64(data));
      } catch { /* Missing images are reported in the preview. */ }
    }
    const uri = image && images.get(image);
    if (uri) parts.push("![" + (match[2] || "") + "](" + uri + ")");
    else missing++;
  }
  parts.push(body.slice(last));
  const md = parts.join("");
  const portrait = await detectPortrait(imageSrcs(md));
  return { md, count, portrait, missing, warnings: headingWarnings(source), images: new Set(images.keys()) };
}
