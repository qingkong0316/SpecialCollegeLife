// tests/invariants.test.js
// 总纲 §13.3「反支配策略硬断言」中**当前引擎（P1a：世界 + 经济逻辑）已具备可测语义**的条目前置。
// 只锁引擎侧可观测的量：课表段数/硬度负荷、段预算、真自由段、期末 money。
// 尚未落地的维度（绩点、关系阶段、好感、情报命中、约会成本）不在此硬凑，见报告清单。
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn) { cases.push([name, fn]); }

const FILES = ['data/config.js', 'data/courses.js', 'data/locations.js', 'data/activities.js',
  'js/state.js', 'js/rng.js', 'js/clock.js', 'js/schedule.js', 'js/map.js',
  'js/economy.js', 'js/fatigue.js', 'js/activities.js', 'js/main.js'];

function loadGame() {
  const c = H.makeContext();
  FILES.forEach(f => H.load(c, f));
  return c;
}

// 沙箱对象出沙箱一律 JSON round-trip（测试侧约定）
function plain(c, ids) {
  const s = c.Game.state.createInitialState(1);
  s.courses = ids.slice();
  return {
    ids: ids.slice(),
    credits: JSON.parse(JSON.stringify(c.Game.data.courses))
      .filter(cd => ids.indexOf(cd.id) >= 0)
      .reduce((n, cd) => n + cd.credits, 0),
    slots: c.Game.schedule.weeklyClassSlots(s),      // 每周上课段数
    load: c.Game.schedule.weeklyClassLoad(s)         // 硬度加权负荷
  };
}

// 全部非空选课子集（现占位数据 8 门课 → 255 个组合）
function allSubsets(c) {
  const ids = JSON.parse(JSON.stringify(c.Game.data.courses)).map(x => x.id);
  const out = [];
  for (let m = 1; m < (1 << ids.length); m++) {
    out.push(plain(c, ids.filter((_, i) => m & (1 << i))));
  }
  return out;
}

const CREDIT_MIN = 15, CREDIT_MAX = 30;   // 总纲 §3.2 学分窗口
const SLOT_MIN = 4, SLOT_MAX = 8;         // 同一窗口的段数口径（每周上课 4–8 段）

// ── §13.3-6「任意两局的每周上课段数之比 ≤ 2」───────────────────────────────
test('§13.3 上课段数比 ≤2: 学分窗口 15–30 内的选课集两两之比 ≤2', () => {
  const c = loadGame();
  const inWindow = allSubsets(c).filter(a => a.credits >= CREDIT_MIN && a.credits <= CREDIT_MAX);
  assert.ok(inWindow.length >= 2, '学分窗口内至少要有两个可选课集，否则本断言空转');
  const slots = inWindow.map(a => a.slots);
  const ratio = Math.max(...slots) / Math.min(...slots);
  assert.ok(ratio <= 2, '合规选课集之间周上课段数比应 ≤2，实测 ' + ratio);
  // 引擎侧口径核对：段数确实来自 schedule.weeklyClassSlots（meets 累加），不是测试自算
  const s = c.Game.state.createInitialState(1);
  s.courses = inWindow[0].ids;
  assert.strictEqual(c.Game.schedule.weeklyClassSlots(s), inWindow[0].slots);
});

test('§13.3 上课段数比 ≤2: 周上课 4–8 段口径内两两之比 ≤2（边界恰为 2）', () => {
  const c = loadGame();
  const inSlotWindow = allSubsets(c).filter(a => a.slots >= SLOT_MIN && a.slots <= SLOT_MAX);
  assert.ok(inSlotWindow.length >= 2);
  const slots = inSlotWindow.map(a => a.slots);
  assert.strictEqual(Math.min(...slots), SLOT_MIN);
  assert.strictEqual(Math.max(...slots), SLOT_MAX);
  assert.ok(Math.max(...slots) / Math.min(...slots) <= 2);   // 8/4 = 2，落在硬断言允许的上界
});

test('§13.3 上课段数比 ≤2: 窗口之外比值会破 2（证明窗口是这条断言的承重结构）', () => {
  const c = loadGame();
  const sets = [plain(c, ['math', 'phys', 'cs', 'eng', 'lab', 'elec', 'seminar', 'art']), plain(c, ['art'])];
  assert.strictEqual(sets[0].slots, 10);   // 全选：超出 4–8 段
  assert.strictEqual(sets[1].slots, 1);    // 单门水课：低于 4–8 段
  assert.strictEqual(sets[0].credits, 16);
  assert.strictEqual(sets[1].credits, 1);  // 低于 15 学分下限
  assert.ok(sets[0].slots / sets[1].slots > 2, '越窗组合应能破 2 倍，否则窗口形同虚设');
});

