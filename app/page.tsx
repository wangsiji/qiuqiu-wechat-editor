"use client";

import "./layout.css";
import { useEffect, useMemo, useRef, useState } from "react";
import type { EditorView } from "@codemirror/view";
import { redo, undo } from "@codemirror/commands";
import {
  ArrowLeftRight, Bold, Check, ChevronDown, CircleAlert, CloudCheck, CodeXml, Columns2,
  Copy, Download, Ellipsis, Eye, FilePlus2, FileText, Heading2, Heading3, Image as ImageIcon,
  Italic, Link2, List, ListOrdered, Minus, Monitor, PenLine, Quote, Redo2, SlidersHorizontal,
  Smartphone, Strikethrough, Table2, Undo2, Upload, X,
} from "./icons";
import type { LucideIcon } from "lucide-react";
import { loadDraft, rememberDraft, saveDraft, type Draft } from "./draft-store";
import { createEditor, insert, insertBlock, insertLink, prefixLines, wrap } from "./editor";
import { cover, sample } from "./sample";
import { renderWechat } from "../lib/wechat";
import { copyRichText, isPortrait } from "../lib/client";
import { headingWarnings } from "../lib/diagnostics";

// The standalone build embeds the illustration without putting base64 in the draft.
declare const __OFFLINE_COVER__: string;
const illustration = typeof __OFFLINE_COVER__ === "string" ? __OFFLINE_COVER__ : cover;
const themes = [
  { id: "sky", name: "晴空蓝", color: "#386bf4" },
  { id: "qiuqiu", name: "秋秋粉", color: "#d9898e" },
  { id: "style2", name: "翠微绿", color: "#5e8034" },
  { id: "siji", name: "思吉风格", color: "#444444" },
];
const modes = [
  { id: "edit", name: "编辑", Icon: PenLine },
  { id: "split", name: "分栏", Icon: Columns2 },
  { id: "preview", name: "预览", Icon: Eye },
] as const;
type Mode = typeof modes[number]["id"];
const initial: Draft = { value: sample, palette: "sky", size: 16, spacing: 1.8 };
const table = "| 项目 | 说明 |\n| --- | --- |\n| 内容 | 内容 |";

type Tool = [string, LucideIcon, (view: EditorView) => void];
const formatting: (Tool | null)[] = [
  ["撤销", Undo2, undo], ["重做", Redo2, redo], null,
  ["二级标题", Heading2, v => prefixLines(v, "## ")],
  ["三级标题", Heading3, v => prefixLines(v, "### ")],
  ["加粗", Bold, v => wrap(v, "**", "重点文字")],
  ["斜体", Italic, v => wrap(v, "*", "斜体文字")],
  ["删除线", Strikethrough, v => wrap(v, "~~", "文字")], null,
  ["引用", Quote, v => prefixLines(v, "> ")],
  ["无序列表", List, v => prefixLines(v, "- ")],
  ["有序列表", ListOrdered, v => prefixLines(v, "1. ")], null,
  ["链接", Link2, v => insertLink(v, false)],
  ["图片", ImageIcon, v => insertLink(v, true)],
  ["表格", Table2, v => insertBlock(v, table)],
  ["行内代码", CodeXml, v => wrap(v, "`", "代码")],
  ["分隔线", Minus, v => insertBlock(v, "---")],
];

function wordCount(text: string) {
  return text.replace(/!\[.*?\]\(.*?\)/g, "").replace(/\]\(.*?\)/g, "]")
    .match(/[\u3400-\u9fff]|[\w-]*[a-zA-Z0-9][\w-]*/g)?.length ?? 0;
}

function scrollWith(source: HTMLElement, target: HTMLElement) {
  const max = source.scrollHeight - source.clientHeight;
  if (max > 0) target.scrollTop = source.scrollTop / max * (target.scrollHeight - target.clientHeight);
}

