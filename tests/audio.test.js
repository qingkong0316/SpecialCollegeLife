// tests/audio.test.js — C1 音频深模块缝：只钉「接口齐全」+「无素材/无 AudioContext 全静默不抛」
// 缺席守卫（ui.js 未载 audio.js 亦不抛）属 C2 埋钩子后的活，此处不写。
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

test('audio: Game.audio 接口齐全(sfx/bgm/bgs/mute/SFX)', () => {
  const c = H.makeContext();
  H.load(c, 'js/audio.js');
  const a = c.Game.audio;
  assert.ok(a && typeof a.sfx === 'function' && typeof a.bgm === 'function'
    && typeof a.bgs === 'function' && typeof a.mute === 'function'
    && a.SFX && typeof a.SFX === 'object', '接口不全');
  // SFX 钩子面形状：四键先钉死（值待素材，故不钉值，只钉「是字符串」，素材到位后不红）
  assert.deepStrictEqual(Object.keys(a.SFX).sort(), ['click', 'page', 'select', 'settle']);
  Object.keys(a.SFX).forEach(k => assert.strictEqual(typeof a.SFX[k], 'string'));
});

test('audio: 无素材/无 AudioContext 时 sfx/bgm/bgs/mute 全静默不抛（vm ctx 无 window/Audio）', () => {
  const c = H.makeContext();
  H.load(c, 'js/audio.js');
  const a = c.Game.audio;
  assert.doesNotThrow(() => a.sfx('click'));    // SFX.click='' → 空表静默
  assert.doesNotThrow(() => a.sfx('unknown'));  // 未注册键亦静默
  assert.doesNotThrow(() => a.bgm('x'));
  assert.doesNotThrow(() => a.bgs('y'));
  assert.doesNotThrow(() => a.mute(true));
  assert.doesNotThrow(() => a.mute(false));
});

module.exports = { cases };
