// tests/ui-smoke.test.js — 假 DOM 下走通:挂载/选点/选行动/推进/事件插播/上课段/终局
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const dom = require('./fake-dom');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

function fakeStore() {
  const m = {};
  return { getItem: k => (k in m ? m[k] : null),
           setItem: (k, v) => { m[k] = String(v); },
           removeItem: k => { delete m[k]; },
           _dump: m };
}
// Task 10：mountUI(opts) 注入口。默认（无 opts）= 旧形制：已选课直落 plan、rngCounter 0。
// opts.seed 给新局种子；opts.enrolledCourses 手工注课（跳过选课界面）。
// D2 引导环境：opts.tut='fresh'=留空键（首启面）；opts.tut=<值>=预置；
// opts.noStore=无 localStorage 环境；缺省=老玩家 done（既有一切钉零引导 DOM 扰动）。
const UI_FILES = ['data/config.js','data/courses.js','data/locations.js','data/activities.js',
  'data/events/scripted.js','data/npcs.js','data/skills.js','data/tutorial.js','js/state.js','js/rng.js','js/clock.js','js/content.js',
  'js/schedule.js','js/map.js','js/economy.js','js/fatigue.js','js/activities.js',
  'js/dialogue.js','js/rules.js','js/effects.js','js/skills.js','js/events.js','js/scenes.js',
  'js/enrollment.js','js/exams.js','js/intel.js','js/save.js','js/tutorial.js','js/main.js','js/ui.js'];
function mountUI(opts) {
  opts = opts || {};
  const c = H.makeContext();
  const doc = dom.makeDom();
  c.document = doc;                     // 无 setInterval:打字机走"点击补全"路径(P-e)
  c.localStorage = fakeStore();         // Task 9 修复环:ctx 挂 fakeStore,dev 存/读档真走通
  if (opts.noStore) delete c.localStorage;
  else if (opts.tut === 'fresh') { /* 留空键＝从未看过引导 */ }
  else if (opts.tut !== undefined) c.localStorage.setItem('ucls:tutorial', String(opts.tut));
  else c.localStorage.setItem('ucls:tutorial', 'done');
  // P3e-final I-2：装载清单可外挂模块（opts.extraFiles，如 'js/audio.js'）。插入位=js/ui.js
  // 之前，与 index.html 的生产装载序同口径（audio.js 先于 ui.js，由 tests/audio.test.js 的
  // 接线钉守那边）。缺省不外挂 ⇒ 既有一切钉的装载面逐字不变（基线零扰动）。
  const files = UI_FILES.slice();
  (opts.extraFiles || []).forEach(f => {
    if (files.indexOf(f) >= 0) return;                 // 去重：清单里已有即不重复装载
    const at = files.indexOf('js/ui.js');
    files.splice(at < 0 ? files.length : at, 0, f);
  });
  files.forEach(f => H.load(c, f));
  const state = c.Game.state.createInitialState(opts.seed == null ? 1 : opts.seed);
  state.flags.ui = { speed: c.Game.data.config.DEFAULT_TEXT_SPEED };
  if (opts.enrolledCourses) {
    state.enrolled = true;
    state.courses = opts.enrolledCourses.slice();
  } else if (opts.seed == null) {
    // 旧形制：等价现网直落 plan——手工注课。pool() 首抽烧 1 次 counter（之后再调即读
    // enrollPool 缓存，幂等零烧），随即三行还原「未抽样」零偏移基线（rngCounter=0、
    // enrollPool=[]），既有走查钉的 ambient 序列不破。
    // P3b 最小适配（简报 Step4.5）：取 pool 前 4 且跳过同组重复班次——互斥双班次
    // （cs/csadv、ds_w/ds_l）同注入 courses 语义怪；pool 候选已不含 required 保底条目。
    state.enrolled = true;
    (function () {
      const seenG = {};
      for (const id of c.Game.enrollment.pool(state)) {
        const g = c.Game.enrollment.courseById(id).group;
        if (g && seenG[g]) continue;
        if (g) seenG[g] = 1;
        state.courses.push(id);
        if (state.courses.length === 4) break;
      }
    })();
    state.rngCounter = 0;
    state.enrollPool = [];
  }
  c.Game.ui.mount(state);               // mountWith 同函数别名；旧形制调用点 mountUI() 不动
  return { c, doc: doc.getElementById('app'), api: c.Game.ui };
}
function tapLine(ui) {
  const b = dom.findButton(ui, '下一句') || dom.findButton(ui, '补全整句');
  b.click();
}
function drainScene(c, ui) {              // 把当前 node 台词点到放完
  let guard = 0;
  while (!c.Game.dialogue.done() && guard++ < 400) tapLine(ui);
  assert.ok(c.Game.dialogue.done(), '台词应能被点击推进到放完');
}

test('ui: 挂载生成完整骨架(状态栏/三条属性条/地图/行动/推进/设置)', () => {
  const { doc: ui, api } = mountUI();
  assert.ok(api.state, 'Game.ui.state 应暴露(P-d)');
  ['statusbar', 'tiers', 'map-grid', 'actions', 'advance'].forEach(
    cls => assert.ok(dom.hasClass(ui, cls), '缺容器 ' + cls));
  assert.strictEqual(ui.descendants().filter(n => /(^|\s)stat-card(\s|$)/.test(n.className)).length, 4,
    'P3j-W1：HUD 四张状态卡（精力/金钱/疲劳/压力）');
});

test('ui: 空闲段——选地点→选行动→推进→history 更新', () => {
  const { c, api } = mountUI();
  const ui = c.document.getElementById('app');
  api.state.courses = [];                       // 全周空闲,聚焦主循环
  api.state.week = 14;                          // Task11 内容移位：lib morning 在 w1-7 会被
                                                // sc-k-*（w4-13 还有 sc-003）插播 scene 态、
                                                // step 被挂起；出窗保「step 即记段」原语义
  const before = api.state.history.length;
  dom.findButton(ui, '图书馆主馆').click();          // W-A：点地点=开详情弹窗（不直接移动）
  assert.ok(dom.findNode(ui, '可以干什么'), '点地点应弹详情窗（可干什么分区在场）');
  dom.findButton(ui, '前往这里').click();            // 弹窗内「前往」才移动
  dom.findButtonExact(ui, '自习').click();
  dom.findButton(ui, '推进本段').click();
  const h = api.state.history;
  assert.strictEqual(h.length, before + 1);
  assert.strictEqual(h[h.length - 1].category, 'study');
});

test('ui: 事件插播——scene 台词→选项→reply→先演后结算', () => {
  const { c, api } = mountUI();
  const ui = c.document.getElementById('app');
  const s = api.state;
  s.courses = []; s.location = 'dorm'; s.week = 2; s.day = 7; s.slot = 3;  // golden
  s.flags.ui.speed = 'off';
  const m0 = s.resources.money;
  dom.findButton(ui, '推进本段').click();       // 命中 sc-001,进入 scene 态
  drainScene(c, ui);                            // 放完 scene 台词才出选项
  assert.ok(dom.findButton(ui, '恶补到吐'), '应出 sc-001 选项');
  dom.findButton(ui, '点杯奶茶压一压').click();
  drainScene(c, ui);                            // reply 放完即结算+推进
  // golden 是每日末段:这一推必然跨天(第7天→第2周…第3周周一),
  // economy 的日餐费与跨周固定支出会一并入账,断言按实际账面精确核算(不放宽)。
  const cfg = c.Game.data.config;
  const autoCharges = cfg.MEAL_PER_DAY + cfg.MISC_PER_WEEK + cfg.FLEX_PER_WEEK;
  const allowanceIn = cfg.ALLOWANCE_WEEKS.indexOf(s.week) >= 0 ? cfg.ALLOWANCE : 0;
  assert.strictEqual(s.resources.money, m0 - 12 - autoCharges + allowanceIn);
  assert.strictEqual(s.flags.guilt_treat, true);
  assert.strictEqual(s.readNodes['sc-001'], true);
  assert.strictEqual(s.settledCount, 1);
});

test('ui: 已读事件再遇可快进(短卡 sc-007 第二次点击直落到底)', () => {
  const { c, api } = mountUI();
  const ui = c.document.getElementById('app');
  const s = api.state;
  s.courses = []; s.location = 'dorm'; s.week = 10; s.day = 1; s.slot = 3;  // sc-001 出窗,sc-007 once:false 常驻;须落在 golden 才挂得上
  s.readNodes['sc-007'] = true;
  s.flags.ui.speed = 'off';
  dom.findButton(ui, '推进本段').click();
  drainScene(c, ui);                                  // scene 也需点击推进(instant 一行一下)
  dom.findButton(ui, '笑两分钟,睡觉').click();
  drainScene(c, ui);
  assert.strictEqual(s.settledCount, 1);              // 快进路径同样走通并结算
});

test('ui: 上课段支持翘课切换，默认去上课记录 class，点翘课后可自由行动或记录 skip', () => {
  const { c, api } = mountUI();
  const ui = c.document.getElementById('app');
  api.state.courses = ['math'];                       // 周一 morning 有课
  api.render();                                       // 改完状态手动重渲染
  const skip = dom.findButton(ui, '翘课');
  assert.ok(skip && !skip.disabled, '翘课按钮应可交互');
  dom.findButton(ui, '推进本段').click();
  assert.strictEqual(api.state.history[0].category, 'class');
  api.state.day = 3; api.state.slot = 0; api.state.pendingAction = null;
  api.render();                                       // 周三 morning 也有 math
  dom.findButton(ui, '翘课').click();
  dom.findButton(ui, '推进本段').click();
  assert.strictEqual(api.state.history[1].category, 'skip');
});

test('ui: 点满一学期后显示结算文案且推进禁用', () => {
  const { c, api } = mountUI();
  const ui = c.document.getElementById('app');
  api.state.flags.ui.speed = 'off';
  let guard = 0;
  while (!api.state.ended && guard++ < 20000) {
    if (!c.Game.dialogue.done()) drainScene(c, ui);            // 台词先放完
    const anyCh = ui.descendants().filter(n => n.tag === 'button' &&
      (' ' + n.className + ' ').indexOf(' choice ') >= 0)[0];
    if (anyCh) { anyCh.click(); drainScene(c, ui); continue; } // 选了就演 reply 再推进
    const adv = dom.findButton(ui, '推进本段');
    if (!adv || adv.disabled) break;
    adv.click();
  }
  assert.ok(api.state.ended);
  assert.ok(dom.findNode(ui, '本学期结束'), '应有终局文案');
});

test('ui: 数值静默——正常界面(textContent 汇总)无 +/- 号与资源键名泄漏', () => {
  const { c, api } = mountUI();
  const ui = c.document.getElementById('app');
  const texts = ui.descendants().map(n => n._text).join('|');
  assert.strictEqual(texts.indexOf('+12'), -1);
  ['money', 'energy', 'fatigue', 'stress'].forEach(
    k => assert.strictEqual(texts.indexOf(k), -1, '泄漏资源键 ' + k));
});

test('ui: 已读事件 scene 整句立现(打字机路径不被触发)', () => {
  const { c, api } = mountUI();
  const ui = c.document.getElementById('app');
  const s = api.state;
  s.courses = []; s.location = 'dorm'; s.week = 10; s.day = 1; s.slot = 3;
  s.readNodes['sc-007'] = true;
  s.flags.ui.speed = 'mid';                        // 非 off：未读会进逐字态且无 timer 出字
  dom.findButton(ui, '推进本段').click();
  assert.ok(dom.findNode(ui, '睡前你刷了一会儿表白墙。'), '已读首句应整句立现');
  assert.ok(dom.findButton(ui, '下一句'), '不应显示"补全整句"(即不处于 typing 态)');
});

test('ui: 结算明细含事件增量——sc-001 场景事件钱-12 上明细(策划审计面)', () => {
  const { c, api } = mountUI();
  const ui = c.document.getElementById('app');
  const s = api.state;
  s.courses = []; s.location = 'dorm'; s.week = 2; s.day = 7; s.slot = 3;  // 同"事件插播"测试 setup
  s.flags.ui.speed = 'off';
  dom.findButton(ui, '推进本段').click();
  drainScene(c, ui);
  dom.findButton(ui, '点杯奶茶压一压').click();
  drainScene(c, ui);
  dom.findButton(ui, '结算明细').click();                                  // 打开 dev 面板
  const lines = ui.descendants()
    .filter(n => (' ' + n.className + ' ').indexOf(' dev-line ') >= 0)
    .map(n => n._text);
  const sceneLine = lines.filter(t => t.indexOf('sc-001') >= 0)[0];
  assert.ok(sceneLine, '结算明细应有 scene 事件条目(sc-001)');
  assert.ok(sceneLine.indexOf('事件') >= 0 && sceneLine.indexOf('钱-12') >= 0,
            '事件条目应带中文标签与增量: ' + sceneLine);
});

test('ui: 活体 state JSON 往返(flags.ui 经交互更新后仍可序列化)', () => {
  const { c, api } = mountUI();
  const ui = c.document.getElementById('app');
  dom.findButton(ui, '速度').click();              // cycleSpeed 交互改 flags.ui.speed
  const round = JSON.parse(JSON.stringify(api.state));   // stringify/parse 不抛即通过
  assert.strictEqual(round.flags.ui.speed, api.state.flags.ui.speed);  // 跨 realm 只比值(vm 上下文原型不同)
});

// Task 9: dev 抽屉存/读档按钮。修复环后 mountUI 已载 save.js+fakeStore:此处按钮走通也不炸。
test('ui: dev 抽屉存/读档按钮存在,在场存储下点击不炸(修复环后 mountUI 已接 fakeStore,走的是在场路径)', () => {
  const { c, api } = mountUI();
  const ui = c.document.getElementById('app');
  const toggle = dom.findButton(ui, '结算明细');
  if (toggle) toggle.click();
  api.render();
  assert.ok(dom.findButton(ui, '存档'), '缺存档按钮');
  assert.ok(dom.findButton(ui, '读档'), '缺读档按钮');
  dom.findButton(ui, '存档').click();      // vm 无 localStorage:软失败
  dom.findButton(ui, '读档').click();      // null → 不动作
  assert.ok(true);
});

// ---- Task 9 修复环第 1 轮 ----
// 引用保持钉测:存档→改活体 money→点读档→api.state 仍是挂载时同一引用、money 回滚、
// 读档后"推进本段"的 step 作用在同一对象上(history 增长)。
test('ui: 存→读档引用保持——api.state 同一对象、money 回滚、读档后 step 同对象生效', () => {
  const { c, api } = mountUI();
  const ui = c.document.getElementById('app');
  const st = api.state;
  st.courses = [];
  st.week = 14;                                 // Task11 内容移位：同「空闲段」钉，避开
                                                // w1-13 lib morning 的 sc-k/sc-003 插播
                                                // （须先于存档，读档回放的即是此周）
  st.resources.money = 999;
  dom.findButton(ui, '结算明细').click();          // 开 dev 抽屉
  dom.findButton(ui, '存档').click();
  st.resources.money = 1;                          // 篡改活体账本
  dom.findButton(ui, '读档').click();
  assert.strictEqual(api.state, st, '读档后 Game.ui.state 必须仍是挂载时同一引用');
  assert.strictEqual(st.resources.money, 999, 'money 应回滚到存档值');
  const before = st.history.length;
  dom.findButton(ui, '图书馆主馆').click();
  dom.findButton(ui, '前往这里').click();            // W-A：点地点开弹窗→前往才移动
  dom.findButtonExact(ui, '自习').click();
  dom.findButton(ui, '推进本段').click();
  assert.strictEqual(st.history.length, before + 1, '读档后 step 应作用于同一对象');
  assert.strictEqual(api.state, st);
});

// scene 中读档的呈现态重置钉:旧事件选项必须被清空(防 afterPlay 残留双结算)。
test('ui: scene 中读档重置呈现态——旧事件选项清空,不再残留可点的 choice 按钮', () => {
  const { c, api } = mountUI();
  const ui = c.document.getElementById('app');
  const s = api.state;
  s.courses = []; s.location = 'dorm'; s.week = 2; s.day = 7; s.slot = 3;  // golden: sc-001
  s.flags.ui.speed = 'off';
  dom.findButton(ui, '结算明细').click();
  dom.findButton(ui, '存档').click();              // 存于进 scene 之前
  dom.findButton(ui, '推进本段').click();          // 命中 sc-001 → scene 态
  drainScene(c, ui);                               // 放完台词出选项
  assert.ok(dom.findButton(ui, '点杯奶茶压一压'), '前置: 应出 sc-001 选项');
  dom.findButton(ui, '读档').click();              // scene 中读档
  assert.ok(!dom.findButton(ui, '点杯奶茶压一压'), '读档后旧事件选项应被清空(phase 回 plan)');
});

// 灌回 flags 兜底钉:存档缺 flags(手造)→ 读档后速度按钮不抛、speed 回默认。
test('ui: 读档 flags 兜底——存档缺 flags 时读档后速度点击不抛且回默认速度', () => {
  const { c, api } = mountUI();
  const ui = c.document.getElementById('app');
  const st = api.state;
  st.courses = [];
  const saved = JSON.parse(JSON.stringify(st));
  delete saved.flags;                              // 模拟缺 flags 的旧档/外部档
  c.localStorage.setItem('ucls:save:v1',
    JSON.stringify({ version: c.Game.data.config.SAVE_VERSION, state: saved }));
  dom.findButton(ui, '结算明细').click();
  assert.doesNotThrow(() => dom.findButton(ui, '读档').click());
  assert.strictEqual(st.flags.ui.speed, c.Game.data.config.DEFAULT_TEXT_SPEED,
    'flags 缺失应兜底为默认打字速度');
  assert.doesNotThrow(() => dom.findButton(ui, '速度').click());
});

// ---- Task 10 / P3d 单页选课（用户 2026-10-13 指令 #5：三步向导废止改单页）----
// 具名替换（铁律登记）：行定位三件套 betLabel/betNode/betOf/enrollRow 保留同形
// （'投豆·<课程名>：<豆数>' 文案不变）；clickRel/stepTo（±5 驱动）与 gotoStep（三步
// 导航）废止，换 betInput/setBet（数字输入框面：写 value→触发 input→触发 change，
// 对应真浏览器「键入→提交」两事件）。
function betLabel(c, id) { return '投豆·' + c.Game.enrollment.courseById(id).name + '：'; }
function betNode(ui, c, id) { return dom.findNode(ui, betLabel(c, id)); }
function betOf(ui, c, id) {
  const t = betNode(ui, c, id).textContent;
  return +t.slice(t.lastIndexOf('：') + 1);
}
function enrollRow(ui, c, id) { return betNode(ui, c, id).parent; }
function betInput(ui, c, id) {
  return enrollRow(ui, c, id).descendants().find(n => n.tag === 'input');
}
function setBet(ui, c, id, v) {
  const inp = betInput(ui, c, id);
  inp.value = String(v);
  (inp.listeners.input || []).forEach(f => f({ type: 'input' }));
  (inp.listeners.change || []).forEach(f => f({ type: 'change' }));
}
function totalText(ui) {
  const n = ui.descendants().find(k => /(^|\s)enroll-total(\s|$)/.test(k.className));
  return n ? n.textContent : '';
}
test('P3d 单页选课：一屏含网格/过滤/课程行/确认闸，无步骤导航；校验行+确认进 plan', () => {
  const { c, doc: ui, api } = mountUI({ seed: 3 });        // 新形态：fresh 未选课局
  assert.ok(dom.hasClass(ui, 'weekgrid'), '周网格与课程行同屏');
  assert.ok(dom.findButton(ui, '确认选课'), 'P3d 单页：确认闸首屏在场（具名替换旧「步骤一/二无确认钮」三步闸语义）');
  assert.ok(!dom.findButton(ui, '下一步') && !dom.findButton(ui, '上一步'),
    '步骤导流钮废止');
  assert.ok(!dom.findButton(ui, '① 总览'), '三步导航钮废止');
  assert.ok(dom.findButtonExact(ui, '全部'), '类别过滤 chip 同屏');
  const rows = c.Game.enrollment.pool(api.state);
  setBet(ui, c, rows[0], 20);
  assert.strictEqual(betOf(ui, c, rows[0]), 20, '输入框直投');
  assert.ok(totalText(ui).indexOf('已投 20/100') >= 0, '总额行实时：' + totalText(ui));
  assert.ok(dom.findNode(ui, '总学分（暂含投注 1 门）'), '学分窗校验行带暂定口径标注');
  assert.strictEqual(api.state.enrolled, false, '未点确认不落账');
  setBet(ui, c, rows[0], 0);
  dom.findButton(ui, '确认选课').click();
  assert.strictEqual(api.state.enrolled, true, '零投注=全保底（14 学分在窗内）可确认');
  assert.ok(api.state.courses.length > 0);
  assert.ok(!dom.findButton(ui, '确认选课'), '确认后选课面板应撤下');
});

test('P3d 投豆硬上限：单门 60 钳 + 总额 100 事前钳（不再整单拒）+ 负数/非法当零', () => {
  const { c, doc: ui, api } = mountUI({ seed: 3 });
  const rows = c.Game.enrollment.pool(api.state);
  setBet(ui, c, rows[0], 999);
  assert.strictEqual(betOf(ui, c, rows[0]), 60, '单门上限 60 钳住');
  setBet(ui, c, rows[1], 999);
  assert.strictEqual(betOf(ui, c, rows[1]), 40, '总额硬上限事前拦截：第二门钳到 40（60+40=100）');
  assert.ok(totalText(ui).indexOf('已投 100/100') >= 0, totalText(ui));
  assert.ok(!dom.findNode(ui, '选课未生效'), '超总额已在输入面消化，不再走整单拒绝路');
  setBet(ui, c, rows[1], -5);
  assert.strictEqual(betOf(ui, c, rows[1]), 0, '负数当零');
  setBet(ui, c, rows[1], 'abc');
  assert.strictEqual(betOf(ui, c, rows[1]), 0, '非法输入当零');
  assert.strictEqual(api.state.enrolled, false, '投豆全程零写 state');
});

test('P3d 换投互斥班次：cs 满 60 后直改投 csadv 60 ⇒ 全额生效不被旧占位钳半（W1 修复环：清零先于钳制）', () => {
  const { c, doc: ui } = mountUI({ seed: 2 });
  setBet(ui, c, 'cs', 60);
  setBet(ui, c, 'csadv', 60);
  assert.strictEqual(betOf(ui, c, 'csadv'), 60, '同组他门豆先回池，本门按新余量可投满 60');
  assert.strictEqual(betOf(ui, c, 'cs'), 0);
  assert.ok(totalText(ui).indexOf('已投 60/100') >= 0, totalText(ui));
});

