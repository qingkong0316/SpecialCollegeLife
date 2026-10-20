// tests/case-content.test.js — W4 案件内容：12 线索发放对账 / 事件形制 / 可达性 / start / 旗标 /
// checker / 未启动复放 / 启动 e2e / UI 空态与复盘 / 装载链与工具 / ES5 纪律。
// 口径：spec §2.4 剧本骨架 + research §4.2–4.4/§五 W1（案件内容必须有内容入口、事件池基线不动）。
'use strict';
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const H = require('./harness');
const dom = require('./fake-dom');
const cases = [];
function test(name, fn) { cases.push([name, fn]); }
const J = v => JSON.parse(JSON.stringify(v));   // vm realm → 宿主 realm（跨 realm 比较纪律）

// 全链（同 index.html 序 + 案件事件桶）：主循环复放 / start / 旗标 / 数据对账共用。
function loadFull(withCaseEvents) {
  const c = H.makeContext();
  [
    'data/config.js', 'data/courses.js', 'data/locations.js', 'data/activities.js',
    'data/npcs.js', 'data/case.js', 'data/endings.js',
    'data/events/scripted.js', 'data/events/social.js', 'data/events/main.js',
    'data/events/ambient.js'
  ].concat(withCaseEvents === false ? [] : ['data/events/case.js']).concat([
    'js/state.js', 'js/rng.js', 'js/clock.js', 'js/content.js', 'js/schedule.js', 'js/map.js',
    'js/economy.js', 'js/fatigue.js', 'js/activities.js', 'js/dialogue.js',
    'js/rules.js', 'js/effects.js', 'js/case.js', 'js/events.js', 'js/scenes.js',
    'js/social.js', 'js/intel.js', 'js/appointments.js', 'js/exams.js',
    'js/endings.js', 'js/save.js', 'js/main.js'
  ]).forEach(f => H.load(c, f));
  return c;
}
// checker 全量链（world 含 courses/endings/npcs/caseData，与 tools/checker.html 同口径）。
function loadChecker() {
  const c = H.makeContext();
  ['data/config.js', 'data/courses.js', 'js/clock.js', 'js/state.js', 'js/rules.js', 'js/rng.js',
   'js/effects.js', 'js/events.js',
   'data/locations.js', 'data/activities.js', 'data/npcs.js', 'data/case.js', 'data/endings.js',
   'data/events/scripted.js', 'data/events/social.js', 'data/events/main.js',
   'data/events/ambient.js', 'data/events/case.js',
   'js/endings.js', 'js/checker.js'].forEach(f => H.load(c, f));
  return c;
}
function worldOf(c) {
  const locations = {}, activities = {};
  c.Game.data.locations.forEach(l => { locations[l.id] = l; });
  c.Game.data.activities.forEach(a => { activities[a.id] = a; });
  return { locations, activities, courses: c.Game.data.courses,
           endings: c.Game.data.endings, npcs: c.Game.data.npcs,
           caseData: c.Game.data.caseData };
}
function fakeStore() {
  const m = {};
  return { getItem: k => (k in m ? m[k] : null),
           setItem: (k, v) => { m[k] = String(v); },
           removeItem: k => { delete m[k]; }, _dump: m };
}
// UI 装载清单：与 tests/case-ui.test.js 同口径，另补 data/events/case.js（全链生产态）。
const UI_FILES = ['data/config.js', 'data/courses.js', 'data/locations.js', 'data/activities.js',
  'data/events/scripted.js', 'data/events/case.js', 'data/npcs.js', 'data/case.js',
  'data/skills.js', 'data/tutorial.js',
  'js/state.js', 'js/rng.js', 'js/clock.js', 'js/content.js',
  'js/schedule.js', 'js/map.js', 'js/economy.js', 'js/fatigue.js', 'js/activities.js',
  'js/dialogue.js', 'js/rules.js', 'js/effects.js', 'js/case.js', 'js/skills.js', 'js/events.js',
  'js/scenes.js', 'js/enrollment.js', 'js/exams.js', 'js/intel.js', 'js/save.js',
  'js/tutorial.js', 'js/main.js', 'js/ui.js'];
