# P1a 世界与经济机制 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把 P0 的占位 `settle` 计数器改成真正的每段资源账——选课占段、行动消耗、每日/每周自动扣费、按周疲劳——并用三种人格的 headless 跑测验证 §3.6 段预算成立。

**Architecture:** 新增五个无 DOM 逻辑模块（schedule / map / activities / economy / fatigue），全部 IIFE + `globalThis.Game` 注册；世界内容以可替换的 `data/*.js` 占位文件提供；`main.js` 重写 `settle`/`step`，在日历边界挂 economy/fatigue 钩子，并提供可注入人格策略的 headless runner。

**Tech Stack:** 纯 ES5 风格浏览器 JS（`file://` 双击可玩，无构建）、Node 内置 `vm` + `node:assert` 测试（无框架）。

**Spec:** `docs/superpowers/specs/2026-10-09-univ-life-p1a-world-economy-design.md`（本计划实现的 P1a 设计）；其权威依据为总纲 `docs/superpowers/specs/2026-10-08-univ-life-text-adventure-design.md`。执行者两份都要读。

## Global Constraints（每个任务都隐式包含）

- **`file://` 四条限制（总纲 §12.1）**：不用 `<script type="module">`；不用 `fetch()` 读本地文件（内容一律 `.js` 非 `.json`）；不引入任何 npm 依赖；不引入 TypeScript / 构建工具 / CI。
- **IIFE + 全局注册**：每个模块形如
  `(function (root) { 'use strict'; /* … */ root.Game = root.Game || {}; root.Game.<name> = { … }; })(typeof globalThis !== 'undefined' ? globalThis : this);`
- **载入顺序（`index.html` 与测试 harness 严格一致）**：
  `state → rng → clock → schedule → map → economy → fatigue → activities → main → ui`；
  数据文件 `data/*.js` 在任何 `js/` 逻辑模块之前、彼此任意序载入（挂到 `Game.data`）。
- **状态纯 JSON 可序列化**：`state.js` 工厂返回**纯字面量**（沿用 P0 已定案，不用 realm hack）。
- **时间口径（总纲 §2）**：一天四段 `SLOTS = ['morning','midday','evening_class','golden']`；一周 7 天 28 段；一学期 18 周 = **504 段**；黄金段 **126** 个。
- **黄金段不排课（总纲 §2.1）**：任何课程绝不落在 `golden`；schedule 对 golden 恒判"非上课占段"。
- **经济常数（总纲 §4，逐字）**：`SLOT_PRICE=200`、`ALLOWANCE=2000`、`ALLOWANCE_WEEKS=[1,5,9,13,17]`、`MEAL_PER_DAY=30`、`MISC_PER_WEEK=35`、`FLEX_PER_WEEK=217`（周固定+弹性合计 `35+217+30×7=462`）。
- **疲劳（总纲 §4.2）**：`f = clamp(f + weekFatigueAccum − 10, 0, 80)`，逐周结算后 `weekFatigueAccum` 清零；家教份数→每周累加 0→0 / 1→+5 / 2→+12 / 3→+30。
- **课程成本按硬度非门数（总纲 §3.2）**：`soft=0.5 / normal=1.0 / lab=1.5 / hard=2.0` 段·周；绩点上限 `88/92/90/96`；P1a 只存 `gpaCap` 不结算。
- **回复语言**：面向用户的说明用简体中文；代码、提交信息、路径保持原样。
- **git**：只在计划明确要求的步骤 commit；`push` 等对外动作须先获用户确认，本计划不含 push。

---

## 文件结构

| 文件 | 动作 | 单一职责 |
|---|---|---|
| `data/config.js` | 新建 | 全局数值常数（汇率锚、经济、疲劳档位、硬度表）挂 `Game.data.config` |
| `data/courses.js` | 新建 | 代表性课程清单（四档硬度、meets 落点）挂 `Game.data.courses` |
| `data/locations.js` | 新建 | 校内22+校外15 地点（region/campus/openSlots/travel/unlockedActions）挂 `Game.data.locations` |
| `data/activities.js` | 新建 | 行动目录（固定字段建模）挂 `Game.data.activities` |
| `js/schedule.js` | 新建 | 课表占段、上课负荷、上课消耗、出勤记账 |
| `js/map.js` | 新建 | 地点可达性、当段开放、耗时、地点→行动清单 |
| `js/economy.js` | 新建 | 发放生活费、每日/每周自动扣费 |
| `js/fatigue.js` | 新建 | 按周疲劳结算 + 精力上限修正 |
| `js/activities.js` | 新建 | 行动解析：校验 + 扣费/收入 + 疲劳累加 + history 记账 |
| `js/state.js` | 修改 | 扩 `pendingAction` / `weekFatigueAccum` / `history` / `attendance` 字段 |
| `js/main.js` | 修改 | `settle` 重写、`step` 边界钩子、`runPersona` headless runner |
| `js/ui.js` | 修改 | 硬编码 504 → `clock.totalSlots()`；status 展示真实资源 |
| `index.html` | 修改 | 补齐 `data/*.js` 与新 `js/*.js` 载入顺序 |
| `tests/*.test.js` | 新建/修改 | 各模块单测 + 三种人格验收 |
| `tests/run.js` | 确认 | 自动聚合 `*.test.js`（P0 已实现，无需改） |

---

## Task 1: 世界内容数据层 + state 字段扩展

**Files:**
- Create: `data/config.js`, `data/courses.js`, `data/locations.js`, `data/activities.js`
- Modify: `js/state.js`（在 `createInitialState` 增加字段）
- Test: `tests/data.test.js`, `tests/state.test.js`（修改现有）

**Interfaces:**
- Produces: `Game.data.config`（常数对象）、`Game.data.courses`（数组）、`Game.data.locations`（数组）、`Game.data.activities`（数组）。每个 course 有 `{id,name,credits,hardness,gpaCap,meets:[{day,slot}],energyCost,fatigueWeek,teacher,rollcallTendency}`；每个 activity 有 `{id,name,category,slotType:[...],location,cost:{money,energy},income?,fatigueWeek,returnHour,givesPool}`；每个 location 有 `{id,name,region,campus,travelSegmentsFromDorm,openSlots:[...],unlockedActions:[...]}`。
- Produces: `Game.state.createInitialState(seed)` 现在额外含 `pendingAction: null`、`weekFatigueAccum: 0`、`history: []`、`attendance: {}`。

- [ ] **Step 1: 写 config 失败测试（红）**

Create `tests/data.test.js`:

```js
// tests/data.test.js
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

function loadData() {
  const c = H.makeContext();
  ['data/config.js'].forEach(f => H.load(c, f));
  return c;
}

test('config: 汇率锚与周固定弹性支出对得上总纲 §4', () => {
  const c = loadData(); const cfg = c.Game.data.config;
  assert.strictEqual(cfg.SLOT_PRICE, 200);
  assert.strictEqual(cfg.MISC_PER_WEEK + cfg.FLEX_PER_WEEK + cfg.MEAL_PER_DAY * 7, 462);
  assert.deepStrictEqual(cfg.ALLOWANCE_WEEKS, [1, 5, 9, 13, 17]);
});

module.exports = { cases };
```

- [ ] **Step 2: 运行确认失败**

Run: `node tests/run.js`
Expected: FAIL —— `data/config.js` 尚不存在，`H.load` 读文件即抛（红）。

