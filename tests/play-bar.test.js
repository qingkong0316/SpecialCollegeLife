// tests/play-bar.test.js — UX 波：主屏批量推进（推进一天/推进到事件）+ 行动成本疲劳徽标
// + 今日提醒卡。全部走假 DOM；零布局，只读/只点既有钮，行为面严格等价于反复 onAdvance。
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
// 与 index.html 同口径的装载集合（案件/考试/预约/引导都在场；audio 不载，G.audio 缺席即 no-op）。
const UI_FILES = ['data/config.js', 'data/courses.js', 'data/locations.js', 'data/activities.js',
  'data/npcs.js', 'data/case.js', 'data/skills.js', 'data/tutorial.js',
  'data/events/scripted.js', 'data/endings.js',
  'js/state.js', 'js/rng.js', 'js/clock.js', 'js/content.js',
  'js/schedule.js', 'js/map.js', 'js/economy.js', 'js/fatigue.js', 'js/activities.js',
  'js/enrollment.js', 'js/exams.js', 'js/dialogue.js', 'js/rules.js', 'js/effects.js',
  'js/case.js', 'js/skills.js', 'js/events.js', 'js/scenes.js', 'js/social.js',
  'js/intel.js', 'js/appointments.js', 'js/save.js', 'js/tutorial.js', 'js/endings.js',
  'js/main.js', 'js/ui.js'];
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
  state.enrolled = opts.enrolled !== false;
  state.courses = (opts.courses || []).slice();
  c.Game.ui.mount(state);
  return { c, ui: doc.getElementById('app'), api: c.Game.ui, state: c.Game.ui.state };
}
function byClass(root, cls) {
  const re = new RegExp('(^|\\s)' + cls + '(\\s|$)');
  return root.descendants().filter(n => re.test(n.className));
}
function isOff(node) { return !!node && /(^|\s)off(\s|$)/.test(node.className); }
function textOf(node) {
  return node.descendants().map(n => n._text).join('');
}

// 1. 行动成本徽标：疲劳补位（正=积累 +N疲劳 / 负=恢复 −N疲劳），精力/金钱列原样保留，
//    fatigueWeek 为 0 的行动不出现「疲劳」字样。
test('行动成本：便利店排班 +2疲劳 / 宿舍休息 −5疲劳，精力/金钱徽标原样，零疲劳不挂', () => {
  const { ui, api } = mountUI({ courses: [] });
  const s = api.state;
  s.location = 'mall'; s.slot = 1;   // 下午：便利店排班（−15精力 +90元 +2疲劳）
  api.render();
  const conv = dom.findButtonExact(ui, '便利店排班');
  assert.ok(conv, '前置：商场下午应有便利店排班');
  const c1 = byClass(conv, 'act-cost')[0];
  assert.ok(c1, '便利店排班缺 .act-cost');
  assert.ok(c1._text.indexOf('−15精力') >= 0, '既有精力徽标保留：' + c1._text);
  assert.ok(c1._text.indexOf('+90元') >= 0, '既有金钱徽标保留：' + c1._text);
  assert.ok(c1._text.indexOf('+2疲劳') >= 0, '正疲劳显示 +N疲劳：' + c1._text);

  s.location = 'dorm'; api.render();      // 宿舍休息（+20精力 −5疲劳）
  const rest = dom.findButtonExact(ui, '宿舍休息');
  assert.ok(rest, '前置：宿舍应有休息');
  const c2 = byClass(rest, 'act-cost')[0];
  assert.ok(c2, '宿舍休息缺 .act-cost');
  assert.ok(c2._text.indexOf('+20精力') >= 0, '恢复精力仍显示 +20精力：' + c2._text);
  assert.ok(c2._text.indexOf('−5疲劳') >= 0, '负疲劳显示 −N疲劳：' + c2._text);

  s.location = 'canteen1'; api.render();  // 食堂吃饭（−12元；疲劳 0）
  const meal = dom.findButtonExact(ui, '食堂吃饭');
  assert.ok(meal, '前置：一食堂应有吃饭');
  const c3 = byClass(meal, 'act-cost')[0];
  assert.ok(c3 && c3._text.indexOf('−12元') >= 0, '零疲劳仍保留金钱徽标：' + (c3 && c3._text));
  assert.strictEqual(c3._text.indexOf('疲劳'), -1, 'fatigueWeek=0 不得出现疲劳徽标：' + c3._text);
});

