# P3a 全学期跑通 Implementation Plan

> **For agentic workers**: REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把「开局选课（投豆抢课）→ 504 段一学期 → 期中/期末考试 → 五维结局画面」跑通成一条完整可重开的循环；人物内容一律占位。

**Architecture:** 三个新引擎模块 `js/enrollment.js`（开局前置抢课）、`js/exams.js`(复习记账/突击/考试结算/出分)、`js/endings.js`（五维纯函数+特征匹配），全部走 P2 已定的守卫风格挂点（`main.step` 尾调用，模块缺席零副作用）；考试复用 P2 seedMainline 的 eventQueue 注入（D-P3a-16），知识点 flag 复用既有 when.flags 面，零新增 schema。

**Tech Stack:** 纯 ES5 IIFE（无构建/无 npm/无 TS），浏览器 `file://` 直开；测试 = Node `vm` 沙箱（`tests/harness.js`，`node tests/run.js` 自动发现，**永不改 harness**）。

**Spec:** `docs/superpowers/specs/2026-10-10-univ-life-p3a-full-loop-design.md`（本计划逐条实现其 §2/§6 裁定 D-P3a-1..17）

## Global Constraints（每条任务隐含遵守，值逐字取自 spec §1/§6）

- `file://` 双击即玩；无 npm/构建/TS/CI/fetch；内容全 `.js` IIFE 挂 `Game.data`；引擎/内容分离，新增可调数全进 `Game.data.config`。
- 决定论：同 seed 同操作序列 ⇒ 逐字节同终态。随机一律走 seedRng 通道 `((state.seed + state.rngCounter) >>> 0)` 新建 rng，**每次独立抽样入口 rngCounter 恰 +1**；非抽样路径不烧 counter。
- state 纯 JSON（无 Date/Map/函数；prep 用十分位整数，D-P3a-5）。
- 呈现 galgame：新增事件每个 choice 必填 reply（2–5 行中文）；数值静默，明细进 dev 面板；玩家可见文案全中文。
- 回归铁律：`node tests/run.js` 基线 **242 只增不减**；P0 的 504 段回归、p2-integration 三闸、checker 零引用错不得破坏。
- headless 兼容（计划对 spec §2.1 的落地裁定）：`main.runPersona/runHeadless` 无抢课界面——**persona 直写 `state.courses`（`state.enrolled===false`）时，seedMainline 不得注入考试事件**，否则既有 242 基线里的 504 终态被改写。考试事件注入只认 `state.enrolled===true`（走过 `enrollment.settle` 成功路径）。
- 存档：`SAVE_VERSION 1 → 2` 即拒旧档（save.js 的 `obj.version !== SAVE_VERSION` 检查零额外代码），不迁移（D-P3a-15）。

## 计划裁定 R-P3a-α（对 spec D-P3a-3 数值的可行性修正——结构不变，数字重平）

spec §6 D-P3a-3 草案线档（cold[10,20]/normal[18,32]/hot[35,55]）× CREDITS_WINDOW[15,30] × BEANS_TOTAL 100 三者合算不可行：池中恒含 2 门 star（必失，草案定在 math 4 学分 + cs 3 学分上），可赢学分 ≈17，而在 100 豆内稳赢 15 学分需约 7 门课 × 均值 ~20 豆 ≈ 140 豆——spec §4.2 的 E2E 会在选课步直接死锁。修正（已在本计划各任务码表中落地）：

- 线档降半：`POPULARITY_LINES = { cold:[5,12], normal:[10,18], hot:[15,25], star:[61,100] }`（star 下界 > 单门上限 60 的「必失」结构不变；单调分档不变）。
- star 两门改挂 **低学分通识热门**（econs 2 学分 / writing 2 学分，均为现实中最像「抢疯了的水课」的画像），必失代价从 7 学分降到 4 学分，符合总纲「必抢不到 1-2 门」的课程数口径而非学分口径。
- 学分窗下限 15→10：`CREDITS_WINDOW: [10, 30]`（100 豆稳赢 4-6 门 ≈ 10-14 学分可达；上限 30 与池总量仍构成约束面）。
- 错了的代价：抢课难度手感偏松——数值平衡本就是 P4 结局模拟器的活（spec §6 D-P3a-3 原行「难度手感需再校」即此）。执行时 ledger 记 `Ruling: R-P3a-α`，spec 回填在收官 docs commit 一并做。

## 参考基线（执行前必读的现行代码事实）

- `js/main.js:57`：`if (G.events && G.events.seedMainline) G.events.seedMainline(state);` 每步尾调用——exams hook 照此守卫风格加。
- `js/events.js` `seedMainline`：扫 `eventsMain` 桶里 `layer:'main'` 且 once 且 `when.week` 覆盖当前周的事件入队；防重双闸 = consumedEvents + eventQueue 成员资格。
- `js/activities.js:24`：`state.resources.energy = Math.max(0, state.resources.energy - a.cost.energy);`——突击折半在这**之前**折。
- `data/activities.js`：`study` 耗精 15、`review` 耗精 18（category 均为 `'study'`）。
- `js/rules.js:6-7`：`KNOWN` 白名单与 `CMP = /^(>=|<=|<|>|==)(-?\d+)$/`。
- `js/effects.js`：原子 if-else 链尾 `else throw new Error('unknown effect atom')`。
- `js/checker.js`：`checkAll(events, world)`，code 集十四种；`G.data.courses` 装载链在 checker 之后，**只能在 checkAll 运行时读**。
- `index.html` 加载契约：数据 → 引擎（按依赖）→ ui 最后。
- 段语义：`state.slot` 0..3 对应 `G.clock.SLOTS = ['morning','midday','evening_class','golden']`；黄金段不排课。
- npc `stage` 现状：全代码库无人写 `stage`（只有读侧），P3a 关系维按 0 是预期（social.js 在 P3b 账单）。
- P2 golden 依赖：sc-005/sc-007（once:false 宽窗）在 week1 dorm/field 抢占位——main 桶新增事件**不得**用 once:true 抢这两条的周窗，否则 p2-integration 红。

## File Structure（总览）

| 动作 | 文件 | 职责 |
|---|---|---|
| Create | `js/enrollment.js` | 池抽样 + 投豆结算（纯引擎）——Task 3 |
| Create | `js/exams.js` | prepPct/cramInfo/onStep/settleExam/settleFromPhase/gpaOf——Task 4/5/6/11 |
| Create | `js/endings.js` | 五维纯函数 dims + 匹配 resolve——Task 7 |
| Create | `data/endings.js` | 6+1 结局文案 + cond（零具名 NPC，D-P3a-13）——Task 8 |
| Create | `tests/enrollment.test.js` | 任务 2/3 钉 |
| Create | `tests/exams.test.js` | 任务 4/5/6/11 钉 |
| Create | `tests/endings.test.js` | 任务 7/8/9 钉 |
| Create | `tests/p3a-integration.test.js` | 任务 12 E2E |
| Modify | `data/config.js` | SAVE_VERSION→2 + P3a 常数 |
| Modify | `js/state.js` | 八个新字段 |
| Modify | `data/courses.js` | 8→14 门 + popularity/reviewNeed/subjectGag |
| Modify | `js/rules.js` | KNOWN + prep 分支 |
| Modify | `js/effects.js` | +addScore:[courseId,delta] 原子 + addResource 白名单收紧 |
| Modify | `js/scenes.js` | +choiceWhen/firstChoiceIndex/lockedIndex + 考试/仪式 consumed 双钩（Task 4 一次落齐） |
| Modify | `js/activities.js` | 突击折半 + prep 记账 |
| Modify | `js/main.js` | step 尾挂 exams.onStep + ended 定局 + settle 尾清 pendingTarget |
| Modify | `js/events.js` | seedMainline + enrolled 闸 + 课程 filter |
| Modify | `js/checker.js` | +六种 code（courses/prep/endings/ch.when） |
| Modify | `js/ui.js` | 选课界面 / study 目标 chip / 结局面板 / 旧档提示 / 时基 seed |
| Modify | `index.html` | +3 js +1 data script 行 |
| Modify | `data/events/main.js` | 选课指导 + 考试模板工厂 + 出分仪式 |
| Modify | `data/events/scripted.js` | 知识 flag 事件工厂 |
| Modify | 既有 tests | 新 load 行 + 受影响既有钉的最小改动（任务内逐条给出） |

---

### Task 1: config 常数 + state 八新字段 + SAVE_VERSION→2

**Files:**
- Modify: `data/config.js`, `js/state.js`
- Modify(test): `tests/save.test.js`, `tests/ui-smoke.test.js`（仅当有版本字面量钉）

**Interfaces:**
- Produces: `Game.data.config.{BEANS_TOTAL,BEAN_BET_MAX,ENROLL_POOL_SIZE,CREDITS_WINDOW,POPULARITY_LINES,STUDY_PREP_UNIT,CRAM_FROM_WEEK,CRAM_GAP_RATIO,CRAM_ENERGY_MULT,CRAM_PREP_CAP,CRAM_STRESS_PER_UNIT,EXAM_BASE_WEIGHT,ATTEND_BONUS_MAX,ATTEND_BONUS_PER_SEG,ATTEND_SEG_CAP,EXAM_JITTER,FAIL_SCORE,EXAM_WINDOWS,GPA_BANDS,DIM_KEYS,SAVE_VERSION:2}`；`state.{prep,courseGrades,pendingTarget,peakStress,placesSeen,enrollPool,enrolled,endingId}`。

- [ ] **Step 1: 写失败测试**

在 `tests/state.test.js` 的既有 create 用例追加（若无该文件，新建 `tests/p3a-foundation.test.js` 承载，load `data/config.js, js/state.js`）：

```js
test('state 携带 P3a 八新字段且纯 JSON', () => {
  const s = G.state.createInitialState(7);
  assert.deepEqual(s.prep, {});
  assert.deepEqual(s.courseGrades, {});
  assert.strictEqual(s.pendingTarget, null);
  assert.strictEqual(s.peakStress, 0);
  assert.deepEqual(s.placesSeen, {});
  assert.deepEqual(s.enrollPool, []);
  assert.strictEqual(s.enrolled, false);
  assert.strictEqual(s.endingId, '');
  JSON.parse(JSON.stringify(s)); // 纯 JSON 自检不抛
});
test('SAVE_VERSION 升到 2', () => {
  assert.strictEqual(G.data.config.SAVE_VERSION, 2);
});
```

- [ ] **Step 2: 跑测试确认红**

Run: `node tests/run.js`。Expected: 新钉 FAIL（字段 undefined / version=1）。

- [ ] **Step 3: 实现——`data/config.js`**

`SAVE_VERSION: 1` 行替换为：

```js
    SAVE_VERSION: 2,               // 存档 schema 版本（D-P3a-15：1→2，旧档拒读不迁移）
```

在 `BACKLOG_MAX: 200` 行**前**插入（BACKLOG_MAX 保持末键无逗号）：

```js
    // ---- P3a 抢课/考试/结局常数（spec §2，全部引擎侧可调） ----
    BEANS_TOTAL: 100,              // 投豆总额（总纲 §3.1）
    BEAN_BET_MAX: 60,              // 单门投注上限（D-P3a-3：star 下界 61 ⇒ 必失）
    ENROLL_POOL_SIZE: 10,          // 池 = 14 门抽 10（D-P3a-2）
    CREDITS_WINDOW: [10, 30],      // 入选学分和窗口（R-P3a-α 下限修正），超限整单拒绝
    POPULARITY_LINES: { cold: [5, 12], normal: [10, 18],
                        hot: [15, 25], star: [61, 100] },  // 中签线档（R-P3a-α）
    STUDY_PREP_UNIT: 10,           // 1 段复习 = prep 十分位 +10（D-P3a-5）
    CRAM_FROM_WEEK: 16,            // 突击窗口起始周（总纲 §8.2）
    CRAM_GAP_RATIO: 0.5,           // 缺口 ≥ 50% 期末需求 ⇒ 突击成立
    CRAM_ENERGY_MULT: 0.5,         // 突击期 invest 行动精力消耗 ×0.5
    CRAM_PREP_CAP: 0.8,            // 突击期 prep 封顶 80% 需求
    CRAM_STRESS_PER_UNIT: 2,       // 突击期每次 prep 记账 stress+2（D-P3a-7）
    EXAM_BASE_WEIGHT: 0.7,         // score = prepPct×0.7×100 + 出勤 + 选项质量 + 微扰
    ATTEND_BONUS_PER_SEG: 0.1,     // 出勤加成 = 出勤段数 ×0.1（≤ 上限）
    ATTEND_BONUS_MAX: 10,
    EXAM_JITTER: 3,                // seedRng 微扰 ±3
    FAIL_SCORE: 60,                // score < 60 ⇒ fail
    EXAM_WINDOWS: [[6, 8], [16, 18]],  // examWindow=1 的周区间（D-P3a-11）
    GPA_BANDS: [[90, 4.0], [80, 3.0], [70, 2.0], [60, 1.0]],  // 4.0 制映射（D-P3a-10）
    DIM_KEYS: ['academic', 'network', 'experience', 'self', 'selfreliance'],
```

- [ ] **Step 4: 实现——`js/state.js`**

`examWindow: 0,` 行后、`rngCounter: 0,` 前插入：

```js
      // ---- P3a 八字段（spec §2.2；全部纯 JSON） ----
      prep: {},                    // {courseId: 十分位整数}（D-P3a-5）
      courseGrades: {},            // {courseId: {score,gpa,fail,bonus,phase}}
      pendingTarget: null,         // study/review 目标课程 id（D-P3a-6 无目标白过）
      peakStress: 0,               // 压力峰值（自我维扣分项）
      placesSeen: {},              // {locId: true}（体验维）
      enrollPool: [],              // 池抽样结果缓存（决定论回放依赖，D-P3a-2）
      enrolled: false,             // 走过 enrollment.settle 成功路径
      endingId: '',                // 结局 id（Task9 main 挂点经 endings.resolve 写入）
```

- [ ] **Step 5: 修版本字面量钉**

`grep -n "SAVE_VERSION\|version: *1\|version:1" tests/`——save/ui-smoke 里若有 localStorage fixture 的 `{version:1,...}` 字面量：读档成功样本改 `version:2`，另保留/新增「version:1 被拒」钉。键名 `ucls:save:v1` **不改**（版本判定只走 SAVE_VERSION 字段）。

- [ ] **Step 6: 全套绿**

Run: `node tests/run.js`。Expected: 242+新钉全绿；P0 504、p2-integration 不红（新字段无消费方，行为恒等）。

- [ ] **Step 7: Commit**

```bash
git add data/config.js js/state.js tests/
git commit -m "feat(P3a): Task1 抢课/考试/结局常数 + state 八新字段 + SAVE_VERSION→2 拒旧档"
```

---

### Task 2: 课程数据 8→14 门 + 三新字段契约

**Files:**
- Modify: `data/courses.js`
- Create: `tests/enrollment.test.js`

**Interfaces:**
- Produces: `Game.data.courses` 十四条目，每条含 `popularity∈{cold,normal,hot,star}`、`reviewNeed:{mid,final}`（单位=段）、`subjectGag:string[]`；**star 门数恰 2（econs/writing，R-P3a-α）**、`hardness:'soft'` ≥1；教师名一律含「占位」后缀。

- [ ] **Step 1: 写失败测试**

新建 `tests/enrollment.test.js`：

