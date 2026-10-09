# P2 引擎层实现计划（rules / effects / events / save / checker）

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 交付事件引擎四件套 + checker，把 P1b scenes 桩换成真引擎，UI 与既有断言面零改动。

**Architecture:** 纯前端 IIFE 模块挂 `Game.*`；rules 白名单求值 → effects 原子应用 → events 三层抽取（queue > main/scripted > npc > ambient 加权）→ scenes 薄委托 → main.step 治理挂点；save 用 localStorage 版本键；checker 逻辑全在 js/checker.js，HTML 只是壳。

**Tech Stack:** 无依赖 JS（ES5）、Node `vm` 测试沙箱（`node tests/run.js`，禁止改 run.js/harness.js）。

**Spec:** `docs/superpowers/specs/2026-10-10-univ-life-p2-engine-design.md`（D-P2-1…13 裁定）+ 总纲 §6/§12/§13。

## Global Constraints

- 无 npm/build/TS/fetch/server；内容全部 `.js` IIFE；`file://` 双击可玩。
- 引擎/内容分离：可调常数只进 `data/config.js`。
- state 纯 JSON 可序列化（新增字段全是字面量）；种子 RNG 决定论：同 seed 同操作 → 逐位一致。
- `rules` 不做表达式求值器（§6.2），运算符白名单 `>= <= < > ==`。
- 旧三原子语义逐字保留：money 下限 0；energy 夹 `[0, fatigue.energyCap(state)]`；fatigue 不设上限（D-P2-4）；stress 夹 `[0,100]`。
- `reply.lines` 2–5 行硬校验留在 scenes.applyChoice（抛错在一切变更之前）。
- 测试跨 realm 禁裸 deepStrictEqual（host 侧 JSON 化或纯标量）。
- P0 504 段回归、headless money=1684、personas、ui-smoke、e2e 断言面永不破坏；e2e/scenes.test/ui-smoke 的 loadGame 清单允许机械追加新模块文件（D-P2-13）。
- 每任务只 commit 不 push（控制器审后推）。当前基线 137 passed / 0 failed。

---

### Task 1: config 常数 + state 扩展字段

**Files:**
- Modify: `data/config.js`
- Modify: `js/state.js`
- Modify: `tests/state.test.js`（追加断言）

**Interfaces:**
- Produces: `config.AMBIENT_WEEK_CAP=6, AMBIENT_COOLDOWN=8, ATTR_CAP=[0,10], AFFECTION_CAP=[0,100], SAVE_KEY='ucls:save:v1', SAVE_VERSION=1`；state 新字段 `eventQueue, recentEvents, weekAmbientCount, weekAcademicLoad, examWindow, rngCounter, lastReturnHour`。

- [ ] **Step 1: 追加失败测试**

`tests/state.test.js` 在 `module.exports` 前追加（沿用该文件既有装载与 test 注册方式）：

```js
test('state: P2 事件引擎字段存在且为纯 JSON 默认值', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(7);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(s.eventQueue)), []);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(s.recentEvents)), []);
  assert.strictEqual(s.weekAmbientCount, 0);
  assert.strictEqual(s.weekAcademicLoad, 0);
  assert.strictEqual(s.examWindow, 0);
  assert.strictEqual(s.rngCounter, 0);
  assert.strictEqual(s.lastReturnHour, -1);
});

test('config: P2 常数就位', () => {
  const c = loadGame(); const cfg = c.Game.data.config;
  assert.strictEqual(cfg.AMBIENT_WEEK_CAP, 6);
  assert.strictEqual(cfg.AMBIENT_COOLDOWN, 8);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(cfg.ATTR_CAP)), [0, 10]);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(cfg.AFFECTION_CAP)), [0, 100]);
  assert.strictEqual(cfg.SAVE_KEY, 'ucls:save:v1');
  assert.strictEqual(cfg.SAVE_VERSION, 1);
});
```

注意：`loadGame()` 指该测试文件顶部的既有装载函数（若名字不同，沿用它实际的名字——先读文件）。

- [ ] **Step 2: 跑到红，再实现**

`data/config.js` 在 `HARDNESS_SLOTS` 行前追加：

```js
    AMBIENT_WEEK_CAP: 6,
    AMBIENT_COOLDOWN: 8,
    ATTR_CAP: [0, 10],
    AFFECTION_CAP: [0, 100],
    SAVE_KEY: 'ucls:save:v1',
    SAVE_VERSION: 1,
```

`js/state.js` 在 `appointments: []` 前追加：

```js
      eventQueue: [],
      recentEvents: [],
      weekAmbientCount: 0,
      weekAcademicLoad: 0,
      examWindow: 0,
      rngCounter: 0,
      lastReturnHour: -1,
```

- [ ] **Step 3: `node tests/run.js` 全绿（139/0）+ commit**

```bash
git add data/config.js js/state.js tests/state.test.js
git commit -m "feat(P2): config 治理常数 + state 事件引擎七字段(纯 JSON,D-P2-4/7)"
```

---

### Task 2: js/rules.js — when 白名单求值

**Files:**
- Create: `js/rules.js`
- Create: `tests/rules.test.js`

**Interfaces:**
- Consumes: 仅 state 字段与传入 slotName。
- Produces: `Game.rules.evalWhen(when, state, slotName) → { ok: boolean, reasons: string[] }`。`when` 各字段全部可选；无 `when` → ok。

- [ ] **Step 1: 写失败测试**

Create `tests/rules.test.js`（装载清单抄 events-e2e 的 loadGame，另加 `js/rules.js`——只装到 rules 即可：config/state/rules）：

```js
// tests/rules.test.js
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }
function loadRules() {
  const c = H.makeContext();
  ['data/config.js','js/state.js','js/rules.js'].forEach(f => H.load(c, f));
  return c;
}
function st(c) { return c.Game.state.createInitialState(1); }

test('rules: 空 when 恒真', () => {
  const c = loadRules();
  const r = c.Game.rules.evalWhen(undefined, st(c), 'golden');
  assert.strictEqual(r.ok, true); assert.strictEqual(r.reasons.length, 0);
});
test('rules: week 区间', () => {
  const c = loadRules(); const s = st(c); s.week = 10;
  assert.strictEqual(c.Game.rules.evalWhen({week:[2,9]}, s, 'golden').ok, false);
  assert.strictEqual(c.Game.rules.evalWhen({week:[2,10]}, s, 'golden').ok, true);
});
test('rules: slot 与 location 集合成员', () => {
  const c = loadRules(); const s = st(c); s.location = 'lib';
  assert.strictEqual(c.Game.rules.evalWhen({slot:['golden'],location:'lib'}, s, 'midday').ok, false);
  assert.strictEqual(c.Game.rules.evalWhen({slot:['golden','midday'],location:['lib','dorm']}, s, 'midday').ok, true);
  assert.strictEqual(c.Game.rules.evalWhen({location:'dorm'}, s, 'midday').ok, false);
});
test('rules: attrs 读 resources 与 attrs，五种比较符', () => {
  const c = loadRules(); const s = st(c);
  s.resources.money = 500; s.attrs.stress = 40;
  assert.strictEqual(c.Game.rules.evalWhen({attrs:{money:'<=600'}}, s, 'golden').ok, true);
  assert.strictEqual(c.Game.rules.evalWhen({attrs:{money:'<600'}}, s, 'golden').ok, true);
  assert.strictEqual(c.Game.rules.evalWhen({attrs:{stress:'>=40'}}, s, 'golden').ok, true);
  assert.strictEqual(c.Game.rules.evalWhen({attrs:{stress:'>40'}}, s, 'golden').ok, false);
  assert.strictEqual(c.Game.rules.evalWhen({attrs:{stress:'==40'}}, s, 'golden').ok, true);
});
test('rules: attrs 未知键或不合法表达式 → 不触', () => {
  const c = loadRules(); const s = st(c);
  assert.strictEqual(c.Game.rules.evalWhen({attrs:{hp:'>=1'}}, s, 'golden').ok, false);
  assert.strictEqual(c.Game.rules.evalWhen({attrs:{money:'>= 2 || alert(1)'}}, s, 'golden').ok, false);
});
test('rules: flags 存在性与取反', () => {
  const c = loadRules(); const s = st(c); s.flags.seen = true;
  assert.strictEqual(c.Game.rules.evalWhen({flags:{seen:true}}, s, 'golden').ok, true);
  assert.strictEqual(c.Game.rules.evalWhen({flags:{'!seen':true}}, s, 'golden').ok, false);
  assert.strictEqual(c.Game.rules.evalWhen({flags:{'!met_li':true}}, s, 'golden').ok, true);
});
test('rules: npc affection 缺关系按 0', () => {
  const c = loadRules(); const s = st(c);
  assert.strictEqual(c.Game.rules.evalWhen({npc:{li:{affection:'>=30'}}}, s, 'golden').ok, false);
  s.npcRelations.li = { affection: 35, stage: 2 };
  assert.strictEqual(c.Game.rules.evalWhen({npc:{li:{affection:'>=30'}}}, s, 'golden').ok, true);
});
test('rules: returnHour 通道（lastReturnHour 缺省 -1）', () => {
  const c = loadRules(); const s = st(c);
  assert.strictEqual(c.Game.rules.evalWhen({returnHour:'>=2'}, s, 'golden').ok, false);
  s.lastReturnHour = 3;
  assert.strictEqual(c.Game.rules.evalWhen({returnHour:'>=2'}, s, 'golden').ok, true);
});
test('rules: 未知字段 → 不触并记 reason', () => {
  const c = loadRules(); const s = st(c);
  const r = c.Game.rules.evalWhen({moon:'full'}, s, 'golden');
  assert.strictEqual(r.ok, false);
  assert.ok(r.reasons.join('|').indexOf('moon') >= 0, 'reason 应含字段名');
});
test('rules: reasons 逐条给“为什么没触发”', () => {
  const c = loadRules(); const s = st(c); s.week = 12;
  const r = c.Game.rules.evalWhen({week:[2,9], slot:['golden']}, s, 'morning');
  assert.strictEqual(r.ok, false);
  const j = r.reasons.join('|');
  assert.ok(j.indexOf('week') >= 0 && j.indexOf('slot') >= 0, j);
});
test('rules: once/weight 字段被忽略不判', () => {
  const c = loadRules(); const s = st(c);
  assert.strictEqual(c.Game.rules.evalWhen({once:true, weight:5}, s, 'golden').ok, true);
});
module.exports = { cases };
```

