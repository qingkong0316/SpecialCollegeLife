// tests/phone-ui.test.js — W2 手机壳：App 宫格 + 学业二级页（假 DOM 走查，无真布局）
// 口径：设计稿 §1 口径 1（一个手机壳装所有二级窗口）+ §3 窗口 #2 学业 / #8 手机主页。
// 铁律：呈现层零写 state、零 rng；壳内只读 state/data 与 G.exams.prepPct 纯查询。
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
// 与 tests/ui-smoke.test.js 的 UI_FILES 同口径（ui 面装载清单），保证两处走查环境一致。
const UI_FILES = ['data/config.js', 'data/courses.js', 'data/locations.js', 'data/activities.js',
  'data/events/scripted.js', 'data/npcs.js', 'data/skills.js', 'data/tutorial.js',
  'js/state.js', 'js/rng.js', 'js/clock.js', 'js/content.js',
  'js/schedule.js', 'js/map.js', 'js/economy.js', 'js/fatigue.js', 'js/activities.js',
  'js/dialogue.js', 'js/rules.js', 'js/effects.js', 'js/skills.js', 'js/events.js', 'js/scenes.js',
  'js/enrollment.js', 'js/exams.js', 'js/intel.js', 'js/save.js', 'js/tutorial.js', 'js/main.js', 'js/ui.js'];
function mountUI(opts) {
  opts = opts || {};
  const c = H.makeContext();
  const doc = dom.makeDom();
  c.document = doc;
  c.localStorage = fakeStore();
  c.localStorage.setItem('ucls:tutorial', 'done');   // 老玩家：引导不弹，走查面零额外遮罩
  UI_FILES.forEach(f => H.load(c, f));
  const state = c.Game.state.createInitialState(opts.seed == null ? 1 : opts.seed);
  state.flags.ui = { speed: c.Game.data.config.DEFAULT_TEXT_SPEED };
  state.enrolled = true;                             // 直落 plan 相（跳过选课）
  state.courses = (opts.courses || []).slice();
  c.Game.ui.mount(state);
  return { c, ui: doc.getElementById('app'), api: c.Game.ui };
}

// 手机壳节点（.phone.app）；关壳/recap 时返回 null——「壳是否打开」的唯一判据。
function shell(ui) {
  return ui.descendants().find(n => /(^|\s)phone app(\s|$)/.test(n.className)) || null;
}
function gridOf(ui) {
  return ui.descendants().find(n => /(^|\s)phone-home(\s|$)/.test(n.className)) || null;
}
function nodeWith(ui, re) {
  return ui.descendants().find(n => re.test(n.className)) || null;
}
function isOff(node) { return !!node && /(^|\s)off(\s|$)/.test(node.className); }
function press(c, key) {
  (c.document.listeners.keydown || []).forEach(fn => fn({ key: key, preventDefault() {} }));
}
function openHome(ui) { dom.findButtonExact(ui, '手机').click(); }
function tile(ui, name) {
  const sh = shell(ui);
  assert.ok(sh, '手机壳应为打开态（.phone.app）');
  const b = dom.findButtonExact(sh, name);
  assert.ok(b, '宫格缺入口：' + name);
  return b;
}
function titleOf(ui) {
  const n = nodeWith(ui, /(^|\s)phone-head-title(\s|$)/);
  return n ? n._text : null;
}
function statValue(ui, label) {
  const stats = ui.descendants().filter(n => /(^|\s)study-stat(\s|$)/.test(n.className));
  const st = stats.find(n => n.children.some(ch => ch._text === label));
  assert.ok(st, '学业表头缺统计项 ' + label);
  return st.children.find(ch => /study-stat-num/.test(ch.className))._text;
}