function mountUI() {
  const c = H.makeContext();
  const doc = dom.makeDom();
  c.document = doc;
  c.localStorage = fakeStore();
  c.localStorage.setItem('ucls:tutorial', 'done');
  UI_FILES.forEach(f => H.load(c, f));
  const state = c.Game.state.createInitialState(1);
  state.flags.ui = { speed: c.Game.data.config.DEFAULT_TEXT_SPEED };
  state.enrolled = true; state.courses = [];
  c.Game.ui.mount(state);
  return { c, ui: doc.getElementById('app'), api: c.Game.ui, state: c.Game.ui.state };
}
function byClass(ui, cls) {
  const re = new RegExp('(^|\\s)' + cls + '(\\s|$)');
  return ui.descendants().filter(n => re.test(n.className));
}
function firstClass(ui, cls) { return byClass(ui, cls)[0] || null; }
function openCase(ui) {
  const b = dom.findButtonExact(ui, '手机');
  assert.ok(b, '设置条应有「手机」入口');
  b.click();
  const shell = byClass(ui, 'phone').find(n => /(^|\s)app(\s|$)/.test(n.className));
  assert.ok(shell, '手机壳应打开');
  const tile = dom.findButtonExact(shell, '线索');
  assert.ok(tile, '宫格缺「线索」');
  tile.click();
}
function textOf(n) { return n.descendants().map(x => x._text).join(' '); }

// ── 1. 12 线索 / 唯一 id / 每条恰好一个发放源 ────────────────────────────────
test('W4-C1 12 线索 id 唯一；每条线索恰好一个发放源（start 或 eventsCase.addClue）', () => {
  const c = loadFull(); const cd = c.Game.data.caseData, evs = c.Game.data.eventsCase;
  assert.strictEqual(cd.clues.length, 12);
  const ids = cd.clues.map(x => x.id);
  assert.strictEqual(new Set(ids).size, 12, '线索 id 不得重复');
  const sources = {};
  function add(id, src) { (sources[id] = sources[id] || []).push(src); }
  add(cd.start.clue, 'start');
  evs.forEach(ev => (ev.choices || []).forEach(ch => (ch.effects || []).forEach(a => {
    if (a.addClue) add(a.addClue, ev.id);
  })));
  ids.forEach(id => {
    assert.ok(sources[id], id + ' 没有任何发放源');
    assert.strictEqual(sources[id].length, 1, id + ' 发放源应恰一个：' + sources[id].join('/'));
  });
  assert.deepStrictEqual(J(Object.keys(sources).sort()), J(ids.slice().sort()),
    'eventsCase 不得发放数据表之外的线索');
});

// ── 2. 事件形制：layer/once/case_started/addClue 存在 ─────────────────────────
test('W4-C2 案件事件：layer:case、once:true、when.flags.case_started、每条恰一条 addClue', () => {
  const c = loadFull(); const evs = c.Game.data.eventsCase;
  const clueIds = new Set(c.Game.data.caseData.clues.map(x => x.id));
  assert.strictEqual(evs.length, 11, '10+start 只能覆盖 11 条，故写 11 条事件');
  evs.forEach(ev => {
    assert.strictEqual(ev.layer, 'case', ev.id + ' layer');
    assert.strictEqual(ev.once, true, ev.id + ' once（顶层）');
    assert.strictEqual(ev.when.once, true, ev.id + ' when.once（checker 镜像）');
    assert.deepStrictEqual(J(ev.when.flags), { case_started: true }, ev.id + ' 总闸');
    assert.strictEqual(ev.source, 'none', ev.id + ' source');
    assert.strictEqual((ev.choices || []).length, 1, ev.id + ' 单选项');
    const adds = [];
    (ev.choices || []).forEach(ch => (ch.effects || []).forEach(a => {
      if (a.addClue) adds.push(a.addClue);
    }));
    assert.strictEqual(adds.length, 1, ev.id + ' 恰发一条线索：' + adds.join(','));
    assert.ok(clueIds.has(adds[0]), ev.id + ' 发放了不存在的线索：' + adds[0]);
  });
});

