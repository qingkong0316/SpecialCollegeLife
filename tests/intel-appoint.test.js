// tests/intel-appoint.test.js — P3c A4b：情报/出没表/预约引擎层
'use strict';
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

const ctx = H.makeContext();
['data/config.js','data/courses.js','data/locations.js','data/activities.js','data/npcs.js',
 'js/content.js','js/rng.js','js/state.js','js/clock.js','js/schedule.js','js/map.js',
 'js/economy.js','js/fatigue.js','js/activities.js','js/rules.js','js/effects.js',
 'js/events.js','js/social.js','js/intel.js','js/appointments.js','js/save.js','js/main.js']
  .forEach(f => H.load(ctx, f));
const G = ctx.Game;
const J = v => JSON.parse(JSON.stringify(v));
const S = seed => G.state.createInitialState(seed);
function enrolled(seed) {
  const s = S(seed);
  s.courses = ['math'];                // math: 周一早/周三早（data/courses.js:22）
  s.enrolled = true;
  return s;
}

// ---------- intel：条目面 + 可信度 + 出没裁决 ----------
test('intel add：校验链——坏 kind/坏可信度/无此人/坏地点/出没表无该行/该行无该地点各拒', () => {
  const s = S(1);
  assert.strictEqual(G.intel.add(s, { kind: 'ghost', certainty: 'confirmed' }).ok, false);
  assert.strictEqual(G.intel.add(s, { kind: 'npc_loc', npc: 'npc_lin', loc: 'lib',
    day: 1, slot: 'evening_class', certainty: 'maybe' }).ok, false);
  assert.strictEqual(G.intel.add(s, { kind: 'npc_loc', npc: 'nobody', loc: 'lib',
    day: 1, slot: 'evening_class', certainty: 'suspected' }).ok, false, '无此人');
  assert.ok(!G.intel.add(s, { kind: 'npc_loc', npc: 'npc_lin', loc: 'no_such_loc',
    day: 1, slot: 'evening_class', certainty: 'suspected' }).ok);
  assert.ok(!G.intel.add(s, { kind: 'npc_loc', npc: 'npc_lin', loc: 'lib',
    day: 2, slot: 'morning', certainty: 'suspected' }).ok, '出没表无 2-morning 行');
  assert.ok(!G.intel.add(s, { kind: 'npc_loc', npc: 'npc_lin', loc: 'gym',
    day: 1, slot: 'evening_class', certainty: 'suspected' }).ok, '1-evening_class 行不含 gym');
  assert.strictEqual(s.intel.length, 0, '拒绝路径零写入');
  const r = G.intel.add(s, { kind: 'npc_loc', npc: 'npc_lin', loc: 'lib',
    day: 1, slot: 'evening_class', certainty: 'suspected', source: 'wall' });
  assert.strictEqual(r.ok, true);
  assert.deepStrictEqual(J(r.entry), { id: 'il-npc_loc|npc_lin|lib|1|evening_class',
    kind: 'npc_loc', npc: 'npc_lin', loc: 'lib', day: 1, slot: 'evening_class',
    certainty: 'suspected', source: 'wall', expiresWeek: 0, expired: false });
});
test('intel 同键覆写翻转可信度（推测→确定的情报更新面），条目不膨胀', () => {
  const s = S(1);
  G.intel.add(s, { kind: 'npc_loc', npc: 'npc_lin', loc: 'lib', day: 1,
    slot: 'evening_class', certainty: 'suspected', source: 'wall' });
  const r = G.intel.add(s, { kind: 'npc_loc', npc: 'npc_lin', loc: 'lib', day: 1,
    slot: 'evening_class', certainty: 'confirmed', source: 'friend' });
  assert.strictEqual(r.updated, true);
  assert.strictEqual(s.intel.length, 1);
  assert.strictEqual(s.intel[0].certainty, 'confirmed');
});
test('intel belief：confirmed 优先；expired 条目不作信念', () => {
  const s = S(1);
  G.intel.add(s, { kind: 'npc_loc', npc: 'npc_lin', loc: 'tea_street', day: 1,
    slot: 'evening_class', certainty: 'suspected' });
  G.intel.add(s, { kind: 'npc_loc', npc: 'npc_lin', loc: 'lib', day: 1,
    slot: 'evening_class', certainty: 'confirmed' });
  const b = G.intel.belief(s, 'npc_lin', 1, 'evening_class');
  assert.strictEqual(b.loc, 'lib');
  assert.strictEqual(b.certainty, 'confirmed');
  const s2 = S(1); s2.week = 3;
  G.intel.add(s2, { kind: 'npc_loc', npc: 'npc_lin', loc: 'lib', day: 1,
    slot: 'evening_class', certainty: 'confirmed', expiresWeek: 2 });
  G.intel.onWeekEnd(s2);
  assert.strictEqual(s2.intel[0].expired, true, '时效过期翻旗(§7.7 变灰位)');
  assert.strictEqual(G.intel.belief(s2, 'npc_lin', 1, 'evening_class'), null);
});
test('intel whereAt：权重支=派生种子纯查询——同 seed 复放稳定、零烧 rngCounter、非出没行返 null', () => {
  const s = S(7);
  const w1 = G.intel.whereAt(s, 'npc_lin', 2, 1, 'evening_class');
  const w2 = G.intel.whereAt(s, 'npc_lin', 2, 1, 'evening_class');
  assert.deepStrictEqual(J(w1), J(w2), '决定论：两次裁决逐字段一致');
  assert.ok(['lib', 'tea_street'].indexOf(w1.loc) >= 0, '真相落在出没表行内: ' + w1.loc);
  assert.strictEqual(w1.mode, 'weighted');
  assert.strictEqual(s.rngCounter, 0, '出没抽样不烧 rngCounter（四入口铁律不破）');
  assert.strictEqual(G.intel.whereAt(s, 'npc_lin', 2, 4, 'morning'), null, '4-morning 无出行');
  assert.strictEqual(G.intel.whereAt(s, 'ghost_npc', 2, 1, 'evening_class'), null);
  // 不同 seed 的真相分布可不同（不硬钉单值——钉「可换但稳定」的语义位）
  const s8 = S(8);
  const v = G.intel.whereAt(s8, 'npc_lin', 2, 1, 'evening_class');
  assert.ok(['lib', 'tea_street'].indexOf(v.loc) >= 0);
  // 逐字节稳定钉走字符串面（两个宿主对象 strictEqual 必败引用不等）
  assert.strictEqual(JSON.stringify(v), JSON.stringify(G.intel.whereAt(s8, 'npc_lin', 2, 1, 'evening_class')));
});
test('intel whereAt：confirmed 情报钉死真相；推测不钉（可扑空，§7.1 成本面）', () => {
  const s = S(7);
  G.intel.add(s, { kind: 'npc_loc', npc: 'npc_lin', loc: 'lib', day: 1,
    slot: 'evening_class', certainty: 'suspected' });
  assert.strictEqual(G.intel.whereAt(s, 'npc_lin', 2, 1, 'evening_class').mode, 'weighted');
  G.intel.add(s, { kind: 'npc_loc', npc: 'npc_lin', loc: 'tea_street', day: 1,
    slot: 'evening_class', certainty: 'confirmed' });
  const w = G.intel.whereAt(s, 'npc_lin', 9, 1, 'evening_class');
  assert.strictEqual(w.mode, 'confirmed');
  assert.strictEqual(w.loc, 'tea_street', '确定=必出');
});
test('intel observe：亲见当场写 confirmed（推断→验证闭环）', () => {
  const s = S(7);
  const w = G.intel.whereAt(s, 'npc_lin', 2, 3, 'morning');
  const r = G.intel.observe(s, 'npc_lin', 2, 3, 'morning');
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.entry.certainty, 'confirmed');
  assert.strictEqual(r.entry.loc, w.loc, '亲见写的是真相格');
  assert.strictEqual(G.intel.whereAt(s, 'npc_lin', 5, 3, 'morning').mode, 'confirmed',
    '周网格信念钉死后各周同格必出（第 3 周课表定型后可预测，§7.1）');
});

