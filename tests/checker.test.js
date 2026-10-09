// tests/checker.test.js — Task 10：js/checker.js 全逻辑（tools/checker.html 只是壳，不进测试）
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

// 装载链：config/clock/state/rules（brief 口径）+ rng/effects（events.pool 与 ATTR_KEYS 依赖）
// + locations/activities 数据 + 三个事件数据文件 + 被测 js/checker.js。
function loadCk() {
  const c = H.makeContext();
  ['data/config.js', 'js/clock.js', 'js/state.js', 'js/rules.js', 'js/rng.js',
   'js/effects.js', 'js/events.js',
   'data/locations.js', 'data/activities.js',
   'data/events/scripted.js', 'data/events/main.js', 'data/events/ambient.js',
   'js/checker.js'].forEach(f => H.load(c, f));
  c.world = function () {
    const locations = {}, activities = {};
    c.Game.data.locations.forEach(l => { locations[l.id] = l; });
    c.Game.data.activities.forEach(a => { activities[a.id] = a; });
    return { locations, activities, events: c.Game.data.scripted };
  };
  return c;
}
// 合成事件公共壳：除注入键外全合规，保证红样只钉目标 code。
function mkEv(over) {
  const base = { id: 't1', layer: 'main', when: {}, choices: [
    { text: 'a', reply: { lines: ['一', '二'] }, effects: [] }] };
  return [Object.assign(base, over)];
}
function codesOf(c, evs) {
  return c.Game.checker.checkAll(evs, c.world()).map(e => e.code);
}

// ── brief 原文六条 ─────────────────────────────────────────────
test('checker: 当前全部事件零错(验收 1)', () => {
  const c = loadCk();
  const errs = c.Game.checker.checkAll(c.Game.events.pool(), c.world());
  assert.deepStrictEqual(JSON.parse(JSON.stringify(errs)), []);
});
test('checker: 缺 reply 报错(验收 1 后半,fixture)', () => {
  const c = loadCk();
  const bad = [{ id: 'x1', layer: 'main', when: {}, choices: [
    { text: 'a', effects: [] }, { text: 'b', reply: { lines: ['只有一行'] } } ] }];
  const codes = c.Game.checker.checkAll(bad, c.world()).map(e => e.code);
  assert.ok(codes.indexOf('missing-reply') >= 0);
});
test('checker: dup id / 坏地点 / 坏时段 / 坏 source / queueEvent 悬空', () => {
  const c = loadCk();
  const bad = [
    { id: 'd1', layer: 'main', when: {}, choices: [{ text: 'a', reply: { lines: ['一', '二'] }, effects: [{ queueEvent: 'ghost' }] }] },
    { id: 'd1', layer: 'ambient', when: { location: 'nowhere', slot: ['nightcap'] },
      source: 'magic', choices: [{ text: 'a', reply: { lines: ['一', '二'] }, effects: [] }] }];
  const got = c.Game.checker.checkAll(bad, c.world());
  const codes = got.map(e => e.code);
  ['dup-id', 'bad-location', 'bad-slot', 'bad-source', 'missing-event-ref']
    .forEach(want => assert.ok(codes.indexOf(want) >= 0, '应检出 ' + want));
});
test('checker: when 未知字段 → unknown-when-field 警告级仍列出', () => {
  const c = loadCk();
  const evs = [{ id: 'w1', layer: 'main', when: { moon: 'full' },
                 choices: [{ text: 'a', reply: { lines: ['一', '二'] }, effects: [] }] }];
  assert.ok(c.Game.checker.checkAll(evs, c.world())
    .some(e => e.code === 'unknown-when-field'));
});
test('checker: explain 给逐条件原因(验收 2)', () => {
  const c = loadCk();
  const s = c.Game.state.createInitialState(1); s.week = 12;
  const ev = { id: 'e1', layer: 'main', when: { week: [2, 9], slot: ['golden'] }, choices: [] };
  const rs = c.Game.checker.explain(ev, s, 'midday').join('|');
  assert.ok(rs.indexOf('week') >= 0 && rs.indexOf('slot') >= 0, rs);
});
test('checker: manifest 缺席时立绘校验跳过、在场时缺键报 manifest-gap', () => {
  const c = loadCk();
  const evs = [{ id: 'p1', layer: 'main', when: {},
                 scene: { bg: 'bg-dorm', lines: ['a', 'b'] },
                 choices: [{ text: 'x', reply: { lines: ['一', '二'], portrait: 'nope' }, effects: [] }] }];
  assert.deepStrictEqual(JSON.parse(JSON.stringify(
    c.Game.checker.checkAll(evs, c.world()))), []);                 // 无 assets → 跳过
  c.Game.assets = { manifest: { 'bg-dorm': { path: 'a.png' } } };   // 只有 bg
  assert.ok(c.Game.checker.checkAll(evs, c.world())
    .some(e => e.code === 'manifest-gap' && e.id === 'p1'));
});