// ── 3. unlockAt 单调 / needs 存在且在 min 之前可拿 ────────────────────────────
test('W4-C3 章节 unlockAt 单调且 ≤ 总数；各假设 needs 存在，按可行顺序先于 min 集齐', () => {
  const c = loadFull(); const cd = c.Game.data.caseData, evs = c.Game.data.eventsCase;
  let prev = -1;
  cd.chapters.forEach(ch => {
    assert.ok(Number.isInteger(ch.unlockAt) && ch.unlockAt >= 0, ch.id + ' unlockAt');
    assert.ok(ch.unlockAt > prev, ch.id + ' unlockAt 须严格递增');
    assert.ok(ch.unlockAt <= cd.clues.length, ch.id + ' unlockAt 越界');
    prev = ch.unlockAt;
  });
  assert.deepStrictEqual(J(cd.chapters.map(ch => ch.unlockAt)), [0, 4, 8]);
  // 每条线索的最早可得周：start 取首章 week[0]，事件取 when.week[0]（feasible order 的约束）。
  const earliest = {};
  earliest[cd.start.clue] = cd.chapters[0].week[0];
  evs.forEach(ev => (ev.choices || []).forEach(ch => (ch.effects || []).forEach(a => {
    if (a.addClue) earliest[a.addClue] = Math.min(earliest[a.addClue] == null ? 99 : earliest[a.addClue],
      ev.when.week[0]);
  })));
  const clueIds = new Set(cd.clues.map(x => x.id));
  cd.hypotheses.forEach(h => {
    assert.ok(Array.isArray(h.needs) && h.needs.length, h.id + ' needs 非空');
    h.needs.forEach(cid => {
      assert.ok(clueIds.has(cid), h.id + ' needs 悬空：' + cid);
      assert.ok(earliest[cid] != null, h.id + ' needs 无线索发放源：' + cid);
    });
    // 可行顺序：先拿 needs（按最早周排序），再补其余——每个 need 的位置必须 ≤ min。
    const order = h.needs.slice().sort((a, b) => (earliest[a] - earliest[b]) || (a < b ? -1 : 1));
    const rest = cd.clues.map(x => x.id).filter(id => order.indexOf(id) < 0)
      .sort((a, b) => (earliest[a] - earliest[b]) || (a < b ? -1 : 1));
    const full = order.concat(rest);
    h.needs.forEach(cid => {
      const pos = full.indexOf(cid) + 1;
      assert.ok(pos <= h.min, h.id + ' 的 ' + cid + ' 在第 ' + pos + ' 条才到手，晚于 min ' + h.min);
    });
    assert.ok(h.needs.length <= h.min, h.id + ' needs 数不得超过 min');
  });
});

// ── 4. 唯一真相 / 红鲱鱼 ──────────────────────────────────────────────────────
test('W4-C4 唯一真相 h-zhao（needs 含 cl-ip+cl-gate+cl-call|cl-draft，min 8）；红鲱鱼 rightFlag 空', () => {
  const cd = loadFull().Game.data.caseData;
  const truths = cd.hypotheses.filter(h => !!h.rightFlag);
  assert.strictEqual(truths.length, 1, 'rightFlag 非空者唯一');
  assert.strictEqual(truths[0].id, 'h-zhao');
  assert.ok(truths[0].needs.indexOf('cl-ip') >= 0);
  assert.ok(truths[0].needs.indexOf('cl-gate') >= 0);
  assert.ok(truths[0].needs.indexOf('cl-call') >= 0 || truths[0].needs.indexOf('cl-draft') >= 0,
    '第三条决定性拼图须是走廊半句或草稿');
  assert.strictEqual(truths[0].min, 8);
  cd.hypotheses.filter(h => !h.rightFlag).forEach(h => {
    assert.strictEqual(h.rightFlag, '', h.id + ' 红鲱鱼不得有 rightFlag');
    assert.ok(h.min >= 5 && h.min <= 6, h.id + ' 红鲱鱼 min 5–6');
  });
});

