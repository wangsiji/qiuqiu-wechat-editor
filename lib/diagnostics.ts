export type HeadingWarning = { line: number; message: string; suggestion: string };

// Keep diagnostics separate from rendering so warnings never enter copied HTML.
export function headingWarnings(source: string): HeadingWarning[] {
  const lines = source.replace(/^\uFEFF/, "").split(/\r?\n/);
  const warnings: HeadingWarning[] = [];
  let start = 0;
  if (lines[0] === "---") {
    const end = lines.findIndex((line, i) => i > 0 && /^(---|\.\.\.)\s*$/.test(line));
    if (end > 0) start = end + 1;
  }
  let fence: { marker: string; length: number } | undefined;
  for (let i = start; i < lines.length; i++) {
    const line = lines[i];
    const delimiter = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
    if (fence) {
      if (delimiter && delimiter[1][0] === fence.marker &&
          delimiter[1].length >= fence.length && !delimiter[2].trim()) fence = undefined;
      continue;
    }
    if (delimiter) {
      fence = { marker: delimiter[1][0], length: delimiter[1].length };
      continue;
    }
    const heading = line.match(/^(#{1,6})([^#\s].*)$/);
    if (heading) warnings.push({
      line: i + 1,
      message: "标题的 # 后缺少空格，当前会按正文显示",
      suggestion: heading[1] + " " + heading[2],
    });
  }
  return warnings;
}
