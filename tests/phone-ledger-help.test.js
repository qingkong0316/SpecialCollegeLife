// tests/phone-ledger-help.test.js — W6 账本 / 帮助两页 + 剩余动效（假 DOM 走查，无真布局）
// 口径：spec §3 窗口 #5/#7 + §4 动效 9；DEEP_RESEARCH §3.3/§3.4 与 W3/W4 验收钉。
// 铁律：账本/帮助纯只读（零写 state、零 rng）；账本金额只从 history + activities 现值推导，
// 事件进出账明确不入账；动效全部有 reduced-motion 降级，关键帧只动 transform/opacity。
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
// 与 phone-windows 同口径（含 case/skills/social/intel/appointments/endings；index 同序）。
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
  (opts.clues || []).forEach(id => {
    assert.strictEqual(c.Game.case.add(state, id).ok, true, '前置：线索应可加 ' + id);
  });
  c.Game.ui.mount(state);
  return { c, ui: doc.getElementById('app'), api: c.Game.ui, state: c.Game.ui.state };
}

function byClass(root, cls) {
  const re = new RegExp('(^|\\s)' + cls + '(\\s|$)');
  return root.descendants().filter(n => re.test(n.className));
}
function nodeWith(root, re) {
  return root.descendants().find(n => re.test(n.className)) || null;
}
function textOf(n) { return n.descendants().map(x => x._text).join(' '); }
function shell(ui) {
  return ui.descendants().find(n => /(^|\s)phone app(\s|$)/.test(n.className)) || null;
}
function gridOf(ui) {
  return ui.descendants().find(n => /(^|\s)phone-home(\s|$)/.test(n.className)) || null;
}
function titleOf(ui) {
  const n = nodeWith(ui, /(^|\s)phone-head-title(\s|$)/);
  return n ? n._text : null;
}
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
function openPage(ui, name) {
  if (!shell(ui)) openHome(ui);
  tile(ui, name).click();
}
function cardById(ui, id) {
  return byClass(ui, 'clue-card').find(n => n.getAttribute('data-clue') === id) || null;
}
function statVal(ui, label) {
  const box = byClass(ui, 'ledger-stat')
    .find(n => n.children.some(ch => ch._text === label));
  assert.ok(box, '账本缺概览格 ' + label);
  return byClass(box, 'ledger-stat-num')[0]._text;
}
function flowVal(ui, label) {
  const row = byClass(ui, 'ledger-flow')
    .find(n => n.children.some(ch => ch._text === label));
  assert.ok(row, '账本缺收支行 ' + label);
  return byClass(row, 'ledger-flow-num')[0]._text;
}
function keyframeBlock(css, name) {
  const at = css.indexOf('@keyframes ' + name);
  assert.ok(at >= 0, '缺 @keyframes ' + name);
  const b = css.indexOf('{', at);
  let depth = 0, end = b;
  for (; end < css.length; end++) {
    if (css[end] === '{') depth++;
    else if (css[end] === '}') { depth--; if (!depth) break; }
  }
  const block = css.slice(b, end);
  const props = (block.match(/([a-z-]+)\s*:/g) || []).map(p => p.replace(/\s*:/, ''));
  props.forEach(p => assert.ok(['opacity', 'transform'].indexOf(p) >= 0,
    '@keyframes ' + name + ' 只许动 opacity/transform，实得 ' + p));
  assert.ok(props.indexOf('opacity') >= 0 && props.indexOf('transform') >= 0,
    '@keyframes ' + name + ' 须同时动 opacity/transform');
}

