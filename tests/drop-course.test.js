// tests/drop-course.test.js — P3c A3 退课窗口引擎侧（总纲 §3.1：1–3 周 + 绩点/出勤留痕）
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

const ctx = H.makeContext();
['data/config.js', 'data/courses.js', 'js/rng.js', 'js/state.js', 'js/enrollment.js']
  .forEach(f => H.load(ctx, f));
const G = ctx.Game;
const J = v => JSON.parse(JSON.stringify(v));
// 开局到「已选课」态：空投注 settle（保底 14 过窗，R-P3b-1 口径）+ 指定中签面。
function enrolledState(seed, extraBets) {
  const s = G.state.createInitialState(seed);
  G.enrollment.settle(s, extraBets || {});
  return s;
}
test('A3: 窗口判定——第 1–3 周可退、第 4 周起拒绝 __window、未选课拒绝 __phase', () => {
  const s = enrolledState(3);
  assert.ok(s.enrolled);
  s.week = 2;
  assert.strictEqual(G.enrollment.inDropWindow(s), true);
  s.courses = s.courses.concat(['art']);            // 直插一门非保底课（退课对象）
  const r = G.enrollment.dropCourse(s, 'art');
  assert.strictEqual(r.ok, true, r.reasons.art || JSON.stringify(r.reasons));
  const s2 = enrolledState(4);
  s2.week = 4;
  assert.strictEqual(G.enrollment.inDropWindow(s2), false);
  s2.courses = s2.courses.concat(['art']);
  const r2 = G.enrollment.dropCourse(s2, 'art');
  assert.strictEqual(r2.ok, false);
  assert.ok(r2.reasons.__window && /第 1–3 周/.test(r2.reasons.__window));
  const fresh = G.state.createInitialState(5);
  const r3 = G.enrollment.dropCourse(fresh, 'art');
  assert.strictEqual(r3.ok, false);
  assert.strictEqual(r3.reasons.__phase, '尚未完成开局选课，无课可退');
});
test('A3: 保底必修不可退（兜学分窗下限，R-P3b-1 全表口径防线）', () => {
  const s = enrolledState(6);
  s.week = 1;
  const r = G.enrollment.dropCourse(s, 'math');
  assert.strictEqual(r.ok, false);
  assert.ok(/教务保底必修不可退/.test(r.reasons.math));
  assert.strictEqual(s.courses.indexOf('math'), 0, '拒绝路径不动 courses');
});
test('A3: 重复退/未选/坏 id 各落 cid 键原因，不污染清单', () => {
  const s = enrolledState(7);
  s.week = 1; s.courses = s.courses.concat(['art', 'photo']);
  assert.strictEqual(G.enrollment.dropCourse(s, 'art').ok, true);
  const again = G.enrollment.dropCourse(s, 'art');
  assert.strictEqual(again.ok, false);
  assert.strictEqual(again.reasons.art, '该课已退，不能重复退');
  const ghost = G.enrollment.dropCourse(s, 'ghost');
  assert.strictEqual(ghost.ok, false);
  assert.strictEqual(ghost.reasons.ghost, '未选该课（或从未中签）');
  assert.deepStrictEqual(J(s.droppedCourses), ['art'], '清单只记真退过的课');
});
test('A3: 退课效果——离表、如实进掉课清单、绩点/出勤留痕、零烧 rng、返回值 slice 防污染', () => {
  const s = enrolledState(8, {});
  s.week = 1; s.courses = s.courses.concat(['art']);
  s.attendance.art = 3;                              // 已出勤 3 段（留痕源）
  const rc = s.rngCounter;
  const r = G.enrollment.dropCourse(s, 'art');
  assert.strictEqual(r.ok, true);
  assert.strictEqual(s.courses.indexOf('art'), -1);
  assert.deepStrictEqual(J(r.dropped), ['art']);
  assert.strictEqual(s.attendance.art, 3, '出勤原样留存=出勤留痕');
  assert.deepStrictEqual(J(s.courseGrades.art),
    { score: 0, gpa: 0, fail: false, bonus: 0, phase: '', dropped: true },
    '无成绩行补占位行（退课≠挂科，fail:false）');
  assert.strictEqual(s.rngCounter, rc, '退课零抽样（确定论落账）');
  r.dropped.push('hack');
  assert.strictEqual(s.droppedCourses.length, 1, '返回值改写不污染 state');
});
test('A3: 已有成绩行盖 dropped 标记、分数不回拨（留痕如实）', () => {
  const s = enrolledState(9);
  s.week = 2; s.courses = s.courses.concat(['art']);
  s.courseGrades.art = { score: 77, gpa: 2, fail: false, bonus: 0, phase: 'mid' };
  assert.strictEqual(G.enrollment.dropCourse(s, 'art').ok, true);
  assert.deepStrictEqual(J(s.courseGrades.art),
    { score: 77, gpa: 2, fail: false, bonus: 0, phase: 'mid', dropped: true });
});
test('A3: 学分窗全表复核是活闸——patch 下限后出窗退课整单拒绝', () => {
  const s = enrolledState(10);
  s.week = 1; s.courses = s.courses.concat(['art', 'photo']);
  const artC = G.enrollment.courseById('art').credits;
  const total = s.courses.reduce((n, id) => n + G.enrollment.courseById(id).credits, 0);
  ctx.Game.data.config.CREDITS_WINDOW = [total + 1, 40]; // 制造「退即出窗」
  const r = G.enrollment.dropCourse(s, 'art');
  ctx.Game.data.config.CREDITS_WINDOW = [10, 30];        // 复原（本文件独占 ctx）
  assert.strictEqual(r.ok, false);
  assert.ok(/出窗/.test(r.reasons.art));
  assert.strictEqual(s.courses.indexOf('art'), s.courses.length - 2, '拒绝路径课程表原样');
  assert.deepStrictEqual(J(s.droppedCourses), []);
});
test('A3: 已结课(ended)拒绝；state 新增 droppedCourses 字段且纯 JSON', () => {
  const s = enrolledState(11);
  s.week = 1; s.courses = s.courses.concat(['art']); s.ended = true;
  const r = G.enrollment.dropCourse(s, 'art');
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.reasons.__phase, '本学期已结束');
  const fresh = G.state.createInitialState(2);
  assert.deepStrictEqual(J(fresh.droppedCourses), []);
});
test('A3: config 常数就位——DROP_WINDOW=[1,3]（总纲明文）、DROP_BEAN_REFUND_RATIO=0（归 P4）', () => {
  const cfg = G.data.config;
  assert.deepStrictEqual(J(cfg.DROP_WINDOW), [1, 3]);
  assert.strictEqual(cfg.DROP_BEAN_REFUND_RATIO, 0,
    '退豆面无豆余额字段，钉 0=不退；调参归 P4/待用户');
});

module.exports = { cases };