// ---------- appointments：占双方时段 + 爽约代价 ----------
test('book：课占格拒（玩家时段占死）、过去/当段拒、同格互斥拒、形制拒', () => {
  const s = enrolled(3);
  s.week = 1; s.day = 1; s.slot = 0;                      // 周一早段=math 课
  const r1 = G.appointments.book(s, { npc: 'npc_lin', week: 2, day: 1,
    slot: 'morning', loc: 'lib' });
  assert.strictEqual(r1.ok, false);
  assert.ok(/已被课程占死/.test(r1.reasons.__slot));
  const r2 = G.appointments.book(s, { npc: 'npc_lin', week: 1, day: 1,
    slot: 'morning', loc: 'lib' });                       // 当段=不严格在未来
  assert.ok(!r2.ok, '当段不可约');
  const okg = G.appointments.book(s, { npc: 'npc_lin', week: 2, day: 1,
    slot: 'golden', loc: 'lib' });
  assert.strictEqual(okg.ok, true, J(okg));
  const dup = G.appointments.book(s, { npc: 'npc_zhao', week: 2, day: 1,
    slot: 'golden', loc: 'court' });
  assert.ok(!dup.ok && /已有约/.test(dup.reasons.__slot), '同段互斥=占玩家时段');
  assert.ok(!G.appointments.book(s, { npc: 'nobody', week: 2, day: 1,
    slot: 'golden', loc: 'lib' }).ok);
  assert.ok(!G.appointments.book(s, { npc: 'npc_lin', week: 99, day: 1,
    slot: 'golden', loc: 'lib' }).ok, '超出 18 周拒');
});
test('预约钉死出没（占 NPC 时段，覆盖情报与权重）；cancel 释放占位', () => {
  const s = enrolled(3);
  G.intel.add(s, { kind: 'npc_loc', npc: 'npc_lin', loc: 'tea_street', day: 1,
    slot: 'evening_class', certainty: 'confirmed' });
  const b = G.appointments.book(s, { npc: 'npc_lin', week: 2, day: 1,
    slot: 'evening_class', loc: 'lib' });
  assert.strictEqual(b.ok, true);
  const w = G.intel.whereAt(s, 'npc_lin', 2, 1, 'evening_class');
  assert.strictEqual(w.mode, 'appointment');
  assert.strictEqual(w.loc, 'lib', '约好的段一定在这——覆盖她的出没表/旧情报（§7.1）');
  assert.strictEqual(G.intel.whereAt(s, 'npc_lin', 2, 3, 'morning').mode, 'weighted',
    '未约的行不动');
  const c = G.appointments.cancel(s, b.appointment.id);
  assert.strictEqual(c.ok, true);
  assert.strictEqual(G.intel.whereAt(s, 'npc_lin', 2, 1, 'evening_class').mode, 'confirmed',
    '取消后回落到已确认情报');
  assert.strictEqual(G.appointments.cancel(s, 'ap-99').ok, false);
});
test('onSettle：赴约 kept 加好感、爽约扣好感+flag+顺势推阶——零烧 rng，返回值如实', () => {
  const s = enrolled(3);
  s.npcRelations.npc_lin = { affection: 20, stage: 1 };
  s.week = 2; s.day = 1; s.slot = 2;                     // 晚课前——约须严格在未来
  const b = G.appointments.book(s, { npc: 'npc_lin', week: 2, day: 1,
    slot: 'golden', loc: 'field' });
  assert.strictEqual(b.ok, true, J(b.reasons || {}));
  const rc = s.rngCounter;
  s.slot = 3; s.location = 'field';                      // 到点：黄金段赴约
  const kept = G.appointments.onSettle(s);
  assert.deepStrictEqual(J(kept), { appointment: 'ap-1', status: 'kept',
    affectionDelta: G.data.config.APPT_KEPT_AFFECTION });
  assert.strictEqual(s.npcRelations.npc_lin.affection, 20 + G.data.config.APPT_KEPT_AFFECTION);
  s.npcRelations.npc_zhao = { affection: 20, stage: 0 };  // 预置好感：AFFECTION_CAP [0,100] 会把 0-15 钳回 0
  const b2 = G.appointments.book(s, { npc: 'npc_zhao', week: 2, day: 2,
    slot: 'golden', loc: 'court' });                     // 已过段不可再约——第二约排到周二黄金段
  assert.strictEqual(b2.ok, true, J(b2.reasons || {}));
  s.day = 2; s.location = 'dorm';                        // 到点：放鸽子
  const cfgB = G.data.config.APPT_BROKE_AFFECTION;
  const broke = G.appointments.onSettle(s);
  assert.strictEqual(broke.status, 'broke');
  assert.strictEqual(s.npcRelations.npc_zhao.affection, 20 + cfgB);
  assert.strictEqual(s.flags.broke_promise_npc_zhao, true, '摩擦事件挂钩位（§10.4）');
  assert.strictEqual(s.rngCounter, rc, '预约裁决零抽样');
  assert.strictEqual(G.appointments.onSettle(s), null, '已终态不复裁决');
});
test('main.step 挂点：空表恒等（基线复放逐字节）+ 到点自动裁决 kept', () => {
  function full(seed, appt) {
    const s = S(seed);
    s.day = 7; s.slot = 3;                               // 跨周步
    if (appt) {
      s.week = 1; s.day = 1; s.slot = 3; s.location = 'field';
      s.appointments = [{ id: 'ap-1', npc: 'npc_lin', week: 1, day: 1,
        slot: 'golden', loc: 'field', status: 'pending', source: 'test' }];
    }
    const rep = {};
    G.main.step(s, rep);
    return s;
  }
  const a = full(5), b = full(5);
  assert.strictEqual(JSON.stringify(a), JSON.stringify(b), '空表挂点零扰动');
  assert.deepStrictEqual(J(a.appointments), []);
  const c = full(5, true);
  assert.strictEqual(c.appointments[0].status, 'kept');
  assert.strictEqual(c.npcRelations.npc_lin.affection, G.data.config.APPT_KEPT_AFFECTION);
});
test('intel.whereAt 无 appointments 模块在场也可用（缺席守卫）；源码级零 rngCounter 写', () => {
  const c2 = H.makeContext();
  ['data/config.js','data/locations.js','data/npcs.js','js/rng.js','js/state.js',
   'js/clock.js','js/intel.js'].forEach(f => H.load(c2, f));
  const s2 = c2.Game.state.createInitialState(9);
  const w = c2.Game.intel.whereAt(s2, 'npc_lin', 1, 1, 'evening_class');
  assert.ok(w && w.mode === 'weighted', '缺席 appointments 走权重支');
  ['js/social.js','js/intel.js','js/appointments.js'].forEach(f => {
    const src = fs.readFileSync(path.join(H.ROOT, f), 'utf8');
    assert.ok(!/rngCounter\s*(\+\+|\+=|=)/.test(src.replace(/\/\/.*$/gm, '')),
      f + ' 不得写 rngCounter（四入口铁律）');
  });
});

module.exports = { cases };