test('V2b 一时段一课 UI：投注一门后，与之同段冲突（且非互斥班次）的他门投注自动清零', () => {
  for (let seed = 0; seed < 40; seed++) {
    const { c, doc: ui, api } = mountUI({ seed });
    const pool = c.Game.enrollment.pool(api.state);
    let pair = null;
    for (let i = 0; i < pool.length && !pair; i++)
      for (let j = i + 1; j < pool.length; j++) {
        const ga = c.Game.enrollment.courseById(pool[i]).group, gb = c.Game.enrollment.courseById(pool[j]).group;
        if (c.Game.enrollment.timeConflicts(pool[i], pool[j]) && ga !== gb) { pair = [pool[i], pool[j]]; break; }
      }
    if (!pair) continue;
    setBet(ui, c, pair[0], 30);
    setBet(ui, c, pair[1], 20);
    assert.strictEqual(betOf(ui, c, pair[0]), 0,
      `seed${seed} 时段冲突：${pair[0]} 应被后投的 ${pair[1]} 清零（一时段一课）`);
    assert.strictEqual(betOf(ui, c, pair[1]), 20, '后投注者保留其豆');
    return;
  }
  assert.fail('40 seed 内未找到同段冲突且非互斥组的池内课程对（排课数据异常）');
});

test('P3d 网格叠格：投注课即在周网格标「·暂」并挂 wg-bet，撤投即复原（具名补回旧 D1 确认页钉语义）', () => {
  const { c, doc: ui } = mountUI({ seed: 3 });
  const rows = c.Game.enrollment.pool(c.Game.ui.state);
  setBet(ui, c, rows[0], 20);
  assert.ok(dom.findNode(ui, '·暂'), '投注课网格格应带「·暂」后缀');
  const betCells = ui.descendants().filter(n => /(^|\s)wg-bet(\s|$)/.test(n.className));
  assert.ok(betCells.length > 0, '投注格应挂 wg-bet 描边类');
  setBet(ui, c, rows[0], 0);
  assert.ok(!dom.findNode(ui, '·暂'), '撤投后叠格复原');
});

test('P3d 拒绝带与收敛活路径：全铺投注确认 ⇒ 或整单拒(enroll-err 在场)或已中签过窗；卸豆重试终可 enrolled（具名补回旧「整单拒→err 带→卸豆重试」钉语义）', () => {
  const { c, doc: ui, api } = mountUI({ seed: 3 });
  const rows = c.Game.enrollment.pool(api.state);
  rows.forEach(id => setBet(ui, c, id, 10));           // 硬上限内铺满（钳后总额 ≤100）
  dom.findButton(ui, '确认选课').click();
  if (!api.state.enrolled) {
    assert.ok(dom.findNode(ui, '选课未生效'), '未落账必走 enroll-err 带');
    assert.ok(dom.hasClass(ui, 'enroll-err'), 'enroll-err class 在场');
  }
  for (let a = 0; a < 40 && !api.state.enrolled; a++) {
    rows.forEach(id => setBet(ui, c, id, 0));
    setBet(ui, c, rows[0], 1);
    dom.findButton(ui, '确认选课').click();
  }
  assert.strictEqual(api.state.enrolled, true, '卸豆重试收敛是活路径（B1 勘注①沿袭）');
});

test('P3d 同组覆盖：投 cs 30 再投 csadv 20 ⇒ 只剩 csadv=20、总额回落（豆不双花）', () => {
  const { c, doc: ui } = mountUI({ seed: 2 });     // seed2 自然池含 cs+csadv 互斥双班次
  setBet(ui, c, 'cs', 30);
  assert.strictEqual(betOf(ui, c, 'cs'), 30);
  setBet(ui, c, 'csadv', 20);
  assert.strictEqual(betOf(ui, c, 'csadv'), 20);
  assert.strictEqual(betOf(ui, c, 'cs'), 0, '同组后到覆盖：前者投注清零退回豆池');
  assert.ok(totalText(ui).indexOf('已投 20/100') >= 0, 'enroll-total 应回落到 20：' + totalText(ui));
});

test('P3d 保底课不进选课列表：无「教务代选」行无投豆控件，输入框数=池条目数', () => {
  const { c, doc: ui, api } = mountUI({ seed: 3 });
  assert.ok(!dom.findNode(ui, '教务代选'),
    'P3d：保底课不再在列表占位（具名替换旧「教务已排组头 6 条·不可投」钉——占位面按用户指令撤除）');
  assert.ok(!dom.findButton(ui, '教务已排'), '「教务已排」组头撤除');
  const inputs = ui.descendants().filter(n => /(^|\s)enroll-bet-input(\s|$)/.test(n.className));
  assert.strictEqual(inputs.length, c.Game.enrollment.pool(api.state).length,
    '每池条目恰一枚意愿值输入框（V1 表格；搜索框另类不计），保底课零投豆控件');
});

test('P3d 卡面信息瘦身（V1 表格列）：课程/学分/热度/教师/时间/教室列在场，复习/点名/给分上限/硬度/精力与「详见」全撤', () => {
  const { c, doc: ui } = mountUI({ seed: 3 });
  const rows = ui.descendants().filter(n => /(^|\s)enroll-row(\s|$)/.test(n.className));
  assert.ok(rows.length > 0, '课程行在场');
  const texts = [];
  rows.forEach(r => (function walk(n) { (n.children || []).forEach(k => { texts.push(k.textContent || ''); walk(k); }); })(r));
  const joined = texts.join('\n');   // P3j-W1：只扫课程行（HUD 状态卡有「精力」标签，不应误伤本瘦身钉）
  ['点名', '复习', '给分上限', '硬度', '精力'].forEach(w =>
    assert.ok(joined.indexOf(w) < 0, 'P3d 信息瘦身：课程行面上不暴露收纳字段: ' + w));
  assert.ok(!dom.findButton(ui, '详见'), '「详见」收纳层废止');
  const pops = ['冷门', '普通', '热门', '爆款'];
  rows.forEach(r => {
    const pop = r.descendants().find(n => /(^|\s)c-pop(\s|$)/.test(n.className));
    const credit = r.descendants().find(n => /(^|\s)c-credit(\s|$)/.test(n.className));
    const time = r.descendants().find(n => /(^|\s)c-time(\s|$)/.test(n.className));
    assert.ok(pop && pops.indexOf(pop.textContent) >= 0, '热度列成档：' + (pop && pop.textContent));
    assert.ok(credit && /^\d+$/.test(credit.textContent), '学分列数字：' + (credit && credit.textContent));
    assert.ok(time && /周[一二三四五]|课次灵活/.test(time.textContent), '时间列：' + (time && time.textContent));
  });
});

// ---- P3d 单页选课其余钉（具名替换旧 D1 三步钉，语义不弱化）----
test('P3d 过滤：只看专业课 chip ⇒ 非 major 行消失、major 行在场（V1 表格 c-name 列定位）', () => {
  const { c, doc: ui, api } = mountUI({ seed: 3 });
  dom.findButtonExact(ui, '专业课').click();                    // chip（组头文案带「（N 条」后缀不撞）
  const names = ui.descendants().filter(n => /(^|\s)c-name(\s|$)/.test(n.className)).map(n => n.textContent);
  const pool = c.Game.enrollment.pool(api.state);
  pool.forEach(id => {
    const co = c.Game.enrollment.courseById(id);
    const inField = names.indexOf(co.name) >= 0;
    if (co.category === 'major') assert.ok(inField, id + ' major 行应在场');
    else assert.ok(!inField, id + ' 非 major(' + co.category + ') 应被过滤');
  });
});

test('P3d 抽屉：点组头折叠该组课程行消失、再点恢复', () => {
  const { c, doc: ui } = mountUI({ seed: 3 });
  const name = c.Game.enrollment.courseById('ds_w').name;   // ds_w star 恒进池、属专业课组
  assert.ok(dom.findNode(ui, name), '默认全展开应见专业课课程行');
  dom.findButton(ui, '专业课（').click();
  assert.ok(!dom.findNode(ui, name), '折叠后该组课程行应消失');
  dom.findButton(ui, '专业课（').click();
  assert.ok(dom.findNode(ui, name), '再点恢复展开');
});

test('P3d 周末无课：数据层零 day≥6 课次；周网格 5 列×4 段=20 格', () => {
  const { c, doc: ui } = mountUI({ seed: 3 });
  c.Game.data.courses.forEach(co => (co.meets || []).forEach(m =>
    assert.ok(m.day <= 5, co.id + ' 违规周末排课: day' + m.day)));
  const wg = ui.descendants().find(n => /(^|\s)weekgrid(\s|$)/.test(n.className));
  const cells = wg.descendants().filter(n => /(^|\s)wg(\s|$)/.test(n.className));
  assert.strictEqual(cells.length, 20, '周一~周五 × 4 段 = 20 格');
});

test('P3d 铁律：过滤/折叠/投豆/重复渲染零烧 rng——pool 引擎缓存幂等钉', () => {
  const { c, doc: ui, api } = mountUI({ seed: 3 });
  const rc = api.state.rngCounter;
  assert.ok(api.state.enrollPool.length === 10, 'pool 已在建档/首渲时缓存进 enrollPool');
  const rows = c.Game.enrollment.pool(api.state);
  setBet(ui, c, rows[0], 30);
  dom.findButton(ui, '专业课（').click();                       // 折叠
  assert.ok(!dom.findNode(ui, c.Game.enrollment.courseById('ds_w').name), '折叠生效');
  dom.findButton(ui, '专业课（').click();                       // 再展开
  dom.findButtonExact(ui, '全部').click();
  c.Game.ui.render(); c.Game.ui.render();
  assert.strictEqual(api.state.rngCounter, rc, '选课任意操作不新增抽样（四入口铁律）');
});

test('P3d 修复环沿袭：出窗校验行标 bad 且确认钮仍可点——不预禁用（B1 勘注①：重试收敛是活路径）', () => {
  const { c, doc: ui } = mountUI({ seed: 3 });
  // 每门 5 豆铺满池（同组后到覆盖 ⇒ 实际 9 门有投注）：14 保底 + 19 投注学分 = 33 > 30 出窗
  const seenG = {};
  c.Game.enrollment.pool(c.Game.ui.state).forEach(id => {
    const co = c.Game.enrollment.courseById(id);
    if (co.group && seenG[co.group]) return;
    if (co.group) seenG[co.group] = 1;
    setBet(ui, c, id, 5);
  });
  const verify = dom.findNode(ui, '总学分（暂含投注');
  assert.ok(verify, '应有学分窗校验行');
  assert.ok(/bad/.test(verify.className), '出窗应标 bad：' + verify.className);
  assert.ok(verify.textContent.indexOf('重试') >= 0,
    '文案不得断死路（引擎抽签落选可收缩学分）：' + verify.textContent);
  const confirm = dom.findButton(ui, '确认选课');
  assert.ok(confirm && confirm.disabled === false, '出窗时确认钮必须仍可点（不预禁用）');
  // 引擎实况（本 seed 实测）：抽签落选可把学分收缩回窗内并整单通过——正是「别掐死重试
  // 活路」这条勘注的根据。故此钉只锁「可点+不抛」，不断 enrolled 终值（终值属抽签面）。
  assert.doesNotThrow(() => confirm.click());
});

// ---- P3c D3 §12.5 呈现层零冲突子集（时间头时钟 / 档位图标 / 配色与段光照）----
function clockNodes(ui) {
  return ui.descendants().filter(n => n.tag === 'span' && /(^|\s)clock(\s|$)/.test(n.className));
}
function statCards(ui) {
  return ui.descendants().filter(n => /(^|\s)stat-card(\s|$)/.test(n.className));
}
function tierNodes(ui) { return statCards(ui); }   // P3j-W1：档位→状态卡，别名保旧调用点
function fillPct(card) {
  const f = card.descendants().find(n => /(^|\s)stat-fill(\s|$)/.test(n.className));
  return f ? parseFloat(f.style.width || '0') : NaN;
}