// 1. 十一宫格 + 两页入闸 + Esc 逐级返回
test('W6-L1 十一宫格：账本/帮助各开二级页并入单闸；Esc 二级页→宫格→收壳', () => {
  const { c, ui, api } = mountUI({ courses: ['math'] });
  openHome(ui);
  const names = gridOf(ui).children.filter(n => n.tag === 'button').map(n => n._text);
  assert.deepStrictEqual(names,
    ['学业', '线索', '课表', '笔记本', '技能', '关系', '日程', '计划', '结局', '账本', '帮助'],
    '十一宫格入口集与顺序（P2 计划插在日程之后）');
  [['账本', 'ledger-page'], ['帮助', 'help-page']].forEach(([name, cls]) => {
    if (!shell(ui)) openHome(ui);
    tile(ui, name).click();
    assert.ok(shell(ui), name + '应为壳内二级页（不收壳）');
    assert.strictEqual(titleOf(ui), name, name + '页标题');
    assert.strictEqual(byClass(ui, cls).length, 1, name + '页容器应在场：.' + cls);
    assert.strictEqual(api.__test.isOverlayOpen(), true, name + '页必须入单闸');
    press(c, 'Escape');
    assert.strictEqual(titleOf(ui), '手机', name + '页 Esc 先回宫格');
    assert.ok(api.__test.isOverlayOpen(), '回宫格仍在闸内');
    press(c, 'Escape');
    assert.strictEqual(shell(ui), null, name + '宫格 Esc 收壳');
    assert.ok(!api.__test.isOverlayOpen(), name + '收壳后出闸');
  });
});

// 2. 账本概览与行动收支 1:1
test('W6-L2 账本概览：余额/周固定支出/下次发放/乘子与收入·支出·净额 1:1（class 不上账）', () => {
  const { c, ui, api } = mountUI();
  const s = api.state, cfg = c.Game.data.config;
  s.week = 6;
  s.resources.money = 1234;
  s.expectation = cfg.EXPECT_BASELINE;
  s.history = [
    { w: 1, d: 1, s: 'midday', category: 'errand', activityId: 'meal' },       // 支出 12
    { w: 1, d: 1, s: 'evening_class', category: 'work', activityId: 'tutor' }, // 收入 200
    { w: 1, d: 2, s: 'morning', category: 'class', activityId: null }          // 只计数
  ];
  api.render();
  openPage(ui, '账本');
  assert.strictEqual(statVal(ui, '当前余额'), '¥1234', '当前余额 = state.resources.money');
  assert.strictEqual(statVal(ui, '每周固定支出'), '¥462',
    '每周固定支出 = economy.WEEKLY_FIXED(' + c.Game.economy.WEEKLY_FIXED(s) + ')');
  assert.strictEqual(statVal(ui, '下次生活费发放周'), '第9周', '第 6 周后首个发放周 = 9');
  assert.strictEqual(statVal(ui, '发放乘子'), '全额', '基线期望 ⇒ 1.0 显示全额');
  assert.strictEqual(flowVal(ui, '行动收入'), '+¥200', '行动收入 1:1');
  assert.strictEqual(flowVal(ui, '行动支出'), '−¥12', '行动支出 1:1');
  assert.strictEqual(flowVal(ui, '行动净额'), '+¥188', '行动净额 = 200 − 12');
  assert.ok(dom.findNode(ui, '上课 1 段 · 只计次数，不入账'), 'class 条目只计数不上账');
  // 期望削减带：乘子显示 ×0.6 并附「家里期望偏低」。
  s.expectation = 20;
  api.render();
  assert.strictEqual(statVal(ui, '发放乘子'), '×0.6', '低期望 ⇒ ×0.6');
  assert.ok(dom.findNode(ui, '家里期望偏低'), '低期望须附「家里期望偏低」');
  assert.ok(dom.findNode(ui, '×0.6'), '折减文案带乘子');
});

// 3. 事件账不入账 + 最近 12 条上限 + 时间序
test('W6-L3 账本边界：明示事件进出账未入账；最近记录最多 12 条且保持时间序', () => {
  const { c, ui, api } = mountUI();
  const s = api.state;
  s.history = [];
  for (let i = 1; i <= 14; i++) {
    s.history.push({ w: i, d: 1, s: 'morning', category: 'errand', activityId: 'meal' });
  }
  api.render();
  openPage(ui, '账本');
  assert.ok(dom.findNode(ui, '事件里的进出账暂未入账'), '须明示事件账不入账');
  const rows = byClass(ui, 'ledger-row');
  assert.strictEqual(rows.length, 12, '最近记录最多 12 条');
  const whens = rows.map(r => byClass(r, 'ledger-when')[0]._text);
  assert.strictEqual(whens[0], '第3周 周一 上午', '14 条取后 12 条：首条=第3周');
  assert.strictEqual(whens[whens.length - 1], '第14周 周一 上午', '末条=第14周');
  for (let i = 1; i < whens.length; i++) {
    assert.ok(whens[i - 1] !== whens[i], '时间序不应倒置：' + whens.join(' | '));
  }
  rows.forEach(r => assert.strictEqual(byClass(r, 'ledger-delta')[0]._text, '−12',
    '每条食堂吃饭 = −12'));
  assert.strictEqual(byClass(ui, 'ledger-empty').length, 0, '有账目时不显示空态');
});

