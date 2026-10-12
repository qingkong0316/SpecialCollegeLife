// tests/social.test.js — P3c A4a：好感阶段推进 + data/npcs.js 建档契约
// 2026-10-13 人物建档波（docs/人物设定.md §3.1 T1）：原「名字带占位」钉**具名替换强化**
// （非删除、非弱化）——人物内容已按文档 §2 定稿转正，占位口径作废。旧钉
// `assert.ok(n.name.indexOf('占位') >= 0, '人物内容必须占位（用户明令）')` 的替换理由登记：
// ①文档 §3.1 T1 明文要求改写为「name 非空、2–4 字、不含『占位』＋每人必须有 archetype」；
// ②替换后判定面严格严于旧钉（旧=只查「含占位」，新=非空 + 2–4 字中文 + 不含「占位」
//   + archetype 非空且不含「占位」四面齐查），任何回退成占位串/缺人设的数据仍会红；
//   任何退化为占位串的数据仍会红；③阈值/出没表其余既有钉逐字不动（阈值保留 A4 原值，
//   正是为了不触碰 :46-67 的 48/72 硬钉——见 data/npcs.js 文件头「阈值纪律」）。
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

const ctx = H.makeContext();
['data/config.js', 'data/locations.js', 'data/npcs.js',
 'js/rng.js', 'js/state.js', 'js/effects.js', 'js/social.js']
  .forEach(f => H.load(ctx, f));
const G = ctx.Game;
const J = v => JSON.parse(JSON.stringify(v));
const S = () => G.state.createInitialState(1);

test('A4 数据契约：npcs 建档条目——id 唯一、正式姓名（非占位）+archetype 在场、出没表 loc∈locations/键形制合法、阈值严格递增', () => {
  const npcs = G.data.npcs;
  assert.ok(Array.isArray(npcs) && npcs.length >= 2, '至少两个正式建档人物');
  const locIds = {}; G.data.locations.forEach(l => { locIds[l.id] = 1; });
  const SLOT = { morning: 1, midday: 1, evening_class: 1, golden: 1 };
  const seen = {};
  npcs.forEach(n => {
    assert.ok(!seen[n.id], 'id 重复 ' + n.id); seen[n.id] = 1;
    // 具名替换强化（旧钉「必须含占位」已随人物转正作废，理由见文件头）：
    // 非空 + 2–4 字中文名 + 不含「占位」，三面任一退化即红。
    assert.ok(typeof n.name === 'string' && n.name.length > 0, n.id + ' 缺姓名');
    assert.ok(/^[\u4e00-\u9fa5·]{2,4}$/.test(n.name), n.id + ' 姓名须 2–4 字中文: ' + n.name);
    assert.ok(n.name.indexOf('占位') < 0, n.id + ' 人物内容已建档转正，不得回退占位串');
    assert.ok(typeof n.archetype === 'string' && n.archetype.length > 0,
      n.id + ' 缺一句话人设 archetype');
    assert.ok(n.archetype.indexOf('占位') < 0, n.id + ' archetype 不得是占位串');
    let prev = 0;
    Object.keys(n.stageThresholds).map(Number).sort((a, b) => a - b).forEach(st => {
      assert.ok(st >= 1 && st <= 4, '阶段键 ∈1..4');
      assert.ok(n.stageThresholds[st] > prev, '阈值必须严格递增');
      prev = n.stageThresholds[st];
    });
    Object.keys(n.schedule).forEach(k => {
      const m = /^([1-7])-([a-z_]+)$/.exec(k);
      assert.ok(m, n.id + ' 出没表键形制 day-slot: ' + k);
      assert.ok(SLOT[m[2]], n.id + ' 非法段名 ' + m[2]);
      n.schedule[k].forEach(e => {
        assert.ok(locIds[e.loc], n.id + ' 出没表引用不存在地点 ' + e.loc);
        assert.strictEqual(typeof e.w, 'number');
        assert.ok(e.w > 0, '权重必须为正');
      });
    });
  });
});

