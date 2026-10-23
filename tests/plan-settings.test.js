// tests/plan-settings.test.js — P1 设置收口 / P2 仪表盘计划页 / P3 排程执行
// 口径：docs/superpowers/specs/2026-10-23-仪表盘排程与设置重构.md §1–§4。
// 铁律：计划只活 mount 闭包（不入 state/存档、不烧 rng）；唯一写 state 的路径是玩家点
// 「执行本段/今天/到事件」的既有移动 + pendingAction + onAdvance。假 DOM 无布局。
'use strict';
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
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
// index.html 同序（含案件/关系/引导；设置页快存要走 save.js）。
const UI_FILES = ['data/config.js', 'data/courses.js', 'data/locations.js', 'data/activities.js',
  'data/events/scripted.js', 'data/npcs.js', 'data/case.js', 'data/skills.js', 'data/tutorial.js',
  'data/endings.js',
  'js/state.js', 'js/rng.js', 'js/clock.js', 'js/content.js',
  'js/schedule.js', 'js/map.js', 'js/economy.js', 'js/fatigue.js', 'js/activities.js',
  'js/dialogue.js', 'js/rules.js', 'js/effects.js', 'js/case.js', 'js/skills.js', 'js/events.js',
  'js/scenes.js', 'js/enrollment.js', 'js/exams.js', 'js/social.js', 'js/intel.js',
  'js/appointments.js', 'js/save.js', 'js/tutorial.js', 'js/endings.js', 'js/main.js', 'js/ui.js'];
function mountUI(opts) {
  opts = opts || {};
  const c = H.makeContext();
  const doc = dom.makeDom();
  c.document = doc;
  c.localStorage = fakeStore();
  c.localStorage.setItem('ucls:tutorial', 'done');
  UI_FILES.forEach(f => H.load(c, f));
  const state = c.Game.state.createInitialState(opts.seed == null ? 1 : opts.seed);
  state.flags.ui = { speed: c.Game.data.config.DEFAULT_TEXT_SPEED };
  state.enrolled = true;
  state.courses = (opts.courses || []).slice();
  c.Game.ui.mount(state);
  return { c, ui: doc.getElementById('app'), api: c.Game.ui, state: c.Game.ui.state };
}

function byClass(root, cls) {
  const re = new RegExp('(^|\\s)' + cls + '(\\s|$)');
  return root.descendants().filter(n => re.test(n.className));
}
function isOff(node) { return !!node && /(^|\s)off(\s|$)/.test(node.className); }
function shell(ui) {
  return ui.descendants().find(n => /(^|\s)phone app(\s|$)/.test(n.className)) || null;
}
function titleOf(ui) {
  const n = byClass(ui, 'phone-head-title')[0];
  return n ? n._text : null;
}
function press(c, key) {
  (c.document.listeners.keydown || []).forEach(fn => fn({ key: key, preventDefault() {} }));
}
function openHome(ui) { dom.findButtonExact(ui, '手机').click(); }
function openPage(ui, name) {
  if (!shell(ui)) openHome(ui);
  const b = dom.findButtonExact(shell(ui), name);
  assert.ok(b, '宫格缺入口：' + name);
  b.click();
}
function cellOf(ui, day, slot) {
  return byClass(ui, 'plan-cell').find(n =>
    n.getAttribute('data-day') === String(day) && n.getAttribute('data-slot') === slot) || null;
}
function choose(ui, day, slot, id) {
  const cell = cellOf(ui, day, slot);
  assert.ok(cell, '缺少计划格 ' + day + '-' + slot);
  cell.click();
  const opt = byClass(ui, 'plan-option').find(n => n.getAttribute('data-activity') === id);
  assert.ok(opt, '选择器缺行动 ' + id);
  opt.click();
}
function planCurrent(ui, s, id) {
  const slots = ['morning', 'midday', 'evening_class', 'golden'];
  choose(ui, s.day, slots[s.slot], id);
}
function cardNum(ui, label) {
  const card = byClass(ui, 'plan-card').find(n =>
    byClass(n, 'plan-card-label')[0]._text === label);
  assert.ok(card, '资源卡缺 ' + label);
  return byClass(card, 'plan-card-num')[0]._text;
}
function projectionLine(ui) {
  const n = byClass(ui, 'plan-projection-line')[0];
  return n ? n._text : '';
}
function inTree(node, root) {
  let p = node;
  while (p) { if (p === root) return true; p = p.parent; }
  return false;
}