function press(c, key) {
  (c.document.listeners.keydown || []).forEach(fn => fn({ key: key, preventDefault() {} }));
}
function inTree(node, root) {
  let p = node;
  while (p) { if (p === root) return true; p = p.parent; }
  return false;
}

// 2. 主屏推进条：三钮同场；plan 相可见、scene/enroll/ended 三相同步 off。
test('推进条：推进本段 + 推进一天 + 推进到事件；scene/enroll/ended 三相同步 off', () => {
  const a = mountUI({ courses: [] });
  const bar = dom.findButtonExact(a.ui, '推进本段');
  const day = dom.findButtonExact(a.ui, '推进一天');
  const evt = dom.findButtonExact(a.ui, '推进到事件');
  assert.ok(bar && day && evt, '三钮须同时在 DOM');
  assert.strictEqual(day.tag, 'button', '推进一天须是原生 button（键盘可达）');
  assert.strictEqual(evt.tag, 'button', '推进到事件须是原生 button');
  const row = byClass(a.ui, 'advance-fast')[0];
  const wrap = byClass(a.ui, 'advance-wrap')[0];
  assert.ok(row && wrap, '缺 .advance-fast / .advance-wrap');
  assert.ok(inTree(bar, wrap) && inTree(row, wrap), '主钮与副钮行同装进 .advance-wrap');
  assert.ok(!isOff(row), 'plan 相副钮行可见');
  assert.strictEqual(day.disabled, false, 'plan 相推进一天可点');

  const ev = { id: 'ev-bar-scene', scene: { lines: ['测试事件。'], npc: null }, choices: [] };
  const b = mountUI({ courses: [] });
  b.state.week = 2; b.state.day = 1; b.state.slot = 0;
  b.c.Game.scenes.pick = () => ev;
  b.api.render();
  dom.findButtonExact(b.ui, '推进本段').click();
  assert.strictEqual(b.api.__test.getPhase(), 'scene', '前置：进入 scene 相');
  assert.ok(isOff(byClass(b.ui, 'advance-fast')[0]), 'scene 相副钮行须 off');
  assert.ok(isOff(dom.findButtonExact(b.ui, '推进本段')), 'scene 相主钮仍按既有契约 off');

  const c = mountUI({ enrolled: false, courses: [] });
  assert.strictEqual(c.api.__test.getPhase(), 'enroll', '前置：未选课进 enroll 相');
  assert.ok(isOff(byClass(c.ui, 'advance-fast')[0]), 'enroll 相副钮行须 off');
  assert.ok(isOff(dom.findButtonExact(c.ui, '推进本段')), 'enroll 相主钮仍按既有契约 off');

  const d = mountUI({ courses: [] });
  d.state.ended = true;
  d.api.render();
  assert.ok(isOff(byClass(d.ui, 'advance-fast')[0]), 'ended 相副钮行须 off');
});

// 3. 推进一天：无事件 stub 时恰走 4 段到次日清晨，停在睡前手机，不代点选项。
test('推进一天：day2 上午→day3 上午 4 段，停 nightly recap，零 applyChoice', () => {
  const { c, ui, api } = mountUI({ courses: [] });
  const s = api.state;
  c.Game.scenes.pick = () => null;
  let picked = 0;
  const orig = c.Game.scenes.applyChoice;
  c.Game.scenes.applyChoice = function () { picked++; return orig.apply(c.Game.scenes, arguments); };
  s.week = 2; s.day = 2; s.slot = 0; s.location = 'dorm'; s.pendingAction = null;
  api.render();
  const h0 = s.history.length;
  dom.findButtonExact(ui, '推进一天').click();
  assert.strictEqual(s.week, 2, '不得跨周');
  assert.strictEqual(s.day, 3, '次日清晨停');
  assert.strictEqual(s.slot, 0, '停在上午');
  assert.strictEqual(s.history.length, h0 + 4, '恰走 4 段');
  const recap = api.__test.getPhone();
  assert.ok(recap, '跨日须弹睡前手机');
  assert.strictEqual(recap.week, 2);
  assert.strictEqual(recap.day, 2, 'recap 记的是刚走完的那天');
  assert.strictEqual(api.__test.getPhase(), 'plan', '仍停在 plan 相');
  assert.strictEqual(picked, 0, '机器绝不代点选项');
  assert.strictEqual(s.pendingAction, null, '没有选行动就不凭空造行动');
});

