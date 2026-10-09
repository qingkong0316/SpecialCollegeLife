// js/main.js
(function (root) {
  'use strict';
  function boot() {
    var G = root.Game;
    function currentDay(state) { return state.day; }
    function settle(state) {
      var day = state.day, slot = G.clock.slotName(state);
      if (G.schedule.isOccupiedByCourse(state, day, slot)) {
        G.schedule.attendCourse(state, day, slot);
        state.history.push({ w: state.week, d: day, s: slot, category: 'class', activityId: null });
      } else if (state.pendingAction &&
                 G.activities.canDo(state, state.pendingAction, day, slot)) {
        G.activities.resolve(state, state.pendingAction, day, slot);
      } else {
        state.history.push({ w: state.week, d: day, s: slot, category: 'vacant', activityId: null });
      }
      state.pendingAction = null;
      state.settledCount = (state.settledCount || 0) + 1;
      return state;
    }
    function step(state) {
      if (state.ended) return state;
      var beforeDay = state.day, beforeWeek = state.week;
      settle(state);
      var before = { day: beforeDay, week: beforeWeek };
      G.clock.advance(state);
      if (state.day !== before.day && state.slot === 0) G.economy.tickDay(state);
      if (state.week !== before.week && state.day === 1 && state.slot === 0) {
        G.economy.tickWeek(state);
        G.fatigue.tickWeek(state);
      }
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
