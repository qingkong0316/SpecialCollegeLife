// js/activities.js
(function (root) {
  'use strict';
  function boot() {
    var G = root.Game;
    var index = null;
    function cfg() { return G.data.config; }
    G.content.register(function () { index = null; });
    function buildIndex() {
      if (index) return;
      index = {};
      G.data.activities.forEach(function (a) { index[a.id] = a; });
    }
    function byId(id) { buildIndex(); return index[id]; }
    function affordReason(state, a) {
      if (!a) return 'unknown';
      if (a.cost && a.cost.energy > 0 && state.resources.energy < a.cost.energy) return 'energy';
      if (a.cost && a.cost.money > 0 && state.resources.money < a.cost.money) return 'money';
      return '';
    }
    function canDo(state, activityId, day, slotName) {
      var a = byId(activityId);
      return !!a && a.slotType.indexOf(slotName) >= 0 &&
             G.map.isReachable(state, a.location, slotName);
    }
    function resolve(state, activityId, day, slotName) {
      var a = byId(activityId);
      if (!a) return { ok: false, reason: 'unknown' };
      if (a.slotType.indexOf(slotName) < 0) return { ok: false, reason: 'slotType' };
      if (!G.map.isReachable(state, a.location, slotName)) return { ok: false, reason: 'location' };
      // P3a 突击折半（总纲 §8.2）：突击窗口内对目标课 study/review 精力 ×0.5，
      // 只折正消耗（回复类负消耗不折）；Math.round 收口整数保 byte-stable。
      // exams 缺席（旧清单）恒等走现值。
      var spend = a.cost.energy;
      if (a.category === 'study' && state.pendingTarget && G.exams && G.exams.cramInfo) {
        var ci = G.exams.cramInfo(state, state.pendingTarget);
        if (ci && ci.cramming && spend > 0) spend = Math.round(spend * cfg().CRAM_ENERGY_MULT);
      }
      state.resources.energy = Math.max(0, state.resources.energy - spend);
      if (spend < 0) {
        // 负消耗 = 回精力：结果钳到疲劳推导的精力上限（总纲 §5，energyCap 生效）
        var cap = G.fatigue.energyCap(state);
        state.resources.energy = Math.min(cap, state.resources.energy);
      }
      state.resources.money -= a.cost.money;
      if (a.income) state.resources.money += a.income;
      state.weekFatigueAccum += a.fatigueWeek;
      state.history.push({ w: state.week, d: day, s: slotName,
                           category: a.category, activityId: a.id });
      // P3a D-P3a-5/6/7：study/review 且已定目标课 ⇒ prep +STUDY_PREP_UNIT 封顶 cramInfo.cap；
      // 突击期每次记账 stress +CRAM_STRESS_PER_UNIT；无 target 白过（责任在玩家，D-P3a-6）。
      // review +1/study +0 的疲劳差异化已由 a.fatigueWeek 现值承载（D-P3a-7 注）。
      if (a.category === 'study' && state.pendingTarget && G.exams && G.exams.cramInfo) {
        var ci2 = G.exams.cramInfo(state, state.pendingTarget);
        if (ci2) {
          // RULING-5a（已裁定）：brief Task5 测试「prep 封顶 48 顶死不越」（pin prep=44,
          // week=16）与 Step5 码逐字（cap=ci2.cap）矛盾——cramInfo 的 cap 走缺口口径
          // （Task4 钉 prep=31⇒{cramming:false,cap:60}），44+10 直穿 48，且断言体在缺口口径下
          // 无任何数据钉可满足（48 后再进必破 cramming）。照 spec §2.2「突击窗口…prep 封顶
          // 80%×需求」取独立读法：窗口内（week≥CRAM_FROM_WEEK）封顶恒取 min(ci2.cap,
          // round(full×CRAM_PREP_CAP))，即突击窗口内该课 prep 顶死 80%；cramming 缺口口径
          // 仍只管折半与 stress。若裁定为逐字 ci2.cap，需同步改 Task5 该测试断言。
          var pCap = ci2.cap;
          if (state.week >= cfg().CRAM_FROM_WEEK) {
            var pFull = 0;
            G.data.courses.forEach(function (c) {
              if (c.id === state.pendingTarget) pFull = c.reviewNeed.final * 10;
            });
            pCap = Math.min(pCap, Math.round(pFull * cfg().CRAM_PREP_CAP));
          }
          state.prep[state.pendingTarget] = Math.min(pCap,
            (state.prep[state.pendingTarget] || 0) + cfg().STUDY_PREP_UNIT);
          if (ci2.cramming) {
            state.attrs.stress = Math.min(100,
              state.attrs.stress + cfg().CRAM_STRESS_PER_UNIT);
            // polish-loop 考前冲刺：突击窗口内对着目标课用功即挂 3 段 buff（出分 prepBonus +10）。
            // 代价已经付过了——上面的 stress 记账 + prep 封顶 80%，不是白拿，是「熬得住就多赚」。
            // effects 缺席守卫同 st_late 挂点；personas 的隔离载表里不触发 ⇒ 既有账目不破。
            if (G.effects && G.effects.apply) G.effects.apply(state, [{ addStatus: 'st_sprint' }]);
          }
        }
      }
      // Task 8 / D-P2-12：成功结算后记夜归时刻(初值 -1 由 state.js 预置;锁门结算链属 P3)
      state.lastReturnHour = a.returnHour;
      // polish-loop 熬夜脱水：夜间段(golden)做学业类行动 → 挂 1 段 debuff，隔天精力上限 -10、
      // 次日跨界即自愈(dur1)。约束可违反带代价（守玩家能动性：夜自习照做，只是隔天恢复打折）。
      // effects 缺席守卫同其余挂点；非 golden / 非学业类不触发。
      if (a.category === 'study' && slotName === 'golden' && G.effects && G.effects.apply) {
        G.effects.apply(state, [{ addStatus: 'st_late' }]);
      }
      if (a.id === 'bubbletea' && G.effects && G.effects.apply) {
        G.effects.apply(state, [{ addStatus: 'st_coffee' }]);
      }
      // polish-loop 恋爱脑：做社交行动时若已有「暧昧及以上」的 ta ⇒ 挂 3 段（隔天多回精力、
      // 出分 prepBonus 打折）。甜与分心是同一枚卡的两面，引擎不拦玩家谈恋爱（惩罚配对回报）。
      // 阶段判定单源 G.social.stageOf；social/effects 缺席（隔离载表）⇒ 恒不触发 ⇒ 账目不破。
      if (a.category === 'social' && G.effects && G.effects.apply &&
          G.social && G.social.stageOf) {
        var relIds = Object.keys(state.npcRelations);
        for (var i = 0; i < relIds.length; i++) {
          if (G.social.stageOf(state, relIds[i]) >= cfg().LOVE_STAGE_GATE) {
            G.effects.apply(state, [{ addStatus: 'st_love' }]);
            break;
          }
        }
      }
      // 日常小暴击（确定性派生，不烧 rngCounter；settledCount >= 4 才触发以护单测初态）
      var lucky = '';
      if ((state.settledCount || 0) >= 4 && G.rng && G.rng.create) {
        var lh = ((state.seed >>> 0) ^ ((state.settledCount + 1) * 2654435761)) >>> 0;
        if (G.rng.create(lh).next() < 0.15) {
          if (a.category === 'study' && state.pendingTarget) {
            state.prep[state.pendingTarget] = (state.prep[state.pendingTarget] || 0) + 5;
            lucky = '划到重点！复习额外推进';
          } else if (a.category === 'work') {
            state.resources.money += 30;
            lucky = '遇到大方顾客，额外打赏 30 元';
          } else if (a.category === 'rest') {
            var rcap = G.fatigue ? G.fatigue.energyCap(state) : cfg().ENERGY_BASE;
            state.resources.energy = Math.min(rcap, state.resources.energy + 6);
            lucky = '睡得格外香，精力额外恢复';
          }
        }
      }
      return { ok: true, category: a.category, lucky: lucky };
    }
    G.activities = { byId: byId, canDo: canDo, affordReason: affordReason, resolve: resolve };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
