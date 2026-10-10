// tests/exams.test.js — P3a Task4：prep 白名单 / addScore 原子 / scenes 分档过滤面 / exams 骨架
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

// 载入清单（brief 钉）：后四件供 scenes 委托链（events/dialogue/scenes 依赖）。
const ctx = H.makeContext();
['data/config.js','data/courses.js','js/state.js','js/rng.js','js/clock.js','js/content.js',
 'js/schedule.js','js/map.js','js/fatigue.js','js/rules.js','js/effects.js','js/exams.js',
 'js/events.js','js/dialogue.js','js/scenes.js'].forEach(f => H.load(ctx, f));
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

module.exports = { cases };