```js
'use strict';
const { makeContext, load } = require('./harness');
const test = require('node:test');
const assert = require('node:assert');
const ctx = makeContext();
['data/config.js','data/courses.js'].forEach(f => load(ctx, f));
const G = ctx.Game;

test('课程池契约：14 门、字段齐、star 恰 2、soft ≥1', () => {
  const cs = G.data.courses;
  assert.strictEqual(cs.length, 14);
  const POP = { cold:1, normal:1, hot:1, star:1 };
  const NEED = { soft:[0,1], normal:[2,4], lab:[2,5], hard:[3,6] };
  cs.forEach(c => {
    assert.ok(POP[c.popularity], c.id + ' popularity 非法: ' + c.popularity);
    assert.ok(Array.isArray(c.subjectGag) && c.subjectGag.length > 0);
    const n = NEED[c.hardness];
    assert.deepStrictEqual([c.reviewNeed.mid, c.reviewNeed.final], n, c.id + ' reviewNeed 应照硬度表');
    assert.ok(c.teacher && c.teacher.indexOf('占位') >= 0, c.id + ' 教师必须占位名');
    c.meets.forEach(m => assert.notStrictEqual(m.slot, 'golden', c.id + ' 黄金段不排课'));
  });
  assert.strictEqual(cs.filter(c => c.popularity === 'star').length, 2);
  assert.ok(cs.filter(c => c.hardness === 'soft').length >= 1);
});
```

- [ ] **Step 2: 跑测试确认红**（`node tests/run.js`——14 门断言 FAIL）

- [ ] **Step 3: 实现——`data/courses.js` 整文件替换**（既有条目补三字段并给教师加「(占位)」；新增 6 门；硬度→reviewNeed 映射 soft[0,1]/normal[2,4]/lab[2,5]/hard[3,6] 照总纲 §3.2；meets 全部 day∈1..7、slot≠golden）：

```js
// data/courses.js
(function (root) {
  'use strict';
  root.Game = root.Game || {};
  root.Game.data = root.Game.data || {};
  // golden 绝不出现（总纲 §2.1）。meets 为 {day:1..7, slot:morning|midday|evening_class}。
  // P3a 三新字段（spec §2.2）：popularity 抢课档；reviewNeed{mid,final} 复习需求段数
  // （总纲 §3.2 硬度表：水0/1 普通2/4 实验2/5 硬3/6）；subjectGag 考试模板占位梗文本（可整批换）。
  root.Game.data.courses = [
    { id: 'math',  name: '高等数学',   credits: 4, hardness: 'hard',   gpaCap: 96,
      meets: [{day:1,slot:'morning'},{day:3,slot:'morning'}],
      energyCost: 20, fatigueWeek: 3, teacher: 't_wang(占位)',  rollcallTendency: 'high',
      popularity: 'hot', reviewNeed: {mid:3, final:6}, subjectGag: ['级数敛散性', '中值定理'] },
    { id: 'phys',  name: '大学物理',   credits: 3, hardness: 'hard',   gpaCap: 96,
      meets: [{day:2,slot:'morning'},{day:4,slot:'midday'}],
      energyCost: 20, fatigueWeek: 3, teacher: 't_chen(占位)',  rollcallTendency: 'high',
      popularity: 'hot', reviewNeed: {mid:3, final:6}, subjectGag: ['转动惯量', '麦克斯韦方程组'] },
    { id: 'cs',    name: '程序设计',   credits: 3, hardness: 'normal', gpaCap: 92,
      meets: [{day:1,slot:'midday'}],
      energyCost: 12, fatigueWeek: 1, teacher: 't_liu(占位)',   rollcallTendency: 'mid',
      popularity: 'normal', reviewNeed: {mid:2, final:4}, subjectGag: ['指针越界', '递归爆栈'] },
    { id: 'eng',   name: '大学英语',   credits: 2, hardness: 'normal', gpaCap: 92,
      meets: [{day:2,slot:'midday'}],
      energyCost: 12, fatigueWeek: 1, teacher: 't_zhang(占位)', rollcallTendency: 'mid',
      popularity: 'normal', reviewNeed: {mid:2, final:4}, subjectGag: ['视译长难句', '单词拼写'] },
    { id: 'lab',   name: '物理实验',   credits: 1, hardness: 'lab',    gpaCap: 90,
      meets: [{day:5,slot:'evening_class'}],
      energyCost: 15, fatigueWeek: 2, teacher: 't_sun(占位)',   rollcallTendency: 'high',
      popularity: 'normal', reviewNeed: {mid:2, final:5}, subjectGag: ['示波器纹路', '数据处理'] },
    { id: 'elec',  name: '电路实验',   credits: 1, hardness: 'lab',    gpaCap: 90,
      meets: [{day:3,slot:'evening_class'}],
      energyCost: 15, fatigueWeek: 2, teacher: 't_zhao(占位)',  rollcallTendency: 'high',
      popularity: 'cold', reviewNeed: {mid:2, final:5}, subjectGag: ['基尔霍夫方程', '面包板接线'] },
    { id: 'seminar', name: '通识讲座', credits: 1, hardness: 'soft',   gpaCap: 88,
      meets: [{day:4,slot:'evening_class'}],
      energyCost: 6,  fatigueWeek: 0, teacher: 't_qian(占位)',  rollcallTendency: 'low',
      popularity: 'cold', reviewNeed: {mid:0, final:1}, subjectGag: ['听讲心得'] },
    { id: 'art',   name: '艺术鉴赏',   credits: 1, hardness: 'soft',   gpaCap: 88,
      meets: [{day:5,slot:'midday'}],
      energyCost: 6,  fatigueWeek: 0, teacher: 't_zhou(占位)',  rollcallTendency: 'low',
      popularity: 'cold', reviewNeed: {mid:0, final:1}, subjectGag: ['流派辨认'] },
    { id: 'stats', name: '概率统计',   credits: 3, hardness: 'hard',   gpaCap: 96,
      meets: [{day:3,slot:'midday'},{day:5,slot:'morning'}],
      energyCost: 20, fatigueWeek: 3, teacher: 't_wu(占位)',    rollcallTendency: 'high',
      popularity: 'hot', reviewNeed: {mid:3, final:6}, subjectGag: ['中心极限定理', '假设检验'] },
    { id: 'psycho', name: '普通心理学', credits: 2, hardness: 'normal', gpaCap: 92,
      meets: [{day:2,slot:'evening_class'}],
      energyCost: 12, fatigueWeek: 1, teacher: 't_gao(占位)',   rollcallTendency: 'mid',
      popularity: 'normal', reviewNeed: {mid:2, final:4}, subjectGag: ['巴甫洛夫的狗', '短期记忆容量'] },
    { id: 'econs', name: '经济学原理', credits: 2, hardness: 'normal', gpaCap: 92,
      meets: [{day:1,slot:'evening_class'}],
      energyCost: 12, fatigueWeek: 1, teacher: 't_he(占位)',    rollcallTendency: 'mid',
      popularity: 'star', reviewNeed: {mid:2, final:4}, subjectGag: ['机会成本', '弹性曲线'] },
    { id: 'writing', name: '大学写作', credits: 2, hardness: 'soft',   gpaCap: 88,
      meets: [{day:4,slot:'midday'}],
      energyCost: 6,  fatigueWeek: 0, teacher: 't_luo(占位)',   rollcallTendency: 'low',
      popularity: 'star', reviewNeed: {mid:0, final:1}, subjectGag: ['命题作文'] },
    { id: 'photo', name: '摄影基础',   credits: 1, hardness: 'soft',   gpaCap: 88,
      meets: [{day:6,slot:'midday'}],
      energyCost: 6,  fatigueWeek: 0, teacher: 't_yan(占位)',   rollcallTendency: 'low',
      popularity: 'cold', reviewNeed: {mid:0, final:1}, subjectGag: ['曝光三要素'] },
    { id: 'history', name: '中国近代史', credits: 3, hardness: 'normal', gpaCap: 92,
      meets: [{day:6,slot:'morning'}],
      energyCost: 12, fatigueWeek: 1, teacher: 't_deng(占位)',  rollcallTendency: 'mid',
      popularity: 'cold', reviewNeed: {mid:2, final:4}, subjectGag: ['时间线默写'] }
  ];
})(typeof globalThis !== 'undefined' ? globalThis : this);
```

- [ ] **Step 4: 跑测试确认绿 + 全套无回归**（Run: `node tests/run.js`；schedule/checker 消费方不受新字段影响）

- [ ] **Step 5: Commit**

```bash
git add data/courses.js tests/enrollment.test.js
git commit -m "feat(P3a): Task2 课程 8→14 门 + popularity/reviewNeed/subjectGag 契约（star 恰 2）"
```

---

### Task 3: js/enrollment.js 投豆抢课引擎

**Files:**
- Create: `js/enrollment.js`
- Modify: `tests/enrollment.test.js`（追加）

**Interfaces:**
- Consumes: `Game.rng.create`、`Game.data.{config,courses}`、`Game.state`（测试）。
- Produces: `Game.enrollment.pool(state) -> string[]`（缓存进 `state.enrollPool`，入口 rngCounter 恰 +1）；`Game.enrollment.settle(state, bets) -> {ok, enrolled[], lost[], reasons{}}`（成功才写 `state.courses/enrolled`，入口恰 +1）；`Game.enrollment.courseById(id)`。
- **rng 预算契约（计划裁定）**：pool / settle 各为一个抽样入口——入口内多次 `next()` 只烧 rngCounter **一次**（spec §1「每次独立抽样」在整池/整单结算粒度上的落地）。

- [ ] **Step 1: 追加失败测试**

`tests/enrollment.test.js` 顶部 load 列表补 `'js/rng.js','js/state.js','js/enrollment.js'`，追加：

```js
const fresh = seed => G.state.createInitialState(seed);

test('pool：10 门、恒含 2 star ≥1 soft、缓存幂等、rngCounter 恰 +1', () => {
  const s = fresh(42);
  const p = G.enrollment.pool(s);
  assert.strictEqual(p.length, 10);
  const byId = id => G.data.courses.find(c => c.id === id);
  assert.strictEqual(p.filter(id => byId(id).popularity === 'star').length, 2);
  assert.ok(p.filter(id => byId(id).hardness === 'soft').length >= 1);
  assert.strictEqual(G.enrollment.pool(s), p);          // 缓存：同一数组引用
  assert.strictEqual(s.rngCounter, 1);
});

test('star 必失钉：50 投注下 star 恒不中签（star 线≥61；60 seeds 扫噪声档）', () => {
  for (let seed = 0; seed < 60; seed++) {
    const s = fresh(seed);
    const starIds = G.enrollment.pool(s).filter(id =>
      G.data.courses.find(c => c.id === id).popularity === 'star');
    const bets = {}; bets[starIds[0]] = 50; bets[starIds[1]] = 50;   // 50+50=100 不过总额
    const r = G.enrollment.settle(s, bets);
    if (r.ok) {
      assert.ok(r.enrolled.indexOf(starIds[0]) < 0);
      assert.ok(r.enrolled.indexOf(starIds[1]) < 0);
    } else {
      assert.ok(r.reasons.__credits);   // 唯一可能拒绝：star 全失 ⇒ 0 学分出窗外
    }
  }
});

test('豆守恒 + 单门上限 + 校验期零突变', () => {
  const s = fresh(7);
  const p = G.enrollment.pool(s);
  const bad = {}; bad[p[0]] = 61;
  assert.strictEqual(G.enrollment.settle(s, bad).ok, false);
  const over = {}; p.forEach((id, i) => { over[id] = i < 3 ? 40 : 0; });
  assert.strictEqual(G.enrollment.settle(s, over).ok, false);   // 120 > 100
  assert.strictEqual(s.enrolled, false);
  assert.deepStrictEqual(s.courses, []);
  assert.strictEqual(G.enrollment.settle(s, { nope: 10 }).ok, false); // 池外课
  const okB = {}; p.forEach((id, i) => { okB[id] = i === 0 ? 0 : 10; });
  const r = G.enrollment.settle(s, okB);
  assert.strictEqual(r.enrolled.concat(r.lost).length,
    p.length - 1);                     // 恰 = 申请过的课（投注>0），无一丢失
  r.enrolled.forEach(id => assert.ok(okB[id] >= 1));
  assert.strictEqual(s.enrolled, r.ok);
});

test('学分窗整单拒绝：全押 star 侧 ⇒ __credits 且 state 不动', () => {
  const s = fresh(9);
  const starIds = G.enrollment.pool(s).filter(id =>
    G.data.courses.find(c => c.id === id).popularity === 'star');
  const bets = {}; bets[starIds[0]] = 50; bets[starIds[1]] = 50;   // star 线≥61 恒失 ⇒ 0 学分
  const r = G.enrollment.settle(s, bets);
  assert.strictEqual(r.ok, false);
  assert.ok(r.reasons.__credits);
  assert.deepStrictEqual(s.courses, []);
});

test('决定论：同 seed 同 bets ⇒ 同 pool 同结果，counter 各恰 +2', () => {
  const a = fresh(123), b = fresh(123);
  const bets = {};
  G.enrollment.pool(a).forEach(id => { bets[id] = 10; });
  const ra = G.enrollment.settle(a, bets);
  const rb = G.enrollment.settle(b, bets);
  assert.deepStrictEqual(ra, rb);
  assert.strictEqual(a.rngCounter, 2); assert.strictEqual(b.rngCounter, 2);
  assert.deepStrictEqual(a.enrollPool, b.enrollPool);
});
```

- [ ] **Step 2: 确认红**（`Game.enrollment` undefined）

- [ ] **Step 3: 实现 `js/enrollment.js`**

```js
// js/enrollment.js — P3a 投豆抢课（spec §2.1；D-P3a-1/2/3）：开局前置，不占 504 段。
// rng 预算：pool / settle 各为一个抽样入口——入口内多次 next() 只烧 rngCounter 一次
// （计划裁定，与 D-P2-17 批量入队不逐事烧 counter 同式）。
(function (root) {
  'use strict';
  function boot() {
    var G = root.Game;
    function cfg() { return G.data.config; }
    function courseById(id) {
      var list = G.data.courses;
      for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
      return null;
    }
    function pool(state) {
      if (state.enrollPool && state.enrollPool.length) return state.enrollPool;
      var next = G.rng.create((state.seed + state.rngCounter) >>> 0).next;
      function shuffled(arr) {                    // Fisher-Yates，rng 驱动，不动原数组
        var a = arr.slice();
        for (var i = a.length - 1; i > 0; i--) {
          var j = Math.floor(next() * (i + 1));
          var t = a[i]; a[i] = a[j]; a[j] = t;
        }
        return a;
      }
      var star = G.data.courses.filter(function (c) { return c.popularity === 'star'; });
      var soft = G.data.courses.filter(function (c) { return c.hardness === 'soft'; });
      var stars2 = shuffled(star).slice(0, 2);
      var softPick = shuffled(soft.filter(function (c) {               // soft 保证排除已入选 star（writing 双属性）
        return stars2.indexOf(c) < 0; })).slice(0, 1);
      var chosen = stars2.concat(softPick).map(function (c) { return c.id; });
      var rest = G.data.courses.filter(function (c) { return chosen.indexOf(c.id) < 0; });
      var need = cfg().ENROLL_POOL_SIZE - chosen.length;
      chosen = chosen.concat(shuffled(rest).slice(0, need).map(function (c) { return c.id; }));
      state.rngCounter++;
      state.enrollPool = chosen;
      return chosen;
    }
    function settle(state, bets) {
      var c = cfg(), reasons = {}, total = 0;
      bets = bets || {};
      Object.keys(bets).forEach(function (id) {
        var b = bets[id];
        if (!Number.isInteger(b) || b < 0) reasons[id] = '投注须为非负整数';
        else if (b > c.BEAN_BET_MAX) reasons[id] = '超单门投注上限 ' + c.BEAN_BET_MAX;
        if (pool(state).indexOf(id) < 0) reasons[id] = '课程不在本局池内';
        total += (typeof b === 'number' && b > 0) ? b : 0;
      });
      if (total > c.BEANS_TOTAL) reasons.__total = '总投注 ' + total + ' 超出 ' + c.BEANS_TOTAL;
      if (Object.keys(reasons).length)
        return { ok: false, enrolled: [], lost: [], reasons: reasons };
      var next = G.rng.create((state.seed + state.rngCounter) >>> 0).next;
      var enrolled = [], lost = [];
      pool(state).forEach(function (id) {
        var b = bets[id];
        if (!b) return;                            // 未投注 = 未申请
        var band = c.POPULARITY_LINES[courseById(id).popularity];
        var line = Math.floor(next() * (band[1] - band[0] + 1)) + band[0];
        (b >= line ? enrolled : lost).push(id);
      });
      state.rngCounter++;
      var credits = enrolled.reduce(function (n, id) { return n + courseById(id).credits; }, 0);
      if (credits < c.CREDITS_WINDOW[0] || credits > c.CREDITS_WINDOW[1])
        return { ok: false, enrolled: [], lost: [], reasons:
          { __credits: '入选学分 ' + credits + '，不在 ' + c.CREDITS_WINDOW[0] + '-' +
            c.CREDITS_WINDOW[1] + ' 窗内，整单拒绝（state 未改动，可重新投注）' } };
      state.courses = enrolled;
      state.enrolled = true;
      return { ok: true, enrolled: enrolled, lost: lost, reasons: {} };
    }
    G.enrollment = { pool: pool, settle: settle, courseById: courseById };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
```

