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
    function actionsAt(loc) { return loc ? loc.unlockedActions.slice() : []; }
    function travelTime(loc) { return loc ? loc.travelSegmentsFromDorm : 0; }
    G.map = { byId: byId, isOpen: isOpen, isReachable: isReachable,
              actionsAt: actionsAt, travelTime: travelTime };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
