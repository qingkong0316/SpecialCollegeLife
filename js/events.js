// js/events.js
(function (root) {
  'use strict';
  function boot() {
    var G = root.Game;
    function cfg() { return G.data.config; }
    function bucket(name) { return G.data[name] || []; }
    function pool() {
      return bucket('scripted').concat(bucket('eventsMain'), bucket('ambient'));
    }
    function consumed(state, ev) {
      return (ev.once || ev.layer === 'ambient') &&
             state.consumedEvents.indexOf(ev.id) >= 0;
    }
    function cooling(state, ev) {
      return ev.layer === 'ambient' && state.recentEvents.indexOf(ev.id) >= 0;
    }
    function eligible(ev, state, slotName) {
      if (consumed(state, ev) || cooling(state, ev)) return false;
      // R-P2-4b 防御闸（审查修复环 R1-I1）：非 queued 层若无顶层 when 字段，
      // 不得落入 evalWhen(undefined)——rules.js:26 对 falsy when 恒 {ok:true}，
      // 而现网 data/events/scripted.js 带 layer:'scripted' 但缺 when（条件藏在
      // where），无闸时每段恒合格并堵死 main/scripted 通道。Task 6 补 when 后自然放行。
      if (ev.layer !== 'queued' && !ev.when) return false;
      if (ev.layer !== 'queued') return G.rules.evalWhen(ev.when, state, slotName).ok;
      return true;
    }
    function firstTier(state, slotName, list, layers) {
      for (var i = 0; i < list.length; i++) {
        var ev = list[i];
        if (layers.indexOf(ev.layer) >= 0 && eligible(ev, state, slotName)) return ev;
      }
      return null;
    }
    function pickFor(state, slotName) {
      var list = pool();
      if (state.eventQueue.length) {
        var id = state.eventQueue.shift();
        for (var i = 0; i < list.length; i++)
          if (list[i].id === id) {
            // R-P2-4a：队列兑现=已解锁(D-P2)，直接返回事件对象、跳过 when 判定；
            // 严禁原地改写共享数据对象的 layer（Game.data.* 跨局共享），故不做
            // list[i].layer='queued' 突变。eligible 仍保留 'queued' 分支，供后续
            // 以 state 内标记实现分层（Task 5/6），语义与 brief 一致。
            return list[i];
          }
      }
      var top = firstTier(state, slotName, list, ['main', 'scripted']);
      if (top) return top;
      var npc = firstTier(state, slotName, list, ['npc']);
      if (npc) return npc;
      if (state.weekAmbientCount >= cfg().AMBIENT_WEEK_CAP) return null;
      for (var j = 0; j < list.length; j++) {
        var ev = list[j];
        if (ev.layer === 'ambient' && eligible(ev, state, slotName)) return ev;
      }
      return null;
    }
    function onSettle(state, log, ev) {
      if (!ev || ev.layer !== 'ambient') return;
      if (state.recentEvents.indexOf(ev.id) < 0) {
        state.recentEvents.push(ev.id);
        while (state.recentEvents.length > cfg().AMBIENT_COOLDOWN)
          state.recentEvents.shift();
      }
      if (state.consumedEvents.indexOf(ev.id) < 0) state.consumedEvents.push(ev.id);
      state.weekAmbientCount++;
    }
    function onWeekEnd(state) {
      state.weekAmbientCount = 0;
      var h = state.history.slice(-28);
      var studyish = h.filter(function (x) {
        return x.category === 'class' || x.category === 'study';
      }).length;
      state.weekAcademicLoad = h.length ? studyish / h.length : 0;
    }
    G.events = { pool: pool, pickFor: pickFor, onSettle: onSettle,
                 onWeekEnd: onWeekEnd, eligible: eligible };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
