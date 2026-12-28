// 微信专用导出渲染器（响应网页版 GPT 评审）：
// 复制到公众号时不再“抄预览 DOM 的 getComputedStyle”，而是直接从 Markdown
// 重新生成一套全内联样式、微信后台兼容度最高的 HTML。
// 关键设计：
// - 只用微信稳定支持的标签：p / span / strong / em / ul / li / img / table / pre
// - 二级标题使用独立大数字章节，三级标题使用左对齐的层级小节号。
// - 小节序号在导出时直接生成文本，不依赖 CSS ::before/::after
// - 不依赖任何 class（微信后台会清 class），也不依赖 getComputedStyle（预览与导出解耦）

import { escapeHtml, safeUrl } from "./html.ts";
import { renderInline } from "./inline.ts";

// 风格调色板：所有主题配色集中定义，渲染时按当前风格取色。
// qiuqiu = 秋秋风格（粉 → 蓝 递进）· style2 = 翠微/矢车菊蓝（生气/理智）。
export type Palette = {
  label: string;
  accent: string;   // 大章节数字/标题（秋秋粉）
  accentSoft: string; // 引用/提示条强调线 & 强调字（秋秋蓝 → 全篇强调主色）
  link: string;      // 链接
  code: string;      // 行内代码字
  codeBg: string;    // 行内代码底
  calloutBg: string; // 提示条底
  quote: string;     // 引用左线
  quoteBg: string;   // 引用底
  tableHead: string; // 表头字
  tableHeadBg: string; // 表头底
  tableBg: string;   // 表格底
  divide: string;    // 分隔线
};

export const PALETTES: Record<string, Palette> = {
  sky: {
    accent: "#202B42", accentSoft: "#3266CF", link: "#3266CF", code: "#345EB5", codeBg: "#EFF5FF",
    calloutBg: "#F2F6FF", quote: "#6694F7", quoteBg: "#F2F6FF",
    tableHead: "#345EB5", tableHeadBg: "#EAF2FF", tableBg: "#FAFCFF", divide: "#91B5FA", label: "晴空蓝",
  },
  qiuqiu: {
    accent: "#D9898E", accentSoft: "#3A8BE8", link: "#16B99A", code: "#12A98D", codeBg: "#F1FAF8",
    calloutBg: "#F6FAFE",
    quote: "#DB7A0E", quoteBg: "#FEF9EA", tableHead: "#5C7D9B", tableHeadBg: "#F5F0E8", tableBg: "#FFFCF7",
    divide: "#74AEEF", label: "秋秋风格",
  },
  style2: {
    accent: "#5E8034", accentSoft: "#5A92E5", link: "#41B5C2", code: "#41B5C2", codeBg: "#EFF8F2",
    calloutBg: "#EAF4FB",
    quote: "#DB7A0E", quoteBg: "#FEF6EA", tableHead: "#5A92E5", tableHeadBg: "#F0F4FB", tableBg: "#FBFCFF",
    divide: "#5E8034", label: "风格2",
  },
  siji: {
    accent: "#444444", accentSoft: "#4A4A4A", link: "#4A4A4A", code: "#4A4A4A", codeBg: "#F5F5F5",
    calloutBg: "#F7F7F7", quote: "#999999", quoteBg: "#F7F7F7",
    tableHead: "#4A4A4A", tableHeadBg: "#F3F3F3", tableBg: "#FFFFFF", divide: "#999999", label: "思吉风格",
  },
};

// ponytail: 模块级当前风格。同步渲染单用户复制，多调并发可再扩展为显式传参。
let CUR: Palette = PALETTES.qiuqiu;

// 图片 src 额外放行 data:image URI（公众号 Markdown 里以 base64 内联本地图时用）。
// 链接 <a href> 仍锁死 safeUrl，不允许 data:，防 XSS。
const imgSrc = (url: string) =>
  /^data:image/i.test(url.trim()) ? url.trim() : safeUrl(url);

