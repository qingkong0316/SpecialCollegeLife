// js/intel.js — P3c A4 情报与出没表引擎层（总纲 §7.1/§7.7，只引擎不美术）。
// 核心口径：出没表是隐藏真相，玩家档里存的 intel 是「信念」——确定/推测两可信度
// （§7.7），推测可扑空；地图/侧栏渲染消费信念面，whereAt 裁决世界真相。
// 抽样纪律：出没权重走「派生种子纯查询」——seed 由 (state.seed, week, day, slot,
// npc 下标) 整型混合派生，零烧 rngCounter、不落 state，同 seed 复放逐字节一致。
// 这不构成第五个 rngCounter 抽样入口（四入口铁律不变：pool/settle/settleExam/ambient）。
// 情报条目=纯 JSON：{id, kind, npc, loc, day, slot, certainty:'confirmed'|'suspected',
// source, expiresWeek(0=无时效), expired}。kind 本批只实现 npc_loc；
// course/opportunity/gossip 留给内容批次（add 面放行 kind 但只 npc_loc 参裁决）。
(function (root) {
  'use strict';
  function boot() {
    var G = root.Game;
    var CERTAINTY = { confirmed: 1, suspected: 1 };
    var KINDS = { npc_loc: 1, course: 1, opportunity: 1, gossip: 1 };
    function npcById(id) {
      var list = G.data.npcs || [], n = null;
      list.forEach(function (x) { if (x.id === id) n = x; });
      return n;
    }
    function locExists(id) {
      var ok = false;
      (G.data.locations || []).forEach(function (l) { if (l.id === id) ok = true; });
      return ok;
    }
    function slotIdx(slot) { return G.clock.SLOTS.indexOf(slot); }
    // 目标键：同 (kind,npc,loc,day,slot) 视为同一条信念，更新=覆写可信度/来源
    // （§2 周计划打断面「推测↔确定翻转」就是同键改写，条目数不膨胀）。
    function targetKey(e) {
      return [e.kind, e.npc || '-', e.loc || '-', e.day || '-', e.slot || '-'].join('|');
    }
    function findIdx(state, key) {
      for (var i = 0; i < state.intel.length; i++)
        if (targetKey(state.intel[i]) === key) return i;
      return -1;
    }
    // add：校验+同键覆写。返回 {ok, entry|reason}；坏 kind/坏可信度/坏引用整单拒。
    function add(state, entry) {
      var e = entry || {};
      if (!KINDS[e.kind]) return { ok: false, reason: '未知情报 kind: ' + e.kind };
      if (!CERTAINTY[e.certainty]) return { ok: false, reason: '可信度必须 confirmed/suspected: ' + e.certainty };
      if (e.kind === 'npc_loc') {
        if (!npcById(e.npc)) return { ok: false, reason: '出没表无此人: ' + e.npc };
        if (!locExists(e.loc)) return { ok: false, reason: '地点不存在: ' + e.loc };
        if (!(e.day >= 1 && e.day <= 7)) return { ok: false, reason: 'day 须 1–7: ' + e.day };
        if (slotIdx(e.slot) < 0) return { ok: false, reason: '段名非法: ' + e.slot };
        // 出没表可指认校验：该 (day,slot) 须为该 NPC 声明过的行（防「堵一个根本不存在的课表位」）
        var row = (npcById(e.npc).schedule || {}) [e.day + '-' + e.slot];
        if (!row) return { ok: false, reason: '该人物出没表无 ' + e.day + '-' + e.slot + ' 行' };
        if (!row.some(function (x) { return x.loc === e.loc; }))
          return { ok: false, reason: e.loc + ' 不在该人物 ' + e.day + '-' + e.slot + ' 出没表内' };
      }
      var norm = { id: 'il-' + targetKey(e), kind: e.kind, npc: e.npc || '',
                   loc: e.loc || '', day: e.day || 0, slot: e.slot || '',
                   certainty: e.certainty, source: e.source || 'unknown',
                   expiresWeek: e.expiresWeek || 0, expired: false };
      var i = findIdx(state, targetKey(norm));
      if (i >= 0) { state.intel[i] = norm; return { ok: true, entry: norm, updated: true }; }
      state.intel.push(norm);
      return { ok: true, entry: norm, updated: false };
    }
    // belief：玩家在某格的可信度（地图渲染消费面，§5「渲染信念不是真相」）。
    // 同 (npc,day,slot) 可有多个 loc 候选信念，confirmed 优先返回。
    function belief(state, npc, day, slot) {
      var out = null;
      state.intel.forEach(function (e) {
        if (e.kind === 'npc_loc' && e.npc === npc && e.day === day && e.slot === slot && !e.expired) {
          if (!out || (e.certainty === 'confirmed' && out.certainty !== 'confirmed')) out = e;
        }
      });
      return out;
    }
    // 派生种子（纯函数、零烧 counter）：32 位整型混合，FNV 风格。
    function derivedSeed(seed, week, day, slotName, npcIndex) {
      var h = (seed >>> 0) ^ 0x9E3779B9;
      [week, day, slotIdx(slotName) + 1, npcIndex + 1].forEach(function (v) {
        h = Math.imul(h ^ v, 0x85EBCA6B) >>> 0;
      });
      return h >>> 0;
    }
    function npcIndex(id) {
      var list = G.data.npcs || [], i = -1;
      (list || []).forEach(function (x, k) { if (x.id === id) i = k; });
      return i;
    }
    // whereAt：世界真相裁决（隐藏面，UI 不得直给玩家）。优先级：
    // 预约钉死 > 已确认情报钉死 > 出没表权重抽样（推测不钉死——扑空是合法结果）。
    // 返回 {loc, mode} 或 null（该人物该行没排出没=不出现）。
    function whereAt(state, npc, week, day, slot) {
      var n = npcById(npc);
      if (!n) return null;
      var ap = G.appointments && G.appointments.pendingFor
        ? G.appointments.pendingFor(state, npc, week, day, slot) : null;
      if (ap) return { loc: ap.loc, mode: 'appointment' };
      var b = belief(state, npc, day, slot);
      if (b && b.certainty === 'confirmed') return { loc: b.loc, mode: 'confirmed' };
      var row = (n.schedule || {}) [day + '-' + slot];
      if (!row || !row.length) return null;
      var total = row.reduce(function (s, x) { return s + x.w; }, 0);
      var r = G.rng.create(derivedSeed(state.seed, week, day, slot, npcIndex(npc))).next();
      var acc = r * total;
      for (var i = 0; i < row.length; i++) { acc -= row[i].w; if (acc < 0) return { loc: row[i].loc, mode: 'weighted' }; }
      return { loc: row[row.length - 1].loc, mode: 'weighted' };
    }
    // observe：玩家亲见（堵到人）⇒ 该格信念升级为 confirmed（§7.7 亲见=确定）。
    function observe(state, npc, week, day, slot) {
      var w = whereAt(state, npc, week, day, slot);
      if (!w) return { ok: false, reason: '该段此人不在任何出没点' };
      return add(state, { kind: 'npc_loc', npc: npc, loc: w.loc, day: day, slot: slot,
                          certainty: 'confirmed', source: 'seen' });
    }
    // onWeekEnd：时效闸（机会类过期变灰 §7.7；本批只翻 expired 旗，零删除）。
    function onWeekEnd(state) {
      state.intel.forEach(function (e) {
        if (!e.expired && e.expiresWeek > 0 && e.expiresWeek < state.week) e.expired = true;
      });
    }
    G.intel = { add: add, belief: belief, whereAt: whereAt, observe: observe,
                onWeekEnd: onWeekEnd, derivedSeed: derivedSeed,
                KINDS: KINDS, CERTAINTY: CERTAINTY };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
