// tests/scripted-data.test.js
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

function loadGame() {
  const c = H.makeContext();
  ['data/config.js','data/courses.js','data/locations.js','data/activities.js',
   'data/events/scripted.js'].forEach(f => H.load(c, f));
  return c;
}

const SLOTS = ['morning','midday','evening_class','golden'];

test('scripted: 恰好 10 条、id 唯一、layer 正确', () => {
  const evs = loadGame().Game.data.scripted;
  assert.strictEqual(evs.length, 10);
  assert.strictEqual(new Set(evs.map(e => e.id)).size, 10);
  evs.forEach(e => assert.strictEqual(e.layer, 'scripted'));
});

test('scripted: where 引用合法（地点存在、slot 合法且在开放时段内、week 区间有序）', () => {
  const c = loadGame(), G = c.Game;
  G.data.scripted.forEach(e => {
    const loc = G.data.locations.find(l => l.id === e.where.location);
    assert.ok(loc, e.id + ' 地点不存在: ' + e.where.location);
    assert.ok(Array.isArray(e.where.slot) && e.where.slot.length >= 1);
    e.where.slot.forEach(s => {
      assert.ok(SLOTS.indexOf(s) >= 0, e.id + ' 非法时段 ' + s);
      assert.ok(loc.openSlots.indexOf(s) >= 0, e.id + ' 时段 ' + s + ' 不在 ' + loc.id + ' 开放时段');
    });
    assert.ok(e.where.week[0] <= e.where.week[1] && e.where.week[0] >= 1 && e.where.week[1] <= 18);
    assert.strictEqual(typeof e.where.once, 'boolean');
  });
});

test('scripted: scene 有非空 lines；每选项有 text 与 reply.lines(2–5)', () => {
  loadGame().Game.data.scripted.forEach(e => {
    assert.ok(e.scene && e.scene.lines.length >= 1, e.id + ' scene.lines 空');
    e.scene.lines.forEach(t => assert.ok(typeof t === 'string' && t.length > 0));
    assert.ok(e.choices.length >= 1);
    e.choices.forEach(ch => {
      assert.ok(ch.text && ch.text.length > 0);
      assert.ok(ch.reply && ch.reply.lines.length >= 2 && ch.reply.lines.length <= 5,
        e.id + ' reply 行数须 2–5：' + ch.text);
    });
  });
});

test('scripted: effects 只含三原子且形状合法', () => {
  loadGame().Game.data.scripted.forEach(e => {
    e.choices.forEach(ch => (ch.effects || []).forEach(a => {
      const kinds = ['addResource','addStress','flag'].filter(k => a[k] !== undefined);
      assert.strictEqual(kinds.length, 1, e.id + ' 原子必须恰好一种 key');
      if (a.addResource) {
        assert.ok(['money','energy','fatigue'].indexOf(a.addResource[0]) >= 0);
        assert.strictEqual(typeof a.addResource[1], 'number');
      }
      if (a.addStress !== undefined) assert.strictEqual(typeof a.addStress, 'number');
      if (a.flag !== undefined) assert.strictEqual(typeof a.flag, 'string');
    }));
  });
});

test('scripted: ≥4 条多选项事件；≥1 条 once:false 可重复短卡', () => {
  const evs = loadGame().Game.data.scripted;
  assert.ok(evs.filter(e => e.choices.length >= 2).length >= 4);
  assert.ok(evs.filter(e => e.where.once === false).length >= 1);
});

test('config: 呈现常数齐备', () => {
  const cfg = loadGame().Game.data.config;
  ['slow','mid','fast','off'].forEach(k => assert.strictEqual(typeof cfg.TEXT_SPEED[k], 'number'));
  assert.strictEqual(cfg.TEXT_SPEED.off, 0);
  assert.strictEqual(cfg.TEXT_TICK_MS, 33);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(cfg.SPEED_ORDER)), ['slow','mid','fast','off']); // JSON 回 HOST realm，跨 vm 原型兼容（同 data.test.js 惯例）
  assert.strictEqual(cfg.DEFAULT_TEXT_SPEED, 'mid');
  assert.strictEqual(cfg.BACKLOG_MAX, 200);
});

module.exports = { cases };