// 1. P1：底栏恰 手机/计划/设置 三钮；旧控件仍在 DOM，且都搬进设置页（不再挂底栏）。
test('P1 设置收口：底栏恰三钮，快存/快读/自动/速度/重看引导仍在场且在设置页内', () => {
  const { ui } = mountUI({ courses: ['math'] });
  const bar = byClass(ui, 'settings')[0];
  const sheet = byClass(ui, 'settings-sheet')[0];
  assert.ok(bar, '底栏 .settings 在场');
  assert.ok(sheet, '常驻设置页 .settings-sheet 在场');
  assert.ok(isOff(sheet), '设置页默认收起');
  const labels = bar.children.filter(n => n.tag === 'button').map(n => n._text);
  assert.deepStrictEqual(labels, ['手机', '计划', '设置'], '底栏只剩三钮');
  ['快存', '快读', '自动：关', '重播本句', '重看引导', '不再看引导', '结算明细', '历史回顾']
    .forEach(t => {
      const b = dom.findButtonExact(ui, t);
      assert.ok(b, '旧控件仍在 DOM：' + t);
      assert.ok(!inTree(b, bar), t + ' 不得再挂底栏');
      assert.ok(inTree(b, sheet), t + ' 须搬进设置页');
    });
  const speed = dom.findButton(ui, '速度：');
  assert.ok(speed && inTree(speed, sheet) && !inTree(speed, bar), '速度钮在设置页内');
});

// 2. P1：设置开页入闸、Esc 先关；开手机即收设置；页内快存/自动仍工作。
test('P1 设置页：开页入闸、Esc 收页、开手机挤掉设置；页内快存写 quick、自动回显切换', () => {
  const { c, ui, api } = mountUI({ courses: ['math'] });
  const sheet = () => byClass(ui, 'settings-sheet')[0];
  assert.ok(isOff(sheet()));
  dom.findButtonExact(ui, '设置').click();
  assert.ok(!isOff(sheet()), '点设置应亮设置页');
  assert.strictEqual(api.__test.isOverlayOpen(), true, '设置页入单闸');
  assert.ok(c.localStorage._dump['ucls:save:v1:quick'] == null, '前置：没有快存');
  dom.findButtonExact(ui, '快存').click();            // 页内按钮 handler 原样可用
  assert.ok(c.localStorage._dump['ucls:save:v1:quick'], '设置页内快存应写 quick 键');
  const auto = dom.findButtonExact(ui, '自动：关');
  auto.click();
  assert.strictEqual(dom.findButton(ui, '自动')._text, '自动：开', '页内自动 toggle 回显');
  assert.ok(!isOff(sheet()), '快存/自动后设置页仍开着');
  press(c, 'Escape');
  assert.ok(isOff(sheet()), 'Esc 收设置页');
  assert.strictEqual(api.__test.isOverlayOpen(), false, '收页后出闸');
  dom.findButtonExact(ui, '设置').click();
  assert.ok(!isOff(sheet()));
  openHome(ui);                                       // 开手机 = openOverlay(null)
  assert.ok(isOff(sheet()), '开手机须收起设置页');
  assert.ok(shell(ui), '手机壳打开');
  assert.strictEqual(titleOf(ui), '手机');
  press(c, 'Escape');
  assert.strictEqual(shell(ui), null, 'Esc 收手机');
  // 设置页自带「关闭」钮（.settings-sheet .close）：收页并出闸。
  dom.findButtonExact(ui, '设置').click();
  assert.ok(!isOff(sheet()));
  const closeBtn = dom.findButtonExact(sheet(), '关闭');
  assert.ok(closeBtn, '设置页缺关闭钮');
  assert.ok(/(^|\s)close(\s|$)/.test(closeBtn.className), '关闭钮挂 .close');
  closeBtn.click();
  assert.ok(isOff(sheet()), '关闭钮收设置页');
  assert.strictEqual(api.__test.isOverlayOpen(), false, '关闭钮出闸');
});

