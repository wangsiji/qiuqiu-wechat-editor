<p align="center">

# 秋秋公众号编辑器 · Obsidian 插件

**把 Obsidian 笔记一键排版成公众号文章，随写随渲、所见即所得。**

自动章节号 · 本地图自动内联 · 多图滑动相册 · 嵌套列表 —— 全内联样式，粘贴微信后台不丢格式。

Monorepo 共享单一渲染内核：`obsidian-plugin/` 与 web 工作台同源。

</p>

<p align="center">
  <img src="https://img.shields.io/badge/node-%E2%89%A522-339933?logo=nodedotjs&logoColor=white" alt="node"/>
  <img src="https://img.shields.io/badge/monorepo-lib%20%E5%8D%95%E4%B8%80%E6%BA%90-tomato" alt="monorepo"/>
</p>

---

**为什么需要它？** 公众号后台排版费时、字体颜色全靠手工，粘贴还丢样式。本插件把你的 Obsidian 笔记**原地渲染**成一套排版好的公众号稿子，本地图自动转 base64、竖图自动 75%、列表缩进、章节编号全自动，点一下**复制**就是一份能直接发的公众号排版。样样直描进 `style`，微信后台带不走。

---

## 核心能力

- **标题层级**　Obsidian 默认使用笔记文件名作为文章标题，开头同名的 `#` 只显示一次。网页稿件将开头的 `#` 作为文章标题。原有晴空蓝、秋秋粉、翠微绿三套主题的 `##` 使用独立大数字章节与章节标题，`###` 使用 `1.1｜`、`1.2｜` 层级编号，新章节从 `2.1｜` 重新开始，`####` 排更小的标题。文章标题不编号，这三套主题的预览和复制都会保留。
- **思吉风格**　切换主题选择「思吉风格」，默认 16px、2 倍行距、20px 段距，正文深灰左对齐、两侧留白 24px。章节使用居中的深灰底白字数字方块，标题文字以 19px 加粗居中紧接在下方，预览和复制均保留，纯数字二级标题仅显示方块。三级标题深灰无自动编号，正文加粗和链接改用细虚线下划线。笔记名以 22px 黑色在预览中显示，复制时省略，请填入公众号标题栏。横图通栏、竖图 75% 居中，无彩色边框，连续照片顺序平铺。主题切换不改动笔记文字。
- **图片自适应**：单图通栏；**竖图自动缩 75% 宽**；连续多行图自动并成**可滑动的相册条**（默认首张，横 100% / 竖 75%）。
- **图片导出**：本地图（`![[...]]` / 相对路径）自动转 **base64 内联**，公众号后台直接显示、不裂图；外链图提示手动传素材库。
- **预览与复制**　正文共用同一个 `renderWechat`，思吉风格仅省略预览中的文章标题。最终排版和图片请在公众号后台核对。
- **稳定兼容**：只用微信稳定标签，样式写进 `style` 不依赖 class；链接 URL 白名单防 XSS；分隔线不用 `<section>`（微信会误判容器）。

## 安装

手动安装（尚未来社区市场）：

```bash
cd obsidian-plugin
npm install && npm run build         # 产出 main.js（Node ≥ 22）

# 拷到你自己的 vault
mkdir -p ~/你的vault/.obsidian/plugins/qiuqiu-wechat-editor
cp main.js manifest.json styles.css ~/你的vault/.obsidian/plugins/qiuqiu-wechat-editor/
```

然后 Obsidian：**设置 → 第三方插件 → 关闭受限模式 → 启用「秋秋公众号编辑器」**。

> `.gitignore` 已排除 `obsidian-plugin/main.js`、`node_modules`（同 vault 规则，三件套不上传），需要时按上面命令自行构建。

---

## 使用

- **打开**：`Cmd/Ctrl+P` → **「秋秋公众号编辑器」**，或点左侧栏**画笔图标**。
- 打开后自动预览当前笔记，跳过笔记属性。预览和复制不会改动笔记。
- 点手机或电脑图标切换预览最大宽度。点调整图标修改正文字号和行距，切换主题会使用该主题的默认字号。排版偏好会保存在插件设置中。
- 点笔形图标展开 Markdown 工具栏。选中文字后点加粗、标题或列表会直接修改当前笔记，可用 Obsidian 的撤销恢复。
- **滚动联动**：双向按滚动进度同步，可在预览底部关闭。
- **复制到公众号**：点按钮 → 全内联 HTML 进剪贴板 → 回公众号后台粘贴。外链图提示先传素材库；本地图已自动 base64 内嵌。

---

## 架构

插件复用 monorepo 根 `lib/` 渲染内核（与 web 版完全同源，改动一端同时生效）：

```
lib/                  ← 唯一渲染内核（网页 + 插件共用）
  render.ts           预览 DOM 渲染（真 <ul>/<ol>、章节、表格、轮播）
  wechat.ts           公众号导出（全内联 HTML，只依赖微信稳定标签）
  client.ts          浏览器侧工具（竖图检测、富文本复制）
      │
      └── obsidian-plugin/input.ts ← ItemView 入口，复用同一个 lib/
            预览 + 复制 = 同一条 renderWechat 管线（所见即所得）
```

插件用 Obsidian `ItemView` + 原生 DOM 渲染界面，**不含 React**，轻量且不与 Obsidian 冲突。

---

## 开发

```bash
cd obsidian-plugin
npm install
npm run build        # 打包 main.js 到 obsidian-plugin/
npm run dev          # watch 模式，改 input.ts 自动重打包
npm test             # lib 渲染内核冒烟
```

改 `lib/` 一处，网页版与插件同时更新；改动需要新 `tests/` 测试。

---

## License

同 `qiuqiu-wechat-editor`，MIT。
