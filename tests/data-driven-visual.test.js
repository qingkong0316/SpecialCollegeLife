// tests/data-driven-visual.test.js — §4 填表扩能实证：新地点/新 NPC 的视觉绑定只改数据面
// 证明三件事：① 内置兜底表未回归（既有 41 地点/NPC 与重构前逐字同）；② 数据表覆写生效；
// ③ 表里没有的条目走优雅兜底不抛。js/ui.js 在本波之后不再需要为新内容加行。
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const dom = require('./fake-dom');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

const UI_FILES = ['data/config.js','data/courses.js','data/locations.js','data/activities.js',
  'data/events/scripted.js','data/npcs.js','data/tutorial.js','js/state.js','js/rng.js','js/clock.js','js/content.js',
  'js/schedule.js','js/map.js','js/economy.js','js/fatigue.js','js/activities.js',
  'js/dialogue.js','js/rules.js','js/effects.js','js/events.js','js/scenes.js',
  'js/enrollment.js','js/exams.js','js/intel.js','js/save.js','js/tutorial.js','js/main.js','js/ui.js'];

function store(init) {
  const m = Object.assign({ 'ucls:tutorial': 'done' }, init || {});
  return { getItem: k => (k in m ? m[k] : null),
           setItem: (k, v) => { m[k] = String(v); },
           removeItem: k => { delete m[k]; }, _dump: m };
}
// inject(c) 在 data 全部装载完、js/ui.js 装载前跑：ui.js 的模块级查表面（NPC_NAME）在那一刻定格，
// 与生产装载序（index.html 先 data 后 js）同口径 ⇒ 这里注入的新 NPC 与「新写进 npcs.js 的玩家」等价。
function mountByTable(inject) {
  const c = H.makeContext();
  const doc = dom.makeDom();
  c.document = doc; c.localStorage = store();
  UI_FILES.forEach(f => {
    if (f === 'js/ui.js' && inject) inject(c);
    H.load(c, f);
  });
  const state = c.Game.state.createInitialState(5);
  state.flags.ui = { speed: c.Game.data.config.DEFAULT_TEXT_SPEED };
  state.enrolled = true; state.courses = ['math']; state.location = 'dorm';
  c.Game.ui.mount(state);
  return { c, ui: doc.getElementById('app'), api: c.Game.ui, state: state };
}
function pill(ui, name) {
  return ui.descendants().filter(n =>
    n.className.split(' ').indexOf('loc') >= 0 && n._text === name)[0];
}

test('填表扩能: 数据表为空时走内置兜底（既有地点的药丸图与坐标一字未变）', () => {
  const { ui } = mountByTable(null);
  const p = pill(ui, '宿舍楼');
  assert.ok(p, '前置：地图应有「宿舍」药丸');
  assert.strictEqual(p.style.left, '10%', 'LOC_POS.dorm 兜底 x=10');
  assert.strictEqual(p.style.top, '12%');
  assert.ok(/bg-dorm\.png/.test(p.style.backgroundImage), 'LOC_BG.dorm 兜底，实得 ' + p.style.backgroundImage);
});

test('填表扩能: locAssets 覆写既有地点的背景与地图坐标（舞台/药丸/详情弹窗三处同源）', () => {
  const { c, ui, api, state } = mountByTable(cc => {
    cc.Game.data.locAssets = { dorm: { bg: 'bg-dorm-alt', x: 44, y: 66 } };
  });
  const p = pill(ui, '宿舍楼');
  assert.strictEqual(p.style.left, '44%'); assert.strictEqual(p.style.top, '66%');
  assert.ok(/bg-dorm-alt\.png/.test(p.style.backgroundImage), '药丸贴图应跟表走');
  p.click();                                            // 点地点=开详情弹窗
  const card = ui.descendants().filter(n => /(^|\s)loc-card-scene(\s|$)/.test(n.className))[0];
  assert.ok(/bg-dorm-alt\.png/.test(card.style.backgroundImage), '详情弹窗场景图应跟表走');
  assert.strictEqual(state.location, 'dorm', '本走查不该移动玩家（点地点只开弹窗）');
  api.__test.closeAllOverlays();
  api.__test.renderSceneFor({ id: 'zz-table', scene: { lines: ['在天台吹风。'] }, choices: [] });
  const bg = ui.descendants().filter(n => /(^|\s)scene-bg(\s|$)/.test(n.className))[0];
  assert.ok(/bg-dorm-alt\.png/.test(bg.style.backgroundImage), 'ADV 舞台背景应跟表走，实得 ' + bg.style.backgroundImage);
});

