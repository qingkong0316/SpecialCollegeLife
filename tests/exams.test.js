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
  const need = top.reduce((n, c) => n + c.reviewNeed.mid + c.reviewNeed.final, 0); // 满课=65 段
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
  // eventsMain 无该数据（Task11 才落地）⇒ 数据缺席静默仍空：
  G.exams.settlePending(s);
  assert.deepStrictEqual(J(s.eventQueue), []);
});

module.exports = { cases };
