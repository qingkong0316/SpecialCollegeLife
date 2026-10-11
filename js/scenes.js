// js/scenes.js — P2: 真引擎薄委托(无旧路 fallback,D-P2-13;设计文档 §3.4)
// pick/applyChoice 为生产面(ui.js 唯一入口);applyEffects/consume 按 §3.4 裁定保留,
// 均为单行委托壳——旧 where 匹配器与本文件自持的效果结算逻辑已全部上收
// Game.events.pickFor / Game.effects.apply / Game.events.onSettle,无第二套码路。
// 载入契约(index.html):rules.js/rng.js → effects.js → events.js → 本文件。
(function (root) {
  'use strict';
  function boot() {
    var G = root.Game;
    // once 位形判定改单源（终审 I3）：Game.events.onceFlag——顶层||when||where 三位形，
    // 与本文件迁移前自持口径逐字一致；本文件不再留第二套判定式。载入契约保证
    // events.js 先于本文件装载（index.html/各测试装载清单同款）。
    function pick(state, slotName) {
      return G.events.pickFor(state, slotName);
    }
    function applyEffects(state, effects) {
      G.effects.apply(state, effects);   // 原子全集与三原子语义见 effects.js(差分对拍过)
    }
    function consume(state, ev) {
      if (G.events.onceFlag(ev) && state.consumedEvents.indexOf(ev.id) < 0)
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
      // P3a D-P3a-16：考试事件消费即出分、出分仪式消费即批量兜底（守卫风格同 events，
      // vm 旧清单不载 exams ⇒ 恒等）。
      if (G.exams && G.exams.settleExam && ev.examFor) G.exams.settleExam(state, ev);
      if (G.exams && G.exams.settleFromPhase && ev.gradePhase) G.exams.settleFromPhase(state, ev.gradePhase);
      return ch;
    }
    // P3a：when-gated choices——渲染/ui 与 headless/E2E 统一走此过滤面。
    // 原 idx 保留（答后 prep 变化不改序、不重排=不反悔钉）；纯判定零 rng。
    function choiceWhen(state, ev, slotName) {
      var out = [];
      (ev.choices || []).forEach(function (ch, idx) {
        if (!ch.when || G.rules.evalWhen(ch.when, state, slotName).ok) out.push({ idx: idx, ch: ch });
      });
      return out;
    }
    function firstChoiceIndex(state, ev, slotName) {
      var list = choiceWhen(state, ev, slotName);
      return list.length ? list[0].idx : -1;
    }
    // 被分档挡住的选项下标（E2E「79%/80% 边界」钉用）。slot 缺省 'golden'（when 无 slot 面）。
    function lockedIndex(state, ev, slotName) {
      var out = [];
      (ev.choices || []).forEach(function (ch, idx) {
        if (ch.when && !G.rules.evalWhen(ch.when, state, slotName || 'golden').ok) out.push(idx);
      });
      return out;
    }
    G.scenes = { pick: pick, applyEffects: applyEffects, applyChoice: applyChoice, consume: consume,
                 choiceWhen: choiceWhen, firstChoiceIndex: firstChoiceIndex, lockedIndex: lockedIndex };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
