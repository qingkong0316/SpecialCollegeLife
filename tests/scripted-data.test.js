// tests/scripted-data.test.js
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

function loadGame() {
  const c = H.makeContext();
  ['data/config.js','data/courses.js','data/locations.js','data/activities.js',
   'data/events/scripted.js','data/events/main.js','data/events/ambient.js'].forEach(f => H.load(c, f));
  return c;
}

const SLOTS = ['morning','midday','evening_class','golden'];

test('scripted: 恰好 33 条（P1b 10 + P3a/P3b 知识 23）、id 唯一、layer 正确', () => {
  const evs = loadGame().Game.data.scripted;
  assert.strictEqual(evs.length, 33);              // P3b A→B：24→33（knowEv 工厂 map 全表，sc-k 14→23 条入池）
  assert.strictEqual(new Set(evs.map(e => e.id)).size, 33);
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

// ---- Task 6: scripted 迁移新 when schema（留 where 作 e2e 锚点, D-P2-9）+ fixture 形制 ----
test('scripted: 每条有 layer=scripted 与 when,when 与 where 等价', () => {
  const c = loadGame();
  c.Game.data.scripted.forEach(function (ev) {
    assert.strictEqual(ev.layer, 'scripted', ev.id);
    assert.ok(ev.when, ev.id + ' 缺 when');
    assert.deepStrictEqual(JSON.parse(JSON.stringify(ev.when.slot)),
                           JSON.parse(JSON.stringify(ev.where.slot)));
    assert.deepStrictEqual(JSON.parse(JSON.stringify(ev.when.week)),
                           JSON.parse(JSON.stringify(ev.where.week)));
    assert.strictEqual(ev.when.location, ev.where.location);
    assert.strictEqual(ev.when.once, ev.where.once, ev.id + ' when.once 须镜像 where.once');
  });
});
test('fixtures: 主线与氛围占位事件形制合规(reply 必填 2-5 行)', () => {
  const c = loadGame();
  const all = c.Game.data.eventsMain.concat(c.Game.data.ambient);
  assert.strictEqual(c.Game.data.eventsMain.length, 50); // P3b A→B 内容改钉：32→50
                                                          // （mn-001 + 考试 46 + 出分仪式 2 + mn-002）
  assert.ok(c.Game.data.ambient.length >= 2);
  all.forEach(function (ev) {
    assert.ok(['main','ambient'].indexOf(ev.layer) >= 0, ev.id);
    (ev.choices || []).forEach(function (ch) {
      assert.ok(ch.reply && ch.reply.lines.length >= 2 && ch.reply.lines.length <= 5,
        ev.id + ' 选项缺 reply 或行数越界');
    });
  });
});
// ledger 移交硬验收①：scripted 补 when 后能被 eligible 放行的活证据
// （events.js:26 防御闸在 Task 5 挡住缺 when 的现网数据；本测试用真实生产数据链路证明放行）。
test('scripted: 补 when 后经 Game.events.eligible 放行(R-P2-4 防御闸活证据)', () => {
  const c = H.makeContext();
  ['data/config.js','data/courses.js','data/locations.js','data/events/scripted.js',
   'js/state.js','js/rules.js','js/rng.js','js/events.js'].forEach(f => H.load(c, f));
  c.Game.data.scripted.forEach(function (ev) {
    const s = c.Game.state.createInitialState(1);
    s.week = Math.max(ev.when.week[0], Math.min(ev.when.week[1], 3));
    s.location = ev.when.location;
    assert.strictEqual(c.Game.events.eligible(ev, s, ev.when.slot[0]), true,
      ev.id + ' 站位/时段/周均符合 when,应被 eligible 放行');
    // 反向对照:条件不满足时仍须被拦(证明 when 真实生效,不是恒 true)
    assert.strictEqual(c.Game.events.eligible(ev, s, ev.when.slot[0] === 'morning' ? 'golden' : 'morning'), false,
      ev.id + ' 时段不符时不得入选');
  });
});

module.exports = { cases };
