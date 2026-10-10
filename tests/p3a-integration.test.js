// tests/p3a-integration.test.js — P3a 总验收（spec §4.2）：全链一条循环 + 假 DOM 镜像 + 复放
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const dom = require('./fake-dom');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

function loadFull() {
  const c = H.makeContext();
  ['data/config.js','data/courses.js','data/locations.js','data/activities.js',
   'data/endings.js',
   'data/events/scripted.js','data/events/main.js','data/events/ambient.js',
   'js/state.js','js/rng.js','js/clock.js','js/content.js','js/schedule.js','js/map.js',
   'js/economy.js','js/fatigue.js','js/activities.js','js/dialogue.js',
   'js/rules.js','js/effects.js','js/events.js','js/scenes.js',
   'js/enrollment.js','js/exams.js','js/endings.js','js/save.js','js/main.js',
   'js/checker.js'].forEach(f => H.load(c, f));
  return c;
}

// 文件自带 fakeStore（同 ui-smoke/save.test 形制，不动 harness/run）。
function fakeStore() {
  const m = {};
  return { getItem: k => (k in m ? m[k] : null),
           setItem: (k, v) => { m[k] = String(v); },
           removeItem: k => { delete m[k]; },
           _dump: m };
}

// 稳赢价表：band 上界 = 必胜线（线∈[band0,band1] ⇒ bet≥band1 恒中）
function winPrice(c) { return c.POPULARITY_LINES; }

function enrollFlow(c, seed) {
  const s = c.Game.state.createInitialState(seed);
  s.flags.ui = { speed: c.Game.data.config.DEFAULT_TEXT_SPEED };
  const P = c.Game.enrollment.pool(s);
  const by = id => c.Game.enrollment.courseById(id);
  // 贪心（P3b 形制）：在池非 required 且非 star 条目上运作（保底 14 学分自动在场并前置
  // 计窗），按学分/豆比降序（热门低学分优先），保底+中签合计出 30 上限即跳过；
  // star 恒 0 投（Task2 R-P3b-γ 档 [61,100]→[45,65] 后「恒 0 投注」结论数学不变：
  // 稳赢价=带上界 65 > BEAN_BET_MAX 60 ⇒ 稳赢价买不起，顶格 60 仍有 5/21 落空面 ⇒
  // 贪心面照旧不投，「重注可争取」留给玩测面；抽签只对投注项烧 next，star 不投 ⇒
  // 不触 star band ⇒ E2E 终态与线档位移前逐字节同，五终态钉不动）。
  const L = winPrice(c.Game.data.config);
  const bids = { cold: L.cold[1], normal: L.normal[1], hot: L.hot[1], star: L.star[1] };
  const order = P.filter(id => !by(id).required && by(id).popularity !== 'star')
    .sort((a, b) => by(b).credits / bids[by(b).popularity] - by(a).credits / bids[by(a).popularity]);
  let budget = c.Game.data.config.BEANS_TOTAL;
  const reqCredits = c.Game.enrollment.requiredCourses()
    .reduce((n, cc) => n + cc.credits, 0);
  let credits = reqCredits, bets = {};
  order.forEach(id => {
    const co = by(id), p = bids[co.popularity];
    if (p <= budget && credits + co.credits <= c.Game.data.config.CREDITS_WINDOW[1]) {
      bets[id] = p; budget -= p; credits += co.credits;
    }
  });
  const r = c.Game.enrollment.settle(s, bets);
  assert.ok(r.ok, '稳赢价贪心必可过窗：' + JSON.stringify(r.reasons));
  assert.ok(credits >= c.Game.data.config.CREDITS_WINDOW[0]);
  return s;
}

