// tests/status.test.js — polish-loop 状态效果机制（effects 原子 + 每日消退 + state 基线 + 复放不变）
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

function loadSt() {
  const c = H.makeContext();
  ['data/config.js','data/courses.js','data/locations.js','data/activities.js',
   'data/events/scripted.js','data/npcs.js','data/events/ambient.js',
   'js/state.js','js/rng.js','js/clock.js','js/content.js','js/schedule.js','js/map.js',
   'js/economy.js','js/fatigue.js','js/activities.js','js/dialogue.js','js/rules.js',
   'js/effects.js','js/events.js','js/scenes.js','js/enrollment.js','js/exams.js',
   'js/intel.js','js/save.js','js/main.js'].forEach(f => H.load(c, f));
  return c;
}

test('status: createInitialState 基线含 statuses:{}（加字段不 bump 版本，走 sanitize 补默认）', () => {
  const c = loadSt();
  const s = c.Game.state.createInitialState(1);
  assert.strictEqual(JSON.stringify(s.statuses), '{}',
    'state 基线须有 statuses（vm 跨 realm 比面值，照 save.test 约定）');
});

test('status: config.STATUSES 每条须 id/name/kind/dur 齐备且 kind∈{buff,debuff}', () => {
  const c = loadSt();
  const defs = c.Game.data.config.STATUSES || {};
  const ids = Object.keys(defs);
  assert.ok(ids.length >= 1, '须至少一条状态定义');
  ids.forEach(id => {
    const d = defs[id];
    assert.ok(d.name && (d.kind === 'buff' || d.kind === 'debuff') && d.dur > 0,
      id + ' 定义须 name/kind(buff|debuff)/dur>0 齐备');
  });
});

test('status: addStatus 按表登记剩余段数；未知 id 抛（坏状态=替玩家编人生，拦在原子入口）', () => {
  const c = loadSt();
  const s = c.Game.state.createInitialState(2);
  const dur = c.Game.data.config.STATUSES.st_late.dur;
  c.Game.effects.apply(s, [{ addStatus: 'st_late' }]);
  assert.strictEqual(s.statuses.st_late, dur, 'addStatus 应置为 config 的 dur');
  assert.throws(() => c.Game.effects.apply(s, [{ addStatus: 'no_such_status' }]),
    /unknown status/);
});

test('status: cureStatus 摘除 + tickStatuses 逐日 -1、归零删除、空表恒等（零 rng/零时钟）', () => {
  const c = loadSt();
  const s = c.Game.state.createInitialState(3);
  c.Game.effects.apply(s, [{ addStatus: 'st_sprint' }]);   // dur 3
  const rc = s.rngCounter;
  c.Game.effects.tickStatuses(s);
  assert.strictEqual(s.statuses.st_sprint, 2, '一次日界 -1');
  c.Game.effects.tickStatuses(s);
  c.Game.effects.tickStatuses(s);
  assert.strictEqual(s.statuses.st_sprint, undefined, '归零自动移除');
  c.Game.effects.apply(s, [{ addStatus: 'st_coffee' }, { cureStatus: 'st_coffee' }]);
  assert.strictEqual(s.statuses.st_coffee, undefined, 'cureStatus 直接摘除');
  const before = JSON.stringify(s);
  c.Game.effects.tickStatuses(s);
  assert.strictEqual(JSON.stringify(s), before, '空表 tick 恒等');
  assert.strictEqual(s.rngCounter, rc, 'tickStatuses 零烧 rng');
});

test('status: main.step 跨日挂点自动消退（dur1 状态跨一天后消失）', () => {
  const c = loadSt();
  const s = c.Game.state.createInitialState(4);
  s.courses = []; s.day = 1; s.slot = 3;   // 黄金段，下一步跨入次日
  c.Game.effects.apply(s, [{ addStatus: 'st_late' }]);
  assert.strictEqual(s.statuses.st_late, 1);
  c.Game.main.step(s, {});
  assert.strictEqual(s.day, 2, '应跨到新一天');
  assert.strictEqual(s.statuses.st_late, undefined, '跨日 → 夜1段状态消退');
});

test('status: 默认无人挂状态 ⇒ 同种子复放逐字节不变（机制休眠不破铁律）', () => {
  function run() {
    const c = loadSt();
    const s = c.Game.state.createInitialState(11);
    for (let i = 0; i < 30; i++) c.Game.main.step(s, {});
    return JSON.stringify(s);
  }
  const a = run(), b = run();
  assert.strictEqual(a, b, '同 seed 两次全等');
  assert.strictEqual(JSON.parse(a).statuses && Object.keys(JSON.parse(a).statuses).length, 0,
    '默认路径不产出状态');
});

test('status: energyCap 叠加激活状态 mods.energyCap（空表恒等 ⇒ 默认经济逐字节不变）', () => {
  const c = loadSt();
  const s = c.Game.state.createInitialState(5);
  const base = c.Game.fatigue.energyCap(s);          // 无状态：ENERGY_BASE - fatigue/2
  c.Game.effects.apply(s, [{ addStatus: 'st_late' }]); // mods.energyCap -10
  assert.strictEqual(c.Game.fatigue.energyCap(s), base - 10, '熬夜脱水应把精力上限压 10');
  c.Game.effects.apply(s, [{ cureStatus: 'st_late' }]);
  assert.strictEqual(c.Game.fatigue.energyCap(s), base, '摘除后回落到基线');
});

test('status: golden 段自习触发 st_late；非 golden 不触发（夜自习带代价）', () => {
  const c = loadSt();
  const s = c.Game.state.createInitialState(6);
  // golden 段自习：若该地点夜间可达则应挂 st_late
  c.Game.activities.resolve(s, 'study', s.day, 'golden');
  assert.strictEqual(s.statuses.st_late, 1, 'golden 自习应挂熬夜脱水');
  // morning 段自习：不挂
  const s2 = c.Game.state.createInitialState(6);
  c.Game.activities.resolve(s2, 'study', s2.day, 'morning');
  assert.strictEqual(s2.statuses.st_late, undefined, '非 golden 自习不应挂');
});

module.exports = { cases };

