// tests/p2-integration.test.js — Task 11：P2 三条总验收（全链决定论硬化钉死闸）
// 装载清单以 index.html 的 src 顺序为权威（ui.js 属 DOM 面不进 vm，刻意不装；
// checker.js 不在 index.html——tools/checker.html 的壳侧资产，第 1 条要把
// "数据面+引擎面同屏"的 checkAll 零 error 作前置断言，故文件内追加）。
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

function loadFull() {
  const c = H.makeContext();
  ['data/config.js','data/courses.js','data/locations.js','data/activities.js',
   'data/events/scripted.js','data/events/main.js','data/events/ambient.js',
   'js/state.js','js/rng.js','js/clock.js','js/content.js','js/schedule.js','js/map.js',
   'js/economy.js','js/fatigue.js','js/activities.js','js/dialogue.js',
   'js/rules.js','js/effects.js','js/events.js','js/scenes.js','js/save.js','js/main.js',
   'js/checker.js'].forEach(f => H.load(c, f));
  return c;
}
// 同 save.test 的 fake 形制（文件自带，不动 harness/run）。
function fakeStore() {
  const m = {};
  return { getItem: k => (k in m ? m[k] : null),
           setItem: (k, v) => { m[k] = String(v); },
           removeItem: k => { delete m[k]; },
           _dump: m };
}
// checker 的 world 形制同 checker.test（locations 数组 → id 索引）。
function worldOf(c) {
  const locations = {}, activities = {};
  c.Game.data.locations.forEach(l => { locations[l.id] = l; });
  c.Game.data.activities.forEach(a => { activities[a.id] = a; });
  return { locations, activities };
}
// pre-flight #7 语义：step **不自动抽事件**——抽取只发生在调用方显式 pick。
// 测试驱动 = events-e2e persona 式：空闲段先 pick 再 applyChoice(0)，随后 step 结算。
// 上课段跳过 pick（"事件只经空闲段触发，不额外记段"的既有账目口径）。
function driveStep(c, s) {
  const slotName = c.Game.clock.slotName(s);
  if (!c.Game.schedule.isOccupiedByCourse(s, s.day, slotName)) {
    const ev = c.Game.scenes.pick(s, slotName);
    if (ev) c.Game.scenes.applyChoice(s, ev, 0);
  }
  c.Game.main.step(s, {});
}
function driveSemester(c, s) {
  while (!s.ended) driveStep(c, s);
  return s;
}
function clearEventPools(c) {
  c.Game.data.scripted = []; c.Game.data.eventsMain = []; c.Game.data.ambient = [];
}

test('P2: 引擎全链 504 段(带 fixture 事件池)与空池恒等除事件字段', () => {
  const c = loadFull();
  // 前置硬钉(数据面+引擎面同屏)：现网三池经真引擎全清单 checkAll 零 error。
  const errs = c.Game.checker.checkAll(c.Game.events.pool(), worldOf(c));
  assert.deepStrictEqual(JSON.parse(JSON.stringify(errs)), [], JSON.stringify(errs));
  // 周初必发注入形状直钉 eventQueue(Task8 交接 §6-3)：全新 state 首个 step
  // (未经 pick)后 mn-001 ∈ eventQueue——seed 只排队不兑现、不烧 rng。
  const seed = c.Game.state.createInitialState(77);
  c.Game.main.step(seed, {});
  assert.ok(seed.eventQueue.indexOf('mn-001') >= 0,
            'week1 首个 step 后 mn-001 应已注入 eventQueue');
  assert.strictEqual(seed.rngCounter, 0, 'seedMainline 只排队，非 ambient 通道零烧 rng');

  // 带数据全链：显式 persona 式 pick/applyChoice 驱动(step 不自动抽事件)。
  const a = driveSemester(c, c.Game.state.createInitialState(77));
  // 空池对照：同一驱动循环，事件字段外账面恒等。
  const c2 = loadFull();
  clearEventPools(c2);
  const b = driveSemester(c2, c2.Game.state.createInitialState(77));
  assert.strictEqual(a.settledCount, 504);
  assert.strictEqual(a.history.length, 504);
  assert.strictEqual(b.settledCount, 504);
  assert.strictEqual(b.consumedEvents.length, 0, '空池不得有任何事件消费');
  assert.strictEqual(b.eventQueue.length, 0, '空池 seed 零注入(恒等面)');
  assert.ok(a.consumedEvents.length > 0, '引擎池在长程里确有消费(数据驱动,非引擎自动抽)');
  // once 恰好消费一次(Task7 消费链集成面)：学期内 mn-001 计 1 次、不残留队列、不复注。
  assert.strictEqual(a.consumedEvents.filter(x => x === 'mn-001').length, 1,
                     '整学期 mn-001 应恰好消费一次,实得 ' +
                     JSON.stringify(a.consumedEvents));
  assert.strictEqual(a.eventQueue.indexOf('mn-001'), -1);
});

