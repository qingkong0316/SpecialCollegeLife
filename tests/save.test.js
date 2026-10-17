// tests/save.test.js
'use strict';
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

// 照抄 main.test 的清单(P2 全引擎含 rules/effects/events,刻意不装 data/events/*)
// 并在 main 之前加 save——与 index.html 接线序一致。
function loadSv() {
  const c = H.makeContext();
  ['data/config.js','data/courses.js','data/locations.js','data/activities.js',
   'js/state.js','js/rng.js','js/clock.js','js/content.js','js/schedule.js','js/map.js',
   'js/economy.js','js/fatigue.js','js/activities.js',
   'js/rules.js','js/effects.js','js/events.js',
   'js/save.js','js/main.js'].forEach(f => H.load(c, f));
  return c;
}

function fakeStore() {
  const m = {};
  return { getItem: k => (k in m ? m[k] : null),
           setItem: (k, v) => { m[k] = String(v); },
           removeItem: k => { delete m[k]; },
           _dump: m };
}
test('save: round-trip 等价+版本包裹', () => {
  const c = loadSv(); c.localStorage = fakeStore();
  const s = c.Game.state.createInitialState(3);
  s.resources.money = 1234; s.flags.t = true;
  assert.strictEqual(c.Game.save.save(s), true);
  const raw = JSON.parse(c.localStorage._dump['ucls:save:v1']);
  assert.strictEqual(raw.version, 2);
  const t = c.Game.save.load();
  assert.strictEqual(JSON.stringify(t.resources), JSON.stringify(s.resources));
  assert.strictEqual(t.flags.t, true);
});
test('save: vm 无 localStorage → save 返回 false,load 返回 null(软失败)', () => {
  const c = loadSv();
  assert.strictEqual(c.Game.save.save(c.Game.state.createInitialState(1)), false);
  assert.strictEqual(c.Game.save.load(), null);
  assert.strictEqual(c.Game.save.has(), false);
});
test('save: 版本不符 → null(迁移钩子位)', () => {
  const c = loadSv(); c.localStorage = fakeStore();
  c.localStorage.setItem('ucls:save:v1', JSON.stringify({ version: 99, state: {} }));
  assert.strictEqual(c.Game.save.load(), null);
});
test('save: version:1 旧档拒读不迁移(D-P3a-15：SAVE_VERSION 1→2)', () => {
  const c = loadSv(); c.localStorage = fakeStore();
  c.localStorage.setItem('ucls:save:v1', JSON.stringify({ version: 1, state: { week: 1 } }));
  assert.strictEqual(c.Game.save.load(), null, '旧档必须整单拒绝，load 返回 null');
});
test('save: clear/has 行为', () => {
  const c = loadSv(); c.localStorage = fakeStore();
  const s = c.Game.state.createInitialState(2);
  c.Game.save.save(s);
  assert.strictEqual(c.Game.save.has(), true);
  c.Game.save.clear();
  assert.strictEqual(c.Game.save.has(), false);
});
test('save: 跨周自动存(main.step 挂点)+byte-stable(D-P2-10)', () => {
  const c = loadSv(); c.localStorage = fakeStore();
  const s = c.Game.state.createInitialState(4);
  s.day = 7; s.slot = 3; s.history.push({ category: 'vacant' });
  const rep = {};
  c.Game.main.step(s, rep);                                // 跨周
  const a = c.localStorage._dump['ucls:save:v1'];
  c.Game.main.step(s, rep);                                // 不跨周的下一步
  const b = c.localStorage._dump['ucls:save:v1'];
  assert.ok(a && a.indexOf('"version":2') >= 0);
  assert.ok(b.indexOf('"savedAt"') < 0, '不写时钟,byte-stable');
});
test('save: 决定论——存→读→续跑 20 段 与 不中断跑逐位一致', () => {
  function run(midSave) {
    const c = loadSv(); c.localStorage = fakeStore();
    const s = c.Game.state.createInitialState(11);
    for (var i = 0; i < 10; i++) c.Game.main.step(s, {});
    let live = s;
    if (midSave) { c.Game.save.save(s); live = c.Game.save.load(); }
    for (var j = 0; j < 20; j++) c.Game.main.step(live, {});
    return JSON.stringify(live);
  }
  assert.strictEqual(run(false), run(true));
});

