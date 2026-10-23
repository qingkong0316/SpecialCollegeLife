// tests/case-ui.test.js — W3 线索墙 / 推理板（假 DOM 走查，无真布局）
// 口径：spec §2 系统设计（线索表/指认/收束）+ §3 窗口 #1（线索墙）+ §4 动效 3/4/5/6/11。
// 铁律：呈现层零写 state、零 rng；连线几何按数据索引计算，绝不读 getBoundingClientRect。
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
// 与 phone-ui 同口径，另补 W1 案件链（index.html 同序：data/case.js 在 npcs 后、js/case.js 在 effects 后）。
const UI_FILES = ['data/config.js', 'data/courses.js', 'data/locations.js', 'data/activities.js',
  'data/events/scripted.js', 'data/npcs.js', 'data/case.js', 'data/skills.js', 'data/tutorial.js',
  'js/state.js', 'js/rng.js', 'js/clock.js', 'js/content.js',
  'js/schedule.js', 'js/map.js', 'js/economy.js', 'js/fatigue.js', 'js/activities.js',
  'js/dialogue.js', 'js/rules.js', 'js/effects.js', 'js/case.js', 'js/skills.js', 'js/events.js',
  'js/scenes.js', 'js/enrollment.js', 'js/exams.js', 'js/intel.js', 'js/save.js',
  'js/tutorial.js', 'js/main.js', 'js/ui.js'];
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
    const r = c.Game.case.add(state, id);
    assert.strictEqual(r.ok, true, '前置：线索应可加 ' + id);
  });
  c.Game.ui.mount(state);
  return { c, ui: doc.getElementById('app'), api: c.Game.ui, state: c.Game.ui.state };
}

function byClass(ui, cls) {
  const re = new RegExp('(^|\\s)' + cls + '(\\s|$)');
  return ui.descendants().filter(n => re.test(n.className));
}
function firstClass(ui, cls) { return byClass(ui, cls)[0] || null; }
function nodeOn(ui, cls) {
  return byClass(ui, cls).find(n => !/(^|\s)off(\s|$)/.test(n.className)) || null;
}
function shell(ui) { return nodeOn(ui, 'phone') && byClass(ui, 'phone').find(n => /(^|\s)app(\s|$)/.test(n.className)) || null; }
function gridOf(ui) { return firstClass(ui, 'phone-home'); }
function openHome(ui) {
  const b = dom.findButtonExact(ui, '手机');
  assert.ok(b, '设置条应有「手机」入口');
  b.click();
}
function tile(ui, name) {
  const sh = shell(ui);
  assert.ok(sh, '手机壳应为打开态（.phone.app）');
  const b = dom.findButtonExact(sh, name);
  assert.ok(b, '宫格缺入口：' + name);
  return b;
}
function openCase(ui) { openHome(ui); tile(ui, '线索').click(); }
function press(c, key) {
  (c.document.listeners.keydown || []).forEach(fn => fn({ key: key, preventDefault() {} }));
}
function cards(ui) { return byClass(ui, 'clue-card'); }
function cardById(ui, id) {
  return cards(ui).find(n => n.getAttribute('data-clue') === id) || null;
}
function isLocked(n) { return /(^|\s)locked(\s|$)/.test(n.className); }
function textOf(n) { return n.descendants().map(x => x._text).join(' '); }
function dataOf(c) { return c.Game.data.caseData; }
function allClueIds(c) { return dataOf(c).clues.map(x => x.id); }
function hypoRow(ui, text) {
  return byClass(ui, 'hypo-row').find(r => r.descendants().some(n => n._text === text)) || null;
}
function accuseBtn(row) {
  return row.descendants().find(n => n.tag === 'button' && n._text === '指认') || null;
}
function visibleToast(ui) {
  return byClass(ui, 'clue-toast').find(n => !/(^|\s)off(\s|$)/.test(n.className)) || null;
}

// 1. 宫格第五瓦片 + 案件页入单闸
test('W3-P1 宫格第五瓦片「线索」：点击进案件页（.case-board），手机仍在单闸内', () => {
  const { ui, api } = mountUI();
  openHome(ui);
  const names = gridOf(ui).children.filter(n => n.tag === 'button').map(n => n._text);
  assert.deepStrictEqual(names,
    ['学业', '线索', '课表', '笔记本', '技能', '关系', '日程', '计划', '结局', '账本', '帮助'],
    '入口集与顺序（P2 计划插在日程之后）');
  tile(ui, '线索').click();
  assert.ok(shell(ui), '线索页仍是壳内二级页（不收壳）');
  assert.ok(firstClass(ui, 'case-board'), '案件板在场');
  assert.strictEqual(firstClass(ui, 'phone-head-title')._text, '匿名帖', '标题取 caseData.title');
  assert.strictEqual(api.__test.isOverlayOpen(), true, '线索页必须入单闸');
});