test('P2: 空池空转零随机消耗(挂点恒等,P0 面)', () => {
  const c = loadFull();
  clearEventPools(c);
  const s = c.Game.state.createInitialState(5);
  for (var i = 0; i < 60; i++) c.Game.main.step(s, {});   // step-only：不经 pick(生产语义)
  assert.strictEqual(s.rngCounter, 0,
    '非 ambient 通道(seed/onWeekEnd/账目挂点)端到端零烧 rng');
});

test('P2: save→load→续跑整学期 与 连续整学期 逐位一致(全链决定论)', () => {
  // 数据面：清空 scripted/eventsMain，注入一条 golden ambient——整学期恰在
  // 首个黄金段抽样兑现一次(ambientPick 烧 rng、onSettle 写 recentEvents/
  // consumedEvents/weekAmbientCount)，令 rngCounter 与事件治理字段都进入存档面。
  function loadPatched() {
    const c = loadFull();
    clearEventPools(c);
    c.Game.data.ambient = [{ id: 'iamb', layer: 'ambient', when: { slot: ['golden'] },
                             weight: 1, scene: { lines: ['x', 'y'] },
                             choices: [{ text: 'ok', reply: { lines: ['一', '二'] }, effects: [] }] }];
    return c;
  }
  // 段 1–100：ctx1 跑 → save 进共享 fakeStore；新 ctx2 load 续跑到 504。
  const store = fakeStore();
  const c1 = loadPatched(); c1.localStorage = store;
  const s1 = c1.Game.state.createInitialState(900);
  for (var n = 0; n < 100; n++) driveStep(c1, s1);
  assert.strictEqual(c1.Game.save.save(s1), true);
  const c2 = loadPatched(); c2.localStorage = store;
  const s2 = c2.Game.save.load();
  assert.ok(s2, 'load 应取回第 100 段态');
  assert.strictEqual(s2.settledCount, 100);
  driveSemester(c2, s2);
  // 对照局：ctx3 不间断跑到 504(独立 store，auto 写盘不扰续跑局)。
  const c3 = loadPatched(); c3.localStorage = fakeStore();
  const s3 = driveSemester(c3, c3.Game.state.createInitialState(900));
  // 终态深比较：state 纯 JSON，跨 vm ctx 经 JSON round-trip 后整对象可比
  // (函数不随 state 走，deepStrictEqual 不受 ctx 原型分裂影响)。
  assert.strictEqual(s2.settledCount, 504);
  assert.strictEqual(s3.settledCount, 504);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(s2)), JSON.parse(JSON.stringify(s3)));
  // 关键标量/数组单列对账(失败时定位面)。
  assert.strictEqual(s2.history.length, s3.history.length);
  assert.strictEqual(s2.rngCounter, s3.rngCounter);
  assert.ok(s2.rngCounter > 0, 'ambient 抽样确已发生(rngCounter 随存档走)');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(s2.consumedEvents)),
                         JSON.parse(JSON.stringify(s3.consumedEvents)));
});

module.exports = { cases };
