// js/map.js
(function (root) {
  'use strict';
  function boot() {
    var G = root.Game;
    var index = null;
    G.content.register(function () { index = null; });
    function buildIndex() {
      if (index) return;
      index = {};
      G.data.locations.forEach(function (l) { index[l.id] = l; });
    }
    function byId(id) { buildIndex(); return index[id]; }
    function isOpen(loc, slotName) { return !!loc && loc.openSlots.indexOf(slotName) >= 0; }
    function isReachable(state, locationId, slotName) { return isOpen(byId(locationId), slotName); }
    // 可选第二参 state（polish-loop 技能树）：给定 state 时把已修节点解锁的行动并进列表
    // （去重、技能项尾追 ⇒ 不带第二参的既有调用行为逐字节不变，旧 vm 清单亦不载 skills）。
    function actionsAt(loc, state) {
      var out = loc ? loc.unlockedActions.slice() : [];
      if (state && G.skills && G.skills.unlockedActions) {
        G.skills.unlockedActions(state).forEach(function (id) {
          if (out.indexOf(id) < 0) out.push(id);
        });
      }
      return out;
    }
    function travelTime(loc) { return loc ? loc.travelSegmentsFromDorm : 0; }
    G.map = { byId: byId, isOpen: isOpen, isReachable: isReachable,
              actionsAt: actionsAt, travelTime: travelTime };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
