import { escapeHtml, safeUrl } from "./html.ts";

type InlineOptions = {
  code?: (html: string) => string;
  image?: (url: string, alt: string) => string;
  link?: (url: string, labelHtml: string) => string;
  strong?: (html: string) => string;
  emphasis?: (html: string) => string;
  strike?: (html: string) => string;
  decorate?: (escapedText: string) => string;
};

// Find the matching bracket without treating escaped brackets as delimiters.
function closing(text: string, start: number, open: string, close: string) {
  let depth = 1;
  for (let i = start; i < text.length; i++) {
    if (text[i] === "\\") { i++; continue; }
    if (text[i] === open) depth++;
    if (text[i] === close && --depth === 0) return i;
  }
  return -1;
}

export function renderInline(source: string, options: InlineOptions = {}, depth = 0): string {
  if (depth > 16) return escapeHtml(source);
  const protectedHtml: string[] = [];
  let prefix = "\u0000inline";
  while (source.includes(prefix)) prefix += "\u0000";
  const protect = (html: string) => prefix + (protectedHtml.push(html) - 1) + "\u0000";
  const code = options.code ?? (s => "<code>" + s + "</code>");
  const image = options.image ?? ((url, alt) => '<img src="' + escapeHtml(safeUrl(url)) + '" alt="' + escapeHtml(alt) + '"/>');
  const link = options.link ?? ((url, label) => '<a href="' + escapeHtml(safeUrl(url)) + '">' + label + "</a>");
  let text = "";
  for (let i = 0; i < source.length;) {
    if (source[i] === "\\" && source[i + 1] && "\\`*{}[]()#+.!_>~-".includes(source[i + 1])) {
      text += protect(escapeHtml(source[i + 1])); i += 2; continue;
    }
    if (source[i] === "`") {
      let size = 1;
      while (source[i + size] === "`") size++;
      const marker = "`".repeat(size);
      let end = source.indexOf(marker, i + size);
      while (end >= 0 && (source[end - 1] === "`" || source[end + size] === "`")) end = source.indexOf(marker, end + size);
      if (end >= 0) {
        let literal = source.slice(i + size, end).replace(/\r?\n/g, " ");
        if (/^ .+ $/.test(literal) && /[^ ]/.test(literal)) literal = literal.slice(1, -1);
        text += protect(code(escapeHtml(literal))); i = end + size; continue;
      }
      text += marker; i += size; continue;
    }
    const isImage = source.startsWith("![", i);
    if (isImage || source[i] === "[") {
      const labelStart = i + (isImage ? 2 : 1);
      const labelEnd = closing(source, labelStart, "[", "]");
      if (labelEnd >= 0 && source[labelEnd + 1] === "(") {
        const end = closing(source, labelEnd + 2, "(", ")");
        if (end >= 0) {
          let url = source.slice(labelEnd + 2, end).trim().replace(/\s+(?:"[^"]*"|'[^']*')$/, "");
          if (url.startsWith("<") && url.endsWith(">")) url = url.slice(1, -1);
          url = url.replace(/\\([\\()[\]])/g, "$1");
          const label = source.slice(labelStart, labelEnd);
          text += protect(isImage ? image(url, label) : link(url, renderInline(label, options, depth + 1)));
          i = end + 1; continue;
        }
      }
    }
    text += source[i++];
  }
  text = escapeHtml(text);
  if (options.decorate) text = options.decorate(text);
  const strong = options.strong ?? (s => "<strong>" + s + "</strong>");
  const em = options.emphasis ?? (s => "<em>" + s + "</em>");
  const strike = options.strike ?? (s => "<del>" + s + "</del>");
  text = text.replace(/\*\*([^*]+)\*\*/g, (_, s: string) => strong(s))
    .replace(/~~([^~]+)~~/g, (_, s: string) => strike(s))
    .replace(/\*([^*]+)\*/g, (_, s: string) => em(s));
  return text.replace(new RegExp(prefix + "(\\d+)\\u0000", "g"), (_, index: string) => protectedHtml[Number(index)]);
}
