#!/usr/bin/env node
'use strict';
// tools/simulate.js
// 随机人格批量模拟器 —— 纯开发工具（不参与游戏运行；js/ 与 data/ 一律只读）。
//
// 用法：node tools/simulate.js <seed> <games>
//   seed   整数，随机流种子（同 seed + 同 games ⇒ 输出逐字可复现）
//   games  1..5000，模拟局数；每局跑完整 504 段（18 周 × 28 段）
//
// 每局随机生成的"人格"由三部分构成：
//   1. 选课子集：从 data/courses.js 的全部非空子集中，只保留**周上课段数落在 4–8 段**
//      （总纲 §3.2 学分窗口 15–30 的段数口径）的组合，等概率抽一个。
//      注意：P1a 占位数据 8 门课合计 16 学分 / 10 段，学分窗口与段窗口**在占位数据下
//      无交集**（≥15 学分 ⇒ 至少 9 段；≤8 段 ⇒ 至多 14 学分），因此抽样以段窗口为准，
//      汇总里报告"学分符合率"，真实课程池（P1b/P2 内容）落地后用同一命令复核。
//   2. 周配额 study / work / rest：只投在非黄金段（打工只占晚课段，≤2 段/周），
//      投不满的部分留空 = 真自由段。
//   3. 黄金段偏好系数 keep ∈ [0,1]：每个黄金段以 keep 概率留给自由/社交，
//      以 1−keep 概率被自习/突击侵占 —— 对齐总纲 §3.6.1 与 P1a 设计稿 §7.2 的口径
//      （"人格在黄金段投入自习的比例"复现侵占率）。
//
// 周计划模式（总纲 §3.5，带打断的批量执行）不属于本工具范围，属 P2+ 呈现层。
const path = require('node:path');
const H = require(path.join(__dirname, '..', 'tests', 'harness.js'));

const FILES = ['data/config.js', 'data/courses.js', 'data/locations.js', 'data/activities.js',
  'js/state.js', 'js/rng.js', 'js/clock.js', 'js/schedule.js', 'js/map.js',
  'js/economy.js', 'js/fatigue.js', 'js/activities.js', 'js/main.js'];

const SLOT_MIN = 4, SLOT_MAX = 8;         // 每周上课段数窗口（§3.2）
const CREDIT_MIN = 15, CREDIT_MAX = 30;   // 学分窗口（§3.2）
const WEEKS = 18, NON_GOLDEN_PER_WEEK = 21;

function loadGame() {
  const c = H.makeContext();
  FILES.forEach(f => H.load(c, f));
  return c;
}

// ── 选课子集枚举：Node 侧算学分，段数/负荷一律用引擎口径（weeklyClassSlots/Load）──
function courseUniverse(c) {
  const courses = JSON.parse(JSON.stringify(c.Game.data.courses));
  const byId = {};
  courses.forEach(x => { byId[x.id] = x; });
  const all = [];
  for (let m = 1; m < (1 << courses.length); m++) {
    const ids = courses.filter((_, i) => m & (1 << i)).map(x => x.id);
    const s = c.Game.state.createInitialState(1);
    s.courses = ids.slice();
    all.push({
      ids: ids,
      credits: ids.reduce((n, id) => n + byId[id].credits, 0),
      slots: c.Game.schedule.weeklyClassSlots(s),
      load: c.Game.schedule.weeklyClassLoad(s),
      evening: ids.reduce((n, id) =>
        n + byId[id].meets.filter(mm => mm.slot === 'evening_class').length, 0)
    });
  }
  return all;
}

