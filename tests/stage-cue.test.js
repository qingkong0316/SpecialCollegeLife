// tests/stage-cue.test.js — polish-loop §2 演出调度缝：scene.cams 逐句镜头推拉 + 单句配音/重播钩子
// 口径：两张表都跟台词同下标（数据面填表）；不填 ⇒ 现状逐字不变（默认中性钉在倒数第二条）。
'use strict';
const assert = require('node:assert');
const dom = require('./fake-dom');
const smoke = require('./ui-smoke.test.js');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

function mountWithAudio() {
  const m = smoke.mountUI({ extraFiles: ['js/audio.js'], seed: 5, enrolledCourses: ['math'] });
  const c = m.c;
  assert.ok(c.Game.audio, '前置：js/audio.js 须已装载（否则本文件全钉退化成 no-op 面）');
  const calls = [];
  c.Game.audio.voice = k => calls.push(k);        // 只替输出面：ui 侧调用序列即本文件的观测量
  const s = m.api.state;
  s.courses = []; s.location = 'dorm'; s.week = 2; s.day = 7; s.slot = 3;   // golden（同 audio 走查形制）
  s.flags.ui.speed = 'off';
  m.calls = calls;
  return m;
}
function mkEv(extra) {
  const ev = { id: 'cue-test', scene: { lines: ['甲。', '乙。', '丙。'], npc: 'npc_lin',
    portrait: 'happy', bg: 'bg-lib' }, choices: [{ text: '继续', reply: { lines: ['收。'] } }] };
  Object.keys(extra || {}).forEach(k => { ev.scene[k] = extra[k]; });
  return ev;
}
function bgClass(ui) {
  return ui.descendants().filter(n => /(^|\s)scene-bg(\s|$)/.test(n.className))[0].className;
}
function portrait(ui) {
  return ui.descendants().filter(n => /(^|\s)scene-portrait/.test(n.className))[0];
}
function voiceBtn(ui) { return dom.findButton(ui, '重播本句'); }
function drainOne(ui) { (dom.findButton(ui, '下一句') || dom.findButton(ui, '补全整句')).click(); }

test('演出: scene.cams 逐句推拉——背景只接 cam-in、立绘接两者，末句无键即摘', () => {
  const m = mountWithAudio(), c = m.c, ui = m.doc;
  const ev = mkEv({ cams: ['in', 'out'] });            // 第三句无键 ⇒ 回落原状
  c.Game.scenes.pick = function () { return ev; };
  dom.findButton(ui, '推进本段').click();              // 进 scene 相，首句即第 0 号演出
  assert.strictEqual(bgClass(ui), 'scene-bg cam-in', '首句应推近');
  assert.ok(/cam-in/.test(portrait(ui).className), '立绘在场须跟着推近');
  drainOne(ui);
  assert.strictEqual(bgClass(ui), 'scene-bg',
    '背景不挂 cam-out：全幅底图缩小会露四角，CSS 里也没有这条规则 ⇒ 不写哑类（审后 Minor）');
  assert.ok(/cam-out/.test(portrait(ui).className) && !/cam-in/.test(portrait(ui).className),
    '立绘镜头态逐句替换不叠加（cam-out 只推远人物）');
  drainOne(ui);
  assert.strictEqual(bgClass(ui), 'scene-bg', '表里没这一句 ⇒ 一律不挂（不残留上一句的推拉）');
  assert.strictEqual(portrait(ui).className, 'scene-portrait');
});