// P1 单闸：设置条「手机」开壳即入闸，并把既有的四类浮层全部挤出（互斥）。
test('W2-P1 手机开壳入单闸：宫格在场、isOverlayOpen 真，课表/笔记本/技能/地点弹窗全 off', () => {
  const { ui, api } = mountUI({ courses: ['math'] });
  // 先把四类浮层各开一遍（各自互斥缝只留最后一层）；地点弹窗走真实「点地点」路径。
  dom.findButtonExact(ui, '我的课表').click();
  assert.ok(!isOff(nodeWith(ui, /(^|\s)timetable(\s|$)/)), '前置：课表应开');
  dom.findButtonExact(ui, '笔记本').click();
  dom.findButtonExact(ui, '技能').click();
  assert.ok(!isOff(nodeWith(ui, /(^|\s)skill-tree(\s|$)/)), '前置：技能应开');
  dom.findButton(ui, '图书馆主馆').click();
  assert.ok(!isOff(nodeWith(ui, /(^|\s)loc-modal(\s|$)/)), '前置：地点弹窗应开');
  assert.ok(api.__test.isOverlayOpen(), '前置：浮层在闸内');
  openHome(ui);
  assert.ok(shell(ui), '点「手机」应开壳（.phone.app）');
  assert.ok(gridOf(ui), '壳内应有 App 宫格');
  assert.strictEqual(api.__test.isOverlayOpen(), true, '手机壳必须入单闸');
  assert.ok(isOff(nodeWith(ui, /(^|\s)timetable(\s|$)/)), '开壳须挤出课表');
  assert.ok(isOff(nodeWith(ui, /(^|\s)notebook(\s|$)/)), '开壳须挤出笔记本');
  assert.ok(isOff(nodeWith(ui, /(^|\s)skill-tree(\s|$)/)), '开壳须挤出技能树');
  assert.ok(isOff(nodeWith(ui, /(^|\s)loc-modal(\s|$)/)), '开壳须挤出地点弹窗');
  assert.strictEqual(dom.findButtonExact(ui, '手机').className, 'phone-open',
    '设置条既有按钮形制不变（手机钮类名 phone-open）');
});

// P2 宫格十一入口：学业/线索/关系/日程/计划/结局/账本/帮助进二级页；课表/笔记本/技能各自
// 委托既有浮层且开即收壳（不发明新浮层）。W3 在学业与课表之间插入「线索」，W5 追加关系/日程/
// 结局，W6 追加账本/帮助，P2 在日程后插入「计划」（八→十→十一）。
test('W2-P2 宫格恰十一个可用入口；课表/笔记本/技能三瓦片各开既有浮层并收壳', () => {
  const { ui } = mountUI({ courses: ['math'] });
  openHome(ui);
  const grid = gridOf(ui);
  const names = grid.children.filter(n => n.tag === 'button').map(n => n._text);
  assert.deepStrictEqual(names,
    ['学业', '线索', '课表', '笔记本', '技能', '关系', '日程', '计划', '结局', '账本', '帮助'],
    '宫格入口集与顺序（P2 计划插在日程之后）');
  assert.ok(grid.children.every(n => !n.disabled), '选课后十一入口全部可用（无死钮）');
  // 学业：壳内二级页，不另开浮层
  tile(ui, '学业').click();
  assert.ok(shell(ui), '学业是壳内二级页');
  assert.strictEqual(titleOf(ui), '学业');
  dom.findButtonExact(ui, '返回').click();
  // 课表
  tile(ui, '课表').click();
  assert.ok(!isOff(nodeWith(ui, /(^|\s)timetable(\s|$)/)), '课表瓦片应开 timetable 浮层');
  assert.strictEqual(shell(ui), null, '课表打开即收壳');
  // 笔记本
  openHome(ui);
  tile(ui, '笔记本').click();
  assert.ok(!isOff(nodeWith(ui, /(^|\s)notebook(\s|$)/)), '笔记本瓦片应开 notebook 浮层');
  assert.strictEqual(shell(ui), null, '笔记本打开即收壳');
  // 技能
  openHome(ui);
  tile(ui, '技能').click();
  assert.ok(!isOff(nodeWith(ui, /(^|\s)skill-tree(\s|$)/)), '技能瓦片应开 skill-tree 浮层');
  assert.strictEqual(shell(ui), null, '技能打开即收壳');
});

