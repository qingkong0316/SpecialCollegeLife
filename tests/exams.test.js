// tests/exams.test.js — P3a Task4：prep 白名单 / addScore 原子 / scenes 分档过滤面 / exams 骨架
// P3a Task5 追加：onStep/settlePending 治理面 + resolve prep 记账/突击折半 + §8.1 算术钉
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

// 载入清单（brief 钉 + Task5 补 activities 三件）：后四件供 scenes 委托链（events/dialogue/scenes 依赖）；
// Task5 追加 data/locations.js（resolve→map.isReachable 运行期必需）、data/activities.js、
// js/economy.js、js/activities.js（brief Step1 钉「load 列表补 data/activities.js, js/activities.js,
// js/economy.js」；locations 未在 brief 点名但 resolve 链离了它必抛，形制性补齐）。
const ctx = H.makeContext();
['data/config.js','data/courses.js','data/locations.js','data/activities.js',
 'data/events/scripted.js','data/events/main.js',
 'js/state.js','js/rng.js','js/clock.js','js/content.js',
 'js/schedule.js','js/map.js','js/fatigue.js','js/economy.js','js/rules.js','js/effects.js',
 'js/exams.js','js/activities.js','js/events.js','js/dialogue.js','js/scenes.js'].forEach(f => H.load(ctx, f));
const G = ctx.Game;
const S = () => G.state.createInitialState(1);
// Task3 裁定：vm-realm 数组/对象 vs 宿主字面量的 deepStrictEqual 按原型同一性比较必红，
// 统一 JSON 往返取宿主 realm 副本；brief 断言体逐字保留。
const J = v => JSON.parse(JSON.stringify(v));

test('prepPct 期末口径十分位', () => {
  const s = S();
  assert.strictEqual(G.exams.prepPct(s, 'math'), 0);
  s.prep.math = 48;                       // math final=6 ⇒ 满位 60
  assert.strictEqual(G.exams.prepPct(s, 'math'), 80);
  s.prep.math = 47;
  assert.strictEqual(G.exams.prepPct(s, 'math'), 78);   // round(47*100/60)=78
});
test('rules.evalWhen prep 分支 + KNOWN 白名单', () => {
  const s = S(); s.prep.math = 48;
  assert.strictEqual(G.rules.evalWhen({ prep: { math: '>=80' } }, s, 'golden').ok, true);
  assert.strictEqual(G.rules.evalWhen({ prep: { math: '>=80' } }, S(), 'golden').ok, false);
  assert.ok(G.rules.evalWhen({ prepX: {} }, s, 'golden').reasons
    .some(r => r === 'unknown field prepX'));
});
test('effects addScore 原子累加进 courseGrades.bonus', () => {
  const s = S();
  G.effects.apply(s, [{ addScore: ['math', 8] }, { addScore: ['math', -5] }]);
  assert.strictEqual(s.courseGrades.math.bonus, 3);
  assert.throws(() => G.effects.apply(S(), [{ addScore: ['nosuch', 1] }]), /bad addScore/);
  assert.throws(() => G.effects.apply(S(), [{ addResource: ['fatigue2', 1] }]), /unknown resource/);
});
test('scenes.choiceWhen 过滤 + 原索引保留 + lockedIndex 不烧 rng', () => {
  const ev = { id: 'x', when: {}, choices: [
    { text: '高', when: { prep: { math: '>=80' } }, reply: { lines: ['aa', 'bb'] } },
    { text: '中', when: { prep: { math: '>=50' } }, reply: { lines: ['aa', 'bb'] } },
    { text: '低', reply: { lines: ['aa', 'bb'] } } ] };
  const s = S(); s.prep.math = 47;   // 78%：高档锁、中档开（brief 此钉 48 与其自身
                                     // prepPct(48)=80/evalWhen '>=80' 真值钉直接互斥，
                                     // 照 Step7 新口径与「79%/80% 边界」意图最小改钉 47）
  assert.deepStrictEqual(J(G.scenes.choiceWhen(s, ev, 'golden').map(x => x.idx)), [1, 2]);
  assert.strictEqual(G.scenes.firstChoiceIndex(s, ev, 'golden'), 1);
  const s2 = S();
  assert.deepStrictEqual(J(G.scenes.choiceWhen(s2, ev, 'golden').map(x => x.idx)), [2]);
  assert.deepStrictEqual(J(G.scenes.lockedIndex(s, ev)), [0]);
  assert.strictEqual(s.rngCounter, 0);    // 纯判定零抽样
});
test('gpaOf 4.0 制映射 + failCount', () => {
  assert.strictEqual(G.exams.gpaOf(90), 4.0);
  assert.strictEqual(G.exams.gpaOf(79), 2.0);
  assert.strictEqual(G.exams.gpaOf(59), 0);
  const s = S();
  s.courseGrades.math = { score: 50, gpa: 0, fail: true, bonus: 0 };
  s.courseGrades.phys = { score: 70, gpa: 2, fail: false, bonus: 0 };
  assert.strictEqual(G.exams.failCount(s), 1);
});
test('cramInfo：未选=null；非突击={cramming:false,cap:full}；突击={cramming:true,cap:80%}', () => {
  const s = S();
  assert.strictEqual(G.exams.cramInfo(s, 'math'), null);
  s.courses = ['math'];
  assert.deepStrictEqual(J(G.exams.cramInfo(s, 'math')), { cramming: false, cap: 60 });
  s.week = 16; s.prep.math = 30;                       // 缺口 30/60 = 50% ⇒ 触发（≥）
  assert.deepStrictEqual(J(G.exams.cramInfo(s, 'math')), { cramming: true, cap: 48 });
  s.prep.math = 31;                                    // 缺口 29 < 30 ⇒ 不触发
  assert.deepStrictEqual(J(G.exams.cramInfo(s, 'math')), { cramming: false, cap: 60 });
});