- [ ] **Step 2: 实现 js/rules.js**

```js
// js/rules.js
(function (root) {
  'use strict';
  function boot() {
    var G = root.Game;
    var CMP = /^(>=|<=|<|>|==)(-?\d+)$/;
    var KNOWN = { week:1, slot:1, location:1, attrs:1, flags:1,
                  npc:1, returnHour:1, once:1, weight:1 };
    function cmp(op, lhs, rhs) {
      if (op === '>=') return lhs >= rhs;
      if (op === '<=') return lhs <= rhs;
      if (op === '<')  return lhs < rhs;
      if (op === '>')  return lhs > rhs;
      return lhs === rhs;
    }
    function numOf(state, key) {
      if (key in state.resources) return state.resources[key];
      if (key in state.attrs) return state.attrs[key];
      return undefined;
    }
    function inSet(v, set) {
      return Array.isArray(set) ? set.indexOf(v) >= 0 : v === set;
    }
    function evalWhen(when, state, slotName) {
      var reasons = [];
      if (!when) return { ok: true, reasons: reasons };
      Object.keys(when).forEach(function (k) {
        if (!KNOWN[k]) reasons.push('unknown field ' + k);
      });
      if (when.week && !(state.week >= when.week[0] && state.week <= when.week[1]))
        reasons.push('week=' + state.week + ' not in ' + when.week[0] + '-' + when.week[1]);
      if (when.slot && !inSet(slotName, when.slot))
        reasons.push('slot=' + slotName + ' not in ' + when.slot.join(','));
      if (when.location && !inSet(state.location, when.location))
        reasons.push('location=' + state.location);
      if (when.attrs) Object.keys(when.attrs).forEach(function (key) {
        var m = CMP.exec(when.attrs[key]);
        var v = numOf(state, key);
        if (!m || v === undefined) { reasons.push('attrs.' + key + ' bad expr or missing'); return; }
        if (!cmp(m[1], v, +m[2]))
          reasons.push('attrs.' + key + '=' + v + ' !' + m[1] + m[2]);
      });
      if (when.flags) Object.keys(when.flags).forEach(function (key) {
        if (key.charAt(0) === '!') {
          if (state.flags[key.slice(1)]) reasons.push('flag ' + key.slice(1) + ' set');
        } else if (!state.flags[key]) reasons.push('flag ' + key + ' unset');
      });
      if (when.npc) Object.keys(when.npc).forEach(function (id) {
        var rel = state.npcRelations[id] || {};
        var a = rel.affection || 0;
        Object.keys(when.npc[id]).forEach(function (field) {
          var m = CMP.exec(when.npc[id][field]);
          if (!m) { reasons.push('npc ' + id + ' bad expr'); return; }
          var lhs = field === 'affection' ? a : (rel[field] || 0);
          if (!cmp(m[1], lhs, +m[2])) reasons.push('npc ' + id + ' ' + field + '=' + lhs);
        });
      });
      if (when.returnHour) {
        var m = CMP.exec(when.returnHour);
        var hr = state.lastReturnHour;
        if (!m || hr === undefined || hr < 0 || !cmp(m[1], hr, +m[2]))
          reasons.push('returnHour=' + hr + ' !' + (when.returnHour || '?'));
      }
      return { ok: reasons.length === 0, reasons: reasons };
    }
    G.rules = { evalWhen: evalWhen };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
```

- [ ] **Step 3: 全绿（139+12=151/0）+ commit**

```bash
git add js/rules.js tests/rules.test.js
git commit -m "feat(P2): rules.when 白名单求值(逐条件 reasons,无表达式引擎)"
```

---

### Task 3: js/effects.js — 原子全集（旧三原子逐字兼容）

**Files:**
- Create: `js/effects.js`
- Create: `tests/effects.test.js`

**Interfaces:**
- Consumes: `G.fatigue.energyCap(state)`、`G.data.config` 夹逼常数。
- Produces: `Game.effects.apply(state, atoms)`；原子名：`addResource:[k,d] / addStress:d / flag:key(别名) / setFlag:key / addAttr:[k,d] / setAttr:[k,v] / addAffection:[id,d] / queueEvent:id / revealNpc:id / endGame:reason`。未知原子名 → `Error('unknown effect atom')`；addResource 未知资源 → `Error('unknown resource')`。**Task 6 前 scenes 不改用本模块**（各走各的，语义测试保持同步）。

- [ ] **Step 1: 写失败测试**

Create `tests/effects.test.js`——装载清单抄 `tests/scenes.test.js` 顶部（config/fatigue/state/effects 即可，含 `js/fatigue.js`；先读该文件确认路径名），断言如下：

```js
test('effects: 旧三原子语义与 scenes 桩一致(money 下限/energy 夹 cap/fatigue 不夹/stress 0-100)', () => {
  const c = loadFx(); const s = c.Game.state.createInitialState(1);
  s.resources.money = 5;
  c.Game.effects.apply(s, [{addResource:['money', -50]}]);
  assert.strictEqual(s.resources.money, 0);
  s.resources.fatigue = 60;                        // cap = 100-30=70
  s.resources.energy = 65;
  c.Game.effects.apply(s, [{addResource:['energy', 20]}]);
  assert.strictEqual(s.resources.energy, 70);
  c.Game.effects.apply(s, [{addResource:['fatigue', 100]}]);
  assert.strictEqual(s.resources.fatigue, 160);    // 不设上限(D-P2-4)
  s.attrs.stress = 99;
  c.Game.effects.apply(s, [{addStress: 5}, {addStress: -200}]);
  assert.strictEqual(s.attrs.stress, 0);
  c.Game.effects.apply(s, [{flag: 'x'}]);
  assert.strictEqual(s.flags.x, true);
});
test('effects: addAttr/setAttr 夹 ATTR_CAP', () => {
  const c = loadFx(); const s = c.Game.state.createInitialState(1);
  c.Game.effects.apply(s, [{addAttr:['academic', 12]}]);
  assert.strictEqual(s.attrs.academic, 10);
  c.Game.effects.apply(s, [{setAttr:['selfreliance', -3]}]);
  assert.strictEqual(s.attrs.selfreliance, 0);
  c.Game.effects.apply(s, [{setAttr:['network', 7]}]);
  assert.strictEqual(s.attrs.network, 7);
});
test('effects: addAffection 建关系并夹 0-100，不动 stage', () => {
  const c = loadFx(); const s = c.Game.state.createInitialState(1);
  c.Game.effects.apply(s, [{addAffection:['li', 12]}]);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(s.npcRelations.li)), {affection: 12, stage: 0});
  c.Game.effects.apply(s, [{addAffection:['li', -999]}]);
  assert.strictEqual(s.npcRelations.li.affection, 0);
  s.npcRelations.wang = {affection: 5, stage: 3};
  c.Game.effects.apply(s, [{addAffection:['wang', 1]}]);
  assert.strictEqual(s.npcRelations.wang.stage, 3);
});
test('effects: queueEvent 入队 / revealNpc 置 met', () => {
  const c = loadFx(); const s = c.Game.state.createInitialState(1);
  c.Game.effects.apply(s, [{queueEvent: 'mn-002'}]);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(s.eventQueue)), ['mn-002']);
  c.Game.effects.apply(s, [{revealNpc: 'zhao'}]);
  assert.strictEqual(s.npcRelations.zhao.met, true);
});
test('effects: endGame 只置位(D-P2-6)', () => {
  const c = loadFx(); const s = c.Game.state.createInitialState(1);
  c.Game.effects.apply(s, [{endGame: 'expelled'}]);
  assert.strictEqual(s.ended, true);
  assert.strictEqual(s.endReason, 'expelled');
});
test('effects: 未知原子名与未知资源都抛', () => {
  const c = loadFx(); const s = c.Game.state.createInitialState(1);
  assert.throws(() => c.Game.effects.apply(s, [{fireball: 1}]), /unknown effect atom/);
  assert.throws(() => c.Game.effects.apply(s, [{addResource:['hp', 1]}]), /unknown resource/);
});
```