// 4. 账本空态 + 零写 state / 零 rng
test('W6-L4 账本空态与只读：空 history 显示「还没有可追溯的账目」，进出前后 state 逐字节相等', () => {
  const { c, ui, api } = mountUI();
  const s = api.state;
  s.history = [];
  s.resources.money = 777;
  api.render();
  const before = JSON.stringify(s), rc = s.rngCounter;
  openPage(ui, '账本');
  assert.ok(dom.findNode(ui, '还没有可追溯的账目'), '空态文案');
  assert.strictEqual(statVal(ui, '当前余额'), '¥777', '空账仍显示真实余额');
  press(c, 'Escape');
  press(c, 'Escape');
  assert.strictEqual(JSON.stringify(s), before, '账本进出零写 state');
  assert.strictEqual(s.rngCounter, rc, '账本零抽样');
});

// 5. 下次发放周边界
test('W6-L5 账本发放周：ALLOWANCE_WEEKS 取首个 ≥ 当前周，发完显示「本学期已发完」', () => {
  const { ui, api } = mountUI();
  const s = api.state;
  s.week = 5; api.render();
  openPage(ui, '账本');
  assert.strictEqual(statVal(ui, '下次生活费发放周'), '第5周', '发放周当天仍显示本周');
  s.week = 17; api.render();
  assert.strictEqual(statVal(ui, '下次生活费发放周'), '第17周', '最后一档发放周');
  s.week = 18; api.render();
  assert.strictEqual(statVal(ui, '下次生活费发放周'), '本学期已发完', '超出末档');
});

// 6. 帮助页：状态全表 + mods 译名 + 键位（不含 Tab）+ 零写
test('W6-H1 帮助页：STATUSES 全表与三键译名、键位不含 Tab；进出前后 state 逐字节相等', () => {
  const { c, ui, api } = mountUI();
  const s = api.state, cfg = c.Game.data.config;
  api.render();
  const before = JSON.stringify(s), rc = s.rngCounter;
  openPage(ui, '帮助');
  const page = byClass(ui, 'help-page')[0];
  assert.ok(page, '帮助页容器在场');
  const pageText = textOf(page);
  Object.keys(cfg.STATUSES).forEach(id => {
    const d = cfg.STATUSES[id];
    assert.ok(pageText.indexOf(d.name) >= 0, '状态名缺：' + d.name);
  });
  const rows = byClass(ui, 'help-status-row');
  assert.strictEqual(rows.length, Object.keys(cfg.STATUSES).length, '状态表逐行全覆盖');
  rows.forEach(r => {
    const name = byClass(r, 'help-status-name')[0]._text;
    const kind = byClass(r, 'help-status-kind')[0]._text;
    const d = Object.keys(cfg.STATUSES).map(k => cfg.STATUSES[k]).find(x => x.name === name);
    assert.ok(d, '状态行名不在配置表：' + name);
    assert.strictEqual(kind, d.kind === 'buff' ? '正面' : '负面', name + ' 正负面标签');
    assert.ok(byClass(r, 'help-status-dur')[0]._text.indexOf(String(d.dur)) >= 0,
      name + ' 日界数');
  });
  ['精力上限', '过夜恢复', '卷面加成'].forEach(t =>
    assert.ok(pageText.indexOf(t) >= 0, 'mods 译名缺：' + t));
  ['Space/Enter', 'Ctrl', 'H', 'Esc'].forEach(k =>
    assert.ok(pageText.indexOf(k) >= 0, '键位缺：' + k));
  assert.ok(pageText.indexOf('Tab') < 0, 'Tab 未绑定，帮助页不得写 Tab');
  assert.ok(pageText.indexOf('0–5 点技能点') >= 0, '技能点公式 0–5');
  assert.ok(pageText.indexOf('手机 → 技能') >= 0, '技能入口（手机 → 技能）');
  const nodes = c.Game.data.skills.nodes.length;
  assert.ok(pageText.indexOf('共 ' + nodes + ' 个节点') >= 0, '节点数 1:1');
  press(c, 'Escape');
  press(c, 'Escape');
  assert.strictEqual(JSON.stringify(s), before, '帮助页进出零写 state');
  assert.strictEqual(s.rngCounter, rc, '帮助页零抽样');
});

