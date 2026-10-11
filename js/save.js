// js/save.js — localStorage 存档:版本键 ucls:save:v1 + {version, state} 包裹(D-P2-10)
// byte-stable 契约:序列化不写任何时钟字段(savedAt 等),同 state 两次 stringify 逐字节一致。
// 软失败契约:存储缺席(vm/隐私模式)→ save/auto 返回 false、load 返回 null、clear/has noop,均不抛;
// 存储在场但抛错(配额满/SecurityError)同样整体兜底:save→false、load→null、has→false、clear→noop。
// 读档面(P3c A1 收口,取代 D-P3a 的 M-4「原样返回 obj.state」通面):load 经 sanitize——
// 拒绝路径(整单 null):JSON 损坏 / 版本不符 / state 非纯对象 / seed 非整数 / 任一 baseline
// 字段或 resources/attrs 子键形状损坏(修形状=替玩家改人生,不可静默);
// 补默认路径:baseline 有而档无的字段,以同 seed createInitialState 的初值深拷贝补上
// (在档字段原位保留、只尾追缺键 ⇒ 完好档 stringify 逐字节不变,同 seed 复放语义不动)。
// endReason 仅 endGame 后置,消费方仍不得假定键存在;load 永不抛(抛错面全转拒绝)。
(function (root) {
  'use strict';
  function boot() {
    var G = root.Game;
    function key() { return G.data.config.SAVE_KEY; }
    function store() { return root.localStorage || null; }
    function save(state) {
      try {
        var s = store();
        if (!s) return false;
        s.setItem(key(), JSON.stringify({ version: G.data.config.SAVE_VERSION,
                                         state: state }));
        return true;
      } catch (e) { return false; }
    }
    function shapeOf(v) {
      if (Array.isArray(v)) return 'array';
      if (v === null) return 'null';
      return typeof v;
    }
    function clonePlain(v) { return JSON.parse(JSON.stringify(v)); }
    // 子键面:compound 字段(resources/attrs)逐子键判形状。只判 baseline 声明的子键:
    // 缺则补初值(深拷贝)、形状不符即拒。不递归更深(契约字段均两级)。
    function sanitizeSub(st, base, parent, out) {
      var keys = Object.keys(base);
      for (var i = 0; i < keys.length; i++) {
        var k = keys[i];
        if (!(k in st)) { st[k] = clonePlain(base[k]); continue; }
        if (shapeOf(st[k]) !== shapeOf(base[k])) { out.reason = 'bad-shape:' + parent + '.' + k; return false; }
      }
      return true;
    }
    // sanitize:merge 防御唯一裁决点。返回 {ok, state} 或 {ok:false, reason}(dev 审计面)。
    // 纯函数纪律:零 rng、零时钟;createInitialState 走档内 seed ⇒ 补默认不引入新状态分叉。
    function sanitize(obj) {
      var out = { ok: false, reason: '' };
      if (!obj || typeof obj !== 'object' || Array.isArray(obj)) { out.reason = 'corrupt'; return out; }
      if (obj.version !== G.data.config.SAVE_VERSION) { out.reason = 'version'; return out; }
      var st = obj.state;
      if (!st || typeof st !== 'object' || Array.isArray(st)) { out.reason = 'no-state'; return out; }
      if (!G.state) { out.reason = 'no-state-module'; return out; }
      if (typeof st.seed !== 'number' || !Number.isInteger(st.seed)) { out.reason = 'bad-seed'; return out; }
      var base = G.state.createInitialState(st.seed >>> 0);
      var keys = Object.keys(base);
      for (var i = 0; i < keys.length; i++) {
        var k = keys[i];
        if (!(k in st)) { st[k] = clonePlain(base[k]); continue; }
        if (shapeOf(st[k]) !== shapeOf(base[k])) { out.reason = 'bad-shape:' + k; return out; }
      }
      if (!sanitizeSub(st.resources, base.resources, 'resources', out)) return out;
      if (!sanitizeSub(st.attrs, base.attrs, 'attrs', out)) return out;
      return { ok: true, state: st, reason: '' };
    }
    // loadWithStatus:拒绝原因的可审计面(测试/dev 面板用;load 是其 null 投影)。
    function loadWithStatus() {
      var raw;
      try {
        var s = store();
        if (!s) return { ok: false, reason: 'no-store', state: null };
        raw = s.getItem(key());
      } catch (e) { return { ok: false, reason: 'read-error', state: null }; }
      if (!raw) return { ok: false, reason: 'empty', state: null };
      var obj;
      try { obj = JSON.parse(raw); } catch (e) { return { ok: false, reason: 'corrupt', state: null }; }
      var r = sanitize(obj);
      if (r.ok) return { ok: true, reason: '', state: r.state };
      return { ok: false, reason: r.reason, state: null };
    }
    function load() { return loadWithStatus().state; }
    function has() {
      try { var s = store(); return !!(s && s.getItem(key())); } catch (e) { return false; }
    }
    function clear() {
      try { var s = store(); if (s) s.removeItem(key()); } catch (e) { /* noop */ }
    }
    G.save = { save: save, load: load, loadWithStatus: loadWithStatus,
               has: has, clear: clear, auto: save };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
