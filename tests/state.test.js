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
  assert.deepStrictEqual(JSON.parse(JSON.stringify(s)), s);
});

module.exports = { cases };
