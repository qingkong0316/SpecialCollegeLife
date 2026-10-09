// tests/ui-smoke.test.js — 假 DOM 下走通:挂载/选点/选行动/推进/事件插播/上课段/终局
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const dom = require('./fake-dom');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

function fakeStore() {
  const m = {};
  return { getItem: k => (k in m ? m[k] : null),
           setItem: (k, v) => { m[k] = String(v); },
           removeItem: k => { delete m[k]; },
           _dump: m };
}
function mountUI() {
  const c = H.makeContext();
  const doc = dom.makeDom();
  c.document = doc;                     // 无 setInterval:打字机走"点击补全"路径(P-e)
  c.localStorage = fakeStore();         // Task 9 修复环:ctx 挂 fakeStore,dev 存/读档真走通
  ['data/config.js','data/courses.js','data/locations.js','data/activities.js',
   'data/events/scripted.js','js/state.js','js/rng.js','js/clock.js','js/content.js',
   'js/schedule.js','js/map.js','js/economy.js','js/fatigue.js','js/activities.js',
   'js/dialogue.js','js/rules.js','js/effects.js','js/events.js','js/scenes.js','js/save.js','js/main.js','js/ui.js'].forEach(f => H.load(c, f));
  return { c, doc: doc.getElementById('app'), api: c.Game.ui };
}
function tapLine(ui) {
  const b = dom.findButton(ui, '下一句') || dom.findButton(ui, '补全整句');
  b.click();
}
function drainScene(c, ui) {              // 把当前 node 台词点到放完
  let guard = 0;
  while (!c.Game.dialogue.done() && guard++ < 400) tapLine(ui);
  assert.ok(c.Game.dialogue.done(), '台词应能被点击推进到放完');
}

test('ui: 挂载生成完整骨架(状态栏/三条属性条/地图/行动/推进/设置)', () => {
  const { doc: ui, api } = mountUI();
  assert.ok(api.state, 'Game.ui.state 应暴露(P-d)');
  ['statusbar', 'stats', 'map-grid', 'actions', 'advance'].forEach(
    cls => assert.ok(dom.hasClass(ui, cls), '缺容器 ' + cls));
  assert.strictEqual(ui.descendants().filter(n => n.tag === 'span' &&
    (' ' + n.className + ' ').indexOf(' fill') >= 0).length, 3);
});

test('ui: 空闲段——选地点→选行动→推进→history 更新', () => {
  const { c, api } = mountUI();
  const ui = c.document.getElementById('app');
  api.state.courses = [];                       // 全周空闲,聚焦主循环
  const before = api.state.history.length;
  dom.findButton(ui, '图书馆主馆').click();
  dom.findButtonExact(ui, '自习').click();
  dom.findButton(ui, '推进本段').click();
  const h = api.state.history;
  assert.strictEqual(h.length, before + 1);
  assert.strictEqual(h[h.length - 1].category, 'study');
});

test('ui: 事件插播——scene 台词→选项→reply→先演后结算', () => {
  const { c, api } = mountUI();
  const ui = c.document.getElementById('app');
  const s = api.state;
  s.courses = []; s.location = 'dorm'; s.week = 2; s.day = 7; s.slot = 3;  // golden
  s.flags.ui.speed = 'off';
  const m0 = s.resources.money;
  dom.findButton(ui, '推进本段').click();       // 命中 sc-001,进入 scene 态
  drainScene(c, ui);                            // 放完 scene 台词才出选项
  assert.ok(dom.findButton(ui, '恶补到吐'), '应出 sc-001 选项');
  dom.findButton(ui, '点杯奶茶压一压').click();
  drainScene(c, ui);                            // reply 放完即结算+推进
  // golden 是每日末段:这一推必然跨天(第7天→第2周…第3周周一),
  // economy 的日餐费与跨周固定支出会一并入账,断言按实际账面精确核算(不放宽)。
  const cfg = c.Game.data.config;
  const autoCharges = cfg.MEAL_PER_DAY + cfg.MISC_PER_WEEK + cfg.FLEX_PER_WEEK;
  const allowanceIn = cfg.ALLOWANCE_WEEKS.indexOf(s.week) >= 0 ? cfg.ALLOWANCE : 0;
  assert.strictEqual(s.resources.money, m0 - 12 - autoCharges + allowanceIn);
  assert.strictEqual(s.flags.guilt_treat, true);
  assert.strictEqual(s.readNodes['sc-001'], true);
  assert.strictEqual(s.settledCount, 1);
});

