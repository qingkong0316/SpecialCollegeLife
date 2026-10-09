// tests/events.test.js
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

function loadEv() {
  const c = H.makeContext();
  // Task 5 接线修复：ambient 加权抽样依赖 Game.rng（生产 index.html 先载 js/rng.js），
  // 载入链补 rng.js 与 brief loadEA 口径一致；本行只是依赖接线，不改动任何断言。
  ['data/config.js', 'js/state.js', 'js/rules.js', 'js/rng.js', 'js/events.js'].forEach(f => H.load(c, f));
  // 容器归零：events.js 惰性读这三个名字，不存在时视为 []；测试内再注入
  c.Game.data.scripted = [];
  c.Game.data.eventsMain = [];
  c.Game.data.ambient = [];
  return c;
}

test('events: 优先级 queue > main > npc', () => {
  const c = loadEv(); const s = c.Game.state.createInitialState(1);
  c.Game.data.eventsMain = [{id:'m1', layer:'main', when:{}, once:true,
                             scene:{lines:['a','b']}, choices:[]}];
  c.Game.data.ambient = [];
  s.eventQueue = ['q9'];
  c.Game.data.eventsMain.push({id:'q9', layer:'main', when:{week:[99,99]}, once:true,
                               scene:{lines:['q']}, choices:[]});
  const ev = c.Game.events.pickFor(s, 'golden');
  assert.strictEqual(ev.id, 'q9');                     // queue 头优先，且不再判 when(D-P2 队列=已解锁)
  s.eventQueue = [];
  s.lastEventSeg = '';   // 同段闸(D-P2-21)破闸：本测试单 state 连验两条通道，手动等效 clock 推进破闸
  assert.strictEqual(c.Game.events.pickFor(s, 'golden').id, 'm1');
});
test('events: scripted 层并入 main 优先级,数组序先到先得', () => {
  const c = loadEv(); const s = c.Game.state.createInitialState(1);
  c.Game.data.scripted = [
    {id:'sc-a', layer:'scripted', when:{slot:['morning']}, once:true, scene:{lines:['x']}, choices:[]},
    {id:'sc-b', layer:'scripted', when:{slot:['golden']}, once:true, scene:{lines:['y']}, choices:[]}];
  assert.strictEqual(c.Game.events.pickFor(s, 'golden').id, 'sc-b');
  assert.strictEqual(c.Game.events.pickFor(s, 'morning').id, 'sc-a');
});
test('events: npc 层在 main 之后 ambient 之前', () => {
  const c = loadEv(); const s = c.Game.state.createInitialState(1);
  c.Game.data.eventsMain = [{id:'m', layer:'main', when:{}, once:true, scene:{lines:['a']}, choices:[]}];
  c.Game.data.ambient = [];
  assert.strictEqual(c.Game.events.pickFor(s, 'golden').id, 'm');
  s.lastEventSeg = '';   // 同段闸(D-P2-21)破闸：换池复抽需新段语义，手动等效 clock 推进
  c.Game.data.eventsMain = [];
  c.Game.data.ambient = [{id:'amb1', layer:'ambient', when:{}, scene:{lines:['a']}, choices:[]}];
  assert.strictEqual(c.Game.events.pickFor(s, 'golden').id, 'amb1');
});
test('events: once 消费后不再抽;非 once 可复抽', () => {
  const c = loadEv(); const s = c.Game.state.createInitialState(1);
  c.Game.data.scripted = [{id:'sc-c', layer:'scripted', when:{}, once:true, scene:{lines:['a']}, choices:[]}];
  assert.ok(c.Game.events.pickFor(s, 'golden'));
  s.consumedEvents.push('sc-c');
  assert.strictEqual(c.Game.events.pickFor(s, 'golden'), null);
});
test('events: onSettle 对 ambient 计冷却与周计数(main 层不计)', () => {
  const c = loadEv(); const s = c.Game.state.createInitialState(1);
  const amb = {id:'ambx', layer:'ambient', when:{}, scene:{lines:['a']}, choices:[]};
  c.Game.events.onSettle(s, {}, amb);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(s.recentEvents)), ['ambx']);
  assert.strictEqual(s.weekAmbientCount, 1);
  const mn = {id:'mnx', layer:'main', when:{}, once:true, scene:{lines:['a']}, choices:[]};
  c.Game.events.onSettle(s, {}, mn);
  assert.strictEqual(s.weekAmbientCount, 1);
  assert.strictEqual(s.recentEvents.length, 1);
});
test('events: recentEvents 环形 ≤ AMBIENT_COOLDOWN，冷却中不再抽', () => {
  const c = loadEv(); const s = c.Game.state.createInitialState(1);
  c.Game.data.ambient = [0,1,2,3,4,5,6,7,8].map(i =>
    ({id:'a'+i, layer:'ambient', when:{}, scene:{lines:['a']}, choices:[]}));
  for (var i = 0; i < 8; i++) {
    // brief 原样 8 连抽与 AMBIENT_WEEK_CAP=6(本文件'周上限'测试钉死)矛盾:
    // 第 7 抽时 weekAmbientCount=6 必须放行、而'周上限'测试同状态必须拦——不可兼得.
    // 收敛: 以生产 config 为准, 满 6 抽后 onWeekEnd 换周重置周预算, 本测试专注冷却环.
    if (i === 6) c.Game.events.onWeekEnd(s);
    const ev = c.Game.events.pickFor(s, 'golden');
    c.Game.events.onSettle(s, {}, ev);
  }
  assert.strictEqual(s.recentEvents.length, 8);
  const ev9 = c.Game.events.pickFor(s, 'golden');
  // R-P2-5a 裁定：末行原断言 ev9.id==='a8' 钉死的是 Task4 旧"数组序首个合格者"实现产物
  // （等权池必按 a0→a7 顺序消耗、a8 幸存），Task5 加权随机抽样下必须改变。改为不变量形式：
  // 修 Task4 测试过度钉死，不是迁就。
  const ring = JSON.parse(JSON.stringify(s.recentEvents));
  assert.strictEqual(new Set(ring).size, 8, '8 连抽冷却环内 id 互异——冷却 8 条内不复抽');
  const outside = ['a0','a1','a2','a3','a4','a5','a6','a7','a8']
    .filter(id => ring.indexOf(id) < 0);
  assert.strictEqual(outside.length, 1, '9 条池减 8 条冷却恰剩 1 条环外候选');
  assert.ok(ring.indexOf(ev9.id) < 0, '被抽中者不在 recentEvents 冷却环内');
  assert.strictEqual(ev9.id, outside[0], '冷却环外的唯一候选必被抽中');
  c.Game.events.onSettle(s, {}, ev9);
  assert.ok(s.recentEvents.indexOf(ev9.id) >= 0, '抽中并结算后进入冷却环');
  assert.strictEqual(s.recentEvents.length, c.Game.data.config.AMBIENT_COOLDOWN,
    '入环后环形容量仍 ≤ AMBIENT_COOLDOWN');
});
test('events: ambient 周上限到顶返回 null', () => {
  const c = loadEv(); const s = c.Game.state.createInitialState(1);
  s.weekAmbientCount = 6;
  c.Game.data.ambient = [{id:'az', layer:'ambient', when:{}, scene:{lines:['a']}, choices:[]}];
  assert.strictEqual(c.Game.events.pickFor(s, 'golden'), null);
});
test('events: ambient 消费=进 consumedEvents(onSettle 记,不再抽)', () => {
  const c = loadEv(); const s = c.Game.state.createInitialState(1);
  const amb = {id:'aq', layer:'ambient', when:{}, scene:{lines:['a']}, choices:[]};
  c.Game.data.ambient = [amb];
  const ev = c.Game.events.pickFor(s, 'golden');
  c.Game.events.onSettle(s, {}, ev);
  assert.strictEqual(c.Game.events.pickFor(s, 'golden'), null); // 不重复=once 语义
});
test('events: onWeekEnd 清周计数并按上周 history 置 weekAcademicLoad', () => {
  const c = loadEv(); const s = c.Game.state.createInitialState(1);
  s.weekAmbientCount = 4;
  for (var i = 0; i < 28; i++)
    s.history.push({ category: i % 4 === 0 ? 'study' : (i % 4 === 1 ? 'class' : 'vacant') });
  c.Game.events.onWeekEnd(s);
  assert.strictEqual(s.weekAmbientCount, 0);
  assert.strictEqual(s.weekAcademicLoad, 0.5);  // (7+7)/28
});
test('events: onWeekEnd history 不足 28 段按实际长度算', () => {
  const c = loadEv(); const s = c.Game.state.createInitialState(1);
  s.history.push({category:'class'}); s.history.push({category:'vacant'});
  c.Game.events.onWeekEnd(s);
  assert.strictEqual(s.weekAcademicLoad, 0.5);
});
test('events: eligible 暴露 rules 判定与消费过滤', () => {
  const c = loadEv(); const s = c.Game.state.createInitialState(1);
  s.week = 12;
  const ev = {id:'e', layer:'main', when:{week:[2,9]}, once:true, scene:{lines:['a']}, choices:[]};
  assert.strictEqual(c.Game.events.eligible(ev, s, 'golden'), false);
});
// 修复环 R1-I1 钉测: P1b 真实数据形状(data/events/scripted.js 带 layer:'scripted'
// 但无顶层 when,条件藏在 where)不得因 evalWhen(undefined) 恒 ok 而每段恒合格堵死通道.
test('events: 防御闸——带 layer 缺顶层 when 的 scripted 不入选(evalWhen(undefined) 地雷)', () => {
  const c = loadEv(); const s = c.Game.state.createInitialState(1);
  c.Game.data.scripted = [{id:'sc-real-shape', layer:'scripted',
                           where:{location:'dorm', slot:['golden'], week:[2,9], once:true},
                           once:true, scene:{lines:['x']}, choices:[]}];
  assert.strictEqual(c.Game.events.eligible(c.Game.data.scripted[0], s, 'golden'), false,
    '非 queued 层缺 when 必须直接不合格');
  assert.strictEqual(c.Game.events.pickFor(s, 'golden'), null,
    '该 scripted 不可占死 main/scripted 通道');
});
// 修复环 R1-I2 钉测: onSettle 冷却环修剪分支(js/events.js:58-59)淘汰序=FIFO 挤最老.
test('events: onSettle 连续 9 条不同 ambient, recentEvents 恰为最后 8 条(最老被挤)', () => {
  const c = loadEv(); const s = c.Game.state.createInitialState(1);
  const ids = ['r1','r2','r3','r4','r5','r6','r7','r8','r9'];
  ids.forEach(id => c.Game.events.onSettle(s, {},
    {id:id, layer:'ambient', when:{}, scene:{lines:['a']}, choices:[]}));
  assert.strictEqual(s.recentEvents.length, 8);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(s.recentEvents)),
    ['r2','r3','r4','r5','r6','r7','r8','r9']);
  assert.strictEqual(s.recentEvents.indexOf('r1'), -1, '最老 r1 应被 FIFO 挤出');
});

