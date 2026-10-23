// tests/ui-assets.test.js — UI 贴图资产存在性与形制（按钮底纹 + 11 宫格图标 + 手机/设置）
// 目的：贴图是二进制资产，文本钉管不到；这里至少钉住「文件在、是 PNG、尺寸对、不是 0 字节」，
// 防止哪天清理 assets 时把按钮底纹/图标删掉而全站静默回退成纯色。
'use strict';
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const H = require('./harness');
const cases = [];
function test(name, fn) { cases.push([name, fn]); }

const ICONS = ['study', 'clue', 'timetable', 'notebook', 'skills', 'relations',
  'week', 'plan', 'gallery', 'ledger', 'help', 'phone', 'settings'];
const DIR = path.join(H.ROOT, 'assets', 'img', 'ui');

function readPng(file) {
  const b = fs.readFileSync(file);
  assert.ok(b.length > 1024, file + ' 太小（可能不是真图）: ' + b.length);
  assert.strictEqual(b.slice(0, 8).toString('hex'), '89504e470d0a1a0a', file + ' 不是 PNG');
  // IHDR: 8 signature + 4 len + 4 type + 4 w + 4 h
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), size: b.length };
}

test('assets: 按钮底纹 btn-paper.png 存在、是 PNG、非空', () => {
  const f = path.join(DIR, 'btn-paper.png');
  assert.ok(fs.existsSync(f), '缺按钮底纹 assets/img/ui/btn-paper.png（全站按钮会变纯色）');
  const m = readPng(f);
  assert.ok(m.w >= 512 && m.h >= 256, '底纹尺寸过小: ' + m.w + 'x' + m.h);
});

test('assets: 13 枚宫格/入口图标齐全且是方形 PNG（缺失会静默回退文字，必须在测试里红）', () => {
  ICONS.forEach(k => {
    const f = path.join(DIR, 'icon-' + k + '.png');
    assert.ok(fs.existsSync(f), '缺图标 assets/img/ui/icon-' + k + '.png');
    const m = readPng(f);
    assert.strictEqual(m.w, m.h, 'icon-' + k + ' 非方形: ' + m.w + 'x' + m.h);
    assert.ok(m.w >= 256, 'icon-' + k + ' 太小: ' + m.w);
  });
});

test('assets: UI 目录不夹带 vibe_images 原图/水印版（入库只收裁切后的成品）', () => {
  const files = fs.readdirSync(DIR);
  assert.strictEqual(files.filter(f => /_\d{13}_/.test(f)).length, 0,
    'UI 目录混入了生成原图（带时间戳后缀）；只收裁切后的 icon-*.png / btn-paper.png');
  assert.ok(files.indexOf('btn-paper.png') >= 0);
});

module.exports = { cases };

test('assets: 按钮纸纹在 CSS 里接线（裸 button + 带 class 的按钮都要吃到）', () => {
  const css = fs.readFileSync(path.join(H.ROOT, 'styles', 'ui.css'), 'utf8');
  assert.ok(/--btn-paper:\s*url\("\.\.\/assets\/img\/ui\/btn-paper\.png"\)/.test(css),
    '缺 --btn-paper 变量（路径必须是 styles/ 相对的 ../assets/img/ui/btn-paper.png）');
  assert.ok(/button\s*\{[^}]*background-image:\s*var\(--btn-paper\)/.test(css),
    '裸 button 未接纸纹');
  assert.ok(/button\[class\]\s*\{[^}]*background-image:\s*var\(--btn-paper\)/.test(css),
    '带 class 的按钮（app-tile/advance/choice…）未接纸纹（background 简写会盖掉裸选择器）');
});
