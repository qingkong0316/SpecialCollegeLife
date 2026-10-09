// tests/styles.test.js — 静态文件契约:存在性、viewport、触控尺寸、无 url() 外链
'use strict';
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }
function read(rel) { return fs.readFileSync(path.join(H.ROOT, rel), 'utf8'); }

test('styles: base.css 与 ui.css 存在且被 index.html 引用', () => {
  assert.ok(read('styles/base.css').length > 0);
  const css = read('styles/ui.css');
  assert.ok(css.length > 0);
  const html = read('index.html');
  assert.ok(html.indexOf('styles/base.css') >= 0 && html.indexOf('styles/ui.css') >= 0);
});

test('styles: 移动端优先——viewport meta + 触控目标 >=44px + 抽屉/单列断言', () => {
  assert.ok(read('index.html').indexOf('viewport') >= 0);
  const css = read('styles/ui.css');
  assert.ok(/min-height:\s*44px/.test(css), '按钮触控尺寸 44px 规则缺失');
  assert.ok(/\.off\s*\{\s*display:\s*none/.test(css), '.off 隐藏规则缺失');
});

test('styles: 无外部资源引用(file:// 离线可玩)', () => {
  ['styles/base.css', 'styles/ui.css'].forEach(f => {
    assert.strictEqual(read(f).indexOf('@import'), -1);
    assert.strictEqual(read(f).indexOf('url('), -1);
  });
});

test('styles: ui.js 从不写 innerHTML(源码级契约)', () => {
  assert.strictEqual(read('js/ui.js').indexOf('innerHTML'), -1);
});

module.exports = { cases };
