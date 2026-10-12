// tests/endings.test.js — P3a Task7：五维纯函数 + 结局匹配引擎；Task9 追加定局挂点两钉；
// Task9 修复环 R1 追加双位收口头部钉（读档 ended 态补写）。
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
// Task8 补全 checker 装载链（brief Step1）：数据面 + 引擎链（clock/content/map/fatigue/
// rules/effects/events/scenes/dialogue/checker）+ 三事件文件 + data/endings.js。
// Task9 补齐 main.step 全链必需（schedule/economy/activities/main，形制同
// p2-integration 装载清单）——runPersona 定局挂点两钉消费。
// vm-realm 比较纪律（历次确立）走 JSON 往返，见下方现网零错钉。
['data/config.js','data/courses.js','data/locations.js','data/activities.js',
 'js/state.js','js/rng.js','js/exams.js','js/endings.js',
 'js/clock.js','js/content.js','js/schedule.js','js/map.js','js/economy.js',
 'js/fatigue.js','js/activities.js','js/rules.js',
 'js/effects.js','js/events.js','js/scenes.js','js/dialogue.js','js/checker.js',
 'js/main.js',
 'data/events/scripted.js','data/events/social.js','data/events/main.js','data/events/ambient.js',
 'data/endings.js']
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

test('checker：现网 courses/endings/events 全零错（manifest-gap 除外——占位资产面另说）', () => {
  const poolEvents = G.events.pool();
  const locs = {}; G.data.locations.forEach(l => { locs[l.id] = l; });
  const errors = G.checker.checkAll(poolEvents, {
    locations: locs, courses: G.data.courses, endings: G.data.endings });
  // vm-realm 数组不可与宿主 [] 直接 deepStrictEqual（原型不同 realm 必败），
  // 按历次确立纪律走 JSON 往返后逐字断言。
  assert.deepStrictEqual(JSON.parse(JSON.stringify(
    errors.filter(e => e.code !== 'manifest-gap'))), []);
});
test('checker：坏课程字段/坏引用/坏 prep/坏 ending cond 各中一钉', () => {
  const badCourse = { id: 'z', name: 'x', credits: 1, hardness: 'soft', gpaCap: 88,
    meets: [], energyCost: 1, fatigueWeek: 0, teacher: '占位', rollcallTendency: 'low' };
  const badEv = { id: 'q1', layer: 'main',
    when: { prep: { ghost: '>=9x' } },
    choices: [
      { text: 'a', when: { bogusField: 1 }, reply: { lines: ['x', 'y'] },
        effects: [{ addScore: ['ghost', 1] }] } ] };
  const errs = G.checker.checkAll([badEv], {
    locations: {}, courses: G.data.courses.concat([badCourse]),
    endings: [{ id: 'e1', title: 't', lines: ['only-one'], cond: { ghost: { min: 5, max: 1 } } }] });
  const codes = errs.map(e => e.code);
  assert.ok(codes.includes('missing-course-field'));   // 课程 z 缺三字段
  assert.ok(codes.includes('bad-course-ref'));         // when.prep/addScore 的 ghost
  assert.ok(codes.includes('bad-prep-expr'));          // '>=9x' 不过 CMP
  assert.ok(codes.includes('bad-choice-when-field'));  // ch.when.bogusField
  assert.ok(codes.includes('bad-ending-cond'));        // 未知维度 + min>max（两条都记）
  assert.ok(codes.includes('missing-ending-lines'));   // lines 行数越出 2-5
});

// ---- Task9：定局挂点两钉（brief Step1 逐字断言体）----
test('main.step 尾定局挂点：runPersona 终态 endingId 非空且 ∈ 已知集，决定论复放一致', () => {
  const known = {};
  G.data.endings.forEach(e => { known[e.id] = 1; });
  known['ed-nothing'] = 1;                       // 内置兜底不在 data 也算已知
  const persona = () => 'rest';
  const a = G.main.runPersona(5, persona);
  assert.ok(a.ended);
  assert.ok(a.endingId && known[a.endingId], 'endingId=' + a.endingId);
  const b = G.main.runPersona(5, persona);
  assert.strictEqual(JSON.stringify(a), JSON.stringify(b));   // 定局纯函数：复放逐字节同
});

test('enroll-less persona 不烧 rng：resolve 纯函数（rngCounter 终值 = 事件抽样预算内）', () => {
  const s = G.state.createInitialState(11);
  s.courses = ['math'];
  const rc = s.rngCounter;
  const e1 = G.endings.resolve(s), e2 = G.endings.resolve(s);
  assert.strictEqual(s.rngCounter, rc);                       // 五维+匹配零抽样（spec §2.3）
  assert.strictEqual(e1.id, e2.id);
});

