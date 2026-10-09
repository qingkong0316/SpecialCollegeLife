// tests/content.test.js
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

function loadGame() {
  const c = H.makeContext();
  ['data/config.js','data/courses.js','data/locations.js','data/activities.js',
   'js/state.js','js/rng.js','js/clock.js','js/content.js','js/schedule.js','js/map.js',
   'js/economy.js','js/fatigue.js','js/activities.js'].forEach(f => H.load(c, f));
  return c;
}

test('content: register/invalidate 按注册序广播', () => {
  const c = loadGame();
  const order = [];
  c.Game.content.register(() => order.push('a'));
  c.Game.content.register(() => order.push('b'));
  c.Game.invalidateContent();
  assert.strictEqual(order.join(','), 'a,b');
});

test('content: invalidate 后 map 索引看到新地点', () => {
  const c = loadGame();
  assert.strictEqual(c.Game.map.byId('lab_new'), undefined);
  c.Game.data.locations.push({ id: 'lab_new', name: '新实验室', region: '教学区',
    campus: 'in', travelSegmentsFromDorm: 2, openSlots: ['morning'], unlockedActions: [] });
  assert.strictEqual(c.Game.map.byId('lab_new'), undefined);  // 缓存未失效
  c.Game.invalidateContent();
  assert.ok(c.Game.map.byId('lab_new'));
});

test('content: invalidate 后 activities 索引看到新行动', () => {
  const c = loadGame();
  assert.strictEqual(c.Game.activities.byId('jog'), undefined);  // 先预热索引（与其余两测同型，补 brief 缺行）
  c.Game.data.activities.push({ id: 'jog', name: '慢跑', category: 'rest',
    slotType: ['golden'], location: 'field', cost: { money: 0, energy: 5 }, fatigueWeek: 0 });
  assert.strictEqual(c.Game.activities.byId('jog'), undefined);
  c.Game.invalidateContent();
  assert.strictEqual(c.Game.activities.byId('jog').name, '慢跑');
});

test('content: invalidate 后 schedule 课程索引更新', () => {
  const c = loadGame();
  const s = c.Game.state.createInitialState(1); s.courses = ['c_new'];
  assert.strictEqual(c.Game.schedule.enrolled(s).length, 0);
  c.Game.data.courses.push({ id: 'c_new', name: '新课', hardness: 'normal',
    energyCost: 10, fatigueWeek: 0, meets: [{ day: 1, slot: 'morning' }] });
  assert.strictEqual(c.Game.schedule.enrolled(s).length, 0);
  c.Game.invalidateContent();
  assert.strictEqual(c.Game.schedule.enrolled(s).length, 1);
});

module.exports = { cases };
