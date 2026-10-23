// tests/map-tools.test.js — UX 波（二）地图搜索 + 最近去过
// 口径：.map-tools 是 #app 的常驻节点（排在 .map-grid 之前、不在地图内）——过滤只重画
// .map-locs，输入框节点/value/焦点不重建。搜索/最近列表纯呈现：零写 state、零 rng；
// 'ucls:recent' 只在本机写（抵达时记一笔），坏档/无存储软失败。
// 本装载清单不含 data/locNarration.js ⇒ arriveAt 无旁白，直接回 plan（验「手动移动」）。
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
const UI_FILES = ['data/config.js', 'data/courses.js', 'data/locations.js', 'data/activities.js',
  'data/events/scripted.js', 'data/npcs.js', 'data/case.js', 'data/skills.js', 'data/tutorial.js',
  'data/endings.js',
  'js/state.js', 'js/rng.js', 'js/clock.js', 'js/content.js',
  'js/schedule.js', 'js/map.js', 'js/economy.js', 'js/fatigue.js', 'js/activities.js',
  'js/dialogue.js', 'js/rules.js', 'js/effects.js', 'js/case.js', 'js/skills.js', 'js/events.js',
  'js/scenes.js', 'js/enrollment.js', 'js/exams.js', 'js/social.js', 'js/intel.js',
  'js/appointments.js', 'js/save.js', 'js/tutorial.js', 'js/endings.js', 'js/main.js', 'js/ui.js'];

function makeEnv(opts) {
  opts = opts || {};
  const c = H.makeContext();
  const doc = dom.makeDom();
  c.document = doc;
  c.localStorage = fakeStore();
  c.localStorage.setItem('ucls:tutorial', 'done');
  if (opts.recent !== undefined) {
    c.localStorage.setItem('ucls:recent',
      typeof opts.recent === 'string' ? opts.recent : JSON.stringify(opts.recent));
  }
  if (opts.noStore) delete c.localStorage;
  UI_FILES.forEach(f => H.load(c, f));
  return { c, doc };
}
function mountState(env, seed, opts) {
  opts = opts || {};
  const state = env.c.Game.state.createInitialState(seed);
  state.flags.ui = { speed: env.c.Game.data.config.DEFAULT_TEXT_SPEED };
  state.enrolled = opts.enrolled !== false;
  state.courses = [];
  env.c.Game.ui.mount(state);
  return { state, api: env.c.Game.ui, ui: () => env.doc.getElementById('app') };
}
function byClass(root, cls) {
  const re = new RegExp('(^|\\s)' + cls + '(\\s|$)');
  return root.descendants().filter(n => re.test(n.className));
}
function isOff(node) { return !!node && /(^|\s)off(\s|$)/.test(node.className); }
function mapToolsOf(ui) { return byClass(ui, 'map-tools')[0] || null; }
function mapGridOf(ui) { return byClass(ui, 'map-grid')[0] || null; }
function searchInput(ui) {
  return byClass(ui, 'map-search').find(n => n.tag === 'input') || null;
}
function locPills(ui) {
  return byClass(ui, 'loc').filter(n => n.tag === 'button');
}
function locPill(ui, name) {
  return locPills(ui).find(n => n._text === name) || null;
}
function typeQuery(ui, text) {
  const input = searchInput(ui);
  assert.ok(input, '缺少搜索框 .map-search');
  input.value = text;
  (input.listeners.input || []).forEach(fn => fn({ type: 'input', target: input }));
  return input;
}
function clearBtn(ui) {
  return byClass(ui, 'map-search-clear').find(n => n.tag === 'button') || null;
}
function recentPills(ui) {
  return byClass(ui, 'recent-pill').filter(n => n.tag === 'button');
}
function recentNames(ui) { return recentPills(ui).map(n => n._text); }
function recentEmpty(ui) {
  const n = byClass(ui, 'map-recent-empty')[0];
  return n ? n._text : null;
}
function recentStored(env) {
  const raw = env.c.localStorage._dump['ucls:recent'];
  return raw ? JSON.parse(raw) : null;
}

