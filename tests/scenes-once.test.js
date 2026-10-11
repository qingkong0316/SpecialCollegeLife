// tests/scenes-once.test.js — Task 7 钉测(R-P2-6a 闭环 + M-3 reply 先行校验)
// 现网形状：scripted 的 once 在 when.once（Task 6 迁移后顶层无 once），main 层 fixture
// mn-001 的 once 在顶层。委托切换后二者都必须"抽两次不重触发"。
// 本文件是新增测试（不触碰 e2e/scenes/ui-smoke 三个冻结断言面，D-P2-13）。
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

function loadFull() {
  const c = H.makeContext();
  ['data/config.js','data/courses.js','data/locations.js','data/activities.js',
   'data/events/scripted.js','data/events/main.js','data/events/ambient.js',
   'js/state.js','js/rng.js','js/clock.js','js/content.js',
   'js/schedule.js','js/map.js','js/economy.js','js/fatigue.js','js/activities.js',
   'js/dialogue.js','js/rules.js','js/effects.js','js/events.js',
   'js/scenes.js','js/main.js'].forEach(f => H.load(c, f));
  return c;
}

test('钉: scripted when.once——applyChoice 消费后进 consumedEvents，复抽不再命中', () => {
  const c = loadFull();
  c.Game.data.scripted = c.Game.data.scripted.filter(e => e.id === 'sc-001'); // 隔离
  const s = c.Game.state.createInitialState(1);
  s.location = 'dorm'; s.week = 2;
  const ev = c.Game.scenes.pick(s, 'golden');
  assert.strictEqual(ev.id, 'sc-001');
  c.Game.scenes.applyChoice(s, ev, 0);
  assert.ok(s.consumedEvents.indexOf('sc-001') >= 0,
    'when.once 的 scripted 事件 applyChoice 后必须进 consumedEvents');
  // Task11 A→B 内容改钉：main 桶 mn-002（once:false、golden 宽窗 [1,18]）入池后，
  // 隔离面 golden 消费复抽的确定性终值由 null 变为 mn-002；once 门语义（sc-001
  // 不再命中）不变——见 task-11-report 观察点复验表。
  const again = c.Game.scenes.pick(s, 'golden');
  assert.strictEqual(again && again.id, 'mn-002',
    'once 消费的 sc-001 已被门掉后，隔离面 golden 复抽确定性终值应为常驻的 mn-002（R-P2-6a）');
});

test('钉: main 层 mn-001 顶层 once——第 1 周触发一次后复抽返回 null，不跨段重触发', () => {
  const c = loadFull();
  c.Game.data.scripted = [];                     // 隔离 main 层 fixture
  c.Game.data.ambient = [];
  const s = c.Game.state.createInitialState(1);
  s.week = 1; s.location = 'dorm';
  const ev = c.Game.scenes.pick(s, 'golden');
  assert.strictEqual(ev.id, 'mn-001', 'scripted 置空后 week1 任意段应命中 mn-001');
  c.Game.scenes.applyChoice(s, ev, 0);
  assert.ok(s.consumedEvents.indexOf('mn-001') >= 0);
  // Task11 A→B 内容改钉：mn-002（once:false golden 宽窗）入 main 桶后，week1 同段
  // 复抽确定性终值 null→mn-002；once 的 mn-001 本身仍被成员资格门拦下，不重触发。
  const again = c.Game.scenes.pick(s, 'golden');
  assert.strictEqual(again && again.id, 'mn-002',
    'once 的 mn-001 被成员资格门拦下后，同段复抽确定性终值应为 once:false 宽窗的 mn-002');
});

test('钉: 消费门只看 consumedEvents 成员资格——id 在册即拦，不依赖 once 位形', () => {
  const c = loadFull();
  c.Game.data.scripted = c.Game.data.scripted.filter(e => e.id === 'sc-001');
  const s = c.Game.state.createInitialState(1);
  s.location = 'dorm'; s.week = 2;
  s.consumedEvents.push('sc-001');               // 模拟写入侧已判定应消费（applyChoice/consume/onSettle 三写入口都只在 once 语义下写）
  // Task11 A→B 内容改钉：在册的 sc-001 被成员资格门拦下后，golden 隔离段确定性
  // 复抽终值 null→mn-002（once:false 宽窗常驻，非拦截对象）。
  const again = c.Game.scenes.pick(s, 'golden');
  assert.strictEqual(again && again.id, 'mn-002');
});

test('钉: applyChoice reply 校验先于一切状态变更（Task 3 移交 M-3 口径）', () => {
  const c = loadFull();
  c.Game.data.scripted = c.Game.data.scripted.filter(e => e.id === 'sc-001');
  const s = c.Game.state.createInitialState(1);
  s.location = 'dorm'; s.week = 2;
  const ev = c.Game.scenes.pick(s, 'golden');
  const m0 = s.resources.money, cons0 = s.consumedEvents.length;
  assert.throws(() => c.Game.scenes.applyChoice(s, ev, 99), /reply/);   // 越界选项
  const tooShort = { id: 'x', layer: 'scripted', when: { once: true },
                     choices: [{ text: 'a', reply: { lines: ['只有一行'] },
                                 effects: [{ addResource: ['money', -50] }] }] };
  assert.throws(() => c.Game.scenes.applyChoice(s, tooShort, 0), /reply/);
  assert.strictEqual(s.resources.money, m0, '抛错前不得触碰 effects（非事务原子的前置闸）');
  assert.strictEqual(s.consumedEvents.length, cons0, '抛错前不得写 consumedEvents');
  assert.notStrictEqual(s.readNodes['x'], true, '抛错前不得 markRead');
});

module.exports = { cases };
