// tests/checker.test.js — Task 10：js/checker.js 全逻辑（tools/checker.html 只是壳，不进测试）
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

// 装载链：config/clock/state/rules（brief 口径）+ rng/effects（events.pool 与 ATTR_KEYS 依赖）
// + locations/activities 数据 + 三个事件数据文件 + 被测 js/checker.js。
// Task11 追加 data/courses.js：事件数据工厂（main 考试 28 条/scripted 知识 14 条）装载时
// 即消费 Game.data.courses，载入顺序须先行——纯形制补齐，断言零改动。
// P3c 人物建档追加 data/npcs.js + world.npcs：为「现网出没表零错」总钉供数据面，
// 判定逻辑全在 js/checker.js（壳/world 只提供引用，零逻辑）——既有断言逐字不动。
function loadCk() {
  const c = H.makeContext();
  ['data/config.js', 'data/courses.js', 'js/clock.js', 'js/state.js', 'js/rules.js', 'js/rng.js',
   'js/effects.js', 'js/events.js',
   'data/locations.js', 'data/activities.js', 'data/npcs.js',
   'data/events/scripted.js', 'data/events/social.js', 'data/events/main.js', 'data/events/ambient.js',
   'js/checker.js'].forEach(f => H.load(c, f));
  c.world = function () {
    const locations = {}, activities = {};
    c.Game.data.locations.forEach(l => { locations[l.id] = l; });
    c.Game.data.activities.forEach(a => { activities[a.id] = a; });
    // P3c 人物建档：world.npcs 在场制（data/npcs.js 进对账面——上面的「全部事件零错」总钉
    // 从此同时守住出没表两条：loc ∈ locations、每行候选 ≥2）。
    return { locations, activities, events: c.Game.data.scripted, npcs: c.Game.data.npcs };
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

// ── 整枝终审修复波（Important 1/2 + Minor 批）──────────────────
test('checker: scene.portrait 与 scene.bg 同款 manifest 检查(终审 I2a,裁定并入 manifest-gap)', () => {
  const c = loadCk();
  const evs = [{ id: 'pt1', layer: 'main', when: {},
                 scene: { bg: 'bg-a', portrait: 'p-ghost', lines: ['a', 'b'] },
                 choices: [{ text: 'x', reply: { lines: ['一', '二'] }, effects: [] }] }];
  // manifest 缺席 → 同 bg 口径跳过（spec §3.6：本分支没有 W-美术时仍可跑）
  assert.deepStrictEqual(JSON.parse(JSON.stringify(
    c.Game.checker.checkAll(evs, c.world()))), []);
  // manifest 在场、只有 bg → scene.portrait 缺键报 manifest-gap
  c.Game.assets = { manifest: { 'bg-a': { path: 'a.png' } } };
  assert.ok(c.Game.checker.checkAll(evs, c.world())
    .some(e => e.code === 'manifest-gap' && e.msg === 'p-ghost'));
  // portrait 键在场 → 零 error（与 bg 同判据，不误伤）
  c.Game.assets = { manifest: { 'bg-a': { path: 'a.png' }, 'p-ghost': { path: 'p.png' } } };
  assert.deepStrictEqual(JSON.parse(JSON.stringify(
    c.Game.checker.checkAll(evs, c.world()))), []);
  delete c.Game.assets;
});
test('checker: when.attrs 键 ∉ {stress}∪ATTR_KEYS → bad-attr-key(终审 I2b 静默失效闸,复用既有 code)', () => {
  const c = loadCk();
  // 拼错的属性/资源键在运行期走 numOf→undefined → 条件永不满足且零报错——
  // 静默失效必须静态面拦截。
  const codes = codesOf(c, mkEv({ when: { attrs: { acedmic: '>=1' } } }));
  assert.ok(codes.indexOf('bad-attr-key') >= 0, JSON.stringify(codes));
  const codes2 = codesOf(c, mkEv({ when: { attrs: { money: '>=100' } } }));
  assert.ok(codes2.indexOf('bad-attr-key') >= 0, 'money 属资源键,when.attrs 白名单不含(终审裁定 {stress}∪五维)');
  // 合法口径不误伤：五维键与 stress 键均可
  const ok = codesOf(c, mkEv({ when: { attrs: { stress: '<=80', academic: '>=1' } } }));
  assert.strictEqual(ok.length, 0, JSON.stringify(ok));
});
test('checker: when.flags 引用的 flag 必须曾被池内事件写入 → missing-flag-ref(终审 I2c,spec §3.6 引用型 flag)', () => {
  const c = loadCk();
  // 口径（report 注明）：spec §3.6 "引用型 flag 的 id 存在"裁定为——when.flags（含 ! 取反）
  // 引用的 flag 名，必须 ∈ 传入池全部事件 effects 原子的 flag/setFlag 写入名集合。
  const writer = { id: 'f-w', layer: 'main', when: {}, choices: [
    { text: 'a', reply: { lines: ['一', '二'] },
      effects: [{ setFlag: 'f_set' }, { flag: 'f_plain' }] }] };
  const good = { id: 'f-g', layer: 'main', when: { flags: { f_set: true, '!f_plain': true } },
                 choices: [{ text: 'a', reply: { lines: ['一', '二'] }, effects: [] }] };
  assert.deepStrictEqual(JSON.parse(JSON.stringify(
    c.Game.checker.checkAll([writer, good], c.world()))), [], '池内有写入的引用必须零错');
  const ghost = { id: 'f-b', layer: 'main', when: { flags: { f_ghost: true, '!f_ghost2': true } },
                  choices: [{ text: 'a', reply: { lines: ['一', '二'] }, effects: [] }] };
  const got = c.Game.checker.checkAll([writer, ghost], c.world());
  assert.strictEqual(got.filter(e => e.code === 'missing-flag-ref').length, 2,
    JSON.stringify(got));  // ! 取反同样按裸名对账
});
test('checker: explain 缺顶层 when → 头部中文 reason(终审 Minor6,与 R-P2-4b 抽取闸对齐)', () => {
  const c = loadCk();
  const s = c.Game.state.createInitialState(1);
  const rs = c.Game.checker.explain({ id: 'n0', layer: 'main', choices: [] }, s, 'golden');
  assert.strictEqual(rs.length, 1, JSON.stringify(rs));
  assert.ok(rs[0].indexOf('缺顶层 when') >= 0 && rs[0].indexOf('引擎不抽') >= 0, rs[0]);
});
test('checker: explainAll 逐事件对开局态出中文 reason 行(终审 I1,壳只 map+渲染)', () => {
  const c = loadCk();
  const s = c.Game.state.createInitialState(1); s.week = 12;
  const rows = c.Game.checker.explainAll([
    { id: 'x1', layer: 'main', when: { week: [2, 9] }, choices: [] },
    { id: 'x2', layer: 'main', choices: [] }
  ], s, 'golden');
  assert.strictEqual(rows.length, 2);
  assert.strictEqual(rows[0].id, 'x1');
  assert.ok(rows[0].reasons.join('|').indexOf('周数') >= 0, JSON.stringify(rows[0]));    // 中文头
  assert.ok(rows[0].reasons.join('|').indexOf('week=12') >= 0, JSON.stringify(rows[0])); // 条件名与实际值(§5 brief)
  assert.ok(rows[1].reasons.join('|').indexOf('缺顶层 when') >= 0);
});
test('checker: effects/clock 装载链缺席 → fail-loud 即抛(终审 Minor,兜底枚举已删)', () => {
  // ATTR_FALLBACK/SLOT_FALLBACK 删除：装载链必先行，缺依赖不再静默走兜底表。
  const noFx = H.makeContext();
  ['data/config.js', 'js/clock.js', 'js/state.js', 'js/rules.js', 'js/events.js',
   'data/locations.js', 'data/activities.js'].forEach(f => H.load(noFx, f));
  H.load(noFx, 'js/checker.js');
  assert.throws(() => noFx.Game.checker.checkAll([], { locations: {}, activities: {} }),
                /ATTR_KEYS/);
  const noClk = H.makeContext();
  ['data/config.js', 'js/state.js', 'js/rules.js', 'js/effects.js', 'js/events.js',
   'data/locations.js', 'data/activities.js'].forEach(f => H.load(noClk, f));
  H.load(noClk, 'js/checker.js');
  assert.throws(() => noClk.Game.checker.checkAll([], { locations: {}, activities: {} }),
                /SLOTS/);
});

test('checker: npcs 出没表对账——坏 loc 复用 bad-location、行候选<2 记 bad-schedule-row，现网表零错(P3c 人物建档)', () => {
  const c = loadCk();
  const goodNpcs = [{ id: 'npc_ok',
                      schedule: { '1-morning': [{ loc: 'lib', w: 5 }, { loc: 'club', w: 5 }] } }];
  // 现网 data/npcs.js（经 c.world() 注入 npcs）已由上面「当前全部事件零错」总钉守住；
  // 此处再单钉一次，防日后 events 面变红把 npcs 面的信号一起淹掉。
  const live = c.Game.checker.checkAll(c.Game.events.pool(), c.world());
  assert.deepStrictEqual(JSON.parse(JSON.stringify(
    live.filter(e => e.code === 'bad-location' || e.code === 'bad-schedule-row'))), [],
    '现网出没表两条都过: ' + JSON.stringify(live));
  // 红样①：行内引用不存在地点 → bad-location（与 when.location 同 code，复用不增殖）
  const badLoc = [{ id: 'npc_x', schedule: { '1-morning': [{ loc: 'lib', w: 5 },
                                                            { loc: 'no_such_loc', w: 5 }] } }];
  const gotLoc = c.Game.checker.checkAll([], Object.assign(c.world(), { npcs: badLoc }));
  assert.ok(gotLoc.some(e => e.code === 'bad-location' && e.id === 'npc_x'),
    JSON.stringify(gotLoc));
  // 红样②：单候选行（100% 必出＝§7.1 靠推断堵人失效）→ bad-schedule-row
  const thin = [{ id: 'npc_y', schedule: { '3-golden': [{ loc: 'lib', w: 10 }] } }];
  assert.ok(c.Game.checker.checkAll([], Object.assign(c.world(), { npcs: thin }))
    .some(e => e.code === 'bad-schedule-row' && e.id === 'npc_y'), '单候选行必红');
  // 合规样不误伤 + world.npcs 缺席跳过（vm 旧清单零破坏，同 courses/endings 在场制）
  assert.deepStrictEqual(JSON.parse(JSON.stringify(
    c.Game.checker.checkAll([], Object.assign(c.world(), { npcs: goodNpcs })))), []);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(
    c.Game.checker.checkAll([], { locations: c.world().locations }))), [],
    'npcs 缺席 ⇒ 两条判定跳过（在场制）');
});

module.exports = { cases };