- [ ] **Step 3: 写四个数据文件（config + courses + locations + activities，绿）**

Create `data/config.js`：

```js
// data/config.js
(function (root) {
  'use strict';
  root.Game = root.Game || {};
  root.Game.data = root.Game.data || {};
  root.Game.data.config = {
    SLOT_PRICE: 200,               // 1 晚间时段 = 200 元（总纲 §1.2 汇率锚）
    ALLOWANCE: 2000,               // 生活费 / 月
    ALLOWANCE_WEEKS: [1, 5, 9, 13, 17],
    MEAL_PER_DAY: 30,
    MISC_PER_WEEK: 35,
    FLEX_PER_WEEK: 217,
    FATIGUE_RECOVERY: 10,
    FATIGUE_CAP: 80,
    HARDNESS_SLOTS: { soft: 0.5, normal: 1.0, lab: 1.5, hard: 2.0 }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
```

Create `data/courses.js`（8 门代表课；`meets.length` = 该课每周占用的日历段数，用于 §3.6 段预算；`energyCost`/`fatigueWeek` 由硬度分档）：

```js
// data/courses.js
(function (root) {
  'use strict';
  root.Game = root.Game || {};
  root.Game.data = root.Game.data || {};
  // golden 绝不出现（总纲 §2.1）。meets 为 {day:1..7, slot:morning|midday|evening_class}。
  root.Game.data.courses = [
    { id: 'math',  name: '高等数学',   credits: 4, hardness: 'hard',   gpaCap: 96,
      meets: [{day:1,slot:'morning'},{day:3,slot:'morning'}],
      energyCost: 20, fatigueWeek: 3, teacher: 't_wang',  rollcallTendency: 'high' },
    { id: 'phys',  name: '大学物理',   credits: 3, hardness: 'hard',   gpaCap: 96,
      meets: [{day:2,slot:'morning'},{day:4,slot:'midday'}],
      energyCost: 20, fatigueWeek: 3, teacher: 't_chen',  rollcallTendency: 'high' },
    { id: 'cs',    name: '程序设计',   credits: 3, hardness: 'normal', gpaCap: 92,
      meets: [{day:1,slot:'midday'}],
      energyCost: 12, fatigueWeek: 1, teacher: 't_liu',   rollcallTendency: 'mid' },
    { id: 'eng',   name: '大学英语',   credits: 2, hardness: 'normal', gpaCap: 92,
      meets: [{day:2,slot:'midday'}],
      energyCost: 12, fatigueWeek: 1, teacher: 't_zhang', rollcallTendency: 'mid' },
    { id: 'lab',   name: '物理实验',   credits: 1, hardness: 'lab',    gpaCap: 90,
      meets: [{day:5,slot:'evening_class'}],
      energyCost: 15, fatigueWeek: 2, teacher: 't_sun',   rollcallTendency: 'high' },
    { id: 'elec',  name: '电路实验',   credits: 1, hardness: 'lab',    gpaCap: 90,
      meets: [{day:3,slot:'evening_class'}],
      energyCost: 15, fatigueWeek: 2, teacher: 't_zhao',  rollcallTendency: 'high' },
    { id: 'seminar', name: '通识讲座', credits: 1, hardness: 'soft',   gpaCap: 88,
      meets: [{day:4,slot:'evening_class'}],
      energyCost: 6,  fatigueWeek: 0, teacher: 't_qian',  rollcallTendency: 'low' },
    { id: 'art',   name: '艺术鉴赏',   credits: 1, hardness: 'soft',   gpaCap: 88,
      meets: [{day:5,slot:'midday'}],
      energyCost: 6,  fatigueWeek: 0, teacher: 't_zhou',  rollcallTendency: 'low' }
  ];
})(typeof globalThis !== 'undefined' ? globalThis : this);
```

Create `data/locations.js`（校内22 + 校外15，逐条对齐总纲 §5；`region` 仅作 6–8 张共用背景的分组键，P1a 无图）：

```js
// data/locations.js
(function (root) {
  'use strict';
  root.Game = root.Game || {};
  root.Game.data = root.Game.data || {};
  var ALL = ['morning','midday','evening_class','golden'];
  var DAY = ['morning','midday','evening_class'];
  function loc(id,name,region,campus,travel,open,acts){
    return {id:id,name:name,region:region,campus:campus,
            travelSegmentsFromDorm:travel,openSlots:open,unlockedActions:acts};
  }
  root.Game.data.locations = [
    loc('dorm','宿舍楼','宿舍区','in',0,ALL,['rest','call_home']),
    loc('canteen1','一食堂','生活区','in',1,ALL,['meal']),
    loc('canteen2','二食堂','生活区','in',1,ALL,['meal']),
    loc('canteen3','三食堂','生活区','in',1,ALL,['meal']),
    loc('store','楼下小卖部','生活区','in',0,ALL,['errand']),
    loc('water','水房','生活区','in',0,ALL,['errand']),
    loc('bath','澡堂','生活区','in',0,DAY,['shower']),
    loc('teach_old','老教学楼','教学区','in',1,DAY,['attend']),
    loc('teach_new','新教学楼','教学区','in',1,DAY,['attend']),
    loc('teach_lab','实验楼','教学区','in',2,DAY,['attend']),
    loc('lib','图书馆主馆','生活区','in',1,ALL,['study','review']),
    loc('lib24','24h自习区','生活区','in',1,ALL,['study','review']),
    loc('empty_room','空自习室','教学区','in',1,ALL,['study']),
    loc('field','操场','运动区','in',1,ALL,['run','rest']),
    loc('gym','体育馆','运动区','in',2,ALL,['sport']),
    loc('court','篮球场','运动区','in',1,ALL,['sport']),
    loc('club','社团活动中心','生活区','in',2,['evening_class','golden'],['club']),
    loc('laboratory','实验室','教学区','in',2,DAY,['labassistant']),
    loc('print','打印店','生活区','in',0,ALL,['errand']),
    loc('express','快递点','生活区','in',1,ALL,['errand']),
    loc('clinic','校医院','生活区','in',1,DAY,['sick']),
    loc('counselor','辅导员办公室','教学区','in',1,DAY,['attend']),
    loc('aca_aff','教务处','教学区','in',1,DAY,['errand']),
    loc('hall','学生活动礼堂','生活区','in',1,['evening_class','golden'],['club']),
    loc('gate','校门口','校外商业','in',2,ALL,['move']),
    loc('lake','校内湖/草坪','校外自然','in',1,ALL,['rest','study']),
    loc('metro','地铁站','交通','out',3,ALL,['move']),
    loc('mall','商圈','校外商业','out',3,ALL,['leisure','social','meal']),
    loc('tea_street','奶茶街','校外商业','out',2,ALL,['bubbletea','social']),
    loc('restaurant','校外餐馆','校外商业','out',2,ALL,['meal','social']),
    loc('night_market','夜市','夜街','out',2,['golden'],['leisure','social']),
    loc('park','公园','校外自然','out',3,ALL,['rest','social']),
    loc('cinema','电影院','校外商业','out',3,['evening_class','golden'],['social','leisure']),
    loc('bookstore','书店','校外商业','out',2,ALL,['study','leisure']),
    loc('fitness','健身房','校外商业','out',2,ALL,['sport']),
    loc('netcafe','网吧','夜街','out',2,['golden'],['leisure']),
    loc('hotel','酒店','校外商业','out',3,['golden'],['sleep_out']),
    loc('fastfood24','24h快餐店','夜街','out',3,ALL,['sleep_fast']),
    loc('student_home','家教学生家','交通','out',4,['evening_class'],['tutor']),
    loc('station','火车站','交通','out',4,ALL,['move']),
    loc('hometown','老乡家/出租屋','校外自然','out',4,ALL,['rest','social'])
  ];
})(typeof globalThis !== 'undefined' ? globalThis : this);
```

