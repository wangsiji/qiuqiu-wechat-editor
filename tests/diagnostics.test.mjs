import test from "node:test";
import assert from "node:assert/strict";
import { headingWarnings } from "../lib/diagnostics.ts";
import { renderWechat } from "../lib/wechat.ts";

test("标题提示定位缺少空格的原文行，保留完整建议和源文", () => {
  const source = "## 正文\n\n一段话\n###一个工作日\n\n内容\n##下一章";
  const warnings = headingWarnings(source);
  assert.deepEqual(warnings.map(({ line, suggestion }) => ({ line, suggestion })), [
    { line: 4, suggestion: "### 一个工作日" },
    { line: 7, suggestion: "## 下一章" },
  ]);
  assert.match(warnings[0].message, /缺少空格/);
  assert.equal(source.split("\n")[3], "###一个工作日");
  assert.doesNotMatch(renderWechat(source), /标题格式|建议|缺少空格/);
});

test("正常标题、行内 #、转义和缩进代码不提示", () => {
  assert.deepEqual(headingWarnings([
    "# 标题", "##\t标题", "### 标题", "#### 标题", "##### 标题", "###### 标题",
    "正文中的 ###不是标题", "\\###转义", "    ###代码", "\t###代码", "#######七个井号",
    "`###行内代码`", "#", "##",
  ].join("\n")), []);
});

test("跳过 YAML 属性并按原文的 CRLF 行号提示", () => {
  const source = "\uFEFF---\r\n#属性注释\r\ntitle: 测试\r\n---\r\n###正文";
  assert.deepEqual(headingWarnings(source).map(w => w.line), [5]);
  assert.deepEqual(headingWarnings("---\n#属性注释\n...\n##正文").map(w => w.line), [4]);
});

test("反引号和波浪线代码围栏内的标题示例不提示", () => {
  const source = "```md\n###代码示例\n```\n~~~md\n##代码示例\n~~~\n###正文";
  assert.deepEqual(headingWarnings(source).map(w => w.line), [7]);
});

test("较短、不同字符和附带文字的围栏不会提前结束代码", () => {
  const source = "````md\n```\n###示例\n~~~~\n###示例\n````文字\n###示例\n````\n##正文";
  assert.deepEqual(headingWarnings(source).map(w => w.line), [9]);
  assert.deepEqual(headingWarnings("```md\n###未结束的代码"), []);
});
