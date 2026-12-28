import test from "node:test";
import assert from "node:assert/strict";
import { renderWechat } from "../lib/wechat.ts";

const render = (md, options = {}) => renderWechat(md, { palette: "siji", ...options });

test("思吉风格生成居中的灰底白字章节号，标题文字与小标题保留", () => {
  const md = "## 工资挺高的\n\n### 当时的日子\n\n## 不上班\n\n### 一个工作日";
  const html = render(md);
  assert.match(html, /margin:32px 0 10px;[^>]*text-align:center;/);
  for (const n of [1, 2]) assert.match(html, new RegExp('background:#444444;color:#FFFFFF;[^>]*font-size:18px;[^>]*>' + n + '</span>'));
  assert.match(html, /font-size:19px;line-height:30px;[^>]*font-weight:700;color:#4A4A4A;text-align:center;">工资挺高的<\/p>/);
  assert.match(html, />不上班<\/p>/);
  assert.match(html, /font-size:16px;[^>]*color:#4A4A4A;[^>]*text-align:left;">当时的日子/);
  assert.doesNotMatch(html, /font-size:60px|1\.1｜|2\.1｜|#5E8034/);
});

test("思吉风格保留手写章节号，后续未编号章节接着计数", () => {
  const html = render("## 01、手动一\n\n## 自动二\n\n## 04、手动四\n\n## 自动五");
  for (const text of ["手动一", "自动二", "手动四", "自动五"]) {
    assert.ok(html.includes(">" + text + "</p>"));
  }
  assert.deepEqual([...html.matchAll(/vertical-align:middle;">(\d+)<\/span>/g)].map(match => match[1]), ["1", "2", "4", "5"]);
  assert.doesNotMatch(html, /01、|04、/);
});

test("思吉风格只在预览显示黑色 22px 文章标题，复制正文完整保留", () => {
  const md = "# 游记\n\n正文 **强调**\n\n## 城市";
  const copied = render(md);
  const preview = render(md, { includeTitle: true });
  assert.doesNotMatch(copied, /游记|font-size:22px/);
  assert.match(preview, /font-size:22px;[^>]*color:#222222;text-align:left;">游记/);
  assert.equal(preview.replace(/<p style="[^"]*font-size:22px[^"]*">游记<\/p>/, ""), copied);
  assert.equal(copied, render(md, { noteTitle: "游记" }));
  assert.equal(render("# 游记"), "");
  assert.equal(render("", { noteTitle: "游记" }), "");
});

test("思吉风格转义笔记名，保留与笔记名不同的正文一级标题", () => {
  const preview = render("# 独立的正文标题\n\n内容", { noteTitle: "<文章> & 标题", includeTitle: true });
  assert.match(preview, /&lt;文章&gt; &amp; 标题/);
  assert.match(preview, /独立的正文标题/);
  assert.doesNotMatch(preview, /<文章>/);
  assert.match(render("# 文章 **重点**\n\n正文", { includeTitle: true }), /color:#222222;font-weight:700;">重点/);
});

test("思吉风格正文默认 16px、2 倍行距与宽松段距，强调使用虚线下划线", () => {
  const html = render("导语\n\n## 章节\n\n正文 **强调**\n\n第二段");
  assert.equal(html.match(/margin:20px 0;padding:0;font-size:16px;line-height:32px;letter-spacing:\.5px;color:#4A4A4A/g)?.length, 3);
  assert.match(html, /^<section style="[^>]*padding:1px 24px;[^>]*background:#FFFFFF;/);
  assert.match(html, /<strong style="color:#4A4A4A;font-weight:400;border-bottom:1px dashed #999999;padding-bottom:2px;">强调<\/strong>/);
  assert.match(render("正文", { size: 18, spacing: 2 }), /font-size:18px;line-height:36px;/);
  assert.doesNotMatch(html, /class=|text-align:justify|#5A92E5|#3A8BE8/);
});

test("思吉风格连续照片顺序平铺，横图通栏、竖图居中，无描边和阴影", () => {
  const html = render("![横图](https://example.com/w.jpg)\n![竖图](https://example.com/p.jpg)", {
    portrait: new Set(["https://example.com/p.jpg"]),
  });
  assert.match(html, /alt="横图" style="[^>]*width:100%;max-width:100%;/);
  assert.match(html, /alt="竖图" style="[^>]*width:75%;max-width:75%;[^>]*margin:18px auto 10px;/);
  assert.equal(html.match(/border:none;border-radius:0;box-shadow:none/g)?.length, 2);
  assert.doesNotMatch(html, /overflow-x:auto|左右滑动|border:1px/);
});

test("切换思吉主题不会污染原主题和原文，代码示例不占用章节号", () => {
  const md = "## 正文\n\n### 小节\n\n```md\n## 04、代码示例\n```\n\n## 下一章";
  const old = renderWechat(md, { palette: "style2" });
  const html = render(md);
  assert.match(html, /vertical-align:middle;">2<\/span><\/p><p [^>]*>下一章<\/p>/);
  assert.equal(renderWechat(md, { palette: "style2" }), old);
  assert.match(old, /font-size:60px/);
  assert.match(old, /1\.1｜小节/);
  assert.equal(md.split("\n")[0], "## 正文");
});

test("纯数字二级标题仅显示方块编号，后续自动编号继续，支持两位数", () => {
  const html = render("## 9\n\n正文\n\n## 下一节");
  assert.match(html, /vertical-align:middle;">9<\/span><\/p><p [^>]*>正文<\/p>/);
  assert.match(html, /vertical-align:middle;">10<\/span><\/p><p [^>]*>下一节<\/p>/);
  assert.doesNotMatch(html, />9<\/p>|09、|010/);
});

test("思吉风格链接使用同色虚线下划线，保留链接安全校验和代码原样显示", () => {
  const html = render("[链接](https://example.com?a=1&b=2) [危险](javascript:alert(1)) `**代码**`");
  assert.match(html, /href="https:\/\/example.com\?a=1&amp;b=2" style="color:#4A4A4A;[^>]*border-bottom:1px dashed #999999/);
  assert.doesNotMatch(html, /javascript:|#5E8034/);
  assert.match(html, /<code [^>]*>\*\*代码\*\*<\/code>/);
});