// 3. P2：计划瓦片入页；资源卡与种子 state 1:1（钱/精力/疲劳/压力/期望/GPA/学分/本周已走）。
test('P2 计划页：宫格第 11 格「计划」入页，资源卡数值与 state 1:1', () => {
  const { c, ui, api } = mountUI({ courses: ['math'] });
  const s = api.state;
  s.week = 2; s.day = 1; s.slot = 0;
  s.resources.money = 1234; s.resources.energy = 77; s.resources.fatigue = 12;
  s.attrs.stress = 34; s.expectation = 60;
  s.courseGrades = { math: { score: 92, gpa: 4, fail: false, bonus: 0, phase: 'final' } };
  s.history = [
    { w: 2, d: 1, s: 'morning', category: 'class', activityId: null },
    { w: 2, d: 1, s: 'midday', category: 'errand', activityId: 'meal' },
    { w: 1, d: 7, s: 'golden', category: 'vacant', activityId: null }
  ];
  api.render();
  openHome(ui);
  const names = byClass(ui, 'phone-home')[0].children
    .filter(n => n.tag === 'button').map(n => n._text);
  assert.deepStrictEqual(names,
    ['学业', '线索', '课表', '笔记本', '技能', '关系', '日程', '计划', '结局', '账本', '帮助'],
    '计划插在日程之后（第 11 格）');
  openPage(ui, '计划');
  assert.strictEqual(titleOf(ui), '计划');
  assert.ok(dom.findNode(ui, '排好这一周，再按回合推进'), '页头副标题');
  assert.ok(dom.findNode(ui, '数值来自当前存档；预计值见下方排程'), '资源口径注');
  assert.strictEqual(cardNum(ui, '钱包'), '¥1234');
  const cfg = c.Game.data.config;
  const cap = c.Game.fatigue.energyCap(s);
  assert.strictEqual(cardNum(ui, '精力'), Math.round(77) + ' / ' + Math.round(cap));
  assert.strictEqual(cardNum(ui, '疲劳'), '12 / ' + cfg.FATIGUE_CAP);
  assert.strictEqual(cardNum(ui, '压力'), '34 / 100');
  assert.strictEqual(cardNum(ui, '家里期望'), '60');
  const multCard = byClass(ui, 'plan-card').find(n =>
    byClass(n, 'plan-card-label')[0]._text === '家里期望');
  assert.strictEqual(byClass(multCard, 'plan-card-sub')[0]._text,
    '发放 ×' + c.Game.economy.expectMult(s), '期望卡带发放乘子');
  const credits = c.Game.data.courses.find(x => x.id === 'math').credits;
  assert.strictEqual(cardNum(ui, '加权 GPA'), '4.00');
  assert.strictEqual(cardNum(ui, '已修学分'), String(credits));
  assert.strictEqual(cardNum(ui, '本周已走'), '2 段');
});

// 4. P2：未选课空态——页面可达，显示「选完课再来排程」，不画排程格/执行钮。
test('P2 计划页空态：未选课显示「选完课再来排程」，排程格与执行钮不渲染', () => {
  const { ui, api } = mountUI({ courses: [] });
  api.state.enrolled = false;
  api.render();
  openHome(ui);
  openPage(ui, '计划');
  assert.ok(dom.findNode(ui, '选完课再来排程'), '未选课空态文案');
  assert.strictEqual(byClass(ui, 'plan-cell').length, 0, '空态不画 7×4 格');
  assert.strictEqual(byClass(ui, 'plan-picker').length, 0, '空态无选择器');
  assert.strictEqual(dom.findButtonExact(ui, '执行本段'), undefined, '空态无执行钮');
  assert.strictEqual(dom.findButtonExact(ui, '执行今天'), undefined, '空态无执行今天');
});

