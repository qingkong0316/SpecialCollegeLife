// tests/enrollment.test.js
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

// 共享沙箱：config/courses 数据面 + rng/state/enrollment 引擎面（Task3 追加）
const ctx = H.makeContext();
['data/config.js', 'data/courses.js', 'js/rng.js', 'js/state.js', 'js/enrollment.js']
  .forEach(f => H.load(ctx, f));
const G = ctx.Game;
// Node24 deepStrictEqual 按原型同一性比较：vm-realm 数组 vs 宿主字面量必红
// （"same structure but not reference-equal"）。state 契约即纯 JSON，fresh 走
// JSON 往返取宿主 realm 副本，brief 断言体（deepStrictEqual(s.courses, []) 等）逐字保留。
const fresh = seed => JSON.parse(JSON.stringify(G.state.createInitialState(seed)));

test('课程池契约：14 门、字段齐、star 恰 2、soft ≥1', () => {
  const cs = G.data.courses;
  assert.strictEqual(cs.length, 14);
  const POP = { cold: 1, normal: 1, hot: 1, star: 1 };
  const NEED = { soft: [0, 1], normal: [2, 4], lab: [2, 5], hard: [3, 6] };
  cs.forEach(c => {
    assert.ok(POP[c.popularity], c.id + ' popularity 非法: ' + c.popularity);
    assert.ok(Array.isArray(c.subjectGag) && c.subjectGag.length > 0);
    const n = NEED[c.hardness];
    assert.deepStrictEqual([c.reviewNeed.mid, c.reviewNeed.final], n, c.id + ' reviewNeed 应照硬度表');
    assert.ok(c.teacher && c.teacher.indexOf('占位') >= 0, c.id + ' 教师必须占位名');
    c.meets.forEach(m => assert.notStrictEqual(m.slot, 'golden', c.id + ' 黄金段不排课'));
  });
  assert.strictEqual(cs.filter(c => c.popularity === 'star').length, 2);
  assert.ok(cs.filter(c => c.hardness === 'soft').length >= 1);
});

test('排课契约：任意两门课的 meets 不共享同一 (day,slot)', () => {
  const seen = {};
  G.data.courses.forEach(c => c.meets.forEach(m => {
    const k = m.day + '-' + m.slot;
    assert.ok(!(k in seen), c.id + ' 与 ' + seen[k] + ' 撞段 ' + k);
    seen[k] = c.id;
  }));
});

test('pool：10 门、恒含 2 star ≥1 soft、缓存幂等、rngCounter 恰 +1', () => {
  const s = fresh(42);
  const p = G.enrollment.pool(s);
  assert.strictEqual(p.length, 10);
  const byId = id => G.data.courses.find(c => c.id === id);
  assert.strictEqual(p.filter(id => byId(id).popularity === 'star').length, 2);
  assert.ok(p.filter(id => byId(id).hardness === 'soft').length >= 1);
  assert.strictEqual(G.enrollment.pool(s), p);          // 缓存：同一数组引用
  assert.strictEqual(s.rngCounter, 1);
});

test('star 必失钉：50 投注下 star 恒不中签（star 线≥61；60 seeds 扫噪声档）', () => {
  for (let seed = 0; seed < 60; seed++) {
    const s = fresh(seed);
    const starIds = G.enrollment.pool(s).filter(id =>
      G.data.courses.find(c => c.id === id).popularity === 'star');
    const bets = {}; bets[starIds[0]] = 50; bets[starIds[1]] = 50;   // 50+50=100 不过总额
    const r = G.enrollment.settle(s, bets);
    if (r.ok) {
      assert.ok(r.enrolled.indexOf(starIds[0]) < 0);
      assert.ok(r.enrolled.indexOf(starIds[1]) < 0);
    } else {
      assert.ok(r.reasons.__credits);   // 唯一可能拒绝：star 全失 ⇒ 0 学分出窗外
    }
  }
});

test('豆守恒 + 单门上限 + 校验期零突变', () => {
  const s = fresh(7);
  const p = G.enrollment.pool(s);
  const bad = {}; bad[p[0]] = 61;
  assert.strictEqual(G.enrollment.settle(s, bad).ok, false);
  const over = {}; p.forEach((id, i) => { over[id] = i < 3 ? 40 : 0; });
  assert.strictEqual(G.enrollment.settle(s, over).ok, false);   // 120 > 100
  assert.strictEqual(s.enrolled, false);
  assert.deepStrictEqual(s.courses, []);
  assert.strictEqual(G.enrollment.settle(s, { nope: 10 }).ok, false); // 池外课
  const okB = {}; p.forEach((id, i) => { okB[id] = i === 0 ? 0 : 10; });
  const r = G.enrollment.settle(s, okB);
  assert.strictEqual(r.enrolled.concat(r.lost).length,
    p.length - 1);                     // 恰 = 申请过的课（投注>0），无一丢失
  r.enrolled.forEach(id => assert.ok(okB[id] >= 1));
  assert.strictEqual(s.enrolled, r.ok);
});

test('学分窗整单拒绝：全押 star 侧 ⇒ __credits 且 state 不动', () => {
  const s = fresh(9);
  const starIds = G.enrollment.pool(s).filter(id =>
    G.data.courses.find(c => c.id === id).popularity === 'star');
  const bets = {}; bets[starIds[0]] = 50; bets[starIds[1]] = 50;   // star 线≥61 恒失 ⇒ 0 学分
  const r = G.enrollment.settle(s, bets);
  assert.strictEqual(r.ok, false);
  assert.ok(r.reasons.__credits);
  assert.deepStrictEqual(s.courses, []);
});

test('决定论：同 seed 同 bets ⇒ 同 pool 同结果，counter 各恰 +2', () => {
  const a = fresh(123), b = fresh(123);
  const bets = {};
  G.enrollment.pool(a).forEach(id => { bets[id] = 10; });
  const ra = G.enrollment.settle(a, bets);
  const rb = G.enrollment.settle(b, bets);
  assert.deepStrictEqual(ra, rb);
  assert.strictEqual(a.rngCounter, 2); assert.strictEqual(b.rngCounter, 2);
  assert.deepStrictEqual(a.enrollPool, b.enrollPool);
});

module.exports = { cases };
