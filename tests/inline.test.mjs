import test from 'node:test';
import assert from 'node:assert/strict';
import { inline } from '../lib/render.ts';
import { renderWechat } from '../lib/wechat.ts';

for (const [name, render] of [['preview',inline],['WeChat',s=>renderWechat('正文 '+s)]]) {
  test(`${name}: query strings and inline images escape ampersands exactly once`,()=>{
    const html=render('[查看](https://example.com/?a=1&b=2) 图 ![A & B](https://example.com/p.jpg?w=200&h=100)');
    assert.match(html,/href="https:\/\/example.com\/\?a=1&amp;b=2"/);
    assert.match(html,/src="https:\/\/example.com\/p.jpg\?w=200&amp;h=100"/);
    assert.doesNotMatch(html,/&amp;amp;/);
  });
  test(`${name}: code spans stay literal inside surrounding formatting`,()=>{
    const html=render('**加粗 `**literal** [x](https://example.com)` 仍加粗**');
    assert.match(html,/<strong[^>]*>[\s\S]*<code[^>]*>\*\*literal\*\* \[x\]\(https:\/\/example.com\)<\/code>[\s\S]*<\/strong>/);
    assert.match(render('`` `literal` ``'),/<code[^>]*>`literal`<\/code>/);
  });
  test(`${name}: nested parentheses in links and escaped punctuation are preserved`,()=>{
    const html=render('[**说明**](https://example.com/a_(b)?x=1&y=2) \\*星号\\*');
    assert.match(html,/href="https:\/\/example.com\/a_\(b\)\?x=1&amp;y=2"/);
    assert.match(html,/<strong[^>]*>说明<\/strong>/);
    assert.match(html,/\*星号\*/);
    assert.doesNotMatch(html,/<em[^>]*>星号/);
  });
  test(`${name}: HTML input and URL attribute delimiters remain escaped`,()=>{
    const html=render('<tag> [标签](https://example.com/?q="x"&b=2)');
    assert.doesNotMatch(html,/<tag>/);
    assert.match(html,/&lt;tag&gt;/);
    assert.match(html,/q=&quot;x&quot;&amp;b=2/);
    assert.match(render('[链接](javascript:alert(1))'),/href="#"/);
  });
}
test('Literal internal marker text does not turn into generated HTML',()=>{
  const html=inline('\u0000inline0\u0000 `x`');
  assert.equal(html,'\u0000inline0\u0000 <code>x</code>');
});
