// tests/expectation.test.js — polish-loop §1 期望度双向拉扯（供给乘子 + 周漂移 + 压力应激走状态）
// 口径见 docs/superpowers/specs/2026-10-17-polish-expectation-skillspec.md。
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

// 轻载表：漂移只读 state（courseGrades / attrs / expectAnchor），不得依赖 exams/effects——
// economy 的隔离载表面本就没有那两个模块，能跑通即证明没有偷偷长出新依赖。
function loadLight() {
  const c = H.makeContext();
  ['data/config.js','js/state.js','js/rng.js','js/clock.js','js/economy.js'].forEach(f => H.load(c, f));
  return c;
}
function loadFull() {
  const c = H.makeContext();
  ['data/config.js','data/courses.js','data/locations.js','data/activities.js',
   'data/events/scripted.js','data/npcs.js','data/events/ambient.js',
   'js/state.js','js/rng.js','js/clock.js','js/content.js','js/schedule.js','js/map.js',
   'js/economy.js','js/fatigue.js','js/activities.js','js/dialogue.js','js/rules.js',
   'js/effects.js','js/events.js','js/scenes.js','js/enrollment.js','js/exams.js',
   'js/intel.js','js/save.js','js/main.js'].forEach(f => H.load(c, f));
  return c;
}
function fakeStore() {
  const m = {};
  return { getItem: k => (k in m ? m[k] : null),
           setItem: (k, v) => { m[k] = String(v); },
           removeItem: k => { delete m[k]; },
           _dump: m };
}

test('expect: state 基线含 expectation=EXPECT_BASELINE + expectAnchor 锚点（加字段不 bump 版本）', () => {
  const c = loadFull(); const cfg = c.Game.data.config;
  const s = c.Game.state.createInitialState(1);
  assert.strictEqual(s.expectation, cfg.EXPECT_BASELINE);
  assert.strictEqual(JSON.stringify(s.expectAnchor), JSON.stringify({ fails: 0, academic: 0 }),
    'vm 跨 realm 比面值（照 save/status.test 约定）');
});

test('expect: expectMult 三带划分；expectation 缺席按基线看待（中性 1.0）', () => {
  const c = loadLight(); const cfg = c.Game.data.config;
  const E = v => ({ expectation: v });
  assert.strictEqual(c.Game.economy.expectMult(E(cfg.EXPECT_BASELINE)), 1);
  assert.strictEqual(c.Game.economy.expectMult(E(cfg.EXPECT_MID)), 1, '≥MID 满供给（带边界含 MID）');
  assert.strictEqual(c.Game.economy.expectMult(E(cfg.EXPECT_MID - 1)), cfg.EXPECT_MULT_MID);
  assert.strictEqual(c.Game.economy.expectMult(E(cfg.EXPECT_LOW)), cfg.EXPECT_MULT_MID, '[LOW,MID) 轻削减');
  assert.strictEqual(c.Game.economy.expectMult(E(cfg.EXPECT_LOW - 1)), cfg.EXPECT_MULT_LOW);
  assert.strictEqual(c.Game.economy.expectMult(E(0)), cfg.EXPECT_MULT_LOW);
  assert.strictEqual(c.Game.economy.expectMult({}), 1, '裸态无 expectation ⇒ 基线 ⇒ 1.0');
});

test('expect: 发放周默认中性 ⇒ 乘子 1.0 ⇒ 生活费全额（P3d 调好的账目一字不动）', () => {
  const c = loadLight(); const cfg = c.Game.data.config;
  const s = c.Game.state.createInitialState(1);
  s.week = 5;                                     // ALLOWANCE_WEEKS 发放周
  const m0 = s.resources.money;
  const r = c.Game.economy.tickWeek(s);
  assert.strictEqual(r.allowance, cfg.ALLOWANCE, '基线期望不落削减带');
  assert.strictEqual(s.resources.money, m0 - (cfg.MISC_PER_WEEK + cfg.FLEX_PER_WEEK) + cfg.ALLOWANCE);
  assert.strictEqual(s.expectation, cfg.EXPECT_BASELINE, '无挂科/无高压/无增长 ⇒ Δ=0 保持基线');
});

