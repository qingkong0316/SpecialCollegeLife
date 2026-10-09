// tests/data.test.js
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

function loadData() {
  const c = H.makeContext();
  ['data/config.js'].forEach(f => H.load(c, f));
  return c;
}

test('config: 汇率锚与周固定弹性支出对得上总纲 §4', () => {
  const c = loadData(); const cfg = c.Game.data.config;
  assert.strictEqual(cfg.SLOT_PRICE, 200);
  assert.strictEqual(cfg.MISC_PER_WEEK + cfg.FLEX_PER_WEEK + cfg.MEAL_PER_DAY * 7, 462);
  // vm 沙箱里的数组与宿主字面量 realm 不同，深比较前按 P0 惯例 JSON 往返到宿主 realm
  assert.deepStrictEqual(JSON.parse(JSON.stringify(cfg.ALLOWANCE_WEEKS)), [1, 5, 9, 13, 17]);
});

function loadAllData() {
  const c = H.makeContext();
  ['data/config.js','data/courses.js','data/locations.js','data/activities.js']
    .forEach(f => H.load(c, f));
  return c;
}

test('courses: 无课落在 golden 段（总纲 §2.1）', () => {
  const c = loadAllData();
  c.Game.data.courses.forEach(course =>
    course.meets.forEach(m => assert.notStrictEqual(m.slot, 'golden', course.id)));
});

test('locations: 校内>=20、校外>=15', () => {
  const c = loadAllData(); const L = c.Game.data.locations;
  assert.ok(L.filter(l => l.campus === 'in').length >= 20, '校内应>=20');
  assert.ok(L.filter(l => l.campus === 'out').length >= 15, '校外应>=15');
});

test('activities: 每个 location 都在 locations 里存在', () => {
  const c = loadAllData();
  const ids = new Set(c.Game.data.locations.map(l => l.id));
  c.Game.data.activities.forEach(a => assert.ok(ids.has(a.location), a.id + ' 指向未知地点 ' + a.location));
});

module.exports = { cases };
