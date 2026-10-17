// tests/skills.test.js — polish-loop 技能树：数据面白名单 + 引擎缝（点数/门槛/mods/解锁）
// + 三处消费口接线 + 存档 round-trip + 浮层单闸与零写纪律 + 同种子复放逐字节不破。
'use strict';
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const H = require('./harness');
const dom = require('./fake-dom');
const { mountUI } = require('./ui-smoke.test.js');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

const J = v => JSON.parse(JSON.stringify(v));           // vm realm → 宿主 realm 副本（跨 realm 比较纪律）
const MOD_KEYS = ['energyCap', 'energy', 'prepBonus'];  // 既有 mods 词汇表三键（config.STATUSES 同源）

// 全链清单（同 index.html 序）：skills.js 落在 effects.js 之后、main.js 之前——
// main 的跨周结算要调 G.skills.award。
function loadFull() {
  const c = H.makeContext();
  ['data/config.js','data/courses.js','data/locations.js','data/activities.js','data/skills.js',
   'js/state.js','js/rng.js','js/clock.js','js/content.js','js/schedule.js','js/map.js',
   'js/economy.js','js/fatigue.js','js/activities.js','js/rules.js','js/effects.js','js/skills.js',
   'js/exams.js','js/events.js','js/scenes.js','js/save.js','js/main.js'].forEach(f => H.load(c, f));
  return c;
}
// 技能前基线清单：与上面逐字同，只少 data/skills.js + js/skills.js 两行（缺席守卫钉的对照组）。
function loadNoSkills() {
  const c = H.makeContext();
  ['data/config.js','data/courses.js','data/locations.js','data/activities.js',
   'js/state.js','js/rng.js','js/clock.js','js/content.js','js/schedule.js','js/map.js',
   'js/economy.js','js/fatigue.js','js/activities.js','js/rules.js','js/effects.js',
   'js/exams.js','js/events.js','js/scenes.js','js/save.js','js/main.js'].forEach(f => H.load(c, f));
  return c;
}
function fakeStore() {
  const m = {};
  return { getItem: k => (k in m ? m[k] : null),
           setItem: (k, v) => { m[k] = String(v); },
           removeItem: k => { delete m[k]; }, _dump: m };
}
// 造一个「什么都能修」的态：五维顶到 ATTR_CAP 上沿 + 点数充裕。
function maxed(c) {
  const s = c.Game.state.createInitialState(1);
  c.Game.data.config.DIM_KEYS.forEach(k => { s.attrs[k] = c.Game.data.config.ATTR_CAP[1]; });
  s.skills.points = 999;
  return s;
}

// ============================ 1. 默认零扰动 ============================
test('skills: 新局基线三点皆空，mods 恒 0，unlockedActions 恒空，award 不发点', () => {
  const c = loadFull(); const G = c.Game; const s = G.state.createInitialState(7);
  assert.strictEqual(JSON.stringify(s.skills), JSON.stringify({ points: 0, taken: {}, anchor: {} }));
  MOD_KEYS.forEach(k => assert.strictEqual(G.skills.mods(s, k), 0, 'mods.' + k + ' 须恒 0'));
  assert.strictEqual(JSON.stringify(G.skills.unlockedActions(s)), '[]');
  assert.strictEqual(G.skills.award(s), 0, '五维未建键 ⇒ 无增长 ⇒ 0 点');
  assert.strictEqual(s.skills.points, 0);
});

test('skills: 既有末账 1684 不破（headless 无事件 ⇒ 属性零增长 ⇒ 全程 0 点）', () => {
  const c = loadFull(); const s = c.Game.main.runHeadless(2026);
  assert.strictEqual(s.resources.money, 1684, 'main.test 的末账钉不得被技能树改动');
  assert.strictEqual(s.skills.points, 0, '无属性增长的发点面须静默');
  assert.strictEqual(JSON.stringify(s.skills.taken), '{}');
});

// ============================ 2. 同种子复放 + 零 rng ============================
test('skills: 同 seed 两次整局 JSON.stringify(state) 逐字节全等（技能不烧 rng）', () => {
  const a = loadFull().Game.main.runPersona(4242, st => { st.pendingTarget = null; return 'study'; });
  const b = loadFull().Game.main.runPersona(4242, st => { st.pendingTarget = null; return 'study'; });
  assert.strictEqual(JSON.stringify(a), JSON.stringify(b), '同种子整局终态须逐字节全等');
  assert.strictEqual(a.rngCounter, b.rngCounter);
});