test('onStep：peakStress/placesSeen/examWindow 三面，零抽样', () => {
  const s = S(); s.location = 'canteen1';
  G.exams.onStep(s);
  assert.strictEqual(s.placesSeen.canteen1, true);
  assert.strictEqual(s.examWindow, 0);
  s.attrs.stress = 55; G.exams.onStep(s);
  assert.strictEqual(s.peakStress, 55);
  s.attrs.stress = 30; G.exams.onStep(s);
  assert.strictEqual(s.peakStress, 55);            // 峰值只升不降
  s.week = 6; G.exams.onStep(s);
  assert.strictEqual(s.examWindow, 1);
  s.week = 9; G.exams.onStep(s);
  assert.strictEqual(s.examWindow, 0);
  s.week = 17; G.exams.onStep(s);
  assert.strictEqual(s.examWindow, 1);
  assert.strictEqual(s.rngCounter, 0);
});
test('resolve prep 记账：无 target 白过 / +10 / 突击折半且 stress+2', () => {
  const s = S(); s.courses = ['math'];
  G.activities.resolve(s, 'study', 6, 'golden');   // 无 target ⇒ 白过
  assert.deepStrictEqual(J(s.prep), {});           // Task3 裁定：vm-realm vs 宿主 ⇒ JSON 往返
  s.pendingTarget = 'math';
  const e0 = s.resources.energy;
  G.activities.resolve(s, 'study', 6, 'golden');
  assert.strictEqual(s.prep.math, 10);
  assert.strictEqual(e0 - s.resources.energy, 15); // 非突击：study 耗精现值
  s.week = 16; s.pendingTarget = 'math';           // prep10、缺口 50 ≥ 30 ⇒ 突击
  const e1 = s.resources.energy, st = s.attrs.stress;
  G.activities.resolve(s, 'study', 6, 'golden');
  assert.strictEqual(s.prep.math, 20);
  assert.strictEqual(e1 - s.resources.energy, 8);  // Math.round(15×0.5)=8（计划裁定：正耗折半取整）
  assert.strictEqual(s.attrs.stress, st + 2);      // CRAM_STRESS_PER_UNIT
});
test('prep 封顶：突击 cap=48（math final 60 的 80%），顶死不越', () => {
  const s = S(); s.courses = ['math']; s.prep.math = 44; s.week = 16; s.pendingTarget = 'math';
  G.activities.resolve(s, 'study', 6, 'golden');
  assert.strictEqual(s.prep.math, 48);
  G.activities.resolve(s, 'study', 6, 'golden');
  assert.strictEqual(s.prep.math, 48);
});
test('算术钉（总纲 §8.1）：满负荷 10 门 Σ复习需求段 > 期末两窗口可用段', () => {
  const top = G.data.courses.slice().sort((a, b) => b.credits - a.credits).slice(0, 10);
  const need = top.reduce((n, c) => n + c.reviewNeed.mid + c.reviewNeed.final, 0); // 满课=81 段（P3b 23 条目位移）
  const classSegs = top.reduce((n, c) => n + c.meets.length, 0) * 2;               // 期末两周课占段
  const free = 2 * G.clock.DAYS * G.clock.SPP - classSegs - 2 * G.clock.DAYS;       // 再扣黄金段/休息底线
  assert.ok(need > free, 'need=' + need + ' 应 > free=' + free + '（满负荷⇒放弃是必然）');
});
test('settlePending：enrolled=false 恒空；week8 期中按课序入队；双闸幂等', () => {
  const s = S(); s.courses = ['cs', 'math']; s.week = 8;
  G.exams.settlePending(s);
  assert.deepStrictEqual(J(s.eventQueue), []);     // Global Constraints：persona 直写不注
  s.enrolled = true;
  s.eventQueue = [];
  // Task11 A→B 内容改钉：本文件载入链已补 data/events/main.js（考试 28 条落地，
  // 原注释「数据缺席静默仍空」为 Task11 前预制口径）——enrolled+week8 按课序注入，
  // 再调一次走 eventQueue 成员资格闸证幂等。
  G.exams.settlePending(s);
  assert.deepStrictEqual(J(s.eventQueue), ['mn-exam-mid-cs', 'mn-exam-mid-math']);
  G.exams.settlePending(s);
  assert.deepStrictEqual(J(s.eventQueue), ['mn-exam-mid-cs', 'mn-exam-mid-math']);
});

