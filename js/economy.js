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
    // 期望水位 → 生活费乘子（polish-loop §1「期望过低影响关键资源供给」）。
    // expectation 缺席（外部裸态）按基线看待 ⇒ 恒 1.0，既有账目一字不动。
    function expectMult(state) {
      var c = cfg();
      var e = typeof state.expectation === 'number' ? state.expectation : c.EXPECT_BASELINE;
      if (e < c.EXPECT_LOW) return c.EXPECT_MULT_LOW;
      if (e < c.EXPECT_MID) return c.EXPECT_MULT_MID;
      return 1;
    }
    // 与 G.exams.failCount 同判据（courseGrades.*.fail），但不依赖 exams 模块：
    // economy 的隔离载表（config/state/rng/clock/economy）里没有 exams。
    function failTotal(state) {
      var g = state.courseGrades || {}, n = 0;
      Object.keys(g).forEach(function (k) { if (g[k] && g[k].fail) n += 1; });
      return n;
    }
    // 周结算末尾把期望推向本周真实表现：新增挂科/长期高压扣分，学业维有增长加分。
    // 纯确定性（零 rng、零时钟）⇒ 同种子逐字节复放不破；锚点只为算「本周新增」，非呈现面。
    function tickExpectation(state) {
      var c = cfg();
      var a = state.expectAnchor || { fails: 0, academic: 0 };
      var academic = (state.attrs && state.attrs.academic) || 0;
      var fails = failTotal(state);
      var d = c.EXPECT_DELTA_FAIL * (fails - (a.fails || 0))
        + (state.attrs.stress > c.EXPECT_STRESS_GATE ? c.EXPECT_DELTA_STRESS : 0)
        + (academic - (a.academic || 0) > 0 ? c.EXPECT_DELTA_PROGRESS : 0);
      var e = (typeof state.expectation === 'number' ? state.expectation : c.EXPECT_BASELINE) + d;
      state.expectation = Math.max(0, Math.min(100, e));
      state.expectAnchor = { fails: fails, academic: academic };
    }
    function tickWeek(state) {
      var c = cfg();
      var spent = c.MISC_PER_WEEK + c.FLEX_PER_WEEK;
      state.resources.money -= spent;
      // 供给按「结算前的水位」发放，之后才漂移——本周的表现影响下周，不影响已经到账的钱。
      var allowance = c.ALLOWANCE_WEEKS.indexOf(state.week) >= 0
        ? Math.round(c.ALLOWANCE * expectMult(state)) : 0;
      state.resources.money += allowance;
      tickExpectation(state);
      return { spent: spent, allowance: allowance };
    }
    function WEEKLY_FIXED(state) {
      var c = cfg();
      return c.MISC_PER_WEEK + c.FLEX_PER_WEEK + c.MEAL_PER_DAY * 7;
    }
    G.economy = { tickDay: tickDay, tickWeek: tickWeek, WEEKLY_FIXED: WEEKLY_FIXED,
                  expectMult: expectMult };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
