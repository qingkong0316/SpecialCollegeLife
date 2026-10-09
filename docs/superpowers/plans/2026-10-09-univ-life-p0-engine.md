# 大学生活模拟器 · P0 引擎骨架 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 搭出能在 `file://` 下双击即玩、可点完整整 504 个时段并逐段结算的引擎骨架（无游戏内容）。

**Architecture:** 纯前端 IIFE 模块挂在 `globalThis.Game` 命名空间上（浏览器里 `globalThis===window`，Node 测试里通过 `vm` 沙箱注入同一个对象）。逻辑模块（state / rng / clock / main）不碰 DOM，可被 Node 内置 `vm` + `node:assert` 直接测试；UI 只做一层薄壳。P0 的"结算"是带计数的占位函数，P1 起替换为经济/属性结算。

**Tech Stack:** 原生 JavaScript（ES2017，无框架、无构建、无 TypeScript）；Node 24 仅用于跑测试（`node tests/run.js`），玩家不需要命令行；无 npm 依赖。

**Spec:** `docs/superpowers/specs/2026-10-08-univ-life-text-adventure-design.md`（本计划实现其 §14 的 P0 行：引擎骨架 + 4 段制段/周日历 + 状态对象 + rng + 最小 UI 循环，验收 = 能点完 504 段并结算）。

## Global Constraints

每个任务都隐含满足以下条目（逐字取自 spec §0 / §12.1 / §13.1 / §2）：

- 双击 `index.html` 在浏览器打开即玩；`file://` 下**禁止** `<script type="module">`（被拦），全部用普通 `<script>` + IIFE + 全局注册 `window.Game.*`。
- `file://` 下**禁止** `fetch()` 读本地 JSON（CORS）；内容文件必须是 `.js` 而非 `.json`。
- 运行期零网络请求、零 LLM 调用、零后续 Credits 成本。
- 不引入任何 npm 依赖；不引入 TypeScript；无 CI、无构建工具、无本地服务器。
- 状态必须是纯 JSON 可序列化对象；随机数用**带种子的 RNG**，种子存于 `state.seed`，保证存档与测试可复现。
- 引擎逻辑与内容彻底分层；逻辑模块**不得引用 `document`/`window` 专有 API**（要能在 Node `vm` 里跑）。UI 是唯一接触 DOM 的层。
- 时间四段制：一天 4 段（`morning` 早 / `midday` 中 / `evening_class` 晚课 / `golden` 黄金），一周 7 天，一学期 18 周，**总计 504 段**。
- 手机浏览器适配：触控优先、单手可操作、竖屏可读。
- **明确不做**（P0 及全程）：任务/待办清单子系统、熄灯断网、每晚查寝重罚、运行时插件、战斗、多语言。
- 测试用 Node 内置 `vm` 沙箱加载全局风格文件，不引入测试框架（spec §13.1）。
- 提交信息用中文 conventional commits；任何 `git push` 等对外动作前先向策划确认。

---

## 文件结构（先锁定分解边界）

```
index.html                     # 双击入口；用普通 <script> 按依赖顺序加载引擎
styles/base.css                # 最小移动端样式（P0 只求能看能点）
js/state.js                    # 状态对象工厂：createInitialState(seed)
js/rng.js                      # 带种子随机：create(seed) -> {next,int,chance,pick}
js/clock.js                    # 四段制日历：SLOTS/index/slotName/advance/totalSlots
js/main.js                     # 结算与推进：settle/step/runHeadless（无 DOM）
js/ui.js                       # 唯一接触 DOM 的薄壳：mount() 绑"下一段"按钮
tests/harness.js               # vm 沙箱：makeContext() + load(ctx, relPath)
tests/run.js                   # 跑全部 *.test.js，汇总 pass/fail，失败则 exitCode!=0
tests/harness.test.js          # 自检：沙箱能加载脚本并写 Game.*
tests/state.test.js
tests/rng.test.js
tests/clock.test.js
tests/main.test.js             # 含 P0 验收：点完 504 段并结算
```

依赖顺序（加载/require 都按此序）：`state` → `rng` → `clock` → `main` → `ui`。逻辑四模块互不引用 DOM；`main` 消费 `state`+`clock`；`ui` 消费 `state`+`clock`+`main`。

