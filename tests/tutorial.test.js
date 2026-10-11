// tests/tutorial.test.js — P3c D2 引导状态机（js/tutorial.js）单测：呈现无关的四件事
// 铁律面：引导态只落 localStorage，绝不入 state/存档；零抽样；localStorage 缺席软失败。
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn) { cases.push([name, fn]); }

function fakeStore(init) {
  const m = Object.assign({}, init || {});
  return { getItem: k => (k in m ? m[k] : null),
           setItem: (k, v) => { m[k] = String(v); },
           removeItem: k => { delete m[k]; },
           _dump: m };
}
function loadTutorial(ls) {
  const c = H.makeContext();
  if (ls !== null) c.localStorage = ls;          // null＝完全不挂 localStorage（无痕环境）
  H.load(c, 'data/config.js');
  H.load(c, 'data/tutorial.js');
  H.load(c, 'js/tutorial.js');
  return { c, T: c.Game.tutorial, K: c.Game.data.tutorial.LS_KEY };
}

test('tutorial: 无记录＝首启(null)；读写四态流转 步号/done/off', () => {
  const ls = fakeStore();
  const { T, K } = loadTutorial(ls);
  assert.strictEqual(T.read(), null, '空键应读作首启 null');
  T.write(3);
  assert.strictEqual(ls._dump[K], '3', '步号按字符串落盘');
  assert.strictEqual(T.read(), 3);
  T.write('done');
  assert.strictEqual(T.read(), 'done');
  T.write('off');
  assert.strictEqual(T.read(), 'off');
});

test('tutorial: 非法值一律回落 null（越界步号/小数/垃圾串不得让引导卡死）', () => {
  ['0', '8', '99', '2.5', 'abc', ''].forEach(raw => {
    const { T } = loadTutorial(fakeStore({ 'ucls:tutorial': raw }));
    assert.strictEqual(T.read(), null, '非法值 ' + JSON.stringify(raw) + ' 应回 null');
  });
});

test('tutorial: localStorage 缺席＝软失败——read 视作 off、write/reset 不抛（零打扰）', () => {
  const { T } = loadTutorial(null);
  assert.strictEqual(T.read(), 'off', '无痕环境视作已跳过');
  assert.doesNotThrow(() => T.write(2));
  assert.doesNotThrow(() => T.reset());
});

test('tutorial: reset 清记录回首启（区别 off——「重看引导」不等同「玩家明确跳过」）', () => {
  const ls = fakeStore({ 'ucls:tutorial': 'off' });
  const { T, K } = loadTutorial(ls);
  assert.strictEqual(T.read(), 'off');
  T.reset();
  assert.ok(!(K in ls._dump), 'reset 应删键而非写 off');
  assert.strictEqual(T.read(), null);
});

test('tutorial: advance 到末步之后写 done，非数字态恒等返回', () => {
  const { T } = loadTutorial(fakeStore());
  assert.strictEqual(T.total(), 7, 'B2 §3 步骤表 7 步');
  assert.strictEqual(T.advance(1), 2);
  assert.strictEqual(T.advance(T.total()), 'done', '末步推进应收尾为 done');
  ['done', 'off', null].forEach(v => assert.strictEqual(T.advance(v), v, '非数字态恒等'));
});

test('tutorial: syncPhase 补位跳号——相别不符的整段越过，不回滚不补弹', () => {
  const { T } = loadTutorial(fakeStore());
  assert.strictEqual(T.syncPhase(1, 'enroll'), 1, 'enroll 相首启不跳');
  assert.strictEqual(T.syncPhase(1, 'plan'), 4, '老档直落 plan ⇒ 越过 enroll 三步到第 4 步');
  assert.strictEqual(T.syncPhase(4, 'plan'), 4, '已对相不动');
  assert.strictEqual(T.syncPhase(7, 'plan'), 'done',
    'plan 相只剩 scene 步时收尾 done（不回滚补弹）');
  assert.strictEqual(T.syncPhase('off', 'plan'), 'off', 'off/done 原样透传');
  assert.strictEqual(T.syncPhase(null, 'plan'), null);
});

test('tutorial: 铁律——模块面零 state 依赖、零抽样入口', () => {
  const src = require('node:fs').readFileSync(
    require('node:path').join(H.ROOT, 'js/tutorial.js'), 'utf8');
  ['Game.rng', 'rngCounter', 'Game.state', 'Math.random', 'Date.now'].forEach(bad =>
    assert.strictEqual(src.indexOf(bad), -1, '引导状态机不得出现 ' + bad));
});

test('tutorial: 数据面契约——每步必有 hook/phase/targetClass/line，phase 三档合法', () => {
  const c = H.makeContext();
  H.load(c, 'data/config.js');
  H.load(c, 'data/tutorial.js');
  const D = c.Game.data.tutorial;
  assert.strictEqual(D.LS_KEY, 'ucls:tutorial', '键名是解耦契约的一部分');
  assert.ok(D.STEPS.length > 0);
  D.STEPS.forEach((s, i) => {
    ['hook', 'phase', 'targetClass', 'line'].forEach(k =>
      assert.ok(typeof s[k] === 'string' && s[k].length > 0, `第${i + 1}步缺字段 ${k}`));
    assert.ok(['enroll', 'plan', 'scene'].indexOf(s.phase) >= 0,
      `第${i + 1}步 phase 非法: ` + s.phase);
  });
});

module.exports = { cases };
