// tests/economy.test.js
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

function loadGame() {
  const c = H.makeContext();
  ['data/config.js','js/state.js','js/rng.js','js/clock.js','js/economy.js'].forEach(f => H.load(c, f));
  return c;
}

test('economy: tickDay 扣餐饮 30', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(1);
  const m0 = s.resources.money;
  c.Game.economy.tickDay(s);
  assert.strictEqual(s.resources.money, m0 - 30);
});

test('economy: tickWeek 非发放周只扣 252(杂费35+弹性217)', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(1);
  s.week = 2; const m0 = s.resources.money;
  const r = c.Game.economy.tickWeek(s);
  assert.strictEqual(s.resources.money, m0 - 252);
  assert.strictEqual(r.allowance, 0);
});

test('economy: tickWeek 发放周(第5周)先扣再发 2000', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(1);
  s.week = 5; const m0 = s.resources.money;
  c.Game.economy.tickWeek(s);
  assert.strictEqual(s.resources.money, m0 - 252 + 2000);
});

test('economy: 周自动扣费 = 462（含餐饮）', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(1);
  assert.strictEqual(c.Game.economy.WEEKLY_FIXED(s), 462);   // 35+217+30*7
});

module.exports = { cases };
