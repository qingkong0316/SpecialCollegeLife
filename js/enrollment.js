// js/enrollment.js — P3a 投豆抢课（spec §2.1；D-P3a-1/2/3）：开局前置，不占 504 段。
// rng 预算：pool / settle 各为一个抽样入口——入口内多次 next() 只烧 rngCounter 一次
// （计划裁定，与 D-P2-17 批量入队不逐事烧 counter 同式）。
// P3b 改造（R-P3b-1/2，用户 2026-10-10 拍板）：
//  · requiredCourses() 教务保底池——不进抽样池，settle 成功恒前置写入 state.courses，
//    全程参与上课/复习/考试（考试/知识事件由工厂 map 全表自动生成，数据面即「全套参与」）；
//  · pool() 保证面改「全部 star 条目恒进池」（旧「shuffled(star).slice(0,2)」与
//    D-P3a-3/R-P3a-α 的 star=econs/writing 描述作废：star 现挂专业课 ds_w/comp/dist）；
//  · settle() 新增互斥组裁决（同 group 只留一班次，零额外 rng）；学分窗改全表口径
//    （保底学分和 + 中签学分和），保底 14 ≥ 下限 10 ⇒ 空投注合法、旧 0 中签出窗拒绝支作废。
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
    function requiredCourses() {
      return G.data.courses.filter(function (c) { return c.required === true; });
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
      var cand = G.data.courses.filter(function (c) { return c.required !== true; });
      var star = cand.filter(function (c) { return c.popularity === 'star'; });
      var soft = cand.filter(function (c) { return c.hardness === 'soft'; });
      var stars = shuffled(star);                 // R-P3b-1：整支 star 恒进池（shuffle 仅定池内序）
      var softPick = shuffled(soft.filter(function (c) {  // soft ≥1 保证逻辑保留（pe/mil 属
        return stars.indexOf(c) < 0; })).slice(0, 1);     //  保底池，天然不在 cand 内）
      var chosen = stars.concat(softPick).map(function (c) { return c.id; });
      var rest = cand.filter(function (c) { return chosen.indexOf(c.id) < 0; });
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
      // R-P3b-2 互斥组裁决（零额外 rng）：enrolled 已按 pool 序，同 group 多班次都过线
      // 时保留投注最大者（同票取 pool 序在前者），落选班次移入 lost。
      var keeperByGroup = {};
      enrolled.forEach(function (id) {
        var g = courseById(id).group;
        if (!g) return;
        var cur = keeperByGroup[g];
        if (cur === undefined || bets[id] > bets[cur]) keeperByGroup[g] = id;  // 同票留先（pool 序）
      });
      enrolled = enrolled.filter(function (id) {
        var g = courseById(id).group;
        if (g && keeperByGroup[g] !== id) { lost.push(id); return false; }
        return true;
      });
      // R-P3b-1 学分窗全表口径：保底学分和前置计入（保底 14 ≥ 下限 ⇒ 空投注/全失均过窗，
      // 旧「0 中签出窗」拒绝支在此口径下不可达）。上限侧如实口径（Fix-Ring R1 纠实，取代旧
      // 「注面至多补 16 学分，同样在窗」的不实论断）：正常投注面下 30 上限难以顶破，但抽签线
      // 全落带下界的运气注面可达（构造例：80 豆注面全落下界 ⇒ 14+17=31>30），拒绝支是活路径、
      // 行为正确（整单拒绝、state.courses 不落）——由 enrollment.test.js rng 下界
      // monkey-patch 钉锁定行为。
      var reqIds = requiredCourses().map(function (rc) { return rc.id; });
      var credits = reqIds.reduce(function (n, id) { return n + courseById(id).credits; }, 0)
        + enrolled.reduce(function (n, id) { return n + courseById(id).credits; }, 0);
      if (credits < c.CREDITS_WINDOW[0] || credits > c.CREDITS_WINDOW[1])
        // 与 brief Step3 字面（拒绝支返回空 enrolled/lost）的唯一偏差保留（D-P3a 豆守恒
        // 裁定）：拒支如实回报中签/掉课清单（不含保底），state 课程与选课标记仍不落。
        return { ok: false, enrolled: enrolled, lost: lost, reasons:
          { __credits: '入选学分 ' + credits + '（含保底），不在 ' + c.CREDITS_WINDOW[0] + '-' +
            c.CREDITS_WINDOW[1] + ' 窗内，整单拒绝（课程与选课标记未改动，rngCounter/池缓存' +
            '已推进，可重新投注）' } };
      state.courses = reqIds.concat(enrolled);     // 保底在前（requiredCourses() 数组序），中签随后
      state.enrolled = true;
      // Fix-Ring R1 Minor-1：返回 slice()，调用方改写返回值不污染 state.courses。
      return { ok: true, enrolled: state.courses.slice(), lost: lost, reasons: {} };
    }
    G.enrollment = { pool: pool, settle: settle, courseById: courseById,
                     requiredCourses: requiredCourses };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