test('ui: 已读事件再遇可快进(短卡 sc-007 第二次点击直落到底)', () => {
  const { c, api } = mountUI();
  const ui = c.document.getElementById('app');
  const s = api.state;
  s.courses = []; s.location = 'dorm'; s.week = 10; s.day = 1; s.slot = 3;  // sc-001 出窗,sc-007 once:false 常驻;须落在 golden 才挂得上
  s.readNodes['sc-007'] = true;
  s.flags.ui.speed = 'off';
  dom.findButton(ui, '推进本段').click();
  drainScene(c, ui);                                  // scene 也需点击推进(instant 一行一下)
  dom.findButton(ui, '笑两分钟,睡觉').click();
  drainScene(c, ui);
  assert.strictEqual(s.settledCount, 1);              // 快进路径同样走通并结算
});

test('ui: 上课段只有旁白,推进可用,翘课按钮禁用', () => {
  const { c, api } = mountUI();
  const ui = c.document.getElementById('app');
  api.state.courses = ['math'];                       // 周一 morning 有课
  api.render();                                       // 改完状态手动重渲染
  const skip = dom.findButton(ui, '翘课');
  assert.ok(skip && skip.disabled, '翘课按钮应禁用(D2)');
  dom.findButton(ui, '推进本段').click();
  assert.strictEqual(api.state.history[0].category, 'class');
});

test('ui: 点满一学期后显示结算文案且推进禁用', () => {
  const { c, api } = mountUI();
  const ui = c.document.getElementById('app');
  api.state.flags.ui.speed = 'off';
  let guard = 0;
  while (!api.state.ended && guard++ < 20000) {
    if (!c.Game.dialogue.done()) drainScene(c, ui);            // 台词先放完
    const anyCh = ui.descendants().filter(n => n.tag === 'button' &&
      (' ' + n.className + ' ').indexOf(' choice ') >= 0)[0];
    if (anyCh) { anyCh.click(); drainScene(c, ui); continue; } // 选了就演 reply 再推进
    const adv = dom.findButton(ui, '推进本段');
    if (!adv || adv.disabled) break;
    adv.click();
  }
  assert.ok(api.state.ended);
  assert.ok(dom.findNode(ui, '本学期结束'), '应有终局文案');
});

test('ui: 数值静默——正常界面(textContent 汇总)无 +/- 号与资源键名泄漏', () => {
  const { c, api } = mountUI();
  const ui = c.document.getElementById('app');
  const texts = ui.descendants().map(n => n._text).join('|');
  assert.strictEqual(texts.indexOf('+12'), -1);
  ['money', 'energy', 'fatigue', 'stress'].forEach(
    k => assert.strictEqual(texts.indexOf(k), -1, '泄漏资源键 ' + k));
});

test('ui: 已读事件 scene 整句立现(打字机路径不被触发)', () => {
  const { c, api } = mountUI();
  const ui = c.document.getElementById('app');
  const s = api.state;
  s.courses = []; s.location = 'dorm'; s.week = 10; s.day = 1; s.slot = 3;
  s.readNodes['sc-007'] = true;
  s.flags.ui.speed = 'mid';                        // 非 off：未读会进逐字态且无 timer 出字
  dom.findButton(ui, '推进本段').click();
  assert.ok(dom.findNode(ui, '睡前你刷了一会儿表白墙。'), '已读首句应整句立现');
  assert.ok(dom.findButton(ui, '下一句'), '不应显示"补全整句"(即不处于 typing 态)');
});

test('ui: 结算明细含事件增量——sc-001 场景事件钱-12 上明细(策划审计面)', () => {
  const { c, api } = mountUI();
  const ui = c.document.getElementById('app');
  const s = api.state;
  s.courses = []; s.location = 'dorm'; s.week = 2; s.day = 7; s.slot = 3;  // 同"事件插播"测试 setup
  s.flags.ui.speed = 'off';
  dom.findButton(ui, '推进本段').click();
  drainScene(c, ui);
  dom.findButton(ui, '点杯奶茶压一压').click();
  drainScene(c, ui);
  dom.findButton(ui, '结算明细').click();                                  // 打开 dev 面板
  const lines = ui.descendants()
    .filter(n => (' ' + n.className + ' ').indexOf(' dev-line ') >= 0)
    .map(n => n._text);
  const sceneLine = lines.filter(t => t.indexOf('sc-001') >= 0)[0];
  assert.ok(sceneLine, '结算明细应有 scene 事件条目(sc-001)');
  assert.ok(sceneLine.indexOf('事件') >= 0 && sceneLine.indexOf('钱-12') >= 0,
            '事件条目应带中文标签与增量: ' + sceneLine);
});