// 4. 推进一天遇事件：第一段就停在 scene，state 逐字节冻结，循环不再继续。
test('推进一天：首个 pick 即事件 → 停 scene、state 冻结、零 applyChoice', () => {
  const { c, ui, api } = mountUI({ courses: [] });
  const s = api.state;
  const ev = { id: 'ev-bar-day', scene: { lines: ['事件。'], npc: null }, choices: [] };
  c.Game.scenes.pick = () => ev;
  let picked = 0;
  const orig = c.Game.scenes.applyChoice;
  c.Game.scenes.applyChoice = function () { picked++; return orig.apply(c.Game.scenes, arguments); };
  s.week = 2; s.day = 2; s.slot = 0; s.location = 'dorm';
  api.render();
  const before = JSON.stringify(s);
  dom.findButtonExact(ui, '推进一天').click();
  assert.strictEqual(api.__test.getPhase(), 'scene', '遇事件停在 scene 相');
  assert.strictEqual(JSON.stringify(s), before, '事件段本身不结算，state 逐字节不变');
  assert.strictEqual(s.slot, 0, '未推进游标');
  assert.strictEqual(s.history.length, 0, '未记段');
  assert.strictEqual(picked, 0, '绝不代点选项');
  // scene 相再点副钮：仍是 no-op，不得偷偷把事件段结算掉。
  dom.findButtonExact(ui, '推进一天').click();
  dom.findButtonExact(ui, '推进到事件').click();
  assert.strictEqual(JSON.stringify(s), before, 'scene 相再点副钮也不得改 state');
  assert.strictEqual(s.history.length, 0, 'scene 相不得结算事件段');
});

// 4b. 推进一天沿用主循环语义：已选行动只吃第一段，后续段没有行动。
test('推进一天：pendingAction 只由第一段消费，后续三段无行动', () => {
  const { c, ui, api } = mountUI({ courses: [] });
  c.Game.scenes.pick = () => null;
  const s = api.state;
  s.week = 2; s.day = 2; s.slot = 0; s.location = 'lib'; s.pendingAction = 'study';
  api.render();
  const h0 = s.history.length;
  dom.findButtonExact(ui, '推进一天').click();
  const segs = s.history.slice(h0);
  assert.strictEqual(segs.length, 4, '仍走满一天 4 段');
  assert.strictEqual(segs[0].activityId, 'study', '第一段用玩家选中的行动');
  assert.strictEqual(segs[1].activityId, null, '第二段起无行动');
  assert.strictEqual(segs[2].activityId, null);
  assert.strictEqual(segs[3].activityId, null);
  assert.strictEqual(s.pendingAction, null, 'pendingAction 由既有 main.step 清空');
});

// 5. 推进到事件：首 pick 事件即停；无事件则跨日推进，周界即停且保留 recap。
test('推进到事件：首 pick 即停 scene；无事件跨日到周界停（recap 保留）', () => {
  const a = mountUI({ courses: [] });
  const ev = { id: 'ev-bar-week', scene: { lines: ['事件。'], npc: null }, choices: [] };
  a.c.Game.scenes.pick = () => ev;
  a.state.week = 2; a.state.day = 2; a.state.slot = 0; a.state.location = 'dorm';
  a.api.render();
  const before = JSON.stringify(a.state);
  dom.findButtonExact(a.ui, '推进到事件').click();
  assert.strictEqual(a.api.__test.getPhase(), 'scene');
  assert.strictEqual(JSON.stringify(a.state), before, '首段事件同样不结算');
  assert.strictEqual(a.state.history.length, 0);

  const b = mountUI({ courses: [] });
  b.c.Game.scenes.pick = () => null;
  b.state.week = 2; b.state.day = 6; b.state.slot = 3; b.state.location = 'dorm';
  b.api.render();
  const h0 = b.state.history.length;
  dom.findButtonExact(b.ui, '推进到事件').click();
  assert.strictEqual(b.state.week, 3, '跨周才停');
  assert.strictEqual(b.state.day, 1);
  assert.strictEqual(b.state.slot, 0);
  assert.strictEqual(b.state.history.length, h0 + 5, 'day6 夜间 1 段 + day7 4 段');
  assert.strictEqual(b.api.__test.getPhase(), 'plan', '无事件仍停在 plan 相');
  const recap = b.api.__test.getPhone();
  assert.ok(recap, '周界 recap 保留');
  assert.strictEqual(recap.week, 2);
  assert.strictEqual(recap.day, 7, 'recap 是第 2 周第 7 天');
});

