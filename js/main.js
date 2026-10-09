// js/main.js
(function (root) {
  'use strict';
  function boot() {
    var G = root.Game;
    function settle(state) {
      // P0 占位：真正的经济/属性/疲劳结算在 P1 起接入。
      state.settledCount = (state.settledCount || 0) + 1;
      return state;
    }
    function step(state) {
      if (state.ended) return state;
      settle(state);
      G.clock.advance(state);
      return state;
    }
    function runHeadless(seed) {
      var s = G.state.createInitialState(seed);
      var guard = 0, max = G.clock.totalSlots() + 10;
      while (!s.ended && guard < max) { step(s); guard += 1; }
      return s;
    }
    G.main = { settle: settle, step: step, runHeadless: runHeadless };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
