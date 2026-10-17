// tests/sample-content.test.js — 守护 data/samples/ext-content-sample.js 这份「填表扩能范例」
// 目标口径点名要 2 个示范角色 + 3 个示范大学地点。范例若只是文档里的伪代码就会烂掉，
// 所以这里把它并进真引擎跑：checker 零错、假 DOM 真渲染、事件条件可满足、同种子复放不破。
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const dom = require('./fake-dom');
const smoke = require('./ui-smoke.test.js');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

const SAMPLE = 'data/samples/ext-content-sample.js';
const DATA_FILES = ['data/config.js','data/courses.js','data/locations.js','data/locNarration.js',
  'data/activities.js','data/npcs.js','data/tutorial.js','data/endings.js',
  'data/events/scripted.js','data/events/social.js','data/events/main.js','data/events/ambient.js'];
const ENGINE_FOR_CHECKER = ['js/clock.js','js/rules.js','js/effects.js','js/events.js',
  'js/endings.js','js/checker.js'];

function loadSampleInto(c) { DATA_FILES.forEach(f => H.load(c, f)); H.load(c, SAMPLE); }

test('范例: 不在正式装载链里——现网 41 地点/4 人物，locAssets 表仍空（范例不得偷偷上线）', () => {
  const m = smoke.mountUI({});
  const D = m.c.Game.data;
  assert.strictEqual(D.locations.length, 41, '现网地点数应为 41，实得 ' + D.locations.length);
  assert.strictEqual(D.npcs.length, 4);
  assert.strictEqual(D.locations.some(l => l.id === 'demo_garden'), false);
  // vm 宿主两realm：Game.data.locAssets 的原型与宿主 {} 不同源，deepStrictEqual 会因
  // 原型判等失败（本仓跨 realm 比值的既定形制=JSON.stringify）。
  assert.strictEqual(JSON.stringify(D.locAssets), '{}', '现网 locAssets 未被范例污染');
  assert.strictEqual(D.scripted.some(e => e.id === 'demo-poet-001'), false);
});

test('范例: 自身形制完备（2 角色 / 3 地点 / 剧情+氛围 / 每地 4 段抵达旁白）', () => {
  const c = H.makeContext();
  loadSampleInto(c);
  const S = c.Game.data.contentSample;
  assert.strictEqual(S.npcs.length, 2, '目标要求 2 个示范角色');
  assert.strictEqual(S.locations.length, 3, '目标要求 3 个示范大学地点');
  assert.ok(S.scripted.length >= 1 && S.ambient.length >= 2, '专属剧情 + 日常事件都要有');
  S.locations.forEach(l => {
    assert.ok(S.locAssets[l.id], l.id + ' 须在 locAssets 里有视觉绑定');
    assert.deepStrictEqual(Object.keys(S.locNarration[l.id]).sort(),
      ['evening_class', 'golden', 'midday', 'morning'], l.id + ' 抵达旁白须配满 4 段');
    assert.ok(Array.isArray(l.openSlots) && l.openSlots.length >= 1, l.id + ' 须有开放时段');
    assert.ok(['in', 'out'].indexOf(l.campus) >= 0, l.id + ' campus 只能是 in/out');
  });
  // 出没表：每行 ≥2 候选，且引用的地点在「现网 ∪ 范例」全域里存在
  const locIds = {};
  c.Game.data.locations.forEach(l => { locIds[l.id] = 1; });
  S.locations.forEach(l => { locIds[l.id] = 1; });
  S.npcs.forEach(n => {
    Object.keys(n.schedule).forEach(k => {
      const row = n.schedule[k];
      assert.ok(row.length >= 2, n.id + ' 出没表 ' + k + ' 行候选不足 2');
      row.forEach(e => assert.ok(locIds[e.loc], n.id + ' 出没表引用不存在的地点 ' + e.loc));
    });
    assert.ok(S.npcAssets[n.id] && S.npcAssets[n.id].stem, n.id + ' 须有立绘绑定');
  });
  assert.strictEqual(S.npcs.length, Object.keys(S.npcAssets).length);
});

