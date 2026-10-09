// js/scenes.js — P1b 事件挂点桩(P2 换三层事件引擎):匹配与效果结算(总纲 D1/D4)
(function (root) {
  'use strict';
  function boot() {
    var G = root.Game;
    function events() { return G.data.scripted || []; }
    function matches(ev, state, slotName) {
      var w = ev.where;
      if (w.location !== state.location) return false;
      if (w.slot.indexOf(slotName) < 0) return false;
      if (state.week < w.week[0] || state.week > w.week[1]) return false;
      if (w.once && state.consumedEvents.indexOf(ev.id) >= 0) return false;
      return true;
    }
    function pick(state, slotName) {
      var list = events();
      for (var i = 0; i < list.length; i++) {
        if (matches(list[i], state, slotName)) return list[i];
      }
      return null;
    }
    function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
    function applyEffects(state, effects) {
      (effects || []).forEach(function (atom) {
        if (atom.addResource) {
          var k = atom.addResource[0], d = atom.addResource[1], r = state.resources;
          if (k === 'money') r.money = Math.max(0, r.money + d);
          else if (k === 'energy') r.energy = clamp(r.energy + d, 0, G.fatigue.energyCap(state));
          else if (k === 'fatigue') r.fatigue = r.fatigue + d;
          else throw new Error('scenes: unknown resource ' + k);
        } else if (typeof atom.addStress === 'number') {
          state.attrs.stress = clamp(state.attrs.stress + atom.addStress, 0, 100);
        } else if (atom.flag) {
          state.flags[atom.flag] = true;
        } else {
          throw new Error('scenes: unknown effect atom ' + JSON.stringify(atom));
        }
      });
    }
    function consume(state, ev) {
      if (ev.where.once && state.consumedEvents.indexOf(ev.id) < 0) state.consumedEvents.push(ev.id);
      G.dialogue.markRead(state, ev.id);
    }
    function applyChoice(state, ev, idx) {
      var ch = ev.choices[idx];
      if (!ch || !ch.reply || !Array.isArray(ch.reply.lines) ||
          ch.reply.lines.length < 2 || ch.reply.lines.length > 5) {
        throw new Error('scenes: event ' + ev.id + ' choice ' + idx +
                        ' has no compliant reply (2-5 lines)');
      }
      applyEffects(state, ch.effects);
      consume(state, ev);
      return ch;
    }
    G.scenes = { pick: pick, applyEffects: applyEffects, applyChoice: applyChoice, consume: consume };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
