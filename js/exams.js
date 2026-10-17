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
    // 期中周=EXAM_WINDOWS[0][1] 单源（期末周 G.clock.WEEKS 已同源不动）。
    // 双闸同 events.seedMainline（consumedEvents + eventQueue 成员资格）；
    // enrolled 闸守 242 基线（persona 直写 courses 的旧 headless 路零扰动）。
    // 数据缺席（vm 旧清单/Task11 前）查无此 id 静默——queue 兑现侧本就容忍悬空。
    function settlePending(state) {
      if (!state.enrolled) return;
      var phase = state.week === G.clock.WEEKS ? 'final'
        : (state.week === cfg().EXAM_WINDOWS[0][1] ? 'mid' : null);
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
    // D-P3a-9/10 出分：score = clamp(round(prepPct(phase 口径)×EXAM_BASE_WEIGHT
    //   + 出勤加成 + bonus) + jitter, 0, gpaCap)。prepPct 分母按 examPhase 切
    //   mid/final 需求（when 面恒用期末口径 prepPct()，两口径不混）。
    // 出勤加成 = min(ATTEND_BONUS_MAX, round(出勤段数×ATTEND_BONUS_PER_SEG))。
    // 微扰走 seedRng 入口恰烧 1（jitter = round(r×2×J)−J ∈ [−J,+J]）。
    // phase 冻结：final 已出分永久冻结；mid 已出分只被 final 覆盖（mid 盖 mid、
    //   final 后再来任何事件都不重烧不改写）——score>0 冻结会让 mid 后期末不出分，已废。
    function settleExam(state, ev) {
      var cid = ev.examFor, c = byId(cid);
      if (!c) return;
      var g = state.courseGrades[cid] || { score: 0, gpa: 0, fail: false, bonus: 0, phase: '' };
      if (g.phase === 'final' || (g.phase === 'mid' && ev.examPhase === 'mid')) {
        state.courseGrades[cid] = g; return;
      }
      var need = (ev.examPhase === 'mid' ? c.reviewNeed.mid : c.reviewNeed.final) * 10;
      var pct = Math.min(100, Math.round((state.prep[cid] || 0) * 100 / (need || 1)));
      var attend = Math.min(cfg().ATTEND_BONUS_MAX,
        Math.round((state.attendance[cid] || 0) * cfg().ATTEND_BONUS_PER_SEG));
      // polish-loop 状态 mods.prepBonus：即时状态卡的分数修饰位（「考前冲刺」+、「恋爱脑」−）。
      // 无激活状态 ⇒ +0 ⇒ 既有出分钉逐字节不变；零抽样，jitter 仍只烧 1。
      var sm = (G.effects && G.effects.statusMods) ? G.effects.statusMods(state, 'prepBonus') : 0;
      // polish-loop 技能树 mods.prepBonus：学习线（sk_study_*）与代码线的永久卷面加成，
      // 与即时状态卡同键不同源（状态卡会过期，技能不会）。未修习 ⇒ +0 ⇒ 既有出分钉逐字节不变。
      if (G.skills && G.skills.mods) sm += G.skills.mods(state, 'prepBonus');
      var base = pct * cfg().EXAM_BASE_WEIGHT + attend + (g.bonus || 0) + sm;
      var r = G.rng.create((state.seed + state.rngCounter) >>> 0).next();
      state.rngCounter++;
      var jitter = Math.round(r * 2 * cfg().EXAM_JITTER) - cfg().EXAM_JITTER;
      var score = Math.max(0, Math.min(c.gpaCap, Math.round(base) + jitter));
      state.courseGrades[cid] = { score: score, gpa: gpaOf(score),
                                  fail: score < cfg().FAIL_SCORE, bonus: g.bonus || 0,
                                  phase: ev.examPhase };
    }
    // 出分仪式兜底批量（D-P3a-16 headless 路）：把选课中尚未拿到本 phase 的课逐个出分。
    // 冻结语义完全复用 settleExam（mid 盖 mid 不重烧、final 覆盖 mid）——本函数只是驱动器。
    function settleFromPhase(state, phase) {
      (state.courses || []).forEach(function (cid) {
        settleExam(state, { examFor: cid, examPhase: phase });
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
                onStep: onStep, settlePending: settlePending, settleExam: settleExam,
                settleFromPhase: settleFromPhase };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