// 2. 锁定卡不泄密
test('W3-P2 未获线索：全部锁定卡只露「未归档」+ 章名，标题/正文不泄露', () => {
  const { c, ui } = mountUI();
  openCase(ui);
  const cd = dataOf(c);
  const locked = cards(ui).filter(isLocked);
  assert.strictEqual(locked.length, cd.clues.length, '零线索时全部锁定');
  locked.forEach(card => {
    assert.strictEqual(card.disabled, true, '锁定卡不可点');
    const cl = cd.clues.find(x => x.id === card.getAttribute('data-clue'));
    const ch = cd.chapters.find(x => x.id === cl.chapter);
    const txt = textOf(card);
    assert.ok(txt.indexOf('未归档') >= 0, '锁定标签');
    assert.ok(txt.indexOf(ch.name) >= 0, '只露章名');
    assert.strictEqual(card.descendants().filter(n =>
      /(^|\s)(clue-title|clue-text)(\s|$)/.test(n.className)).length, 0, '无标题/正文节点');
  });
  cd.clues.forEach(cl => {
    assert.ok(!ui.descendants().some(n => n._text.indexOf(cl.text) >= 0),
      '锁定态不得泄露正文：' + cl.id);
  });
  // 数据里 cl-board/cl-call 的标题与某章章名同字，而锁定卡按 spec 必须露章名——
  // 这类字面在全局不可区分，豁免；其余标题必须全局缺席。
  const chapterNames = cd.chapters.map(x => x.name);
  cd.clues.forEach(cl => {
    if (chapterNames.indexOf(cl.title) >= 0) return;
    assert.strictEqual(dom.findNode(ui, cl.title), undefined, '锁定态不得泄露标题：' + cl.id);
  });
});

// 3. 已获卡与进度
test('W3-P3 已获线索：标题/来源/正文/获得时间齐全，已归档 N / M 与 state 1:1', () => {
  const clues = ['cl-post', 'cl-board', 'cl-gate'];
  const { c, ui } = mountUI({ clues: clues });
  openCase(ui);
  const got = cards(ui).filter(n => !isLocked(n));
  assert.strictEqual(got.length, 3, '三条已获卡');
  const expect = {
    'cl-post': ['被删的帖子', '手机', '第1周·周一'],
    'cl-board': ['出勤表上的空格', '教务记录', '第1周·周一'],
    'cl-gate': ['实验楼门禁记录', '现场记录', '第1周·周一']
  };
  clues.forEach(id => {
    const cl = dataOf(c).clues.find(x => x.id === id);
    const txt = textOf(cardById(ui, id));
    expect[id].forEach(t => assert.ok(txt.indexOf(t) >= 0, id + ' 缺 ' + t));
    assert.ok(txt.indexOf(cl.text) >= 0, id + ' 全文短文本在场');
  });
  assert.strictEqual(firstClass(ui, 'case-progress')._text,
    '已归档 3 / ' + dataOf(c).clues.length, '进度数字');
  assert.strictEqual(cards(ui).length, dataOf(c).clues.length, '锁定卡也在板（网格几何固定）');
});

// 4. 章节刻度（W4：unlockAt 0/4/8）
test('W3-P4 章节 stepper：按 chapterOf 点亮，获 4 条后 .on 数 +1、.cur 跟章', () => {
  const { c, ui, api } = mountUI();
  openCase(ui);
  const stepsOf = () => byClass(ui, 'chapter-step');
  const onOf = () => stepsOf().filter(n => /(^|\s)on(\s|$)/.test(n.className)).length;
  assert.strictEqual(stepsOf().length, dataOf(c).chapters.length, '一段一章');
  assert.strictEqual(onOf(), 1, '零线索只点亮首章');
  assert.strictEqual(stepsOf().filter(n => /(^|\s)cur(\s|$)/.test(n.className)).length, 1, '当前章唯一');
  assert.strictEqual(firstClass(ui, 'case-chapter')._text, '一条没有署名的帖子');
  press(c, 'Escape');
  assert.ok(gridOf(ui), 'Esc 回宫格');
  ['cl-post', 'cl-board', 'cl-rumor', 'cl-key'].forEach(id =>
    assert.strictEqual(c.Game.case.add(api.state, id).ok, true));
  api.render();
  tile(ui, '线索').click();
  assert.strictEqual(onOf(), 2, '4 条抵达第二章 ⇒ 点亮段 +1');
  assert.strictEqual(firstClass(ui, 'case-chapter')._text, '出勤表上的空格');
  assert.strictEqual(stepsOf().filter(n => /(^|\s)cur(\s|$)/.test(n.className)).length, 1);
});

