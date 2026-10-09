// js/main.js
(function (root) {
  'use strict';
  function boot() {
    var G = root.Game;
    function snap(state) {
      return { money: state.resources.money, energy: state.resources.energy,
               fatigue: state.resources.fatigue, stress: state.attrs.stress };
    }
    function settle(state) {
      var day = state.day, slot = G.clock.slotName(state);
      var before = snap(state);
      var category = 'vacant', activityId = null;
      if (G.schedule.isOccupiedByCourse(state, day, slot)) {
        G.schedule.attendCourse(state, day, slot);
        category = 'class';
        state.history.push({ w: state.week, d: day, s: slot, category: 'class', activityId: null });
      } else if (state.pendingAction &&
                 G.activities.canDo(state, state.pendingAction, day, slot)) {
        var r = G.activities.resolve(state, state.pendingAction, day, slot);
        category = r.ok ? r.category : 'vacant';
        if (r.ok) activityId = state.pendingAction;
        if (!r.ok) state.history.push({ w: state.week, d: day, s: slot, category: 'vacant', activityId: null });
      } else {
        state.history.push({ w: state.week, d: day, s: slot, category: 'vacant', activityId: null });
      }
      state.pendingAction = null;
      state.settledCount = (state.settledCount || 0) + 1;
      var after = snap(state);
      return { week: state.week, day: day, slot: slot, category: category, activityId: activityId,
               deltas: { money: after.money - before.money, energy: after.energy - before.energy,
                         fatigue: after.fatigue - before.fatigue, stress: after.stress - before.stress } };
    }
    function step(state, report) {
      if (state.ended) return state;
      var beforeDay = state.day, beforeWeek = state.week;
      var log = settle(state);
      G.clock.advance(state);
      // 日/周账目按"为刚结束的一天/一周计费"模型在跨界时触发；
      // 末段 ended 钳回原地时补计,凑满 126 天 / 18 周账目（P1a 修复波口径,勿动）。
      var termEnded = state.ended;
      var crossedDay = termEnded || (state.day !== beforeDay && state.slot === 0);
      var crossedWeek = termEnded || (state.week !== beforeWeek && state.day === 1 && state.slot === 0);
      if (crossedDay) G.economy.tickDay(state);
      if (crossedWeek) {
        G.economy.tickWeek(state);
        G.fatigue.tickWeek(state);
      }
      if (report) report.settleLog = log;
      return state;
    }
    function loop(s, persona) {
      var guard = 0, max = G.clock.totalSlots() + 10;
      while (!s.ended && guard < max) {
        if (persona) s.pendingAction = persona(s, s.day, G.clock.slotName(s));
        step(s); guard += 1;
      }
      return s;
    }
    function runHeadless(seed) { return loop(G.state.createInitialState(seed), null); }
    function runPersona(seed, persona) { return loop(G.state.createInitialState(seed), persona); }
    G.main = { settle: settle, step: step, runHeadless: runHeadless, runPersona: runPersona };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
