// tools/balance.js — P3d 数值平衡模拟（用户 2026-10-13 指令 #1：数值自调，playtest 无从测 → 蒙特卡洛代测）
// 用法：node tools/balance.js [seeds]。输出各策略的资源/GPA/结局/崩溃分布，供 docs/数值口径.md 定值。
// 循环=模拟 ui.onAdvance：课程段自动出勤（step 内 settle）、有事件则首条可点选项 applyChoice
// 后 step、无事件按策略 pendingAction 后 step。工具域独立 LCG 选选项，不烧 state.rngCounter。
'use strict';
const H = require('../tests/harness');

function loadGame() {
  const c = H.makeContext();
  ['data/config.js', 'data/courses.js', 'data/locations.js', 'data/activities.js',
    'data/events/scripted.js', 'data/events/main.js', 'data/events/ambient.js',
    'data/npcs.js', 'data/endings.js',
    'js/state.js', 'js/rng.js', 'js/clock.js', 'js/content.js',
    'js/schedule.js', 'js/map.js', 'js/economy.js', 'js/fatigue.js', 'js/activities.js',
    'js/dialogue.js', 'js/rules.js', 'js/effects.js', 'js/events.js', 'js/scenes.js',
    'js/social.js', 'js/intel.js', 'js/appointments.js',
    'js/exams.js', 'js/endings.js', 'js/main.js'].forEach(f => H.load(c, f));
  return c;
}

// 策略工厂：与 tests/personas.test.js 的 persona 同构 + P3d 补 pendingTarget 轮转
// （引擎口径 D-P3a-6：study 无 target 白过——工具必须给每次自习指定课程，否则测的是挂机）。
function mk(c, cfg) {
  let wk = null, used = { study: 0, work: 0, rest: 0 }, init = false, ti = 0;
  return function (state, day, slotName) {
    if (!init) { init = true; state.courses = cfg.courses.slice(); }
    if (state.week !== wk) { wk = state.week; used = { study: 0, work: 0, rest: 0 }; }
    if (c.Game.schedule.isOccupiedByCourse(state, day, slotName)) { state.pendingTarget = null; return null; }
    if (used.work < cfg.work && slotName === 'evening_class') { used.work++; state.pendingTarget = null; return 'tutor'; }
    if (used.study < cfg.study) {
      used.study++;
      const cs = state.courses || [];
      state.pendingTarget = cs.length ? cs[(ti++) % cs.length] : null;
      return 'study';
    }
    if (used.rest < cfg.rest) { used.rest++; state.pendingTarget = null; return 'rest'; }
    state.pendingTarget = null;
    return null;
  };
}

function lcg(seed) { let x = seed * 2654435761 + 1013904223; return () => {
  x = (x * 1103515245 + 12345) >>> 0; return x / 4294967296; }; }

function runTerm(c, seed, cfg) {
  const s = c.Game.state.createInitialState(seed);
  const persona = mk(c, cfg);
  const rnd = lcg(seed + 7);
  // seedMainline 选课闸（events.js R-P3a-γ）只认 settle 成功面；工具模拟已开局学期，
  // 直置 enrolled 放行主线注入（课程集由 persona 工厂首回调覆盖）。
  s.enrolled = true;
  let minEnergy = 100, minMoney = 1e9, lowStressFloor = 0, guard = 0;
  const max = c.Game.clock.totalSlots() + 20;
  while (!s.ended && guard++ < max) {
    const slot = c.Game.clock.slotName(s);
    const act = persona(s, s.day, slot);
    if (act && c.Game.activities.affordReason &&
        c.Game.activities.affordReason(s, c.Game.activities.byId(act))) {
      s.pendingAction = null;
      s.pendingTarget = null;
    } else {
      s.pendingAction = act;
    }
    if (!c.Game.schedule.isOccupiedByCourse(s, s.day, slot)) {
      const ev = c.Game.scenes.pick(s, slot);
      if (ev) {
        c.Game.dialogue.start(ev.scene.lines, { speed: 0, read: true });
        while (!c.Game.dialogue.done()) c.Game.dialogue.advance();
        const ok = c.Game.scenes.choiceWhen(s, ev, slot);
        const pickIdx = ok.length ? ok[Math.floor(rnd() * ok.length)].idx : 0;
        c.Game.dialogue.start((ev.choices[pickIdx].reply || {}).lines || ['。'], { speed: 0, read: true });
        while (!c.Game.dialogue.done()) c.Game.dialogue.advance();
        c.Game.scenes.applyChoice(s, ev, pickIdx);
        s.pendingAction = null;
      }
    }
    c.Game.main.step(s, {});
    minEnergy = Math.min(minEnergy, s.resources.energy);
    minMoney = Math.min(minMoney, s.resources.money);
    if (s.attrs.stress >= 85) lowStressFloor++;
  }
  const grades = Object.values(s.courseGrades || {});
  const gpa = grades.length ? grades.reduce((a, b) => a + (b.gpa || 0), 0) / grades.length : null;
  const fails = grades.filter(g => g.fail).length;
  return { gpa, fails, peakStress: s.peakStress || 0, stress: s.attrs.stress, minEnergy, minMoney,
    energy: s.resources.energy, money: s.resources.money, fatigue: s.resources.fatigue,
    endingId: s.endingId || '(none)', ended: s.ended, highStressSlots: lowStressFloor,
    settled: s.settledCount };
}

const REQ = ['math', 'phys', 'stats', 'ideolog', 'pe', 'mil'];
const STRATS = {
  scholar:  { courses: REQ.concat(['ds_w', 'comp']), study: 11, work: 0, rest: 1 },
  grind:    { courses: REQ.concat(['cs', 'eng']),   study: 9,  work: 0, rest: 3 },
  balanced: { courses: REQ.concat(['cs', 'eng']),   study: 5,  work: 2, rest: 4 },
  earner:   { courses: REQ.concat(['eng', 'art']),  study: 4,  work: 6, rest: 2 },
  social:   { courses: REQ.concat(['eng']),         study: 3,  work: 1, rest: 4 },
  slack:    { courses: REQ.concat(['eng']),         study: 1,  work: 0, rest: 1 },
};

function q(arr, p) {
  const s = arr.slice().sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(p * s.length))];
}

const seeds = Number(process.argv[2] || 200);
const out = {};
Object.keys(STRATS).forEach(name => {
  const c = loadGame();
  const rows = [];
  const endEps = {};
  for (let seed = 0; seed < seeds; seed++) {
    const r = runTerm(c, seed, STRATS[name]);
    rows.push(r);
    endEps[r.endingId] = (endEps[r.endingId] || 0) + 1;
  }
  const med = k => q(rows.map(r => r[k]), 0.5);
  out[name] = {
    gpa_med: med('gpa'), gpa_p10: q(rows.map(r => r.gpa), 0.1), gpa_p90: q(rows.map(r => r.gpa), 0.9),
    fails_med: med('fails'),
    peakStress_med: med('peakStress'), peakStress_p90: q(rows.map(r => r.peakStress), 0.9),
    minEnergy_med: med('minEnergy'), minEnergy_p10: q(rows.map(r => r.minEnergy), 0.1),
    minMoney_med: med('minMoney'), minMoney_p10: q(rows.map(r => r.minMoney), 0.1),
    fatigueEnd_med: med('fatigue'), highStressSlots_med: med('highStressSlots'),
    endedOk: rows.filter(r => r.ended).length + '/' + seeds,
    endings: endEps,
  };
});
console.log(JSON.stringify(out, null, 1));