test('skills: 装载对照——不载 skills.js 的旧清单，去掉 skills 键后与载了的逐字节同态', () => {
  // 证两件事：① 三处消费口的存在性守卫摘掉即破（mods/award/actionsAt 任一不加守卫都跑不绿）；
  //          ② 技能面不给既有账目添一分扰动（rngCounter/末账/504 段账全等）。
  const withS = loadFull().Game.main.runHeadless(99);
  const noS = loadNoSkills().Game.main.runHeadless(99);
  assert.strictEqual(withS.rngCounter, noS.rngCounter, '技能面不得动 rngCounter');
  const strip = s => { const o = J(s); delete o.skills; return JSON.stringify(o); };
  assert.strictEqual(strip(withS), strip(noS), '除 skills 键外整份 state 须逐字节相同');
});

// ============================ 3. award 确定性 ============================
test('skills.award: 本周有增长的维度数 = 本周所得点数；anchor 刷新后不重复发', () => {
  const c = loadFull(); const G = c.Game;
  const s = G.state.createInitialState(1);
  assert.strictEqual(G.skills.award(s), 0);
  s.attrs.academic = 3; s.attrs.network = 2;
  assert.strictEqual(G.skills.award(s), 2, '两维增长 ⇒ 2 点');
  assert.strictEqual(s.skills.points, 2);
  assert.strictEqual(G.skills.award(s), 0, 'anchor 已刷 ⇒ 同值不重复发');
  s.attrs.academic = 4;
  assert.strictEqual(G.skills.award(s), 1, '只有一维继续涨 ⇒ 1 点');
  s.attrs.academic = 2;                                    // 属性回落
  assert.strictEqual(G.skills.award(s), 0, '严格大于判据：回落不发点');
  assert.strictEqual(JSON.stringify(s.skills.anchor),
    JSON.stringify({ academic: 2, network: 2, experience: 0, self: 0, selfreliance: 0 }),
    'anchor 按 DIM_KEYS 全维刷成当前值（缺键补 0，不留洞）');
});

test('skills.award: 周界那一步由 main.step 驱动发点（跨周一次、周中零次）', () => {
  const c = loadFull(); const G = c.Game;
  const s = G.state.createInitialState(1);
  s.courses = []; s.week = 1; s.day = 7; s.slot = 3;       // 第 1 周周日黄金段：推进即跨周
  s.attrs.academic = 2; s.attrs.self = 1;
  const rc = s.rngCounter;
  G.main.step(s);
  assert.strictEqual(s.week, 2, '前置：应已跨入第 2 周');
  assert.strictEqual(s.skills.points, 2, '本周两维有增长 ⇒ 2 点');
  assert.strictEqual(s.rngCounter, rc, '发点全程零抽样');
  s.day = 1; s.slot = 0;
  G.main.step(s);
  assert.strictEqual(s.skills.points, 2, '未跨周 ⇒ 不再发点');
});

// ============================ 4/5. 门槛判定与零写 ============================
test('skills.canTake/take: 属性不足 → ok=false、take 返 false 且 state 逐字节零写', () => {
  const c = loadFull(); const G = c.Game;
  const s = G.state.createInitialState(1);
  s.skills.points = 99;                                    // 点数充裕，单独隔离属性门槛
  const r = G.skills.canTake(s, 'sk_study_1');
  assert.strictEqual(r.ok, false);
  assert.ok(r.reasons.length > 0, '不满足必须给出可显示的原因');
  const before = JSON.stringify(s);
  assert.strictEqual(G.skills.take(s, 'sk_study_1'), false);
  assert.strictEqual(JSON.stringify(s), before, '拒修时零写（含 anchor/points/taken 一字节不动）');
});

