// js/audio.js — 音频深模块：素材缺位/无 AudioContext 时一律静默空实现，
// 绝不影响 byte-stable 复放与假 DOM 测试（零写 state、零 rngCounter、零 DOM）。
(function (root) {
  'use strict';
  var G = root.Game = root.Game || {};
  var SFX = { click: '', select: '', settle: '', page: '' };   // 键先钉死，值待素材
  var muted = false, curBgm = null, curBgs = null, sharedAc = null; // 模块私有，不落 state
  function getAc() {
    if (sharedAc) return sharedAc;
    if (!root.AudioContext && !root.webkitAudioContext) return null;
    try { sharedAc = new (root.AudioContext || root.webkitAudioContext)(); return sharedAc; }
    catch (e) { return null; }
  }
  // 零素材 WebAudio 合成音效：SFX[name] 为空时兜底发声，无 AudioContext 环境自动静默。
  function synth(name) {
    var ctx = getAc();
    if (!ctx) return;
    try {
      if (ctx.state === 'suspended' && ctx.resume) ctx.resume();
      var now = ctx.currentTime || 0;
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      if (name === 'click') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(640, now);
        osc.frequency.exponentialRampToValueAtTime(380, now + 0.045);
        gain.gain.setValueAtTime(0.05, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
        osc.start(now); osc.stop(now + 0.05);
      } else if (name === 'select') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(523, now);
        osc.frequency.exponentialRampToValueAtTime(698, now + 0.08);
        gain.gain.setValueAtTime(0.07, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
        osc.start(now); osc.stop(now + 0.095);
      } else if (name === 'settle') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(587, now);
        osc.frequency.setValueAtTime(880, now + 0.055);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        osc.start(now); osc.stop(now + 0.145);
      } else {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(340, now);
        osc.frequency.exponentialRampToValueAtTime(480, now + 0.065);
        gain.gain.setValueAtTime(0.04, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
        osc.start(now); osc.stop(now + 0.075);
      }
    } catch (e) {}
  }
  function sfx(name) {
    if (muted) return;
    // I1：只认自有属性——'constructor'/'toString' 等原型键会取到 Object.prototype 上的
    // 函数（truthy），绕过空值守卫落到 new Audio(函数) 发废请求；故用 hasOwnProperty + typeof 双闸。
    var has = Object.prototype.hasOwnProperty.call(SFX, name);
    var src = has ? SFX[name] : '';
    if (!has) return;
    if (typeof src !== 'string' || !src) { synth(name); return; }
    try {
      if (root.Audio) {
        var el = new root.Audio(src); el.volume = 0.5;
        // I2：play() 返 Promise，自动播放策略下 NotAllowedError 是异步拒绝，try/catch 抓不到，
        // 补 .catch 吞掉（无 Promise 实现的假 DOM 下 p 为 undefined，短路即跳过）。
        var p = el.play(); if (p && p.catch) p.catch(function () {});
      }
    } catch (e) {}
  }
  // I3：bgm/bgs 只记录意图、不分支 muted——muted 只该闸实际输出（当前无任何输出）。
  // 旧 bgm 在 muted 时置 null 会丢失意图，取消静音无从恢复；bgs 本就不看 muted，二者现语义对齐。
  function bgm(id, opts) { curBgm = id || null; }
  function bgs(id, opts) { curBgs = id || null; }
  function mute(flag) { muted = !!flag; }
  // polish-loop §2 单句配音钩子：配音键 → 素材路径读 data/config.js 的 AUDIO.voice（填表即用）。
  // 表缺/键未配/值为空/无 Audio/已静音 ⇒ 完全静默且不发起请求（口径同 sfx）。
  // 「哪一句该发哪个音」由呈现层逐句决定（ui.js 的 scene.voices），本模块只认键不认句。
  function voice(key) {
    if (muted || !key) return;
    var c = (G.data && G.data.config) || {};
    var t = c.AUDIO && c.AUDIO.voice ? c.AUDIO.voice : {};
    var src = Object.prototype.hasOwnProperty.call(t, key) ? t[key] : '';
    if (typeof src !== 'string' || !src) return;
    try {
      if (root.Audio) {
        var el = new root.Audio(src); el.volume = 0.9;
        var p = el.play(); if (p && p.catch) p.catch(function () {});
      }
    } catch (e) {}
  }
  G.audio = { sfx: sfx, bgm: bgm, bgs: bgs, mute: mute, SFX: SFX, voice: voice };
})(typeof window !== 'undefined' ? window : globalThis);