// 5. P3：7×4 网格；课格不可排（无选择器）；空槽选择只写闭包，格上显示行动+地点。
test('P3 排程格：28 格、课格不可排、空槽开页内选择器、选择只活闭包并回显行动+地点', () => {
  const { c, ui, api } = mountUI({ courses: ['math'] });   // 数学周一上午有课
  const s = api.state;
  s.week = 2; s.day = 1; s.slot = 0; s.location = 'dorm';
  api.render();
  openPage(ui, '计划');
  const cells = byClass(ui, 'plan-cell');
  assert.strictEqual(cells.length, 28, '7 天 × 4 段 = 28 格');
  assert.strictEqual(byClass(ui, 'plan-grid').length, 1, '计划页用 .plan-grid');
  const classCell = cellOf(ui, 1, 'morning');
  assert.ok(/(^|\s)is-class(\s|$)/.test(classCell.className), '周一上午数学=课格');
  assert.strictEqual(classCell.getAttribute('title'), '本周有课', '课格 tooltip');
  assert.strictEqual(classCell.tag, 'div', '课格不是可排按钮');
  const before = JSON.stringify(s), rc = s.rngCounter;
  classCell.click();
  assert.strictEqual(byClass(ui, 'plan-picker').length, 0, '点课格不出选择器（不可排）');
  const empty = cellOf(ui, 1, 'midday');
  assert.ok(!/(^|\s)is-class(\s|$)/.test(empty.className), '周一下午=空槽');
  empty.click();
  assert.strictEqual(byClass(ui, 'plan-picker').length, 1, '空槽点开页内选择器');
  const picking = byClass(ui, 'picking');
  assert.strictEqual(picking.length, 1, '被选槽挂 .picking');
  assert.strictEqual(picking[0].getAttribute('data-slot'), 'midday', 'picking 指向被点槽');
  const opts = byClass(ui, 'plan-option');
  assert.strictEqual(opts.length, c.Game.data.activities.length, '选择器列出全部行动');
  const study = opts.find(n => n.getAttribute('data-activity') === 'study');
  assert.ok(study, '选择器含自习');
  assert.strictEqual(study._text, '自习', '选项主文字=行动名（可按名找钮）');
  assert.strictEqual(byClass(study, 'plan-option-loc')[0]._text, ' · 图书馆主馆',
    '选项副标=原生地点名');
  study.click();
  assert.strictEqual(byClass(ui, 'plan-picker').length, 0, '选完收起选择器');
  const planned = cellOf(ui, 1, 'midday');
  assert.ok(/(^|\s)has-plan(\s|$)/.test(planned.className), '槽挂 .has-plan');
  assert.ok(planned.descendants().some(n => n._text === '自习'), '格上显示行动名');
  assert.ok(planned.descendants().some(n => n._text === '图书馆主馆'), '格上显示地点名');
  // 已排槽再点＝替换/清除入口；「清除」只删闭包计划，回空槽样式。
  planned.click();
  assert.strictEqual(byClass(ui, 'plan-clear').length, 1, '已排槽选择器带「清除」');
  dom.findButtonExact(ui, '清除').click();
  const cleared = cellOf(ui, 1, 'midday');
  assert.ok(!/(^|\s)has-plan(\s|$)/.test(cleared.className), '清除后回空槽');
  assert.ok(byClass(cleared, 'plan-empty').length === 1, '清除后格上回 .plan-empty');
  assert.strictEqual(JSON.stringify(s), before, '排程/清除不写 state');
  assert.strictEqual(s.rngCounter, rc, '排程零抽样');
});