export default function Home() {
  const host = useRef<HTMLDivElement>(null);
  const editor = useRef<EditorView | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const paper = useRef<HTMLElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const confirm = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState(initial);
  const latestDraft = useRef(draft);
  const loadedDraft = useRef(false);
  const editedDraft = useRef(false);
  const [saved, setSaved] = useState<Draft | null>(null);
  const [failure, setFailure] = useState(false);
  const [ready, setReady] = useState(false);
  const [history, setHistory] = useState({ undo: false, redo: false });
  const [mode, setMode] = useState<Mode>("split");
  const [phone, setPhone] = useState(false);
  const [sync, setSync] = useState(true);
  const [menu, setMenu] = useState<"theme" | "style" | "file" | null>(null);
  const [pending, setPending] = useState({ name: "", text: "" });
  const [toast, setToast] = useState("");
  const [copied, setCopied] = useState(false);
  const [portraits, setPortraits] = useState(new Set<string>());
  const theme = themes.find(t => t.id === draft.palette) ?? themes[0];
  const md = draft.value;
  const count = useMemo(() => wordCount(md), [md]);
  const warnings = useMemo(() => headingWarnings(md), [md]);
  const { html, previewHtml } = useMemo(() => {
    const options = { ...draft, portrait: portraits };
    const embed = (rendered: string) => illustration === cover ? rendered : rendered.replaceAll(`src="${cover}"`, `src="${illustration}"`);
    const html = embed(renderWechat(draft.value, options));
    return { html, previewHtml: draft.palette === "siji" ? embed(renderWechat(draft.value, { ...options, includeTitle: true })) : html };
  }, [draft, portraits]);

  useEffect(() => { latestDraft.current = draft; }, [draft]);

  useEffect(() => {
    let alive = true;
    async function start() {
      const existing = await loadDraft().then(value => {
        loadedDraft.current = true;
        return value;
      }).catch(() => {
        if (alive) setFailure(true);
      });
      if (!alive || !host.current) return;
      const current = existing ? {
        value: existing.value,
        palette: themes.find(t => t.id === existing.palette)?.id ?? "qiuqiu",
        size: existing.size ?? 17, spacing: existing.spacing ?? 1.8,
      } : initial;
      setDraft(current);
      if (existing) setSaved(current);
      editor.current = createEditor(host.current, current.value, (value, undo, redo) => {
        editedDraft.current = true;
        setDraft(prev => ({ ...prev, value }));
        setHistory({ undo, redo });
      });
      setReady(true);
    }
    void start();
    return () => {
      alive = false;
      editor.current?.destroy();
      editor.current = null;
    };
  }, []);

  useEffect(() => {
    if (!ready || draft === saved || (!loadedDraft.current && !editedDraft.current)) return;
    const snapshot = rememberDraft(draft);
    if (failure) return;
    let active = true;
    const persist = (pending = snapshot) => {
      void saveDraft(pending).then(() => {
        if (active) setSaved(draft);
      }).catch(() => { if (active) setFailure(true); });
    };
    const timer = window.setTimeout(() => persist(), 300);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [ready, failure, draft, saved]);

  useEffect(() => {
    if (!ready) return;
    const flush = () => {
      if (!loadedDraft.current && !editedDraft.current) return;
      const value = editor.current?.state.doc.toString() ?? latestDraft.current.value;
      const snapshot = rememberDraft({ ...latestDraft.current, value });
      if (!failure) void saveDraft(snapshot).catch(() => {});
    };
    const hide = () => { if (document.hidden) flush(); };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", flush);
    };
  }, [ready, failure]);

  useEffect(() => {
    const narrow = window.matchMedia("(max-width: 800px)");
    function resize() {
      setMode(old => narrow.matches && old === "split" ? "edit" : old);
    }
    resize();
    narrow.addEventListener("change", resize);
    return () => narrow.removeEventListener("change", resize);
  }, []);

  useEffect(() => {
    const left = editor.current?.scrollDOM;
    const right = stage.current;
    if (!left || !right || !sync || mode !== "split") return;
    let lastTarget: HTMLElement | null = null;
    let lastTop = -1;
    function relay(source: HTMLElement, target: HTMLElement) {
      if (lastTarget === source && lastTop === source.scrollTop) return;
      scrollWith(source, target);
      lastTarget = target;
      lastTop = target.scrollTop;
    }
    const forward = () => relay(left, right);
    const backward = () => relay(right, left);
    left.addEventListener("scroll", forward);
    right.addEventListener("scroll", backward);
    return () => {
      left.removeEventListener("scroll", forward);
      right.removeEventListener("scroll", backward);
    };
  }, [ready, mode, sync]);

  useEffect(() => {
    const images = Array.from(paper.current?.querySelectorAll("img") ?? []);
    const measure = () => {
      const next = new Set(images.filter(isPortrait).map(img => img.getAttribute("src")!));
      setPortraits(prev => prev.size === next.size && [...next].every(src => prev.has(src)) ? prev : next);
    };
    for (const img of images) img.addEventListener("load", measure);
    measure();
    return () => { for (const img of images) img.removeEventListener("load", measure); };
  }, [previewHtml]);

  useEffect(() => {
    if (!menu) return;
    const outside = (e: PointerEvent) => {
      if (!(e.target as Element).closest(".dropdown")) setMenu(null);
    };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setMenu(null); };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", esc);
    };
  }, [menu]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => { setToast(""); setCopied(false); }, 3500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const changeMode = (next: Mode) => {
    setMode(next);
    const left = editor.current?.scrollDOM;
    const right = stage.current;
    if (!left || !right || !sync || mode === next) return;
    const source = mode === "preview" ? right : left;
    const ratio = source.scrollTop / Math.max(1, source.scrollHeight - source.clientHeight);
    const target = source === right ? left : right;
    requestAnimationFrame(() => { target.scrollTop = ratio * (target.scrollHeight - target.clientHeight); });
  };

  const copy = async () => {
    if (!paper.current) return;
    const images = Array.from(paper.current.querySelectorAll("img"));
    const missing = images.filter(img => !img.naturalWidth).length;
    try {
      await copyRichText(html);
      setCopied(true);
      setToast(missing ? `已复制，有 ${missing} 张图片未加载，请检查图片地址` :
        images.length ? "已复制富文本，粘贴后请核对图片，必要时上传到素材库" : "已复制富文本，可粘贴到公众号后台");
    } catch {
      setToast("无法复制，请检查浏览器的剪贴板权限");
    }
  };

  const replace = (name: string, text: string) => {
    setMenu(null);
    setPending({ name, text });
    confirm.current?.showModal();
  };
  const apply = () => {
    const view = editor.current;
    if (!view) return;
    insert(view, pending.text, 0, 0, { from: 0, to: view.state.doc.length });
    view.scrollDOM.scrollTop = 0;
    if (stage.current) stage.current.scrollTop = 0;
    if (mode === "preview") setMode("edit");
    confirm.current?.close();
    view.focus();
  };
  const download = () => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([md], { type: "text/markdown;charset=utf-8" }));
    const title = md.match(/^#\s+(.+)$/m)?.[1] || "公众号草稿";
    link.download = title.replace(/[\\/:*?"<>|]/g, "-").slice(0, 90) + ".md";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };

  return <main className="editor-shell" data-mode={mode}>
    <header className="topbar">
      <div className="brand">
        <span className="brand-icon" />
        <h1>秋秋公众号编辑器</h1>
        <span className={failure ? "save failed" : "save"} role="status">
          {failure ? <CircleAlert size={16}/> : <CloudCheck size={17}/>}
          {failure ? "保存失败，请导出" : !ready ? "读取中" : saved === draft ? "已自动保存" : "保存中"}
        </span>
      </div>
      <div className="modes segments" role="group" aria-label="工作区视图">
        {modes.map(({ id, name, Icon }) => <button key={id} className={id} aria-pressed={mode === id}
          onClick={() => changeMode(id)}><Icon size={16}/>{name}</button>)}
      </div>
      <div className="actions">
        <input hidden type="file" accept=".md,.markdown,.txt" ref={file} aria-label="Markdown 文件"
          onChange={async e => {
            const selected = e.target.files?.[0];
            e.target.value = "";
            if (!selected) return;
            try { replace("导入 " + selected.name, await selected.text()); }
            catch { setToast("文件读取失败，请选择 Markdown 或文本文件"); }
          }}/>
        <button className="import" title="导入 Markdown" aria-label="导入 Markdown 文件"
          disabled={!ready} onClick={() => file.current?.click()}><Upload size={17}/><span>导入</span></button>
        <button className="export" title="导出 Markdown" aria-label="导出 Markdown 文件"
          disabled={!ready} onClick={download}><Download size={17}/><span>导出</span></button>
        <div className="dropdown">
          <button className="icon" aria-label="更多文件操作" title="更多文件操作" aria-expanded={menu === "file"}
            onClick={() => setMenu(menu === "file" ? null : "file")}><Ellipsis size={19}/></button>
          {menu === "file" && <div className="popover files">
            <button disabled={!ready} onClick={() => replace("新建空白稿", "")}><FilePlus2/>新建空白稿</button>
            <button disabled={!ready} onClick={() => replace("恢复示例", sample)}><FileText/>恢复示例</button>
          </div>}
        </div>
        <i className="separator"/>
        <button className="primary copy" onClick={copy} disabled={!ready || !html} aria-label="复制到公众号">
          {copied ? <Check size={17}/> : <Copy size={17}/>}
          <span>{copied ? "已复制" : <>复制<span className="wide">到公众号</span></>}</span>
        </button>
      </div>
    </header>

    {warnings.length > 0 && <aside className="format-warnings" aria-label="标题格式提示">
      <strong>有 {warnings.length} 处标题格式需要检查</strong>
      <ul>{warnings.map(warning => <li key={warning.line}>
        第 {warning.line} 行 · {warning.message}。建议 <code>{warning.suggestion}</code>
      </li>)}</ul>
    </aside>}
    <section className="workspace">
      <section className="editor-panel" aria-label="Markdown 草稿">
        <div className="toolbar rail" role="group" aria-label="Markdown 工具栏">
          {formatting.map((tool, i) => {
            if (!tool) return <i key={i} className="separator"/>;
            const [name, Icon, run] = tool;
            return <button key={name} className="icon" title={name} aria-label={name}
              disabled={!ready || (name === "撤销" && !history.undo) || (name === "重做" && !history.redo)}
              onMouseDown={e => e.preventDefault()}
              onClick={() => { if (editor.current) { run(editor.current); editor.current.focus(); } }}>
              <Icon size={name.includes("标题") ? 21 : 18}/>
            </button>;
          })}
        </div>
        <div ref={host} className="editor-host"/>
        <footer className="stats">
          {failure && <span className="failed">未保存，请导出</span>}
          <span className="format"><FileText size={14}/> Markdown</span>
          <i className="separator"/><span>{count} 字</span>
          {!failure && <span>约 {Math.ceil(count / 400)} 分钟阅读</span>}
          <button className="sync" aria-pressed={sync} title="按滚动进度同步编辑和预览" onClick={() => setSync(!sync)}>
            <ArrowLeftRight size={14}/>同步滚动<i/>
          </button>
        </footer>
      </section>

      <section className="preview-panel" aria-label="公众号预览">
        <div className="preview-bar rail">
          <h2><Eye size={18}/>公众号预览</h2>
          <div className="segments devices" role="group" aria-label="预览宽度">
            <button title="电脑预览" aria-label="电脑预览" aria-pressed={!phone} onClick={() => setPhone(false)}><Monitor size={16}/></button>
            <button title="手机预览" aria-label="手机预览" aria-pressed={phone} onClick={() => setPhone(true)}><Smartphone size={16}/></button>
          </div>
          <i className="separator"/>
          <div className="dropdown">
            <button className="theme" aria-label="排版主题" aria-expanded={menu === "theme"}
              onClick={() => setMenu(menu === "theme" ? null : "theme")}>
              <i style={{ background: theme.color }}/>{theme.name}<ChevronDown size={14}/>
            </button>
            {menu === "theme" && <div className="popover themes">
              {themes.map(t => <button key={t.id} aria-pressed={t.id === theme.id}
                onClick={() => {
                  if (theme.id !== t.id) setDraft({ ...draft, palette: t.id, size: ["sky", "siji"].includes(t.id) ? 16 : 17,
                    spacing: t.id === "siji" ? 2 : draft.spacing });
                  setMenu(null);
                }}>
                <i style={{ background: t.color }}/>{t.name}{theme.id === t.id && <Check size={16}/>}
              </button>)}
            </div>}
          </div>
          <div className="dropdown">
            <button className="icon" title="排版设置" aria-label="排版设置" aria-expanded={menu === "style"}
              onClick={() => setMenu(menu === "style" ? null : "style")}><SlidersHorizontal size={17}/></button>
            {menu === "style" && <div className="popover settings">
              <div>正文字号 <span>px</span></div>
              <div className="segments">{[15, 16, 17, 18].map(size => <button key={size} aria-pressed={size === draft.size}
                onClick={() => setDraft({ ...draft, size })}>{size}</button>)}</div>
              <div>正文行距 <span>倍</span></div>
              <div className="segments">{[1.6, 1.8, 2].map(spacing => <button key={spacing} aria-pressed={spacing === draft.spacing}
                onClick={() => setDraft({ ...draft, spacing })}>{spacing.toFixed(1)}</button>)}</div>
            </div>}
          </div>
        </div>
        {draft.palette === "siji" && <p className="preview-note">文章标题仅供预览，复制时省略，请填入公众号标题栏</p>}
        <div className="preview-stage" ref={stage}>
          <article className={"article-paper" + (phone ? " phone" : "")} ref={paper} data-palette={draft.palette}
            dangerouslySetInnerHTML={{ __html: previewHtml }}/>
        </div>
      </section>
    </section>
    <dialog ref={confirm} aria-labelledby="operation">
      <h2 id="operation">{pending.name}</h2>
      <p>这会替换当前草稿。可以先导出 Markdown 留存，替换后也可在本页撤销。</p>
      <div><button onClick={() => confirm.current?.close()}>取消</button>
        <button className="primary" onClick={apply}>确认替换</button></div>
    </dialog>
    {toast && <div className="toast" role="status">{toast}<button aria-label="关闭提示"
      onClick={() => { setToast(""); setCopied(false); }}><X size={14}/></button></div>}
  </main>;
}
