// js/scenes.js — P2: 真引擎薄委托(无旧路 fallback,D-P2-13;设计文档 §3.4)
// pick/applyChoice 为生产面(ui.js 唯一入口);applyEffects/consume 按 §3.4 裁定保留,
// 均为单行委托壳——旧 where 匹配器与本文件自持的效果结算逻辑已全部上收
// Game.events.pickFor / Game.effects.apply / Game.events.onSettle,无第二套码路。
// 载入契约(index.html):rules.js/rng.js → effects.js → events.js → 本文件。
(function (root) {
  'use strict';
  function boot() {
    var G = root.Game;
    // once 位形兼容(Task 6 数据迁移产物):scripted 在 when.once,main 层 fixture 在
    // 顶层 ev.once,旧形数据在 where.once。消费判定只在写入侧做;events.consumed()
    // 门(R-P2-6a 收敛口径)只认 consumedEvents 成员资格,两侧位形不必逐一对齐。
    function onceFlag(ev) {
      return !!(ev.once || (ev.when && ev.when.once) || (ev.where && ev.where.once));
    }
    function pick(state, slotName) {
      return G.events.pickFor(state, slotName);
    }
    function applyEffects(state, effects) {
      G.effects.apply(state, effects);   // 原子全集与三原子语义见 effects.js(差分对拍过)
    }
    function consume(state, ev) {
      if (onceFlag(ev) && state.consumedEvents.indexOf(ev.id) < 0)
        state.consumedEvents.push(ev.id);
      G.dialogue.markRead(state, ev.id);
    }
    function applyChoice(state, ev, idx) {
      var ch = (ev.choices || [])[idx];
      // reply/形制校验先行:非事务的 effects 应用之前必须挡下不合法选项(Task 3 移交 M-3)
      if (!ch || !ch.reply || !Array.isArray(ch.reply.lines) ||
          ch.reply.lines.length < 2 || ch.reply.lines.length > 5)
        throw new Error('reply required 2-5 lines');
      G.effects.apply(state, ch.effects || []);
      consume(state, ev);                       // markRead + once→consumedEvents
      G.events.onSettle(state, null, ev);       // ambient 治理统一收口;scripted/main/npc 层
                                                // 在 onSettle 首行判层直接返回,自然跳过
      return ch;
    }
    G.scenes = { pick: pick, applyEffects: applyEffects,
                 applyChoice: applyChoice, consume: consume };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