（`loadFx()` = 该测试文件顶部的装载函数名，实现者自定并在文件内一致。）

- [ ] **Step 2: 实现 js/effects.js**

```js
// js/effects.js
(function (root) {
  'use strict';
  function boot() {
    var G = root.Game;
    function cfg() { return G.data.config; }
    function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
    function rel(state, id) {
      if (!state.npcRelations[id]) state.npcRelations[id] = { affection: 0, stage: 0 };
      return state.npcRelations[id];
    }
    function apply(state, atoms) {
      (atoms || []).forEach(function (a) {
        if (a.addResource) {
          var k = a.addResource[0], d = a.addResource[1];
          if (!(k in state.resources)) throw new Error('unknown resource: ' + k);
          var v = state.resources[k] + d;
          if (k === 'money') state.resources.money = Math.max(0, v);
          else if (k === 'energy')
            state.resources.energy = clamp(v, 0, G.fatigue.energyCap(state));
          else state.resources.fatigue = v;                 // D-P2-4 不设上限
        } else if (a.addStress !== undefined) {
          state.attrs.stress = clamp(state.attrs.stress + a.addStress, 0, 100);
        } else if (a.flag) {
          state.flags[a.flag] = true;
        } else if (a.setFlag) {
          state.flags[a.setFlag] = true;
        } else if (a.addAttr) {
          var cap = cfg().ATTR_CAP;
          var ak = a.addAttr[0];
          state.attrs[ak] = clamp((state.attrs[ak] || 0) + a.addAttr[1], cap[0], cap[1]);
        } else if (a.setAttr) {
          var cap2 = cfg().ATTR_CAP;
          state.attrs[a.setAttr[0]] = clamp(a.setAttr[1], cap2[0], cap2[1]);
        } else if (a.addAffection) {
          var fc = cfg().AFFECTION_CAP;
          var r = rel(state, a.addAffection[0]);
          r.affection = clamp(r.affection + a.addAffection[1], fc[0], fc[1]);
        } else if (a.queueEvent) {
          state.eventQueue.push(a.queueEvent);
        } else if (a.revealNpc) {
          rel(state, a.revealNpc).met = true;
        } else if (a.endGame) {
          state.ended = true;
          state.endReason = a.endGame;
        } else {
          throw new Error('unknown effect atom');
        }
      });
    }
    G.effects = { apply: apply };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
```

- [ ] **Step 3: 全绿 + commit**

```bash
git add js/effects.js tests/effects.test.js
git commit -m "feat(P2): effects 原子全集(旧三原子逐字兼容+affection/queue/reveal/endGame)"
```

---

### Task 4: js/events.js — 分层通道（queue > main/scripted > npc）+ 治理

**Files:**
- Create: `js/events.js`
- Create: `tests/events.test.js`

**Interfaces:**
- Consumes: `G.rules.evalWhen`、`G.data.scripted / G.data.eventsMain / G.data.ambient`（惰性 getter，支持测试热替换）、state 治理字段。
- Produces: `Game.events = { pool, pickFor, onSettle, onWeekEnd, eligible }`；本任务 ambient 只做“合格集非空即按数组序返回第一个”（Task 5 换加权）。
- 事件形制：`{ id, layer:'main'|'npc'|'ambient'|'scripted', when:{…}, once?, weight?, source?, scene, choices }`。`once` 消费判 `consumedEvents`；ambient 一律视为 once（不重复）。

- [ ] **Step 1: 写失败测试**

Create `tests/events.test.js`——装载：`data/config.js, js/state.js, js/rules.js, js/events.js`（`loadEv()`）；测试内构造事件对象注入 `c.Game.data.eventsMain = [...]` 等。

```js
test('events: 优先级 queue > main > npc', () => {
  const c = loadEv(); const s = c.Game.state.createInitialState(1);
  c.Game.data.eventsMain = [{id:'m1', layer:'main', when:{}, once:true,
                             scene:{lines:['a','b']}, choices:[]}];
  c.Game.data.ambient = [];
  s.eventQueue = ['q9'];
  c.Game.data.eventsMain.push({id:'q9', layer:'main', when:{week:[99,99]}, once:true,
                               scene:{lines:['q']}, choices:[]});
  const ev = c.Game.events.pickFor(s, 'golden');
  assert.strictEqual(ev.id, 'q9');                     // queue 头优先，且不再判 when(D-P2 队列=已解锁)
  s.eventQueue = [];
  assert.strictEqual(c.Game.events.pickFor(s, 'golden').id, 'm1');
});
test('events: scripted 层并入 main 优先级,数组序先到先得', () => {
  const c = loadEv(); const s = c.Game.state.createInitialState(1);
  c.Game.data.scripted = [
    {id:'sc-a', layer:'scripted', when:{slot:['morning']}, once:true, scene:{lines:['x']}, choices:[]},
    {id:'sc-b', layer:'scripted', when:{slot:['golden']}, once:true, scene:{lines:['y']}, choices:[]}];
  assert.strictEqual(c.Game.events.pickFor(s, 'golden').id, 'sc-b');
  assert.strictEqual(c.Game.events.pickFor(s, 'morning').id, 'sc-a');
});
test('events: npc 层在 main 之后 ambient 之前', () => {
  const c = loadEv(); const s = c.Game.state.createInitialState(1);
  c.Game.data.eventsMain = [{id:'m', layer:'main', when:{}, once:true, scene:{lines:['a']}, choices:[]}];
  c.Game.data.ambient = [];
  assert.strictEqual(c.Game.events.pickFor(s, 'golden').id, 'm');
  c.Game.data.eventsMain = [];
  c.Game.data.ambient = [{id:'amb1', layer:'ambient', when:{}, scene:{lines:['a']}, choices:[]}];
  assert.strictEqual(c.Game.events.pickFor(s, 'golden').id, 'amb1');
});
test('events: once 消费后不再抽;非 once 可复抽', () => {
  const c = loadEv(); const s = c.Game.state.createInitialState(1);
  c.Game.data.scripted = [{id:'sc-c', layer:'scripted', when:{}, once:true, scene:{lines:['a']}, choices:[]}];
  assert.ok(c.Game.events.pickFor(s, 'golden'));
  s.consumedEvents.push('sc-c');
  assert.strictEqual(c.Game.events.pickFor(s, 'golden'), null);
});
test('events: onSettle 对 ambient 计冷却与周计数(main 层不计)', () => {
  const c = loadEv(); const s = c.Game.state.createInitialState(1);
  const amb = {id:'ambx', layer:'ambient', when:{}, scene:{lines:['a']}, choices:[]};
  c.Game.events.onSettle(s, {}, amb);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(s.recentEvents)), ['ambx']);
  assert.strictEqual(s.weekAmbientCount, 1);
  const mn = {id:'mnx', layer:'main', when:{}, once:true, scene:{lines:['a']}, choices:[]};
  c.Game.events.onSettle(s, {}, mn);
  assert.strictEqual(s.weekAmbientCount, 1);
  assert.strictEqual(s.recentEvents.length, 1);
});
test('events: recentEvents 环形 ≤ AMBIENT_COOLDOWN，冷却中不再抽', () => {
  const c = loadEv(); const s = c.Game.state.createInitialState(1);
  c.Game.data.ambient = [0,1,2,3,4,5,6,7,8].map(i =>
    ({id:'a'+i, layer:'ambient', when:{}, scene:{lines:['a']}, choices:[]}));
  for (var i = 0; i < 8; i++) {
    const ev = c.Game.events.pickFor(s, 'golden');
    c.Game.events.onSettle(s, {}, ev);
  }
  assert.strictEqual(s.recentEvents.length, 8);
  const ev9 = c.Game.events.pickFor(s, 'golden');
  assert.strictEqual(ev9.id, 'a8', '前 8 条冷却,应抽到第 9 条');
});
test('events: ambient 周上限到顶返回 null', () => {
  const c = loadEv(); const s = c.Game.state.createInitialState(1);
  s.weekAmbientCount = 6;
  c.Game.data.ambient = [{id:'az', layer:'ambient', when:{}, scene:{lines:['a']}, choices:[]}];
  assert.strictEqual(c.Game.events.pickFor(s, 'golden'), null);
});
test('events: ambient 消费=进 consumedEvents(onSettle 记,不再抽)', () => {
  const c = loadEv(); const s = c.Game.state.createInitialState(1);
  const amb = {id:'aq', layer:'ambient', when:{}, scene:{lines:['a']}, choices:[]};
  c.Game.data.ambient = [amb];
  const ev = c.Game.events.pickFor(s, 'golden');
  c.Game.events.onSettle(s, {}, ev);
  assert.strictEqual(c.Game.events.pickFor(s, 'golden'), null); // 不重复=once 语义
});
test('events: onWeekEnd 清周计数并按上周 history 置 weekAcademicLoad', () => {
  const c = loadEv(); const s = c.Game.state.createInitialState(1);
  s.weekAmbientCount = 4;
  for (var i = 0; i < 28; i++)
    s.history.push({ category: i % 4 === 0 ? 'study' : (i % 4 === 1 ? 'class' : 'vacant') });
  c.Game.events.onWeekEnd(s);
  assert.strictEqual(s.weekAmbientCount, 0);
  assert.strictEqual(s.weekAcademicLoad, 0.5);  // (7+7)/28
});
test('events: onWeekEnd history 不足 28 段按实际长度算', () => {
  const c = loadEv(); const s = c.Game.state.createInitialState(1);
  s.history.push({category:'class'}); s.history.push({category:'vacant'});
  c.Game.events.onWeekEnd(s);
  assert.strictEqual(s.weekAcademicLoad, 0.5);
});
test('events: eligible 暴露 rules 判定与消费过滤', () => {
  const c = loadEv(); const s = c.Game.state.createInitialState(1);
  s.week = 12;
  const ev = {id:'e', layer:'main', when:{week:[2,9]}, once:true, scene:{lines:['a']}, choices:[]};
  assert.strictEqual(c.Game.events.eligible(ev, s, 'golden'), false);
});
```