// 6. P3：预计推演按 cost/income/fatigueWeek 求和（负 cost.energy = 回精力）；
//    精力净消耗为负与地点关门各出 .plan-warn，且明确标注不含事件与状态修正。
test('P3 预计推演：精力/钱包/疲劳求和 1:1；精力见底与地点关门出警告', () => {
  const { c, ui, api } = mountUI({ courses: [] });
  const s = api.state;
  s.week = 2; s.day = 1; s.slot = 0; s.resources.energy = 100;
  api.render();
  openPage(ui, '计划');
  // 自习（精力 -15）+ 宿舍休息（精力 +20、疲劳 -5）⇒ +5 / ±0 / −5
  choose(ui, 1, 'midday', 'study');
  choose(ui, 1, 'evening_class', 'rest');
  assert.ok(projectionLine(ui).indexOf('预计精力 +5') >= 0,
    '精力求和（负消耗=回复）：' + projectionLine(ui));
  assert.ok(projectionLine(ui).indexOf('钱包 ±0') >= 0, '钱包净额求和');
  assert.ok(projectionLine(ui).indexOf('疲劳 −5') >= 0, '疲劳求和');
  assert.ok(dom.findNode(ui, '预计不含事件与状态修正'), '推演口径标注');
  assert.strictEqual(byClass(ui, 'plan-warn').length, 0, '合法排程不误报');
  // 再加两段自习 ⇒ 净精力 -25；社团活动排在上午（社团中心此时段关门）⇒ 风险行。
  choose(ui, 2, 'morning', 'study');
  choose(ui, 2, 'midday', 'study');
  choose(ui, 3, 'morning', 'club');
  const warns = byClass(ui, 'plan-warn').map(n => n._text).join(' | ');
  assert.ok(!/精力/.test(warns), '100 精力排 3 段自习不算见底（旧实现任何净消耗都误报）: ' + warns);
  assert.ok(/社团活动中心/.test(warns), '地点关门须点名地点：' + warns);
  assert.ok(/去不了|不在此时段/.test(warns), '风险说明可读');
  const a = c.Game.activities.byId('study'), r = c.Game.activities.byId('rest');
  const club = c.Game.activities.byId('club');
  const energy = -(a.cost.energy) - 2 * a.cost.energy - r.cost.energy - club.cost.energy;
  const money = (a.income || 0) - a.cost.money - 2 * ((a.income || 0) - a.cost.money) +
    (r.income || 0) - r.cost.money + (club.income || 0) - club.cost.money;
  const fatigue = a.fatigueWeek * 3 + r.fatigueWeek + club.fatigueWeek;
  const signed = n => (n > 0 ? '+' : (n < 0 ? '−' : '±')) + Math.abs(n);
  assert.ok(projectionLine(ui).indexOf('预计精力 ' + signed(energy)) >= 0,
    '精力合计 1:1（' + signed(energy) + '）：' + projectionLine(ui));
  assert.ok(projectionLine(ui).indexOf('钱包 ' + signed(money)) >= 0,
    '钱包合计 1:1（' + signed(money) + '）');
  assert.ok(projectionLine(ui).indexOf('疲劳 ' + signed(fatigue)) >= 0,
    '疲劳合计 1:1（' + signed(fatigue) + '）');
  // 真正的「见底」才报警：当前精力压到 5，再加一段自习（-15）⇒ 5 + 计划净额 < 0。
  s.resources.energy = 5;
  api.render();
  choose(ui, 4, 'morning', 'study');
  const warns2 = byClass(ui, 'plan-warn').map(n => n._text).join(' | ');
  assert.ok(/照此排程，精力会见底/.test(warns2), '精力确实不够才报见底：' + warns2);
});

// 7. P3：执行本段有计划 ⇒ 先写玩家动作（移动+行动）再 onAdvance；恰好一段；手机收起。
test('P3 执行本段：有计划即移动并行动、只推一段、收起手机', () => {
  const { c, ui, api } = mountUI({ courses: [] });
  const s = api.state;
  s.week = 14; s.day = 1; s.slot = 0; s.location = 'dorm';
  c.Game.scenes.pick = function () { return null; };   // 隔离事件：只走无事件段
  api.render();
  openPage(ui, '计划');
  planCurrent(ui, s, 'study');
  let seen = null;
  const orig = c.Game.main.step;
  c.Game.main.step = function (st, rep) {
    seen = { loc: st.location, pending: st.pendingAction };
    return orig(st, rep);
  };
  const before = s.history.length;
  dom.findButtonExact(ui, '执行本段').click();
  assert.ok(seen, '执行须走既有 main.step');
  assert.strictEqual(seen.loc, 'lib', '执行前把 state.location 设为计划地点');
  assert.strictEqual(seen.pending, 'study', '执行前把 pendingAction 设为计划行动');
  assert.strictEqual(shell(ui), null, '执行本段收起手机');
  assert.strictEqual(s.history.length, before + 1, '恰好推进一段');
  assert.strictEqual(s.slot, 1, '游标只走一段');
  assert.strictEqual(s.location, 'lib', '结算后玩家确实在图书馆');
  assert.strictEqual(s.pendingAction, null, '结算后 pendingAction 由引擎清空');
  assert.strictEqual(s.history[s.history.length - 1].activityId, 'study', '历史记的是计划行动');
});

