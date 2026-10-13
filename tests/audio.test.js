// tests/audio.test.js — C1 音频深模块缝：只钉「接口齐全」+「无素材/无 AudioContext 全静默不抛」
// C2 追加：ui.js 每个 Game.audio 调用点的存在性守卫源面静态钉（漏守卫即红，护假 DOM/复放钉）。
'use strict';
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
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

// ---- C2：ui.js 音频钩子存在性守卫钉（源面静态锁，护假 DOM/byte-stable 复放全量既有钉）----
// 关键事实：tests/ui-smoke.test.js 的 UI_FILES 与各复放测试的装载清单都不含 js/audio.js，
// 即那些测试里 Game.audio 恒为 undefined。ui.js 每个调用点必须写成 if (G.audio) 才 no-op；
// 漏一处守卫，btn() 一点即抛 Cannot read property 'sfx' of undefined，既有 458 钉炸一片。
// 本钉逐行扫 ui.js 源码：命中 audio.(sfx|bgm|bgs|mute)( 的行，须在本行或紧邻上文含守卫。
test('audio: ui.js 每个 Game.audio 调用点都被存在性守卫包裹(缺席即 no-op,护复放)', () => {
  const ui = fs.readFileSync(path.join(H.ROOT, 'js/ui.js'), 'utf8').split('\n');
  let found = 0;
  ui.forEach((ln, i) => {
    if (/audio\.(sfx|bgm|bgs|mute)\(/.test(ln)) {
      found++;
      const around = ui.slice(Math.max(0, i - 1), i + 1).join('\n');
      assert.ok(/if\s*\(\s*(G|root\.Game|Game)\.audio\s*\)/.test(around),
        '第 ' + (i + 1) + ' 行 audio 调用未被存在性守卫包裹：' + ln.trim());
    }
  });
  // 扫描须真有命中：钉住「四处钩子在场」（btn click / choose select / buildFlash settle /
  // paintStage bgm），钩子被整段删掉或改写成本正则扫不到的形态时本钉不会空转发绿。
  assert.ok(found >= 4, 'ui.js 应至少含四处 audio 钩子调用点，实得 ' + found + ' 处');
});

module.exports = { cases };