// ---- Task 9 修复环第 1 轮 ----
test('save: setItem 抛错(配额/隐私模式)→ save/auto 返回 false 不抛', () => {
  const c = loadSv();
  const st = fakeStore();
  st.setItem = () => { throw new Error('QuotaExceededError'); };
  c.localStorage = st;
  const s = c.Game.state.createInitialState(3);
  assert.doesNotThrow(() => c.Game.save.save(s));
  assert.strictEqual(c.Game.save.save(s), false);
  assert.strictEqual(c.Game.save.auto(s), false);
});
test('save: getItem 抛读错 → load 返回 null、has 返回 false,不抛', () => {
  const c = loadSv();
  const st = fakeStore();
  st.getItem = () => { throw new Error('SecurityError'); };
  c.localStorage = st;
  assert.strictEqual(c.Game.save.load(), null);
  assert.strictEqual(c.Game.save.has(), false);
});
test('save: byte-stable 真钉——同一 state 连存两次 dump 逐字节全等', () => {
  const c = loadSv(); c.localStorage = fakeStore();
  const s = c.Game.state.createInitialState(5);
  assert.strictEqual(c.Game.save.save(s), true);
  const a = c.localStorage._dump['ucls:save:v1'];
  assert.strictEqual(c.Game.save.save(s), true);
  const b = c.localStorage._dump['ucls:save:v1'];
  assert.strictEqual(a, b, '两次 stringify 必须逐字节一致(无时钟/随机内嵌)');
});
test('save: 源码级契约——save.js 无 Date.now/Math.random/new Date(照 styles.test 风格)', () => {
  const src = fs.readFileSync(path.join(H.ROOT, 'js/save.js'), 'utf8');
  assert.ok(!/Date\.now|Math\.random|new Date/.test(src),
    'save.js 序列化路径不得引用时钟或随机源(D-P2-10 byte-stable 根因)');
});
test('save: 在场+无 localStorage+step 跨周 → 不抛(Task 8 try/catch auto 静默行为钉)', () => {
  const c = loadSv();                                  // 刻意不挂 fakeStore
  const s = c.Game.state.createInitialState(6);
  s.day = 7; s.slot = 3;                               // 黄金段末步:这一步必跨周
  assert.doesNotThrow(() => c.Game.main.step(s, {}));
  assert.strictEqual(s.week, 2);                        // 跨周确实发生了
});

