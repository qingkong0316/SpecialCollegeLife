// tests/plan-persist.test.js — UX 波（二）计划留存 + 套用上周 / 清空本周
// 口径：计划仍只活 mount 闭包 planSlot（绝不入 state/存档），本机 localStorage 'ucls:plan'
// 形如 { "<seed>": { "<week>": { "<day>-<slot>": { activity, loc } } } }；坏档/无存储软失败。
// 铁律：计划读写零 rng、零写 state；唯一 state 写点仍是玩家点执行时的既有移动/行动路径。
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const dom = require('./fake-dom');
const cases = [];
function test(name, fn) { cases.push([name, fn]); }

function fakeStore() {
  const m = {};
  return { getItem: k => (k in m ? m[k] : null),
           setItem: (k, v) => { m[k] = String(v); },
           removeItem: k => { delete m[k]; },
           _dump: m };
}
// 与 plan-settings.test.js 同口径（含案件/关系/引导/存档；不载 locNarration，抵达直回 plan）。
const UI_FILES = ['data/config.js', 'data/courses.js', 'data/locations.js', 'data/activities.js',
  'data/events/scripted.js', 'data/npcs.js', 'data/case.js', 'data/skills.js', 'data/tutorial.js',
  'data/endings.js',
  'js/state.js', 'js/rng.js', 'js/clock.js', 'js/content.js',
  'js/schedule.js', 'js/map.js', 'js/economy.js', 'js/fatigue.js', 'js/activities.js',
  'js/dialogue.js', 'js/rules.js', 'js/effects.js', 'js/case.js', 'js/skills.js', 'js/events.js',
  'js/scenes.js', 'js/enrollment.js', 'js/exams.js', 'js/social.js', 'js/intel.js',
  'js/appointments.js', 'js/save.js', 'js/tutorial.js', 'js/endings.js', 'js/main.js', 'js/ui.js'];

// 一个 env 只装载一次模块；多次 mount 共用同一 fakeStore（验「重挂同 seed 回灌」）。
function makeEnv(opts) {
  opts = opts || {};
  const c = H.makeContext();
  const doc = dom.makeDom();
  c.document = doc;
  c.localStorage = fakeStore();
  c.localStorage.setItem('ucls:tutorial', 'done');
  if (opts.plan !== undefined) {
    c.localStorage.setItem('ucls:plan',
      typeof opts.plan === 'string' ? opts.plan : JSON.stringify(opts.plan));
  }
  if (opts.noStore) delete c.localStorage;
  UI_FILES.forEach(f => H.load(c, f));
  return { c, doc };
}
function mountState(env, seed, opts) {
  opts = opts || {};
  const state = env.c.Game.state.createInitialState(seed);
  state.flags.ui = { speed: env.c.Game.data.config.DEFAULT_TEXT_SPEED };
  state.enrolled = true;
  state.courses = [];
  state.week = opts.week || 1;
  state.day = opts.day || 1;
  state.slot = opts.slot || 0;
  env.c.Game.ui.mount(state);
  return { state, api: env.c.Game.ui, ui: () => env.doc.getElementById('app') };
}
function byClass(root, cls) {
  const re = new RegExp('(^|\\s)' + cls + '(\\s|$)');
  return root.descendants().filter(n => re.test(n.className));
}
function openPlan(m) {
  dom.findButtonExact(m.ui(), '计划').click();   // 底栏「计划」直开手机计划页
  assert.strictEqual(byClass(m.ui(), 'phone-head-title')[0]._text, '计划', '前置：计划页应打开');
}
function cellOf(m, day, slot) {
  return byClass(m.ui(), 'plan-cell').find(n =>
    n.getAttribute('data-day') === String(day) && n.getAttribute('data-slot') === slot) || null;
}
function choose(m, day, slot, id) {
  const cell = cellOf(m, day, slot);
  assert.ok(cell, '缺少计划格 ' + day + '-' + slot);
  cell.click();
  const opt = byClass(m.ui(), 'plan-option').find(n => n.getAttribute('data-activity') === id);
  assert.ok(opt, '选择器缺行动 ' + id);
  opt.click();
}
function planObj(env) {
  const raw = env.c.localStorage._dump['ucls:plan'];
  return { raw, obj: raw ? JSON.parse(raw) : null };
}
function hintOf(m) {
  const n = byClass(m.ui(), 'plan-tool-hint')[0];
  return n ? n._text : '';
}
function clickTool(m, text) {
  const b = dom.findButtonExact(m.ui(), text);
  assert.ok(b, '计划工具行缺按钮：' + text);
  b.click();
}

