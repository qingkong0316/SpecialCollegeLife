// js/events.js
(function (root) {
  'use strict';
  function boot() {
    var G = root.Game;
    function cfg() { return G.data.config; }
    function bucket(name) { return G.data[name] || []; }
    function pool() {
      return bucket('scripted').concat(bucket('eventsMain'), bucket('ambient'));
    }
    function consumed(state, ev) {
      // R-P2-6a 闭环(Task 7,处方 (a) 收敛式):门只认 consumedEvents 成员资格,
      // 不再按顶层 ev.once 位形猜"该不该算消费"——迁移后 scripted 的 once 在
      // when.once、main 层 fixture 在顶层,位形两种并存,按单一位形读必漏一边
      // (原实现读顶层 ev.once:scripted 消费后仍复抽,e2e 25 条 once 断言实测红)。
      // 成员资格写入侧恰有三处且各自已完成 once 判定:scenes.applyChoice/consume
      // (onceFlag 兼容顶层/when/where 三位形)、onSettle(ambient 一律消费)。
      // 顶层位形钉测(events.test.js 'once 消费后不再抽' 用 ev.once+when:{})仍绿:
      // 其手工 push 的 id 走成员资格门拦截。
      return state.consumedEvents.indexOf(ev.id) >= 0;
    }
    function cooling(state, ev) {
      return ev.layer === 'ambient' && state.recentEvents.indexOf(ev.id) >= 0;
    }
    function eligible(ev, state, slotName) {
      if (consumed(state, ev) || cooling(state, ev)) return false;
      // R-P2-4b 防御闸（审查修复环 R1-I1）：若无顶层 when 字段，
      // 不得落入 evalWhen(undefined)——rules.js:26 对 falsy when 恒 {ok:true}，
      // 而现网 data/events/scripted.js 带 layer:'scripted' 但缺 when（条件藏在
      // where），无闸时每段恒合格并堵死 main/scripted 通道。Task 6 补 when 后自然放行。
      // 审查建议(上轮遗留 Minor)：'queued' 短路死支已删——queue 兑现路径在
      // pickFor 内直接返回事件对象，从不经过 eligible；Task 5 抽样也不用该分支。
      if (!ev.when) return false;
      return G.rules.evalWhen(ev.when, state, slotName).ok;
    }
    function firstTier(state, slotName, list, layers) {
      for (var i = 0; i < list.length; i++) {
        var ev = list[i];
        if (layers.indexOf(ev.layer) >= 0 && eligible(ev, state, slotName)) return ev;
      }
      return null;
    }
    // Task 5：决定论种子——每次 ambient 抽样用 (seed + rngCounter) >>> 0 新建 rng，
    // 只消费一次 next()；rngCounter 进 state（随存档走）。非 ambient 通道不烧 rng。
    function seedRng(state) {
      return G.rng.create((state.seed + state.rngCounter) >>> 0).next;
    }
    // tilt：学业/考前权重倾斜。weekAcademicLoad 由 onWeekEnd 依上周 history 置入（Task 4
    // 已实现，挂 step 在 Task 8）；examWindow 恒 0 字段先立（state.js），数据接线在 Task 6/8。
    // 无 source 字段的事件因子恒 1（与 weight 单调兼容）。
    function tilt(state, e) {
      var x = 1, load = state.weekAcademicLoad || 0, ex = state.examWindow || 0;
      if (e.source === 'academic') x *= (1 + load);
      else if (e.source === 'external') x *= (1 - 0.5 * load);
      if (e.source === 'study') x *= (1 + ex);
      else if (e.source === 'leisure') x *= (1 - 0.5 * ex);
      return x;
    }
    // ambient 加权随机抽样（替换"数组序第一个合格者"）。
    // 偏离 brief 原文处：`var r = seedRng(state)();` 未乘 total——next() 值域 [0,1)，
    // 对 total≥1 的权重表恒先减后返 cand[0]（100% 命中首位），与 brief 自身
    // "weight 9:1 期望约 90% 命中"测试断言矛盾。按"公式服务测试契约"收敛为
    // r = seedRng(state)() * total，其余逐字沿用 brief。
    function ambientPick(state, slotName, list) {
      var cand = [];
      for (var j = 0; j < list.length; j++) {
        var ev = list[j];
        if (ev.layer === 'ambient' && eligible(ev, state, slotName)) cand.push(ev);
      }
      if (!cand.length) return null;
      var total = 0;
      var w = cand.map(function (e) {
        var x = (e.weight == null ? 1 : e.weight) * tilt(state, e);
        total += x; return x;
      });
      var r = seedRng(state)() * total;
      state.rngCounter++;
      for (var k = 0; k < cand.length; k++) {
        r -= w[k];
        if (r < 0) return cand[k];
      }
      return cand[cand.length - 1];
    }
    function pickFor(state, slotName) {
      var list = pool();
      if (state.eventQueue.length) {
        var id = state.eventQueue.shift();
        for (var i = 0; i < list.length; i++)
          if (list[i].id === id) {
            // R-P2-4a：队列兑现=已解锁(D-P2)，直接返回事件对象、跳过 when 判定；
            // 严禁原地改写共享数据对象的 layer（Game.data.* 跨局共享），故不做
            // list[i].layer='queued' 突变。
            return list[i];
          }
      }
      var top = firstTier(state, slotName, list, ['main', 'scripted']);
      if (top) return top;
      var npc = firstTier(state, slotName, list, ['npc']);
      if (npc) return npc;
      if (state.weekAmbientCount >= cfg().AMBIENT_WEEK_CAP) return null;
      return ambientPick(state, slotName, list);
    }
    function onSettle(state, log, ev) {
      if (!ev || ev.layer !== 'ambient') return;
      if (state.recentEvents.indexOf(ev.id) < 0) {
        state.recentEvents.push(ev.id);
        while (state.recentEvents.length > cfg().AMBIENT_COOLDOWN)
          state.recentEvents.shift();
      }
      if (state.consumedEvents.indexOf(ev.id) < 0) state.consumedEvents.push(ev.id);
      state.weekAmbientCount++;
    }
    function onWeekEnd(state) {
      state.weekAmbientCount = 0;
      var h = state.history.slice(-28);
      var studyish = h.filter(function (x) {
        return x.category === 'class' || x.category === 'study';
      }).length;
      state.weekAcademicLoad = h.length ? studyish / h.length : 0;
    }
    // R-P2-8a(ledger Task6/7 裁定):"周初必发"用 eventQueue 注入兑现——pickFor 队列支
    // 无条件兑现(D-P2 "queue=已解锁必发"语义,R-P2-4a),不靠数组序:pool() 中 scripted
    // 在 eventsMain 之前,同层先到先得,mn-001 在 week1 dorm/field golden 被 sc-007/005
    // (once:false/宽窗可复抽)永久抢占。
    // 挂点偏离 brief 注记(移交条款:"若冲突以生产语义为准收敛并注明"):onWeekEnd 只在
    // 跨周时触发(state.week≥2),无法在 week1 首个 pick 前注入,而 mn-001 的 when 与
    // 文案锁死 week1——必发只能落在 step 尾每步调用的独立 seed。语义守恒:seed 只排队、
    // 不抽取、不烧 rng(step 不自动抽事件,pre-flight#7);events 缺席/空池零副作用。
    // 数据驱动不硬编码 id:扫 eventsMain 的 main 层 once 事件(once 位形兼容顶层/when,
    // 同 scenes.onceFlag 口径),when.week 覆盖当前周即候补。
    // 防重双闸:consumedEvents 成员资格(兑现后经 Task7 消费链闭合,不再复注)
    //          + eventQueue 成员资格(未兑现前不重复入队)。
    function seedMainline(state) {
      var list = bucket('eventsMain');
      for (var i = 0; i < list.length; i++) {
        var ev = list[i];
        if (ev.layer !== 'main') continue;
        if (!(ev.once || (ev.when && ev.when.once))) continue;
        if (state.consumedEvents.indexOf(ev.id) >= 0) continue;
        if (state.eventQueue.indexOf(ev.id) >= 0) continue;
        var wk = ev.when && ev.when.week;
        if (wk && (state.week < wk[0] || state.week > wk[1])) continue;
        state.eventQueue.push(ev.id);
      }
    }
    G.events = { pool: pool, pickFor: pickFor, onSettle: onSettle,
                 onWeekEnd: onWeekEnd, eligible: eligible, seedMainline: seedMainline,
                 // brief Produces 面：供测试直接注入候选的 ambient 抽样入口
                 __ambientPick: ambientPick };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
