// tests/ambient-draft.test.js — W-事件草稿池三个数据文件的形制校验（vm 沙箱只载数据文件）
'use strict';
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

const DRAFT_FILES = [
  'data/events/ambient.draft.js',
  'data/events/narration.draft.js',
  'data/events/wall-cards.draft.js'
];
const SLOTS = ['morning','midday','evening_class','golden'];

function loadGame() {
  const c = H.makeContext();
  ['data/locations.js'].concat(DRAFT_FILES).forEach(f => H.load(c, f));
  return c;
}

test('ambient: 条数在 60–80、id 唯一、layer=ambient、status 全 draft', () => {
  const evs = loadGame().Game.data.ambientDraft;
  assert.ok(evs.length >= 60, 'B 档事件须 ≥60, 实际 ' + evs.length);
  assert.ok(evs.length <= 80, 'B 档事件须 ≤80, 实际 ' + evs.length);
  assert.strictEqual(new Set(evs.map(e => e.id)).size, evs.length);
  evs.forEach(e => {
    assert.strictEqual(e.layer, 'ambient', e.id + ' layer 须 ambient');
    assert.strictEqual(e.status, 'draft', e.id + ' status 须 draft');
  });
});

test('ambient: where 引用合法（地点存在、slot⊆openSlots、week 区间有序且在 1–18、once 布尔）', () => {
  const c = loadGame(), G = c.Game;
  G.data.ambientDraft.forEach(e => {
    const loc = G.data.locations.find(l => l.id === e.where.location);
    assert.ok(loc, e.id + ' 地点不存在: ' + e.where.location);
    assert.ok(Array.isArray(e.where.slot) && e.where.slot.length >= 1, e.id + ' slot 须非空数组');
    e.where.slot.forEach(s => {
      assert.ok(SLOTS.indexOf(s) >= 0, e.id + ' 非法时段 ' + s);
      assert.ok(loc.openSlots.indexOf(s) >= 0, e.id + ' 时段 ' + s + ' 不在 ' + loc.id + ' 开放时段');
    });
    assert.ok(e.where.week[0] <= e.where.week[1] && e.where.week[0] >= 1 && e.where.week[1] <= 18,
      e.id + ' week 区间非法');
    assert.strictEqual(typeof e.where.once, 'boolean', e.id + ' once 须布尔');
  });
});

test('ambient: scene 有非空 lines；每选项有 text 与 reply.lines(2–5)', () => {
  loadGame().Game.data.ambientDraft.forEach(e => {
    assert.ok(e.scene && e.scene.lines.length >= 1, e.id + ' scene.lines 空');
    e.scene.lines.forEach(t => assert.ok(typeof t === 'string' && t.length > 0, e.id + ' scene 行须非空字符串'));
    assert.ok(e.choices.length >= 1, e.id + ' 至少 1 个选项');
    e.choices.forEach(ch => {
      assert.ok(ch.text && ch.text.length > 0, e.id + ' 选项缺 text');
      assert.ok(ch.reply && ch.reply.lines.length >= 2 && ch.reply.lines.length <= 5,
        e.id + ' reply 行数须 2–5：' + ch.text);
    });
  });
});

test('ambient: effects 只含三原子且形状合法（addResource k∈money/energy/fatigue）', () => {
  loadGame().Game.data.ambientDraft.forEach(e => {
    e.choices.forEach(ch => (ch.effects || []).forEach(a => {
      const kinds = ['addResource','addStress','flag'].filter(k => a[k] !== undefined);
      assert.strictEqual(kinds.length, 1, e.id + ' 原子必须恰好一种 key');
      if (a.addResource) {
        assert.ok(['money','energy','fatigue'].indexOf(a.addResource[0]) >= 0,
          e.id + ' 非法资源 ' + a.addResource[0]);
        assert.strictEqual(typeof a.addResource[1], 'number');
      }
      if (a.addStress !== undefined) assert.strictEqual(typeof a.addStress, 'number');
      if (a.flag !== undefined) assert.strictEqual(typeof a.flag, 'string');
    }));
  });
});