function personaFor(c) {
  const G = c.Game;
  return function (s, day, slot) {
    if (G.schedule.isOccupiedByCourse(s, day, slot)) return null;   // 上课段不插事件（镜像 ui.js onAdvance）
    // 镜像 ui 的事件兑现面：pickFor 队列支优先，firstTier/ambient 同屏竞争——
    // applyChoice 后该段让位给"事件回合"（行动返 null，step 走 vacant）。
    const ev = G.scenes.pick(s, slot);
    if (ev && ev.choices && ev.choices.length) {
      const i = G.scenes.firstChoiceIndex(s, ev, slot);
      G.scenes.applyChoice(s, ev, i < 0 ? 0 : i);
      return null;
    }
    const free = s.resources.energy < 20;
    if (free) { s.location = 'dorm'; return 'rest'; }
    let target = null;
    if (s.week <= 15) {
      for (const cid of s.courses) {
        if (G.exams.prepPct(s, cid) < 90) { target = cid; break; }
      }
    } else {
      let worst = 101;
      for (const cid of s.courses) { const q = G.exams.prepPct(s, cid); if (q < worst) { worst = q; target = cid; } }
    }
    if (target) {
      s.pendingTarget = target;
      s.location = 'lib24';
      return 'review';
    }
    s.pendingTarget = null;
    s.location = 'dorm';
    return 'rest';
  };
}

function fullFlow(seed) {
  const c = loadFull();
  const s = enrollFlow(c, seed);
  let guard = 0, max = c.Game.clock.totalSlots() + 10;
  const persona = personaFor(c);
  while (!s.ended && guard++ < max) {
    s.pendingAction = persona(s, s.day, c.Game.clock.slotName(s));
    c.Game.main.step(s);
  }
  return { c, s };
}

test('E2E：seed2026 选课→504 段→每门课 final 成绩→endingId 已知→checker 零错', () => {
  const { c, s } = fullFlow(2026);
  assert.strictEqual(s.ended, true);
  assert.strictEqual(s.settledCount, c.Game.clock.totalSlots());
  s.courses.forEach(cid => {
    const g = s.courseGrades[cid];
    assert.ok(g && g.phase === 'final' && g.score >= 0 && g.score <= 100, cid + ' 应有 final 成绩: ' + JSON.stringify(g));
  });
  const known = {}; c.Game.data.endings.forEach(e => known[e.id] = 1); known['ed-nothing'] = 1;
  assert.ok(s.endingId && known[s.endingId], 'endingId=' + s.endingId);
  // world 形制按 checker.js 实际码面：locations 为 id 索引 map（when.location 以键查），
  // courses/endings 为数组（Task8 在场制）。errs 为 vm-realm 数组 ⇒ 跨 realm 经 JSON
  // 往返再比（Node deepStrictEqual 查原型身份，vm 数组 vs host [] 恒不等）。
  const locs = {}; c.Game.data.locations.forEach(l => { locs[l.id] = l; });
  const world = { locations: locs, courses: c.Game.data.courses,
                  endings: c.Game.data.endings };
  const errs = c.Game.checker.checkAll(
    c.Game.data.scripted.concat(c.Game.data.eventsMain, c.Game.data.ambient), world);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(errs)), [], 'checker 零引用错: ' + JSON.stringify(errs));
});

test('E2E：同 seed 复放逐字节同（含 pool 抽样）', () => {
  const a = fullFlow(2026), b = fullFlow(2026);
  assert.strictEqual(JSON.stringify(a.s), JSON.stringify(b.s));
});

test('E2E：假 DOM 镜像 UI —— mount(state) 结局面板文案非空且走五维分支', () => {
  const { c, s } = fullFlow(7);
  c.document = dom.makeDom();
  c.localStorage = fakeStore();          // 同 ui-smoke 形制：文件自带 fakeStore
  H.load(c, 'js/ui.js');                 // ended 态挂载：phase='ended' 直走 renderEnded
  c.Game.ui.mount(s);
  const app = c.document.getElementById('app');
  const texts = [];
  (function walk(n) { (n.children || []).forEach(k => { texts.push(k.textContent || ''); walk(k); }); })(app);
  assert.ok(texts.some(t => t && t !== '载入中…'), '结局面板应有非空文案');
  assert.ok(texts.some(t => t.indexOf('/100') >= 0), 'endings 已载 ⇒ 五维条必在场');
  assert.ok(texts.some(t => t.indexOf('重开一局') >= 0), 'D-P3a-14 重开钮在场');
});