---

## Task 1: 项目脚手架 + vm 测试沙箱

**Files:**
- Create: `index.html`
- Create: `styles/base.css`
- Create: `tests/harness.js`
- Create: `tests/run.js`
- Create: `tests/harness.test.js`

**Interfaces:**
- Consumes: 无（首个任务）。
- Produces:
  - `tests/harness.js` 导出 `{ makeContext(), load(ctx, relPath) }`。`makeContext()` 返回一个 `vm` context，其中 `Game = {}` 且 `globalThis` 指向该 context 自身；`load(ctx, relPath)` 把仓库根相对路径（如 `js/rng.js`）的源码在该 context 中执行。
  - `tests/run.js`：命令行入口，`node tests/run.js` 运行所有测试并汇总。
  - 约定：每个引擎模块是形如 `(function(root){ root.Game=root.Game||{}; root.Game.<name>={...}; })(typeof globalThis!=='undefined'?globalThis:this)` 的 IIFE，`<name>` 为小写模块名。

- [ ] **Step 1: 写 harness 的失败自检测试**

```js
// tests/harness.test.js
'use strict';
const assert = require('node:assert');
const path = require('node:path');
const fs = require('node:fs');
const H = require('./harness');

const cases = [];
function test(name, fn){ cases.push([name, fn]); }

test('harness: vm context exposes Game and can run a global-attaching IIFE', () => {
  // 写一个临时脚本，模拟引擎模块的注册写法
  const tmp = path.join(__dirname, '_tmp_probe.js');
  fs.writeFileSync(tmp, "(function(root){ root.Game=root.Game||{}; root.Game.probe={ok:true}; })(typeof globalThis!=='undefined'?globalThis:this);");
  try {
    const ctx = H.makeContext();
    H.load(ctx, path.relative(path.join(__dirname, '..'), tmp).replace(/\\/g,'/'));
    assert.strictEqual(ctx.Game.probe.ok, true, 'probe 应挂到 Game 上');
  } finally {
    fs.unlinkSync(tmp);
  }
});

module.exports = { cases };
```

- [ ] **Step 2: 跑测试确认它失败（harness 还不存在）**

Run: `node tests/harness.test.js`
Expected: FAIL — `Cannot find module './harness'`

- [ ] **Step 3: 写 `tests/harness.js`（最小实现）**

```js
// tests/harness.js
'use strict';
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');

function makeContext() {
  const ctx = { console, Game: {} };
  ctx.globalThis = ctx;            // 让 IIFE 里的 globalThis 指回沙箱本身
  return vm.createContext(ctx);
}

function load(ctx, relPath) {
  const abs = path.join(ROOT, relPath);
  const code = fs.readFileSync(abs, 'utf8');
  vm.runInContext(code, ctx, { filename: relPath });
}

module.exports = { makeContext, load, ROOT };
```

- [ ] **Step 4: 写 `tests/run.js`（测试聚合器）**

```js
// tests/run.js
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const dir = __dirname;
const files = fs.readdirSync(dir).filter(f => f.endsWith('.test.js')).sort();

let pass = 0, fail = 0;
for (const f of files) {
  const { cases } = require(path.join(dir, f));
  for (const [name, fn] of cases) {
    try { fn(); pass++; console.log('  ok  -', f, '>', name); }
    catch (e) { fail++; console.log('  FAIL-', f, '>', name, '\n       ', e.message); }
  }
}
console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exitCode = 1;
```

- [ ] **Step 5: 跑测试确认通过**

Run: `node tests/run.js`
Expected: `1 passed, 0 failed`

- [ ] **Step 6: 建 `index.html` 与 `styles/base.css`（file:// 安全的经典脚本加载）**

`index.html`（P0 先只引到后续任务会建的模块；本任务先放空占位脚本区，Task 2-6 逐个补齐 `<script src>`）：

```html
<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>大学生活模拟器（开发中）</title>
  <link rel="stylesheet" href="styles/base.css">
</head>
<body>
  <main id="app">
    <h1>大学生活模拟器 · P0 引擎骨架</h1>
    <p id="status">载入中…</p>
    <button id="next" type="button">下一段</button>
  </main>

  <!-- 引擎：普通 <script> + IIFE 全局注册，按依赖顺序 -->
  <script src="js/state.js"></script>
  <script src="js/rng.js"></script>
  <script src="js/clock.js"></script>
  <script src="js/main.js"></script>
  <script src="js/ui.js"></script>
</body>
</html>
```

