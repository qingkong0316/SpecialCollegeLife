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
    // P3d V1 具名反转强化：旧「教师必须占位名」钉作废——选课表格教师列现面向玩家，
    // 占位符/内部键（t_xxx）一律禁止，须为 ≥2 字真实中文姓名。断言只增不减。
    assert.ok(c.teacher && c.teacher.indexOf('占位') < 0 && !/^t_/.test(c.teacher) &&
      /[\u4e00-\u9fa5]{2,}/.test(c.teacher), c.id + ' 教师须为真实中文姓名（V1 表格列显真名）');
    c.meets.forEach(m => assert.ok(m.day <= 5, c.id + ' 违规周末排课（P3d：周末不排课）'));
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

// Fix-Ring R1 数据契约钉：category 归位数据面（引擎/内容分离铁律——UI 层 id/hardness
// 回退表清除，分组判据唯一来源 = data/courses.js 条目字段）。
test('category 契约钉：17 条可抢各带 category∈{major|lab|free} 且归属表钉死、三组皆非空；required 条目不得带 category', () => {
  const cs = G.data.courses;
  const byCat = { major: [], lab: [], free: [] };
  cs.forEach(c => {
    if (c.required === true) {                       // 保底组判据是 required===true，非 category
      assert.strictEqual(c.category, undefined, c.id + ' 保底条目不得带 category');
      return;
    }
    assert.ok(byCat[c.category], c.id + ' category 缺失或非法: ' + c.category);
    byCat[c.category].push(c.id);
  });
  // 归属表（task-2fix-brief Step1 逐字）：major 7 / lab 2 / free 8，合计 17 条可抢
  assert.deepStrictEqual(J(byCat.major.sort()), ['comp', 'cs', 'csadv', 'dist', 'ds_l', 'ds_w', 'ml']);
  assert.deepStrictEqual(J(byCat.lab.sort()), ['elec', 'lab']);
  assert.deepStrictEqual(J(byCat.free.sort()), ['art', 'econs', 'eng', 'history', 'photo', 'psycho', 'seminar', 'writing']);
  Object.keys(byCat).forEach(k => assert.ok(byCat[k].length > 0, k + ' 组不得为空'));
});

