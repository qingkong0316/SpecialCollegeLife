// js/appointments.js — P3c A4 预约引擎层（总纲 §7.1 预约面 + §10.4 爽约代价最简面）。
// 口径：约好地点时段 ⇒ 该段该 NPC 必出那个地点（覆盖出没表，钉死走 intel.whereAt
// 的 'appointment' 支）；占双方时段——玩家格被课占/被另一预约占/已开过的段一律拒；
// 爽约代价=关系负增量（config.APPT_BROKE_AFFECTION，占位归 P4）+ flag
// broke_promise_<npc>（§10.4 摩擦事件的引擎挂钩位，内容批次消费）。
// 裁决到点：main.step 在 settle 之后、advance 之前调 onSettle（模块缺席/空表零副作用，
// 守卫风格同 events；判定纯确定论零烧 rng）。临时改约（cancel）代价未拍板 →
// 本批 cancel 零代价落 'cancelled'，代价参数列 P4 决策清单。
(function (root) {
  'use strict';
  function boot() {
    var G = root.Game;
    function cfg() { return G.data.config; }
    function npcById(id) {
      var list = G.data.npcs || [], n = null;
      list.forEach(function (x) { if (x.id === id) n = x; });
      return n;
    }
    function absSlot(week, day, slot) {
      return ((week - 1) * 7 + (day - 1)) * 4 + G.clock.SLOTS.indexOf(slot);
    }
    function activeAt(state, week, day, slot) {
      return state.appointments.filter(function (a) {
        return a.status === 'pending' && a.week === week && a.day === day && a.slot === slot;
      })[0] || null;
    }
    // book：校验链全过才落账（整单原子）。返回 {ok, appointment|reasons}。
    function book(state, req) {
      var r = req || {}, reasons = {};
      if (!npcById(r.npc)) reasons.npc = '人物不存在: ' + r.npc;
      if (G.schedule && G.schedule.isOccupiedByCourse(state, r.day, r.slot))
        reasons.__slot = '你的这个时段已被课程占死（先退课或换段，翘课赴约属 P4 面）';
      if (activeAt(state, r.week, r.day, r.slot))
        reasons.__slot = '你自己的这个时段已有约（错峰规划，§10.4 撞车面的引擎位）';
      if (typeof r.week !== 'number' || !(r.day >= 1 && r.day <= 7) ||
          G.clock.SLOTS.indexOf(r.slot) < 0)
        reasons.when = 'week/day/slot 形制非法';
      else if (r.week > G.clock.WEEKS ||
          absSlot(r.week, r.day, r.slot) <= absSlot(state.week, state.day, G.clock.slotName(state)))
        reasons.when = '预约时段必须在未来（已到/已过不可约）';
      if (Object.keys(reasons).length) return { ok: false, reasons: reasons };
      var ap = { id: 'ap-' + (state.appointments.length + 1), npc: r.npc,
                 week: r.week, day: r.day, slot: r.slot, loc: r.loc,
                 status: 'pending', source: r.source || 'face' };
      state.appointments.push(ap);
      // 约定即信念确定化？——不：预约钉的是「她一定在这」，玩家侧 belief 由
      // whereAt 的 appointment 支给出，不落 intel 条目（情报与约定分账，§7.7）。
      return { ok: true, appointment: ap };
    }
    function cancel(state, id) {
      for (var i = 0; i < state.appointments.length; i++) {
        var a = state.appointments[i];
        if (a.id === id && a.status === 'pending') {
          a.status = 'cancelled';   // 代价面未拍板（归 P4），本批只解占位
          return { ok: true, appointment: a };
        }
      }
      return { ok: false, reason: '无在途预约可取消: ' + id };
    }
    function pendingFor(state, npc, week, day, slot) {
      return state.appointments.filter(function (a) {
        return a.status === 'pending' && a.npc === npc &&
               a.week === week && a.day === day && a.slot === slot;
      })[0] || null;
    }
    // pendingAtCursor：周计划打断④/确认去不去的查询面（到点前给 UI）。
    function pendingAtCursor(state) {
      return activeAt(state, state.week, state.day, G.clock.slotName(state));
    }
    // onSettle：结算段与预约段吻合时兑现裁决。去=kept（+APPT_KEPT_AFFECTION），
    // 没去=broke（爽约：APPT_BROKE_AFFECTION + flag）；其余状态不动。
    function onSettle(state) {
      if (!state.appointments.length) return null;   // 空表恒等（基线复放零扰动）
      var ap = activeAt(state, state.week, state.day, G.clock.slotName(state));
      if (!ap) return null;
      var d = state.location === ap.loc
        ? cfg().APPT_KEPT_AFFECTION : cfg().APPT_BROKE_AFFECTION;
      G.effects.apply(state, [{ addAffection: [ap.npc, d] }]);
      if (state.location === ap.loc) {
        ap.status = 'kept';
      } else {
        ap.status = 'broke';
        state.flags['broke_promise_' + ap.npc] = true;
      }
      G.social && G.social.advance(state, ap.npc);   // 好感变动后顺势推阶（幂等零副作用）
      return { appointment: ap.id, status: ap.status, affectionDelta: d };
    }
    G.appointments = { book: book, cancel: cancel, pendingFor: pendingFor,
                       pendingAtCursor: pendingAtCursor, onSettle: onSettle };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