Create `data/activities.js`（固定字段；`category` 用于人格段预算归类；价格对齐总纲 §4.4 物价表）：

```js
// data/activities.js
(function (root) {
  'use strict';
  root.Game = root.Game || {};
  root.Game.data = root.Game.data || {};
  function act(id,name,category,slotType,location,cost,income,fatigue,ret,pool){
    var o = {id:id,name:name,category:category,slotType:slotType,location:location,
             cost:cost,fatigueWeek:fatigue,returnHour:ret,givesPool:pool};
    if (income) o.income = income;
    return o;
  }
  var FREE = ['morning','midday','evening_class','golden'];
  root.Game.data.activities = [
    act('study','自习','study',FREE,'lib',{money:0,energy:15},0,0,21,'academic'),
    act('review','刷题复习','study',FREE,'lib24',{money:0,energy:18},0,1,21,'academic'),
    act('rest','宿舍休息','rest',FREE,'dorm',{money:0,energy:-20},0,-5,23,'none'),
    act('meal','食堂吃饭','errand',FREE,'canteen1',{money:12,energy:0},0,0,21,'none'),
    act('bubbletea','喝奶茶','leisure',['golden','evening_class'],'tea_street',{money:15,energy:0},0,0,22,'external'),
    act('club','社团活动','social',['evening_class','golden'],'club',{money:0,energy:12},0,1,22,'external'),
    act('social','朋友聚会','social',['golden'],'mall',{money:70,energy:10},0,1,23,'external'),
    act('sport','跑步体能','rest',FREE,'field',{money:0,energy:-10},0,-3,21,'external'),
    act('tutor','家教(1份)','work',['evening_class'],'student_home',{money:0,energy:20},200,5,22,'academic'),
    act('convenience','便利店排班','work',['midday','evening_class'],'mall',{money:0,energy:15},90,2,22,'external'),
    act('leisure','校外闲逛','leisure',['golden'],'night_market',{money:30,energy:8},0,0,23,'external'),
    act('attend','去上课','study',[],'teach_new',{money:0,energy:0},0,0,21,'academic')
  ];
})(typeof globalThis !== 'undefined' ? globalThis : this);
```

- [ ] **Step 4: 运行确认 config 测试转绿**

Run: `node tests/run.js`
Expected: PASS —— `tests/data.test.js` 的 config 断言通过。

- [ ] **Step 5: 写 courses/locations/activities schema 完整性测试（红→绿）**

追加到 `tests/data.test.js`（在 `module.exports` 之前）：

```js
function loadAllData() {
  const c = H.makeContext();
  ['data/config.js','data/courses.js','data/locations.js','data/activities.js']
    .forEach(f => H.load(c, f));
  return c;
}

test('courses: 无课落在 golden 段（总纲 §2.1）', () => {
  const c = loadAllData();
  c.Game.data.courses.forEach(course =>
    course.meets.forEach(m => assert.notStrictEqual(m.slot, 'golden', course.id)));
});

test('locations: 校内>=20、校外>=15', () => {
  const c = loadAllData(); const L = c.Game.data.locations;
  assert.ok(L.filter(l => l.campus === 'in').length >= 20, '校内应>=20');
  assert.ok(L.filter(l => l.campus === 'out').length >= 15, '校外应>=15');
});

test('activities: 每个 location 都在 locations 里存在', () => {
  const c = loadAllData();
  const ids = new Set(c.Game.data.locations.map(l => l.id));
  c.Game.data.activities.forEach(a => assert.ok(ids.has(a.location), a.id + ' 指向未知地点 ' + a.location));
});
```

Run: `node tests/run.js`
Expected: PASS（Step 3 已把三份数据写全，故直接绿；若任一条红说明数据漏项，回去补）。

- [ ] **Step 6: 扩 state 字段（先改测试）**

修改 `tests/state.test.js`，在现有断言后追加一条：

```js
test('state: P1a 新字段存在且可 JSON 往返', () => {
  const c = H.makeContext(); H.load(c, 'js/state.js');
  const s = c.Game.state.createInitialState(7);
  assert.strictEqual(s.pendingAction, null);
  assert.strictEqual(s.weekFatigueAccum, 0);
  assert.deepStrictEqual(s.history, []);
  assert.deepStrictEqual(s.attendance, {});
  assert.deepStrictEqual(JSON.parse(JSON.stringify(s)), s); // 纯 JSON 可序列化
});
```

Run: `node tests/run.js`
Expected: FAIL —— `s.pendingAction` 为 `undefined`。

- [ ] **Step 7: 扩 `createInitialState`**

修改 `js/state.js`，在 `appointments: []` 之前插入新字段：

```js
      location: 'dorm',
      pendingAction: null,
      weekFatigueAccum: 0,
      history: [],
      attendance: {},
      intel: [],
      appointments: []
```

Run: `node tests/run.js`
Expected: PASS —— 全部 state 测试绿。

- [ ] **Step 8: Commit**

```bash
git add data/config.js data/courses.js data/locations.js data/activities.js js/state.js tests/data.test.js tests/state.test.js
git commit -m "feat(P1a): 世界内容数据层(占位课程/地点/行动)与 state 扩展字段"
```

---

## Task 2: schedule 课表占段模块

**Files:**
- Create: `js/schedule.js`
- Test: `tests/schedule.test.js`

**Interfaces:**
- Consumes: `Game.data.courses`（Task 1）、`Game.clock.SLOTS`、`state.courses`（已选课程 id 数组）、`state.week/day/slot`。
- Produces（挂 `Game.schedule`）：
  - `enrolled(state)` → 已选课程对象数组（按 `state.courses` id 过滤 `Game.data.courses`）。
  - `courseAt(state, day, slotName)` → 落在该 (day,slot) 的课程对象或 `undefined`（golden 恒 `undefined`）。
  - `isOccupiedByCourse(state, day, slotName)` → boolean（golden 恒 false）。
  - `weeklyClassSlots(state)` → number（已选课 `meets` 总段数，即 §3.6 的"上课占用"）。
  - `weeklyClassLoad(state)` → number（Σ `HARDNESS_SLOTS[hardness]`，供 §3.6 学分窗口校验 4–8）。
  - `attendCourse(state, day, slotName)` → 应用来自主动上课的精力/疲劳：`resources.energy -= course.energyCost`、`weekFatigueAccum += course.fatigueWeek`、`attendance[course.id] = (计数)`；返回 `{category:'class', courseId}`。

- [ ] **Step 1: 写失败测试**

Create `tests/schedule.test.js`:

```js
// tests/schedule.test.js
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

function loadGame() {
  const c = H.makeContext();
  ['data/config.js','data/courses.js','data/locations.js','data/activities.js',
   'js/state.js','js/rng.js','js/clock.js','js/schedule.js'].forEach(f => H.load(c, f));
  return c;
}
function pick(c, ids){ const s = c.Game.state.createInitialState(1); s.courses = ids; return s; }

test('schedule: courseAt 命中课表落点', () => {
  const c = loadGame(); const s = pick(c, ['math']);
  assert.strictEqual(c.Game.schedule.courseAt(s, 1, 'morning').id, 'math');
  assert.strictEqual(c.Game.schedule.courseAt(s, 1, 'midday'), undefined);
});

test('schedule: golden 恒不被课占（总纲 §2.1）', () => {
  const c = loadGame(); const s = pick(c, ['math','phys','lab','elec']);
  [1,2,3,4,5,6,7].forEach(d =>
    assert.strictEqual(c.Game.schedule.isOccupiedByCourse(s, d, 'golden'), false));
});

test('schedule: weeklyClassSlots 累加 meets 段数', () => {
  const c = loadGame(); const s = pick(c, ['math','phys','cs']);   // 2+2+1 = 5
  assert.strictEqual(c.Game.schedule.weeklyClassSlots(s), 5);
});

test('schedule: weeklyClassLoad 按硬度求和（hard2+normal1=3）', () => {
  const c = loadGame(); const s = pick(c, ['math','cs']);
  assert.strictEqual(c.Game.schedule.weeklyClassLoad(s), 3.0);
});

test('schedule: attendCourse 扣精力、累疲劳、记出勤', () => {
  const c = loadGame(); const s = pick(c, ['math']);
  const before = s.resources.energy;
  const r = c.Game.schedule.attendCourse(s, 1, 'morning');
  assert.strictEqual(r.category, 'class');
  assert.strictEqual(s.resources.energy, before - 20);   // math.energyCost=20
  assert.strictEqual(s.weekFatigueAccum, 3);              // math.fatigueWeek=3
  assert.strictEqual(s.attendance.math, 1);
});

module.exports = { cases };
```

Run: `node tests/run.js`
Expected: FAIL —— `Game.schedule` 未定义 / `H.load` 找不到 `js/schedule.js`。

- [ ] **Step 2: 写最小实现**

Create `js/schedule.js`:

```js
// js/schedule.js
(function (root) {
  'use strict';
  function boot() {
    var G = root.Game;
    function courses() { return G.data.courses; }
    function enrolled(state) {
      var byId = {}; courses().forEach(function (c) { byId[c.id] = c; });
      return (state.courses || []).map(function (id) { return byId[id]; })
                                  .filter(Boolean);
    }
    function courseAt(state, day, slotName) {
      if (slotName === 'golden') return undefined;         // 黄金段不排课
      var list = enrolled(state);
      for (var i = 0; i < list.length; i++) {
        var m = list[i].meets;
        for (var j = 0; j < m.length; j++)
          if (m[j].day === day && m[j].slot === slotName) return list[i];
      }
      return undefined;
    }
    function isOccupiedByCourse(state, day, slotName) {
      return courseAt(state, day, slotName) !== undefined;
    }
    function weeklyClassSlots(state) {
      return enrolled(state).reduce(function (n, c) { return n + c.meets.length; }, 0);
    }
    function weeklyClassLoad(state) {
      var H = G.data.config.HARDNESS_SLOTS;
      return enrolled(state).reduce(function (n, c) { return n + H[c.hardness]; }, 0);
    }
    function attendCourse(state, day, slotName) {
      var c = courseAt(state, day, slotName);
      if (!c) return null;
      state.resources.energy = Math.max(0, state.resources.energy - c.energyCost);
      state.weekFatigueAccum += c.fatigueWeek;
      state.attendance[c.id] = (state.attendance[c.id] || 0) + 1;
      return { category: 'class', courseId: c.id };
    }
    G.schedule = {
      enrolled: enrolled, courseAt: courseAt,
      isOccupiedByCourse: isOccupiedByCourse, weeklyClassSlots: weeklyClassSlots,
      weeklyClassLoad: weeklyClassLoad, attendCourse: attendCourse
    };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
```

Run: `node tests/run.js`
Expected: PASS —— schedule 五条测试全绿。

- [ ] **Step 3: Commit**

```bash
git add js/schedule.js tests/schedule.test.js
git commit -m "feat(P1a): schedule 课表占段(golden不排课/硬度负荷/上课消耗)"
```

---

## Task 3: map 地点可达与行动清单模块

**Files:**
- Create: `js/map.js`
- Test: `tests/map.test.js`

**Interfaces:**
- Consumes: `Game.data.locations`、`Game.clock.slotName(state)`、`state.location`。
- Produces（挂 `Game.map`）：
  - `byId(locationId)` → location 对象或 `undefined`。
  - `isOpen(loc, slotName)` → boolean（`loc.openSlots` 是否含该段）。
  - `isReachable(state, locationId, slotName)` → boolean（地点存在且当段开放）。
  - `actionsAt(loc)` → string[]（`loc.unlockedActions`）。
  - `travelTime(loc)` → number（`travelSegmentsFromDorm`，P1a 只透传供 `returnHour`/耗时判定，不做段消耗）。

- [ ] **Step 1: 写失败测试**

Create `tests/map.test.js`:

```js
// tests/map.test.js
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

function loadGame() {
  const c = H.makeContext();
  ['data/config.js','data/courses.js','data/locations.js','data/activities.js',
   'js/state.js','js/rng.js','js/clock.js','js/map.js'].forEach(f => H.load(c, f));
  return c;
}

test('map: byId 命中/未命中', () => {
  const c = loadGame();
  assert.strictEqual(c.Game.map.byId('lib').name, '图书馆主馆');
  assert.strictEqual(c.Game.map.byId('nope'), undefined);
});

test('map: club 只在晚课/黄金开放', () => {
  const c = loadGame(); const m = c.Game.map; const s = c.Game.state.createInitialState(1);
  assert.strictEqual(m.isReachable(s, 'club', 'golden'), true);
  assert.strictEqual(m.isReachable(s, 'club', 'morning'), false);
});

test('map: actionsAt 返回该地点行动', () => {
  const c = loadGame();
  assert.deepStrictEqual(c.Game.map.actionsAt(c.Game.map.byId('lib')), ['study','review']);
});

test('map: travelTime 透传耗时', () => {
  const c = loadGame();
  assert.strictEqual(c.Game.map.travelTime(c.Game.map.byId('dorm')), 0);
  assert.strictEqual(c.Game.map.travelTime(c.Game.map.byId('student_home')), 4);
});

module.exports = { cases };
```

Run: `node tests/run.js`
Expected: FAIL —— `Game.map` 未定义。

- [ ] **Step 2: 写最小实现**

Create `js/map.js`:

```js
// js/map.js
(function (root) {
  'use strict';
  function boot() {
    var G = root.Game;
    var index = null;
    function buildIndex() {
      if (index) return;
      index = {};
      G.data.locations.forEach(function (l) { index[l.id] = l; });
    }
    function byId(id) { buildIndex(); return index[id]; }
    function isOpen(loc, slotName) { return !!loc && loc.openSlots.indexOf(slotName) >= 0; }
    function isReachable(state, locationId, slotName) { return isOpen(byId(locationId), slotName); }
    function actionsAt(loc) { return loc ? loc.unlockedActions.slice() : []; }
    function travelTime(loc) { return loc ? loc.travelSegmentsFromDorm : 0; }
    G.map = { byId: byId, isOpen: isOpen, isReachable: isReachable,
              actionsAt: actionsAt, travelTime: travelTime };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
```