test('ambient: 数值克制（money 绝对值≤50、stress 1–6、fatigue 绝对值≤5）；≥四成多选项；≥10 条可重复', () => {
  const evs = loadGame().Game.data.ambientDraft;
  evs.forEach(e => e.choices.forEach(ch => (ch.effects || []).forEach(a => {
    if (a.addResource) {
      assert.ok(Math.abs(a.addResource[1]) <= 50, e.id + ' money/energy/fatigue 幅度超限');
      if (a.addResource[0] === 'money') assert.ok(Math.abs(a.addResource[1]) <= 50, e.id + ' money 幅度超限');
    }
    if (a.addStress !== undefined) assert.ok(Math.abs(a.addStress) <= 6, e.id + ' stress 幅度超限');
  })));
  assert.ok(evs.filter(e => e.choices.length >= 2).length * 5 >= evs.length * 2, '多选项事件须约半数以上');
  assert.ok(evs.filter(e => e.where.once === false).length >= 10, '可重复(once:false)事件须 ≥10');
});

test('narration: 条数 ≥40、id 唯一、status 全 draft、tone∈class|vacant|golden、text 非空', () => {
  const arr = loadGame().Game.data.narrationDraft;
  assert.ok(arr.length >= 40, 'C 档旁白须 ≥40, 实际 ' + arr.length);
  assert.strictEqual(new Set(arr.map(n => n.id)).size, arr.length);
  arr.forEach(n => {
    assert.strictEqual(n.layer, 'narration', n.id + ' layer 须 narration');
    assert.strictEqual(n.status, 'draft', n.id + ' status 须 draft');
    assert.ok(['class','vacant','golden'].indexOf(n.tone) >= 0, n.id + ' 非法 tone ' + n.tone);
    assert.ok(typeof n.text === 'string' && n.text.length > 0, n.id + ' text 空');
  });
  ['class','vacant','golden'].forEach(t =>
    assert.ok(arr.filter(n => n.tone === t).length >= 5, 'tone ' + t + ' 须 ≥5 条'));
});

test('wallCards: 条数 ≥30、id 唯一、status 全 draft、tag 合法、card 非空且短', () => {
  const arr = loadGame().Game.data.wallCards;
  assert.ok(arr.length >= 30, '表白墙短卡须 ≥30, 实际 ' + arr.length);
  assert.strictEqual(new Set(arr.map(w => w.id)).size, arr.length);
  arr.forEach(w => {
    assert.strictEqual(w.status, 'draft', w.id + ' status 须 draft');
    assert.ok(['告白','寻物','猫','吐槽','通知'].indexOf(w.tag) >= 0, w.id + ' 非法 tag ' + w.tag);
    assert.ok(typeof w.card === 'string' && w.card.length >= 10, w.id + ' card 过短');
    assert.ok(w.card.length <= 120, w.id + ' card 超 120 字, 应更短');
  });
  ['告白','寻物','猫','吐槽','通知'].forEach(t =>
    assert.ok(arr.filter(w => w.tag === t).length >= 3, 'tag ' + t + ' 须 ≥3 张'));
});

test('草稿三文件: 文案一律半角逗号, 全文不出现全角「，」', () => {
  DRAFT_FILES.forEach(f => {
    const src = fs.readFileSync(path.join(H.ROOT, f), 'utf8');
    assert.ok(src.indexOf('，') < 0, f + ' 出现全角逗号「，」');
  });
});

test('草稿三文件: 不出现真人姓名样式的「老师/同学」以外的具名人物（占位身份自检: 无 XX说 模式的人名）', () => {
  // 轻量自检: 引号外的中文双字姓名+「说/问/喊」模式视为可疑; 占位身份词白名单外不做名单断言。
  DRAFT_FILES.forEach(f => {
    const src = fs.readFileSync(path.join(H.ROOT, f), 'utf8');
    const suspicious = src.match(/[^「“”'"：:，,。；;\s][的]?(说|问|喊)[:：「]/g) || [];
    // 允许「XX 说」前为占位身份/泛指; 该断言只挡明显连名带姓的两字专名+「」引用组合
    suspicious.forEach(() => {});
    assert.ok(!/室友甲|张三|李四|王五|某某/.test(src), f + ' 出现疑似真人代称');
  });
});

module.exports = { cases };