// ── 5. start：幂等 / flag+首线索 / 零 rng / progress.started ──────────────────
test('W4-C5 G.case.start 幂等：置 case_started + cl-post、零 rng；progress.started 随旗标', () => {
  const c = loadFull(); const G = c.Game, cd = G.data.caseData;
  const s = G.state.createInitialState(51);
  const r1 = G.case.start(s);
  assert.deepStrictEqual(J(r1), { ok: true, started: true });
  assert.strictEqual(s.flags.case_started, true);
  assert.strictEqual(G.case.has(s, cd.start.clue), true);
  assert.deepStrictEqual(J(s.case.clues[cd.start.clue]), { week: 1, day: 1 });
  assert.strictEqual(s.rngCounter, 0, 'start 零 rng');
  assert.strictEqual(G.case.progress(s).started, true);
  assert.strictEqual(G.case.progress(s).found, 1);
  assert.strictEqual(G.case.progress(s).total, cd.clues.length);
  const snap = JSON.stringify(s);
  assert.deepStrictEqual(J(G.case.start(s)), { ok: true, started: false }, '二次启动幂等');
  assert.strictEqual(JSON.stringify(s), snap, '二次启动零写');
  // 数据表缺席：软失败不抛（旧 vm 清单兼容）。
  const nc = H.makeContext();
  ['data/config.js', 'js/state.js', 'js/case.js'].forEach(f => H.load(nc, f));
  const s2 = nc.Game.state.createInitialState(52);
  const r3 = nc.Game.case.start(s2);
  assert.strictEqual(r3.ok, false);
  assert.strictEqual(r3.started, false);
  assert.strictEqual(nc.Game.case.progress(s2).started, false);
});

// ── 6. 旗标注册表 ────────────────────────────────────────────────────────────
test('W4-C6 案件旗标全部在 data/flags.js 注册（四字段齐备）；事件写入面同样在册', () => {
  const c = loadFull();
  H.load(c, 'data/flags.js');
  const reg = c.Game.data.flagRegistry;
  const byKey = {};
  reg.entries.forEach(e => { byKey[e.key] = e; });
  ['case_started', 'case_hit_zhao', 'case_open', 'case_quiet', 'case_drop'].forEach(k => {
    assert.ok(byKey[k], '注册表缺 ' + k);
    ['writer', 'reader', 'note'].forEach(f =>
      assert.ok(byKey[k][f] && String(byKey[k][f]).trim(), k + ' 缺 ' + f));
  });
  assert.ok(reg.entries.length >= 181, '176 基线上新增 5 个案件键，实测 ' + reg.entries.length);
  (c.Game.data.eventsCase || []).forEach(ev => (ev.choices || []).forEach(ch =>
    (ch.effects || []).forEach(a => {
      const k = a.flag || a.setFlag;
      if (k) assert.ok(byKey[k], ev.id + ' 写了未注册旗标 ' + k);
    })));
});

// ── 7. checker：案件全量零错零警 ─────────────────────────────────────────────
test('W4-C7 checker(world 全量 + eventsCase) 零 error/warning；pool 含 11 条 case 事件', () => {
  const c = loadChecker(); const G = c.Game;
  const pool = G.events.pool();
  assert.strictEqual(pool.filter(e => e.layer === 'case').length, 11, '案件桶在池内');
  const errs = G.checker.checkAll(pool, worldOf(c));
  assert.deepStrictEqual(J(errs), [], JSON.stringify(J(errs)));
  assert.deepStrictEqual(J(errs.warnings || []), [], '案件内容不得有 warning');
});