// 1. 选择器落槽 ⇒ 写 'ucls:plan'（seed/week/day-slot）且不写 state；重挂同 seed 回灌。
test('计划留存：选槽写 ucls:plan（seed/week/day-slot）零写 state；重挂同 seed 自动回灌', () => {
  const env = makeEnv();
  const m = mountState(env, 7, { week: 2 });
  const s = m.state;
  openPlan(m);
  assert.ok(dom.findNode(m.ui(), '计划会自动留存（本机）'), '工具行须有本机留存说明');
  const before = JSON.stringify(s), rc = s.rngCounter;
  choose(m, 1, 'midday', 'study');
  assert.strictEqual(JSON.stringify(s), before, '排程不得写 state 一个字节');
  assert.strictEqual(s.rngCounter, rc, '排程零抽样');
  assert.ok(!Object.prototype.hasOwnProperty.call(s, 'plan'), 'state 不得新增 plan 字段');
  const { obj } = planObj(env);
  assert.ok(obj && obj['7'] && obj['7']['2'], '存储须按 seed/week 分层');
  assert.deepStrictEqual(obj['7']['2']['1-midday'], { activity: 'study', loc: 'lib' },
    '条目键=day-slot，值={activity,loc}');
  // 重挂同 seed + 同周：计划页从本机存储回灌，格上回显行动与地点。
  const m2 = mountState(env, 7, { week: 2 });
  openPlan(m2);
  const cell = cellOf(m2, 1, 'midday');
  assert.ok(/(^|\s)has-plan(\s|$)/.test(cell.className), '重挂后该槽应为已排');
  assert.ok(cell.descendants().some(n => n._text === '自习'), '回灌后显示行动名');
  assert.ok(cell.descendants().some(n => n._text === '图书馆主馆'), '回灌后显示地点名');
});

// 2. 清除单个槽位也落盘：只删该槽（其余槽保留），重挂不复现。
test('清除槽位：只删该槽并落盘，其余槽保留，重挂不复现', () => {
  const env = makeEnv();
  const m = mountState(env, 11, { week: 2 });
  openPlan(m);
  choose(m, 1, 'midday', 'study');
  choose(m, 1, 'evening_class', 'rest');
  cellOf(m, 1, 'midday').click();   // 已排槽 → 页内选择器（带「清除」）
  dom.findButtonExact(m.ui(), '清除').click();
  const { obj } = planObj(env);
  assert.deepStrictEqual(obj['11']['2'], {
    '1-evening_class': { activity: 'rest', loc: 'dorm' }
  }, '清除后存储只剩另一槽');
  const m2 = mountState(env, 11, { week: 2 });
  openPlan(m2);
  assert.ok(!/(^|\s)has-plan(\s|$)/.test(cellOf(m2, 1, 'midday').className),
    '清除的槽重挂后不应复现');
  assert.ok(/(^|\s)has-plan(\s|$)/.test(cellOf(m2, 1, 'evening_class').className),
    '别的槽重挂后照常回灌');
});

