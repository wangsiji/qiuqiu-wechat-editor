import test from "node:test";
import assert from "node:assert/strict";
import { renderWechat } from "../lib/wechat.ts";

test("微信导出：h2 生成章节数字 p + 标题，h3 生成 1.1｜ 前缀", () => {
  const html = renderWechat("## 认识工作台\n\n### 插入图片\n");
  assert.match(html, /<p style="[^"]*font-size:60px[^"]*">1<\/p>/);
  assert.match(html, /font-size:19px[^"]*color:#D9898E/);
  assert.match(html, /1\.1｜/);
});

test("微信导出：不使用 class，每个元素内联样式", () => {
  const html = renderWechat("正文 **重点**\n\n- 列表\n");
  assert.doesNotMatch(html, /\bclass=/);
  assert.match(html, /<p style="/);
  assert.match(html, /<strong/);
});

test("微信导出：章节数字不用 div/h1，用 p 包裹", () => {
  const html = renderWechat("## 第一章\n");
  assert.doesNotMatch(html, /<h1/);
  assert.match(html, /<p style="[^"]*">第一章<\/p>/);
});

test("微信导出：小节使用 p 内拼前缀文本，不加 h2/span", () => {
  const html = renderWechat("## a\n### b\n");
  assert.doesNotMatch(html, /<h2/);
  assert.match(html, />1\.1｜b<\/p>/);
});

test("微信导出：列表用 p 平铺，marker 与文本同行不拆行", () => {
  const html = renderWechat("- 甲\n- 乙\n");
  assert.doesNotMatch(html, /<ul/);
  assert.doesNotMatch(html, /<li/);
  assert.match(html, /<p style="[^"]*color:#333333[^"]*"><strong style="color:#3A8BE8;font-weight:700;margin-right:.4em;">• <\/strong>甲<\/p>/);
  assert.match(html, /<p style="[^"]*"><strong style="[^"]*margin-right:.4em;">• <\/strong>乙<\/p>/);
});

test("微信导出：有序列表用 p 平铺 + 数字 marker", () => {
  const html = renderWechat("1. 甲\n2. 乙\n");
  assert.doesNotMatch(html, /<ol|<li/);
  assert.match(html, /<strong style="[^"]*">1\. <\/strong>甲/);
  assert.match(html, /<strong style="[^"]*">2\. <\/strong>乙/);
});

test("微信导出：危险链接/图片被净化", () => {
  const html = renderWechat("[x](javascript:alert(1))\n");
  assert.doesNotMatch(html, /javascript:/i);
});

test("微信导出：代码块、引用、分割线、表格", () => {
  const md = "> 引用\n\n---\n\n```js\nconst x=1;\n```\n\n| a | b |\n| --- | --- |\n| 1 | 2 |\n";
  const html = renderWechat(md);
  assert.match(html, /<p style="[^"]*border-left:3px solid #DB7A0E/);
  assert.match(html, /<pre style="/);
  assert.match(html, /<table style="/);
  assert.match(html, /display:inline-block;width:46px/);
});


test("微信导出：连续引用行合并为一个引用块", () => {
  const html = renderWechat("> 第一行\n> 第二行\n");
  assert.equal((html.match(/<p style="[^"]*border-left:3px solid #DB7A0E/g) || []).length, 2);
  assert.match(html, /第一行<\/p><p style="[^"]*">第二行/);
});

test("微信导出：引用字号 15px", () => {
  const html = renderWechat("> 引用\n");
  assert.match(html, /<p style="[^"]*font-size:15px[^"]*border-left:3px solid #DB7A0E/);
});

test("微信导出：不用 section 标签，避免公众号窄容器拆行", () => {
  const html = renderWechat("> 引用\n\n---\n\n## 小节\n");
  assert.doesNotMatch(html, /<section/i);
});

test("微信导出：小节前缀不包 span，编号与标题不断行", () => {
  const html = renderWechat("### 小节\n");
  assert.match(html, /01｜小节/);
  assert.doesNotMatch(html, /<span[^>]*>01｜<\/span>/);
});

test("微信导出：嵌套列表保留层级（所有层级 padding 缩进）", () => {
  const html = renderWechat("- 一级 A\n  - 二级 A1\n- 一级 B\n");
  assert.doesNotMatch(html, /<ul/);
  assert.match(html, /padding-left:2\.2em;["]*><strong[^>]*>◦ <\/strong>二级 A1/);
  // 首层也要缩进 1.1em
  assert.match(html, /padding-left:1\.1em;["]*><strong[^>]*>• <\/strong>一级 A/);
});

test("微信导出：首图无描边，正文图有描边", () => {
  const html = renderWechat("![首图](https://a.com/cover.jpg)\n\n![正文图](https://a.com/x.jpg)\n");
  const first = html.indexOf("cover.jpg");
  // 首图在前，不应带 border
  const firstImgTag = html.slice(first, first + 300);
  assert.doesNotMatch(firstImgTag, /border:1px solid #3A8BE8/);
  const secondImgTag = html.slice(html.indexOf("x.jpg"), html.indexOf("x.jpg") + 250);
  assert.match(secondImgTag, /border:1px solid #3A8BE8/);
});

test("微信导出：图片带 width:100% 且 src 转义", () => {
  const html = renderWechat("![图](https://a.com/x?a=1&b=2)\n");
  assert.match(html, /style="[^"]*width:100%/);
  assert.match(html, /src="https:\/\/a\.com\/x\?a=1&amp;b=2"/);
});

test("微信导出：竖图按 75% 宽居中，横图仍通栏", () => {
  const html = renderWechat("![竖图](https://a.com/p.jpg)\n\n![横图](https://a.com/l.jpg)\n", {
    portrait: new Set(["https://a.com/p.jpg"]),
  });
  const portraitTag = html.slice(html.indexOf("p.jpg"), html.indexOf("p.jpg") + 200);
  assert.match(portraitTag, /width:75%;max-width:75%/);
  const landTag = html.slice(html.indexOf("l.jpg"), html.indexOf("l.jpg") + 200);
  assert.match(landTag, /width:100%;max-width:100%/);
});

test("微信导出：行内代码/加粗/斜体/删除线都带内联样式", () => {
  const html = renderWechat("正文 `code` **重点** *斜体* ~~删线~~ [链接](https://example.com)\n");
  assert.match(html, /<code style="color:#12A98D[^"]*">code<\/code>/);
  assert.match(html, /<strong style="color:#3A8BE8;font-weight:700;">重点<\/strong>/);
  assert.match(html, /<em style="color:#3A8BE8;font-style:italic;">斜体<\/em>/);
  assert.match(html, /<span style="color:#3A8BE8;text-decoration:line-through;">删线<\/span>/);
  assert.match(html, /<a href="https:\/\/example\.com" style="color:#16B99A[^"]*">链接<\/a>/);
});

test("微信导出：章节标题内加粗继承粉红色", () => {
  const html = renderWechat("## 认识 **AI** 工作台\n");
  assert.match(html, /<strong style="color:#D9898E;font-weight:700;">AI<\/strong>/);
});

test("微信导出：手写编号的 h2/h3 不再叠加自动前缀", () => {
  const html = renderWechat("## 1、认识工作台\n\n### 1.1 小节\n");
  assert.doesNotMatch(html, /font-size:60px/);
  assert.doesNotMatch(html, /1\.1｜/);
});

test("微信导出：连续多张一行一图自动并排为横滑容器", () => {
  const html = renderWechat("![a](/a.png)\n![b](/b.png)\n![c](/c.png)\n");
  assert.match(html, /<section style="[^"]*overflow-x:auto/);
  assert.equal((html.match(/<img src="\/[abc]\.png"/g) || []).length, 3);
  assert.match(html, /display:inline-block/);
});

test("微信导出：单张图片仍保持原单图逻辑(不包横滑容器)", () => {
  const html = renderWechat("![x](/x.png)\n");
  assert.doesNotMatch(html, /overflow-x:auto/);
  assert.match(html, /<img src="\/x\.png"/);
});

test("微信导出：图片并排时首图不当作封面", () => {
  const html = renderWechat("![a](/a.png)\n![b](/b.png)\n\n正文文字\n");
  assert.doesNotMatch(html, /border:none;border-radius:0;/);
});

test("风格2：切换到 style2 调色板，主侧重色替换为翠微/矢车菊蓝", () => {
  const md = "# 章节\n\n正文 **重点** `代码` ~~删线~~ [链接](https://x.com)\n\n> 引用\n";
  const qiu = renderWechat(md, { palette: "qiuqiu" });
  const s2 = renderWechat(md, { palette: "style2" });
  // 章节数字：秋秋粉 → 翠微
  assert.match(qiu, /color:#D9898E/);
  assert.match(s2, /color:#5E8034/);
  // 二级强调/加粗 → 矢车菊蓝
  assert.match(s2, /color:#5A92E5/);
  // 行内代码字 → 碧青
  assert.match(s2, /color:#41B5C2/);
  // 两者不同
  assert.notEqual(qiu, s2);
  // 默认渲染 == 秋秋
  assert.equal(renderWechat(md), renderWechat(md, { palette: "qiuqiu" }));
});

test("三套主题都将笔记名作为无编号标题，二级为章节，三级为小节", () => {
  const md = "## 湖边\n\n导语\n\n### 清晨\n\n### 下午\n\n## 山路\n\n### 傍晚\n\n#### 细节";
  for (const palette of ["sky", "qiuqiu", "style2"]) {
    const html = renderWechat(md, { palette, noteTitle: "游记" });
    assert.match(html, /^<p style="[^"]*font-size:25px[^"]*">游记<\/p>/);
    assert.match(html, /font-size:60px[^"]*">1<\/p><p [^>]*>湖边<\/p><p style="margin:8px 0 20px;/);
    assert.match(html, />1\.1｜清晨<\/p>/);
    assert.match(html, />1\.2｜下午<\/p>/);
    assert.match(html, /font-size:60px[^"]*">2<\/p><p [^>]*>山路/);
    assert.match(html, />2\.1｜傍晚<\/p>/);
    assert.match(html, /font-size:16px[^"]*">细节<\/p>/);
    assert.doesNotMatch(html, /class=/);
    assert.equal(html, renderWechat("# 游记\n\n" + md, { palette }));
    assert.equal(html, renderWechat("\r\n# 游记\r\n" + md, { palette, noteTitle: "游记" }));
  }
});

test("笔记名按纯文本转义，旧标题不丢失，代码示例不改变章节号", () => {
  const html = renderWechat("# 旧标题\n\n```md\n## 1、示例\n```\n\n## 正文", { noteTitle: "1、<文章> & **标题**" });
  assert.match(html, />1、&lt;文章&gt; &amp; \*\*标题\*\*</);
  assert.match(html, />旧标题</);
  assert.match(html, /<pre [^>]*>## 1、示例<\/pre>/);
  assert.match(html, /font-size:60px[^"]*">1<\/p><p [^>]*>正文/);
});

test("晴空蓝保留引用配色，手写章节号不叠加", () => {
  const html = renderWechat("# 游记\n\n## 1、湖边\n\n> 引文", { palette: "sky" });
  assert.match(html, /border-left:3px solid #6694F7/);
  assert.doesNotMatch(html, /font-size:60px/);
});

test("正文字号与行距对导语、正文一起生效，旧调用保持原样", () => {
  const md = "## 标题\n\n导语\n\n正文";
  const html = renderWechat(md, { size: 18, spacing: 2 });
  assert.equal(html.match(/font-size:18px;line-height:36px;/g)?.length, 2);
  assert.equal(renderWechat(md).match(/font-size:17px;line-height:31px;/g)?.length, 2);
  assert.equal(renderWechat(md, { size: -1, spacing: 300 }), renderWechat(md));
});

test("三套主题导语与正文左对齐，章节收紧留白并保留大数字和小节", () => {
  for (const palette of ["sky", "qiuqiu", "style2"]) {
    const html = renderWechat("## 章节\n\n导语\n\n### 小节\n\n正文\n\n- 列表", { palette });
    const paragraph = text => html.match(new RegExp('<p style="([^"]*)">' + text + '</p>'))?.[1];
    for (const text of ["导语", "正文"]) assert.match(paragraph(text), /text-align:left;/);
    assert.doesNotMatch(html, /text-align:justify/);
    assert.match(paragraph("1"), /font-size:60px;line-height:66px;/);
    assert.match(paragraph("1"), /text-align:center;/);
    assert.ok(Number(paragraph("1").match(/margin:(\d+)px/)[1]) < 20);
    assert.ok(Number(paragraph("章节").match(/auto (\d+)px/)[1]) < 24);
    assert.match(paragraph("1.1｜小节"), /text-align:left;/);
  }
});