注：校验期（`reasons` 扫描）会调 `pool(state)`——池已缓存时零 rng；未缓存时校验先烧 1 次 counter 属合法抽样（决定论仍成立，测试钉以同 seed 双跑等值为准）。

- [ ] **Step 4: enrollment 测试绿 + 全套无回归**（`node tests/run.js`）

- [ ] **Step 5: Commit**

```bash
git add js/enrollment.js tests/enrollment.test.js
git commit -m "feat(P3a): Task3 投豆抢课引擎——池抽样/star 必失/豆守恒/学分窗整单拒"
```

---

### Task 4: rules `prep` 白名单 + effects `addScore` 原子 + scenes 分档选项过滤面 + exams 骨架

**Files:**
- Modify: `js/rules.js`, `js/effects.js`, `js/scenes.js`
- Create: `js/exams.js`（骨架：prepPct/gpaOf/failCount/totalSegs/inWindow/cramInfo/enrolledCourse）
- Create: `tests/exams.test.js`

**Interfaces:**
- Consumes: Task1 config/state、Task2 courses（reviewNeed）。
- Produces:
  - `Game.rules.evalWhen` 支持 `when.prep = {courseId: 表达式}`（LHS=期末口径百分位，CMP 复用）；
  - `Game.effects` 新原子 `{addScore:[courseId, delta]}` → `courseGrades[cid].bonus` 累加；addResource 白名单收紧 `RES_KEYS`；
  - `Game.scenes.choiceWhen(state, ev, slotName) -> [{idx, ch}]`（原 idx 保留）、`Game.scenes.firstChoiceIndex(state, ev, slotName) -> number|-1`、`Game.scenes.lockedIndex(state, ev) -> number[]`——ui 渲染与 headless 驱动共用同一过滤面（DRY）；
  - `Game.exams.prepPct(state, cid) -> int`、`gpaOf(score) -> number`、`failCount(state) -> int`、`inWindow(week) -> bool`、`cramInfo(state, cid) -> {cramming, cap}|null`、`enrolledCourse(state, cid) -> bool`。

- [ ] **Step 1: 写失败测试**

新建 `tests/exams.test.js`（load：`data/config.js, data/courses.js, js/state.js, js/rng.js, js/clock.js, js/content.js, js/schedule.js, js/map.js, js/fatigue.js, js/rules.js, js/effects.js, js/exams.js, js/events.js, js/dialogue.js, js/scenes.js`——后四件供 scenes 委托链）：

```js
'use strict';
const { makeContext, load } = require('./harness');
const test = require('node:test');
const assert = require('node:assert');
const ctx = makeContext();
['data/config.js','data/courses.js','js/state.js','js/rng.js','js/clock.js','js/content.js',
 'js/schedule.js','js/map.js','js/fatigue.js','js/rules.js','js/effects.js','js/exams.js',
 'js/events.js','js/dialogue.js','js/scenes.js'].forEach(f => load(ctx, f));
const G = ctx.Game;
const S = () => G.state.createInitialState(1);

test('prepPct 期末口径十分位', () => {
  const s = S();
  assert.strictEqual(G.exams.prepPct(s, 'math'), 0);
  s.prep.math = 48;                       // math final=6 ⇒ 满位 60
  assert.strictEqual(G.exams.prepPct(s, 'math'), 80);
  s.prep.math = 47;
  assert.strictEqual(G.exams.prepPct(s, 'math'), 78);   // round(47*100/60)=78
});
test('rules.evalWhen prep 分支 + KNOWN 白名单', () => {
  const s = S(); s.prep.math = 48;
  assert.strictEqual(G.rules.evalWhen({ prep: { math: '>=80' } }, s, 'golden').ok, true);
  assert.strictEqual(G.rules.evalWhen({ prep: { math: '>=80' } }, S(), 'golden').ok, false);
  assert.ok(G.rules.evalWhen({ prepX: {} }, s, 'golden').reasons
    .some(r => r === 'unknown field prepX'));
});
test('effects addScore 原子累加进 courseGrades.bonus', () => {
  const s = S();
  G.effects.apply(s, [{ addScore: ['math', 8] }, { addScore: ['math', -5] }]);
  assert.strictEqual(s.courseGrades.math.bonus, 3);
  assert.throws(() => G.effects.apply(S(), [{ addScore: ['nosuch', 1] }]), /bad addScore/);
  assert.throws(() => G.effects.apply(S(), [{ addResource: ['fatigue2', 1] }]), /unknown resource/);
});
test('scenes.choiceWhen 过滤 + 原索引保留 + lockedIndex 不烧 rng', () => {
  const ev = { id: 'x', when: {}, choices: [
    { text: '高', when: { prep: { math: '>=80' } }, reply: { lines: ['aa', 'bb'] } },
    { text: '中', when: { prep: { math: '>=50' } }, reply: { lines: ['aa', 'bb'] } },
    { text: '低', reply: { lines: ['aa', 'bb'] } } ] };
  const s = S(); s.prep.math = 48;        // 80%：高档锁、中档开
  assert.deepStrictEqual(G.scenes.choiceWhen(s, ev, 'golden').map(x => x.idx), [1, 2]);
  assert.strictEqual(G.scenes.firstChoiceIndex(s, ev, 'golden'), 1);
  const s2 = S();
  assert.deepStrictEqual(G.scenes.choiceWhen(s2, ev, 'golden').map(x => x.idx), [2]);
  assert.deepStrictEqual(G.scenes.lockedIndex(s, ev), [0]);
  assert.strictEqual(s.rngCounter, 0);    // 纯判定零抽样
});
test('gpaOf 4.0 制映射 + failCount', () => {
  assert.strictEqual(G.exams.gpaOf(90), 4.0);
  assert.strictEqual(G.exams.gpaOf(79), 2.0);
  assert.strictEqual(G.exams.gpaOf(59), 0);
  const s = S();
  s.courseGrades.math = { score: 50, gpa: 0, fail: true, bonus: 0 };
  s.courseGrades.phys = { score: 70, gpa: 2, fail: false, bonus: 0 };
  assert.strictEqual(G.exams.failCount(s), 1);
});
test('cramInfo：week<16 不成立；缺口<50% 不成立；成立时 cap=80% 需求', () => {
  const s = S();
  assert.deepStrictEqual(G.exams.cramInfo(s, 'math'), { cramming: false, cap: 0 }); // 未选=仍给结构？见下钉
});
```

**Step 1 修正（落码为准）**：上一条 cramInfo 测试的未选课语义钉应为 `assert.strictEqual(G.exams.cramInfo(s, 'math'), null)`（未选该课 ⇒ null，白过面）；选课版三钉如下——实现者把 `test('cramInfo…')` 整条写成：

```js
test('cramInfo：未选=null；非突击={cramming:false,cap:full}；突击={cramming:true,cap:80%}', () => {
  const s = S();
  assert.strictEqual(G.exams.cramInfo(s, 'math'), null);
  s.courses = ['math'];
  assert.deepStrictEqual(G.exams.cramInfo(s, 'math'), { cramming: false, cap: 60 });
  s.week = 16; s.prep.math = 30;                       // 缺口 30/60 = 50% ⇒ 触发（≥）
  assert.deepStrictEqual(G.exams.cramInfo(s, 'math'), { cramming: true, cap: 48 });
  s.prep.math = 31;                                    // 缺口 29 < 30 ⇒ 不触发
  assert.deepStrictEqual(G.exams.cramInfo(s, 'math'), { cramming: false, cap: 60 });
});
```

- [ ] **Step 2: 确认红**（`node tests/run.js`：G.exams undefined 等）

- [ ] **Step 3: 实现——`js/rules.js`**

KNOWN 行替换：

```js
    var KNOWN = { week:1, slot:1, location:1, attrs:1, flags:1,
                  npc:1, returnHour:1, once:1, weight:1, prep:1 };
```

`if (when.returnHour)` 块之前插入（`cmp`/`CMP` 复用文件内既有定义）：

```js
      // P3a D-P3a-8：when.prep = {courseId: 表达式}，LHS = 期末口径复习完成度百分位。
      // exams 模块缺席（vm 旧清单）恒 0 ⇒ 条件只落 reason 不抛。
      if (when.prep) Object.keys(when.prep).forEach(function (cid) {
        var m = CMP.exec(when.prep[cid]);
        var pct = G.exams ? G.exams.prepPct(state, cid) : 0;
        if (!m) { reasons.push('prep ' + cid + ' bad expr'); return; }
        if (!cmp(m[1], pct, +m[2]))
          reasons.push('prep.' + cid + '=' + pct + ' !' + m[1] + m[2]);
      });
```

- [ ] **Step 4: 实现——`js/effects.js`**

`ATTR_KEYS` 声明旁加：

```js
    // 资源白名单收紧（Task4）：三键显式表，未知键在 addResource 入口即抛，
    // 不再依赖「落到 fatigue 之外的 else 抛」的链尾兜底。
    var RES_KEYS = { money: 1, energy: 1, fatigue: 1 };
```

`addResource` 分支的首个校验替换为：

```js
          if (!Object.prototype.hasOwnProperty.call(RES_KEYS, k))
            throw new Error('unknown resource: ' + k);
```

并**删除**该分支尾行的 `else throw new Error('unknown resource: ' + k);` 死支（白名单先行拦截）。

`else if (a.addAffection) {...}` 块后、`else if (a.queueEvent)` 前插入：

```js
        } else if (a.addScore) {
          // P3a D-P3a-9：{addScore:[courseId, delta]} → courseGrades[cid].bonus 累加。
          // 出分前只攒 bonus；exams.settleExam 消费后置终值。坏课程 id 必抛（原子全集纪律）。
          var scid = a.addScore[0], sd = a.addScore[1];
          var known = G.data.courses.some(function (c) { return c.id === scid; });
          if (!known || !Number.isInteger(sd)) throw new Error('bad addScore: ' + scid);
          var grade = state.courseGrades[scid] || { score: 0, gpa: 0, fail: false, bonus: 0 };
          grade.bonus = (grade.bonus || 0) + sd;
          state.courseGrades[scid] = grade;
```

导出行改为：`G.effects = { apply: apply, ATTR_KEYS: ATTR_KEYS, RES_KEYS: RES_KEYS };`

- [ ] **Step 5: 实现——`js/exams.js` 骨架**

```js
// js/exams.js — P3a 复习/突击/考试结算（spec §2.2）。Task4 立纯判定骨架，
// Task5 挂 onStep/settlePending 治理面，Task6 补 settleExam 出分。
(function (root) {
  'use strict';
  function boot() {
    var G = root.Game;
    function cfg() { return G.data.config; }
    function byId(id) {
      var c = null;
      G.data.courses.forEach(function (x) { if (x.id === id) c = x; });
      return c;
    }
    function enrolledCourse(state, cid) { return state.courses.indexOf(cid) >= 0; }
    function prepPct(state, cid) {                       // 期末口径，十分位→百分位
      var c = byId(cid);
      if (!c) return 0;
      var full = c.reviewNeed.final * 10;
      return Math.round((state.prep[cid] || 0) * 100 / full);
    }
    function gpaOf(score) {
      var bands = cfg().GPA_BANDS;
      for (var i = 0; i < bands.length; i++) if (score >= bands[i][0]) return bands[i][1];
      return 0;
    }
    function failCount(state) {
      return Object.keys(state.courseGrades).filter(function (k) {
        return state.courseGrades[k].fail;
      }).length;
    }
    function inWindow(week) {
      return cfg().EXAM_WINDOWS.some(function (w) { return week >= w[0] && week <= w[1]; });
    }
    // 突击判定（总纲 §8.2）：week ≥ CRAM_FROM_WEEK 且期末缺口 ≥ 50% 期末需求。
    // 返回 {cramming, cap}；cap = prep 封顶值（突击期 80%、平时=满需求）。未选该课 ⇒ null。
    function cramInfo(state, cid) {
      if (!enrolledCourse(state, cid)) return null;
      var c = byId(cid);
      var full = c.reviewNeed.final * 10;
      if (state.week >= cfg().CRAM_FROM_WEEK &&
          full - (state.prep[cid] || 0) >= full * cfg().CRAM_GAP_RATIO)
        return { cramming: true, cap: Math.round(full * cfg().CRAM_PREP_CAP) };
      return { cramming: false, cap: full };
    }
    G.exams = { prepPct: prepPct, gpaOf: gpaOf, failCount: failCount,
                inWindow: inWindow, cramInfo: cramInfo,
                enrolledCourse: enrolledCourse };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
```

- [ ] **Step 6: 实现——`js/scenes.js` 过滤面 + 考试钩子**

`G.scenes = ...` 导出行前追加三函数：

```js
    // P3a：when-gated choices——渲染/ui 与 headless/E2E 统一走此过滤面。
    // 原 idx 保留（答后 prep 变化不改序、不重排=不反悔钉）；纯判定零 rng。
    function choiceWhen(state, ev, slotName) {
      var out = [];
      (ev.choices || []).forEach(function (ch, idx) {
        if (!ch.when || G.rules.evalWhen(ch.when, state, slotName).ok) out.push({ idx: idx, ch: ch });
      });
      return out;
    }
    function firstChoiceIndex(state, ev, slotName) {
      var list = choiceWhen(state, ev, slotName);
      return list.length ? list[0].idx : -1;
    }
    // 被分档挡住的选项下标（E2E「79%/80% 边界」钉用）。slot 缺省 'golden'（when 无 slot 面）。
    function lockedIndex(state, ev, slotName) {
      var out = [];
      (ev.choices || []).forEach(function (ch, idx) {
        if (ch.when && !G.rules.evalWhen(ch.when, state, slotName || 'golden').ok) out.push(idx);
      });
      return out;
    }
```

`applyChoice` 内 `G.events.onSettle(state, null, ev);` 之后、`return ch;` 之前插入：

```js
      // P3a D-P3a-16：考试事件消费即出分、出分仪式消费即批量兜底（守卫风格同 events，
      // vm 旧清单不载 exams ⇒ 恒等）。
      if (G.exams && G.exams.settleExam && ev.examFor) G.exams.settleExam(state, ev);
      if (G.exams && G.exams.settleFromPhase && ev.gradePhase) G.exams.settleFromPhase(state, ev.gradePhase);
```