test('填表扩能: 只往数据面追加一条地点，地图即出现该地点（零改 js）', () => {
  const { c, ui } = mountByTable(cc => {
    cc.Game.data.locations.push({ id: 'rooftop', name: '天台', region: '教学区', campus: 'in',
      travelSegmentsFromDorm: 1, openSlots: ['golden'], unlockedActions: [] });
    cc.Game.data.locAssets = { rooftop: { bg: 'bg-rooftop', x: 77, y: 23 } };
  });
  const p = pill(ui, '天台');
  assert.ok(p, '新地点应直接上屏（js/ui.js 未改一行）');
  assert.strictEqual(p.style.left, '77%'); assert.strictEqual(p.style.top, '23%');
  assert.ok(/bg-rooftop\.png/.test(p.style.backgroundImage));
  assert.ok(/far/.test(p.className), '非可达时段应标 far（可达性仍由 G.map 判，数据面不越权）');
});

test('填表扩能: 新地点不填 locAssets ⇒ 兜底图 + 兜底坐标，不抛', () => {
  const { ui } = mountByTable(cc => {
    cc.Game.data.locations.push({ id: 'noassets', name: '无表地点', region: '教学区', campus: 'in',
      travelSegmentsFromDorm: 1, openSlots: ['golden'], unlockedActions: [] });
  });
  const p = pill(ui, '无表地点');
  assert.ok(p, '前置：新地点上屏');
  assert.strictEqual(p.style.left, '5%'); assert.strictEqual(p.style.top, '90%');
  assert.ok(/bg-campus-gate\.png/.test(p.style.backgroundImage), '未知地点应走兜底背景');
});

test('填表扩能: npcAssets 定立新 NPC 的立绘差分，名牌走 data 面（零改 js）', () => {
  const { c, ui, api } = mountByTable(cc => {
    cc.Game.data.npcs.push({ id: 'npc_rookie', name: '新同学', archetype: '示范',
      source: 'academic', romance: false, schedule: {} });
    cc.Game.data.npcAssets = { npc_rookie: { stem: 'p-rookie',
      moods: { neutral: 'neutral', happy: 'smile', worried: 'neutral', angry: 'neutral' } } };
  });
  api.__test.renderSceneFor({ id: 'zz-npc',
    scene: { lines: ['你好，我是新来的。'], npc: 'npc_rookie', portrait: 'happy' }, choices: [] });
  const name = ui.descendants().filter(n => /(^|\s)scene-name(\s|$)/.test(n.className))[0];
  assert.strictEqual(name._text, '新同学', '名牌文本来自 data/npcs.js 的 name');
  assert.ok(/spk-npc_rookie/.test(name.className), '名牌配色 class 按 id 挂，CSS 未单列时走兜底色');
  const por = ui.descendants().filter(n => /(^|\s)scene-portrait(\s|$)/.test(n.className))[0];
  assert.strictEqual(por.src, 'assets/img/portrait/p-rookie-smile.png',
    'stem × moods[表情] 拼差分文件，实得 ' + por.src);
});

test('填表扩能: npcAssets 缺表情映射落 neutral，缺整条表则舞台无立绘但不抛', () => {
  const { ui, api } = mountByTable(cc => {
    cc.Game.data.npcs.push({ id: 'npc_partial', name: '半表同学', archetype: '示范',
      source: 'academic', romance: false, schedule: {} });
    cc.Game.data.npcAssets = { npc_partial: { stem: 'p-half', moods: { happy: 'grin' } } };
  });
  api.__test.renderSceneFor({ id: 'zz-p1',
    scene: { lines: ['…'], npc: 'npc_partial', portrait: 'angry' }, choices: [] });
  let por = ui.descendants().filter(n => /(^|\s)scene-portrait(\s|$)/.test(n.className))[0];
  assert.strictEqual(por.src, 'assets/img/portrait/p-half-neutral.png', '未映射的表情应落 neutral');
  api.__test.renderSceneFor({ id: 'zz-p2',
    scene: { lines: ['…'], npc: 'npc_nobody', portrait: 'happy' }, choices: [] });
  por = ui.descendants().filter(n => /(^|\s)scene-portrait(\s|$)/.test(n.className))[0];
  assert.ok(/(^|\s)off(\s|$)/.test(por.className), '无立绘绑定的 NPC ⇒ 立绘位隐藏（名牌文本仍可无，台词照演）');
});

test('填表扩能: 老 NPC 不带 npcAssets 时走内置兜底表（p-senior 差分路径不变）', () => {
  const { ui, api } = mountByTable(null);
  api.__test.renderSceneFor({ id: 'zz-old',
    scene: { lines: ['…'], npc: 'npc_lin', portrait: 'worried' }, choices: [] });
  const por = ui.descendants().filter(n => /(^|\s)scene-portrait(\s|$)/.test(n.className))[0];
  assert.strictEqual(por.src, 'assets/img/portrait/p-senior-worried.png',
    'NPC_PORTRAIT/NPC_MOODS 兜底未回归（重构零视觉变化）');
});

module.exports = { cases };