test('expect: 只有跌破阈值才削供给（44→×0.85=1700 / 29→×0.6=1200）', () => {
  const c = loadLight(); const cfg = c.Game.data.config;
  const s = c.Game.state.createInitialState(1); s.week = 5; s.expectation = cfg.EXPECT_MID - 1;
  assert.strictEqual(c.Game.economy.tickWeek(s).allowance, 1700);
  const s2 = c.Game.state.createInitialState(1); s2.week = 5; s2.expectation = cfg.EXPECT_LOW - 1;
  assert.strictEqual(c.Game.economy.tickWeek(s2).allowance, 1200);
  const s3 = c.Game.state.createInitialState(1); s3.week = 2; s3.expectation = 10;
  assert.strictEqual(c.Game.economy.tickWeek(s3).allowance, 0, '非发放周本就不发');
});

test('expect: 漂移只扣「本周新增」挂科——同一批挂科不逐周重复罚（锚点面）', () => {
  const c = loadLight(); const cfg = c.Game.data.config;
  const s = c.Game.state.createInitialState(1);
  s.week = 2;
  s.courseGrades = { math: { fail: true }, phys: { fail: true }, cs: { fail: false } };
  c.Game.economy.tickWeek(s);
  assert.strictEqual(s.expectation, cfg.EXPECT_BASELINE + 2 * cfg.EXPECT_DELTA_FAIL, '60−6×2');
  c.Game.economy.tickWeek(s);
  assert.strictEqual(s.expectation, cfg.EXPECT_BASELINE + 2 * cfg.EXPECT_DELTA_FAIL,
    '第二周 fails 增量=0 ⇒ 不再扣');
});

test('expect: 高压周 −EXPECTED_DELTA_STRESS、学业增长周 +EXPECTED_DELTA_PROGRESS（漂移累计）', () => {
  const c = loadLight(); const cfg = c.Game.data.config;
  const s = c.Game.state.createInitialState(1);
  s.week = 2; s.attrs.stress = cfg.EXPECT_STRESS_GATE + 1; s.attrs.academic = 1;
  c.Game.economy.tickWeek(s);
  assert.strictEqual(s.expectation, cfg.EXPECT_BASELINE + cfg.EXPECT_DELTA_STRESS + cfg.EXPECT_DELTA_PROGRESS,
    '高压 −4 与增长 +5 同周并算');
  c.Game.economy.tickWeek(s);
  assert.strictEqual(s.expectation, cfg.EXPECT_BASELINE + 2 * cfg.EXPECT_DELTA_STRESS + cfg.EXPECT_DELTA_PROGRESS,
    '第二周无增长（锚点 academic 未变）只剩高压 −4，累计不是覆盖');
  s.attrs.stress = cfg.EXPECT_STRESS_GATE;        // 恰好等于闸值不算高压（严格 >）
  c.Game.economy.tickWeek(s);
  assert.strictEqual(s.expectation, cfg.EXPECT_BASELINE + 2 * cfg.EXPECT_DELTA_STRESS + cfg.EXPECT_DELTA_PROGRESS,
    '闸值本身不罚、无增长不加 ⇒ 恒等');
});

test('expect: 漂移钳 0–100 且零 rng（纯确定性、复放安全）', () => {
  const c = loadLight(); const cfg = c.Game.data.config;
  const hi = c.Game.state.createInitialState(1);
  hi.week = 2; hi.expectation = 98; hi.attrs.academic = 3;
  c.Game.economy.tickWeek(hi);
  assert.strictEqual(hi.expectation, 100, '上限钳 100');
  const lo = c.Game.state.createInitialState(1);
  lo.week = 2; lo.expectation = 2; lo.courseGrades = { math: { fail: true } };
  c.Game.economy.tickWeek(lo);
  assert.strictEqual(lo.expectation, 0, '下限钳 0');
  const rc = lo.rngCounter;
  c.Game.economy.tickWeek(lo);
  assert.strictEqual(lo.rngCounter, rc, '漂移零抽样');
});

test('expect: 整局无行动 ⇒ expectation 恒基线、末账与旧经济逐字相同（默认中性实证）', () => {
  const c = loadFull();
  const s = c.Game.main.runHeadless(2026);
  assert.strictEqual(s.resources.money, 1684, '旧账目 2000+4×2000−462×18 不得被新机制改动');
  assert.strictEqual(s.expectation, c.Game.data.config.EXPECT_BASELINE);
  assert.strictEqual(Object.keys(s.statuses).length, 0, '默认路径不产出状态');
});

