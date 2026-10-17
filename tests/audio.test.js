// tests/audio.test.js — C1 音频深模块缝：只钉「接口齐全」+「无素材/无 AudioContext 全静默不抛」
// C2 追加：ui.js 每个 Game.audio 调用点的存在性守卫源面静态钉（漏守卫即红，护假 DOM/复放钉）。
'use strict';
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

test('audio: Game.audio 接口齐全(sfx/bgm/bgs/mute/SFX + 单句配音缝)', () => {
  const c = H.makeContext();
  H.load(c, 'js/audio.js');
  const a = c.Game.audio;
  assert.ok(a && typeof a.sfx === 'function' && typeof a.bgm === 'function'
    && typeof a.bgs === 'function' && typeof a.mute === 'function'
    && a.SFX && typeof a.SFX === 'object', '接口不全');
  // polish-loop §2 配音钩子面：audio.voice(key) 在场（「哪一句发哪个音」由 ui.js 逐句决定）
  assert.ok(typeof a.voice === 'function', '配音钩子面不全');
  // SFX 钩子面形状：四键先钉死（值待素材，故不钉值，只钉「是字符串」，素材到位后不红）
  assert.deepStrictEqual(Object.keys(a.SFX).sort(), ['click', 'page', 'select', 'settle']);
  Object.keys(a.SFX).forEach(k => assert.strictEqual(typeof a.SFX[k], 'string'));
});

test('audio: 无素材/无 AudioContext 时 sfx/bgm/bgs/mute/voice 全静默不抛（vm ctx 无 window/Audio）', () => {
  const c = H.makeContext();
  H.load(c, 'js/audio.js');
  const a = c.Game.audio;
  assert.doesNotThrow(() => a.sfx('click'));    // SFX.click='' → 空表静默
  assert.doesNotThrow(() => a.sfx('unknown'));  // 未注册键亦静默
  assert.doesNotThrow(() => a.bgm('x'));
  assert.doesNotThrow(() => a.bgs('y'));
  assert.doesNotThrow(() => a.mute(true));
  assert.doesNotThrow(() => a.mute(false));
  // 配音面在「config 缺席」（本清单不载 data/config.js）时同样须静默不抛
  assert.doesNotThrow(() => a.voice('v-any'));
});

test('audio: config.AUDIO.voice 表接上素材即真发请求（填表即用面），未配键/静音不发', () => {
  const c = H.makeContext();
  H.load(c, 'data/config.js');
  H.load(c, 'js/audio.js');
  const reqs = [];
  c.Audio = function (src) { this.play = function () { reqs.push(src); return { catch: function () {} }; }; };
  c.Game.data.config.AUDIO.voice = { 'v-test': 'assets/audio/voice/test.mp3' };
  c.Game.audio.voice('v-test');
  assert.deepStrictEqual(reqs, ['assets/audio/voice/test.mp3'],
    '表里有键就须按该路径发请求（读错表位/键名拼错会在此现形，而非静默丢声）');
  reqs.length = 0;
  c.Game.audio.voice('v-absent');                                   // 表里没这键
  c.Game.audio.mute(true); c.Game.audio.voice('v-test'); c.Game.audio.mute(false);
  assert.deepStrictEqual(reqs, [], '未配键与静音态都不得发起请求');
});

