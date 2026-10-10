// tests/enrollment.test.js
// P3b Task1：保底必修池（6 条 14 学分）+ 课程条目化（23 条目）+ 互斥班次引擎语义。
// 简报计数钉 A→B：14→23 条目（Step1 表实列 6 保底+17 可抢；「19」为简报计数笔误，
// 详见 task-1-report.md 偏差①）；star 2→3（ds_w/comp/dist）；排课钉按无冲突全表重锁。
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
const J = v => JSON.parse(JSON.stringify(v));
// 保底池 id（requiredCourses() 数组序 = data/courses.js 文件序）。
const REQ = ['math', 'phys', 'stats', 'ideolog', 'pe', 'mil'];

test('课程池契约：23 条目、字段齐、star 恰 3(ds_w/comp/dist)、保底恰 6 计 14 学分、group 仅 cs|ds', () => {
  const cs = G.data.courses;
  assert.strictEqual(cs.length, 23);                        // P3b A→B：14→23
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
  const star = J(cs.filter(c => c.popularity === 'star').map(c => c.id).sort());
  assert.deepStrictEqual(star, ['comp', 'dist', 'ds_w']);   // R-P3b-1：star 挂专业课，三条恒定
  const req = cs.filter(c => c.required === true);
  assert.deepStrictEqual(J(req.map(c => c.id)), REQ);       // 保底恰 6（文件序）
  assert.strictEqual(req.reduce((n, c) => n + c.credits, 0), 14);  // 保底合计 14 学分
  req.forEach(c => assert.strictEqual(c.required, true, c.id));
  const soft = J(cs.filter(c => c.hardness === 'soft' && !c.required).map(c => c.id).sort());
  assert.deepStrictEqual(soft, ['art', 'photo', 'seminar', 'writing']);  // soft 四条恒为可抢水课
  const grouped = cs.filter(c => c.group !== undefined);
  assert.deepStrictEqual(J(grouped.map(c => [c.id, c.group])),
    [['cs', 'cs'], ['csadv', 'cs'], ['ds_w', 'ds'], ['ds_l', 'ds']]);   // 双班次两组，其余零 group
  grouped.forEach(c => assert.ok(!c.required, c.id + ' 保底条目不得带 group'));
});

test('排课契约：全条目 (day,slot) 两两无交集；无固定时段集合钉死；21 格满载', () => {
  // 简报「19 条目两两无交集」钉的 P3b 形制：7×3=21 格被 18 条有课次条目恰满占用
  // （保底 9 课次段 + 可抢 12 段），seminar/art/writing/photo/ml 五条无固定时段
  // （空 meets 天然不撞，见报告偏差②）。
  const seen = {};
  const noCell = [];
  G.data.courses.forEach(c => {
    if (!c.meets.length) { noCell.push(c.id); return; }
    c.meets.forEach(m => {
      const k = m.day + '-' + m.slot;
      assert.ok(!(k in seen), c.id + ' 与 ' + seen[k] + ' 撞段 ' + k);
      seen[k] = c.id;
    });
  });
  assert.strictEqual(Object.keys(seen).length, 21);
  assert.deepStrictEqual(noCell.sort(), ['art', 'ml', 'photo', 'seminar', 'writing']);
});

test('pool：10 门、恒含 3 star 且零保底 id、soft ≥1、缓存幂等、rngCounter 恰 +1', () => {
  for (let seed = 0; seed < 40; seed++) {                  // 池形制全 seed 扫：star 恒进/保底恒出
    const s = fresh(seed);
    const p = G.enrollment.pool(s);
    assert.strictEqual(p.length, 10);
    const byId = id => G.data.courses.find(c => c.id === id);
    const stars = J(p.filter(id => byId(id).popularity === 'star').map(id => id).sort());
    assert.deepStrictEqual(stars, ['comp', 'dist', 'ds_w'], 'seed' + seed + ' star 三条恒进池');
    p.forEach(id => assert.ok(REQ.indexOf(id) < 0, '保底 id 不得进池: ' + id));
    assert.ok(p.filter(id => byId(id).hardness === 'soft').length >= 1);
    assert.strictEqual(G.enrollment.pool(s), p);           // 缓存：同一数组引用
    assert.strictEqual(s.rngCounter, 1);
  }
});

