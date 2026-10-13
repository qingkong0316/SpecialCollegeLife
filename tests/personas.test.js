// tests/personas.test.js
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

function loadGame() {
  const c = H.makeContext();
  ['data/config.js','data/courses.js','data/locations.js','data/activities.js',
   'js/state.js','js/rng.js','js/clock.js','js/content.js','js/schedule.js','js/map.js',
   'js/economy.js','js/fatigue.js','js/activities.js','js/main.js'].forEach(f => H.load(c, f));
  return c;
}

// 人格工厂：每周把 study/work/rest 配额投满，其余留空 = 真自由
// 注：main.runPersona(seed, persona) 内部自建 state 并返回，不接受外部 state；
// 故选课集在工厂首次回调时写入 runPersona 自建的状态（早于第 1 段结算，覆盖全学期）。
function persona(c, cfg) {
  var wk = null, used = { study: 0, work: 0, rest: 0 }, init = false;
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

// 从 history 汇总一周里各类段数
function tallyWeek(history, week) {
  var t = { study: 0, work: 0, rest: 0, class: 0, vacant: 0 };
  history.filter(h => h.w === week).forEach(h => {
    if (h.category === 'class') t.class++;
    else if (h.category === 'study') t.study++;
    else if (h.category === 'work') t.work++;
    else if (h.category === 'rest') t.rest++;
    else if (h.category === 'vacant') t.vacant++;
  });
  return t;
}

const PERSONAS = {
  // P3b A→B：seminar 转无固定排段（meets:[]）不再贡献上课段，academic 选课集以
  // 同 1 学分的 elec（3晚课，有排段）替换之——§3.6 目标 class 段数 8 与全套段预算逐字保持。
  academic: { courses: ['math','phys','cs','eng','lab','elec'], study: 9, work: 0, rest: 3, free: 8 },
  balanced: { courses: ['math','phys','cs','eng'], study: 5, work: 2, rest: 4, free: 11 },
  social:   { courses: ['math','phys'], study: 3, work: 1, rest: 4, free: 16 }
};

Object.keys(PERSONAS).forEach(function (key) {
  const cfg = PERSONAS[key];
  test('persona ' + key + ': 选课集上课段数命中 §3.6 目标', () => {
    const c = loadGame(); const s = c.Game.state.createInitialState(1); s.courses = cfg.courses;
    const targetClass = 28 - cfg.free - cfg.study - cfg.work - cfg.rest;
    assert.strictEqual(c.Game.schedule.weeklyClassSlots(s), targetClass);
  });

  test('persona ' + key + ': 每周段预算 study/work/rest/真自由 对齐 §3.6', () => {
    const c = loadGame();
    const s = c.Game.main.runPersona(1, persona(c, cfg));
    const t = tallyWeek(s.history, 3);              // 抽第 3 周（避开第 1/5 发放周噪声）
    assert.strictEqual(t.study, cfg.study);
    assert.strictEqual(t.work, cfg.work);
    assert.strictEqual(t.rest, cfg.rest);
    assert.strictEqual(t.vacant, cfg.free);
    // class 目标与选课集测试同式（每周 28 段恒等式）
    const targetClass = 28 - cfg.free - cfg.study - cfg.work - cfg.rest;
    assert.strictEqual(t.class, targetClass);
  });

  test('persona ' + key + ': 学期累计真自由 = 每周 × 18', () => {
    const c = loadGame();
    const s = c.Game.main.runPersona(1, persona(c, cfg));
    const free = s.history.filter(h => h.category === 'vacant').length;
    assert.strictEqual(free, cfg.free * 18);
  });
});

test('V2b 黄金段课语义：golden 段从不记 class（具名反转 P3d「pe/ideolog 记 golden class」钉——用户 2026-10-13「黄金段别给我排课」恢复 §2.1 禁排，golden 恒为自由时间；体育/思政归中/晚仍记 class）', () => {
  const c = loadGame();
  const s = c.Game.main.runPersona(1, persona(c,
    { courses: ['math','phys','cs','eng','lab','elec','seminar','art'], study: 0, work: 0, rest: 0 }));
  s.history.forEach(h => { if (h.s === 'golden') assert.notStrictEqual(h.category, 'class'); });
  // pe（周一中）/ideolog（周一晚）在课表时仍记 class，但黄金段永不记 class
  const s2 = c.Game.main.runPersona(1, persona(c,
    { courses: ['pe','ideolog'], study: 0, work: 0, rest: 0 }));
  s2.history.forEach(h => { if (h.s === 'golden')
    assert.notStrictEqual(h.category, 'class', 'V2b：golden 段恒不记 class（体育/思政已迁中/晚）'); });
  const nonGoldenClass = s2.history.filter(h => h.s !== 'golden' && h.category === 'class');
  assert.ok(nonGoldenClass.length >= 2 * 18,
    'pe(周一中)+ideolog(周一晚) 每周两枚出勤，18 周应 ≥36：' + nonGoldenClass.length);
});

test('有效黄金段公式: 126×(1−侵占率) ≈ 50/88/113（总纲 §3.6.1）', () => {
  const r = [0.6, 0.3, 0.1].map(x => Math.round(126 * (1 - x)));
  assert.deepStrictEqual(r, [50, 88, 113]);
});

test('无支配策略(最小前置): 上课占用与真自由反序', () => {
  function freeOf(cfg) {
    const c = loadGame();
    const s = c.Game.main.runPersona(1, persona(c, cfg));
    return s.history.filter(h => h.category === 'vacant').length;
  }
  assert.ok(freeOf(PERSONAS.academic) < freeOf(PERSONAS.balanced));
  assert.ok(freeOf(PERSONAS.balanced) < freeOf(PERSONAS.social));
});

// R-G-2：黄金段偏好投放（study/rest 只投 golden），实测 §3.6.1 侵占方向（自习口径）
function goldenPersona(c, cfg) {
  var wk = null, used = { study: 0, rest: 0 }, init = false;
  return function (state, day, slotName) {
    if (!init) { init = true; if (cfg.courses) state.courses = cfg.courses; }  // 同 persona()：runPersona 自建 state
    if (state.week !== wk) { wk = state.week; used = { study: 0, rest: 0 }; }
    if (slotName !== 'golden') return null;          // 只投黄金段
    if (used.study < cfg.study) { used.study++; return 'study'; }
    if (used.rest < cfg.rest) { used.rest++; return 'rest'; }
    return null;
  };
}

test('golden 侵占率实测：学业 > 平衡 > 社交（总纲 §3.6.1 方向）', () => {
  // 侵占 = 黄金段被自习占用（对齐 §3.6.1 与 tools/simulate.js 的"被自习侵占"口径）。
  // 实测注：若把 rest 也计入侵占，三人格每周 study+rest 配额均 ≥7 黄金段 → 全部饱和为 1，
  // 无方向可言（brief 推演"社交 study3+rest3=6/7"实误，PERSONAS.social.rest=4 → 7/7）。
  function occ(cfg) {
    const c = loadGame();
    const s = c.Game.main.runPersona(1, goldenPersona(c, cfg));   // 返回态才是实测载体（外部态 history 恒空）
    const invaded = s.history.filter(h => h.s === 'golden' && h.category === 'study').length;
    return invaded / 126;                             // 7 golden × 18 周
  }
  const a = occ(PERSONAS.academic), b = occ(PERSONAS.balanced), d = occ(PERSONAS.social);
  assert.ok(a > b && b > d, 'academic ' + a + ' > balanced ' + b + ' > social ' + d);
  // 实测：学业 126/126=1（周 study9≥7 → 黄金全侵）、平衡 90/126=5/7、社交 54/126=3/7
  assert.strictEqual(a, 1);
  assert.strictEqual(b, PERSONAS.balanced.study / 7);
  assert.strictEqual(d, PERSONAS.social.study / 7);
});

module.exports = { cases };
