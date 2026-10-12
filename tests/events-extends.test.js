// tests/events-extends.test.js — 规范五条 · #4：事件继承 extends（2026-10-13）
// 契约面（mini-spec docs/superpowers/specs/2026-10-13-event-extends-design.md）：
// 深合并父为基底 / 子覆盖同名键 / choices 整组覆盖不拼接 / 无 extends 逐字节零影响 /
// 悬空父与成环容忍 / 幂等复跑 / 父条目与原桶零污染 / 零烧 rng。
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

function loadEv() {
  const c = H.makeContext();
  ['data/config.js', 'js/state.js', 'js/rules.js', 'js/rng.js', 'js/events.js']
    .forEach(f => H.load(c, f));
  c.Game.data.scripted = [];
  c.Game.data.eventsMain = [];
  c.Game.data.ambient = [];
  c.Game.data.eventsSocial = [];
  return c;
}
// 生产内容面（真数据装载，供「现网零影响」逐字节钉）
function loadReal() {
  const c = H.makeContext();
  ['data/config.js', 'data/courses.js', 'data/locations.js', 'data/activities.js', 'data/npcs.js',
   'data/events/scripted.js', 'data/events/social.js', 'data/events/main.js',
   'data/events/ambient.js', 'js/state.js', 'js/rng.js', 'js/clock.js', 'js/rules.js',
   'js/effects.js', 'js/events.js'].forEach(f => H.load(c, f));
  return c;
}

const PARENT = {
  id: 'px-parent', layer: 'scripted', source: 'academic', weight: 3,
  when: { week: [2, 9], slot: ['morning'], location: 'lib' },
  where: { location: 'lib', slot: ['morning'], week: [2, 9], once: true },
  scene: { bg: 'lib', portrait: null, lines: ['父第一行', '父第二行'] },
  choices: [
    { text: '父选1', reply: { lines: ['父答一', '父答二'] }, effects: [{ flag: 'p1' }] },
    { text: '父选2', reply: { lines: ['父答一', '父答二'] }, effects: [{ flag: 'p2' }] },
    { text: '父选3', reply: { lines: ['父答一', '父答二'] }, effects: [{ flag: 'p3' }] }
  ]
};
function child(over) {
  return Object.assign({ id: 'px-child', extends: 'px-parent' }, over);
}