导出行改为：`G.scenes = { pick: pick, applyEffects: applyEffects, applyChoice: applyChoice, consume: consume, choiceWhen: choiceWhen, firstChoiceIndex: firstChoiceIndex, lockedIndex: lockedIndex };`

- [ ] **Step 7: 全套绿**（既有 effects 测试若有「第四资源键静默走 fatigue」的反向钉——RES_KEYS 收紧后同样抛 `unknown resource`，钉语不变应仍绿；如有出入按新口径最小改钉）

- [ ] **Step 8: Commit**

```bash
git add js/rules.js js/effects.js js/scenes.js js/exams.js tests/exams.test.js
git commit -m "feat(P3a): Task4 prep 白名单+addScore 原子+scenes 分档选项过滤面+exams 骨架"
```

---

### Task 5: exams 治理记账（onStep/settlePending）+ 突击折半 + prep 消费接线

**Files:**
- Modify: `js/exams.js`（+onStep, +settlePending）
- Modify: `js/main.js`（step 尾守卫挂点 + settle 尾清 pendingTarget）
- Modify: `js/activities.js`（prep 记账 + 突击折半）
- Modify: `tests/exams.test.js`（追加；load 列表补 `data/activities.js, js/activities.js, js/economy.js`）

**Interfaces:**
- Consumes: Task4 骨架。
- Produces: `Game.exams.onStep(state)`（peakStress/placesSeen/examWindow 三面 + settlePending 驱动，零抽样）；`Game.exams.settlePending(state)`（week8/18 且 `state.enrolled` 时按课序排队 `mn-exam-mid-*`/`mn-exam-final-*`，queue/consumed 双闸，数据缺席静默）；`activities.resolve` prep 记账与折半；`main.settle` 尾 `state.pendingTarget = null`。

- [ ] **Step 1: 追加失败测试**（`tests/exams.test.js`）

```js
test('onStep：peakStress/placesSeen/examWindow 三面，零抽样', () => {
  const s = S(); s.location = 'canteen1';
  G.exams.onStep(s);
  assert.strictEqual(s.placesSeen.canteen1, true);
  assert.strictEqual(s.examWindow, 0);
  s.attrs.stress = 55; G.exams.onStep(s);
  assert.strictEqual(s.peakStress, 55);
  s.attrs.stress = 30; G.exams.onStep(s);
  assert.strictEqual(s.peakStress, 55);            // 峰值只升不降
  s.week = 6; G.exams.onStep(s);
  assert.strictEqual(s.examWindow, 1);
  s.week = 9; G.exams.onStep(s);
  assert.strictEqual(s.examWindow, 0);
  s.week = 17; G.exams.onStep(s);
  assert.strictEqual(s.examWindow, 1);
  assert.strictEqual(s.rngCounter, 0);
});
test('resolve prep 记账：无 target 白过 / +10 / 突击折半且 stress+2', () => {
  const s = S(); s.courses = ['math'];
  G.activities.resolve(s, 'study', 6, 'golden');   // 无 target ⇒ 白过
  assert.deepStrictEqual(s.prep, {});
  s.pendingTarget = 'math';
  const e0 = s.resources.energy;
  G.activities.resolve(s, 'study', 6, 'golden');
  assert.strictEqual(s.prep.math, 10);
  assert.strictEqual(e0 - s.resources.energy, 15); // 非突击：study 耗精现值
  s.week = 16; s.pendingTarget = 'math';           // prep10、缺口 50 ≥ 30 ⇒ 突击
  const e1 = s.resources.energy, st = s.attrs.stress;
  G.activities.resolve(s, 'study', 6, 'golden');
  assert.strictEqual(s.prep.math, 20);
  assert.strictEqual(e1 - s.resources.energy, 8);  // Math.round(15×0.5)=8（计划裁定：正耗折半取整）
  assert.strictEqual(s.attrs.stress, st + 2);      // CRAM_STRESS_PER_UNIT
});
test('prep 封顶：突击 cap=48（math final 60 的 80%），顶死不越', () => {
  const s = S(); s.courses = ['math']; s.prep.math = 44; s.week = 16; s.pendingTarget = 'math';
  G.activities.resolve(s, 'study', 6, 'golden');
  assert.strictEqual(s.prep.math, 48);
  G.activities.resolve(s, 'study', 6, 'golden');
  assert.strictEqual(s.prep.math, 48);
});
test('算术钉（总纲 §8.1）：满负荷 10 门 Σ复习需求段 > 期末两窗口可用段', () => {
  const top = G.data.courses.slice().sort((a, b) => b.credits - a.credits).slice(0, 10);
  const need = top.reduce((n, c) => n + c.reviewNeed.mid + c.reviewNeed.final, 0); // 满课=65 段
  const classSegs = top.reduce((n, c) => n + c.meets.length, 0) * 2;               // 期末两周课占段
  const free = 2 * G.clock.DAYS * G.clock.SPP - classSegs - 2 * G.clock.DAYS;       // 再扣黄金段/休息底线
  assert.ok(need > free, 'need=' + need + ' 应 > free=' + free + '（满负荷⇒放弃是必然）');
});
test('settlePending：enrolled=false 恒空；week8 期中按课序入队；双闸幂等', () => {
  const s = S(); s.courses = ['cs', 'math']; s.week = 8;
  G.exams.settlePending(s);
  assert.deepStrictEqual(s.eventQueue, []);        // Global Constraints：persona 直写不注
  s.enrolled = true;
  s.eventQueue = [];
  // eventsMain 无该数据（Task11 才落地）⇒ 数据缺席静默仍空：
  G.exams.settlePending(s);
  assert.deepStrictEqual(s.eventQueue, []);
});
```

- [ ] **Step 2: 确认红**

- [ ] **Step 3: 实现——`js/exams.js` 追加**（放在 cramInfo 之后；导出行补 `onStep, settlePending`）

```js
    // D-P3a-16：考试事件 id 命名 = 'mn-exam-<mid|final>-<courseId>'（Task11 数据工厂同式）。
    // 主循环出分驱动：期中第 8 周、期末第 18 周把「已选未考」课程按课序排队。
    // 双闸同 events.seedMainline（consumedEvents + eventQueue 成员资格）；
    // enrolled 闸守 242 基线（persona 直写 courses 的旧 headless 路零扰动）。
    // 数据缺席（vm 旧清单/Task11 前）查无此 id 静默——queue 兑现侧本就容忍悬空。
    function settlePending(state) {
      if (!state.enrolled) return;
      var phase = state.week === G.clock.WEEKS ? 'final' : (state.week === 8 ? 'mid' : null);
      if (!phase) return;
      var list = (G.data.eventsMain || []).concat(G.data.scripted || []);
      state.courses.forEach(function (cid) {
        var id = 'mn-exam-' + phase + '-' + cid;
        if (state.consumedEvents.indexOf(id) >= 0) return;
        if (state.eventQueue.indexOf(id) >= 0) return;
        if (!list.some(function (e) { return e.id === id; })) return;
        state.eventQueue.push(id);
      });
    }
    // 治理记账入口（main.step 尾调，守卫风格同 events）。零抽样：不碰 rngCounter。
    function onStep(state) {
      if (state.attrs.stress > state.peakStress) state.peakStress = state.attrs.stress;
      state.placesSeen[state.location] = true;
      state.examWindow = inWindow(state.week) ? 1 : 0;
      settlePending(state);
    }
```

注：期末周用 `G.clock.WEEKS`（=18）而非字面量，与日历同源；`G.clock` 在 index/测试 load 链均先于 exams。

- [ ] **Step 4: 实现——`js/main.js`**

`step` 内 `if (G.events && G.events.seedMainline) ...` 之前插入：

```js
      // P3a 治理挂点（同 events 守卫风格：模块缺席零副作用，vm 旧清单兼容）：
      // peakStress/placesSeen/examWindow 记账 + 期中/期末出分队列注入（D-P3a-11/16）。
      if (G.exams && G.exams.onStep) G.exams.onStep(state);
```

`settle` 函数内 `state.pendingAction = null;` 下一行加：

```js
      state.pendingTarget = null;   // D-P3a-6：目标与行动同步清空（settle 尾，spec §2.2）
```

- [ ] **Step 5: 实现——`js/activities.js`**

文件 boot 内加 `function cfg() { return G.data.config; }`（同其它模块风格）。

`resolve` 内 energy 扣减两行（`state.resources.energy = Math.max(...)` 与其下 `if (a.cost.energy < 0)` 块）替换为：

```js
      // P3a 突击折半（总纲 §8.2）：突击窗口内对目标课 study/review 精力 ×0.5，
      // 只折正消耗（回复类负消耗不折）；Math.round 收口整数保 byte-stable。
      // exams 缺席（旧清单）恒等走现值。
      var spend = a.cost.energy;
      if (a.category === 'study' && state.pendingTarget && G.exams && G.exams.cramInfo) {
        var ci = G.exams.cramInfo(state, state.pendingTarget);
        if (ci && ci.cramming && spend > 0) spend = Math.round(spend * cfg().CRAM_ENERGY_MULT);
      }
      state.resources.energy = Math.max(0, state.resources.energy - spend);
      if (spend < 0) {
        // 负消耗 = 回精力：结果钳到疲劳推导的精力上限（总纲 §5，energyCap 生效）
        var cap = G.fatigue.energyCap(state);
        state.resources.energy = Math.min(cap, state.resources.energy);
      }
```

`state.lastReturnHour = a.returnHour;` 之前插入 prep 记账：

```js
      // P3a D-P3a-5/6/7：study/review 且已定目标课 ⇒ prep +STUDY_PREP_UNIT 封顶 cramInfo.cap；
      // 突击期每次记账 stress +CRAM_STRESS_PER_UNIT；无 target 白过（责任在玩家，D-P3a-6）。
      // review +1/study +0 的疲劳差异化已由 a.fatigueWeek 现值承载（D-P3a-7 注）。
      if (a.category === 'study' && state.pendingTarget && G.exams && G.exams.cramInfo) {
        var ci2 = G.exams.cramInfo(state, state.pendingTarget);
        if (ci2) {
          state.prep[state.pendingTarget] = Math.min(ci2.cap,
            (state.prep[state.pendingTarget] || 0) + cfg().STUDY_PREP_UNIT);
          if (ci2.cramming)
            state.attrs.stress = Math.min(100,
              state.attrs.stress + cfg().CRAM_STRESS_PER_UNIT);
        }
      }
```

- [ ] **Step 6: 全套绿**（**重点观察 p2-integration / P0 504**：旧清单 vm 不载 exams ⇒ 挂点恒等；载 exams 的 p2-integration 中 `state.enrolled===false` ⇒ 考试队列恒空；examWindow 置 1 改变 weeks 6-8/16-18 的 tilt 输入——若个别 ambient 钉红：同 seed 重跑取新终值改钉，ledger 记 `Ruling: D-P3a-11 接线改变 tilt 输入，p2-integration X 钉 A→B，重放决定论仍成立`）

- [ ] **Step 7: Commit**

```bash
git add js/exams.js js/main.js js/activities.js tests/exams.test.js
git commit -m "feat(P3a): Task5 exams 治理记账+突击折半+期中期末出分双闸入队"
```

---

### Task 6: settleExam 成绩结算

**Files:**
- Modify: `js/exams.js`
- Modify: `tests/exams.test.js`（追加）

**Interfaces:**
- Consumes: Task4 addScore/bonus 池、Task5 队列与 id 式。
- Produces: `Game.exams.settleExam(state, ev)`——读 `ev.examFor/ev.examPhase`，写 `state.courseGrades[cid] = {score, gpa, fail, bonus, phase}`；微扰走 seedRng 入口恰烧 1；**phase 冻结**：final 结果永久冻结、mid 结果只被 final 覆盖（同 phase 幂等不重烧不改写）。

- [ ] **Step 1: 追加失败测试**

```js
test('settleExam：公式钉 + 微扰烧 1 + 幂等冻结', () => {
  const s = S(); s.courses = ['math'];
  s.prep.math = 60;                                  // 期末 100%
  s.attendance.math = 100;                           // min(10, round(100×0.1))=10
  s.courseGrades.math = { score: 0, gpa: 0, fail: false, bonus: 8 };
  const rc = s.rngCounter;
  G.exams.settleExam(s, { examFor: 'math', examPhase: 'final' });
  const g = s.courseGrades.math;
  assert.strictEqual(s.rngCounter, rc + 1);
  assert.ok(g.score >= 85 && g.score <= 91, 'score=' + g.score);  // base=70+10+8=88 ±3
  assert.strictEqual(g.gpa, G.exams.gpaOf(g.score));
  assert.strictEqual(g.fail, false);
  assert.strictEqual(g.bonus, 8);                    // bonus 保留可审计
  const snap = JSON.stringify(g);
  G.exams.settleExam(s, { examFor: 'math', examPhase: 'final' });
  assert.strictEqual(JSON.stringify(s.courseGrades.math), snap);   // 幂等
  assert.strictEqual(s.rngCounter, rc + 1);
});
test('settleExam mid 用 mid 分母；prep 0 ⇒ fail', () => {
  const s = S(); s.courses = ['math'];
  s.prep.math = 30;                                  // mid 满位 3×10=30 ⇒ 100%
  G.exams.settleExam(s, { examFor: 'math', examPhase: 'mid' });
  assert.ok(s.courseGrades.math.score >= 67);        // base=70+0+0，jitter ≥ −3
  const s2 = S(); s2.courses = ['eng'];
  G.exams.settleExam(s2, { examFor: 'eng', examPhase: 'final' });
  const g2 = s2.courseGrades.eng;
  assert.strictEqual(g2.fail, true);                 // 0+0+0±3 → ≤3 < 60
  assert.strictEqual(g2.gpa, 0);
});
test('phase 冻结：mid 被 final 覆盖、mid 盖 mid 与 final 后任何事件均幂等', () => {
  const s = S(); s.courses = ['math']; s.prep.math = 15;   // mid 满位 30 ⇒ 50%
  G.exams.settleExam(s, { examFor: 'math', examPhase: 'mid' });
  const mid = s.courseGrades.math;
  assert.strictEqual(mid.phase, 'mid');
  assert.ok(mid.score <= 67);                               // 50%×0.7=35 ±3，gpaCap 不触
  const rc1 = s.rngCounter;
  G.exams.settleExam(s, { examFor: 'math', examPhase: 'mid' });
  assert.strictEqual(s.rngCounter, rc1);                   // mid 盖 mid：不重烧
  assert.strictEqual(s.courseGrades.math, mid);            // 同一对象引用不改写
  s.prep.math = 60;                                        // final 满位 ⇒ 100%
  G.exams.settleExam(s, { examFor: 'math', examPhase: 'final' });
  const fin = s.courseGrades.math;
  assert.strictEqual(s.rngCounter, rc1 + 1);               // final 覆盖：重烧一次
  assert.strictEqual(fin.phase, 'final');
  assert.ok(fin.score >= 85 && mid.score <= 67);           // 区间不重叠 ⇒ 必已覆盖
  const rc2 = s.rngCounter;
  G.exams.settleExam(s, { examFor: 'math', examPhase: 'mid' });
  assert.strictEqual(s.rngCounter, rc2);                   // final 后再来 mid 也不动
});
```

- [ ] **Step 2: 确认红**（settleExam undefined）

- [ ] **Step 3: 实现——`js/exams.js` 追加**（放 onStep 前；导出行补 `settleExam`）