// 6. 推进到事件跨整周：周内 recap 收起继续，周界 recap 原样留下（故意快进，不逐条拦路）。
test('推进到事件：周内 nightly recap 收起续推，28 段后周界 recap 完整保留', () => {
  const { c, ui, api } = mountUI({ courses: [] });
  c.Game.scenes.pick = () => null;
  const s = api.state;
  s.week = 2; s.day = 1; s.slot = 0; s.location = 'dorm';
  api.render();
  const h0 = s.history.length;
  dom.findButtonExact(ui, '推进到事件').click();
  assert.strictEqual(s.week, 3, '走完整周');
  assert.strictEqual(s.day, 1);
  assert.strictEqual(s.slot, 0);
  assert.strictEqual(s.history.length, h0 + 28, '第 2 周 28 段全走完');
  const recap = api.__test.getPhone();
  assert.ok(recap, '周界 recap 不被吞');
  assert.strictEqual(recap.week, 2);
  assert.strictEqual(recap.day, 7);
  assert.strictEqual(api.__test.isOverlayOpen(), true, '周界 recap 仍是阻塞面（与计划页同口径）');
});

// 7. 浮层闸：手机/设置开着时两枚副钮都 no-op（不推段、JSON 不变、rng 不变）。
test('浮层闸：手机/设置开着点推进一天/推进到事件，slot/JSON/rng 全不变', () => {
  const { c, ui, api } = mountUI({ courses: [] });
  c.Game.scenes.pick = () => null;
  const s = api.state;
  s.week = 2; s.day = 1; s.slot = 0; s.location = 'dorm';
  api.render();
  const slot0 = s.slot, before = JSON.stringify(s), rc = s.rngCounter;
  dom.findButtonExact(ui, '手机').click();
  assert.strictEqual(api.__test.isOverlayOpen(), true, '前置：手机开着');
  dom.findButtonExact(ui, '推进一天').click();
  dom.findButtonExact(ui, '推进到事件').click();
  assert.strictEqual(s.slot, slot0, '手机闸内不推段');
  assert.strictEqual(JSON.stringify(s), before, '手机闸内零写 state');
  assert.strictEqual(s.rngCounter, rc, '手机闸内零 rng');
  press(c, 'Escape');
  assert.strictEqual(api.__test.isOverlayOpen(), false);

  dom.findButtonExact(ui, '设置').click();
  assert.strictEqual(api.__test.isOverlayOpen(), true, '前置：设置开着');
  dom.findButtonExact(ui, '推进一天').click();
  dom.findButtonExact(ui, '推进到事件').click();
  assert.strictEqual(s.slot, slot0, '设置闸内不推段');
  assert.strictEqual(JSON.stringify(s), before, '设置闸内零写 state');
  assert.strictEqual(s.rngCounter, rc, '设置闸内零 rng');
  press(c, 'Escape');
});