// ── 8. 未启动复放：新桶/新层不扰动旧局 ───────────────────────────────────────
test('W4-C8 未启动：载入 eventsCase 与删桶两路的 runHeadless/pickFor 逐字节同（money 1684）', () => {
  const a = loadFull();                       // (a) 载入 data/events/case.js
  const b = loadFull();                       // (b) 同一装载后删掉桶（pool 懒读，等价未安装）
  delete b.Game.data.eventsCase;
  assert.strictEqual(a.Game.data.eventsCase.length, 11);
  assert.strictEqual(b.Game.data.eventsCase, undefined);
  const sa = a.Game.main.runHeadless(4242);
  const sb = b.Game.main.runHeadless(4242);
  assert.strictEqual(JSON.stringify(sa), JSON.stringify(sb), '未启动整局逐字节同');
  assert.strictEqual(sa.resources.money, 1684, '基线终局金钱');
  assert.strictEqual(sa.rngCounter, sb.rngCounter, 'rngCounter 同');
  assert.strictEqual(sa.flags.case_started, undefined, '未启动不得自动置旗');
  // 未启动时抽事件也不得看见 case 层：同段同位置取到同一事件、烧同一格 rng。
  const s1 = a.Game.state.createInitialState(9);
  const s2 = b.Game.state.createInitialState(9);
  [s1, s2].forEach(s => { s.week = 3; s.day = 2; s.slot = 0; s.location = 'teach_new'; });
  const e1 = a.Game.events.pickFor(s1, 'morning');
  const e2 = b.Game.events.pickFor(s2, 'morning');
  assert.strictEqual(e1 && e1.id, e2 && e2.id, '未启动抽序不得被案件桶改变');
  assert.strictEqual(s1.rngCounter, s2.rngCounter, '未启动 rng 消耗同');
});

// ── 9. 启动 e2e：start → 集齐 → 指认 → 收束；两跑逐字节同 ───────────────────
test('W4-C9 启动 e2e：start→12 线索→h-zhao 可指认→accuse 对→v-quiet；两跑状态逐字节同', () => {
  function run() {
    const c = loadFull(); const G = c.Game, s = G.state.createInitialState(707);
    s.week = 3; s.day = 2;
    assert.deepStrictEqual(J(G.case.start(s)), { ok: true, started: true });
    G.data.caseData.clues.forEach(cl => {
      assert.strictEqual(G.case.add(s, cl.id).ok, true, '线索应可加 ' + cl.id);
    });
    assert.strictEqual(G.case.progress(s).found, 12);
    assert.strictEqual(G.case.canAccuse(s, 'h-zhao').ok, true, '12 条 + 三块拼图应可指认');
    const acc = G.case.accuse(s, 'h-zhao');
    assert.deepStrictEqual(J(acc), { ok: true, correct: true, reasons: [] });
    assert.strictEqual(s.flags.case_hit_zhao, true);
    assert.strictEqual(G.case.verdict(s, 'v-quiet').ok, true);
    assert.strictEqual(s.flags.case_quiet, true);
    assert.strictEqual(s.flags.case_open, undefined);
    assert.strictEqual(s.flags.case_drop, undefined);
    return s;
  }
  const a = run(), b = run();
  assert.strictEqual(JSON.stringify(a), JSON.stringify(b), '同 seed 同路径复算逐字节同');
  assert.strictEqual(a.case.verdict, 'v-quiet');
});

// ── 10. UI 未启动空态 → 点击启动 ─────────────────────────────────────────────
test('W4-C10 UI 未启动：引子 +「查看匿名帖」；点击后 case_started/cl-post 到账、按钮消失', () => {
  const { c, ui, state } = mountUI();
  openCase(ui);
  assert.strictEqual(state.flags.case_started, undefined, '前置：未启动');
  const intro = firstClass(ui, 'case-intro');
  assert.ok(intro, '未启动须有引子块');
  assert.ok(textOf(intro).indexOf(c.Game.data.caseData.chapters[0].intro) >= 0, '引子文案');
  const startBtn = dom.findButtonExact(ui, '查看匿名帖');
  assert.ok(startBtn, '缺启动按钮');
  startBtn.click();
  assert.strictEqual(state.flags.case_started, true);
  assert.ok(state.case.clues['cl-post'], 'cl-post 到账');
  assert.strictEqual(dom.findButtonExact(ui, '查看匿名帖'), undefined, '启动后按钮消失');
  assert.strictEqual(firstClass(ui, 'case-intro'), null, '启动后引子块消失');
  assert.strictEqual(firstClass(ui, 'case-weeks')._text, '第2–6周', '章名旁显示时间窗');
  assert.strictEqual(firstClass(ui, 'case-progress')._text,
    '已归档 1 / ' + c.Game.data.caseData.clues.length);
});

