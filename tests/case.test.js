// tests/case.test.js — W1 剧本杀案件引擎：state.case/data.case/Game.case/effects.addClue/checker 两码。
// 钉面：默认零扰动（旧链整份 state 逐字节同）、同 seed 复放、add 幂等与零写拒收、
// 章节 unlockAt 推进、指认对/错（好感只扣一次）、收束幂等、旧档 sanitize 补键、
// checker 红样与现网零错、ES5 纪律、index.html 装载链、effects 原子接线。
'use strict';
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

const J = v => JSON.parse(JSON.stringify(v));           // vm realm → 宿主 realm（跨 realm 比较纪律）

// 全链（同 index.html 序；ui 不进 vm）：数据段含 data/case.js，引擎段 effects 后接 js/case.js。
function loadFull() {
  const c = H.makeContext();
  ['data/config.js','data/courses.js','data/locations.js','data/activities.js','data/npcs.js',
   'data/case.js','data/events/scripted.js','data/events/main.js','data/events/ambient.js',
   'js/state.js','js/rng.js','js/clock.js','js/content.js','js/schedule.js','js/map.js',
   'js/economy.js','js/fatigue.js','js/activities.js','js/dialogue.js',
   'js/rules.js','js/effects.js','js/case.js','js/events.js','js/scenes.js',
   'js/save.js','js/main.js'].forEach(f => H.load(c, f));
  return c;
}
// 旧链对照：与 loadFull 逐字同，只少 data/case.js + js/case.js 两行（装载对照钉）。
function loadNoCase() {
  const c = H.makeContext();
  ['data/config.js','data/courses.js','data/locations.js','data/activities.js','data/npcs.js',
   'data/events/scripted.js','data/events/main.js','data/events/ambient.js',
   'js/state.js','js/rng.js','js/clock.js','js/content.js','js/schedule.js','js/map.js',
   'js/economy.js','js/fatigue.js','js/activities.js','js/dialogue.js',
   'js/rules.js','js/effects.js','js/events.js','js/scenes.js',
   'js/save.js','js/main.js'].forEach(f => H.load(c, f));
  return c;
}
// 数据表缺席：js/case.js 在场但 data/case.js 不载 ⇒ 全部查询/写入软失败不抛。
function loadDataAbsent() {
  const c = H.makeContext();
  ['data/config.js','data/courses.js','data/locations.js','data/activities.js',
   'js/state.js','js/case.js'].forEach(f => H.load(c, f));
  return c;
}
// checker 装载链：事件全池 + npcs + 案件表（world 由壳侧同款索引组装）。
function loadChecker() {
  const c = H.makeContext();
  ['data/config.js','data/courses.js','data/locations.js','data/activities.js','data/npcs.js',
   'data/case.js','js/clock.js','js/state.js','js/rules.js','js/rng.js',
   'js/effects.js','js/events.js',
   'data/events/scripted.js','data/events/social.js','data/events/main.js','data/events/ambient.js',
   'js/checker.js'].forEach(f => H.load(c, f));
  return c;
}
function worldOf(c, caseData) {
  const locations = {}, activities = {};
  c.Game.data.locations.forEach(l => { locations[l.id] = l; });
  c.Game.data.activities.forEach(a => { activities[a.id] = a; });
  return { locations, activities, npcs: c.Game.data.npcs, caseData: caseData };
}
function fakeStore() {
  const m = {};
  return { getItem: k => (k in m ? m[k] : null),
           setItem: (k, v) => { m[k] = String(v); },
           removeItem: k => { delete m[k]; }, _dump: m };
}
function addAll(c, s) {
  c.Game.data.caseData.clues.forEach(cl => {
    assert.strictEqual(c.Game.case.add(s, cl.id).ok, true, '前置：数据面线索应可加 ' + cl.id);
  });
}
const EMPTY_CASE = { clues: {}, hit: '', verdict: '', asked: {} };