// 3. 不同 seed 不串档；坏 JSON / 无 localStorage 全都软失败：计划页照常渲染、不抛。
test('计划留存：不同 seed 不互读；坏 JSON / 无 localStorage 软失败且计划页照常', () => {
  const plan = { '1': { '2': { '1-midday': { activity: 'study', loc: 'lib' } } } };
  const env = makeEnv({ plan });
  const m = mountState(env, 2, { week: 2 });   // 看 seed 1 的档，但本局 seed=2
  openPlan(m);
  assert.strictEqual(byClass(m.ui(), 'plan-grid').length, 1, '计划页照常渲染');
  assert.strictEqual(byClass(m.ui(), 'has-plan').length, 0, '不得读到别的 seed 的计划');
  assert.strictEqual(planObj(env).obj['1']['2']['1-midday'].activity, 'study',
    '只读不写：别的 seed 的档原样保留');
  // 坏 JSON：mount 不抛，计划页 28 格照常。
  const bad = makeEnv({ plan: '{not-json' });
  const mb = mountState(bad, 3, { week: 2 });
  openPlan(mb);
  assert.strictEqual(byClass(mb.ui(), 'plan-cell').length, 28, '坏档下 7×4 格仍渲染');
  // 形状轻校验：坏键/越界日/错类型条目一律忽略，只导入合法条目，不抛。
  const odd = makeEnv({ plan: { '1': { '2': {
    '1-midday': { activity: 'study', loc: 'lib' },
    'bad-key': { activity: 'study', loc: 'lib' },
    '9-morning': { activity: 'study', loc: 'lib' },
    '2-morning': { activity: 7, loc: 'lib' },
    '3-morning': 'oops'
  } } } });
  const mo = mountState(odd, 1, { week: 2 });
  openPlan(mo);
  assert.strictEqual(byClass(mo.ui(), 'has-plan').length, 1, '只导入一条合法条目');
  assert.ok(/(^|\s)has-plan(\s|$)/.test(cellOf(mo, 1, 'midday').className),
    '合法条目照常回灌；坏条目静默忽略');
  // 无 localStorage：选择仍只活闭包，页面不塌、不抛。
  const bare = makeEnv({ noStore: true });
  const m3 = mountState(bare, 4, { week: 2 });
  openPlan(m3);
  choose(m3, 1, 'morning', 'study');
  assert.ok(/(^|\s)has-plan(\s|$)/.test(cellOf(m3, 1, 'morning').className),
    '无存储时计划仍在闭包内生效');
});

// 4. 套用上周：读 seed 的 week-1；有 ⇒ 整周覆盖当前周 + 落盘 + 回显；无 ⇒ 只给 hint。
test('套用上周：拷贝上周条目覆盖本周并落盘；上周缺失只回显「还没有上周的计划」', () => {
  const plan = { '1': { '1': {
    '1-midday': { activity: 'rest', loc: 'dorm' },
    '2-morning': { activity: 'study', loc: 'lib' }
  } } };
  const env = makeEnv({ plan });
  const m = mountState(env, 1, { week: 2 });
  openPlan(m);
  choose(m, 3, 'evening_class', 'club');   // 本周既有排程：套用后应被整周替换
  clickTool(m, '套用上周');
  assert.strictEqual(hintOf(m), '已套用第1周 · 2 段', '回显套用周与段数');
  const d1 = cellOf(m, 1, 'midday');
  assert.ok(/(^|\s)has-plan(\s|$)/.test(d1.className), '上周槽位已复制');
  assert.ok(d1.descendants().some(n => n._text === '宿舍休息'), '行动按上周覆盖');
  assert.ok(/(^|\s)has-plan(\s|$)/.test(cellOf(m, 2, 'morning').className), '第二条也复制');
  assert.ok(!/(^|\s)has-plan(\s|$)/.test(cellOf(m, 3, 'evening_class').className),
    '本周原有排程被整周替换');
  const { obj } = planObj(env);
  assert.deepStrictEqual(obj['1']['2'], {
    '1-midday': { activity: 'rest', loc: 'dorm' },
    '2-morning': { activity: 'study', loc: 'lib' }
  }, '套用结果落盘为本周条目');
  assert.deepStrictEqual(obj['1']['1']['1-midday'], { activity: 'rest', loc: 'dorm' },
    '上周档原样保留');
  // 无上一周：只 hint，不动排程、不写存储。
  const none = makeEnv();
  const m2 = mountState(none, 5, { week: 2 });
  openPlan(m2);
  clickTool(m2, '套用上周');
  assert.strictEqual(hintOf(m2), '还没有上周的计划');
  assert.strictEqual(byClass(m2.ui(), 'has-plan').length, 0, '无上周不得凭空造计划');
  assert.strictEqual(none.c.localStorage._dump['ucls:plan'], undefined, '无上周不得写存储');
});