// 6. 计划相出现搜索条；输入「图」筛当前视图 pill（名称/区域），清空复原；无命中出 .map-empty。
test('地图搜索：计划相有搜索条；「图」筛 pill、图书馆主馆保留；清空复原；无命中出 .map-empty', () => {
  const env = makeEnv();
  const m = mountState(env, 1);
  const ui = m.ui();
  const tools = mapToolsOf(ui);
  assert.ok(tools, '缺 .map-tools 常驻工具条');
  assert.ok(!isOff(tools), '计划相工具条应可见');
  const input = searchInput(ui);
  assert.ok(input, '缺 input.map-search');
  assert.strictEqual(input.getAttribute('placeholder'), '搜地点 / 区域', '搜索框提示文案');
  assert.strictEqual(input.type, 'search', 'type=search（假 DOM 容忍）');
  assert.ok(clearBtn(ui), '缺 button.map-search-clear');
  assert.ok(dom.findNode(tools, '最近去过'), '最近行须有「最近去过」标签');
  const before = locPills(ui).length;
  assert.ok(before >= 20, '前置：校园视图应有一批地点 pill，实得 ' + before);
  typeQuery(ui, '图');
  assert.ok(locPills(ui).length < before, '搜索后 pill 数应减少');
  assert.ok(locPill(ui, '图书馆主馆'), '「图书馆主馆」含「图」须保留');
  assert.strictEqual(byClass(ui, 'map-empty').length, 0, '有命中不出空态');
  clearBtn(ui).click();
  assert.strictEqual(locPills(ui).length, before, '清空后恢复原 pill 数');
  assert.strictEqual(searchInput(ui).value, '', '清空须同时清输入框值');
  typeQuery(ui, '不存在的地点');
  assert.strictEqual(locPills(ui).length, 0, '无命中时 pill 清空');
  const empty = byClass(ui, 'map-empty')[0];
  assert.ok(empty && empty._text.indexOf('没有匹配的地点（试试切换视图或清空）') >= 0,
    '无命中须出 .map-empty 提示');
});

// 7. 过滤只走 renderMap：输入框仍是同一节点、value 保留（真浏览器即焦点不丢）。
test('地图搜索：过滤不重建输入框——同一节点、value 保留、监听未重复', () => {
  const env = makeEnv();
  const m = mountState(env, 2);
  const input = searchInput(m.ui());
  const parent = input.parent;
  const listenerCount = (input.listeners.input || []).length;
  typeQuery(m.ui(), '图');
  const after = searchInput(m.ui());
  assert.strictEqual(after, input, '过滤后输入框须仍是同一节点（焦点不被抢）');
  assert.strictEqual(after.value, '图', '过滤后 value 保留');
  assert.strictEqual(after.parent, parent, '输入框不换父节点');
  assert.strictEqual((after.listeners.input || []).length, listenerCount,
    '重画地图不得重复挂 input 监听');
  typeQuery(m.ui(), '图馆');   // 连续输入仍走同一节点
  assert.strictEqual(searchInput(m.ui()), input, '连续输入仍是同一节点');
});

// 8. arriveAt 记最近：去重置顶、封顶 5、落盘 'ucls:recent'；重挂回灌。
test('最近去过：arriveAt 去重置顶并封顶 5、落盘 ucls:recent；重挂后按新到旧回灌', () => {
  const env = makeEnv();
  const m = mountState(env, 3);
  ['lib', 'gym', 'lib', 'canteen1', 'field', 'lake', 'court']
    .forEach(id => m.api.__test.arriveAt(id));
  assert.deepStrictEqual(recentStored(env), ['court', 'lake', 'field', 'canteen1', 'lib'],
    '最新在前、去重、封顶 5');
  assert.strictEqual(new Set(recentStored(env)).size, 5, '最近表不得有重复地点');
  // 重挂同 seed：最近表从本机存储回灌，pill 文案=地点名。
  const m2 = mountState(env, 3);
  assert.deepStrictEqual(recentNames(m2.ui()),
    ['篮球场', '校内湖/草坪', '操场', '一食堂', '图书馆主馆'], '重挂后最近去过按存储回显');
});

// 9. 点最近 pill 即手动移动（到达 plan、无旁白装载）；同时置顶重排并落盘。
test('最近去过：点 pill 即移动（无旁白直接回 plan）、重排置顶并落盘', () => {
  const env = makeEnv();
  const m = mountState(env, 4);
  m.api.__test.arriveAt('lib');
  m.api.__test.arriveAt('gym');
  assert.deepStrictEqual(recentNames(m.ui()), ['体育馆', '图书馆主馆'], '前置顺序（新→旧）');
  const s = m.api.state;
  const pill = recentPills(m.ui()).find(n => n._text === '图书馆主馆');
  assert.ok(pill, '缺历史地点 pill');
  pill.click();
  assert.strictEqual(s.location, 'lib', '点 pill 应把玩家移动到该地点');
  assert.strictEqual(m.api.__test.getPhase(), 'plan', '测试装载无抵达旁白 ⇒ 直接回 plan');
  assert.deepStrictEqual(recentNames(m.ui()), ['图书馆主馆', '体育馆'], '点过即置顶');
  assert.deepStrictEqual(recentStored(env), ['lib', 'gym'], '置顶结果落盘');
});