// ---- P3c A1：读档 merge 防御（拒绝面 + 补默认面） ----
function putRaw(c, objOrStr) {
  c.localStorage = fakeStore();
  c.localStorage.setItem('ucls:save:v1',
    typeof objOrStr === 'string' ? objOrStr : JSON.stringify(objOrStr));
}
test('A1: 半档(JSON 截断)→ load null 且 loadWithStatus 报 corrupt', () => {
  const c = loadSv();
  putRaw(c, '{"version":2,"state":{"seed":3,"we');
  assert.strictEqual(c.Game.save.load(), null);
  const r = c.Game.save.loadWithStatus();
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.reason, 'corrupt');
});
test('A1: state 非纯对象(null/42/数组/缺席)→ 整单拒绝 no-state', () => {
  for (const bad of [null, 42, [], undefined]) {
    const c = loadSv();
    putRaw(c, { version: 2, state: bad });
    const r = c.Game.save.loadWithStatus();
    assert.strictEqual(r.ok, false, 'state=' + JSON.stringify(bad) + ' 必须拒绝');
    assert.strictEqual(r.reason, 'no-state');
    assert.strictEqual(c.Game.save.load(), null);
  }
});
test('A1: seed 缺失/非整数 → bad-seed(不可复放档拒绝,不补默认)', () => {
  const c = loadSv();
  putRaw(c, { version: 2, state: { week: 3 } });
  assert.strictEqual(c.Game.save.loadWithStatus().reason, 'bad-seed');
  const c2 = loadSv();
  putRaw(c2, { version: 2, state: { seed: 1.5, week: 3 } });
  assert.strictEqual(c2.Game.save.loadWithStatus().reason, 'bad-seed');
});
test('A1: 版本不符(reason=version)与损坏(reason=corrupt)分路可审计', () => {
  const c = loadSv();
  putRaw(c, { version: 1, state: { seed: 7, week: 1 } });
  assert.strictEqual(c.Game.save.loadWithStatus().reason, 'version');
  putRaw(c, 'not json at all');
  assert.strictEqual(c.Game.save.loadWithStatus().reason, 'corrupt');
});
test('A1: 缺失字段补默认——以档内 seed 的初值深拷贝尾追,在档字段原值保留', () => {
  const c = loadSv();
  const saved = c.Game.state.createInitialState(9);
  saved.week = 5; saved.resources.money = 777;
  const dirty = JSON.parse(JSON.stringify(saved));
  delete dirty.prep; delete dirty.placesSeen; delete dirty.peakStress;
  putRaw(c, { version: 2, state: dirty });
  const t = c.Game.save.load();
  // vm realm 对象与宿主 realm 原型不同源,比较一律走 JSON 面值(照既有 strictEqual/stringify 风格)
  assert.strictEqual(JSON.stringify(t.prep), '{}');
  assert.strictEqual(JSON.stringify(t.placesSeen), '{}');
  assert.strictEqual(t.peakStress, 0);
  assert.strictEqual(t.week, 5, '在档字段不得被初值覆盖');
  assert.strictEqual(t.resources.money, 777);
});
test('A1: 字段形状损坏整单拒绝(顶层与 resources/attrs 子键两级)', () => {
  const mk = (mut) => { const c = loadSv(); const s = c.Game.state.createInitialState(4);
    const d = JSON.parse(JSON.stringify(s)); mut(d); putRaw(c, { version: 2, state: d }); return c; };
  assert.strictEqual(mk(d => { d.courses = 'not-array'; }).Game.save.loadWithStatus().reason,
    'bad-shape:courses');
  assert.strictEqual(mk(d => { d.resources.energy = '100'; }).Game.save.loadWithStatus().reason,
    'bad-shape:resources.energy');
  assert.strictEqual(mk(d => { d.attrs.stress = null; }).Game.save.loadWithStatus().reason,
    'bad-shape:attrs.stress');
  assert.strictEqual(mk(d => { d.resources = [1, 2]; }).Game.save.loadWithStatus().reason,
    'bad-shape:resources');
});
test('A1: 完好档 merge 恒等——load 后 stringify 与落盘 state 逐字节一致(复放面零扰动)', () => {
  const c = loadSv();
  c.localStorage = fakeStore();
  const s = c.Game.state.createInitialState(11);
  s.flags.t = true; s.prep.cs = 30; s.resources.money = 999;
  c.Game.save.save(s);
  const diskState = JSON.parse(c.localStorage._dump['ucls:save:v1']).state;
  const t = c.Game.save.load();
  assert.strictEqual(JSON.stringify(t), JSON.stringify(diskState));
});
test('A1: 未知额外字段保留(向前兼容,不静默吞键)', () => {
  const c = loadSv();
  const s = c.Game.state.createInitialState(6);
  s.canaryP3c = { keep: true };
  putRaw(c, { version: 2, state: s });
  const t = c.Game.save.load();
  assert.strictEqual(JSON.stringify(t.canaryP3c), '{"keep":true}');
});
test('A1: 补默认后续跑=不中断逐字节一致(缺 prep/placesSeen 档,复放铁律)', () => {
  function run(dropFields) {
    const c = loadSv();
    c.localStorage = fakeStore();
    const s = c.Game.state.createInitialState(11);
    for (var i = 0; i < 10; i++) c.Game.main.step(s, {});
    let live = s;
    if (dropFields) {
      c.Game.save.save(s);
      const disk = JSON.parse(c.localStorage._dump['ucls:save:v1']);
      delete disk.state.prep; delete disk.state.placesSeen; delete disk.state.weekAmbientCount;
      c.localStorage.setItem('ucls:save:v1', JSON.stringify(disk));
      live = c.Game.save.load();
    }
    for (var j = 0; j < 20; j++) c.Game.main.step(live, {});
    return JSON.stringify(live);
  }
  // 补默认把缺键尾追(键序≠原键序),但值与复放语义必须全等——规范化键序后逐字节比。
  function canon(s) {
    return JSON.stringify(JSON.parse(s), function (k, v) {
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        var o = {}; Object.keys(v).sort().forEach(function (kk) { o[kk] = v[kk]; }); return o;
      }
      return v;
    });
  }
  assert.strictEqual(canon(run(false)), canon(run(true)));
  assert.strictEqual(run(false), run(false), '同 seed 不中断复放自身逐字节稳定');
});
test('A1: state 模块缺席(旧 vm 清单)→ 拒绝而非抛,load null', () => {
  const c = H.makeContext();
  ['data/config.js', 'js/save.js'].forEach(f => H.load(c, f));
  c.localStorage = fakeStore();
  c.localStorage.setItem('ucls:save:v1', JSON.stringify({ version: 2, state: { seed: 1 } }));
  assert.doesNotThrow(() => c.Game.save.load());
  assert.strictEqual(c.Game.save.loadWithStatus().reason, 'no-state-module');
});

