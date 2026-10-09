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
  academic: { courses: ['math','phys','cs','eng','lab','seminar'], study: 9, work: 0, rest: 3, free: 8 },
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

test('结构不变量: golden 段从不记 class', () => {
  const c = loadGame();
  const s = c.Game.main.runPersona(1, persona(c,
    { courses: ['math','phys','cs','eng','lab','elec','seminar','art'], study: 0, work: 0, rest: 0 }));
  s.history.forEach(h => { if (h.s === 'golden') assert.notStrictEqual(h.category, 'class'); });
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

module.exports = { cases };