（`loadEv` 装载函数内先置 `c.Game.data.scripted=[]; c.Game.data.eventsMain=[]; c.Game.data.ambient=[]` 的容器归零——注意 `js/events.js` 用惰性 getter 读这三个名字，不存在时视为 `[]`。）

- [ ] **Step 2: 实现 js/events.js（本任务版：ambient 取数组序第一个合格者，Task 5 换加权）**

```js
// js/events.js
(function (root) {
  'use strict';
  function boot() {
    var G = root.Game;
    function cfg() { return G.data.config; }
    function bucket(name) { return G.data[name] || []; }
    function pool() {
      return bucket('scripted').concat(bucket('eventsMain'), bucket('ambient'));
    }
    function consumed(state, ev) {
      return (ev.once || ev.layer === 'ambient') &&
             state.consumedEvents.indexOf(ev.id) >= 0;
    }
    function cooling(state, ev) {
      return ev.layer === 'ambient' && state.recentEvents.indexOf(ev.id) >= 0;
    }
    function eligible(ev, state, slotName) {
      if (consumed(state, ev) || cooling(state, ev)) return false;
      if (ev.layer !== 'queued') return G.rules.evalWhen(ev.when, state, slotName).ok;
      return true;
    }
    function firstTier(state, slotName, list, layers) {
      for (var i = 0; i < list.length; i++) {
        var ev = list[i];
        if (layers.indexOf(ev.layer) >= 0 && eligible(ev, state, slotName)) return ev;
      }
      return null;
    }
    function pickFor(state, slotName) {
      var list = pool();
      if (state.eventQueue.length) {
        var id = state.eventQueue.shift();
        for (var i = 0; i < list.length; i++)
          if (list[i].id === id) {
            list[i].layer = 'queued';                       // 队列兑现:跳过 when(D-P2)
            return list[i];
          }
      }
      var top = firstTier(state, slotName, list, ['main', 'scripted']);
      if (top) return top;
      var npc = firstTier(state, slotName, list, ['npc']);
      if (npc) return npc;
      if (state.weekAmbientCount >= cfg().AMBIENT_WEEK_CAP) return null;
      for (var j = 0; j < list.length; j++) {
        var ev = list[j];
        if (ev.layer === 'ambient' && eligible(ev, state, slotName)) return ev;
      }
      return null;
    }
    function onSettle(state, log, ev) {
      if (!ev || ev.layer !== 'ambient') return;
      if (state.recentEvents.indexOf(ev.id) < 0) {
        state.recentEvents.push(ev.id);
        while (state.recentEvents.length > cfg().AMBIENT_COOLDOWN)
          state.recentEvents.shift();
      }
      if (state.consumedEvents.indexOf(ev.id) < 0) state.consumedEvents.push(ev.id);
      state.weekAmbientCount++;
    }
    function onWeekEnd(state) {
      state.weekAmbientCount = 0;
      var h = state.history.slice(-28);
      var studyish = h.filter(function (x) {
        return x.category === 'class' || x.category === 'study';
      }).length;
      state.weekAcademicLoad = h.length ? studyish / h.length : 0;
    }
    G.events = { pool: pool, pickFor: pickFor, onSettle: onSettle,
                 onWeekEnd: onWeekEnd, eligible: eligible };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
```

⚠ 设计注记（实现者必读）：`pickFor` 里 `list[i].layer = 'queued'` 会**原地改数据对象**——测试断言 queue 优先即接受该副作用；若 Task 5/6 测试冲突，改为返回 `{ev, queued:true}` 内部标记（记 ledger 裁定）。queue 兑现后事件仍受 once 消费管（consumedEvents 在 applyChoice/onSettle 处理）。

- [ ] **Step 3: 全绿 + commit**

```bash
git add js/events.js tests/events.test.js
git commit -m "feat(P2): events 分层通道 queue>main/scripted>npc>ambient+冷却/周上限/不重复治理"
```

---

### Task 5: ambient 加权抽样 + 倾斜与双池分路 + rng 决定论

**Files:**
- Modify: `js/events.js`（替换 ambient 段的“第一个合格者”为加权抽样）
- Create: `tests/events-ambient.test.js`

**Interfaces:**
- Consumes: `G.rng.create`、`state.seed/rngCounter/examWindow/weekAcademicLoad`、事件 `weight/source` 字段。
- Produces: 同 `pickFor` 签名不变；`Game.events.__ambientPick(state, slotName, list)` 新增（供测试直接注入候选）。

- [ ] **Step 1: 写失败测试**

Create `tests/events-ambient.test.js`（装载 `data/config.js, js/state.js, js/rules.js, js/rng.js, js/events.js`；`loadEA()`）：

```js
test('ambient: 权重单调——高 weight 命中率显著高(同 seed 1000 抽)', () => {
  const c = loadEA(); const s = c.Game.state.createInitialState(42);
  s.eventQueue = [];
  const mk = id => ({ id:id, layer:'ambient', when:{}, weight: id==='heavy'?9:1,
                     scene:{lines:['a']}, choices:[] });
  let heavy = 0;
  for (var i = 0; i < 1000; i++) {
    s.consumedEvents = []; s.recentEvents = []; s.weekAmbientCount = 0;
    const ev = c.Game.events.pickFor(s, 'golden');   // 候选集每轮重建:
    s.__pool = [mk('heavy'), mk('light')];
    // 注:候选注入方式=测试置 c.Game.data.ambient=[mk('heavy'),mk('light')] 每轮
    if (ev && ev.id === 'heavy') heavy++;
  }
  assert.ok(heavy > 700 && heavy < 950, 'weight 9:1 期望约 90% 命中,实得 ' + heavy);
});
```

上面循环写法笨重，改为规范测试体（实现者以此为准，第一段仅示意）：