// 8. P3：执行本段无计划＝普通推进（不自动移动、不代选行动）。
test('P3 执行本段无计划：只推一段且玩家不移动，与普通 onAdvance 一致', () => {
  const { c, ui, api } = mountUI({ courses: [] });
  const s = api.state;
  s.week = 14; s.day = 1; s.slot = 0; s.location = 'dorm';
  c.Game.scenes.pick = function () { return null; };
  api.render();
  openPage(ui, '计划');
  const before = s.history.length;
  dom.findButtonExact(ui, '执行本段').click();
  assert.strictEqual(shell(ui), null);
  assert.strictEqual(s.location, 'dorm', '无计划不得自动移动');
  assert.strictEqual(s.slot, 1, '恰好一段');
  assert.strictEqual(s.history.length, before + 1);
  assert.strictEqual(s.history[s.history.length - 1].category, 'vacant', '无行动=空过');
});

// 9. P3：执行本段在课段＝普通 onAdvance（上课结算，不自动移动）。
test('P3 执行本段课段：按普通 onAdvance 上课结算，不自动移动', () => {
  const { c, ui, api } = mountUI({ courses: ['math'] });   // 周一上午数学
  const s = api.state;
  s.week = 2; s.day = 1; s.slot = 0; s.location = 'dorm';
  c.Game.scenes.pick = function () { return null; };
  api.render();
  openPage(ui, '计划');
  const before = s.history.length;
  dom.findButtonExact(ui, '执行本段').click();
  assert.strictEqual(s.location, 'dorm', '课段执行不自动移动到教室');
  assert.strictEqual(s.slot, 1);
  assert.strictEqual(s.history.length, before + 1);
  assert.strictEqual(s.history[s.history.length - 1].category, 'class', '按既有上课结算');
});

// 10. P3：执行今天遇事件即停，选项永不由机器点（state 冻结、applyChoice 零调用）。
test('P3 执行今天：遇事件即停在 scene 相，绝不代点选项（state 冻结）', () => {
  const { c, ui, api } = mountUI({ courses: [] });
  const s = api.state;
  s.week = 2; s.day = 1; s.slot = 0; s.location = 'dorm';
  const ev = { id: 'ev-plan-stop', scene: { lines: ['测试事件。'], npc: null },
    choices: [{ text: 'A', reply: { lines: ['ok'] } }] };
  c.Game.scenes.pick = function (st, slot) { return slot === 'midday' ? ev : null; };
  let picked = 0;
  const origApply = c.Game.scenes.applyChoice;
  c.Game.scenes.applyChoice = function () { picked++; return origApply.apply(c.Game.scenes, arguments); };
  api.render();
  openPage(ui, '计划');
  dom.findButtonExact(ui, '执行今天').click();
  assert.strictEqual(api.__test.getPhase(), 'scene', '遇事件停在 scene 相');
  assert.strictEqual(s.slot, 1, '事件段本身未结算（停在下午）');
  assert.strictEqual(s.history.length, 1, '只结算了上午一段');
  assert.strictEqual(picked, 0, '机器绝不代点选项');
  const frozen = JSON.stringify(s);
  api.__test.tick();
  api.render();
  assert.strictEqual(JSON.stringify(s), frozen, '停下后 state 逐字节不变');
  assert.strictEqual(picked, 0, '重渲/走拍也不代选');
});

