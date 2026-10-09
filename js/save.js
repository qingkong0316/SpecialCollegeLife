// js/save.js — localStorage 存档:版本键 ucls:save:v1 + {version, state} 包裹(D-P2-10)
// byte-stable 契约:序列化不写任何时钟字段(savedAt 等),同 state 两次 stringify 逐字节一致。
// 软失败契约:存储缺席(vm/隐私模式)→ save/auto 返回 false、load 返回 null、clear/has noop,均不抛;
// 存储在场但抛错(配额满/SecurityError)同样整体兜底:save→false、load→null、has→false、clear→noop。
// 读档面(M-4):load 原样返回 obj.state——endReason 仅 endGame 后置,消费方不得假定键存在。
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
    function load() {
      var raw;
      try {
        var s = store();
        if (!s) return null;
        raw = s.getItem(key());
      } catch (e) { return null; }
      if (!raw) return null;
      var obj;
      try { obj = JSON.parse(raw); } catch (e) { return null; }
      if (!obj || obj.version !== G.data.config.SAVE_VERSION) return null;
      return obj.state;
    }
    function has() {
      try { var s = store(); return !!(s && s.getItem(key())); } catch (e) { return false; }
    }
    function clear() {
      try { var s = store(); if (s) s.removeItem(key()); } catch (e) { /* noop */ }
    }
    G.save = { save: save, load: load, has: has, clear: clear, auto: save };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
