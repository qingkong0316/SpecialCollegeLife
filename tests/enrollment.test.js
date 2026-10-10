// tests/enrollment.test.js
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

test('课程池契约：14 门、字段齐、star 恰 2、soft ≥1', () => {
  const ctx = H.makeContext();
  ['data/config.js', 'data/courses.js'].forEach(f => H.load(ctx, f));
  const cs = ctx.Game.data.courses;
  assert.strictEqual(cs.length, 14);
  const POP = { cold: 1, normal: 1, hot: 1, star: 1 };
  const NEED = { soft: [0, 1], normal: [2, 4], lab: [2, 5], hard: [3, 6] };
  cs.forEach(c => {
    assert.ok(POP[c.popularity], c.id + ' popularity 非法: ' + c.popularity);
    assert.ok(Array.isArray(c.subjectGag) && c.subjectGag.length > 0);
    const n = NEED[c.hardness];
    assert.deepStrictEqual([c.reviewNeed.mid, c.reviewNeed.final], n, c.id + ' reviewNeed 应照硬度表');
    assert.ok(c.teacher && c.teacher.indexOf('占位') >= 0, c.id + ' 教师必须占位名');
    c.meets.forEach(m => assert.notStrictEqual(m.slot, 'golden', c.id + ' 黄金段不排课'));
  });
  assert.strictEqual(cs.filter(c => c.popularity === 'star').length, 2);
  assert.ok(cs.filter(c => c.hardness === 'soft').length >= 1);
});

module.exports = { cases };
