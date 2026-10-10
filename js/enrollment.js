// js/enrollment.js — P3a 投豆抢课（spec §2.1；D-P3a-1/2/3）：开局前置，不占 504 段。
// rng 预算：pool / settle 各为一个抽样入口——入口内多次 next() 只烧 rngCounter 一次
// （计划裁定，与 D-P2-17 批量入队不逐事烧 counter 同式）。
(function (root) {
  'use strict';
  function boot() {
    var G = root.Game;
    function cfg() { return G.data.config; }
    function courseById(id) {
      var list = G.data.courses;
      for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
      return null;
    }
    function pool(state) {
      if (state.enrollPool && state.enrollPool.length) return state.enrollPool;
      var next = G.rng.create((state.seed + state.rngCounter) >>> 0).next;
      function shuffled(arr) {                    // Fisher-Yates，rng 驱动，不动原数组
        var a = arr.slice();
        for (var i = a.length - 1; i > 0; i--) {
          var j = Math.floor(next() * (i + 1));
          var t = a[i]; a[i] = a[j]; a[j] = t;
        }
        return a;
      }
      var star = G.data.courses.filter(function (c) { return c.popularity === 'star'; });
      var soft = G.data.courses.filter(function (c) { return c.hardness === 'soft'; });
      var stars2 = shuffled(star).slice(0, 2);
      var softPick = shuffled(soft.filter(function (c) {               // soft 保证排除已入选 star（writing 双属性）
        return stars2.indexOf(c) < 0; })).slice(0, 1);
      var chosen = stars2.concat(softPick).map(function (c) { return c.id; });
      var rest = G.data.courses.filter(function (c) { return chosen.indexOf(c.id) < 0; });
      var need = cfg().ENROLL_POOL_SIZE - chosen.length;
      chosen = chosen.concat(shuffled(rest).slice(0, need).map(function (c) { return c.id; }));
      state.rngCounter++;
      state.enrollPool = chosen;
      return chosen;
    }
    function settle(state, bets) {
      var c = cfg(), reasons = {}, total = 0;
      bets = bets || {};
      Object.keys(bets).forEach(function (id) {
        var b = bets[id];
        if (!Number.isInteger(b) || b < 0) reasons[id] = '投注须为非负整数';
        else if (b > c.BEAN_BET_MAX) reasons[id] = '超单门投注上限 ' + c.BEAN_BET_MAX;
        if (pool(state).indexOf(id) < 0) reasons[id] = '课程不在本局池内';
        total += (typeof b === 'number' && b > 0) ? b : 0;
      });
      if (total > c.BEANS_TOTAL) reasons.__total = '总投注 ' + total + ' 超出 ' + c.BEANS_TOTAL;
      if (Object.keys(reasons).length)
        return { ok: false, enrolled: [], lost: [], reasons: reasons };
      var next = G.rng.create((state.seed + state.rngCounter) >>> 0).next;
      var enrolled = [], lost = [];
      pool(state).forEach(function (id) {
        var b = bets[id];
        if (!b) return;                            // 未投注 = 未申请
        var band = c.POPULARITY_LINES[courseById(id).popularity];
        var line = Math.floor(next() * (band[1] - band[0] + 1)) + band[0];
        (b >= line ? enrolled : lost).push(id);
      });
      state.rngCounter++;
      var credits = enrolled.reduce(function (n, id) { return n + courseById(id).credits; }, 0);
      if (credits < c.CREDITS_WINDOW[0] || credits > c.CREDITS_WINDOW[1])
        // 与 brief Step3 字面（拒绝支返回空 enrolled/lost）的唯一偏差，测试优先裁定：
        // Step1 豆守恒钉 seed7 注 10 豆 ⇒ 中签学分 5 出窗，若拒支清空则
        // enrolled+lost≠申请数，「无一丢失」守恒断言必红；Step1/Step3 在终版常数下互斥，
        // 照 brief「断言体逐字」原则以 Step1 测试为准。state 仍不落（courses/enrolled 不动），
        // 仅如实回报中签/掉课清单（spec §2.1「超限整单拒绝，不落 state」不排斥出参照带清单）。
        return { ok: false, enrolled: enrolled, lost: lost, reasons:
          { __credits: '入选学分 ' + credits + '，不在 ' + c.CREDITS_WINDOW[0] + '-' +
            c.CREDITS_WINDOW[1] + ' 窗内，整单拒绝（state 未改动，可重新投注）' } };
      state.courses = enrolled;
      state.enrolled = true;
      return { ok: true, enrolled: enrolled, lost: lost, reasons: {} };
    }
    G.enrollment = { pool: pool, settle: settle, courseById: courseById };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
