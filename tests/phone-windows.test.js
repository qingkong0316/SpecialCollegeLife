// tests/phone-windows.test.js — W5 手机三页：关系（人物志）/ 日程手账 / 结局图鉴
// 口径：spec §3 窗口 #3/#4/#6 + DEEP_RESEARCH §2.2/§2.3/§4.3。
// 铁律：三页纯只读（零写 state、零 rng）；图鉴唯一写点是 localStorage 全局册（软失败/幂等）。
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
// index.html 同序装载（含 social/intel/appointments/endings；关系/日程/图鉴的数据面齐全）。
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
  if (!opts.noStore) {
    c.localStorage = fakeStore();
    c.localStorage.setItem('ucls:tutorial', 'done');
  }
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
function nodeWith(ui, re) {
  return ui.descendants().find(n => re.test(n.className)) || null;
}
function isOff(node) { return !!node && /(^|\s)off(\s|$)/.test(node.className); }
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
function textOf(n) { return n.descendants().map(x => x._text).join(' '); }
function cardOf(ui, npcName) {
  return byClass(ui, 'rel-card').find(n => textOf(n).indexOf(npcName) >= 0) || null;
}
function relCardOf(ui, npcName) {
  const card = cardOf(ui, npcName);
  assert.ok(card, '人物志缺卡片：' + npcName);
  return card;
}
function openPage(ui, name) {
  if (!shell(ui)) openHome(ui);
  tile(ui, name).click();
}

// 1. 宫格十一入口 + 三页各入单闸；开其它浮层即收壳
test('W5-P1 宫格十一入口：关系/日程/结局各开二级页并入单闸，开课表浮层即收壳', () => {
  const { ui, api } = mountUI({ courses: ['math'] });
  openHome(ui);
  const names = gridOf(ui).children.filter(n => n.tag === 'button').map(n => n._text);
  assert.deepStrictEqual(names,
    ['学业', '线索', '课表', '笔记本', '技能', '关系', '日程', '计划', '结局', '账本', '帮助'],
    '十一个功能瓦片与顺序（P2 计划插在日程之后）');
  [
    ['关系', 'rel-list', '人物志'],
    ['日程', 'week-grid', '日程手账'],
    ['结局', 'gallery-grid', '结局图鉴']
  ].forEach(([name, cls, title]) => {
    if (!shell(ui)) openHome(ui);
    tile(ui, name).click();
    assert.ok(shell(ui), name + '应为壳内二级页（不收壳）');
    assert.strictEqual(byClass(ui, cls).length, 1, name + '页容器应在场：.' + cls);
    assert.strictEqual(titleOf(ui), title, name + '页标题');
    assert.strictEqual(api.__test.isOverlayOpen(), true, name + '页必须入单闸');
    dom.findButtonExact(ui, '我的课表').click();
    assert.strictEqual(shell(ui), null, '开课表即收壳（单闸互斥）');
    assert.ok(!isOff(nodeWith(ui, /(^|\s)timetable(\s|$)/)), '课表浮层应打开');
  });
});

// 2. 关系页：未见过只指路；见过才露阶段/好感
test('W5-P2 关系页：未见过 NPC 只写「还没见过」且无阶段；见过 NPC 显示阶段与好感', () => {
  const { c, ui, api } = mountUI();
  const s = api.state;
  s.npcRelations.npc_lin = { affection: 12, stage: 1, met: true };
  api.render();
  openPage(ui, '关系');
  const zhao = relCardOf(ui, '赵一鸣');
  assert.ok(textOf(zhao).indexOf('还没见过 · 去校园里走走') >= 0, '未见过卡片指路文案');
  assert.strictEqual(byClass(zhao, 'rel-stage').length, 0, '未见过不显示阶段');
  assert.strictEqual(byClass(zhao, 'rel-aff').length, 0, '未见过不显示好感');
  const lin = relCardOf(ui, '林知遥');
  assert.strictEqual(byClass(lin, 'rel-stage')[0]._text, '认识', '林知遥阶段=认识');
  assert.ok(textOf(lin).indexOf('好感 12') >= 0, '显示好感数值');
  assert.ok(c.Game.data.npcs.length === 4, '人物志覆盖全部四人');
  assert.strictEqual(byClass(ui, 'rel-card').length, 4, '四张人物卡');
});