test('演出: scene.voices 逐句起音一次，重播钮复播屏幕上这一句，无键句钮回 off', () => {
  const m = mountWithAudio(), c = m.c, ui = m.doc;
  const ev = mkEv({ voices: ['v-cue-a', null, 'v-cue-c'] });
  c.Game.scenes.pick = function () { return ev; };
  assert.ok(/(^|\s)off(\s|$)/.test(voiceBtn(ui).className), '前置：进场景前重播钮须 off');
  dom.findButton(ui, '推进本段').click();
  assert.deepStrictEqual(m.calls, ['v-cue-a'], '首句只起音一次（同句打字重绘不得重复发）');
  assert.ok(!/(^|\s)off(\s|$)/.test(voiceBtn(ui).className), '当前句有配音 ⇒ 重播钮在场可点');
  voiceBtn(ui).click();
  assert.deepStrictEqual(m.calls, ['v-cue-a', 'v-cue-a'], '重播复的是「屏幕上这一句」的键');
  drainOne(ui);                                     // 第二句无配音键
  assert.strictEqual(m.calls.length, 2, '无键句不得起音');
  assert.ok(/(^|\s)off(\s|$)/.test(voiceBtn(ui).className), '无键句 ⇒ 钮回 off');
  voiceBtn(ui).click();
  assert.strictEqual(m.calls.length, 2, '钮 off 时不得复播上一句的残音（重播对象=当前句）');
  drainOne(ui);                                     // 第三句有键
  assert.strictEqual(m.calls[m.calls.length - 1], 'v-cue-c', '第三句按表起音');
});

test('演出: reply 段同表同缝（choices[].reply.cams/voices 走同一 applyCue）', () => {
  const m = mountWithAudio(), c = m.c, ui = m.doc;
  const ev = mkEv();
  ev.choices[0].reply = { lines: ['收。', '走。'], cams: ['in'], voices: ['v-reply'] };
  c.Game.scenes.pick = function () { return ev; };
  dom.findButton(ui, '推进本段').click();
  drainOne(ui); drainOne(ui); drainOne(ui);          // 演完主台词 ⇒ 出选项
  m.calls.length = 0;                                // 只看 reply 段的调用
  dom.findButton(ui, '继续').click();
  assert.strictEqual(bgClass(ui), 'scene-bg cam-in', 'reply 首句按 reply.cams 推拉');
  assert.deepStrictEqual(m.calls, ['v-reply'], 'reply 首句按 reply.voices 起音');
});

test('演出: 镜头/配音全程零抽样、不碰期望与状态字段（复放与呈现解耦铁律不破）', () => {
  const m = mountWithAudio(), c = m.c, ui = m.doc, s = m.api.state;
  const ev = mkEv({ cams: ['in', 'out'], voices: ['v-a', 'v-b', 'v-c'] });
  c.Game.scenes.pick = function () { return ev; };
  const rc = s.rngCounter, exp = s.expectation, st = JSON.stringify(s.statuses);
  dom.findButton(ui, '推进本段').click();
  drainOne(ui); drainOne(ui);
  voiceBtn(ui).click();
  assert.strictEqual(s.rngCounter, rc, '演出缝零烧 rngCounter');
  assert.strictEqual(s.expectation, exp, '演出缝不碰期望水位');
  assert.strictEqual(JSON.stringify(s.statuses), st, '演出缝不产出状态');
});

test('演出: 表不填 ⇒ 现状逐字不变（默认中性钉）', () => {
  const m = mountWithAudio(), c = m.c, ui = m.doc;
  const ev = mkEv();
  c.Game.scenes.pick = function () { return ev; };
  dom.findButton(ui, '推进本段').click();
  assert.strictEqual(bgClass(ui), 'scene-bg', '无 cams ⇒ 背景不挂任何镜头类');
  assert.strictEqual(portrait(ui).className, 'scene-portrait', '无 cams ⇒ 立绘类形与接入前一致');
  assert.deepStrictEqual(m.calls, [], '无 voices ⇒ 一次音都不起');
  assert.ok(/(^|\s)off(\s|$)/.test(voiceBtn(ui).className), '无 voices ⇒ 重播钮恒 off（观感零变化）');
});

test('演出: 旁白句（无立绘）不被镜头类点亮 off 态', () => {
  const m = mountWithAudio(), c = m.c, ui = m.doc;
  const ev = { id: 'cue-narr', scene: { lines: ['夜里的风。'], bg: 'bg-lake', cams: ['in'] }, choices: [] };
  c.Game.scenes.pick = function () { return ev; };
  dom.findButton(ui, '推进本段').click();
  assert.strictEqual(bgClass(ui), 'scene-bg cam-in', '背景仍按表推拉');
  assert.ok(/(^|\s)off(\s|$)/.test(portrait(ui).className),
    '旁白句立绘 off ⇒ 镜头类不得把它点亮');
});