// ============================ 1. 基线 / 数据骨架 ============================
test('case: 新局 case 空、progress 与数据面同口径、查询面纯读零 rng', () => {
  const c = loadFull(); const G = c.Game, cd = G.data.caseData;
  const s = G.state.createInitialState(11);
  assert.strictEqual(JSON.stringify(s.case), JSON.stringify(EMPTY_CASE));
  const p = G.case.progress(s);
  assert.strictEqual(p.started, false, '新局未启动案件');
  assert.strictEqual(p.found, 0);
  assert.strictEqual(p.total, cd.clues.length);
  assert.strictEqual(p.chapter, cd.chapters[0].id, '新局须落首章（unlockAt:0）');
  assert.strictEqual(p.hit, '');
  assert.strictEqual(p.verdict, '');
  assert.strictEqual(JSON.stringify(p.canAccuse), '[]');
  const before = JSON.stringify(s);
  G.case.progress(s); G.case.list(s); G.case.has(s, cd.clues[0].id);
  G.case.chapterOf(s); G.case.canAccuse(s, cd.hypotheses[0].id);
  assert.strictEqual(JSON.stringify(s), before, '查询面零写 state');
  assert.strictEqual(s.rngCounter, 0);
});

test('case: 骨架 3 章 / 12 线索 / 3 假设 / 3 收束，needs·links·chapter 全可解析', () => {
  const c = loadFull(); const cd = c.Game.data.caseData;
  assert.strictEqual(cd.id, 'case-attendance');
  assert.strictEqual(cd.chapters.length, 3);
  assert.strictEqual(cd.clues.length, 12, 'W4 起 12 条（4/4/4）');
  assert.strictEqual(cd.hypotheses.length, 3);
  assert.strictEqual(cd.verdicts.length, 3);
  const chapterIds = {}, clueIds = {}, npcIds = {}, locIds = {};
  cd.chapters.forEach(ch => { chapterIds[ch.id] = 1; });
  cd.clues.forEach(cl => { clueIds[cl.id] = 1; });
  c.Game.data.npcs.forEach(n => { npcIds[n.id] = 1; });
  c.Game.data.locations.forEach(l => { locIds[l.id] = 1; });
  cd.clues.forEach(cl => {
    assert.ok(chapterIds[cl.chapter], cl.id + ' 的 chapter 不存在：' + cl.chapter);
    assert.ok(typeof cl.weight === 'number' && cl.weight > 0, cl.id + ' 的 weight 须为正数');
    cl.links.forEach(ep => {
      assert.ok(npcIds[ep] || locIds[ep] || clueIds[ep], cl.id + ' 的 link 悬空：' + ep);
    });
  });
  cd.hypotheses.forEach(h => h.needs.forEach(cid => {
    assert.ok(clueIds[cid], h.id + ' 的 needs 引用不存在线索：' + cid);
  }));
  const truths = cd.hypotheses.filter(h => h.rightFlag);
  assert.strictEqual(truths.length, 1, 'rightFlag 非空者＝唯一真相（data 头注约定）');
});

// ============================ 2. add / has / list ============================
test('case.add: 记 week/day、重复幂等、未知 id 拒收且 state 逐字节不动', () => {
  const c = loadFull(); const G = c.Game, cd = G.data.caseData;
  const s = G.state.createInitialState(12);
  s.week = 3; s.day = 5;
  const cl = cd.clues[0];
  const r = G.case.add(s, cl.id);
  assert.deepStrictEqual(J(r), { ok: true, added: true });
  assert.deepStrictEqual(J(s.case.clues[cl.id]), { week: 3, day: 5 });
  assert.strictEqual(G.case.has(s, cl.id), true);
  const before = JSON.stringify(s);
  assert.deepStrictEqual(J(G.case.add(s, cl.id)), { ok: true, added: false });
  assert.strictEqual(JSON.stringify(s), before, '重复获得不得改写首次周/日');
  const r3 = G.case.add(s, 'cl-ghost');
  assert.strictEqual(r3.ok, false);
  assert.ok(/unknown clue/.test(r3.reason), 'reason 须可审计：' + r3.reason);
  assert.strictEqual('added' in r3, false, '失败单不得带 added');
  assert.strictEqual(JSON.stringify(s), before, '坏 id 零写');
  assert.strictEqual(s.rngCounter, 0);
});

