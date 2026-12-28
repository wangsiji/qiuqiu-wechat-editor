import { ItemView, MarkdownView, Notice, Plugin, sanitizeHTMLToDom, setIcon, type TFile, type WorkspaceLeaf } from "obsidian";
import { renderWechat } from "../lib/wechat";
import { copyRichText } from "../lib/client";
import { prepareArticle } from "./article";
import { format, tools } from "./formatting";

export const VIEW_TYPE = "qiuqiu-wechat-editor-view";

const themes = { sky: "晴空蓝", qiuqiu: "秋秋粉", style2: "翠微绿", siji: "思吉风格" };
const sizes = [15, 16, 17, 18];
const spacings = [1.6, 1.8, 2];
type Palette = keyof typeof themes;
type Settings = { palette: Palette; size: number; spacing: number; phone: boolean; sync: boolean };

function button(parent: HTMLElement, label: string, icon: string, cls = "") {
  const el = parent.createEl("button", {
    cls: "qwe-button " + cls, attr: { type: "button", "aria-label": label, title: label },
  });
  setIcon(el.createSpan({ cls: "qwe-icon" }), icon);
  return el;
}

class QiuqiuView extends ItemView {
  private fileRef: TFile | null = null;
  private source = "";
  private revision = 0;
  private timer?: number;
  private article?: Awaited<ReturnType<typeof prepareArticle>>;
  private html = "";
  private stage!: HTMLElement;
  private paper!: HTMLElement;
  private title!: HTMLElement;
  private status!: HTMLElement;
  private warnings!: HTMLElement;
  private titleHint!: HTMLElement;
  private copyButton!: HTMLButtonElement;

  constructor(leaf: WorkspaceLeaf, private plugin: QiuqiuEditorPlugin) {
    super(leaf);
  }

  getViewType() { return VIEW_TYPE; }
  getDisplayText() { return "秋秋公众号编辑器"; }
  getIcon() { return "paintbrush"; }

  private draw() {
    const a = this.article;
    if (!a) return;
    const { palette, size, spacing } = this.plugin.settings;
    const options = { noteTitle: this.fileRef?.basename, portrait: a.portrait, palette, size, spacing };
    this.html = renderWechat(a.md, options);
    const preview = palette === "siji" ? renderWechat(a.md, { ...options, includeTitle: true }) : this.html;
    this.paper.dataset.palette = palette;
    this.titleHint.hidden = palette !== "siji";
    this.paper.replaceChildren(sanitizeHTMLToDom(preview));
    this.warnings.empty();
    this.warnings.hidden = !a.warnings.length;
    if (a.warnings.length) {
      this.warnings.createEl("strong", { text: "有 " + a.warnings.length + " 处标题格式需要检查" });
      const list = this.warnings.createEl("ul");
      for (const warning of a.warnings) {
        const row = list.createEl("li", { text: "第 " + warning.line + " 行 · " + warning.message + "。建议 " });
        row.createEl("code", { text: warning.suggestion });
      }
    }
    if (!preview) this.paper.createDiv({ cls: "qwe-empty", text: "在笔记里写下第一段正文" });
    this.copyButton.disabled = !this.html;
    this.status.textContent = a.count + " 字 · 约 " + Math.ceil(a.count / 400) + " 分钟"
      + (a.missing ? " · 缺 " + a.missing + " 张图" : "");
  }

  private update(file: TFile | null, live?: string, delay = 0, force = false) {
    const changed = file !== this.fileRef;
    if (!force && !changed && live !== undefined && live === this.source && (this.article || this.timer !== undefined)) return;
    const rev = ++this.revision;
    window.clearTimeout(this.timer);
    this.fileRef = file;
    this.source = live ?? "";
    this.title.textContent = file?.basename || "公众号预览";
    this.title.title = file?.path || "公众号预览";
    this.article = undefined;
    this.html = "";
    this.copyButton.disabled = true;
    this.warnings.empty();
    this.warnings.hidden = true;
    this.titleHint.hidden = true;
    if (changed || !file) {
      this.paper.empty();
      this.stage.scrollTop = 0;
    }
    if (!file) {
      this.paper.createDiv({ cls: "qwe-empty", text: "打开一篇 Markdown 笔记开始排版" });
      this.status.textContent = "等待笔记";
      return;
    }
    this.status.textContent = "正在排版…";
    this.timer = window.setTimeout(async () => {
      try {
        const source = live ?? await this.app.vault.read(file);
        if (rev !== this.revision) return;
        this.source = source;
        const article = await prepareArticle(this.app, file, source);
        if (rev !== this.revision) return;
        this.article = article;
        this.draw();
      } catch {
        if (rev !== this.revision) return;
        this.paper.empty();
        this.status.textContent = "无法预览，请重新打开笔记";
      } finally {
        if (rev === this.revision) this.timer = undefined;
      }
    }, delay);
  }

  private follow(force = false) {
    const view = this.plugin.noteView();
    const file = view?.file ?? this.plugin.noteFile();
    this.update(file, view?.getViewData(), 0, force);
  }