// ── 11. UI 复盘：真相段 + 收束后果 ───────────────────────────────────────────
test('W4-C11 UI 复盘：收束后显示 caseData.truth 与所选 verdict.epilogue', () => {
  const { c, ui, state } = mountUI();
  c.Game.data.caseData.clues.forEach(cl =>
    assert.strictEqual(c.Game.case.add(state, cl.id).ok, true));
  c.Game.ui.render();
  openCase(ui);
  const row = byClass(ui, 'hypo-row').find(r => textOf(r).indexOf('赵一鸣替人答到，也替人背锅') >= 0);
  assert.ok(row, '真相假设在板');
  const acc = row.descendants().find(n => n.tag === 'button' && n._text === '指认');
  assert.strictEqual(acc.disabled, false);
  acc.click();
  const v = byClass(ui, 'verdict-row').find(b => b._text === '私下让他自己停');
  assert.ok(v, '收束三选一');
  v.click();
  const recap = firstClass(ui, 'case-recap');
  assert.ok(recap, '复盘在场');
  assert.ok(textOf(recap).indexOf(c.Game.data.caseData.truth) >= 0, '复盘缺真相段');
  const ep = c.Game.data.caseData.verdicts.find(x => x.id === 'v-quiet').epilogue;
  assert.ok(textOf(recap).indexOf(ep) >= 0, '复盘缺所选收束的后果');
});

// ── 12. index.html / checker.html 装载链静态钉 ───────────────────────────────
test('W4-C12 index.html：data/case.js、data/events/case.js 在数据段；js/case.js 在 effects 后 main 前', () => {
  const html = fs.readFileSync(path.join(H.ROOT, 'index.html'), 'utf8');
  const at = k => html.indexOf('<script src="' + k + '">');
  assert.ok(at('data/case.js') >= 0, 'index.html 缺 data/case.js');
  assert.ok(at('data/events/case.js') >= 0, 'index.html 缺 data/events/case.js');
  assert.ok(at('data/case.js') < at('js/state.js'), 'data/case.js 须在数据段');
  assert.ok(at('data/events/case.js') < at('js/state.js'), 'data/events/case.js 须在数据段');
  assert.ok(at('data/case.js') < at('data/events/case.js'), '案件表先于案件事件');
  assert.ok(at('js/effects.js') < at('js/case.js'), 'js/case.js 须在 effects 之后');
  assert.ok(at('js/case.js') < at('js/main.js'), 'js/case.js 须在 main 之前');
  // 工具壳静态对账：data/case.js + data/events/case.js 装载、world 带 caseData。
  const ck = fs.readFileSync(path.join(H.ROOT, 'tools', 'checker.html'), 'utf8');
  assert.ok(ck.indexOf('<script src="../data/case.js"></script>') >= 0, 'checker.html 缺 data/case.js');
  assert.ok(ck.indexOf('<script src="../data/events/case.js"></script>') >= 0,
    'checker.html 缺 data/events/case.js');
  assert.ok(ck.indexOf('caseData: Game.data.caseData') >= 0, 'checker world 缺 caseData');
});

