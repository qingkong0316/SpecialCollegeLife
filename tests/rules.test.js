// tests/rules.test.js
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }
function loadRules() {
  const c = H.makeContext();
  ['data/config.js','js/state.js','js/rules.js'].forEach(f => H.load(c, f));
  return c;
}
function st(c) { return c.Game.state.createInitialState(1); }

test('rules: 空 when 恒真', () => {
  const c = loadRules();
  const r = c.Game.rules.evalWhen(undefined, st(c), 'golden');
  assert.strictEqual(r.ok, true); assert.strictEqual(r.reasons.length, 0);
});
test('rules: week 区间', () => {
  const c = loadRules(); const s = st(c); s.week = 10;
  assert.strictEqual(c.Game.rules.evalWhen({week:[2,9]}, s, 'golden').ok, false);
  assert.strictEqual(c.Game.rules.evalWhen({week:[2,10]}, s, 'golden').ok, true);
});
test('rules: slot 与 location 集合成员', () => {
  const c = loadRules(); const s = st(c); s.location = 'lib';
  assert.strictEqual(c.Game.rules.evalWhen({slot:['golden'],location:'lib'}, s, 'midday').ok, false);
  assert.strictEqual(c.Game.rules.evalWhen({slot:['golden','midday'],location:['lib','dorm']}, s, 'midday').ok, true);
  assert.strictEqual(c.Game.rules.evalWhen({location:'dorm'}, s, 'midday').ok, false);
});
test('rules: attrs 读 resources 与 attrs，五种比较符', () => {
  const c = loadRules(); const s = st(c);
  s.resources.money = 500; s.attrs.stress = 40;
  assert.strictEqual(c.Game.rules.evalWhen({attrs:{money:'<=600'}}, s, 'golden').ok, true);
  assert.strictEqual(c.Game.rules.evalWhen({attrs:{money:'<600'}}, s, 'golden').ok, true);
  assert.strictEqual(c.Game.rules.evalWhen({attrs:{stress:'>=40'}}, s, 'golden').ok, true);
  assert.strictEqual(c.Game.rules.evalWhen({attrs:{stress:'>40'}}, s, 'golden').ok, false);
  assert.strictEqual(c.Game.rules.evalWhen({attrs:{stress:'==40'}}, s, 'golden').ok, true);
});
test('rules: attrs 未知键或不合法表达式 → 不触', () => {
  const c = loadRules(); const s = st(c);
  assert.strictEqual(c.Game.rules.evalWhen({attrs:{hp:'>=1'}}, s, 'golden').ok, false);
  assert.strictEqual(c.Game.rules.evalWhen({attrs:{money:'>= 2 || alert(1)'}}, s, 'golden').ok, false);
});
test('rules: flags 存在性与取反', () => {
  const c = loadRules(); const s = st(c); s.flags.seen = true;
  assert.strictEqual(c.Game.rules.evalWhen({flags:{seen:true}}, s, 'golden').ok, true);
  assert.strictEqual(c.Game.rules.evalWhen({flags:{'!seen':true}}, s, 'golden').ok, false);
  assert.strictEqual(c.Game.rules.evalWhen({flags:{'!met_li':true}}, s, 'golden').ok, true);
});
test('rules: npc affection 缺关系按 0', () => {
  const c = loadRules(); const s = st(c);
  assert.strictEqual(c.Game.rules.evalWhen({npc:{li:{affection:'>=30'}}}, s, 'golden').ok, false);
  s.npcRelations.li = { affection: 35, stage: 2 };
  assert.strictEqual(c.Game.rules.evalWhen({npc:{li:{affection:'>=30'}}}, s, 'golden').ok, true);
});
test('rules: returnHour 通道（lastReturnHour 缺省 -1）', () => {
  const c = loadRules(); const s = st(c);
  assert.strictEqual(c.Game.rules.evalWhen({returnHour:'>=2'}, s, 'golden').ok, false);
  s.lastReturnHour = 3;
  assert.strictEqual(c.Game.rules.evalWhen({returnHour:'>=2'}, s, 'golden').ok, true);
});
test('rules: 未知字段 → 不触并记 reason', () => {
  const c = loadRules(); const s = st(c);
  const r = c.Game.rules.evalWhen({moon:'full'}, s, 'golden');
  assert.strictEqual(r.ok, false);
  assert.ok(r.reasons.join('|').indexOf('moon') >= 0, 'reason 应含字段名');
});
test('rules: reasons 逐条给“为什么没触发”', () => {
  const c = loadRules(); const s = st(c); s.week = 12;
  const r = c.Game.rules.evalWhen({week:[2,9], slot:['golden']}, s, 'morning');
  assert.strictEqual(r.ok, false);
  const j = r.reasons.join('|');
  assert.ok(j.indexOf('week') >= 0 && j.indexOf('slot') >= 0, j);
});
test('rules: once/weight 字段被忽略不判', () => {
  const c = loadRules(); const s = st(c);
  assert.strictEqual(c.Game.rules.evalWhen({once:true, weight:5}, s, 'golden').ok, true);
});
test('rules: 畸形 slot 字符串不抛——reason 构造 String() 化(终审 Minor join 地雷排雷)', () => {
  const c = loadRules(); const s = st(c);
  // when.slot 为字符串(Task2 移交地雷):旧实现 reason 拼接 when.slot.join(',') 必抛 TypeError。
  // 排雷后:不抛、ok=false、reason 含实际值与列表文本(数组 String() 化即 join(',') 逐字同文)。
  const r = c.Game.rules.evalWhen({ slot: 'golden' }, s, 'midday');
  assert.strictEqual(r.ok, false);
  assert.ok(r.reasons.join('|').indexOf('not in golden') >= 0, JSON.stringify(r.reasons));
  const a = c.Game.rules.evalWhen({ slot: ['golden', 'midday'] }, s, 'morning');
  assert.ok(a.reasons.join('|').indexOf('not in golden,midday') >= 0, JSON.stringify(a.reasons));
});

module.exports = { cases };
