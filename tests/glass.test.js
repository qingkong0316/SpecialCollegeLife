// tests/glass.test.js — 毛玻璃质感契约（2026-10-23 用户指令：对话框透明毛玻璃 + 细节美化）
// 钉四件事：
//   ① token 在场且 alpha 有下限（浅/深两主题）——玻璃不是「越透越高级」；
//   ② 最坏背景（纯黑/纯白）合成后，--fg/--muted 仍过 WCAG AA 4.5:1；
//   ③ blur 只在精确指针媒体查询内，且只给局部浮层（全屏浮层不 blur）；
//   ④ 高对比/降透明系统偏好回退实底。
'use strict';
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const H = require('./harness');
const cases = [];
function test(name, fn) { cases.push([name, fn]); }
function read(rel) { return fs.readFileSync(path.join(H.ROOT, rel), 'utf8'); }
function blockOf(css, sel) {
  const m = new RegExp(sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{').exec(css);
  assert.ok(m, '缺规则块：' + sel);
  const open = m.index + m[0].length - 1;
  let depth = 0, end = open;
  for (; end < css.length; end++) {
    if (css[end] === '{') depth++;
    else if (css[end] === '}') { depth--; if (!depth) break; }
  }
  assert.ok(end > open, '规则块不完整：' + sel);
  return css.slice(open + 1, end).replace(/\/\*[\s\S]*?\*\//g, '');
}
function declOf(block, token) {
  const m = block.match(new RegExp('(^|[;\\s])' + token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    + '\\s*:\\s*([^;]+);'));
  return m ? m[2].trim() : null;
}
function rgbaOf(v) {
  const m = /rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([0-9.]+)\s*\)/.exec(v || '');
  assert.ok(m, '不是 rgba()：' + v);
  return { rgb: [Number(m[1]), Number(m[2]), Number(m[3])], a: Number(m[4]) };
}
function alphaOf(v) { return rgbaOf(v).a; }
function rgbOf(hex) {
  const h = hex.replace('#', '');
  assert.ok(/^[0-9a-fA-F]{6}$/.test(h), '非 6 位十六进制：' + hex);
  return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
}
function lum(rgb) {
  return rgb.reduce((sum, c, i) => {
    const v = c / 255;
    return sum + [0.2126, 0.7152, 0.0722][i] * (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  }, 0);
}
function contrast(a, b) {
  const la = lum(a), lb = lum(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
function over(glass, alpha, backdrop) {
  return glass.map((c, i) => Math.round(alpha * c + (1 - alpha) * backdrop[i]));
}

test('glass token：浅/深主题俱在场，tint alpha 有下限，filter 落在 8–14px', () => {
  const css = read('styles/base.css');
  const light = blockOf(css, ':root');
  const dark = blockOf(css, 'body.theme-dark');
  [['浅主题', light, 0.82, 0.90], ['深主题', dark, 0.84, 0.90]].forEach(row => {
    const label = row[0], block = row[1];
    const tint = declOf(block, '--glass-tint');
    const strong = declOf(block, '--glass-tint-strong');
    assert.ok(tint && strong, label + ' 缺 --glass-tint/--glass-tint-strong');
    assert.ok(alphaOf(tint) >= row[2], label + ' tint alpha 低于下限 ' + row[2] + '：' + tint);
    assert.ok(alphaOf(strong) >= row[3], label + ' strong alpha 低于下限 ' + row[3] + '：' + strong);
    ['--glass-line', '--glass-edge', '--glass-shadow', '--glass-filter', '--glass-sheen']
      .forEach(t => assert.ok(declOf(block, t), label + ' 缺 ' + t));
    const filter = declOf(block, '--glass-filter');
    const blur = /blur\((\d+)px\)/.exec(filter || '');
    assert.ok(blur, label + ' --glass-filter 缺 blur：' + filter);
    const px = Number(blur[1]);
    assert.ok(px >= 8 && px <= 14, label + ' blur 须落在 8–14px，实得 ' + px);
    assert.ok((declOf(block, '--glass-sheen') || '').indexOf('linear-gradient') >= 0,
      label + ' sheen 须是渐变高光');
  });
});

test('glass 可读性：最坏背景（纯黑/纯白）合成后 --fg/--muted 均过 AA 4.5', () => {
  const css = read('styles/base.css');
  const light = blockOf(css, ':root');
  const dark = blockOf(css, 'body.theme-dark');
  const black = [0, 0, 0], white = [255, 255, 255];
  // 浅主题正文压在 tint 上（对白框只放 --fg）：最坏背景纯黑。
  // 浅主题次要小字压 strong tint：最坏背景纯黑。
  // 深主题正文压 tint、次要小字压 strong：最坏背景纯白。
  const rows = [
    ['浅主题 --fg × tint / 纯黑', rgbOf(declOf(light, '--fg')),
      rgbaOf(declOf(light, '--glass-tint')), black],
    ['浅主题 --muted × strong / 纯黑', rgbOf(declOf(light, '--muted')),
      rgbaOf(declOf(light, '--glass-tint-strong')), black],
    ['深主题 --fg × tint / 纯白', rgbOf(declOf(dark, '--fg')),
      rgbaOf(declOf(dark, '--glass-tint')), white],
    ['深主题 --muted × strong / 纯白', rgbOf(declOf(dark, '--muted')),
      rgbaOf(declOf(dark, '--glass-tint-strong')), white]
  ];
  rows.forEach(row => {
    const ratio = contrast(row[1], over(row[2].rgb, row[2].a, row[3]));
    assert.ok(ratio >= 4.5, row[0] + ' 合成对比度仅 ' + ratio.toFixed(2) + '（<4.5 AA）');
  });
});

test('glass 降级：高对比/降透明偏好退回 --panel 实底并关 blur/sheen', () => {
  const css = read('styles/base.css');
  const m = /@media\s*\(prefers-contrast:\s*more\)\s*,\s*\(prefers-reduced-transparency:\s*reduce\)\s*\{/.exec(css);
  assert.ok(m, '缺 prefers-contrast/prefers-reduced-transparency 回退媒体查询');
  const open = m.index + m[0].length - 1;
  let depth = 0, end = open;
  for (; end < css.length; end++) {
    if (css[end] === '{') depth++;
    else if (css[end] === '}') { depth--; if (!depth) break; }
  }
  const block = css.slice(open + 1, end).replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(/--glass-tint\s*:\s*var\(--panel\)/.test(block), '回退时 tint 须换 --panel');
  assert.ok(/--glass-tint-strong\s*:\s*var\(--panel\)/.test(block), '回退时 strong tint 须换 --panel');
  assert.ok(/--glass-filter\s*:\s*none/.test(block), '回退时须关 --glass-filter');
  assert.ok(/--glass-sheen\s*:\s*none/.test(block), '回退时须撤 sheen');
});

test('glass 表面：对白/选项/地点卡/设置/全屏浮层/提示都有玻璃 token', () => {
  const css = read('styles/ui.css');
  function rulesOf(sel) {
    // 行首边界：避免 `.scene-lines` 误吃 `body.theme-dark .scene-lines { ... }` 的后缀。
    const re = new RegExp('(?:^|[}\\n])\\s*' + sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      + '\\s*\\{([^}]*)\\}', 'g');
    const out = [];
    for (let m; (m = re.exec(css));) out.push(m[1]);
    assert.ok(out.length, '缺规则：' + sel);
    return out;
  }
  function rule(sel) { return rulesOf(sel).pop(); }   // 同名规则取最后一条（后写覆盖前写）
  const lines = rule('.scene-lines');
  assert.ok(/background-color:\s*var\(--glass-tint\)/.test(lines), '.scene-lines 须用 tint');
  assert.ok(/background-image:\s*var\(--glass-sheen\)/.test(lines), '.scene-lines 须有 sheen');
  assert.ok(/border:\s*1px solid var\(--glass-line\)/.test(lines), '.scene-lines 须用发丝玻璃边');
  assert.ok(/inset 0 1px 0 var\(--glass-edge\)/.test(lines), '.scene-lines 须有顶部高光');
  const choice = rule('.scene .choices button');
  assert.ok(/background-color:\s*var\(--glass-tint\)/.test(choice), '选项须用 tint');
  assert.ok(/background-image:\s*var\(--glass-sheen\)/.test(choice), '选项须有 sheen');
  assert.ok(/background-blend-mode:\s*normal/.test(choice), '选项须脱离纸纹 multiply（纸纹不透明）');
  assert.ok(/border:\s*1px solid var\(--glass-line\)/.test(choice), '选项须用发丝玻璃边');
  ['.loc-card', '.settings-sheet', '.notebook', '.timetable', '.skill-tree',
   '.tut-bubble', '.clue-toast', '.arrival-pick-hint'].forEach(sel => {
    const r = rule(sel);
    assert.ok(/background-color:\s*var\(--glass-tint-strong\)/.test(r),
      sel + ' 须用 strong tint（含次要小字/大面积阅读）');
    assert.ok(/background-image:\s*var\(--glass-sheen\)/.test(r), sel + ' 须有 sheen');
  });
  const darkLines = rule('body.theme-dark .scene-lines');
  assert.ok(/background-color:\s*var\(--glass-tint\)/.test(darkLines), '深主题对白框须换深 tint');
  assert.ok(/color:\s*var\(--fg\)/.test(darkLines), '深主题对白框文字须走主题 --fg');
});

test('glass blur 纪律：只在精确指针媒体查询，且只给局部浮层', () => {
  const css = read('styles/ui.css').replace(/\/\*[\s\S]*?\*\//g, '');
  // 找含 --glass-filter 的 hover:hover 媒体块。
  let at = 0, found = null;
  while ((at = css.indexOf('@media', at)) >= 0) {
    const b = css.indexOf('{', at);
    if (b < 0) break;
    let depth = 0, end = b;
    for (; end < css.length; end++) {
      if (css[end] === '{') depth++;
      else if (css[end] === '}') { depth--; if (!depth) break; }
    }
    const cond = css.slice(at, b), body = css.slice(b + 1, end);
    if (/hover\s*:\s*hover/.test(cond) && body.indexOf('var(--glass-filter)') >= 0) {
      found = { cond: cond, body: body };
      break;
    }
    at = end;
  }
  assert.ok(found, '缺含 --glass-filter 的精确指针媒体块');
  ['.scene-lines', '.scene .choices button', '.tut-bubble', '.clue-toast',
   '.settings-sheet', '.arrival-pick-hint'].forEach(sel =>
    assert.ok(found.body.indexOf(sel) >= 0, 'blur 组缺 ' + sel));
  ['.notebook', '.timetable', '.skill-tree', '.loc-card'].forEach(sel =>
    assert.ok(found.body.indexOf(sel) < 0, '大面积/已虚化表面不得叠 blur：' + sel));
});

test('glass 细节：选区与滚动条走 token、浮层滚动链隔离', () => {
  const base = read('styles/base.css');
  assert.ok(/::selection\s*\{[^}]*var\(--accent\)[^}]*var\(--on-accent\)/.test(base),
    '::selection 须用 accent/on-accent 配对');
  const ui = read('styles/ui.css');
  assert.ok(/scrollbar-color:\s*var\(--off\)\s+transparent/.test(ui), '滚动条颜色须走 token');
  assert.ok(/overscroll-behavior:\s*contain/.test(ui), '浮层滚动须阻断滚动链');
  assert.ok(/\.stat-card\s*\{[^}]*background-image:\s*var\(--glass-sheen\)/.test(ui),
    '资源卡须有同一套玻璃微光');
});

module.exports = { cases };
