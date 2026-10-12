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

test('courses: 周末零排课 + 黄金段课恰 P3d 五门（具名替换旧「无课落 golden 段·总纲 §2.1」钉——用户 2026-10-13 指令「周末不要给我安排课」推翻 golden 禁排口径）', () => {
  const c = loadAllData();
  c.Game.data.courses.forEach(course =>
    course.meets.forEach(m => assert.ok(m.day <= 5, course.id + ' 违规周末排课: day' + m.day)));
  const gold = [];
  c.Game.data.courses.forEach(co =>
    co.meets.forEach(m => { if (m.slot === 'golden') gold.push(co.id); }));
  assert.deepStrictEqual(gold.sort(), ['dist', 'ds_l', 'history', 'ideolog', 'pe'],
    '黄金段课=周末迁课五门（pe/ideolog/history/ds_l/dist），不得再多');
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

// 正向数据契约：activity.location 所指地点的 unlockedActions 必须列出该 activity.id
// （P1b 地点行动菜单依赖此 seam）。反向不查：locations 里允许列出 P1b 未来行动 id。
// 注：attend 天然通过——teach_new.unlockedActions 已含 'attend'，无需特殊排除。
test('activities: location 的 unlockedActions 正向列出该行动', () => {
  const c = loadAllData();
  const byId = {};
  c.Game.data.locations.forEach(l => { byId[l.id] = l; });
  c.Game.data.activities.forEach(a => {
    const loc = byId[a.location];
    assert.ok(loc, a.id + ' 的地点 ' + a.location + ' 不存在');
    assert.ok(loc.unlockedActions.indexOf(a.id) >= 0,
      loc.id + ' 的 unlockedActions 未列出 ' + a.id);
  });
});

module.exports = { cases };