`styles/base.css`：

```css
:root { color-scheme: light dark; }
* { box-sizing: border-box; }
body {
  margin: 0; min-height: 100vh;
  font-family: system-ui, "PingFang SC", "Microsoft YaHei", sans-serif;
  display: flex; align-items: center; justify-content: center;
  padding: 16px;
}
#app { width: 100%; max-width: 560px; text-align: center; }
#status { font-size: 1.25rem; margin: 24px 0; }
#next {
  font-size: 1.1rem; padding: 14px 28px; border-radius: 12px;
  border: 1px solid #888; background: #f2f2f2; cursor: pointer;
  touch-action: manipulation;
}
#next:active { background: #ddd; }
```

- [ ] **Step 7: 提交**

```bash
git add index.html styles/base.css tests/harness.js tests/run.js tests/harness.test.js
git commit -m "chore(P0): 项目脚手架 + vm 测试沙箱与聚合运行器"
```

---

## Task 2: 带种子随机数模块 `rng`

**Files:**
- Create: `js/rng.js`
- Create: `tests/rng.test.js`

**Interfaces:**
- Consumes: 无（纯逻辑，独立模块）。
- Produces: `Game.rng.create(seed)` → 对象
  - `seed: number`（`seed>>>0`）
  - `next(): number`（返回 `[0,1)`）
  - `int(minInclusive, maxInclusive): number`（闭区间整数）
  - `chance(p): boolean`（`p` 为命中概率 0..1）
  - `pick(arr): any`（等概率取一个元素）
  - 算法：mulberry32（确定性、可复现）。

- [ ] **Step 1: 写失败测试**

```js
// tests/rng.test.js
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

function fresh(seed){ const ctx = H.makeContext(); H.load(ctx, 'js/rng.js'); return ctx.Game.rng.create(seed); }

test('rng: same seed yields identical sequence', () => {
  const a = fresh(42), b = fresh(42);
  assert.deepStrictEqual([a.next(), a.next(), a.next()], [b.next(), b.next(), b.next()]);
});

test('rng: next() in [0,1)', () => {
  const r = fresh(7);
  for (let i = 0; i < 1000; i++) { const x = r.next(); assert.ok(x >= 0 && x < 1, '越界: '+x); }
});

test('rng: int(a,b) stays within inclusive bounds', () => {
  const r = fresh(123);
  for (let i = 0; i < 2000; i++) { const x = r.int(3, 9); assert.ok(x >= 3 && x <= 9 && Number.isInteger(x), '越界: '+x); }
});

test('rng: pick returns an element of the array', () => {
  const r = fresh(9); const arr = ['a','b','c'];
  for (let i = 0; i < 200; i++) assert.ok(arr.includes(r.pick(arr)));
});

test('rng: chance(1) always true, chance(0) always false', () => {
  const r = fresh(55);
  for (let i = 0; i < 50; i++) { assert.strictEqual(r.chance(1), true); assert.strictEqual(r.chance(0), false); }
});

module.exports = { cases };
```

- [ ] **Step 2: 跑测试确认失败**

Run: `node tests/run.js`
Expected: FAIL — `ENOENT ... js/rng.js`（文件不存在）

- [ ] **Step 3: 写实现 `js/rng.js`**

```js
// js/rng.js
(function (root) {
  'use strict';
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function create(seed) {
    var s = seed >>> 0;
    var next = mulberry32(s);
    return {
      seed: s,
      next: next,
      int: function (lo, hi) { return lo + Math.floor(next() * (hi - lo + 1)); },
      chance: function (p) { return next() < p; },
      pick: function (arr) { return arr[Math.floor(next() * arr.length)]; }
    };
  }
  root.Game = root.Game || {};
  root.Game.rng = { create: create };
})(typeof globalThis !== 'undefined' ? globalThis : this);
```

- [ ] **Step 4: 跑测试确认通过**

Run: `node tests/run.js`
Expected: `6 passed, 0 failed`