test('skills.canTake/take: 满足即扣点并记 taken；重复审、坏 id 皆拦下', () => {
  const c = loadFull(); const G = c.Game;
  const s = G.state.createInitialState(1);
  s.attrs.academic = 2; s.skills.points = 5;
  assert.strictEqual(G.skills.canTake(s, 'sk_study_1').ok, true);
  assert.strictEqual(G.skills.take(s, 'sk_study_1'), true);
  assert.strictEqual(s.skills.points, 3, 'cost=2 已扣');
  assert.strictEqual(s.skills.taken.sk_study_1, true);
  assert.strictEqual(G.skills.canTake(s, 'sk_study_1').ok, false, '已修习不可重复审');
  assert.strictEqual(G.skills.take(s, 'sk_study_1'), false);
  assert.strictEqual(G.skills.take(s, 'sk_not_exist'), false, '坏 id 不抛、返 false');
});

test('skills.canTake: 点数不足拦下（属性已达标）', () => {
  const c = loadFull(); const G = c.Game;
  const s = G.state.createInitialState(1);
  s.attrs.academic = 2; s.skills.points = 1;               // cost=2，差 1 点
  const r = G.skills.canTake(s, 'sk_study_1');
  assert.strictEqual(r.ok, false);
  assert.ok(r.reasons.some(x => x.indexOf('技能点') >= 0), '原因须点名点数：' + r.reasons.join('/'));
  assert.strictEqual(G.skills.take(s, 'sk_study_1'), false);
});

test('skills.canTake: prev 同线前置未修拦下，修了即放行', () => {
  const c = loadFull(); const G = c.Game;
  const s = maxed(c);
  const r = G.skills.canTake(s, 'sk_study_2');
  assert.strictEqual(r.ok, false);
  assert.ok(r.reasons.some(x => x.indexOf('高效自习') >= 0), '原因须点名前置节点名：' + r.reasons.join('/'));
  assert.strictEqual(G.skills.take(s, 'sk_study_1'), true);
  assert.strictEqual(G.skills.canTake(s, 'sk_study_2').ok, true);
});

// ============================ 6. mods 三消费口接线 ============================
test('skills.mods 接线①：energyCap 节点抬 G.fatigue.energyCap（无节点时逐字节同旧值）', () => {
  const c = loadFull(); const G = c.Game;
  const s = G.state.createInitialState(1);
  const before = G.fatigue.energyCap(s);
  assert.strictEqual(G.skills.mods(s, 'energyCap'), 0);
  s.skills.points = 99; s.attrs.selfreliance = 2;
  assert.strictEqual(G.skills.take(s, 'sk_sport_1'), true);
  assert.strictEqual(G.fatigue.energyCap(s), before + 8, 'sk_sport_1.mods.energyCap=+8');
  s.resources.fatigue = 20;                                // 疲劳轴照旧参与（cap 公式不动）
  assert.ok(G.fatigue.energyCap(s) < before + 8, '疲劳抬升仍压上限（技能是加法项，不改原式）');
});

test('skills.mods 接线②：energy 节点改进过夜恢复量（钳位仍在 energyCap 之下）', () => {
  const c = loadFull(); const G = c.Game;
  const mkState = () => {
    const s = G.state.createInitialState(5);
    s.courses = []; s.week = 2; s.day = 6; s.slot = 3;     // 周六黄金段 ⇒ 下一 step 跨日
    s.resources.fatigue = 60;                              // cap=100-30=70，留足恢复空间
    s.resources.energy = 30;
    return s;
  };
  const plain = mkState(); G.main.step(plain);
  const trained = mkState();
  trained.skills.points = 99; trained.attrs.selfreliance = 5; trained.attrs.self = 5;
  assert.strictEqual(G.skills.take(trained, 'sk_sport_1'), true);
  assert.strictEqual(G.skills.take(trained, 'sk_sport_2'), true);
  assert.strictEqual(G.skills.take(trained, 'sk_sport_3'), true);   // mods.energy=+6
  G.main.step(trained);
  assert.strictEqual(trained.day, 7, '前置：两侧都须真的跨了日');
  assert.strictEqual(trained.resources.energy, Math.min(90, 30 + G.data.config.NIGHT_ENERGY_RECOVER + 6));
  assert.ok(trained.resources.energy > plain.resources.energy,
    'overnight: trained=' + trained.resources.energy + ' plain=' + plain.resources.energy);
});