const INLINE_CODE = () =>
  "color:" + CUR.code + ";background:" + CUR.codeBg +
  ";font-family:'SFMono-Regular',Consolas,Menlo,monospace;" +
  "font-size:.88em;line-height:1.5;padding:1px 3px;border-radius:2px;overflow-wrap:anywhere;";
const LINK_STYLE = () => CUR === PALETTES.siji
  ? "color:#4A4A4A;font-weight:400;text-decoration:none;border-bottom:1px dashed #999999;padding-bottom:2px;"
  : "color:" + CUR.link + ";font-weight:500;text-decoration:none;";
const STRIKE_STYLE = () => "color:" + CUR.accentSoft + ";text-decoration:line-through;";

// 微信行内渲染：不依赖预览 CSS class，直接产出可粘贴的标签与样式。
// accent 用于给标题内的强调继承标题色（章节粉、小节蓝），普通正文强调统一主色。
function wechatInline(s: string, accent?: string): string {
  const strong = CUR === PALETTES.siji && !accent
    ? "color:#4A4A4A;font-weight:400;border-bottom:1px dashed #999999;padding-bottom:2px;"
    : "color:" + (accent || CUR.accentSoft) + ";font-weight:700;";
  const em = "color:" + (accent || CUR.accentSoft) + ";font-style:italic;";
  return renderInline(s, {
    code: html => '<code style="' + INLINE_CODE() + '">' + html + '</code>',
    image: (url, alt) => '<img src="' + escapeHtml(imgSrc(url)) + '" alt="' + escapeHtml(alt) + '"/>',
    link: (url, html) => '<a href="' + escapeHtml(safeUrl(url)) + '" style="' + LINK_STYLE() + '">' + html + '</a>',
    strong: html => '<strong style="' + strong + '">' + html + '</strong>',
    emphasis: html => '<em style="' + em + '">' + html + '</em>',
    strike: html => '<span style="' + STRIKE_STYLE() + '">' + html + '</span>',
  });
}

const paragraphStyle = (size: number, spacing: number, lead: boolean) =>
  `margin:${CUR === PALETTES.siji ? "20px 0" : lead ? "8px 0 20px" : "16px 0"};padding:0;font-size:${size}px;line-height:${CUR === PALETTES.siji ? Math.round(size * spacing * 10) / 10 : Math.round(size * spacing)}px;` +
  `letter-spacing:${CUR === PALETTES.siji ? ".5" : lead ? ".2" : ".25"}px;color:${CUR === PALETTES.siji ? "#4A4A4A" : "#333333"};text-align:left;overflow-wrap:break-word;` +
  "font-family:-apple-system,BlinkMacSystemFont,'SF Pro Text','PingFang SC','Helvetica Neue',Arial,sans-serif;";

// Callout 信息条：浅底 + 强调色左线。微信不支持自由容器，按规格用每条
// <p> 承载整条背景/左边线（与引用同思路），标题行用强调色加粗。
const CALLOUT_TITLE = () =>
  "margin:0;padding:4px 14px 2px;font-size:15px;line-height:1.6;font-weight:700;color:" + CUR.accentSoft + ";text-align:left;background:" + CUR.calloutBg + ";border-left:3px solid " + CUR.accentSoft + ";";
const CALLOUT_LINE = () =>
  "margin:0;padding:2px 14px 4px;font-size:15px;line-height:1.6;color:#333333;text-align:left;background:" + CUR.calloutBg + ";border-left:3px solid " + CUR.accentSoft + ";";

const chapter = (num: number, titleHtml: string) =>
  '<p style="margin:15px auto 8px;padding:0;text-align:center;font-size:60px;line-height:66px;' +
  "font-weight:700;font-family:'Times New Roman',Times,'Songti SC',serif;color:" + CUR.accent + ";" +
  'font-variant-numeric:lining-nums tabular-nums;letter-spacing:-1px;white-space:nowrap;">' +
  num +
  '</p><p style="margin:6px auto 18px;padding:0;text-align:center;font-size:19px;line-height:28px;' +
  'font-weight:800;color:' + CUR.accent + ';">' +
  titleHtml +
  "</p>";