// 11. P3：执行今天跨日即停并弹睡前手机；执行到事件跨日继续直到事件。
test('P3 执行今天跨日停（recap）；执行到事件跨日推进到事件为止', () => {
  const a = mountUI({ courses: [] });
  a.state.week = 2; a.state.day = 1; a.state.slot = 2; a.state.location = 'dorm';
  a.c.Game.scenes.pick = function () { return null; };
  a.api.render();
  openPage(a.ui, '计划');
  dom.findButtonExact(a.ui, '执行今天').click();
  assert.strictEqual(a.state.day, 2, '跨日即停');
  assert.strictEqual(a.state.slot, 0, '停在新一天上午');
  assert.ok(a.api.__test.getPhone(), '跨日弹睡前手机（recap）');
  assert.ok(dom.findNode(a.ui, '睡前刷手机'), 'recap 面在场');
  assert.strictEqual(a.state.history.length, 2, '只走了当天剩余两段');

  const b = mountUI({ courses: [] });
  b.state.week = 2; b.state.day = 1; b.state.slot = 2; b.state.location = 'dorm';
  const ev = { id: 'ev-plan-day3', scene: { lines: ['第三天事件。'], npc: null }, choices: [] };
  b.c.Game.scenes.pick = function (st, slot) {
    return (st.day === 3 && slot === 'morning') ? ev : null;
  };
  b.api.render();
  openPage(b.ui, '计划');
  dom.findButtonExact(b.ui, '执行到事件').click();
  assert.strictEqual(b.api.__test.getPhase(), 'scene', '执行到事件停在事件场景');
  assert.strictEqual(b.state.week, 2);
  assert.strictEqual(b.state.day, 3, '跨过第 2 天继续推进');
  assert.strictEqual(b.state.slot, 0);
  assert.strictEqual(b.state.history.length, 6, '第 1 天两段 + 第 2 天四段');
  assert.strictEqual(b.api.__test.getPhone(), null, '周内日结算已收起，跨日不停');
});

// 12. P3：排程/开页零写 state、零抽样；选择器开合也不落 state。
test('P3 零写 state：开计划/设置、排程、开关选择器全程 JSON 与 rngCounter 不变', () => {
  const { c, ui, api } = mountUI({ courses: ['math'] });
  const s = api.state;
  s.week = 3; s.day = 2; s.slot = 1; s.location = 'dorm';
  s.resources.money = 555; s.history = [{ w: 3, d: 2, s: 'morning', category: 'vacant' }];
  api.render();
  const before = JSON.stringify(s), rc = s.rngCounter;
  openPage(ui, '计划');
  choose(ui, 4, 'midday', 'study');
  cellOf(ui, 4, 'evening_class').click();       // 再开一次选择器
  assert.strictEqual(byClass(ui, 'plan-picker').length, 1);
  dom.findButtonExact(ui, '收起').click();
  assert.strictEqual(byClass(ui, 'plan-picker').length, 0);
  dom.findButtonExact(ui, '设置').click();      // 页内设置（假 DOM 直点；真实由底栏关闭手机后进入）
  assert.ok(!isOff(byClass(ui, 'settings-sheet')[0]));
  press(c, 'Escape');
  assert.ok(!api.__test.isOverlayOpen(), 'Esc 收干净');
  assert.strictEqual(JSON.stringify(s), before, '排程/开页零写 state（计划只在闭包）');
  assert.strictEqual(s.rngCounter, rc, '排程/开页零抽样');
});

// 13. P1/P2 单闸：设置/手机/计划互斥；任一开着 tick 都冻结推进。
test('P1/P2 单闸：设置/手机/计划互斥，任一开时 tick 冻结且 Esc 先关', () => {
  const { c, ui, api } = mountUI({ courses: [] });
  const s = api.state;
  s.week = 2; s.day = 1; s.slot = 0; s.location = 'dorm';
  api.render();
  const slot0 = s.slot;
  dom.findButtonExact(ui, '设置').click();
  api.__test.setSkip(true);
  api.__test.tick();
  assert.strictEqual(s.slot, slot0, '设置页闸内 tick 冻结');
  openHome(ui);                                  // 设置 → 手机互斥
  assert.ok(isOff(byClass(ui, 'settings-sheet')[0]), '开手机收设置');
  assert.ok(shell(ui), '手机开');
  api.__test.tick();
  assert.strictEqual(s.slot, slot0, '手机闸内 tick 冻结');
  dom.findButtonExact(ui, '计划').click();        // 手机 → 计划（同壳换页）
  assert.strictEqual(titleOf(ui), '计划');
  api.__test.tick();
  assert.strictEqual(s.slot, slot0, '计划页闸内 tick 冻结');
  dom.findButtonExact(ui, '设置').click();        // 计划 → 设置互斥
  assert.strictEqual(shell(ui), null, '开设置收手机/计划');
  assert.ok(!isOff(byClass(ui, 'settings-sheet')[0]));
  api.__test.tick();
  assert.strictEqual(s.slot, slot0, '设置再次开仍冻结');
  press(c, 'Escape');
  assert.ok(!api.__test.isOverlayOpen());
  api.__test.tick();                              // 解闸后快进照常推一段
  assert.strictEqual(s.slot, slot0 + 1, '解闸后 tick 恢复推进');
  api.__test.setSkip(false);
});