// 3. 出没只来自 intel（绝不读 n.schedule）
test('W5-P3 关系页出没只读 state.intel：无情报不泄露地点，加情报后露地点与确定/传闻', () => {
  const { c, ui, api } = mountUI();
  const s = api.state;
  s.npcRelations.npc_zhao = { affection: 9, stage: 1, met: true };
  api.render();
  openPage(ui, '关系');
  let card = relCardOf(ui, '赵一鸣');
  // npc_zhao 的 '1-midday' 出没表含 canteen1（一食堂）；没有 intel 时绝不能出现。
  assert.ok(textOf(card).indexOf('一食堂') < 0, '无情报时不得从 n.schedule 泄露出没地点');
  assert.ok(textOf(card).indexOf('还没打听到 TA 的出没') >= 0, '出没空态文案');
  const a = c.Game.intel.add(s, { kind: 'npc_loc', npc: 'npc_zhao', loc: 'canteen1',
    day: 1, slot: 'midday', certainty: 'confirmed', source: 'seen' });
  assert.strictEqual(a.ok, true, '前置：confirmed 情报应可加');
  const b = c.Game.intel.add(s, { kind: 'npc_loc', npc: 'npc_zhao', loc: 'express',
    day: 1, slot: 'midday', certainty: 'suspected', source: 'heard' });
  assert.strictEqual(b.ok, true, '前置：suspected 情报应可加');
  api.render();
  card = relCardOf(ui, '赵一鸣');
  assert.ok(textOf(card).indexOf('一食堂') >= 0, '情报里的地点应出现');
  assert.ok(textOf(card).indexOf('确认') < 0, '不写错字「确认」');
  assert.ok(textOf(card).indexOf('确定') >= 0, 'confirmed 显示确定');
  assert.ok(textOf(card).indexOf('快递点') >= 0, '另一条情报地点');
  assert.ok(textOf(card).indexOf('传闻') >= 0, 'suspected 显示传闻');
});

// 4. 赵一鸣友情线阶段译名
test('W5-P4 赵一鸣阶段用友情线 stageNames（自己人），绝不出现暧昧/在一起', () => {
  const { c, ui, api } = mountUI();
  const zhaoData = c.Game.data.npcs.find(n => n.id === 'npc_zhao');
  assert.strictEqual(JSON.stringify(zhaoData.stageNames),
    JSON.stringify(['陌生', '认识', '熟络', '自己人', '不用解释']), 'npc_zhao 友情线阶段名');
  const s = api.state;
  s.npcRelations.npc_zhao = { affection: 50, stage: 3, met: true };
  api.render();
  openPage(ui, '关系');
  const card = relCardOf(ui, '赵一鸣');
  assert.strictEqual(byClass(card, 'rel-stage')[0]._text, '自己人', '阶段 3 显示自己人');
  assert.ok(textOf(card).indexOf('暧昧') < 0, '友情线不得出现暧昧');
  assert.ok(textOf(card).indexOf('在一起') < 0, '友情线不得出现在一起');
});

// 5. 相关案件线索只列已获得标题
test('W5-P5 关系页相关线索只列已获得标题（不出现未获标题/正文）', () => {
  const { c, ui, api } = mountUI();
  const s = api.state;
  s.npcRelations.npc_zhao = { affection: 9, stage: 1, met: true };
  c.Game.case.add(s, 'cl-call');
  c.Game.case.add(s, 'cl-gate');
  api.render();
  openPage(ui, '关系');
  const card = relCardOf(ui, '赵一鸣');
  assert.ok(textOf(card).indexOf('走廊里的半句话') >= 0, '已获得线索标题应出现');
  assert.ok(textOf(card).indexOf('实验楼门禁记录') >= 0, '第二条已获得线索标题');
  assert.ok(textOf(card).indexOf('垃圾桶里的草稿') < 0, '未获得线索标题不得泄露');
  assert.ok(textOf(card).indexOf('这是最后一次') < 0, '线索正文不得出现在人物志');
  assert.strictEqual(byClass(card, 'clue-text').length, 0, '无正文节点');
});