test('settleExam：公式钉 + 微扰烧 1 + 幂等冻结', () => {
  const s = S(); s.courses = ['math'];
  s.prep.math = 60;                                  // 期末 100%
  s.attendance.math = 100;                           // min(10, round(100×0.1))=10
  s.courseGrades.math = { score: 0, gpa: 0, fail: false, bonus: 8 };
  const rc = s.rngCounter;
  G.exams.settleExam(s, { examFor: 'math', examPhase: 'final' });
  const g = s.courseGrades.math;
  assert.strictEqual(s.rngCounter, rc + 1);
  assert.ok(g.score >= 93 && g.score <= 96, 'score=' + g.score);  // P3d 0.8 口径：base=80+10+8=98 钳 gpaCap96 ±3
  assert.strictEqual(g.gpa, G.exams.gpaOf(g.score));
  assert.strictEqual(g.fail, false);
  assert.strictEqual(g.bonus, 8);                    // bonus 保留可审计
  const snap = JSON.stringify(g);
  G.exams.settleExam(s, { examFor: 'math', examPhase: 'final' });
  assert.strictEqual(JSON.stringify(s.courseGrades.math), snap);   // 幂等
  assert.strictEqual(s.rngCounter, rc + 1);
});
test('settleExam mid 用 mid 分母；prep 0 ⇒ fail', () => {
  const s = S(); s.courses = ['math'];
  s.prep.math = 30;                                  // mid 满位 3×10=30 ⇒ 100%
  G.exams.settleExam(s, { examFor: 'math', examPhase: 'mid' });
  assert.ok(s.courseGrades.math.score >= 77);        // P3d 0.8 口径：base=80+0+0，jitter ≥ −3
  const s2 = S(); s2.courses = ['eng'];
  G.exams.settleExam(s2, { examFor: 'eng', examPhase: 'final' });
  const g2 = s2.courseGrades.eng;
  assert.strictEqual(g2.fail, true);                 // 0+0+0±3 → ≤3 < 60
  assert.strictEqual(g2.gpa, 0);
});
test('phase 冻结：mid 被 final 覆盖、mid 盖 mid 与 final 后任何事件均幂等', () => {
  const s = S(); s.courses = ['math']; s.prep.math = 15;   // mid 满位 30 ⇒ 50%
  // 数据钉补齐（RULING-6a：brief 此钉仅 prep 时 final 侧 base=70±3 ≤73，
  // 与断言 fin.score ≥ 85 数学互斥；镜像首测出勤+bonus 钉使区间 [85,91]/[50,56] 不重叠）：
  s.attendance.math = 100;
  s.courseGrades.math = { score: 0, gpa: 0, fail: false, bonus: 8 };
  G.exams.settleExam(s, { examFor: 'math', examPhase: 'mid' });
  const mid = s.courseGrades.math;
  assert.strictEqual(mid.phase, 'mid');
  assert.ok(mid.score <= 67);                               // 50%×0.8=40 ±3，gpaCap 不触
  const rc1 = s.rngCounter;
  G.exams.settleExam(s, { examFor: 'math', examPhase: 'mid' });
  assert.strictEqual(s.rngCounter, rc1);                   // mid 盖 mid：不重烧
  assert.strictEqual(s.courseGrades.math, mid);            // 同一对象引用不改写
  s.prep.math = 60;                                        // final 满位 ⇒ 100%
  G.exams.settleExam(s, { examFor: 'math', examPhase: 'final' });
  const fin = s.courseGrades.math;
  assert.strictEqual(s.rngCounter, rc1 + 1);               // final 覆盖：重烧一次
  assert.strictEqual(fin.phase, 'final');
  assert.ok(fin.score >= 85 && mid.score <= 67);           // 区间不重叠 ⇒ 必已覆盖
  const rc2 = s.rngCounter;
  G.exams.settleExam(s, { examFor: 'math', examPhase: 'mid' });
  assert.strictEqual(s.rngCounter, rc2);                   // final 后再来 mid 也不动
});

