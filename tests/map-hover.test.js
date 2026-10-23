// tests/map-hover.test.js — 地图标签悬停命中性回归钉。
// 用户反馈（2026-10-23）：鼠标移到地点标签上，标签跳得厉害，点都点不到。
// 根因：.loc/.map-gate 用 transform: translate(-50%,-50%) 居中；全站 hover 的
// `transform: scale(...)` 与 reduced-motion 的 `transform: none` 会覆盖整条 transform，
// 悬停瞬间丢了 translate ⇒ 标签向右下跳半格。这些钉锁住「地图控件只做不位移反馈」。
'use strict';
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const H = require('./harness');
const cases = [];
function test(name, fn) { cases.push([name, fn]); }
const CSS = fs.readFileSync(path.join(H.ROOT, 'styles', 'ui.css'), 'utf8');
// 注释先剥掉再切片：标记词在注释里，直接从注释起始切片会把注释尾部当成规则文本。
const CSSNC = CSS.replace(/\/\*[\s\S]*?\*\//g, '');
const BLOCK = CSSNC.slice(CSSNC.indexOf('button.loc { transition: border-color'));
const FLAT = BLOCK.replace(/\s+/g, ' ');
const CSSFLAT = CSS.replace(/\s+/g, ' ');

test('map-hover: 地图标签 hover/selected/active 一律保留居中 translate，绝不缩放', () => {
  assert.ok(BLOCK.length > 0, '缺「地图标签悬停命中性」段');
  assert.ok(/button\.loc:hover, button\.loc\.selected \{ transform: translate\(-50%, -50%\);/.test(FLAT),
    'loc hover/selected 必须保留 translate(-50%,-50%)');
  assert.ok(/button\.loc:active \{ transform: translate\(-50%, -50%\);/.test(FLAT),
    'loc 按下也不得丢居中');
  assert.ok(/button\.map-gate:hover \{ transform: translate\(-50%, -50%\);/.test(FLAT),
    '校门钮 hover 必须保留居中');
  assert.ok(/button\.map-gate:active \{ transform: translate\(-50%, -50%\);/.test(FLAT),
    '校门钮按下也不得丢居中');
  assert.ok(FLAT.indexOf('scale(') < 0, '地图控件悬停段不得出现 scale（放大=命中区移动）');
  assert.ok(FLAT.indexOf('#') < 0 && !/rgba?\(/.test(FLAT), '悬停段只许 token 色');
});

test('map-hover: 全站 hover 缩放规则必须排除 .loc/.map-gate；reduced-motion 不得 transform:none', () => {
  assert.ok(/button:hover:where\(:not\(:disabled\)\):not\(:active\):not\(\.loc\):not\(\.map-gate\)/.test(CSSFLAT),
    '全局 hover scale 未排除地图控件（source order 一变就会覆盖 translate）');
  assert.ok(/@media \(prefers-reduced-motion: reduce\) \{ button\.loc, button\.map-gate \{ transition: none; \}/.test(CSSFLAT),
    'reduced-motion 下地图控件只关过渡，不能 transform:none（会丢居中）');
  assert.ok(!/button\.loc:hover[^{]*\{[^}]*scale\(1\.16\)/.test(CSSFLAT), '旧的 1.16 倍悬停放大仍在');
  assert.ok(!/\.map-gate:hover[^{]*\{[^}]*scale\(1\.06\)/.test(CSSFLAT), '旧的 1.06 倍校门悬停放大仍在');
});

test('map-hover: 悬停反馈仍在（描边/阴影/亮度/焦点环），不是「什么都不动」', () => {
  assert.ok(/button\.loc:hover, button\.loc\.selected \{/.test(FLAT) &&
    /border-color: var\(--gold\)/.test(FLAT), 'loc 悬停要有描边反馈');
  assert.ok(/box-shadow: 0 0 0 3px var\(--gold\)/.test(FLAT), 'loc 悬停要有焦点环');
  assert.ok(/filter: brightness\(1\.06\)/.test(FLAT), 'loc 悬停要有亮度反馈');
  assert.ok(/button\.loc:focus-visible, button\.map-gate:focus-visible/.test(FLAT),
    '键盘焦点要有可见环');
});

module.exports = { cases };

test('map-hover: 命中区加高到 34px，且仍不引入位移/缩放', () => {
  assert.ok(/button\.loc \{ min-height: 34px; padding: 4px 7px; max-width: 72px; \}/.test(FLAT),
    '地点胶囊命中区应加高到 34px（原 30px 偏窄）');
  assert.ok(/button\.map-gate \{ min-height: 34px; padding: 7px 14px; \}/.test(FLAT),
    '校门钮命中区应加高到 34px');
  assert.ok(FLAT.indexOf('scale(') < 0, '加高段不得夹带 scale');
});

test('map-hover: index.html 样式链接带版本查询串（file:// 防旧 CSS 缓存导致改动不生效）', () => {
  const html = fs.readFileSync(path.join(H.ROOT, 'index.html'), 'utf8');
  assert.ok(/styles\/base\.css\?v=/.test(html), 'base.css 缺缓存版本串');
  assert.ok(/styles\/ui\.css\?v=/.test(html), 'ui.css 缺缓存版本串');
});

test('map-hover: 选中态用 accent 环区分、仍不缩放不位移', () => {
  assert.ok(/button\.loc\.selected \{ transform: translate\(-50%, -50%\); z-index: 6; border-color: var\(--accent\); box-shadow: 0 0 0 3px var\(--accent\)/.test(FLAT),
    '选中态须保留 translate 并用 accent 环，不得回到 scale');
});