test('§13.3 语义核对: 占位数据下学分窗口(15–30)与段窗口(4–8)尚无交集', () => {
  const c = loadGame();
  const both = allSubsets(c).filter(a =>
    a.credits >= CREDIT_MIN && a.credits <= CREDIT_MAX && a.slots >= SLOT_MIN && a.slots <= SLOT_MAX);
  // 8 门占位课合计 16 学分 / 10 段：要 ≥15 学分只能砍水课，段数最低 9；要 ≤8 段则学分最高 14。
  // ⇒ 两条窗口在真实课程池（P1b/P2 内容）落地前互斥，比值断言分别在两侧窗口内成立。
  assert.strictEqual(both.length, 0);
});

// ── §13.3-1「任何单一人格不得在全维度上碾压其他」＋ 真自由反序扩展 ──────────
const PERSONAS = {
  academic: { courses: ['math', 'phys', 'cs', 'eng', 'lab', 'seminar'], study: 9, work: 0, rest: 3, free: 8 },
  balanced: { courses: ['math', 'phys', 'cs', 'eng'], study: 5, work: 2, rest: 4, free: 11 },
  social: { courses: ['math', 'phys'], study: 3, work: 1, rest: 4, free: 16 }
};

// 与 tests/personas.test.js 同款人格工厂：每周把 study/work/rest 配额投满，其余留空 = 真自由
function makePersona(c, cfg) {
  let wk = null, used = { study: 0, work: 0, rest: 0 }, init = false;
  return function (state, day, slotName) {
    if (!init) { init = true; if (cfg.courses) state.courses = cfg.courses; }
    if (state.week !== wk) { wk = state.week; used = { study: 0, work: 0, rest: 0 }; }
    if (c.Game.schedule.isOccupiedByCourse(state, day, slotName)) return null;
    if (used.work < cfg.work && slotName === 'evening_class') { used.work++; return 'tutor'; }
    if (used.study < cfg.study) { used.study++; return 'study'; }
    if (used.rest < cfg.rest) { used.rest++; return 'rest'; }
    return null;
  };
}

function runPersona(c, cfg) {
  const s = c.Game.main.runPersona(1, makePersona(c, cfg));
  const hist = JSON.parse(JSON.stringify(s.history));
  const cnt = cat => hist.filter(h => h.category === cat).length;
  const wk3 = hist.filter(h => h.w === 3);
  return {
    settled: hist.length,
    classSlots: cnt('class') / 18,
    studyPerWeek: cnt('study') / 18,
    workPerWeek: cnt('work') / 18,
    // 周学习总量 = 上课 + 自习（§13.3 反支配的学业轴口径），取第 3 周避开发放周噪声
    academicsPerWeek: wk3.filter(h => h.category === 'class' || h.category === 'study').length,
    freeTotal: cnt('vacant'),
    money: s.resources.money,
    fatigue: JSON.parse(JSON.stringify(s.resources.fatigue))
  };
}

function runAll() {
  const out = {};
  Object.keys(PERSONAS).forEach(k => { out[k] = runPersona(loadGame(), PERSONAS[k]); });
  return out;
}

test('§13.3 反支配: 三人格周学习总量(class+study)严格反于真自由排序', () => {
  const r = runAll();
  assert.strictEqual(r.academic.academicsPerWeek, 17);   // 8 上课 + 9 自习
  assert.strictEqual(r.balanced.academicsPerWeek, 11);    // 6 上课 + 5 自习
  assert.strictEqual(r.social.academicsPerWeek, 7);       // 4 上课 + 3 自习
  assert.ok(r.academic.academicsPerWeek > r.balanced.academicsPerWeek);
  assert.ok(r.balanced.academicsPerWeek > r.social.academicsPerWeek);
  // 与真自由排序（personas.test 已锁 academic<balanced<social）严格相反
  assert.ok(r.academic.freeTotal < r.balanced.freeTotal);
  assert.ok(r.balanced.freeTotal < r.social.freeTotal);
});