test('case.list: 数据表顺序、只列已获、week/day 元信息跟随', () => {
  const c = loadFull(); const G = c.Game, cd = G.data.caseData;
  const s = G.state.createInitialState(13);
  const last = cd.clues[cd.clues.length - 1];
  s.week = 4; s.day = 2; G.case.add(s, last.id);
  s.week = 5; s.day = 6; G.case.add(s, cd.clues[0].id);
  const out = G.case.list(s);
  assert.deepStrictEqual(J(out.map(x => x.id)), [cd.clues[0].id, last.id], '按数据序而非获得序');
  assert.strictEqual(out[0].title, cd.clues[0].title);
  assert.deepStrictEqual(J([out[0].week, out[0].day]), [5, 6]);
  assert.deepStrictEqual(J([out[1].week, out[1].day]), [4, 2]);
});

test('case: 数据表缺席时 add/accuse/verdict/progress 全部软失败不抛（旧清单兼容）', () => {
  const c = loadDataAbsent(); const G = c.Game;
  const s = G.state.createInitialState(14);
  assert.strictEqual(G.data.caseData, undefined);
  const r = G.case.add(s, 'cl-post');
  assert.strictEqual(r.ok, false);
  assert.ok(/missing/.test(r.reason));
  assert.strictEqual(G.case.has(s, 'cl-post'), false);
  assert.deepStrictEqual(J(G.case.list(s)), []);
  assert.strictEqual(G.case.chapterOf(s), '');
  assert.strictEqual(G.case.canAccuse(s, 'h-zhao').ok, false);
  assert.strictEqual(G.case.accuse(s, 'h-zhao').ok, false);
  assert.strictEqual(G.case.verdict(s, 'v-open').ok, false);
  assert.deepStrictEqual(J(G.case.progress(s)),
    { started: false, found: 0, total: 0, chapter: '', hit: '', verdict: '', canAccuse: [] });
});

// ============================ 3. 章节 / 指认闸 ============================
test('case.chapterOf: 按各章 unlockAt 随已获线索数推进（周数不参与）', () => {
  const c = loadFull(); const G = c.Game, cd = G.data.caseData;
  const s = G.state.createInitialState(15);
  assert.strictEqual(G.case.chapterOf(s), cd.chapters[0].id);
  let i = 0;
  cd.chapters.forEach((ch, idx) => {
    if (idx === 0) return;
    assert.ok(typeof ch.unlockAt === 'number' && ch.unlockAt <= cd.clues.length,
      ch.id + ' 的 unlockAt 须落在可达线索数内');
    while (i < ch.unlockAt) G.case.add(s, cd.clues[i++].id);
    assert.strictEqual(G.case.chapterOf(s), ch.id, '获 ' + ch.unlockAt + ' 条后应进 ' + ch.id);
  });
});

test('case.canAccuse: needs 未齐即 false 且 reasons 非空；min 另是一道总线索数闸', () => {
  const c = loadFull(); const G = c.Game, cd = G.data.caseData;
  const h = cd.hypotheses[0];
  const s = G.state.createInitialState(16);
  const missing = h.needs[h.needs.length - 1];
  // 先把所有非必需线索收齐 ⇒ 总数已过 min，单独隔离 needs 闸。
  cd.clues.forEach(cl => { if (cl.id !== missing) G.case.add(s, cl.id); });
  const r = G.case.canAccuse(s, h.id);
  assert.strictEqual(r.ok, false);
  assert.ok(r.reasons.length > 0, '不满足须给可显示原因');
  assert.ok(r.reasons.some(x => x.indexOf('还差') >= 0), r.reasons.join('/'));
  G.case.add(s, missing);
  assert.strictEqual(G.case.canAccuse(s, h.id).ok, true, 'needs 齐 + min 过应放行');

  // min 闸单独验证：只集齐 needs（found=needs.length < min）仍不可指认。
  const s2 = G.state.createInitialState(17);
  h.needs.forEach(cid => G.case.add(s2, cid));
  assert.ok(h.needs.length < h.min, '前置：本条假设的 needs 数应小于总线索门槛');
  const r2 = G.case.canAccuse(s2, h.id);
  assert.strictEqual(r2.ok, false);
  assert.ok(r2.reasons.some(x => x.indexOf('指认需') >= 0), r2.reasons.join('/'));
});