// 7. 立绘 ghost 交叉淡入
test('W6-M1 立绘 ghost：表情变化时旧 src 进 ghost，新 paint 清 on；.scene-portrait 契约不变', () => {
  const { c, ui, api } = mountUI();
  const s = api.state;
  const rc = s.rngCounter;
  const port = () => byClass(ui, 'scene-portrait')[0];
  const ghost = () => byClass(ui, 'scene-portrait-ghost')[0];
  assert.ok(ghost(), '舞台装配须常驻 .scene-portrait-ghost');
  assert.ok(!/(^|\s)on(\s|$)/.test(ghost().className), '初始 ghost 不得带 on');
  api.__test.renderSceneFor({ id: 'zz-w6-a',
    scene: { lines: ['甲。'], npc: 'npc_lin', portrait: 'neutral' }, choices: [] });
  assert.strictEqual(port().src, 'assets/img/portrait/p-senior-neutral.png', '首帧立绘');
  assert.strictEqual(port().className, 'scene-portrait', '首帧立绘类契约');
  assert.ok(!/(^|\s)on(\s|$)/.test(ghost().className), '首帧无旧图 ⇒ ghost 不登场');
  api.__test.renderSceneFor({ id: 'zz-w6-b',
    scene: { lines: ['乙。'], npc: 'npc_lin', portrait: 'happy' }, choices: [] });
  assert.strictEqual(port().src, 'assets/img/portrait/p-senior-happy.png', '换表情后新 src');
  assert.strictEqual(port().className, 'scene-portrait', '换表情不得改 class/src 契约');
  assert.ok(/(^|\s)on(\s|$)/.test(ghost().className), '表情变化 ⇒ ghost 登场');
  assert.strictEqual(ghost().src, 'assets/img/portrait/p-senior-neutral.png', 'ghost 承载旧帧');
  api.__test.renderSceneFor({ id: 'zz-w6-c',
    scene: { lines: ['丙。'], npc: 'npc_lin', portrait: 'happy' }, choices: [] });
  assert.ok(!/(^|\s)on(\s|$)/.test(ghost().className),
    '假 DOM 无计时器：下一次 paint 须清 on');
  assert.strictEqual(port().src, 'assets/img/portrait/p-senior-happy.png', '同表情重绘不换图');
  assert.strictEqual(s.rngCounter, rc, '立绘淡入零抽样');
  const css = fs.readFileSync(path.join(H.ROOT, 'styles/ui.css'), 'utf8');
  const rule = /\.scene-portrait-ghost\s*\{([^}]*)\}/.exec(css);
  assert.ok(rule, 'CSS 缺 .scene-portrait-ghost 基础规则');
  assert.ok(/position:\s*absolute/.test(rule[1]), 'ghost 须绝对定位覆盖立绘');
  assert.ok(/pointer-events:\s*none/.test(rule[1]), 'ghost 不吃点击');
  assert.ok(/transition:\s*opacity\s*220ms/.test(rule[1]), 'ghost 220ms opacity 过渡');
  assert.ok(/\.scene-portrait-ghost[^{]*\{[^}]*transition:\s*none/.test(
    css.slice(css.lastIndexOf('@media (prefers-reduced-motion'))), 'ghost reduced-motion 关闭过渡');
});