test('§13.3 反支配: 学业轴赢家不是经济轴赢家（无人在学业+经济+自由三维同时第一）', () => {
  const r = runAll();
  const keys = Object.keys(r);
  // 三局恒等：504 段全部结算（否则 money/段统计失去可比性）
  keys.forEach(k => assert.strictEqual(r[k].settled, 504));
  const topOf = f => keys.filter(k => r[k][f] === Math.max(...keys.map(x => r[x][f])));
  const topAcademic = topOf('academicsPerWeek');
  const topMoney = topOf('money');
  const topFree = topOf('freeTotal');
  assert.deepStrictEqual(topAcademic, ['academic']);
  assert.deepStrictEqual(topMoney, ['balanced']);
  assert.deepStrictEqual(topFree, ['social']);
  // 断言写成方向性而非相等：期末 money 差异来自打工配额（0/2/1 段家教 ×200 元 ×18 周），
  // 因此只锁"学业最高者经济垫底"这条反支配方向，不锁具体差值。
  assert.ok(r.academic.money < r.social.money);
  assert.ok(r.social.money < r.balanced.money);
  assert.strictEqual(r.balanced.money - r.academic.money, (2 - 0) * 200 * 18);
});

// ── §13.3「选课量不得直接产生绩点」的 P1a 可断言部分：负荷口径解耦 ──────────
test('§13.3 绩点雏形: 同门数同段数、硬度不同 ⇒ weeklyClassLoad 不同（水课 0.5 语义）', () => {
  const c = loadGame();
  const hard = plain(c, ['math', 'phys', 'cs', 'eng']);       // 4 门 / 6 段
  const lab = plain(c, ['math', 'phys', 'lab', 'elec']);      // 4 门 / 6 段
  const soft = plain(c, ['math', 'phys', 'seminar', 'art']);  // 4 门 / 6 段
  assert.strictEqual(hard.slots, 6);
  assert.strictEqual(lab.slots, 6);
  assert.strictEqual(soft.slots, 6);
  // HARDNESS_SLOTS = { soft 0.5, normal 1.0, lab 1.5, hard 2.0 }
  assert.strictEqual(hard.load, 6);
  assert.strictEqual(lab.load, 7);
  assert.strictEqual(soft.load, 5);
  // 单门水课：占 1 个段，但只算 0.5 负荷 —— 段数与负荷解耦的最小证据
  const one = plain(c, ['seminar']);
  assert.strictEqual(one.slots, 1);
  assert.strictEqual(one.load, 0.5);
});

test('§13.3 绩点雏形: 硬度/选课量不兑换经济或段数回报（P1a 无绩点模块）', () => {
  const c = loadGame();
  // 三组：周上课段数同为 4，硬度负荷分别 4 / 5 / 3；周配额（study/work/rest）完全相同
  const cfg = { study: 6, work: 1, rest: 2 };
  const groups = [['math', 'phys'], ['cs', 'eng', 'lab', 'elec'], ['seminar', 'art', 'cs', 'eng']]
    .map(ids => {
      const cc = loadGame();
      const s = cc.Game.main.runPersona(1, makePersona(cc,
        { courses: ids, study: cfg.study, work: cfg.work, rest: cfg.rest }));
      const hist = JSON.parse(JSON.stringify(s.history));
      const cnt = cat => hist.filter(h => h.category === cat).length;
      return {
        ids: ids,
        load: plain(cc, ids).load,
        slots: plain(cc, ids).slots,
        class: cnt('class'), study: cnt('study'), work: cnt('work'), rest: cnt('rest'), vacant: cnt('vacant'),
        money: s.resources.money,
        energy: s.resources.energy
      };
    });
  // 段数口径相同 → 各类段数与期末 money 完全一致：选课硬度买不到段、也买不到钱
  groups.forEach(g => {
    assert.strictEqual(g.slots, 4);
    assert.strictEqual(g.class, 72);
    assert.strictEqual(g.study, 108);
    assert.strictEqual(g.work, 18);
    assert.strictEqual(g.rest, 36);
    assert.strictEqual(g.vacant, 270);
    assert.strictEqual(g.money, 5284);   // 1684 基线 + 1 段家教 ×200 ×18 周
  });
  // 负荷确实不同，且只体现在精力口径上（绩点结算属 P2+，此处仅锁负荷口径）
  assert.deepStrictEqual(groups.map(g => g.load), [4, 5, 3]);
  assert.notStrictEqual(groups[0].energy, groups[1].energy);
  assert.notStrictEqual(groups[0].energy, groups[2].energy);
});

module.exports = { cases };
