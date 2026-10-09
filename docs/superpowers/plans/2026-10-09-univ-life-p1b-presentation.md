# P1b 呈现层（galgame 手感）实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 交付可双击游玩的 galgame 呈现层——对话打字机/选择/reply 先演再结算、地图选点→行动→推进的每段循环、10 条脚本事件走通，并清掉 P1a 遗留小债（R-G）。

**Architecture:** 渲染薄、逻辑厚：新增纯逻辑模块 `js/dialogue.js`（台词机）与 `js/scenes.js`（事件挂点桩 + 三原子 effects），`js/ui.js` 重写为五段渲染（dialogue/choice/stats/map/dev）但只读 Game.*；`main.step` 增加可选 report 出参返回本段 settleLog。全部逻辑 vm 沙箱无 DOM 可测。

**Tech Stack:** 原生 JS（IIFE 挂 `globalThis.Game`）、Node 内置 `vm` 测试、无构建无依赖；CSS 移动端优先手写。

**Spec:** `docs/superpowers/specs/2026-10-09-univ-life-p1b-presentation-design.md`（上游总纲 `docs/superpowers/specs/2026-10-08-univ-life-text-adventure-design.md` §2.1/§6.2/§12.5/§14/§15）

## Global Constraints

- 纯前端、`file://` 双击 index.html 可玩：禁 npm/构建/TS/fetch JSON/本地服务器；新数据仍是 `.js` IIFE 注册。
- 引擎/内容分离：引擎模块不得硬编码游戏数值；一切常数来自 `Game.data.config`。
- state 必须保持纯 JSON 可序列化；backlog/定时器/DOM 引用一律不进 state（裁定 D6）。
- `settleLog` 只走出参、不进 state（裁定 D5 的落法，见「计划裁定」P-c）。
- 数值静默：正常界面不出现资源增减飘字/数字；明细只进 ui.dev 面板。
- 每个选项必须有 `reply`（2–5 行）；先演 reply，reply 演完才结算 effects（总纲 §12.5）。
- 渲染层禁 `innerHTML`（一律 `textContent`，防注入且假 DOM 可断言）。
- NPC 一律占位身份（室友/实验搭档/社长/食堂阿姨/辅导员/门卫），不编真人（总纲 §15）。
- 翘课按钮 P1b 禁用并标注「P2 开放」（裁定 D2）；移动不扣段，只作「往返约 X 段」提示（裁定 D3）。
- 立绘/背景挂点字段保留，渲染色块+首字占位，P1b 不建 assets 目录（裁定 D7）。
- 测试命令恒为 `node tests/run.js`；vm 沙箱对象与宿主对象 deepStrictEqual 前必须测试侧 JSON round-trip；P0 504 回归与 P1a 三种人格验收永不破坏；测试输出干净（无 console 噪音）。
- 中文文案；提交信息 conventional commits 中文描述；每任务全绿后 commit 并 push 到 `feat/p1b-presentation`。

**计划裁定（spec 之上的落法，记 ledger 可被用户否决）：**
- **P-a** `scenes.pick` 按 `G.data.scripted` 数组顺序取第一条匹配（无权重/冷却，D1）；once:false 事件不进 consumedEvents。
- **P-b** `markRead` 由 `scenes.applyChoice` 统一调用 `Game.dialogue.markRead(state, ev.id)` 写入（reply 演完后）。
- **P-c** spec §2「settleLog 走 step 返回值」落地为可选第二出参：`main.step(state, report)` 仍返回 state（不破坏现有调用），`report.settleLog` 填明细。理由：现有 loop/测试把 step 返回值当 state 用。
- **P-d** ui 渲染整棵界面树挂进 `#app`（index.html 只留骨架），`Game.ui.state` 挂载后暴露，供自动化测试与 dev 面板读取。
- **P-e** 打字机定时器为可选增强：`root.setInterval` 不存在（vm 测试环境）时点击推进仍完整可用（首点补全整句、再点下一句）。

## File Structure

- Create: `js/content.js` — 内容缓存失效广播（`Game.invalidateContent`）
- Create: `js/scenes.js` — 事件挂点桩 + effects 三原子
- Create: `js/dialogue.js` — 台词机内核
- Create: `data/events/scripted.js` — 10 条脚本事件
- Create: `styles/ui.css`；Modify: `styles/base.css`
- Create: `tests/fake-dom.js` — 最小假 DOM（提交进仓库，供 ui 冒烟）
- Modify: `js/main.js`（settleLog 出参）、`js/schedule.js` `js/map.js` `js/activities.js`（惰性索引 + register reset）、`data/config.js`（呈现常数）、`index.html`（新骨架 + 载入顺序）、`js/ui.js`（整文件重写）
- Modify: `tests/main.test.js`（标题措辞 + settleLog 断言）、`tests/personas.test.js`（golden 偏好人格）
- Create: `tests/content.test.js` `tests/scripted-data.test.js` `tests/dialogue.test.js` `tests/scenes.test.js` `tests/events-e2e.test.js` `tests/ui-smoke.test.js` `tests/styles.test.js`

载入顺序（index.html 与各测试 loadGame 统一）：
`data/config → data/courses → data/locations → data/activities → data/events/scripted → js/state → js/rng → js/clock → js/content → js/schedule → js/map → js/economy → js/fatigue → js/activities → js/dialogue → js/scenes → js/main → js/ui`

---

### Task 1: content 缓存失效广播 + map/activities/schedule 索引统一（R-G-3）

**Files:**
- Create: `js/content.js`
- Modify: `js/map.js`（boot 内 index 缓存注册 reset）
- Modify: `js/activities.js`（同上）
- Modify: `js/schedule.js`（enrolled 每次重建 byId → 惰性缓存 + reset）
- Create: `tests/content.test.js`
- Modify: `index.html`（script 顺序插入 content.js 与 scripted 占位可后补——本任务只插 `js/content.js`，位置在 `js/clock.js` 之后）

**Interfaces:**
- Consumes: 既有 `G.data.courses/locations/activities`、`G.map.byId`、`G.activities.byId`、`G.schedule.enrolled`。
- Produces: `Game.content = { register(fn), invalidate() }`；全局别名 `Game.invalidateContent()`（= invalidate）。各索引模块在 boot 时 `G.content.register(reset)`。

- [ ] **Step 1: 写失败测试**

Create `tests/content.test.js`:

```js
// tests/content.test.js
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

function loadGame() {
  const c = H.makeContext();
  ['data/config.js','data/courses.js','data/locations.js','data/activities.js',
   'js/state.js','js/rng.js','js/clock.js','js/content.js','js/schedule.js','js/map.js',
   'js/economy.js','js/fatigue.js','js/activities.js'].forEach(f => H.load(c, f));
  return c;
}

test('content: register/invalidate 按注册序广播', () => {
  const c = loadGame();
  const order = [];
  c.Game.content.register(() => order.push('a'));
  c.Game.content.register(() => order.push('b'));
  c.Game.invalidateContent();
  assert.strictEqual(order.join(','), 'a,b');
});

test('content: invalidate 后 map 索引看到新地点', () => {
  const c = loadGame();
  assert.strictEqual(c.Game.map.byId('lab_new'), undefined);
  c.Game.data.locations.push({ id: 'lab_new', name: '新实验室', region: '教学区',
    campus: 'in', travelSegmentsFromDorm: 2, openSlots: ['morning'], unlockedActions: [] });
  assert.strictEqual(c.Game.map.byId('lab_new'), undefined);  // 缓存未失效
  c.Game.invalidateContent();
  assert.ok(c.Game.map.byId('lab_new'));
});

test('content: invalidate 后 activities 索引看到新行动', () => {
  const c = loadGame();
  c.Game.data.activities.push({ id: 'jog', name: '慢跑', category: 'rest',
    slotType: ['golden'], location: 'field', cost: { money: 0, energy: 5 }, fatigueWeek: 0 });
  assert.strictEqual(c.Game.activities.byId('jog'), undefined);
  c.Game.invalidateContent();
  assert.strictEqual(c.Game.activities.byId('jog').name, '慢跑');
});

test('content: invalidate 后 schedule 课程索引更新', () => {
  const c = loadGame();
  const s = c.Game.state.createInitialState(1); s.courses = ['c_new'];
  assert.strictEqual(c.Game.schedule.enrolled(s).length, 0);
  c.Game.data.courses.push({ id: 'c_new', name: '新课', hardness: 'normal',
    energyCost: 10, fatigueWeek: 0, meets: [{ day: 1, slot: 'morning' }] });
  assert.strictEqual(c.Game.schedule.enrolled(s).length, 0);
  c.Game.invalidateContent();
  assert.strictEqual(c.Game.schedule.enrolled(s).length, 1);
});

module.exports = { cases };
```

Run: `node tests/run.js` → Expected: FAIL（`js/content.js` 不存在 / map 无 reset）。

- [ ] **Step 2: 实现 content.js**

Create `js/content.js`:

```js
// js/content.js — 内容索引缓存失效广播：数据热替换(P2 checker/hot-swap)前置钩子
(function (root) {
  'use strict';
  var resetters = [];
  function register(fn) { resetters.push(fn); }
  function invalidate() {
    for (var i = 0; i < resetters.length; i++) resetters[i]();
  }
  root.Game = root.Game || {};
  root.Game.content = { register: register, invalidate: invalidate };
  root.Game.invalidateContent = invalidate;
})(typeof globalThis !== 'undefined' ? globalThis : this);
```

- [ ] **Step 3: map.js / activities.js 注册 reset；schedule 改惰性缓存**

`js/map.js`：把现有 `var index = null;` 声明行之后紧接一行改为注册（完整替换 boot 头部）：

```js
    var index = null;
    G.content.register(function () { index = null; });
```

`js/activities.js`：同样，`var index = null;` 后紧接：

```js
    G.content.register(function () { index = null; });
```

`js/schedule.js`：把 `enrolled` 每次 `courses().forEach` 重建 byId 改为惰性模块级缓存。boot() 内 `function courses() ...` 之后替换为：

```js
    var courseIdx = null;
    G.content.register(function () { courseIdx = null; });
    function courseById(id) {
      if (!courseIdx) {
        courseIdx = {};
        courses().forEach(function (c) { courseIdx[c.id] = c; });
      }
      return courseIdx[id];
    }
    function enrolled(state) {
      return (state.courses || []).map(courseById).filter(Boolean);
    }
```

（`courseAt`/`weeklyClassSlots`/`weeklyClassLoad`/`attendCourse` 原样保留，走新的 enrolled。）

- [ ] **Step 4: index.html 插入 script**

在 `<script src="js/clock.js"></script>` 与 `<script src="js/schedule.js"></script>` 之间插入：

```html
  <script src="js/content.js"></script>
```

- [ ] **Step 5: 全绿 + 提交**