// 5. 连线层与选中高亮
test('W3-P5 连线：line 数=关联线索对数，索引坐标；选中卡 active、直连卡 linked', () => {
  const { c, ui } = mountUI({ clues: ['cl-post', 'cl-board', 'cl-gate'] });
  openCase(ui);
  const lines = ui.descendants().filter(n => n.tag === 'line');
  assert.strictEqual(lines.length, 2, 'cl-board↔cl-post、cl-gate↔cl-board 两对');
  const cd = dataOf(c), total = cd.clues.length, rows = Math.ceil(total / 2);
  const idx = id => cd.clues.findIndex(x => x.id === id);
  const pos = i => ({ x: (i % 2) * 50 + 25, y: (Math.floor(i / 2) + 0.5) / rows * 100 });
  const p0 = pos(idx('cl-post')), p1 = pos(idx('cl-board'));
  const line = lines.find(n => Number(n.getAttribute('x1')) === p0.x &&
    Number(n.getAttribute('y1')) === p0.y);
  assert.ok(line, '应有 cl-post → cl-board 的连线');
  assert.strictEqual(Number(line.getAttribute('x2')), p1.x, '终点 x 按索引公式');
  assert.strictEqual(Number(line.getAttribute('y2')), p1.y, '终点 y 按索引公式');
  assert.strictEqual(line.getAttribute('class'), 'clue-thread', '连线类名契约');
  assert.strictEqual(line.getAttribute('stroke-dasharray'), '4 3', '虚线底');
  cardById(ui, 'cl-board').click();
  assert.ok(/(^|\s)active(\s|$)/.test(cardById(ui, 'cl-board').className), '选中卡 .active');
  assert.ok(/(^|\s)linked(\s|$)/.test(cardById(ui, 'cl-post').className), '出向关联卡 .linked');
  assert.ok(!/(^|\s)linked(\s|$)/.test(cardById(ui, 'cl-gate').className), '入向关联不算直接 linked');
  assert.ok(firstClass(ui, 'clue-detail'), '详情面板在场');
});

// 6. 关联 chips
test('W3-P6 关联 chip：NPC/地点名正确，未获线索 chip 显示「未归档线索」且不泄正文', () => {
  const { c, ui } = mountUI({ clues: ['cl-gate'] });
  openCase(ui);
  cardById(ui, 'cl-gate').click();
  const chips = byClass(ui, 'link-chip').map(n => n._text);
  assert.deepStrictEqual(chips, ['实验楼', '赵一鸣', '未归档线索'], '地点/NPC/未获线索三态');
  const det = firstClass(ui, 'clue-detail');
  const detText = textOf(det);
  assert.ok(detText.indexOf('第1周·周一') >= 0, '获得时间');
  assert.ok(detText.indexOf('现场记录') >= 0, '来源标签');
  assert.ok(detText.indexOf(dataOf(c).clues.find(x => x.id === 'cl-board').text) < 0,
    '未获线索 chip 不泄露其正文');
});

