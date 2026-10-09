// tests/assets-manifest.test.js — 资源注册表契约:形状/磁盘存在性/NPC 立绘完整性/占位回退/ui 接入守卫
'use strict';
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const H = require('./harness');
const dom = require('./fake-dom');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

const UI_FILES = ['data/config.js','data/courses.js','data/locations.js','data/activities.js',
  'data/events/scripted.js','js/state.js','js/rng.js','js/clock.js','js/content.js',
  'js/schedule.js','js/map.js','js/economy.js','js/fatigue.js','js/activities.js',
  'js/dialogue.js','js/scenes.js','js/main.js'];

function loadAssets(c) { H.load(c, 'assets/manifest.js'); return c.Game.assets; }

test('assets: manifest 形状——键与路径 kebab-case、kind/label 完整、无空表', () => {
  const c = H.makeContext();
  const a = loadAssets(c);
  const keys = Object.keys(a.manifest);
  assert.ok(keys.length >= 17, '应至少登记 17 项(8 背景 + 9 立绘)');
  const paths = [];
  keys.forEach(k => {
    assert.ok(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(k), '键须 kebab-case: ' + k);
    const e = a.manifest[k];
    assert.strictEqual(e.kind, 'image');
    assert.ok(/^[a-z0-9\/.\-]+$/.test(e.path), '路径须纯小写显式路径: ' + e.path);
    assert.ok(e.path.indexOf('assets/img/') === 0, '路径须在 assets/img/ 下: ' + e.path);
    assert.ok(Number.isInteger(e.w) && e.w > 0 && Number.isInteger(e.h) && e.h > 0);
    assert.ok(typeof e.label === 'string' && e.label.length > 0);
    assert.ok(!/[a-zA-Z]{4,}/.test(e.label.replace(/[·．.]/g, '')), 'label 须中文为主(玩家可见): ' + k);
    paths.push(e.path);
  });
  assert.strictEqual(new Set(paths).size, paths.length, 'path 不得重复指向(键唯一由对象保证,path 亦须唯一)');
});

test('assets: manifest 每项 path 在磁盘上真实存在(file:// 无目录列举,注册即须可得)', () => {
  const c = H.makeContext();
  const a = loadAssets(c);
  Object.keys(a.manifest).forEach(k => {
    const abs = path.join(H.ROOT, a.manifest[k].path);
    assert.ok(fs.existsSync(abs), '磁盘缺文件: ' + k + ' → ' + a.manifest[k].path);
  });
});

test('assets: 立绘成套——每个 NPC 前缀恰有 中性/喜/(怒或忧) 三表情', () => {
  const c = H.makeContext();
  const a = loadAssets(c);
  const sets = {};
  Object.keys(a.manifest).forEach(k => {
    if (k.indexOf('portrait-') !== 0) return;
    const npc = k.split('-').slice(1, -1).join('-');
    (sets[npc] = sets[npc] || []).push(k.split('-').pop());
  });
  const npcs = Object.keys(sets);
  assert.strictEqual(npcs.length, 3, '占位 NPC 立绘应为 3 套');
  npcs.forEach(npc => {
    const exprs = sets[npc].sort();
    assert.strictEqual(exprs.length, 3, npc + ' 应 3 表情');
    assert.ok(exprs.indexOf('neutral') >= 0, npc + ' 须含中性');
    assert.ok(['angry', 'worried'].some(e => exprs.indexOf(e) >= 0), npc + ' 须含怒或忧');
  });
});

test('assets: scripted 事件引用可解析或显式留空(立绘接线为记录在案的后续 gap)', () => {
  const c = H.makeContext();
  const a = loadAssets(c);
  H.load(c, 'data/events/scripted.js');
  c.Game.data.scripted.forEach(ev => {
    [ev.scene.bg, ev.scene.portrait].concat(ev.choices.map(ch => ch.reply.portrait))
      .forEach(ref => {
        if (ref === null) return;                      // 当前 10 条全为 null:P1b 未接立绘,后续任务按键接线
        assert.ok(a.manifest[ref], ev.id + ' 引用未登记资源键: ' + ref);
      });
  });
  // 事件出场身份至少覆盖已画立绘的三占位 NPC 所在场景(sc-002 室友/sc-009 实验搭档/sc-010 社长)
  ['sc-002', 'sc-009', 'sc-010'].forEach(id => {
    assert.ok(c.Game.data.scripted.some(ev => ev.id === id), '占位立绘对应事件应在库中: ' + id);
  });
});

