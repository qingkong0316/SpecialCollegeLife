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
      var cap = c.ENERGY_BASE - state.resources.fatigue / c.ENERGY_CAP_DIVISOR;
      // polish-loop 状态效果：把当前激活 buff/debuff 的 mods.energyCap 叠加进精力上限。
      // 空 statuses ⇒ 恒加 0 ⇒ 默认复放与既有经济数值逐字节不变（休眠安全）。
      var st = state.statuses || {}, defs = c.STATUSES || {};
      Object.keys(st).forEach(function (id) {
        var m = defs[id] && defs[id].mods;
        if (m && typeof m.energyCap === 'number') cap += m.energyCap;
      });
      return cap;
    }
    G.fatigue = { tickWeek: tickWeek, energyCap: energyCap };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