// 7. 指认门槛与错指认代价
test('W3-P7 指认：不足则 disabled+首条原因；塞满可点，错指认只扣一次好感', () => {
  const a = mountUI();
  openCase(a.ui);
  const row = hypoRow(a.ui, '赵一鸣替人答到，也替人背锅');
  assert.ok(row, '三条假设都上板');
  assert.strictEqual(byClass(a.ui, 'hypo-row').length, 3);
  assert.strictEqual(accuseBtn(row).disabled, true, '线索不足禁指认');
  assert.ok(row.descendants().some(n => n._text === '线索不足：还差 3 条'), '露引擎首条原因');
  byClass(a.ui, 'hypo-row').forEach(r => assert.strictEqual(accuseBtn(r).disabled, true));

  const b = mountUI({ clues: allClueIds(a.c) });
  // wrongCost.aff=-6 在 [0,100] 钳位：先垫 30 才能观察到「扣一次」（同 case.test 的既有口径）。
  b.api.state.npcRelations.npc_chen = { affection: 30, stage: 1 };
  b.api.render();
  openCase(b.ui);
  const rowB = hypoRow(b.ui, '陈屿用竞赛换出勤，帖子是他自己发的');
  const btn = accuseBtn(rowB);
  assert.strictEqual(btn.disabled, false, '线索集齐可指认');
  btn.click();
  const s = b.api.state;
  assert.strictEqual(s.case.asked['h-chen'], true, 'asked 记账');
  assert.strictEqual((s.npcRelations.npc_chen || {}).affection, 24,
    '好感扣减一次：' + JSON.stringify(s.npcRelations));
  assert.ok(dom.findNode(b.ui, '指认不成立 · 陈屿 好感 −6'), '内联不成立文案');
  const snap = JSON.stringify(s);
  accuseBtn(hypoRow(b.ui, '陈屿用竞赛换出勤，帖子是他自己发的')).click();
  assert.strictEqual(JSON.stringify(s), snap, '同一错误假设再点不再扣（state 快照不变）');
});

// 8. 指认成立 → 收束 → 复盘
test('W3-P8 指认成立：.case-hit + 三收束钮；收束落 state/flag 并转只读复盘', () => {
  const seed = mountUI();
  const { c, ui, api, state } = mountUI({ clues: allClueIds(seed.c) });
  openCase(ui);
  accuseBtn(hypoRow(ui, '赵一鸣替人答到，也替人背锅')).click();
  assert.strictEqual(state.case.hit, 'h-zhao');
  assert.strictEqual(state.flags.case_hit_zhao, true);
  const hit = firstClass(ui, 'case-hit');
  assert.ok(hit && textOf(hit).indexOf('指认成立') >= 0, '指认成立横幅');
  assert.ok(textOf(hit).indexOf('赵一鸣替人答到，也替人背锅') >= 0, '揭晓真相行');
  let vbtns = byClass(ui, 'verdict-row');
  assert.strictEqual(vbtns.length, 3, '三种收束');
  assert.ok(vbtns.every(b => !b.disabled), '未收束前可选');
  vbtns.find(b => b._text === '私下让他自己停').click();
  assert.strictEqual(state.case.verdict, 'v-quiet');
  assert.strictEqual(state.flags.case_quiet, true);
  const recap = firstClass(ui, 'case-recap');
  assert.ok(recap, '复盘出现');
  const rt = textOf(recap);
  ['一条没有署名的帖子', '出勤表上的空格', '走廊里的半句话',
    '已归档 ' + dataOf(c).clues.length + ' / ' + dataOf(c).clues.length,
    '私下让他自己停', '证据链闭合'].forEach(t =>
    assert.ok(rt.indexOf(t) >= 0, '复盘缺 ' + t));
  assert.strictEqual(byClass(ui, 'recap-chapter').filter(n =>
    /(^|\s)final(\s|$)/.test(n.className)).length, 1, '终章标记唯一');
  vbtns = byClass(ui, 'verdict-row');
  assert.ok(vbtns.every(b => b.disabled), '收束后按钮只读');
});

// 9. toast + 角标
test('W3-P9 新线索 toast/角标：render 零写 state 零抽样；开线索页角标清零', () => {
  const { c, ui, api, state } = mountUI();
  assert.strictEqual(c.Game.case.add(state, 'cl-post').ok, true);
  const snap = JSON.stringify(state), rc = state.rngCounter;
  api.render();
  assert.ok(visibleToast(ui), '线索 toast 出现');
  assert.ok(dom.findNode(visibleToast(ui), '线索归档 · 《被删的帖子》'), 'toast 文案');
  assert.strictEqual(JSON.stringify(state), snap, 'toast 渲染零写 state');
  assert.strictEqual(state.rngCounter, rc, 'toast 渲染零抽样');
  openHome(ui);
  assert.strictEqual(firstClass(ui, 'app-badge')._text, '1', '未读角标 = 1');
  assert.strictEqual(visibleToast(ui), null, '无 setTimeout 面下一轮 render 清 toast');
  assert.strictEqual(dom.findNode(ui, '线索归档'), undefined, '收起后不残旧标题文本');
  assert.strictEqual(c.Game.case.add(state, 'cl-board').ok, true);
  api.render();
  assert.strictEqual(firstClass(ui, 'app-badge')._text, '2', '壳开时新线索仍累计角标');
  tile(ui, '线索').click();
  press(c, 'Escape');
  assert.strictEqual(byClass(ui, 'app-badge').length, 0, '打开线索页后角标清零');
});