test('expect: 同 seed 两次整局逐字节一致（含 expectation/锚点新字段）', () => {
  function run() {
    const c = loadFull();
    const s = c.Game.main.runPersona(13, function (st, day, slot) {
      return c.Game.schedule.isOccupiedByCourse(st, day, slot) ? null : 'study';
    });
    return JSON.stringify(s);
  }
  assert.strictEqual(run(), run());
});

test('stress: 压力爆表跨日挂 st_burnout（走状态不注入 eventQueue），未达阈值不挂', () => {
  const c = loadFull(); const cfg = c.Game.data.config;
  const s = c.Game.state.createInitialState(7);
  s.courses = []; s.day = 1; s.slot = 3; s.attrs.stress = cfg.STRESS_BURNOUT;
  const q = s.eventQueue.length, rc = s.rngCounter;
  const capBase = c.Game.fatigue.energyCap(s);
  c.Game.main.step(s, {});
  assert.strictEqual(s.day, 2, '前置：应跨入次日');
  assert.strictEqual(s.statuses.st_burnout, cfg.STATUSES.st_burnout.dur, '跨日即挂倦怠状态');
  assert.strictEqual(s.eventQueue.length, q, '不得注入事件队列（pickFor 抽取序不破）');
  assert.strictEqual(s.rngCounter, rc, '应激零抽样');
  assert.strictEqual(c.Game.fatigue.energyCap(s), capBase + cfg.STATUSES.st_burnout.mods.energyCap,
    '倦怠应把精力上限压下来（可见代价）');
  const s2 = c.Game.state.createInitialState(7);
  s2.courses = []; s2.day = 1; s2.slot = 3; s2.attrs.stress = cfg.STRESS_BURNOUT - 1;
  c.Game.main.step(s2, {});
  assert.strictEqual(s2.statuses.st_burnout, undefined, '未达阈值不挂');
});

test('stress: 持续高压每次跨日续期、缓解后按 dur 自然消退（状态机闭环）', () => {
  const c = loadFull(); const cfg = c.Game.data.config;
  const dur = cfg.STATUSES.st_burnout.dur;
  // 每次把游标按在日末（第 1 天黄金段），这一步必然跨日 ⇒ tickStatuses 必走一格。
  function crossDay(st) { st.day = 1; st.slot = 3; c.Game.main.step(st, {}); }
  const s = c.Game.state.createInitialState(8);
  s.courses = []; s.attrs.stress = 95;
  for (let i = 0; i < dur + 1; i++) crossDay(s);
  assert.strictEqual(s.statuses.st_burnout, dur,
    '高压期间「消退一格 → 同日续回 dur」⇒ 状态跟着压力水位活着的时长，不是首发时刻');
  s.attrs.stress = 10;
  for (let i = 0; i < dur; i++) crossDay(s);
  assert.strictEqual(s.statuses.st_burnout, undefined, '缓解后按 dur 消退');
});

test('expect: 旧档缺 expectation/expectAnchor 键 ⇒ sanitize 按同 seed 补基线（迁移缝零版本变更）', () => {
  const c = loadFull(); const cfg = c.Game.data.config;
  c.localStorage = fakeStore();
  const s = c.Game.state.createInitialState(9);
  s.expectation = 22;
  assert.strictEqual(c.Game.save.save(s), true, '前置：快存信封写通');
  const raw = JSON.parse(c.localStorage._dump[cfg.SAVE_KEY]);
  delete raw.state.expectation; delete raw.state.expectAnchor;   // 模拟机制接入前的旧档
  c.localStorage._dump[cfg.SAVE_KEY] = JSON.stringify(raw);
  const t = c.Game.save.load();
  assert.ok(t, '缺新增键不得拒读');
  assert.strictEqual(t.expectation, cfg.EXPECT_BASELINE, '缺键补同 seed 基线');
  assert.strictEqual(JSON.stringify(t.expectAnchor), JSON.stringify({ fails: 0, academic: 0 }));
});

test('expect: 低期望读档后仍按低水位削供给（补默认不得把玩家已跌的期望洗回基线）', () => {
  const c = loadFull(); const cfg = c.Game.data.config;
  c.localStorage = fakeStore();
  const s = c.Game.state.createInitialState(9);
  s.expectation = 20; s.week = 5;
  c.Game.save.save(s);
  const t = c.Game.save.load();
  assert.strictEqual(t.expectation, 20, '盘上已有该键 ⇒ 原位保留，只尾追缺键');
  assert.strictEqual(c.Game.economy.expectMult(t), cfg.EXPECT_MULT_LOW);
});

module.exports = { cases };
