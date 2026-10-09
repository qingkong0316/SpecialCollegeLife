// js/activities.js
(function (root) {
  'use strict';
  function boot() {
    var G = root.Game;
    var index = null;
    function buildIndex() {
      if (index) return;
      index = {};
      G.data.activities.forEach(function (a) { index[a.id] = a; });
    }
    function byId(id) { buildIndex(); return index[id]; }
    function canDo(state, activityId, day, slotName) {
      var a = byId(activityId);
      return !!a && a.slotType.indexOf(slotName) >= 0 &&
             G.map.isReachable(state, a.location, slotName);
    }
    function resolve(state, activityId, day, slotName) {
      var a = byId(activityId);
      if (!a) return { ok: false, reason: 'unknown' };
      if (a.slotType.indexOf(slotName) < 0) return { ok: false, reason: 'slotType' };
      if (!G.map.isReachable(state, a.location, slotName)) return { ok: false, reason: 'location' };
      state.resources.energy = Math.max(0, state.resources.energy - a.cost.energy);
      state.resources.money -= a.cost.money;
      if (a.income) state.resources.money += a.income;
      state.weekFatigueAccum += a.fatigueWeek;
      state.history.push({ w: state.week, d: day, s: slotName,
                           category: a.category, activityId: a.id });
      return { ok: true, category: a.category };
    }
    G.activities = { byId: byId, canDo: canDo, resolve: resolve };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
