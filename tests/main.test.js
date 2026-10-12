// tests/main.test.js
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

// P2 机械追加 rules/effects/events(rng 原已在位,events 依赖前二者,同 index.html 载入序)。
// 刻意不装 data/events/*——既有 504 回归账面须与无事件数据时恒等(挂点空池零副作用)。
function loadGame() {
  const c = H.makeContext();
  ['data/config.js','data/courses.js','data/locations.js','data/activities.js',
   'js/state.js','js/rng.js','js/clock.js','js/content.js','js/schedule.js','js/map.js',
   'js/economy.js','js/fatigue.js','js/activities.js',
   'js/rules.js','js/effects.js','js/events.js','js/main.js'].forEach(f => H.load(c, f));
  return c;
}
// 缺席守卫钉测用:P1b 旧清单(无 rules/effects/events),step 挂点须整体静默恒等。
function loadGameNoEvents() {
  const c = H.makeContext();
  ['data/config.js','data/courses.js','data/locations.js','data/activities.js',
   'js/state.js','js/rng.js','js/clock.js','js/content.js','js/schedule.js','js/map.js',
   'js/economy.js','js/fatigue.js','js/activities.js','js/main.js'].forEach(f => H.load(c, f));
  return c;
}
// R-P2-8a 注入钉测用:再叠主线 fixture 数据(只 eventsMain 一件,seed 只扫该桶)。
function loadGameWithMainData() {
  const c = loadGame();
  H.load(c, 'data/events/main.js');
  return c;
}

test('main: P0 回归——无课无行动也跑满 504 段并结束', () => {
  const c = loadGame();
  const s = c.Game.main.runHeadless(2026);
  assert.strictEqual(s.settledCount, 504);
  assert.strictEqual(s.ended, true);
  assert.strictEqual(s.week, 18);
  assert.strictEqual(c.Game.clock.slotName(s), 'golden');
  // 学期末账目：126 次日结 + 18 次周结（含最后一日/一周补计），
  // 总账 2000 初始 + 4×2000 发放（第5/9/13/17周）− 462×18 = 1684
  assert.strictEqual(s.resources.money, 10000 - 462 * 18);
  assert.strictEqual(s.resources.money, 1684);
});

test('main: 被课占的段自动上课、进 history 记 class', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(1);
  s.courses = ['math'];                            // day1 morning 有数学
  c.Game.main.settle(s);
  assert.strictEqual(s.history[0].category, 'class');
  assert.strictEqual(s.settledCount, 1);
});

test('main: 空闲段执行 pendingAction', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(1);
  s.day = 1; s.slot = 3; s.courses = [];           // 黄金段，无课
  s.pendingAction = 'study';
  c.Game.main.settle(s);
  assert.strictEqual(s.history[0].category, 'study');
});

test('main: step 跨周边界触发 fatigue 清零 weekFatigueAccum', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(1);
  s.courses = [];                                 // 全空闲
  s.day = 7; s.slot = 3;                           // 一周最后一段（周日黄金）
  s.pendingAction = 'study';                       // +study 疲劳 0
  s.weekFatigueAccum = 12;
  c.Game.main.step(s);                             // settle(黄金) -> advance 跨周
  assert.strictEqual(s.week, 2);
  assert.strictEqual(s.weekFatigueAccum, 0);       // fatigue.tickWeek 已清
});

test('main: step after ended is a no-op', () => {
  const c = loadGame();
  const s = c.Game.main.runHeadless(2026);
  assert.strictEqual(s.ended, true);
  const settled = s.settledCount, hist = s.history.length, money = s.resources.money;
  c.Game.main.step(s);                             // ended 后再 step 应原样返回
  assert.strictEqual(s.settledCount, settled);
  assert.strictEqual(s.history.length, hist);
  assert.strictEqual(s.resources.money, money);
  assert.strictEqual(s.ended, true);
});

test('main: 同种子 runHeadless 两次结果完全一致（重复性）', () => {
  const c = loadGame();
  const a = c.Game.main.runHeadless(42);
  const b = c.Game.main.runHeadless(42);
  assert.strictEqual(a.settledCount, b.settledCount);
  assert.strictEqual(a.resources.money, b.resources.money);
});

test('main: settle 返回本段明细(段/类别/资源增量)', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(1);
  const log = c.Game.main.settle(s);                                // 空置段
  assert.strictEqual(log.category, 'vacant');
  assert.strictEqual(log.slot, 'morning');
  assert.strictEqual(log.deltas.money, 0);
  s.pendingAction = 'study';                                         // study 在 lib,dorm 之外——先站位
  s.location = 'lib';
  const log2 = c.Game.main.settle(s);
  assert.strictEqual(log2.category, 'study');
  assert.strictEqual(log2.activityId, 'study');
  assert.ok(log2.deltas.energy < 0);
});

