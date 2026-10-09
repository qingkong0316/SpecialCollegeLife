// tests/main.test.js
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

function loadGame() {
  const c = H.makeContext();
  ['data/config.js','data/courses.js','data/locations.js','data/activities.js',
   'js/state.js','js/rng.js','js/clock.js','js/content.js','js/schedule.js','js/map.js',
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
  // 学期末账目：126 次日结 + 18 次周结（含最后一日/一周补计），
  // 总账 2000 初始 + 4×2000 发放（第5/9/13/17周）− 462×18 = 1684
  assert.strictEqual(s.resources.money, 10000 - 462 * 18);
  assert.strictEqual(s.resources.money, 1684);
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

test('main: step after ended is a no-op', () => {
  const c = loadGame();
  const s = c.Game.main.runHeadless(2026);
  assert.strictEqual(s.ended, true);
  const settled = s.settledCount, hist = s.history.length, money = s.resources.money;
  c.Game.main.step(s);                             // ended 后再 step 应原样返回
  assert.strictEqual(s.settledCount, settled);
  assert.strictEqual(s.history.length, hist);
  assert.strictEqual(s.resources.money, money);
  assert.strictEqual(s.ended, true);
});

test('main: 同种子 runHeadless 两次结果完全一致（重复性）', () => {
  const c = loadGame();
  const a = c.Game.main.runHeadless(42);
  const b = c.Game.main.runHeadless(42);
  assert.strictEqual(a.settledCount, b.settledCount);
  assert.strictEqual(a.resources.money, b.resources.money);
});

test('main: settle 返回本段明细(段/类别/资源增量)', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(1);
  const log = c.Game.main.settle(s);                                // 空置段
  assert.strictEqual(log.category, 'vacant');
  assert.strictEqual(log.slot, 'morning');
  assert.strictEqual(log.deltas.money, 0);
  s.pendingAction = 'study';                                         // study 在 lib,dorm 之外——先站位
  s.location = 'lib';
  const log2 = c.Game.main.settle(s);
  assert.strictEqual(log2.category, 'study');
  assert.strictEqual(log2.activityId, 'study');
  assert.ok(log2.deltas.energy < 0);
});

test('main: 上课段 settle 记 class 且 deltas 含精力下降', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(1);
  s.courses = ['math'];                                              // 沿用既有测试:math 周一 morning 有课
  assert.ok(c.Game.schedule.courseAt(s, 1, 'morning'), '前置:确认 math 占周一早段');
  const log = c.Game.main.settle(s);
  assert.strictEqual(log.category, 'class');
  assert.ok(log.deltas.energy < 0);
});

test('main: step(state, report) 填 report.settleLog,返回值仍是 state', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(1);
  const report = {};
  const ret = c.Game.main.step(s, report);
  assert.strictEqual(ret, s);
  assert.ok(report.settleLog && report.settleLog.category);
  assert.strictEqual(s.settledCount, 1);
});

test('main: ended 后 step 不产生 settleLog', () => {
  const c = loadGame(); const s = c.Game.main.runHeadless(7);
  const report = {};
  c.Game.main.step(s, report);
  assert.strictEqual(report.settleLog, undefined);
});

module.exports = { cases };
