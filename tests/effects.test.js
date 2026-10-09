// tests/effects.test.js
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

function loadFx() {
  const c = H.makeContext();
  ['data/config.js', 'js/state.js', 'js/fatigue.js', 'js/effects.js'].forEach(f => H.load(c, f));
  return c;
}

test('effects: 旧三原子语义与 scenes 桩一致(money 下限/energy 夹 cap/fatigue 不夹/stress 0-100)', () => {
  const c = loadFx(); const s = c.Game.state.createInitialState(1);
  s.resources.money = 5;
  c.Game.effects.apply(s, [{addResource:['money', -50]}]);
  assert.strictEqual(s.resources.money, 0);
  s.resources.fatigue = 60;                        // cap = 100-30=70
  s.resources.energy = 65;
  c.Game.effects.apply(s, [{addResource:['energy', 20]}]);
  assert.strictEqual(s.resources.energy, 70);
  c.Game.effects.apply(s, [{addResource:['fatigue', 100]}]);
  assert.strictEqual(s.resources.fatigue, 160);    // 不设上限(D-P2-4)
  s.attrs.stress = 99;
  c.Game.effects.apply(s, [{addStress: 5}, {addStress: -200}]);
  assert.strictEqual(s.attrs.stress, 0);
  c.Game.effects.apply(s, [{flag: 'x'}]);
  assert.strictEqual(s.flags.x, true);
});
test('effects: addAttr/setAttr 夹 ATTR_CAP', () => {
  const c = loadFx(); const s = c.Game.state.createInitialState(1);
  c.Game.effects.apply(s, [{addAttr:['academic', 12]}]);
  assert.strictEqual(s.attrs.academic, 10);
  c.Game.effects.apply(s, [{setAttr:['selfreliance', -3]}]);
  assert.strictEqual(s.attrs.selfreliance, 0);
  c.Game.effects.apply(s, [{setAttr:['network', 7]}]);
  assert.strictEqual(s.attrs.network, 7);
});
test('effects: addAffection 建关系并夹 0-100，不动 stage', () => {
  const c = loadFx(); const s = c.Game.state.createInitialState(1);
  c.Game.effects.apply(s, [{addAffection:['li', 12]}]);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(s.npcRelations.li)), {affection: 12, stage: 0});
  c.Game.effects.apply(s, [{addAffection:['li', -999]}]);
  assert.strictEqual(s.npcRelations.li.affection, 0);
  s.npcRelations.wang = {affection: 5, stage: 3};
  c.Game.effects.apply(s, [{addAffection:['wang', 1]}]);
  assert.strictEqual(s.npcRelations.wang.stage, 3);
});
test('effects: queueEvent 入队 / revealNpc 置 met', () => {
  const c = loadFx(); const s = c.Game.state.createInitialState(1);
  c.Game.effects.apply(s, [{queueEvent: 'mn-002'}]);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(s.eventQueue)), ['mn-002']);
  c.Game.effects.apply(s, [{revealNpc: 'zhao'}]);
  assert.strictEqual(s.npcRelations.zhao.met, true);
});
test('effects: endGame 只置位(D-P2-6)', () => {
  const c = loadFx(); const s = c.Game.state.createInitialState(1);
  c.Game.effects.apply(s, [{endGame: 'expelled'}]);
  assert.strictEqual(s.ended, true);
  assert.strictEqual(s.endReason, 'expelled');
});
test('effects: 未知原子名与未知资源都抛', () => {
  const c = loadFx(); const s = c.Game.state.createInitialState(1);
  assert.throws(() => c.Game.effects.apply(s, [{fireball: 1}]), /unknown effect atom/);
  assert.throws(() => c.Game.effects.apply(s, [{addResource:['hp', 1]}]), /unknown resource/);
});

module.exports = { cases };
