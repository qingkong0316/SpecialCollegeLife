// tests/dialogue.test.js
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

function loadGame() {
  const c = H.makeContext();
  ['data/config.js','data/courses.js','data/locations.js','data/activities.js',
   'data/events/scripted.js','js/state.js','js/rng.js','js/clock.js','js/content.js',
   'js/schedule.js','js/map.js','js/economy.js','js/fatigue.js','js/activities.js',
   'js/dialogue.js'].forEach(f => H.load(c, f));
  return c;
}
// 把当前会话全部放完,返回点击次数
function drain(c) {
  let n = 0;
  while (!c.Game.dialogue.done() && n < 500) { c.Game.dialogue.advance(); n++; }
  return n;
}

test('dialogue: start 后第一句逐字,tick 按 speed 推进', () => {
  const c = loadGame();
  const cur = c.Game.dialogue.start(['ABCDEFGH'], { speed: 3 });
  assert.strictEqual(cur.revealed, 0);
  assert.strictEqual(cur.typing, true);
  c.Game.dialogue.tick();
  assert.strictEqual(c.Game.dialogue.current().revealed, 3);
  c.Game.dialogue.tick();
  assert.strictEqual(c.Game.dialogue.current().revealed, 6);
});

test('dialogue: skip 补全整句;advance 未完句先补全、完句切下一行', () => {
  const c = loadGame();
  c.Game.dialogue.start(['一二三', '四五六'], { speed: 1 });
  c.Game.dialogue.tick();                       // 露 1 字
  c.Game.dialogue.skip();
  assert.strictEqual(c.Game.dialogue.current().typing, false);
  c.Game.dialogue.advance();                    // 完句 → 切第二行
  assert.strictEqual(c.Game.dialogue.current().lineIndex, 1);
  assert.strictEqual(c.Game.dialogue.current().revealed, 0);
});

test('dialogue: 全部放完 done 为 true,current 为 null', () => {
  const c = loadGame();
  c.Game.dialogue.start(['甲', '乙'], { speed: 100 });
  const n = drain(c);
  assert.ok(c.Game.dialogue.done());
  assert.strictEqual(c.Game.dialogue.current(), null);
});

test('dialogue: read 模式整句即出,每行一次点击', () => {
  const c = loadGame();
  c.Game.dialogue.start(['第一句', '第二句'], { speed: 1, read: true });
  assert.strictEqual(c.Game.dialogue.current().typing, false);
  assert.strictEqual(drain(c), 2);              // instant: 两次点击放完两行
});

test('dialogue: speed 0(off)等同 instant', () => {
  const c = loadGame();
  c.Game.dialogue.start(['一', '二', '三'], { speed: 0 });
  assert.strictEqual(c.Game.dialogue.current().typing, false);
});

test('dialogue: backlog 记录放完的行,超 BACKLOG_MAX 丢最旧', () => {
  const c = loadGame();
  c.Game.dialogue.start(['A', 'B', 'C'], { speed: 0 });
  drain(c);
  // 跨 realm 惯例:vm 沙箱数组原型与宿主不同,deepStrictEqual 前先 JSON round-trip
  assert.deepStrictEqual(JSON.parse(JSON.stringify(c.Game.dialogue.backlog())), ['A', 'B', 'C']);
  const many = [];
  for (let i = 0; i < 250; i++) many.push('L' + i);
  c.Game.dialogue.start(many, { speed: 0 });
  drain(c);
  const bl = c.Game.dialogue.backlog();
  assert.strictEqual(bl.length, 200);
  assert.strictEqual(bl[0], 'L50');             // 旧 50 条被挤掉(3 条 + 250 − 200 = 53 → 剩 200)
  assert.strictEqual(bl[bl.length - 1], 'L249');
});

test('dialogue: markRead 写进 state.readNodes,纯 JSON', () => {
  const c = loadGame();
  const s = c.Game.state.createInitialState(1);
  c.Game.dialogue.markRead(s, 'sc-007');
  c.Game.dialogue.markRead(s, null);
  assert.strictEqual(s.readNodes['sc-007'], true);
  assert.strictEqual(s.readNodes['nope'], undefined);
  JSON.parse(JSON.stringify(s));
});

test('dialogue: 吐完句读后停一拍再续(Issue 11,单次暂停不死锁)', () => {
  const c = loadGame();
  c.Game.dialogue.start(['你好，世界'], { speed: 1 }); // 索引 0你 1好 2， 3世 4界
  c.Game.dialogue.tick();   // pos1 '你'
  c.Game.dialogue.tick();   // pos2 '好'
  c.Game.dialogue.tick();   // pos3 '，'(刚吐完标点→置 paused)
  assert.strictEqual(c.Game.dialogue.current().revealed, 3);
  c.Game.dialogue.tick();   // paused → 空转一拍,pos 仍 3
  assert.strictEqual(c.Game.dialogue.current().revealed, 3, '标点后应停一拍不推进');
  c.Game.dialogue.tick();   // 复位后续推 pos4 '世'
  assert.strictEqual(c.Game.dialogue.current().revealed, 4, '停完一拍应恢复推进');
});

test('dialogue: 半角逗号同样停一拍(Issue 11 扩集)', () => {
  const c = loadGame();
  c.Game.dialogue.start(['a,b'], { speed: 1 }); // 0a 1, 2b
  c.Game.dialogue.tick(); // pos1 a
  c.Game.dialogue.tick(); // pos2 ','(半角逗号,置 paused)
  assert.strictEqual(c.Game.dialogue.current().revealed, 2);
  c.Game.dialogue.tick(); // paused 空转
  assert.strictEqual(c.Game.dialogue.current().revealed, 2, '半角逗号应同样触发停拍');
  c.Game.dialogue.tick(); // 续 pos3 b
  assert.strictEqual(c.Game.dialogue.current().revealed, 3);
});

test('dialogue: 含半角标点串不死锁,最终放完 done', () => {
  const c = loadGame();
  c.Game.dialogue.start(['周一,周二.周三!'], { speed: 1 });
  let guard = 0;
  while (!c.Game.dialogue.done() && guard++ < 500) {
    c.Game.dialogue.advance();   // 走 advance 路径直接放完(打字机 tick 已在上一钉验)
  }
  assert.ok(c.Game.dialogue.done(), '应能放完不死锁');
  assert.ok(guard < 10, '应在合理拍数内放完,无卡死');
});

module.exports = { cases };
