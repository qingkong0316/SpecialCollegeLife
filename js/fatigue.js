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
      // polish-loop 状态效果：激活 buff/debuff 的 mods.energyCap 叠加进精力上限（求和单源
      // 归 effects.statusMods）。effects 缺席＝隔离载表（那边 statuses 恒空，addStatus
      // 只能由 effects 写）⇒ 加 0，与接入前逐字节同值 ⇒ 默认复放与既有经济数值不破。
      if (G.effects && G.effects.statusMods) cap += G.effects.statusMods(state, 'energyCap');
      // polish-loop 技能树 mods.energyCap：已修习的体能类节点（sk_sport_*）把上限抬上去。
      // 技能模块缺席（旧 vm 清单）或无人修习 ⇒ 加 0 ⇒ 与接入前逐字节同值。
      if (G.skills && G.skills.mods) cap += G.skills.mods(state, 'energyCap');
      return cap;
    }
    G.fatigue = { tickWeek: tickWeek, energyCap: energyCap };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
