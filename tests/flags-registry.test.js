// tests/flags-registry.test.js — 规范五条 · #3：flag 注册表对账（2026-10-13）
// 契约面（mini-spec §测试）：① when.flags 读到的每个键必须已声明；② 注册表键零重复；
// ③ 每条声明四字段齐备（注册表不得沦为空壳）；④⑤ 引擎拼键/点号面与 pattern/entry 对账。
// 只读断言：不改引擎行为、不做运行时强制（写方校验按拍板口径留 P5）。
'use strict';
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

const DATA = ['data/config.js', 'data/courses.js', 'data/locations.js', 'data/activities.js',
  'data/npcs.js', 'data/events/scripted.js', 'data/events/social.js',
  'data/events/main.js', 'data/events/ambient.js'];
const ENGINE = ['js/state.js', 'js/rng.js', 'js/clock.js', 'js/rules.js', 'js/effects.js', 'js/events.js'];

function loadAll() {
  const c = H.makeContext();
  DATA.concat(ENGINE).concat(['data/flags.js']).forEach(f => H.load(c, f));
  return c;
}
function bare(k) { return k.charAt(0) === '!' ? k.slice(1) : k; }
// vm 沙箱数组与宿主字面量 realm 不同，深比较前按 P0 惯例 JSON 往返到宿主 realm（同 data.test.js:19）
function host(v) { return JSON.parse(JSON.stringify(v)); }
// 读面全集：事件 when.flags + 选项 ch.when.flags（rules.evalWhen 两闸共用同一 flag 空间）
function readKeys(c) {
  const out = new Set();
  c.Game.events.pool().forEach(ev => {
    Object.keys((ev.when || {}).flags || {}).forEach(k => out.add(bare(k)));
    (ev.choices || []).forEach(ch =>
      Object.keys(((ch.when || {}).flags) || {}).forEach(k => out.add(bare(k))));
  });
  return out;
}
// 注释剥离：正则扫的是代码面，注记里的示例不得混进判定（tools/coverage.js 同款处理）
function codeOf(rel) {
  return fs.readFileSync(path.join(H.ROOT, rel), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
}
function engineSources() {
  return fs.readdirSync(path.join(H.ROOT, 'js')).filter(f => f.endsWith('.js'))
    .map(f => [f, codeOf(path.join('js', f))]);
}

test('flags 注册表: when.flags 读取键（事件面+选项面）全部已声明', () => {
  const c = loadAll();
  const reg = c.Game.data.flagRegistry;
  const keys = new Set(reg.entries.map(e => e.key));
  const prefixes = reg.patterns.map(p => p.prefix);
  const reads = readKeys(c);
  assert.ok(reads.size >= 30, '现网读面应有 30 键（club_joined/keyevt_*/knowledge_*/lab_stayed/xm_one_cup_only），实测 ' + reads.size);
  reads.forEach(k => {
    assert.ok(keys.has(k) || prefixes.some(p => k.indexOf(p) === 0),
      'when.flags 读取键未注册：' + k);
  });
});
test('flags 注册表: 键零重复（entries 内 / patterns 内 / entry 不与 pattern 同名）', () => {
  const reg = loadAll().Game.data.flagRegistry;
  const seen = [], dup = [];
  reg.entries.forEach(e => {
    if (seen.indexOf(e.key) >= 0) dup.push(e.key);
    seen.push(e.key);
  });
  assert.deepStrictEqual(dup, [], 'entries 出现重复键');
  const pdup = host(reg.patterns.map(p => p.prefix)
    .filter((p, i, a) => a.indexOf(p) !== i));
  assert.deepStrictEqual(pdup, [], 'patterns 出现重复前缀');
  const clash = host(reg.patterns.map(p => p.prefix).filter(p => seen.indexOf(p) >= 0));
  assert.deepStrictEqual(clash, [], 'pattern 前缀与 entry 键同名（声明面自相矛盾）');
  // 交叉一致性：entries 里的字面量键不得同时被 pattern 前缀覆盖两次以上（keyevt_* 例外，
  // 它们既是 so-keyevt_* 的字面量写点又属命名空间，声明双写是刻意的）。
  const both = host(seen.filter(k => reg.patterns.some(p => k.indexOf(p.prefix) === 0)));
  assert.deepStrictEqual(both.filter(k => k.indexOf('keyevt_') !== 0), [],
    '除 keyevt_* 外不得同时出现在 entries 与 patterns');
});
test('flags 注册表: 每条声明四字段齐备且语义非空（注册表不得沦为键清单）', () => {
  const reg = loadAll().Game.data.flagRegistry;
  const bad = reg.entries.filter(e =>
    !e.key || typeof e.key !== 'string' ||
    !e.writer || !String(e.writer).trim() ||
    !e.reader || !String(e.reader).trim() ||
    !e.note || !String(e.note).trim());
  assert.deepStrictEqual(host(bad.map(e => e.key)), [], '存在缺写方/读方/语义的条目');
  const badP = reg.patterns.filter(p => !p.prefix || !p.writer || !p.reader || !p.note);
  assert.deepStrictEqual(host(badP.map(p => p.prefix)), [], 'pattern 声明缺字段');
  assert.ok(reg.entries.length >= 176,
    'data 侧 flag 字面量 176 键 + 异质键须全量在册，实测 ' + reg.entries.length);
});
test('flags 注册表: 引擎拼键面（state.flags[<前缀>+…] / *_PREFIX 常量）全部有 pattern 声明', () => {
  const reg = loadAll().Game.data.flagRegistry;
  const prefixes = reg.patterns.map(p => p.prefix);
  const found = [];
  engineSources().forEach(([f, src]) => {
    // ① 拼接写入/读取：state.flags['<prefix>' + …]
    [...src.matchAll(/state\.flags\[\s*'([^']+)'\s*\+/g)].forEach(m =>
      found.push([f, m[1]]));
    // ② 命名空间常量：var XXX_PREFIX = '<prefix>'
    [...src.matchAll(/([A-Z][A-Z0-9_]*PREFIX[A-Z0-9_]*)\s*=\s*'([^']+)'/g)].forEach(m =>
      found.push([f, m[2]]));
    // ③ flag 前缀计数面（只在真的遍历 state.flags 的文件里认）：
    //    Object.keys(state.flags)…f.indexOf('<prefix>') === 0
    if (/Object\.keys\(\s*state\.flags/.test(src))
      [...src.matchAll(/indexOf\(\s*'([^']+)'\s*\)\s*===\s*0/g)].forEach(m =>
        found.push([f, m[1]]));
  });
  found.forEach(([f, p]) => assert.ok(prefixes.indexOf(p) >= 0,
    '引擎动态族前缀未注册：' + f + ' → ' + p));
  // 现网确有这些面（正则失效即本钉红，防止测试自己变成空跑）
  const ps = found.map(x => x[1]);
  ['keyevt_', 'broke_promise_', 'ident_', 'candid_'].forEach(p =>
    assert.ok(ps.indexOf(p) >= 0, '引擎面扫描漏掉已知前缀：' + p + '（正则或源码改动，需同步）'));
});
test('flags 注册表: 引擎点号面键（state.flags.<k>）∈ entries，异质键如实在册', () => {
  const reg = loadAll().Game.data.flagRegistry;
  const keys = new Set(reg.entries.map(e => e.key));
  const dotted = [];
  engineSources().forEach(([f, src]) => {
    [...src.matchAll(/state\.flags\.([A-Za-z_][A-Za-z0-9_]*)/g)].forEach(m =>
      dotted.push([f, m[1]]));
  });
  assert.ok(dotted.length > 0, '点号面正则须有命中（现网 ui.js 走 state.flags.ui）');
  dotted.forEach(([f, k]) => assert.ok(keys.has(k),
    '引擎点号面 flag 键未注册：' + f + ' → state.flags.' + k));
});

module.exports = { cases };
