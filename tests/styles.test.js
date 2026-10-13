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

test('styles: 无外部资源引用(file:// 离线可玩；P3d 具名替换——旧「零 url(」放宽为「url 仅仓库相对且落 assets/img/」，禁协议外链与 @import 不变，语义等价强化)', () => {
  ['styles/base.css', 'styles/ui.css'].forEach(f => {
    const css = read(f);
    assert.strictEqual(css.indexOf('@import'), -1);
    assert.ok(!/url\((['"]?)(https?:)?\/\//.test(css), f + ' 禁协议外链 url()');
    (css.match(/url\((['"]?)([^'")]+)\1\)/g) || []).forEach(u =>
      assert.ok(u.indexOf('assets/img/') >= 0, f + ' url() 须落 assets/img/：' + u));
  });
});

test('styles: ui.js 从不写 innerHTML(源码级契约)', () => {
  assert.strictEqual(read('js/ui.js').indexOf('innerHTML'), -1);
});

// U2 流畅度纪律钉：所有 @keyframes 只允许动合成器友好属性（transform/opacity/颜色），
// 禁 filter/box-shadow/width/height/top/left/margin/padding——这些逐帧改触发重排/重绘，
// 是「效果卡顿」的根因（tut-breathe 旧动 box-shadow 即本钉要防的回归）。
test('styles: @keyframes 只动合成器属性（禁 filter/box-shadow/几何重排属性）', () => {
  const css = read('styles/ui.css');
  const BAD = ['filter', 'box-shadow', 'width', 'height', 'top', 'left', 'right',
    'bottom', 'margin', 'padding'];
  let idx = 0, checked = 0;
  while ((idx = css.indexOf('@keyframes', idx)) >= 0) {
    let b = css.indexOf('{', idx), depth = 0, end = b;
    for (; end < css.length; end++) {
      if (css[end] === '{') depth++;
      else if (css[end] === '}') { depth--; if (!depth) break; }
    }
    const block = css.slice(b, end);
    const props = block.match(/([a-z-]+)\s*:/g) || [];
    props.forEach(p => {
      const name = p.replace(/\s*:/, '');
      assert.ok(BAD.indexOf(name) < 0,
        '@keyframes 内禁逐帧改 ' + name + '（合成器属性之外）：' + block.slice(0, 40));
    });
    checked++;
    idx = end;
  }
  assert.ok(checked >= 3, '至少扫到 tut-breathe/flash-in/tier-pulse 等关键帧，实得 ' + checked);
});

test('styles: 顶层 z-index 魔数(30/35/40/42/43/45/46)已迁 --z-* token（Issue 07，组件内层 0-3/4/6 保留裸值不受影响）', () => {
  const css = read('styles/ui.css');
  // 被 A2 迁移的 7 个顶层魔数：迁移后不得再以裸数字出现在任何 z-index: 声明里
  const migrated = [30, 35, 40, 42, 43, 45, 46];
  (css.match(/z-index:\s*([^;}]+)/g) || []).forEach(m => {
    const v = m.replace(/z-index:\s*/, '').trim();
    const num = parseInt(v, 10);
    assert.ok(migrated.indexOf(num) < 0,
      '顶层 z-index 魔数须迁 --z-* token，仍裸写：' + v);
  });
});

test('styles: viewport-fit=cover 须配套 env(safe-area-inset-*) 避让(Issue 08)', () => {
  const html = read('index.html');
  if (html.indexOf('viewport-fit=cover') < 0) return;   // 未声明 cover 则本钉 N/A
  const css = read('styles/ui.css');
  assert.ok(css.indexOf('env(safe-area-inset-') >= 0,
    '声明 viewport-fit=cover 却全库零 safe-area 避让');
});

module.exports = { cases };