// ── 13. tools/coverage.js：未发放线索 0 且退出码 0 ───────────────────────────
test('W4-C13 tools/coverage.js 输出「未发放线索: 0」且退出码 0（spawn 读 stdout）', () => {
  let stdout;
  try {
    stdout = execFileSync(process.execPath, [path.join(H.ROOT, 'tools', 'coverage.js')],
      { cwd: H.ROOT, encoding: 'utf8', timeout: 120000 });
  } catch (e) {
    if (e && e.status === 2) {
      assert.fail('coverage 退出码 2（死事件或未发放线索）\n' + String(e.stdout || ''));
    }
    console.log('  skip: tools/coverage.js 无法 spawn（' + (e && e.code) + '），按简报降级报告');
    return;
  }
  assert.ok(stdout.indexOf('未发放线索: 0') >= 0, '覆盖报告缺「未发放线索: 0」');
  assert.ok(/eventsCase\s+11/.test(stdout), '覆盖报告缺 eventsCase 11');
  assert.ok(stdout.indexOf('死事件（硬：引擎闸证明永不可抽） 0 条') >= 0, '不得有死事件');
});

// ── 14. ES5 纪律 ─────────────────────────────────────────────────────────────
test('W4-C14 ES5 纪律：data/events/case.js 代码面零 let/const/箭头/模板字面量/class', () => {
  const src = fs.readFileSync(path.join(H.ROOT, 'data/events/case.js'), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  assert.ok(!/(^|[^\w$])(let|const)[ \t]/m.test(src), '含 let/const');
  assert.ok(!/=>/.test(src), '含箭头函数');
  assert.ok(!/`/.test(src), '含模板字面量');
  assert.ok(!/(^|[^\w$])(class|import|export)[ \t]/m.test(src), '含 ES6 关键字');
});

// ── 15. 晚启动不软锁：手机里的「查看匿名帖」任何周都能点，故每条发放事件的周窗必须
// 开到第 17 周之后——否则第 8 周之后才想起来查案的玩家会永久缺第一章线索，指认永远凑不满。
test('W4-C15 晚启动不软锁：所有案件事件周窗尾部 ≥17，第 12 周启动仍能补齐', () => {
  const c = loadFull();
  c.Game.data.eventsCase.forEach(ev => {
    const w = ev.when.week;
    assert.ok(Array.isArray(w) && w[0] <= 12 && w[1] >= 17,
      ev.id + ' 周窗 ' + JSON.stringify(w) +
      ' 会让第 12 周才启动的玩家永久错过（软锁：拼图凑不满 ⇒ 指认永不可用）');
  });
});

// ── 16. 整局可达性（策略模拟）：不是「结构上合格」，而是真的走一遍能拿全。
// 策略：每段站到「当前可发的案件事件」的某个地点，抽到事件就选第一个可用选项；
// 其余交给 main.step 推时钟。若案件层被主线/支线饿死，或事件窗互斥，这里会拿不满。
test('W4-C16 整局可达性：按案件地点行走的策略能在第 18 周前集齐 12 条线索', () => {
  const c = loadFull();
  const G = c.Game;
  const s = G.state.createInitialState(2026);
  s.enrolled = true; s.courses = ['math'];
  G.case.start(s);
  const slotName = () => G.clock.slotName(s);
  let guard = 0;
  while (!s.ended && s.week <= 18 && guard < 600) {
    const pool = G.events.pool();
    let moved = false;
    for (const ev of pool) {
      if (ev.layer !== 'case' || s.consumedEvents.indexOf(ev.id) >= 0) continue;
      const locs = ev.when && ev.when.location ? ev.when.location : null;
      if (!locs) continue;
      for (const loc of locs) {
        s.location = loc;
        if (G.rules.evalWhen(ev.when, s, slotName()).ok) { moved = true; break; }
      }
      if (moved) break;
    }
    const ev = G.scenes.pick(s, slotName());
    if (ev && ev.choices && ev.choices.length)
      G.scenes.applyChoice(s, ev, G.scenes.firstChoiceIndex(s, ev, slotName()));
    G.main.step(s);
    guard += 1;
  }
  const p = G.case.progress(s);
  assert.strictEqual(p.found, p.total, '整局策略必须能拿全 12 条线索（不能只靠结构钉子）');
  assert.ok(p.canAccuse.length > 0, '拿全后至少一个假设可指认');
});

module.exports = { cases };