test('events: onceFlag 单源导出——顶层||when||where 三位形逐字口径(终审 I3,scenes/seedMainline 共用)', () => {
  const c = loadEv();
  const F = c.Game.events.onceFlag;
  assert.strictEqual(typeof F, 'function', 'events.js 须导出 onceFlag(单源,scenes.consume 改调)');
  assert.strictEqual(F({ once: 1 }), true);
  assert.strictEqual(F({ when: { once: 1 } }), true);
  assert.strictEqual(F({ where: { once: 1 } }), true);   // 旧形位(三位形与 scenes 现口径逐字一致)
  assert.strictEqual(F({}), false);
  assert.strictEqual(F({ when: { once: 0 } }), false);
});
test('events: config SLOT_EVENT_MAX=1 进治理常数(终审 I4,§6.1 一段最多一发)', () => {
  const c = loadEv();
  assert.strictEqual(c.Game.data.config.SLOT_EVENT_MAX, 1);
});
test('events: 同段闸 D-P2-21——同段二次 pickFor 幂等复返同 id 且不二次烧 rng;跨段复抽正常', () => {
  const c = loadEv(); const s = c.Game.state.createInitialState(3);
  c.Game.data.ambient = ['a','b','c','d','e'].map(id =>
    ({ id:id, layer:'ambient', when:{}, weight:1, scene:{lines:['x']}, choices:[] }));
  const ev1 = c.Game.events.pickFor(s, 'golden');
  assert.ok(ev1, '首抽应中 ambient');
  const rc = s.rngCounter;
  assert.ok(rc > 0, '首抽应烧 rng');
  const ev2 = c.Game.events.pickFor(s, 'golden');        // 同段(week/day/slot 全同)重复调
  assert.strictEqual(ev2.id, ev1.id, '同段复返同一事件(幂等)');
  assert.strictEqual(s.rngCounter, rc, '幂等复返不二次烧 rng');
  assert.strictEqual(typeof s.lastEventSeg, 'string', '段标记为纯 JSON 字符串');
  assert.strictEqual(s.lastEventSeg.indexOf('1-1-golden|'), 0, 'w-d-slot 拼接前缀');
  s.day = 2;                                            // clock 推进式破闸(比较标记即自然破)
  const ev3 = c.Game.events.pickFor(s, 'golden');
  assert.ok(ev3, '跨段应重新抽取');
  assert.strictEqual(s.rngCounter, rc + 1, '跨段复抽再烧恰一次 rng');
});
test('events: 同段闸消费释放——stashed 事件进 consumedEvents 后同段可复抽(既有消费即复抽面不回归)', () => {
  const c = loadEv(); const s = c.Game.state.createInitialState(3);
  c.Game.data.scripted = [{id:'g1', layer:'scripted', when:{}, once:true,
                           scene:{lines:['a']}, choices:[]}];
  assert.strictEqual(c.Game.events.pickFor(s, 'golden').id, 'g1');
  assert.strictEqual(c.Game.events.pickFor(s, 'golden').id, 'g1', '未消费:同段幂等复返');
  s.consumedEvents.push('g1');
  assert.strictEqual(c.Game.events.pickFor(s, 'golden'), null,
    '已消费:闸释放后正常重抽(g1 被消费门拦下 → null)');
});

module.exports = { cases };
