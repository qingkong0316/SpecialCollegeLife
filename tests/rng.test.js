// tests/rng.test.js
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

function fresh(seed){ const ctx = H.makeContext(); H.load(ctx, 'js/rng.js'); return ctx.Game.rng.create(seed); }

test('rng: same seed yields identical sequence', () => {
  const a = fresh(42), b = fresh(42);
  assert.deepStrictEqual([a.next(), a.next(), a.next()], [b.next(), b.next(), b.next()]);
});

test('rng: next() in [0,1)', () => {
  const r = fresh(7);
  for (let i = 0; i < 1000; i++) { const x = r.next(); assert.ok(x >= 0 && x < 1, '越界: '+x); }
});

test('rng: int(a,b) stays within inclusive bounds', () => {
  const r = fresh(123);
  for (let i = 0; i < 2000; i++) { const x = r.int(3, 9); assert.ok(x >= 3 && x <= 9 && Number.isInteger(x), '越界: '+x); }
});

test('rng: pick returns an element of the array', () => {
  const r = fresh(9); const arr = ['a','b','c'];
  for (let i = 0; i < 200; i++) assert.ok(arr.includes(r.pick(arr)));
});

test('rng: chance(1) always true, chance(0) always false', () => {
  const r = fresh(55);
  for (let i = 0; i < 50; i++) { assert.strictEqual(r.chance(1), true); assert.strictEqual(r.chance(0), false); }
});

module.exports = { cases };
