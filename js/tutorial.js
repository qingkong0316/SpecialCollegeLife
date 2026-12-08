// js/tutorial.js — P3c D2 引导层状态机（B2 mini-spec §2/§3/§4）
// 职责边界（深模块）：只管「第几步 / 是否跳过 / 持久化 / 补位跳号」四件事，不碰 DOM。
// 呈现面（挖孔高亮 + 气泡文案 + 继续钮）在 ui.js 的 tutorial 段。
//
// 三条铁律落点：
// - 与 save v2 彻底解耦：只读写 `ucls:tutorial` 这一个 localStorage 键，绝不入 state/存档
//   （引导是「玩家学会没有」的事实，不是世界状态——入档即污染 byte-stable 复放面）。
// - 零抽样：不接随机源、不动抽样计数面（四入口铁律自然成立）。
// - localStorage 缺席（无痕环境/旧宿主）＝软失败：全程不抛，状态视作「已跳过」，零打扰。
(function (root) {
  'use strict';
  root.Game = root.Game || {};

  function cfg() { return root.Game.data.tutorial; }

  function ls() { return root.localStorage; }

  // 值域：整数步号 1..N / 'done'（看完）/ 'off'（跳过，永不再触发）/ null（无记录＝首启）
  function read() {
    try {
      var store = ls();
      if (!store || !store.getItem) return cfg().LS_OFF;
      var raw = store.getItem(cfg().LS_KEY);
      if (raw === null || raw === undefined) return null;
      if (raw === cfg().LS_DONE || raw === cfg().LS_OFF) return raw;
      var n = Number(raw);
      return (n >= 1 && n <= cfg().STEPS.length && Math.floor(n) === n) ? n : null;
    } catch (e) { return cfg().LS_OFF; }
  }

  function write(v) {
    try {
      var store = ls();
      if (!store || !store.setItem) return;          // 无痕环境静默失败（不抛即合规）
      store.setItem(cfg().LS_KEY, String(v));
    } catch (e) { /* 存储不可用：静默跳过 */ }
  }

  // 「重看引导」入口用：清记录回到首启态（不写 off——off 是玩家明确跳过，语义不同）
  function reset() {
    try {
      var store = ls();
      if (store && store.removeItem) store.removeItem(cfg().LS_KEY);
    } catch (e) { /* noop */ }
  }

  function total() { return cfg().STEPS.length; }

  function step(n) {
    if (typeof n !== 'number' || n < 1 || n > total()) return null;
    return cfg().STEPS[n - 1];
  }

  // 推进：末步之后写 done；非数字态（'done'/'off'/null）原样返回
  function advance(n) {
    if (typeof n !== 'number') return n;
    return n >= total() ? cfg().LS_DONE : n + 1;
  }

  // 补位可跳号（B2 §3）：呈现相与步骤锚点所属相不符的步「不回滚不补弹」——整段越过并
  // 同步落盘。老档直接进 plan 时，enroll 三步就是这么跳掉的。
  function syncPhase(n, phase) {
    if (typeof n !== 'number') return n;
    var s = step(n);
    while (s && s.phase !== phase) {
      if (n >= total()) return cfg().LS_DONE;
      n++;
      s = step(n);
    }
    return s ? n : cfg().LS_DONE;
  }

  root.Game.tutorial = {
    read: read, write: write, reset: reset, total: total,
    step: step, advance: advance, syncPhase: syncPhase
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
