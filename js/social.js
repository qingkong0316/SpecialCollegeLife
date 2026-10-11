// js/social.js — P3c A4 好感阶段推进（总纲 §7.3 关系五阶段；§7.2 曝光只送到 1–2）。
// 纪律：零抽样（不碰 rngCounter）、零时钟；推进是确定论门槛判定，好感增减仍走
// effects.addAffection 原子面（内容/事件驱动），本模块只管 stage。
// 闸设计：阶段 ≥3 除好感阈值外，另查个人线关键事件 flag `keyevt_<npcId>_<stage>`
// ——被动曝光刷不出暧昧及以上（§7.2/§7.3），flag 写入方是内容批次事件（占位期
// 恒假，阶段停在 2 以下属预期）。阈值优先取 data/npcs.js 条目 stageThresholds，
// 数据缺席/缺档回退 config.SOCIAL_STAGE_THRESHOLDS_DEFAULT（占位参数，归 P4）。
(function (root) {
  'use strict';
  function boot() {
    var G = root.Game;
    function cfg() { return G.data.config; }
    // STAGE_NAMES 下标即 stage 值：0 陌生 / 1 认识 / 2 熟络 / 3 暧昧 / 4 在一起。
    var STAGE_NAMES = ['陌生', '认识', '熟络', '暧昧', '在一起'];
    var KEYEVT_PREFIX = 'keyevt_';   // 个人线关键事件 flag 命名空间（内容批次写入）
    function relOf(state, id) {
      if (!state.npcRelations[id]) state.npcRelations[id] = { affection: 0, stage: 0 };
      return state.npcRelations[id];
    }
    function stageOf(state, id) { return (state.npcRelations[id] || {}).stage || 0; }
    function npcById(id) {
      var list = G.data.npcs || [], n = null;
      list.forEach(function (x) { if (x.id === id) n = x; });
      return n;
    }
    function thresholdsFor(id) {
      var n = npcById(id);
      if (n && n.stageThresholds) return n.stageThresholds;
      return cfg().SOCIAL_STAGE_THRESHOLDS_DEFAULT;
    }
    // 下一级合法闸：只读判定，返回 {ok, reason}（UI 文案位/内容批次预筛用）。
    function canAdvance(state, id) {
      var next = stageOf(state, id) + 1;
      if (next >= STAGE_NAMES.length) return { ok: false, reason: '已到顶（阶段 4 之后无推进，§7.6 维护期语义）' };
      var thr = thresholdsFor(id)[next];
      if (thr === undefined) return { ok: false, reason: '缺阶段 ' + next + ' 阈值（数据占位未填）' };
      var r = state.npcRelations[id];
      var aff = r ? r.affection : 0;
      if (aff < thr) return { ok: false, reason: '好感 ' + aff + ' < 阈值 ' + thr };
      if (next >= 3 && !state.flags[KEYEVT_PREFIX + id + '_' + next])
        return { ok: false, reason: '阶段 ' + next + ' 需个人线关键事件（' +
          KEYEVT_PREFIX + id + '_' + next + '，曝光刷不出来）' };
      return { ok: true, reason: '' };
    }
    // advance：连跳判定（阈值+关键事件双闸），只升不降、逐级校验，幂等。
    // 返回 {from, to, stoppedReason}；零烧 rng，stoppedReason 供 dev/周报位。
    function advance(state, id) {
      var from = stageOf(state, id), to = from, stoppedReason = '';
      for (;;) {
        var v = canAdvance(state, id);
        if (!v.ok) { stoppedReason = v.reason; break; }
        relOf(state, id).stage = to + 1; to += 1;
      }
      return { from: from, to: to, stoppedReason: stoppedReason };
    }
    G.social = { STAGE_NAMES: STAGE_NAMES, KEYEVT_PREFIX: KEYEVT_PREFIX,
                 stageOf: stageOf, npcById: npcById, thresholdsFor: thresholdsFor,
                 canAdvance: canAdvance, advance: advance };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