test('assets: load() 按需语义——命中返回底图节点,未命中返回占位色块,永不抛错', () => {
  const c = H.makeContext();
  c.document = dom.makeDom();
  const a = loadAssets(c);
  const ok = a.load('bg-dorm');
  assert.strictEqual(ok.tag, 'div');
  assert.ok(ok.className.indexOf('asset') >= 0);
  assert.ok(ok.style.backgroundImage.indexOf('assets/img/bg/bg-dorm.png') >= 0);
  const miss = a.load('bg-不存在的地点');
  assert.ok(miss.className.indexOf('asset-missing') >= 0, '缺资源须落占位色块类,不得出裂图');
  assert.strictEqual(miss.style.backgroundImage, undefined);
  // 无文档环境(如数据校验脚本)退化为 URL 字符串
  const c2 = H.makeContext();
  const a2 = loadAssets(c2);
  assert.strictEqual(a2.load('bg-lib'), 'assets/img/bg/bg-lib.png');
  assert.strictEqual(a2.load('nope'), null);
});

test('assets: index.html 挂载序——manifest 在数据文件之后、ui.js 之前', () => {
  const html = fs.readFileSync(path.join(H.ROOT, 'index.html'), 'utf8');
  const iData = html.indexOf('data/events/scripted.js');
  const iManifest = html.indexOf('assets/manifest.js');
  const iUi = html.indexOf('js/ui.js');
  assert.ok(iData >= 0 && iManifest >= 0 && iUi >= 0, '三处 script 标签须齐备');
  assert.ok(iData < iManifest && iManifest < iUi, 'manifest.js 须位于数据之后、ui.js 之前');
});

test('assets: ui 场景底图接入——Game.assets 缺席时 UI 不变,在场时按地点写底图', () => {
  function mount(withAssets) {
    const c = H.makeContext();
    const d = dom.makeDom();
    c.document = d;
    if (withAssets) loadAssets(c);
    UI_FILES.forEach(f => H.load(c, f));
    H.load(c, 'js/ui.js');
    return c;
  }
  // 缺席守卫:等价于 ui-smoke 的挂载路径,场景面板不应被写背景
  const cOff = mount(false);
  const sceneOff = cOff.document.getElementById('app').descendants()
    .filter(n => (' ' + n.className + ' ').indexOf(' scene ') >= 0)[0];
  cOff.Game.ui.state.location = 'dorm';
  cOff.Game.ui.render();
  assert.ok(sceneOff.style.backgroundImage === undefined || sceneOff.style.backgroundImage === '',
    '无 Game.assets 时不得触碰底图');
  assert.ok((' ' + sceneOff.className + ' ').indexOf(' has-bg ') < 0);
  // 在场接入:dorm 命中、canteen1 未登记则清回
  const cOn = mount(true);
  const sceneOn = cOn.document.getElementById('app').descendants()
    .filter(n => (' ' + n.className + ' ').indexOf(' scene ') >= 0)[0];
  cOn.Game.ui.state.location = 'dorm';
  cOn.Game.ui.render();
  assert.ok(sceneOn.style.backgroundImage.indexOf('assets/img/bg/bg-dorm.png') >= 0, 'dorm 应写占位底图');
  assert.ok((' ' + sceneOn.className + ' ').indexOf(' has-bg ') >= 0, '命中底图须加 has-bg 类');
  cOn.Game.ui.state.location = 'canteen1';
  cOn.Game.ui.render();
  assert.strictEqual(sceneOn.style.backgroundImage, '', '未登记地点应清空底图');
});

module.exports = { cases };
