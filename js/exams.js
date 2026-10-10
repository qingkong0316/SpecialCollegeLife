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
    // D-P3a-16：考试事件 id 命名 = 'mn-exam-<mid|final>-<courseId>'（Task11 数据工厂同式）。
    // 主循环出分驱动：期中第 8 周、期末第 18 周把「已选未考」课程按课序排队。
    // 双闸同 events.seedMainline（consumedEvents + eventQueue 成员资格）；
    // enrolled 闸守 242 基线（persona 直写 courses 的旧 headless 路零扰动）。
    // 数据缺席（vm 旧清单/Task11 前）查无此 id 静默——queue 兑现侧本就容忍悬空。
    function settlePending(state) {
      if (!state.enrolled) return;
      var phase = state.week === G.clock.WEEKS ? 'final' : (state.week === 8 ? 'mid' : null);
      if (!phase) return;
      var list = (G.data.eventsMain || []).concat(G.data.scripted || []);
      state.courses.forEach(function (cid) {
        var id = 'mn-exam-' + phase + '-' + cid;
        if (state.consumedEvents.indexOf(id) >= 0) return;
        if (state.eventQueue.indexOf(id) >= 0) return;
        if (!list.some(function (e) { return e.id === id; })) return;
        state.eventQueue.push(id);
      });
    }
    // 治理记账入口（main.step 尾调，守卫风格同 events）。零抽样：不碰 rngCounter。
    function onStep(state) {
      if (state.attrs.stress > state.peakStress) state.peakStress = state.attrs.stress;
      state.placesSeen[state.location] = true;
      state.examWindow = inWindow(state.week) ? 1 : 0;
      settlePending(state);
    }
    G.exams = { prepPct: prepPct, gpaOf: gpaOf, failCount: failCount,
                inWindow: inWindow, cramInfo: cramInfo,
                enrolledCourse: enrolledCourse,
                onStep: onStep, settlePending: settlePending };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
