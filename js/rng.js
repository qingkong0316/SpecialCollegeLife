// js/rng.js
(function (root) {
  'use strict';
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function create(seed) {
    var s = seed >>> 0;
    var next = mulberry32(s);
    return {
      seed: s,
      next: next,
      int: function (lo, hi) { return lo + Math.floor(next() * (hi - lo + 1)); },
      chance: function (p) { return next() < p; },
      pick: function (arr) { return arr[Math.floor(next() * arr.length)]; }
    };
  }
  root.Game = root.Game || {};
  root.Game.rng = { create: create };
})(typeof globalThis !== 'undefined' ? globalThis : this);