- [ ] **Step 5: 提交**

```bash
git add js/rng.js tests/rng.test.js
git commit -m "feat(P0): 带种子随机数 rng（mulberry32，可复现）"
```

---

## Task 3: 状态对象工厂 `state`

**Files:**
- Create: `js/state.js`
- Create: `tests/state.test.js`

**Interfaces:**
- Consumes: 无。
- Produces: `Game.state.createInitialState(seed)` → 纯 JSON 对象：
  - `seed:number`, `week:1`, `day:1`, `slot:0`, `ended:false`, `settledCount:0`
  - `attrs:{ stress:0 }`
  - `resources:{ money:2000, energy:100, fatigue:0 }`
  - `courses:[]`, `npcRelations:{}`, `flags:{}`, `consumedEvents:[]`, `readNodes:{}`
  - `location:'dorm'`, `intel:[]`, `appointments:[]`
  - 字段名严格对齐 spec §12.2 的状态清单（P0 只填占位值，逻辑在后续阶段填充）。

- [ ] **Step 1: 写失败测试**

```js
// tests/state.test.js
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

function initial(seed){ const ctx = H.makeContext(); H.load(ctx, 'js/state.js'); return ctx.Game.state.createInitialState(seed); }

test('state: initial cursor is week1 day1 slot0, not ended', () => {
  const s = initial(42);
  assert.strictEqual(s.week, 1);
  assert.strictEqual(s.day, 1);
  assert.strictEqual(s.slot, 0);
  assert.strictEqual(s.ended, false);
  assert.strictEqual(s.settledCount, 0);
});

test('state: seed stored in state', () => {
  assert.strictEqual(initial(42).seed, 42);
});

test('state: carries spec §12.2 keys', () => {
  const s = initial(1);
  for (const k of ['attrs','resources','courses','npcRelations','flags','consumedEvents','readNodes','location','intel','appointments']) {
    assert.ok(k in s, '缺字段 ' + k);
  }
});

test('state: fully JSON-serializable round-trip', () => {
  const s = initial(42);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(s)), s);
});

module.exports = { cases };
```

- [ ] **Step 2: 跑测试确认失败**

Run: `node tests/run.js`
Expected: FAIL — `ENOENT ... js/state.js`

- [ ] **Step 3: 写实现 `js/state.js`**

```js
// js/state.js
(function (root) {
  'use strict';
  function createInitialState(seed) {
    return {
      seed: seed >>> 0,
      week: 1, day: 1, slot: 0,
      ended: false,
      settledCount: 0,
      attrs: { stress: 0 },
      resources: { money: 2000, energy: 100, fatigue: 0 },
      courses: [],
      npcRelations: {},
      flags: {},
      consumedEvents: [],
      readNodes: {},
      location: 'dorm',
      intel: [],
      appointments: []
    };
  }
  root.Game = root.Game || {};
  root.Game.state = { createInitialState: createInitialState };
})(typeof globalThis !== 'undefined' ? globalThis : this);
```

- [ ] **Step 4: 跑测试确认通过**

Run: `node tests/run.js`
Expected: `10 passed, 0 failed`

- [ ] **Step 5: 提交**

```bash
git add js/state.js tests/state.test.js
git commit -m "feat(P0): 状态对象工厂 createInitialState（纯 JSON 可序列化）"
```

---

## Task 4: 四段制日历 `clock`

**Files:**
- Create: `js/clock.js`
- Create: `tests/clock.test.js`

**Interfaces:**
- Consumes: 读 `state.{week,day,slot,ended}`（由 `state` 产生）。
- Produces: `Game.clock`：
  - 常量 `SLOTS=['morning','midday','evening_class','golden']`、`WEEKS=18`、`DAYS=7`、`SPP=4`（每天段数）
  - `totalSlots(): number` → `18*7*4 = 504`
  - `index(state): number` → 绝对段索引 `0..503`，`((week-1)*DAYS + (day-1))*SPP + slot`
  - `slotName(state): string` → `SLOTS[slot]`
  - `advance(state): state` → 就地推进一格（早→中→晚课→黄金→次日→次周）；越过最后一格（week18 day7 golden）后置 `ended=true` 并停在终点；`ended` 为真时是幂等空操作。