// ── 单局 ────────────────────────────────────────────────────────────
function simulateGame(c, rng, subset, gameNo) {
  const classSlots = subset.slots;
  const nonGoldenVacant = NON_GOLDEN_PER_WEEK - classSlots;
  const eveningVacant = 7 - subset.evening;
  const work = rng.int(0, Math.min(2, eveningVacant));
  const rest = rng.int(0, Math.min(4, nonGoldenVacant - work));
  const study = rng.int(0, nonGoldenVacant - work - rest);
  const keep = rng.int(0, 100) / 100;          // 黄金段偏好系数
  const invadeP = 1 - keep;                    // 黄金段被自习侵占的概率

  const fatigueSeries = [];
  let wk = null, used = { study: 0, work: 0, rest: 0 }, init = false;

  const persona = function (state, day, slotName) {
    if (!init) { init = true; state.courses = subset.ids.slice(); }
    if (state.week !== wk) {
      if (wk !== null) fatigueSeries.push(state.resources.fatigue);  // 上一周结算后的疲劳
      wk = state.week; used = { study: 0, work: 0, rest: 0 };
    }
    if (c.Game.schedule.isOccupiedByCourse(state, day, slotName)) return null;
    if (slotName === 'golden') return rng.chance(invadeP) ? 'study' : null;
    if (used.work < work && slotName === 'evening_class') { used.work++; return 'tutor'; }
    if (used.study < study) { used.study++; return 'study'; }
    if (used.rest < rest) { used.rest++; return 'rest'; }
    return null;
  };

  const state = c.Game.main.runPersona(1 + gameNo, persona);
  fatigueSeries.push(state.resources.fatigue);                       // 第 18 周（期末补计后）
  const hist = JSON.parse(JSON.stringify(state.history));
  const cnt = cat => hist.filter(h => h.category === cat).length;
  const golden = hist.filter(h => h.s === 'golden');
  const invadedStudy = golden.filter(h => h.category === 'study').length;
  const weekSlotCounts = {};
  for (let w = 1; w <= WEEKS; w++) weekSlotCounts[w] = hist.filter(h => h.w === w).length;

  return {
    gameNo: gameNo,
    courses: subset.ids,
    credits: subset.credits,
    classSlots: classSlots,
    classLoad: subset.load,
    quota: { study: study, work: work, rest: rest },
    keep: keep,
    weeklyBudget: {
      class: classSlots, study: study, work: work, rest: rest,
      free: 28 - classSlots - study - work - rest
    },
    settled: hist.length,
    weekSlotCounts: weekSlotCounts,
    totals: { class: cnt('class'), study: cnt('study'), work: cnt('work'), rest: cnt('rest'), vacant: cnt('vacant') },
    money: state.resources.money,
    energy: state.resources.energy,
    fatigueMean: fatigueSeries.reduce((a, b) => a + b, 0) / fatigueSeries.length,
    fatiguePeak: Math.max.apply(null, fatigueSeries),
    goldenTotal: golden.length,
    invadedStudy: invadedStudy,
    invasionRate: invadedStudy / golden.length,
    effectiveGolden: golden.length - invadedStudy,
    freeSlots: cnt('vacant'),
    freePerWeek: cnt('vacant') / WEEKS,
    studyPerWeek: cnt('study') / WEEKS,
    academicsPerWeek: (cnt('class') + cnt('study')) / WEEKS      // 学业总量 = 上课 + 自习
  };
}

// ── 统计工具 ────────────────────────────────────────────────────────
function quantile(list, p) {
  const a = list.slice().sort((x, y) => x - y);
  if (!a.length) return NaN;
  const idx = (a.length - 1) * p;
  const lo = Math.floor(idx), hi = Math.ceil(idx);
  return a[lo] + (a[hi] - a[lo]) * (idx - lo);
}
function describe(list, digits) {
  const f = v => Number(v).toFixed(digits === undefined ? 1 : digits);
  return 'min ' + f(quantile(list, 0)) + ' / p25 ' + f(quantile(list, 0.25)) +
    ' / med ' + f(quantile(list, 0.5)) + ' / p75 ' + f(quantile(list, 0.75)) +
    ' / max ' + f(quantile(list, 1));
}
function mean(list) { return list.reduce((a, b) => a + b, 0) / list.length; }
function pearson(xs, ys) {
  const n = xs.length;
  if (n < 2) return NaN;
  const mx = mean(xs), my = mean(ys);
  let num = 0, dx = 0, dy = 0;
  for (let i = 0; i < n; i++) { num += (xs[i] - mx) * (ys[i] - my); dx += (xs[i] - mx) ** 2; dy += (ys[i] - my) ** 2; }
  return (dx && dy) ? num / Math.sqrt(dx * dy) : NaN;
}
function pad(s, n) { s = String(s); return s.length >= n ? s : ' '.repeat(n - s.length) + s; }
function padL(s, n) { s = String(s); return s.length >= n ? s : s + ' '.repeat(n - s.length); }

