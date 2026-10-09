// js/fatigue.js
(function (root) {
  'use strict';
  function boot() {
    var G = root.Game;
    function cfg() { return G.data.config; }
    function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
    function tickWeek(state) {
      var c = cfg();
      var f = clamp(state.resources.fatigue + state.weekFatigueAccum - c.FATIGUE_RECOVERY,
                    0, c.FATIGUE_CAP);
      state.resources.fatigue = f;
      state.weekFatigueAccum = 0;
      return f;
    }
    function energyCap(state) {
      var c = cfg();
      return c.ENERGY_BASE - state.resources.fatigue / c.ENERGY_CAP_DIVISOR;
    }
    G.fatigue = { tickWeek: tickWeek, energyCap: energyCap };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
