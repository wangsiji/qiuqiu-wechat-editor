// Smoke test: verify render()/renderWechat() core survive the plugin port.
// Run: node tests/smoke.mjs (no Obsidian needed — core is pure TS). Compile via esbuild first.
import { build } from "esbuild";
import { createRequire } from "module";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
const require = createRequire(import.meta.url);
const HERE = dirname(fileURLToPath(import.meta.url)); // obsidian-plugin/tests/
const LIB = join(HERE, "../../lib"); // monorepo：共用末梢仓库根 lib/

// esbuild-compile both lib modules to CJS in memory and eval them.
const result = await build({
  entryPoints: [join(LIB, "wechat.ts")],
  bundle: true,
  format: "cjs",
  platform: "node",
  write: false,
  logLevel: "silent",
});

const both = {};
new Function("module", "exports", "require", result.outputFiles[0].text)(both, both.exports, require);

// render 从 render.ts 单独打包（wechat 不 re-export 它）
const r = await build({
  entryPoints: [join(LIB, "render.ts")],
  bundle: true,
  format: "cjs",
  platform: "node",
  write: false,
  logLevel: "silent",
});
const renderMod = {};
new Function("module", "exports", "require", r.outputFiles[0].text)(renderMod, renderMod.exports, require);
const render = renderMod.exports.render;
const renderWechat = both.exports.renderWechat;

const md = `# 章节一

导语段落 **加粗** 和 *斜体* 与 [链接](https://x.com)。

## 小节

- 列表一
- 列表二

> 引用一行

| A | B |
|---|---|
| 1 | 2 |
`;

const prev = render(md);
const wc = renderWechat(md.replace(/^## /gm, "### ").replace(/^# /gm, "## "), { noteTitle: "笔记标题", portrait: new Set() });

// assertions
const check = (name, cond) => {
  if (!cond) throw new Error("FAIL: " + name);
  console.log("PASS:", name);
};
check("render 产出大数字章节", prev.includes('class="article-num"'));
check("render 产出小节前缀", prev.includes("｜</span>"));
check("render 列表", prev.includes("<ul "));
check("render 引用", prev.includes("<blockquote"));
check("render 表格", prev.includes("<table"));
check("wechat 笔记名独立于章节", wc.startsWith('<p style="margin:0 0 18px;') && wc.includes(">笔记标题</p>"));
check("wechat 全内联标题", wc.includes("font-size:60px") && wc.includes("#3A8BE8"));
check("wechat 强调用内联色", wc.includes("font-weight:700"));
check("wechat 无 class 依赖", !wc.includes("class="));
check("wechat 引用金黄竖线", wc.includes("#DB7A0E"));
check("wechat 正文左对齐", !wc.includes("text-align:justify") && wc.includes("text-align:left"));
const siji = renderWechat("## 章节\n\n### 小标题\n\n正文", { palette: "siji", noteTitle: "笔记标题" });
check("思吉主题复制省略笔记名且采用灰底数字章节", !siji.includes("笔记标题") && siji.includes('vertical-align:middle;">1</span>') && siji.includes(">章节</p>") && !siji.includes("font-size:60px"));
check("思吉主题预览保留文章标题", renderWechat("## 章节", { palette: "siji", noteTitle: "笔记标题", includeTitle: true }).includes(">笔记标题</p>"));

const prepared = await build({
  entryPoints: [join(HERE, "../article.ts")],
  bundle: true, format: "cjs", platform: "node", write: false,
  external: ["obsidian"], logLevel: "silent",
});
const articleMod = {};
const source = "---\n#属性注释\n---\n## 正文\n\n###一个工作日";
const bodyStart = source.indexOf("## 正文");
const mockRequire = id => id === "obsidian" ? {
  getFrontMatterInfo: () => ({ contentStart: bodyStart }),
} : require(id);
new Function("module", "exports", "require", prepared.outputFiles[0].text)(articleMod, articleMod.exports, mockRequire);
const article = await articleMod.exports.prepareArticle({}, {}, source);
check("插件去除属性后仍显示原文标题行号", article.warnings.length === 1 && article.warnings[0].line === 6);
check("插件保留原文并提供补空格建议", article.md === source.slice(bodyStart) && article.warnings[0].suggestion === "### 一个工作日");
check("插件修正标题后清除提示", !(await articleMod.exports.prepareArticle({}, {}, source.replace("###一个", "### 一个"))).warnings.length);
console.log("\nALL TESTS PASSED");