function main() {
  const argv = process.argv.slice(2);
  if (argv.length !== 2 || !/^-?\d+$/.test(argv[0]) || !/^\d+$/.test(argv[1])) {
    console.error('用法: node tools/simulate.js <seed> <games>   （例: node tools/simulate.js 20261010 20）');
    process.exit(1);
  }
  const seed = parseInt(argv[0], 10);
  const games = parseInt(argv[1], 10);
  if (games < 1 || games > 5000) { console.error('games 需在 1..5000 之间'); process.exit(1); }

  const c = loadGame();
  const rng = c.Game.rng.create(seed);
  const universe = courseUniverse(c);
  const candidates = universe.filter(a => a.slots >= SLOT_MIN && a.slots <= SLOT_MAX);
  if (!candidates.length) { console.error('没有满足周上课 4–8 段的选课子集，检查 data/courses.js'); process.exit(1); }
  const creditOkInPool = candidates.filter(a => a.credits >= CREDIT_MIN && a.credits <= CREDIT_MAX).length;

  console.log('# 大学生活模拟器 · 随机人格批量模拟器（开发工具，非游戏运行时）');
  console.log('seed=' + seed + '  games=' + games + '  每局 504 段（18 周 × 28 段，黄金段 126）');
  console.log('抽样池: 非空选课子集 ' + universe.length + ' 个 → 周上课段数落 4–8 的 ' + candidates.length +
    ' 个 → 其中学分落 15–30 的 ' + creditOkInPool + ' 个' +
    (creditOkInPool ? '' : '（P1a 占位数据两窗口互斥，抽样以段窗口为准）'));
  console.log('');
  console.log('game  courses                              slots/credits/load  quota s-w-r  keep   free/wk  study/wk  acad/wk  money  fatigue avg/peak  inv%  effGolden');
  const rows = [];
  for (let g = 1; g <= games; g++) {
    const r = simulateGame(c, rng, rng.pick(candidates), g);
    rows.push(r);
    console.log(
      padL(r.gameNo + '  ', 6) + padL(r.courses.join('+'), 36) +
      '  ' + pad(r.classSlots + '/' + r.credits + '/' + r.classLoad.toFixed(1), 16) +
      '  ' + pad(r.quota.study + '-' + r.quota.work + '-' + r.quota.rest, 11) +
      '  ' + pad(r.keep.toFixed(2), 6) + '  ' + pad(r.freePerWeek.toFixed(1), 8) +
      '  ' + pad(r.studyPerWeek.toFixed(1), 8) + '  ' + pad(r.academicsPerWeek.toFixed(1), 8) +
      '  ' + pad(r.money, 6) + '  ' + pad(r.fatigueMean.toFixed(1) + '/' + r.fatiguePeak.toFixed(0), 15) +
      '  ' + pad((r.invasionRate * 100).toFixed(1), 5) + ' ' + r.effectiveGolden
    );
  }

  const bad504 = rows.filter(r => r.settled !== 504).length;
  const badWeek = rows.filter(r => Object.keys(r.weekSlotCounts).some(w => r.weekSlotCounts[w] !== 28)).length;
  const badGolden = rows.filter(r => r.goldenTotal !== 126).length;
  const slots = rows.map(r => r.classSlots);
  const slotRatio = Math.max.apply(null, slots) / Math.min.apply(null, slots);
  const creditOk = rows.filter(r => r.credits >= CREDIT_MIN && r.credits <= CREDIT_MAX).length;

  console.log('');
  console.log('== 总体分布（' + games + ' 局）==');
  console.log('  恒等式: 504 段结算 ' + (bad504 ? 'FAIL(' + bad504 + ' 局)' : 'OK') +
    ' | 每周 28 段 ' + (badWeek ? 'FAIL' : 'OK') + ' | 黄金段 126 ' + (badGolden ? 'FAIL' : 'OK'));
  console.log('  每周上课段数        : ' + describe(slots, 0) +
    '  → §13.3 两局比值 max/min = ' + slotRatio.toFixed(2) + (slotRatio <= 2 ? ' PASS(≤2)' : ' FAIL(>2, 学分窗口失效)'));
  console.log('  学分窗口 15–30 符合 : ' + creditOk + '/' + games + ' 局');
  console.log('  硬度负荷(§13.3 口径): ' + describe(rows.map(r => r.classLoad), 1) + '  (水课 0.5 / 硬课 2.0)');
  console.log('  每周真自由段        : ' + describe(rows.map(r => r.freePerWeek)));
  console.log('  学期真自由段总数    : ' + describe(rows.map(r => r.freeSlots), 0));
  console.log('  学业总量 class+study/周: ' + describe(rows.map(r => r.academicsPerWeek)));
  console.log('  期末 money          : ' + describe(rows.map(r => r.money), 0) +
    '  (P1a 经济 = 固定收支 + 打工段数，无随机消费事件)');
  console.log('  学期疲劳均值        : ' + describe(rows.map(r => r.fatigueMean)) +
    ' | 峰值: ' + describe(rows.map(r => r.fatiguePeak), 0) + ' (FATIGUE_CAP 80)');
  console.log('  期末 energy        : ' + describe(rows.map(r => r.energy)) +
    '  (精力下限钳 0；P1a 无行动因精力不足而被拒)');
  console.log('  黄金段被 study 侵占率: ' + describe(rows.map(r => r.invasionRate), 3) +
    ' | 有效黄金段: ' + describe(rows.map(r => r.effectiveGolden), 0) + ' (§3.6.1 设计档 ≈50 / 88 / 113)');

  // 分层按 §3.2 段窗口 4–8 三等分：课少 4–5 / 课中 6 / 课多 7–8（三档互斥、可复核）
  const bands = [
    ['课多(7-8段)', rows.filter(r => r.classSlots >= 7)],
    ['课中(6段)', rows.filter(r => r.classSlots === 6)],
    ['课少(4-5段)', rows.filter(r => r.classSlots <= 5)]
  ];
  console.log('  按上课量分层的侵占率（§3.6.1 目标 ~60% / ~30% / ~10%）:');
  bands.forEach(b => {
    if (!b[1].length) { console.log('    ' + padL(b[0], 16) + ' n=0'); return; }
    const m = mean(b[1].map(r => r.invasionRate));
    console.log('    ' + padL(b[0], 16) + ' n=' + pad(String(b[1].length), 5) +
      ' mean 侵占率 ' + (m * 100).toFixed(1) + '%  有效黄金段 ' + (126 * (1 - m)).toFixed(0) +
      '  mean 真自由/周 ' + mean(b[1].map(r => r.freePerWeek)).toFixed(1) +
      '  mean 期末钱 ' + mean(b[1].map(r => r.money)).toFixed(0) +
      '  mean 疲劳峰 ' + mean(b[1].map(r => r.fatiguePeak)).toFixed(0));
  });
  console.log('  相关系数 r(周上课段数, 侵占率) = ' +
    pearson(rows.map(r => r.classSlots), rows.map(r => r.invasionRate)).toFixed(3) +
    '  ← P1a 侵占由人格偏好驱动、与课量无关（§3.6.1 的"进度缺口+疲劳+压力"动态触发属 P2/P3）');
}

main();