test('范例: 并进引擎后 checker 零 error 零 warning（范例本身过内容体检台）', () => {
  const c = H.makeContext();
  loadSampleInto(c);
  ENGINE_FOR_CHECKER.forEach(f => H.load(c, f));
  assert.strictEqual(c.Game.data.contentSample.install(), true, '前置：install 应返回并入成功');
  const locs = {}, acts = {};
  c.Game.data.locations.forEach(l => { locs[l.id] = l; });
  c.Game.data.activities.forEach(a => { acts[a.id] = a; });
  const pool = c.Game.events.pool();
  assert.ok(pool.some(e => e.id === 'demo-poet-001'), '范例剧情须进池（events.pool 四桶拼接自动扫到）');
  assert.ok(pool.some(e => e.id === 'demo-amb-garden-golden'), '范例氛围须进池');
  const r = c.Game.checker.checkAll(pool, { locations: locs, activities: acts, events: pool,
    courses: c.Game.data.courses, endings: c.Game.data.endings, npcs: c.Game.data.npcs });
  // checkAll 返回 error 数组本身，warnings 挂在它的 .warnings 属性上（JSON 往返不污染 error 断言）；
  // 两者都是 vm realm 里 new 的数组，跨 realm 原型不同源 ⇒ deepStrictEqual 会比原型失败，
  // 故本仓口径一律 JSON.stringify 比值。
  assert.strictEqual(JSON.stringify(r.warnings), '[]',
    '范例不得留 warning：' + JSON.stringify(r.warnings));
  assert.strictEqual(JSON.stringify(r), '[]',
    '范例须过 checker：' + JSON.stringify(r));
});

test('范例: 演出表写坏会被 checker 拦下（bad-cam-value / unregistered-voice 两码咬合钉）', () => {
  // 审后重要#3：cams/voices 的失效模式是「静默不推拉/静默丢声」——填表人写错取值或忘了
  // 在 config.AUDIO.voice 登记键名时，游戏照常跑、什么都不报。故此处不仅钉范例自身合规，
  // 还钉两条红样：故意写坏必须报错，改回合规必须零 error（防两码退化成永不命中的死闸）。
  const c = H.makeContext();
  loadSampleInto(c);
  ENGINE_FOR_CHECKER.forEach(f => H.load(c, f));
  c.Game.data.contentSample.install();
  const world = () => {
    const locs = {}, acts = {};
    c.Game.data.locations.forEach(l => { locs[l.id] = l; });
    c.Game.data.activities.forEach(a => { acts[a.id] = a; });
    return { locations: locs, activities: acts, events: c.Game.events.pool(),
      courses: c.Game.data.courses, endings: c.Game.data.endings, npcs: c.Game.data.npcs };
  };
  const run = () => {
    const pool = c.Game.events.pool();
    return c.Game.checker.checkAll(pool, world()).map(e => e.code + '|' + e.id);
  };
  const ev = c.Game.data.scripted.filter(e => e.id === 'demo-poet-001')[0];
  assert.ok(run().length === 0, '前置：合规范例应零违规，实得 ' + JSON.stringify(run()));
  ev.scene.cams = ['zoom', null];                       // 合法取值只有 in/out
  assert.ok(run().indexOf('bad-cam-value|demo-poet-001') >= 0, 'cams 写错取值须记 bad-cam-value');
  ev.scene.cams = ['in', 'out'];
  assert.strictEqual(run().length, 0, '改回 in/out 即零违规（闸不得长红）');
  ev.scene.voices = ['v-not-registered'];
  assert.ok(run().indexOf('unregistered-voice|demo-poet-001') >= 0,
    '配音键未在 config.AUDIO.voice 登记须记 unregistered-voice');
  ev.choices[0].reply.voices = ['v-also-missing'];     // reply 面同款闸
  ev.scene.voices = ['v-demo-poet-hello'];             // 已登记键（值留空=素材未到位）须放行
  assert.ok(run().indexOf('unregistered-voice|demo-poet-001') >= 0, 'reply.voices 同闸');
  delete ev.choices[0].reply.voices;
  assert.strictEqual(run().length, 0, '还原后零违规');
});

test('范例: 事件 when 真能满足（不是永不可达的漂亮死数据）', () => {
  const c = H.makeContext();
  loadSampleInto(c);
  ['js/state.js','js/clock.js','js/rules.js','js/effects.js','js/events.js','js/endings.js'].forEach(f => H.load(c, f));
  c.Game.data.contentSample.install();
  const ev = c.Game.events.pool().filter(e => e.id === 'demo-poet-001')[0];
  const s = c.Game.state.createInitialState(1);
  s.location = 'demo_garden'; s.week = 6; s.slot = 1;      // midday
  s.npcRelations.npc_poet = { affection: 6, stage: 1 };
  assert.strictEqual(c.Game.rules.evalWhen(ev.when, s, 'midday').ok, true,
    'when 判定应通过：' + JSON.stringify(c.Game.rules.evalWhen(ev.when, s, 'midday').reasons));
  s.npcRelations.npc_poet.affection = 3;
  assert.strictEqual(c.Game.rules.evalWhen(ev.when, s, 'midday').ok, false, '好感不够应拦下');
});