// ── ledger 移交硬验收累加项（Task 2/5/6/7/9 各轮）─────────────
test('checker: addAttr/setAttr 键 ∉ ATTR_KEYS 五键 → bad-attr-key(Task3/9 移交)', () => {
  const c = loadCk();
  const codes = codesOf(c, mkEv({ choices: [
    { text: 'a', reply: { lines: ['一', '二'] },
      effects: [{ addAttr: ['chinese', 1] }, { setAttr: ['stress', 5] }] }] }));
  assert.ok(codes.indexOf('bad-attr-key') >= 0, JSON.stringify(codes));
  // 五键白名单样本不误伤（attr 键合法 ≠ 必红）
  const ok = codesOf(c, mkEv({ choices: [
    { text: 'a', reply: { lines: ['一', '二'] },
      effects: [{ addAttr: ['academic', 1] }, { setAttr: ['selfreliance', 2] }] }] }));
  assert.strictEqual(ok.length, 0, JSON.stringify(ok));
});
test('checker: addStress 非数字 → bad-stress-value(Task9 累单)', () => {
  const c = loadCk();
  const codes = codesOf(c, mkEv({ choices: [
    { text: 'a', reply: { lines: ['一', '二'] },
      effects: [{ addStress: '3' }, { addStress: NaN }] }] }));
  assert.ok(codes.indexOf('bad-stress-value') >= 0, JSON.stringify(codes));
});
test('checker: week/slot 形制 → bad-when-shape(Task2 移交,含 slot 字符串 reason 拼接地雷)', () => {
  const c = loadCk();
  // 地雷本尊：when.slot 为字符串时 rules.evalWhen 的 when.slot.join(',') 会抛；
  // checker 必须先形制红、且对形制畸形事件跳过 unknown-field 扫描（自身不抛）。
  const codes = codesOf(c, mkEv({ when: { slot: 'golden' } }));
  assert.ok(codes.indexOf('bad-when-shape') >= 0, JSON.stringify(codes));
  assert.ok(codesOf(c, mkEv({ when: { week: 5 } })).indexOf('bad-when-shape') >= 0);
  assert.ok(codesOf(c, mkEv({ when: { week: [2] } })).indexOf('bad-when-shape') >= 0);
  assert.ok(codesOf(c, mkEv({ when: { week: ['a', 'b'] } })).indexOf('bad-when-shape') >= 0);
});
test('checker: when/where once 镜像不一致 → warning 不算 error(Task7 移交)', () => {
  const c = loadCk();
  const evs = [{ id: 'o1', layer: 'scripted', when: { once: true }, where: { once: false },
                 choices: [{ text: 'a', reply: { lines: ['一', '二'] }, effects: [] }] }];
  const errs = c.Game.checker.checkAll(evs, c.world());
  assert.deepStrictEqual(JSON.parse(JSON.stringify(errs)), []);     // warning 级：零 error
  assert.strictEqual(errs.warnings.length, 1);
  assert.strictEqual(errs.warnings[0].code, 'once-mismatch');
  assert.strictEqual(errs.warnings[0].id, 'o1');
});
test('checker: 现网跨池(scripted+main+ambient)id 唯一 + 合成撞号 dup-id(Task7 移交)', () => {
  const c = loadCk();
  // 现网三面：pool() 合集 dup-id 零错已由'当前全部事件零错'总钉；此处钉跨层撞号归 dup-id。
  const evs = [
    { id: 'amb-001', layer: 'scripted', when: {},
      choices: [{ text: 'a', reply: { lines: ['一', '二'] }, effects: [] }] },
    { id: 'amb-001', layer: 'ambient', weight: 1, when: {},
      choices: [{ text: 'a', reply: { lines: ['一', '二'] }, effects: [] }] }];
  assert.ok(c.Game.checker.checkAll(evs, c.world())
    .some(e => e.code === 'dup-id' && e.id === 'amb-001'));
});
test('checker: ambient weight 负值/池内全零 → bad-weight(Task5 移交)', () => {
  const c = loadCk();
  assert.ok(codesOf(c, mkEv({ layer: 'ambient', weight: -1 })).indexOf('bad-weight') >= 0);
  assert.ok(codesOf(c, mkEv({ layer: 'ambient', weight: 'x' })).indexOf('bad-weight') >= 0);
  // 池级：ambient 池存在但无一正权重 → 抽样恒退化，必红
  const zeroPool = [
    { id: 'z1', layer: 'ambient', weight: 0, when: {}, choices: [] },
    { id: 'z2', layer: 'ambient', weight: 0, when: {}, choices: [] }];
  assert.ok(c.Game.checker.checkAll(zeroPool, c.world())
    .some(e => e.code === 'bad-weight' && e.id === 'ambient-pool'));
});
test('checker: 事件顶层 when 必填、ambient 顶层 weight 必填 → missing-field(Task6 移交)', () => {
  const c = loadCk();
  const noWhen = [{ id: 'f1', layer: 'main', choices: [] }];
  assert.ok(codesOf(c, noWhen).indexOf('missing-field') >= 0);
  const noWeight = [{ id: 'f2', layer: 'ambient', when: {}, choices: [] }];
  assert.ok(codesOf(c, noWeight).indexOf('missing-field') >= 0);
  // 注：weight 必填收敛在 ambient 池——main 层 weight 无消费面，且 brief manifest 测试
  // 钉死 layer:'main' 无 weight 合成事件必须零 error（测试即契约）。
});
test('checker: reply 行数 2–5 越界 → missing-reply(Task9 累单,brief 原 code 内折行数)', () => {
  const c = loadCk();
  assert.ok(codesOf(c, mkEv({ choices: [
    { text: 'a', reply: { lines: ['一', '二', '三', '四', '五', '六'] }, effects: [] }] }))
    .indexOf('missing-reply') >= 0);
  assert.ok(codesOf(c, mkEv({ choices: [
    { text: 'a', reply: { lines: [] }, effects: [] }] }))
    .indexOf('missing-reply') >= 0);
});
test('checker: where 字段不是非法 when 键(ledger pre-flight #4 钉)', () => {
  const c = loadCk();
  // scripted 现网形态：顶层 where 保留作 e2e 锚点，checker 不得判非法。
  const evs = [{ id: 'h1', layer: 'scripted', when: {},
                 where: { location: 'dorm', slot: ['golden'], week: [2, 9], once: true },
                 choices: [{ text: 'a', reply: { lines: ['一', '二'] }, effects: [] }] }];
  assert.deepStrictEqual(JSON.parse(JSON.stringify(
    c.Game.checker.checkAll(evs, c.world()))), []);
});
test('checker: 现网 warnings 零钉 + ATTR_KEYS 单源来自 effects.js', () => {
  const c = loadCk();
  const errs = c.Game.checker.checkAll(c.Game.events.pool(), c.world());
  assert.strictEqual(errs.warnings.length, 0, JSON.stringify(errs.warnings));
  // 白名单不是复制粘贴的第二真理源：effects.js 导出 ATTR_KEYS，checker 直接消费。
  assert.deepStrictEqual(JSON.parse(JSON.stringify(c.Game.effects.ATTR_KEYS)),
                         { academic: 1, network: 1, experience: 1, self: 1, selfreliance: 1 });
});

module.exports = { cases };