test('D3 时间头：第X周·周Y·段名 + 一排 4 个时钟图标（已过灰/当前亮/未至淡）', () => {
  const { c, doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math', 'eng'] });
  const s = api.state;
  s.week = 3; s.day = 2; s.slot = 1;                      // 下午（midday）
  api.render();
  const head = dom.findNode(ui, '第3周 · 周二 · 下午');
  assert.ok(head, '时间头应给周/星期/段名三段：' + ui.descendants().map(n => n._text).join('|'));
  const clocks = clockNodes(ui);
  assert.strictEqual(clocks.length, 4, '一天四段 ⇒ 4 枚时钟图标');
  assert.ok(/(^|\s)past(\s|$)/.test(clocks[0].className), '早段已过应标 past');
  assert.ok(/(^|\s)now(\s|$)/.test(clocks[1].className), '当前段应标 now');
  assert.ok(/(^|\s)next(\s|$)/.test(clocks[2].className) &&
    /(^|\s)next(\s|$)/.test(clocks[3].className), '未至段应标 next');
  // E1 字形改造（2026-10-13 晨裁）：时钟=CSS 表盘 span，零文本字符（原 🕖🕛🕕🕗 emoji 撤除）。
  clocks.forEach(n => assert.strictEqual(n.textContent, '',
    '时钟应零字体依赖（CSS 画形）：' + n.textContent));
  clocks.forEach(n => assert.ok(/clock-(morning|midday|evening_class|golden)/.test(n.className),
    '段类 clock-<slot> 是 CSS 指针角度的挂载位：' + n.className));
});

// P3j-W1：连续填充条折算回「4 档」语义（ceil，0 值给 0），复验旧档位/零值/金钱分母断言。
function cellCounts(card) {
  const p = fillPct(card);
  return { total: 4, filled: (p <= 0 ? 0 : Math.ceil(p / 25)) };
}
function glyphOf(card) {
  const g = card.descendants().filter(n => /(^|\s)stat-glyph(\s|$)/.test(n.className));
  return g.length === 1 ? g[0].className : 'x'.repeat(g.length);
}

test('E1 档位格符 + U4 数值可见：四资源各 1 枚 CSS 字形+4 格+数字读数（.tier-num 精确等于 state 值），warn/low 与压力脸差分照旧', () => {
  const { c, doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math', 'eng'] });
  const s = api.state;
  s.resources.energy = 40; s.resources.fatigue = 60; s.attrs.stress = 90;
  api.render();
  const tiers = tierNodes(ui);
  assert.strictEqual(tiers.length, 4, '精力/金钱/疲劳/压力四张状态卡');
  ['energy', 'money', 'fatigue', 'stress'].forEach(k =>
    assert.ok(tiers.some(n => n.className.indexOf('stat-' + k) >= 0), '缺状态卡 ' + k));
  // U4 口径反转（总纲 §12.5「数值要藏」作废）：状态卡必须显示精确数字读数。
  function num(k) {
    const t = tiers.find(n => n.className.indexOf('stat-' + k) >= 0);
    const numEl = t.descendants().find(n => /(^|\s)stat-num(\s|$)/.test(n.className));
    return numEl ? numEl.textContent : null;
  }
  assert.strictEqual(num('energy'), '40/100', '精力数字读数：' + num('energy'));
  assert.strictEqual(num('fatigue'), '60/80', '疲劳数字读数（分母 FATIGUE_CAP=80）：' + num('fatigue'));
  assert.strictEqual(num('stress'), '90/100', '压力数字读数：' + num('stress'));
  assert.ok(/^¥\d+$/.test(num('money')), '金钱读数带¥且为整数：' + num('money'));
  tiers.forEach(n => assert.strictEqual(cellCounts(n).total, 4, '每档位四格：' + n.className));
  assert.ok(glyphOf(tiers[0]).indexOf('g-energy') >= 0, '精力字形=电池（CSS 画形）：' + glyphOf(tiers[0]));
  assert.ok(glyphOf(tiers[1]).indexOf('g-money') >= 0, '金钱字形=圆币');
  assert.ok(glyphOf(tiers[2]).indexOf('g-fatigue') >= 0, '疲劳字形=温度计');
  assert.ok(glyphOf(tiers[3]).indexOf('g-face') >= 0, '压力字形=表情脸');
  assert.strictEqual(cellCounts(tiers[0]).filled, 2, '精力 40/100 ⇒ ceil(1.6)=2 格');
  assert.strictEqual(cellCounts(tiers[2]).filled, 3, '疲劳 60 ⇒ 3 格');
  assert.strictEqual(cellCounts(tiers[3]).filled, 4, '压力 90 ⇒ 4 格');
  assert.ok(/(^|\s)face-3(\s|$)/.test(glyphOf(tiers[3])),
    '压力脸按档位差分：4 档⇒face-3（原 😖 位）：' + glyphOf(tiers[3]));
  assert.ok(tiers.filter(n => /(^|\s)warn(\s|$)/.test(n.className)).length >= 2,
    '高疲劳+高压力应双 warn 标');
});

test('D3 配色与段光照（W-C 后纯时段自动驱动）：日间浅色·晚上/夜间自动切深；地图容器挂 lit-<段>；手动配色钮已删', () => {
  const { c, doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math', 'eng'] });
  const body = c.document.body;
  const s = api.state;
  s.slot = 0; api.render();
  assert.ok(/(^|\s)theme-light(\s|$)/.test(body.className), '上午段浅色：' + body.className);
  assert.ok(/(^|\s)seg-morning(\s|$)/.test(body.className), 'body 应带段类');
  s.slot = 2; api.render();
  assert.ok(/(^|\s)theme-dark(\s|$)/.test(body.className), '晚上段自动切深色：' + body.className);
  s.slot = 3; api.render();
  assert.ok(/(^|\s)theme-dark(\s|$)/.test(body.className), '夜间段自动切深色：' + body.className);
  const map = ui.descendants().filter(n => n.className.indexOf('map-grid') >= 0)[0];
  assert.ok(/(^|\s)lit-golden(\s|$)/.test(map.className), '地图随段换光：' + map.className);
  assert.ok(!dom.findButton(ui, '配色'), 'W-C：手动改配色钮已删除');
});

// D3 修复环钉（审查 #3/#6；E1 改造后以格符**结构**复验同一语义——替换具名，语义不弱化）
test('D3 修复环：零值给 0 格空态——耗尽与很低可分，压力 0 不吐 undefined', () => {
  const { c, doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math', 'eng'] });
  const s = api.state;
  s.resources.energy = 0; s.resources.money = 0; s.resources.fatigue = 0; s.attrs.stress = 0;
  api.render();
  const tiers = tierNodes(ui);
  assert.strictEqual(tiers.length, 4);
  assert.strictEqual(cellCounts(tiers[0]).filled, 0, '精力 0 应 0 格（空态）');
  assert.ok(tiers[0].className.indexOf('low') >= 0, '精力空态仍带 low 警示色');
  assert.strictEqual(cellCounts(tiers[1]).filled, 0, '金钱 0 应 0 格');
  assert.strictEqual(cellCounts(tiers[3]).filled, 0, '压力 0 应 0 格');
  assert.ok(/(^|\s)face-0(\s|$)/.test(glyphOf(tiers[3])),
    '压力 0 脸下标须钳位在 face-0：' + glyphOf(tiers[3]));
});

test('D3 修复环：金钱档位分母改 ALLOWANCE×2——初始余额不满格，破防掉格、余裕满格', () => {
  const { c, doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math', 'eng'] });
  const s = api.state;
  s.resources.money = 2000; api.render();       // 初始生活费面 ⇒ 半档，不再是旧口径的满格
  assert.strictEqual(cellCounts(tierNodes(ui)[1]).filled, 2, '2000/4000 ⇒ 2 格');
  s.resources.money = 1000; api.render();
  assert.ok(cellCounts(tierNodes(ui)[1]).filled <= 2, '1000 不得 ≥3 格');
  s.resources.money = 3900; api.render();
  assert.strictEqual(cellCounts(tierNodes(ui)[1]).filled, 4, '3900 余裕应满格');
});

test('E1 字形零字体依赖：ui.js/ui.css 源码扫描无 emoji 与 ▮▯ 字面，画形规则在场', () => {
  const fs = require('fs');
  const path = require('path');
  const uiSrc = fs.readFileSync(path.join(H.ROOT, 'js/ui.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(H.ROOT, 'styles/ui.css'), 'utf8');
  const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  assert.ok(!EMOJI.test(uiSrc), 'ui.js 源码应零 emoji 字面（豆腐块根治）');
  assert.ok(uiSrc.indexOf('▮') < 0 && uiSrc.indexOf('▯') < 0, 'ui.js 应零格符字面');
  assert.ok(!EMOJI.test(cssSrc), 'ui.css 源码应零 emoji 字面');
  assert.ok(cssSrc.indexOf('▮') < 0 && cssSrc.indexOf('▯') < 0, 'ui.css 应零格符字面');
  ['.clock::after', '.stat-fill', '.g-energy', '.g-money', '.g-fatigue',
   '.g-face::after', '.face-2'].forEach(sel =>
    assert.ok(cssSrc.indexOf(sel) >= 0, 'CSS 画形规则缺失：' + sel));
  assert.ok(!/@import/.test(cssSrc), '零 @import（file:// 契约）');
  assert.ok(!/url\((['"]?)(https?:)?\/\//.test(cssSrc),
    'url() 只许仓库相对路径，禁协议外链');
  // P3d 具名替换（用户 2026-10-13 美术波授权素材入库）：旧断言「零 url(」放宽为
  // 「url( 仅相对路径且指向 assets/」——收紧防外链、放开本仓素材，语义等价强化版：
  const urlRefs = cssSrc.match(/url\((['"]?)([^'")]+)\1\)/g) || [];
  urlRefs.forEach(u => assert.ok(/assets\/img\//.test(u),
    'url() 引用必须落在 assets/img/ 素材目录：' + u));
});

test('D3 铁律：光照/档位渲染零写 state、零烧 rng——同 seed 复放面不动', () => {
  const { c, doc: ui, api } = mountUI({ seed: 9, enrolledCourses: ['math', 'eng'] });
  const before = JSON.stringify(api.state);
  const rc = api.state.rngCounter;
  [0, 1, 2, 3].forEach(slot => { api.state.slot = slot; api.render(); });
  api.render();
  assert.strictEqual(api.state.rngCounter, rc, '呈现层不得新增抽样（四入口铁律）');
  api.state.slot = 0;                        // 上面为遍历段类改过 slot——还原后再比对面
  assert.strictEqual(JSON.stringify(api.state), before, '主题切换不写 state/存档');
});

test('P3d ADV 舞台三层：开场按当前地点着色背景、EVENT_SPEAKER 立绘在场、未知地点回退校门；零写 state 零烧 rng', () => {
  const { c, doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math', 'eng'] });
  const s = api.state;
  const rc = s.rngCounter;
  s.location = 'tea_street';
  const before = JSON.stringify(s);                          // 基线取在改 location 之后
  c.Game.ui.__test.renderSceneFor({ id: 'sc-002', scene: { lines: ['奶茶局开场。'] }, choices: [] });
  const bg = ui.descendants().find(n => /(^|\s)scene-bg(\s|$)/.test(n.className));
  assert.ok(bg && /bg-tea_street/.test(bg.style.backgroundImage || ''),
    'tea_street 应着专属图 bg-tea_street（P3f-W1 一地点一图）：' + (bg && bg.style.backgroundImage));
  const p = ui.descendants().find(n => /(^|\s)scene-portrait(\s|$)/.test(n.className));
  assert.ok(p && /p-roommate-neutral/.test(p.src || ''),
    'sc-002 说话人=赵一鸣（室友占位立绘 neutral）：' + (p && p.src));
  assert.ok(!/(^|\s)off(\s|$)/.test(p.className), '有立绘时不得挂 off');
  s.location = 'nowhere-xyz';
  c.Game.ui.__test.renderSceneFor({ id: 'sc-unknown-zzz', scene: { lines: ['x'] }, choices: [] });
  assert.ok(/bg-campus-gate/.test(bg.style.backgroundImage),
    '未知地点回退校门全景：' + bg.style.backgroundImage);
  assert.ok(/(^|\s)off(\s|$)/.test(p.className), '无说话人事件立绘槽隐藏');
  assert.strictEqual(s.rngCounter, rc, '舞台着色零抽样');
  s.location = 'tea_street';
  assert.strictEqual(JSON.stringify(s), before, '舞台零写 state（还原 location 后应等值）');
});

test('P3d ADV CSS：舞台分层/夜段滤镜/深浅双契约规则在场', () => {
  const fs = require('fs');
  const path = require('path');
  const cssSrc = fs.readFileSync(path.join(H.ROOT, 'styles/ui.css'), 'utf8');
  ['.scene-bg', '.scene-veil', '.scene-portrait',
   'body.theme-dark .scene-bg', 'body.theme-dark .scene-lines'].forEach(sel =>
    assert.ok(cssSrc.indexOf(sel) >= 0, '缺规则：' + sel));
  assert.ok(/body\.theme-dark \.scene-bg\s*\{[^}]*brightness\(\.5[0-9]/.test(cssSrc),
    '夜段背景压暗 filter 在场');
});

test('P3d 场景事件 scene.bg 覆写优先于地点映射', () => {
  const { c, doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math', 'eng'] });
  api.state.location = 'dorm';
  c.Game.ui.__test.renderSceneFor({ id: 'mn-grade-mid',
    scene: { bg: 'bg-library-read', lines: ['成绩页。'] }, choices: [] });
  const bg = ui.descendants().find(n => /(^|\s)scene-bg(\s|$)/.test(n.className));
  assert.ok(/bg-library-read/.test(bg.style.backgroundImage),
    'scene.bg 覆写应赢过 LOC_BG[dorm]：' + bg.style.backgroundImage);
});

test('P3d W3 大地图：41 圆形编号节点+写实底图+头像定位当前地点；信念徽章 confirmed 带 conf、suspected 不带；预约金环；渲染零烧 rng', () => {
  const { c, doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math', 'eng'] });
  const s = api.state;
  s.week = 5; s.day = 5; s.slot = 3; s.location = 'field';
  const rc = s.rngCounter;
  api.render();
  const nodes = ui.descendants().filter(n => n.tag === 'button' && /(^|\s)loc(\s|$)/.test(n.className));
  const inCount = c.Game.data.locations.filter(l => l.campus !== 'out').length;
  assert.strictEqual(nodes.length, inCount, '校园视图只画校内地点（校外已拆到城市图）');
  assert.ok(ui.descendants().some(n => /(^|\s)map-canvas(\s|$)/.test(n.className)), '写实鸟瞰底图容器在场');
  assert.ok(ui.descendants().some(n => /(^|\s)map-gate(\s|$)/.test(n.className)), '出校门切换钮在场');
  assert.ok(nodes.some(n => /bg-/.test(n.style.backgroundImage || '')), '照片药丸标签贴本地点图');
  const av = ui.descendants().find(n => /(^|\s)map-avatar(\s|$)/.test(n.className));
  assert.ok(av && /%$/.test(av.style.left || '') && /%$/.test(av.style.top || ''),
    '头像有百分比定位');
  const here = nodes.filter(n => /(^|\s)here(\s|$)/.test(n.className));
  assert.strictEqual(here.length, 1, '当前地点唯一');
  assert.ok(here[0].style.left === av.style.left, '头像横坐标=当前地点');
  // 信念徽章：注入一条 confirmed（npc_lin 出没表真实行 5-golden→field）
  assert.strictEqual(c.Game.intel.add(s, { kind: 'npc_loc', npc: 'npc_lin', loc: 'field',
    day: 5, slot: 'golden', certainty: 'confirmed', source: 'test' }).ok, true);
  api.render();
  const badges = ui.descendants().filter(n => /(^|\s)npc-badge(\s|$)/.test(n.className));
  assert.strictEqual(badges.length, 1, 'confirmed 信念出徽章');
  assert.ok(/(^|\s)conf(\s|$)/.test(badges[0].className), 'confirmed 徽章带 conf 实线类');
  // suspected 信念：zhao 真实行 2-golden→court，切到 day2 验证虚线徽章
  assert.strictEqual(c.Game.intel.add(s, { kind: 'npc_loc', npc: 'npc_zhao', loc: 'court',
    day: 2, slot: 'golden', certainty: 'suspected', source: 'gossip' }).ok, true);
  s.day = 2;
  api.render();
  const badges2 = ui.descendants().filter(n => /(^|\s)npc-badge(\s|$)/.test(n.className));
  assert.strictEqual(badges2.length, 1, 'day2 golden 仅 zhao suspected 徽章');
  assert.ok(!/(^|\s)conf(\s|$)/.test(badges2[0].className), 'suspected 不带 conf 类');
  s.day = 5;
  // 预约环：直接压一条 pending 预约到 hall（同当前周昼夜段）+ 带姓氏首字
  s.appointments.push({ id: 'ap-t', npc: 'npc_zhao', week: 5, day: 5, slot: 'golden',
    loc: 'hall', status: 'pending', source: 'face' });
  api.render();
  const marks = ui.descendants().filter(n => /(^|\s)appt-mark(\s|$)/.test(n.className));
  assert.strictEqual(marks.length, 1, '预约金环在场');
  assert.ok(marks[0]._text.length >= 1, '金环带人姓氏首字（审后次要#1）');
  assert.strictEqual(s.rngCounter, rc, '地图渲染零抽样');
  // 头像持久节点：连续两次 render 同一节点对象（修复环严重#2——重建=瞬移）
  const av2 = ui.descendants().find(n => /(^|\s)map-avatar(\s|$)/.test(n.className));
  assert.strictEqual(av, av2, '头像跨渲染同节点（transition 起点保真）');
  const stateJson = JSON.stringify(s);
  api.render();
  assert.strictEqual(JSON.stringify(s), stateJson, '地图渲染零写 state');
});

test('P3d W3 结算浮条 + U4 数值：选择落账后 plan 相显示一次、再渲染即消失（差分带 +/- 数字）', () => {
  const { c, doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math', 'eng'] });
  const s = api.state;
  s.location = 'tea_street'; s.week = 5; s.day = 1; s.slot = 1;   // 1中=cs 未选⇒空闲段
  s.flags.ui.speed = 'off';
  c.Game.ui.__test.renderSceneFor({ id: 'so-test-flash',
    scene: { lines: ['测试台本。'] }, choices: [
      { text: '选它试试', reply: { lines: ['回一句。', '再回一句。'] },
        effects: [{ addStress: 2 }] } ] });
  dom.findButton(ui, '选它试试').click();
  drainScene(c, ui);                                        // reply 台词点到放完才落账
  assert.strictEqual(s.attrs.stress, 2, '前置：effects 已落账');
  const flash = ui.descendants().find(n => /(^|\s)settle-flash(\s|$)/.test(n.className));
  assert.ok(flash, '结算浮条在场');
  const t = flash.descendants().map(n => n._text).join('|');
  // U4 口径反转：浮条必须带确切正负数字（旧「定性词不泄数字」作废）。
  assert.ok(/压力 ?\+2/.test(t), '压力上升→浮条含「压力 +2」：' + t);
  assert.ok(/\d/.test(t), '浮条含数字（数值可见）：' + t);
  api.render();
  assert.ok(!ui.descendants().some(n => /(^|\s)settle-flash(\s|$)/.test(n.className)),
    '浮条只活一屏');
});

test('study 目标 chip：pendingAction=study 时课程 chip 在场', () => {
  const { c, doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math', 'eng'] });
  const s = api.state;
  s.pendingAction = 'study';                               // renderTargets 只认 pendingAction
  s.pendingTarget = 'math';
  api.render();
  const texts = [];
  (function walk(n) { (n.children || []).forEach(k => { texts.push(k.textContent); walk(k); }); })(ui);
  assert.ok(texts.indexOf('高等数学') >= 0 && texts.indexOf('大学英语') >= 0, 'chip 行应列两门目标课中文名');
});

test('分档选项渲染：prep 不足的选项 disabled 不可点，够档可选', () => {
  const { c, doc: ui, api } = mountUI({ seed: 7, enrolledCourses: ['math'] });
  const s = api.state;
  const mk = () => ({ id: 'x-render', layer: 'main',
    scene: { lines: ['第一行。', '第二行。'] },
    choices: [
      { text: '稳的', reply: { lines: ['一', '二'] } },
      { text: '冲的', when: { prep: { math: '>=90' } }, reply: { lines: ['一', '二'] } } ] });
  const grab = () => { const out = [];
    (function walk(n) { (n.children || []).forEach(k => { if (k.tag === 'button') out.push(k); walk(k); }); })(ui);
    return out.filter(b => (b.textContent || '').indexOf('冲的') === 0); };
  s.prep.math = 0;
  api.__test.renderSceneFor(mk());
  assert.ok(grab()[0].disabled, 'prep 0 ⇒ ≥90 档选项应 disabled 并标注"（准备不足）"');
  s.prep.math = 60;                                        // 60/60 = 100% ≥ 90
  api.__test.renderSceneFor(mk());
  assert.ok(!grab()[0].disabled, '够档应可点');
});

// ---- P3c D2 引导层 ui 面（B2 §6 六条测试要点逐条落钉）----

test('D2 缺席软失败：无 localStorage——mount 不抛、零引导步、主面照常', () => {
  const { doc: ui } = mountUI({ seed: 5, enrolledCourses: ['math', 'eng'], noStore: true });
  assert.ok(!dom.hasClass(ui, 'tut-bubble'), '无痕环境视作 off');
  assert.ok(!dom.hasClass(ui, 'tut-hi'));
  assert.ok(dom.findButton(ui, '推进本段'), '主 UI 挂载不受缺席影响');
});

test('D2 首挂流转：plan 相补位跳号至步 4，继续/遮罩逐步落盘，引导零写 state 零烧 rng 且存档 JSON 逐字节', () => {
  const { c, doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math', 'eng'], tut: 'fresh' });
  const K = 'ucls:tutorial';
  assert.strictEqual(c.localStorage._dump[K], '4', 'enroll 三步对 plan 相首挂应静默越过并落步 4');
  assert.ok(dom.findNode(ui, '一天四段，先把今天想做什么定下来。'), '步 4 气泡台词应在场');
  assert.ok(dom.findNode(ui, '辅导员(占位)'), '步 4 讲者走对白排版');
  assert.ok(dom.hasClass(ui, 'tut-hi'), 'spotlight 应给锚点挂高亮');
  const sBefore = JSON.stringify(api.state);
  const rc0 = api.state.rngCounter;
  c.Game.save.save(api.state);
  const a = c.localStorage._dump['ucls:save:v1'];
  dom.findButton(ui, '继续').click();                       // 4→5
  assert.strictEqual(c.localStorage._dump[K], '5');
  assert.ok(dom.findNode(ui, '校内慢，校外快——路上要花段数。'), '步 5 应即位（同相连步）');
  const mask = ui.descendants().find(n => n.className === 'tut-mask');
  assert.ok(mask, '遮罩层在场——点击任意处继续的落点');
  mask.click();                                             // 5→6
  assert.strictEqual(c.localStorage._dump[K], '6');
  c.Game.save.save(api.state);
  assert.strictEqual(c.localStorage._dump['ucls:save:v1'], a, '引导流转不得动存档一个字节');
  assert.strictEqual(JSON.stringify(api.state), sBefore, '引导零写 state');
  assert.strictEqual(api.state.rngCounter, rc0, '引导零烧随机');
});

test('D2 一次制：done/off/done 后重复挂载零再弹；步 7 残值在 plan 相按序越至 done', () => {
  for (const v of ['done', 'off']) {
    const { c, doc: ui } = mountUI({ seed: 5, enrolledCourses: ['math', 'eng'], tut: v });
    assert.ok(!dom.hasClass(ui, 'tut-bubble'), v + ' 态不得弹引导');
    assert.ok(!dom.hasClass(ui, 'tut-hi'), v + ' 态不得挂高亮');
  }
  // 审查修复环（重要#1）：mountUI 装载即走 browserBoot，read()=7≠null ⇒ boot 挂载已把
  // 数字态 syncPhase 成 done——显式挂载拿不到数字入 scenario，断言形同虚设。改为自建
  // ctx：boot 跑完后把键**复位**为 '7'，数字态交给显式挂载真走。
  const c = H.makeContext();
  const doc = dom.makeDom();
  c.document = doc; c.localStorage = fakeStore();
  c.localStorage.setItem('ucls:tutorial', '7');
  UI_FILES.forEach(f => H.load(c, f));                        // boot 抢跑消耗 '7'
  c.localStorage.setItem('ucls:tutorial', '7');               // 复位,显式挂载真走数字态
  const s = c.Game.state.createInitialState(5);
  s.flags.ui = { speed: c.Game.data.config.DEFAULT_TEXT_SPEED };
  s.enrolled = true; s.courses = ['math', 'eng'];
  c.Game.ui.mount(s);
  const app = doc.getElementById('app');
  assert.strictEqual(c.localStorage._dump['ucls:tutorial'], 'done',
    '步 7（scene 锚点）在 plan 相应整段越过并落 done 哨兵');
  assert.ok(!dom.hasClass(app, 'tut-bubble'), '越过不得硬弹气泡');
  assert.ok(!dom.hasClass(app, 'tut-hi'), '越过不得挂高亮');
});

test('D2 boot 门控：done/off 老玩家裸浏览器直进主 UI，标题屏只留给空键', () => {
  for (const v of ['done', 'off']) {
    const c = H.makeContext();
    const doc = dom.makeDom();
    c.document = doc; c.localStorage = fakeStore();
    c.localStorage.setItem('ucls:tutorial', v);
    UI_FILES.forEach(f => H.load(c, f));                      // readyState=complete ⇒ 装载即 browserBoot
    const app = doc.getElementById('app');
    assert.ok(!dom.findNode(app, '大学生活模拟器'), v + ' 态不得显标题屏');
    assert.ok(dom.hasClass(app, 'statusbar'), v + ' 态应直挂主 UI 骨架');
    assert.ok(!dom.hasClass(app, 'tut-bubble'), v + ' 态当局零引导打扰');
  }
});

test('D2 tut-hi 清理：Esc 弃导后高亮随气泡同帧摘除，无孤儿锚点', () => {
  const { c, doc: ui } = mountUI({ seed: 5, enrolledCourses: ['math', 'eng'], tut: 'fresh' });
  assert.ok(dom.hasClass(ui, 'tut-hi'), '前置：步 4 高亮在场');
  assert.ok(ui.descendants().some(n => n.className === 'tut-mask'), '前置：遮罩在场');
  const kd = c.document.listeners.keydown || [];
  kd[kd.length - 1]({ type: 'keydown', key: 'Escape' });
  assert.ok(!dom.hasClass(ui, 'tut-hi'), '弃导后高亮必须随气泡同帧消失');
  assert.ok(!ui.descendants().some(n => n.className === 'tut-mask'), '弃导后遮罩不得残留');
});

test('D2 Esc 弃导：一次写 off，此后任何锚点不再触发', () => {
  const { c, doc: ui } = mountUI({ seed: 5, enrolledCourses: ['math', 'eng'], tut: 'fresh' });
  assert.ok(dom.hasClass(ui, 'tut-bubble'), '前置：步 4 在场');
  const kd = c.document.listeners.keydown || [];
  assert.ok(kd.length, 'mount 应注册全局 keydown（唯一新增按键面）');
  kd[kd.length - 1]({ type: 'keydown', key: 'Escape' });
  assert.strictEqual(c.localStorage._dump['ucls:tutorial'], 'off', 'Esc=永久关，非仅弃本步');
  assert.ok(!dom.hasClass(ui, 'tut-bubble'));
  const { doc: ui2 } = mountUI({ seed: 5, enrolledCourses: ['math', 'eng'], tut: 'off' });
  assert.ok(!dom.hasClass(ui2, 'tut-bubble'), 'off 后重开亦零打扰');
});

test('D2 enroll 相首启：步 1 从 weekgrid 起播三步流转，步 3 按完步 4 潜伏不弹', () => {
  const { c, doc: ui } = mountUI({ seed: 5, tut: 'fresh' });   // seed 无注课 ⇒ enroll 相
  const K = 'ucls:tutorial';
  assert.strictEqual(c.localStorage._dump[K], '1', 'enroll 相首启自步 1');
  assert.ok(dom.findNode(ui, '这些是教务已经替你排好的课。'));
  const wg = ui.descendants().find(n => /(^|\s)weekgrid(\s|$)/.test(n.className));
  assert.ok(wg && /(^|\s)tut-hi(\s|$)/.test(wg.className), '步 1 spotlight=保底课周网格');
  dom.findButton(ui, '继续').click();
  assert.strictEqual(c.localStorage._dump[K], '2');
  assert.ok(dom.findNode(ui, '越火的课，要投的豆越多——豆只有 100。'));
  dom.findButton(ui, '继续').click();
  assert.strictEqual(c.localStorage._dump[K], '3');
  assert.ok(dom.findNode(ui, '确认前记得看学分窗。'));
  dom.findButton(ui, '继续').click();
  assert.strictEqual(c.localStorage._dump[K], '4', '步 3 按完落步 4');
  assert.ok(!dom.hasClass(ui, 'tut-bubble'), '步 4 属 plan 相——enroll 面不得弹（相别门控）');
});

test('P3d 标题屏三层：bg/veil/card 结构在场，三键类名文案行为不变（D2 契约沿袭）', () => {
  const c = H.makeContext();
  const doc = dom.makeDom();
  c.document = doc; c.localStorage = fakeStore();               // 空键=从未看过引导
  UI_FILES.forEach(f => H.load(c, f));
  const app = doc.getElementById('app');
  assert.ok(app.descendants().some(n => /(^|\s)title-bg(\s|$)/.test(n.className)),
    '全屏背景层在场');
  assert.ok(app.descendants().some(n => /(^|\s)title-veil(\s|$)/.test(n.className)),
    '暗色遮罩层在场');
  assert.ok(app.descendants().some(n => /(^|\s)title-card(\s|$)/.test(n.className)),
    '玻璃卡片层在场');
  const card = app.descendants().find(n => /(^|\s)title-card(\s|$)/.test(n.className));
  assert.ok(card.descendants().some(n => n._text === '大学生活模拟器'), '标题在卡片内');
  assert.ok(dom.findButton(app, '开始新游戏') && dom.findButton(app, '跳过引导') &&
    dom.findButton(app, '继续存档'), '三键原样（D2 契约）');
  dom.findButton(app, '跳过引导').click();
  assert.strictEqual(c.localStorage._dump['ucls:tutorial'], 'off');
  assert.ok(dom.findButton(app, '推进本段'), '跳过后进主 UI（行为不变）');
});

test('P3d 素材管线：标题屏背景 url 落 assets/img/、HUD sticky 常驻、素材文件在场', () => {
  const fs = require('fs');
  const path = require('path');
  const cssSrc = fs.readFileSync(path.join(H.ROOT, 'styles/ui.css'), 'utf8');
  const jsSrc = fs.readFileSync(path.join(H.ROOT, 'js/ui.js'), 'utf8');
  assert.ok(cssSrc.indexOf("url('../assets/img/bg/bg-campus-gate.png')") >= 0,
    '标题屏背景图引用（样式表相对路径）');
  // 审后严重#1：内联 style/img src 按文档基址解析——ui.js 侧素材路径必须不带 ../、
  // 不含协议外链（样式表侧 ../ 由 url 扫描钉另行看门）。
  assert.ok(jsSrc.indexOf("url('assets/img/") >= 0, '舞台背景=文档相对 assets/img/');
  assert.ok(jsSrc.indexOf("'../assets") < 0 && jsSrc.indexOf('"../assets') < 0,
    'ui.js 禁 ../ 前缀素材路径（文档基址下会跳出仓库）');
  assert.ok(!/assets[^'"\n]*(https?:)?\/\//.test(jsSrc), 'ui.js 素材路径禁协议外链');
  // U1 重叠修复：statusbar+tiers 双 sticky（56px 魔数）合并为单个 .hud sticky 容器
  assert.ok(/\.hud\s*\{[^}]*position: sticky/.test(cssSrc), 'HUD 单容器 sticky 常驻');
  assert.ok(!/\.tiers\s*\{[^}]*position: sticky/.test(cssSrc), '档位条不再各自 sticky（去魔数）');
  ['bg-campus-gate', 'bg-classroom', 'bg-cafeteria', 'bg-library-read', 'bg-dorm-inside',
   'bg-clubroom', 'bg-river-night', 'bg-field-dusk'].forEach(n =>
    assert.ok(fs.existsSync(path.join(H.ROOT, 'assets/img/bg', n + '.png')),
      'P3d 新背景缺文件: ' + n));
  ['p-roommate-happy', 'p-senior-neutral', 'p-lab-worried'].forEach(n =>
    assert.ok(fs.existsSync(path.join(H.ROOT, 'assets/img/portrait', n + '.png')),
      '立绘入库缺文件: ' + n));
});

test('D2 标题屏：裸浏览器从未看过引导首开=三屏键，无档继续存档 disabled，跳过写 off 进主面', () => {  const c = H.makeContext();
  const doc = dom.makeDom();
  c.document = doc; c.localStorage = fakeStore();               // 空键＝从未看过
  UI_FILES.forEach(f => H.load(c, f));                          // ui.js 装载即走 browserBoot
  const app = doc.getElementById('app');
  assert.ok(dom.findNode(app, '大学生活模拟器'), '标题屏须给游戏名');
  assert.ok(dom.findButton(app, '开始新游戏'), '开始新游戏键');
  const loadBtn = dom.findButton(app, '继续存档');
  assert.ok(loadBtn && loadBtn.disabled === true, '无盘档时继续存档应 disabled');
  dom.findButton(app, '跳过引导').click();
  assert.strictEqual(c.localStorage._dump['ucls:tutorial'], 'off');
  assert.ok(dom.findButton(app, '推进本段'), '点跳过后进主 UI');
  assert.ok(!dom.hasClass(app, 'tut-bubble'), 'off 后当局零引导');
});

test('D2 继续存档路径：mount(null,{loadFirst}) 与 dev 读档共用 tryLoadSave——盘上内容生效', () => {
  const { c, api } = mountUI({ seed: 5, enrolledCourses: ['math', 'eng'] });
  api.state.week = 9;
  c.Game.save.save(api.state);
  const rc = api.state.rngCounter;
  c.Game.ui.mount(null, { loadFirst: true });                   // 标题屏「继续存档」的同一入口
  assert.strictEqual(c.Game.ui.state.week, 9, 'loadFirst 应灌入盘档周次');
  assert.strictEqual(c.Game.ui.state.rngCounter, rc, '读档复放面照旧（沿用 dev 读档语义）');
});

test('P3d W5b 设置面正式引导入口：重看即弹步 4、不再看写 off 永静默（dev 抽屉按钮改名让位共存）', () => {
  const { c, doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math', 'eng'], tut: 'done' });
  dom.findButton(ui, '结算明细').click();                            // dev 抽屉默认收起
  assert.ok(dom.findButton(ui, 'dev 重看引导'), 'dev 抽屉按钮保留（改名让位）');
  dom.findButtonExact(ui, '重看引导').click();
  assert.strictEqual(c.localStorage._dump['ucls:tutorial'], '4', 'plan 相补位自步 4');
  assert.ok(dom.findNode(ui, '一天四段，先把今天想做什么定下来。'), '重看应即弹步 4');
  dom.findButtonExact(ui, '不再看引导').click();
  assert.strictEqual(c.localStorage._dump['ucls:tutorial'], 'off', '正式入口写 off');
  assert.ok(!dom.hasClass(ui, 'tut-bubble'), 'off 后气泡静默');
  api.render();
  assert.ok(!dom.hasClass(ui, 'tut-bubble'), '再渲染永不再弹');
});

test('P3j-W1 金钱进度条分母=ALLOWANCE×2（2000⇒50%、500⇒12.5%）', () => {
  const { c, doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math', 'eng'] });
  const s = api.state;
  const moneyFill = () => {
    const card = statCards(ui).find(n => /(^|\s)stat-money(\s|$)/.test(n.className));
    const f = card.descendants().find(n => /(^|\s)stat-fill(\s|$)/.test(n.className));
    return f.style.width;
  };
  s.resources.money = 2000; api.render();
  assert.strictEqual(moneyFill(), '50%');
  s.resources.money = 500; api.render();
  assert.strictEqual(moneyFill(), '12.5%');
});

test('P3d W5b CSS：气泡提示 3 秒淡出动画与 reduced-motion 降级在场（假 DOM 无计时器，源面锁）', () => {
  const fs = require('fs');
  const path = require('path');
  const cssSrc = fs.readFileSync(path.join(H.ROOT, 'styles/ui.css'), 'utf8');
  assert.ok(/\.tut-hint\s*\{[^}]*animation:\s*tut-hint-fade[^}]*3s/.test(cssSrc),
    '.tut-hint 3s 后淡出动画在场');
  assert.ok(cssSrc.indexOf('tut-hint-fade') >= 0 && /@keyframes tut-hint-fade/.test(cssSrc),
    '淡出 keyframes 在场');
  assert.ok(/prefers-reduced-motion[^{]*\{\s*\.tut-hint\s*\{\s*animation:\s*none/.test(cssSrc),
    'reduced-motion 降级在场');
});

test('D2 重看引导：dev 抽屉 reset 回首启并按当前相补位（区别 off）', () => {
  const { c, doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math', 'eng'], tut: 'done' });
  dom.findButton(ui, '结算明细').click();                        // 开 dev 抽屉
  dom.findButton(ui, '重看引导').click();
  assert.strictEqual(c.localStorage._dump['ucls:tutorial'], '4',
    'done 玩家重点重看：plan 相补位自步 4');
  assert.ok(dom.findNode(ui, '一天四段，先把今天想做什么定下来。'), '重看应即弹步 4');
});

// ---- V2 独立课表浮层（仿手机课表 app：星期列 × 时段行 × 彩色块 课名@教室）----
test('V2 我的课表：默认关→设置条钮开浮层（列头周一~周日·行头四段·彩色块 课名@教室）→关闭清屏', () => {
  const { c, doc: ui } = mountUI({ seed: 5, enrolledCourses: ['math', 'eng'], tut: 'done' });
  assert.ok(!dom.findNode(ui, '高等数学@'), 'V2：未开浮层时课表面不渲染（默认关）');
  dom.findButton(ui, '我的课表').click();
  const dayLabels = ui.descendants().filter(n => (' ' + n.className + ' ').indexOf(' tt-day ') >= 0)
    .map(n => n._text);
  assert.deepStrictEqual(dayLabels, ['周一', '周二', '周三', '周四', '周五', '周六', '周日'],
    '课表列头=周一~周日（周末列在场且恒空=如实呈现不排课）');
  const slotLabels = ui.descendants().filter(n => n.className === 'tt-slot').map(n => n._text);
  assert.deepStrictEqual(slotLabels, ['上午', '下午', '晚上', '夜间'], '课表行头=四时段（V2c 日常语序）');
  const blocks = ui.descendants().filter(n => (' ' + n.className + ' ').indexOf(' tt-block ') >= 0);
  assert.strictEqual(blocks.length, 3, '课表块数=固定课次数（数学 2 节 + 英语 1 节）');
  assert.ok(dom.findNode(ui, '高等数学@文史楼215'), '块文案=课名@教室');
  assert.ok(dom.findNode(ui, '大学英语@文史楼108'), '块文案=课名@教室');
  assert.ok(blocks.every(b => /cat-(major|lab|free|req)/.test(b.className)),
    '彩色块复用类别色 token（cat-*），theme-dark 自动反转');
  dom.findButton(ui, '关闭').click();
  assert.ok(!dom.findNode(ui, '高等数学@'), '关闭后浮层清空');
});

test('V2 周末不排课 & 当前段唯一高亮：周六/日列零块、now 单元格恰 1', () => {
  const { c, doc: ui } = mountUI({ seed: 5, enrolledCourses: ['math', 'eng'], tut: 'done' });
  dom.findButton(ui, '我的课表').click();
  const cells = ui.descendants().filter(n => (' ' + n.className + ' ').indexOf(' tt-cell ') >= 0);
  assert.strictEqual(cells.length, 28, '网格单元=4 段 × 7 天');
  let weekendBlocks = 0;
  cells.forEach((cell, i) => {
    if (i % 7 >= 5 && cell.children.some(ch => ch.className.indexOf('tt-block') >= 0)) weekendBlocks++;
  });
  assert.strictEqual(weekendBlocks, 0, 'V2：周末列（六/日）恒零课块（P3d 周末不排课钉）');
  const now = cells.filter(n => (' ' + n.className + ' ').indexOf(' now ') >= 0);
  assert.strictEqual(now.length, 1, '当前段单元格唯一高亮（state.day × slotName 命中）');
});

test('V2c 下一步建议四态：有课→去上课、晚上→活动、夜间→回寝(带钮)、白天→自由安排', () => {
  const { c, doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math'] });
  const s = api.state;
  s.week = 2; s.day = 1; s.slot = 0; api.render();          // 周一上午：math 有课
  assert.ok(dom.findNode(ui, '去上课'), '有课→去上课');
  assert.ok(dom.findNode(ui, '《高等数学》'), '点名当前课程');
  s.day = 4; s.slot = 2; api.render();                       // 周四晚上：无课（活动高峰）
  assert.ok(dom.findNode(ui, '晚上活动'), '晚上无课→晚上活动建议');
  assert.ok(!dom.findButton(ui, '回宿舍'), '晚上不挂回寝钮');
  s.day = 1; s.slot = 3; api.render();                       // 周一夜间：无课
  assert.ok(dom.findNode(ui, '回寝休息'), '夜间→回寝休息');
  assert.ok(dom.findButton(ui, '回宿舍'), '夜间附一键回宿舍');
  s.day = 1; s.slot = 1; api.render();                       // 周一下午：无课
  assert.ok(dom.findNode(ui, '自由安排'), '白天无课→自由安排');
});

// P3j-W0 上课手动出勤：给「去教室」钮（手动跳、零抽样）；不点则推进不自动移动（留翘课自主）。
test('P3j-W0 上课手动出勤：去教室钮移头像且零抽样；直接推进不自动跳', () => {
  const { c, doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math'] });
  const s = api.state;
  s.week = 2; s.day = 1; s.slot = 0; s.location = 'dorm'; api.render();   // 周一上午 math 有课，人在宿舍
  const goBtn = dom.findButton(ui, '去教室');
  assert.ok(goBtn, '上课段应给「去教室」手动出勤钮（bug 修复：不再靠推进自动移动）');
  const rc = s.rngCounter;
  goBtn.click();
  assert.strictEqual(s.location, 'teach_new', '去教室把头像移到 math 教室（teach_new）');
  assert.strictEqual(s.rngCounter, rc, '去教室零抽样（复放不破）');
  s.location = 'dorm'; api.render();                          // 复位：不点去教室，直接推进
  dom.findButton(ui, '推进本段').click();
  assert.strictEqual(s.location, 'dorm', '直接推进＝留在原地（翘课自主），不自动跳教室');
  assert.strictEqual(s.history[s.history.length - 1].category, 'class', '推进仍按上课段结算');
});

// P3j-W2 地点结算卡：无事件的行动/上课段推进 → 弹「在<地点> · <行动/上课>」+ 差分小卡（只活一屏）。
test('P3j-W2 地点结算卡：上课段推进弹带标题卡 + 精力差分；再渲染即消失', () => {
  const { c, doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math'] });
  const s = api.state;
  s.week = 2; s.day = 1; s.slot = 0; s.location = 'dorm';   // 周一上午 math 有课，人在宿舍
  api.render();
  const rc = s.rngCounter;
  dom.findButton(ui, '推进本段').click();                     // isClass → doStep(true) → buildLocSettle
  const title = ui.descendants().find(n => /(^|\s)settle-title(\s|$)/.test(n.className));
  assert.ok(title && /上课/.test(title._text), '上课段应弹带「上课」标题的地点卡：' + (title && title._text));
  assert.ok(ui.descendants().some(n => /(^|\s)flash-line(\s|$)/.test(n.className) && /精力/.test(n._text)),
    '卡内含精力差分');
  assert.strictEqual(s.rngCounter, rc, '地点结算卡零抽样（复放不破）');
  api.render();                                               // 再渲染即清（只活一屏）
  assert.ok(!ui.descendants().some(n => /(^|\s)settle-title(\s|$)/.test(n.className)), '结算卡只活一屏');
});

// P3j-W3 睡前手机·每日结算：一天四段走完（day 游标跨界）→ 弹仿锁屏通知流浮层。
// 只读 state.history 当天记录 + 确定性氛围（按 周×日 取模），呈现层零写 state/零碰 rng。
test('P3j-W3 睡前手机·日结算：跨日弹通知流（上课/活动+氛围+总结），睡了关闭，呈现层零 rng/零写 state', () => {
  const { c, doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math'] });
  const s = api.state;
  c.Game.scenes.pick = function () { return null; };     // 隔离事件：推进恒走无事件段（doStep→跨日判定）
  s.week = 2; s.day = 1; s.slot = 3; s.location = 'dorm'; // 停在夜间段，下一次推进即跨入次日
  s.history = [
    { w: 2, d: 1, s: 'morning', category: 'class', activityId: null },
    { w: 2, d: 1, s: 'midday', category: 'study', activityId: 'study' }
  ];
  api.render();
  assert.ok(!api.__test.getPhone(), '未跨日不应有日结算');
  assert.ok(!ui.descendants().some(n => n.className === 'phone'), '未跨日手机浮层应关（无裸 .phone）');
  const rc = s.rngCounter;
  dom.findButton(ui, '推进本段').click();                 // 夜间 settle + advance 跨界 → buildDayRecap
  const recap = api.__test.getPhone();
  assert.ok(recap, '跨日后应生成日结算');
  assert.strictEqual(recap.week, 2); assert.strictEqual(recap.day, 1, '结算归属刚走完那天');
  const cards = ui.descendants().filter(n => /(^|\s)notif-card(\s|$)/.test(n.className));
  assert.strictEqual(cards.length, 5, '2 条 history 通知 + 3 条氛围 = 5 张，实得 ' + cards.length);
  const apps = cards.map(n => (n.children.find(x => /notif-app/.test(x.className)) || {})._text);
  assert.ok(apps.indexOf('课程表') >= 0, '上课段应进「课程表」通知');
  assert.ok(apps.indexOf('日程') >= 0, '活动段应进「日程」通知');
  assert.ok(ui.descendants().some(n => /(^|\s)notif-title(\s|$)/.test(n.className) && /自习/.test(n._text)),
    '活动通知标题取行动名「自习」（byId 解析）');
  assert.ok(ui.descendants().some(n => /(^|\s)notif-body(\s|$)/.test(n.className) && /上午/.test(n._text)),
    'morning 通知正文含时段名「上午」（SLOT_CN[h.s] 直取）');
  assert.ok(ui.descendants().some(n => /(^|\s)phone-summary(\s|$)/.test(n.className) && /上了 1 节课/.test(n._text)),
    '总结应统计到 1 节课');
  assert.strictEqual(s.rngCounter, rc, '日结算弹层呈现零抽样（复放不破）');
  // 「睡了」关闭：纯呈现——零写 state、零 rng，浮层回 off
  const snapState = JSON.stringify(s);
  dom.findButton(ui, '睡了').click();
  assert.ok(!api.__test.getPhone(), '点「睡了」日结算应清空');
  assert.ok(ui.descendants().some(n => n.className === 'phone off'), '关闭后手机浮层回 off');
  assert.strictEqual(JSON.stringify(s), snapState, '关闭手机零写 state');
  assert.strictEqual(s.rngCounter, rc, '关闭手机零抽样');
});

// polish-loop §1 期望度可见面：小结行显水位；跌进削减带时加一条「家庭群」通知并把折扣写进小结。
// 只读 state + economy.expectMult 纯查询 ⇒ 零 rng、呈现层不改期望水位。
test('polish-expect 睡前手机期望可见面：小结显水位，削减带内弹家庭群打折通知', () => {
  const { c, doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math'] });
  const s = api.state;
  c.Game.scenes.pick = function () { return null; };
  s.week = 2; s.day = 1; s.slot = 3; s.location = 'dorm';
  s.history = [{ w: 2, d: 1, s: 'morning', category: 'class', activityId: null }];
  s.expectation = 20;                                  // 跌破 EXPECT_LOW ⇒ 乘子 0.6
  api.render();
  const rc = s.rngCounter, expBefore = s.expectation;
  dom.findButton(ui, '推进本段').click();               // 夜间结算 + 跨日 → buildDayRecap
  const sum = ui.descendants().filter(n => /(^|\s)phone-summary(\s|$)/.test(n.className))[0];
  assert.ok(sum && /家里期望 20/.test(sum._text), '小结须显期望水位，实得：' + (sum && sum._text));
  assert.ok(/×6折/.test(sum._text), '供给被削须把折扣写进小结，实得：' + (sum && sum._text));
  const apps = ui.descendants().filter(n => /(^|\s)notif-app(\s|$)/.test(n.className)).map(n => n._text);
  assert.ok(apps.indexOf('家庭群') >= 0, '削减带内应弹「家庭群」到账打折通知');
  assert.strictEqual(s.expectation, expBefore, '呈现层不得改期望水位');
  const snap = JSON.stringify(s);
  dom.findButton(ui, '睡了').click();
  assert.strictEqual(JSON.stringify(s), snap, '关闭手机零写 state');
  assert.strictEqual(s.rngCounter, rc, '期望可见面全程零抽样（复放不破）');
});

test('polish-expect 基线水位不弹家庭群（默认中性：满供给时通知流与旧口径逐字一致）', () => {
  const { c, doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math'] });
  const s = api.state;
  c.Game.scenes.pick = function () { return null; };
  s.week = 2; s.day = 1; s.slot = 3; s.location = 'dorm';
  s.history = [{ w: 2, d: 1, s: 'morning', category: 'class', activityId: null }];
  api.render();
  dom.findButton(ui, '推进本段').click();
  const cards = ui.descendants().filter(n => /(^|\s)notif-card(\s|$)/.test(n.className));
  assert.strictEqual(cards.length, 4, '1 条 history + 3 条氛围 = 4 张（满供给不加家庭群）');
  const sum = ui.descendants().filter(n => /(^|\s)phone-summary(\s|$)/.test(n.className))[0];
  assert.ok(!/折/.test(sum._text), '满供给不写折扣，实得：' + sum._text);
});

test('V2c 撞时段显式提示：投两门同一时段的课，点名两门+共同时段并说明已退豆', () => {
  for (let seed = 0; seed < 40; seed++) {
    const { c, doc: ui, api } = mountUI({ seed });
    const pool = c.Game.enrollment.pool(api.state);
    let pair = null;
    for (let i = 0; i < pool.length && !pair; i++)
      for (let j = i + 1; j < pool.length; j++) {
        const ga = c.Game.enrollment.courseById(pool[i]).group, gb = c.Game.enrollment.courseById(pool[j]).group;
        if (c.Game.enrollment.timeConflicts(pool[i], pool[j]) && ga !== gb) { pair = [pool[i], pool[j]]; break; }
      }
    if (!pair) continue;
    setBet(ui, c, pair[0], 30);
    setBet(ui, c, pair[1], 20);
    const notice = ui.descendants().find(n => /(^|\s)enroll-conflict(\s|$)/.test(n.className));
    assert.ok(notice, `seed${seed} 撞时段提示在场`);
    const na = c.Game.enrollment.courseById(pair[0]).name, nb = c.Game.enrollment.courseById(pair[1]).name;
    assert.ok(notice.textContent.indexOf(na) >= 0 && notice.textContent.indexOf(nb) >= 0,
      '点名两门课：' + notice.textContent);
    assert.ok(notice.textContent.indexOf('一时段只能选一门') >= 0, '说明一时段一课：' + notice.textContent);
    assert.ok(/都在周[一二三四五]/.test(notice.textContent), '点出共同时段：' + notice.textContent);
    return;
  }
  assert.fail('40 seed 内未找到同段冲突且非互斥组的池内课程对（排课数据异常）');
});

test('W-F 测试跳转：dev 抽屉期中/结课钮直接改游标（零烧 rng·不自动定局）；W-D 明细分区在场', () => {
  const { c, doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math'] });
  const rc = api.state.rngCounter;
  dom.findButton(ui, '结算明细').click();
  assert.ok(dom.findNode(ui, '测试跳转'), 'W-F 跳转分区在场');
  assert.ok(dom.findNode(ui, '结算明细（最近'), 'W-D 明细分区标题在场');
  dom.findButton(ui, '期中(第9周)').click();
  assert.strictEqual(api.state.week, 9); assert.strictEqual(api.state.day, 1); assert.strictEqual(api.state.slot, 0);
  dom.findButton(ui, '结课定局').click();
  assert.strictEqual(api.state.week, 18); assert.strictEqual(api.state.day, 7); assert.strictEqual(api.state.slot, 3);
  assert.strictEqual(api.state.ended, false, '跳转只改游标，不自动定局（推进才触发结局）');
  assert.strictEqual(api.state.rngCounter, rc, '跳转零抽样（dev 工具不碰 rngCounter）');
});

test('W-A 地点详情弹窗：点地点开弹窗（场景图+可干什么+有谁出没），前往才移动、关闭不移动、零抽样', () => {
  const { c, doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math'] });
  const s = api.state; const rc = s.rngCounter;
  s.location = 'dorm'; s.day = 2; s.slot = 0; api.render();          // 周二上午（无课）·当前在宿舍
  dom.findButton(ui, '图书馆主馆').click();
  assert.ok(dom.findNode(ui, '有谁出没'), '弹窗含「有谁出没」');
  assert.ok(dom.findNode(ui, '可以干什么'), '弹窗含「可以干什么」');
  const scene = ui.descendants().find(n => /(^|\s)loc-card-scene(\s|$)/.test(n.className));
  assert.ok(scene && /assets\/img\/bg\//.test(scene.style.backgroundImage || ''), '弹窗含场景图（落 assets/img/bg）');
  assert.strictEqual(s.location, 'dorm', '仅开弹窗不移动（护玩家自主）');
  dom.findButton(ui, '关闭').click();
  assert.ok(!dom.findNode(ui, '有谁出没'), '关闭后弹窗清空');
  dom.findButton(ui, '图书馆主馆').click();
  dom.findButton(ui, '前往这里').click();
  assert.notStrictEqual(s.location, 'dorm', '弹窗内「前往」才移动');
  assert.strictEqual(s.rngCounter, rc, '弹窗/移动零抽样');
});

// intel 渲染契约：出没表是隐藏真相，地点弹窗只许显示玩家「已获得」的信念。
// 旧实现遍历 npc.schedule 把所有会来这里的 NPC 全部列出 ⇒ 打听/堵人失去意义。
test('W-A+ 地点弹窗只渲染信念——没打听到的人不出现，亲见的标确定', () => {
  const { c, doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math'] });
  const s = api.state;
  s.location = 'dorm'; s.day = 2; s.slot = 0; api.render();
  dom.findButton(ui, '新教学楼').click();
  assert.ok(!dom.findNode(ui, '陈屿'),
    '未获得的出没真相不得出现（陈屿 4-morning 在 teach_new，但玩家没打听过）');
  assert.ok(dom.findNode(ui, '还没有可靠消息'), '无信念时给探索引导而不是摊开真相');
  const before = JSON.stringify(s);
  dom.findButton(ui, '关闭').click();
  assert.strictEqual(JSON.stringify(s), before, '弹窗渲染零写 state');
  // 注入一条亲见信念：林知遥周一晚上在图书馆（真实出没行 1-evening_class → lib）
  s.intel.push({ id: 'il-test', kind: 'npc_loc', npc: 'npc_lin', loc: 'lib',
    day: 1, slot: 'evening_class', certainty: 'confirmed', source: 'seen',
    expiresWeek: 0, expired: false });
  s.day = 1; s.slot = 2; api.render();
  dom.findButton(ui, '图书馆主馆').click();
  assert.ok(dom.findNode(ui, '林知遥'), '已亲见的信念须显示');
  assert.ok(dom.findNode(ui, '（确定）'), '亲见须标「确定」');
  assert.ok(!dom.findNode(ui, '陈屿'), '同地点其它人的隐藏出没仍不显示');
});

test('W-B 地图交互手感：点选地点后该节点挂 selected，关闭后摘除', () => {
  const { c, doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math'] });
  const s = api.state; s.location = 'dorm'; s.day = 2; s.slot = 0; api.render();
  dom.findButton(ui, '图书馆主馆').click();
  const sel = ui.descendants().filter(n => /(^|\s)loc(\s|$)/.test(n.className) && /(^|\s)selected(\s|$)/.test(n.className));
  assert.strictEqual(sel.length, 1, '被点地点挂 selected 类');
  dom.findButton(ui, '关闭').click();
  assert.strictEqual(ui.descendants().filter(n => /(^|\s)selected(\s|$)/.test(n.className)).length, 0,
    '关闭后 selected 摘除');
});

test('W-E 笔记本：设置条钮开浮层·空态引导；注入 intel 后按人物归纳、亲见/传闻两档', () => {
  const { c, doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math'] });
  const s = api.state;
  dom.findButton(ui, '笔记本').click();
  assert.ok(dom.findNode(ui, '还没有记录'), '空态引导文案在场');
  assert.strictEqual(c.Game.intel.add(s, { kind: 'npc_loc', npc: 'npc_lin', loc: 'field',
    day: 5, slot: 'golden', certainty: 'confirmed', source: 'seen' }).ok, true);
  assert.strictEqual(c.Game.intel.add(s, { kind: 'npc_loc', npc: 'npc_zhao', loc: 'court',
    day: 2, slot: 'golden', certainty: 'suspected', source: 'gossip' }).ok, true);
  api.render();
  assert.ok(dom.findNode(ui, '亲见'), 'confirmed 情报标「亲见」');
  assert.ok(dom.findNode(ui, '传闻'), 'suspected 情报标「传闻」');
  assert.ok(dom.findNode(ui, '夜间'), '段名走 SLOT_CN（golden→夜间）');
  dom.findButton(ui, '关闭').click();
  assert.ok(!dom.findNode(ui, '亲见'), '关闭后笔记本清空');
});

// P3e-D1：三浮层开合抽 openOverlay(kind) 互斥缝——同时只开一个是抽取后应保证的不变式。
// 前测两钮独立可同时开，本钉先红；行为保持型：class 契约（.timetable/.notebook 的 .off）
// 仍只由 renderTimetable/renderNotebook 依 tableOpen/noteOpen 决定，互斥切换零写 state/零烧 rng。
test('ui: 浮层互斥——开 .notebook 时 .timetable 自动关(openOverlay 统一缝不变式,零写 state)', () => {
  const { doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math'], tut: 'done' });
  const rc = api.state.rngCounter;
  // 前置：单独开课表时 .timetable 容器可见（不含 off）——证明互斥钉的关态确由第二钮触发。
  dom.findButton(ui, '我的课表').click();
  const ttFirst = ui.descendants().find(n => /(^|\s)timetable(\s|$)/.test(n.className || ''));
  assert.ok(ttFirst && ttFirst.className.indexOf('off') < 0, '前置：课表单开时应可见（不含 off）');
  // 再开笔记本：互斥缝须把课表关掉、只留笔记本。
  dom.findButton(ui, '笔记本').click();
  const nb = ui.descendants().find(n => /(^|\s)notebook(\s|$)/.test(n.className || ''));
  const tt = ui.descendants().find(n => /(^|\s)timetable(\s|$)/.test(n.className || ''));
  assert.ok(nb && nb.className.indexOf('off') < 0, '笔记本应开（不含 off）');
  assert.ok(tt && /(^|\s)off(\s|$)/.test(tt.className), '课表应被互斥关闭（含 off）');
  assert.strictEqual(api.state.rngCounter, rc, '浮层互斥切换零烧 rng');
});

// ---- P3e 表现层重构 B2：相位切换一次性淡入 .x-fade（Issue 03 去 display:none 硬切）----
// 行为钉（非源面钉）：假 DOM 无计时器，动画本身验不了，但「相位差分挂类/同相位洗类」
// 是纯 class 差分，可在假 DOM 里逐字节可测；再钉住呈现类铁律（零写 state、零烧 rng）。
test('ui: 相位切换挂一次性 x-fade 淡入类(Issue 03 去硬切)——首挂不带、同相位重渲即洗、零写 state', () => {
  const { c, doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math', 'eng'] });
  const s = api.state, rc = s.rngCounter, before = JSON.stringify(s);
  const host = () => ui.descendants().find(n => /(^|\s)scene(\s|$)/.test(n.className));
  assert.ok(host(), 'scene 容器在场');
  assert.ok(!/(^|\s)x-fade(\s|$)/.test(host().className),
    '首挂（相位未变）不应带淡入类，实得：' + host().className);
  c.Game.ui.__test.renderSceneFor({ id: 'b2-fade', scene: { lines: ['你好世界'], npc: null }, choices: [] });
  assert.ok(/(^|\s)x-fade(\s|$)/.test(host().className),
    'plan→scene 相位切换后容器应带 x-fade 淡入类，实得：' + host().className);
  api.render();                                   // 同相位（scene）重渲：一次性类必须被洗掉
  assert.ok(!/(^|\s)x-fade(\s|$)/.test(host().className),
    '同相位重渲不得残留 x-fade（一次性），实得：' + host().className);
  assert.strictEqual(s.rngCounter, rc, 'x-fade 是呈现类：零烧 rngCounter');
  assert.strictEqual(JSON.stringify(s), before, 'x-fade 不落 state（复放面逐字节不变）');
});

// ---- P3e 表现层重构 B3：档位数值变化 punch-scale 到账弹跳（Issue 04）----
// 行为钉：prevTier 差分是纯 class 差分（值文本变了才挂类），假 DOM 里可逐字节测；
// 同时钉住呈现类三铁律——首挂不误弹、同值重渲不常驻、零写 state/零烧 rng（复放不破）。
test('ui: 状态卡数值变化时 .stat-num 挂 punch 弹跳类(Issue 04)——首挂不带、同值重渲即洗、零写 state', () => {
  const { c, doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math', 'eng'] });
  const s = api.state;
  const nums = () => ui.descendants().filter(n => n.tag === 'span' &&
    /(^|\s)stat-num(\s|$)/.test(n.className));
  const marks = () => nums().filter(n => /(^|\s)punch(\s|$)/.test(n.className))
    .map(n => { let p = n; while (p && !/(^|\s)stat-card(\s|$)/.test(p.className)) p = p.parent; return (p ? p.className : '') + '=' + n._text; });
  assert.ok(nums().length >= 4, '四枚状态卡读数应在场，实得 ' + nums().length);
  assert.strictEqual(marks().length, 0,
    '首挂 prevTier 为空、值谈不上「变化」，不应有 punch，实得：' + marks().join(','));
  s.resources.money = 1234;                          // 只动一枚，差分面可精确点名
  const rc = s.rngCounter, before = JSON.stringify(s);
  api.render();
  assert.deepStrictEqual(marks(), ['stat-card stat-money=¥1234'],
    '仅 money 读数变化：只有 money 卡的 .stat-num 应挂 punch');
  api.render();
  assert.strictEqual(marks().length, 0,
    '同值重渲（clear+重建但值未变）不得残留 punch，实得：' + marks().join(','));
  assert.strictEqual(s.rngCounter, rc, 'punch 是呈现类：零烧 rngCounter');
  assert.strictEqual(JSON.stringify(s), before, 'punch 不落 state（复放面逐字节不变）');
});

// ---- P3e 表现层重构 D4：结算浮条按正负差分上色（Issue 12）----
// 行为钉优先：复用既有 W3 浮条的同款驱动（renderSceneFor→点选→drainScene 落账），
// 一条选项同时产「压力 +2」（正）与「金钱 −30」（负）两行差分，逐行验符号↔类互斥；
// 再补源面钉锁 styles/ui.css 两条 token 规则与 ui.js 拼接点——两头都有断言，不留空钉。
test('ui: 结算浮条按正负差分上色——含 + 的行挂 flash-pos、含 − 的行挂 flash-neg(Issue 12)', () => {
  const MINUS = '−';                      // ui.js sgn 的负号是 U+2212 数学减号，非半角 '-'
  const { c, doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math', 'eng'] });
  const s = api.state;
  s.location = 'tea_street'; s.week = 5; s.day = 1; s.slot = 1;   // 与 W3 浮条钉同一空闲段
  s.flags.ui.speed = 'off';
  c.Game.ui.__test.renderSceneFor({ id: 'so-test-flash-color',
    scene: { lines: ['测试台本。'] }, choices: [
      { text: '选它试试', reply: { lines: ['回一句。', '再回一句。'] },
        effects: [{ addStress: 2 }, { addResource: ['money', -30] }] } ] });
  dom.findButton(ui, '选它试试').click();
  drainScene(c, ui);                      // reply 演完才落账→buildFlash→doStep 渲染浮条
  assert.strictEqual(s.attrs.stress, 2, '前置：压力差分应落账 +2');
  const lines = ui.descendants().filter(n => /(^|\s)flash-line(\s|$)/.test(n.className));
  const texts = lines.map(n => n._text);
  assert.ok(texts.indexOf('压力 +2') >= 0 && texts.indexOf('金钱 ' + MINUS + '30') >= 0,
    '浮条须同时有一正一负两行差分，实得：' + texts.join('|'));
  // 符号 → 上色类：逐行严格一一对应且互斥（正行不挂 neg、负行不挂 pos）
  lines.forEach(n => {
    const pos = n._text.indexOf('+') >= 0, neg = n._text.indexOf(MINUS) >= 0;
    assert.ok(pos !== neg, '差分行文本应只带一个符号，实得：' + n._text);
    assert.strictEqual(/(^|\s)flash-pos(\s|$)/.test(n.className), pos,
      '正号与 flash-pos 类须一一对应：' + n._text + ' → class=' + n.className);
    assert.strictEqual(/(^|\s)flash-neg(\s|$)/.test(n.className), neg,
      '负号与 flash-neg 类须一一对应：' + n._text + ' → class=' + n.className);
  });
  assert.ok(lines.some(n => /(^|\s)flash-pos(\s|$)/.test(n.className)), '正差分应挂 flash-pos');
  assert.ok(lines.some(n => /(^|\s)flash-neg(\s|$)/.test(n.className)), '负差分应挂 flash-neg');
  // 上色纯读字符串：settleFlash 数组内容/长度/时序不动，零写 state、零烧 rng（复放不破）
  const rc = s.rngCounter, before = JSON.stringify(s);
  api.render();
  assert.strictEqual(s.rngCounter, rc, '上色是呈现类：零烧 rngCounter');
  assert.strictEqual(JSON.stringify(s), before, '上色不落 state（复放面逐字节不变）');
  assert.ok(!ui.descendants().some(n => /(^|\s)settle-flash(\s|$)/.test(n.className)),
    '既有生命周期不破：浮条仍只活一屏');
  const fs = require('fs');
  const path = require('path');
  const cssSrc = fs.readFileSync(path.join(H.ROOT, 'styles/ui.css'), 'utf8');
  const jsSrc = fs.readFileSync(path.join(H.ROOT, 'js/ui.js'), 'utf8');
  assert.ok(/\.flash-line\.flash-pos\s*\{\s*color:\s*var\(--energy-inv\)\s*;?\s*\}/.test(cssSrc),
    'ui.css 缺 .flash-line.flash-pos{ color: var(--energy-inv); }——反相浮条须走对侧明度档');
  assert.ok(/\.flash-line\.flash-neg\s*\{\s*color:\s*var\(--stress-inv\)\s*;?\s*\}/.test(cssSrc),
    'ui.css 缺 .flash-line.flash-neg{ color: var(--stress-inv); }——反相浮条须走对侧明度档');
  assert.ok(/'flash-line' \+ sign/.test(jsSrc) &&
    jsSrc.indexOf('flash-pos') >= 0 && jsSrc.indexOf('flash-neg') >= 0,
    'ui.js 绘浮条处须按符号拼接 flash-pos/flash-neg');
});

// ---- P3e 表现层重构 D2：ADV 舞台 .stage-vignette 暗角层 + .scene-bg 高斯景深（Issue 02）----
// 行为钉：暗角层是纯呈现节点，随相位显隐（scene 相可见 / 其余相 off），与 B2 x-fade 同形制。
// 反向断言（plan 相带 off）不可省——只验 scene 可见会放过「常驻显示」的假实现。
// 另附源面锁：filter/box-shadow 只允许是静态规则（不得进 @keyframes，U2 合成器纪律）。
test('ui: ADV 舞台暗角层随 scene 相显隐 + .scene-bg 景深分离(Issue 02)', () => {
  const { c, doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math', 'eng'] });
  const s = api.state, rc = s.rngCounter, before = JSON.stringify(s);
  const vg = () => ui.descendants().find(n => /(^|\s)stage-vignette(\s|$)/.test(n.className || ''));
  const isOff = () => /(^|\s)off(\s|$)/.test(vg().className);
  // 反向：plan 相（mount 后直接 render，未进 scene）暗角层必须隐藏
  api.render();
  assert.ok(vg(), 'ADV 舞台缺 .stage-vignette 暗角层节点');
  assert.ok(isOff(), 'plan 相时暗角层应隐藏（带 off），实得：' + vg().className);
  // 正向：scene 相去 off
  c.Game.ui.__test.renderSceneFor({ id: 'd2-vig', scene: { lines: ['你好世界'], npc: null }, choices: [] });
  assert.ok(!isOff(), 'scene 相时暗角层应可见（不含 off），实得：' + vg().className);
  // 铁律：纯呈现，零写 state、零碰 rng（复放面逐字节不变）
  assert.strictEqual(s.rngCounter, rc, '暗角显隐是呈现类：零烧 rngCounter');
  assert.strictEqual(JSON.stringify(s), before, '暗角不落 state（复放面逐字节不变）');
  // 源面锁：层叠顺序 bg→veil→vignette→lines/portrait/choices；CSS 静态规则
  const fs = require('fs');
  const path = require('path');
  const cssSrc = fs.readFileSync(path.join(H.ROOT, 'styles/ui.css'), 'utf8');
  // 去注释后再扫：styles.test.js 用 indexOf 裸扫关键帧字面量，注释里留该英文 token
  // 会被误判成规则块（本钉吃过一次红），故这里统一以「剥注释」的源码为准，避免同源脆弱。
  const cssCode = cssSrc.replace(/\/\*[\s\S]*?\*\//g, '');
  const jsSrc = fs.readFileSync(path.join(H.ROOT, 'js/ui.js'), 'utf8');
  assert.ok(jsSrc.indexOf('appendChild(sceneVeil)') < jsSrc.indexOf('appendChild(sceneVignette)') &&
    jsSrc.indexOf('appendChild(sceneVignette)') < jsSrc.indexOf('appendChild(boxLines)'),
    '装配顺序须 bg→veil→vignette→lines（暗角压 bg/veil 之上、台词之下）');
  ['.stage-vignette', 'body.theme-dark .stage-vignette'].forEach(sel =>
    assert.ok(cssSrc.indexOf(sel) >= 0, '缺规则：' + sel));
  assert.ok(/\.scene-bg\s*\{[^}]*filter:[^}]*blur\(/.test(cssCode),
    '基础 .scene-bg 须有高斯景深 blur');
  assert.ok(/body\.theme-dark \.scene-bg\s*\{[^}]*blur\([^)]*\)[^}]*brightness\(\.5[0-9]/.test(cssCode),
    'theme-dark .scene-bg 须合并 blur+brightness 为单条（夜段压暗不丢景深）');
  assert.strictEqual((cssCode.match(/body\.theme-dark \.scene-bg/g) || []).length, 1,
    'theme-dark .scene-bg 只许一条（就地合并，勿新增第二条冲突声明）');
  assert.ok(!/@keyframes[^{]*\{[^}]*(box-shadow|filter:)/.test(cssCode),
    '暗角 box-shadow/景深 filter 全为静态规则，禁入关键帧（U2 合成器纪律）');
  assert.ok(!/\.stage-vignette\s*\{[^}]*animation/.test(cssCode) &&
    !/body\.theme-dark \.stage-vignette\s*\{[^}]*animation/.test(cssCode),
    '.stage-vignette 两条规则须全静态（禁 animation，本任务不新增任何关键帧）');
});

// ---- P3e 表现层重构整枝收尾 I-1（本波 D1 新引入的真实回归）----
// 缺陷面：场景相里点 footer 常驻浮层钮（「笔记本」/「我的课表」）走的是全量 render()，
// 而 render() 的相位显隐区把 panelScene.className **整串重设**为 'scene'/'scene off'，
// renderChoices 挂上的 has-choices 就此被洗掉 ⇒ styles/ui.css 的
// `.scene.has-choices .scene-portrait{max-height:46%…}` 让位规则失效，立绘压回选项。
// 同种子 renderSceneFor 的选项上屏路径（点「推进本段」）不受影响，故单任务审查看不到，
// 只有跨任务的「先出选项、再点常驻钮」走查才暴露——本钉即该走查。
test('ui: 场景相点常驻浮层钮后 has-choices 须被复位(Issue 02 立绘让位不变式,P3e-final I-1 回归钉)', () => {
  const { c, doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math', 'eng'], tut: 'done' });
  const s = api.state, rc = s.rngCounter, before = JSON.stringify(s);
  const hasCls = (n, cls) => (' ' + n.className + ' ').indexOf(' ' + cls + ' ') >= 0;
  const sceneBox = () => ui.descendants().find(n => /(^|\s)scene(\s|$)/.test(n.className || ''));
  const choiceBtns = () => ui.descendants().filter(n => n.tag === 'button' && hasCls(n, 'choice'));
  c.Game.ui.__test.renderSceneFor({ id: 'p3e-i1', scene: { lines: ['你好世界'], npc: null },
    choices: [{ text: 'A', reply: { lines: ['ok'] } }] });
  // 前置（现状本就绿的两条，钉住「缺陷只在下一步」）
  assert.ok(sceneBox(), 'scene 容器在场');
  assert.strictEqual(choiceBtns().length, 1, '前置：选项钮应上屏');
  assert.ok(hasCls(sceneBox(), 'has-choices'),
    '前置：有选项的场景相须带 has-choices（renderChoices 上类），实得 class=' + sceneBox().className);
  // 复现：footer 常驻「笔记本」钮 → 全量 render() → 相位显隐区整串重设洗类
  dom.findButton(ui, '笔记本').click();
  assert.ok(hasCls(sceneBox(), 'has-choices'),
    '回归：全量 render 后 has-choices 必须复位（被洗掉即立绘压回选项），实得 class=' + sceneBox().className);
  assert.strictEqual(choiceBtns().length, 1, '全量 render 不得洗掉已上屏的选项钮');
  // 铁律：复位只是呈现类差分
  assert.strictEqual(s.rngCounter, rc, 'has-choices 复位零烧 rngCounter');
  assert.strictEqual(JSON.stringify(s), before, 'has-choices 复位零写 state（复放面逐字节不变）');
});

// ---- P3e 表现层重构整枝收尾 I-7（先于本波的缺陷；D2 刚触碰同段装配链，收尾一并堵死）----
// 缺陷面：renderEnded() 首行 clear(panelScene) 把舞台子节点（sceneBg/sceneVeil/
// sceneVignette/scene-name 名牌/boxLines/btnNextLine/scenePortrait/boxChoices）整批摘走，而 W-F devJump
// 只把 state.ended 置回 false、从不回补 ⇒ ended 之后再进 scene 相演的是一台**空舞台**
// （无背景/无台词层/无名牌/无「下一句」/无立绘/无选项槽），且这些节点沦为游离节点再也回不来。
// 钉形制：走生产路径（renderEnded → dev 抽屉「开学」跳转 → renderSceneFor 进 scene 相），
// 断言 panelScene 恒 N 子节点 + 关键类在树内 + 装配顺序逐位一致 + 重复 render 幂等不重挂。
// P3k-T3 抬档：说话者名牌插在台词之前 ⇒ 7→8；W6 抬档：立绘 ghost 紧跟 portrait ⇒ 8→9。
test('ui: ended 清空舞台后经 devJump 回 plan 须幂等回补 9 个舞台子节点(P3e-final I-7)', () => {
  const { c, doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math', 'eng'], tut: 'done' });
  const s = api.state, rc = s.rngCounter;
  const hasCls = (n, cls) => (' ' + n.className + ' ').indexOf(' ' + cls + ' ') >= 0;
  const sceneBox = () => ui.descendants().find(n => /(^|\s)scene(\s|$)/.test(n.className || ''));
  assert.strictEqual(sceneBox().children.length, 9,
    '前置：舞台装配应 9 子节点（bg/veil/vignette/name/lines/next-line/portrait/ghost/choices），实得 ' +
    sceneBox().children.length);
  // 走生产 ended 路：renderEnded() 的 clear(panelScene) 即缺陷来源
  s.ended = true; api.render();
  assert.ok(dom.findNode(ui, '本学期结束'), '前置：renderEnded 已跑过（ended 面板文案在场）');
  assert.strictEqual(sceneBox().children.length, 0, '前置：ended 确实清空了舞台子节点（缺陷成因）');
  // devJump（W-F「开学」钮）把 state.ended 置回 false 并 render()——旧缺陷：舞台不回补
  dom.findButton(ui, '结算明细').click();
  dom.findButton(ui, '开学').click();
  assert.strictEqual(s.ended, false, '前置：devJump 已把 ended 置回 false');
  c.Game.ui.__test.renderSceneFor({ id: 'p3e-i7', scene: { lines: ['回到舞台。'], npc: null },
    choices: [{ text: 'A', reply: { lines: ['ok'] } }] });
  const kids = sceneBox().children;
  assert.strictEqual(kids.length, 9,
    'ended→plan 再进 scene：舞台须被 ensureStage 幂等回补为 9 子节点，实得 ' + kids.length +
    '（旧缺陷：演空舞台，全部节点游离）');
  ['scene-bg', 'scene-veil', 'stage-vignette', 'scene-name', 'scene-lines', 'scene-portrait',
    'scene-portrait-ghost', 'choices']
    .forEach(cls => assert.ok(kids.some(n => hasCls(n, cls)), '舞台子节点缺类：' + cls));
  assert.ok(kids.some(n => n.tag === 'button' && hasCls(n, 'next-line')), '「下一句」钮须回挂');
  // 层叠契约（D2 钉同一意图）：回补顺序须与 mount 首挂装配顺序逐位一致
  assert.deepStrictEqual(kids.map(n => n.className.split(/\s+/)[0]),
    ['scene-bg', 'scene-veil', 'stage-vignette', 'scene-name', 'scene-lines', 'next-line',
     'scene-portrait', 'scene-portrait-ghost', 'choices'],
    'ensureStage 回补顺序须与首挂 append 顺序逐位一致');
  // 幂等：连续全量 render 不得重复挂载（真 DOM 里重复 append = 移动节点，会打断一次性动画）
  api.render(); api.render();
  assert.strictEqual(sceneBox().children.length, 9, 'ensureStage 幂等：重复 render 后仍恰 9 子节点');
  assert.strictEqual(s.rngCounter, rc, '舞台回补零烧 rngCounter（呈现层铁律）');
});

// ---- P3e 表现层重构整枝收尾 I-3（Issue 03 半交付）----
// 缺陷面两条：① x-fade 的 host 集合只有 .actions/.scene，**.map-grid 从未被覆盖** ⇒
// plan↔scene 来回切时大地图仍是 display 硬切（Issue 03 只交付了一半）；
// ② 相位差分块位于 render() **末尾**，而 `if (phase === 'enroll')` 早退分支在它之前就
// return ⇒ 切进 enroll 相永远拿不到淡入类（enroll 相在运行时不可达入口，故按简报退化为
// 源面钉锁「差分块先于早退 return」这一结构不变式，防后续波次新增 enroll 入口时复发）。
// ①用行为钉走真实相位切换（确认选课 enroll→plan），②用源面钉锁顺序与 host 覆盖。
test('ui: 相位切到 plan 时 .map-grid 也挂一次性 x-fade + 差分块先于 enroll 早退(P3e-final I-3)', () => {
  const fs = require('fs');
  const path = require('path');
  const { doc: ui, api } = mountUI({ seed: 3, tut: 'done' });   // 未选课局 = enroll 相首挂
  const faded = (cls) => {
    const n = ui.descendants().find(k =>
      (' ' + (k.className || '') + ' ').indexOf(' ' + cls + ' ') >= 0);
    assert.ok(n, '容器缺失：' + cls);
    return /(^|\s)x-fade(\s|$)/.test(n.className);
  };
  assert.ok(!faded('map-grid'), '首挂（相位未变）.map-grid 不应带淡入类');
  assert.ok(!faded('actions'), '首挂（相位未变）.actions 不应带淡入类');
  dom.findButton(ui, '确认选课').click();                       // enroll → plan 相位切换
  assert.ok(faded('actions'), 'enroll→plan：.actions 挂一次性 x-fade（既有语义不破）');
  assert.ok(faded('map-grid'),
    'enroll→plan：.map-grid 亦须挂一次性 x-fade（旧半交付：只有 actions/scene 吃到淡入，地图硬切）');
  api.render();                                                 // 同相位重渲 ⇒ 一次性类须被洗掉
  assert.ok(!faded('actions'), '同相位重渲 .actions 的 x-fade 应被洗掉（一次性）');
  assert.ok(!faded('map-grid'), '同相位重渲 .map-grid 的 x-fade 应被洗掉（一次性）');
  const jsSrc = fs.readFileSync(path.join(H.ROOT, 'js/ui.js'), 'utf8');
  const diffAt = jsSrc.indexOf('if (phase !== lastPhase)');
  const enrollAt = jsSrc.indexOf("if (phase === 'enroll')");
  assert.ok(diffAt >= 0, 'render() 里找不到 lastPhase 相位差分块');
  assert.ok(enrollAt >= 0, "render() 里找不到 enroll 早退分支 if (phase === 'enroll')");
  assert.ok(diffAt < enrollAt,
    'x-fade 差分块须位于 enroll 早退 return **之前**（在其后则切进 enroll 永不淡入）');
  assert.ok(jsSrc.slice(diffAt, enrollAt).indexOf('panelMap') >= 0,
    '相位差分块的 host 集合须覆盖 panelMap(.map-grid)');
});

// P3h 照片药丸标签（回退上一版好看）：button.loc 自身文本是地点名 + 贴本地点专属图背景。
test('P3h 照片药丸标签：button.loc 自身文本是地点名 + 贴本地点专属图', () => {
  const { c, doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math'] });
  const s = api.state; s.location = 'dorm'; s.day = 2; s.slot = 0; api.render();
  const libBtn = ui.descendants().find(n => n.tag === 'button' && n._text === '图书馆主馆');
  assert.ok(libBtn, '应找到图书馆地点节点（按钮自身文本仍是地点名）');
  assert.ok(/bg-lib\.png/.test(libBtn.style.backgroundImage || ''), '药丸贴本地点专属图 bg-lib.png');
});

// P3h 校内/校外双视图：校园视图只画 in 地点，点「出校门」切到城市视图只画 out 地点。
test('P3h 校内/校外双视图：出校门钮切换视图与地点集，视图互斥不重叠', () => {
  const { c, doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math'] });
  const s = api.state; s.location = 'dorm'; s.day = 2; s.slot = 0; api.render();
  const locNodes = () => ui.descendants().filter(n => n.tag === 'button' && /(^|\s)loc(\s|$)/.test(n.className));
  const inCount = c.Game.data.locations.filter(l => l.campus !== 'out').length;
  const outCount = c.Game.data.locations.filter(l => l.campus === 'out').length;
  assert.strictEqual(locNodes().length, inCount, '初始校园视图 = 校内地点数');
  assert.ok(locNodes().some(n => n._text === '图书馆主馆'), '校园视图含校内地点');
  assert.ok(!locNodes().some(n => n._text === '奶茶街'), '校园视图不含校外地点');
  dom.findButton(ui, '出校门').click();
  assert.strictEqual(locNodes().length, outCount, '切到城市视图 = 校外地点数');
  assert.ok(locNodes().some(n => n._text === '奶茶街'), '城市视图含校外地点');
  assert.ok(!locNodes().some(n => n._text === '图书馆主馆'), '城市视图不含校内地点');
  const gate = ui.descendants().find(n => /(^|\s)map-gate(\s|$)/.test(n.className));
  assert.ok(gate && /返回校园/.test(gate._text), '城市视图钮变「返回校园」：' + (gate && gate._text));
});

// P3f-W3 抵达旁白：前往有旁白的地点即进 scene 相全屏播放；放完直接给「这一段做什么」选项，
// 不再要求玩家手动点「推进本段」；选「先不行动」才回 plan。未装载旁白则裸移动退回。
test('P3f 抵达旁白：前往这里进 scene 相播放旁白，放完给本段行动选项、先不行动回 plan、零抽样', () => {
  const { c, doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math'], extraFiles: ['data/locNarration.js'] });
  const s = api.state; const rc = s.rngCounter;
  s.courses = []; s.location = 'dorm'; s.day = 2; s.slot = 0; api.render();   // 周二上午·当前宿舍
  dom.findButton(ui, '图书馆主馆').click();          // 开详情弹窗
  dom.findButton(ui, '前往这里').click();            // 抵达 lib（morning 有旁白）
  assert.strictEqual(s.location, 'lib', '抵达即完成移动（既有 state.location 写，非新增）');
  assert.strictEqual(api.__test.getPhase(), 'scene', '前往有旁白地点应进 scene 相全屏播放');
  assert.strictEqual(c.Game.dialogue.done(), false, '抵达旁白应正在播放');
  assert.strictEqual(s.rngCounter, rc, '抵达旁白零抽样（绝不碰 rng，复放不破）');
  drainScene(c, ui);                                 // 逐句点到放完
  assert.strictEqual(api.__test.getPhase(), 'scene', '放完旁白留在 scene 相给本段选项');
  assert.ok(dom.findNode(ui, '这一段做什么'), '应有本段行动提示');
  assert.ok(dom.findButton(ui, '先不行动'), '应有「先不行动」退路');
  const acts = ui.descendants().filter(n => n.tag === 'button' && /(^|\s)choice(\s|$)/.test(n.className));
  assert.ok(acts.length >= 2, '应有地点可用行动 + 先不行动：' + acts.map(n => n._text).join(' / '));
  assert.ok(acts.some(n => /精力|¥|疲劳/.test(n._text)), '行动选项须带消耗角标');
  const before = JSON.stringify(s);
  dom.findButton(ui, '先不行动').click();
  assert.strictEqual(api.__test.getPhase(), 'plan', '先不行动 → 回 plan 相');
  assert.strictEqual(JSON.stringify(s), before, '选项展示/先不行动零写 state');
  assert.strictEqual(s.rngCounter, rc, '选项展示/先不行动零抽样');
});

// P3f+：抵达旁白后选行动即结算这一段——不再回到 plan 再点「推进本段」。
test('P3f+ 抵达旁白后直接选行动并结算本段（一食堂午饭）', () => {
  const { c, doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math'], extraFiles: ['data/locNarration.js'] });
  const s = api.state;
  s.courses = []; s.location = 'dorm'; s.day = 2; s.slot = 1; api.render();   // 周二下午
  c.Game.scenes.pick = function () { return null; };                          // 隔离事件，只看行动结算
  dom.findButton(ui, '一食堂').click();
  dom.findButton(ui, '前往这里').click();
  assert.strictEqual(api.__test.getPhase(), 'scene');
  drainScene(c, ui);
  assert.strictEqual(api.__test.getPhase(), 'scene');
  const beforeSlot = s.slot, beforeMoney = s.resources.money;
  const meal = ui.descendants().find(n => n.tag === 'button' &&
    /(^|\s)choice(\s|$)/.test(n.className) && n._text.indexOf('食堂吃饭') >= 0);
  assert.ok(meal, 'scene 选项里应有食堂吃饭');
  meal.click();
  assert.strictEqual(api.__test.getPhase(), 'plan', '选完行动直接结算并回 plan');
  assert.strictEqual(s.slot, beforeSlot + 1, '选行动即推进一段，不要求再点推进');
  assert.strictEqual(s.history[s.history.length - 1].activityId, 'meal', '本段结算为吃饭');
  assert.ok(s.resources.money < beforeMoney, '饭钱已在结算中扣除');
});
test('P3f 抵达旁白·缺表优雅退回：未装载 locNarration 时前往为裸移动、不进 scene', () => {
  const { c, doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math'] });   // 默认清单无旁白
  const s = api.state;
  s.courses = []; s.location = 'dorm'; s.day = 2; s.slot = 0; api.render();
  dom.findButton(ui, '图书馆主馆').click();
  dom.findButton(ui, '前往这里').click();
  assert.strictEqual(s.location, 'lib', '仍完成移动');
  assert.strictEqual(api.__test.getPhase(), 'plan', '无旁白→裸移动退回旧行为，不进 scene');
});

// ---- P3k-T1 浮层互斥单闸 ----
test('P3k-T1 浮层单闸：四类可交互浮层互斥、phone 入闸、settleFlash 一次性不入闸', () => {
  const { c, doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math'] });
  const s = api.state;
  const clsOf = (re) => ui.descendants().find(n => re.test(n.className)).className;
  // 开笔记本后再开课表 ⇒ 笔记本关（互斥）
  dom.findButton(ui, '笔记本').click();
  assert.ok(api.__test.isOverlayOpen(), '开笔记本后应在闸内');
  dom.findButton(ui, '我的课表').click();
  assert.ok(clsOf(/(^|\s)notebook(\s|$)/).includes('off'), '开课表须把笔记本挤出（互斥）');
  assert.ok(api.__test.isOverlayOpen(), '开课表仍在闸内');
  // polish-loop 技能树＝第五类可交互浮层：开它须挤掉课表、自身入闸；反之开课表也须挤掉它。
  // 摘掉 openOverlay 里 `skillOpen = (kind === 'skill')` 那一行，或摘掉 isOverlayOpen 里的
  // `|| skillOpen`，本钉即红（前者技能浮层与课表同屏，后者技能浮层不再冻结推进）。
  dom.findButton(ui, '技能').click();
  assert.ok(clsOf(/(^|\s)notebook(\s|$)/).includes('off'), '笔记本此刻仍须是关的');
  assert.ok(clsOf(/(^|\s)timetable(\s|$)/).includes('off'), '开技能须把课表挤出（互斥）');
  assert.ok(!clsOf(/(^|\s)skill-tree(\s|$)/).includes('off'), '技能浮层应可见');
  assert.ok(api.__test.isOverlayOpen(), '开技能后应在闸内');
  const slotGated = s.slot;
  api.__test.setSkip(true); api.__test.tick(); api.__test.setSkip(false);
  assert.strictEqual(s.slot, slotGated, '技能闸内 tick 冻游标（不得隔着技能树推进段）');
  dom.findButton(ui, '我的课表').click();
  assert.ok(clsOf(/(^|\s)skill-tree(\s|$)/).includes('off'), '开课表须把技能浮层挤出（互斥）');
  // Esc 语义入口：closeAllOverlays 清闸
  api.__test.closeAllOverlays();
  assert.ok(!api.__test.isOverlayOpen(), '关闭全部后不在闸内');
  const rc = s.rngCounter;
  api.__test.closeAllOverlays();
  assert.strictEqual(s.rngCounter, rc, '关闸零抽样');
  // 终检 D（复审 Imp#4）：phone 入闸的**直断**。它是快进 pacer 失控的兜底闸（跨日即开闸），
  // 旧钉只经 doStep 折叠 + W3 回归间接覆盖 ⇒ 摘掉 `|| phoneRecap !== null` 全绿无人报警。
  // 技法复用 P3k-T5：stub scenes.pick 恒 null ⇒ 推进只走无事件段，夜间段推进必跨日。
  c.Game.scenes.pick = function () { return null; };
  s.week = 2; s.day = 1; s.slot = 3; s.location = 'dorm'; s.courses = [];
  api.render();
  assert.ok(!api.__test.isOverlayOpen(), '前置：跨日前不在闸内');
  dom.findButton(ui, '推进本段').click();                 // 夜间段结算 → 跨入 day2 → phoneRecap 生成
  assert.strictEqual(s.day, 2, '前置：应已跨入次日');
  assert.ok(api.__test.getPhone(), '前置：睡前手机日结算应已生成');
  assert.strictEqual(api.__test.isOverlayOpen(), true, 'phone 必须入闸（日结算挡住推进）');
  api.__test.setSkip(true);                               // 快进态直调 tick：闸内仍须全 no-op
  const slotInGate = s.slot;
  api.__test.tick();
  assert.strictEqual(s.slot, slotInGate, 'phone 闸内 tick 冻游标（不得隔着日结算推进段）');
  assert.strictEqual(s.day, 2, 'phone 闸内 tick 不得再跨日');
  api.__test.setSkip(false);
  api.__test.closeAllOverlays();
  assert.strictEqual(s.rngCounter, rc, 'phone 入闸走查全程零抽样');
  // W2：手机壳（宫格/二级页）沿用同一把闸——开壳即入闸、闸内 tick 冻结、closeAllOverlays 一并收壳。
  // 摘掉 isOverlayOpen 里的 `|| phonePage !== null` 或 openOverlay 里的 `phonePage = null`，本段即红。
  dom.findButtonExact(ui, '手机').click();
  assert.strictEqual(api.__test.isOverlayOpen(), true, '手机宫格开壳必须入闸');
  assert.ok(ui.descendants().some(n => /(^|\s)phone-home(\s|$)/.test(n.className)),
    '前置：宫格应可见');
  api.__test.setSkip(true);
  const slotInShell = s.slot;
  api.__test.tick();
  assert.strictEqual(s.slot, slotInShell, '宫格闸内 tick 冻游标（不得隔着手机壳推进段）');
  api.__test.setSkip(false);
  api.__test.closeAllOverlays();
  api.render();
  assert.ok(!api.__test.isOverlayOpen(), 'closeAllOverlays 须一并收壳（phonePage 清空）');
  assert.ok(ui.descendants().some(n => n.className === 'phone off'), '收壳后整机回 off');
  assert.strictEqual(s.rngCounter, rc, '手机壳入闸走查零抽样');
});

// ---- P3k-T2 全局键盘推进 + 隐藏 UI 截图模式 ----
test('P3k-T2 键盘：Space 推进/H 隐 UI/Esc 关浮层，闸内冻结，纯呈现零 rng 零写 state', () => {
  const { c, doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math'] });
  const s = api.state;
  const key = (k) => (c.document.listeners.keydown || []).forEach(fn => fn({ key: k, preventDefault() {} }));
  s.week = 2; s.day = 1; s.slot = 0; s.location = 'dorm'; api.render(); // 周一上午 math 出勤段
  const rc = s.rngCounter; const shapeBefore = JSON.stringify(s);
  // 1) Space 触发一次推进（isClass→doStep(true)→跨界前不弹手机）
  key(' ');
  assert.strictEqual(s.slot, 1, 'Space 应推进一段（到下午）');
  // 2) H 切隐藏 UI：body 挂 ui-hidden
  key('h');
  assert.ok(c.document.body.className.indexOf('ui-hidden') >= 0, 'H 应挂 ui-hidden');
  assert.ok(api.__test.isUiHidden(), '__test.isUiHidden 应真');
  key('h');
  assert.ok(c.document.body.className.indexOf('ui-hidden') < 0, '再按 H 应撤销');
  // 3) 开浮层→闸内→Space 冻结；Esc 关闸
  dom.findButton(ui, '我的课表').click();
  const slotNow = s.slot;
  key(' ');
  assert.strictEqual(s.slot, slotNow, '闸内 Space 不得推进');
  key('Escape');
  assert.ok(!api.__test.isOverlayOpen(), 'Esc 应关闭浮层');
  // 键盘面零抽样、不写 state（除合法推进段本身）
  assert.strictEqual(s.rngCounter, rc, '键盘推进零烧 rng（推进段不新增抽样）');
  assert.notStrictEqual(JSON.stringify(s), shapeBefore); // 推进确实改了游标（非呈现层偷写）
});

// 终审 I1：H 从 ended 冻结闸里搬出来。结局正文+「重开一局」都 append 进 .actions
// （js/ui.js renderEnded），而 body.ui-hidden .actions{visibility:hidden}——旧形制把 H
// 也冻在 ended 之后 ⇒ 先按 H 再活到第 18 周＝不可逆空白屏（看不见结局、点不到重开）。
test('P3k-T2 I1 终局不冻结 H：ui-hidden 挂着到达结局仍能一键摘除（不锁死结局面）', () => {
  const { c, doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math'] });
  const s = api.state;
  const key = (k, extra) => {
    const kd = c.document.listeners.keydown || [];
    kd[kd.length - 1](Object.assign({ type: 'keydown', key: k, preventDefault() {} }, extra || {}));
  };
  s.week = 2; s.day = 1; s.slot = 0; s.location = 'dorm'; api.render();
  key('h');
  assert.ok(c.document.body.className.indexOf('ui-hidden') >= 0, '前置：终局前 H 已挂 ui-hidden');
  assert.ok(api.__test.isUiHidden(), '前置：isUiHidden 为真');
  s.ended = true; api.render();                       // 直达结局面（第 18 周定局等价面）
  assert.ok(dom.findNode(ui, '本学期结束'), '前置：结局面确实已渲染（内容就在被隐藏的 .actions 里）');
  // 因果链钉：结局内容确实住在 .actions —— 正是 body.ui-hidden 那八条选择器点名的容器，
  //  hence「H 被 ended 冻住」= 玩家对着一片看不见结局、也点不到重开的空白屏。
  let anc = dom.findNode(ui, '本学期结束'), inActs = false;
  while (anc) {
    if ((' ' + anc.className + ' ').indexOf(' actions ') >= 0) { inActs = true; break; }
    anc = anc.parent;
  }
  assert.ok(inActs, '前置：结局内容挂在 .actions 容器内（被 ui-hidden 隐藏的面）');
  const rc = s.rngCounter, slotAtEnd = s.slot;
  key(' ');                                           // 终局仍冻结推进键（口径不变）
  assert.strictEqual(s.slot, slotAtEnd, 'I1 附带：ended 时 Space 仍不得推进');
  assert.strictEqual(s.rngCounter, rc, 'I1 附带：终局按键面零抽样');
  key('h');                                           // ← 本钉核心：终局必须还能把外围摘回来
  assert.ok(c.document.body.className.indexOf('ui-hidden') < 0,
    'I1 终局按 H 须撤销 ui-hidden，否则结局+重开钮永久隐形');
  assert.strictEqual(api.__test.isUiHidden(), false, 'I1 isUiHidden 应同步回假');
  key('h');                                           // 仍可再挂上（H 在终局是双向开关）
  assert.ok(c.document.body.className.indexOf('ui-hidden') >= 0, 'I1 终局 H 再按应又挂上');
  key('h');
});

// 终审 I2：OS 长按自动重复会连发 keydown，旧形制一次按住＝连烧数个时段（静默跳过内容）。
test('P3k-T2 I2 e.repeat 一律不吃：长按连发不推进段、也不翻转 ui-hidden', () => {
  const { c, doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math'] });
  const s = api.state;
  const key = (k, extra) => {
    const kd = c.document.listeners.keydown || [];
    kd[kd.length - 1](Object.assign({ type: 'keydown', key: k, preventDefault() {} }, extra || {}));
  };
  s.week = 2; s.day = 1; s.slot = 0; s.location = 'dorm'; api.render();
  const rc = s.rngCounter, before = s.slot;
  for (let i = 0; i < 5; i++) key(' ', { repeat: true });   // 模拟 held Space 的连发
  assert.strictEqual(s.slot, before, 'I2 repeat:true 连发不得推进（段不被偷烧）');
  assert.strictEqual(s.rngCounter, rc, 'I2 连发零抽样');
  key(' ');                                                 // 对照组：同键非连发照旧生效
  assert.strictEqual(s.slot, before + 1, 'I2 非 repeat 的 Space 仍推进（证守卫确在起作用）');
  key('h', { repeat: true });
  assert.strictEqual(api.__test.isUiHidden(), false, 'I2 repeat 连发的 H 不得翻转 ui-hidden');
  key('Enter', { repeat: true });
  assert.strictEqual(s.slot, before + 1, 'I2 repeat 连发的 Enter 同样不得推进');
  key('Escape', { repeat: true });                          // Escape 连发也只是 no-op，不碰闸
  assert.ok(!api.__test.isOverlayOpen(), 'I2 连发 Escape 不开闸也不推进');
});

// ---- P3k-T3 说话者名牌（scene.npc → 台词上方彩色胶囊；旁白无具名说话者则隐藏）----
test('P3k-T3 说话者名牌：scene.npc 具名则名牌显名+挂 spk-<id>，无具名则名牌 off，零抽样', () => {
  const { c, doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math'] });
  const rc = api.state.rngCounter;
  c.Game.ui.__test.renderSceneFor({ id: 'p3k-sp',
    scene: { lines: ['你好，我是林知遥。'], npc: 'npc_lin' }, choices: [] });
  const nm = ui.descendants().find(n => /(^|\s)scene-name(\s|$)/.test(n.className));
  assert.ok(nm, '具名场景应有 .scene-name 名牌');
  assert.strictEqual(nm._text, '林知遥', '名牌文本取角色名');
  assert.ok(/spk-npc_lin/.test(nm.className), '名牌挂 spk-<id> 供 CSS 着色：' + nm.className);
  assert.strictEqual(api.state.rngCounter, rc, '名牌呈现零烧 rng');
  // 无说话者（旁白）→ 名牌 off
  c.Game.ui.__test.renderSceneFor({ id: 'p3k-narr', scene: { lines: ['夜色渐浓。'] }, choices: [] });
  const nm2 = ui.descendants().find(n => /(^|\s)scene-name(\s|$)/.test(n.className));
  assert.ok(/off/.test(nm2.className), '旁白无具名说话者时名牌应 off');
});

// ---- P3k-T5 已读快进 pacer（Ctrl 只跳已读·遇未读停·永不动选项·零 rng）----
test('P3k-T5 已读快进：readNodes 命中即瞬时放行、遇未读停，纯 UI 计时零抽样', () => {
  const { c, doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math'] });
  const s = api.state;
  c.Game.scenes.pick = function () { return null; };   // 隔离：推进只走无事件段
  s.week = 2; s.day = 1; s.slot = 0; s.location = 'dorm'; s.courses = []; api.render();
  const rc = s.rngCounter;
  // 无事件段：快进态下 tick 等同 Space 推进一段
  api.__test.setSkip(true);
  api.__test.tick();
  assert.strictEqual(s.slot, 1, '快进应推进一段');
  assert.strictEqual(s.rngCounter, rc, '快进不新增抽样（走既有 step 路径）');
  // 闸内冻结：浮层开着时 tick 不动游标
  dom.findButton(ui, '我的课表').click();
  const held = s.slot;
  api.__test.tick();
  assert.strictEqual(s.slot, held, '闸内 tick 冻结');
  api.__test.closeAllOverlays();
  api.__test.setSkip(false);
});

// 场景相两钉（判定核心）：已读事件 tick 逐句烧到「选项墙」后机器停手；
// 未读事件在快进下就地冻结（revealed 不涨）。readNodes 是唯一读源（markRead 落）。
test('P3k-T5 场景相已读：tick 逐句放行至选项墙，随后永不代点选项', () => {
  const { c, doc: ui, api } = mountUI();
  const s = api.state;
  s.courses = []; s.location = 'dorm'; s.week = 2; s.day = 7; s.slot = 3;  // golden 命中 sc-001（同事件插播钉）
  s.readNodes['sc-001'] = true;
  s.flags.ui.speed = 'off';
  api.render();
  dom.findButton(ui, '推进本段').click();              // onAdvance 记 sceneEv=sc-001
  assert.strictEqual(api.__test.getPhase(), 'scene', '应已进入场景相');
  const rc = s.rngCounter;
  api.__test.setSkip(true);
  let guard = 0;
  while (!c.Game.dialogue.done() && guard++ < 400) api.__test.tick();
  assert.ok(c.Game.dialogue.done(), '已读场景：快进应烧完全部台词');
  assert.ok(dom.findButton(ui, '恶补到吐'), '烧完台词应抵达选项墙（选项已渲染）');
  const shape = JSON.stringify(s);
  for (let i = 0; i < 5; i++) api.__test.tick();       // 选项墙：机器不得伸手（守玩家能动性）
  assert.strictEqual(JSON.stringify(s), shape, 'tick 永不代点选项（state 零变化）');
  assert.ok(dom.findButton(ui, '恶补到吐'), '选项钮仍原样在场（未被消耗）');
  assert.strictEqual(s.rngCounter, rc, '快进全程零烧 rng');
  api.__test.setSkip(false);
});

test('P3k-T5 快进遇未读即停：未命中 readNodes 的打字场景 tick 不越权推进', () => {
  const { c, doc: ui, api } = mountUI();
  const s = api.state;
  s.courses = []; s.location = 'dorm'; s.week = 2; s.day = 7; s.slot = 3;
  api.render();                                        // 默认中速：非整句即出
  dom.findButton(ui, '推进本段').click();
  assert.strictEqual(api.__test.getPhase(), 'scene');
  const rc = s.rngCounter;
  const cur0 = c.Game.dialogue.current();
  assert.ok(cur0 && cur0.typing, '前置：默认 mid 速台词正在逐字打字（非即时全显）');
  api.__test.setSkip(true);
  for (let i = 0; i < 8; i++) api.__test.tick();
  const cur1 = c.Game.dialogue.current();
  assert.strictEqual(cur1.revealed, cur0.revealed, '未读场景：快进停驻，revealed 不涨');
  assert.strictEqual(s.slot, 3, '停驻期间不推进段');
  assert.ok(!dom.findButton(ui, '恶补到吐'), '不应被快进到选项渲染');
  assert.strictEqual(s.rngCounter, rc, '停驻全程零抽样');
  api.__test.setSkip(false);
});

// 键盘接线钉：keydown Control 上闸快进 / keyup 摘除；e.target 守卫（二修裁定后）
// 只作用于 Space/Enter 分支——防「焦点按钮原生 click + 调度器」双发；Ctrl 不受守卫限制。
test('P3k-T5 Ctrl 接线：keydown 挂快进、keyup 摘除，e.target 守卫只挡 Space/Enter', () => {
  const { c, doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math'] });
  const s = api.state;
  c.Game.scenes.pick = function () { return null; };
  s.week = 2; s.day = 1; s.slot = 0; s.location = 'dorm'; s.courses = []; api.render();
  const rc = s.rngCounter;
  const kd = c.document.listeners.keydown, ku = c.document.listeners.keyup;
  assert.ok(ku && ku.length, '假 DOM 应存到 keyup 监听（Ctrl 松开面）');
  const fireKd = (o) => kd[kd.length - 1](Object.assign({ type: 'keydown', preventDefault() {} }, o));
  const fireKu = (o) => ku[ku.length - 1](Object.assign({ type: 'keyup' }, o));
  fireKd({ key: 'Control' });
  api.__test.tick();
  assert.strictEqual(s.slot, 1, 'Ctrl 按下即快进态（tick 推进一段）');
  fireKu({ key: 'Control' });
  api.__test.tick();
  assert.strictEqual(s.slot, 1, 'Ctrl 松开摘快进（tick 回 no-op）');
  fireKd({ key: ' ', target: { tagName: 'BUTTON' } });  // 焦点在按钮：调度器让位原生 click
  assert.strictEqual(s.slot, 1, 'e.target=BUTTON：Space 不被调度器重复驱动');
  fireKd({ key: 'Control', target: { tagName: 'INPUT' } });   // 二修裁定：守卫只挡 Space/Enter，不挡 Ctrl
  api.__test.tick();                                    // Ctrl 应挂上快进（BUTTON/INPUT 焦点同理可达）
  assert.strictEqual(s.slot, 2, 'e.target=INPUT：Ctrl 不被守卫拦下，快进挂上并推进');
  fireKu({ key: 'Control' });
  fireKd({ key: ' ' });                                 // 对照组：无 target（既有测试形制）照旧推进
  assert.strictEqual(s.slot, 3, '无 target 的 Space 仍推进（守卫不误伤）');
  assert.strictEqual(s.rngCounter, rc, '接线走查全程零抽样');
});

// 接线钉（审查关键防线）：pacer 必须真的挂上浏览器 setInterval——495 绿只直调 tick，
// 从未验过「谁去点这根节拍器」，故真浏览器里 Ctrl 快进空转无人察觉。此钉 stub
// setInterval/clearInterval 后按 Ctrl：断言被调度的回调就是 tick 本身、且能驱动已读场景
// 推进；松 Ctrl 撤表；并以空转守卫令两态皆假时 tick 完全 no-op（消除 fall-through 自动放行隐患）。
test('P3k-T5 接线：Ctrl 起停共享 pacer 计时器、被调回调即 tick，空转守卫令手动 tick 全 no-op', () => {
  const { c, doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math'] });
  const s = api.state;
  // 先进一个「已读」场景（readNodes 命中）：read 场景 playNode 不挂打字机计时器（见 ui.js
  // 的 `!read` 判据），故随后 stub setInterval 不会被 playNode 劫持——stub 必须晚于 mount 同理。
  s.courses = []; s.location = 'dorm'; s.week = 2; s.day = 7; s.slot = 3;  // golden 命中 sc-001
  s.readNodes['sc-001'] = true;
  s.flags.ui.speed = 'off';
  api.render();
  dom.findButton(ui, '推进本段').click();               // onAdvance 记 sceneEv=sc-001 → scene 相
  assert.strictEqual(api.__test.getPhase(), 'scene', '前置：应已进入已读场景相');
  const cur0 = c.Game.dialogue.current();
  assert.ok(cur0 && !c.Game.dialogue.done(), '前置：已读场景台词未放完（可被快进驱动）');

  // mount 之后才 stub 计时器（避免劫持 playNode 打字机；本已读场景本就无打字机）。
  let scheduled = 0, cleared = 0;
  c.setInterval = function (fn, ms) { scheduled++; c.__pacerFn = fn; c.__pacerMs = ms; return 999; };
  c.clearInterval = function () { cleared++; c.__cleared = true; };

  const kd = c.document.listeners.keydown, ku = c.document.listeners.keyup;
  assert.ok(kd && kd.length, '假 DOM 应存到 keydown 监听');
  assert.ok(ku && ku.length, '假 DOM 应存到 keyup 监听（Ctrl 松开面）');

  // ① 按下 Ctrl → 接线应调度共享 pacer（无接线则 __pacerFn 恒 undefined ⇒ RED）。
  kd[kd.length - 1]({ type: 'keydown', key: 'Control', preventDefault() {} });
  assert.strictEqual(scheduled, 1, 'Ctrl 应恰好起一次 pacer 计时器');
  assert.strictEqual(typeof c.__pacerFn, 'function', '被 setInterval 调度的应是函数');
  assert.strictEqual(c.__pacerMs, c.Game.data.config.TEXT_TICK_MS, '节拍间隔取 cfg.TEXT_TICK_MS');
  // 被调度的函数身份即 tick 本身（识破任何误挂打字机/别函数的接线）。
  assert.strictEqual(c.__pacerFn, api.__test.tick, '调度的回调必须就是 tick 本身');

  // ② 快进态（Ctrl 仍按住）下调用被调度回调 → 应驱动已读场景推进（skip 整句 + 进下一句）。
  c.__pacerFn();
  const cur1 = c.Game.dialogue.current();
  assert.ok(c.Game.dialogue.done() || (cur1 && cur1.lineIndex > cur0.lineIndex),
    '调用被调度回调应推进已读场景（lineIndex 递增或放完）');

  // ③ 松开 Ctrl（autoOn/skipHeld 皆假）→ stopPacer 撤表。
  ku[ku.length - 1]({ type: 'keyup', key: 'Control' });
  assert.strictEqual(cleared, 1, 'Ctrl 松开且无 autoOn：应 clearInterval 停 pacer');
  assert.strictEqual(c.__cleared, true, 'clearInterval 确被调用');

  // ④ 空转守卫：两态皆假时 idle tick 必须完全 no-op（既不动台词、也不动 state）。
  const liNow = c.Game.dialogue.current();
  const liBefore = liNow ? liNow.lineIndex : -1;
  const snapState = JSON.stringify(s);
  const snapRng = s.rngCounter;
  for (let i = 0; i < 5; i++) api.__test.tick();
  const liAfter = c.Game.dialogue.current();
  assert.strictEqual(liAfter ? liAfter.lineIndex : -1, liBefore, '空转 tick 不推进台词（消除自动放行隐患）');
  assert.strictEqual(JSON.stringify(s), snapState, '空转 tick：state 逐字节不变');
  assert.strictEqual(s.rngCounter, snapRng, '空转 tick 零抽样');
});

// 二修钉（审查第二轮 Critical）：本局是点击驱动游戏——玩家先点「推进本段」钮，焦点即停在
// BUTTON 上；此后 onKey 顶部的 blanket e.target 守卫把 Ctrl/H/Esc 一并吞掉 ⇒ 鼠标党快进
// 永远空转（496 绿全用无 target 事件，从未暴露）。裁定：守卫只许挡 Space/Enter 两键，
// Escape/H/Control 为全局命令，BUTTON 焦点下必须可达。
test('P3k-T5 二修：e.target 守卫只挡 Space/Enter——BUTTON 焦点下 Ctrl 照常调度 pacer、H/Esc 可达', () => {
  const { c, doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math'] });
  const s = api.state;
  c.Game.scenes.pick = function () { return null; };   // 隔离：推进只走无事件段
  s.week = 2; s.day = 1; s.slot = 0; s.location = 'dorm'; s.courses = []; api.render();
  // mount 之后才 stub 计时器（假 DOM 本无 setInterval，startPacer 原为 no-op）
  let scheduled = 0, cleared = 0;
  c.setInterval = function (fn) { scheduled++; c.__pacerFn = fn; return 999; };
  c.clearInterval = function () { cleared++; };
  const kd = c.document.listeners.keydown, ku = c.document.listeners.keyup;
  const fireKd = (o) => kd[kd.length - 1](Object.assign({ type: 'keydown', preventDefault() {} }, o));
  const fireKu = (o) => ku[ku.length - 1](Object.assign({ type: 'keyup' }, o));
  const BTN = { tagName: 'BUTTON' };
  const rc = s.rngCounter;
  // ① 鼠标党主场景：焦点在推进钮上按住 Ctrl ⇒ 快进必须挂上、pacer 必须被调度。
  fireKd({ key: 'Control', target: BTN });
  assert.strictEqual(scheduled, 1, 'BUTTON 焦点下 Ctrl keydown 应调度 pacer（守卫不挡快进）');
  assert.strictEqual(c.__pacerFn, api.__test.tick, '被调度回调即 tick 本身');
  // ② 同一 BUTTON 焦点下 Space/Enter：守卫仍须拦下（防原生 click + 调度器双发）。
  const slot0 = s.slot;
  fireKd({ key: ' ', target: BTN });
  fireKd({ key: 'Enter', target: BTN });
  assert.strictEqual(s.slot, slot0, 'BUTTON 焦点下 Space/Enter 被守卫拦下（防双驱动）');
  api.__test.tick();                                    // 快进态直调 tick：应推进一段
  assert.strictEqual(s.slot, slot0 + 1, 'Ctrl 已挂上快进态（skipHeld 未被 e.target 阻断）');
  fireKu({ key: 'Control', target: BTN });
  assert.strictEqual(cleared, 1, 'keyup Ctrl 撤表（keyup 面无守卫）');
  // ③ BUTTON 焦点下 H：隐 UI 全局开关必须可达。
  fireKd({ key: 'h', target: BTN });
  assert.strictEqual(api.__test.isUiHidden(), true, 'BUTTON 焦点下 H 仍可隐藏 UI');
  fireKd({ key: 'h', target: BTN });
  assert.strictEqual(api.__test.isUiHidden(), false, '再按 H 复原');
  // ④ BUTTON 焦点下 Esc：浮层开着必须能关（D2 钉的无 target 形制另走原口径）。
  dom.findButton(ui, '我的课表').click();
  assert.strictEqual(api.__test.isOverlayOpen(), true, '前置：浮层已开');
  fireKd({ key: 'Escape', target: BTN });
  assert.strictEqual(api.__test.isOverlayOpen(), false, 'BUTTON 焦点下 Esc 仍可关浮层');
  assert.strictEqual(s.rngCounter, rc, '二修走查全程零抽样');
});

// ---- P3k-T6 自动播放 + 倍速（独立 AUTOPLAY_MS 计时器·选项永不自动点·零 rng）----
// 简报 Step1 原样：autoOn 置真后 tick 自推段、置假即停；全程零抽样。
// 假 DOM 无 setInterval ⇒ startAutoTimer 走守卫 no-op，测试直调 tick 证判定核心
// （浏览器接线面与 T5 已证的快进 pacer 同形制，本波另以源码级钉守节拍，见下）。
test('P3k-T6 自动播放：开关置 autoOn 后 tick 自动推进段、遇选项停，零抽样', () => {
  const { c, doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math'] });
  const s = api.state;
  c.Game.scenes.pick = function () { return null; };
  s.week = 2; s.day = 1; s.slot = 0; s.location = 'dorm'; s.courses = []; api.render();
  const rc = s.rngCounter;
  api.__test.setAuto(true);
  api.__test.tick();
  assert.strictEqual(s.slot, 1, '自动应推进一段');
  api.__test.setAuto(false);
  const held = s.slot;
  api.__test.tick();
  assert.strictEqual(s.slot, held, '关自动后 tick 不再自推');
  assert.strictEqual(s.rngCounter, rc, '自动推进不新增抽样');
});

// 设置条「自动」钮 + 状态回显 + T5 deferred 的 .kf-hint 提示条（纯呈现，零写 state）。
test('P3k-T6 自动：设置条有「自动」切换钮，开/关回显与快进/自动提示条随态而变', () => {
  const { doc: ui, api } = mountUI();
  const s = api.state;
  const rc = s.rngCounter;
  assert.ok(dom.findButton(ui, '自动'), '设置面应有自动播放开关');
  assert.strictEqual(dom.findButton(ui, '自动').textContent, '自动：关', '首屏默认关');
  assert.ok(!dom.findNode(ui, '快进/自动中'), '未开快进/自动时不该有提示条');
  api.__test.setAuto(true); api.render();
  assert.strictEqual(dom.findButton(ui, '自动').textContent, '自动：开', '开启回显');
  assert.ok((' ' + dom.findButton(ui, '自动').className + ' ').indexOf(' on ') >= 0, '激活态应挂 .on 类');
  assert.ok(dom.findNode(ui, '快进/自动中'), '自动中应显示 .kf-hint 提示条');
  const shape = JSON.stringify(s);
  api.__test.setAuto(false); api.render();
  assert.strictEqual(dom.findButton(ui, '自动').textContent, '自动：关', '关闭回显');
  assert.ok(!dom.findNode(ui, '快进/自动中'), '关自动后提示条应撤下（不留残影）');
  assert.strictEqual(JSON.stringify(s), shape, '开关与提示条零写 state');
  assert.strictEqual(s.rngCounter, rc, '开关走查零抽样');
});

// 能动性铁钉：自动演到「选项墙」即停手——机器永不代点选项（state 逐字节不变）。
test('P3k-T6 自动：选项永不被机器点——演完台词抵达选项墙后逐拍 state 逐字节不变', () => {
  const { c, doc: ui, api } = mountUI();
  const s = api.state;
  s.courses = []; s.location = 'dorm'; s.week = 2; s.day = 7; s.slot = 3;  // golden 命中 sc-001
  s.flags.ui.speed = 'off';                                               // 整句即出，绕开打字机
  api.render();
  api.__test.setAuto(true);
  dom.findButton(ui, '推进本段').click();                                  // 手动进场（同 T5 钉口径）
  assert.strictEqual(api.__test.getPhase(), 'scene', '前置：应已进入场景相');
  const rc = s.rngCounter;
  let guard = 0;
  while (!c.Game.dialogue.done() && guard++ < 400) api.__test.tick();      // 自动逐句放行
  assert.ok(c.Game.dialogue.done(), '自动应演完全部台词');
  assert.ok(dom.findButton(ui, '恶补到吐'), '演完台词应抵达选项墙（选项已渲染）');
  const shape = JSON.stringify(s);
  for (let i = 0; i < 6; i++) {
    api.__test.tick();                                                     // 选项墙：机器不得伸手
    assert.strictEqual(JSON.stringify(s), shape, '自动永不代点选项（每拍 state 逐字节不变）');
  }
  assert.ok(dom.findButton(ui, '恶补到吐'), '选项钮仍原样在场（未被消耗）');
  assert.strictEqual(s.rngCounter, rc, '选项墙前驻留全程零烧 rng');
  api.__test.setAuto(false);
});

// 接线钉（设计裁定的可验形制）：自动必须用自己的计时器跑可读节拍 cfg.AUTOPLAY_MS，
// 绝不复用 T5 的 33ms 快进表（否则 33ms 一拍，没人读得完）。假 DOM 无计时器 ⇒ 以源码级
// 字面钉守（同 E1 字形钉形制）：句柄独立、间隔取 AUTOPLAY_MS、双起幂等守卫、Ctrl 松开
// 无条件撤快进表（stopPacer()，永不触独立 autoTimer 句柄 ⇒ 自动表不被它误停）。
// T6 修（审查关键项）：旧 `if (!autoOn)` 守卫已废——自动开着时按过 Ctrl，松开若跳停
// 则 33ms pacer 继续跑 ⇒ 自动被拉到 ~30 段/秒糊屏，只能手动关自动才停。
test('P3k-T6 接线：独立 autoTimer 取 cfg.AUTOPLAY_MS，33ms 快进表不被改节拍，Ctrl 松开无条件撤快进表', () => {
  const fs = require('fs');
  const path = require('path');
  const { c } = mountUI();
  const cfg = c.Game.data.config;
  assert.strictEqual(cfg.AUTOPLAY_MS, 900, '自动每段间隔 = 900ms（可读 cadence）');
  assert.notStrictEqual(cfg.AUTOPLAY_MS, cfg.TEXT_TICK_MS, '自动节拍绝不等同快进 33ms 帧间隔');
  const src = fs.readFileSync(path.join(H.ROOT, 'js/ui.js'), 'utf8');
  const css = fs.readFileSync(path.join(H.ROOT, 'styles/ui.css'), 'utf8');
  assert.ok(/var autoTimer = null;/.test(src), 'autoTimer 应是独立于 pacerTimer 的 mount 闭包句柄');
  assert.ok(/autoTimer\s*=\s*root\.setInterval\(\s*tick\s*,\s*cfg\.AUTOPLAY_MS\s*\)/.test(src),
    'startAutoTimer 应以 cfg.AUTOPLAY_MS 把 tick 挂到 autoTimer');
  assert.ok(/if \(autoTimer \|\| !root\.setInterval\) return;/.test(src),
    'startAutoTimer 双起幂等 + 无计时器面（假 DOM/复放）no-op 守卫');
  assert.ok(!/autoTimer\s*=\s*root\.setInterval\([^)]*TEXT_TICK_MS/.test(src),
    '自动表绝不吃 33ms 快进间隔');
  assert.ok(/pacerTimer\s*=\s*root\.setInterval\(\s*tick\s*,\s*cfg\.TEXT_TICK_MS\s*\)/.test(src),
    'T5 快进表仍走 cfg.TEXT_TICK_MS（本波不得改节拍）');
  assert.ok(/skipHeld = false; stopPacer\(\);/.test(src),
    'T6 修：Ctrl keyup 必须无条件 stopPacer()（清 33ms 快进表）');
  assert.ok(!/skipHeld\s*=\s*false;\s*if\s*\(!autoOn\)\s*stopPacer/.test(src),
    '旧 `if (!autoOn)` 守卫必须已废除：自动开着时松开 Ctrl 若跳停 ⇒ pacer  runaway 把自动拉飞');
  assert.ok(!/function stopPacer\([^)]*\)\s*\{[^}]*autoTimer/.test(src) && !/stopPacer\s*=\s*function[^}]*autoTimer/.test(src),
    'stopPacer 从不触碰 autoTimer（句柄独立不变量）：900ms 自动表绝不被 Ctrl 松开撤掉');
  assert.ok(css.indexOf('button.auto.on') >= 0, 'CSS 缺自动钮激活态 button.auto.on');
  assert.ok(/\.kf-hint\s*\{/.test(css), 'CSS 缺快进/自动提示条 .kf-hint（T5 deferred 本波落地）');
});

// T6 修行为钉（审查关键项·玩家可触交互 bug）：自动开着时短暂按住 Ctrl（startPacer
// 挂上 33ms 表），松开 keyup 必须无条件撤表——旧 `if (!autoOn)` 守卫会跳停 ⇒ pacer 续跑，
// 自动以 ~30 段/秒被拉飞。假 DOM 本无 setInterval ⇒ 按 T5 接线钉形制 mount 后 stub
// c.setInterval/c.clearInterval，以 pacerTimer 句柄（stub 返回 999）被 clearInterval
// 记录实参为证；autoTimer 句柄独立（setAuto 只置旗标不起表），900ms 自动不受影响。
test('P3k-T6 修复：自动开着时松开 Ctrl 仍无条件 clearInterval 撤 33ms pacer（句柄 999）', () => {
  const { c, api } = mountUI({ seed: 5, enrolledCourses: ['math'] });
  const s = api.state;
  c.Game.scenes.pick = function () { return null; };
  s.week = 2; s.day = 1; s.slot = 0; s.location = 'dorm'; s.courses = []; api.render();
  // mount 之后才 stub 计时器（同 T5 接线钉形制：假 DOM 本无 setInterval，startPacer 原 no-op）
  let scheduled = 0, cleared = 0, clearedArg = null;
  c.setInterval = function (fn, ms) { scheduled++; return 999; };   // pacerTimer 句柄 = 999
  c.clearInterval = function (h) { cleared++; clearedArg = h; };
  const kd = c.document.listeners.keydown, ku = c.document.listeners.keyup;
  const rc = s.rngCounter;
  api.__test.setAuto(true);                                          // 复现前置：自动开着
  kd[kd.length - 1]({ type: 'keydown', key: 'Control', preventDefault() {} });   // 短暂按住 Ctrl
  assert.strictEqual(scheduled, 1, '前置：Ctrl 按下应调度快进 pacer');
  ku[ku.length - 1]({ type: 'keyup', key: 'Control' });               // 松开
  assert.strictEqual(cleared, 1, '自动开着时松开 Ctrl 也必须 clearInterval（无条件 stopPacer）');
  assert.strictEqual(clearedArg, 999, '撤的正是 pacerTimer 句柄（autoTimer 独立句柄不在此缝）');
  assert.strictEqual(s.rngCounter, rc, '走查全程零抽样');
  api.__test.setAuto(false);
});

// ---- P3k 终检 fix wave（整支复审 4 Important + 小修；A/B/F 三条行为钉）----
// 复审 Imp#1：切标签/Alt-Tab 时 OS 常不再发 keyup ⇒ skipHeld 与 33ms pacer 卡在「按住」态，
// 回来就是失控快进。安全网挂 window blur，**只撤快进面**（autoTimer 是玩家显式点下的「自动」
// 开关，失焦不替玩家关）。mountUI 的假 DOM 没有 root.addEventListener ⇒ 那段注册被存在性守卫
// 整体跳过（这正是「既有 502 钉零扰动」的机制），故本钉按 D2 那批自建 ctx 形制：mount **之前**
// 就把 c.addEventListener/c.setInterval 备好，才验得到安全网真被注册、真撤表。
test('P3k-终检 A：window blur 撤快进旗标与 pacer，但绝不动 autoTimer（自动是用户显式开关）', () => {
  const c = H.makeContext();
  const doc = dom.makeDom();
  c.document = doc; c.localStorage = fakeStore();
  c.localStorage.setItem('ucls:tutorial', 'done');      // 空键会抢跑标题屏，按 D2 自建 ctx 形制避开
  UI_FILES.forEach(f => H.load(c, f));                  // 装载期 boot 无 addEventListener ⇒ 只跑一次真注册
  const on = {};
  c.addEventListener = function (ev, fn) { (on[ev] = on[ev] || []).push(fn); };
  let scheduled = 0, cleared = 0, clearedArg = null;
  c.setInterval = function () { scheduled++; return 900 + scheduled; };   // pacer=901 / auto=902
  c.clearInterval = function (h) { cleared++; clearedArg = h; };
  const s = c.Game.state.createInitialState(5);
  s.flags.ui = { speed: c.Game.data.config.DEFAULT_TEXT_SPEED };
  s.enrolled = true; s.courses = [];                     // 空课表：推进恒走无事件段
  s.week = 2; s.day = 1; s.slot = 0; s.location = 'dorm';
  c.Game.scenes.pick = function () { return null; };
  c.Game.ui.mount(s);
  const api = c.Game.ui;
  assert.ok(on.blur && on.blur.length === 1, 'mount 应向 window 注册一条 blur 安全网');
  const blur = on.blur[on.blur.length - 1];
  const kd = c.document.listeners.keydown, ku = c.document.listeners.keyup;
  const rc = s.rngCounter;
  // ① 按住 Ctrl：快进旗标上、pacer 起（前置）
  kd[kd.length - 1]({ type: 'keydown', key: 'Control', preventDefault() {} });
  assert.strictEqual(scheduled, 1, '前置：Ctrl 应起一把 pacer 计时器');
  api.__test.tick();
  assert.strictEqual(s.slot, 1, '前置：快进态 tick 推进一段');
  // ② 失焦：skipHeld 落旗 + 撤的正是 pacer 句柄
  blur();
  assert.strictEqual(cleared, 1, 'blur 应 clearInterval 撤快进表');
  assert.strictEqual(clearedArg, 901, '撤的正是 pacerTimer 句柄');
  api.__test.tick();
  assert.strictEqual(s.slot, 1, 'blur 后 tick 回 no-op（skipHeld 确被清零，不只撤了表）');
  // ③ 「自动」开着再失焦：900ms 自动表与 autoOn 旗标一律不动（那是玩家的开关）
  ku[ku.length - 1]({ type: 'keyup', key: 'Control' });   // 先按常规摘干净，避免与 ② 的计数纠缠
  assert.strictEqual(cleared, 1, '前置：pacer 已被 ② 的 blur 撤过，keyup 再撤是空操作（幂等）');
  dom.findButton(doc.getElementById('app'), '自动').click();   // 走真接线：toggleAuto → autoOn + startAutoTimer
  assert.strictEqual(scheduled, 2, '「自动」钮应起独立 autoTimer');
  assert.strictEqual(clearedArg, 901, '前置：此前撤过的仍只是 pacer 句柄');
  blur();
  assert.strictEqual(cleared, 1, 'blur 绝不撤 autoTimer（自动是用户显式开关）');
  api.__test.tick();
  assert.strictEqual(s.slot, 2, '失焦后自动照跑（tick 仍推进，autoOn 未被替玩家关掉）');
  assert.strictEqual(s.rngCounter, rc, '失焦安全网走查全程零抽样');
});

// 复审 Imp#2：引导遮罩（.tutorial fixed 层）只挡**鼠标**，旧形制没把它算进推进冻结闸 ⇒
// Space/Enter 与快进/自动的 tick 会在气泡底下把底层段/场景翻掉，讲的与看的两屏分家。
//  tutStep 一并入冻结闸；Escape 分支在闸之前早退（D2 那两条「Esc 弃导」钉口径不破），
//  H/Control 亦不受影响。Space 驱动「点击任意处继续」是后续 nicety，本波明确不越界。
// 二修（窄化）：上闸的判据**不是** tutStep 非空，而是「气泡真在场」（tutVisible()，与
// renderTutorial 的显示分支同源同判据）。tutStep 非空但步相≠当前相＝潜伏步（如 plan 相按完
// 步 6 落步 7 的 scene 锚点），renderTutorial 此时写的是 tutBox.className='tutorial off'——
// 玩家看不见气泡、也没有「Esc 弃导」的可见提示，若照旧冻结就成了 Space/skip/auto 全静默死掉
// 的「按了没反应」缺陷面（正是本 feature set 不许有的东西）。故本钉两幕：可见步必须冻结，
// 潜伏步必须照旧推进。
test('P3k-终检 B：仅「气泡可见」的引导步冻结推进；潜伏步（不可见）绝不死键盘；Esc 弃导解闸后照旧推进', () => {
  const { c, doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math', 'eng'], tut: 'fresh' });
  const s = api.state;
  const key = (k) => {
    const kd = c.document.listeners.keydown || [];
    kd[kd.length - 1](Object.assign({ type: 'keydown', key: k, preventDefault() {} }));
  };
  assert.ok(dom.hasClass(ui, 'tut-bubble'), '前置：引导气泡可见（步 4 属 plan 相＝当前相）');
  assert.strictEqual(c.localStorage._dump['ucls:tutorial'], '4', '前置：plan 相补位落步 4');
  const slot0 = s.slot, rc = s.rngCounter;
  key(' ');
  key('Enter');
  assert.strictEqual(s.slot, slot0, 'B：气泡可见时 Space/Enter 不得翻底层段');
  api.__test.setSkip(true);
  api.__test.tick();
  assert.strictEqual(s.slot, slot0, 'B：气泡可见时快进 tick 亦冻结');
  api.__test.setSkip(false);
  api.__test.setAuto(true);
  api.__test.tick();
  assert.strictEqual(s.slot, slot0, 'B：气泡可见时自动 tick 亦冻结');
  api.__test.setAuto(false);
  assert.strictEqual(s.rngCounter, rc, 'B：冻结走查零抽样');
  // 解闸面（本钉的后半）：Esc 仍可达 ⇒ 弃导后推进键立刻恢复，冻结只随气泡在场，不是一刀切禁键
  key('Escape');
  assert.strictEqual(c.localStorage._dump['ucls:tutorial'], 'off', 'B：Esc→tutQuit 路径不得被新闸吞掉');
  assert.ok(!dom.hasClass(ui, 'tut-bubble'), 'B：弃导后气泡撤除');
  key(' ');
  assert.strictEqual(s.slot, slot0 + 1, 'B：解闸后 Space 照旧推进一段');

  // 第二幕（二修本体）：潜伏步＝tutStep 非空而气泡 off ⇒ 键盘/tick **不得**冻结。
  // 另起一份 ctx（同 D2「off 后重开」那钉的形制），不干扰第一幕的 off 落盘。
  const { c: c2, doc: ui2, api: api2 } = mountUI({ seed: 5, enrolledCourses: ['math', 'eng'], tut: 'fresh' });
  const s2 = api2.state;
  const key2 = (k) => {
    const kd = c2.document.listeners.keydown || [];
    kd[kd.length - 1](Object.assign({ type: 'keydown', key: k, preventDefault() {} }));
  };
  c2.Game.scenes.pick = function () { return null; };   // 无事件段：推进恒为纯段推进，不落 scene 相
  s2.week = 2; s2.day = 1; s2.slot = 0; s2.location = 'dorm'; s2.courses = [];
  api2.render();
  assert.ok(dom.hasClass(ui2, 'tut-bubble'), '前置②：步 4 气泡可见');
  for (let i = 0; i < 3; i++) {                          // 4→5→6→7（步 7 锚点在 scene 相）
    const b = dom.findButton(ui2, '继续');
    assert.ok(b, '前置②：可见步应有「继续」钮（第 ' + (i + 1) + ' 击）');
    b.click();
  }
  assert.strictEqual(c2.localStorage._dump['ucls:tutorial'], '7', '前置②：末次点击把步号推到 7');
  assert.ok(!dom.hasClass(ui2, 'tut-bubble'), '前置②：步 7 在 plan 相只潜伏——renderTutorial 写的是 tutorial off');
  assert.strictEqual(api2.__test.getPhase(), 'plan', '前置②：潜伏幕全程留在 plan 相（判据成立的前提）');
  const slot2 = s2.slot;
  key2(' ');
  assert.strictEqual(s2.slot, slot2 + 1,
    'B二修：潜伏步（无可见气泡）时 Space 必须照常推进段——旧 `tutStep != null` 判据过宽＝死键盘');
  api2.__test.setSkip(true);
  api2.__test.tick();
  assert.strictEqual(s2.slot, slot2 + 2, 'B二修：潜伏步时快进 tick 亦照常推进（不被隐形遮罩冻死）');
  api2.__test.setSkip(false);
});

// 复审小修 F：读档（tryLoadSave）须连同快进/自动的 mount 闭包态与两把计时器一并复位——
// 旧形制只停打字机表，跨读档边界留着 33ms 快进/900ms 自动续命（新档一进门就被拉飞）。
// 同一条另钉 CSS：.scene .next-line 补进 body.ui-hidden 清单（截图模式不留半颗虚线按钮）。
test('P3k-终检 F：读档复位快进/自动旗标与两把表；「下一句」键进 ui-hidden 截图清单', () => {
  const fs = require('fs');
  const path = require('path');
  const { c, doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math'] });
  const s = api.state;
  c.Game.scenes.pick = function () { return null; };
  s.week = 2; s.day = 1; s.slot = 0; s.location = 'dorm'; s.courses = [];
  api.render();
  let scheduled = 0, cleared = 0;
  const clearedArgs = [];
  c.setInterval = function () { scheduled++; return 900 + scheduled; };
  c.clearInterval = function (h) { cleared++; clearedArgs.push(h); };
  // 把两态都挂上：Ctrl 快进（旗标+pacer）+ 点「自动」钮（旗标+autoTimer）
  const kd = c.document.listeners.keydown;
  kd[kd.length - 1]({ type: 'keydown', key: 'Control', preventDefault() {} });
  dom.findButton(ui, '自动').click();
  assert.strictEqual(scheduled, 2, '前置：pacer 与 autoTimer 各起一把');
  assert.strictEqual(dom.findButton(ui, '自动').textContent, '自动：开', '前置：自动回显为开');
  // 落一盘存档，再走 dev「读档」按钮（真读 tryLoadSave 那条路径）
  assert.strictEqual(c.Game.save.save(s), true, '前置：存档应落盘');
  dom.findButton(ui, '结算明细').click();
  dom.findButton(ui, '读档').click();
  assert.strictEqual(cleared, 2, 'F：读档须撤掉快进 pacer 与自动两把计时器');
  assert.ok(clearedArgs.indexOf(901) >= 0 && clearedArgs.indexOf(902) >= 0,
    'F：撤的正是 pacer(901) 与 autoTimer(902) 两个句柄：' + JSON.stringify(clearedArgs));
  const slotAfterLoad = s.slot;
  api.__test.tick();
  assert.strictEqual(s.slot, slotAfterLoad, 'F：读档后 tick 全 no-op（skipHeld/autoOn 旗标已复位）');
  assert.strictEqual(dom.findButton(ui, '自动').textContent, '自动：关',
    'F：读档后「自动」文案随 renderSettings 回同步（不留开了却已关的假回显）');
  assert.ok(!dom.findNode(ui, '快进/自动中'), 'F：读档后提示条应撤下');
  // CSS 面（源码级，同 T6 接线钉形制）：截图模式的外围清单须含舞台上那颗「下一句/补全整句」
  const css = fs.readFileSync(path.join(H.ROOT, 'styles/ui.css'), 'utf8').replace(/\s+/g, ' ');
  const m = /body\.ui-hidden [^{]*\{[^}]*visibility: hidden/.exec(css);
  assert.ok(m, '缺 body.ui-hidden 外围隐藏清单规则');
  ['hud', 'map-grid', 'actions', 'settings', 'advance', 'dev', 'backlog'].forEach(sel =>
    assert.ok(m[0].indexOf('.ui-hidden .' + sel) >= 0, 'ui-hidden 清单丢了 ' + sel));
  assert.ok(m[0].indexOf('.ui-hidden .scene .next-line') >= 0,
    'F：「下一句/补全整句」键须一并藏进截图模式（与 .advance 同为外围推进钮）');
});

test('polish-loop 浮动飘字：数值变动 stat-card 内飘带符号差额（能量降判 bad）·同值重渲不飘·零 rng', () => {
  const { doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math', 'eng'] });
  const s = api.state;
  const floats = () => ui.descendants().filter(n => /(^|\s)float-num(\s|$)/.test(n.className));
  const rc = s.rngCounter;
  s.resources.energy = s.resources.energy - 30;      // 只动一枚，能量降属有害
  api.render();
  const f = floats();
  assert.strictEqual(f.length, 1, '一次能量变动应只飘一条，实得 ' + f.length);
  assert.ok(/(^|\s)bad(\s|$)/.test(f[0].className), '能量下降判 bad(红)：' + f[0].className);
  assert.ok(f[0]._text.indexOf('−') >= 0 && /30/.test(f[0]._text), '负差额 −30：' + f[0]._text);
  api.render();
  assert.strictEqual(floats().length, 0, '值没变同值重渲不应再飘');
  s.resources.money = s.resources.money + 200;       // 金钱涨属有益
  api.render();
  const g = floats();
  assert.strictEqual(g.length, 1, '仅金钱变动飘一条');
  assert.ok(/(^|\s)good(\s|$)/.test(g[0].className), '金钱上涨判 good(绿)：' + g[0].className);
  assert.strictEqual(s.rngCounter, rc, '浮动飘字零抽样（呈现层铁律）');
});

test('polish-loop Quick Menu：快存落独立 quick 键、快读同引用换态、全程零 rng', () => {
  const { c, doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math', 'eng'] });
  const st = api.state; const rc = st.rngCounter;
  assert.ok(dom.findButton(ui, '快存') && dom.findButton(ui, '快读'), '设置条应有「快存」「快读」钮');
  dom.findButton(ui, '快存').click();
  assert.ok(c.localStorage._dump['ucls:save:v1:quick'], '快存须写独立 quick 键');
  assert.strictEqual(st.rngCounter, rc, '快存零抽样');
  st.resources.money = 12345;                          // 存后改活体
  dom.findButton(ui, '快读').click();
  assert.strictEqual(api.state, st, '快读后 state 仍同一引用（P2 集成不变式）');
  assert.strictEqual(st.resources.money,
    JSON.parse(c.localStorage._dump['ucls:save:v1:quick']).state.resources.money,
    '快读把活体 money 回滚到快存快照值（非 12345）');
  assert.notStrictEqual(st.resources.money, 12345, '确已回滚，活体改动被快读覆盖');
  assert.strictEqual(st.rngCounter, rc, '快读零抽样');
});

test('P2 学业页退课：第 1–3 周非必修课可退课，退课后进入 droppedCourses', () => {
  const { doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math', 'phys', 'stats', 'ideolog', 'pe', 'mil', 'eng'] });
  const s = api.state;
  s.enrolled = true; s.week = 2;
  dom.findButton(ui, '手机').click();
  dom.findButton(ui, '学业').click();
  const dropBtn = dom.findButtonExact(ui, '退课');
  assert.ok(dropBtn && !dropBtn.disabled, '第 2 周选修课应有可点击退课按钮');
  dropBtn.click();
  assert.ok(s.droppedCourses.indexOf('eng') >= 0, '退课后 eng 应进入 droppedCourses');
  assert.ok(s.courses.indexOf('eng') < 0, '退课后 eng 应移出 state.courses');
});

test('P2 人物志预约：已结识 NPC 可在人物志发起与取消预约', () => {
  const { doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math'], extraFiles: ['js/appointments.js'] });
  const s = api.state;
  s.npcRelations.npc_lin = { affection: 10, stage: 1, met: true };
  dom.findButton(ui, '手机').click();
  dom.findButton(ui, '关系').click();
  dom.findButtonExact(ui, '约 TA 见面').click();
  dom.findButtonExact(ui, '确认预约').click();
  assert.strictEqual(s.appointments.length, 1, '确认预约后应写入 1 条预约');
  assert.strictEqual(s.appointments[0].status, 'pending');
  dom.findButtonExact(ui, '取消').click();
  assert.strictEqual(s.appointments[0].status, 'cancelled', '点取消应把预约置为 cancelled');
});

test('P2 状态闭环：喝奶茶触发 st_coffee 状态卡', () => {
  const { c } = mountUI({ seed: 5, enrolledCourses: ['math'] });
  const s = c.Game.state.createInitialState(1);
  const r = c.Game.activities.resolve(s, 'bubbletea', 1, 'golden');
  assert.strictEqual(r.ok, true);
  assert.ok(s.statuses.st_coffee > 0, '喝奶茶后应挂上 st_coffee 状态卡');
});

// 导出 UI_FILES 与 mountUI 供其他测试文件复用（P3e-final I-2：audio.test.js 的「生产装载
// 清单 + 外挂 audio.js」行为钉走的是同一份清单，抄第二份必然走样）。cases 注册面不变。
module.exports = { cases, UI_FILES, mountUI };
