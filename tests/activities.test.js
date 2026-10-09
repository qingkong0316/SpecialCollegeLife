// tests/activities.test.js
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

function loadGame() {
  const c = H.makeContext();
  ['data/config.js','data/courses.js','data/locations.js','data/activities.js',
   'js/state.js','js/rng.js','js/clock.js','js/map.js','js/activities.js'].forEach(f => H.load(c, f));
  return c;
}

test('activities: study 在黄金段可执行、扣精力、记 history', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(1);
  s.day = 1; s.slot = 3;                          // golden
  const e0 = s.resources.energy;
  const r = c.Game.activities.resolve(s, 'study', 1, 'golden');
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.category, 'study');
  assert.strictEqual(s.resources.energy, e0 - 15);
  assert.strictEqual(s.history.length, 1);
  assert.strictEqual(s.history[0].category, 'study');
});

test('activities: tutor 只在晚课段，投到黄金段被拒', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(1);
  const r = c.Game.activities.resolve(s, 'tutor', 2, 'golden');
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.reason, 'slotType');
});

test('activities: tutor 成功时收入进 money、疲劳累加 5', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(1);
  s.day = 2; s.slot = 2;                          // evening_class
  const m0 = s.resources.money;
  const r = c.Game.activities.resolve(s, 'tutor', 2, 'evening_class');
  assert.strictEqual(r.ok, true);
  assert.strictEqual(s.resources.money, m0 + 200);
  assert.strictEqual(s.weekFatigueAccum, 5);
});

test('activities: 精力不为负（floor 0）', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(1);
  s.resources.energy = 5; s.day = 1; s.slot = 3;
  c.Game.activities.resolve(s, 'review', 1, 'golden');   // energyCost 18 > 5
  assert.strictEqual(s.resources.energy, 0);
});

test('activities: byId 与 canDo 判定', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(1);
  assert.strictEqual(c.Game.activities.byId('study').id, 'study');
  assert.strictEqual(c.Game.activities.byId('nope'), undefined);
  assert.strictEqual(c.Game.activities.canDo(s, 'study', 1, 'golden'), true);
  assert.strictEqual(c.Game.activities.canDo(s, 'tutor', 1, 'golden'), false);
  assert.strictEqual(c.Game.activities.canDo(s, 'attend', 1, 'golden'), false);
});

module.exports = { cases };