```js
    // D-P3a-9/10 出分：score = clamp(round(prepPct(phase 口径)×EXAM_BASE_WEIGHT
    //   + 出勤加成 + bonus) + jitter, 0, gpaCap)。prepPct 分母按 examPhase 切
    //   mid/final 需求（when 面恒用期末口径 prepPct()，两口径不混）。
    // 出勤加成 = min(ATTEND_BONUS_MAX, round(出勤段数×ATTEND_BONUS_PER_SEG))。
    // 微扰走 seedRng 入口恰烧 1（jitter = round(r×2×J)−J ∈ [−J,+J]）。
    // phase 冻结：final 已出分永久冻结；mid 已出分只被 final 覆盖（mid 盖 mid、
    //   final 后再来任何事件都不重烧不改写）——score>0 冻结会让 mid 后期末不出分，已废。
    function settleExam(state, ev) {
      var cid = ev.examFor, c = byId(cid);
      if (!c) return;
      var g = state.courseGrades[cid] || { score: 0, gpa: 0, fail: false, bonus: 0, phase: '' };
      if (g.phase === 'final' || (g.phase === 'mid' && ev.examPhase === 'mid')) {
        state.courseGrades[cid] = g; return;
      }
      var need = (ev.examPhase === 'mid' ? c.reviewNeed.mid : c.reviewNeed.final) * 10;
      var pct = Math.min(100, Math.round((state.prep[cid] || 0) * 100 / (need || 1)));
      var attend = Math.min(cfg().ATTEND_BONUS_MAX,
        Math.round((state.attendance[cid] || 0) * cfg().ATTEND_BONUS_PER_SEG));
      var base = pct * cfg().EXAM_BASE_WEIGHT + attend + (g.bonus || 0);
      var r = G.rng.create((state.seed + state.rngCounter) >>> 0).next();
      state.rngCounter++;
      var jitter = Math.round(r * 2 * cfg().EXAM_JITTER) - cfg().EXAM_JITTER;
      var score = Math.max(0, Math.min(c.gpaCap, Math.round(base) + jitter));
      state.courseGrades[cid] = { score: score, gpa: gpaOf(score),
                                  fail: score < cfg().FAIL_SCORE, bonus: g.bonus || 0,
                                  phase: ev.examPhase };
    }
```

- [ ] **Step 4: 全套绿 + Commit**

```bash
git add js/exams.js tests/exams.test.js
git commit -m "feat(P3a): Task6 settleExam 出分——phase 分母/钳制/微扰烧1/幂等冻结"
```

---

### Task 7: js/endings.js 五维纯函数 + 匹配引擎

**Files:**
- Create: `js/endings.js`
- Create: `tests/endings.test.js`

**Interfaces:**
- Consumes: config（**计划裁定：学业权重直接复用 `HARDNESS_SLOTS`**——总纲 §3.2 硬度表与 §11 加权同数，不立第二常数 HARDNESS_WEIGHTS）、`state` 全量、`G.exams.failCount`（软依赖，缺席计 0）。
- Produces: `Game.endings.dims(state) -> {academic,network,experience,self,selfreliance}`（纯函数，零 rng、零 rngCounter）；`Game.endings.resolve(state [, list]) -> ending`（**纯查询不写 state**——`state.endingId` 由 Task 9 main 挂点写入；list 缺省取 `G.data.endings`；数据缺席落内置兜底 `FALLBACK_ID`）；`Game.endings.DIM_KEYS`、`Game.endings.FALLBACK_ID = 'ed-nothing'`。
- 匹配规则（spec §2.3）：`require` 键与 `cond` 维度键合并计数，**具体者优先**（计数降序，同具体度保数据序——决定论）；第一个全满足者中；恒真兜底最后；挂科≥2 ⇒ 警告结局以 `require:{minFails:2}` 数据行实现覆盖语义（其具体度计数=1+cond 键数，且 resolve 前先跑 minFails 硬闸扫描——见实现）。

- [ ] **Step 1: 写失败测试**

新建 `tests/endings.test.js`（load：`data/config.js, data/courses.js, js/state.js, js/rng.js, js/exams.js, js/endings.js`）：

```js
'use strict';
const { makeContext, load } = require('./harness');
const test = require('node:test');
const assert = require('node:assert');
const ctx = makeContext();
['data/config.js','data/courses.js','js/state.js','js/rng.js','js/exams.js','js/endings.js']
  .forEach(f => load(ctx, f));
const G = ctx.Game;
const S = () => G.state.createInitialState(1);

test('学业维：Σ(score×H)/Σ(gpaCap×H)×100，无课=0', () => {
  const s = S();
  assert.strictEqual(G.endings.dims(s).academic, 0);
  s.courses = ['math', 'art'];
  s.courseGrades.math = { score: 96, gpa: 4, fail: false, bonus: 0 };
  s.courseGrades.art  = { score: 48, gpa: 0, fail: true,  bonus: 0 };
  // math H=2 cap=96 ⇒ 192/192；art H=0.5 cap=88 ⇒ 24/44 ⇒ (192+24)/(192+44)=87.6 ⇒ 88
  assert.strictEqual(G.endings.dims(s).academic, 88);
});
test('关系维：深度(stage≥3)×25+广度(stage1-2)×5 钳 100；P3a 无人写 stage ⇒ 0 是预期', () => {
  const s = S();
  assert.strictEqual(G.endings.dims(s).network, 0);
  s.npcRelations = { a: { affection: 50, stage: 3 }, b: { affection: 10, stage: 1 },
                     c: { affection: 10, stage: 2 } };
  assert.strictEqual(G.endings.dims(s).network, 25 + 10);
});
test('体验/自我/自立维', () => {
  const s = S();
  ['dorm','canteen1','lib','field','mall','tea_street','club','student_home',
   'night_market','canteen2'].forEach(l => { s.placesSeen[l] = true; });
  assert.strictEqual(G.endings.dims(s).experience, 100);    // 10×10 钳顶
  const s2 = S(); s2.peakStress = 90;
  assert.strictEqual(G.endings.dims(s2).self, 40);          // 50 − (90−70)×0.5
  s2.flags.ident_style = true; s2.flags.candid_answer = true; s2.flags.ui = {};
  assert.strictEqual(G.endings.dims(s2).self, 60);          // +2×10（ui 等非 ident/candid 不计）
  const s3 = S(); s3.resources.money = 90;
  s3.history = [{ category: 'work', activityId: 'tutor' },
                { category: 'work', activityId: 'convenience' },
                { category: 'work', activityId: 'tutor' }];
  assert.strictEqual(G.endings.dims(s3).selfreliance, 90);  // round(90/3)+2×15+3×10
});
test('纯函数性：同 state 双跑等值且 rngCounter 不动', () => {
  const s = S(); s.courses = ['cs'];
  s.courseGrades.cs = { score: 77, gpa: 2, fail: false, bonus: 0 };
  assert.deepStrictEqual(G.endings.dims(s), G.endings.dims(s));
  assert.strictEqual(s.rngCounter, 0);
});
test('resolve：具体优先 → 兜底恒达 → minFails 硬闸覆盖 → 数据缺席内置兜底', () => {
  const list = [
    { id: 'fallback', cond: {}, title: '兜底', lines: ['x', 'y'] },
    { id: 'specific', cond: { academic: { min: 80, max: 100 }, self: { min: 0 } },
      title: '学', lines: ['x', 'y'] },
    { id: 'warn', cond: {}, require: { minFails: 2 }, title: '警', lines: ['x', 'y'] } ];
  const s = S(); s.courses = ['math', 'art'];
  s.courseGrades.math = { score: 96, gpa: 4, fail: false, bonus: 0 };
  s.courseGrades.art = { score: 88, gpa: 4, fail: false, bonus: 0 };
  assert.strictEqual(G.endings.resolve(s, list).id, 'specific');
  assert.strictEqual(s.endingId, 'specific');
  const s2 = S();
  s2.courseGrades.math = { score: 50, gpa: 0, fail: true, bonus: 0 };
  s2.courseGrades.eng = { score: 40, gpa: 0, fail: true, bonus: 0 };
  assert.strictEqual(G.endings.resolve(s2, list).id, 'warn');   // 挂科≥2 覆盖常规匹配
  const s3 = S();
  assert.strictEqual(G.endings.resolve(s3, list).id, 'fallback');
  const s4 = S();
  assert.strictEqual(G.endings.resolve(s4, []).id, G.endings.FALLBACK_ID);  // 空池不抛
  assert.strictEqual(s4.rngCounter, 0);
});
```

- [ ] **Step 2: 确认红**

- [ ] **Step 3: 实现 `js/endings.js`**

```js
// js/endings.js — P3a 五维统计 + 结局匹配（spec §2.3，D-P3a-12/13）。
// 纯函数纪律：dims/resolve 零 seedRng、零 rngCounter；归一常数全走 config。
// 学业权重复用 HARDNESS_SLOTS（计划裁定：§3.2 硬度表与 §11 加权同数，不立第二常数）。
(function (root) {
  'use strict';
  function boot() {
    var G = root.Game;
    function cfg() { return G.data.config; }
    var DIM_KEYS = ['academic', 'network', 'experience', 'self', 'selfreliance'];
    var FALLBACK_ID = 'ed-nothing';
    function clamp100(v) { return Math.max(0, Math.min(100, Math.round(v))); }
    function courseById(id) {
      var c = null;
      G.data.courses.forEach(function (x) { if (x.id === id) c = x; });
      return c;
    }
    function academicScore(state) {
      var H = cfg().HARDNESS_SLOTS, num = 0, den = 0;
      (state.courses || []).forEach(function (cid) {
        var c = courseById(cid);
        if (!c) return;
        var w = H[c.hardness] || 0;
        den += c.gpaCap * w;
        var g = state.courseGrades[cid];
        if (g) num += g.score * w;
      });
      return den ? clamp100(num * 100 / den) : 0;
    }
    function networkScore(state) {
      var deep = 0, wide = 0;
      Object.keys(state.npcRelations).forEach(function (k) {
        var st = state.npcRelations[k].stage || 0;
        if (st >= 3) deep++; else if (st >= 1) wide++;
      });
      return clamp100(deep * 25 + wide * 5);
    }
    // 体验维=placesSeen 异质地点数×10（spec §2.3 公式；旅行/夜猫 flag 加分随
    // P3b 内容面接入——P3a 数据零引用 flag 的结局条件，checker 才不会红）。
    function experienceScore(state) {
      return clamp100(Object.keys(state.placesSeen || {}).length * 10);
    }
    function selfScore(state) {
      var n = 0;
      Object.keys(state.flags).forEach(function (f) {
        if (f.indexOf('ident_') === 0 || f.indexOf('candid_') === 0) n++;
      });
      var pen = Math.max(0, (state.peakStress || 0) - 70) * 0.5;
      return clamp100(50 + n * 10 - pen);
    }
    function selfrelianceScore(state) {
      var types = {}, segs = 0;
      state.history.forEach(function (h) {
        if (h.category === 'work') { segs++; types[h.activityId] = 1; }
      });
      return clamp100(state.resources.money / 3 +
        Object.keys(types).length * 15 + segs * 10);
    }
    function dims(state) {
      return {
        academic: academicScore(state),
        network: networkScore(state),
        experience: experienceScore(state),
        self: selfScore(state),
        selfreliance: selfrelianceScore(state)
      };
    }
    function specSize(ed) {
      return Object.keys(ed.cond || {}).length +
             Object.keys(ed.require || {}).length;
    }
    function matches(ed, d, state) {
      var cond = ed.cond || {};
      var ok = Object.keys(cond).every(function (dim) {
        var r = cond[dim] || {};
        if (r.min !== undefined && d[dim] < r.min) return false;
        if (r.max !== undefined && d[dim] > r.max) return false;
        return true;
      });
      if (ok && ed.require && ed.require.minFails !== undefined) {
        var f = G.exams && G.exams.failCount ? G.exams.failCount(state) : 0;
        if (f < ed.require.minFails) ok = false;
      }
      return ok;
    }
    function builtinFallback() {
      return { id: FALLBACK_ID, title: '什么都没发生的一学期',
               lines: ['一学期翻页，没有大事发生。',
                       '你把日历合上，日子还在继续。'] };
    }
    // 唯一硬性负面（spec §2.3「挂科≥2 ⇒ 覆盖」）：先扫 require.minFails 行，
    // 命中即返回（覆盖常规匹配）；否则具体优先（specSize 降序、同数保数据序）
    // 取第一个全满足者；空池/全不满足 ⇒ 内置兜底恒达，resolve 永不抛。
    function resolve(state, list) {
      var pool = list || (G.data && G.data.endings) || [];
      var d = dims(state);
      var fails = G.exams && G.exams.failCount ? G.exams.failCount(state) : 0;
      var hit = null, i;
      for (i = 0; i < pool.length; i++) {
        var ed = pool[i];
        if (ed.require && ed.require.minFails !== undefined &&
            fails >= ed.require.minFails) { hit = ed; break; }
      }
      if (!hit) {
        var sorted = pool.filter(function (ed) {
          return !(ed.require && ed.require.minFails !== undefined);
        }).sort(function (a, b) {
          var sa = specSize(a), sb = specSize(b);
          if (sb !== sa) return sb - sa;
          return pool.indexOf(a) - pool.indexOf(b);   // 同具体度保数据序（决定论）
        });
        for (i = 0; i < sorted.length; i++)
          if (matches(sorted[i], d, state)) { hit = sorted[i]; break; }
      }
      if (!hit) hit = builtinFallback();
      state.endingId = hit.id;
      return hit;
    }
    G.endings = { dims: dims, resolve: resolve, builtinFallback: builtinFallback,
                  DIM_KEYS: DIM_KEYS, FALLBACK_ID: FALLBACK_ID };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
```

- [ ] **Step 4: 绿 + 全套无回归 + Commit**

```bash
git add js/endings.js tests/endings.test.js
git commit -m "feat(P3a): Task7 五维纯函数+具体优先匹配+minFails 硬闸+内置兜底（rng 零扰动）"
```

---

### Task 8: data/endings.js 六加一文案 + checker 引用面扩展

**Files:**
- Create: `data/endings.js`
- Modify: `js/checker.js`
- Modify: `tests/endings.test.js`（追加 checker 钉），既有 checker 测试（fixture 传法不变 ⇒ 零破坏）

**Interfaces:**
- Consumes: Task7 `G.endings.DIM_KEYS`（运行时读，checker 测试 load 链已含 endings.js）。
- Produces: `Game.data.endings` 七条 `{id,title,lines[2-5],cond,require?}`——**零具名 NPC、零 flag 引用**（D-P3a-13 解耦）；checker `checkAll(events, world)` 的 `world` 新增可选键 `courses` / `endings`：**在场才校验对应六码，缺席跳过**（守 vm 旧清单与既有 fixture 零破坏；这是计划对 checker fail-loud 契约在 P3a 的兼容侧裁定）。新 code 六种：`missing-course-field`、`bad-course-ref`、`bad-prep-expr`、`bad-choice-when-field`、`bad-ending-cond`、`missing-ending-lines`。

- [ ] **Step 1: 写失败测试**（`tests/endings.test.js` 追加——load 列表补全 checker 装载链：`data/locations.js, data/activities.js, js/clock.js(已), js/content.js, js/map.js, js/fatigue.js, js/rules.js(已), js/effects.js, js/events.js, js/scenes.js, js/dialogue.js, js/checker.js, data/events/scripted.js, data/events/main.js, data/events/ambient.js, data/endings.js`）

