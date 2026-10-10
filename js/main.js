// js/main.js
(function (root) {
  'use strict';
  function boot() {
    var G = root.Game;
    function snap(state) {
      return { money: state.resources.money, energy: state.resources.energy,
               fatigue: state.resources.fatigue, stress: state.attrs.stress };
    }
    function settle(state) {
      var day = state.day, slot = G.clock.slotName(state);
      var before = snap(state);
      var category = 'vacant', activityId = null;
      if (G.schedule.isOccupiedByCourse(state, day, slot)) {
        G.schedule.attendCourse(state, day, slot);
        category = 'class';
        state.history.push({ w: state.week, d: day, s: slot, category: 'class', activityId: null });
      } else if (state.pendingAction &&
                 G.activities.canDo(state, state.pendingAction, day, slot)) {
        var r = G.activities.resolve(state, state.pendingAction, day, slot);
        category = r.ok ? r.category : 'vacant';
        if (r.ok) activityId = state.pendingAction;
        if (!r.ok) state.history.push({ w: state.week, d: day, s: slot, category: 'vacant', activityId: null });
      } else {
        state.history.push({ w: state.week, d: day, s: slot, category: 'vacant', activityId: null });
      }
      state.pendingAction = null;
      state.pendingTarget = null;   // D-P3a-6：目标与行动同步清空（settle 尾，spec §2.2）
      state.settledCount = (state.settledCount || 0) + 1;
      var after = snap(state);
      return { week: state.week, day: day, slot: slot, category: category, activityId: activityId,
               deltas: { money: after.money - before.money, energy: after.energy - before.energy,
                         fatigue: after.fatigue - before.fatigue, stress: after.stress - before.stress } };
    }
    function step(state, report) {
      if (state.ended) return state;
      var beforeDay = state.day, beforeWeek = state.week;
      var log = settle(state);
      G.clock.advance(state);
      // 日/周账目按"为刚结束的一天/一周计费"模型在跨界时触发；
      // 末段 ended 钳回原地时补计,凑满 126 天 / 18 周账目（P1a 修复波口径,勿动）。
      var termEnded = state.ended;
      var crossedDay = termEnded || (state.day !== beforeDay && state.slot === 0);
      var crossedWeek = termEnded || (state.week !== beforeWeek && state.day === 1 && state.slot === 0);
      if (crossedDay) G.economy.tickDay(state);
      if (crossedWeek) {
        G.economy.tickWeek(state);
        G.fatigue.tickWeek(state);
        // Task 8 治理挂点(账目之后;模块缺席零副作用——vm 旧清单可能不载 events/save):
        if (G.events && G.events.onWeekEnd) G.events.onWeekEnd(state);
        if (G.save && G.save.auto) {
          try { G.save.auto(state); } catch (e) { /* 存储不可用:静默跳过 */ }
        }
      }
      // P3a 治理挂点（同 events 守卫风格：模块缺席零副作用，vm 旧清单兼容）：
      // peakStress/placesSeen/examWindow 记账 + 期中/期末出分队列注入（D-P3a-11/16）。
      if (G.exams && G.exams.onStep) G.exams.onStep(state);
      // R-P2-8a 周初必发=eventQueue 注入(详见 events.js seedMainline 注释)。每步尾调用:
      // step 不自动抽事件,seed 只排队不兑现(兑现由调用方 pickFor 驱动),段数/rng 语义零变化;
      // events 模块缺席 / 空池时恒等(缺席守卫 + 数据驱动扫描)。
      if (G.events && G.events.seedMainline) G.events.seedMainline(state);
      if (report) report.settleLog = log;
      return state;
    }
    function loop(s, persona) {
      var guard = 0, max = G.clock.totalSlots() + 10;
      while (!s.ended && guard < max) {
        if (persona) s.pendingAction = persona(s, s.day, G.clock.slotName(s));
        step(s); guard += 1;
      }
      return s;
    }
    function runHeadless(seed) { return loop(G.state.createInitialState(seed), null); }
    function runPersona(seed, persona) { return loop(G.state.createInitialState(seed), persona); }
    G.main = { settle: settle, step: step, runHeadless: runHeadless, runPersona: runPersona };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