// 7b. 终局/选课相闸：ended 与 enroll 相点副钮一律 no-op（不推段、不改 state）。
test('相位闸：ended/enroll 相点推进一天/推进到事件 no-op', () => {
  const a = mountUI({ courses: [] });
  a.c.Game.scenes.pick = () => null;
  a.state.week = 2; a.state.day = 1; a.state.slot = 0; a.state.location = 'dorm';
  a.api.render();
  a.state.ended = true; a.api.render();
  const before = JSON.stringify(a.state), rc = a.state.rngCounter, slot = a.state.slot;
  dom.findButtonExact(a.ui, '推进一天').click();
  dom.findButtonExact(a.ui, '推进到事件').click();
  assert.strictEqual(JSON.stringify(a.state), before, 'ended 相副钮零写 state');
  assert.strictEqual(a.state.slot, slot);
  assert.strictEqual(a.state.rngCounter, rc);

  const b = mountUI({ enrolled: false, courses: [] });
  assert.strictEqual(b.api.__test.getPhase(), 'enroll');
  const beforeB = JSON.stringify(b.state), rcB = b.state.rngCounter;
  dom.findButtonExact(b.ui, '推进一天').click();
  dom.findButtonExact(b.ui, '推进到事件').click();
  assert.strictEqual(JSON.stringify(b.state), beforeB, 'enroll 相副钮零写 state');
  assert.strictEqual(b.state.rngCounter, rcB);
});

// 8. 今日提醒卡：剩余课 / 当日待赴约 / 考试周 / 案件线索四类行齐备；当前课段单独点名；
//    空日回退「今天没有硬安排」；卡片排在 advice 之前（主行动面板顶部）。
test('今日提醒：四类行齐备（课/约/考/线索）、当前课段点名、空日回退、位置在 advice 前', () => {
  const a = mountUI({ courses: ['pe'] });     // 周一 midday 体育（今天稍后有课）
  const s = a.state;
  s.week = 6; s.day = 1; s.slot = 0; s.location = 'dorm';   // 第 6 周在考试窗内
  s.appointments = [
    { id: 'ap-today', npc: 'npc_lin', week: 6, day: 1, slot: 'evening_class', loc: 'lib', status: 'pending' },
    { id: 'ap-other-day', npc: 'npc_zhao', week: 6, day: 2, slot: 'morning', loc: 'canteen1', status: 'pending' }
  ];
  a.c.Game.case.progress = () => ({ canAccuse: ['hyp-x'], verdict: '' });
  a.api.render();
  const acts = byClass(a.ui, 'actions')[0];
  assert.ok(acts && /(^|\s)today-card(\s|$)/.test(acts.children[0].className),
    '今日提醒卡须排在主行动面板顶部（advice 之前）');
  const card = byClass(a.ui, 'today-card')[0];
  assert.ok(card, '缺 .today-card');
  const all = textOf(card);
  assert.ok(all.indexOf('今日提醒') >= 0, '卡头缺「今日提醒」');
  assert.ok(all.indexOf('课：') >= 0 && all.indexOf('体育') >= 0 && all.indexOf('下午') >= 0,
    '剩余课行缺失：' + all);
  assert.ok(all.indexOf('约：') >= 0 && all.indexOf('林知遥') >= 0 &&
    all.indexOf('图书馆主馆') >= 0 && all.indexOf('晚上') >= 0, '待赴约行缺失：' + all);
  assert.strictEqual(all.indexOf('赵一鸣'), -1, '非当日的预约不得混入今日卡');
  assert.ok(all.indexOf('本周是考试周，注意复习') >= 0, '考试周行缺失：' + all);
  assert.ok(all.indexOf('线索：') >= 0 && all.indexOf('证据够了，可以去手机线索页指认') >= 0,
    '线索行缺失：' + all);
  assert.ok(byClass(card, 'today-row').length >= 4, '四类信息至少四行');
  // 有 verdict 即视为已收束：线索行撤下。
  a.c.Game.case.progress = () => ({ canAccuse: ['hyp-x'], verdict: 'v-right' });
  a.api.render();
  assert.strictEqual(textOf(byClass(a.ui, 'today-card')[0]).indexOf('线索：'), -1,
    '已收束案件不再提示指认');

  // 当前段就是课：renderClass 面（不是 renderActs）也要有卡，且单独点名。
  const b = mountUI({ courses: ['math'] });  // 周一 morning 高等数学
  b.state.week = 2; b.state.day = 1; b.state.slot = 0; b.state.location = 'dorm';
  b.api.render();
  assert.strictEqual(b.api.__test.getPhase(), 'plan');
  const cardB = byClass(b.ui, 'today-card')[0];
  assert.ok(cardB, '课段面板缺 .today-card');
  const allB = textOf(cardB);
  assert.ok(allB.indexOf('本节有课：') >= 0 && allB.indexOf('高等数学') >= 0,
    '当前课段须显示「本节有课：<name>」：' + allB);

  // 空日：无课/无约/非考试周/无线索 ⇒ 明确回退。
  const e = mountUI({ courses: [] });
  e.state.week = 2; e.state.day = 1; e.state.slot = 0; e.state.location = 'dorm';
  e.api.render();
  const cardE = byClass(e.ui, 'today-card')[0];
  assert.ok(cardE, '空日也应保留今日卡（给出「没有硬安排」的底）');
  assert.ok(dom.findNode(cardE, '今天没有硬安排'), '空日回退文案缺失');
  assert.strictEqual(byClass(cardE, 'today-row').length, 0, '空日不造假行');
});

