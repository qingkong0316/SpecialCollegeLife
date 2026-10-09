// tests/activities.test.js
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

function loadGame() {
  const c = H.makeContext();
  ['data/config.js','data/courses.js','data/locations.js','data/activities.js',
   'js/state.js','js/rng.js','js/clock.js','js/content.js','js/map.js','js/fatigue.js','js/activities.js'].forEach(f => H.load(c, f));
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

test('activities: rest 回精力被 energyCap 钳制（疲劳 0 时上限 100）', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(1);
  s.resources.energy = 95; s.resources.fatigue = 0;       // cap = 100 − 0/2 = 100
  s.day = 1; s.slot = 3;
  const r = c.Game.activities.resolve(s, 'rest', 1, 'golden');   // +20 → 115
  assert.strictEqual(r.ok, true);
  assert.strictEqual(s.resources.energy, 100);            // 95→115 钳到 100
});

test('activities: 高疲劳时回精力钳到疲劳推导上限（100 − f/2）', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(1);
  s.resources.energy = 70; s.resources.fatigue = 40;      // cap = 100 − 40/2 = 80
  s.day = 1; s.slot = 3;
  c.Game.activities.resolve(s, 'rest', 1, 'golden');      // +20 → 90
  assert.strictEqual(s.resources.energy, 80);
});

test('activities: 已在上限下回精力不受钳制影响', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(1);
  s.resources.energy = 50; s.resources.fatigue = 40;      // cap = 80，50+20=70 < 80
  s.day = 1; s.slot = 3;
  c.Game.activities.resolve(s, 'rest', 1, 'golden');
  assert.strictEqual(s.resources.energy, 70);             // 温和钳制：只封顶不强压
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
