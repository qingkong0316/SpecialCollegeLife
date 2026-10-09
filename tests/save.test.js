// tests/save.test.js
'use strict';
const assert = require('node:assert');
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
  assert.strictEqual(raw.version, 1);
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
  assert.ok(a && a.indexOf('"version":1') >= 0);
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

module.exports = { cases };
