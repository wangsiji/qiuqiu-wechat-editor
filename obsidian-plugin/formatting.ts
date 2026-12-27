import { getFrontMatterInfo, Notice, type Editor } from "obsidian";

export const tools = [
  ["undo", "撤销"], ["redo", "重做"], ["heading-2", "二级标题", "## "], ["heading-3", "三级标题", "### "],
  ["bold", "加粗", "**"], ["italic", "斜体", "*"], ["strikethrough", "删除线", "~~"],
  ["quote", "引用", "> "], ["list", "无序列表", "- "], ["list-ordered", "有序列表", "1. "],
  ["link", "链接"], ["image", "图片"], ["table", "表格"], ["code", "行内代码", "`"], ["minus", "分隔线"],
] as const;

export function format(editor: Editor, [icon, label, mark]: typeof tools[number]) {
  editor.focus();
  if (icon === "undo" || icon === "redo") return editor[icon]();
  const start = editor.getCursor("from");
  const end = editor.getCursor("to");
  const doc = editor.getValue();
  const from = editor.posToOffset(start);
  const to = editor.posToOffset(end);
  const selected = doc.slice(from, to);
  const contentStart = getFrontMatterInfo(doc).contentStart;
  function replace(a: number, b: number, text: string, offset: number, length: number) {
    if (a < contentStart) {
      new Notice("请把光标移到笔记正文");
      return;
    }
    editor.replaceRange(text, editor.offsetToPos(a), editor.offsetToPos(b));
    editor.setSelection(editor.offsetToPos(a + offset), editor.offsetToPos(a + offset + length));
  }
  if (mark?.endsWith(" ")) {
    const a = from - start.ch;
    const last = end.ch === 0 && end.line > start.line ? end.line - 1 : end.line;
    const b = editor.posToOffset({ line: last, ch: editor.getLine(last).length });
    const lines = doc.slice(a, b).split("\n");
    const ordered = icon === "list-ordered";
    const strip = lines.every(line => ordered ? /^\d+\. /.test(line) : line.startsWith(mark));
    const result = lines.map((line, i) => {
      if (strip) return ordered ? line.replace(/^\d+\. /, "") : line.slice(mark.length);
      const text = mark.startsWith("#") ? line.replace(/^#{1,6} /, "") : line;
      return (ordered ? (i + 1) + ". " : mark) + (text || label);
    }).join("\n");
    const offset = a === b ? mark.length : 0;
    replace(a, b, result, offset, result.length - offset);
  } else if (mark) {
    const n = mark.length;
    if (from >= n && doc.slice(from - n, from) === mark && doc.slice(to, to + n) === mark) {
      replace(from - n, to + n, selected, 0, selected.length);
    } else {
      const text = selected || label;
      replace(from, to, mark + text + mark, n, text.length);
    }
  } else if (icon === "link" || icon === "image") {
    const prefix = (icon === "image" ? "!" : "") + "[" + (selected || label) + "](";
    replace(from, to, prefix + "https://)", prefix.length, 8);
  } else {
    const block = icon === "table" ? "| 项目 | 说明 |\n| --- | --- |\n| 内容 | 内容 |" : "---";
    const text = (end.ch ? "\n\n" : "") + block + "\n\n";
    replace(to, to, text, text.length, 0);
  }
}
