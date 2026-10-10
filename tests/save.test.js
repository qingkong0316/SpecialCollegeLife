// tests/save.test.js
'use strict';
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

// 照抄 main.test 的清单(P2 全引擎含 rules/effects/events,刻意不装 data/events/*)
// 并在 main 之前加 save——与 index.html 接线序一致。
function loadSv() {
  const c = H.makeContext();
  ['data/config.js','data/courses.js','data/locations.js','data/activities.js',
   'js/state.js','js/rng.js','js/clock.js','js/content.js','js/schedule.js','js/map.js',
   'js/economy.js','js/fatigue.js','js/activities.js',
   'js/rules.js','js/effects.js','js/events.js',
   'js/save.js','js/main.js'].forEach(f => H.load(c, f));
  return c;
}

function fakeStore() {
  const m = {};
  return { getItem: k => (k in m ? m[k] : null),
           setItem: (k, v) => { m[k] = String(v); },
           removeItem: k => { delete m[k]; },
           _dump: m };
}
test('save: round-trip 等价+版本包裹', () => {
  const c = loadSv(); c.localStorage = fakeStore();
  const s = c.Game.state.createInitialState(3);
  s.resources.money = 1234; s.flags.t = true;
  assert.strictEqual(c.Game.save.save(s), true);
  const raw = JSON.parse(c.localStorage._dump['ucls:save:v1']);
  assert.strictEqual(raw.version, 2);
  const t = c.Game.save.load();
  assert.strictEqual(JSON.stringify(t.resources), JSON.stringify(s.resources));
  assert.strictEqual(t.flags.t, true);
});
test('save: vm 无 localStorage → save 返回 false,load 返回 null(软失败)', () => {
  const c = loadSv();
  assert.strictEqual(c.Game.save.save(c.Game.state.createInitialState(1)), false);
  assert.strictEqual(c.Game.save.load(), null);
  assert.strictEqual(c.Game.save.has(), false);
});
test('save: 版本不符 → null(迁移钩子位)', () => {
  const c = loadSv(); c.localStorage = fakeStore();
  c.localStorage.setItem('ucls:save:v1', JSON.stringify({ version: 99, state: {} }));
  assert.strictEqual(c.Game.save.load(), null);
});
test('save: version:1 旧档拒读不迁移(D-P3a-15：SAVE_VERSION 1→2)', () => {
  const c = loadSv(); c.localStorage = fakeStore();
  c.localStorage.setItem('ucls:save:v1', JSON.stringify({ version: 1, state: { week: 1 } }));
  assert.strictEqual(c.Game.save.load(), null, '旧档必须整单拒绝，load 返回 null');
});
test('save: clear/has 行为', () => {
  const c = loadSv(); c.localStorage = fakeStore();
  const s = c.Game.state.createInitialState(2);
  c.Game.save.save(s);
  assert.strictEqual(c.Game.save.has(), true);
  c.Game.save.clear();
  assert.strictEqual(c.Game.save.has(), false);
});
test('save: 跨周自动存(main.step 挂点)+byte-stable(D-P2-10)', () => {
  const c = loadSv(); c.localStorage = fakeStore();
  const s = c.Game.state.createInitialState(4);
  s.day = 7; s.slot = 3; s.history.push({ category: 'vacant' });
  const rep = {};
  c.Game.main.step(s, rep);                                // 跨周
  const a = c.localStorage._dump['ucls:save:v1'];
  c.Game.main.step(s, rep);                                // 不跨周的下一步
  const b = c.localStorage._dump['ucls:save:v1'];
  assert.ok(a && a.indexOf('"version":2') >= 0);
  assert.ok(b.indexOf('"savedAt"') < 0, '不写时钟,byte-stable');
});
test('save: 决定论——存→读→续跑 20 段 与 不中断跑逐位一致', () => {
  function run(midSave) {
    const c = loadSv(); c.localStorage = fakeStore();
    const s = c.Game.state.createInitialState(11);
    for (var i = 0; i < 10; i++) c.Game.main.step(s, {});
    let live = s;
    if (midSave) { c.Game.save.save(s); live = c.Game.save.load(); }
    for (var j = 0; j < 20; j++) c.Game.main.step(live, {});
    return JSON.stringify(live);
  }
  assert.strictEqual(run(false), run(true));
});

// ---- Task 9 修复环第 1 轮 ----
test('save: setItem 抛错(配额/隐私模式)→ save/auto 返回 false 不抛', () => {
  const c = loadSv();
  const st = fakeStore();
  st.setItem = () => { throw new Error('QuotaExceededError'); };
  c.localStorage = st;
  const s = c.Game.state.createInitialState(3);
  assert.doesNotThrow(() => c.Game.save.save(s));
  assert.strictEqual(c.Game.save.save(s), false);
  assert.strictEqual(c.Game.save.auto(s), false);
});
test('save: getItem 抛读错 → load 返回 null、has 返回 false,不抛', () => {
  const c = loadSv();
  const st = fakeStore();
  st.getItem = () => { throw new Error('SecurityError'); };
  c.localStorage = st;
  assert.strictEqual(c.Game.save.load(), null);
  assert.strictEqual(c.Game.save.has(), false);
});
test('save: byte-stable 真钉——同一 state 连存两次 dump 逐字节全等', () => {
  const c = loadSv(); c.localStorage = fakeStore();
  const s = c.Game.state.createInitialState(5);
  assert.strictEqual(c.Game.save.save(s), true);
  const a = c.localStorage._dump['ucls:save:v1'];
  assert.strictEqual(c.Game.save.save(s), true);
  const b = c.localStorage._dump['ucls:save:v1'];
  assert.strictEqual(a, b, '两次 stringify 必须逐字节一致(无时钟/随机内嵌)');
});
test('save: 源码级契约——save.js 无 Date.now/Math.random/new Date(照 styles.test 风格)', () => {
  const src = fs.readFileSync(path.join(H.ROOT, 'js/save.js'), 'utf8');
  assert.ok(!/Date\.now|Math\.random|new Date/.test(src),
    'save.js 序列化路径不得引用时钟或随机源(D-P2-10 byte-stable 根因)');
});
test('save: 在场+无 localStorage+step 跨周 → 不抛(Task 8 try/catch auto 静默行为钉)', () => {
  const c = loadSv();                                  // 刻意不挂 fakeStore
  const s = c.Game.state.createInitialState(6);
  s.day = 7; s.slot = 3;                               // 黄金段末步:这一步必跨周
  assert.doesNotThrow(() => c.Game.main.step(s, {}));
  assert.strictEqual(s.week, 2);                        // 跨周确实发生了
});

module.exports = { cases };
