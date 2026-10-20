// js/case.js — 剧本杀案件引擎（data/case.js 的唯一读口）。
// 铁律面：
//  1. 零 rng：本模块从不碰 state.rngCounter / G.rng.create；线索到账、指认、收束全是纯查表。
//  2. 零隐式写：只有 start（玩家点「查看匿名帖」）、add（内容原子调用）、accuse/verdict
//     （玩家显式动作）写 state；has/list/chapterOf/canAccuse/progress 全部纯读——呈现层可以每帧调。
//  3. 缺席即恒等：data/caseData 未装载（旧 vm 清单）时，add 返回 {ok:false, reason} 而不抛；
//     查询面退化为空。effects.addClue 只在真的被内容调用时才抛（见 js/effects.js）。
//  4. 判定数据化：真相假设 = rightFlag 非空（data/case.js 头注的约定）；本文件不写死任何
//     clue/hypothesis/verdict id，也不发明 case_wrong_* 旗标——错指认只扣一次 wrongCost 好感。
//  5. 好感扣减与 effects.addAffection 同语义：同一个 rel 形状 {affection,stage}、同一
//     config.AFFECTION_CAP 钳位、同一 social.advance 推阶挂点（effects.rel 是私有的，
//     故此处照抄形状而非另造一套；改钳位口径必须两处同步）。
(function (root) {
  'use strict';
  function boot() {
    var G = root.Game;
    function table() { return (G.data && G.data.caseData) || null; }
    function cfg() { return G.data.config; }
    function hasOwn(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
    // 与 effects.addAffection 逐字同式（lo>hi 退化区间返回 hi 的三元钳）。
    function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
    function rel(state, id) {
      if (!state.npcRelations[id]) state.npcRelations[id] = { affection: 0, stage: 0 };
      return state.npcRelations[id];
    }
    function byId(list, id) {
      var out = null;
      (list || []).forEach(function (x) { if (x && x.id === id) out = x; });
      return out;
    }
    function caseOf(state) { return (state && state.case) || null; }
    // 写动作专用：旧档/手搓态缺 state.case 或子键时补齐（sanitize 正常已补；这里只是
    // 防手搓 vm 态在 accuse 时抛）。只补缺键，不重排已有键。
    function ensureCase(state) {
      if (!state.case) state.case = { clues: {}, hit: '', verdict: '', asked: {} };
      var cs = state.case;
      if (!cs.clues) cs.clues = {};
      if (!cs.asked) cs.asked = {};
      if (typeof cs.hit !== 'string') cs.hit = '';
      if (typeof cs.verdict !== 'string') cs.verdict = '';
      return cs;
    }
    // 已获线索数只数数据表里现存的 id：旧档残留的未知 id 不进章进度/总数口径，
    // 与 list 的「数据序、只列现存」保持同一口径（total 亦取自数据表）。
    function foundCount(state) {
      var t = table(), n = 0, cs = caseOf(state);
      if (!t) return 0;
      var found = (cs && cs.clues) || {};
      (t.clues || []).forEach(function (c) { if (c && hasOwn(found, c.id)) n += 1; });
      return n;
    }
    // add：内容原子的唯一落账口。幂等（重复获得不覆盖首次的周/日，避免“二刷线索”
    // 把时间线改写）；未知 id / 数据表缺席一律软失败，旧 vm 测试清单零抛。
    function add(state, clueId) {
      var t = table();
      if (!t) return { ok: false, reason: 'case data missing' };
      if (!byId(t.clues, clueId)) return { ok: false, reason: 'unknown clue: ' + clueId };
      var cs = ensureCase(state);
      if (hasOwn(cs.clues, clueId)) return { ok: true, added: false };
      cs.clues[clueId] = { week: state.week, day: state.day };
      return { ok: true, added: true };
    }
    function has(state, clueId) {
      var cs = caseOf(state);
      return !!(cs && cs.clues && hasOwn(cs.clues, clueId) && cs.clues[clueId]);
    }
    // list：数据表顺序（决定论）、只列已获；week/day 是获得时点的元信息（W3 时间线用）。
    function list(state) {
      var out = [], t = table(), cs = caseOf(state);
      if (!t) return out;
      (t.clues || []).forEach(function (c) {
        if (!c || !cs || !cs.clues || !hasOwn(cs.clues, c.id)) return;
        var o = {}, k;
        for (k in c) if (hasOwn(c, k)) o[k] = c[k];
        o.week = cs.clues[c.id].week;
        o.day = cs.clues[c.id].day;
        out.push(o);
      });
      return out;
    }
    // chapterOf：章节推进只看线索数，周数不参与——data 的 unlockAt 是唯一真理源；
    // 首章 unlockAt:0 兜住新局（数据若漏填 unlockAt，该章永不主动点亮）。
    function chapterOf(state) {
      var t = table();
      if (!t || !t.chapters || !t.chapters.length) return '';
      var n = foundCount(state), pick = t.chapters[0].id;
      t.chapters.forEach(function (ch) {
        if (ch && typeof ch.unlockAt === 'number' && ch.unlockAt <= n) pick = ch.id;
      });
      return pick;
    }
    // start：案件启动入口（W4）。手机线索页「查看匿名帖」按钮调用；置 start.flag 并发放
    // start.clue（cl-post 的唯一来源）。幂等：flag 已置 ⇒ {ok:true, started:false} 且零写；
    // 数据缺席/坏 clue ⇒ 软失败不抛。零 rng、零隐式写——唯一写点就是玩家这一次显式点击。
    function start(state) {
      var t = table(), st = t && t.start;
      if (!st || !st.flag || !st.clue)
        return { ok: false, started: false, reason: 'case start missing' };
      if (state.flags[st.flag]) return { ok: true, started: false };
      if (!byId(t.clues, st.clue)) {
        // 先验 clue 再落 flag：坏数据下不留“已启动但无线索”的半截态。
        return { ok: false, started: false, reason: 'unknown clue: ' + st.clue };
      }
      state.flags[st.flag] = true;
      add(state, st.clue);
      return { ok: true, started: true };
    }
    // canAccuse：纯读闸。已指认（case.hit 非空）即封盘；needs 是必须集齐的具体拼图，
    // min 是总线索数门槛（data 头注口径，不是 needs 长度）。错指认后仍可再试
    // （spec §2.2“仍可再试”），重复扣好感由 accuse 的 asked 记账拦住。
    function canAccuse(state, hid) {
      var t = table();
      if (!t) return { ok: false, reasons: ['case data missing'] };
      var h = byId(t.hypotheses, hid);
      if (!h) return { ok: false, reasons: ['unknown hypothesis: ' + hid] };
      var reasons = [], cs = caseOf(state);
      if (cs && cs.hit) reasons.push('案件已指认：' + cs.hit);
      var needs = Array.isArray(h.needs) ? h.needs : [], missing = 0;
      needs.forEach(function (cid) { if (!has(state, cid)) missing += 1; });
      // 只报“还差几条”，不点名缺哪条——推理板永远不替玩家做攻略（spec §2.3 防卡关口径）。
      if (missing) reasons.push('线索不足：还差 ' + missing + ' 条');
      var found = foundCount(state);
      if (typeof h.min === 'number' && found < h.min)
        reasons.push('线索 ' + found + ' 条 < 指认需 ' + h.min + ' 条');
      return { ok: reasons.length === 0, reasons: reasons };
    }
    // accuse：玩家显式动作。canAccuse 不过 ⇒ 零写（连 asked 都不记，避免误点坏 id 污染存档）。
    // 对：hit + data 给的 rightFlag。错：wrongCost 好感扣一次（asked 记账），不发明旗标。
    function accuse(state, hid) {
      var r = canAccuse(state, hid);
      if (!r.ok) return { ok: false, correct: false, reasons: r.reasons };
      var h = byId(table().hypotheses, hid);
      var cs = ensureCase(state);
      if (h.rightFlag) {
        cs.hit = hid;
        state.flags[h.rightFlag] = true;
        return { ok: true, correct: true, reasons: [] };
      }
      if (!hasOwn(cs.asked, hid)) {
        cs.asked[hid] = true;
        var wc = h.wrongCost;
        if (wc && wc.npc && typeof wc.aff === 'number') {
          var cap = cfg().AFFECTION_CAP;
          var nr = rel(state, wc.npc);
          nr.affection = clamp(nr.affection + wc.aff, cap[0], cap[1]);
          // 与 effects.addAffection 同挂点：好感变动后推阶（只升不降、零抽样、幂等）。
          if (G.social && G.social.advance) G.social.advance(state, wc.npc);
        }
      }
      return { ok: true, correct: false, reasons: [] };
    }
    // verdict：只在指认成功后开放。收束是一次性选择——同 id 重复调用幂等返回 ok 且零写；
    // 换 id 拒收（不撤销、不新增任何已落 flag），守“三选一”的玩家能动性。
    function verdict(state, vid) {
      var t = table();
      if (!t) return { ok: false };
      var v = byId(t.verdicts, vid);
      if (!v) return { ok: false };
      var cs = caseOf(state);
      if (!cs || !cs.hit) return { ok: false };
      if (cs.verdict) return { ok: cs.verdict === vid };
      ensureCase(state);
      cs.verdict = vid;
      if (v.flag) state.flags[v.flag] = true;
      return { ok: true };
    }
    // progress：呈现层唯一读口（纯函数）。canAccuse 按数据序输出，UI 决定露几个。
    // started 读 start.flag（未启动⇒false）；truth/epilogue 属数据，UI 直接读 caseData，
    // 这里不复制文案，避免呈现面出现第二真理源。
    function progress(state) {
      var t = table(), cs = caseOf(state);
      var out = { started: !!(t && t.start && state.flags[t.start.flag]),
                  found: foundCount(state), total: t && t.clues ? t.clues.length : 0,
                  chapter: chapterOf(state), hit: (cs && cs.hit) || '',
                  verdict: (cs && cs.verdict) || '', canAccuse: [] };
      if (t) (t.hypotheses || []).forEach(function (h) {
        if (h && canAccuse(state, h.id).ok) out.canAccuse.push(h.id);
      });
      return out;
    }
    G.case = { start: start, add: add, has: has, list: list, chapterOf: chapterOf,
               canAccuse: canAccuse, accuse: accuse, verdict: verdict, progress: progress };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
