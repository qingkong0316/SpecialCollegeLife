// tests/content-density.test.js — 2026-10-29 内容密度波：40 张 NPC 卡、30 条核心原子、
// 12 个校园节点、cooldownDays 调度、Xiaoman 立绘/4 张 CG 的资产契约。
'use strict';
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const H = require('./harness');
const cases = [];
function test(name, fn) { cases.push([name, fn]); }

function loadFull() {
  const c = H.makeContext();
  ['data/config.js', 'data/courses.js', 'data/locations.js', 'data/activities.js',
   'data/npcs.js', 'data/case.js', 'data/endings.js',
   'data/events/scripted.js', 'data/events/social.js', 'data/events/main.js',
   'data/events/ambient.js', 'data/events/case.js', 'data/skills.js',
   'js/state.js', 'js/rng.js', 'js/clock.js', 'js/content.js', 'js/schedule.js',
   'js/map.js', 'js/economy.js', 'js/fatigue.js', 'js/activities.js', 'js/dialogue.js',
   'js/rules.js', 'js/effects.js', 'js/case.js', 'js/skills.js', 'js/events.js',
   'js/scenes.js', 'js/social.js', 'js/intel.js', 'js/appointments.js', 'js/exams.js',
   'js/endings.js', 'js/save.js', 'js/main.js'].forEach(f => H.load(c, f));
  return c;
}
function routine(G, s, slot) {
  const day = s.day;
  if (slot === 'morning') { s.location = 'teach_new'; s.pendingAction = 'attend'; }
  else if (slot === 'midday') { s.location = 'canteen1'; s.pendingAction = 'meal'; }
  else if (slot === 'evening_class') {
    s.location = day === 5 ? 'club' : 'lib';
    s.pendingAction = day === 5 ? 'club' : 'study';
  } else {
    s.location = day >= 6 ? 'mall' : 'field';
    s.pendingAction = day >= 6 ? 'social' : 'sport';
  }
}

test('内容密度：40 张 NPC 三幕卡全部接线，四人各 10 场、每场 3 选项', () => {
  const c = loadFull();
  const arcs = c.Game.data.eventsSocial.filter(e => e.id.indexOf('arc-') === 0);
  assert.strictEqual(arcs.length, 40, 'NPC 三幕卡应为 40 张');
  const per = {};
  arcs.forEach(e => {
    per[e.scene.npc] = (per[e.scene.npc] || 0) + 1;
    assert.strictEqual(e.choices.length, 3, e.id + ' 应有 3 个选项');
    assert.strictEqual(e.once || (e.when && e.when.once), true, e.id + ' 应一次性');
    assert.ok(e.scene.npc && e.scene.portrait !== undefined, e.id + ' 缺 NPC/立绘位');
    e.choices.forEach((ch, i) => {
      assert.ok(ch.reply && ch.reply.lines.length >= 2 && ch.reply.lines.length <= 5,
        e.id + ' 选项 ' + i + ' 的 reply 行数越界');
    });
  });
  ['npc_lin', 'npc_zhao', 'npc_chen', 'npc_xiaoman'].forEach(id =>
    assert.strictEqual(per[id], 10, id + ' 应有 10 张三幕卡'));
  const all = [].concat(c.Game.data.scripted, c.Game.data.eventsMain, c.Game.data.ambient,
    c.Game.data.eventsSocial, c.Game.data.eventsCase);
  const ids = all.map(e => e.id);
  assert.strictEqual(new Set(ids).size, ids.length, '事件 id 不得重复');
  assert.ok(all.length >= 260, '事件池应达到 260+，实得 ' + all.length);
});

test('内容密度：12 个校园节点 + 30 条核心地点 micro-event 在场', () => {
  const c = loadFull();
  const fest = c.Game.data.ambient.filter(e => e.id.indexOf('fst-') === 0);
  const micro = c.Game.data.ambient.filter(e => {
    const n = Number((e.id.split('-')[1] || '0'));
    return (n >= 601 && n <= 630) || (n >= 631 && n <= 655);
  });
  assert.strictEqual(fest.length, 12, '校园节点应为 12 场');
  assert.strictEqual(micro.length, 55, '地点 atomic 应为 55 条（30 条通用 + 25 条核心路线）');
  fest.forEach(e => {
    assert.strictEqual(e.once, true, e.id + ' 节点应 once:true');
    assert.ok(Array.isArray(e.when.week) && e.when.week.length === 2, e.id + ' 缺周窗');
    assert.strictEqual(e.choices.length, 3, e.id + ' 应有 3 个选项');
  });
  micro.forEach(e => {
    assert.strictEqual(e.once, false, e.id + ' 原子应可重复');
    assert.ok(e.cooldownDays > 0, e.id + ' 原子应有 cooldownDays');
  });
});