// 8. 结局逐行入场
test('W6-M2 结局逐行：ending-line + 60ms 阶梯（cap 8 档），关键帧只动 opacity/transform', () => {
  const { c, ui, api } = mountUI();
  const lines = [];
  for (let i = 1; i <= 10; i++) lines.push('结局第 ' + i + ' 行');
  c.Game.data.endings.push({ id: 'ed-w6-test', title: '测试结局', lines: lines });
  const s = api.state;
  s.ended = true; s.endingId = 'ed-w6-test'; s.settledCount = 1;
  api.render();
  const els = byClass(ui, 'ending-line');
  assert.strictEqual(els.length, 10, '结局每行都挂 ending-line');
  const delays = els.map(n => n.style.animationDelay);
  assert.deepStrictEqual(delays.slice(0, 9),
    ['0ms', '60ms', '120ms', '180ms', '240ms', '300ms', '360ms', '420ms', '480ms'],
    '前九行 60ms 阶梯');
  assert.strictEqual(delays[9], '480ms', '第 10 行起 cap 8 档（同拍）');
  els.forEach((n, i) => assert.strictEqual(n._text, '结局第 ' + (i + 1) + ' 行', '行序 1:1'));
  const css = fs.readFileSync(path.join(H.ROOT, 'styles/ui.css'), 'utf8');
  keyframeBlock(css, 'ending-line-in');
  assert.ok(/\.ending-line[^{]*\{[^}]*animation:\s*ending-line-in/.test(css),
    '.ending-line 须挂 ending-line-in');
  assert.ok(css.indexOf('.ending-line, .clue-detail.enter { animation: none; }') >= 0,
    '结局逐行须有 reduced-motion 降级');
});

// 9. 线索详情滑入
test('W6-M3 线索详情：选中变化挂 .clue-detail.enter，重渲不重播；reduced-motion 关闭', () => {
  const { c, ui, api } = mountUI({ clues: ['cl-post', 'cl-board'] });
  openPage(ui, '线索');
  assert.strictEqual(byClass(ui, 'clue-detail').length, 0, '未选线索无详情');
  cardById(ui, 'cl-board').click();
  let det = byClass(ui, 'clue-detail')[0];
  assert.ok(det, '选中后详情在场');
  assert.ok(/(^|\s)enter(\s|$)/.test(det.className), '选中变化 ⇒ .enter 滑入');
  api.render();
  det = byClass(ui, 'clue-detail')[0];
  assert.ok(!/(^|\s)enter(\s|$)/.test(det.className), '同一选择重渲不重播');
  cardById(ui, 'cl-post').click();
  det = byClass(ui, 'clue-detail')[0];
  assert.ok(/(^|\s)enter(\s|$)/.test(det.className), '切换线索 ⇒ 再挂 .enter');
  const css = fs.readFileSync(path.join(H.ROOT, 'styles/ui.css'), 'utf8');
  assert.ok(/\.clue-detail\.enter\s*\{[^}]*animation:\s*clue-detail-in/.test(css),
    '.clue-detail.enter 须挂滑入动画');
  keyframeBlock(css, 'clue-detail-in');
  assert.ok(css.indexOf('.ending-line, .clue-detail.enter { animation: none; }') >= 0,
    '线索详情须有 reduced-motion 降级');
});

// 10. 列表 stagger：关系卡/图鉴卡与宫格同形制
test('W6-M4 列表 stagger：关系卡/图鉴卡逐张 30ms inline delay（cap 8 档），宫格 stagger 保留', () => {
  const { c, ui, api } = mountUI();
  openPage(ui, '关系');
  const rel = byClass(ui, 'rel-card');
  assert.ok(rel.length >= 2, '人物志应有多张卡');
  rel.slice(0, 2).forEach((n, i) => assert.strictEqual(n.style.animationDelay, (i * 30) + 'ms',
    '关系卡第 ' + i + ' 张 30ms 阶梯'));
  rel.forEach((n, i) => assert.strictEqual(n.style.animationDelay,
    (Math.min(i, 8) * 30) + 'ms', '关系卡 cap 8 档'));
  press(c, 'Escape');
  openPage(ui, '结局');
  const ends = byClass(ui, 'ending-card');
  assert.ok(ends.length >= 2, '图鉴应有多张卡');
  ends.forEach((n, i) => assert.strictEqual(n.style.animationDelay,
    (Math.min(i, 8) * 30) + 'ms', '图鉴卡 cap 8 档'));
  press(c, 'Escape');
  openHome(ui);
  const tiles = gridOf(ui).children.filter(n => n.tag === 'button');
  tiles.forEach((n, i) => assert.strictEqual(n.style.animationDelay, (i * 30) + 'ms',
    '宫格瓦片 stagger 保留'));
});

module.exports = { cases };
