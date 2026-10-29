// tests/state.test.js
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

function initial(seed){ const ctx = H.makeContext(); H.load(ctx, 'data/config.js'); H.load(ctx, 'js/state.js'); return ctx.Game.state.createInitialState(seed); } // createInitialState 现从 config 取初值，config 必须先载入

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

test('state: P1a 新字段存在且可 JSON 往返', () => {
  const c = H.makeContext(); H.load(c, 'data/config.js'); H.load(c, 'js/state.js'); // config 先于 state（同 index.html 载入顺序）
  const s = c.Game.state.createInitialState(7);
  const clone = JSON.parse(JSON.stringify(s));            // 归一到宿主 realm，规避跨 realm 深比较（P0 同 realm 惯例）
  assert.strictEqual(clone.pendingAction, null);
  assert.strictEqual(clone.weekFatigueAccum, 0);
  assert.deepStrictEqual(clone.history, []);
  assert.deepStrictEqual(clone.attendance, {});
  assert.deepStrictEqual(JSON.parse(JSON.stringify(clone)), clone); // 纯 JSON 可序列化
});

test('state: P2 事件引擎字段存在且为纯 JSON 默认值', () => {
  const c = H.makeContext(); H.load(c, 'data/config.js'); H.load(c, 'js/state.js');
  const s = c.Game.state.createInitialState(7);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(s.eventQueue)), []);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(s.recentEvents)), []);
  assert.strictEqual(s.weekAmbientCount, 0);
  assert.strictEqual(s.weekAcademicLoad, 0);
  assert.strictEqual(s.examWindow, 0);
  assert.strictEqual(s.rngCounter, 0);
  assert.strictEqual(s.lastReturnHour, -1);
  assert.strictEqual(s.lastEventSeg, '', '同段闸纯 JSON 字符串标记（D-P2-21，终审 I4 补字段）');
});

test('state: 携带 P3a 八新字段且纯 JSON', () => {
  const c = H.makeContext(); H.load(c, 'data/config.js'); H.load(c, 'js/state.js');
  const G = c.Game;
  const s = G.state.createInitialState(7);
  // 终审修复波 #5（T1 递延）：loose deepEqual → deepStrictEqual；vm-realm 对象
  // vs 宿主字面量按原型身份必败 ⇒ 统一 JSON 往返取宿主 realm 副本（跨 realm 安全）。
  const J = v => JSON.parse(JSON.stringify(v));
  assert.deepStrictEqual(J(s.prep), {});
  assert.deepStrictEqual(J(s.courseGrades), {});
  assert.strictEqual(s.pendingTarget, null);
  assert.strictEqual(s.peakStress, 0);
  assert.deepStrictEqual(J(s.placesSeen), {});
  assert.deepStrictEqual(J(s.enrollPool), []);
  assert.strictEqual(s.enrolled, false);
  assert.strictEqual(s.endingId, '');
  JSON.parse(JSON.stringify(s)); // 纯 JSON 自检不抛
});

test('SAVE_VERSION 升到 2', () => {
  const c = H.makeContext(); H.load(c, 'data/config.js');
  const G = c.Game;
  assert.strictEqual(G.data.config.SAVE_VERSION, 2);
});

test('config: P3a 抢课/考试/结局常数就位（spec §2，值逐字钉）', () => {
  const c = H.makeContext(); H.load(c, 'data/config.js');
  const cfg = c.Game.data.config;
  assert.strictEqual(cfg.BEANS_TOTAL, 100);
  assert.strictEqual(cfg.BEAN_BET_MAX, 60);
  assert.strictEqual(cfg.ENROLL_POOL_SIZE, 10);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(cfg.CREDITS_WINDOW)), [10, 30]);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(cfg.POPULARITY_LINES)),
    // Task2 R-P3b-γ：star [61,100]→[45,65]（用户拍板「重注可争取」，简报 Step1 明文
    // config 数值位移，本值钉随之重校；其余线档不动，调平归 P4）。
    { cold: [5, 12], normal: [10, 18], hot: [15, 25], star: [45, 65] });
  assert.strictEqual(cfg.STUDY_PREP_UNIT, 10);
  assert.strictEqual(cfg.CRAM_FROM_WEEK, 16);
  assert.strictEqual(cfg.CRAM_GAP_RATIO, 0.5);
  assert.strictEqual(cfg.CRAM_ENERGY_MULT, 0.5);
  assert.strictEqual(cfg.CRAM_PREP_CAP, 0.8);
  assert.strictEqual(cfg.CRAM_STRESS_PER_UNIT, 2);
  assert.strictEqual(cfg.EXAM_BASE_WEIGHT, 0.8);        // P3d 数值定稿（docs/数值口径.md）
  assert.strictEqual(cfg.ATTEND_BONUS_PER_SEG, 0.1);
  assert.strictEqual(cfg.ATTEND_BONUS_MAX, 10);
  assert.strictEqual(cfg.EXAM_JITTER, 3);
  assert.strictEqual(cfg.FAIL_SCORE, 60);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(cfg.EXAM_WINDOWS)), [[6, 8], [16, 18]]);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(cfg.GPA_BANDS)), [[90, 4.0], [80, 3.0], [70, 2.0], [60, 1.0]]);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(cfg.DIM_KEYS)),
    ['academic', 'network', 'experience', 'self', 'selfreliance']);
});

test('config: P2 常数就位', () => {
  const c = H.makeContext(); H.load(c, 'data/config.js');
  const cfg = c.Game.data.config;
  assert.strictEqual(cfg.AMBIENT_WEEK_CAP, 12);
  assert.strictEqual(cfg.AMBIENT_COOLDOWN, 6);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(cfg.ATTR_CAP)), [0, 10]);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(cfg.AFFECTION_CAP)), [0, 100]);
  assert.strictEqual(cfg.SAVE_KEY, 'ucls:save:v1');
  assert.strictEqual(cfg.SAVE_VERSION, 2);
});

module.exports = { cases };
