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
// P3c A3 追加退课窗口面（总纲 §3.1）：canDrop/dropCourse/inDropWindow——仅第 1–3 周、
// 保底不可退、退后学分全表复核、绩点/出勤留痕、如实进 droppedCourses 清单；零抽样。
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
    // V2b 一时段一课（用户 2026-10-13 指令：同 (day,slot) 只能持一门课）。纯函数、零 rng。
    function meetsKeys(id) {
      var co = courseById(id);
      return (co && co.meets || []).map(function (m) { return m.day + '-' + m.slot; });
    }
    function timeConflicts(a, b) {
      var set = {};
      meetsKeys(a).forEach(function (k) { set[k] = 1; });
      return meetsKeys(b).some(function (k) { return set[k]; });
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
      // V2b 一时段一课裁决（零额外 rng）：UI 投注面已挡冲突，此为引擎防御闸——同 (day,slot)
      // 多课（含抽签全中签的极端注面）按 pool 序只留首门，其余移入 lost。
      var seenSlot = {};
      enrolled = enrolled.filter(function (id) {
        var keys = meetsKeys(id);
        if (keys.some(function (k) { return seenSlot[k]; })) { lost.push(id); return false; }
        keys.forEach(function (k) { seenSlot[k] = 1; });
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
    // ---- P3c A3 退课窗口（总纲 §3.1：仅第 1–3 周开放，退课在绩点/出勤留痕） ----
    // 零抽样纪律：判定与落账全程不碰 rngCounter（窗口/学分/清单皆确定论）。
    // 保底课不可退：R-P3b-1 学分窗全表口径靠保底 14 兜下限，放开保底即破该口径
    // （该条属引擎自洽约束，非调参面）；退课对「已投豆」不产生余额返还——
    // state 无豆余额字段，DROP_BEAN_REFUND_RATIO=0 钉「不退」，退豆面归 P4 拍板。
    // creditsOf：学分和单源（A3 起是退课复核的私有件；P3c 早定局接线波随面导出，
    // 导出处登记——js/main.js 的 crossedWeek 闸消费它算「Σ已选课学分」，避免第二套
    // 学分求和真源；ids 里查不到的课按 0 计，与 canDrop 的旧口径一致）。
    function creditsOf(ids) {
      return ids.reduce(function (n, id) {
        var c = courseById(id); return n + (c ? c.credits : 0);
      }, 0);
    }
    function inDropWindow(state) {
      var w = cfg().DROP_WINDOW;
      return state.week >= w[0] && state.week <= w[1];
    }
    // canDrop：只读判据（UI 灰显/文案位用），返回 {ok, key, reason}，不动 state。
    // key ∈ {__phase, __window, courseId}——与 settle reasons 键形制同族，调用方直落 reasons。
    function canDrop(state, cid) {
      var c = cfg();
      function no(key, reason) { return { ok: false, key: key, reason: reason }; }
      if (!state.enrolled) return no('__phase', '尚未完成开局选课，无课可退');
      if (state.ended) return no('__phase', '本学期已结束');
      if (!inDropWindow(state))
        return no('__window', '退课窗口仅第 ' + c.DROP_WINDOW[0] + '–' +
          c.DROP_WINDOW[1] + ' 周，当前第 ' + state.week + ' 周');
      if ((state.droppedCourses || []).indexOf(cid) >= 0)
        return no(cid, '该课已退，不能重复退');
      if (state.courses.indexOf(cid) < 0) return no(cid, '未选该课（或从未中签）');
      var co = courseById(cid);
      if (!co) return no(cid, '课程 id 未知: ' + cid);
      if (co.required === true)
        return no(cid, '教务保底必修不可退（兜学分窗下限，见 R-P3b-1 全表口径）');
      var after = creditsOf(state.courses.filter(function (id) { return id !== cid; }));
      if (after < c.CREDITS_WINDOW[0] || after > c.CREDITS_WINDOW[1])
        return no(cid, '退课后总学分 ' + after + ' 出窗 ' + c.CREDITS_WINDOW[0] +
          '-' + c.CREDITS_WINDOW[1] + '，不予退课');
      return { ok: true, key: '', reason: '', creditsAfter: after };
    }
    // dropCourse：canDrop 通过才落账；返回 {ok, dropped, lost, reasons, creditsAfter}，
    // dropped=累计退课清单（slice 防外部污染），reasons 键走 canDrop 的 key。
    function dropCourse(state, cid) {
      var v = canDrop(state, cid);
      if (!v.ok) {
        var reasons = {}; reasons[v.key] = v.reason;
        return { ok: false, dropped: (state.droppedCourses || []).slice(),
                 lost: [], reasons: reasons };
      }
      state.courses = state.courses.filter(function (id) { return id !== cid; });
      state.droppedCourses.push(cid);
      // 绩点/出勤留痕（总纲 §3.1）：已有成绩行盖 dropped 标记（分数原样保留=留痕，
      // 不回拨不改写）；无成绩行补占位行（fail:false——退课≠挂科；该课已离表，
      // academicScore/failCount 均不再消费，γ 选课闸面不受染）。出勤 attendance
      // 原样留存=出勤留痕；prep 保留（沉没成本如实可见，归 P4 呈现）。
      if (!state.courseGrades[cid])
        state.courseGrades[cid] = { score: 0, gpa: 0, fail: false, bonus: 0, phase: '' };
      state.courseGrades[cid].dropped = true;
      return { ok: true, dropped: state.droppedCourses.slice(), lost: [], reasons: {},
               creditsAfter: v.creditsAfter };
    }
    G.enrollment = { pool: pool, settle: settle, courseById: courseById,
                     requiredCourses: requiredCourses, creditsOf: creditsOf,
                     canDrop: canDrop, dropCourse: dropCourse, inDropWindow: inDropWindow,
                     meetsKeys: meetsKeys, timeConflicts: timeConflicts };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
