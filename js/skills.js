// js/skills.js — polish-loop 技能树引擎缝：点数发放 / 门槛判定 / mods 求和 / 解锁行动。
// 铁律面（审查者可逐条核验）：
//  1. 零 rng：本模块从不碰 state.rngCounter、从不走 G.rng.create（四个合法抽样入口一个都不沾）。
//  2. 零隐式写：只有 award（刷 anchor、加 points）与 take（扣 points、记 taken）写 state，
//     且都由 main 的跨周闸或用户在技能浮层显式点「修习」驱动；查询面（mods/canTake/unlockedActions）纯读。
//  3. 缺席即恒等：所有消费点走 `if (G.skills && ...)` 存在性守卫（同 G.effects.statusMods 形制），
//     旧 vm 装载清单不载本模块 ⇒ 基线复放逐字节不变。
//  4. 判定不自造：门槛一律过 G.rules.evalWhen；本模块不写比较符解析。
(function (root) {
  'use strict';
  function boot() {
    var G = root.Game;
    function cfg() { return G.data.config; }
    function nodes() { return (G.data.skills && G.data.skills.nodes) || []; }
    function nodeById(id) {
      var out = null;
      nodes().forEach(function (n) { if (n.id === id) out = n; });
      return out;
    }
    function dims() {
      // 五维白名单单源：优先 config.DIM_KEYS（数组、顺序稳定），
      // 缺席（旧清单只载 effects）时退 effects.ATTR_KEYS 的 own-key 序。
      if (cfg().DIM_KEYS) return cfg().DIM_KEYS;
      var AK = (G.effects && G.effects.ATTR_KEYS) || {}, out = [];
      Object.keys(AK).forEach(function (k) { out.push(k); });
      return out;
    }
    // 每周结算调一次：本周「有增长的属性维度数」即本周所得技能点（0–5），随后把 anchor
    // 刷成当前 attrs（同 expectAnchor 的「只算新增」口径，见 js/state.js 注）。
    // 判据是严格大于，故属性只降不涨的那一维不发点；attrs 缺键按 0 计（新局五维未建键）。
    // 纯确定性：零 rng、零时钟、零 DOM；新局第一周 anchor 空表 ⇒ 五维皆 0 ⇒ 发 0 点。
    function award(state) {
      var sk = state.skills;
      // 旧档未 sanitize 补键 / 手工造态缺 skills：不发点、不写，零副作用
      if (!sk || !sk.anchor) return 0;
      var taken = 0, list = dims();
      for (var i = 0; i < list.length; i++) {
        var d = list[i], now = state.attrs[d] || 0, was = sk.anchor[d] || 0;
        if (now > was) taken += 1;
      }
      if (taken) sk.points += taken;
      for (var j = 0; j < list.length; j++) sk.anchor[list[j]] = state.attrs[list[j]] || 0;
      return taken;
    }
    // mods 词汇表第二个生产者（第一个是 config.STATUSES 的状态卡，见 effects.statusMods）。
    // 已修习节点的 mods[key] 求和，非数字/缺失记 0 ⇒ 无人修习时恒 0（休眠安全）。
    function mods(state, key) {
      var sk = state && state.skills, sum = 0;
      if (!sk || !sk.taken) return 0;
      var list = nodes();
      for (var i = 0; i < list.length; i++) {
        var n = list[i], m = n.mods;
        if (sk.taken[n.id] && m && typeof m[key] === 'number') sum += m[key];
      }
      return sum;
    }
    // 求值视图（零写、零副作用）：把五维缺键补 0 后交给 evalWhen。
    // 为什么要补：新局 state.attrs 只有 stress 一个键，js/rules.js numOf 读不到该维时落的是
    // 'bad expr or missing' 这种开发期文案，技能浮层要如实告诉玩家「学业=0」。
    // 补 0 不改判定结果（rules.js 的 attrs 分支只在 `v === undefined` 时才当缺失，
    // 显式 0 走正常比较），形制承 js/checker.js pseudoState 的先例。
    // 视图字段 = js/rules.js KNOWN 里所有要读 state 的分支所需（week/slot 走参数、
    // location、resources、attrs、flags、npc、prep、returnHour），不新增语义。
    function gateView(state) {
      var a = {}, list = dims();
      for (var i = 0; i < list.length; i++) a[list[i]] = state.attrs[list[i]] || 0;
      a.stress = state.attrs.stress || 0;
      return { week: state.week, day: state.day, location: state.location,
               resources: state.resources, attrs: a, flags: state.flags,
               npcRelations: state.npcRelations, lastReturnHour: state.lastReturnHour,
               prep: state.prep };
    }
    // {ok, reasons}：点数够 + 同线前置已修 + req 过 evalWhen。slot 实参 'midday' 只为
    // 复用判定器签名（req 数据面约定不写 when.slot，不引入时段语义，见 data/skills.js 头注）。
    function canTake(state, id) {
      var reasons = [];
      var n = nodeById(id);
      if (!n) return { ok: false, reasons: ['unknown skill: ' + id] };
      var sk = state.skills;
      // 形状不完整的态（手搓 vm state / 未过 sanitize 的怪档）一律拒修而非抛——
      // 本函数被呈现层每屏调用，抛一次就是整块技能浮层空白。
      if (!sk || !sk.taken) return { ok: false, reasons: ['skills 形状不完整'] };
      if (sk.taken[n.id]) return { ok: false, reasons: ['已修习'] };
      if (sk.points < n.cost) reasons.push('技能点 ' + sk.points + ' < 需 ' + n.cost);
      if (n.prev && !sk.taken[n.prev]) {
        var p = nodeById(n.prev);
        reasons.push('需先修习「' + (p ? p.name : n.prev) + '」');
      }
      if (n.req) {
        var r = G.rules.evalWhen(n.req, gateView(state), 'midday');
        reasons = reasons.concat(r.reasons);
      }
      return { ok: reasons.length === 0, reasons: reasons };
    }
    // 校验通过才写：扣点 + taken[id]=true，返回 true；不满足零写、返回 false。
    function take(state, id) {
      var n = nodeById(id);
      if (!n || !canTake(state, id).ok) return false;
      state.skills.points -= n.cost;
      state.skills.taken[n.id] = true;
      return true;
    }
    // 已修节点 unlockActions 的扁平去重表（顺序 = data/skills.js 节点序，决定论）。
    function unlockedActions(state) {
      var sk = state && state.skills, out = [], taken = (sk && sk.taken) || {};
      var list = nodes();
      for (var i = 0; i < list.length; i++) {
        var n = list[i];
        if (!taken[n.id] || !n.unlockActions) continue;
        for (var j = 0; j < n.unlockActions.length; j++) {
          var a = n.unlockActions[j];
          if (out.indexOf(a) < 0) out.push(a);
        }
      }
      return out;
    }
    G.skills = { award: award, mods: mods, canTake: canTake, take: take,
                 unlockedActions: unlockedActions };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
