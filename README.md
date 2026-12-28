<p align="center">

# 秋秋公众号编辑器 · QiuQiu WeChat Editor

统一命名与开发规则见[开发规范](../README.md)。产品需求、验证和接手点见[独立产品项目页](../../wsj-second-brain/02-Projects/独立产品.md)。

**Markdown → 公众号精美排版，一键所见即所得。**

> **English / Description.** QiuQiu WeChat Editor turns Markdown into WeChat-friendly rich content with a live preview and a one-click export. It renders numbered sections, multi-image carousels, portrait-aware image sizing, nested lists, data tables and callout blocks, then inlines every style so pasting into the WeChat editor keeps the layout exactly as previewed. The same rendering kernel powers both the web workbench and the Obsidian plugin, so what you see is what you publish. Fully open source (MIT) — installable in Obsidian from Community Plugins, or used in any browser.

自动章节号 · 图片轮播 / 竖图自适应 · 嵌套列表 · 数据表格 · Callout —— 生成全内联样式，方便粘贴到微信后台。

在线体验 **[wangsiji.github.io/qiuqiu-wechat-editor](https://wangsiji.github.io/qiuqiu-wechat-editor/)** · 网页版 & Obsidian 插件

</p>

<p align="center">
  <img src="./assets/demo-screenshot.png" alt="编辑器界面" width="600"/>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/node-%E2%89%A522-339933?logo=nodedotjs&logoColor=white" alt="node"/>
  <img src="https://img.shields.io/badge/monorepo-lib%20%E5%8D%95%E4%B8%80%E6%BA%90-tomato" alt="monorepo"/>
  <img src="https://img.shields.io/github/license/wangsiji/qiuqiu-wechat-editor?color=blue" alt="license"/>
</p>

---

**为什么有这个项目？** 公众号后台排版费时又丑，字体颜色全靠手工，且微信粘贴时会清掉 class 样式。这套内核把所有样式**直接写进 `style`**，一行命令、一种语法，换来的是一份**可直接复制**的公众号文章。网页预览和复制共用同一份 HTML。

---

## 目录

- [快速开始](#快速开始)
- [渲染能力](#渲染能力)
- [两个入口](#两个入口)
  - [Web 工作台](#web-工作台)
  - [Obsidian 插件](#obsidian-插件)
- [架构](#架构)
- [开发](#开发)
- [License](#license)

---

## 快速开始

```bash
git clone https://github.com/wangsiji/qiuqiu-wechat-editor.git
cd qiuqiu-wechat-editor
npm ci
npm run dev        # 按终端提示打开本地地址，默认 http://localhost:3000/
npm run offline    # 生成可直接打开的 outputs/秋秋编辑器.html
npm run test       # 渲染内核单元测试
```

左边写 Markdown，右边预览。可以切换编辑、分栏和预览模式，手机上点顶部标签切换。链接与图片地址里的查询参数、括号会保留，行内代码中的 Markdown 符号按原文显示。点 **「复制到公众号」** 后，到微信后台粘贴。请核对排版和图片，外链图或本地图可能需要单独上传。

草稿和排版选项自动保存在当前浏览器的 IndexedDB。编辑过程中即时写入本地恢复副本，刷新或切到后台时也会保存最后输入的内容，重新打开时优先恢复较新的一份。不同设备、不同网址和离线文件之间不会同步。换电脑或清除浏览器数据前，点「导出」保存 Markdown 文件。导出文件保留图片地址，图片本身需另存。

前置要求：**Node ≥ 22**。

---

## 核心功能

- **标题层级**　Obsidian 默认使用笔记文件名作为文章标题，开头同名的 `#` 只显示一次。网页稿件将开头的 `#` 作为文章标题。原有晴空蓝、秋秋粉、翠微绿三套主题的 `##` 使用独立大数字章节与章节标题，`###` 使用 `1.1｜`、`1.2｜` 层级编号，新章节从 `2.1｜` 重新开始，`####` 排更小的标题。文章标题不编号，这三套主题的预览和复制都会保留。
- **思吉风格**　黑白个人随笔主题，白底、`#4A4A4A` 正文。切换后默认 16px、2 倍行距、0.5px 字间距、20px 段距，两侧留白 24px。二级标题使用居中的深灰底白字数字方块，标题文字以 19px 加粗居中紧接在下方，预览和复制均保留，手写编号不会重复添加；`## 1` 这类纯数字标题仅显示方块。三级标题为 16px 深灰加粗，不自动编号。正文 `**强调**` 和链接使用细虚线下划线。文章标题以 22px 黑色左对齐供预览，复制时自动省略，请填入公众号标题栏。横图通栏、竖图 75% 居中，无边框，连续照片顺序平铺。切换主题不会改动原稿或调整段落文字。
- **正文与格式检查**　正文左对齐，章节留白更紧凑。网页和插件会提示 `###标题` 这类缺少空格的写法，显示原文行号及修改建议。修正为 `### 标题` 后提示自动消失，提示不会进入复制内容，笔记原文由使用者修改。
- **图片自适应**：单图通栏居中；**竖图自动缩到 75% 宽**；连续多行图自动并成**可左右滑动的相册**（默认只显示首张，横图 100% / 竖图 75%）。Obsidian 本地图自动转 base64 内联。
- **预览与复制**　正文使用同一套内联 HTML 预览和复制；思吉风格仅省略预览中的文章标题，最终效果以公众号后台为准。
- **结构化排版**：嵌套列表 / 数据表格 / 引用快讯 / Callout 提示条 / 代码块 / 居中线。
- **防坑 & 安全**：只用微信稳定标签、样式写进 `style` 不依赖 class；链接 URL 白名单防 `javascript:`；分隔线不用 `<section>`（微信会误判容器）。

---

## 两个入口

同一套 `lib/` 渲染内核，网页与插件共用：

### Web 工作台

支持 Markdown 高亮、选区加粗和斜体、撤销重做、双向同步滚动、手机宽度预览。预览区右上角可以切换主题，调整正文字号和行距。顶部「…」菜单可以新建空白稿或恢复示例。

```
npm run dev   # → http://localhost:5173/qiuqiu-wechat-editor/
```

### Obsidian 插件

在 Obsidian 笔记里就地渲染，本地图自动内联传送。

```bash
cd obsidian-plugin
npm install && npm run build           # 产出 main.js

mkdir -p ~/你的vault/.obsidian/plugins/qiuqiu-wechat-editor
cp main.js manifest.json styles.css ~/你的vault/.obsidian/plugins/qiuqiu-wechat-editor/
```

启用后 `Cmd/Ctrl+P` → **秋秋公众号编辑器**，或点左侧滑轮图标；当前笔记自动载入、随编辑实时刷新，点「复制到公众号」一键导出。详见 [obsidian-plugin README](./obsidian-plugin/README.md)。

---

## 架构

**单一渲染内核，杜绝两端漂移：**

```
lib/                 ← 唯一渲染内核（网页 + 插件共用）
  render.ts          Markdown 辅助函数、URL 校验与原预览渲染
  wechat.ts          网页预览和公众号导出（全内联 HTML）
  client.ts          浏览器侧工具（竖图检测、富文本复制）
      │
      ├── app/                      Web 工作台（Vinext）
      │     page.tsx  ← 工作台交互与公众号预览
      │     editor.ts ← CodeMirror 编辑与格式操作
      └── obsidian-plugin/          Obsidian 插件
            input.ts  ← ItemView 入口，复用同一个 lib/
```

> 网页与插件都用**同一份 `renderWechat` 管线**做预览和复制——所以你没有"两套 WYSIWYG 对不齐"的坑。改 `lib/` 一处，两端同更。

---

## 开发

```bash
npm run lint               # ESLint
npm test                     # 渲染内核单测（tests/*.test.mjs）
cd obsidian-plugin && npm test   # 插件侧冒烟
```

- 新功能改 `lib/`，加测试到 `tests/`，`npm test` 覆盖。
- 网页构建用 `npm run build`，静态文件位于 `dist/client/`，部署路径为 `/qiuqiu-wechat-editor/`。插件发版走 `release-obsidian-plugin.yml`。

---

## License

[MIT](./LICENSE)
