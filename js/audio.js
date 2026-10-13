// js/audio.js — 音频深模块：素材缺位/无 AudioContext 时一律静默空实现，
// 绝不影响 byte-stable 复放与假 DOM 测试（零写 state、零 rngCounter、零 DOM）。
(function (root) {
  'use strict';
  var G = root.Game = root.Game || {};
  var SFX = { click: '', select: '', settle: '', page: '' };   // 键先钉死，值待素材
  var muted = false, curBgm = null, curBgs = null;             // 模块私有，不落 state
  // WebAudio 上下文惰性获取：环境不支持或创建失败都返回 null，调用方自行静默。
  // 当前 SFX 值全为空串、sfx 早退，此缝留给素材真正接入时（届时 ac() 才有命中）。
  function ac() {
    if (!root.AudioContext && !root.webkitAudioContext) return null;
    try { return new (root.AudioContext || root.webkitAudioContext)(); }
    catch (e) { return null; }
  }
  function sfx(name) {
    if (muted) return;
    var src = SFX[name];
    if (!src) return;                                    // 素材未配 → 完全静默
    try {
      if (root.Audio) { var el = new root.Audio(src); el.volume = 0.5; el.play(); }
    } catch (e) {}
  }
  function bgm(id, opts) { if (muted) { curBgm = null; return; } curBgm = id || null; }
  function bgs(id, opts) { curBgs = id || null; }
  function mute(flag) { muted = !!flag; }
  G.audio = { sfx: sfx, bgm: bgm, bgs: bgs, mute: mute, SFX: SFX };
})(typeof window !== 'undefined' ? window : globalThis);