// ── Task11：事件数据工厂 + seedMainline enrolled 闸 + settleFromPhase 兜底 ──
// brief Step1 三条钉逐字；仅 midW 一处按 Task3 裁定加 J() 形制（vm-realm 数组
// vs 宿主字面量 deepStrictEqual 必红），断言语义不变。
test('考试事件工厂契约：46 条 id 形制/once/gpaCap 满分/star 课为 ds_w|comp|dist', () => {
  const ex = G.data.eventsMain.filter(e => e.id.indexOf('mn-exam-') === 0);
  assert.strictEqual(ex.length, 46);                       // P3b A→B：28→46（23 条目 ×mid/final，
                                                           // 保底课恒在 ⇒「全套参与」工厂自动覆盖）
  ex.forEach(e => {
    assert.ok(G.exams && e.examFor && e.examPhase, e.id);
    assert.strictEqual(e.once, true);
    assert.strictEqual(e.layer, 'main');
    const c = G.data.courses.find(x => x.id === e.examFor);
    assert.ok(c, e.id + ' 引用课存在');
    e.choices.forEach(ch => {
      assert.ok(ch.reply && ch.reply.lines.length >= 2 && ch.reply.lines.length <= 5, e.id);
      (ch.effects || []).forEach(a => {
        if (a.addScore) assert.strictEqual(a.addScore[0], e.examFor, e.id + ' addScore 必须本课');
      });
    });
  });
  const midW = ex.filter(e => e.examPhase === 'mid')[0].when.week;
  assert.deepStrictEqual(J(midW), [8, 8]);
  // 终审 Minor-1：标题「star 课为 ds_w|comp|dist」的实体断言补齐（裁定=补钉非改题）。
  // enrollment.test.js 已有同形钉，此钉从 exams 数据面视角防回归：star 条目集合恰为
  // 这三条（排序后 JSON 往返深比），且三条均非保底（required  falsy）。
  var starIds = G.data.courses.filter(function (c) { return c.popularity === 'star'; })
    .map(function (c) { return c.id; }).sort();
  assert.deepStrictEqual(J(starIds), ['comp', 'dist', 'ds_w']);
  starIds.forEach(function (id) {
    var c = G.data.courses.find(function (x) { return x.id === id; });
    assert.notStrictEqual(c.required, true, id + ' star 课不得为保底 required');
  });
});