- [ ] **Step 1: 写失败测试**

```js
// tests/clock.test.js
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

function ctx(){ const c = H.makeContext(); H.load(c, 'js/state.js'); H.load(c, 'js/clock.js'); return c; }
function fresh(){ const c = ctx(); return { clock: c.Game.clock, s: c.Game.state.createInitialState(1) }; }

test('clock: term is 504 slots', () => {
  const { clock } = fresh();
  assert.strictEqual(clock.totalSlots(), 504);
});

test('clock: start index 0, slotName morning', () => {
  const { clock, s } = fresh();
  assert.strictEqual(clock.index(s), 0);
  assert.strictEqual(clock.slotName(s), 'morning');
});

test('clock: 4 advances roll to next day', () => {
  const { clock, s } = fresh();
  clock.advance(s); // day1 slot1
  clock.advance(s); // slot2
  clock.advance(s); // slot3
  assert.strictEqual(s.day, 1); assert.strictEqual(s.slot, 3);
  clock.advance(s); // day2 slot0
  assert.strictEqual(s.day, 2); assert.strictEqual(s.slot, 0);
});

test('clock: 28 advances roll to next week', () => {
  const { clock, s } = fresh();
  for (let i = 0; i < 28; i++) clock.advance(s);
  assert.strictEqual(s.week, 2); assert.strictEqual(s.day, 1); assert.strictEqual(s.slot, 0);
});

test('clock: index equals absolute count of advances', () => {
  const { clock, s } = fresh();
  for (let i = 0; i < 57; i++) clock.advance(s);
  assert.strictEqual(clock.index(s), 57);
});

test('clock: last slot is week18 day7 golden, index 503', () => {
  const { clock, s } = fresh();
  for (let i = 0; i < 503; i++) clock.advance(s);
  assert.strictEqual(clock.index(s), 503);
  assert.strictEqual(s.week, 18); assert.strictEqual(s.day, 7);
  assert.strictEqual(clock.slotName(s), 'golden');
  assert.strictEqual(s.ended, false);
});

test('clock: one more past the end sets ended, idempotent after', () => {
  const { clock, s } = fresh();
  for (let i = 0; i < 503; i++) clock.advance(s);
  clock.advance(s);
  assert.strictEqual(s.ended, true);
  const before = JSON.stringify({w:s.week,d:s.day,sl:s.slot});
  clock.advance(s); // 幂等
  assert.strictEqual(JSON.stringify({w:s.week,d:s.day,sl:s.slot}), before);
});

module.exports = { cases };
```

- [ ] **Step 2: 跑测试确认失败**

Run: `node tests/run.js`
Expected: FAIL — `ENOENT ... js/clock.js`

- [ ] **Step 3: 写实现 `js/clock.js`**

```js
// js/clock.js
(function (root) {
  'use strict';
  var SLOTS = ['morning', 'midday', 'evening_class', 'golden'];
  var WEEKS = 18, DAYS = 7, SPP = 4;

  function totalSlots() { return WEEKS * DAYS * SPP; }

  function index(state) {
    return ((state.week - 1) * DAYS + (state.day - 1)) * SPP + state.slot;
  }

  function slotName(state) { return SLOTS[state.slot]; }

  function advance(state) {
    if (state.ended) return state;
    state.slot += 1;
    if (state.slot >= SPP) { state.slot = 0; state.day += 1; }
    if (state.day > DAYS) { state.day = 1; state.week += 1; }
    if (state.week > WEEKS) { state.week = WEEKS; state.day = DAYS; state.slot = SPP - 1; state.ended = true; }
    return state;
  }

  root.Game = root.Game || {};
  root.Game.clock = {
    SLOTS: SLOTS, WEEKS: WEEKS, DAYS: DAYS, SPP: SPP,
    totalSlots: totalSlots, index: index, slotName: slotName, advance: advance
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
```

- [ ] **Step 4: 跑测试确认通过**

Run: `node tests/run.js`
Expected: `17 passed, 0 failed`

- [ ] **Step 5: 提交**

```bash
git add js/clock.js tests/clock.test.js
git commit -m "feat(P0): 四段制日历 clock（504 段推进与结束判定）"
```

---

## Task 5: 结算与推进 `main`（P0 验收核心）