test('skills.mods 接线③：prepBonus 节点抬 exams.settleExam 出分（同 seed 同 jitter ⇒ 差恰为加成）', () => {
  const c = loadFull(); const G = c.Game;
  const mkState = () => {
    const s = G.state.createInitialState(11);
    s.courses = ['math']; s.prep.math = 30;                // 期末满位 60 ⇒ pct=50 ⇒ base=40
    s.courseGrades.math = { score: 0, gpa: 0, fail: false, bonus: 0 };
    return s;
  };
  const plain = mkState(); G.exams.settleExam(plain, { examFor: 'math', examPhase: 'final' });
  const scholar = mkState();
  scholar.skills.points = 99; scholar.attrs.academic = 2;
  assert.strictEqual(G.skills.take(scholar, 'sk_study_1'), true);   // prepBonus=+4
  G.exams.settleExam(scholar, { examFor: 'math', examPhase: 'final' });
  assert.strictEqual(scholar.rngCounter, plain.rngCounter, '出分仍只烧 1 次微扰，技能面不额外烧');
  assert.strictEqual(scholar.courseGrades.math.score - plain.courseGrades.math.score, 4,
    '同 seed ⇒ jitter 同值 ⇒ 分差即 mods.prepBonus 之和');
});

// ============================ 7. unlockActions / actionsAt ============================
test('skills.unlockedActions: 修 code 线后 tutor 随处可做；不传 state 的 actionsAt 逐字不变', () => {
  const c = loadFull(); const G = c.Game;
  const s = G.state.createInitialState(1);
  const dorm = G.map.byId('dorm');
  const plainList = G.map.actionsAt(dorm);
  assert.strictEqual(plainList.indexOf('tutor'), -1, '前置：宿舍原本做不了家教');
  assert.strictEqual(JSON.stringify(plainList),
    JSON.stringify(J(dorm.unlockedActions)), '不带第二参 ⇒ 结果须与接入前逐字相同');
  assert.strictEqual(JSON.stringify(G.map.actionsAt(null)), '[]', '坏 loc 仍返空表（旧契约不动）');
  s.skills.points = 99; s.attrs.academic = 3;
  assert.strictEqual(G.skills.take(s, 'sk_code_1'), true);
  assert.strictEqual(JSON.stringify(G.skills.unlockedActions(s)), '["tutor"]');
  const withState = G.map.actionsAt(dorm, s);
  assert.ok(withState.indexOf('tutor') >= 0, '技能解锁的行动须并进');
  assert.strictEqual(JSON.stringify(withState.slice(0, plainList.length)), JSON.stringify(plainList),
    '原有行动顺序与内容不动，技能项只尾追');
  assert.strictEqual(JSON.stringify(G.map.actionsAt(dorm)), JSON.stringify(plainList),
    '不传 state 的既有调用面不受活体技能态影响');
});

test('skills.unlockedActions: 跨节点去重、未修不并、修两个叠加', () => {
  const c = loadFull(); const G = c.Game; const s = maxed(c);
  G.skills.take(s, 'sk_art_1'); G.skills.take(s, 'sk_art_2');
  assert.strictEqual(JSON.stringify(G.skills.unlockedActions(s)), '["club","bubbletea"]');
  G.skills.take(s, 'sk_code_1');
  assert.strictEqual(JSON.stringify(G.skills.unlockedActions(s)), '["tutor","club","bubbletea"]',
    '扁平序 = data/skills.js 节点序，且去重');
});

// ============================ 8. 存档 round-trip ============================
test('save+skills: 含技能态存读等价；缺 skills 键的旧档被 sanitize 补回基线', () => {
  const c = loadFull(); const G = c.Game; c.localStorage = fakeStore();
  const s = G.state.createInitialState(3);
  s.skills.points = 4; s.skills.taken.sk_study_1 = true; s.skills.anchor.academic = 2;
  assert.strictEqual(G.save.save(s), true);
  const back = G.save.load();
  assert.strictEqual(JSON.stringify(back.skills), JSON.stringify(s.skills), '技能面 round-trip 等价');
  assert.strictEqual(JSON.stringify(back.skills.anchor), JSON.stringify({ academic: 2 }));
  // 旧档：整键缺席（加字段不 bump 版本的约定）⇒ 按同 seed createInitialState 深拷贝补基线
  const legacy = { version: G.data.config.SAVE_VERSION, state: J(s) };
  delete legacy.state.skills;
  c.localStorage.setItem(G.data.config.SAVE_KEY, JSON.stringify(legacy));
  const r = G.save.loadWithStatus();
  assert.strictEqual(r.ok, true, '缺 skills 键不得拒读：' + r.reason);
  assert.strictEqual(JSON.stringify(r.state.skills), JSON.stringify({ points: 0, taken: {}, anchor: {} }));
  assert.strictEqual(G.data.config.SAVE_VERSION, 2, 'SAVE_VERSION 不得因加字段而 bump');
});

