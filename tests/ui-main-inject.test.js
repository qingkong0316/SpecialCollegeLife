// tests/ui-main-inject.test.js — Task 8 移交条款(独立文件,不触碰三冻结测试的清单与断言面):
// 钉"UI 循环里 week1 黄金段 mn-001 卡弹出→演→结算,不额外记段"——
// 即 R-P2-8a eventQueue 注入在假 DOM 全装载(含 main.js 引擎与 data/events/main.js)下的端到端形状。
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const dom = require('./fake-dom');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

// 全装载 = ui-smoke 清单 + data/events/main.js + data/events/ambient.js(主线/氛围 fixture 齐装,
// 这正是 ui-smoke 刻意隔离的场景;本文件专测该场景,故另立文件,D-P2-13 冻结面零改动)。
function mountUI() {
  const c = H.makeContext();
  c.document = dom.makeDom();                  // 先挂假 DOM(无 setInterval,打字机走点击补全路径)
  ['data/config.js','data/courses.js','data/locations.js','data/activities.js',
   'data/events/scripted.js','data/events/main.js','data/events/ambient.js',
   'js/state.js','js/rng.js','js/clock.js','js/content.js',
   'js/schedule.js','js/map.js','js/economy.js','js/fatigue.js','js/activities.js',
   'js/dialogue.js','js/rules.js','js/effects.js','js/events.js','js/scenes.js',
   'js/main.js','js/ui.js'].forEach(f => H.load(c, f));
  return { c, doc: c.document.getElementById('app'), api: c.Game.ui };
}
function loadFull() { return mountUI().c; }
function tapLine(ui) {
  const b = dom.findButton(ui, '下一句') || dom.findButton(ui, '补全整句');
  b.click();
}
function drainScene(c, ui) {
  let guard = 0;
  while (!c.Game.dialogue.done() && guard++ < 400) tapLine(ui);
  assert.ok(c.Game.dialogue.done(), '台词应能被点击推进到放完');
}

test('钉: 无注入的 week1 dorm golden 数组序让 sc-007(once:false)抢占,mn-001 不出——必发不能靠数组序的反证', () => {
  const c = loadFull(); const s = c.Game.state.createInitialState(1);
  s.courses = []; s.day = 1; s.slot = 3;              // week1 golden,dorm(初始地点)
  assert.deepStrictEqual(JSON.parse(JSON.stringify(s.eventQueue)), []);
  const ev = c.Game.scenes.pick(s, 'golden');
  assert.strictEqual(ev.id, 'sc-007',
    'pool() scripted 在 eventsMain 之前,同层先到先得——此反证成立即证明 mn-001 会被永久压死');
});

test('钉: seed 注入后同段 pick 无条件兑现 mn-001(queue=已解锁必发,越过 when/数组序)', () => {
  const c = loadFull(); const s = c.Game.state.createInitialState(1);
  s.courses = []; s.day = 1; s.slot = 3;
  c.Game.main.step(s, {});                            // week1 步尾注入(此段本就被 step 结算)
  assert.deepStrictEqual(JSON.parse(JSON.stringify(s.eventQueue)), ['mn-001']);
  s.day = 1; s.slot = 3;                              // 拨回 dorm golden 的 pick 位势
  const ev = c.Game.scenes.pick(s, 'golden');
  assert.strictEqual(ev.id, 'mn-001');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(s.eventQueue)), [], '兑现即出队');
});

test('钉: UI 循环——上课段步后注入,黄金段 mn-001 弹出→演→选项→reply→结算,history 不额外记段,消费后不复注', () => {
  const { c, doc: ui, api } = mountUI();
  c.Game.data.ambient = [];                           // 2026-10-29 内容波：本钉只验 history/注入，不验新氛围内容
  const s = api.state;
  s.courses = ['math'];                               // 周一 morning 课段:onAdvance 跳过 pick 直接步
  s.flags.ui.speed = 'off';
  dom.findButton(ui, '推进本段').click();             // 结算课段 → step 尾 seed 注入
  assert.strictEqual(s.settledCount, 1);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(s.eventQueue)), ['mn-001'],
    '课段不 pick,注入须等首个步尾——必发落点后移至下一步之后');
  s.slot = 3;                                         // 拨到黄金段(dorm):sc-007 本会抢占
  api.render();
  dom.findButton(ui, '推进本段').click();             // pick → 队列兑现 mn-001 → scene 态
  assert.ok(dom.findNode(ui, '开学第一周'), 'mn-001 场景台词应弹出');
  drainScene(c, ui);
  assert.ok(dom.findButton(ui, '去班会'), '应出 mn-001 选项');
  dom.findButton(ui, '去班会').click();
  drainScene(c, ui);                                  // reply 演完 → applyChoice → doStep
  assert.strictEqual(s.flags.attended_orientation, true, 'effects 应随选项结算');
  assert.ok(s.consumedEvents.indexOf('mn-001') >= 0, 'once 消费链收口(Task 7)');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(s.eventQueue)), []);
  assert.strictEqual(s.settledCount, 2);
  assert.strictEqual(s.history.length, 2, '事件插播不额外记段:两段两步,history 恒 2');
  dom.findButton(ui, '推进本段').click();             // 再推一段(step 尾 seed 复跑)
  assert.strictEqual(s.settledCount, 3);
  assert.strictEqual(s.history.length, 3);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(s.eventQueue)), [],
    'consumedEvents 成员防重闸:消费后不再注入');
});

module.exports = { cases };