test('演出: CSS 侧镜头走独立 scale 且 reduced-motion 归位（不踩 transform/禁属性）', () => {
  const fs = require('node:fs'), path = require('node:path');
  const css = fs.readFileSync(path.join(require('./harness').ROOT, 'styles/ui.css'), 'utf8');
  ['.scene-bg.cam-in', '.scene-portrait.cam-in', '.scene-portrait.cam-out'].forEach(sel => {
    const re = new RegExp(sel.replace('.', '\\.') + '\\s*\\{\\s*scale:');
    assert.ok(re.test(css), sel + ' 须走独立 scale 属性（与 transform 让位、translate 呼吸正交叠加）');
  });
  assert.ok(/\.scene-bg\.cam-in, \.scene-portrait\.cam-in, \.scene-portrait\.cam-out \{ scale: 1; \}/
    .test(css), 'reduced-motion 段须把三类镜头统一归位 scale:1');
  assert.ok(!/\.scene-bg, \.scene-portrait \{ transition: none; \}/.test(css),
    'reduced-motion 只许归位 scale：写 transition:none 会连带灭掉既有让位/淡入过渡（非中性）');
});

test('演出: 推拉真有缓动——两层 transition 列表都含 scale，立绘原点右下（审后重要#1 咬合钉）', () => {
  // 变异证据：把 .scene-portrait 的 transition 里 scale 删掉 ⇒ 本钉红（cam 瞬跳，
  // 目标口径 0.25~0.35s EaseInOutCubic 根本不生效）。删 .scene-bg 那条同理。
  const fs = require('node:fs'), path = require('node:path');
  const css = fs.readFileSync(path.join(require('./harness').ROOT, 'styles/ui.css'), 'utf8');
  const bg = /\.scene-bg \{ transition: scale \.3s var\(--ease-cubic\); \}/.exec(css);
  assert.ok(bg, '.scene-bg 的 transition 必须显式含 scale（否则推近是瞬跳）');
  const por = /\.scene-portrait \{[^}]*transition:[^}]*\bscale \.3s var\(--ease-cubic\)/.exec(css);
  assert.ok(por, '.scene-portrait 的 transition 列表必须含 scale');
  assert.ok(/\.scene-portrait \{[^}]*transform-origin: bottom right/.test(css),
    '立绘锚 right/bottom ⇒ 缩放原点须右下角，否则 cam-in 会把立绘顶出右边缘、脚离地');
  const d = parseFloat(/\.scene-portrait \{[^}]*scale \.([3-9])s/.exec(css)[1]) / 10;
  assert.ok(d >= 0.25 && d <= 0.35, '缓动时长须落目标口径 0.25~0.35s，实得 ' + d);
});

test('演出: 非场景相/读档都会排干演出态（审后重要#2 幽灵配音回归钉）', () => {
  const m = mountWithAudio(), c = m.c, ui = m.doc;
  const ev = mkEv({ cams: ['in'], voices: ['v-cue-a'] });
  c.Game.scenes.pick = function () { return ev; };
  dom.findButton(ui, '推进本段').click();
  assert.strictEqual(bgClass(ui), 'scene-bg cam-in', '前置：场景内镜头已推近');
  assert.ok(!/(^|\s)off(\s|$)/.test(voiceBtn(ui).className), '前置：重播钮亮着');
  dom.findButton(ui, '快存').click();
  dom.findButton(ui, '快读').click();          // 场景中途读档 ⇒ phase 回 plan
  assert.strictEqual(bgClass(ui), 'scene-bg', '镜头类不得跨读档残留');
  assert.strictEqual(portrait(ui).className, 'scene-portrait', '立绘镜头类同上');
  assert.ok(/(^|\s)off(\s|$)/.test(voiceBtn(ui).className), '读档后重播钮须回 off');
  m.calls.length = 0;
  voiceBtn(ui).click();
  assert.deepStrictEqual(m.calls, [], '陈旧配音键不得在读档后复播（幽灵配音）');
});

module.exports = { cases };