// 小节：blue 加粗，带「1.1｜」或「01｜」前缀。
// 前缀不单独包 <span>：微信后台常把 span 单独转成一个块导致“编号与标题断行”。
// 整个 <p> 已是强调色，前缀直接作为普通文本拼在标题前。
const section = (prefix: string, titleHtml: string) =>
  '<p style="margin:21px 0 12px;padding:0;font-size:17px;line-height:27px;font-weight:800;color:' + CUR.accentSoft + ';' +
  'text-align:left;">' +
  prefix +
  titleHtml +
  "</p>";

// A compact centered marker; keep descriptive headings as text below it.
const sijiChapter = (num: string, titleHtml: string) =>
  '<p style="margin:32px 0 ' + (titleHtml ? "10px" : "24px") + ';padding:0;text-align:center;line-height:28px;">' +
  '<span style="display:inline-block;box-sizing:border-box;min-width:20px;padding:0 5px;background:#444444;color:#FFFFFF;' +
  "font-family:-apple-system,BlinkMacSystemFont,'Helvetica Neue',Arial,sans-serif;font-size:18px;line-height:28px;" +
  'font-weight:600;letter-spacing:0;text-align:center;vertical-align:middle;">' + num + '</span></p>' +
  (titleHtml ? '<p style="margin:0 0 20px;padding:0;font-size:19px;line-height:30px;letter-spacing:.5px;' +
    'font-weight:700;color:#4A4A4A;text-align:center;">' + titleHtml + '</p>' : "");

// 图片：默认通栏。首图（文章第一张）按主题无描边，正文图带蓝色细描边。
// 竖图（高 > 宽）默认 75% 宽居中，避免长图在手机里过高。
// 图片实际比例只有浏览器知道，故由调用方量好后通过 portrait 传入。
const imageHtml = (src: string, alt: string, isCover = false, isPortrait = false) => {
  const width = isPortrait ? "75%" : "100%";
  const border = CUR === PALETTES.siji ? "border:none;border-radius:0;box-shadow:none;"
    : CUR === PALETTES.sky ? "border:none;border-radius:8px;"
    : isCover ? "border:none;border-radius:0;" : "border:1px solid " + CUR.accentSoft + ";border-radius:0;";
  return (
    '<img src="' +
    escapeHtml(imgSrc(src)) +
    '" alt="' +
    escapeHtml(alt) +
    '" style="display:block;box-sizing:border-box;width:' +
    width +
    ";max-width:" +
    width +
    ";height:auto;margin:18px auto 10px;" +
    border +
    '"/>'
  );
};

// 连续多张一行一图的图片自动并排为整屏一张的横向滑动（微信可用的多图方案）。
// 每张 item 占满容器宽度(竖图例外仍75%居中避免过长)，一次只显示一张，
// 左右滑动逐张切换。容器用 section 且不写自闭合，避免微信把自闭合 section
// 当未关闭容器（同分隔线注释里的坑）。微信不认 scroll-snap 时退回连续滚动，仍可逐张看。
const carouselHtml = (imgs: Array<[string, string]>, portraitSrcs?: ReadonlySet<string>) => {
  const items = imgs
    .map(([src, alt]) => {
      const p = portraitSrcs && portraitSrcs.has(src);
      const width = p ? "75%" : "100%";
      return (
        // 每张外包一个撑满容器宽的 span（占一屏，滚动才露出下一张），图在 span 内按横/竖定宽居中。
        '<span style="display:inline-block;vertical-align:top;width:100%;box-sizing:border-box;text-align:center;padding:0 4px;scroll-snap-align:start;">' +
        '<img src="' +
        escapeHtml(imgSrc(src)) +
        '" alt="' +
        escapeHtml(alt) +
        '" style="display:block;box-sizing:border-box;width:' +
        width +
        ";max-width:" +
        width +
        ";height:auto;margin:0 auto 12px;border-radius:10px;box-shadow:0 1px 6px rgba(0,0,0,.10);\"/>" +
        "</span>"
      );
    })
    .join("");
  return (
    // 加 scroll-snap 让单张平滑吸附，默认只显示第一张
    '<section style="white-space:nowrap;overflow-x:auto;-webkit-overflow-scrolling:touch;scroll-snap-type:x mandatory;width:100%;box-sizing:border-box;margin:6px auto 0;">' +
    items +
    "</section>" +
    // 图片下方一行小字提示（括号用蓝色），微信内联样式。
    '<p style="display:block;margin:0 0 20px;padding:0;text-align:center;font-size:12px;line-height:18px;color:#8C8C8C;"><span style="color:' + CUR.accentSoft + ';">（</span>左右滑动图片<span style="color:' + CUR.accentSoft + ';">）</span></p>'
  );
};