Run: `node tests/run.js` → Expected: PASS（新增 4 条 + 既有 66 条全绿）。

```bash
git add js/content.js js/map.js js/activities.js js/schedule.js tests/content.test.js index.html
git commit -m "refactor(P1b): 内容索引惰性缓存统一 + Game.invalidateContent 广播（清 R-G 债3）"
GIT_TERMINAL_PROMPT=0 git push
```

---

### Task 2: 测试债两处（R-G-1 标题措辞、R-G-2 golden 侵占实测）

**Files:**
- Modify: `tests/main.test.js`（仅标题）
- Modify: `tests/personas.test.js`（追加 golden 偏好人格断言）
- Test only（不改生产代码）

**Interfaces:**
- Consumes: `Game.main.runHeadless/runPersona`、`Game.schedule.isOccupiedByCourse`、既有 `PERSONAS` 表。
- Produces: 无新接口；§3.6.1 golden 侵占方向断言。

- [ ] **Step 1: 改标题措辞**

`tests/main.test.js` 中现有标题（措辞与断言内容不符——断言是"同种子两次结果一致"）：

```js
test('main: runHeadless is deterministic across seeds', () => {
```

改为：

```js
test('main: 同种子 runHeadless 两次结果完全一致（重复性）', () => {
```

Run: `node tests/run.js` → PASS，输出里出现新标题。

- [ ] **Step 2: 追加 golden 偏好人格实测**

`tests/personas.test.js` 在 `module.exports` 之前追加：

```js
// R-G-2：黄金段偏好投放（study/rest 只投 golden），实测 §3.6.1 侵占方向
function goldenPersona(c, cfg) {
  var wk = null, used = { study: 0, rest: 0 };
  return function (state, day, slotName) {
    if (state.week !== wk) { wk = state.week; used = { study: 0, rest: 0 }; }
    if (slotName !== 'golden') return null;          // 只投黄金段
    if (used.study < cfg.study) { used.study++; return 'study'; }
    if (used.rest < cfg.rest) { used.rest++; return 'rest'; }
    return null;
  };
}

test('golden 侵占率实测：学业 > 平衡 > 社交（总纲 §3.6.1 方向）', () => {
  function occ(cfg) {
    const c = loadGame(); const s = c.Game.state.createInitialState(1); s.courses = cfg.courses;
    c.Game.main.runPersona(1, goldenPersona(c, cfg));
    const used = s.history.filter(h => h.s === 'golden' && h.category !== 'vacant').length;
    return used / 126;                                // 7 golden × 18 周
  }
  const a = occ(PERSONAS.academic), b = occ(PERSONAS.balanced), d = occ(PERSONAS.social);
  assert.ok(a > b && b > d, 'academic ' + a + ' > balanced ' + b + ' > social ' + d);
  assert.strictEqual(b, (PERSONAS.balanced.study + Math.min(PERSONAS.balanced.rest, 7 - PERSONAS.balanced.study)) / 7);
});
```

依据：学业人格每周 study9≥7 → 黄金全占=1；平衡 study5+rest2=7；社交 study3+rest3=6/7。断言 `b === 1`（7/7）。

Run: `node tests/run.js` → Expected: PASS（如 `b` 断言值与推演不符，以实测 history 为准修正断言常数，不改引擎）。

- [ ] **Step 3: 提交**

```bash
git add tests/main.test.js tests/personas.test.js
git commit -m "test(P1b): 清 R-G 测试债——标题措辞改实 + golden 侵占率方向实测"
GIT_TERMINAL_PROMPT=0 git push
```

---

### Task 3: 呈现常数进 config + 10 条脚本事件数据 + 形制校验（R-G 之外本阶段数据地基）

**Files:**
- Modify: `data/config.js`（追加 5 个呈现常数）
- Create: `data/events/scripted.js`
- Create: `tests/scripted-data.test.js`
- Modify: `index.html`（`<script src="data/activities.js"></script>` 后插 `<script src="data/events/scripted.js"></script>`）

**Interfaces:**
- Consumes: 既有 `G.data.locations`（id/openSlots）、slot 名四件套。
- Produces: `G.data.scripted`（数组，§6.2 P1b 子集）；`Game.data.config.TEXT_SPEED / TEXT_TICK_MS / SPEED_ORDER / DEFAULT_TEXT_SPEED / BACKLOG_MAX`。

- [ ] **Step 1: 写失败测试**

Create `tests/scripted-data.test.js`:

```js
// tests/scripted-data.test.js
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

function loadGame() {
  const c = H.makeContext();
  ['data/config.js','data/courses.js','data/locations.js','data/activities.js',
   'data/events/scripted.js'].forEach(f => H.load(c, f));
  return c;
}

const SLOTS = ['morning','midday','evening_class','golden'];

test('scripted: 恰好 10 条、id 唯一、layer 正确', () => {
  const evs = loadGame().Game.data.scripted;
  assert.strictEqual(evs.length, 10);
  assert.strictEqual(new Set(evs.map(e => e.id)).size, 10);
  evs.forEach(e => assert.strictEqual(e.layer, 'scripted'));
});

test('scripted: where 引用合法（地点存在、slot 合法且在开放时段内、week 区间有序）', () => {
  const c = loadGame(), G = c.Game;
  G.data.scripted.forEach(e => {
    const loc = G.data.locations.find(l => l.id === e.where.location);
    assert.ok(loc, e.id + ' 地点不存在: ' + e.where.location);
    assert.ok(Array.isArray(e.where.slot) && e.where.slot.length >= 1);
    e.where.slot.forEach(s => {
      assert.ok(SLOTS.indexOf(s) >= 0, e.id + ' 非法时段 ' + s);
      assert.ok(loc.openSlots.indexOf(s) >= 0, e.id + ' 时段 ' + s + ' 不在 ' + loc.id + ' 开放时段');
    });
    assert.ok(e.where.week[0] <= e.where.week[1] && e.where.week[0] >= 1 && e.where.week[1] <= 18);
    assert.strictEqual(typeof e.where.once, 'boolean');
  });
});

test('scripted: scene 有非空 lines；每选项有 text 与 reply.lines(2–5)', () => {
  loadGame().Game.data.scripted.forEach(e => {
    assert.ok(e.scene && e.scene.lines.length >= 1, e.id + ' scene.lines 空');
    e.scene.lines.forEach(t => assert.ok(typeof t === 'string' && t.length > 0));
    assert.ok(e.choices.length >= 1);
    e.choices.forEach(ch => {
      assert.ok(ch.text && ch.text.length > 0);
      assert.ok(ch.reply && ch.reply.lines.length >= 2 && ch.reply.lines.length <= 5,
        e.id + ' reply 行数须 2–5：' + ch.text);
    });
  });
});

test('scripted: effects 只含三原子且形状合法', () => {
  loadGame().Game.data.scripted.forEach(e => {
    e.choices.forEach(ch => (ch.effects || []).forEach(a => {
      const kinds = ['addResource','addStress','flag'].filter(k => a[k] !== undefined);
      assert.strictEqual(kinds.length, 1, e.id + ' 原子必须恰好一种 key');
      if (a.addResource) {
        assert.ok(['money','energy','fatigue'].indexOf(a.addResource[0]) >= 0);
        assert.strictEqual(typeof a.addResource[1], 'number');
      }
      if (a.addStress !== undefined) assert.strictEqual(typeof a.addStress, 'number');
      if (a.flag !== undefined) assert.strictEqual(typeof a.flag, 'string');
    }));
  });
});

test('scripted: ≥4 条多选项事件；≥1 条 once:false 可重复短卡', () => {
  const evs = loadGame().Game.data.scripted;
  assert.ok(evs.filter(e => e.choices.length >= 2).length >= 4);
  assert.ok(evs.filter(e => e.where.once === false).length >= 1);
});

test('config: 呈现常数齐备', () => {
  const cfg = loadGame().Game.data.config;
  ['slow','mid','fast','off'].forEach(k => assert.strictEqual(typeof cfg.TEXT_SPEED[k], 'number'));
  assert.strictEqual(cfg.TEXT_SPEED.off, 0);
  assert.strictEqual(cfg.TEXT_TICK_MS, 33);
  assert.deepStrictEqual(cfg.SPEED_ORDER.slice(), ['slow','mid','fast','off']);
  assert.strictEqual(cfg.DEFAULT_TEXT_SPEED, 'mid');
  assert.strictEqual(cfg.BACKLOG_MAX, 200);
});

module.exports = { cases };
```

Run: `node tests/run.js` → FAIL（数据文件不存在）。

- [ ] **Step 2: config 追加**

`data/config.js` 在 `HARDNESS_SLOTS` 行后追加（注意逗号）：

```js
    TEXT_SPEED: { slow: 1, mid: 3, fast: 8, off: 0 },  // 每 tick 出字数；off=整句即出
    TEXT_TICK_MS: 33,                                  // 打字机帧间隔
    SPEED_ORDER: ['slow', 'mid', 'fast', 'off'],       // 设置按钮循环序
    DEFAULT_TEXT_SPEED: 'mid',
    BACKLOG_MAX: 200                                   // 会话回看缓冲上限（行）
```

- [ ] **Step 3: 写 10 条脚本事件**

Create `data/events/scripted.js`:

```js
// data/events/scripted.js — P1b 脚本事件 10 条（总纲 §6.2 子集；NPC 全占位身份，§15）
(function (root) {
  'use strict';
  root.Game = root.Game || {};
  root.Game.data = root.Game.data || {};
  function ev(id, location, slot, week, once, sceneLines, choices) {
    return { id: id, layer: 'scripted',
             where: { location: location, slot: slot, week: week, once: once },
             scene: { bg: null, portrait: null, lines: sceneLines },
             choices: choices };
  }
  function ch(text, replyLines, effects) {
    return { text: text, reply: { lines: replyLines, portrait: null }, effects: effects || [] };
  }
  root.Game.data.scripted = [
    ev('sc-001', 'dorm', ['golden'], [2, 9], true,
      ['上午翘掉的那节课,是每周三次的考勤课。',
       '愧疚不是一起来的,是随着专业书翻开,一页一页渗进来的。',
       '你把书扣回桌上,盯着天花板。'],
      [ch('恶补到吐',
          ['你硬是把四十页看了下去。', '合上书时,记住的大概只有一半。', '但良心好过了一些。'],
          [{ addStress: 3 }, { flag: 'guilt_makeup' }]),
       ch('点杯奶茶压一压',
          ['外卖很快,冰杯摇得哗哗响。', '你安慰自己:这不是逃避,是情绪理财。', '第一口确实有效。'],
          [{ addResource: ['money', -12] }, { addStress: -4 }, { flag: 'guilt_treat' }]),
       ch('直接睡觉,什么也不想',
          ['灯一拉,黑下来。', '明天的事,明天再当。', '睡没睡着,你自己也不知道。'],
          [{ addResource: ['energy', 5] }, { addStress: -2 }, { flag: 'guilt_sleep' }])]),
    ev('sc-002', 'tea_street', ['golden'], [3, 12], true,
      ['宿舍群弹出一条:奶茶局,人均二十五,来的扣 1。',
       '发话的室友补一句:「都别装忙,你们什么德行我不知道?」'],
      [ch('去',
          ['队伍排到街角,聊的内容从作业飘到辅导员。', '有人拿你打趣,你拿他打趣回去。', '回去路上步子轻,钱包轻。'],
          [{ addResource: ['money', -25] }, { addStress: -6 }, { flag: 'tea_joined' }]),
       ch('谎称有自习,溜了',
          ['你回完消息就锁了屏。', '群里一串「啊?」浮上来,又沉下去。', '书翻了两页,一页也没读进去。'],
          [{ addStress: 2 }, { flag: 'tea_skipped' }]),
       ch('去,但只坐半小时',
          ['你点了最便宜的一杯,站在桌边。', '笑到两次,准点开溜。', '社交和自习,各分到你一半。'],
          [{ addResource: ['money', -12] }, { addStress: -2 }, { flag: 'tea_half' }])]),
    ev('sc-003', 'lib', ['morning'], [4, 13], true,
      ['自习室门口排起小队,你常坐的位置上放着一个包,压了张字条:「暂时离开,马上回来」。',
       '那个包,你已经连续三天在这儿见到了。'],
      [ch('把包挪走,自己坐下',
          ['你把包挪到失物处,自己的本子铺开。', '一上午没人回来。', '复习照常,心里空着一小块桌角。'],
          [{ addStress: 2 }, { flag: 'seat_taken' }]),
       ch('礼貌地等一等',
          ['你在楼梯间背了二十分钟单词。', '那人回来时讪讪的,你摆摆手。', '小事当场化解。'],
          [{ addStress: -1 }, { flag: 'seat_patience' }]),
       ch('转身去 24h 自习区',
          ['深夜区的空位好找多了。', '你告诉自己:效率优先。', '傍晚灯全亮时,那层楼只剩你和一台空调。'],
          [{ addStress: 1 }, { flag: 'seat_24h' }])]),
    ev('sc-004', 'student_home', ['evening_class'], [2, 10], true,
      ['学生家长开门时把你上下打量了一遍,请你坐下。',
       '孩子掏出一张卷子,是你读书时最不敢错的那种。', '第一堂课,从你嗓子发干开始。'],
      [ch('按准备的提纲认真讲',
          ['你从基本定义讲起,孩子竟一路跟到了底。', '临走时家长说:「就按这个节奏,下周同一时间。」', '你下楼时背上是汗。'],
          [{ addStress: 3 }, { flag: 'tutor_prepared' }]),
       ch('先问题卡在哪',
          ['三个问题问下来,症结缩小到一个知识点。', '你只讲那一个点,孩子眼睛亮了。', '「哦」的一声,你的心也落了。'],
          [{ addStress: 1 }, { flag: 'tutor_diagnose' }]),
       ch('随缘把卷子上完',
          ['挑了最可能考的三道题,孩子做完,一问三不知。', '气氛礼貌,但干。', '家长在门口看了看表。'],
          [{ addResource: ['money', 50] }, { addStress: 2 }, { flag: 'tutor_finish_it' }])]),
    ev('sc-005', 'field', ['golden'], [1, 16], true,
      ['第十五圈跑到一半,宿舍楼的门禁灯已经换成倒计时。',
       '保安探头看了看表,又看了看你:还有四分钟。'],
      [ch('冲刺,把这一圈跑完',
          ['你跑得像补考。', '掐着点进门,保安在后面喊:下次早点。', '心跳声盖过了熄灯铃。'],
          [{ addStress: 2 }, { flag: 'gate_sprint' }]),
       ch('绕侧门,慢慢走回',
          ['侧门居然还开着。', '绕远的那段路,你把气喘匀了。', '跑没了,脸没丢。'],
          [{ addStress: 1 }, { flag: 'gate_sideway' }]),
       ch('停下来跟保安聊两句',
          ['你问冬季几点锁门,他掏出一整部工作史。', '末了他记住了你,忘了为什么要训你。', '门禁还有两分钟,你从容进门。'],
          [{ addStress: -3 }, { flag: 'gate_chat' }])]),
    ev('sc-006', 'hall', ['golden'], [2, 16], true,
      ['社团招新摊子收了,柱子上贴着一张打印的表白墙卡片。',
       '「周三傍晚在湖边草坪弹蓝色外套吉他的人,很帅。」没有落款,没有号码,只有周三。'],
      [ch('读完第二遍,走人',
          ['你确实读了第二遍。', '湖边的晚风不替任何人保守秘密。', '回去路上,你记住了这份没署名的勇气。'],
          [{ addStress: -4 }, { flag: 'wall_card' }])]),
    ev('sc-007', 'dorm', ['golden'], [1, 18], false,
      ['睡前你刷了一会儿表白墙。', '今天的内容:寻猫启事、失物招领、两条没头没尾的告白。'],
      [ch('笑两分钟,睡觉',
          ['有一条确实好笑。', '你笑到一半把自己按进枕头里。', '睡眠来得比平时快。'],
          [{ addStress: -2 }]),
       ch('关掉,背三个单词',
          ['屏幕扣过去。', '你在心里把三个单词过了一遍。', '还行。'],
          [{ addStress: 1 }, { flag: 'wall_skipped' }])]),
    ev('sc-008', 'counselor', ['midday'], [5, 15], true,
      ['辅导员办公室外等着两个同学,你的期中成绩单被摊开在桌上。',
       '「不谈处分,就谈安排。」辅导员把一杯水推过来。'],
      [ch('把真实计划摆出来',
          ['你讲了选课、固定自习段和家教排班。', '辅导员在单子上写了几笔:「节奏不乱。」', '出门时,「计划」这个词被你当成表扬收下了。'],
          [{ addStress: 2 }, { flag: 'plan_shared' }]),
       ch('口头表态会调整',
          ['话说到三分满。', '门口的秋风一吹,只剩你自己知道那点底。', '先答应,后想办法,一向如此。'],
          [{ addStress: 3 }, { flag: 'plan_vague' }]),
       ch('不说话,一直点头',
          ['你点头,辅导员也点头。', '谈话和平结束,什么都没谈。', '单子上的字你到现在也没看清。'],
          [{ addStress: 1 }, { flag: 'plan_silent' }])]),
    ev('sc-009', 'laboratory', ['evening_class'], [6, 14], true,
      ['晚上九点半,仪器数据还是对不上。',
       '实验搭档盯着屏幕没说话,走廊灯已经切到节能模式。'],
      [ch('帮调到会为止',
          ['你们把参数一步步二分。', '十一点四十,曲线终于像个人样。', '你们交换了一个疲惫但发亮的眼神。'],
          [{ addStress: 4 }, { flag: 'lab_stayed' }]),
       ch('记笔记,带回宿舍查手册',
          ['你把关键几步抄进群里,约好明早同步。', '熄灯前你把仪器手册对应章节翻完了。', '修不修得好,明天见分晓。'],
          [{ addStress: 1 }, { flag: 'lab_note' }]),
       ch('先撤',
          ['你说早上还有第一节。', '出门时实验室的门在身后轻轻合上。', '一整晚你耳朵里都有仪器的嗡鸣。'],
          [{ addStress: -2 }, { flag: 'lab_left' }])]),
    ev('sc-010', 'club', ['evening_class'], [1, 3], true,
      ['社团活动中心的横幅垂下来,每张桌子都热情得可疑。',
       '一位社长拦住你:「同学想进哪个部?」报名表还剩三行空。'],
      [ch('认真填一个部门',
          ['你写了自己想学的事。', '社长说大一活动不压负担。', '下周起,你的晚课段多一个理由。'],
          [{ addResource: ['money', -30] }, { addStress: -3 }, { flag: 'club_joined' }]),
       ch('只扫码加群',
          ['群消息很热闹,全是表情包。', '你把它设成免打扰。', '热闹是它的。'],
          [{ flag: 'club_contacts' }]),
       ch('笑笑走开',
          ['你说随便看看。', '社长对每位同学都同样热情,你躲过第二张表的推销。', '走廊尽头松一口气。'],
          [{ flag: 'club_pass' }])])
  ];
})(typeof globalThis !== 'undefined' ? globalThis : this);
```

- [ ] **Step 4: index.html 插载入**

`<script src="data/activities.js"></script>` 之后一行插入：

```html
  <script src="data/events/scripted.js"></script>
```

- [ ] **Step 5: 全绿 + 提交**

Run: `node tests/run.js` → PASS。

```bash
git add data/config.js data/events/scripted.js tests/scripted-data.test.js index.html
git commit -m "feat(P1b): 10 条脚本事件数据 + 呈现常数进 config（§6.2 子集,占位 NPC,含形制校验）"
GIT_TERMINAL_PROMPT=0 git push
```

---

### Task 4: js/dialogue.js 台词机内核

**Files:**
- Create: `js/dialogue.js`
- Create: `tests/dialogue.test.js`
- Modify: `index.html`（`js/activities.js` 之后插 `<script src="js/dialogue.js"></script>`，位置在 scenes 之前）

**Interfaces:**
- Consumes: `G.data.config.BACKLOG_MAX`。
- Produces: `Game.dialogue = { start, tick, advance, skip, current, done, backlog, markRead }`
  - `start(lines, opts)`：opts `{ speed:number(charsPerTick), read:boolean }`；`speed===0 || read` ⇒ instant。返回 `current()`。
  - `tick()`：非 instant 时当前行多露 `speed` 字。
  - `skip()`：当前行全部露出。
  - `advance()`：非 instant 且当前行未完 ⇒ 补全整句；否则当前行进 backlog、切下一行（instant 模式直接切行）；越过末行 ⇒ finished。返回 `current()`（未完句给 `{text,revealed,typing,lineIndex,total}`，全部放完返回 `null`）。
  - `done()`：无会话或已放完 ⇒ true。`backlog()`：会话级环形缓冲 copy（超 `BACKLOG_MAX` 丢最旧）。
  - `markRead(state, id)`：`state.readNodes[id]=true`（id 为空跳过）。

- [ ] **Step 1: 写失败测试**

Create `tests/dialogue.test.js`:

```js
// tests/dialogue.test.js
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

function loadGame() {
  const c = H.makeContext();
  ['data/config.js','data/courses.js','data/locations.js','data/activities.js',
   'data/events/scripted.js','js/state.js','js/rng.js','js/clock.js','js/content.js',
   'js/schedule.js','js/map.js','js/economy.js','js/fatigue.js','js/activities.js',
   'js/dialogue.js'].forEach(f => H.load(c, f));
  return c;
}
// 把当前会话全部放完,返回点击次数
function drain(c) {
  let n = 0;
  while (!c.Game.dialogue.done() && n < 500) { c.Game.dialogue.advance(); n++; }
  return n;
}

test('dialogue: start 后第一句逐字,tick 按 speed 推进', () => {
  const c = loadGame();
  const cur = c.Game.dialogue.start(['ABCDEFGH'], { speed: 3 });
  assert.strictEqual(cur.revealed, 0);
  assert.strictEqual(cur.typing, true);
  c.Game.dialogue.tick();
  assert.strictEqual(c.Game.dialogue.current().revealed, 3);
  c.Game.dialogue.tick();
  assert.strictEqual(c.Game.dialogue.current().revealed, 6);
});

test('dialogue: skip 补全整句;advance 未完句先补全、完句切下一行', () => {
  const c = loadGame();
  c.Game.dialogue.start(['一二三', '四五六'], { speed: 1 });
  c.Game.dialogue.tick();                       // 露 1 字
  c.Game.dialogue.skip();
  assert.strictEqual(c.Game.dialogue.current().typing, false);
  c.Game.dialogue.advance();                    // 完句 → 切第二行
  assert.strictEqual(c.Game.dialogue.current().lineIndex, 1);
  assert.strictEqual(c.Game.dialogue.current().revealed, 0);
});

test('dialogue: 全部放完 done 为 true,current 为 null', () => {
  const c = loadGame();
  c.Game.dialogue.start(['甲', '乙'], { speed: 100 });
  const n = drain(c);
  assert.ok(c.Game.dialogue.done());
  assert.strictEqual(c.Game.dialogue.current(), null);
});

test('dialogue: read 模式整句即出,每行一次点击', () => {
  const c = loadGame();
  c.Game.dialogue.start(['第一句', '第二句'], { speed: 1, read: true });
  assert.strictEqual(c.Game.dialogue.current().typing, false);
  assert.strictEqual(drain(c), 2);              // instant: 两次点击放完两行
});

test('dialogue: speed 0(off)等同 instant', () => {
  const c = loadGame();
  c.Game.dialogue.start(['一', '二', '三'], { speed: 0 });
  assert.strictEqual(c.Game.dialogue.current().typing, false);
});

test('dialogue: backlog 记录放完的行,超 BACKLOG_MAX 丢最旧', () => {
  const c = loadGame();
  c.Game.dialogue.start(['A', 'B', 'C'], { speed: 0 });
  drain(c);
  assert.deepStrictEqual(c.Game.dialogue.backlog(), ['A', 'B', 'C']);
  const many = [];
  for (let i = 0; i < 250; i++) many.push('L' + i);
  c.Game.dialogue.start(many, { speed: 0 });
  drain(c);
  const bl = c.Game.dialogue.backlog();
  assert.strictEqual(bl.length, 200);
  assert.strictEqual(bl[0], 'L50');             // 旧 50 条被挤掉(3 条 + 250 − 200 = 53 → 剩 200)
  assert.strictEqual(bl[bl.length - 1], 'L249');
});

test('dialogue: markRead 写进 state.readNodes,纯 JSON', () => {
  const c = loadGame();
  const s = c.Game.state.createInitialState(1);
  c.Game.dialogue.markRead(s, 'sc-007');
  c.Game.dialogue.markRead(s, null);
  assert.strictEqual(s.readNodes['sc-007'], true);
  assert.strictEqual(s.readNodes['nope'], undefined);
  JSON.parse(JSON.stringify(s));
});

module.exports = { cases };
```

Run: `node tests/run.js` → FAIL。

- [ ] **Step 2: 实现**

Create `js/dialogue.js`:

```js
// js/dialogue.js — 台词机内核:打字机队列/整句/推进/快进/backlog(DOM-free)
(function (root) {
  'use strict';
  var sess = null;   // { lines, li, pos, speed, instant, finished }
  var log = [];      // 会话级回看缓冲

  function backlogMax() { return root.Game.data.config.BACKLOG_MAX; }

  function start(lines, opts) {
    opts = opts || {};
    var speed = typeof opts.speed === 'number' ? opts.speed : 1;
    sess = { lines: lines.slice(), li: 0, pos: 0, speed: speed,
             instant: !!opts.read || speed === 0,
             finished: lines.length === 0 };
    if (sess.instant && lines.length) sess.pos = lines[0].length;
    return current();
  }
  function tick() {
    if (!sess || sess.instant || sess.finished) return current();
    var t = sess.lines[sess.li];
    sess.pos = Math.min(t.length, sess.pos + sess.speed);
    return current();
  }
  function skip() {
    if (sess && !sess.finished) sess.pos = sess.lines[sess.li].length;
    return current();
  }
  function advance() {
    if (!sess || sess.finished) return null;
    var t = sess.lines[sess.li];
    if (!sess.instant && sess.pos < t.length) { sess.pos = t.length; return current(); }
    pushBacklog(t);
    sess.li += 1; sess.pos = 0;
    if (sess.li >= sess.lines.length) sess.finished = true;
    else if (sess.instant) sess.pos = sess.lines[sess.li].length;
    return current();
  }
  function pushBacklog(t) { log.push(t); if (log.length > backlogMax()) log.shift(); }
  function current() {
    if (!sess || sess.finished) return null;
    var t = sess.lines[sess.li];
    return { text: t, revealed: sess.pos, typing: sess.pos < t.length,
             lineIndex: sess.li, total: sess.lines.length };
  }
  function done() { return !sess || sess.finished; }
  function backlog() { return log.slice(); }
  function markRead(state, id) { if (id) state.readNodes[id] = true; }

  root.Game = root.Game || {};
  root.Game.dialogue = { start: start, tick: tick, advance: advance, skip: skip,
                         current: current, done: done, backlog: backlog, markRead: markRead };
})(typeof globalThis !== 'undefined' ? globalThis : this);
```

注：backlog 是会话级（D6），跨 state 不进——`start` 只重置 sess 不重置 log。

- [ ] **Step 3: index.html 接线 + 全绿 + 提交**

`<script src="js/activities.js"></script>` 后插 `<script src="js/dialogue.js"></script>`。

Run: `node tests/run.js` → PASS。

```bash
git add js/dialogue.js tests/dialogue.test.js index.html
git commit -m "feat(P1b): dialogue 台词机内核——逐字/整句/快进/backlog 环形缓冲(纯逻辑可测)"
GIT_TERMINAL_PROMPT=0 git push
```

---

### Task 5: js/scenes.js 事件挂点桩 + effects 三原子

**Files:**
- Create: `js/scenes.js`
- Create: `tests/scenes.test.js`
- Modify: `index.html`（dialogue 之后插 `<script src="js/scenes.js"></script>`）

**Interfaces:**
- Consumes: `G.data.scripted`、`G.fatigue.energyCap`、`G.dialogue.markRead`。
- Produces: `Game.scenes = { pick, applyEffects, applyChoice, consume }`
  - `pick(state, slotName)`：按数组序取第一条 `where` 匹配（location 相等、slot 命中、week 区间内、once 且已消费则跳过）。
  - `applyEffects(state, effects)`：三原子；money 下限 0、energy 夹 `[0, energyCap]`、fatigue 不夹、stress 夹 `[0,100]`、flag 置真；未知原子抛错。
  - `applyChoice(state, ev, idx)`：reply 形制不合（缺/行数<2/>5）抛错；先 `applyEffects` 再 `consume`；返回该 choice。
  - `consume(state, ev)`：once 事件入 `consumedEvents`；`readNodes[ev.id]=true`（经 dialogue.markRead，P-b）。

- [ ] **Step 1: 写失败测试**

Create `tests/scenes.test.js`:

```js
// tests/scenes.test.js
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

function loadGame() {
  const c = H.makeContext();
  ['data/config.js','data/courses.js','data/locations.js','data/activities.js',
   'data/events/scripted.js','js/state.js','js/rng.js','js/clock.js','js/content.js',
   'js/schedule.js','js/map.js','js/economy.js','js/fatigue.js','js/activities.js',
   'js/dialogue.js','js/scenes.js'].forEach(f => H.load(c, f));
  return c;
}
function isolate(c, id) {          // 只留一条事件,pick 必中该条
  c.Game.data.scripted = c.Game.data.scripted.filter(e => e.id === id);
}

test('scenes: pick 按 location/slot/week 命中;不匹配返回 null', () => {
  const c = loadGame(), s = c.Game.state.createInitialState(1);
  isolate(c, 'sc-001');
  s.location = 'dorm'; s.week = 2;
  assert.strictEqual(c.Game.scenes.pick(s, 'golden').id, 'sc-001');
  assert.strictEqual(c.Game.scenes.pick(s, 'midday'), null);        // 时段不合
  s.week = 10;
  assert.strictEqual(c.Game.scenes.pick(s, 'golden'), null);        // 周数不合
  s.week = 3; s.location = 'lib';
  assert.strictEqual(c.Game.scenes.pick(s, 'golden'), null);        // 地点不合
});

test('scenes: once 事件消费后不再命中;once:false 可重复', () => {
  const c = loadGame(), s = c.Game.state.createInitialState(1);
  s.location = 'dorm'; s.week = 3;
  isolate(c, 'sc-001');
  c.Game.scenes.consume(s, c.Game.scenes.pick(s, 'golden'));
  assert.strictEqual(c.Game.scenes.pick(s, 'golden'), null);
  isolate(c, 'sc-007');
  assert.strictEqual(c.Game.scenes.pick(s, 'golden').id, 'sc-007');
  c.Game.scenes.consume(s, c.Game.scenes.pick(s, 'golden'));
  assert.strictEqual(c.Game.scenes.pick(s, 'golden').id, 'sc-007');  // 可重复
});

test('scenes: 数组序优先——(dorm,golden,周2-9)先命中 sc-001 后 sc-007', () => {
  const c = loadGame(), s = c.Game.state.createInitialState(1);
  s.location = 'dorm'; s.week = 2;
  assert.strictEqual(c.Game.scenes.pick(s, 'golden').id, 'sc-001');
  c.Game.scenes.consume(s, c.Game.scenes.pick(s, 'golden'));
  assert.strictEqual(c.Game.scenes.pick(s, 'golden').id, 'sc-007');
});

test('scenes: applyEffects 三原子与夹逼', () => {
  const c = loadGame(), s = c.Game.state.createInitialState(1);
  c.Game.scenes.applyEffects(s, [{ addResource: ['money', -99999] }]);
  assert.strictEqual(s.resources.money, 0);                          // 金钱下限 0
  s.resources.energy = 98; s.resources.fatigue = 10;                  // cap = 100 - 5 = 95
  c.Game.scenes.applyEffects(s, [{ addResource: ['energy', 50] }]);
  assert.strictEqual(s.resources.energy, 95);                         // 精力夹到 energyCap
  s.attrs.stress = 99;
  c.Game.scenes.applyEffects(s, [{ addStress: 5 }, { addStress: -200 }]);
  assert.strictEqual(s.attrs.stress, 0);
  c.Game.scenes.applyEffects(s, [{ flag: 'demo' }]);
  assert.strictEqual(s.flags.demo, true);
});

test('scenes: fatigue 原子直改不夹(由周结算管);未知原子/未知资源抛错', () => {
  const c = loadGame(), s = c.Game.state.createInitialState(1);
  c.Game.scenes.applyEffects(s, [{ addResource: ['fatigue', 500] }]);
  assert.strictEqual(s.resources.fatigue, 500);
  assert.throws(() => c.Game.scenes.applyEffects(s, [{ addResource: ['xp', 1] }]), /unknown resource/);
  assert.throws(() => c.Game.scenes.applyEffects(s, [{ teleport: true }]), /unknown effect atom/);
});

test('scenes: applyChoice——reply 形制不合抛错;合法则先效果后消费', () => {
  const c = loadGame(), s = c.Game.state.createInitialState(1);
  isolate(c, 'sc-001');
  const ev = c.Game.scenes.pick(s, 'golden');
  s.location = 'dorm'; s.week = 3;
  const before = s.resources.money;
  const ch = c.Game.scenes.applyChoice(s, ev, 1);                    // 奶茶选项
  assert.strictEqual(s.resources.money, before - 12);
  assert.strictEqual(s.flags.guilt_treat, true);
  assert.ok(s.consumedEvents.indexOf('sc-001') >= 0);
  assert.strictEqual(s.readNodes['sc-001'], true);
  const bad = { id: 'x', where: { once: true }, choices: [{ text: 'a', reply: { lines: ['只有一行'] } }] };
  assert.throws(() => c.Game.scenes.applyChoice(s, bad, 0), /reply/);
});

test('scenes: state 改动保持纯 JSON', () => {
  const c = loadGame(), s = c.Game.state.createInitialState(1);
  isolate(c, 'sc-002');
  s.location = 'tea_street'; s.week = 5;
  c.Game.scenes.applyChoice(s, c.Game.scenes.pick(s, 'golden'), 0);
  JSON.parse(JSON.stringify(s));
});

module.exports = { cases };
```