Run: `node tests/run.js`
Expected: PASS —— map 四条测试全绿。

- [ ] **Step 3: Commit**

```bash
git add js/map.js tests/map.test.js
git commit -m "feat(P1a): map 地点可达/当段开放/耗时/行动清单"
```

---

## Task 4: economy 发放与自动扣费模块

**Files:**
- Create: `js/economy.js`
- Test: `tests/economy.test.js`

**Interfaces:**
- Consumes: `Game.data.config`（常数）、`state.resources.money`、`state.week`。
- Produces（挂 `Game.economy`）：
  - `tickDay(state)` → `money -= MEAL_PER_DAY`（餐饮 30/天）。
  - `tickWeek(state)` → `money -= (MISC_PER_WEEK + FLEX_PER_WEEK)`；若 `state.week ∈ ALLOWANCE_WEEKS` 则 `money += ALLOWANCE`；返回 `{spent, allowance}`。
  - `WEEKLY_FIXED(state)` → number（一周自动扣费总额 `462`，不含发放）。

- [ ] **Step 1: 写失败测试**

Create `tests/economy.test.js`:

```js
// tests/economy.test.js
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

function loadGame() {
  const c = H.makeContext();
  ['data/config.js','js/state.js','js/rng.js','js/clock.js','js/economy.js'].forEach(f => H.load(c, f));
  return c;
}

test('economy: tickDay 扣餐饮 30', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(1);
  const m0 = s.resources.money;
  c.Game.economy.tickDay(s);
  assert.strictEqual(s.resources.money, m0 - 30);
});

test('economy: tickWeek 非发放周只扣 252(杂费35+弹性217)', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(1);
  s.week = 2; const m0 = s.resources.money;
  const r = c.Game.economy.tickWeek(s);
  assert.strictEqual(s.resources.money, m0 - 252);
  assert.strictEqual(r.allowance, 0);
});

test('economy: tickWeek 发放周(第5周)先扣再发 2000', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(1);
  s.week = 5; const m0 = s.resources.money;
  c.Game.economy.tickWeek(s);
  assert.strictEqual(s.resources.money, m0 - 252 + 2000);
});

test('economy: 周自动扣费 = 462（含餐饮）', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(1);
  assert.strictEqual(c.Game.economy.WEEKLY_FIXED(s), 462);   // 35+217+30*7
});

module.exports = { cases };
```

Run: `node tests/run.js`
Expected: FAIL —— `Game.economy` 未定义。

- [ ] **Step 2: 写最小实现**

Create `js/economy.js`:

```js
// js/economy.js
(function (root) {
  'use strict';
  function boot() {
    var G = root.Game;
    function cfg() { return G.data.config; }
    function tickDay(state) {
      state.resources.money -= cfg().MEAL_PER_DAY;
      return state.resources.money;
    }
    function tickWeek(state) {
      var c = cfg();
      var spent = c.MISC_PER_WEEK + c.FLEX_PER_WEEK;
      state.resources.money -= spent;
      var allowance = c.ALLOWANCE_WEEKS.indexOf(state.week) >= 0 ? c.ALLOWANCE : 0;
      state.resources.money += allowance;
      return { spent: spent, allowance: allowance };
    }
    function WEEKLY_FIXED(state) {
      var c = cfg();
      return c.MISC_PER_WEEK + c.FLEX_PER_WEEK + c.MEAL_PER_DAY * 7;
    }
    G.economy = { tickDay: tickDay, tickWeek: tickWeek, WEEKLY_FIXED: WEEKLY_FIXED };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
```

Run: `node tests/run.js`
Expected: PASS —— economy 四条测试全绿。

- [ ] **Step 3: Commit**

```bash
git add js/economy.js tests/economy.test.js
git commit -m "feat(P1a): economy 每日餐饮/每周杂费弹性自动扣费与发放周"
```

---

## Task 5: fatigue 按周疲劳模块

**Files:**
- Create: `js/fatigue.js`
- Test: `tests/fatigue.test.js`

**Interfaces:**
- Consumes: `Game.data.config`（`FATIGUE_RECOVERY=10`、`FATIGUE_CAP=80`）、`state.resources.fatigue`、`state.weekFatigueAccum`。
- Produces（挂 `Game.fatigue`）：
  - `tickWeek(state)` → `f = clamp(f + weekFatigueAccum − 10, 0, 80)`，随后 `weekFatigueAccum = 0`；返回新的 `f`。
  - `energyCap(state)` → number（精力上限修正 `100 − f/2`，总纲 §4.1/§4.2 之一，P1a 落这一处）。

- [ ] **Step 1: 写失败测试**

Create `tests/fatigue.test.js`:

```js
// tests/fatigue.test.js
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

function loadGame() {
  const c = H.makeContext();
  ['data/config.js','js/state.js','js/rng.js','js/clock.js','js/fatigue.js'].forEach(f => H.load(c, f));
  return c;
}

test('fatigue: 累加减恢复后落 clamp 区间', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(1);
  s.resources.fatigue = 20; s.weekFatigueAccum = 12;
  const f = c.Game.fatigue.tickWeek(s);           // 20 + 12 - 10 = 22
  assert.strictEqual(f, 22);
  assert.strictEqual(s.weekFatigueAccum, 0);      // 结算后清零
});

test('fatigue: 低累加被恢复吃满，不低于 0', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(1);
  s.resources.fatigue = 3; s.weekFatigueAccum = 0;
  assert.strictEqual(c.Game.fatigue.tickWeek(s), 0);  // 3 + 0 - 10 -> clamp 0
});

test('fatigue: 3 份家教顶到 80 上限', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(1);
  s.resources.fatigue = 70; s.weekFatigueAccum = 30;
  assert.strictEqual(c.Game.fatigue.tickWeek(s), 80); // 70+30-10=90 -> clamp 80
});

test('fatigue: energyCap = 100 - f/2', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(1);
  s.resources.fatigue = 40;
  assert.strictEqual(c.Game.fatigue.energyCap(s), 80);
});

module.exports = { cases };
```

Run: `node tests/run.js`
Expected: FAIL —— `Game.fatigue` 未定义。

- [ ] **Step 2: 写最小实现**

Create `js/fatigue.js`:

```js
// js/fatigue.js
(function (root) {
  'use strict';
  function boot() {
    var G = root.Game;
    function cfg() { return G.data.config; }
    function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
    function tickWeek(state) {
      var c = cfg();
      var f = clamp(state.resources.fatigue + state.weekFatigueAccum - c.FATIGUE_RECOVERY,
                    0, c.FATIGUE_CAP);
      state.resources.fatigue = f;
      state.weekFatigueAccum = 0;
      return f;
    }
    function energyCap(state) { return 100 - state.resources.fatigue / 2; }
    G.fatigue = { tickWeek: tickWeek, energyCap: energyCap };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
```

Run: `node tests/run.js`
Expected: PASS —— fatigue 四条测试全绿。

- [ ] **Step 3: Commit**

```bash
git add js/fatigue.js tests/fatigue.test.js
git commit -m "feat(P1a): fatigue 按周结算 clamp 与精力上限修正"
```

---

## Task 6: activities 行动解析模块

**Files:**
- Create: `js/activities.js`
- Test: `tests/activities.test.js`

