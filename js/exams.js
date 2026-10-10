// js/exams.js — P3a 复习/突击/考试结算（spec §2.2）。Task4 立纯判定骨架，
// Task5 挂 onStep/settlePending 治理面，Task6 补 settleExam 出分。
(function (root) {
  'use strict';
  function boot() {
    var G = root.Game;
    function cfg() { return G.data.config; }
    function byId(id) {
      var c = null;
      G.data.courses.forEach(function (x) { if (x.id === id) c = x; });
      return c;
    }
    function enrolledCourse(state, cid) { return state.courses.indexOf(cid) >= 0; }
    function prepPct(state, cid) {                       // 期末口径，十分位→百分位
      var c = byId(cid);
      if (!c) return 0;
      var full = c.reviewNeed.final * 10;
      return Math.round((state.prep[cid] || 0) * 100 / full);
    }
    function gpaOf(score) {
      var bands = cfg().GPA_BANDS;
      for (var i = 0; i < bands.length; i++) if (score >= bands[i][0]) return bands[i][1];
      return 0;
    }
    function failCount(state) {
      return Object.keys(state.courseGrades).filter(function (k) {
        return state.courseGrades[k].fail;
      }).length;
    }
    function inWindow(week) {
      return cfg().EXAM_WINDOWS.some(function (w) { return week >= w[0] && week <= w[1]; });
    }
    // 突击判定（总纲 §8.2）：week ≥ CRAM_FROM_WEEK 且期末缺口 ≥ 50% 期末需求。
    // 返回 {cramming, cap}；cap = prep 封顶值（突击期 80%、平时=满需求）。未选该课 ⇒ null。
    function cramInfo(state, cid) {
      if (!enrolledCourse(state, cid)) return null;
      var c = byId(cid);
      var full = c.reviewNeed.final * 10;
      if (state.week >= cfg().CRAM_FROM_WEEK &&
          full - (state.prep[cid] || 0) >= full * cfg().CRAM_GAP_RATIO)
        return { cramming: true, cap: Math.round(full * cfg().CRAM_PREP_CAP) };
      return { cramming: false, cap: full };
    }
    G.exams = { prepPct: prepPct, gpaOf: gpaOf, failCount: failCount,
                inWindow: inWindow, cramInfo: cramInfo,
                enrolledCourse: enrolledCourse };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
