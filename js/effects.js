// js/effects.js
(function (root) {
  'use strict';
  function boot() {
    var G = root.Game;
    function cfg() { return G.data.config; }
    function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
    function rel(state, id) {
      if (!state.npcRelations[id]) state.npcRelations[id] = { affection: 0, stage: 0 };
      return state.npcRelations[id];
    }
    function apply(state, atoms) {
      (atoms || []).forEach(function (a) {
        if (a.addResource) {
          var k = a.addResource[0], d = a.addResource[1];
          if (!(k in state.resources)) throw new Error('unknown resource: ' + k);
          var v = state.resources[k] + d;
          if (k === 'money') state.resources.money = Math.max(0, v);
          else if (k === 'energy')
            state.resources.energy = clamp(v, 0, G.fatigue.energyCap(state));
          else state.resources.fatigue = v;                 // D-P2-4 不设上限
        } else if (a.addStress !== undefined) {
          state.attrs.stress = clamp(state.attrs.stress + a.addStress, 0, 100);
        } else if (a.flag) {
          state.flags[a.flag] = true;
        } else if (a.setFlag) {
          state.flags[a.setFlag] = true;
        } else if (a.addAttr) {
          var cap = cfg().ATTR_CAP;
          var ak = a.addAttr[0];
          state.attrs[ak] = clamp((state.attrs[ak] || 0) + a.addAttr[1], cap[0], cap[1]);
        } else if (a.setAttr) {
          var cap2 = cfg().ATTR_CAP;
          state.attrs[a.setAttr[0]] = clamp(a.setAttr[1], cap2[0], cap2[1]);
        } else if (a.addAffection) {
          var fc = cfg().AFFECTION_CAP;
          var r = rel(state, a.addAffection[0]);
          r.affection = clamp(r.affection + a.addAffection[1], fc[0], fc[1]);
        } else if (a.queueEvent) {
          state.eventQueue.push(a.queueEvent);
        } else if (a.revealNpc) {
          rel(state, a.revealNpc).met = true;
        } else if (a.endGame) {
          state.ended = true;
          state.endReason = a.endGame;
        } else {
          throw new Error('unknown effect atom');
        }
      });
    }
    G.effects = { apply: apply };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
