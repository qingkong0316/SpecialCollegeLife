// tests/play-bar.test.js — UX 波：主屏批量推进（推进一天/推进到事件）+ 行动成本疲劳徽标
// + 今日提醒卡。全部走假 DOM；零布局，只读/只点既有钮，行为面严格等价于反复 onAdvance。
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const dom = require('./fake-dom');
const cases = [];
function test(name, fn) { cases.push([name, fn]); }

function fakeStore() {
  const m = {};
  return { getItem: k => (k in m ? m[k] : null),
           setItem: (k, v) => { m[k] = String(v); },
           removeItem: k => { delete m[k]; },
           _dump: m };
}
// 与 index.html 同口径的装载集合（案件/考试/预约/引导都在场；audio 不载，G.audio 缺席即 no-op）。
const UI_FILES = ['data/config.js', 'data/courses.js', 'data/locations.js', 'data/activities.js',
  'data/npcs.js', 'data/case.js', 'data/skills.js', 'data/tutorial.js',
  'data/events/scripted.js', 'data/endings.js',
  'js/state.js', 'js/rng.js', 'js/clock.js', 'js/content.js',
  'js/schedule.js', 'js/map.js', 'js/economy.js', 'js/fatigue.js', 'js/activities.js',
  'js/enrollment.js', 'js/exams.js', 'js/dialogue.js', 'js/rules.js', 'js/effects.js',
  'js/case.js', 'js/skills.js', 'js/events.js', 'js/scenes.js', 'js/social.js',
  'js/intel.js', 'js/appointments.js', 'js/save.js', 'js/tutorial.js', 'js/endings.js',
  'js/main.js', 'js/ui.js'];
function mountUI(opts) {
  opts = opts || {};
  const c = H.makeContext();
  const doc = dom.makeDom();
  c.document = doc;
  c.localStorage = fakeStore();
  c.localStorage.setItem('ucls:tutorial', 'done');
  UI_FILES.forEach(f => H.load(c, f));
  const state = c.Game.state.createInitialState(opts.seed == null ? 1 : opts.seed);
  state.flags.ui = { speed: c.Game.data.config.DEFAULT_TEXT_SPEED };
  state.enrolled = opts.enrolled !== false;
  state.courses = (opts.courses || []).slice();
  c.Game.ui.mount(state);
  return { c, ui: doc.getElementById('app'), api: c.Game.ui, state: c.Game.ui.state };
}
function byClass(root, cls) {
  const re = new RegExp('(^|\\s)' + cls + '(\\s|$)');
  return root.descendants().filter(n => re.test(n.className));
}
function isOff(node) { return !!node && /(^|\s)off(\s|$)/.test(node.className); }
function textOf(node) {
  return node.descendants().map(n => n._text).join('');
}

// 1. 行动成本徽标：疲劳补位（正=积累 +N疲劳 / 负=恢复 −N疲劳），精力/金钱列原样保留，
//    fatigueWeek 为 0 的行动不出现「疲劳」字样。
test('行动成本：便利店排班 +2疲劳 / 宿舍休息 −5疲劳，精力/金钱徽标原样，零疲劳不挂', () => {
  const { ui, api } = mountUI({ courses: [] });
  const s = api.state;
  s.location = 'mall'; s.slot = 1;   // 下午：便利店排班（−15精力 +90元 +2疲劳）
  api.render();
  const conv = dom.findButtonExact(ui, '便利店排班');
  assert.ok(conv, '前置：商场下午应有便利店排班');
  const c1 = byClass(conv, 'act-cost')[0];
  assert.ok(c1, '便利店排班缺 .act-cost');
  assert.ok(c1._text.indexOf('−15精力') >= 0, '既有精力徽标保留：' + c1._text);
  assert.ok(c1._text.indexOf('+90元') >= 0, '既有金钱徽标保留：' + c1._text);
  assert.ok(c1._text.indexOf('+2疲劳') >= 0, '正疲劳显示 +N疲劳：' + c1._text);

  s.location = 'dorm'; api.render();      // 宿舍休息（+20精力 −5疲劳）
  const rest = dom.findButtonExact(ui, '宿舍休息');
  assert.ok(rest, '前置：宿舍应有休息');
  const c2 = byClass(rest, 'act-cost')[0];
  assert.ok(c2, '宿舍休息缺 .act-cost');
  assert.ok(c2._text.indexOf('+20精力') >= 0, '恢复精力仍显示 +20精力：' + c2._text);
  assert.ok(c2._text.indexOf('−5疲劳') >= 0, '负疲劳显示 −N疲劳：' + c2._text);

  s.location = 'canteen1'; api.render();  // 食堂吃饭（−12元；疲劳 0）
  const meal = dom.findButtonExact(ui, '食堂吃饭');
  assert.ok(meal, '前置：一食堂应有吃饭');
  const c3 = byClass(meal, 'act-cost')[0];
  assert.ok(c3 && c3._text.indexOf('−12元') >= 0, '零疲劳仍保留金钱徽标：' + (c3 && c3._text));
  assert.strictEqual(c3._text.indexOf('疲劳'), -1, 'fatigueWeek=0 不得出现疲劳徽标：' + c3._text);
});

module.exports = { cases };