// P3 学业数据 1:1：加权 GPA（只算已出分）/已修学分（final 且不挂）/挂科数/出勤合计，
// 每门一行：课名/学分/分数/GPA/复习%/出勤段数；未出分或 0 分显示「—」。
test('W2-P3 学业页：GPA/学分/挂科/出勤与每门行 1:1，未出分显示 —', () => {
  const { c, ui, api } = mountUI({ courses: ['math', 'cs', 'pe'] });
  const s = api.state;
  s.courseGrades = {
    math: { score: 92, gpa: 4, fail: false, bonus: 0, phase: 'final' },
    cs:   { score: 55, gpa: 0, fail: true,  bonus: 0, phase: 'final' },
    pe:   { score: 0,  gpa: 0, fail: false, bonus: 0, phase: '' }
  };
  s.prep = { math: 3, cs: 5, pe: 1 };
  s.attendance = { math: 4, cs: 2 };
  openHome(ui);
  tile(ui, '学业').click();
  const credits = id => c.Game.data.courses.find(x => x.id === id).credits;
  const wGpa = (4 * credits('math') + 0 * credits('cs')) / (credits('math') + credits('cs'));
  assert.strictEqual(statValue(ui, '加权 GPA'), wGpa.toFixed(2), '加权 GPA（按学分、只算已出分）');
  assert.strictEqual(statValue(ui, '已修学分'), String(credits('math')), '已修学分只认 final 且不挂');
  assert.strictEqual(statValue(ui, '挂科数'), '1', '挂科数');
  assert.strictEqual(statValue(ui, '出勤'), '6 段', '出勤合计 = 4 + 2');
  const rows = ui.descendants().filter(n => /(^|\s)study-row(\s|$)/.test(n.className));
  assert.strictEqual(rows.length, 3, '三门课三行');
  const rowOf = name => rows.find(r => r.descendants().some(n => n._text === name));
  const cell = (name, cls) => rowOf(name).descendants()
    .find(n => new RegExp('(^|\\s)' + cls + '(\\s|$)').test(n.className))._text;
  const pct = id => c.Game.exams.prepPct(s, id);
  assert.strictEqual(cell('高等数学', 'study-meta'), credits('math') + ' 学分');
  assert.strictEqual(cell('高等数学', 'study-score'), '92');
  assert.strictEqual(cell('高等数学', 'study-gpa'), 'GPA 4.0');
  assert.strictEqual(cell('高等数学', 'study-prep'), '复习 ' + pct('math') + '%');
  assert.strictEqual(cell('高等数学', 'study-attend'), '出勤 4 段');
  assert.ok(!dom.findNode(rowOf('高等数学'), '挂'), '不挂的课不挂徽章');
  assert.strictEqual(cell('程序设计', 'study-score'), '55');
  assert.strictEqual(cell('程序设计', 'study-gpa'), 'GPA 0.0');
  assert.strictEqual(cell('程序设计', 'study-prep'), '复习 ' + pct('cs') + '%');
  assert.strictEqual(cell('程序设计', 'study-attend'), '出勤 2 段');
  assert.strictEqual(cell('程序设计', 'study-badge-fail'), '挂', '挂科行带「挂」徽章');
  assert.strictEqual(cell('体育', 'study-score'), '—', '未出分（phase 空）显示 —');
  assert.strictEqual(cell('体育', 'study-gpa'), 'GPA —', '未出分 GPA 显示 —');
  assert.strictEqual(cell('体育', 'study-attend'), '出勤 0 段');
  assert.ok(dom.findNode(ui, '分数与出勤来自教务系统；复习进度按目标课程累计。'), '口径说明行在场');
});

// P4 空态：无课不抛，显示空态文案，表头统计走零值/—。
test('W2-P4 学业空态：无课显示「这学期还没选课」，零行且不抛', () => {
  const { ui } = mountUI({ courses: [] });
  openHome(ui);
  tile(ui, '学业').click();
  assert.deepStrictEqual(gridOf(ui), null, '学业页不渲染宫格');
  assert.ok(dom.findNode(ui, '这学期还没选课'), '空态文案');
  assert.strictEqual(ui.descendants().filter(n => /(^|\s)study-row(\s|$)/.test(n.className)).length, 0,
    '无课零行');
  assert.strictEqual(statValue(ui, '加权 GPA'), '—');
  assert.strictEqual(statValue(ui, '已修学分'), '0');
  assert.strictEqual(statValue(ui, '挂科数'), '0');
  assert.strictEqual(statValue(ui, '出勤'), '0 段');
});