test('main: 上课段 settle 记 class 且 deltas 含精力下降', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(1);
  s.courses = ['math'];                                              // 沿用既有测试:math 周一 morning 有课
  assert.ok(c.Game.schedule.courseAt(s, 1, 'morning'), '前置:确认 math 占周一早段');
  const log = c.Game.main.settle(s);
  assert.strictEqual(log.category, 'class');
  assert.ok(log.deltas.energy < 0);
});

test('main: step(state, report) 填 report.settleLog,返回值仍是 state', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(1);
  const report = {};
  const ret = c.Game.main.step(s, report);
  assert.strictEqual(ret, s);
  assert.ok(report.settleLog && report.settleLog.category);
  assert.strictEqual(s.settledCount, 1);
});

test('main: ended 后 step 不产生 settleLog', () => {
  const c = loadGame(); const s = c.Game.main.runHeadless(7);
  const report = {};
  c.Game.main.step(s, report);
  assert.strictEqual(report.settleLog, undefined);
});

// ---- Task 8: step 跨周治理挂点 + R-P2-8a 周初必发注入 + lastReturnHour ----

test('main: crossedWeek 时调 events.onWeekEnd(清周计数/置学载)', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(1);
  s.week = 1; s.day = 7; s.slot = 3;                      // 黄金段步完跨周
  s.weekAmbientCount = 3;
  for (var i = 0; i < 28; i++)
    s.history.push({ category: i % 2 ? 'class' : 'vacant' });
  c.Game.main.step(s, {});
  assert.strictEqual(s.weekAmbientCount, 0);
  assert.strictEqual(s.weekAcademicLoad, 0.5);
});
test('main: 装载无 events 的旧清单时 step 行为恒等(挂点缺席安全)', () => {
  const c = loadGameNoEvents(); const s = c.Game.state.createInitialState(1);
  s.day = 7; s.slot = 3;
  c.Game.main.step(s, {});
  assert.strictEqual(s.week, 2);                    // 跨界照常
  assert.strictEqual(s.weekAmbientCount, 0);        // 字段原样(无人调 onWeekEnd)
});
test('activities: resolve 成功即记 lastReturnHour', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(1);
  s.location = 'mall'; s.pendingAction = null;
  const r = c.Game.activities.resolve(s, 'social', 1, 'golden');
  assert.strictEqual(r.ok, true);
  assert.strictEqual(s.lastReturnHour, 23);
  c.Game.activities.resolve(s, 'study', 1, 'morning');
  assert.strictEqual(s.lastReturnHour, 21);
});

test('main: R-P2-8a week1 每步尾 seed 注入 mn-001 进 eventQueue 且幂等(queue 成员防重)', () => {
  const c = loadGameWithMainData(); const s = c.Game.state.createInitialState(1);
  s.courses = [];
  assert.strictEqual(s.lastReturnHour, -1, 'Task1 预置初值(回归面)');
  c.Game.main.step(s, {});                                   // 第 1 步:挂点注入
  assert.deepStrictEqual(JSON.parse(JSON.stringify(s.eventQueue)), ['mn-001']);
  c.Game.main.step(s, {});                                   // 第 2 步:已在队,不重复注入
  assert.deepStrictEqual(JSON.parse(JSON.stringify(s.eventQueue)), ['mn-001']);
  assert.strictEqual(s.rngCounter, 0, 'seed 只排队不抽样,不烧 rng');
});
test('main: mn-001 兑现消费后不再注入(consumedEvents 成员防重闸)', () => {
  const c = loadGameWithMainData(); const s = c.Game.state.createInitialState(1);
  s.courses = [];
  c.Game.main.step(s, {});
  s.eventQueue.shift();                                      // 模拟 pickFor 队列兑现
  s.consumedEvents.push('mn-001');                           // 模拟 Task7 消费链收口
  c.Game.main.step(s, {});
  assert.deepStrictEqual(JSON.parse(JSON.stringify(s.eventQueue)), []);
});
test('main: 出窗(week2+)/空池(无 events 数据)seed 零注入(恒等面)', () => {
  const c = loadGameWithMainData(); const s = c.Game.state.createInitialState(1);
  s.week = 2; s.courses = [];
  c.Game.main.step(s, {});
  assert.deepStrictEqual(JSON.parse(JSON.stringify(s.eventQueue)), []);
  const e = loadGame(); const t = e.Game.state.createInitialState(1);   // events.js 在、数据桶缺
  e.Game.main.step(t, {});
  assert.deepStrictEqual(JSON.parse(JSON.stringify(t.eventQueue)), []);
});