// 6. 日程：28 格 / 当前格 / 课程 / 预约 / 考试窗
test('W5-P6 日程手账：28 格、当前段 .now、课程与本周预约、考试周 has-exam', () => {
  const { c, ui, api } = mountUI({ courses: ['math'] });
  const s = api.state;
  s.week = 8; s.day = 2; s.slot = 1;              // 第 8 周周二下午，当前格=idx 5
  s.courses = ['math'];
  s.appointments = [
    { id: 'ap-b', npc: 'npc_lin', week: 8, day: 5, slot: 'evening_class',
      loc: 'lib', status: 'pending' },
    { id: 'ap-a', npc: 'npc_zhao', week: 8, day: 3, slot: 'midday',
      loc: 'canteen1', status: 'pending' }
  ];
  api.render();
  openPage(ui, '日程');
  const cells = byClass(ui, 'week-cell');
  assert.strictEqual(cells.length, 28, '7 天 × 4 段 = 28 格');
  const now = cells.filter(n => /(^|\s)now(\s|$)/.test(n.className));
  assert.strictEqual(now.length, 1, '恰一个当前格');
  assert.strictEqual(now[0].getAttribute('data-day'), '2');
  assert.strictEqual(now[0].getAttribute('data-slot'), 'midday');
  assert.strictEqual(cells.filter(n => /(^|\s)past(\s|$)/.test(n.className)).length, 5,
    '当前格之前 5 格标 past');
  assert.ok(textOf(byClass(ui, 'week-grid')[0]).indexOf('高等数学') >= 0, '课程名应出现在本周格');
  const apptCell = cells.find(n => n.getAttribute('data-day') === '3' &&
    n.getAttribute('data-slot') === 'midday');
  assert.ok(/(^|\s)has-appt(\s|$)/.test(apptCell.className), '预约格 has-appt');
  assert.ok(textOf(apptCell).indexOf('赵一鸣') >= 0, '预约格显示 NPC 名');
  assert.strictEqual(cells.filter(n => /(^|\s)has-exam(\s|$)/.test(n.className)).length, 0,
    '考试是周级信息，不得给 28 格逐格打「考」（会盖掉课程/预约读法）');
  assert.ok(textOf(ui).indexOf('本周是考试周') >= 0, '第 8 周须有周级考试提示');
  assert.ok(textOf(byClass(ui, 'week-legend')[0]).indexOf('课') >= 0, '图例含课');
  assert.ok(textOf(byClass(ui, 'week-legend')[0]).indexOf('约') >= 0, '图例含约');
  assert.ok(textOf(byClass(ui, 'week-legend')[0]).indexOf('考') < 0, '图例不再有逐格考');
  const pendingNames = byClass(ui, 'appt-row').map(n => byClass(n, 'appt-name')[0]._text);
  assert.deepStrictEqual(pendingNames, ['赵一鸣', '林知遥'], '在途预约按周/日/段排序');
  assert.strictEqual(c.Game.exams.inWindow(8), true, '前置：第 8 周在考试窗');
});

