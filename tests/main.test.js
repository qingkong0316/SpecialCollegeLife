// tests/main.test.js
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

function loadGame(){ const c = H.makeContext(); ['state.js','rng.js','clock.js','main.js'].forEach(f => H.load(c, 'js/'+f)); return c; }

test('main: one step settles once and advances once', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(1);
  c.Game.main.step(s);
  assert.strictEqual(s.settledCount, 1);
  assert.strictEqual(c.Game.clock.index(s), 1);
});

test('main: ACCEPTANCE - clicking through settles all 504 slots then ends', () => {
  const c = loadGame();
  const s = c.Game.main.runHeadless(2026);
  assert.strictEqual(s.settledCount, 504, '应结算 504 段');
  assert.strictEqual(s.ended, true, '应结束学期');
  assert.strictEqual(s.week, 18);
  assert.strictEqual(c.Game.clock.slotName(s), 'golden');
});

test('main: step after ended is a no-op', () => {
  const c = loadGame();
  const s = c.Game.main.runHeadless(2026);
  const before = s.settledCount;
  c.Game.main.step(s);
  assert.strictEqual(s.settledCount, before);
});

test('main: runHeadless is deterministic across seeds (settle count constant)', () => {
  const c = loadGame();
  assert.strictEqual(c.Game.main.runHeadless(1).settledCount, c.Game.main.runHeadless(999).settledCount);
});

module.exports = { cases };
