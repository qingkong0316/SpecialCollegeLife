// js/clock.js
(function (root) {
  'use strict';
  var SLOTS = ['morning', 'midday', 'evening_class', 'golden'];
  var WEEKS = 18, DAYS = 7, SPP = 4;

  function totalSlots() { return WEEKS * DAYS * SPP; }

  function index(state) {
    return ((state.week - 1) * DAYS + (state.day - 1)) * SPP + state.slot;
  }

  function slotName(state) { return SLOTS[state.slot]; }

  function advance(state) {
    if (state.ended) return state;
    state.slot += 1;
    if (state.slot >= SPP) { state.slot = 0; state.day += 1; }
    if (state.day > DAYS) { state.day = 1; state.week += 1; }
    if (state.week > WEEKS) { state.week = WEEKS; state.day = DAYS; state.slot = SPP - 1; state.ended = true; }
    return state;
  }

  root.Game = root.Game || {};
  root.Game.clock = {
    SLOTS: SLOTS, WEEKS: WEEKS, DAYS: DAYS, SPP: SPP,
    totalSlots: totalSlots, index: index, slotName: slotName, advance: advance
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
