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
// —— 审查修复环 R1 钉测（I-1/I-2/I-3/M-1/M-2）——
test('effects: I-1 addResource 原型链键(constructor/__proto__)抛且不伤 fatigue', () => {
  const c = loadFx(); const s = c.Game.state.createInitialState(1);
  assert.throws(() => c.Game.effects.apply(s, [{addResource:['constructor', 1]}]), /unknown resource/);
  assert.strictEqual(s.resources.fatigue, 0);   // 不得被写成 'function…'+1 之类的污染值
  assert.throws(() => c.Game.effects.apply(s, [{addResource:['__proto__', 1]}]), /unknown resource/);
  assert.strictEqual(s.resources.fatigue, 0);
});
test('effects: I-1 附带 addResource 显式点名三资源，第四 own 键也抛(自报 concern #1)', () => {
  const c = loadFx(); const s = c.Game.state.createInitialState(1);
  s.resources.hp = 5;                            // 模拟未来扩资源集
  assert.throws(() => c.Game.effects.apply(s, [{addResource:['hp', 1]}]), /unknown resource/);
  assert.strictEqual(s.resources.fatigue, 0);    // 静默走 fatigue 的旧路径已闭死
});
test('effects: I-2 energy 退化区间(fatigue=250→cap=-25)与 scenes 三元钳逐字一致', () => {
  const c = loadFx(); const s = c.Game.state.createInitialState(1);
  s.resources.fatigue = 250;                     // energyCap = 100 - 250/2 = -25 < 0
  s.resources.energy = 50;
  c.Game.effects.apply(s, [{addResource:['energy', 10]}]);
  // 4e64276:js/scenes.js 实跑值(已验证): v=60, clamp(60,0,-25)=60<0?0:(60>-25?-25:60)=-25
  assert.strictEqual(s.resources.energy, -25);
});
test('effects: I-3 addAttr/setAttr 白名单——五维可用，stress 与白名单外键抛', () => {
  const c = loadFx(); const s = c.Game.state.createInitialState(1);
  ['academic', 'network', 'experience', 'self', 'selfreliance'].forEach(k => {
    c.Game.effects.apply(s, [{addAttr:[k, 1]}, {setAttr:[k, 5]}]);
    assert.strictEqual(s.attrs[k], 5);
  });
  assert.throws(() => c.Game.effects.apply(s, [{setAttr:['stress', 9]}]), /unknown attr/);
  assert.throws(() => c.Game.effects.apply(s, [{addAttr:['stress', 9]}]), /unknown attr/);
  assert.strictEqual(s.attrs.stress, 0);         // 改 stress 只走 addStress
  assert.throws(() => c.Game.effects.apply(s, [{addAttr:['constructor', 1]}]), /unknown attr/);
  assert.throws(() => c.Game.effects.apply(s, [{addAttr:['chinese', 1]}]), /unknown attr/);
});
test('effects: M-1 addStress 上限 100 独立钉测', () => {
  const c = loadFx(); const s = c.Game.state.createInitialState(1);
  s.attrs.stress = 50;
  c.Game.effects.apply(s, [{addStress: 200}]);
  assert.strictEqual(s.attrs.stress, 100);
});
test('effects: M-2 flag 与 setFlag 别名各断一条同语义', () => {
  const c = loadFx(); const s = c.Game.state.createInitialState(1);
  c.Game.effects.apply(s, [{flag: 'via_old_name'}]);
  assert.strictEqual(s.flags.via_old_name, true);
  c.Game.effects.apply(s, [{setFlag: 'via_new_name'}]);
  assert.strictEqual(s.flags.via_new_name, true);
});

module.exports = { cases };