test('排课契约：全条目 (day,slot) 两两无交集；无固定时段集合钉死；20 格满载（P3d 具名替换旧「21 格满载」钉——周末迁课后工作日 5×4=20 格恰满，mil 转网课）', () => {
  // P3b 形制的 P3d 演进：5×4=20 格被 17 条有课次条目恰满占用（保底 5 条占 8 格 +
  // 可抢 12 条占 12 格），seminar/art/writing/photo/ml/mil 六条无固定时段（空 meets 天然不撞）。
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
  assert.strictEqual(Object.keys(seen).length, 20);
  assert.deepStrictEqual(noCell.sort(), ['art', 'mil', 'ml', 'photo', 'seminar', 'writing']);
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

test('star 轻注必失+保底兜窗钉（R-P3b-1/γ）：40 投 star 恒不中；60 重注有中有落；全失后 credits=14 仍过窗', () => {
  for (let seed = 0; seed < 60; seed++) {
    const s = fresh(seed);
    const starIds = G.enrollment.pool(s).filter(id =>
      G.data.courses.find(c => c.id === id).popularity === 'star');
    const bets = {}; bets[starIds[0]] = 40; bets[starIds[1]] = 40;   // 40+40=80 不过总额
    const r = G.enrollment.settle(s, bets);
    // P3b Task2 位移（简报 Step4.5）：旧钉 50 投恒失依据 star 线档 [61,100] 下界 61；
    // R-P3b-γ 改 [45,65] 后 50≥45 不再恒失 ⇒ 注面 50→40（40<下界 45，数学恒失不破），
    // 兜窗断言体逐字不动（保底 14 兜窗面与线档无关）。
    assert.strictEqual(r.ok, true, 'seed' + seed + ' 保底兜窗必过：' + JSON.stringify(r.reasons));
    assert.ok(r.enrolled.indexOf(starIds[0]) < 0);
    assert.ok(r.enrolled.indexOf(starIds[1]) < 0);
    assert.ok(r.enrolled.indexOf(starIds[2]) < 0);         // 未投注 = 未申请
    assert.deepStrictEqual(J(r.enrolled), REQ);            // enrolled=全表：保底在前、零中签
    assert.deepStrictEqual(J(r.lost).sort(), [starIds[0], starIds[1]].sort());
    assert.strictEqual(s.enrolled, true);
    assert.deepStrictEqual(J(s.courses), REQ);
  }
  // R-P3b-γ「重注可争取」正面面：60 ≥ 下界 45 ⇒ 顶格注可中——逐 seed 确定性扫描
  // （line∈[45,65] 均匀，P(中|60)=16/21；实测 seed0..59 中 53 / 落 7（3,29,35,40,42,43,47），
  // 中有落为必然 ⇒ 双向钉死，非「恒中」亦非「恒失」）。
  let hits = 0, misses = 0;
  for (let seed = 0; seed < 60; seed++) {
    const s = fresh(seed);
    const starIds = G.enrollment.pool(s).filter(id =>
      G.data.courses.find(c => c.id === id).popularity === 'star');
    const bets = {}; bets[starIds[0]] = 60;
    const r = G.enrollment.settle(s, bets);
    assert.strictEqual(r.ok, true);                        // 14+3 恒在窗内
    if (J(r.enrolled).indexOf(starIds[0]) >= 0) hits++; else misses++;
  }
  assert.ok(hits > 0 && misses > 0,
    '60 投 star 应有中有落（重注可争取）：hits=' + hits + ' misses=' + misses);
});

test('空投注合法化（简报钉③）：settle({}) ⇒ ok、courses=6 保底、credits 14 过窗', () => {
  const s = fresh(11);
  const r = G.enrollment.settle(s, {});
  assert.strictEqual(r.ok, true);
  assert.deepStrictEqual(J(r.enrolled), REQ);
  assert.deepStrictEqual(J(r.lost), []);
  assert.deepStrictEqual(J(s.courses), REQ);
  assert.strictEqual(s.enrolled, true);
  // Fix-Ring R1 Minor-2：counter 显式化——bets={} 时校验环不触 pool()，中签环 pool()
  // 首查才抽样（+1），settle 入口再 +1 ⇒ 两入口各 +1 共 2（rng.js 预算注释同口径）。
  assert.strictEqual(s.rngCounter, 2);
  const credits = REQ.reduce((n, id) => n + G.enrollment.courseById(id).credits, 0);
  assert.strictEqual(credits, 14);
  assert.ok(credits >= G.data.config.CREDITS_WINDOW[0] &&
            credits <= G.data.config.CREDITS_WINDOW[1]);
  // Fix-Ring R1 Minor-1：成功支返回 enrolled 为 state.courses 的 slice()（值相等、非同一
  // 对象）——改写返回值不污染 state（旧共享引用面）。
  r.enrolled.push('__mutate_probe__');
  assert.strictEqual(s.courses.length, REQ.length);
  assert.notStrictEqual(r.enrolled, s.courses);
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

test('上限拒绝支可达钉（Fix-Ring R1 Important-1/2）：rng 下界 monkey-patch ⇒ 14+17=31>30 整单拒', () => {
  // 独立 ctx：monkey-patch 只活在本测试沙箱（harness.js/run.js 零改动，模块级共享 ctx
  // 与其余测试不受污染）。构造同审查者例：池缓存强制为 3 star + 7 条高学分可抢条目
  // （pool() 首查即返缓存 ⇒ 抽样路径不经被 patch 的 rng），把 G.rng.create 换成恒返
  // next≡0 的工厂 ⇒ 中签线 line=floor(0×(b1-b0+1))+b0 恰落 band 下界（cold 5 / normal
  // 10 / hot 15），bets 逐门取该下界恰值、注面恰 80 豆（≤ BEANS_TOTAL）⇒ 非 star 全中；
  // star 三条本例不投注 = 未申请，故 lost 为空（Task2 R-P3b-γ 后 star 档 [45,65]，
  // 旧「下界 61 > 上限 60 恒失」依据作废；本钉构造 ds_w/comp/dist 注 0，逐条复验无位移）。
  // 中签学分和 history3+cs3+psycho2+econs2+ml2+ds_l3+eng2=17，保底 14 ⇒ 全表 31 >
  // CREDITS_WINDOW[1]=30 ⇒ 顶破上限走上限拒绝支（审查 findings：此支为活路径，非「不可达」）。
  const sb = H.makeContext();
  ['data/config.js', 'data/courses.js', 'js/rng.js', 'js/state.js', 'js/enrollment.js']
    .forEach(f => H.load(sb, f));
  const Gx = sb.Game;
  const freshX = seed => JSON.parse(JSON.stringify(Gx.state.createInitialState(seed)));
  // Fix-Ring R1 一并处置：旧钉 notStrictEqual(Gx.rng.create, G.rng.create) 系跨 realm
  // 原型不同、平凡真永不红——改「patch 前后共享 ctx 跑同一可辨识抽样对比」的行为面：
  // 若 stub（恒零工厂）泄漏进共享 G，post 抽样即塌成 '0,0,0' 或与 pre 不等，本钉立红。
  const isoSample = () => { const rg = G.rng.create(4242);
    return [rg.next(), rg.next(), rg.next()].join(','); };
  const isoBefore = isoSample();
  Gx.rng.create = function () { return { next: function () { return 0; } }; };  // 恒带下界
  const forced = ['ds_w', 'comp', 'dist', 'history', 'cs', 'psycho', 'econs', 'ml', 'ds_l', 'eng'];
  const bets = { history: 5, cs: 10, psycho: 10, econs: 15, ml: 15, ds_l: 15, eng: 10 };
  assert.strictEqual(Object.keys(bets).reduce((n, id) => n + bets[id], 0), 80);   // ≤ BEANS_TOTAL
  const s = freshX(5);
  s.enrollPool = forced.slice();
  const r = Gx.enrollment.settle(s, bets);
  assert.strictEqual(r.ok, false, '31 学分须顶破上限 30（审查 findings：此支为活路径，非不可达）');
  assert.ok(r.reasons.__credits && r.reasons.__credits.indexOf('31') >= 0,
    '__credits 文案须报实际学分和 31：' + JSON.stringify(r.reasons));
  assert.deepStrictEqual(J(r.enrolled), ['history', 'cs', 'psycho', 'econs', 'ml', 'ds_l', 'eng']);
  assert.deepStrictEqual(J(r.lost), []);                 // star 未投注 ⇒ 不入 lost
  assert.deepStrictEqual(s.courses, []);                 // 整单拒绝：课程不落
  assert.strictEqual(s.enrolled, false);                 // 选课标记不落
  // counter：池为强制缓存（+0），仅 settle 入口 +1 ⇒ 1，与互斥班次钉同形制（无位移）。
  assert.strictEqual(s.rngCounter, 1);
  // patch 仅活在 sb：共享 ctx 的同 seed 抽样 patch 前后逐字节一致，且非 stub 恒零指纹。
  const isoAfter = isoSample();
  assert.notStrictEqual(isoBefore, '0,0,0', 'pre 抽样须非恒零（可辨识面）');
  assert.strictEqual(isoAfter, isoBefore,
    'Gx.rng.create patch 泄漏进共享 ctx ⇒ 抽样塌零/漂移（真隔离钉，Fix-Ring R1）');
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