// 7. 已结束预约三种状态
test('W5-P7 日程手账：已结束预约显示 已赴约/爽约/已取消，在途空态', () => {
  const { c, ui, api } = mountUI();
  const s = api.state;
  s.appointments = [
    { id: 'ap-k', npc: 'npc_lin', week: 2, day: 1, slot: 'morning',
      loc: 'lib', status: 'kept' },
    { id: 'ap-b', npc: 'npc_zhao', week: 2, day: 2, slot: 'midday',
      loc: 'canteen1', status: 'broke' },
    { id: 'ap-c', npc: 'npc_chen', week: 2, day: 3, slot: 'golden',
      loc: 'field', status: 'cancelled' }
  ];
  api.render();
  openPage(ui, '日程');
  const statuses = byClass(ui, 'appt-status').map(n => n._text);
  assert.deepStrictEqual(statuses, ['已赴约', '爽约', '已取消'], '三种结束态中文标签（按时间排序）');
  assert.ok(textOf(byClass(ui, 'week-page')[0]).indexOf('还没有在途预约') >= 0,
    '无 pending 时在途空态');
});

// 8. 图鉴未解锁：？？？ + 方向提示，不泄阈值数字
test('W5-P8 结局图鉴：未解锁卡只列 ？？？+方向提示，卡内零数字泄密', () => {
  const { c, ui, api } = mountUI();
  openPage(ui, '结局');
  const endings = c.Game.data.endings;
  const cards = byClass(ui, 'ending-card');
  assert.strictEqual(cards.length, endings.length, '图鉴列出全部结局');
  const locked = cards.filter(n => /(^|\s)locked(\s|$)/.test(n.className));
  assert.strictEqual(locked.length, endings.length, '空册时全部锁定');
  locked.forEach(card => {
    assert.ok(textOf(card).indexOf('？？？') >= 0, '未解锁标题遮罩');
    assert.ok(!/[0-9]/.test(textOf(card)), '未解锁卡不得出现阈值/周数数字：' + textOf(card));
  });
  const all = textOf(byClass(ui, 'gallery-grid')[0]);
  ['学业方向', '自立方向', '关系方向', '探索方向', '挂科警告', '提前结束', '什么都没发生']
    .forEach(hint => assert.ok(all.indexOf(hint) >= 0, '方向提示缺：' + hint));
  assert.ok(all.indexOf('自律之路') < 0, '未解锁不得泄露结局标题');
});

// 9. 图鉴入册：localStorage 键/内容/幂等/无存储不抛
test('W5-P9 图鉴入册：ucls:gallery 记录本局结局，重复渲染不改字节，无 localStorage 不抛', () => {
  const { c, ui, api } = mountUI();
  const s = api.state;
  s.endingId = 'ed-discipline'; s.week = 9;
  api.render();
  const raw = c.localStorage.getItem('ucls:gallery');
  assert.ok(raw, '应写入 ucls:gallery');
  const obj = JSON.parse(raw);
  assert.deepStrictEqual(obj.seen['ed-discipline'], { title: '自律之路', week: 9 }, '册内条目');
  s.week = 10;
  api.render();
  assert.strictEqual(c.localStorage.getItem('ucls:gallery'), raw, '同结局重复渲染逐字节不变');
  // 隐私模式：getItem/setItem 抛错也必须软失败。
  c.localStorage = { getItem() { throw new Error('denied'); },
    setItem() { throw new Error('denied'); }, removeItem() { throw new Error('denied'); } };
  s.endingId = 'ed-experience';
  assert.doesNotThrow(() => api.render(), 'localStorage 抛错时渲染不得抛');
  // 完全缺席 localStorage 的挂载面。
  const noStore = mountUI({ noStore: true });
  noStore.state.endingId = 'ed-compassion';
  assert.doesNotThrow(() => noStore.api.render(), '无 localStorage 时渲染不得抛');
});

