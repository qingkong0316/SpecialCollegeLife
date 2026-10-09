// tests/map.test.js
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

function loadGame() {
  const c = H.makeContext();
  ['data/config.js','data/courses.js','data/locations.js','data/activities.js',
   'js/state.js','js/rng.js','js/clock.js','js/content.js','js/map.js'].forEach(f => H.load(c, f));
  return c;
}

test('map: byId 命中/未命中', () => {
  const c = loadGame();
  assert.strictEqual(c.Game.map.byId('lib').name, '图书馆主馆');
  assert.strictEqual(c.Game.map.byId('nope'), undefined);
});

test('map: club 只在晚课/黄金开放', () => {
  const c = loadGame(); const m = c.Game.map; const s = c.Game.state.createInitialState(1);
  assert.strictEqual(m.isReachable(s, 'club', 'golden'), true);
  assert.strictEqual(m.isReachable(s, 'club', 'morning'), false);
});

test('map: actionsAt 返回该地点行动', () => {
  const c = loadGame();
  // JSON 往返消除 vm 跨 realm 原型差异（同 data/state 测试惯例）；slice 副本语义不变
  const got = JSON.parse(JSON.stringify(c.Game.map.actionsAt(c.Game.map.byId('lib'))));
  assert.deepStrictEqual(got, ['study','review']);
});

test('map: travelTime 透传耗时', () => {
  const c = loadGame();
  assert.strictEqual(c.Game.map.travelTime(c.Game.map.byId('dorm')), 0);
  assert.strictEqual(c.Game.map.travelTime(c.Game.map.byId('student_home')), 4);
});

module.exports = { cases };