```js
function run(c, s, pool, n) {
  const hits = {};
  for (var i = 0; i < n; i++) {
    s.consumedEvents = []; s.recentEvents = []; s.weekAmbientCount = 0;
    c.Game.data.ambient = pool();
    const ev = c.Game.events.pickFor(s, 'golden');
    hits[ev.id] = (hits[ev.id] || 0) + 1;
  }
  return hits;
}
test('ambient: weight 9:1 → 命中比约 9:1', () => {
  const c = loadEA(); const s = c.Game.state.createInitialState(42);
  const mk = (id, w) => ({ id:id, layer:'ambient', when:{}, weight:w,
                           scene:{lines:['a']}, choices:[] });
  const hits = run(c, s, () => [mk('heavy',9), mk('light',1)], 400);
  assert.ok(hits.heavy / hits.light > 4, '期望>4:1, 实得 ' + (hits.heavy / hits.light).toFixed(2));
});
test('ambient: 双池分路——weekAcademicLoad=1 时 academic 源权重×2、external ×0.5(单调断言)', () => {
  const c = loadEA(); const s = c.Game.state.createInitialState(7);
  const mk = (id, source) => ({ id:id, layer:'ambient', when:{}, weight:1, source:source,
                                scene:{lines:['a']}, choices:[] });
  s.weekAcademicLoad = 1;
  const hi = run(c, s, () => [mk('acad','academic'), mk('ext','external')], 400);
  s.weekAcademicLoad = 0;
  const lo = run(c, s, () => [mk('acad','academic'), mk('ext','external')], 400);
  const ratioHi = hi.acad / (hi.acad + hi.ext), ratioLo = lo.acad / (lo.acad + lo.ext);
  assert.ok(ratioHi > 0.6 && ratioLo < 0.4, 'load=1→学术占比>0.6;load=0→<0.4;得 ' + ratioHi + '/' + ratioLo);
});
test('ambient: examWindow=1 时 study 源再 ×2、leisure 源 ×0.5(倾斜叠加,字段 P3 接线)', () => {
  const c = loadEA(); const s = c.Game.state.createInitialState(9);
  const mk = (id, src) => ({ id:id, layer:'ambient', when:{}, weight:1, source:src,
                             scene:{lines:['a']}, choices:[] });
  s.weekAcademicLoad = 0; s.examWindow = 1;
  const hits = run(c, s, () => [mk('stu','study'), mk('lea','leisure')], 400);
  assert.ok(hits.stu > hits.lea * 2, '考前 study 占比应过半,得 ' + hits.stu + ':' + hits.lea);
});
test('ambient: 同 seed 同序列两次抽 → id 序列逐位一致,且每次抽样消耗 rngCounter+1', () => {
  const c1 = loadEA(), c2 = loadEA();
  const mk = () => ['a','b','c','d'].map(id => ({ id:id, layer:'ambient',
    when:{}, weight:(id==='d'?4:1), scene:{lines:['x']}, choices:[] }));
  function seq(c) {
    const s = c.Game.state.createInitialState(2026);
    const out = [];
    for (var i = 0; i < 30; i++) {
      s.consumedEvents = []; s.recentEvents = []; s.weekAmbientCount = 0;
      c.Game.data.ambient = mk();
      out.push(c.Game.events.pickFor(s, 'golden').id);
    }
    return [out.join(','), s.rngCounter];
  }
  const a = seq(c1), b = seq(c2);
  assert.strictEqual(a[0], b[0]);
  assert.strictEqual(a[1], 30);
});
test('ambient: 非 ambient 层命中不消耗 rng(挂点空转不烧随机)', () => {
  const c = loadEA(); const s = c.Game.state.createInitialState(5);
  c.Game.data.scripted = [{id:'sc-r', layer:'scripted', when:{}, once:true,
                           scene:{lines:['a']}, choices:[]}];
  c.Game.data.ambient = [];
  c.Game.events.pickFor(s, 'golden');
  assert.strictEqual(s.rngCounter, 0);
});
```

- [ ] **Step 2: 修改 js/events.js**

把 `pickFor` 里 ambient 的 for 循环换成：

```js
      var cand = [];
      for (var j = 0; j < list.length; j++) {
        var ev = list[j];
        if (ev.layer === 'ambient' && eligible(ev, state, slotName)) cand.push(ev);
      }
      if (!cand.length) return null;
      var total = 0, w = cand.map(function (e) {
        var x = (e.weight == null ? 1 : e.weight) * tilt(state, e);
        total += x; return x;
      });
      var r = seedRng(state)();
      state.rngCounter++;
      for (var k = 0; k < cand.length; k++) {
        r -= w[k];
        if (r < 0) return cand[k];
      }
      return cand[cand.length - 1];
```

并在 boot() 内新增：

```js
    function seedRng(state) {
      return G.rng.create((state.seed + state.rngCounter) >>> 0).next;
    }
    function tilt(state, e) {
      var x = 1, load = state.weekAcademicLoad || 0, ex = state.examWindow || 0;
      if (e.source === 'academic') x *= (1 + load);
      else if (e.source === 'external') x *= (1 - 0.5 * load);
      if (e.source === 'study') x *= (1 + ex);
      else if (e.source === 'leisure') x *= (1 - 0.5 * ex);
      return x;
    }
```

⚠ 边界：`weekAcademicLoad=1` 时 external 因子=0.5、`examWindow=1` 时 leisure=0.5——单调方向正确；权重全 0 不可能（academic ×2 ≥ 1）。rngCounter 溢出（>>>0）可接受。

- [ ] **Step 3: 全绿 + commit**

```bash
git add js/events.js tests/events-ambient.test.js
git commit -m "feat(P2): ambient 加权抽样+学业倾斜/双池分路+种子决定论(rngCounter 进 state)"
```

---

### Task 6: fixture 事件数据文件 + scripted 数据迁移（补 layer/when，留 where）

**Files:**
- Create: `data/events/main.js`
- Create: `data/events/ambient.js`
- Modify: `data/events/scripted.js`（每条补 `layer:'scripted'` 与 `when`——`when` = 由 `where` 等价改写：`{week, slot, location, once}`；`where` 字段**保留不删**（e2e 锚点，D-P2-9））
- Modify: `index.html`（三个事件数据文件载入位）
- Modify: `tests/scripted-data.test.js`（形制断言改读 `when`，另加 `where↔when` 一致性断言）

**Interfaces:**
- Produces: `Game.data.eventsMain`（1 条占位主线 mn-001：第 1 周周初必发、非 once 不可复抽——用 once:true + 精确 `when:{week:[1,1]}`）；`Game.data.ambient`（2 条 B 档模板占位 amb-001/002：location 'clinic'、slot ['midday']、week [17,18]、once:true、weight、source 'external'/'leisure'，均带 2–5 行 reply）。fixture 与 per-event e2e 无交集（clinic/17-18/midday 不与 10 条 scripted 的抽样条件重叠——实现者逐条核对 sc-008 counselor/midday/5-15：location 不同即互斥）。
- 数据文件写法照抄 scripted.js 的 IIFE 形制：`root.Game.data.eventsMain = [...]`、`root.Game.data.ambient = [...]`。

- [ ] **Step 1: 写迁移后的失败测试（先改 scripted-data.test 到红）**

在 `tests/scripted-data.test.js` 追加：

```js
test('scripted: 每条有 layer=scripted 与 when,when 与 where 等价', () => {
  const c = loadData();
  c.Game.data.scripted.forEach(function (ev) {
    assert.strictEqual(ev.layer, 'scripted', ev.id);
    assert.ok(ev.when, ev.id + ' 缺 when');
    assert.deepStrictEqual(JSON.parse(JSON.stringify(ev.when.slot)),
                           JSON.parse(JSON.stringify(ev.where.slot)));
    assert.deepStrictEqual(JSON.parse(JSON.stringify(ev.when.week)),
                           JSON.parse(JSON.stringify(ev.where.week)));
    assert.strictEqual(ev.when.location, ev.where.location);
  });
});
test('fixtures: 主线与氛围占位事件形制合规(reply 必填 2-5 行)', () => {
  const c = loadData();
  const all = c.Game.data.eventsMain.concat(c.Game.data.ambient);
  assert.strictEqual(c.Game.data.eventsMain.length, 1);
  assert.ok(c.Game.data.ambient.length >= 2);
  all.forEach(function (ev) {
    assert.ok(['main','ambient'].indexOf(ev.layer) >= 0, ev.id);
    (ev.choices || []).forEach(function (ch) {
      assert.ok(ch.reply && ch.reply.lines.length >= 2 && ch.reply.lines.length <= 5,
        ev.id + ' 选项缺 reply 或行数越界');
    });
  });
});
```

（`loadData()` = 该文件既有装载函数；其装载清单需追加 `data/events/main.js` 与 `data/events/ambient.js` ——机械修改，断言不动。）

- [ ] **Step 2: 实现数据**

`data/events/main.js`：

