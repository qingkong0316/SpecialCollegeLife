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

test('config: P2 常数就位', () => {
  const c = H.makeContext(); H.load(c, 'data/config.js');
  const cfg = c.Game.data.config;
  assert.strictEqual(cfg.AMBIENT_WEEK_CAP, 6);
  assert.strictEqual(cfg.AMBIENT_COOLDOWN, 8);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(cfg.ATTR_CAP)), [0, 10]);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(cfg.AFFECTION_CAP)), [0, 100]);
  assert.strictEqual(cfg.SAVE_KEY, 'ucls:save:v1');
  assert.strictEqual(cfg.SAVE_VERSION, 1);
});

module.exports = { cases };