// ============================ 4. accuse 对 / 错 ============================
test('case.accuse(错): 好感只扣一次、asked 落账、重复调用零写、复算确定', () => {
  function setup() {
    const c = loadFull(); const G = c.Game;
    const s = G.state.createInitialState(18);
    addAll(c, s);
    const wrong = G.data.caseData.hypotheses.filter(h => !h.rightFlag)[0];
    const npc = wrong.wrongCost.npc;
    s.npcRelations[npc] = { affection: 30, stage: 1 };     // 负增量在 [0,100] 内可观察
    return { c, G, s, wrong, npc };
  }
  const a = setup();
  assert.ok(a.wrong, '数据面须有红鲱鱼假设');
  const rc = a.s.rngCounter;
  const r = a.G.case.accuse(a.s, a.wrong.id);
  assert.deepStrictEqual(J(r), { ok: true, correct: false, reasons: [] });
  assert.strictEqual(a.s.case.asked[a.wrong.id], true);
  assert.strictEqual(a.s.case.hit, '');
  const expected = Math.max(0, Math.min(100, 30 + a.wrong.wrongCost.aff));
  assert.strictEqual(a.s.npcRelations[a.npc].affection, expected, 'wrongCost 应只扣一次');
  assert.strictEqual(Object.keys(a.s.flags).length, 0, '错指认不发明 case_wrong_* 旗标');
  assert.strictEqual(a.s.rngCounter, rc);
  const after = JSON.stringify(a.s);
  assert.deepStrictEqual(J(a.G.case.accuse(a.s, a.wrong.id)), { ok: true, correct: false, reasons: [] });
  assert.strictEqual(JSON.stringify(a.s), after, '同一错误指认重复调用须零写（不重复扣好感）');
  const b = setup();
  b.G.case.accuse(b.s, b.wrong.id);
  assert.strictEqual(JSON.stringify(b.s), after, '同 seed 同路径复算逐字节同');
});

test('case.accuse(对)/verdict: hit+rightFlag；须先 hit；同 id 幂等、换 id 拒收不撤旧旗', () => {
  const c = loadFull(); const G = c.Game, cd = G.data.caseData;
  const s = G.state.createInitialState(19);
  addAll(c, s);
  const truth = cd.hypotheses.filter(h => h.rightFlag)[0];
  const v0 = cd.verdicts[0], v1 = cd.verdicts[1];
  const before = JSON.stringify(s);
  assert.strictEqual(G.case.verdict(s, v0.id).ok, false, '未指认不得收束');
  assert.strictEqual(JSON.stringify(s), before, '被拒收束零写');
  const r = G.case.accuse(s, truth.id);
  assert.deepStrictEqual(J(r), { ok: true, correct: true, reasons: [] });
  assert.strictEqual(s.case.hit, truth.id);
  assert.strictEqual(s.flags[truth.rightFlag], true);
  assert.strictEqual(G.case.canAccuse(s, truth.id).ok, false, '已指认即封盘');
  const rc = s.rngCounter;
  assert.strictEqual(G.case.verdict(s, v0.id).ok, true);
  assert.strictEqual(s.case.verdict, v0.id);
  assert.strictEqual(s.flags[v0.flag], true);
  const after = JSON.stringify(s);
  assert.strictEqual(G.case.verdict(s, v0.id).ok, true, '同 id 二次收束幂等返回 ok');
  assert.strictEqual(JSON.stringify(s), after, '同 id 二次收束零写');
  assert.strictEqual(G.case.verdict(s, v1.id).ok, false, '三选一：换 id 拒收');
  assert.strictEqual(JSON.stringify(s), after, '换 id 拒收零写，旧 flag 不撤不改');
  assert.strictEqual(s.case.verdict, v0.id);
  assert.strictEqual(s.flags[v1.flag], undefined);
  assert.strictEqual(s.rngCounter, rc);
});