test('star 必失+保底兜窗钉（R-P3b-1/2）：50 投 star 恒不中；全失后 credits=14 仍过窗', () => {
  for (let seed = 0; seed < 60; seed++) {
    const s = fresh(seed);
    const starIds = G.enrollment.pool(s).filter(id =>
      G.data.courses.find(c => c.id === id).popularity === 'star');
    const bets = {}; bets[starIds[0]] = 50; bets[starIds[1]] = 50;   // 50+50=100 不过总额
    const r = G.enrollment.settle(s, bets);
    // P3b A→B：旧版此路 0 中签 ⇒ credits=0 出窗整单拒；保底 14 兜窗后恒 ok（简报
    // Step3「保底池兜窗」明文，旧 else/__credits 分支作废）。
    assert.strictEqual(r.ok, true, 'seed' + seed + ' 保底兜窗必过：' + JSON.stringify(r.reasons));
    assert.ok(r.enrolled.indexOf(starIds[0]) < 0);
    assert.ok(r.enrolled.indexOf(starIds[1]) < 0);
    assert.ok(r.enrolled.indexOf(starIds[2]) < 0);         // 未投注 = 未申请
    assert.deepStrictEqual(J(r.enrolled), REQ);            // enrolled=全表：保底在前、零中签
    assert.deepStrictEqual(J(r.lost).sort(), [starIds[0], starIds[1]].sort());
    assert.strictEqual(s.enrolled, true);
    assert.deepStrictEqual(J(s.courses), REQ);
  }
});

test('空投注合法化（简报钉③）：settle({}) ⇒ ok、courses=6 保底、credits 14 过窗', () => {
  const s = fresh(11);
  const r = G.enrollment.settle(s, {});
  assert.strictEqual(r.ok, true);
  assert.deepStrictEqual(J(r.enrolled), REQ);
  assert.deepStrictEqual(J(r.lost), []);
  assert.deepStrictEqual(J(s.courses), REQ);
  assert.strictEqual(s.enrolled, true);
  const credits = REQ.reduce((n, id) => n + G.enrollment.courseById(id).credits, 0);
  assert.strictEqual(credits, 14);
  assert.ok(credits >= G.data.config.CREDITS_WINDOW[0] &&
            credits <= G.data.config.CREDITS_WINDOW[1]);
});

test('互斥班次裁决（简报钉②）：同组双班次都过线只留投高者；同票留 pool 序前者；移入 lost；零额外 counter', () => {
  // 强制池缓存（pool() 首查即返，不经抽样）——裁决纯函数式，不烧 rng。
  const forced = ['csadv', 'cs', 'elec', 'art', 'photo', 'econs', 'writing', 'ml', 'seminar', 'ds_l'];
  const s = fresh(5);
  s.enrollPool = forced.slice();
  const rA = G.enrollment.settle(s, { cs: 30, csadv: 20 });   // 双双过 normal 上界 18 ⇒ 双中
  assert.strictEqual(s.rngCounter, 1);                        // 恰 settle 入口 +1，裁决零烧
  assert.strictEqual(rA.ok, true);
  assert.ok(J(rA.enrolled).indexOf('cs') >= 0, 'cs 投高保窗');
  assert.ok(J(rA.enrolled).indexOf('csadv') < 0, 'csadv 同组落选须出局');
  assert.ok(J(rA.lost).indexOf('csadv') >= 0, '落选班次须移入 lost');
  assert.deepStrictEqual(J(rA.enrolled), REQ.concat(['cs'])); // 全表=保底在前+中签
  const s2 = fresh(6);
  s2.enrollPool = forced.slice();
  const rB = G.enrollment.settle(s2, { csadv: 25, cs: 25 });  // 同票 ⇒ 取 pool 序在前者 csadv
  assert.strictEqual(s2.rngCounter, 1);
  assert.strictEqual(rB.ok, true);
  assert.ok(J(rB.enrolled).indexOf('csadv') >= 0);
  assert.ok(J(rB.enrolled).indexOf('cs') < 0);
  assert.ok(J(rB.lost).indexOf('cs') >= 0);
  assert.deepStrictEqual(J(rB.enrolled), REQ.concat(['csadv']));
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
  assert.strictEqual(r.ok, true);        // P3b：10 豆注面至多中 ≤15 学分，14+15≤29 恒在窗内
  // 守恒：全表 enrolled = 保底 6 + 中签；申请数 = 中签+掉课 = 池内投注>0 者（互斥落选计入 lost）。
  assert.strictEqual(J(r.enrolled).length - REQ.length + J(r.lost).length, p.length - 1);
  J(r.enrolled).filter(id => REQ.indexOf(id) < 0)
    .forEach(id => assert.ok(okB[id] >= 1));
  assert.strictEqual(s.enrolled, r.ok);
});

test('决定论：同 seed 同 bets ⇒ 同 pool 同结果，counter 各恰 +2', () => {
  const a = fresh(123), b = fresh(123);
  const bets = {};
  G.enrollment.pool(a).forEach(id => { bets[id] = 10; });
  const ra = G.enrollment.settle(a, bets);
  const rb = G.enrollment.settle(b, bets);
  assert.deepStrictEqual(J(ra), J(rb));
  assert.strictEqual(a.rngCounter, 2); assert.strictEqual(b.rngCounter, 2);
  assert.deepStrictEqual(a.enrollPool, b.enrollPool);
});

module.exports = { cases };
