// js/activities.js
(function (root) {
  'use strict';
  function boot() {
    var G = root.Game;
    var index = null;
    G.content.register(function () { index = null; });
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
      if (a.cost.energy < 0) {
        // 负消耗 = 回精力：结果钳到疲劳推导的精力上限（总纲 §5，energyCap 生效）
        var cap = G.fatigue.energyCap(state);
        state.resources.energy = Math.min(cap, state.resources.energy);
      }
      state.resources.money -= a.cost.money;
      if (a.income) state.resources.money += a.income;
      state.weekFatigueAccum += a.fatigueWeek;
      state.history.push({ w: state.week, d: day, s: slotName,
                           category: a.category, activityId: a.id });
      // Task 8 / D-P2-12：成功结算后记夜归时刻(初值 -1 由 state.js 预置;锁门结算链属 P3)
      state.lastReturnHour = a.returnHour;
      return { ok: true, category: a.category };
    }
    G.activities = { byId: byId, canDo: canDo, resolve: resolve };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