// 列表：微信对 list-style 支持不稳定，且 <ul>/<li> 粘贴后微信会把首段格式化
// 元素当成项目符号单独成行。这里全部用 <p> 平铺：每个列表项一个段落，
// marker 作为行内蓝色加粗文本（<strong>），与正文段落完全同构，粘贴最稳。
type ListRow = { ordered: boolean; depth: number; text: string };
const LIST_LI =
  "margin:6px 0;padding:0;font-size:16px;line-height:30px;letter-spacing:.2px;" +
  "color:#333333;text-align:left;";

// 平铺渲染：按行输出 <p>，缩进层级用 padding-left 表示。
const listHtml = (rows: ListRow[]) =>
  rows
    .map((row, index) => {
      const depth = row.depth;
      const marker = row.ordered ? index + 1 + ". " : depth > 0 ? "◦ " : "• ";
      const markerStyle =
        "color:" + CUR.accentSoft + ";font-weight:700;margin-right:.4em;";
      // 所有层级统一缩进：首层也给留白，嵌套逐层加深 1.1em。
      const pad = "padding-left:" + (depth + 1) * 1.1 + "em;";
      return (
        '<p style="' +
        LIST_LI +
        pad +
        '">' +
        '<strong style="' +
        markerStyle +
        '">' +
        marker +
        "</strong>" +
        wechatInline(row.text) +
        "</p>"
      );
    })
    .join("");

// 表格：画廊风格，全内联
const tableHtml = (raw: string[][]) => {
  const head = raw[0]
    .map(
      (c) =>
        '<th style="color:' + CUR.tableHead + ';background:' + CUR.tableHeadBg + ';font-size:14px;line-height:23px;font-weight:800;' +
        "letter-spacing:.4px;padding:10px 8px 9px;border-bottom:1px solid #EAE2D7;text-align:center;\">" +
        wechatInline(c.trim()) +
        "</th>"
    )
    .join("");
  const body = raw
    .slice(1)
    .map(
      (row) =>
        "<tr>" +
        row
          .map(
            (c) =>
              '<td style="background:' + CUR.tableBg + ';padding:10px 9px 11px;color:#333333;text-align:center;' +
              'vertical-align:middle;">' +
              wechatInline(c.trim()) +
              "</td>"
          )
          .join("") +
        "</tr>"
    )
    .join("");
  return (
    '<table style="width:100%;max-width:100%;border-collapse:separate;border-spacing:0;margin:8px 0 10px;' +
    'font-size:13px;line-height:21px;table-layout:fixed;word-break:break-word;background:' + CUR.tableBg + ';' +
    'border:1px solid #EEE7DD;border-radius:10px;overflow:hidden;">' +
    "<thead><tr>" +
    head +
    "</tr></thead><tbody>" +
    body +
    "</tbody></table>"
  );
};

const codeHtml = (text: string) =>
  '<pre style="color:#E8EEF5;background:#171A1F;border-radius:0;padding:13px 14px;margin:16px 0 20px;' +
  "overflow-x:auto;white-space:pre-wrap;word-break:break-word;font-size:13px;line-height:21px;" +
  "font-family:'SFMono-Regular',Consolas,Menlo,monospace;\">" +
  escapeHtml(text) +
  "</pre>";