test('events extends: 继承合并正确——父作基底，子只写差异位（when 深合、标量与数组覆盖）', () => {
  const c = loadEv();
  c.Game.data.scripted = [PARENT, child({
    scene: { lines: ['子第一行', '子第二行'] },
    when: { slot: ['golden'] },
    choices: [{ text: '子选1', reply: { lines: ['子答一', '子答二'] }, effects: [{ flag: 'c1' }] }]
  })];
  const pool = c.Game.events.pool();
  const ev = pool.filter(e => e.id === 'px-child')[0];
  assert.strictEqual(ev.when.week.join(','), '2,9', '未覆写的 when.week 走父基底');
  assert.strictEqual(ev.when.location, 'lib', '未覆写的 when.location 走父基底');
  assert.deepStrictEqual(host(ev.when.slot), ['golden'], '子覆写的 when.slot 覆盖同名键');
  assert.strictEqual(ev.where.once, true, 'where 位（once 形位）从父继承');
  assert.strictEqual(ev.source, 'academic', '顶层标量从父继承');
  assert.strictEqual(ev.weight, 3, 'weight 从父继承（ambientPick 面依赖）');
  assert.strictEqual(ev.scene.bg, 'lib', 'scene 深合：未覆写的 bg 走父');
  assert.deepStrictEqual(host(ev.scene.lines), ['子第一行', '子第二行'], 'scene.lines 数组整组覆盖');
  assert.strictEqual(ev.id, 'px-child', '子 id 不被父覆盖');
  assert.ok(!('extends' in ev), '归一产物删掉 extends 键');
});
test('events extends: 子覆盖父——choices 整组替换不拼接（父 3 条 + 子 1 条 ⇒ 恰 1 条）', () => {
  const c = loadEv();
  c.Game.data.scripted = [PARENT, child({
    choices: [{ text: '子独此一份', reply: { lines: ['答一', '答二'] }, effects: [] }]
  })];
  const ev = c.Game.events.pool().filter(e => e.id === 'px-child')[0];
  assert.strictEqual(ev.choices.length, 1, 'choices 不拼接（否则 4 条）');
  assert.strictEqual(ev.choices[0].text, '子独此一份', '子选项整组生效');
  assert.strictEqual(c.Game.data.scripted[0].choices.length, 3, '父条目自身零改动');
  // 子不写 choices ⇒ 继承父的整组（引用共享，与旧行为同形）
  c.Game.data.scripted = [PARENT, child({ scene: { lines: ['a', 'b'] } })];
  const inherit = c.Game.events.pool().filter(e => e.id === 'px-child')[0];
  assert.strictEqual(inherit.choices.length, 3, '子不覆写时整组继承父 choices');
});
test('events extends: 无 extends 零影响——原对象引用 + 现网池逐字节不变', () => {
  const c = loadReal();
  const pool = c.Game.events.pool();
  const manual = c.Game.data.scripted.concat(c.Game.data.eventsMain,
    c.Game.data.ambient, c.Game.data.eventsSocial);
  assert.strictEqual(pool.length, manual.length, '池长度不变（122 条现网基线）');
  assert.strictEqual(JSON.stringify(pool), JSON.stringify(manual),
    '现网数据零 extends ⇒ 装配产物逐字节等价旧 concat');
  pool.forEach((e, i) => assert.strictEqual(e, manual[i], '元素身份保持（未新建对象）'));
});
test('events extends: 悬空父 id 与成环容忍——extends 视为无操作，装配期不抛', () => {
  const c = loadEv();
  const ghost = child({ extends: 'no-such-parent' });
  c.Game.data.scripted = [PARENT, ghost];
  assert.strictEqual(c.Game.events.pool().filter(e => e.id === 'px-child')[0], ghost,
    '父缺席 ⇒ 原样返回子条目');
  const a = { id: 'cyc-a', extends: 'cyc-b', when: {}, choices: [] };
  const b = { id: 'cyc-b', extends: 'cyc-a', when: {}, choices: [] };
  c.Game.data.scripted = [a, b];
  const pool = c.Game.events.pool();       // 不成环死循环、不抛
  assert.strictEqual(pool.filter(e => e.id === 'cyc-a')[0], a, '成环：a 原样返回');
  assert.strictEqual(pool.filter(e => e.id === 'cyc-b')[0], b, '成环：b 原样返回');
});
test('events extends: 链式继承（孙→子→父）解析到底 + 幂等复跑 + 原桶零污染', () => {
  const c = loadEv();
  const son = child({ id: 'px-son', when: { slot: ['midday'] } });
  const gra = { id: 'px-gra', extends: 'px-son', when: { week: [3, 4] } };
  c.Game.data.scripted = [PARENT, son, gra];
  const before = JSON.stringify(c.Game.data.scripted);
  const g1 = c.Game.events.pool().filter(e => e.id === 'px-gra')[0];
  assert.strictEqual(g1.when.location, 'lib', '祖父位穿透两级继承');
  assert.deepStrictEqual(host(g1.when.slot), ['midday'], '父位被中间层覆写（数组整组换）');
  assert.deepStrictEqual(host(g1.when.week), [3, 4], '子覆写最优先');
  assert.strictEqual(g1.choices.length, 3, 'choices 沿链继承（无人覆写则整组来自基底）');
  const g2 = c.Game.events.pool().filter(e => e.id === 'px-gra')[0];
  assert.strictEqual(JSON.stringify(g1), JSON.stringify(g2), '幂等：重复装配结果逐字节一致');
  assert.strictEqual(JSON.stringify(c.Game.data.scripted), before, '原桶逐字节未被改写');
});
test('events extends: 继承子真的进抽序（firstTier 读合并后 when）且解析零烧 rng', () => {
  const c = loadEv(); const s = c.Game.state.createInitialState(7);
  s.week = 3;                                   // 父继承来的 when.week=[2,9] 窗内
  s.location = 'lib';                           // 父继承来的 when.location='lib'
  c.Game.data.scripted = [PARENT, child({
    when: { slot: ['golden'] },
    choices: [{ text: '子选', reply: { lines: ['a', 'b'] }, effects: [] }]
  })];
  const rc = s.rngCounter;
  assert.strictEqual(s.rngCounter, rc, 'pool() 装配零烧 rng');
  const ev = c.Game.events.pickFor(s, 'golden');
  assert.strictEqual(ev && ev.id, 'px-child', '合并后的 when 生效：子在该段入选');
  assert.strictEqual(s.rngCounter, rc, 'firstTier 通道（含继承）仍零烧 rng');
  assert.strictEqual(c.Game.events.pickFor(s, 'golden').id, 'px-child',
    '同段闸幂等复返同一继承子事件');
});

function host(v) { return JSON.parse(JSON.stringify(v)); }

module.exports = { cases };
