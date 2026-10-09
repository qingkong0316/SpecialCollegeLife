// js/economy.js
(function (root) {
  'use strict';
  function boot() {
    var G = root.Game;
    function cfg() { return G.data.config; }
    function tickDay(state) {
      state.resources.money -= cfg().MEAL_PER_DAY;
      return state.resources.money;
    }
    function tickWeek(state) {
      var c = cfg();
      var spent = c.MISC_PER_WEEK + c.FLEX_PER_WEEK;
      state.resources.money -= spent;
      var allowance = c.ALLOWANCE_WEEKS.indexOf(state.week) >= 0 ? c.ALLOWANCE : 0;
      state.resources.money += allowance;
      return { spent: spent, allowance: allowance };
    }
    function WEEKLY_FIXED(state) {
      var c = cfg();
      return c.MISC_PER_WEEK + c.FLEX_PER_WEEK + c.MEAL_PER_DAY * 7;
    }
    G.economy = { tickDay: tickDay, tickWeek: tickWeek, WEEKLY_FIXED: WEEKLY_FIXED };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