// 引用：不用 <section> 容器（微信后台会把 section 当作独立容器引发窄排/拆行），
// 改为连续多行 <p> + 左侧金黄竖线、浅黄底。
const QUOTE_LINE = () =>
  "margin:0;padding:3px 12px;font-size:15px;line-height:28px;color:#333333;" +
  "text-align:left;border-left:3px solid " + CUR.quote + ";";
const quoteHtml = (rows: string[]) =>
  CUR === PALETTES.sky
    ? '<p style="margin:20px 0;padding:13px 16px;border-left:3px solid ' + CUR.quote +
      ';background:' + CUR.quoteBg + ';color:#495D7E;font-size:15px;line-height:1.9;border-radius:0 6px 6px 0;">' +
      rows.map(row => wechatInline(row)).join("<br>") + "</p>"
    : rows
    .map((q) => '<p style="' + QUOTE_LINE() + ';background:' + CUR.quoteBg + '">' + wechatInline(q) + "</p>")
    .join("");

// 逐行块级解析（预览渲染器同一套逻辑，但输出微信专用 HTML）
export function renderWechat(
  md: string,
  options: { portrait?: ReadonlySet<string>; palette?: string; size?: number; spacing?: number; noteTitle?: string; includeTitle?: boolean } = {}
): string {
  CUR = options.palette && Object.prototype.hasOwnProperty.call(PALETTES, options.palette)
    ? PALETTES[options.palette] : PALETTES.qiuqiu;
  const siji = CUR === PALETTES.siji;
  const size = options.size && [15, 16, 17, 18].includes(options.size) ? options.size : siji ? 16 : 17;
  const spacing = options.spacing && [1.6, 1.8, 2].includes(options.spacing) ? options.spacing : siji ? 2 : 1.8;
  const body = paragraphStyle(size, spacing, false);
  const lead = paragraphStyle(size, spacing, true);
  const portraitSrcs = options.portrait;
  const lines = md.split(/\r?\n/);
  // Obsidian 的文件名是纯文本。独立 Markdown 稿件用开头的 # 作为文章标题。
  const first = lines.findIndex(line => line.trim());
  const explicit = lines[first]?.match(/^#\s+(.+)$/)?.[1].trim();
  const noteTitle = options.noteTitle?.trim();
  const title = noteTitle ? escapeHtml(noteTitle) : explicit ? wechatInline(explicit, siji ? "#222222" : CUR.accent) : "";
  if (explicit && (!noteTitle || explicit === noteTitle)) lines[first] = "";

  // 标题和代码示例中的数字不参与正文的旧模板判断。
  let inCode = false;
  const legacy = lines.some(line => {
    if (/^\s*```/.test(line)) inCode = !inCode;
    return !inCode && /^#{2,3}\s+\d+[、.．)）（：]/.test(line);
  });

  let out = title && (options.includeTitle ?? !siji)
    ? '<p style="' + (siji
      ? "margin:0 0 18px;font-size:22px;line-height:1.5;letter-spacing:.25px;font-weight:700;color:#222222;text-align:left;"
      : "margin:0 0 18px;font-size:25px;line-height:1.5;letter-spacing:.2px;text-wrap:balance;font-weight:800;color:" + CUR.accent + ";") + '">' + title + '</p>'
    : "";
  let imageCount = 0;
  let paragraph: string[] = [];
  let codeBlock: string[] | null = null;
  let quoteSection: string[] = [];
  let listRows: Array<{ ordered: boolean; depth: number; text: string }> = [];
  let chapterNo = 0;
  let sectionNo = 0;
  let pendingLead = false;
  // 正在收集的 callout（> [!类型] 标题）。null = 不在 callout 内。
  let callout: { title: string; rows: string[] } | null = null;

  const flushParagraph = () => {
    if (paragraph.length) {
      out += '<p style="' + (pendingLead ? lead : body) + '">' + wechatInline(paragraph.join(" ")) + "</p>";
      paragraph = [];
      pendingLead = false;
    }
  };
  const flushQuote = () => {
    if (quoteSection.length) {
      out += quoteHtml(quoteSection);
      quoteSection = [];
    }
  };
  const flushCallout = () => {
    if (callout) {
      out +=
        '<p style="' + CALLOUT_TITLE() + '">' + wechatInline(callout.title) + "</p>" +
        callout.rows.map((r) => '<p style="' + CALLOUT_LINE() + '">' + wechatInline(r) + "</p>").join("");
      callout = null;
    }
  };
  const flushList = () => {
    if (listRows.length) {
      out += listHtml(listRows);
      listRows = [];
    }
  };
  const flush = () => {
    flushParagraph();
    flushQuote();
    flushCallout();
    flushList();
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const fence = line.match(/^\s*```(.*)$/);
    if (codeBlock) {
      if (fence) {
        out += codeHtml(codeBlock.join("\n"));
        codeBlock = null;
      } else codeBlock.push(line);
      continue;
    }
    if (fence) {
      flush();
      codeBlock = [];
      continue;
    }

    const legacyNum = siji ? null : line.match(/^#{6}\s+(\d+)$/);
    const heading = line.match(/^(#{1,6})\s+(.*)$/);
    const image = line.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
    const item = line.match(/^(\s*)([-*+]|\d+[.)、])\s+(.*)$/);
    const isTable =
      line.includes("|") &&
      i + 1 < lines.length &&
      /^\s*\|?\s*:?-{3,}/.test(lines[i + 1]);

    if (legacyNum) {
      flush();
      out += '<p style="margin:20px auto 10px;text-align:center;font-size:60px;line-height:66px;' +
        "font-weight:700;font-family:'Times New Roman',Times,'Songti SC',serif;color:" + CUR.accent + ";\">" +
        legacyNum[1] +
        "</p>";
    } else if (/^\s*(---+|___+|\*\s*\*\s*\*+)\s*$/.test(line)) {
      flush();
      // 分隔线：不用 <section>（微信会把自闭合 section 当成未关闭容器，把后续
      // 内容包进窄容器导致每两字一行的竖排），改为 p + 内层 span 装饰线。
      out +=
        '<p style="margin:28px auto;padding:0;line-height:0;text-align:center;">' +
        '<span style="display:inline-block;width:46px;border-top:1px solid ' + CUR.divide + ';">' +
        "&nbsp;</span></p>";
    } else if (isTable) {
      flush();
      const rows: string[] = [line];
      i += 1;
      while (i < lines.length && lines[i].includes("|")) {
        rows.push(lines[i]);
        i += 1;
      }
      i -= 1;
      const cleaned = rows.map((r) =>
        r
          .replace(/^\s*\|?/, "")
          .replace(/\|?\s*$/, "")
          .split(/(?<!\\)\|/) // ponytail: 仅按未转义 | 分列; `\|` 保留字面竖线
          .map((c) => c.replace(/\\\|/g, "|"))
      );
      out += tableHtml([cleaned[0], ...cleaned.slice(2)]);
    } else if (image) {
      flush();
      // 连续多行一行一图（中间无空行）→ 并排滑动条；单独/空行分隔 → 原单图。
      const firstCount = imageCount + 1;
      const group: Array<[string, string]> = [[image[2], image[1]]];
      let j = i + 1;
      while (j < lines.length) {
        const im = lines[j].match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
        if (!im) break;
        group.push([im[2], im[1]]);
        j += 1;
      }
      imageCount += group.length;
      if (siji) {
        out += group.map(([src, alt], index) => imageHtml(src, alt, firstCount + index === 1, portraitSrcs?.has(src))).join("");
      } else if (group.length >= 2) {
        out += carouselHtml(group, portraitSrcs);
      } else {
        // 首图（文章第一张）不带 cover 边框逻辑；这里若首图被并排则无 cover 语义。
        out += imageHtml(group[0][0], group[0][1], firstCount === 1, portraitSrcs ? portraitSrcs.has(group[0][0]) : false);
      }
      i = j - 1;
    } else if (heading) {
      flush();
      const level = heading[1].length;
      const text = wechatInline(heading[2], siji && level === 1 ? "#222222" : level <= 2 ? CUR.accent : level === 3 ? CUR.accentSoft : undefined);
      const numbered = /^\s*\d+(?:\.\d+)?\s*[、.．)）（：]\s*.+$/.test(heading[2]);
      if (siji) {
        if (level === 2) {
          const raw = heading[2].trim();
          const manual = raw.match(/^(\d+)(?:\s*[、.．)）（：]\s*(.*))?$/);
          const explicitNo = manual ? Number(manual[1]) : NaN;
          chapterNo = Number.isSafeInteger(explicitNo) && explicitNo > 0 ? explicitNo : chapterNo + 1;
          const label = manual ? manual[2] ?? "" : raw;
          out += sijiChapter(String(chapterNo), wechatInline(label, CUR.accentSoft));
        } else {
          out += '<p style="' + (level === 1
            ? "margin:24px 0 16px;font-size:22px;line-height:33px;color:#222222;"
            : "margin:24px 0 12px;font-size:16px;line-height:32px;color:#4A4A4A;") +
            'padding:0;font-weight:700;text-align:left;">' + text + "</p>";
        }
      } else if (level === 2 && !legacy && !numbered) {
        chapterNo += 1;
        sectionNo = 0;
        out += chapter(chapterNo, text);
        pendingLead = true;
      } else if (level === 3 && !legacy && !numbered) {
        sectionNo += 1;
        out += section(chapterNo > 0 ? chapterNo + "." + sectionNo + "｜" : String(sectionNo).padStart(2, "0") + "｜", text);
      } else {
        // 旧稿里其他 # 保留文字，不占用 ## 的章节号。
        out += '<p style="' + (level <= 2
          ? "margin:8px auto 24px;text-align:center;font-size:19px;line-height:28px;font-weight:800;color:" + CUR.accent + ";"
          : level === 3
            ? "margin:28px 0 12px;font-size:17px;line-height:27px;font-weight:800;color:" + CUR.accentSoft + ";text-align:left;"
            : "margin:24px 0 10px;font-size:16px;line-height:23px;font-weight:700;color:" + CUR.accentSoft + ";text-align:left;") + '">' + text + "</p>";
      }
    } else if (item) {
      if (paragraph.length) flushParagraph();
      const ordered = /^\d/.test(item[2]);
      const depth = Math.floor(item[1].replace(/\t/g, "  ").length / 2);
      if (listRows.length && listRows[0].ordered !== ordered) flushList();
      listRows.push({ ordered, depth, text: item[3] });
    } else if (line.startsWith(">")) {
      if (paragraph.length) flushParagraph();
      const content = line.replace(/^>\s?/, "");
      const calloutStart = content.match(/^\[!(note|tip|warning|warn|info|important|success|question|example|danger|caution|quote)\][\s:]?(.*)$/i);
      if (calloutStart) {
        if (quoteSection.length) flushQuote();
        // 开始/替换一条 callout。多行 callout 标题以最后一行为准。
        if (!callout) callout = { title: "", rows: [] };
        callout.title = calloutStart[2];
      } else if (callout) {
        callout.rows.push(content);
      } else {
        quoteSection.push(content);
      }
    } else if (!line.trim()) {
      flush();
    } else {
      if (callout) flushCallout();
      paragraph.push(line.trim());
    }
  }
  if (codeBlock) out += codeHtml(codeBlock.join("\n"));
  flush();
  // Keep the complete wrapper in clipboard HTML so the reading inset survives pasting.
  return siji && out ? '<section style="margin:0;padding:1px 24px;box-sizing:border-box;background:#FFFFFF;color:#4A4A4A;text-align:left;">' + out + "</section>" : out;
}
