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

test('styles: viewport-fit=cover 须配套 env(safe-area-inset-*) 避让——#app/.settle-flash/.hud 字面钉死(Issue 08, A3 收紧)', () => {
  const html = read('index.html');
  if (html.indexOf('viewport-fit=cover') < 0) return;   // 未声明 cover 则本钉 N/A
  // 保底 presence 语义保留（旧钉所断），再升级为逐处字面：presence 只能证明「全库有一处」，
  // 证明不了 #app/结算条/HUD 这三个真正被刘海与 Home 条压住的部位各自是否避让。
  const raw = read('styles/ui.css');
  assert.ok(raw.indexOf('env(safe-area-inset-') >= 0,
    '声明 viewport-fit=cover 却全库零 safe-area 避让');
  // CSS 折行属排版细节非语义：连续空白压成单空格后做精确字面 indexOf，
  // 不引入大括号配平/规则顺序等全文件结构假设。
  const css = raw.replace(/\s+/g, ' ');
  assert.ok(css.indexOf('calc(12px + env(safe-area-inset-top))') >= 0,
    '#app padding 缺 calc(12px + env(safe-area-inset-top))');
  assert.ok(css.indexOf('calc(78px + env(safe-area-inset-bottom))') >= 0,
    '.settle-flash bottom 缺 calc(78px + env(safe-area-inset-bottom))');
  // .hud 吸顶容器避让：top 让开刘海，或负边距随 env 放大（二者至少其一须在）
  assert.ok(css.indexOf('top: env(safe-area-inset-top)') >= 0 ||
    css.indexOf('margin: calc(-12px - env(safe-area-inset-top))') >= 0,
    '.hud 吸顶容器缺 safe-area 避让（top: env(safe-area-inset-top) 与 calc 负边距至少其一在场）');
});

test('styles: backdrop-filter 只允许出现在 @media (hover:hover) 内(Issue 10/U2 纪律)', () => {
  // 注释里的属性名不是声明，先剥掉；再按大括号配平求出每个 @media 的区间与条件前言。
  const css = read('styles/ui.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const medias = [];
  let at = 0;
  while ((at = css.indexOf('@media', at)) >= 0) {
    const b = css.indexOf('{', at);
    if (b < 0) break;
    let depth = 0, end = b;
    for (; end < css.length; end++) {
      if (css[end] === '{') depth++;
      else if (css[end] === '}') { depth--; if (!depth) break; }
    }
    medias.push({ cond: css.slice(at, b), from: b, to: end });
    at = end;
  }
  const hits = [];
  const re = /backdrop-filter\s*:/g;                    // 只数真声明
  for (let m; (m = re.exec(css));) hits.push(m.index);
  hits.forEach(pos => {
    const inHover = medias.some(x => pos > x.from && pos < x.to &&
      /hover\s*:\s*hover/.test(x.cond));
    assert.ok(inHover,
      '基础规则区不得出现 backdrop-filter（手机 GPU 逐帧重高斯），须收进 hover:hover 媒体查询：'
        + css.slice(pos, pos + 34));
  });
  assert.ok(hits.length >= 2,
    '桌面 blur 不得靠「全删声明」绕过本钉，title-card/loc-modal 两处须仍在场，实得 ' + hits.length);
});

test('styles: 按钮四态在场——hover/active/focus-visible(Issue 06)', () => {
  const css = read('styles/ui.css');
  assert.ok(/button:hover/.test(css), '缺 button:hover');
  assert.ok(/button:active/.test(css), '缺 button:active');
  assert.ok(/button:focus-visible/.test(css), '缺 button:focus-visible');
});

module.exports = { cases };