// 5. 清空本周：只清当前周（闭包+存储），别的周/别的 seed 原样保留。
test('清空本周：只清当前周并更新存储，其他周与其他 seed 原样保留', () => {
  const plan = {
    '1': {
      '1': { '2-morning': { activity: 'study', loc: 'lib' } },
      '2': { '1-midday': { activity: 'rest', loc: 'dorm' } }
    },
    '9': { '1': { '3-golden': { activity: 'study', loc: 'lib' } } }
  };
  const env = makeEnv({ plan });
  const m = mountState(env, 1, { week: 2 });
  openPlan(m);
  assert.ok(/(^|\s)has-plan(\s|$)/.test(cellOf(m, 1, 'midday').className), '前置：本周有回灌计划');
  clickTool(m, '清空本周');
  assert.strictEqual(byClass(m.ui(), 'has-plan').length, 0, '当前周格子全部回空');
  assert.strictEqual(hintOf(m), '', '清空后不残留套用提示');
  const { obj } = planObj(env);
  assert.ok(!Object.prototype.hasOwnProperty.call(obj['1'], '2'), '当前周条目已从存储删除');
  assert.deepStrictEqual(obj['1']['1'], { '2-morning': { activity: 'study', loc: 'lib' } },
    '别的周原样保留');
  assert.deepStrictEqual(obj['9']['1'], { '3-golden': { activity: 'study', loc: 'lib' } },
    '别的 seed 原样保留');
});

// 6. 零 rng / 零 state：选槽、套用上周、清空本周全程 JSON 与 rngCounter 不变。
test('计划读写零副作用：选槽/套用/清空全程 state JSON 与 rngCounter 纹丝不动', () => {
  const plan = { '1': { '1': { '1-midday': { activity: 'rest', loc: 'dorm' } } } };
  const env = makeEnv({ plan });
  const m = mountState(env, 1, { week: 2 });
  openPlan(m);
  const s = m.state;
  const before = JSON.stringify(s), rc = s.rngCounter;
  choose(m, 2, 'midday', 'study');
  clickTool(m, '套用上周');
  clickTool(m, '清空本周');
  assert.strictEqual(JSON.stringify(s), before, '计划链路零写 state');
  assert.strictEqual(s.rngCounter, rc, '计划链路零抽样');
  assert.strictEqual(s.week, 2, '周次不动');
});

// 7. 容量：单 seed 只留最近 4 周（落盘时 prune 最旧），别的 seed 不陪葬。
test('计划留存容量：单 seed 只留最近 4 周，prune 时其他 seed 完整保留', () => {
  const plan = {
    '1': {
      '1': { '1-morning': { activity: 'study', loc: 'lib' } },
      '2': { '1-morning': { activity: 'study', loc: 'lib' } },
      '3': { '1-morning': { activity: 'study', loc: 'lib' } },
      '4': { '1-morning': { activity: 'study', loc: 'lib' } }
    },
    '9': { '1': { '2-midday': { activity: 'rest', loc: 'dorm' } } }
  };
  const env = makeEnv({ plan });
  const m = mountState(env, 1, { week: 5 });
  openPlan(m);
  choose(m, 1, 'midday', 'study');   // 落盘当前周 5 ⇒ 共 5 周，prune 最旧 week 1
  const { obj } = planObj(env);
  assert.deepStrictEqual(Object.keys(obj['1']).sort(), ['2', '3', '4', '5'],
    '单 seed 仅保留最近 4 周');
  assert.deepStrictEqual(obj['9']['1'], { '2-midday': { activity: 'rest', loc: 'dorm' } },
    '别的 seed 不参与 prune');
});

module.exports = { cases };