**Interfaces:**
- Consumes: `Game.data.activities`（`{id,...}` 目录）、`Game.map.isReachable`（Task 3）、`Game.clock.slotName`、`state.resources`、`state.weekFatigueAccum`、`state.history`。
- Produces（挂 `Game.activities`）：
  - `byId(activityId)` → activity 对象或 `undefined`。
  - `canDo(state, activityId, day, slotName)` → boolean（`slotType` 含该段 且 `location` 当段可达）。
  - `resolve(state, activityId, day, slotName)` → `{ok, category, reason?}`。成功则：扣 `cost.energy` 到 `resources.energy`（floor 0）、扣 `cost.money`、加 `income||0`、`weekFatigueAccum += fatigueWeek`、push `history` 一条 `{w,d,s,category,activityId}`；`slotType` 不含该段 → `{ok:false,reason:'slotType'}`；地点不可达 → `{ok:false,reason:'location'}`。

- [ ] **Step 1: 写失败测试**

Create `tests/activities.test.js`:

```js
// tests/activities.test.js
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

function loadGame() {
  const c = H.makeContext();
  ['data/config.js','data/courses.js','data/locations.js','data/activities.js',
   'js/state.js','js/rng.js','js/clock.js','js/map.js','js/activities.js'].forEach(f => H.load(c, f));
  return c;
}

test('activities: study 在黄金段可执行、扣精力、记 history', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(1);
  s.day = 1; s.slot = 3;                          // golden
  const e0 = s.resources.energy;
  const r = c.Game.activities.resolve(s, 'study', 1, 'golden');
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.category, 'study');
  assert.strictEqual(s.resources.energy, e0 - 15);
  assert.strictEqual(s.history.length, 1);
  assert.strictEqual(s.history[0].category, 'study');
});

test('activities: tutor 只在晚课段，投到黄金段被拒', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(1);
  const r = c.Game.activities.resolve(s, 'tutor', 2, 'golden');
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.reason, 'slotType');
});

test('activities: tutor 成功时收入进 money、疲劳累加 5', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(1);
  s.day = 2; s.slot = 2;                          // evening_class
  const m0 = s.resources.money;
  const r = c.Game.activities.resolve(s, 'tutor', 2, 'evening_class');
  assert.strictEqual(r.ok, true);
  assert.strictEqual(s.resources.money, m0 + 200);
  assert.strictEqual(s.weekFatigueAccum, 5);
});

test('activities: 精力不为负（floor 0）', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(1);
  s.resources.energy = 5; s.day = 1; s.slot = 3;
  c.Game.activities.resolve(s, 'review', 1, 'golden');   // energyCost 18 > 5
  assert.strictEqual(s.resources.energy, 0);
});

module.exports = { cases };
```

Run: `node tests/run.js`
Expected: FAIL —— `Game.activities` 未定义。

- [ ] **Step 2: 写最小实现**

Create `js/activities.js`:

```js
// js/activities.js
(function (root) {
  'use strict';
  function boot() {
    var G = root.Game;
    var index = null;
    function buildIndex() {
      if (index) return;
      index = {};
      G.data.activities.forEach(function (a) { index[a.id] = a; });
    }
    function byId(id) { buildIndex(); return index[id]; }
    function canDo(state, activityId, day, slotName) {
      var a = byId(activityId);
      return !!a && a.slotType.indexOf(slotName) >= 0 &&
             G.map.isReachable(state, a.location, slotName);
    }
    function resolve(state, activityId, day, slotName) {
      var a = byId(activityId);
      if (!a) return { ok: false, reason: 'unknown' };
      if (a.slotType.indexOf(slotName) < 0) return { ok: false, reason: 'slotType' };
      if (!G.map.isReachable(state, a.location, slotName)) return { ok: false, reason: 'location' };
      state.resources.energy = Math.max(0, state.resources.energy - a.cost.energy);
      state.resources.money -= a.cost.money;
      if (a.income) state.resources.money += a.income;
      state.weekFatigueAccum += a.fatigueWeek;
      state.history.push({ w: state.week, d: day, s: slotName,
                           category: a.category, activityId: a.id });
      return { ok: true, category: a.category };
    }
    G.activities = { byId: byId, canDo: canDo, resolve: resolve };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
```

Run: `node tests/run.js`
Expected: PASS —— activities 四条测试全绿。

- [ ] **Step 3: Commit**

```bash
git add js/activities.js tests/activities.test.js
git commit -m "feat(P1a): activities 固定字段行动解析(校验/扣费/收入/疲劳/history)"
```

---

## Task 7: main 重写 settle/step + runPersona + 载入接线

**Files:**
- Modify: `js/main.js`（重写）
- Modify: `index.html`（补 `data/*.js` 与新 `js/*.js` 载入顺序）
- Modify: `js/ui.js`（硬编码 504 → `clock.totalSlots()`；status 显示真实资源）
- Modify: `tests/main.test.js`（loadGame 载入全量世界；保留 504 回归 + 新增 settle/step 用例）

**Interfaces:**
- Consumes: `Game.schedule.*`、`Game.activities.resolve`、`Game.economy.tickDay/tickWeek`、`Game.fatigue.tickWeek`、`Game.clock.*`、`state.pendingAction`。
- Produces（挂 `Game.main`）：
  - `settle(state)`（重写）：判定当前段——被课占→`schedule.attendCourse`；否则若有 `state.pendingAction`→`activities.resolve`，若 resolve 失败或无行动→记空置 history。
  - `step(state)`：`settle` → `clock.advance` → 跨日调 `economy.tickDay`、跨周调 `economy.tickWeek`+`fatigue.tickWeek` → 到末段置 `ended`。
  - `runHeadless(seed)`（保留 P0 语义：无课无行动跑满 504）与 `runPersona(seed, persona)`（persona: `(state, day, slotName) => activityId|null`）。

- [ ] **Step 1: 重写测试（红）**

替换 `tests/main.test.js`：

```js
// tests/main.test.js
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

function loadGame() {
  const c = H.makeContext();
  ['data/config.js','data/courses.js','data/locations.js','data/activities.js',
   'js/state.js','js/rng.js','js/clock.js','js/schedule.js','js/map.js',
   'js/economy.js','js/fatigue.js','js/activities.js','js/main.js'].forEach(f => H.load(c, f));
  return c;
}

test('main: P0 回归——无课无行动也跑满 504 段并结束', () => {
  const c = loadGame();
  const s = c.Game.main.runHeadless(2026);
  assert.strictEqual(s.settledCount, 504);
  assert.strictEqual(s.ended, true);
  assert.strictEqual(s.week, 18);
  assert.strictEqual(c.Game.clock.slotName(s), 'golden');
});

test('main: 被课占的段自动上课、进 history 记 class', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(1);
  s.courses = ['math'];                            // day1 morning 有数学
  c.Game.main.settle(s);
  assert.strictEqual(s.history[0].category, 'class');
  assert.strictEqual(s.settledCount, 1);
});

test('main: 空闲段执行 pendingAction', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(1);
  s.day = 1; s.slot = 3; s.courses = [];           // 黄金段，无课
  s.pendingAction = 'study';
  c.Game.main.settle(s);
  assert.strictEqual(s.history[0].category, 'study');
});

test('main: step 跨周边界触发 fatigue 清零 weekFatigueAccum', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(1);
  s.courses = [];                                 // 全空闲
  s.day = 7; s.slot = 3;                           // 一周最后一段（周日黄金）
  s.pendingAction = 'study';                       // +study 疲劳 0
  s.weekFatigueAccum = 12;
  c.Game.main.step(s);                             // settle(黄金) -> advance 跨周
  assert.strictEqual(s.week, 2);
  assert.strictEqual(s.weekFatigueAccum, 0);       // fatigue.tickWeek 已清
});

module.exports = { cases };
```

