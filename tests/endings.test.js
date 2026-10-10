// tests/endings.test.js — P3a Task7：五维纯函数 + 结局匹配引擎
// 形制裁定（历次确立）：repo {cases} 包装 + H.makeContext()/H.load()，brief 断言体逐字。
// RULING-7a（数据钉解，镜像 RULING-6a 先例）：brief Step1 首测注释
//   "(192+24)/(192+44)=87.6 ⇒ 88" 为算术笔误——216/236=91.5⇒92，与其自身
//   断言 88 互斥。按裁定流程取数据钉解保断言体逐字：art 成绩钉 48→32
//   （仍 <60，与 fail:true/gpa:0 叙事自洽），208/236=88.1⇒88。
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

const ctx = H.makeContext();
['data/config.js','data/courses.js','js/state.js','js/rng.js','js/exams.js','js/endings.js']
  .forEach(f => H.load(ctx, f));
const G = ctx.Game;
const S = () => G.state.createInitialState(1);

test('学业维：Σ(score×H)/Σ(gpaCap×H)×100，无课=0', () => {
  const s = S();
  assert.strictEqual(G.endings.dims(s).academic, 0);
  s.courses = ['math', 'art'];
  s.courseGrades.math = { score: 96, gpa: 4, fail: false, bonus: 0 };
  s.courseGrades.art  = { score: 32, gpa: 0, fail: true,  bonus: 0 };  // RULING-7a：48→32
  // math H=2 cap=96 ⇒ 192/192；art H=0.5 cap=88 ⇒ 16/44 ⇒ (192+16)/(192+44)=88.1 ⇒ 88
  assert.strictEqual(G.endings.dims(s).academic, 88);
});
test('关系维：深度(stage≥3)×25+广度(stage1-2)×5 钳 100；P3a 无人写 stage ⇒ 0 是预期', () => {
  const s = S();
  assert.strictEqual(G.endings.dims(s).network, 0);
  s.npcRelations = { a: { affection: 50, stage: 3 }, b: { affection: 10, stage: 1 },
                     c: { affection: 10, stage: 2 } };
  assert.strictEqual(G.endings.dims(s).network, 25 + 10);
});
test('体验/自我/自立维', () => {
  const s = S();
  ['dorm','canteen1','lib','field','mall','tea_street','club','student_home',
   'night_market','canteen2'].forEach(l => { s.placesSeen[l] = true; });
  assert.strictEqual(G.endings.dims(s).experience, 100);    // 10×10 钳顶
  const s2 = S(); s2.peakStress = 90;
  assert.strictEqual(G.endings.dims(s2).self, 40);          // 50 − (90−70)×0.5
  s2.flags.ident_style = true; s2.flags.candid_answer = true; s2.flags.ui = {};
  assert.strictEqual(G.endings.dims(s2).self, 60);          // +2×10（ui 等非 ident/candid 不计）
  const s3 = S(); s3.resources.money = 90;
  s3.history = [{ category: 'work', activityId: 'tutor' },
                { category: 'work', activityId: 'convenience' },
                { category: 'work', activityId: 'tutor' }];
  assert.strictEqual(G.endings.dims(s3).selfreliance, 90);  // round(90/3)+2×15+3×10
});
test('纯函数性：同 state 双跑等值且 rngCounter 不动', () => {
  const s = S(); s.courses = ['cs'];
  s.courseGrades.cs = { score: 77, gpa: 2, fail: false, bonus: 0 };
  assert.deepStrictEqual(G.endings.dims(s), G.endings.dims(s));
  assert.strictEqual(s.rngCounter, 0);
});
test('resolve：具体优先 → 兜底恒达 → minFails 硬闸覆盖 → 数据缺席内置兜底', () => {
  const list = [
    { id: 'fallback', cond: {}, title: '兜底', lines: ['x', 'y'] },
    { id: 'specific', cond: { academic: { min: 80, max: 100 }, self: { min: 0 } },
      title: '学', lines: ['x', 'y'] },
    { id: 'warn', cond: {}, require: { minFails: 2 }, title: '警', lines: ['x', 'y'] } ];
  const s = S(); s.courses = ['math', 'art'];
  s.courseGrades.math = { score: 96, gpa: 4, fail: false, bonus: 0 };
  s.courseGrades.art = { score: 88, gpa: 4, fail: false, bonus: 0 };
  assert.strictEqual(G.endings.resolve(s, list).id, 'specific');
  assert.strictEqual(s.endingId, '');   // R-P3a-β 反向钉：resolve 纯查询，不写 endingId（写入归 Task9）
  const s2 = S();
  s2.courseGrades.math = { score: 50, gpa: 0, fail: true, bonus: 0 };
  s2.courseGrades.eng = { score: 40, gpa: 0, fail: true, bonus: 0 };
  assert.strictEqual(G.endings.resolve(s2, list).id, 'warn');   // 挂科≥2 覆盖常规匹配
  const s3 = S();
  assert.strictEqual(G.endings.resolve(s3, list).id, 'fallback');
  const s4 = S();
  assert.strictEqual(G.endings.resolve(s4, []).id, G.endings.FALLBACK_ID);  // 空池不抛
  assert.strictEqual(s4.rngCounter, 0);
});

module.exports = { cases };
