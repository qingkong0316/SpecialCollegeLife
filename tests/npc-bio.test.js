// tests/npc-bio.test.js — 人物志档案：无剧透简介常显 / 故事简介按阶段或关键事件解锁。
// 口径：docs/NPC人物与故事线-2026-10-23.md（简介 [无剧透]，故事 [剧透]）；
// 铁律：档案只读 state、零 rng；故事文本在未解锁/未展开时不得进入 DOM（防开局剧透）。
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const dom = require('./fake-dom');
const cases = [];
function test(name, fn) { cases.push([name, fn]); }

const UI_FILES = ['data/config.js', 'data/courses.js', 'data/locations.js', 'data/activities.js',
  'data/events/scripted.js', 'data/npcs.js', 'data/case.js', 'data/skills.js', 'data/tutorial.js',
  'data/endings.js',
  'js/state.js', 'js/rng.js', 'js/clock.js', 'js/content.js', 'js/schedule.js', 'js/map.js',
  'js/economy.js', 'js/fatigue.js', 'js/activities.js', 'js/dialogue.js', 'js/rules.js',
  'js/effects.js', 'js/case.js', 'js/skills.js', 'js/events.js', 'js/scenes.js',
  'js/enrollment.js', 'js/exams.js', 'js/social.js', 'js/intel.js', 'js/appointments.js',
  'js/save.js', 'js/tutorial.js', 'js/endings.js', 'js/main.js', 'js/ui.js'];

function mount() {
  const c = H.makeContext();
  const doc = dom.makeDom();
  c.document = doc;
  const store = {};
  c.localStorage = { getItem: k => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
  c.localStorage.setItem('ucls:tutorial', 'done');
  UI_FILES.forEach(f => H.load(c, f));
  const s = c.Game.state.createInitialState(1);
  s.flags.ui = { speed: c.Game.data.config.DEFAULT_TEXT_SPEED };
  s.enrolled = true; s.courses = ['math'];
  c.Game.ui.mount(s);
  return { c, ui: doc.getElementById('app'), api: c.Game.ui, s: c.Game.ui.state };
}
function openRelations(ui) {
  if (!dom.findButtonExact(ui, '关系')) {
    dom.findButtonExact(ui, '手机').click();
  }
  dom.findButtonExact(ui, '关系').click();
}
function textOf(root) { return root.descendants().map(n => n._text).join(' '); }

test('npc-bio: 四人人设都有简介与故事，简介不含关键剧透词', () => {
  const { c } = mount();
  const npcs = c.Game.data.npcs;
  assert.strictEqual(npcs.length, 4);
  npcs.forEach(n => {
    assert.ok(typeof n.bio === 'string' && n.bio.length >= 40, n.id + ' 缺简介');
    assert.ok(typeof n.story === 'string' && n.story.length >= n.bio.length, n.id + ' 故事简介过短');
  });
  const spoilers = {
    npc_lin: ['《一个名额》', '撤版', '上一任社长'],
    npc_zhao: ['帖子是他自己写的', '自首', '账'],
    npc_chen: ['替补', '选拔'],
    npc_xiaoman: ['考研', '读不下去', '收据']
  };
  npcs.forEach(n => {
    (spoilers[n.id] || []).forEach(k => {
      assert.ok(n.bio.indexOf(k) < 0, n.id + ' 简介泄露了剧透词: ' + k);
    });
  });
});

test('npc-bio: 未见过的人不显示简介（连名字以外的信息都不给）', () => {
  const { ui } = mount();
  openRelations(ui);
  assert.ok(textOf(ui).indexOf('还没见过') >= 0, '未见过须指路');
  assert.ok(textOf(ui).indexOf('汉语言文学大三') < 0, '未见过不得显示简介');
});

test('npc-bio: 已见阶段 0 显示简介；故事默认不进 DOM，档案展开只给锁定提示', () => {
  const { ui, api, s } = mount();
  s.npcRelations.npc_lin = { met: true, affection: 10, stage: 0 };
  api.render();
  openRelations(ui);
  assert.ok(textOf(ui).indexOf('汉语言文学大三') >= 0, '阶段 0 应显示无剧透简介');
  assert.ok(textOf(ui).indexOf('《一个名额》') < 0, '故事未解锁前不得进 DOM');
  dom.findButtonExact(ui, '档案').click();
  assert.ok(textOf(ui).indexOf('继续相处，才能听到 TA 的故事') >= 0, '未解锁须给方向');
  assert.ok(textOf(ui).indexOf('《一个名额》') < 0, '展开也不能泄露未解锁故事');
  const before = JSON.stringify(s);
  dom.findButtonExact(ui, '收起档案').click();
  assert.strictEqual(JSON.stringify(s), before, '档案开合零写 state');
});

test('npc-bio: 阶段 2 解锁故事；展开后可见，收起后不在 DOM', () => {
  const { ui, api, s } = mount();
  s.npcRelations.npc_lin = { met: true, affection: 30, stage: 2 };
  api.render();
  openRelations(ui);
  assert.ok(textOf(ui).indexOf('《一个名额》') < 0, '未展开前故事不得在 DOM');
  dom.findButtonExact(ui, '档案').click();
  assert.ok(textOf(ui).indexOf('《一个名额》') >= 0, '阶段 2 展开应显示故事');
  dom.findButtonExact(ui, '收起档案').click();
  assert.ok(textOf(ui).indexOf('《一个名额》') < 0, '收起后故事从 DOM 移除');
});

test('npc-bio: 关键事件 flag 也能解锁故事；动档案零 rng', () => {
  const { ui, api, s } = mount();
  s.npcRelations.npc_zhao = { met: true, affection: 10, stage: 1 };
  s.flags.keyevt_npc_zhao_3 = true;
  const rc = s.rngCounter;
  api.render();
  openRelations(ui);
  dom.findButtonExact(ui, '档案').click();
  assert.ok(textOf(ui).indexOf('只写「欠」的账') >= 0, 'keyevt 解锁故事');
  assert.strictEqual(s.rngCounter, rc, '档案零 rng');
});

module.exports = { cases };