**Files:**
- Create: `js/main.js`
- Create: `tests/main.test.js`

**Interfaces:**
- Consumes: `Game.state.createInitialState`、`Game.clock.advance`、`Game.clock.totalSlots`。
- Produces: `Game.main`：
  - `settle(state)`：P0 占位结算——只做 `state.settledCount += 1`（P1 起替换为经济/属性/疲劳结算）。
  - `step(state)`：若未 `ended`，先 `settle(当前段)` 再 `advance`；`ended` 时是空操作。
  - `runHeadless(seed)`：`createInitialState(seed)` 后反复 `step` 直到 `ended`（带 `guard` 防死循环），返回最终 state。用于自动化验收。

- [ ] **Step 1: 写失败测试（含 P0 验收断言）**

```js
// tests/main.test.js
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

function loadGame(){ const c = H.makeContext(); ['state.js','rng.js','clock.js','main.js'].forEach(f => H.load(c, 'js/'+f)); return c; }

test('main: one step settles once and advances once', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(1);
  c.Game.main.step(s);
  assert.strictEqual(s.settledCount, 1);
  assert.strictEqual(c.Game.clock.index(s), 1);
});

test('main: ACCEPTANCE - clicking through settles all 504 slots then ends', () => {
  const c = loadGame();
  const s = c.Game.main.runHeadless(2026);
  assert.strictEqual(s.settledCount, 504, '应结算 504 段');
  assert.strictEqual(s.ended, true, '应结束学期');
  assert.strictEqual(s.week, 18);
  assert.strictEqual(c.Game.clock.slotName(s), 'golden');
});

test('main: step after ended is a no-op', () => {
  const c = loadGame();
  const s = c.Game.main.runHeadless(2026);
  const before = s.settledCount;
  c.Game.main.step(s);
  assert.strictEqual(s.settledCount, before);
});

test('main: runHeadless is deterministic across seeds (settle count constant)', () => {
  const c = loadGame();
  assert.strictEqual(c.Game.main.runHeadless(1).settledCount, c.Game.main.runHeadless(999).settledCount);
});

module.exports = { cases };
```

- [ ] **Step 2: 跑测试确认失败**

Run: `node tests/run.js`
Expected: FAIL — `ENOENT ... js/main.js`

- [ ] **Step 3: 写实现 `js/main.js`**

```js
// js/main.js
(function (root) {
  'use strict';
  function boot() {
    var G = root.Game;
    function settle(state) {
      // P0 占位：真正的经济/属性/疲劳结算在 P1 起接入。
      state.settledCount = (state.settledCount || 0) + 1;
      return state;
    }
    function step(state) {
      if (state.ended) return state;
      settle(state);
      G.clock.advance(state);
      return state;
    }
    function runHeadless(seed) {
      var s = G.state.createInitialState(seed);
      var guard = 0, max = G.clock.totalSlots() + 10;
      while (!s.ended && guard < max) { step(s); guard += 1; }
      return s;
    }
    G.main = { settle: settle, step: step, runHeadless: runHeadless };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
```

- [ ] **Step 4: 跑测试确认通过**

Run: `node tests/run.js`
Expected: `21 passed, 0 failed`（含验收断言）

- [ ] **Step 5: 提交**

```bash
git add js/main.js tests/main.test.js
git commit -m "feat(P0): 结算与推进 main（点完 504 段并结算，含验收测试）"
```

---

## Task 6: 最小 UI 循环（薄壳 + 浏览器验收）

**Files:**
- Create: `js/ui.js`
- Modify: `index.html`（Task 1 已引好 `<script src="js/ui.js">` 与 `#status`/`#next`；本任务只需确保 ui.js 内容生效，若无改动则不改）

**Interfaces:**
- Consumes: `Game.state.createInitialState`、`Game.clock.slotName`、`Game.clock.index`、`Game.main.step`。**只有此模块可碰 DOM。**
- Produces: `Game.ui.mount()`：取 `#next` 与 `#status`，用 `createInitialState(1)` 建局，点一次"下一段"调 `main.step` 并重绘；`ended` 后禁用按钮、显示"本学期结束（已结算 504 段）"。脚本载入时若浏览器存在 `document` 则自动 mount。
- 说明：`ui.js` **不进 Node 测试**（它依赖 `document`）；引擎正确性由 Task 2-5 覆盖，本任务用浏览器手动验收 + 复用 Task 5 的 `runHeadless` 结论。

