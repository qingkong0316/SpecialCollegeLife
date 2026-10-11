// js/rules.js
(function (root) {
  'use strict';
  function boot() {
    var G = root.Game;
    var CMP = /^(>=|<=|<|>|==)(-?\d+)$/;
    var KNOWN = { week:1, slot:1, location:1, attrs:1, flags:1,
                  npc:1, returnHour:1, once:1, weight:1, prep:1 };
    function cmp(op, lhs, rhs) {
      if (op === '>=') return lhs >= rhs;
      if (op === '<=') return lhs <= rhs;
      if (op === '<')  return lhs < rhs;
      if (op === '>')  return lhs > rhs;
      return lhs === rhs;
    }
    function numOf(state, key) {
      if (key in state.resources) return state.resources[key];
      if (key in state.attrs) return state.attrs[key];
      return undefined;
    }
    function inSet(v, set) {
      return Array.isArray(set) ? set.indexOf(v) >= 0 : v === set;
    }
    function evalWhen(when, state, slotName) {
      var reasons = [];
      if (!when) return { ok: true, reasons: reasons };
      Object.keys(when).forEach(function (k) {
        if (!KNOWN[k]) reasons.push('unknown field ' + k);
      });
      if (when.week && !(state.week >= when.week[0] && state.week <= when.week[1]))
        reasons.push('week=' + state.week + ' not in ' + when.week[0] + '-' + when.week[1]);
      if (when.slot && !inSet(slotName, when.slot))
        // 终审 Minor（join 地雷一行类型防）：when.slot 若为畸形字符串，旧式
        // when.slot.join(',') 必抛 TypeError——String() 化后数组文本逐字不变
        // （Array.toString 即 join(',')），字符串不再抛，仅落 reason。
        reasons.push('slot=' + slotName + ' not in ' + String(when.slot));
      if (when.location && !inSet(state.location, when.location))
        reasons.push('location=' + state.location);
      if (when.attrs) Object.keys(when.attrs).forEach(function (key) {
        var m = CMP.exec(when.attrs[key]);
        var v = numOf(state, key);
        if (!m || v === undefined) { reasons.push('attrs.' + key + ' bad expr or missing'); return; }
        if (!cmp(m[1], v, +m[2]))
          reasons.push('attrs.' + key + '=' + v + ' !' + m[1] + m[2]);
      });
      if (when.flags) Object.keys(when.flags).forEach(function (key) {
        if (key.charAt(0) === '!') {
          if (state.flags[key.slice(1)]) reasons.push('flag ' + key.slice(1) + ' set');
        } else if (!state.flags[key]) reasons.push('flag ' + key + ' unset');
      });
      if (when.npc) Object.keys(when.npc).forEach(function (id) {
        var rel = state.npcRelations[id] || {};
        var a = rel.affection || 0;
        Object.keys(when.npc[id]).forEach(function (field) {
          var m = CMP.exec(when.npc[id][field]);
          if (!m) { reasons.push('npc ' + id + ' bad expr'); return; }
          var lhs = field === 'affection' ? a : (rel[field] || 0);
          if (!cmp(m[1], lhs, +m[2])) reasons.push('npc ' + id + ' ' + field + '=' + lhs);
        });
      });
      // P3a D-P3a-8：when.prep = {courseId: 表达式}，LHS = 期末口径复习完成度百分位。
      // exams 模块缺席（vm 旧清单）恒 0 ⇒ 条件只落 reason 不抛。
      if (when.prep) Object.keys(when.prep).forEach(function (cid) {
        var m = CMP.exec(when.prep[cid]);
        var pct = G.exams ? G.exams.prepPct(state, cid) : 0;
        if (!m) { reasons.push('prep ' + cid + ' bad expr'); return; }
        if (!cmp(m[1], pct, +m[2]))
          reasons.push('prep.' + cid + '=' + pct + ' !' + m[1] + m[2]);
      });
      if (when.returnHour) {
        var m = CMP.exec(when.returnHour);
        var hr = state.lastReturnHour;
        if (!m || hr === undefined || hr < 0 || !cmp(m[1], hr, +m[2]))
          reasons.push('returnHour=' + hr + ' !' + (when.returnHour || '?'));
      }
      return { ok: reasons.length === 0, reasons: reasons };
    }
    G.rules = { evalWhen: evalWhen };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