// 9. 今日卡/计划页全只读：重渲 + 开计划页 + 关页，state JSON 与 rngCounter 均不变。
test('今日提醒/计划页只读：重渲与开合计划页零写 state、零 rng', () => {
  const { c, ui, api } = mountUI({ courses: ['pe'] });
  const s = api.state;
  s.week = 6; s.day = 1; s.slot = 0; s.location = 'dorm';
  s.appointments = [{ id: 'ap-ro', npc: 'npc_lin', week: 6, day: 1, slot: 'midday', loc: 'lib', status: 'pending' }];
  api.render();
  const before = JSON.stringify(s), rc = s.rngCounter;
  api.render();                              // 今日卡重渲
  dom.findButtonExact(ui, '计划').click();   // 开计划页（手机壳）
  assert.ok(dom.findNode(ui, '排好这一周，再按回合推进'), '前置：计划页已开');
  press(c, 'Escape');                      // 二级页先回宫格
  press(c, 'Escape');                      // 宫格再收壳
  assert.strictEqual(api.__test.isOverlayOpen(), false, '前置：Esc 收干净');
  assert.strictEqual(JSON.stringify(s), before, '今日卡/计划页不得写 state');
  assert.strictEqual(s.rngCounter, rc, '今日卡/计划页零抽样');
});

// 10. CSS/截图契约：副钮 44px、今日卡三件类在场且流内不覆盖地图、本波规则零新色值、
//     body.ui-hidden 清单含 .advance-fast。
test('CSS 契约：advance-fast 44px、today-card/row/tag、零新色值、ui-hidden 含副钮行', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const css = fs.readFileSync(path.join(H.ROOT, 'styles/ui.css'), 'utf8').replace(/\s+/g, ' ');
  assert.ok(/\.advance-fast button\s*\{[^}]*min-height:\s*44px/.test(css), '副钮须 ≥44px');
  assert.ok(/\.today-card\s*\{/.test(css), '缺 .today-card');
  assert.ok(/\.today-row\s*\{/.test(css), '缺 .today-row');
  assert.ok(/\.today-tag\s*\{/.test(css), '缺 .today-tag');
  const cardRule = (/\.today-card\s*\{([^}]*)\}/.exec(css) || [])[1] || '';
  assert.strictEqual(cardRule.indexOf('position'), -1, '今日卡须留在文档流内（不得 fixed/absolute 盖地图）');
  [cardRule, (/\.today-row\s*\{([^}]*)\}/.exec(css) || [])[1] || '',
   (/\.today-tag\s*\{([^}]*)\}/.exec(css) || [])[1] || ''].forEach(rule => {
    assert.strictEqual(/#[0-9a-fA-F]{3,6}/.test(rule), false, '今日卡规则出现新 hex：' + rule);
    assert.strictEqual(/rgba?\(/.test(rule), false, '今日卡规则出现新 rgba：' + rule);
  });
  const m = /body\.ui-hidden [^{]*\{[^}]*visibility: hidden/.exec(css);
  assert.ok(m, '缺 body.ui-hidden 外围隐藏清单规则');
  assert.ok(m[0].indexOf('.ui-hidden .advance-fast') >= 0, '截图模式须一并藏起批量推进副钮行');
});

module.exports = { cases };
