// js/content.js — 内容索引缓存失效广播：数据热替换(P2 checker/hot-swap)前置钩子
(function (root) {
  'use strict';
  var resetters = [];
  function register(fn) { resetters.push(fn); }
  function invalidate() {
    for (var i = 0; i < resetters.length; i++) resetters[i]();
  }
  root.Game = root.Game || {};
  root.Game.content = { register: register, invalidate: invalidate };
  root.Game.invalidateContent = invalidate;
})(typeof globalThis !== 'undefined' ? globalThis : this);
