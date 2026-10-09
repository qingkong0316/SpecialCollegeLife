// tests/main.test.js
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

function loadGame() {
  const c = H.makeContext();
  ['data/config.js','data/courses.js','data/locations.js','data/activities.js',
   'js/state.js','js/rng.js','js/clock.js','js/schedule.js','js/map.js',
   'js/economy.js','js/fatigue.js','js/activities.js','js/main.js'].forEach(f => H.load(c, f));
  return c;
}

test('main: P0 回归——无课无行动也跑满 504 段并结束', () => {
  const c = loadGame();
  const s = c.Game.main.runHeadless(2026);
  assert.strictEqual(s.settledCount, 504);
  assert.strictEqual(s.ended, true);
  assert.strictEqual(s.week, 18);
  assert.strictEqual(c.Game.clock.slotName(s), 'golden');
});

test('main: 被课占的段自动上课、进 history 记 class', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(1);
  s.courses = ['math'];                            // day1 morning 有数学
  c.Game.main.settle(s);
  assert.strictEqual(s.history[0].category, 'class');
  assert.strictEqual(s.settledCount, 1);
});

test('main: 空闲段执行 pendingAction', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(1);
  s.day = 1; s.slot = 3; s.courses = [];           // 黄金段，无课
  s.pendingAction = 'study';
  c.Game.main.settle(s);
  assert.strictEqual(s.history[0].category, 'study');
});

test('main: step 跨周边界触发 fatigue 清零 weekFatigueAccum', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(1);
  s.courses = [];                                 // 全空闲
  s.day = 7; s.slot = 3;                           // 一周最后一段（周日黄金）
  s.pendingAction = 'study';                       // +study 疲劳 0
  s.weekFatigueAccum = 12;
  c.Game.main.step(s);                             // settle(黄金) -> advance 跨周
  assert.strictEqual(s.week, 2);
  assert.strictEqual(s.weekFatigueAccum, 0);       // fatigue.tickWeek 已清
});

module.exports = { cases };