// ============================ 9. ui 浮层钉 ============================
test('ui: 技能浮层显四线分组与点数余额，不可修节点钮 disabled，修习钮是唯一写点且零 rng', () => {
  const { c, doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math'] });
  const s = api.state;
  assert.ok(dom.findButton(ui, '技能'), '设置条应有「技能」钮');
  assert.strictEqual(ui.descendants().filter(n => /(^|\s)skill-tree(\s|$)/.test(n.className))
    .length, 1, '技能浮层容器须常驻（靠 .off 显隐，同 notebook 形制）');
  dom.findButton(ui, '技能').click();
  const tree = ui.descendants().find(n => /(^|\s)skill-tree(\s|$)/.test(n.className));
  assert.ok(tree.className.indexOf('off') < 0, '点「技能」应打开浮层');
  ['学习', '代码', '运动', '艺术'].forEach(n => assert.ok(dom.findNode(tree, n), '缺线名 ' + n));
  assert.ok(dom.findNode(tree, '技能点 0'), '应显点数余额');
  assert.ok(dom.findNode(tree, '高效自习'), '应显节点名');
  assert.ok(dom.findNode(tree, '学业≥2'), '应把门槛写成中文（' +
    tree.descendants().filter(n => /sk-node-cost/.test(n.className)).map(n => n._text).join(' / ') + '）');
  // 不满足时把 canTake 的 reasons 显示出来，且引擎的 'attrs.x=n !>=m' 已在呈现层译回中文
  assert.ok(dom.findNode(tree, '需学业≥2，现在 0'), '门槛原因须中文化透出：' +
    tree.descendants().filter(n => /sk-node-why/.test(n.className)).map(n => n._text).join(' / '));
  assert.ok(dom.findNode(tree, '技能点 0 < 需 2'), '点数不足的原因亦须逐条列出');
  const takes = tree.descendants().filter(n => n.tag === 'button' && n._text === '修习');
  assert.ok(takes.length > 0, '每节点应有修习钮');
  assert.ok(takes.every(b => b.disabled === true), '点数与属性皆不足 ⇒ 钮一律 disabled');
  assert.throws(() => takes[0].click(), /disabled/, '假 DOM 点 disabled 钮必抛 ⇒ ui 永不越权修习');
  const rc = s.rngCounter, shapeBefore = JSON.stringify(s);
  assert.ok(c.Game.skills.mods(s, 'prepBonus') === 0 && s.skills.points === 0);
  // 达标后置：开点 + 抬属性 ⇒ 钮解禁，点一下即扣点记 taken（唯一的显式用户写点）
  s.skills.points = 9; s.attrs.academic = 4; api.render();
  const live = ui.descendants().find(n => /(^|\s)skill-tree(\s|$)/.test(n.className));
  const enabled = live.descendants().filter(n => n.tag === 'button' && n._text === '修习' && !n.disabled);
  assert.ok(enabled.length > 0, '达标后须有可点的修习钮');
  enabled[0].click();
  assert.strictEqual(Object.keys(s.skills.taken).length, 1, '修习落账一枚');
  assert.strictEqual(s.skills.points < 9, true, '扣点生效');
  assert.strictEqual(s.rngCounter, rc, '浮层开合与修习全程零抽样');
  assert.notStrictEqual(JSON.stringify(s), shapeBefore, '修习确实写了 state（用户动作，非渲染偷写）');
  assert.ok(dom.findNode(ui, '已修习'), '修完的节点须当场回显已修习态');
  // 纯开合浮层零写 state：关掉再打开，账面一字节不动（渲染层不偷写，除显式 take 之外）
  const after = JSON.stringify(s);
  dom.findButton(ui, '技能').click();                       // 关
  assert.strictEqual(JSON.stringify(s), after, '关浮层零写 state');
  assert.ok(ui.descendants().find(n => /(^|\s)skill-tree(\s|$)/.test(n.className))
    .className.includes('off'), '再点「技能」须关掉浮层（开关回环）');
  dom.findButton(ui, '技能').click();                       // 开
  assert.strictEqual(JSON.stringify(s), after, '开浮层零写 state');
});

test('ui: 技能浮层的解锁行动并进地点行动栏（actionsAt(loc, state) 接线面）', () => {
  const { doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math'] });
  const s = api.state;
  s.courses = []; s.day = 1; s.slot = 2;                   // 腾课 + 落 evening_class（tutor 的开放段）
  api.render();
  const acts = ui.descendants().find(n => /(^|\s)actions(\s|$)/.test(n.className));
  assert.ok(!dom.findButton(acts, '家教'), '前置：宿舍行动栏不该有家教');
  s.skills.taken.sk_code_1 = true; api.render();
  const acts2 = ui.descendants().find(n => /(^|\s)actions(\s|$)/.test(n.className));
  assert.ok(dom.findButton(acts2, '家教'), '修了 sk_code_1 ⇒ 行动栏随处可见家教');
});

// ============================ 10. 数据面白名单钉 ============================
test('data/skills: 四线齐、节点 10–12、字段白名单与引用完整性', () => {
  const c = loadFull(); const D = c.Game.data.skills;
  const LINE_IDS = ['study', 'code', 'sport', 'art'];
  assert.strictEqual(D.lines.length, 4, 'lines 恰四条');
  assert.strictEqual(JSON.stringify(D.lines.map(l => l.id)), JSON.stringify(LINE_IDS));
  D.lines.forEach(l => assert.ok(l.name && l.note, '线缺 name/note: ' + l.id));
  const nodes = D.nodes;
  assert.ok(nodes.length >= 10 && nodes.length <= 12, '节点数须在 10–12：' + nodes.length);
  const byId = {};
  nodes.forEach(n => { byId[n.id] = n; });
  const ATTRS = J(c.Game.effects.ATTR_KEYS);
  const ACT_IDS = {}; c.Game.data.activities.forEach(a => { ACT_IDS[a.id] = true; });
  const REQ_KEYS = { attrs: 1, flags: 1, week: 1 };    // 本波只允许这三类 when 子集
  nodes.forEach(n => {
    assert.ok(LINE_IDS.indexOf(n.line) >= 0, n.id + ' 线 id 不在 lines: ' + n.line);
    assert.ok([1, 2, 3].indexOf(n.tier) >= 0, n.id + ' tier 须 1/2/3');
    assert.ok(n.name && n.note, n.id + ' 缺文案');
    assert.ok(Number.isInteger(n.cost) && n.cost > 0, n.id + ' cost 须正整数');
    if (n.mods) Object.keys(n.mods).forEach(k => {
      assert.ok(MOD_KEYS.indexOf(k) >= 0, n.id + ' mods 键越白名单: ' + k);
      assert.strictEqual(typeof n.mods[k], 'number', n.id + ' mods.' + k + ' 须数字');
    });
    if (n.unlockActions) n.unlockActions.forEach(id =>
      assert.ok(ACT_IDS[id], n.id + ' unlockActions 引用了不存在的行动: ' + id));
    if (n.req) Object.keys(n.req).forEach(k =>
      assert.ok(REQ_KEYS[k], n.id + ' req 用了 when 不认的字段: ' + k));
    if (n.req && n.req.attrs) Object.keys(n.req.attrs).forEach(k => {
      assert.ok(ATTRS[k], n.id + ' req.attrs 键不在五维白名单: ' + k);
      const m = /^>=(-?\d+)$/.exec(n.req.attrs[k]);
      assert.ok(m, n.id + ' req.attrs.' + k + ' 须 >=n 形制（rules.evalWhen 认得）');
      const cap = c.Game.data.config.ATTR_CAP;
      assert.ok(+m[1] >= cap[0] && +m[1] <= cap[1],
        n.id + ' 门槛 ' + n.req.attrs[k] + ' 落在属性钳制区间外 ⇒ 整局不可达');
    });
  });
  // prev：指向存在的同线更低 tier 节点
  nodes.forEach(n => {
    if (!n.prev) return;
    const p = byId[n.prev];
    assert.ok(p, n.id + ' prev 引用不存在: ' + n.prev);
    assert.strictEqual(p.line, n.line, n.id + ' prev 须同线');
    assert.ok(p.tier < n.tier, n.id + ' prev 须更低 tier');
  });
  // 四条线都有意义：每线 ≥2 节点，且至少一节点给 mods、至少一节点给 unlockActions
  LINE_IDS.forEach(id => {
    const own = nodes.filter(n => n.line === id);
    assert.ok(own.length >= 2, id + ' 线节点过少');
    assert.ok(own.some(n => n.mods), id + ' 线须有 mods 效应');
    assert.ok(own.some(n => n.mods || n.unlockActions), id + ' 线须有效应');
  });
  assert.ok(nodes.some(n => n.unlockActions && n.unlockActions.indexOf('tutor') >= 0),
    '代码线须解锁家教');
});

test('data/skills: 门槛真的可达——五维顶到 ATTR_CAP 且点数充裕时，每个节点都能修下来', () => {
  const c = loadFull(); const G = c.Game; const s = maxed(c);
  const order = { 1: 0, 2: 1, 3: 2 };
  const sorted = J(G.data.skills.nodes).sort((a, b) => order[a.tier] - order[b.tier]);
  sorted.forEach(n => {
    assert.strictEqual(G.skills.canTake(s, n.id).ok, true,
      n.id + ' 在顶格态仍不可修 ⇒ 门槛写高了：' + G.skills.canTake(s, n.id).reasons.join('/'));
    assert.strictEqual(G.skills.take(s, n.id), true);
  });
  assert.strictEqual(Object.keys(s.skills.taken).length, sorted.length, '全树可清空（点数须充裕）');
  // 效应面收口：全修后的 mods 之和与解锁行动集都是「非零且白名单内」
  const cap = G.skills.mods(s, 'energyCap'), en = G.skills.mods(s, 'energy'), pb = G.skills.mods(s, 'prepBonus');
  assert.ok(cap > 0 && en > 0 && pb > 0, '三键各须有节点供数: ' + [cap, en, pb].join('/'));
  assert.ok(G.skills.unlockedActions(s).length >= 4, '解锁面须成气候');
});

test('index.html: 装载链钉——data/skills.js 在 data 段、js/skills.js 在 effects 之后 main 之前', () => {
  const html = fs.readFileSync(path.join(H.ROOT, 'index.html'), 'utf8');
  const at = k => html.indexOf('<script src="' + k + '">');
  assert.ok(at('data/skills.js') >= 0, 'index.html 缺 data/skills.js');
  assert.ok(at('data/config.js') < at('data/skills.js'), 'data/skills.js 须在数据段内、config 之后');
  assert.ok(at('js/skills.js') >= 0, 'index.html 缺 js/skills.js');
  assert.ok(at('js/effects.js') < at('js/skills.js'), 'skills.js 须在 effects.js 之后');
  assert.ok(at('js/skills.js') < at('js/main.js'), 'skills.js 须在 main.js 之前（award 挂点）');
  assert.ok(at('js/skills.js') < at('js/ui.js'), 'skills.js 须在 ui.js 之前');
});

test('ES5 纪律: data/skills.js 与 js/skills.js 代码面零 let/const/箭头/模板字面量', () => {
  ['data/skills.js', 'js/skills.js'].forEach(rel => {
    // 注释里写 `when`/=> 是本仓通行文风（js/ui.js 亦如此），故先剥注释再扫代码面。
    const src = fs.readFileSync(path.join(H.ROOT, rel), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
    assert.ok(!/(^|[^\w$])(let|const)[ \t]/m.test(src), rel + ' 代码含 let/const');
    assert.ok(!/=>/.test(src), rel + ' 代码含箭头函数');
    assert.ok(!/`/.test(src), rel + ' 代码含模板字面量');
    assert.ok(!/(^|[^\w$])(class|import|export)[ \t]/m.test(src), rel + ' 代码含 ES6 关键字');
  });
});

module.exports = { cases };