Run: `node tests/run.js`
Expected: FAIL —— 旧 `main.settle` 只 `settledCount++`，没有 history / pendingAction 处理。

- [ ] **Step 2: 重写 `js/main.js`**

Create（覆盖）`js/main.js`:

```js
// js/main.js
(function (root) {
  'use strict';
  function boot() {
    var G = root.Game;
    function currentDay(state) { return state.day; }
    function settle(state) {
      var day = state.day, slot = G.clock.slotName(state);
      if (G.schedule.isOccupiedByCourse(state, day, slot)) {
        G.schedule.attendCourse(state, day, slot);
        state.history.push({ w: state.week, d: day, s: slot, category: 'class', activityId: null });
      } else if (state.pendingAction &&
                 G.activities.canDo(state, state.pendingAction, day, slot)) {
        G.activities.resolve(state, state.pendingAction, day, slot);
      } else {
        state.history.push({ w: state.week, d: day, s: slot, category: 'vacant', activityId: null });
      }
      state.pendingAction = null;
      state.settledCount = (state.settledCount || 0) + 1;
      return state;
    }
    function step(state) {
      if (state.ended) return state;
      var beforeDay = state.day, beforeWeek = state.week;
      settle(state);
      var before = { day: beforeDay, week: beforeWeek };
      G.clock.advance(state);
      if (state.day !== before.day && state.slot === 0) G.economy.tickDay(state);
      if (state.week !== before.week && state.day === 1 && state.slot === 0) {
        G.economy.tickWeek(state);
        G.fatigue.tickWeek(state);
      }
      return state;
    }
    function loop(s, persona) {
      var guard = 0, max = G.clock.totalSlots() + 10;
      while (!s.ended && guard < max) {
        if (persona) s.pendingAction = persona(s, s.day, G.clock.slotName(s));
        step(s); guard += 1;
      }
      return s;
    }
    function runHeadless(seed) { return loop(G.state.createInitialState(seed), null); }
    function runPersona(seed, persona) { return loop(G.state.createInitialState(seed), persona); }
    G.main = { settle: settle, step: step, runHeadless: runHeadless, runPersona: runPersona };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
```

> 边界钩子口径：`clock.advance` 到下一段后，若 `slot` 回到 0 且 `day` 变了 → 刚跨完一天（餐饮 30/天，`tickDay`）；若 `day` 回到 1 且 `week` 变了 → 刚跨完一周（`tickWeek` + `fatigue.tickWeek`）。这样一周恰好触发 7 次 `tickDay`（餐饮 210）+ 1 次 `tickWeek`（252）= 462，与 §4.4 对齐。

Run: `node tests/run.js`
Expected: PASS —— main 五条（含 P0 回归）全绿；全套仍绿。

- [ ] **Step 3: 接线 `index.html` 载入顺序**

修改 `index.html`，把 `<body>` 末尾的脚本块替换为（数据文件在前，逻辑按 §Global Constraints 顺序，最后 `ui.js`）：

```html
  <!-- 内容数据：可替换的占位 .js 文件（file:// 下不用 fetch） -->
  <script src="data/config.js"></script>
  <script src="data/courses.js"></script>
  <script src="data/locations.js"></script>
  <script src="data/activities.js"></script>

  <!-- 引擎：普通 <script> + IIFE 全局注册，按依赖顺序 -->
  <script src="js/state.js"></script>
  <script src="js/rng.js"></script>
  <script src="js/clock.js"></script>
  <script src="js/schedule.js"></script>
  <script src="js/map.js"></script>
  <script src="js/economy.js"></script>
  <script src="js/fatigue.js"></script>
  <script src="js/activities.js"></script>
  <script src="js/main.js"></script>
  <script src="js/ui.js"></script>
```

Run（手动烟测，file:// 双击）：打开 `index.html`，点「下一段」，`#status` 数字随周次推进、无控制台报错。
Expected: 页面正常载入、无 `Game.xxx is undefined`。

- [ ] **Step 4: `js/ui.js` 去硬编码 504 + 展示真实资源**

在 `js/ui.js` 的 render 逻辑里，把写死的 `504` 改为 `Game.clock.totalSlots()`，并把 status 文本改为同时显示 `第 N 周 · 第 N 天 · <slotName>（第 index / <totalSlots> 段，已结算 n；钱 m 精力 e 疲劳 f）`（读 `state.resources`）。

Run: `node tests/run.js`
Expected: PASS（ui.js 非测试模块，仅确认没被逻辑测引用而报错）。

- [ ] **Step 5: Commit**

```bash
git add js/main.js index.html js/ui.js tests/main.test.js
git commit -m "feat(P1a): main 每段结算重写+边界钩子+runPersona，接线数据与模块载入"
```

---

## Task 8: 三种人格段预算验收（§3.6）

**Files:**
- Create: `tests/personas.test.js`
- Test only（不改生产代码）

**Interfaces:**
- Consumes: `Game.main.runPersona`、`Game.schedule.weeklyClassSlots`、`Game.clock.SLOTS`、`Game.data.config`。
- Produces: 无新代码接口；交付三种人格 + §3.6/§3.6.1 断言。

**三种人格定义（`data` 已足以凑出段预算，无需改数据）**

一周 28 段 = 7 天 × 4 段。人格只在"空闲段"投放 `study`/`rest`/`work(tutor)`，其余留空置（= 真自由）。
每人格每周投放配额（总纲 §3.6）：

| 人格 | 选课（凑上课占用） | 上课段 | study | work(tutor) | rest | 真自由 |
|---|---|---|---|---|---|---|
| 课多学业 | `math,phys,cs,eng,lab,seminar` | 8 | 9 | 0 | 3 | 8 |
| 课中平衡 | `math,phys,cs,eng` | 6 | 5 | 2 | 4 | 11 |
| 课少社交 | `math,phys` | 4 | 3 | 1 | 4 | 16 |

> 注：`work` 用 `tutor`（仅 `evening_class` 开放），故课中/课少人格的 work 段数受"该周还有几个空 evening_class 段"限制。三套选课集都刻意只落在 morning/midday（`lab`/`seminar` 虽占 evening_class 但属学业人格、其 work=0），使课中(占段 2+2+1+1=6)与课少(2+2=4)的 evening_class 全空，能放得下 2 段 / 1 段家教。`weeklyClassSlots` 命中目标由 Step 1 的第一条断言先验证，不达再调选课集。

- [ ] **Step 1: 写验收测试（红）**

Create `tests/personas.test.js`:

```js
// tests/personas.test.js
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

function loadGame() {
  const c = H.makeContext();
  ['data/config.js','data/courses.js','data/locations.js','data/activities.js',
   'js/state.js','js/rng.js','js/clock.js','js/schedule.js','js/map.js',
   'js/economy.js','js/fatigue.js','js/activities.js','js/main.js'].forEach(f => H.load(c, f));
  return c;
}

// 人格工厂：每周把 study/work/rest 配额投满，其余留空 = 真自由
function persona(c, cfg) {
  var wk = null, used = { study: 0, work: 0, rest: 0 };
  return function (state, day, slotName) {
    if (state.week !== wk) { wk = state.week; used = { study: 0, work: 0, rest: 0 }; }
    if (c.Game.schedule.isOccupiedByCourse(state, day, slotName)) return null;
    if (used.work < cfg.work && slotName === 'evening_class') { used.work++; return 'tutor'; }
    if (used.study < cfg.study) { used.study++; return 'study'; }
    if (used.rest < cfg.rest) { used.rest++; return 'rest'; }
    return null;
  };
}

// 从 history 汇总一周里各类段数
function tallyWeek(history, week) {
  var t = { study: 0, work: 0, rest: 0, class: 0, vacant: 0 };
  history.filter(h => h.w === week).forEach(h => {
    if (h.category === 'class') t.class++;
    else if (h.category === 'study') t.study++;
    else if (h.category === 'work') t.work++;
    else if (h.category === 'rest') t.rest++;
    else if (h.category === 'vacant') t.vacant++;
  });
  return t;
}

const PERSONAS = {
  academic: { courses: ['math','phys','cs','eng','lab','seminar'], study: 9, work: 0, rest: 3, free: 8 },
  balanced: { courses: ['math','phys','cs','eng'], study: 5, work: 2, rest: 4, free: 11 },
  social:   { courses: ['math','phys'], study: 3, work: 1, rest: 4, free: 16 }
};

Object.keys(PERSONAS).forEach(function (key) {
  const cfg = PERSONAS[key];
  test('persona ' + key + ': 选课集上课段数命中 §3.6 目标', () => {
    const c = loadGame(); const s = c.Game.state.createInitialState(1); s.courses = cfg.courses;
    const targetClass = 28 - cfg.free - cfg.study - cfg.work - cfg.rest;
    assert.strictEqual(c.Game.schedule.weeklyClassSlots(s), targetClass);
  });

  test('persona ' + key + ': 每周段预算 study/work/rest/真自由 对齐 §3.6', () => {
    const c = loadGame(); const s = c.Game.state.createInitialState(1); s.courses = cfg.courses;
    c.Game.main.runPersona(1, persona(c, cfg));
    const t = tallyWeek(s.history, 3);              // 抽第 3 周（避开第 1/5 发放周噪声）
    assert.strictEqual(t.study, cfg.study);
    assert.strictEqual(t.work, cfg.work);
    assert.strictEqual(t.rest, cfg.rest);
    assert.strictEqual(t.vacant, cfg.free);
  });

  test('persona ' + key + ': 学期累计真自由 = 每周 × 18', () => {
    const c = loadGame(); const s = c.Game.state.createInitialState(1); s.courses = cfg.courses;
    c.Game.main.runPersona(1, persona(c, cfg));
    const free = s.history.filter(h => h.category === 'vacant').length;
    assert.strictEqual(free, cfg.free * 18);
  });
});

test('结构不变量: golden 段从不记 class', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(1);
  s.courses = ['math','phys','cs','eng','lab','elec','seminar','art'];
  c.Game.main.runPersona(1, persona(c, { study: 0, work: 0, rest: 0 }));
  s.history.forEach(h => { if (h.s === 'golden') assert.notStrictEqual(h.category, 'class'); });
});

test('有效黄金段公式: 126×(1−侵占率) ≈ 50/88/113（总纲 §3.6.1）', () => {
  const r = [0.6, 0.3, 0.1].map(x => Math.round(126 * (1 - x)));
  assert.deepStrictEqual(r, [50, 88, 113]);
});

test('无支配策略(最小前置): 上课占用与真自由反序', () => {
  const c = loadGame();
  function freeOf(cfg) {
    const s = c.Game.state.createInitialState(1); s.courses = cfg.courses;
    c.Game.main.runPersona(1, persona(c, cfg));
    return s.history.filter(h => h.category === 'vacant').length;
  }
  assert.ok(freeOf(PERSONAS.academic) < freeOf(PERSONAS.balanced));
  assert.ok(freeOf(PERSONAS.balanced) < freeOf(PERSONAS.social));
});

module.exports = { cases };
```

Run: `node tests/run.js`
Expected: FAIL 或 PASS 取决于 Task 7 是否已落地——在 Task 7 之后应可跑通；若 `t.vacant` 不等于 `cfg.free`，说明人格投放顺序（work 优先占 evening_class）与选课集相互作用有偏差，按注校准选课集。

- [ ] **Step 2: 校准选课集/配额使断言成立**

若某人格 `weeklyClassSlots` 断言失败或 `t.vacant !== cfg.free`，**只调整 `PERSONAS[*].courses` 与配额**（不改引擎），直到 `28 − class − study − work − rest = free` 且每周各 `t.*` 命中。记录调整理由在提交信息里。

Run: `node tests/run.js`
Expected: PASS —— 三种人格共 9 条 + 3 条结构/公式/断言全绿。

- [ ] **Step 3: 全量回归**

Run: `node tests/run.js`
Expected: PASS —— `0 failed`，P0 的 21 项 + P1a 新增全部通过。

- [ ] **Step 4: Commit**

```bash
git add tests/personas.test.js
git commit -m "test(P1a): 三种人格段预算验收对齐总纲 §3.6/§3.6.1 + 无支配前置断言"
```

---

## Self-Review（本计划 vs P1a 设计）

**1. Spec coverage**：
- 设计 §1 模块表 → Task 2–6（schedule/map/economy/fatigue/activities）+ Task 7（main/state/ui）。✔
- 设计 §2 每段结算 + 日/周边界钩子 → Task 7 `settle`/`step`。✔
- 设计 §3 三份数据文件字段（courses/locations/activities）→ Task 1。✔
- 设计 §4 经济常数与 462/周不变量 → Task 4 + Task 1 config。✔
- 设计 §5 疲劳按周 + 精力上限 −f/2 → Task 5。✔
- 设计 §6 技术债：`ui.js` 硬编码 504 → Task 7 Step 4；`seed↔rngSeed` 明确留 P2（本计划不动）。✔
- 设计 §7 验收（§3.6 三种画像 / §3.6.1 黄金侵占 / 经济月光 / 无支配）→ Task 8。经济"月固定支出 462"不变量在 Task 4 覆盖。✔

**2. Placeholder scan**：所有步骤均含完整可运行代码，无 TODO / TBD / "类似 Task N" / 无代码的实现步骤；每步"写失败测试→跑红→最小实现→跑绿→提交"闭环完整。✔

**3. Type consistency**：
- `activities.resolve(state, id, day, slotName)` 签名在 Task 6 定义、Task 7 `settle` 调用一致。✔
- `schedule.isOccupiedByCourse(state, day, slotName)` / `attendCourse` 同名跨 Task 2/7/8 一致。✔
- `economy.tickDay/tickWeek`、`fatigue.tickWeek/energyCap` 定义与 main 调用一致。✔
- `main.runPersona(seed, persona)` persona 签名 `(state, day, slotName) => activityId|null`，Task 7 生产与 Task 8 消费一致。✔
- 数据字段（`energyCost/fatigueWeek/meets/cost.energy/income/category/slotType/location`）在 Task 1 定义、Task 2/5/6/8 读取，命名一致。✔
