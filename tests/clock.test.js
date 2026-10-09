// tests/clock.test.js
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

function ctx(){ const c = H.makeContext(); H.load(c, 'data/config.js'); H.load(c, 'js/state.js'); H.load(c, 'js/clock.js'); return c; } // config 先于 state（createInitialState 依赖 config）
function fresh(){ const c = ctx(); return { clock: c.Game.clock, s: c.Game.state.createInitialState(1) }; }

test('clock: term is 504 slots', () => {
  const { clock } = fresh();
  assert.strictEqual(clock.totalSlots(), 504);
});

test('clock: start index 0, slotName morning', () => {
  const { clock, s } = fresh();
  assert.strictEqual(clock.index(s), 0);
  assert.strictEqual(clock.slotName(s), 'morning');
});

test('clock: 4 advances roll to next day', () => {
  const { clock, s } = fresh();
  clock.advance(s); // day1 slot1
  clock.advance(s); // slot2
  clock.advance(s); // slot3
  assert.strictEqual(s.day, 1); assert.strictEqual(s.slot, 3);
  clock.advance(s); // day2 slot0
  assert.strictEqual(s.day, 2); assert.strictEqual(s.slot, 0);
});

test('clock: 28 advances roll to next week', () => {
  const { clock, s } = fresh();
  for (let i = 0; i < 28; i++) clock.advance(s);
  assert.strictEqual(s.week, 2); assert.strictEqual(s.day, 1); assert.strictEqual(s.slot, 0);
});

test('clock: index equals absolute count of advances', () => {
  const { clock, s } = fresh();
  for (let i = 0; i < 57; i++) clock.advance(s);
  assert.strictEqual(clock.index(s), 57);
});

test('clock: last slot is week18 day7 golden, index 503', () => {
  const { clock, s } = fresh();
  for (let i = 0; i < 503; i++) clock.advance(s);
  assert.strictEqual(clock.index(s), 503);
  assert.strictEqual(s.week, 18); assert.strictEqual(s.day, 7);
  assert.strictEqual(clock.slotName(s), 'golden');
  assert.strictEqual(s.ended, false);
});

test('clock: one more past the end sets ended, idempotent after', () => {
  const { clock, s } = fresh();
  for (let i = 0; i < 503; i++) clock.advance(s);
  clock.advance(s);
  assert.strictEqual(s.ended, true);
  const before = JSON.stringify({w:s.week,d:s.day,sl:s.slot});
  clock.advance(s); // 幂等
  assert.strictEqual(JSON.stringify({w:s.week,d:s.day,sl:s.slot}), before);
});

module.exports = { cases };