// ============================ 5. 复放 / 存档 ============================
test('case: 同 seed 两次整局逐字节全等；不载案件模块的旧链整份 state 全等（零 rng）', () => {
  const a = loadFull().Game.main.runHeadless(4242);
  const b = loadFull().Game.main.runHeadless(4242);
  const n = loadNoCase().Game.main.runHeadless(4242);
  assert.strictEqual(JSON.stringify(a), JSON.stringify(b), '同 seed 整局终态逐字节全等');
  assert.strictEqual(JSON.stringify(a), JSON.stringify(n), '案件模块休眠时整份 state 须与旧链全等');
  assert.strictEqual(a.rngCounter, n.rngCounter, '案件面不得动 rngCounter');
  assert.strictEqual(Object.keys(a.case.clues).length, 0, '无内容发放 ⇒ 整局零线索');
});

test('save: 旧档缺 case 由 sanitize 补默认；带 case 存档 round-trip；SAVE_VERSION 仍 2', () => {
  const c = loadFull(); c.localStorage = fakeStore(); const G = c.Game;
  assert.strictEqual(G.data.config.SAVE_VERSION, 2, '加字段不 bump 版本');
  const legacy = G.state.createInitialState(7);
  delete legacy.case;
  c.localStorage.setItem('ucls:save:v1', JSON.stringify({ version: 2, state: legacy }));
  const lr = G.save.loadWithStatus();
  assert.strictEqual(lr.ok, true, '旧档须可读：' + lr.reason);
  assert.deepStrictEqual(J(lr.state.case), EMPTY_CASE, '缺键按同 seed 初值深拷贝补默认');
  assert.strictEqual(lr.state.seed, 7, '补默认不改原有字段');

  const s2 = G.state.createInitialState(8);
  s2.week = 4; s2.day = 2;
  const cl = G.data.caseData.clues[1];
  assert.strictEqual(G.case.add(s2, cl.id).ok, true);
  assert.strictEqual(G.save.save(s2), true);
  const loaded = G.save.load();
  assert.strictEqual(JSON.stringify(loaded), JSON.stringify(s2), '带 case 存档往返逐字节同');
  assert.deepStrictEqual(J(loaded.case.clues[cl.id]), { week: 4, day: 2 });
});

// ============================ 6. checker ============================
test('checker: 现网案件表零错零警；坏 fixture 同时报 bad-case-ref/bad-case-shape；不传跳过', () => {
  const c = loadChecker(); const G = c.Game;
  const errs = G.checker.checkAll(G.events.pool(), worldOf(c, G.data.caseData));
  assert.deepStrictEqual(J(errs), [], JSON.stringify(J(errs)));
  assert.deepStrictEqual(J(errs.warnings || []), [], '现网案件表不得有 warning');
  // P3a 在场制兼容：world.caseData 缺席整段跳过，不得凭空报案件码。
  const compat = G.checker.checkAll(G.events.pool(), worldOf(c, null));
  assert.ok(compat.map(e => e.code).every(x => x !== 'bad-case-ref' && x !== 'bad-case-shape'));
  // 红样：一份到处是洞的表，两类码都必须出现。
  const bad = J(G.data.caseData);
  bad.clues[0].chapter = 'ch-ghost';                    // ref：坏章
  bad.clues[0].links.push('npc_ghost');                 // ref：坏链接端点
  bad.clues[1].title = '';                              // shape：缺 title
  bad.clues[2].weight = 0;                              // shape：非正 weight
  bad.clues.push({ chapter: 'ch1', title: '缺 id', text: 'x', source: 'phone', links: [], weight: 1 });
  bad.clues.push({ id: bad.clues[2].id, chapter: 'ch1', title: '撞号', text: 'x',
                   source: 'phone', links: [], weight: 1 });          // shape：同表撞号
  bad.hypotheses[0].needs.push('cl-ghost');             // ref：坏 needs
  bad.hypotheses[1].needs = 'cl-post';                  // shape：needs 非数组
  bad.hypotheses[1].min = 0;                            // shape：min 非正整数
  bad.hypotheses[2].wrongCost.npc = 'npc_ghost';        // ref：坏 wrongCost.npc
  bad.verdicts[0].flag = '';                            // ref：空收束 flag
  bad.verdicts[1].text = '';                            // shape：缺 text
  bad.verdicts.push({ id: bad.clues[0].id, text: '跨表撞号', flag: 'case_x' }); // shape：跨表撞号
  const codes = J(G.checker.checkAll([], worldOf(c, bad))).map(e => e.code);
  assert.ok(codes.indexOf('bad-case-ref') >= 0, '红样须报 bad-case-ref：' + codes.join(','));
  assert.ok(codes.indexOf('bad-case-shape') >= 0, '红样须报 bad-case-shape：' + codes.join(','));
  assert.ok(codes.filter(x => x === 'bad-case-ref').length >= 4);
  assert.ok(codes.filter(x => x === 'bad-case-shape').length >= 5);
});