- [ ] **Step 1: 写实现 `js/ui.js`**

```js
// js/ui.js
(function (root) {
  'use strict';
  function mount() {
    var doc = root.document;
    if (!doc) return;
    var G = root.Game;
    var state = G.state.createInitialState(1);
    var btn = doc.getElementById('next');
    var out = doc.getElementById('status');

    function render() {
      if (state.ended) {
        out.textContent = '本学期结束（已结算 ' + state.settledCount + ' 段）';
        btn.disabled = true;
        return;
      }
      out.textContent =
        '第' + state.week + '周 · 第' + state.day + '天 · ' + G.clock.slotName(state) +
        '（第 ' + G.clock.index(state) + ' / 504 段，已结算 ' + state.settledCount + '）';
    }

    btn.addEventListener('click', function () {
      G.main.step(state);
      render();
    });
    render();
  }

  root.Game = root.Game || {};
  root.Game.ui = { mount: mount };

  if (root.document) {
    if (root.document.readyState === 'loading') {
      root.document.addEventListener('DOMContentLoaded', mount);
    } else {
      mount();
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
```

- [ ] **Step 2: 确认逻辑层全绿（UI 不进 Node 测试，靠引擎测试兜底）**

Run: `node tests/run.js`
Expected: `21 passed, 0 failed`

- [ ] **Step 3: 浏览器手动验收（file:// 双击）**

操作：在文件管理器双击 `index.html`（Chrome/Edge）。
预期：
1. 页面显示 `第1周 · 第1天 · morning（第 0 / 504 段，已结算 0）`。
2. 点"下一段"逐格推进，计数递增；黄金段之后回到次日 `morning`。
3. 连续点到第 504 段（golden, week18 day7）后，按钮禁用并显示 `本学期结束（已结算 504 段）`。
4. 手机端（或浏览器 devtools 设备模拟）竖屏可读、按钮可单指点按。
5. 浏览器控制台无 `<script type=module>`/`fetch`/CORS 相关报错。

- [ ] **Step 4: 提交**

```bash
git add js/ui.js index.html
git commit -m "feat(P0): 最小 UI 循环——点完 504 段并结算，file:// 双击可玩"
```

---

## Self-Review（写完后自查）

**1. Spec 覆盖（对 §14 P0 行）**：
- 引擎骨架 → Task 1 脚手架 + 命名空间约定 ✓
- 段/周日历（4 段制）→ Task 4 ✓（SLOTS/504/推进/结束）
- 状态对象 → Task 3 ✓（含 §12.2 全部键位占位 + JSON 可序列化）
- rng → Task 2 ✓（带种子、可复现，存 `state.seed`）
- 最小 UI 循环（无内容）→ Task 6 ✓
- 验收"能点完 504 段并结算"→ Task 5 `runHeadless` 断言 `settledCount===504 && ended` ✓
- 明确不阻塞 P0 的：周计划模式、周报、`save`、`rules/effects/events`——均**不在本计划**，符合 spec（P2 之后 / P2 引入）。

**2. 占位扫描**：无 TBD/TODO/“稍后实现”/“类似 Task N”。`settle` 的"占位"是对 spec 授权 P0 无内容的**如实声明**（P1 替换），非计划漏洞；已注明替换点与去向。

**3. 类型/命名一致性**：
- 全程 `Game.state.createInitialState(seed)`、`Game.rng.create(seed)`、`Game.clock.{index,slotName,advance,totalSlots,SLOTS,WEEKS,DAYS,SPP}`、`Game.main.{settle,step,runHeadless}`、`Game.ui.mount` 一致。
- 状态游标统一 `week/day/slot`（1-based 周/日、0-based 段），`index` 为 0-based 绝对索引，测试与 UI 文案一致（UI 同时显示 `index` 与 `settledCount`）。
- 段键名 `morning/midday/evening_class/golden` 与 spec §2 四段一致。
- 加载顺序 `state→rng→clock→main→ui` 在 `index.html`（Task 1）与 `tests/main.test.js`（Task 5）一致。