// 10. 图鉴本局面板：五维条
test('W5-P10 结局图鉴：本局尚未定局 + 五维条（config.DIM_KEYS 顺序/数值 1:1）', () => {
  const { c, ui, api } = mountUI();
  openPage(ui, '结局');
  assert.ok(textOf(byClass(ui, 'ending-run')[0]).indexOf('本局尚未定局') >= 0, '未定局文案');
  const mini = byClass(ui, 'dims-mini');
  assert.strictEqual(mini.length, 1, '五维面板在场');
  const rows = byClass(mini[0], 'dim-row');
  assert.strictEqual(rows.length, 5, '恰五维');
  const labels = rows.map(r => byClass(r, 'dim-label')[0]._text);
  assert.deepStrictEqual(labels, ['学业', '关系', '体验', '自我', '自立'], '中文维度标签与顺序');
  const dims = c.Game.endings.dims(api.state);
  const keys = c.Game.data.config.DIM_KEYS;
  rows.forEach((r, i) => {
    assert.strictEqual(byClass(r, 'dim-num')[0]._text, dims[keys[i]] + '/100', '维度数值 1:1');
    const bar = byClass(r, 'dim-bar')[0];
    assert.strictEqual(bar.style.width, dims[keys[i]] + '%', '条宽=维度值');
  });
});

// 11. 宫格红点：线索可指认 / 新结局入册，开图鉴即清
test('W5-P11 宫格红点：可指认时线索点红、新结局入册后结局点红，打开图鉴即清', () => {
  const { c, ui, api } = mountUI();
  const s = api.state;
  ['cl-post', 'cl-board', 'cl-rumor', 'cl-key', 'cl-gate', 'cl-schedule', 'cl-call', 'cl-logs']
    .forEach(id => assert.strictEqual(c.Game.case.add(s, id).ok, true, '前置线索 ' + id));
  assert.ok(c.Game.case.progress(s).canAccuse.length > 0, '前置：线索已足够指认');
  api.render();
  openHome(ui);
  assert.strictEqual(byClass(tile(ui, '线索'), 'app-dot').length, 1, '线索瓦片红点');
  s.case.verdict = 'v-quiet';
  api.render();
  assert.strictEqual(byClass(tile(ui, '线索'), 'app-dot').length, 0, '已有收束即撤线索红点');
  s.endingId = 'ed-compassion';
  api.render();
  openHome(ui);
  const endTile = tile(ui, '结局');
  assert.strictEqual(byClass(endTile, 'app-dot').length, 1, '新结局入册后结局瓦片红点');
  endTile.click();
  assert.strictEqual(titleOf(ui), '结局图鉴', '点结局进图鉴');
  dom.findButtonExact(ui, '返回').click();
  assert.strictEqual(byClass(tile(ui, '结局'), 'app-dot').length, 0, '打开图鉴后红点清除');
});

// 12. 三页零写 state / 零 rng（进出全程逐字节相等）
test('W5-P12 三页零写 state：进出关系/日程/图鉴前后 JSON 逐字节相等、rngCounter 不动', () => {
  const { c, ui, api } = mountUI();
  const s = api.state;
  s.npcRelations.npc_lin = { affection: 12, stage: 1, met: true };
  c.Game.intel.add(s, { kind: 'npc_loc', npc: 'npc_lin', loc: 'lib',
    day: 1, slot: 'evening_class', certainty: 'confirmed', source: 'seen' });
  s.appointments.push({ id: 'ap-z', npc: 'npc_lin', week: 2, day: 1, slot: 'midday',
    loc: 'canteen1', status: 'pending' });
  api.render();
  const before = JSON.stringify(s), rc = s.rngCounter;
  openHome(ui);
  ['关系', '日程', '结局'].forEach(name => {
    tile(ui, name).click();
    assert.ok(shell(ui), name + '页在场');
    dom.findButtonExact(ui, '返回').click();
  });
  dom.findButtonExact(ui, '关闭').click();
  assert.ok(!api.__test.isOverlayOpen(), '关闭后出闸');
  assert.strictEqual(JSON.stringify(s), before, '三页进出零写 state');
  assert.strictEqual(s.rngCounter, rc, '三页零抽样');
  press(c, 'Escape');   // 已收壳：Esc 不应再改任何东西
  assert.strictEqual(JSON.stringify(s), before, 'Esc 空按零写 state');
});

module.exports = { cases };
