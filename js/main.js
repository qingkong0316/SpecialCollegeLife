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
      var category = 'vacant', activityId = null, skippedInfo = null, luckyNote = '';
      var co = G.schedule.courseAt(state, day, slot);
      if (co && !state.pendingSkip) {
        G.schedule.attendCourse(state, day, slot);
        category = 'class';
        state.history.push({ w: state.week, d: day, s: slot, category: 'class', activityId: null });
      } else {
        if (co && state.pendingSkip) {
          var rc = co.rollcallTendency === 'high' ? 0.65 : (co.rollcallTendency === 'mid' ? 0.35 : 0.12);
          var h = ((state.seed >>> 0) ^ (state.week * 131 + day * 17 + state.slot * 7)) >>> 0;
          var rSkip = G.rng ? G.rng.create(h).next() : 0.5;
          var caught = rSkip < rc;
          if (caught) {
            if (G.effects && G.effects.apply) {
              G.effects.apply(state, [{ addScore: [co.id, -4] }, { addStress: 6 }]);
            } else {
              state.attrs.stress = Math.min(100, (state.attrs.stress || 0) + 6);
            }
          } else {
            state.attrs.stress = Math.min(100, (state.attrs.stress || 0) + 1);
          }
          skippedInfo = { courseId: co.id, courseName: co.name, caught: caught };
        }
        if (state.pendingAction && G.activities.canDo(state, state.pendingAction, day, slot)) {
          var r = G.activities.resolve(state, state.pendingAction, day, slot);
          category = r.ok ? r.category : (skippedInfo ? 'skip' : 'vacant');
          if (r.ok) { activityId = state.pendingAction; luckyNote = r.lucky || ''; }
          if (!r.ok) state.history.push({ w: state.week, d: day, s: slot, category: category, activityId: null });
        } else {
          category = skippedInfo ? 'skip' : 'vacant';
          state.history.push({ w: state.week, d: day, s: slot, category: category, activityId: null });
        }
      }
      state.pendingSkip = false;
      state.pendingAction = null;
      state.pendingTarget = null;   // D-P3a-6：目标与行动同步清空（settle 尾，spec §2.2）
      state.settledCount = (state.settledCount || 0) + 1;
      var after = snap(state);
      return { week: state.week, day: day, slot: slot, category: category, activityId: activityId,
               skipped: skippedInfo, lucky: luckyNote,
               deltas: { money: after.money - before.money, energy: after.energy - before.energy,
                         fatigue: after.fatigue - before.fatigue, stress: after.stress - before.stress } };
    }
    function settleEnding(state) {
      // P3c A2 通面收口：endReason 态不再留白——resolve 内部按型分流
      // （中途定局只领 cond.endReason 结局，无专属内容则内置兜底恒达）。
      if (state.ended && G.endings && G.endings.resolve) {
        var ed = G.endings.resolve(state);
        if (ed && ed.id) state.endingId = ed.id;
      }
    }
    function step(state, report) {
      // 定局挂点头部位（修复环 R1 双位收口）：读档灌入的已 ended 态在下行短路前
      // 于此幂等补写 endingId（重算同值，resolve 纯查询零烧 rng）；live 未 ended
      // 态此处守卫恒假，零扰动。见 step 尾注释。
      settleEnding(state);
      if (state.ended) return state;
      var beforeDay = state.day, beforeWeek = state.week;
      var log = settle(state);
      // P3c A4 预约到点裁决（守卫风格同 events：模块缺席/空表零副作用，基线复放
      // 逐字节不变）：settle 之后、advance 之前——此刻游标仍是刚结算的那一段。
      if (G.appointments && G.appointments.onSettle) G.appointments.onSettle(state);
      G.clock.advance(state);
      // 日/周账目按"为刚结束的一天/一周计费"模型在跨界时触发；
      // 末段 ended 钳回原地时补计,凑满 126 天 / 18 周账目（P1a 修复波口径,勿动）。
      var termEnded = state.ended;
      var crossedDay = termEnded || (state.day !== beforeDay && state.slot === 0);
      var crossedWeek = termEnded || (state.week !== beforeWeek && state.day === 1 && state.slot === 0);
      if (crossedDay) {
        G.economy.tickDay(state);
        // P3d 数值定稿（用户 2026-10-13 指令 #1，蒙特卡洛代测见 tools/balance.js）：
        // 过夜睡眠回 NIGHT_ENERGY_RECOVER 精力，钳到疲劳推导的精力上限（总纲 §5 口径，
        // rest 从唯一回复面降为补充面——旧经济 drain≫recovery，全策略第 2 周精力见底）。
        if (G.fatigue && G.fatigue.energyCap) {
          var ncap = G.fatigue.energyCap(state);
          // polish-loop 状态 mods.energy：过夜恢复量 ±（咖啡因/恋爱脑多回一点，倦怠少回）；
          // 无激活状态 ⇒ +0 ⇒ 与接入前逐字节同值。
          var nrec = G.data.config.NIGHT_ENERGY_RECOVER +
            (G.effects && G.effects.statusMods ? G.effects.statusMods(state, 'energy') : 0);
          // polish-loop 技能树 mods.energy：长跑心性等节点让每晚睡得更透（同守卫形制，
          // 模块缺席/未修习 ⇒ +0 ⇒ 过夜恢复与基线复放逐字节同值）。
          if (G.skills && G.skills.mods) nrec += G.skills.mods(state, 'energy');
          state.resources.energy = Math.min(ncap, state.resources.energy + nrec);
        } else {
          state.resources.energy = Math.min(G.data.config.ENERGY_BASE,
            state.resources.energy + G.data.config.NIGHT_ENERGY_RECOVER);
        }
        // polish-loop 状态效果每日消退一格（空表恒等 ⇒ 默认复放逐字节不变；模块缺席守卫同 events 风格）。
        if (G.effects && G.effects.tickStatuses) G.effects.tickStatuses(state);
        // polish-loop 压力爆表→心理应激（§1 双向拉扯的「应激」侧）：走状态而非 queueEvent——
        // 注入事件队列会改 pickFor 抽取序，破同种子逐字节复放与既有 events 钉。
        // 持续高压期间每天续期（dur 覆盖），缓解后按 dur 自然消退。零 rng、零抽样。
        if (G.effects && G.effects.apply &&
            state.attrs.stress >= G.data.config.STRESS_BURNOUT) {
          G.effects.apply(state, [{ addStatus: 'st_burnout' }]);
        }
      }
      if (crossedWeek) {
        G.economy.tickWeek(state);
        G.fatigue.tickWeek(state);
        // Task 8 治理挂点(账目之后;模块缺席零副作用——vm 旧清单可能不载 events/save):
        if (G.events && G.events.onWeekEnd) G.events.onWeekEnd(state);
        // P3c A4 情报时效闸（同守卫风格；空 intel 恒等，基线零扰动）。
        if (G.intel && G.intel.onWeekEnd) G.intel.onWeekEnd(state);
        // polish-loop 技能树发点闸（同守卫风格：模块缺席＝旧 vm 清单 ⇒ 零副作用，基线逐字节不变）：
        // 每周结算发一次点，判据「本周涨过属性的维度数」见 js/skills.js award（纯确定性、零 rng）。
        // 落点在自动存档之前 ⇒ 新到的 points/anchor 随本周账一起落盘，读档不重复发点。
        if (G.skills && G.skills.award) G.skills.award(state);
        // ---- P3c 早定局触发接线：ed-early-credits（data/endings.js:51 cond.endReason
        // ='credits_early'）此前全仓无生产者，本挂点即那个生产者。----
        // 判据：Σ已选课学分 ≥ cfg.CREDITS_WINDOW[1]（学分窗上限＝选课面能修满的顶格）
        //   且 state.week < G.clock.WEEKS（学期未走完）且开关为真。
        // 落账原语（读码结论，按简报要求登记）：引擎**没有**独立的 endGame 导出面——
        //   endGame 只是 effects 的一种原子（js/effects.js:71-74：state.ended=true +
        //   state.endReason=reason；D-P2-6「只置位不算结局」），故这里调 G.effects.apply
        //   走既有原子，不发明第二条落账路；结局文本认领仍归本函数尾的 settleEnding 挂点
        //   （js/endings.js:75-76 appliesTo 型闸：带 endReason 的态只领 cond.endReason 结局）。
        // 学分求和单源 = G.enrollment.creditsOf（A3 退课复核件，本波随面导出，见 enrollment.js），
        //   不在 main 里另写第二套 Σcredits。
        // 纪律：守卫风格同 events/intel（enrollment 或 effects 缺席＝vm 旧清单 ⇒ 恒等跳过，
        //   基线复放逐字节不变）；零抽样（不碰 rngCounter）；`!state.ended` 前置让自然定局那一步
        //   （同一跨界里 crossedWeek 亦真）不被覆写 endReason，末周修满仍走五维通面结局。
        if (!state.ended && G.data.config.EARLY_CREDITS_ENDING &&
            G.enrollment && G.enrollment.creditsOf && G.effects && G.effects.apply &&
            state.week < G.clock.WEEKS &&
            G.enrollment.creditsOf(state.courses || []) >= G.data.config.CREDITS_WINDOW[1]) {
          G.effects.apply(state, [{ endGame: 'credits_early' }]);
        }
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
      // P3a 定局挂点（spec §2.3/D-P3a-14；守卫风格同 events：模块缺席零副作用，
      // vm 旧清单不含 endings ⇒ endingId 永为 ''，P0/p2-integration 终态字节不变）。
      // 双位收口（修复环 R1）：尾位仅在翻转 ended 的那一步走到一次（live 路径，
      // runPersona 循环与 UI 均不再对 ended 态调 step）；step 头部的 settleEnding 为
      // 读档等已 ended 入 step 的态补定局（重算同值覆写幂等，resolve 纯查询零烧 rng）。
      // 盘上 ended 自动档 endingId 恒 ''系设计使然——翻转步 G.save.auto 先于本挂点落盘；
      // ui 读档 handler 灌入后补一次 step 走头部位收口（见 ui.js 读档注释）。
      // endReason（endGame 原子中途定局）：P3c A2 已收口（ledger「留通面」备忘销账）——
      // settleEnding 不再按 endReason 缺席设闸，结局分流纪律见 endings.js appliesTo。
      settleEnding(state);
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
