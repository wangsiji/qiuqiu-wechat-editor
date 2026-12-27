import { defaultKeymap, history, historyKeymap, redoDepth, undoDepth } from "@codemirror/commands";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { EditorView, keymap, lineNumbers } from "@codemirror/view";
import { tags } from "@lezer/highlight";

const style = HighlightStyle.define([
  { tag: tags.heading1, class: "md-title" },
  { tag: tags.heading, class: "md-heading" },
  { tag: tags.processingInstruction, class: "md-mark" },
  { tag: tags.strong, class: "md-bold" },
  { tag: tags.emphasis, fontStyle: "italic" },
  { tag: tags.strikethrough, textDecoration: "line-through" },
  { tag: tags.quote, class: "md-quote" },
  { tag: [tags.link, tags.url, tags.monospace], class: "md-link" },
]);

export function createEditor(
  parent: HTMLElement, doc: string,
  onChange: (value: string, undo: boolean, redo: boolean) => void,
) {
  return new EditorView({
    parent, doc,
    extensions: [
      history(), lineNumbers(), EditorView.lineWrapping,
      EditorView.contentAttributes.of({ "aria-label": "Markdown 草稿编辑区", spellcheck: "false" }),
      markdown({ base: markdownLanguage }), syntaxHighlighting(style),
      keymap.of([
        { key: "Mod-b", run: view => wrap(view, "**", "重点文字") },
        { key: "Mod-i", run: view => wrap(view, "*", "斜体文字") },
        ...defaultKeymap, ...historyKeymap,
      ]),
      EditorView.updateListener.of(update => {
        if (update.docChanged) {
          onChange(update.state.doc.toString(), !!undoDepth(update.state), !!redoDepth(update.state));
        }
      }),
    ],
  });
}

export function insert(view: EditorView, text: string, offset = text.length, length = 0,
  { from, to }: {from: number; to: number} = view.state.selection.main) {
  view.dispatch({
    changes: { from, to, insert: text },
    selection: { anchor: from + offset, head: from + offset + length },
    scrollIntoView: true, userEvent: "input",
  });
  view.focus();
  return true;
}

export function wrap(view: EditorView, mark: string, hint: string) {
  const { from, to } = view.state.selection.main;
  const text = view.state.sliceDoc(from, to) || hint;
  const n = mark.length;
  if (from >= n && view.state.sliceDoc(from - n, from) === mark && view.state.sliceDoc(to, to + n) === mark) {
    return insert(view, text, 0, text.length, { from: from - n, to: to + n });
  }
  return insert(view, mark + text + mark, n, text.length);
}

export function prefixLines(view: EditorView, marker: string) {
  const { doc, selection: { main } } = view.state;
  const start = doc.lineAt(main.from);
  const end = doc.lineAt(Math.max(main.from, main.to - 1));
  const lines = doc.sliceString(start.from, end.to).split("\n");
  const numbered = marker === "1. ";
  const strip = lines.every(line => numbered ? /^\d+\. /.test(line) : line.startsWith(marker));
  const result = lines.map((line, i) => {
    if (strip) return numbered ? line.replace(/^\d+\. /, "") : line.slice(marker.length);
    const prefix = numbered ? (i + 1) + ". " : marker;
    const content = marker.startsWith("#") ? line.replace(/^#{1,6}\s+/, "") : line;
    return prefix + (content || (marker.startsWith("#") ? "标题" : marker === "> " ? "引用" : "列表项"));
  }).join("\n");
  const offset = start.length || strip ? 0 : marker.length;
  return insert(view, result, offset, result.length - offset, { from: start.from, to: end.to });
}

export function insertLink(view: EditorView, image: boolean) {
  const { from, to } = view.state.selection.main;
  const text = view.state.sliceDoc(from, to) || (image ? "图片描述" : "链接文字");
  const prefix = (image ? "!" : "") + "[" + text + "](";
  const url = "https://";
  insert(view, prefix + url + ")", prefix.length, url.length);
}

export function insertBlock(view: EditorView, text: string) {
  const { from, to } = view.state.selection.main;
  const before = from && view.state.sliceDoc(from - 1, from) !== "\n" ? "\n\n" : "";
  const after = view.state.sliceDoc(to, to + 1) === "\n" ? "\n" : "\n\n";
  insert(view, before + text + after);
}
