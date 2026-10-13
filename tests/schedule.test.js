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

test('schedule: V2b golden 恒不被课占（具名反转 P3d「pe/ideolog 占黄金段」钉——用户 2026-10-13「黄金段别给我排课」恢复 §2.1 禁排；体育归周一中、思政归周一晚）', () => {
  const c = loadGame();
  const s = pick(c, ['math','phys','lab','elec']);
  [1,2,3,4,5,6,7].forEach(d =>
    assert.strictEqual(c.Game.schedule.isOccupiedByCourse(s, d, 'golden'), false));
  const s2 = pick(c, ['pe','ideolog']);   // 归位后仍不得占黄金段
  [1,2,3,4,5,6,7].forEach(d =>
    assert.strictEqual(c.Game.schedule.isOccupiedByCourse(s2, d, 'golden'), false,
      'V2b：golden 恒空（含体育/思政），day' + d));
  assert.strictEqual(c.Game.schedule.courseAt(s2, 1, 'midday').id, 'pe', '体育=周一中');
  assert.strictEqual(c.Game.schedule.courseAt(s2, 1, 'evening_class').id, 'ideolog', '思政=周一晚');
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