// 10. 与学业页/单闸互斥
test('W3-P10 学业页/单闸既有口径：线索与学业同一路由互斥，课表瓦片仍收壳', () => {
  const { c, ui, api } = mountUI();
  openHome(ui);
  tile(ui, '学业').click();
  assert.ok(firstClass(ui, 'study-page'));
  assert.strictEqual(firstClass(ui, 'case-board'), null, '学业页不残留案件板');
  assert.strictEqual(api.__test.isOverlayOpen(), true);
  press(c, 'Escape');
  tile(ui, '线索').click();
  assert.ok(firstClass(ui, 'case-board'));
  assert.strictEqual(firstClass(ui, 'study-page'), null, '案件页不残留学业页');
  assert.strictEqual(api.__test.isOverlayOpen(), true);
  press(c, 'Escape');
  tile(ui, '学业').click();
  assert.ok(firstClass(ui, 'study-page'));
  assert.strictEqual(firstClass(ui, 'case-board'), null);
  press(c, 'Escape');
  tile(ui, '课表').click();
  assert.strictEqual(shell(ui), null, '课表瓦片仍开即收壳（单闸既有口径）');
  assert.ok(nodeOn(ui, 'timetable'), '课表浮层打开');
});

// 11. 全程零写 state
test('W3-P11 呈现层零写：进出案件页/选卡/返回前后 JSON.stringify(state) 逐字节相等', () => {
  const seed = mountUI();
  const { c, ui, state } = mountUI({ clues: allClueIds(seed.c) });
  const before = JSON.stringify(state), rc = state.rngCounter;
  openCase(ui);
  cardById(ui, 'cl-board').click();
  press(c, 'Escape');
  press(c, 'Escape');
  assert.strictEqual(shell(ui), null, '逐级返回到收壳');
  openHome(ui);
  tile(ui, '学业').click();
  dom.findButtonExact(ui, '返回').click();
  tile(ui, '线索').click();
  press(c, 'Escape');
  press(c, 'Escape');
  assert.strictEqual(JSON.stringify(state), before, '进出线索墙零写 state');
  assert.strictEqual(state.rngCounter, rc, '全程零抽样');
});

// 12. 样式契约
test('W3-P12 样式契约：选择器齐全、零新色值、翻面/角标关键帧、连线 reduced-motion', () => {
  const css = fs.readFileSync(path.join(H.ROOT, 'styles/ui.css'), 'utf8');
  const at = css.indexOf('W3 线索墙');
  assert.ok(at >= 0, 'ui.css 缺 W3 线索墙段落');
  const block = css.slice(at);
  ['.case-head', '.case-progress', '.chapter-steps', '.case-board', '.clue-card',
    '.clue-card.locked', '.clue-card.active', '.clue-card.linked', '.clue-thread',
    '.clue-detail', '.link-chip', '.deduction', '.hypo-row', '.case-hit', '.verdict-row',
    '.case-recap', '.clue-toast', '.app-badge'].forEach(sel =>
    assert.ok(block.indexOf(sel) >= 0, 'W3 段缺选择器 ' + sel));
  assert.ok(!/#[0-9a-fA-F]{3,6}|rgba?\(/.test(block), 'W3 段不得引入新色值（只许 token）');
  assert.ok(/@keyframes clue-flip-in\s*\{[^}]*rotateY/.test(block), '翻面关键帧用 rotateY');
  assert.ok(/@keyframes badge-pop\s*\{[^}]*transform/.test(block), '角标关键帧动 transform');
  assert.ok(/\.clue-thread[^{]*\{[^}]*stroke-dasharray[^}]*transition:\s*stroke-dashoffset/.test(block),
    '连线须有 dashoffset 过渡');
  const flat = block.replace(/\s+/g, ' ');
  assert.ok(flat.indexOf('@media (prefers-reduced-motion: reduce)') >= 0, '缺 reduced-motion 媒体查询');
  assert.ok(flat.indexOf('.clue-thread, .chapter-step { transition: none; }') >= 0,
    'reduced-motion 下连线/刻度直接显示');
  assert.ok(!/backdrop-filter\s*:/.test(block), 'W3 不用 backdrop-filter');
});

module.exports = { cases };