```js
test('checker：现网 courses/endings/events 全零错（manifest-gap 除外——占位资产面另说）', () => {
  const poolEvents = G.events.pool();
  const locs = {}; G.data.locations.forEach(l => { locs[l.id] = l; });
  const errors = G.checker.checkAll(poolEvents, {
    locations: locs, courses: G.data.courses, endings: G.data.endings });
  assert.deepStrictEqual(errors.filter(e => e.code !== 'manifest-gap'), []);
});
test('checker：坏课程字段/坏引用/坏 prep/坏 ending cond 各中一钉', () => {
  const badCourse = { id: 'z', name: 'x', credits: 1, hardness: 'soft', gpaCap: 88,
    meets: [], energyCost: 1, fatigueWeek: 0, teacher: '占位', rollcallTendency: 'low' };
  const badEv = { id: 'q1', layer: 'main',
    when: { prep: { ghost: '>=9x' } },
    choices: [
      { text: 'a', when: { bogusField: 1 }, reply: { lines: ['x', 'y'] },
        effects: [{ addScore: ['ghost', 1] }] } ] };
  const errs = G.checker.checkAll([badEv], {
    locations: {}, courses: G.data.courses.concat([badCourse]),
    endings: [{ id: 'e1', title: 't', lines: ['only-one'], cond: { ghost: { min: 5, max: 1 } } }] });
  const codes = errs.map(e => e.code);
  assert.ok(codes.includes('missing-course-field'));   // 课程 z 缺三字段
  assert.ok(codes.includes('bad-course-ref'));         // when.prep/addScore 的 ghost
  assert.ok(codes.includes('bad-prep-expr'));          // '>=9x' 不过 CMP
  assert.ok(codes.includes('bad-choice-when-field'));  // ch.when.bogusField
  assert.ok(codes.includes('bad-ending-cond'));        // 未知维度 + min>max（两条都记）
  assert.ok(codes.includes('missing-ending-lines'));   // lines 行数越出 2-5
});
```

- [ ] **Step 2: 确认红**（`G.data.endings` undefined）

- [ ] **Step 3: 实现 `data/endings.js`**

```js
// data/endings.js — P3a 代表结局 6+兜底（spec §2.3；D-P3a-13：不引用具名 NPC，只用「你」与群像）。
// cond 维度区间按 js/endings.js 五维公式（Task7 钉值域）；挂科警告走 require.minFails 硬闸；
// 恒真兜底=无 cond 无 require 的 ed-nothing（与引擎内置兜底同 id，数据缺席语义一致）。
(function (root) {
  'use strict';
  root.Game = root.Game || {};
  root.Game.data = root.Game.data || {};
  root.Game.data.endings = [
    { id: 'ed-warning', require: { minFails: 2 },
      title: '学籍警告',
      lines: ['两门课的红灯亮在成绩页上。', '辅导员把你叫到办公室，谈话不长，但很具体。',
              '下学期从补考表开始排。你没有被判负，只是被要求重新出示证据。',
              '把这一页记下——它是这本日历里最贵的一页。'] },
    { id: 'ed-discipline', title: '自律之路',
      cond: { academic: { min: 75 } },
      lines: ['图书馆的闭馆音乐成了你的固定节目。', '课表上的每一个格子都被人认真填过。',
              '成绩单不是你的全部，但它确实是你一部分生活的收据。',
              '你把这学期过成了一条笔直的线。'] },
    { id: 'ed-selfreliant', title: '钱包与精神都满',
      cond: { selfreliance: { min: 70 }, academic: { max: 74 } },
      lines: ['工资到账的提示音和早八的闹钟，你全都设过。',
              '账本上的结余比月初厚，快递盒里有给自己买的第一把伞。',
              '花自己挣的钱那天，食堂的菜都更有滋味。',
              '你把日子往自立的方向推了一格。'] },
    { id: 'ed-experience', title: '走过半个城市',
      cond: { experience: { min: 70 } },
      lines: ['地图上的图钉比学期初密。', '你在陌生的站台换过末班车，也在小馆子里当过熟客。',
              '这座城市从你的背景板，变成了你的场景。'] },
    { id: 'ed-compassion', title: '有人同行',
      cond: { network: { min: 40 } },
      lines: ['有人记得你不吃香菜，有人替你占过座。',
              '深夜的对话框亮过，第二天照旧一起走那条路。',
              '这学期最难的部分，你没有一个人扛。'] },
    { id: 'ed-balance', title: '走钢丝的人',
      cond: { academic: { min: 50, max: 74 }, self: { min: 45 }, selfreliance: { min: 40 } },
      lines: ['没有哪一维在为你鼓掌，也没有哪一维在为你拉警报。',
              '你在课业、社团和夜宵摊之间来回摆渡，一次都没掉下去。',
              '走钢丝的人不问风往哪吹，只问下一步落脚在哪。'] },
    { id: 'ed-nothing', title: '什么都没发生的一学期',
      lines: ['一学期翻页，没有大事发生。', '没有掌声，也没有事故，日历安安静静走完了。',
              '你把这段日子原样收进抽屉——它也是你活过的一季。'] }
  ];
})(typeof globalThis !== 'undefined' ? globalThis : this);
```

- [ ] **Step 4: 实现 `js/checker.js` 扩展**

文件头注释的 code 集计数改为「共二十种（P3a 六码：missing-course-field/bad-course-ref/bad-prep-expr/bad-choice-when-field/bad-ending-cond/missing-ending-lines）」并在头注释补一行：`// P3a world 兼容侧裁定：world.courses/world.endings 在场才校验对应六码，缺席跳过（守 vm 旧清单零破坏）。`

`checkAll` 函数体内 `errors.warnings = warnings;` 之前插入：

```js
      // ---- P3a 引用对账（spec §2.4；工具壳零逻辑，判定全在引擎侧） ----
      var courses = world && world.courses ? world.courses : null;
      var courseIds = {};
      if (courses) courses.forEach(function (c) { courseIds[c.id] = 1; });
      var CMPRE = /^(>=|<=|<|>|==)(-?\d+)$/;      // 与 rules.CMP 同式（checker 不依赖 rules 内部）
      function checkPrepMap(prepMap, ev, err) {
        Object.keys(prepMap).forEach(function (cid) {
          if (!has(courseIds, cid)) err('bad-course-ref', 'when.prep:' + cid);
          if (!CMPRE.exec(String(prepMap[cid]))) err('bad-prep-expr', 'prep.' + cid + ':' + prepMap[cid]);
        });
      }
      if (courses) events.forEach(function (ev) {
        function err3(code, msg) { errors.push({ code: code, id: ev.id, msg: msg }); }
        if (ev.course && !has(courseIds, ev.course)) err3('bad-course-ref', 'course:' + ev.course);
        if (ev.examFor && !has(courseIds, ev.examFor)) err3('bad-course-ref', 'examFor:' + ev.examFor);
        var w2 = ev.when || {};
        if (w2.prep) checkPrepMap(w2.prep, ev, err3);
        (ev.choices || []).forEach(function (ch, i) {
          if (ch.when) {
            if (G.rules && shapeOk(ch.when)) {
              var rs = G.rules.evalWhen(ch.when, pseudoState(), 'golden').reasons;
              Object.keys(ch.when).forEach(function (k) {
                if (rs.some(function (r) { return r === 'unknown field ' + k; }))
                  err3('bad-choice-when-field', k);
              });
            }
            if (ch.when.prep) checkPrepMap(ch.when.prep, ev, err3);
          }
          (ch.effects || []).forEach(function (a) {
            if (a.addScore && !has(courseIds, a.addScore[0]))
              err3('bad-course-ref', 'addScore:' + a.addScore[0]);
          });
        });
      });
      if (courses) courses.forEach(function (c) {
        var miss = !c.popularity || !Array.isArray(c.subjectGag) || !c.subjectGag.length ||
          !c.reviewNeed || typeof c.reviewNeed.mid !== 'number' ||
          typeof c.reviewNeed.final !== 'number';
        if (miss) errors.push({ code: 'missing-course-field', id: c.id,
                               msg: '课程 P3a 字段缺失（popularity/reviewNeed/subjectGag）' });
      });
      var endingList = world && world.endings ? world.endings : null;
      var dimKeys = G.endings && G.endings.DIM_KEYS ? G.endings.DIM_KEYS : null;
      if (endingList) endingList.forEach(function (ed) {
        Object.keys(ed.cond || {}).forEach(function (dim) {
          if (dimKeys && dimKeys.indexOf(dim) < 0)
            errors.push({ code: 'bad-ending-cond', id: ed.id, msg: '未知维度 ' + dim });
          var r = ed.cond[dim] || {};
          if (r.min !== undefined && r.max !== undefined && r.min > r.max)
            errors.push({ code: 'bad-ending-cond', id: ed.id, msg: 'min>max ' + dim });
        });
        if (!Array.isArray(ed.lines) || ed.lines.length < 2 || ed.lines.length > 5)
          errors.push({ code: 'missing-ending-lines', id: ed.id,
                        msg: '结局 lines 行数越出 2-5' });
      });
```

`tools/checker.html` 壳：仅在其现有 `checkAll(pool, world)` 调用处把 world 实参补 `courses: Game.data.courses, endings: Game.data.endings` 两键——零逻辑（若壳内构造 world 的行不存在，则按壳现行形态最小接线，判定不进气口）。

- [ ] **Step 5: 全套绿（现网零错钉生效）+ Commit**

```bash
git add data/endings.js js/checker.js tests/endings.test.js tools/checker.html
git commit -m "feat(P3a): Task8 结局数据 6+1 + checker 六码引用校验（world.courses/endings 在场制）"
```

---

### Task 9: 结局定局挂点（main.step 尾）+ ui 结局面板 + 旧档不兼容提示

**Files:**
- Modify: `js/main.js`（step 尾 ended 分支）
- Modify: `js/ui.js`（renderEnded 扩写 + devMsg）
- Modify(test): `tests/endings.test.js`（追加两钉）

**Interfaces:**
- Consumes: Task7 `G.endings.resolve(state)`（list 缺省读 `G.data.endings`）、Task7 `G.endings.dims/builtinFallback`（导出面已含）、Task8 数据、Task1 `config.DIM_KEYS`。
- Produces: `state.endingId` 终值（`''` 或已知 id）；`Game.ui` 结局面板（`end-title`/`end-line`/`end-dim` 三类 class，D-P3a-14 文案「重开一局」按钮走 `location.reload()`）；dev 面板旧档提示文案「旧档不兼容（存档版本≠当前版本），已忽略」。

- [ ] **Step 1: 写失败测试**（追加到 `tests/endings.test.js`；文件头部 load 清单补齐 `js/state.js, js/rng.js, js/clock.js, js/content.js, js/schedule.js, js/map.js, js/economy.js, js/fatigue.js, js/activities.js, js/rules.js, js/effects.js, js/events.js, js/scenes.js, js/exams.js, js/main.js, js/endings.js, data/endings.js`——exams 与 endings 在场，其余为 main.step 全链必需）

```js
test('main.step 尾定局挂点：runPersona 终态 endingId 非空且 ∈ 已知集，决定论复放一致', () => {
  const known = {};
  G.data.endings.forEach(e => { known[e.id] = 1; });
  known['ed-nothing'] = 1;                       // 内置兜底不在 data 也算已知
  const persona = () => 'rest';
  const a = G.main.runPersona(5, persona);
  assert.ok(a.ended);
  assert.ok(a.endingId && known[a.endingId], 'endingId=' + a.endingId);
  const b = G.main.runPersona(5, persona);
  assert.strictEqual(JSON.stringify(a), JSON.stringify(b));   // 定局纯函数：复放逐字节同
});

test('enroll-less persona 不烧 rng：resolve 纯函数（rngCounter 终值 = 事件抽样预算内）', () => {
  const s = G.state.createInitialState(11);
  s.courses = ['math'];
  const rc = s.rngCounter;
  const e1 = G.endings.resolve(s), e2 = G.endings.resolve(s);
  assert.strictEqual(s.rngCounter, rc);                       // 五维+匹配零抽样（spec §2.3）
  assert.strictEqual(e1.id, e2.id);
});
```

- [ ] **Step 2: 确认红**（第一条 FAIL：endingId 恒 `''`——挂点不存在；第二条已绿属预期，留作回归钉）

- [ ] **Step 3: 实现——`js/main.js`**（并核 Task 7 导出行含 `builtinFallback`——本任务 renderEnded 兜底分支消费；Task 7 计划文本已带，执行时缺则补）

step 内 `if (G.events && G.events.seedMainline) ...` 行之后、`if (report)` 之前插入：

```js
      // P3a 定局挂点（spec §2.3/D-P3a-14；守卫风格同 events：模块缺席零副作用，
      // vm 旧清单不含 endings ⇒ endingId 永为 ''，P0/p2-integration 终态字节不变）。
      // ended 后 step 首行短路直达此处：每个 ended 调用重算同值，覆写幂等。
      // endReason（endGame 原子中途定局）不覆写——P3a 数据无 endGame，机制留通面
      // 在 P3b 接结局 cond 时一并收口（ledger 备忘）。
      if (state.ended && !state.endReason && G.endings && G.endings.resolve) {
        var ed = G.endings.resolve(state);
        if (ed && ed.id) state.endingId = ed.id;
      }
```

- [ ] **Step 4: 实现——`js/ui.js`**

(a) 顶部汉化常量区（`SPEED_CN` 行后）追加：

```js
  var POP_CN = { cold: '冷门', normal: '普通', hot: '热门', star: '爆款' };
  var DIM_CN = { academic: '学业', network: '关系', experience: '体验',
                 self: '自我', selfreliance: '自立' };
```

(b) `renderEnded` 整函数替换（endings 数据/模块缺席 ⇒ 逐字走旧文案，ui-smoke 现钉不破）：

```js
    function renderEnded() {
      clear(panelMap); clear(panelActs); clear(panelScene);
      var ed = null;
      if (state.endingId && G.endings && G.data.endings) {
        G.data.endings.forEach(function (e) { if (e.id === state.endingId) ed = e; });
        if (!ed && state.endingId === 'ed-nothing') ed = G.endings.builtinFallback();
      }
      if (!ed) {
        panelActs.appendChild(el('p', 'ended', '本学期结束（已结算 ' + state.settledCount + ' 段）'));
        btnAdvance.disabled = true;
        return;
      }
      panelActs.appendChild(el('p', 'end-title', ed.title));
      (ed.lines || []).forEach(function (t) { panelActs.appendChild(el('p', 'end-line', t)); });
      var dims = G.endings.dims(state);
      G.data.config.DIM_KEYS.forEach(function (k) {
        panelActs.appendChild(el('p', 'end-dim', (DIM_CN[k] || k) + ' ' + dims[k] + '/100'));
      });
      panelActs.appendChild(btn('restart', '重开一局', function () {
        if (root.location && root.location.reload) root.location.reload();
      }));
      btnAdvance.disabled = true;
    }
```

(c) 旧档不兼容提示：闭包变量行改为 `var devEntries = [], devOpen = false, backlogOpen = false, devMsg = '';`（现行行尾追加 `, devMsg = ''`）；`renderDev()` 的 `if (!devOpen) return;` 之后插：

```js
      if (devMsg) { devBox.appendChild(el('div', 'dev-msg', devMsg)); devMsg = ''; }
```

读档 handler 内 `var s = G.save && G.save.load(); if (!s) return;` 替换为：

```js
        var s = G.save && G.save.load();
        if (!s) {
          // D-P3a-15 不迁移：save.load 版本闸拒读即旧档；防御式直读原始 JSON 报文案。
          // save.js 零改动——版本判定只走 SAVE_VERSION 字段一条路。
          try {
            var raw = root.localStorage && root.localStorage.getItem('ucls:save:v1');
            if (raw && JSON.parse(raw).version !== cfg().SAVE_VERSION)
              devMsg = '旧档不兼容（存档版本≠当前版本），已忽略';
          } catch (e) { /* 解析失败视同无档 */ }
          return;
        }
```