// ---- P3k-T4：存档迁移缝（版本区间闸门 + 逐级 MIGRATIONS） ----
test('P3k-T4 存档缝：version 高于当前→拒 version-future', () => {
  const c = loadSv(); putRaw(c, { version: 999, state: { seed: 1 } });
  assert.strictEqual(c.Game.save.loadWithStatus().reason, 'version-future');
});
test('P3k-T4 存档缝：version 低于下限→仍拒 version（保住旧 v1 整单拒读钉）', () => {
  const c = loadSv(); putRaw(c, { version: 1, state: { seed: 1, week: 1 } });
  assert.strictEqual(c.Game.save.loadWithStatus().reason, 'version');
});
test('P3k-T4 迁移链：注册 v2→v3 upgrader，v2 档被逐级升到当前并补默认后读入', () => {
  const c = loadSv();
  const base = c.Game.state.createInitialState(8);
  c.Game.data.config.SAVE_VERSION = 3;                 // 假装发版把 schema 抬到 3
  c.Game.save.MIGRATIONS[2] = function (obj) {         // 2→3：改名一个字段
    obj.state.migrated = true; obj.version = 3; return obj;
  };
  putRaw(c, { version: 2, state: base });
  const t = c.Game.save.load();
  assert.strictEqual(t.migrated, true, '迁移函数应在补默认之前跑');
  assert.strictEqual(t.seed, 8);
});
test('P3k-T4 修复环：MIGRATIONS upgrader 抛错→load 永不抛，拒读 bad-migration', () => {
  const c = loadSv();
  const base = c.Game.state.createInitialState(8);
  c.Game.data.config.SAVE_VERSION = 3;                  // 抬版本让 v2 档进链
  c.Game.save.MIGRATIONS[2] = function () { throw new Error('boom'); };
  putRaw(c, { version: 2, state: base });
  assert.doesNotThrow(() => c.Game.save.loadWithStatus());
  assert.doesNotThrow(() => c.Game.save.load());
  assert.strictEqual(c.Game.save.loadWithStatus().reason, 'bad-migration');
  assert.strictEqual(c.Game.save.load(), null);
});
// P3k 终检 C（复审 Imp#3）的行为钉（上一波想加而 save.test.js 未在授权清单内，故留下一波）。
// 缺陷面：旧形制 try 只包 upgrader 调用本身，「obj.version = v + 1」在 try 之外 ⇒ upgrader 返回
// **真值非对象**（`M[v](obj) || obj` 里的 `|| obj` 只兜 falsy，字符串/数字照单全收）时，给原始
// 值挂 .version 即抛 TypeError 并直逸出 sanitize → load 抛穿，破本文件头条「load 永不抛」契约。
// 契约注释（js/save.js:8、:120-121）已把这条写明，本钉是它唯一的常设守卫（MIGRATIONS 今日为空，
// 属未来发版的防御面，正是必须钉住的那类「今天不可达、改天静默炸」）。
test('P3k-终检 C 行为钉：MIGRATIONS upgrader 返回真值非对象→load 永不抛，整单拒读 bad-migration', () => {
  const c = loadSv();
  const base = c.Game.state.createInitialState(8);
  c.Game.data.config.SAVE_VERSION = 3;                  // 抬版本让 v2 档进链（同上一钉）
  c.Game.save.MIGRATIONS[2] = function () { return 'nope'; };   // 真值、非对象：旧形制在此炸 TypeError
  putRaw(c, { version: 2, state: base });
  assert.doesNotThrow(() => c.Game.save.loadWithStatus(),
    'C：upgrader 返真值非对象也不得逸出 loadWithStatus（obj.version=v+1 须在 try 内）');
  assert.doesNotThrow(() => c.Game.save.load(), 'C：load 永不抛是 js/save.js 头条契约');
  assert.strictEqual(c.Game.save.loadWithStatus().reason, 'bad-migration');
  assert.strictEqual(c.Game.save.load(), null, 'C：奇形 upgrader 的档整单拒读，不返回半成品状态');
});

test('polish-loop quick save：独立 quick 槽往返，不覆写主存档键（byte-stable 同守）', () => {
  const c = loadSv(); c.localStorage = fakeStore();
  const s = c.Game.state.createInitialState(7);
  s.resources.money = 4321;
  c.Game.save.save(s);
  c.Game.save.quickSave(s);
  const dump = c.localStorage._dump;
  assert.ok(dump['ucls:save:v1'] && dump['ucls:save:v1:quick'], '主档与快存两键独立共存');
  assert.strictEqual(c.Game.save.quickLoad().resources.money, 4321, '快存往返保数值');
  assert.ok(dump['ucls:save:v1:quick'].indexOf('"savedAt"') < 0, 'quick 档也无时钟字段');
  s.resources.money = 999; c.Game.save.save(s);        // 更新主档
  assert.strictEqual(c.Game.save.quickLoad().resources.money, 4321, '主存更新不动 quick 槽');
  c.Game.save.quickClear();
  assert.strictEqual(c.Game.save.quickHas(), false, 'quickClear 后无快存');
  assert.strictEqual(c.Game.save.has(), true, 'quickClear 绝不碰主档');
});

module.exports = { cases };