test('social: 阈值逐级连跳，阶段≥3 被关键事件 flag 闸停（曝光刷不出暧昧）', () => {
  const s = S();
  G.effects.apply(s, [{ addAffection: ['npc_lin', 30] }]);   // 好感过 1/2 阈值、未到 3 的 48
  // P3d W5a 闭环具名调整：effects.addAffection 现顺势自动推阶（覆盖率波），
  // 显式 advance 由「0→2」变幂等「2→2」——连跳与 flag 闸语义全保留。
  assert.strictEqual(G.social.stageOf(s, 'npc_lin'), 2, 'effect 后已在阶段 2');
  let r = G.social.advance(s, 'npc_lin');
  assert.strictEqual(r.from, 2);
  assert.strictEqual(r.to, 2);
  assert.ok(/好感 30 < 阈值 48/.test(r.stoppedReason), '停在 2：' + r.stoppedReason);
  s.npcRelations.npc_lin.affection = 50;                      // 好感够 3 但无关键事件
  r = G.social.advance(s, 'npc_lin');
  assert.strictEqual(r.to, 2);
  assert.ok(/个人线关键事件/.test(r.stoppedReason), 'flag 闸停暧昧：' + r.stoppedReason);
  s.flags.keyevt_npc_lin_3 = true;                            // 内容批次写入形制
  r = G.social.advance(s, 'npc_lin');
  assert.strictEqual(r.to, 3);
  assert.strictEqual(G.social.stageOf(s, 'npc_lin'), 3);
  s.npcRelations.npc_lin.affection = 80;                      // 好感够 4(72) 但仍无关键事件
  r = G.social.advance(s, 'npc_lin');                         // 4 仍需自己的 keyevt
  assert.ok(/阶段 4 需个人线关键事件/.test(r.stoppedReason));
  s.flags.keyevt_npc_lin_4 = true;
  r = G.social.advance(s, 'npc_lin');
  assert.strictEqual(r.to, 4);
  r = G.social.advance(s, 'npc_lin');
  assert.strictEqual(r.to, 4);
  assert.ok(/已到顶/.test(r.stoppedReason), '阶段 5 不存在（§7.3 五阶段）');
});
test('social: 好感不足停级 / 幂等复进零副作用 / 零烧 rng', () => {
  const s = S();
  s.npcRelations.npc_zhao = { affection: 5, stage: 0 };
  const r = G.social.advance(s, 'npc_zhao');
  assert.strictEqual(r.to, 0);
  assert.ok(/好感 5 < 阈值/.test(r.stoppedReason));
  s.npcRelations.npc_zhao.affection = 9;
  assert.strictEqual(G.social.advance(s, 'npc_zhao').to, 1);
  const rc = s.rngCounter;
  assert.strictEqual(G.social.advance(s, 'npc_zhao').to, 1, '幂等：已到位不再进');
  assert.strictEqual(s.rngCounter, rc, '阶段推进零抽样');
});
test('social: 只升不降（维护衰减不在本批），未知 id 走默认阈值表可进 1', () => {
  const s = S();
  s.npcRelations.npc_lin = { affection: 0, stage: 2 };        // 高位不回拨
  s.flags.any = true;
  assert.strictEqual(G.social.advance(s, 'npc_lin').to, 2);
  const s2 = S();
  s2.npcRelations.npc_ghost = { affection: 25, stage: 0 };
  const r2 = G.social.advance(s2, 'npc_ghost');               // 数据缺席→默认阈值表(占位)
  assert.strictEqual(r2.to, 2, '未知 id 走 config 默认表');
});
test('social: canAdvance 只读——判定不写 stage', () => {
  const s = S();
  s.npcRelations.npc_lin = { affection: 10, stage: 0 };
  const before = J(s.npcRelations.npc_lin);
  G.social.canAdvance(s, 'npc_lin');
  assert.deepStrictEqual(J(s.npcRelations.npc_lin), before);
});

module.exports = { cases };