// 审后 Minor：「键已登记但值留空」是填表工作流的**常态**（先占键名、素材后到），
// 这条支路必须也静默不抛——否则玩家一登记空串就 new Audio('') 发一条废请求。
test('audio: voice 键已登记但值为空串 ⇒ 静默不抛、不发请求（填表占位常态）', () => {
  const c = H.makeContext();
  H.load(c, 'data/config.js');
  H.load(c, 'js/audio.js');
  const reqs = [];
  c.Audio = function (src) { this.play = function () { reqs.push(src); return { catch: function () {} }; }; };
  c.Game.data.config.AUDIO.voice = { 'v-blank': '', 'v-null': null, 'v-num': 42 };
  assert.doesNotThrow(() => c.Game.audio.voice('v-blank'));
  assert.doesNotThrow(() => c.Game.audio.voice('v-null'));
  assert.doesNotThrow(() => c.Game.audio.voice('v-num'));   // 非字符串值同样不得落到 new Audio
  assert.deepStrictEqual(reqs, [], '空串/null/非字符串三形都不得发起请求');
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
    if (/audio\.(sfx|bgm|bgs|mute|voice)\(/.test(ln)) {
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

// ---- P3e-final I-2：audio 缝的「生产路径」零覆盖面 ----
// C1/C2 三条既有钉只锁了两件事：① 模块接口齐全 + 无素材/无 AudioContext 全静默不抛；
// ② ui.js 每个调用点带存在性守卫。但守卫把「audio 缺席」做成恒 no-op，而**所有**假 DOM
// 与复放钉的装载清单里都没有 js/audio.js，于是留下两处裸奔面：
//   ① 删掉 index.html 那一行 <script src="js/audio.js">（或把它挪到 ui.js 之后）→
//      生产里 Game.audio 恒 undefined，全站音效静默归零，465 条钉一条不红；
//   ② ui 侧把键名拼错（sfx('clik')）→ audio.js 的 hasOwnProperty 闸视作未配素材静默丢掉，
//      同样零红（守卫面与素材面都"正确"，玩家永远听不到那一声）。
// 本波补两条：接线源面钉锁 ①，「audio 在场即真调」行为钉锁 ②。
test('audio: index.html 接线钉——audio.js 在装载清单里且先于 ui.js(P3e-final I-2)', () => {
  const html = fs.readFileSync(path.join(H.ROOT, 'index.html'), 'utf8');
  const a = html.indexOf('<script src="js/audio.js">');
  const u = html.indexOf('<script src="js/ui.js">');
  assert.ok(a >= 0,
    'index.html 缺 <script src="js/audio.js">（删这行即生产音效静默归零而全测试仍绿）');
  assert.ok(u >= 0, 'index.html 缺 <script src="js/ui.js">');
  assert.ok(a < u,
    'audio.js 须**先于** ui.js 装载（ui 侧走 Game.audio 存在性守卫，晚装载=首屏钩子空窗）');
});

test('audio: ui 钩子在 audio 在场时真调且键名拼写正确(非恒 no-op,P3e-final I-2)', () => {
  // 装载清单复用 ui-smoke 的 UI_FILES 单一真源（防两处抄写走样），只外挂 js/audio.js；
  // ui-smoke 的 mountUI 把 extraFiles 插在 js/ui.js **之前**，与 index.html 生产口径一致。
  const smoke = require('./ui-smoke.test.js');
  const dom = require('./fake-dom');
  const m = smoke.mountUI({ extraFiles: ['js/audio.js'] });
  const c = m.c, ui = m.doc, s = m.api.state;
  assert.ok(c.Game.audio, '前置：Game.audio 须已装载（extraFiles 未生效则本钉退化成 no-op 面）');
  assert.ok(smoke.UI_FILES.indexOf('js/audio.js') < 0,
    'UI_FILES 基线清单不应含 audio.js（含了则复放/假 DOM 钉全被拖进音频面）');
  const KEYS = Object.keys(c.Game.audio.SFX);
  const real = { sfx: c.Game.audio.sfx, bgm: c.Game.audio.bgm };
  const sfxCalls = [], bgmCalls = [];
  // 记录器：① 收调用名；② 仍转调原实现——真 audio.js 代码路径同轮走一遍，它若抛会以
  // walkErr 现形（即「调 sfx/bgm 不抛」这条断言）。键名拼写校验放在走查**之后**，
  // 免得断言异常被走查的 try 吞掉、把「click 拼成 clik」这种真因报成「调用面抛了」。
  c.Game.audio.sfx = function (name) { sfxCalls.push(name); real.sfx(name); };
  c.Game.audio.bgm = function (id) { bgmCalls.push(id); real.bgm(id); };
  // 「点钮 → 进 scene 选项 → 推进」生产走查（与 ui-smoke 事件插播钉同一状态形制）
  s.courses = []; s.location = 'dorm'; s.week = 2; s.day = 7; s.slot = 3;   // golden: sc-001
  s.flags.ui.speed = 'off';
  const drain = () => {
    let guard = 0;
    while (!c.Game.dialogue.done() && guard++ < 400) {
      const b = dom.findButton(ui, '下一句') || dom.findButton(ui, '补全整句');
      if (!b) break;                                 // 缺席由后面的结果断言点名，不在此抛
      b.click();
    }
  };
  const walkErr = (function () {
    try {
      dom.findButton(ui, '推进本段').click();        // btn() 包装器 → sfx('click')；paintStage → bgm
      drain();
      dom.findButton(ui, '点杯奶茶压一压').click();  // choose() → sfx('click') + sfx('select')
      drain();                                       // reply 放完 → buildFlash → sfx('settle')
      return null;
    } catch (e) { return e; }
  })();
  assert.strictEqual(walkErr, null,
    'audio 在场时「点钮→选项→推进」调用面不得抛：' + (walkErr && walkErr.message));
  const typo = sfxCalls.filter(n => KEYS.indexOf(n) < 0);
  assert.deepStrictEqual(typo, [],
    'ui 侧 sfx 键名不在 audio.SFX 表内（拼写错即被 audio.js hasOwnProperty 闸静默丢弃，' +
    '生产永远听不到而其余钉一条不红）：' + typo.join(','));
  assert.ok(sfxCalls.indexOf('click') >= 0,
    '至少记录到 click（守卫在 audio 在场时确实真调，非恒 no-op），实得 ' + JSON.stringify(sfxCalls));
  assert.ok(sfxCalls.indexOf('select') >= 0,
    '选项按下须报 select，实得 ' + JSON.stringify(sfxCalls));
  assert.ok(sfxCalls.indexOf('settle') >= 0,
    '结算差分算完须报 settle，实得 ' + JSON.stringify(sfxCalls));
  assert.ok(bgmCalls.length >= 1 && /^bg-/.test(bgmCalls[0]),
    '进场景须按 LOC_BG/scene.bg 同键报 bgm，实得 ' + JSON.stringify(bgmCalls));
});

module.exports = { cases };