  private async copy() {
    if (!this.html || this.copyButton.disabled) return;
    const external = (this.html.match(/<img[^>]+src="https?:/gi) || []).length;
    const missing = this.article?.missing ?? 0;
    try {
      await copyRichText(this.html);
      new Notice("已复制到剪贴板" + (missing ? "，有 " + missing + " 张本地图未找到" : "")
        + (external ? "，请核对 " + external + " 张外链图" : ""));
    } catch {
      new Notice("复制失败，请检查剪贴板权限");
    }
  }

  private bindScroll() {
    let lastTarget: HTMLElement | null = null;
    let top = -1;
    this.registerDomEvent(this.contentEl.ownerDocument, "scroll", e => {
      if (!this.plugin.settings.sync || !this.fileRef) return;
      const view = this.plugin.noteView();
      if (!view || view.file !== this.fileRef) return;
      const source = view.containerEl.querySelector<HTMLElement>(
        view.getMode() === "source" ? ".cm-scroller" : ".markdown-preview-view"
      );
      if (!source || (e.target !== source && e.target !== this.stage)) return;
      const from = e.target === source ? source : this.stage;
      const to = from === source ? this.stage : source;
      if (from === lastTarget && top === from.scrollTop) return;
      const range = from.scrollHeight - from.clientHeight;
      if (range <= 0 || !from.clientHeight || !to.clientHeight) return;
      to.scrollTop = from.scrollTop / range * (to.scrollHeight - to.clientHeight);
      lastTarget = to;
      top = to.scrollTop;
    }, true);
  }

  async onOpen() {
    this.contentEl.addClass("qwe-container");
    const root = this.contentEl.createDiv({ cls: "qwe-root" });
    const prefs = this.plugin.settings;
    const head = root.createDiv({ cls: "qwe-head" });
    setIcon(head.createSpan({ cls: "qwe-logo" }), "feather");
    this.title = head.createSpan({ cls: "qwe-title" });
    this.copyButton = button(head, "复制到公众号", "copy", "qwe-copy");
    this.copyButton.createSpan({ text: "复制到公众号" });
    this.copyButton.onclick = () => void this.copy();

    const bar = root.createDiv({ cls: "qwe-bar" });
    const widths = bar.createDiv({ cls: "qwe-group" });
    const desktop = button(widths, "电脑预览", "monitor");
    const phone = button(widths, "手机预览", "smartphone");
    const themeBox = bar.createDiv({ cls: "qwe-theme" });
    const select = themeBox.createEl("select", { attr: { "aria-label": "排版主题" } });
    for (const [id, text] of Object.entries(themes)) select.createEl("option", { value: id, text });
    select.value = prefs.palette;
    const edit = button(bar, "Markdown 工具栏", "pen-line");
    const adjust = button(bar, "排版设置", "sliders-horizontal");
    const panel = root.createDiv({ cls: "qwe-panel" });
    const toolbar = root.createDiv({ cls: "qwe-tools" });
    toolbar.hidden = panel.hidden = true;
    const toggle = (target: HTMLElement) => {
      const show = target.hidden;
      toolbar.hidden = !show || target !== toolbar;
      panel.hidden = !show || target !== panel;
      edit.setAttribute("aria-expanded", String(!toolbar.hidden));
      adjust.setAttribute("aria-expanded", String(!panel.hidden));
    };
    edit.onclick = () => toggle(toolbar);
    adjust.onclick = () => toggle(panel);
    for (const tool of tools) {
      const btn = button(toolbar, tool[1], tool[0]);
      btn.onmousedown = e => e.preventDefault();
      btn.onclick = () => {
        const view = this.plugin.noteView();
        if (!view || view.file !== this.fileRef || view.getMode() !== "source") {
          new Notice("请先在编辑模式下打开要排版的笔记");
          return;
        }
        format(view.editor, tool);
      };
    }

    const choices: Array<() => void> = [];
    const setting = (name: string, key: "size" | "spacing", values: number[]) => {
      const row = panel.createDiv({ cls: "qwe-row" });
      row.createSpan({ text: name });
      const group = row.createDiv({ cls: "qwe-group" });
      for (const n of values) {
        const btn = group.createEl("button", { cls: "qwe-button", text: key === "size" ? n + "px" : n.toFixed(1) });
        choices.push(() => btn.setAttribute("aria-pressed", String(prefs[key] === n)));
        btn.onclick = () => { prefs[key] = n; refresh(true); };
      }
    };
    setting("正文字号", "size", sizes);
    setting("正文行距", "spacing", spacings);
    this.titleHint = root.createDiv({ cls: "qwe-title-hint", text: "文章标题仅供预览，复制时省略，请填入公众号标题栏" });
    this.titleHint.hidden = true;
    this.warnings = root.createDiv({ cls: "qwe-warnings", attr: { "aria-label": "标题格式提示" } });
    this.warnings.hidden = true;
    this.stage = root.createDiv({ cls: "qwe-stage" });
    this.paper = this.stage.createEl("article", { cls: "qwe-paper" });
    const footer = root.createDiv({ cls: "qwe-footer" });
    this.status = footer.createSpan({ cls: "qwe-status" });
    const sync = button(footer, "同步滚动", "arrow-left-right", "qwe-sync");
    sync.createSpan({ text: "同步滚动" });
    const refresh = (redraw: boolean, save = true) => {
      desktop.setAttribute("aria-pressed", String(!prefs.phone));
      phone.setAttribute("aria-pressed", String(prefs.phone));
      sync.setAttribute("aria-pressed", String(prefs.sync));
      this.paper.classList.toggle("qwe-phone", prefs.phone);
      themeBox.dataset.palette = prefs.palette;
      choices.forEach(update => update());
      if (redraw) this.draw();
      if (save) void this.plugin.saveData(prefs).catch(() => new Notice("排版设置保存失败"));
    };
    desktop.onclick = () => { prefs.phone = false; refresh(false); };
    phone.onclick = () => { prefs.phone = true; refresh(false); };
    sync.onclick = () => { prefs.sync = !prefs.sync; refresh(false); };
    select.onchange = () => {
      prefs.palette = select.value as Palette;
      prefs.size = ["sky", "siji"].includes(prefs.palette) ? 16 : 17;
      if (prefs.palette === "siji") prefs.spacing = 2;
      refresh(true);
    };
    refresh(false, false);
    this.bindScroll();
    const { workspace, vault } = this.app;
    this.registerEvent(workspace.on("active-leaf-change", () => this.follow()));
    this.registerEvent(workspace.on("file-open", () => this.follow()));
    this.registerEvent(workspace.on("editor-change", (editor, info) => {
      if (info.file && info.file === this.fileRef && editor === this.plugin.noteView()?.editor) {
        this.update(info.file, editor.getValue(), 180);
      }
    }));
    this.registerEvent(vault.on("modify", f => {
      if (f === this.fileRef) this.follow();
      if (this.article?.images.has(f as TFile)) this.follow(true);
    }));
    this.registerEvent(vault.on("rename", f => {
      if (f === this.fileRef || this.article?.images.has(f as TFile)) this.follow(true);
    }));
    this.registerEvent(vault.on("delete", f => {
      if (f === this.fileRef) this.update(null);
      else if (this.article?.images.has(f as TFile)) this.follow(true);
    }));
    this.follow(true);
  }

  async onClose() {
    ++this.revision;
    window.clearTimeout(this.timer);
    this.contentEl.empty();
    this.contentEl.removeClass("qwe-container");
  }
}

export default class QiuqiuEditorPlugin extends Plugin {
  private lastView: MarkdownView | null = null;
  settings: Settings = { palette: "sky", size: 16, spacing: 1.8, phone: false, sync: true };

  async onload() {
    const data = await this.loadData().catch(() => null);
    if (data) {
      if (Object.keys(themes).includes(data.palette)) this.settings.palette = data.palette;
      if (sizes.includes(data.size)) this.settings.size = data.size;
      if (spacings.includes(data.spacing)) this.settings.spacing = data.spacing;
      if (typeof data.sync === "boolean") this.settings.sync = data.sync;
      if (typeof data.phone === "boolean") this.settings.phone = data.phone;
    }
    const { workspace } = this.app;
    this.lastView = workspace.getActiveViewOfType(MarkdownView);
    this.registerEvent(workspace.on("active-leaf-change", leaf => {
      if (leaf?.view instanceof MarkdownView) this.lastView = leaf.view;
    }));
    this.registerView(VIEW_TYPE, leaf => new QiuqiuView(leaf, this));
    this.addRibbonIcon("paintbrush", "打开秋秋公众号编辑器", () => this.openView());
    this.addCommand({ id: "open-editor", name: "打开秋秋公众号编辑器", callback: () => this.openView() });
  }

  noteView(): MarkdownView | null {
    const ws = this.app.workspace;
    const current = ws.getActiveViewOfType(MarkdownView);
    if (current?.file) this.lastView = current;
    if (this.lastView?.file && this.lastView.leaf.view === this.lastView &&
        ws.getLeavesOfType("markdown").includes(this.lastView.leaf)) return this.lastView;
    const active = ws.getActiveFile();
    const view = ws.getLeavesOfType("markdown").find(leaf =>
      leaf.view instanceof MarkdownView && leaf.view.file === active)?.view;
    return view instanceof MarkdownView ? view : null;
  }

  noteFile() {
    const file = this.app.workspace.getActiveFile();
    return file?.extension === "md" ? file : null;
  }

  private async openView() {
    const { workspace } = this.app;
    this.noteView();
    const existing = workspace.getLeavesOfType(VIEW_TYPE)[0];
    const leaf = existing ?? workspace.getRightLeaf(false);
    if (!leaf) return;
    if (!existing) await leaf.setViewState({ type: VIEW_TYPE });
    await workspace.revealLeaf(leaf);
  }
}