- [ ] **Step 5: 全套绿**（重点观察 ui-smoke「终局」钉：ctx 不载 endings ⇒ `ed=null` 走旧文案分支，应不破；破了按旧文案分支修 ui 而不是改钉）

- [ ] **Step 6: Commit**

```bash
git add js/main.js js/ui.js tests/endings.test.js
git commit -m "feat(P3a): Task9 定局挂点+结局面板(五维/重开)+旧档不兼容 devMsg"
```

---

### Task 10: ui 选课界面（phase='enroll'）+ study 目标 chip + 分档选项渲染 + seed 时基 + mountWith 注入口

**Files:**
- Modify: `js/ui.js`
- Modify(test): `tests/ui-smoke.test.js`（mountUI 注入 enrolled 状态 + 新三钉）

**Interfaces:**
- Consumes: Task3 `G.enrollment.{pool,settle}`、Task4 `G.scenes.{choiceWhen,firstChoiceIndex}`、Task4 `G.rules` prep 白名单（ch.when 生效面）。
- Produces: `Game.ui.mountWith(state, opts)`（opts.seed 仅新局生效；既有 `Game.ui.mount` 语义不变，index.html 零改动）；`renderEnroll` 面板（class：`enroll-row`/`enroll-bet`/`enroll-total`/`enroll-confirm`/`enroll-err`）；目标 chip 行（class：`target-chip`）；假 DOM 全程可驱动（只用 el/button/addEventListener，无 input/无 CSS 依赖）。

- [ ] **Step 1: 写失败测试**（追加到 `tests/ui-smoke.test.js`；mountUI 改造见 Step 5 说明，先行按新形态写钉）

```js
test('enroll 界面：未选课挂 phase=enroll，点钮投豆→确认→进 plan 且 state.enrolled', () => {
  const { c, doc: ui, api } = mountUI({ seed: 3 });        // 新形态：fresh 未选课局
  assert.ok(dom.findButton(ui, '确认选课'), '首屏应见选课确认钮');
  const rows = c.Game.enrollment.pool(api.state);
  // 每行「投豆」钮每击重新取节点（renderEnroll 每次 click 重建 DOM），点 6 下 = 60 豆全额
  // （10×60=600 超总额 ⇒ 确认先报错不落 state）
  rows.forEach(id => { for (let i = 0; i < 6; i++) dom.findButton(ui, '投豆 ' + id).click(); });
  dom.findButton(ui, '确认选课').click();
  assert.strictEqual(api.state.enrolled, false, '超总额应整单拒绝');
  // 逐行卸到 0（再点 6 下循环归零），按学分降序卸——最坏池（Σcredit=31）也保证收敛到过窗
  const by = id => c.Game.enrollment.courseById(id);
  rows.slice().sort((x, y) => by(y).credits - by(x).credits).forEach(id => {
    if (api.state.enrolled) return;
    for (let i = 0; i < 6; i++) dom.findButton(ui, '投豆 ' + id).click();
    dom.findButton(ui, '确认选课').click();
  });
  assert.strictEqual(api.state.enrolled, true, '卸豆重试后应可过窗');
  assert.ok(api.state.courses.length > 0);
  assert.ok(!dom.findButton(ui, '确认选课'), '确认后选课面板应撤下');
});

test('study 目标 chip：pendingAction=study 时课程 chip 在场', () => {
  const { c, doc: ui, api } = mountUI({ seed: 5, enrolledCourses: ['math', 'eng'] });
  const s = api.state;
  s.pendingAction = 'study';                               // renderTargets 只认 pendingAction
  s.pendingTarget = 'math';
  api.render();
  const texts = [];
  (function walk(n) { (n.children || []).forEach(k => { texts.push(k.textContent); walk(k); }); })(ui);
  assert.ok(texts.indexOf('math') >= 0 && texts.indexOf('eng') >= 0, 'chip 行应列两门目标课');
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
```

- [ ] **Step 2: 确认红**（首屏无确认钮——mount 仍直落 plan）

- [ ] **Step 3: 实现——`js/ui.js` mount 头部改造**

```js
    // P3a：seed 时基（浏览器每局新种子；假 DOM/测试经 mountWith 注入定值 seed，决定论不破）。
    function mount(state, opts) {
      var doc = root.document;
      if (!doc) return;
      opts = opts || {};
      var G = root.Game;
      var cfg = G.data.config;
      if (!state) {
        state = G.state.createInitialState(opts.seed != null ? opts.seed : Date.now());
        state.flags.ui = { speed: cfg.DEFAULT_TEXT_SPEED };
      }
      var phase = (!G.enrollment || state.enrolled) ? 'plan' : 'enroll';
      var bets = {}, devMsg = '';
```

（原 `function mount() { ... var state = G.state.createInitialState(1); ... var phase = 'plan';` 数行按上面替换。现行 `var devEntries = [], devOpen = false, backlogOpen = false;` 行**保持不动**——`devMsg` 由 Task 9 已并入该行，本任务只新增 `var bets = {};` 放 `phase` 赋值之后。index.html 的 DOMContentLoaded 调用 `mount()` 空参 → state 缺省走 Date.now 分支，无需改 index。）

- [ ] **Step 4: 实现——`js/ui.js` 各挂点**（逐处最小改）

(a) `onAdvance` 首行守卫扩：

```js
      if (state.ended || phase === 'scene' || phase === 'enroll') return;
```

(b) `render` 主干改造（plan 面三选一 + ended 分支不动）：

```js
    function render() {
      renderStatus(); renderStats(); renderSettings();
      if (phase === 'enroll') {
        panelMap.className = 'map-grid off'; panelActs.className = 'actions';
        panelScene.className = 'scene off'; btnNextLine.className = 'next-line off';
        btnAdvance.className = 'advance off';
        renderEnroll(); renderDev(); renderBacklog(); return;
      }
      var planning = !state.ended && phase === 'plan';
      /* …以下与现行一致，仅 isClass 分支改双分支… */
      if (state.ended) { renderEnded(); }
      else {
        renderMap();
        if (isClass()) renderClass(); else renderActs();
        renderTargets();
      }
      renderDev(); renderBacklog();
    }
```

(c) 汉化常量：`POP_CN` 已在 Task 9 落（本任务直接用）。

(d) `renderEnroll`（放 renderActs 之后）：

```js
    // 投豆交互全走 button（假 DOM 无 input 面）：点一次 +10，到 BEAN_BET_MAX 归零循环。
    function renderEnroll() {
      clear(panelActs);
      var pool = G.enrollment.pool(state);
      panelActs.appendChild(el('p', 'hint', '开局抢课：总额 ' + cfg().BEANS_TOTAL +
        ' 豆，单门上限 ' + cfg().BEAN_BET_MAX + '。爆款课线在 61 以上——抢不到也是剧情。'));
      var sum = 0;
      pool.forEach(function (id) {
        var co = G.enrollment.courseById(id);
        var b = bets[id] || 0; sum += b;
        var row = el('div', 'enroll-row');
        row.appendChild(el('span', 'enroll-info', co.name + '（' + co.credits + '学分·' +
          POP_CN[co.popularity] + '·复习' + co.reviewNeed.final + '段）'));
        row.appendChild(btn('enroll-bet', '投豆 ' + id + '：' + b, function () {
          bets[id] = b + 10 > cfg().BEAN_BET_MAX ? 0 : b + 10;
          render();
        }));
        panelActs.appendChild(row);
      });
      panelActs.appendChild(el('p', 'enroll-total', '已投 ' + sum + '/' + cfg().BEANS_TOTAL));
      panelActs.appendChild(btn('enroll-confirm', '确认选课', function () {
        var r = G.enrollment.settle(state, bets);
        if (!r.ok) {
          devMsg = '选课未生效：' + Object.keys(r.reasons).map(function (k) {
            return k === '__total' || k === '__credits' ? r.reasons[k] : k + '：' + r.reasons[k];
          }).join('；');
          render();                            // 不落 phase——spec §3「报错停留，不动 state」
          return;
        }
        phase = 'plan'; render();
      }));
      // enroll-err：拒绝原因同屏给一份 class='enroll-err'（devMsg 是给 dev 面板的同一文案）
      if (devMsg && devMsg.indexOf('选课未生效') === 0) {
        panelActs.appendChild(el('p', 'enroll-err', devMsg));
      }
    }
```

(e) `renderActs` 内行动按钮回调改联动清目标：

```js
            state.pendingAction = (state.pendingAction === id ? null : id);
            if (id !== 'study' && id !== 'review') state.pendingTarget = null;
            render();
```

(f) `renderTargets`（放 renderActs 之后；仅 study/review 已选时渲染）：

```js
    // D-P3a-6：复习目标课 chip。文案英文键属"课程 id 即契约"豁免面——chip 以 id 定位，
    // 课程名已在选课/课表面汉化呈现。
    function renderTargets() {
      var a = state.pendingAction;
      if (a !== 'study' && a !== 'review') return;
      var row = el('div', 'targets');
      row.appendChild(el('span', 'hint', '目标课：'));
      (state.courses || []).forEach(function (id) {
        row.appendChild(btn('target-chip' + (state.pendingTarget === id ? ' picked' : ''),
          id, function () {
            state.pendingTarget = (state.pendingTarget === id ? null : id);
            render();
          }));
      });
      panelActs.appendChild(row);
    }
```

(g) `renderChoices` 整函数替换（被 `ch.when` 挡住的项 disabled、不可点，原索引不动——与 Task4 choiceWhen/firstChoiceIndex 同一判定面）：

```js
    function renderChoices(ev) {
      clear(boxChoices);
      var ok = {};
      G.scenes.choiceWhen(state, ev, slotName()).forEach(function (x) { ok[x.idx] = 1; });
      ev.choices.forEach(function (ch, i) {
        var b = btn('choice', ch.text, function () { choose(ev, i); });
        if (!ok[i]) { b.disabled = true; b.textContent = ch.text + '（准备不足）'; }
        boxChoices.appendChild(b);
      });
    }
```

(h) 测试注入口 + 导出（文件尾 `G.ui.state = state;` 前）：

```js
    G.ui.__test = { renderSceneFor: function (ev) {
      phase = 'scene'; render(); clear(boxChoices);
      // 假 DOM 无 setInterval：speed 0 直放全量台词，绕开打字机面，只验选项渲染终态
      G.dialogue.start(ev.scene.lines, { speed: 0 });
      while (!G.dialogue.done()) G.dialogue.advance();
      renderChoices(ev);
    } };
```

导出区改造（签名改 `function mount(state, opts)` 后，文件尾自触发调用点 `mount()` 传空参走 Date.now 分支，原样不动；`G.ui.state/G.ui.render/render()` 三行保留）：

```js
  root.Game = root.Game || {};
  root.Game.ui = { mount: mount, mountWith: mount };   // mountWith=显式注入口，同函数别名
```

（注：`dialogue.start(lines, opts)` 的 opts 形制以 js/dialogue.js 现文件为准——若 speed 0 下 done 判据不同，允许改传 `{ speed: 0, read: true }` 一并放行；钉的是"选项按钮渲染完"这一终态，不锁推进路径。）

- [ ] **Step 5: 改造 `tests/ui-smoke.test.js` mountUI（守 242 现钉第一优先）**

mountUI 增加 opts 参数并**默认注入已选课状态**（既有八条走查钉全走该函数，phase 必须仍为 plan，rngCounter 必须仍为 0——走查 seed 语义零偏移）：

```js
function mountUI(opts) {
  opts = opts || {};
  const c = H.makeContext();
  const doc = dom.makeDom();
  c.document = doc;
  c.localStorage = fakeStore();
  ['data/config.js','data/courses.js','data/locations.js','data/activities.js',
   'data/events/scripted.js','js/state.js','js/rng.js','js/clock.js','js/content.js',
   'js/schedule.js','js/map.js','js/economy.js','js/fatigue.js','js/activities.js',
   'js/dialogue.js','js/rules.js','js/effects.js','js/events.js','js/scenes.js',
   'js/enrollment.js','js/exams.js','js/save.js','js/main.js','js/ui.js'].forEach(f => H.load(c, f));
  const state = c.Game.state.createInitialState(opts.seed == null ? 1 : opts.seed);
  state.flags.ui = { speed: c.Game.data.config.DEFAULT_TEXT_SPEED };
  if (opts.enrolledCourses) {
    state.enrolled = true;
    state.courses = opts.enrolledCourses.slice();
  } else if (opts.seed == null) {
    // 旧形制：等价现网直落 plan——手工注课。pool() 会烧 1 次 counter，随即三行还原
    // 「未抽样」零偏移基线（rngCounter=0、enrollPool=[]），既有走查钉的 ambient 序列不破。
    state.enrolled = true;
    state.courses = c.Game.enrollment.pool(state).slice(0, 4);
    state.rngCounter = 0;
    state.enrollPool = [];
  }
  c.Game.ui.mount(state);
  return { c, doc: doc.getElementById('app'), api: c.Game.ui };
}
```

既有调用点全部不动（`mountUI()` → 已选课旧形制）。第一条新钉 `mountUI({ seed: 3 })`、第二/三条 `mountUI({ seed, enrolledCourses })`。

- [ ] **Step 6: 全套绿 + index.html 契约核对**（`node tests/run.js`：p2-integration 的 index 顺序权威注无新 script——index 改动在 Task 12；styles.test 只钉两 css，不破）

- [ ] **Step 7: Commit**

```bash
git add js/ui.js tests/ui-smoke.test.js
git commit -m "feat(P3a): Task10 选课界面+目标chip+分档选项渲染+mountWith 注入口+seed 时基"
```

---

### Task 11: 考试/仪式/知识事件数据工厂 + seedMainline enrolled 闸 + settleFromPhase 兜底

**Files:**
- Modify: `data/events/main.js`（mn-002 + 考试工厂 28 条 + 出分仪式 2 条）
- Modify: `data/events/scripted.js`（知识 flag 工厂 14 条）
- Modify: `js/events.js`（seedMainline 两行闸）
- Modify: `js/exams.js`（settleFromPhase + 导出）
- Modify(test): `tests/exams.test.js`（工厂契约钉 + settleFromPhase 两钉）

**Interfaces:**
- Consumes: Task2 课程数据（popularity/reviewNeed/subjectGag）、Task6 `settleExam(state, {examFor, examPhase})` phase 冻结、Task4 ch.when/prep 白名单。
- Produces: id 命名 `mn-exam-<mid|final>-<cid>` ×28、`mn-grade-mid`/`mn-grade-final`、`sc-k-<cid>` ×14；`state.flags['knowledge_<cid>']`；`G.exams.settleFromPhase(state, phase)`；seedMainline 对含 `examFor` 的事件加 `state.enrolled===true && state.courses.indexOf(ev.examFor)>=0` 闸。

- [ ] **Step 1: 写失败测试**（追加到 `tests/exams.test.js`；ctx load 清单补 `data/events/main.js, data/events/scripted.js, js/content.js`）