test('ui: 活体 state JSON 往返(flags.ui 经交互更新后仍可序列化)', () => {
  const { c, api } = mountUI();
  const ui = c.document.getElementById('app');
  dom.findButton(ui, '速度').click();              // cycleSpeed 交互改 flags.ui.speed
  const round = JSON.parse(JSON.stringify(api.state));   // stringify/parse 不抛即通过
  assert.strictEqual(round.flags.ui.speed, api.state.flags.ui.speed);  // 跨 realm 只比值(vm 上下文原型不同)
});

// Task 9: dev 抽屉存/读档按钮。修复环后 mountUI 已载 save.js+fakeStore:此处按钮走通也不炸。
test('ui: dev 抽屉存/读档按钮存在,在场存储下点击不炸(修复环后 mountUI 已接 fakeStore,走的是在场路径)', () => {
  const { c, api } = mountUI();
  const ui = c.document.getElementById('app');
  const toggle = dom.findButton(ui, '结算明细');
  if (toggle) toggle.click();
  api.render();
  assert.ok(dom.findButton(ui, '存档'), '缺存档按钮');
  assert.ok(dom.findButton(ui, '读档'), '缺读档按钮');
  dom.findButton(ui, '存档').click();      // vm 无 localStorage:软失败
  dom.findButton(ui, '读档').click();      // null → 不动作
  assert.ok(true);
});

// ---- Task 9 修复环第 1 轮 ----
// 引用保持钉测:存档→改活体 money→点读档→api.state 仍是挂载时同一引用、money 回滚、
// 读档后"推进本段"的 step 作用在同一对象上(history 增长)。
test('ui: 存→读档引用保持——api.state 同一对象、money 回滚、读档后 step 同对象生效', () => {
  const { c, api } = mountUI();
  const ui = c.document.getElementById('app');
  const st = api.state;
  st.courses = [];
  st.resources.money = 999;
  dom.findButton(ui, '结算明细').click();          // 开 dev 抽屉
  dom.findButton(ui, '存档').click();
  st.resources.money = 1;                          // 篡改活体账本
  dom.findButton(ui, '读档').click();
  assert.strictEqual(api.state, st, '读档后 Game.ui.state 必须仍是挂载时同一引用');
  assert.strictEqual(st.resources.money, 999, 'money 应回滚到存档值');
  const before = st.history.length;
  dom.findButton(ui, '图书馆主馆').click();
  dom.findButtonExact(ui, '自习').click();
  dom.findButton(ui, '推进本段').click();
  assert.strictEqual(st.history.length, before + 1, '读档后 step 应作用于同一对象');
  assert.strictEqual(api.state, st);
});

// scene 中读档的呈现态重置钉:旧事件选项必须被清空(防 afterPlay 残留双结算)。
test('ui: scene 中读档重置呈现态——旧事件选项清空,不再残留可点的 choice 按钮', () => {
  const { c, api } = mountUI();
  const ui = c.document.getElementById('app');
  const s = api.state;
  s.courses = []; s.location = 'dorm'; s.week = 2; s.day = 7; s.slot = 3;  // golden: sc-001
  s.flags.ui.speed = 'off';
  dom.findButton(ui, '结算明细').click();
  dom.findButton(ui, '存档').click();              // 存于进 scene 之前
  dom.findButton(ui, '推进本段').click();          // 命中 sc-001 → scene 态
  drainScene(c, ui);                               // 放完台词出选项
  assert.ok(dom.findButton(ui, '点杯奶茶压一压'), '前置: 应出 sc-001 选项');
  dom.findButton(ui, '读档').click();              // scene 中读档
  assert.ok(!dom.findButton(ui, '点杯奶茶压一压'), '读档后旧事件选项应被清空(phase 回 plan)');
});

// 灌回 flags 兜底钉:存档缺 flags(手造)→ 读档后速度按钮不抛、speed 回默认。
test('ui: 读档 flags 兜底——存档缺 flags 时读档后速度点击不抛且回默认速度', () => {
  const { c, api } = mountUI();
  const ui = c.document.getElementById('app');
  const st = api.state;
  st.courses = [];
  const saved = JSON.parse(JSON.stringify(st));
  delete saved.flags;                              // 模拟缺 flags 的旧档/外部档
  c.localStorage.setItem('ucls:save:v1',
    JSON.stringify({ version: c.Game.data.config.SAVE_VERSION, state: saved }));
  dom.findButton(ui, '结算明细').click();
  assert.doesNotThrow(() => dom.findButton(ui, '读档').click());
  assert.strictEqual(st.flags.ui.speed, c.Game.data.config.DEFAULT_TEXT_SPEED,
    'flags 缺失应兜底为默认打字速度');
  assert.doesNotThrow(() => dom.findButton(ui, '速度').click());
});

module.exports = { cases };