// P5 零写 state：宫格→学业→返回→关闭全程 JSON 逐字节相等，rngCounter 不动。
test('W2-P5 呈现层零写 state：进出宫格/学业页前后 state 逐字节相等、rngCounter 不动', () => {
  const { ui, api } = mountUI({ courses: ['math', 'cs'] });
  const s = api.state;
  s.courseGrades = { math: { score: 88, gpa: 3, fail: false, bonus: 0, phase: 'mid' } };
  s.prep = { math: 2 };
  s.attendance = { math: 1 };
  api.render();
  const before = JSON.stringify(s), rc = s.rngCounter;
  openHome(ui);
  tile(ui, '学业').click();
  dom.findButtonExact(ui, '返回').click();
  dom.findButtonExact(ui, '关闭').click();
  assert.ok(!api.__test.isOverlayOpen(), '关闭后不在闸内');
  assert.strictEqual(JSON.stringify(s), before, '进出手机壳零写 state');
  assert.strictEqual(s.rngCounter, rc, '进出手机壳零抽样');
});

// P6 逐级返回：二级页「返回」回宫格；Esc 二级页→宫格、宫格→关（键盘处理器与闸同一套判据）。
test('W2-P6 二级页返回宫格；Esc 逐级关闭（学业→宫格→关）', () => {
  const { c, ui, api } = mountUI({ courses: ['math'] });
  openHome(ui);
  assert.strictEqual(titleOf(ui), '手机', '宫格标题');
  assert.ok(dom.findButtonExact(ui, '关闭'), '宫格返回钮文案=关闭');
  tile(ui, '学业').click();
  assert.strictEqual(titleOf(ui), '学业', '二级页标题');
  dom.findButtonExact(ui, '返回').click();
  assert.strictEqual(titleOf(ui), '手机', '「返回」回宫格');
  assert.strictEqual(api.__test.isOverlayOpen(), true, '回宫格仍在闸内');
  press(c, 'Escape');
  assert.strictEqual(shell(ui), null, '宫格上 Esc 应收壳');
  assert.ok(!api.__test.isOverlayOpen(), '收壳后出闸');
  assert.ok(isOff(nodeWith(ui, /(^|\s)phone(\s|$)/)), '整机回 off');
  openHome(ui);
  tile(ui, '学业').click();
  press(c, 'Escape');
  assert.strictEqual(titleOf(ui), '手机', '二级页 Esc 先回宫格');
  assert.ok(api.__test.isOverlayOpen(), '回宫格仍冻结推进');
  press(c, 'Escape');
  assert.strictEqual(shell(ui), null, '再按 Esc 收壳');
  assert.ok(!api.__test.isOverlayOpen());
});

// P7 recap 优先：真实跨日（末段 doStep 推入次日）生成睡前手机；此时点「手机」不得顶掉 recap，
// 「睡了」关闭后回到关闭态（不是宫格）。
test('W2-P7 夜间 recap 优先：跨日后点「手机」仍显示 recap，睡了回关闭态', () => {
  const { c, ui, api } = mountUI({ seed: 5, courses: ['math'] });
  const s = api.state;
  c.Game.scenes.pick = function () { return null; };   // 隔离事件：只走无事件段
  s.courses = [];
  s.week = 2; s.day = 1; s.slot = 3; s.location = 'dorm';   // 当天最后一段，推进一步即跨日
  s.history = [{ w: 2, d: 1, s: 'morning', category: 'class', activityId: null }];
  api.render();
  dom.findButton(ui, '推进本段').click();
  assert.strictEqual(s.day, 2, '前置：应已跨入次日');
  assert.ok(api.__test.getPhone(), '前置：睡前 recap 应已生成');
  assert.ok(dom.findNode(ui, '睡前刷手机'), '前置：recap 面在场');
  openHome(ui);                                       // recap 在场：导航让位
  assert.strictEqual(shell(ui), null, 'recap 优先，不得被宫格顶掉');
  assert.deepStrictEqual(gridOf(ui), null, '不得渲染宫格');
  assert.ok(dom.findNode(ui, '睡前刷手机'), '仍显示 recap');
  assert.ok(dom.findNode(ui, '第2周 · 周一 · 23:30'), 'recap 状态行原样（归属刚走完那天）');
  dom.findButton(ui, '睡了').click();
  assert.ok(!api.__test.getPhone(), '关闭后 recap 清空');
  assert.ok(!api.__test.isOverlayOpen(), '关闭后回关闭态');
  assert.ok(ui.descendants().some(n => n.className === 'phone off'), '整机 off');
});