// ---- P3c 早定局触发接线（endGame 生产者 → ed-early-credits）两钉 ----
// 装载面补齐：base 清单(loadGame) + enrollment(学分和单源 creditsOf) + endings/data-endings
// （cond.endReason 型结局认领）。既有各钉的 loadGame/loadGameNoEvents 清单逐字不动——
// 早定局闸的守卫风格同 events/intel：这两件模块缺席时闸恒假，基线复放因此零扰动。
function loadGameEarlyEnd() {
  const c = loadGame();
  ['js/enrollment.js', 'js/endings.js', 'data/endings.js'].forEach(f => H.load(c, f));
  return c;
}
// 保底 6 门(14 学分) + 六门可抢(17 学分) = 31 ≥ CREDITS_WINDOW[1]=30（修满口径＝顶格窗）
const FULL_CREDITS = ['math', 'phys', 'stats', 'ideolog', 'pe', 'mil',
                      'cs', 'csadv', 'ds_w', 'comp', 'dist', 'econs'];
// 保底 14 + 三门可抢 9 = 23 < 30（未修满对照）
const PART_CREDITS = ['math', 'phys', 'stats', 'ideolog', 'pe', 'mil', 'cs', 'csadv', 'ds_w'];

test('早定局接线：学分修满(Σ≥窗上限)+week<18 ⇒ 跨周步走既有 endGame 原子，endingId=ed-early-credits', () => {
  const c = loadGameEarlyEnd(); const G = c.Game;
  G.data.config.EARLY_CREDITS_ENDING = true;   // 默认已关(见 config 注)，钉显式开闸验机制——具名登记 P3d
  function run(seed) {
    const s = G.state.createInitialState(seed);
    s.enrolled = true; s.courses = FULL_CREDITS.slice();
    s.week = 5; s.day = 7; s.slot = 3;                  // 周日黄金段：步完即跨周（周末无课=空置段）
    const rc = s.rngCounter;
    G.main.step(s, {});
    assert.strictEqual(s.rngCounter, rc, '早定局闸零抽样（四入口铁律不破）');
    return s;
  }
  const s = run(3);
  assert.strictEqual(s.ended, true, '修满即提前定局');
  assert.strictEqual(s.endReason, 'credits_early', '写的是 data/endings.js ed-early-credits 的 cond 串');
  assert.strictEqual(s.endingId, 'ed-early-credits', 'step 尾 settleEnding 经 appliesTo 型闸认领早结局');
  assert.strictEqual(s.week, 6, '时钟照常跨界（闸在周账之后，不回拨不越权）');
  assert.strictEqual(s.settledCount, 1, '只结算了那一段，之后 loop 因 ended 短路');
  const b = run(3);
  assert.strictEqual(JSON.stringify(s), JSON.stringify(b), '同 seed 复放逐字节同（决定论钉不破）');
});

test('早定局不误触发：未修满跨周照常推进；开关 EARLY_CREDITS_ENDING=false 时满学分也不触发', () => {
  const c = loadGameEarlyEnd(); const G = c.Game;
  function run(credits, switchOn, week) {
    G.data.config.EARLY_CREDITS_ENDING = switchOn;
    const s = G.state.createInitialState(4);
    s.enrolled = true; s.courses = credits.slice();
    s.week = week; s.day = 7; s.slot = 3;
    G.main.step(s, {});
    return s;
  }
  const under = run(PART_CREDITS, true, 5);            // Σ=23 < 30
  assert.strictEqual(under.ended, false, '未修满不得误判早退');
  assert.strictEqual(under.endReason, undefined, 'endReason 键只在定局后存在(save.js 口径)');
  assert.strictEqual(under.endingId, '');
  assert.strictEqual(under.week, 6, '未触发时跨周账面照常');
  assert.strictEqual(under.settledCount, 1);
  // 关闸面：满学分也不写 endReason（整面可关，data/config.js EARLY_CREDITS_ENDING）
  const off = run(FULL_CREDITS, false, 5);
  assert.strictEqual(off.ended, false, '开关为假 ⇒ 修满也走满学期');
  assert.strictEqual(off.endReason, undefined);
  assert.strictEqual(off.endingId, '');
  // 末周面：week 已到 18 的那一步由 clock.advance 自然定局，闸不抢 endReason（!state.ended 前置）
  G.data.config.EARLY_CREDITS_ENDING = true;
  const last = run(FULL_CREDITS, true, G.clock.WEEKS);
  assert.strictEqual(last.ended, true, '第 18 周走完＝自然定局');
  assert.strictEqual(last.endReason, undefined, '自然定局不领 credits_early（否则串早结局文本）');
  assert.notStrictEqual(last.endingId, 'ed-early-credits', '自然定局走五维通面');
});

module.exports = { cases };