// ---- Task9 修复环 R1：双位收口头部钉（reviewer Important#1）----
// 复刻读档 bug 形：翻转步 G.save.auto(main.js:51-53) 先于定局挂点，盘上 ended 自动档
// endingId 恒 ''；读档灌入后 step 首行旧版直接短路，endingId 永不补写 → renderEnded
// 落通用文案。裁定口径：ui 读档 handler 补一次 G.main.step(state) 走头部收口；
// 本钉以 ui-free 等价（直接 step 已 ended 态）钉住 main.step 行为，磁盘态走 JSON
// 往返解 realm（历次确立纪律）。
test('读档 ended 态入 step 头部收口：endingId 空补写同值，endReason 态不覆写，零烧 rng', () => {
  const persona = () => 'rest';
  const a = G.main.runPersona(5, persona);
  assert.ok(a.ended && a.endingId, 'live 路径先落已知 id 作对照: endingId=' + a.endingId);
  const known = a.endingId;                                   // 钉值取自 fixture，不硬猜
  const disk = JSON.parse(JSON.stringify(a));
  disk.endingId = '';                                         // 模拟盘上自动档形态
  const rc = disk.rngCounter;
  const s = G.main.step(disk);                                // 读档灌入等价：已 ended 入 step
  assert.strictEqual(s, disk);                                // step 恒返回同引用（契约不破）
  assert.strictEqual(s.endingId, known);                      // 头部 settleEnding 补写同值
  assert.strictEqual(s.rngCounter, rc);                       // 补写路径零烧 rngCounter
  const s2 = JSON.parse(JSON.stringify(a));
  s2.endingId = ''; s2.endReason = 'endGame';
  // P3c A2 通面收口（替代旧「endReason 留通不覆写」钉，spec 口径=显式条件）：
  // endReason 态现走 endings.resolve 分流——数据池无 endReason 型结局 ⇒ 内置兜底恒达。
  const s2r = G.main.step(s2);
  assert.strictEqual(s2r.endingId, G.endings.FALLBACK_ID);   // 不再留白 ''
  assert.strictEqual(s2r.rngCounter, rc);                    // 补写路径依旧零烧 rng
});

// ---- P3c A2：endGame cond 收口（通面 ⇒ 显式条件）----
const EARLY = { id: 'ed-early', title: '中途', lines: ['x', 'y'] };
const DIMHIGH = { id: 'ed-dim', cond: { academic: { min: 0 } }, title: '维', lines: ['x', 'y'] };
const WARN = { id: 'ed-warn2', require: { minFails: 2 }, title: '警', lines: ['x', 'y'] };
function earlyPool(eq) {
  return [Object.assign({}, EARLY, { cond: { endReason: { eq: eq } } }), DIMHIGH, WARN];
}
test('A2: endReason 态只领 cond.endReason 等值命中的结局，不串五维通面', () => {
  const s = S(); s.endReason = 'storm_night';
  s.courseGrades.math = { score: 96, gpa: 4, fail: false, bonus: 0 };  // 高学业也不领 ed-dim
  assert.strictEqual(G.endings.resolve(s, earlyPool('storm_night')).id, 'ed-early');
  const s2 = JSON.parse(JSON.stringify(s)); s2.endReason = 'other_reason';
  assert.strictEqual(G.endings.resolve(s2, earlyPool('storm_night')).id,
    G.endings.FALLBACK_ID, '等值不中 ⇒ 兜底，不落五维/警告结局');
});
test('A2: 自然定局不领 endReason 型结局（反向门）', () => {
  const s = S();
  s.courseGrades.math = { score: 96, gpa: 4, fail: false, bonus: 0 };
  assert.strictEqual(G.endings.resolve(s, earlyPool('storm_night')).id, 'ed-dim');
});
test('A2: 挂科硬闸不覆盖中途定局（minFails 型闸同收口）', () => {
  const s = S(); s.endReason = 'storm_night';
  s.courseGrades.math = { score: 50, gpa: 0, fail: true, bonus: 0 };
  s.courseGrades.eng = { score: 40, gpa: 0, fail: true, bonus: 0 };    // 两挂科
  assert.strictEqual(G.endings.resolve(s, earlyPool('storm_night')).id, 'ed-early',
    '早定局不被 ed-warn2 覆盖');
  const nat = S();
  nat.courseGrades.math = { score: 50, gpa: 0, fail: true, bonus: 0 };
  nat.courseGrades.eng = { score: 40, gpa: 0, fail: true, bonus: 0 };
  assert.strictEqual(G.endings.resolve(nat, earlyPool('storm_night')).id, 'ed-warn2',
    '自然路两挂仍走硬闸覆盖（现行为不动）');
});
test('A2: endReason 分流纯查询零烧 rng 且同 state 双跑等值', () => {
  const s = S(); s.endReason = 'r1';
  const pool = earlyPool('r1');
  const e1 = G.endings.resolve(s, pool), e2 = G.endings.resolve(s, pool);
  assert.strictEqual(e1.id, e2.id);
  assert.strictEqual(s.rngCounter, 0);
});
test('A2: checker 放行长 eq 的 endReason 条件、缺 eq 记 bad-ending-cond', () => {
  const good = [{ id: 'ok-e', title: 't', lines: ['a', 'b'],
                  cond: { endReason: { eq: 'storm_night' } } }];
  const bad = [{ id: 'bad-e', title: 't', lines: ['a', 'b'],
                 cond: { endReason: { min: 1 } } }];
  const poolEvents = G.events.pool();
  const locs = {}; G.data.locations.forEach(l => { locs[l.id] = l; });
  const okErrs = G.checker.checkAll(poolEvents, {
    locations: locs, courses: G.data.courses, endings: good });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(
    okErrs.filter(e => e.code !== 'manifest-gap'))), []);
  const badErrs = G.checker.checkAll(poolEvents, {
    locations: locs, courses: G.data.courses, endings: bad });
  assert.ok(badErrs.some(e => e.code === 'bad-ending-cond' && e.id === 'bad-e'));
});

module.exports = { cases };
