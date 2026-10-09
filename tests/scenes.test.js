// tests/scenes.test.js
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

function loadGame() {
  const c = H.makeContext();
  ['data/config.js','data/courses.js','data/locations.js','data/activities.js',
   'data/events/scripted.js','js/state.js','js/rng.js','js/clock.js','js/content.js',
   'js/schedule.js','js/map.js','js/economy.js','js/fatigue.js','js/activities.js',
   'js/dialogue.js','js/rules.js','js/effects.js','js/events.js','js/scenes.js'].forEach(f => H.load(c, f));
  return c;
}
function isolate(c, id) {          // 只留一条事件,pick 必中该条(重载数据后过滤,可重复调用)
  H.load(c, 'data/events/scripted.js');
  c.Game.data.scripted = c.Game.data.scripted.filter(e => e.id === id);
}

test('scenes: pick 按 location/slot/week 命中;不匹配返回 null', () => {
  const c = loadGame(), s = c.Game.state.createInitialState(1);
  isolate(c, 'sc-001');
  s.location = 'dorm'; s.week = 2;
  assert.strictEqual(c.Game.scenes.pick(s, 'golden').id, 'sc-001');
  assert.strictEqual(c.Game.scenes.pick(s, 'midday'), null);        // 时段不合
  s.week = 10;
  assert.strictEqual(c.Game.scenes.pick(s, 'golden'), null);        // 周数不合
  s.week = 3; s.location = 'lib';
  assert.strictEqual(c.Game.scenes.pick(s, 'golden'), null);        // 地点不合
});

test('scenes: once 事件消费后不再命中;once:false 可重复', () => {
  const c = loadGame(), s = c.Game.state.createInitialState(1);
  s.location = 'dorm'; s.week = 3;
  isolate(c, 'sc-001');
  c.Game.scenes.consume(s, c.Game.scenes.pick(s, 'golden'));
  assert.strictEqual(c.Game.scenes.pick(s, 'golden'), null);
  isolate(c, 'sc-007');
  assert.strictEqual(c.Game.scenes.pick(s, 'golden').id, 'sc-007');
  c.Game.scenes.consume(s, c.Game.scenes.pick(s, 'golden'));
  assert.strictEqual(c.Game.scenes.pick(s, 'golden').id, 'sc-007');  // 可重复
});

test('scenes: 数组序优先——(dorm,golden,周2-9)先命中 sc-001 后 sc-007', () => {
  const c = loadGame(), s = c.Game.state.createInitialState(1);
  s.location = 'dorm'; s.week = 2;
  assert.strictEqual(c.Game.scenes.pick(s, 'golden').id, 'sc-001');
  c.Game.scenes.consume(s, c.Game.scenes.pick(s, 'golden'));
  assert.strictEqual(c.Game.scenes.pick(s, 'golden').id, 'sc-007');
});

test('scenes: applyEffects 三原子与夹逼', () => {
  const c = loadGame(), s = c.Game.state.createInitialState(1);
  c.Game.scenes.applyEffects(s, [{ addResource: ['money', -99999] }]);
  assert.strictEqual(s.resources.money, 0);                          // 金钱下限 0
  s.resources.energy = 98; s.resources.fatigue = 10;                  // cap = 100 - 5 = 95
  c.Game.scenes.applyEffects(s, [{ addResource: ['energy', 50] }]);
  assert.strictEqual(s.resources.energy, 95);                         // 精力夹到 energyCap
  s.attrs.stress = 99;
  c.Game.scenes.applyEffects(s, [{ addStress: 5 }, { addStress: -200 }]);
  assert.strictEqual(s.attrs.stress, 0);
  c.Game.scenes.applyEffects(s, [{ flag: 'demo' }]);
  assert.strictEqual(s.flags.demo, true);
});

test('scenes: fatigue 原子直改不夹(由周结算管);未知原子/未知资源抛错', () => {
  const c = loadGame(), s = c.Game.state.createInitialState(1);
  c.Game.scenes.applyEffects(s, [{ addResource: ['fatigue', 500] }]);
  assert.strictEqual(s.resources.fatigue, 500);
  assert.throws(() => c.Game.scenes.applyEffects(s, [{ addResource: ['xp', 1] }]), /unknown resource/);
  assert.throws(() => c.Game.scenes.applyEffects(s, [{ teleport: true }]), /unknown effect atom/);
});

test('scenes: applyChoice——reply 形制不合抛错;合法则先效果后消费', () => {
  const c = loadGame(), s = c.Game.state.createInitialState(1);
  isolate(c, 'sc-001');
  s.location = 'dorm'; s.week = 3;                                    // 先满足 where(周2-9)再 pick
  const ev = c.Game.scenes.pick(s, 'golden');
  const before = s.resources.money;
  const ch = c.Game.scenes.applyChoice(s, ev, 1);                    // 奶茶选项
  assert.strictEqual(s.resources.money, before - 12);
  assert.strictEqual(s.flags.guilt_treat, true);
  assert.ok(s.consumedEvents.indexOf('sc-001') >= 0);
  assert.strictEqual(s.readNodes['sc-001'], true);
  const bad = { id: 'x', where: { once: true }, choices: [{ text: 'a', reply: { lines: ['只有一行'] } }] };
  assert.throws(() => c.Game.scenes.applyChoice(s, bad, 0), /reply/);
});

test('scenes: state 改动保持纯 JSON', () => {
  const c = loadGame(), s = c.Game.state.createInitialState(1);
  isolate(c, 'sc-002');
  s.location = 'tea_street'; s.week = 5;
  c.Game.scenes.applyChoice(s, c.Game.scenes.pick(s, 'golden'), 0);
  JSON.parse(JSON.stringify(s));
});

module.exports = { cases };