```js
test('考试事件工厂契约：28 条 id 形制/once/gpaCap 满分/星课名挂 econs|writing', () => {
  const ex = G.data.eventsMain.filter(e => e.id.indexOf('mn-exam-') === 0);
  assert.strictEqual(ex.length, 28);                       // 14 门 × mid/final
  ex.forEach(e => {
    assert.ok(G.exams && e.examFor && e.examPhase, e.id);
    assert.strictEqual(e.once, true);
    assert.strictEqual(e.layer, 'main');
    const c = G.data.courses.find(x => x.id === e.examFor);
    assert.ok(c, e.id + ' 引用课存在');
    e.choices.forEach(ch => {
      assert.ok(ch.reply && ch.reply.lines.length >= 2 && ch.reply.lines.length <= 5, e.id);
      (ch.effects || []).forEach(a => {
        if (a.addScore) assert.strictEqual(a.addScore[0], e.examFor, e.id + ' addScore 必须本课');
      });
    });
  });
  const midW = ex.filter(e => e.examPhase === 'mid')[0].when.week;
  assert.deepStrictEqual(midW, [8, 8]);
});

test('seedMainline enrolled 闸：enrolled=false 时考试/仪式事件永不入队（守 242 基线）', () => {
  const s = G.state.createInitialState(1);
  s.courses = ['math']; s.week = 8;
  G.events.seedMainline(s);                                 // enrolled 未走 ⇒ 零注入
  assert.strictEqual(s.eventQueue.filter(id => id.indexOf('mn-exam-') === 0).length, 0);
  assert.strictEqual(s.eventQueue.indexOf('mn-grade-mid') < 0, true);
  s.enrolled = true;
  G.events.seedMainline(s);
  assert.ok(s.eventQueue.indexOf('mn-exam-mid-math') >= 0, 'math 在选 ⇒ mid 注入');
  assert.strictEqual(s.eventQueue.indexOf('mn-exam-mid-eng'), -1);   // eng 未选
  assert.ok(s.eventQueue.indexOf('mn-grade-mid') >= 0);
});

test('settleFromPhase：只补未出 final 的选课；重复调用幂等', () => {
  const s = G.state.createInitialState(3);
  s.courses = ['math', 'eng']; s.enrolled = true;
  s.prep.math = 60;
  G.exams.settleFromPhase(s, 'mid');
  assert.ok(s.courseGrades.math && s.courseGrades.math.phase === 'mid');
  assert.ok(s.courseGrades.eng.phase === 'mid');
  const rc = s.rngCounter;
  G.exams.settleFromPhase(s, 'mid');                        // mid 盖 mid ⇒ 冻结零烧
  assert.strictEqual(s.rngCounter, rc);
  G.exams.settleFromPhase(s, 'final');
  assert.strictEqual(s.courseGrades.math.phase, 'final');   // final 覆盖
});
```

- [ ] **Step 2: 确认红**

- [ ] **Step 3: 实现——`js/events.js` seedMainline 两行闸**

`if (!onceFlag(ev)) continue;` 之后插入：

```js
        // P3a Global Constraint「headless 兼容」：persona 直写 courses（enrolled=false）
        // 的旧 headless 路不得被考试事件改写终态——含 examFor 的事件（考试 28 条）与
        // 出分仪式（gradePhase 键，grade 依赖考试语义）只认 enrollment.settle 成功路径。
        if ((ev.examFor || ev.gradePhase) && state.enrolled !== true) continue;
        if (ev.examFor && (state.courses || []).indexOf(ev.examFor) < 0) continue;
```

- [ ] **Step 4: 实现——`js/exams.js` settleFromPhase**（放 settleExam 后；导出行补 `settleFromPhase`）

```js
    // 出分仪式兜底批量（D-P3a-16 headless 路）：把选课中尚未拿到本 phase 的课逐个出分。
    // 冻结语义完全复用 settleExam（mid 盖 mid 不重烧、final 覆盖 mid）——本函数只是驱动器。
    function settleFromPhase(state, phase) {
      (state.courses || []).forEach(function (cid) {
        settleExam(state, { examFor: cid, examPhase: phase });
      });
    }
```

- [ ] **Step 5: 实现——`data/events/main.js` 追加**（mn-001 不动；文件尾数组内追加；工厂在 IIFE 顶层）

```js
  // ---- P3a 内容工厂（D-P3a-16：id=mn-exam-<phase>-<cid>；模板文本零具名 NPC，可整批换） ----
  function examEv(c, phase) {
    var need = c.reviewNeed[phase === 'mid' ? 'mid' : 'final'];
    var win = phase === 'mid' ? [8, 8] : [18, 18];
    var gag = c.subjectGag[0] || '本学期内容';
    var choices = [
      { text: '低配作答，写完就交',
        reply: { lines: ['题只做出来一半，剩下全靠编。', '交卷时笔芯刚好用完。'] },
        effects: [{ addStress: 2 }] },
      { text: '把会的全对上', when: { prep: { [c.id]: '>=90' } },
        reply: { lines: ['' + gag + '，恰好复习到过。', '笔走得太顺，不像运气。'] },
        effects: [{ addScore: [c.id, 3] }] },
      { text: '检查两遍再交',
        reply: { lines: ['第二遍真抓出一个符号错。', '交卷早了十分钟,走廊全是背书声。'] },
        effects: [{ addStress: 1 }] }
    ];
    return { id: 'mn-exam-' + phase + '-' + c.id, layer: 'main', source: 'academic',
      once: true, when: { week: win },
      examFor: c.id, examPhase: phase, gpaCap: c.gpaCap,
      scene: { bg: null, lines: ['《' + c.name + '》' +
        (phase === 'mid' ? '期中' : '期末') + '考试,' +
        (c.popularity === 'star' ? '考场挤到了走廊。' : '教室里只剩笔尖和翻卷子的声音。'),
        '题第一眼看的是' + gag + '。你默数三秒,开始动笔。'] },
      choices: choices };
  }
  function gradeEv(phase) {
    return { id: 'mn-grade-' + phase, layer: 'main', once: true,
      gradePhase: phase,
      when: { week: phase === 'mid' ? [8, 8] : [18, 18] },
      scene: { bg: null, lines: ['成绩公示页刷了三次才加载出来。',
        '有人欢呼,有人定格。你也点开了自己的。'] },
      choices: [ { text: '一行一行看过去',
        reply: { lines: ['有的数字对得起晚自习,有的对不起。', '你把页面关掉,去赶下一件事。'] } } ] };
  }
  var exams14 = [];
  root.Game.data.courses.forEach(function (c) {
    exams14.push(examEv(c, 'mid'));
    exams14.push(examEv(c, 'final'));
  });
```

数组末尾 `].concat(exams14).concat([ gradeEv('mid'), gradeEv('final'), mn002 ])`——mn002 全文：

```js
    // mn-002 选课指导周。once:false 裁定（D-P3a 计划参考基线第 8 条）：once:true 会经
    // seedMainline 抢注 golden 周窗、并永久改变 main 桶抽序——P2 p2-integration 的
    // sc-005/007 黄金位钉会红。宽窗+可复抽走 firstTier 面（scripted 层先扫,不侵占 sc 层）。
    { id: 'mn-002', layer: 'main', source: 'academic', once: false,
      when: { week: [1, 18], slot: ['golden'] },
      scene: { bg: null, lines: ['选课系统开放到最后一晚,教程帖被顶成了热帖。',
        '「热门课手慢无,冷门票别硬抢。」帖主ID你没见过。'] },
      choices: [
        { text: '按帖主清单排投注',
          reply: { lines: ['你把每门课的线猜了个数,存进备忘录。', '半信半疑,但比裸猜强。'] },
          effects: [{ flag: 'guide_followed' }] },
        { text: '关掉帖子,按自己感觉来',
          reply: { lines: ['感觉这种东西,抢课场上最不值钱。', '但你还是想信自己一次。'] },
          effects: [{ flag: 'guide_own' }] } ] }
```

- [ ] **Step 6: 实现——`data/events/scripted.js` 知识 flag 工厂**（数组尾追加；sc-001..010 不动）

```js
  // P3a 知识 flag 事件（每门课一条，mid 窗口前落地；flag 命名 knowledge_<cid>，
  // checker 引用面认 flag 字符串不认命名空间——此处约定优于配置，无 schema 新增）。
  function knowEv(c) {
    return ev('sc-k-' + c.id, 'lib', ['morning', 'midday'], [1, 7], true,
      ['《' + c.name + '》这周有一次随堂抽查,' + c.subjectGag[0] + '是重点。',
       '去不去,决定的是你翻开哪本书。'],
      [ch('系统过一遍重点',
          ['你把' + c.subjectGag.join('和') + '串成了一张清单。',
           '清单很丑,但它是你的。'],
          [{ flag: 'knowledge_' + c.id }]),
       ch('不去,考前再说',
          ['书留在抽屉里。', '「再说」两个字,大学生活频率最高的动词之一。'],
          [{ addStress: 1 }])]);
  }
  root.Game.data.scripted = root.Game.data.scripted.concat(
    root.Game.data.courses.map(knowEv));
```

- [ ] **Step 7: 全套绿**（**基线观察点**：sc-k-* 14 条进 scripted 桶后，p2-integration 第 2/3 条与 P0 504 若同 seed 事件流被新档抢占——scripted firstTier 先于 ambient 且 sc-k when 全窗（week[1,7]、lib morning/midday、once:true）会实打实插进旧走查。预案裁定：sc-k 的 when 加 `location:'lib'` 之外**不带**（现设计已锁 lib 走 where/when location），若红即按 D-P2-21 同段闸复验逐条取新终值改钉，ledger 记 `Ruling: sc-k 入池改变 scripted firstTier 命中面，p2-integration X 钉 A→B`——star 结构不破，决定论仍成立。mn-002 once:false 不 seed，p2-integration golden 位不破。）

- [ ] **Step 8: Commit**

```bash
git add data/events/main.js data/events/scripted.js js/events.js js/exams.js tests/exams.test.js
git commit -m "feat(P3a): Task11 考试/仪式/知识事件工厂+seedMainline enrolled 闸+settleFromPhase"
```

---

### Task 12: index.html 接线 + p3a-integration E2E 总验收 + 回归收官

**Files:**
- Modify: `index.html`（+4 script 行）
- Create: `tests/p3a-integration.test.js`

**Interfaces:**
- Consumes: 全部前序任务；`index.html` src 顺序是各测试装载清单的权威（p2-integration 文件注）。
- Produces: 端到端循环「选课→504→成绩→结局」；E2E 三钉（全链终态/假 DOM 镜像 UI/同 seed 复放逐字节同）。

- [ ] **Step 1: index.html 接线**（加载契约「数据→引擎→ui 最后」；endings 依赖 courses/exams/state 均在先）

`<script src="data/events/ambient.js"></script>` 之后插一行：

```html
  <script src="data/endings.js"></script>
```

`<script src="js/activities.js"></script>` 之后插两行：

```html
  <script src="js/enrollment.js"></script>
  <script src="js/exams.js"></script>
```

`<script src="js/main.js"></script>` 之前插一行：

```html
  <script src="js/endings.js"></script>
```

- [ ] **Step 2: 写 E2E 测试**（新建 `tests/p3a-integration.test.js`，loadFull 复制 p2-integration 形制并按 index 补 4 项 + checker 文件内追加）

```js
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

// 稳赢价表：band 上界 = 必胜线（线∈[band0,band1] ⇒ bet≥band1 恒中）
function winPrice(c) { return c.POPULARITY_LINES; }

function enrollFlow(c, seed) {
  const s = c.Game.state.createInitialState(seed);
  s.flags.ui = { speed: c.Game.data.config.DEFAULT_TEXT_SPEED };
  const P = c.Game.enrollment.pool(s);
  const by = id => c.Game.enrollment.courseById(id);
  // 贪心：非 star 按学分/豆比降序（热门低学分优先），出窗即跳过；star 恒 0（必失不投）
  const L = winPrice(c.Game.data.config);
  const bids = { cold: L.cold[1], normal: L.normal[1], hot: L.hot[1], star: L.star[1] };
  const order = P.filter(id => by(id).popularity !== 'star')
    .sort((a, b) => by(b).credits / bids[by(b).popularity] - by(a).credits / bids[by(a).popularity]);
  let budget = c.Game.data.config.BEANS_TOTAL, credits = 0;
  const bets = {};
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
  const G = c.Game, cfg = G.data.config;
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
  const world = { locations: c.Game.data.locations, courses: c.Game.data.courses,
                  endings: c.Game.data.endings };
  const errs = c.Game.checker.checkAll(
    c.Game.data.scripted.concat(c.Game.data.eventsMain, c.Game.data.ambient), world);
  assert.deepStrictEqual(errs, [], 'checker 零引用错: ' + JSON.stringify(errs));
});

test('E2E：同 seed 复放逐字节同（含 pool 抽样）', () => {
  const a = fullFlow(2026), b = fullFlow(2026);
  assert.strictEqual(JSON.stringify(a.s), JSON.stringify(b.s));
});

test('E2E：假 DOM 镜像 UI —— mount(state) 结局面板文案非空且走五维分支', () => {
  const { c, s } = fullFlow(7);
  c.document = dom.makeDom();
  c.localStorage = fakeStore();          // 文件自带 fakeStore（同 ui-smoke 形制）
  H.load(c, 'js/ui.js');                 // ended 态挂载：phase='ended' 直走 renderEnded
  c.Game.ui.mount(s);
  const app = c.document.getElementById('app');
  const texts = [];
  (function walk(n) { (n.children || []).forEach(k => { texts.push(k.textContent || ''); walk(k); }); })(app);
  assert.ok(texts.some(t => t && t !== '载入中…'), '结局面板应有非空文案');
  assert.ok(texts.some(t => t.indexOf('/100') >= 0), 'endings 已载 ⇒ 五维条必在场');
  assert.ok(texts.some(t => t.indexOf('重开一局') >= 0), 'D-P3a-14 重开钮在场');
});
```

注：`fullFlow` 的 while 循环与 `main.loop` 等价但内联（persona 需要副作用返回值链——选行动/兑现事件都在返回 null 之前完成）。**不**复用 `runPersona`：它不接受已 enroll 的初始 state（内部 createInitialState），两法终态一致性若需对拍由第二条复放钉把关。seedMainline 的考试事件周窗与 settlePending 同锁 [8,8]/[18,18]：周 6-7 泄漏入队会在非考试周提前兑现出分（queue 支跳 when、settleExam 认 ev.examPhase）——窗对齐后该泄漏不存在。

- [ ] **Step 3: 跑 E2E 红→修至绿**（首跑大概率暴露三处之一：①persona 事件兑现链与同段闸 D-P2-21 互踩（pick 后未 applyChoice 即二次 pick——幂等复返，不破）；②week18 空段不足兑完 5 门 final（仪式兜底 settleFromPhase 补，前提 grade-final 已入队且被兑——入队靠 seedMainline 周窗 [18,18]，兑现靠队列优先支）；③checker 零错钉被 sc-k 的 `when.week [1,7]` 数组形制或 ch.when prep 表达式挑刺——按 Task 8 码表面逐条收敛。**禁止**为绿改引擎语义；数据/测试形制问题改数据/测试，引擎问题按 spec 裁定改并 ledger 记 Ruling）

- [ ] **Step 4: 全量回归收官**

```bash
node tests/run.js
```

Expected：**≥242 + 全部新钉绿**；P0 504、p2-integration 三闸、checker 零错不破。终数记入 ledger 与 PR 描述。

- [ ] **Step 5: Commit**

```bash
git add index.html tests/p3a-integration.test.js
git commit -m "feat(P3a): Task12 index 接线4行+p3a-integration E2E 三钉（选课→504→成绩→结局）"
```

---

## 收官（Task 12 后，SDD 终审波一并做）

1. spec 回填 R-P3a-α（`docs/superpowers/specs/...p3a...md` §6 D-P3a-3 行加勘注：线档/学分窗/star 挂靠为计划裁定值，结构不变）。
2. 终审（requesting-code-review 全链整枝）→ 唯一修复波 → 对账报告落 `.superpowers/sdd/<plan>/final-fix-report.md`（不入库）。
3. PR #9 base=main（建 PR 属共享动作——按既有 GitHub REST workaround 执行，合并仍需用户点头）。
4. 玩测移交：`file://` 双击 index.html 走「选课→推进→考试→结局→重开」人工核对（Task 9/10 假 DOM 只证结构，手感须真人过）。