test('钉 R-P3a-γ：抽面/队面双闸对称——enrolled=false 直取面永不出 mn-exam-*/mn-grade-*；enrolled=true 仅在选课出', () => {
  // 直取面（G.scenes.pick→pickFor firstTier，经 eligible）与队列面（seedMainline 注队）
  // 是 main 桶事件入场仅有的两条非队列路——Task11 只闸了队注入侧，本钉把两面一起锁死。
  const c = loadFull(); const G = c.Game;
  const reExam = /^mn-(exam|grade)-/;
  // ① 负跑：enrolled=false + 全 14 门直写 courses（镜像旧 headless 路，缺陷最大面）。
  //    scripted/ambient 置空隔离 main 桶（scenes-once 同手面），防宽窗 scripted 遮位。
  G.data.scripted = []; G.data.ambient = [];
  const s = G.state.createInitialState(2026);
  s.courses = G.data.courses.map(x => x.id);
  for (let week = 1; week <= G.clock.WEEKS; week++) {
    s.week = week;
    for (let day = 1; day <= G.clock.DAYS; day++) {
      s.day = day;
      for (let si = 0; si < G.clock.SLOTS.length; si++) {
        const slot = G.clock.SLOTS[si];
        s.location = ['dorm', 'lib', 'tea_street', 'hall', 'field'][(week * 7 + day + si) % 5];
        const ev = G.scenes.pick(s, slot);
        assert.ok(!ev || !reExam.test(ev.id),
          'week' + week + ' day' + day + ' ' + slot + ' 直取面不得出考试/仪式: ' + (ev && ev.id));
        if (ev) G.scenes.applyChoice(s, ev, 0);
      }
    }
  }
  // ② 队列面 Task11 闸仍在（零注入），两面同钉；enrolled=true 对照证明闸只认 enrolled。
  const q = G.state.createInitialState(2026);
  q.courses = G.data.courses.map(x => x.id); q.week = 8;
  G.events.seedMainline(q);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(q.eventQueue)), [],
    'enrolled=false seedMainline 应零注入（Task11 闸）');
  const q2 = G.state.createInitialState(2026);
  q2.enrolled = true; q2.courses = ['math']; q2.week = 8;
  G.events.seedMainline(q2);
  assert.ok(JSON.parse(JSON.stringify(q2.eventQueue)).indexOf('mn-exam-mid-math') >= 0,
    'enrolled=true+在选课 seedMainline 正常注队（闸只认 enrolled，非一刀切）');
  // ③ 正面扫面：enrolled=true+courses=['math'] week8——公开导出面 G.events.eligible 逐个扫，
  //    math 期中合格，eng/psycho 被闸拦；再走公共抽面 scenes.pick 直取钉终值。
  const t = G.state.createInitialState(7);
  t.enrolled = true; t.courses = ['math']; t.week = 8; t.day = 1;
  const byId = id => G.data.eventsMain.filter(e => e.id === id)[0];
  const scan = id => JSON.parse(JSON.stringify(G.events.eligible(byId(id), t, 'midday')));
  assert.strictEqual(scan('mn-exam-mid-math'), true, 'math 期中应合格（enrolled+在选课）');
  assert.strictEqual(scan('mn-exam-mid-eng'), false, 'eng 未选须拦');
  assert.strictEqual(scan('mn-exam-mid-psycho'), false, 'psycho 未选须拦');
  const ev2 = G.scenes.pick(t, 'midday');
  assert.strictEqual(ev2 && ev2.id, 'mn-exam-mid-math',
    'week8 非 golden 段直取面应落 mn-exam-mid-math（唯一合格 main 桶候补）');
});

module.exports = { cases };