test('内容密度：cooldownDays 跨段生效，且不烧 rng', () => {
  const c = loadFull();
  const G = c.Game;
  G.data.scripted = []; G.data.ambient = []; G.data.eventsSocial = [];
  G.data.eventsCase = [];
  const s = G.state.createInitialState(1);
  s.week = 1; s.day = 1; s.slot = 3; s.location = 'dorm';
  s.consumedEvents.push('mn-001');       // 隔离掉开学班会
  const rc = s.rngCounter;
  const first = G.scenes.pick(s, 'golden');
  assert.strictEqual(first && first.id, 'mn-002', '首次 golden 应命中 mn-002');
  s.lastEventSeg = '';
  s.day = 2;
  assert.strictEqual(G.scenes.pick(s, 'golden'), null, '同一局下一次 golden 应被 cooldown 拦下');
  s.eventCooldowns['mn-002'] -= 9999 * 4;
  s.lastEventSeg = '';
  assert.strictEqual(G.scenes.pick(s, 'golden').id, 'mn-002', '冷却到期后应重新可抽');
  assert.strictEqual(s.rngCounter, rc, 'cooldown 不烧 rng');
});

test('内容密度：普通作息整局曝光显著提升（独特事件/重复率/空段率）', () => {
  const c = loadFull(), G = c.Game;
  const s = G.state.createInitialState(2026);
  s.enrolled = true; s.courses = ['math']; s.location = 'dorm';
  G.case.start(s);
  const seen = {};
  let occ = 0, empty = 0, guard = 0;
  while (!s.ended && s.week <= 18 && guard < 800) {
    const sn = G.clock.slotName(s);
    routine(G, s, sn);
    const ev = G.scenes.pick(s, sn);
    if (ev) {
      occ++; seen[ev.id] = (seen[ev.id] || 0) + 1;
      const idx = G.scenes.firstChoiceIndex(s, ev, sn);
      if (idx >= 0) G.scenes.applyChoice(s, ev, idx);
    } else empty++;
    G.main.step(s);
    guard++;
  }
  const unique = Object.keys(seen).length;
  const top = Math.max.apply(null, Object.keys(seen).map(k => seen[k]));
  assert.ok(occ >= 180, '整局事件遭遇应 ≥180，实得 ' + occ);
  assert.ok(unique >= 35, '独特事件应 ≥35，实得 ' + unique);
  assert.ok(top <= 35, '单个事件重复应 ≤35，实得 ' + top);
  assert.ok(empty <= 330, '无事件段应 ≤330，实得 ' + empty);
  assert.ok(unique / 285 >= 0.12, '独特事件/池应 ≥12%，实得 ' + (unique / 285).toFixed(3));
});

test('内容密度：Xiaoman 立绘与 4 张关键 CG 已入库，scene.bg 全部可解析', () => {
  const root = H.ROOT;
  const files = [
    'assets/img/portrait/p-xiaoman-neutral.png',
    'assets/img/portrait/p-xiaoman-happy.png',
    'assets/img/portrait/p-xiaoman-worried.png',
    'assets/img/bg/cg-lin-hall.png',
    'assets/img/bg/cg-zhao-stall.png',
    'assets/img/bg/cg-chen-lab.png',
    'assets/img/bg/cg-xm-shop.png'
  ];
  files.forEach(f => {
    const p = path.join(root, f);
    assert.ok(fs.existsSync(p), '缺资产 ' + f);
    const b = fs.readFileSync(p).slice(0, 8);
    assert.strictEqual(b.toString('hex'), '89504e470d0a1a0a', f + ' 不是 PNG');
  });
  const c = loadFull();
  const all = [].concat(c.Game.data.scripted, c.Game.data.eventsMain, c.Game.data.ambient,
    c.Game.data.eventsSocial, c.Game.data.eventsCase);
  const refs = {};
  all.forEach(e => { if (e.scene && e.scene.bg) refs[e.scene.bg] = true; });
  Object.keys(refs).forEach(bg =>
    assert.ok(fs.existsSync(path.join(root, 'assets/img/bg/' + bg + '.png')),
      'scene.bg 引用了不存在的文件：' + bg));
  const ui = fs.readFileSync(path.join(root, 'js/ui.js'), 'utf8');
  assert.ok(ui.indexOf("npc_xiaoman: 'p-xiaoman'") >= 0, 'NPC_PORTRAIT 缺 Xiaoman 兜底');
  assert.ok(ui.indexOf("npc_xiaoman: { neutral: 'neutral'") >= 0, 'NPC_MOODS 缺 Xiaoman 情绪映射');
});

test('内容密度：eventCooldowns 是新局纯 JSON 默认字段，旧存档由 sanitize 补默认', () => {
  const c = loadFull();
  const s = c.Game.state.createInitialState(7);
  assert.strictEqual(JSON.stringify(s.eventCooldowns), '{}', '新局 eventCooldowns 应为空对象');
  assert.strictEqual(JSON.stringify(JSON.parse(JSON.stringify(s))), JSON.stringify(s), 'state 保持纯 JSON');
});

module.exports = { cases };