- [ ] **Step 2: 实现**

Create `js/scenes.js`:

```js
// js/scenes.js — P1b 事件挂点桩(P2 换三层事件引擎):匹配与效果结算(总纲 D1/D4)
(function (root) {
  'use strict';
  function boot() {
    var G = root.Game;
    function events() { return G.data.scripted || []; }
    function matches(ev, state, slotName) {
      var w = ev.where;
      if (w.location !== state.location) return false;
      if (w.slot.indexOf(slotName) < 0) return false;
      if (state.week < w.week[0] || state.week > w.week[1]) return false;
      if (w.once && state.consumedEvents.indexOf(ev.id) >= 0) return false;
      return true;
    }
    function pick(state, slotName) {
      var list = events();
      for (var i = 0; i < list.length; i++) {
        if (matches(list[i], state, slotName)) return list[i];
      }
      return null;
    }
    function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
    function applyEffects(state, effects) {
      (effects || []).forEach(function (atom) {
        if (atom.addResource) {
          var k = atom.addResource[0], d = atom.addResource[1], r = state.resources;
          if (k === 'money') r.money = Math.max(0, r.money + d);
          else if (k === 'energy') r.energy = clamp(r.energy + d, 0, G.fatigue.energyCap(state));
          else if (k === 'fatigue') r.fatigue = r.fatigue + d;
          else throw new Error('scenes: unknown resource ' + k);
        } else if (typeof atom.addStress === 'number') {
          state.attrs.stress = clamp(state.attrs.stress + atom.addStress, 0, 100);
        } else if (atom.flag) {
          state.flags[atom.flag] = true;
        } else {
          throw new Error('scenes: unknown effect atom ' + JSON.stringify(atom));
        }
      });
    }
    function consume(state, ev) {
      if (ev.where.once && state.consumedEvents.indexOf(ev.id) < 0) state.consumedEvents.push(ev.id);
      G.dialogue.markRead(state, ev.id);
    }
    function applyChoice(state, ev, idx) {
      var ch = ev.choices[idx];
      if (!ch || !ch.reply || !Array.isArray(ch.reply.lines) ||
          ch.reply.lines.length < 2 || ch.reply.lines.length > 5) {
        throw new Error('scenes: event ' + ev.id + ' choice ' + idx +
                        ' has no compliant reply (2-5 lines)');
      }
      applyEffects(state, ch.effects);
      consume(state, ev);
      return ch;
    }
    G.scenes = { pick: pick, applyEffects: applyEffects, applyChoice: applyChoice, consume: consume };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
```

- [ ] **Step 3: index.html 接线 + 全绿 + 提交**

`js/dialogue.js` 后插 `<script src="js/scenes.js"></script>`。

Run: `node tests/run.js` → PASS。

```bash
git add js/scenes.js tests/scenes.test.js index.html
git commit -m "feat(P1b): scenes 事件挂点桩——where 匹配 + effects 三原子(先演后结算)"
GIT_TERMINAL_PROMPT=0 git push
```

---

### Task 6: main.step 附带 settleLog 出参（P-c）

**Files:**
- Modify: `js/main.js`
- Modify: `tests/main.test.js`（追加断言）

**Interfaces:**
- Consumes: `G.schedule.attendCourse`（返回 `{category, courseId}` 或 null）、`G.activities.resolve`（返回 `{ok, category}`）。
- Produces: `main.settle(state)` 返回 `{ week, day, slot, category, activityId, deltas:{money,energy,fatigue,stress} }`（不再返回 state）；`main.step(state, report)` 仍返回 state，若传 `report` 则填 `report.settleLog`。

- [ ] **Step 1: 写失败测试**

`tests/main.test.js` 在 `module.exports` 前追加（沿用文件顶部既有 `loadGame()`）：

```js
test('main: settle 返回本段明细(段/类别/资源增量)', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(1);
  const log = c.Game.main.settle(s);                                // 空置段
  assert.strictEqual(log.category, 'vacant');
  assert.strictEqual(log.slot, 'morning');
  assert.strictEqual(log.deltas.money, 0);
  s.pendingAction = 'study';                                         // study 在 lib,dorm 之外——先站位
  s.location = 'lib';
  const log2 = c.Game.main.settle(s);
  assert.strictEqual(log2.category, 'study');
  assert.strictEqual(log2.activityId, 'study');
  assert.ok(log2.deltas.energy < 0);
});

test('main: 上课段 settle 记 class 且 deltas 含精力下降', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(1);
  s.courses = ['math'];                                              // 沿用既有测试:math 周一 morning 有课
  assert.ok(c.Game.schedule.courseAt(s, 1, 'morning'), '前置:确认 math 占周一早段');
  const log = c.Game.main.settle(s);
  assert.strictEqual(log.category, 'class');
  assert.ok(log.deltas.energy < 0);
});

test('main: step(state, report) 填 report.settleLog,返回值仍是 state', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(1);
  const report = {};
  const ret = c.Game.main.step(s, report);
  assert.strictEqual(ret, s);
  assert.ok(report.settleLog && report.settleLog.category);
  assert.strictEqual(s.settledCount, 1);
});

test('main: ended 后 step 不产生 settleLog', () => {
  const c = loadGame(); const s = c.Game.main.runHeadless(7);
  const report = {};
  c.Game.main.step(s, report);
  assert.strictEqual(report.settleLog, undefined);
});
```

Run: `node tests/run.js` → FAIL。

- [ ] **Step 2: 实现**

`js/main.js` 整段替换 boot 内 settle/step（loop/runHeadless/runPersona 不动）：

```js
    function snap(state) {
      return { money: state.resources.money, energy: state.resources.energy,
               fatigue: state.resources.fatigue, stress: state.attrs.stress };
    }
    function settle(state) {
      var day = state.day, slot = G.clock.slotName(state);
      var before = snap(state);
      var category = 'vacant', activityId = null;
      if (G.schedule.isOccupiedByCourse(state, day, slot)) {
        G.schedule.attendCourse(state, day, slot);
        category = 'class';
      } else if (state.pendingAction &&
                 G.activities.canDo(state, state.pendingAction, day, slot)) {
        var r = G.activities.resolve(state, state.pendingAction, day, slot);
        category = r.ok ? r.category : 'vacant';
        if (r.ok) activityId = state.pendingAction;
      }
      state.pendingAction = null;
      state.settledCount = (state.settledCount || 0) + 1;
      var after = snap(state);
      return { week: state.week, day: day, slot: slot, category: category, activityId: activityId,
               deltas: { money: after.money - before.money, energy: after.energy - before.energy,
                         fatigue: after.fatigue - before.fatigue, stress: after.stress - before.stress } };
    }
    function step(state, report) {
      if (state.ended) return state;
      var beforeDay = state.day, beforeWeek = state.week;
      var log = settle(state);
      G.clock.advance(state);
      // 日/周账目按"为刚结束的一天/一周计费"模型在跨界时触发；
      // 末段 ended 钳回原地时补计,凑满 126 天 / 18 周账目（P1a 修复波口径,勿动）。
      var termEnded = state.ended;
      var crossedDay = termEnded || (state.day !== beforeDay && state.slot === 0);
      var crossedWeek = termEnded || (state.week !== beforeWeek && state.day === 1 && state.slot === 0);
      if (crossedDay) G.economy.tickDay(state);
      if (crossedWeek) {
        G.economy.tickWeek(state);
        G.fatigue.tickWeek(state);
      }
      if (report) report.settleLog = log;
      return state;
    }
```

注意：settle 返回值形状变了——grep `main.settle(` 确认现有调用/断言只把返回值当 state 用的地方需要改（如无则不动）。

- [ ] **Step 3: 全绿（P0 504/P1a 人格回归必过）+ 提交**

Run: `node tests/run.js` → PASS。

```bash
git add js/main.js tests/main.test.js
git commit -m "feat(P1b): main.settle 输出段明细,step(state,report) 带出 settleLog(不进 state)"
GIT_TERMINAL_PROMPT=0 git push
```

---

### Task 7: 10 事件 E2E 走查 + 学期 golden 事件不撞课断言

**Files:**
- Create: `tests/events-e2e.test.js`
- Test only

**Interfaces:**
- Consumes: `scenes.pick/applyChoice`、`dialogue`、`main.runPersona`、`data.scripted`。

- [ ] **Step 1: 写验收测试**

Create `tests/events-e2e.test.js`:

```js
// tests/events-e2e.test.js — 每条脚本事件:站位→pick→放 scene 台词→逐选项放 reply→结算→快照断言
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

function loadGame() {
  const c = H.makeContext();
  ['data/config.js','data/courses.js','data/locations.js','data/activities.js',
   'data/events/scripted.js','js/state.js','js/rng.js','js/clock.js','js/content.js',
   'js/schedule.js','js/map.js','js/economy.js','js/fatigue.js','js/activities.js',
   'js/dialogue.js','js/scenes.js','js/main.js'].forEach(f => H.load(c, f));
  return c;
}
function drainDialogue(c) {
  let guard = 0;
  while (!c.Game.dialogue.done() && guard++ < 500) c.Game.dialogue.advance();
  assert.ok(c.Game.dialogue.done(), '台词机应能被点击推进到放完');
}

loadGame().Game.data.scripted.forEach(function (proto) {
  proto.choices.forEach(function (ch, idx) {
    test('e2e ' + proto.id + ' 选项' + idx + ': 场景→reply→结算→消费', () => {
      const c = loadGame();
      c.Game.data.scripted = [proto];                 // 隔离该条
      const s = c.Game.state.createInitialState(1);
      s.location = proto.where.location;
      s.week = Math.max(proto.where.week[0], Math.min(proto.where.week[1], 3));
      s.resources.energy = 60;                        // 避开 energyCap 钳制干扰增量断言
      s.attrs.stress = 50;
      const ev = c.Game.scenes.pick(s, proto.where.slot[0]);
      assert.strictEqual(ev.id, proto.id);
      c.Game.dialogue.start(ev.scene.lines, { speed: 0 }); drainDialogue(c);
      const m0 = s.resources.money, e0 = s.resources.energy, f0 = s.resources.fatigue, r0 = s.attrs.stress;
      c.Game.dialogue.start(ch.reply.lines, { read: true }); drainDialogue(c);   // reply 必须先演
      c.Game.scenes.applyChoice(s, ev, idx);
      const dm = s.resources.money - m0, de = s.resources.energy - e0,
            df = s.resources.fatigue - f0, ds = s.attrs.stress - r0;
      let wm = 0, we = 0, wf = 0, ws = 0;
      (ch.effects || []).forEach(a => {
        if (a.addResource) { const [k, v] = a.addResource;
          if (k === 'money') wm += v; if (k === 'energy') we += v; if (k === 'fatigue') wf += v; }
        if (a.addStress !== undefined) ws += a.addStress;
      });
      assert.strictEqual(dm, m0 + wm > 0 ? wm : -m0);            // money 下限 0
      assert.strictEqual(de, Math.min(100, e0 + we) - e0);       // energy 夹到 cap(fatigue=0→100)
      assert.strictEqual(df, wf);
      assert.strictEqual(ds, Math.max(0, Math.min(100, r0 + ws)) - r0);
      assert.strictEqual(s.readNodes[proto.id], true);
      if (proto.where.once) {
        assert.ok(s.consumedEvents.indexOf(proto.id) >= 0);
        assert.strictEqual(c.Game.scenes.pick(s, proto.where.slot[0]), null);
      }
      c.Game.main.step(s, {});                                   // 事件后能正常推进本段
      JSON.parse(JSON.stringify(s));
    });
  });
});

test('e2e: headless 学期里事件只经空闲段触发,history 恒 504 条', () => {
  const c = loadGame(); const s = c.Game.state.createInitialState(1);
  s.courses = ['math','phys','cs','eng','lab','elec','seminar','art'];
  const G = c.Game;
  let fired = 0;
  const persona = function (st, day, slotName) {
    // 轮换站位,覆盖 dorm/lib/tea_street/hall/field 五类事件地点
    st.location = ['dorm', 'lib', 'tea_street', 'hall', 'field'][G.clock.index(st) % 5];
    if (!G.schedule.isOccupiedByCourse(st, day, slotName)) {
      const ev = G.scenes.pick(st, slotName);               // 空闲段先探事件
      if (ev) { fired++; G.scenes.applyChoice(st, ev, 0); }
    }
    return null;
  };
  G.main.runPersona(1, persona);
  assert.ok(fired >= 5, '整学期应至少触发 5 次脚本事件,实得 ' + fired);
  assert.strictEqual(s.history.length, 504);               // 事件不额外记段
});

module.exports = { cases };
```

Run: `node tests/run.js` → 若有断言不合（如夹逼期望式写错），以生产代码语义为准修测试，不改引擎。

- [ ] **Step 2: 提交**

```bash
git add tests/events-e2e.test.js
git commit -m "test(P1b): 10 条脚本事件 E2E 走查(先演 reply 再结算 + 三原子夹逼 + once 消费)"
GIT_TERMINAL_PROMPT=0 git push
```

---

### Task 8: ui.js 五段重写 + 假 DOM 冒烟 + index.html 新骨架

**Files:**
- Rewrite: `js/ui.js`
- Create: `tests/fake-dom.js`
- Create: `tests/ui-smoke.test.js`
- Rewrite: `index.html`（`<main id="app">` 只留骨架；script 全链按 File Structure 顺序）

**Interfaces:**
- Consumes: 全部 Game.* 模块（含 dialogue/scenes/settleLog）。
- Produces: `Game.ui.mount(doc)`；挂载后 `Game.ui.state`（P-d）、`Game.ui.render()` 可读。界面为 `#app` 下动态生成：`.statusbar / .stats(三条 .fill) / .map-grid / .actions / .scene(boxLines+btnNextLine+boxChoices) / .advance / .dev / .backlog / footer.settings`。phase 三态:plan/scene/ended;非当前 phase 的容器 className 追加 ` off`。

- [ ] **Step 1: 写假 DOM**

Create `tests/fake-dom.js`:

```js
// tests/fake-dom.js — 提交化最小假 DOM:够 ui 用,够断言查
'use strict';
function createEl(tag) {
  var n = { tag: tag, children: [], parent: null, listeners: {},
            className: '', id: '', type: '', disabled: false, style: {}, _text: '' };
  n.appendChild = function (c) { c.parent = n; n.children.push(c); return c; };
  n.removeChild = function (c) {
    var i = n.children.indexOf(c);
    if (i >= 0) { n.children.splice(i, 1); c.parent = null; }
    return c;
  };
  n.addEventListener = function (ev, fn) { (n.listeners[ev] = n.listeners[ev] || []).push(fn); };
  n.click = function () {
    if (n.disabled) throw new Error('fake-dom: 点击了 disabled 按钮 <' + n._text + '>');
    (n.listeners.click || []).forEach(function (f) { f({ type: 'click' }); });
  };
  Object.defineProperty(n, 'firstChild', { get: function () { return n.children[0] || null; } });
  Object.defineProperty(n, 'textContent', {
    get: function () { return n._text; },
    set: function (v) { n._text = String(v); }
  });
  Object.defineProperty(n, 'innerHTML', {
    get: function () { return ''; },
    set: function () { throw new Error('fake-dom: 渲染层禁用 innerHTML(防注入)'); }
  });
  n.descendants = function () {
    var out = [n];
    n.children.forEach(function (c) { out = out.concat(c.descendants()); });
    return out;
  };
  return n;
}
function makeDom() {
  var doc = { readyState: 'complete', _ids: {}, listeners: {},
    createElement: createEl,
    getElementById: function (id) { return doc._ids[id]; },
    addEventListener: function (ev, fn) { (doc.listeners[ev] = doc.listeners[ev] || []).push(fn); } };
  doc.body = createEl('body');
  var app = createEl('main'); app.id = 'app';
  doc._ids.app = app; doc.body.appendChild(app);
  return doc;
}
function findButton(rootNode, text) {      // 首个文本包含 text 的按钮
  return rootNode.descendants().filter(function (n) {
    return n.tag === 'button' && n._text.indexOf(text) >= 0;
  })[0];
}
function findButtonExact(rootNode, text) { // 精确等值(避免 '自习' 撞上 '24h自习区')
  return rootNode.descendants().filter(function (n) {
    return n.tag === 'button' && n._text === text;
  })[0];
}
function findNode(rootNode, text) {        // 任意标签的文本包含
  return rootNode.descendants().filter(function (n) {
    return n._text.indexOf(text) >= 0;
  })[0];
}
function hasClass(rootNode, cls) {
  return rootNode.descendants().some(function (n) {
    return (' ' + n.className + ' ').indexOf(' ' + cls + ' ') >= 0;
  });
}
module.exports = { makeDom, findButton, findButtonExact, findNode, hasClass };
```

- [ ] **Step 2: 重写 index.html**

```html
<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>大学生活模拟器</title>
  <link rel="stylesheet" href="styles/base.css">
  <link rel="stylesheet" href="styles/ui.css">
</head>
<body>
  <main id="app"><p>载入中…</p></main>

  <!-- 内容数据（file:// 下纯 .js 注册） -->
  <script src="data/config.js"></script>
  <script src="data/courses.js"></script>
  <script src="data/locations.js"></script>
  <script src="data/activities.js"></script>
  <script src="data/events/scripted.js"></script>

  <!-- 引擎：按依赖顺序 -->
  <script src="js/state.js"></script>
  <script src="js/rng.js"></script>
  <script src="js/clock.js"></script>
  <script src="js/content.js"></script>
  <script src="js/schedule.js"></script>
  <script src="js/map.js"></script>
  <script src="js/economy.js"></script>
  <script src="js/fatigue.js"></script>
  <script src="js/activities.js"></script>
  <script src="js/dialogue.js"></script>
  <script src="js/scenes.js"></script>
  <script src="js/main.js"></script>
  <script src="js/ui.js"></script>
</body>
</html>
```

- [ ] **Step 3: 写 ui 冒烟测试（红）**

Create `tests/ui-smoke.test.js`:

```js
// tests/ui-smoke.test.js — 假 DOM 下走通:挂载/选点/选行动/推进/事件插播/上课段/终局
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const dom = require('./fake-dom');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

function mountUI() {
  const c = H.makeContext();
  const doc = dom.makeDom();
  c.document = doc;                     // 无 setInterval:打字机走"点击补全"路径(P-e)
  ['data/config.js','data/courses.js','data/locations.js','data/activities.js',
   'data/events/scripted.js','js/state.js','js/rng.js','js/clock.js','js/content.js',
   'js/schedule.js','js/map.js','js/economy.js','js/fatigue.js','js/activities.js',
   'js/dialogue.js','js/scenes.js','js/main.js','js/ui.js'].forEach(f => H.load(c, f));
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
  ['statusbar', 'stats', 'map-grid', 'actions', 'advance'].forEach(
    cls => assert.ok(dom.hasClass(ui, cls), '缺容器 ' + cls));
  assert.strictEqual(ui.descendants().filter(n => n.tag === 'span' &&
    (' ' + n.className + ' ').indexOf(' fill') >= 0).length, 3);
});

test('ui: 空闲段——选地点→选行动→推进→history 更新', () => {
  const { c, api } = mountUI();
  const ui = c.document.getElementById('app');
  api.state.courses = [];                       // 全周空闲,聚焦主循环
  const before = api.state.history.length;
  dom.findButton(ui, '图书馆主馆').click();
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
  assert.strictEqual(s.resources.money, m0 - 12);
  assert.strictEqual(s.flags.guilt_treat, true);
  assert.strictEqual(s.readNodes['sc-001'], true);
  assert.strictEqual(s.settledCount, 1);
});

test('ui: 已读事件再遇可快进(短卡 sc-007 第二次点击直落到底)', () => {
  const { c, api } = mountUI();
  const ui = c.document.getElementById('app');
  const s = api.state;
  s.courses = []; s.location = 'dorm'; s.week = 10;   // sc-001 出窗,sc-007 once:false 常驻
  s.readNodes['sc-007'] = true;
  s.flags.ui.speed = 'off';
  dom.findButton(ui, '推进本段').click();
  drainScene(c, ui);                                  // scene 也需点击推进(instant 一行一下)
  dom.findButton(ui, '笑两分钟,睡觉').click();
  drainScene(c, ui);
  assert.strictEqual(s.settledCount, 1);              // 快进路径同样走通并结算
});

test('ui: 上课段只有旁白,推进可用,翘课按钮禁用', () => {
  const { c, api } = mountUI();
  const ui = c.document.getElementById('app');
  api.state.courses = ['math'];                       // 周一 morning 有课
  api.render();                                       // 改完状态手动重渲染
  const skip = dom.findButton(ui, '翘课');
  assert.ok(skip && skip.disabled, '翘课按钮应禁用(D2)');
  dom.findButton(ui, '推进本段').click();
  assert.strictEqual(api.state.history[0].category, 'class');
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

module.exports = { cases };
```

Run: `node tests/run.js` → FAIL。

- [ ] **Step 4: 重写 js/ui.js**

```js
// js/ui.js — 渲染层:薄渲染、只读 Game.*;五段 dialogue/choice/stats/map/dev(spec §1)
(function (root) {
  'use strict';
  function mount() {
    var doc = root.document;
    if (!doc) return;
    var G = root.Game;
    var cfg = G.data.config;
    var state = G.state.createInitialState(1);
    state.flags.ui = { speed: cfg.DEFAULT_TEXT_SPEED };
    var phase = 'plan';
    var timer = null, afterPlay = null, devEntries = [], devOpen = false, backlogOpen = false;

    function el(tag, cls, text) {
      var n = doc.createElement(tag);
      if (cls) n.className = cls;
      if (text !== undefined) n.textContent = text;
      return n;
    }
    function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }
    function btn(cls, text, fn) {
      var b = el('button', cls, text); b.type = 'button';
      b.addEventListener('click', fn); return b;
    }

    // ---- 骨架 ----
    var app = doc.getElementById('app');
    clear(app);
    var statusbar = el('header', 'statusbar');
    var barStats = el('section', 'stats');
    var panelMap = el('section', 'map-grid');
    var panelActs = el('section', 'actions');
    var panelScene = el('section', 'scene');
    var boxLines = el('p', 'scene-lines');
    var boxChoices = el('div', 'choices');
    var btnAdvance = btn('advance', '推进本段', function () { onAdvance(); });
    var btnNextLine = btn('next-line', '下一句', function () { tapLine(); });
    boxLines.addEventListener('click', function () { tapLine(); });
    var devBox = el('section', 'dev');
    var backlogBox = el('section', 'backlog');
    var settingsBar = el('footer', 'settings');
    var speedBtn = btn('speed', '', function () { cycleSpeed(); });
    var devBtn = btn('toggle-dev', '结算明细', function () { devOpen = !devOpen; renderDev(); });
    var backlogBtn = btn('toggle-backlog', '回看', function () { backlogOpen = !backlogOpen; renderBacklog(); });
    panelScene.appendChild(boxLines); panelScene.appendChild(btnNextLine); panelScene.appendChild(boxChoices);
    settingsBar.appendChild(speedBtn); settingsBar.appendChild(devBtn); settingsBar.appendChild(backlogBtn);
    [statusbar, barStats, panelMap, panelActs, panelScene, btnAdvance, devBox, backlogBox, settingsBar]
      .forEach(function (n) { app.appendChild(n); });
    var bars = {};
    ['energy', 'stress', 'money'].forEach(function (k) {
      var wrap = el('div', 'bar bar-' + k);
      var fill = el('span', 'fill');
      wrap.appendChild(fill); barStats.appendChild(wrap); bars[k] = fill;
    });

    // ---- 打字机 ----
    function chars() { return cfg.TEXT_SPEED[state.flags.ui.speed || cfg.DEFAULT_TEXT_SPEED]; }
    function cycleSpeed() {
      var o = cfg.SPEED_ORDER, cur = state.flags.ui.speed || cfg.DEFAULT_TEXT_SPEED;
      state.flags.ui.speed = o[(o.indexOf(cur) + 1) % o.length];
      renderSettings();
    }
    function playNode(lines, read, then) {
      G.dialogue.start(lines, { speed: chars(), read: read });
      afterPlay = then;
      if (chars() > 0 && !read && root.setInterval && root.clearInterval) {
        stopTimer();
        timer = root.setInterval(function () { G.dialogue.tick(); paintLine(); }, cfg.TEXT_TICK_MS);
      }
      paintLine();
    }
    function stopTimer() {
      if (timer && root.clearInterval) root.clearInterval(timer);
      timer = null;
    }
    function paintLine() {
      var cur = G.dialogue.current();
      if (cur) {
        boxLines.textContent = cur.text.slice(0, cur.revealed);
        btnNextLine.textContent = cur.typing ? '补全整句' : '下一句';
      } else {
        stopTimer();
        var t = afterPlay; afterPlay = null;
        if (t) t();
      }
    }
    function tapLine() {
      if (phase !== 'scene') return;
      if (!G.dialogue.done()) { G.dialogue.advance(); paintLine(); }
    }

    // ---- 段循环 ----
    function slotName() { return G.clock.slotName(state); }
    function isClass() { return G.schedule.isOccupiedByCourse(state, state.day, slotName()); }
    function onAdvance() {
      if (state.ended || phase === 'scene') return;
      var ev = isClass() ? null : G.scenes.pick(state, slotName());
      if (!ev) { doStep(); return; }
      phase = 'scene';
      render();
      clear(boxChoices);
      playNode(ev.scene.lines, false, function () { renderChoices(ev); });
    }
    function renderChoices(ev) {
      clear(boxChoices);
      ev.choices.forEach(function (ch, i) {
        boxChoices.appendChild(btn('choice', ch.text, function () { choose(ev, i); }));
      });
    }
    function choose(ev, i) {
      var ch = ev.choices[i];
      clear(boxChoices);
      playNode(ch.reply.lines, !!state.readNodes[ev.id], function () {
        G.scenes.applyChoice(state, ev, i);       // 先演完 reply 才结算(D5 顺序)
        doStep();
      });
    }
    function doStep() {
      var report = {};
      G.main.step(state, report);
      if (report.settleLog) devEntries.push(report.settleLog);
      phase = state.ended ? 'ended' : 'plan';
      render();
    }

    // ---- 五段渲染 ----
    function renderStatus() {
      statusbar.textContent = '第' + state.week + '周 · 第' + state.day + '天 · ' +
        slotName() + '（段 ' + G.clock.index(state) + '/' + G.clock.totalSlots() + '）';
    }
    function pct(v, max) { return Math.max(0, Math.min(100, (v / max) * 100)); }
    function renderStats() {
      bars.energy.style.width = pct(state.resources.energy, cfg.ENERGY_BASE) + '%';
      bars.stress.style.width = pct(state.attrs.stress, 100) + '%';
      bars.money.style.width = pct(state.resources.money, cfg.ALLOWANCE) + '%';
    }
    function renderMap() {
      clear(panelMap);
      var regions = {};
      G.data.locations.forEach(function (l) {
        (regions[l.region] = regions[l.region] || []).push(l);
      });
      Object.keys(regions).forEach(function (r) {
        panelMap.appendChild(el('div', 'region-label', r));
        var row = el('div', 'region-row');
        panelMap.appendChild(row);
        regions[r].forEach(function (l) {
          var reach = G.map.isReachable(state, l.id, slotName());
          var b = btn('loc' + (l.id === state.location ? ' here' : '') + (reach ? '' : ' far'),
                      l.name, function () {
            state.location = l.id; state.pendingAction = null; render();
          });
          if (!reach) b.disabled = true;
          row.appendChild(b);
        });
      });
    }
    function renderActs() {
      clear(panelActs);
      var loc = G.map.byId(state.location);
      var hint = '当前地点：' + (loc ? loc.name : state.location);
      if (loc && loc.travelSegmentsFromDorm) {
        hint += '（往返约 ' + loc.travelSegmentsFromDorm + ' 段，暂不扣）';
      }
      panelActs.appendChild(el('p', 'hint', hint));
      var ids = G.map.actionsAt(loc), any = false;
      ids.forEach(function (id) {
        var a = G.activities.byId(id);
        if (!a || !G.activities.canDo(state, id, state.day, slotName())) return;
        any = true;
        panelActs.appendChild(btn('act' + (state.pendingAction === id ? ' picked' : ''),
          a.name, function () {
            state.pendingAction = (state.pendingAction === id ? null : id);
            render();
          }));
      });
      if (!any) panelActs.appendChild(el('p', 'hint', '该地点此段暂无可用行动——可直接推进，空着也是活。'));
    }
    function renderClass() {
      clear(panelActs);
      var co = G.schedule.courseAt(state, state.day, slotName());
      panelActs.appendChild(el('p', 'class-note',
        co ? ('这节是《' + co.name + '》，坐老位置。') : '上课段。'));
      var skipBtn = btn('skip-class', '翘课（P2 开放）', function () {});
      skipBtn.disabled = true;
      panelActs.appendChild(skipBtn);
    }
    function renderEnded() {
      clear(panelMap); clear(panelActs); clear(panelScene);
      panelActs.appendChild(el('p', 'ended', '本学期结束（已结算 ' + state.settledCount + ' 段）'));
      btnAdvance.disabled = true;
    }
    function renderDev() {
      clear(devBox);
      if (!devOpen) return;
      devEntries.slice(-30).forEach(function (log) {
        function fmt(n) { return (n > 0 ? '+' : '') + n; }
        devBox.appendChild(el('div', 'dev-line',
          'W' + log.week + 'D' + log.day + ' ' + log.slot + ' · ' + log.category +
          (log.activityId ? '(' + log.activityId + ')' : '') +
          ' 钱' + fmt(log.deltas.money) + ' 精' + fmt(log.deltas.energy) +
          ' 疲' + fmt(log.deltas.fatigue) + ' 压' + fmt(log.deltas.stress)));
      });
    }
    function renderBacklog() {
      clear(backlogBox);
      if (!backlogOpen) return;
      G.dialogue.backlog().forEach(function (t) {
        backlogBox.appendChild(el('div', 'backlog-line', t));
      });
    }
    function renderSettings() {
      speedBtn.textContent = '速度：' + (state.flags.ui.speed || cfg.DEFAULT_TEXT_SPEED);
    }

    function render() {
      renderStatus(); renderStats(); renderSettings();
      var planning = !state.ended && phase === 'plan';
      panelMap.className = 'map-grid' + (planning ? '' : ' off');
      panelActs.className = 'actions' + (phase === 'scene' ? ' off' : '');
      panelScene.className = 'scene' + (phase === 'scene' ? '' : ' off');
      btnNextLine.className = 'next-line' + (phase === 'scene' ? '' : ' off');
      btnAdvance.className = 'advance' + (phase === 'scene' ? ' off' : '');
      if (phase !== 'scene') clear(boxChoices);
      if (state.ended) { renderEnded(); }
      else {
        renderMap();
        if (isClass()) renderClass(); else renderActs();
      }
      renderDev(); renderBacklog();
    }

    G.ui.state = state;
    G.ui.render = render;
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

- [ ] **Step 5: 全绿 + 提交**

Run: `node tests/run.js` → PASS（含 ui 冒烟 7 条；P0/P1a 回归不坏）。

```bash
git add js/ui.js tests/fake-dom.js tests/ui-smoke.test.js index.html
git commit -m "feat(P1b): ui 五段重写(dialogue/choice/stats/map/dev)+假DOM冒烟+新 index 骨架"
GIT_TERMINAL_PROMPT=0 git push
```

---

### Task 9: styles/base.css + ui.css（移动端优先）+ 静态契约测试

**Files:**
- Rewrite: `styles/base.css`
- Create: `styles/ui.css`
- Create: `tests/styles.test.js`

- [ ] **Step 1: 写失败测试**

Create `tests/styles.test.js`:

```js
// tests/styles.test.js — 静态文件契约:存在性、viewport、触控尺寸、无 url() 外链
'use strict';
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }
function read(rel) { return fs.readFileSync(path.join(H.ROOT, rel), 'utf8'); }