```js
// data/events/main.js
(function (root) {
  'use strict';
  root.Game = root.Game || {};
  root.Game.data = root.Game.data || {};
  root.Game.data.eventsMain = [
    { id: 'mn-001', layer: 'main', source: 'academic', once: true,
      when: { week: [1, 1], day: null },                     // day 字段引擎不判(D-P2)
      scene: { bg: 'dorm', lines: [
        '开学第一周,辅导员的群发消息到了。',
        '「今晚班会,讲选课和防骗,不许翘。」'] },
      choices: [
        { text: '去班会',
          reply: { lines: ['礼堂挤得满满当当。', '学长把防骗 PPT 翻到了第 20 页。',
                          '你在下面打开了选课页面。'] },
          effects: [{ flag: 'attended_orientation' }] },
        { text: '翘了,先研究选课',
          reply: { lines: ['宿舍楼道里没人查。', '选课系统的倒计时还剩 47 分钟。',
                          '你安慰自己:班会回放会有链接的。'] },
          effects: [{ addStress: 5 }, { flag: 'skipped_orientation' }] } ] }
  ];
})(typeof globalThis !== 'undefined' ? globalThis : this);
```

`data/events/ambient.js`：两条 `{id:'amb-001'…amb-002'}`，形制同上：`layer:'ambient'`、`once:true`、`weight: 3/2`、`source:'external'/'leisure'`、`when: {week:[17,18], slot:['midday'], location:'clinic'}`（校医院，期末周人群焦虑题材，各 2 选项带 reply 2–5 行、effects 只用旧三原子）。文案基调：占位可替换，A 档内容属 P3/P4。

`data/events/scripted.js`：每条对象字面量补两个键——`layer: 'scripted'`、`when: { week: [a,b], slot: […], location: '…' }`（值从各自 `where` 逐条抄；`where.once` 若存在并入 `when.once`；顶层已有 `once` 键不动）。`where` 保留。

`index.html`：在 `data/events/scripted.js` 行之后插入 main.js 与 ambient.js 两行 `<script>`（保持 data→引擎顺序）。

- [ ] **Step 3: 全绿（含 e2e 未动仍绿）+ commit**

```bash
git add data/events/main.js data/events/ambient.js data/events/scripted.js index.html tests/scripted-data.test.js
git commit -m "content(P2): scripted 迁移新 when schema(留 where)+主线/氛围 fixture 占位"
```

---

### Task 7: scenes 换真引擎委托（无 fallback，D-P2-13）

**Files:**
- Modify: `js/scenes.js`
- Modify: `tests/events-e2e.test.js`（仅 loadGame 清单机械追加 `js/rules.js, js/rng.js, js/effects.js, js/events.js` + `data/events/main.js, data/events/ambient.js`；断言行零改动）
- Modify: `tests/scenes.test.js`（同上仅清单追加；断言不动——注意其中直接改 `data.scripted` 的用例在新链路下仍成立，若有用例依赖旧 where 匹配器语义则记 BLOCKED 上报，不许改断言）
- Modify: `tests/ui-smoke.test.js`（loadGame 清单同上追加；断言不动）

**Interfaces:**
- Consumes: `G.events.pickFor/onSettle`、`G.effects.apply`、`G.rules.evalWhen`。
- Produces: `Game.scenes = { pick, applyChoice }`（**删除** `applyEffects/consume` 导出与旧 where 匹配器；先 grep 全仓确认无外部引用，ui.js 只用 pick/applyChoice）。
- `pick(state, slotName)` = `events.pickFor(state, slotName)`。
- `applyChoice(state, ev, idx)`：校验 reply 2–5 行（先于一切变更抛错）→ `effects.apply(state, ch.effects)` → `dialogue.markRead` → `ev.once` 时进 `consumedEvents` → `events.onSettle(state, null, ev)`（ambient 治理统一收口；scripted/main 在 onSettle 内自然跳过）。

- [ ] **Step 1: 先只改三个测试的装载清单 → 跑红**

`node tests/run.js`：e2e/scenes/ui-smoke 应在旧 scenes 下仍全绿（此步只证明装载不炸）；随后 Step 2 换实现后才验证新链路。

- [ ] **Step 2: 重写 js/scenes.js**

```js
// js/scenes.js — P2: 真引擎薄委托(无旧路 fallback,D-P2-13)
(function (root) {
  'use strict';
  function boot() {
    var G = root.Game;
    function pick(state, slotName) {
      return G.events.pickFor(state, slotName);
    }
    function applyChoice(state, ev, idx) {
      var ch = (ev.choices || [])[idx];
      if (!ch || !ch.reply || !Array.isArray(ch.reply.lines) ||
          ch.reply.lines.length < 2 || ch.reply.lines.length > 5)
        throw new Error('reply required 2-5 lines');
      G.effects.apply(state, ch.effects || []);
      G.dialogue.markRead(state, ev.id);
      if (ev.once && state.consumedEvents.indexOf(ev.id) < 0)
        state.consumedEvents.push(ev.id);
      G.events.onSettle(state, null, ev);
      return ch;
    }
    G.scenes = { pick: pick, applyChoice: applyChoice };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
```

- [ ] **Step 3: 全绿关键闸**

`node tests/run.js` → 必须 ≥ 原 151+N 全绿，且 **e2e 28 条断言面逐字未动仍绿**（验收 4）。若 `scenes.test.js` 有用例断言 `applyEffects/consume` 导出（grep 确认），删除该两条用例并在报告注明（导出契约已移 effects.js——这是契约迁移不是削弱）。课段（有课的段）不弹事件的门控仍归调用方（ui.onAdvance 先判 isClass、e2e persona 先判 isOccupiedByCourse）——引擎按设计不感知课表；旧 scenes 同样不感知，此语义不变。

```bash
git add js/scenes.js tests/events-e2e.test.js tests/scenes.test.js tests/ui-smoke.test.js
git commit -m "refactor(P2)!: scenes 桩→真引擎薄委托(pick=events.pickFor,effects 原子上收)"
```

---

### Task 8: main.step 治理挂点 + activities.lastReturnHour

**Files:**
- Modify: `js/main.js`
- Modify: `js/activities.js`
- Modify: `tests/main.test.js`（追加）

**Interfaces:**
- Consumes: `G.events.onWeekEnd`、`G.save`（Task 9 前不存在——挂点写法必须缺席安全）。
- Produces: step 在 `crossedWeek` 时调 `events.onWeekEnd(state)` 并尝试 `save(state)`（try/catch + typeof 守卫）；`activities.resolve` 成功后 `state.lastReturnHour = act.returnHour`。

- [ ] **Step 1: 失败测试**

`tests/main.test.js` 追加（装载清单机械加 `js/rules.js, js/rng.js, js/effects.js, js/events.js`；若文件里已有带 report 的 step 用例,沿用其风格）:

```js
test('main: crossedWeek 时调 events.onWeekEnd(清周计数/置学载)', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(1);
  s.week = 1; s.day = 7; s.slot = 3;                      // 黄金段步完跨周
  s.weekAmbientCount = 3;
  for (var i = 0; i < 28; i++)
    s.history.push({ category: i % 2 ? 'class' : 'vacant' });
  c.Game.main.step(s, {});
  assert.strictEqual(s.weekAmbientCount, 0);
  assert.strictEqual(s.weekAcademicLoad, 0.5);
});
test('main: 装载无 events 的旧清单时 step 行为恒等(挂点缺席安全)', () => {
  // 在本文件内新建一个不含 rules/effects/events 的装载变体(复制文件顶部既有清单,不加 P2 三件)
  const c = loadGameNoEvents(); const s = c.Game.state.createInitialState(1);
  s.day = 7; s.slot = 3;
  c.Game.main.step(s, {});
  assert.strictEqual(s.week, 2);                    // 跨界照常
  assert.strictEqual(s.weekAmbientCount, 0);        // 字段原样(无人调 onWeekEnd)
});
test('activities: resolve 成功即记 lastReturnHour', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(1);
  s.location = 'mall'; s.pendingAction = null;
  const r = c.Game.activities.resolve(s, 'social', 1, 'golden');
  assert.strictEqual(r.ok, true);
  assert.strictEqual(s.lastReturnHour, 23);
  c.Game.activities.resolve(s, 'study', 1, 'morning');
  assert.strictEqual(s.lastReturnHour, 21);
});
```

（实现前核对 data/activities.js 的 social returnHour=23、study=21——若数据被前序任务改过以实值为准修测试期望，记报告。）

- [ ] **Step 2: 实现**

`js/main.js` step 内 `if (crossedWeek) {` 块体尾部追加：