function mountWithSample() {
  const c = H.makeContext();
  const doc = dom.makeDom();
  c.document = doc;
  c.localStorage = { _m: { 'ucls:tutorial': 'done' },
    getItem(k) { return k in this._m ? this._m[k] : null; },
    setItem(k, v) { this._m[k] = String(v); }, removeItem(k) { delete this._m[k]; } };
  const files = smoke.UI_FILES.slice();
  // smoke.UI_FILES 是「最小可挂载面」（为了既有一切走查钉跑得动，不含 ambient/main/locNarration）。
  // 范例要往 D.ambient 推条目、抵达旁白要进 D.locNarration ⇒ 这里按 index.html 的生产口径补齐，
  // 让「并进范例」等价于「真把内容写进 data 文件」，而不是给 install() 开后门容错。
  ['data/locNarration.js', 'data/events/ambient.js'].forEach(f => {
    if (files.indexOf(f) >= 0) return;
    files.splice(files.indexOf('data/events/scripted.js') + 1, 0, f);
  });
  files.forEach(f => {
    // 范例须在 js/ui.js 装载前并进 Game.data：ui.js 的模块级查表面（NPC_NAME）在那一刻定格，
    // 与生产装载序（data 先于 js）同口径 ⇒ 这里的「新人物」等同于真写进 data/npcs.js。
    if (f === 'js/ui.js') { H.load(c, SAMPLE); c.Game.data.contentSample.install(); }
    H.load(c, f);
  });
  const state = c.Game.state.createInitialState(5);
  state.flags.ui = { speed: c.Game.data.config.DEFAULT_TEXT_SPEED };
  state.enrolled = true; state.courses = ['math'];
  return { c, ui: doc.getElementById('app'), state, mount: () => c.Game.ui.mount(state) };
}

test('范例: 并进后大地图直接长出 3 枚新药丸，贴图与坐标全走 locAssets（零改 js）', () => {
  const m = mountWithSample(), c = m.c, ui = m.ui;
  m.state.location = 'dorm';
  c.Game.ui.mount(m.state);
  const pill = name => ui.descendants().filter(n =>
    n.className.split(' ').indexOf('loc') >= 0 && n._text === name)[0];
  const garden = pill('蔷薇园'), obs = pill('天文台');
  assert.ok(garden && obs, '校内两张底图上应长出「蔷薇园」「天文台」');
  assert.strictEqual(garden.style.left, '56%');
  assert.strictEqual(garden.style.top, '26%');
  assert.ok(/bg-park\.png/.test(garden.style.backgroundImage),
    '贴图应跟 locAssets 走，实得 ' + garden.style.backgroundImage);
  assert.ok(!pill('老巷糖水铺'), '校外地点在校内视图应互斥不画（P3h 双视图不变式）');
  dom.findButton(ui, '出校门').click();
  assert.ok(pill('老巷糖水铺'), '切到城市视图后糖水铺应出现');
  assert.strictEqual(pill('老巷糖水铺').style.left, '64%');
});

test('范例: 新 NPC 上名牌与立绘（npcAssets 生效），沈语走现有差分文件', () => {
  const m = mountWithSample(), c = m.c, ui = m.ui;
  m.state.location = 'demo_garden';
  c.Game.ui.mount(m.state);
  c.Game.ui.__test.renderSceneFor({ id: 'demo-poet-001',
    scene: { lines: ['她笑了一下。'], npc: 'npc_poet', portrait: 'happy' }, choices: [] });
  const name = ui.descendants().filter(n => /(^|\s)scene-name(\s|$)/.test(n.className))[0];
  assert.strictEqual(name._text, '沈语', '名牌文本取自 data 面 name');
  assert.ok(/spk-npc_poet/.test(name.className), '名牌配色类按 id 挂（CSS 无专项色则走兜底）');
  const por = ui.descendants().filter(n => /(^|\s)scene-portrait(\s|$)/.test(n.className))[0];
  assert.strictEqual(por.src, 'assets/img/portrait/p-senior-happy.png',
    '立绘 = stem × moods[表情]，范例借现有差分 ⇒ 缺文件风险为零');
});

test('范例: 并进后同种子整局仍逐字节复放、末账不动（加内容不等于改引擎）', () => {
  function run() {
    const c = H.makeContext();
    DATA_FILES.forEach(f => H.load(c, f));
    H.load(c, SAMPLE);
    ['js/state.js','js/rng.js','js/clock.js','js/content.js','js/schedule.js','js/map.js',
     'js/economy.js','js/fatigue.js','js/activities.js','js/dialogue.js','js/rules.js',
     'js/effects.js','js/events.js','js/scenes.js','js/enrollment.js','js/exams.js',
     'js/intel.js','js/save.js','js/main.js'].forEach(f => H.load(c, f));
    c.Game.data.contentSample.install();
    return JSON.stringify(c.Game.main.runHeadless(2026));
  }
  const a = run(), b = run();
  assert.strictEqual(a, b, '同 seed 两次全等 ⇒ 范例内容不引入分叉');
  const st = JSON.parse(a);
  assert.strictEqual(st.resources.money, 1684, 'headless 不吃事件 ⇒ 末账仍是既有钉的 1684');
  assert.strictEqual(st.expectation, 60);
});

module.exports = { cases };
