import { mkdir, readFile, writeFile } from "node:fs/promises";
import { build } from "vite";

const asset = async (name, type) =>
  "data:image/" + type + ";base64," + (await readFile("public/" + name)).toString("base64");
const icon = await asset("favicon.svg", "svg+xml");
const { output } = await build({
  configFile: false,
  publicDir: false,
  define: {
    "process.env.NODE_ENV": JSON.stringify("production"),
    __OFFLINE_COVER__: JSON.stringify(await asset("lake.webp", "webp")),
  },
  build: {
    write: false, cssCodeSplit: false,
    rolldownOptions: { input: "scripts/offline.tsx", output: { format: "iife" } },
  },
});
const js = output.find(item => item.type === "chunk").code;
const css = output.find(item => item.fileName.endsWith(".css")).source;
await mkdir("outputs", { recursive: true });
await writeFile("outputs/秋秋编辑器.html", `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>秋秋公众号编辑器 · 公众号 Markdown 排版</title>
<link rel="icon" href="${icon}">
<style>${css.replaceAll("/favicon.svg", icon)}</style></head>
<body><div id="root"></div><script>${js.replace(/<\/script/gi, "<\\/script")}</script></body></html>`);