```js
        if (G.events && G.events.onWeekEnd) G.events.onWeekEnd(state);
        if (root.Game.save && root.Game.save.auto) {
          try { root.Game.save.auto(state); } catch (e) { /* 存储不可用:静默跳过 */ }
        }
```

`js/activities.js` resolve 成功路径（扣费/记 history 之后、return 之前）加一行：

```js
      state.lastReturnHour = act.returnHour;
```

（键名以该文件实际变量为准——resolve 内部拿到的活动对象变量名不同就换成那个变量。）

- [ ] **Step 3: 全绿 + commit**

```bash
git add js/main.js js/activities.js tests/main.test.js
git commit -m "feat(P2): step 跨周治理挂点(events.onWeekEnd+自动存档守卫式)+lastReturnHour 记录"
```

---

### Task 9: js/save.js + ui.dev 存/读档按钮

**Files:**
- Create: `js/save.js`
- Modify: `js/ui.js`（dev 抽屉加两枚按钮）
- Modify: `index.html`（save 插 main 之前）
- Create: `tests/save.test.js`
- Modify: `tests/ui-smoke.test.js`（追加 1 用例）

**Interfaces:**
- Consumes: `cfg().SAVE_KEY/SAVE_VERSION`；`root.localStorage`（vm 缺席 → 软失败）。
- Produces: `Game.save = { save, load, has, clear, auto }`；`save(state)→bool`；`load()→plainState|null`（版本不符/无档/存储不可用 → null）；`auto` = save 的别名（Task 8 挂点用）。

- [ ] **Step 1: 失败测试**

`tests/save.test.js`（装载 config/state/rng/clock/content/schedule/map/economy/fatigue/activities/rules/effects/events/save/main——照抄 main.test 的清单再加 save 之前的引擎件；`loadSv()`）：

```js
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
  assert.strictEqual(raw.version, 1);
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
  assert.ok(a && a.indexOf('"version":1') >= 0);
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
```

（main.step 对 load 出来的 plain state 可继续操作是本测试的隐含契约——createInitialState 无原型方法，成立；若个别模块依赖 `state.history.slice` 等数组方法，JSON 化后仍是数组，成立。）

`tests/ui-smoke.test.js` 追加：

```js
test('ui: dev 抽屉存/读档按钮存在,存储缺席时点击软失败不炸', () => {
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
```

（"结算明细"按钮实以其 textContent 为准,先 grep ui.js 的开关文案对齐。）

- [ ] **Step 2: 实现 js/save.js**

```js
// js/save.js
(function (root) {
  'use strict';
  function boot() {
    var G = root.Game;
    function key() { return G.data.config.SAVE_KEY; }
    function store() { return root.localStorage || null; }
    function save(state) {
      var s = store();
      if (!s) return false;
      s.setItem(key(), JSON.stringify({ version: G.data.config.SAVE_VERSION,
                                       state: state }));
      return true;
    }
    function load() {
      var s = store();
      if (!s) return null;
      var raw = s.getItem(key());
      if (!raw) return null;
      var obj;
      try { obj = JSON.parse(raw); } catch (e) { return null; }
      if (!obj || obj.version !== G.data.config.SAVE_VERSION) return null;
      return obj.state;
    }
    function has() { var s = store(); return !!(s && s.getItem(key())); }
    function clear() { var s = store(); if (s) s.removeItem(key()); }
    G.save = { save: save, load: load, has: has, clear: clear, auto: save };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
```

`js/ui.js` dev 抽屉区加：

```js
    btn('toggle-save', '存档', function () { G.save && G.save.save(state); });
    btn('toggle-load', '读档', function () {
      var s = G.save && G.save.load();
      if (!s) return;
      Object.keys(state).forEach(function (k) { delete state[k]; });
      Object.keys(s).forEach(function (k) { state[k] = s[k]; });
      render();
    });
```

（保持 `Game.ui.state` 引用同一对象——原地清空再灌入，别替换引用。`btn` = ui.js 既有建钮工厂。）

index.html：`js/save.js` 插在 `js/main.js` 之前、`js/scenes.js` 之后（顺序无硬依赖，就近即可）。

- [ ] **Step 3: 全绿 + commit**

```bash
git add js/save.js js/ui.js index.html tests/save.test.js tests/ui-smoke.test.js
git commit -m "feat(P2): save(localStorage 版本键,byte-stable D-P2-10)+跨周自动存+dev 存/读档"
```

---

### Task 10: js/checker.js + tools/checker.html

**Files:**
- Create: `js/checker.js`
- Create: `tools/checker.html`
- Create: `tests/checker.test.js`

**Interfaces:**
- Consumes: `G.data.scripted/eventsMain/ambient`、`G.data.locations`、`G.data.activities`、`G.clock` 的 SLOTS、`G.assets.manifest`（缺席跳过立绘校验）、`G.rules.evalWhen`。
- Produces: `Game.checker = { checkAll(events, world) → errors[], explain(ev, state, slotName) → reasons[] }`；errors 条目 `{ code, id, msg }`，code ∈ `dup-id | bad-location | bad-slot | bad-source | missing-reply | unknown-when-field | missing-event-ref | manifest-gap`。

- [ ] **Step 1: 失败测试**

`tests/checker.test.js`（装载：config/clock/state/rules + locations/activities + 三个事件数据文件；`loadCk()` 造 world={locations, activities, events}）：

```js
test('checker: 当前全部事件零错(验收 1)', () => {
  const c = loadCk();
  const errs = c.Game.checker.checkAll(c.Game.events.pool(), c.world());
  assert.deepStrictEqual(JSON.parse(JSON.stringify(errs)), []);
});
test('checker: 缺 reply 报错(验收 1 后半,fixture)', () => {
  const c = loadCk();
  const bad = [{ id: 'x1', layer: 'main', when: {}, choices: [
    { text: 'a', effects: [] }, { text: 'b', reply: { lines: ['只有一行'] } } ] }];
  const codes = c.Game.checker.checkAll(bad, c.world()).map(e => e.code);
  assert.ok(codes.indexOf('missing-reply') >= 0);
});
test('checker: dup id / 坏地点 / 坏时段 / 坏 source / queueEvent 悬空', () => {
  const c = loadCk();
  const bad = [
    { id: 'd1', layer: 'main', when: {}, choices: [{ text: 'a', reply: { lines: ['一', '二'] }, effects: [{ queueEvent: 'ghost' }] }] },
    { id: 'd1', layer: 'ambient', when: { location: 'nowhere', slot: ['nightcap'] },
      source: 'magic', choices: [{ text: 'a', reply: { lines: ['一', '二'] }, effects: [] }] }];
  const got = c.Game.checker.checkAll(bad, c.world());
  const codes = got.map(e => e.code);
  ['dup-id', 'bad-location', 'bad-slot', 'bad-source', 'missing-event-ref']
    .forEach(want => assert.ok(codes.indexOf(want) >= 0, '应检出 ' + want));
});
test('checker: when 未知字段 → unknown-when-field 警告级仍列出', () => {
  const c = loadCk();
  const evs = [{ id: 'w1', layer: 'main', when: { moon: 'full' },
                 choices: [{ text: 'a', reply: { lines: ['一', '二'] }, effects: [] }] }];
  assert.ok(c.Game.checker.checkAll(evs, c.world())
    .some(e => e.code === 'unknown-when-field'));
});
test('checker: explain 给逐条件原因(验收 2)', () => {
  const c = loadCk();
  const s = c.Game.state.createInitialState(1); s.week = 12;
  const ev = { id: 'e1', layer: 'main', when: { week: [2, 9], slot: ['golden'] }, choices: [] };
  const rs = c.Game.checker.explain(ev, s, 'midday').join('|');
  assert.ok(rs.indexOf('week') >= 0 && rs.indexOf('slot') >= 0, rs);
});
test('checker: manifest 缺席时立绘校验跳过、在场时缺键报 manifest-gap', () => {
  const c = loadCk();
  const evs = [{ id: 'p1', layer: 'main', when: {},
                 scene: { bg: 'bg-dorm', lines: ['a', 'b'] },
                 choices: [{ text: 'x', reply: { lines: ['一', '二'], portrait: 'nope' }, effects: [] }] }];
  assert.deepStrictEqual(JSON.parse(JSON.stringify(
    c.Game.checker.checkAll(evs, c.world()))), []);                 // 无 assets → 跳过
  c.Game.assets = { manifest: { 'bg-dorm': { path: 'a.png' } } };   // 只有 bg
  assert.ok(c.Game.checker.checkAll(evs, c.world())
    .some(e => e.code === 'manifest-gap' && e.id === 'p1'));
});
```

- [ ] **Step 2: 实现 js/checker.js**

