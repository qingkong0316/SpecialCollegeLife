// tests/fatigue.test.js
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

function loadGame() {
  const c = H.makeContext();
  ['data/config.js','js/state.js','js/rng.js','js/clock.js','js/fatigue.js'].forEach(f => H.load(c, f));
  return c;
}

test('fatigue: 累加减恢复后落 clamp 区间', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(1);
  s.resources.fatigue = 20; s.weekFatigueAccum = 12;
  const f = c.Game.fatigue.tickWeek(s);           // 20 + 12 - 10 = 22
  assert.strictEqual(f, 22);
  assert.strictEqual(s.weekFatigueAccum, 0);      // 结算后清零
});

test('fatigue: 低累加被恢复吃满，不低于 0', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(1);
  s.resources.fatigue = 3; s.weekFatigueAccum = 0;
  assert.strictEqual(c.Game.fatigue.tickWeek(s), 0);  // 3 + 0 - 10 -> clamp 0
});

test('fatigue: 3 份家教顶到 80 上限', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(1);
  s.resources.fatigue = 70; s.weekFatigueAccum = 30;
  assert.strictEqual(c.Game.fatigue.tickWeek(s), 80); // 70+30-10=90 -> clamp 80
});

test('fatigue: energyCap = 100 - f/2', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(1);
  s.resources.fatigue = 40;
  assert.strictEqual(c.Game.fatigue.energyCap(s), 80);
});

module.exports = { cases };