test('seedMainline enrolled 闸：enrolled=false 时考试/仪式事件永不入队（守 242 基线）', () => {
  const s = G.state.createInitialState(1);
  s.courses = ['math']; s.week = 8;
  G.events.seedMainline(s);                                 // enrolled 未走 ⇒ 零注入
  assert.strictEqual(s.eventQueue.filter(id => id.indexOf('mn-exam-') === 0).length, 0);
  assert.strictEqual(s.eventQueue.indexOf('mn-grade-mid') < 0, true);
  s.enrolled = true;
  G.events.seedMainline(s);
  assert.ok(s.eventQueue.indexOf('mn-exam-mid-math') >= 0, 'math 在选 ⇒ mid 注入');
  assert.strictEqual(s.eventQueue.indexOf('mn-exam-mid-eng'), -1);   // eng 未选
  assert.ok(s.eventQueue.indexOf('mn-grade-mid') >= 0);
});

test('settleFromPhase：只补未出 final 的选课；重复调用幂等', () => {
  const s = G.state.createInitialState(3);
  s.courses = ['math', 'eng']; s.enrolled = true;
  s.prep.math = 60;
  G.exams.settleFromPhase(s, 'mid');
  assert.ok(s.courseGrades.math && s.courseGrades.math.phase === 'mid');
  assert.ok(s.courseGrades.eng.phase === 'mid');
  const rc = s.rngCounter;
  G.exams.settleFromPhase(s, 'mid');                        // mid 盖 mid ⇒ 冻结零烧
  assert.strictEqual(s.rngCounter, rc);
  G.exams.settleFromPhase(s, 'final');
  assert.strictEqual(s.courseGrades.math.phase, 'final');   // final 覆盖
});

// ── 终审唯一修复波（I-1 / I-2）──
test('终审 I-1 契约钉：每条考试事件恰有一条 knowledge flag 闸 +6 加分选项', () => {
  const ex = G.data.eventsMain.filter(e => e.id.indexOf('mn-exam-') === 0);
  assert.strictEqual(ex.length, 46);                        // P3b A→B：28→46，事件数钉不减
  ex.forEach(e => {
    assert.strictEqual(e.choices.length, 4, e.id + ' 选项数 3→4');
    // 严格形制钉：when.flags 键 = knowledge_<examFor>（true 值形制，同 rules/test 面），
    // effects 恰 [{ addScore: [examFor, 6] }]——非 loose text.some。
    const kn = e.choices.filter(ch => ch.when && ch.when.flags &&
      Object.prototype.hasOwnProperty.call(ch.when.flags, 'knowledge_' + e.examFor));
    assert.strictEqual(kn.length, 1, e.id + ' 必恰一条 flag 闸选项');
    assert.strictEqual(kn[0].when.flags['knowledge_' + e.examFor], true, e.id);
    assert.strictEqual(Object.keys(kn[0].when.flags).length, 1, e.id + ' 只挂这一条 flag');
    assert.strictEqual(kn[0].effects.length, 1, e.id);
    assert.deepStrictEqual(J(kn[0].effects[0].addScore), [e.examFor, 6], e.id);
    assert.strictEqual(kn[0].text, '把随堂那张清单掏出来', e.id);
  });
  // 生产者在场制（checker missing-flag-ref 对账依赖）：sc-k-<cid> 写 flag knowledge_<cid>
  const producers = {};
  G.data.scripted.forEach(e => (e.choices || []).forEach(ch => (ch.effects || []).forEach(a => {
    if (a.flag && a.flag.indexOf('knowledge_') === 0) producers[a.flag] = 1;
  })));
  ex.forEach(e => assert.ok(producers['knowledge_' + e.examFor],
    e.id + ' 的 flag 引用须有 sc-k 生产者'));
});

test('终审 I-2 同锁契约钉：考试事件 when.week === EXAM_WINDOWS/WEEKS 同锁', () => {
  const cfg = G.data.config;
  const midHi = cfg.EXAM_WINDOWS[0][1];                     // 推导值，非字面量
  const fin = G.clock.WEEKS;
  const ex = G.data.eventsMain.filter(e => e.id.indexOf('mn-exam-') === 0);
  assert.ok(ex.length > 0);
  ex.forEach(e => {
    const want = e.examPhase === 'mid' ? [midHi, midHi] : [fin, fin];
    assert.deepStrictEqual(J(e.when.week), want, e.id + ' when.week 与窗尾同锁');
  });
});

module.exports = { cases };
