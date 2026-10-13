// js/dialogue.js — 台词机内核:打字机队列/整句/推进/快进/backlog(DOM-free)
(function (root) {
  'use strict';
  var sess = null;   // { lines, li, pos, speed, instant, finished, paused }
  var log = [];      // 会话级回看缓冲
  var PAUSE = '，。！？、；：,.!?;:';  // 句读:吐完后空转一拍,节奏去机械感(全角+半角双覆盖)

  function backlogMax() { return root.Game.data.config.BACKLOG_MAX; }

  function start(lines, opts) {
    opts = opts || {};
    var speed = typeof opts.speed === 'number' ? opts.speed : 1;
    sess = { lines: lines.slice(), li: 0, pos: 0, speed: speed,
             instant: !!opts.read || speed === 0,
             finished: lines.length === 0, paused: false };
    if (sess.instant && lines.length) sess.pos = lines[0].length;
    return current();
  }
  function tick() {
    if (!sess || sess.instant || sess.finished) return current();
    if (sess.paused) { sess.paused = false; return current(); }
    var t = sess.lines[sess.li];
    sess.pos = Math.min(t.length, sess.pos + sess.speed);
    if (PAUSE.indexOf(t.charAt(sess.pos - 1)) >= 0) sess.paused = true;
    return current();
  }
  function skip() {
    if (sess && !sess.finished) sess.pos = sess.lines[sess.li].length;
    return current();
  }
  function advance() {
    if (!sess || sess.finished) return null;
    var t = sess.lines[sess.li];
    if (!sess.instant && sess.pos < t.length) { sess.pos = t.length; return current(); }
    pushBacklog(t);
    sess.li += 1; sess.pos = 0; sess.paused = false;
    if (sess.li >= sess.lines.length) sess.finished = true;
    else if (sess.instant) sess.pos = sess.lines[sess.li].length;
    return current();
  }
  function pushBacklog(t) { log.push(t); if (log.length > backlogMax()) log.shift(); }
  function current() {
    if (!sess || sess.finished) return null;
    var t = sess.lines[sess.li];
    return { text: t, revealed: sess.pos, typing: sess.pos < t.length,
             lineIndex: sess.li, total: sess.lines.length };
  }
  function done() { return !sess || sess.finished; }
  function backlog() { return log.slice(); }
  function markRead(state, id) { if (id) state.readNodes[id] = true; }

  root.Game = root.Game || {};
  root.Game.dialogue = { start: start, tick: tick, advance: advance, skip: skip,
                         current: current, done: done, backlog: backlog, markRead: markRead };
})(typeof globalThis !== 'undefined' ? globalThis : this);