// 14. P4 图标钩子：11 瓦片各带 24px app-icon、src 契约、缺失软失败、标签文字不变。
test('P4 图标钩子：11 瓦片各带 app-icon/src 契约，onerror 隐藏且标签文字不变', () => {
  const { ui, api } = mountUI({ courses: ['math'] });
  api.render();
  openHome(ui);
  const map = [['学业', 'study'], ['线索', 'clue'], ['课表', 'timetable'],
    ['笔记本', 'notebook'], ['技能', 'skills'], ['关系', 'relations'], ['日程', 'week'],
    ['计划', 'plan'], ['结局', 'gallery'], ['账本', 'ledger'], ['帮助', 'help']];
  assert.strictEqual(byClass(ui, 'app-tile').length, 11, '十一瓦片');
  map.forEach(pair => {
    const tile = dom.findButtonExact(shell(ui), pair[0]);
    assert.ok(tile, '缺瓦片 ' + pair[0]);
    assert.strictEqual(tile._text, pair[0], '标签文字保持精确');
    const icon = tile.children.find(n => n.tag === 'img');
    assert.ok(icon, pair[0] + ' 缺 <img>');
    assert.strictEqual(icon.className, 'app-icon');
    assert.strictEqual(icon.src, 'assets/img/ui/icon-' + pair[1] + '.png');
    assert.strictEqual(icon.alt, '');
    assert.strictEqual(typeof icon.onerror, 'function', '须有 onerror 软失败钩子');
  });
  const icon = dom.findButtonExact(shell(ui), '计划').children.find(n => n.tag === 'img');
  icon.onerror();
  assert.strictEqual(icon.style.display, 'none', '缺图只隐藏图标，不抛也不塌布局');
});

// 15. CSS 契约：设置/计划新类在场、44px、z token、reduced-motion、本段零新色值。
test('CSS 契约：settings/plan 新类在场、44px、z token、reduced-motion、零新色值', () => {
  const css = fs.readFileSync(path.join(H.ROOT, 'styles/ui.css'), 'utf8');
  ['.settings-sheet', '.settings-group', '.settings-title', '.settings-sheet .close',
   '.plan-page', '.plan-cards', '.plan-card', '.plan-grid', '.plan-cell', '.plan-picker',
   '.plan-option', '.plan-projection', '.plan-warn', '.plan-actions', '.app-icon']
    .forEach(sel => assert.ok(css.indexOf(sel) >= 0, '缺选择器 ' + sel));
  assert.ok(/\.settings-sheet\s*\{[^}]*z-index:\s*var\(--z-advice\)/.test(css),
    '设置页 z-index 须走 --z token');
  assert.ok(/\.app-icon\s*\{[^}]*width:\s*24px[^}]*object-fit:\s*contain/.test(css),
    '.app-icon 24px + object-fit contain');
  assert.ok(/\.settings-sheet \.close\s*\{[^}]*min-height:\s*44px/.test(css),
    '设置关闭钮 ≥44px');
  assert.ok(/button\.plan-option\s*\{[^}]*min-height:\s*44px/.test(css),
    '选择器选项 ≥44px');
  assert.ok(/prefers-reduced-motion[^{]*\{[^}]*\.settings-sheet/.test(css),
    '设置页须有 reduced-motion 降级');
  const at = css.indexOf('P1 设置收口 / P2 计划页 / P3 排程');
  assert.ok(at >= 0, '缺 P1/P2/P3 样式段');
  const block = css.slice(at);
  assert.ok(!/#[0-9a-fA-F]{3,6}|rgba?\(/.test(block), '本段不得引入新色值（只许 token）');
});

module.exports = { cases };