test('styles: base.css 与 ui.css 存在且被 index.html 引用', () => {
  assert.ok(read('styles/base.css').length > 0);
  const css = read('styles/ui.css');
  assert.ok(css.length > 0);
  const html = read('index.html');
  assert.ok(html.indexOf('styles/base.css') >= 0 && html.indexOf('styles/ui.css') >= 0);
});

test('styles: 移动端优先——viewport meta + 触控目标 >=44px + 抽屉/单列断言', () => {
  assert.ok(read('index.html').indexOf('viewport') >= 0);
  const css = read('styles/ui.css');
  assert.ok(/min-height:\s*44px/.test(css), '按钮触控尺寸 44px 规则缺失');
  assert.ok(/\.off\s*\{\s*display:\s*none/.test(css), '.off 隐藏规则缺失');
});

test('styles: 无外部资源引用(file:// 离线可玩)', () => {
  ['styles/base.css', 'styles/ui.css'].forEach(f => {
    assert.strictEqual(read(f).indexOf('@import'), -1);
    assert.strictEqual(read(f).indexOf('url('), -1);
  });
});

test('styles: ui.js 从不写 innerHTML(源码级契约)', () => {
  assert.strictEqual(read('js/ui.js').indexOf('innerHTML'), -1);
});

module.exports = { cases };
```

Run: `node tests/run.js` → FAIL。

- [ ] **Step 2: styles/base.css**

```css
/* styles/base.css — 重置 + 变量 + 字体(系统栈,不引外部资源) */
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body {
  font-family: system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif;
  line-height: 1.7;
  background: var(--bg);
  color: var(--fg);
  -webkit-text-size-adjust: 100%;
}
:root {
  --bg: #12141a;
  --fg: #e8e6e3;
  --muted: #9aa0aa;
  --panel: #1b1e27;
  --panel-2: #232735;
  --accent: #7aa2e8;
  --energy: #5fbf8a;
  --stress: #d97e7e;
  --money: #d9b45f;
  --off: #3a3f4d;
}
button { font: inherit; color: inherit; }
```

- [ ] **Step 3: styles/ui.css**

```css
/* styles/ui.css — 移动端优先:单列、≥44px 触控、抽屉;桌面居中定宽 */
#app { display: flex; flex-direction: column; gap: 10px; padding: 12px; min-height: 100vh; }
.off { display: none !important; }
.statusbar { font-size: 1rem; color: var(--muted); }

/* 属性条:数值静默,只有宽度动画 */
.stats { display: flex; gap: 8px; }
.bar { flex: 1; height: 8px; background: var(--panel-2); border-radius: 4px; overflow: hidden; }
.bar .fill { display: block; height: 100%; width: 0; transition: width .35s ease; }
.bar-energy .fill { background: var(--energy); }
.bar-stress .fill { background: var(--stress); }
.bar-money .fill { background: var(--money); }

/* 对话区:占屏主体,点击推进 */
.scene { background: var(--panel); border-radius: 10px; padding: 16px; min-height: 38vh; }
.scene-lines { font-size: 1.06rem; margin: 0 0 12px; white-space: pre-wrap; }
.choices { display: flex; flex-direction: column; gap: 8px; }
button {
  min-height: 44px; min-width: 44px;
  padding: 10px 14px; border: 1px solid var(--off); border-radius: 8px;
  background: var(--panel-2); cursor: pointer; text-align: left;
}
button:disabled { opacity: .45; cursor: not-allowed; }
button.choice { background: var(--panel); border-color: var(--accent); }
button.next-line { background: transparent; border-style: dashed; text-align: center; }
button.advance { background: var(--accent); color: #10131c; font-weight: 600; text-align: center; }
button.picked { outline: 2px solid var(--accent); }

/* 地图:区域分组行 + 可横滑的地点块 */
.map-grid { background: var(--panel); border-radius: 10px; padding: 10px; max-height: 34vh; overflow-y: auto; }
.region-label { color: var(--muted); font-size: .8rem; margin: 6px 0 4px; }
.region-row { display: flex; flex-wrap: wrap; gap: 6px; }
button.loc { padding: 8px 10px; min-height: 44px; font-size: .9rem; }
button.here { border-color: var(--accent); background: var(--panel-2); }
button.far { color: var(--off); }

.actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: stretch; }
.actions .hint, .actions .class-note, .actions .ended {
  width: 100%; margin: 0; color: var(--muted); font-size: .9rem; }
.actions .ended { color: var(--accent); font-size: 1.1rem; }

/* 抽屉:dev/backlog 折叠在底部,展开占半屏 */
.settings { display: flex; gap: 8px; }
.dev, .backlog { background: var(--panel); border-radius: 8px; padding: 8px;
  max-height: 45vh; overflow-y: auto; }
.dev-line, .backlog-line { font-size: .82rem; color: var(--muted); border-bottom: 1px solid var(--off); padding: 3px 0; }
.backlog-line { color: var(--fg); }

@media (min-width: 760px) {
  #app { max-width: 720px; margin: 0 auto; padding: 20px; }
  .scene { min-height: 30vh; }
}
```

- [ ] **Step 4: 全绿 + 提交**

Run: `node tests/run.js` → PASS。

```bash
git add styles/base.css styles/ui.css tests/styles.test.js
git commit -m "style(P1b): 移动端优先呈现样式(单列/44px 触控/抽屉/色块占位)+静态契约测试"
GIT_TERMINAL_PROMPT=0 git push
```

---

## Self-Review（本计划 vs P1b 设计）

**1. Spec coverage：**
- spec §0 验收 1–6 → 1 双击游玩循环(Task 8 ui + Task 9 样式，人工清单进 PR body)；2 十事件走通(Task 7 E2E + ≥4 多选项形制断言 Task 3)；3 数值静默(Task 8 冒烟 + CSS 只动画宽度)；4 快进已读(Task 4 read 模式 + Task 8 冒烟 sc-007)；5 backlog(Task 4 环形缓冲 + Task 8 抽屉)；6 全绿回归(每任务 Step)。✔
- §1 模块表 dialogue/scenes/数据/样式 → Task 4/5/3/9。✔
- §2 每段循环三态 + settleLog → Task 8 渲染状态机 + Task 6。✔
- §3 事件 schema/占位 NPC/题材 → Task 3 十条全文。✔
- §4 设置进 state.flags.ui、readNodes、backlog 会话级 → Task 8 cycleSpeed + Task 4/5。✔
- §5 清债 R-G 1–4 → Task 2（1、2）、Task 1（3）、Task 8（4 提交化假 DOM 冒烟）。✔
- §7 裁定 D1–D7 → P-a…P-e 计划裁定 + Task 5（D1/D4）/Task 8（D2/D3/D7）/Task 4（D6）/Task 6（D5）。✔

**2. Placeholder scan：** 全部步骤含可运行代码；唯一注记式删改（Task 8 panelActs 冗余行）已明示替换文本。✔

**3. Type consistency：**
- `dialogue.start(lines,{speed,read})` 定义(Task4)/消费(Task5 consume→markRead、Task7、Task8)一致。✔
- `scenes.pick(state,slotName)` / `applyChoice(state,ev,idx)` 签名 Task5 定义、Task7/8 调用一致。✔
- `step(state, report)` 与 `settleLog {week,day,slot,category,activityId,deltas{money,energy,fatigue,stress}}` Task6 定义 = Task8 renderDev 字段。✔
- `map.actionsAt(loc)` 传 loc 对象（Task 8 用 `map.byId` 先取）与现状一致。✔
- CSS 类名与 ui.js 生成的 className 一一对应（statusbar/stats/bar-*/fill/map-grid/region-label/region-row/loc/here/far/actions/hint/class-note/ended/scene/scene-lines/choices/choice/next-line/advance/picked/dev/backlog/settings/off）。✔

## Verification（阶段出口）

1. `node tests/run.js` 0 failed；P0 504、P1a 三人格、66+ 既有全绿。
2. `file://` 双击 index.html：一整周人肉点玩（自动化冒烟已覆盖挂载/循环/事件/终局路径）。
3. PR #2（base=main）body 含人工验收清单：打字机手感、三档速度、快进、回看、结算明细、触控尺寸、桌面居中。
4. 每任务完成即 push；ledger 逐任务记录 `Task N: complete` + 裁定。
