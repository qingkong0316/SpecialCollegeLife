// tests/state.test.js
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

function initial(seed){ const ctx = H.makeContext(); H.load(ctx, 'js/state.js'); return ctx.Game.state.createInitialState(seed); }

test('state: initial cursor is week1 day1 slot0, not ended', () => {
  const s = initial(42);
  assert.strictEqual(s.week, 1);
  assert.strictEqual(s.day, 1);
  assert.strictEqual(s.slot, 0);
  assert.strictEqual(s.ended, false);
  assert.strictEqual(s.settledCount, 0);
});

test('state: seed stored in state', () => {
  assert.strictEqual(initial(42).seed, 42);
});

test('state: carries spec §12.2 keys', () => {
  const s = initial(1);
  for (const k of ['attrs','resources','courses','npcRelations','flags','consumedEvents','readNodes','location','intel','appointments']) {
    assert.ok(k in s, '缺字段 ' + k);
  }
});

test('state: fully JSON-serializable round-trip', () => {
  const s = initial(42);
  const clone = JSON.parse(JSON.stringify(s));            // HOST realm
  assert.deepStrictEqual(JSON.parse(JSON.stringify(clone)), clone); // both HOST realm — stable
  assert.deepStrictEqual(clone.resources, { money: 2000, energy: 100, fatigue: 0 });
  assert.deepStrictEqual(clone.attrs, { stress: 0 });
  assert.ok(Array.isArray(clone.courses) && Array.isArray(clone.intel) && Array.isArray(clone.appointments));
});

module.exports = { cases };