// 10. 坏 JSON / 无 localStorage 软失败：工具条照常、最近表当空、抵达后仍可显示。
test('最近去过：坏 JSON 与无 localStorage 均软失败，工具条照常且抵达后仍可显示', () => {
  const bad = makeEnv({ recent: '{oops' });
  const m = mountState(bad, 5);
  assert.ok(mapToolsOf(m.ui()), '坏档下工具条仍渲染');
  assert.strictEqual(recentPills(m.ui()).length, 0, '坏档视同空表');
  assert.strictEqual(recentEmpty(m.ui()), '还没有去过别处', '空表文案');
  m.api.__test.arriveAt('lib');
  assert.deepStrictEqual(recentNames(m.ui()), ['图书馆主馆'], '坏档后新抵达可正常记录');
  assert.deepStrictEqual(recentStored(bad), ['lib'], '坏档被一次合法写入覆盖');
  // 无 localStorage：mount/搜索/抵达全程不抛，最近表活在闭包里。
  const bare = makeEnv({ noStore: true });
  const m3 = mountState(bare, 6);
  assert.ok(mapToolsOf(m3.ui()), '无存储下工具条仍渲染');
  typeQuery(m3.ui(), '图');
  assert.strictEqual(locPills(m3.ui()).length, 1, '无存储下搜索照常');
  m3.api.__test.arriveAt('gym');
  assert.deepStrictEqual(recentNames(m3.ui()), ['体育馆'], '无存储下最近表仍在闭包内上屏');
});

// 11. 相位显隐：plan 可见；scene/enroll/ended 隐藏；搜索/清空零写 state、零 rng。
test('地图工具条随相显隐：plan 可见、scene/enroll/ended 隐藏；搜索清空零 state 零 rng', () => {
  const env = makeEnv();
  const m = mountState(env, 7);
  assert.ok(!isOff(mapToolsOf(m.ui())), 'plan 相工具条可见');
  const s = m.api.state;
  const before = JSON.stringify(s), rc = s.rngCounter;
  typeQuery(m.ui(), '图');
  clearBtn(m.ui()).click();
  assert.strictEqual(JSON.stringify(s), before, '搜索/清空不得写 state');
  assert.strictEqual(s.rngCounter, rc, '搜索/清空零抽样');
  // scene 相
  m.api.__test.renderSceneFor({
    id: 'ev-map-tools', scene: { lines: ['测试一句。'], npc: null }, choices: []
  });
  assert.ok(isOff(mapToolsOf(m.ui())), 'scene 相工具条隐藏');
  // ended
  s.ended = true;
  m.api.render();
  assert.ok(isOff(mapToolsOf(m.ui())), 'ended 相工具条隐藏');
  // enroll
  const m2 = mountState(env, 8, { enrolled: false });
  assert.ok(isOff(mapToolsOf(m2.ui())), 'enroll 相工具条隐藏');
});

// 12. 结构/CSS 契约：工具条在 #app 且紧挨 .map-grid 之前、不在地图内；ui-hidden 清单含它；
//     新类齐全、≥44px、本段零新色值；地图原有 26 枚校园 pill 不受影响。
test('地图工具条结构与 CSS：在 #app 内紧邻地图之前、ui-hidden 清单、44px、零新色值', () => {
  const env = makeEnv();
  const m = mountState(env, 9);
  const ui = m.ui();
  const tools = mapToolsOf(ui);
  const grid = mapGridOf(ui);
  assert.strictEqual(ui.children.indexOf(tools) + 1, ui.children.indexOf(grid),
    '.map-tools 须紧挨 .map-grid 之前（#app 子节点序）');
  let p = tools.parent;
  assert.strictEqual(p.id, 'app', '工具条须直接挂 #app（不进 #app 之外的浮层）');
  assert.ok(!tools.descendants().some(n => n === grid), '地图不得嵌进工具条');
  assert.strictEqual(locPills(ui).length, 26, '校园视图 26 地点 pill 原样保留');
  assert.ok(dom.findButtonExact(grid, '出校门 →'), '地图出校门钮仍在');
  const css = fs.readFileSync(path.join(H.ROOT, 'styles/ui.css'), 'utf8');
  ['.map-tools', '.map-search', '.map-search-clear', '.map-recent', '.map-recent-label',
   '.recent-pill', '.map-empty', '.plan-tools', '.plan-tool-hint']
    .forEach(sel => assert.ok(css.indexOf(sel) >= 0, '缺选择器 ' + sel));
  const hide = /body\.ui-hidden [^{]*\{[^}]*visibility: hidden/.exec(css);
  assert.ok(hide, '缺 body.ui-hidden 隐藏清单规则');
  assert.ok(hide[0].indexOf('.ui-hidden .map-tools') >= 0, 'ui-hidden 清单须含 .map-tools');
  assert.ok(/input\.map-search\s*\{[^}]*min-height:\s*44px/.test(css), '搜索框 ≥44px');
  assert.ok(/button\.map-search-clear\s*\{[^}]*min-height:\s*44px/.test(css), '清空钮 ≥44px');
  assert.ok(/button\.recent-pill\s*\{[^}]*min-height:\s*44px/.test(css), '最近 pill ≥44px');
  assert.ok(/\.plan-tools button\s*\{[^}]*min-height:\s*44px/.test(css), '计划工具钮 ≥44px');
  const at = css.indexOf('UX 波（二）：地图搜索');
  assert.ok(at >= 0, '缺 UX 波（二）样式段');
  const tail = css.slice(at);
  assert.ok(!/#[0-9a-fA-F]{3,6}|rgba?\(/.test(tail), '本段不得引入新色值（只许 token）');
});

module.exports = { cases };