```js
// js/checker.js — 内容静态校验(逻辑全在引擎侧,tools/checker.html 只是壳)
(function (root) {
  'use strict';
  function boot() {
    var G = root.Game;
    var SRC = { academic: 1, external: 1, none: 1, study: 1, leisure: 1 };
    function knownSlots() {
      var map = G.clock.slotName({ slot: 0 });               // 'morning'
      var all = ['morning', 'midday', 'evening_class', 'golden'];
      return all;                                             // 与 clock.SLOTS 同步(D-P2 定值)
    }
    function checkAll(events, world) {
      var errors = [], ids = {};
      var slots = knownSlots();
      var manifest = G.assets && G.assets.manifest ? G.assets.manifest : null;
      events.forEach(function (ev) {
        function err(code, msg) { errors.push({ code: code, id: ev.id, msg: msg }); }
        if (ids[ev.id]) err('dup-id', ev.id); ids[ev.id] = 1;
        var w = ev.when || {};
        if (w.location && !world.locations[w.location])
          err('bad-location', w.location);
        if (w.slot) w.slot.forEach(function (sn) {
          if (slots.indexOf(sn) < 0) err('bad-slot', sn);
        });
        if (ev.source && !SRC[ev.source]) err('bad-source', ev.source);
        Object.keys(w).forEach(function (k) {
          if (G.rules.evalWhen({ 'week': [1, 18] }, {}, 'golden') &&
              G.rules.evalWhen(w, {}, 'golden').reasons
                .some(function (r) { return r.indexOf('unknown field ' + k) === 0; }))
            err('unknown-when-field', k);
        });
        (ev.choices || []).forEach(function (ch, i) {
          if (!ch.reply || !Array.isArray(ch.reply.lines) ||
              ch.reply.lines.length < 2 || ch.reply.lines.length > 5)
            err('missing-reply', 'choice ' + i);
          if (manifest && ch.reply && ch.reply.portrait && !manifest[ch.reply.portrait])
            err('manifest-gap', ch.reply.portrait);
          (ch.effects || []).forEach(function (a) {
            if (a.queueEvent && !events.some(function (e) { return e.id === a.queueEvent; }))
              err('missing-event-ref', a.queueEvent);
          });
        });
        if (manifest && ev.scene && ev.scene.bg && !manifest[ev.scene.bg])
          err('manifest-gap', ev.scene.bg);
      });
      return errors;
    }
    function explain(ev, state, slotName) {
      return G.rules.evalWhen(ev.when, state, slotName).reasons;
    }
    G.checker = { checkAll: checkAll, explain: explain };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
```

⚠ 上面 `unknown-when-field` 的双层 evalWhen 是绕路写法——实现者直接调 `G.rules.evalWhen(ev.when, 最小伪state, 'golden')` 取 reasons 里 `unknown field` 前缀即可，伪 state 用 `{week:0,slot:0,location:'',resources:{},attrs:{},flags:{},npcRelations:{},lastReturnHour:-1}`；已知字段的其他 reason 不计错（触发条件是运行期数据）。清理 `knownSlots` 里无用行。这是 brief 允许的“实现细节以测试为准”。

`tools/checker.html`：静态壳——载入 index 同款 data+js 清单（无 ui.js/scenes.js/dialogue.js）+ `js/checker.js`，页内 `DOMContentLoaded` 里：`errs = Game.checker.checkAll(Game.events.pool(), world)`，逐条 `el('div', code+': '+msg)` 渲染（createElement/textContent，禁 innerHTML）；零错时显示中文“全部事件引用校验通过”。无分支逻辑，全部判断在 checker.js。

- [ ] **Step 3: 全绿 + commit**

```bash
git add js/checker.js tools/checker.html tests/checker.test.js
git commit -m "feat(P2): checker 引用校验/缺reply报错/未触发解释 + tools/checker.html 壳"
```

---

### Task 11: 全链决定论硬化 + 文档收尾 + 全绿基线

**Files:**
- Modify: `docs/superpowers/specs/2026-10-10-univ-life-p2-engine-design.md`（如执行中有裁定修订）
- Modify: `README.md`（若存在——P2 段落:引擎可用模块清单与 checker 用法；W-文档交付的 README 在本分支 base 里若缺失则跳过并注明）
- Create: `tests/p2-integration.test.js`

**Interfaces:**
- Consumes: 全部 P2 模块。
- Produces: 端到端硬断言集（验收 3/4/5/6 的合取面）。

- [ ] **Step 1: 写整合回归（应已绿——这是钉死闸）**

`tests/p2-integration.test.js`（完整装载清单=main.test 全量+rules/effects/events/save + events 数据三件 + npc-free）：

```js
test('P2: 引擎全链 504 段(带 fixture 事件池)与空池恒等除事件字段', () => {
  const c = loadFull();
  function run(withEvents) {
    const s = c.Game.state.createInitialState(77);
    if (!withEvents) { c.Game.data.scripted = []; c.Game.data.eventsMain = []; c.Game.data.ambient = []; }
    while (!s.ended) c.Game.main.step(s, {});
    return s;
  }
  const a = run(true);
  const b = run(false);
  assert.strictEqual(a.settledCount, 504);
  assert.strictEqual(b.settledCount, 504);
  assert.strictEqual(b.consumedEvents.length, 0);
  assert.ok(a.consumedEvents.length > 0, '引擎池在长程里确有消费');
});
test('P2: 空池空转零随机消耗(挂点恒等,P0 面)', () => {
  const c = loadFull();
  c.Game.data.scripted = []; c.Game.data.eventsMain = []; c.Game.data.ambient = [];
  const s = c.Game.state.createInitialState(5);
  for (var i = 0; i < 60; i++) c.Game.main.step(s, {});
  assert.strictEqual(s.rngCounter, 0);
});
test('P2: save→load→续跑整学期 与 连续整学期 逐位一致(全链决定论)', () => {
  const c = loadFull(); c.localStorage = fakeStore(); // 同 save.test 的 fake 形制,文件内自带
  function full(doSave) {
    const s = c.Game.state.createInitialState(900);
    c.Game.data.scripted = []; c.Game.data.eventsMain = [];
    c.Game.data.ambient = [{ id: 'iamb', layer: 'ambient', when: { slot: ['golden'] },
                             weight: 1, scene: { lines: ['x', 'y'] },
                             choices: [{ text: 'ok', reply: { lines: ['一', '二'] }, effects: [] }] }];
    var n = 0;
    while (!s.ended) {
      c.Game.main.step(s, {}); n++;
      if (doSave && n === 100) { c.Game.save.save(s); var t = c.Game.save.load();
        Object.keys(s).forEach(function (k) { delete s[k]; });
        Object.keys(t).forEach(function (k) { s[k] = t[k]; }); }
    }
    return JSON.stringify(s);
  }
  assert.strictEqual(full(false), full(true));
});
```

（第三条与第二条对 `main.settle` 里 `scenes/events` 的实际接线有关：ui 外的 step 路径**不自动抽事件**（抽取发生在 UI onAdvance / 测试显式 pick）——所以 integration 第 1 条里 a.consumedEvents>0 必须靠显式 persona 式驱动。实现者若发现断言不成立，按此语义改写第 1 条：在 while 循环内加 `const ev = c.Game.scenes.pick(s, c.Game.clock.slotName(s)); if (ev) c.Game.scenes.applyChoice(s, ev, 0); c.Game.dialogue.skip&&0;` 再比较——**这是数据驱动差异不是引擎 bug**；以“事件只在 pick 时消费”为准，禁改 main 挂点语义。）

- [ ] **Step 2: README + 收尾**

README（存在则改）「当前状态」表加 P2 行：rules/effects/events/save/checker ✅ + 验收清单摘要 + `tools/checker.html` file:// 用法一句话。spec 若有 D-P2 修订（Task 4 注记、Task 10 清理）回填「口径变更记录」。

- [ ] **Step 3: 全绿 + commit（不 push——控制器审后推）**

```bash
git add tests/p2-integration.test.js README.md docs/superpowers/specs/2026-10-10-univ-life-p2-engine-design.md
git commit -m "test(P2): 全链决定论与空池恒等回归 + README/spec 收尾"
```

---

## 收尾（计划外执行步骤,控制器负责）

1. 整枝终审（whole-branch,base=feat/p1b-presentation tip 62d97c6）→ 修复波 → 限定复审。
2. push + `curl` 建 PR #7（base=feat/p1b-presentation），body 含验收 1–6 摘要 + D-P2 裁定全列 + 人工验收清单（浏览器打开 tools/checker.html 零红、file:// 双击 index.html 全流程无回归）。
3. ledger 收线。

