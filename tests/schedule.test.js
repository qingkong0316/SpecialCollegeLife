// tests/schedule.test.js
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

function loadGame() {
  const c = H.makeContext();
  ['data/config.js','data/courses.js','data/locations.js','data/activities.js',
   'js/state.js','js/rng.js','js/clock.js','js/content.js','js/schedule.js'].forEach(f => H.load(c, f));
  return c;
}
function pick(c, ids){ const s = c.Game.state.createInitialState(1); s.courses = ids; return s; }

test('schedule: courseAt 命中课表落点', () => {
  const c = loadGame(); const s = pick(c, ['math']);
  assert.strictEqual(c.Game.schedule.courseAt(s, 1, 'morning').id, 'math');
  assert.strictEqual(c.Game.schedule.courseAt(s, 1, 'midday'), undefined);
});

test('schedule: P3d golden 双向钉——无迁课五门时 golden 恒空；含 pe/ideolog 时对应工作日黄金段真被占（具名替换旧「golden 恒不被课占·总纲 §2.1」钉——用户 2026-10-13 指令周末不排课推翻禁排口径）', () => {
  const c = loadGame();
  const s = pick(c, ['math','phys','lab','elec']);
  [1,2,3,4,5,6,7].forEach(d =>
    assert.strictEqual(c.Game.schedule.isOccupiedByCourse(s, d, 'golden'), false));
  const s2 = pick(c, ['pe','ideolog']);
  assert.strictEqual(c.Game.schedule.isOccupiedByCourse(s2, 1, 'golden'), true, 'pe=周一黄金');
  assert.strictEqual(c.Game.schedule.isOccupiedByCourse(s2, 2, 'golden'), true, 'ideolog=周二黄金');
  assert.strictEqual(c.Game.schedule.courseAt(s2, 1, 'golden').id, 'pe');
});

test('schedule: weeklyClassSlots 累加 meets 段数', () => {
  const c = loadGame(); const s = pick(c, ['math','phys','cs']);   // 2+2+1 = 5
  assert.strictEqual(c.Game.schedule.weeklyClassSlots(s), 5);
});

test('schedule: weeklyClassLoad 按硬度求和（hard2+normal1=3）', () => {
  const c = loadGame(); const s = pick(c, ['math','cs']);
  assert.strictEqual(c.Game.schedule.weeklyClassLoad(s), 3.0);
});

test('schedule: attendCourse 扣精力、累疲劳、记出勤', () => {
  const c = loadGame(); const s = pick(c, ['math']);
  const before = s.resources.energy;
  const r = c.Game.schedule.attendCourse(s, 1, 'morning');
  assert.strictEqual(r.category, 'class');
  assert.strictEqual(s.resources.energy, before - 14);   // math.energyCost=14（P3d 数值定稿：hard 20→14，见 docs/数值口径.md）
  assert.strictEqual(s.weekFatigueAccum, 3);              // math.fatigueWeek=3
  assert.strictEqual(s.attendance.math, 1);
});

module.exports = { cases };