// P8 闸内 tick 冻结：宫格/学业页开着的直调 tick（快进/自动）不推进游标、不跨日、零 rng。
test('W2-P8 闸内 tick 冻结：宫格与学业页直调 tick 不推进游标、不跨日、零抽样', () => {
  const { ui, api } = mountUI({ courses: [] });
  const s = api.state;
  s.week = 3; s.day = 2; s.slot = 1; s.location = 'dorm';
  api.render();
  const rc = s.rngCounter, w = s.week, d = s.day, slot = s.slot;
  openHome(ui);
  api.__test.setSkip(true);
  api.__test.tick();
  assert.strictEqual(s.slot, slot, '宫格闸内 tick 冻游标');
  assert.strictEqual(s.week, w, '宫格闸内 tick 不得跨周');
  assert.strictEqual(s.day, d, '宫格闸内 tick 不得跨日');
  tile(ui, '学业').click();
  api.__test.tick();
  assert.strictEqual(s.slot, slot, '学业页闸内 tick 仍冻游标');
  api.__test.setAuto(true);
  api.__test.tick();
  api.__test.setAuto(false);
  api.__test.setSkip(false);
  assert.strictEqual(s.slot, slot, '自动同样被闸冻结');
  assert.strictEqual(s.rngCounter, rc, '闸内走查零抽样');
  api.__test.closeAllOverlays();
  api.render();
  assert.ok(!api.__test.isOverlayOpen(), '收闸后出闸');
});

// P9 样式契约：新类俱在场；瓦片 ≥44px、四态含 focus-visible、动画降级 reduced-motion；
// W2 段不引入任何新色值（只许 var(--token)）。
test('W2-P9 样式契约：瓦片 ≥44px/focus-visible/reduced-motion，W2 段零新色值', () => {
  const css = fs.readFileSync(path.join(H.ROOT, 'styles/ui.css'), 'utf8');
  const at = css.indexOf('W2 手机壳 App 宫格');
  assert.ok(at >= 0, 'ui.css 缺 W2 手机壳段落');
  const block = css.slice(at);
  ['.phone.app', '.phone-head', '.phone-home', '.app-tile', '.phone-back', '.study-head',
   '.study-stat', '.study-row', '.study-badge-fail', '.study-empty'].forEach(sel =>
    assert.ok(block.indexOf(sel) >= 0, 'W2 段缺选择器 ' + sel));
  const rule = /button\.app-tile\s*\{([^}]*)\}/.exec(block);
  assert.ok(rule, '缺 button.app-tile 基础规则');
  const mh = /min-height:\s*(\d+)px/.exec(rule[1]);
  assert.ok(mh && Number(mh[1]) >= 44, '瓦片 min-height 须 ≥44px，实得 ' + (mh && mh[1]));
  assert.ok(/button\.app-tile:hover/.test(block) && /button\.app-tile:active/.test(block),
    '瓦片须有 hover/active 两态');
  assert.ok(/button\.app-tile:focus-visible\s*\{[^}]*outline/.test(block), '瓦片须有可见焦点描边');
  const rm = /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{([^}]*)\}/.exec(block);
  assert.ok(rm && /app-tile/.test(rm[1]) && /animation:\s*none/.test(rm[1]),
    '瓦片浮入须有 reduced-motion 降级');
  assert.ok(!/#[0-9a-fA-F]{3,6}|rgba?\(/.test(block), 'W2 段不得引入新色值（只许 var(--token)）');
});

module.exports = { cases };