// ============================ 7. effects 原子 / 纪律 / 装载链 ============================
test('effects.addClue: 内容原子委托 Game.case；未知 id 必抛；模块缺席只在调用时抛', () => {
  const c = loadFull(); const G = c.Game, s = G.state.createInitialState(20);
  s.week = 5; s.day = 6;
  const cl = G.data.caseData.clues[0];
  const rc = s.rngCounter;
  G.effects.apply(s, [{ addClue: cl.id }]);
  assert.strictEqual(G.case.has(s, cl.id), true);
  assert.deepStrictEqual(J(s.case.clues[cl.id]), { week: 5, day: 6 });
  assert.strictEqual(s.rngCounter, rc);
  const before = JSON.stringify(s);
  assert.throws(() => G.effects.apply(s, [{ addClue: 'cl-ghost' }]), /unknown clue: cl-ghost/);
  assert.strictEqual(JSON.stringify(s), before, '坏 id 抛前不得写 state');

  const nc = loadNoCase();
  const s2 = nc.Game.state.createInitialState(21);
  const before2 = JSON.stringify(s2);
  assert.strictEqual(nc.Game.case, undefined, '旧链确实不载案件模块');
  assert.throws(() => nc.Game.effects.apply(s2, [{ addClue: 'cl-post' }]),
    /case engine missing: addClue cl-post/);
  assert.strictEqual(JSON.stringify(s2), before2, '缺席抛错也不得写 state');
});

test('ES5 纪律: data/case.js 与 js/case.js 代码面零 let/const/箭头/模板字面量', () => {
  ['data/case.js', 'js/case.js'].forEach(rel => {
    const src = fs.readFileSync(path.join(H.ROOT, rel), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
    assert.ok(!/(^|[^\w$])(let|const)[ \t]/m.test(src), rel + ' 代码含 let/const');
    assert.ok(!/=>/.test(src), rel + ' 代码含箭头函数');
    assert.ok(!/`/.test(src), rel + ' 代码含模板字面量');
    assert.ok(!/(^|[^\w$])(class|import|export)[ \t]/m.test(src), rel + ' 代码含 ES6 关键字');
  });
});

test('index.html: 装载链钉——data/case.js 在 npcs 之后、js/case.js 在 effects 之后 main 之前', () => {
  const html = fs.readFileSync(path.join(H.ROOT, 'index.html'), 'utf8');
  const at = k => html.indexOf('<script src="' + k + '">');
  assert.ok(at('data/case.js') >= 0, 'index.html 缺 data/case.js');
  assert.ok(at('data/npcs.js') < at('data/case.js'), 'data/case.js 须在 data/npcs.js 之后');
  assert.ok(at('data/case.js') < at('js/state.js'), 'data/case.js 须在数据段内');
  assert.ok(at('js/case.js') >= 0, 'index.html 缺 js/case.js');
  assert.ok(at('js/effects.js') < at('js/case.js'), 'js/case.js 须在 effects.js 之后（addClue 委托）');
  assert.ok(at('js/case.js') < at('js/main.js'), 'js/case.js 须在 main.js 之前');
  assert.ok(at('js/case.js') < at('js/ui.js'), 'js/case.js 须在 ui.js 之前');
});

module.exports = { cases };
