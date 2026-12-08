// js/endings.js — P3a 五维统计 + 结局匹配（spec §2.3，D-P3a-12/13）。
// 纯函数纪律：dims/resolve 零 seedRng、零 rngCounter；归一常数全走 config。
// 学业权重复用 HARDNESS_SLOTS（计划裁定：§3.2 硬度表与 §11 加权同数，不立第二常数）。
(function (root) {
  'use strict';
  function boot() {
    var G = root.Game;
    function cfg() { return G.data.config; }
    var DIM_KEYS = ['academic', 'network', 'experience', 'self', 'selfreliance'];
    var FALLBACK_ID = 'ed-nothing';
    function clamp100(v) { return Math.max(0, Math.min(100, Math.round(v))); }
    function courseById(id) {
      var c = null;
      G.data.courses.forEach(function (x) { if (x.id === id) c = x; });
      return c;
    }
    function academicScore(state) {
      var H = cfg().HARDNESS_SLOTS, num = 0, den = 0;
      (state.courses || []).forEach(function (cid) {
        var c = courseById(cid);
        if (!c) return;
        var w = H[c.hardness] || 0;
        den += c.gpaCap * w;
        var g = state.courseGrades[cid];
        if (g) num += g.score * w;
      });
      return den ? clamp100(num * 100 / den) : 0;
    }
    function networkScore(state) {
      var deep = 0, wide = 0;
      Object.keys(state.npcRelations).forEach(function (k) {
        var st = state.npcRelations[k].stage || 0;
        if (st >= 3) deep++; else if (st >= 1) wide++;
      });
      return clamp100(deep * 25 + wide * 5);
    }
    // 体验维=placesSeen 异质地点数×10（spec §2.3 公式；旅行/夜猫 flag 加分随
    // P3b 内容面接入——P3a 数据零引用 flag 的结局条件，checker 才不会红）。
    function experienceScore(state) {
      return clamp100(Object.keys(state.placesSeen || {}).length * 10);
    }
    function selfScore(state) {
      var n = 0;
      Object.keys(state.flags).forEach(function (f) {
        if (f.indexOf('ident_') === 0 || f.indexOf('candid_') === 0) n++;
      });
      var pen = Math.max(0, (state.peakStress || 0) - 70) * 0.5;
      return clamp100(50 + n * 10 - pen);
    }
    function selfrelianceScore(state) {
      var types = {}, segs = 0;
      state.history.forEach(function (h) {
        if (h.category === 'work') { segs++; types[h.activityId] = 1; }
      });
      return clamp100(state.resources.money / 3 +
        Object.keys(types).length * 15 + segs * 10);
    }
    function dims(state) {
      return {
        academic: academicScore(state),
        network: networkScore(state),
        experience: experienceScore(state),
        self: selfScore(state),
        selfreliance: selfrelianceScore(state)
      };
    }
    function specSize(ed) {
      return Object.keys(ed.cond || {}).length +
             Object.keys(ed.require || {}).length;
    }
    // P3c A2 收口（总账：main.js「endReason 通面留 P3b」+ R-P3a-β 尾注）：
    // 结局按 cond 是否声明 endReason 分为「中途结局」与「自然结局」两型，互不串门——
    // state.endReason 在场只走 endReason 型（等值命中），缺席只走其余型；
    // 两型各自无合法命中 ⇒ 内置兜底恒达（早结局专属文案属内容批次，机制先行）。
    function isEarly(ed) { return !!(ed.cond && ed.cond.endReason); }
    function appliesTo(ed, state) { return isEarly(ed) === !!state.endReason; }
    function matches(ed, d, state) {
      var cond = ed.cond || {};
      var ok = Object.keys(cond).every(function (dim) {
        var r = cond[dim] || {};
        if (dim === 'endReason') return String(state.endReason || '') === String(r.eq || '');
        if (r.min !== undefined && d[dim] < r.min) return false;
        if (r.max !== undefined && d[dim] > r.max) return false;
        return true;
      });
      if (ok && ed.require && ed.require.minFails !== undefined) {
        var f = G.exams && G.exams.failCount ? G.exams.failCount(state) : 0;
        if (f < ed.require.minFails) ok = false;
      }
      return ok;
    }
    function builtinFallback() {
      return { id: FALLBACK_ID, title: '什么都没发生的一学期',
               lines: ['一学期翻页，没有大事发生。',
                       '你把日历合上，日子还在继续。'] };
    }
    // 唯一硬性负面（spec §2.3「挂科≥2 ⇒ 覆盖」）：先扫 require.minFails 行，
    // 命中即返回（覆盖常规匹配）；否则具体优先（specSize 降序、同数保数据序）
    // 取第一个全满足者；空池/全不满足 ⇒ 内置兜底恒达，resolve 永不抛。
    // R-P3a-β：resolve 为纯查询不写 state；endingId 写入归 Task9 main 挂点。
    // P3c A2：minFails 硬闸与常规面都先过 appliesTo 型闸——中途定局（endReason）
    // 不被挂科警告类结局覆盖，自然定局不领 endReason 专属结局。零抽样纪律不变。
    function resolve(state, list) {
      var pool = list || (G.data && G.data.endings) || [];
      var d = dims(state);
      var fails = G.exams && G.exams.failCount ? G.exams.failCount(state) : 0;
      var hit = null, i;
      for (i = 0; i < pool.length; i++) {
        var ed = pool[i];
        if (ed.require && ed.require.minFails !== undefined &&
            appliesTo(ed, state) && fails >= ed.require.minFails) { hit = ed; break; }
      }
      if (!hit) {
        var sorted = pool.filter(function (ed) {
          return !(ed.require && ed.require.minFails !== undefined) && appliesTo(ed, state);
        }).sort(function (a, b) {
          var pa = a.priority || 0, pb = b.priority || 0;
          if (pb !== pa) return pb - pa;
          var sa = specSize(a), sb = specSize(b);
          if (sb !== sa) return sb - sa;
          return pool.indexOf(a) - pool.indexOf(b);   // 同具体度保数据序（决定论）
        });
        for (i = 0; i < sorted.length; i++)
          if (matches(sorted[i], d, state)) { hit = sorted[i]; break; }
      }
      if (!hit) hit = builtinFallback();
      return hit;
    }
    G.endings = { dims: dims, resolve: resolve, builtinFallback: builtinFallback,
                  DIM_KEYS: DIM_KEYS, FALLBACK_ID: FALLBACK_ID };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
