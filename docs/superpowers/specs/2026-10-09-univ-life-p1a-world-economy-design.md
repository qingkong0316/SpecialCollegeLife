# P1a 世界与经济机制 实现设计

> 本文档是 **P1 拆分后的第一半（P1a）** 的设计规格，实现依据为总纲
> `docs/superpowers/specs/2026-10-08-univ-life-text-adventure-design.md`（下称"总纲"）。
> 总纲是唯一权威口径；本文档只在总纲框架内界定 P1a 这一刀的边界，**不改动任何总纲数字**。
> 若两者冲突，以总纲为准，并回填本文档。

**For agentic workers:** 本设计经批准后走 `superpowers:writing-plans` 出实现计划，再逐任务实现。

---

## 0. 范围与拆分缘由

总纲 §14 把 P1 列为一格（地图 + 课表 + 投豆选课 + 行动 + 自动扣费 + 对话呈现层）。
这一格捆了两个**半独立子系统**，经用户确认拆成两刀，各自走 spec → plan → 实现：

- **P1a（本文档）= 世界与经济机制**：把 `main.settle` 从 P0 的计数器改成真正的每段资源账——
  地图、课表（选课→占段）、行动消耗、自动扣费、按周疲劳。纯引擎逻辑，**可替换占位数据驱动，人格测试验收**。
- **P1b（后续单独设计）= 对话呈现层**：打字机 / 立绘差分 / backlog / 快进已读 / `reply` 播放，
  外加若干占位事件走通"选择 → 反应文本 → 结算"。UI 全部留给 P1b。

### 0.1 本轮已锁定的四个决策

1. **数据来源**：P1a 用**代表性占位数据**（`data/*.js`），字段结构严格对齐总纲；
   用户以后拿真实课表 / 地点清单直接替换数据文件，**引擎代码不动**。
2. **抢课保真度**：P1a 只做 **选课 → 占段**。`registration`（投豆抢课胜负、热门课抢不到 1–2 门、退课窗口）
   只留数据结构字段，真实胜负结算推到 P3（依赖 NPC 偏好权重 = 关系网内容）。
3. **可玩性**：P1a 是**纯逻辑 + 人格测试驱动**，交付即"引擎能算出正确的世界账"，
   用户通过测试报告读到数字，**还不能手动玩**（手动选行动的 UI 属 P1b）。
4. **行动效果建模**：**固定字段行动对象**——每个行动在数据里声明固定字段（时段类型、钱、精力、
   疲劳贡献、所在地点、`returnHour`），引擎按固定字段读取结算。不预建通用 effect/delta 语言
   （那属 P2 的 `effects` 模块）；P2 需要 flag/关系类效果时再扩字段。

### 0.2 明确不做（留给后续阶段）

- 三层事件抽取、`rules.when` 求值、`effects` 原子效果 → **P2**
- 存档/读档、`seed`↔`rngSeed` 字段名统一 → **P2**（见 §6 技术债）
- 关系阶段、好感、出没表、情报侧栏、预约、双线隐瞒 → **P3**
- 投豆抢课真实胜负、退课 → **P3**
- 任何 DOM/交互 UI、对话呈现 → **P1b**
- 考试周、五维结局 → **P3**

---

## 1. 模块架构

延续 P0：IIFE + 全局注册 `globalThis.Game.<name>`，普通 `<script>` 载入，
**全部逻辑模块无 DOM**（可在 Node `vm` 沙箱里测）。文件命名与职责**对齐总纲 §12.3 模块清单**，
只是 P1a 先落地其中六个。

| 文件 | 状态 | 职责（对齐总纲 §12.3） | 依赖 |
|---|---|---|---|
| `js/state.js` | 改 | 扩占位 state：`courses[]` 填真实选课引用、`location`、新增 `pendingAction`、`weekFatigueAccum`、`attendance` 记账容器 | — |
| `js/schedule.js` | **新** | 课表占段：由所选课程算出每周被占的早/中/晚课段集合；课程成本按硬度（§3.2） | data/courses |
| `js/map.js` | **新** | 地点可达性、从宿舍出发耗时（影响 `returnHour`）、当段开放状态、地点→行动清单 | data/locations |
| `js/activities.js` | **新** | 行动声明与解析：固定字段读取，校验时段类型/地点/前提，算出本段消耗与疲劳贡献 | data/activities, map |
| `js/economy.js` | **新** | 发放生活费、每日餐饮、每周杂费+弹性日常自动扣费、`SLOT_PRICE=200` 汇率锚、物价表 | state.resources |
| `js/fatigue.js` | **新** | 按周疲劳结算 `f = clamp(f + 本周累加 − 恢复10, 0, 80)`（§4.2） | state.resources.fatigue |
| `js/main.js` | 改 | `settle(state)` 从计数器改成真正的每段结算 + 日/周边界钩子；注入人格策略的 headless runner | 以上全部 |
| `js/clock.js` | 改（微） | 用 `clock.SLOTS` 常量替换 P0 遗留；`totalSlots()` 复用；其余不动 | — |

> 命名说明：本文档模块叫 `activities`（对齐总纲 §12.3 与 §12.4 目录树），
> 早期聊天里我口头说过 `actions`，以 `activities` 为准。数据文件同理叫 `data/activities.js`。

### 1.1 载入顺序（`index.html` 与测试 harness 同步）

```
state → rng → clock → schedule → map → economy → fatigue → activities → main → ui
```
P1a 不新增 UI，`ui.js` 沿用 P0 的最小循环（`#next` 按钮逐段推进 + `#status` 文本），
只是 `status` 里现在能反映真实资源（钱/精力/疲劳），便于用户在浏览器里粗看，不作为验收手段。

---

## 2. 每段结算流程（`main.settle` 的重写）

P0 的 `settle` 只做 `settledCount += 1`。P1a 改成真正的每段账：

```
settle(state):                              # 结算"当前段"，不前移
  段 = (state.week, state.day, state.slot)
  ctx = clock.slotName(state)              # morning|midday|evening_class|golden

  if schedule.isOccupiedByCourse(state, 段):        # 被课占的早/中/晚课段
      # 默认"去上课"：自动扣精力、登记本段疲劳贡献、计出勤
      schedule.attendCourse(state, 段)              # attendance 记账 + energyCost + fatigue 累加
      # 翘课判定留字段（P1a 不掷点名 rng，只记"该段有课"）
  else:                                             # 空闲段（含全部黄金段）
      activity = state.pendingAction                # 由人格策略（或以后 UI）提供
      if activity: activities.resolve(state, activity)   # 扣钱/精力、疲劳累加、location 校验
      # pendingAction 为空 = 该段空置：不扣，恢复类效果留给 fatigue 周结算

  state.settledCount += 1
  # 边界钩子由 step() 在 clock.advance 之后按需触发（见 §2.1）
```

### 2.1 日 / 周边界钩子（`main.step`）

`step(state)` 保持 P0 结构（先 `settle` 再 `clock.advance`），新增落在日历边界时的钩子：

```
step(state):
  if state.ended: return
  settle(state)
  was = {week, day, slot} 快照
  clock.advance(state)                    # 段→日→周 进位，越界置 ended
  if 跨日 (day 变了):  economy.tickDay(state)      # 餐饮 30/天
  if 跨周 (week 变了):
      economy.tickWeek(state)             # 杂费35 + 弹性日常217；若 week∈{1,5,9,13,17} 发 +2000
      fatigue.tickWeek(state)             # 用 weekFatigueAccum 结算并清零
      schedule.recomputeWeek(state)       # 下周占段集合重算（课程按周循环）
      activities.resetPending(state)      # 清空 pendingAction，等下一段重新给
  if clock.isLastSlot(state): state.ended = true
```

> 关键口径对齐：
> - **黄金段不排课**（总纲 §2.1）：`schedule.isOccupiedByCourse` 对 golden 恒为 false，所有黄金段都走"空闲段"分支。
> - **自动扣费不做成待办**（总纲 §4.4）：餐饮/杂费/弹性日常在边界钩子里自动扣，不占行动、不弹确认。
> - **疲劳按周结算**（总纲 §4.2）：行动只**累加** `weekFatigueAccum`，`fatigue.tickWeek` 才落到 `fatigue`，并扣恢复 10、clamp 0–80。

---

## 3. 可替换数据文件（代表性占位，字段严格对齐总纲）

三个数据文件都是 `file://` 下的 `.js`（不用 `.json`，总纲 §12.1）。字段名对齐总纲，
将来用户替换真实素材时只改数组内容、不改字段结构。

### 3.1 `data/courses.js`（~8 门代表课）

字段（总纲 §3.2 / §3.4）：

```js
{
  id: "math-hard",
  name: "高等数学（硬课）",
  credits: 4,
  hardness: "hard",                 // soft|normal|lab|hard → 每周占段 0.5/1.0/1.5/2.0（§3.2）
  gpaCap: 96,                        // 88/92/90/96（§3.2，P1a 只存不结算）
  meets: [ {day: 1, slot: "morning"}, {day: 3, slot: "midday"} ],  // 课表落点
  teacher: "t_wang",
  rollcallTendency: "high",         // hard/lab 高，soft 低（§3.4，P1a 只存字段不掷 rng）
  // P3 回填：won/lost（抢课胜负）、beansInvested
}
```
代表课覆盖四档硬度各 2 门，早/中/晚课段都有落点，便于人格跑出不同占段量。

### 3.2 `data/locations.js`（校内 20+ / 校外 15+，总纲 §5）

字段：
```js
{
  id: "lib_main",
  name: "图书馆主馆",
  region: "生活区",                 // 6–8 张共用背景的分区名（§5，P1a 只用作分组键）
  campus: "in",                     // in|out
  travelSegmentsFromDorm: 0,        // 从宿舍出发耗时（影响 returnHour 判定）
  openSlots: ["morning","midday","evening_class","golden"],  // 当段开放状态
  unlockedActions: ["study","review"]   // 指向 data/activities 的 id
}
```
**P1a 不配图片**：`region` 只是分组字符串，美术量控制（色块 + 图标 + 名条）留给 P1b/manifest。
清单按总纲 §5 逐条列（校内 1–22、校外 1–15），代表性齐全即可。

### 3.3 `data/activities.js`（行动目录）

固定字段建模（决策 4），字段对齐总纲 §4：
```js
{
  id: "tutor_1",
  name: "家教（1 份）",
  slotType: ["evening_class"],      // 允许投放的段类型；家教占整个晚间时段（§1.2 汇率锚来源）
  location: "student_home",         // 需在 locations 里可达（§5）
  cost: { money: 0, energy: 20 },   // 行动本身扣的精力/钱
  income: 200,                       // 家教 +200/周（§4.4）；无收入行动省略
  fatigueWeek: 5,                    // 计入 weekFatigueAccum 的档位（§4.2 家教1份+5）
  returnHour: 22,                    // 归寝时刻，凌晨线（returnHour≥2）留 P3 事件
  givesPool: "academic"              // academic|external（§7.2 双池，P1a 只打标不抽事件）
}
```
代表行动齐全覆盖：自习 / 刷题、家教（1–3 份）、校内临时工、便利店排班、
宿舍休息、食堂吃饭、奶茶、社团活动、闲逛/校外、跑步。价格用总纲 §4.4 物价表（奶茶15、食堂12、酒店150、快餐20…）。

---

## 4. 经济常数（`js/economy.js` 顶部，全部逐字来自总纲 §4）

```js
SLOT_PRICE      = 200;    // 1 晚间时段 = 200 元（总纲 §1.2 全局汇率锚）
ALLOWANCE       = 2000;   // 生活费 / 月
ALLOWANCE_WEEKS = [1, 5, 9, 13, 17];  // 发放周（总纲 §4.4，学期共 10000）
MEAL_PER_DAY    = 30;     // 餐饮 / 天（= 210/周）
MISC_PER_WEEK   = 35;     // 杂费 / 周
FLEX_PER_WEEK   = 217;    // 弹性日常 / 周
TUTOR_PER_WEEK  = 200;    // 家教 1 份（2 份 +200、3 份 +150，§4.4 递增表）
// 物价表原样进 data/activities 或 economy.PRICES：见 §3.3
```
**校验不变量**：正常月固定+弹性支出 ≈ 462/周 × 4 ≈ 1848–2000，自然结余 ≈ 0（总纲 §4.4 口径修正）。
economy 单测断言：不打工跑满一学期，`money` 应接近 0 或为负（月光），逼出打工需求。

---

## 5. 疲劳模型（`js/fatigue.js`，总纲 §4.2）

- 行动只**累加** `state.weekFatigueAccum += activity.fatigueWeek`（§2.1 跨周前不清零）。
- `tickWeek`：`f = clamp(f + weekFatigueAccum − 10, 0, 80)`，随后 `weekFatigueAccum = 0`。
- 家教份数→每周累加档位：0→0 / 1→5 / 2→12 / 3→30（§4.2 表）。
- **四处生效的修正**（学习 `×(1−f/100)`、好感 `×(1−f/150)`、压力 `×(1+f/200)`、精力上限 `−f/2`）
  在 P1a **只落"精力上限 − f/2"和"学习产出 ×(1−f/100)"** 两处（其余两处依赖关系/压力，留 P3）。
- 降疲劳（完整休息日 −20、回家 −40 等）走"休息类行动"的负 `fatigueWeek`，不特判。

---

## 6. 待还的 P0 技术债（P1a 顺带处理）

| 债 | 处理 | 阶段 |
|---|---|---|
| `main.settle` 是占位计数器 | P1a 主体就是重写它（§2） | **P1a** |
| `ui.js` 硬编码 504 | 改成 `clock.totalSlots()` | **P1a**（顺带） |
| `state.seed` vs 总纲 §12.2 `rngSeed` 字段名不一致 | **暂不动**：P1a 仍不读该字段名；存档在 P2，改名与 save 一起做 | P2 |
| `rng.pick([])` 空数组、`clock.SLOTS` 可变、`clock` 越界 clamp 缺测、state round-trip 恒真那行 | P0 终审记为 P1 可接受的 minor | 视情况 P1a |

---

## 7. 验收（人格测试驱动，总纲 §3.6 / §3.6.1 / §13）

P1a **不用 UI 验收**，用 `tests/` 里的人格 headless 跑测：

### 7.1 三种画像段预算（总纲 §3.6 表，逐行对齐）

在 `tests/personas.test.js` 里定义三个人格策略（返回 `pendingAction` 的函数），各跑一学期：

| 人格 | 上课占用 | 自习/刷题 | 打工 | 休息刚需 | **断言每周真自由** | **学期累计** |
|---|---|---|---|---|---|---|
| 课多 + 学业 | 8 | 9 | 0 | 3 | **8/周** | **144** |
| 课中 + 平衡 | 6 | 5 | 2 | 4 | **11/周** | **198** |
| 课少 + 社交 | 4 | 3 | 1 | 4 | **16/周** | **288** |

段预算 = 28 − 上课（schedule 占）−（自习+打工+休息，由人格投的空闲段数）→ 剩余"真自由"黄金/空闲段。
断言三种人格落在这三档（总纲 §3.6）。

### 7.2 黄金段侵占（总纲 §3.6.1）

- 课多+学业：黄金段被自习/突击侵占 → 有效黄金段 **≈50**
- 课中+平衡：**≈88**
- 课少+社交：**≈113**

P1a 用"人格在黄金段投入自习的比例"复现侵占率（~60%/~30%/~10%），断言有效黄金段落入区间。
（真实"进度缺口 + 疲劳 + 压力 → 被迫侵占"的动态触发在 P2/P3；P1a 先用固定策略人格验证预算算术成立。）

### 7.3 无支配策略（总纲 §13 硬断言的最小前置）

- 三人格各自有明确短板（学业维 vs 黄金段充裕度此消彼长），**无一人格全维度碾压**。
- 经济账：正常月支出≈2000、不打工月光、打工才有余（§4.4）。
> 完整 5 人格 × 五维分布 + 情报命中率断言在 P3/P4；P1a 只保证**预算与经济这套算术在数值上自洽**，
> 为后续断言提供可信的底层账。

### 7.4 单测覆盖（延续 P0 的 `vm` + `node:assert`，无框架）

- `schedule.test.js`：给定选课集合 → 占段集合正确；golden 恒不占；硬度→段数（0.5 累加用半段计数或 2 段/4 天表达）。
- `economy.test.js`：tickDay/tickWeek 扣费；发放周 +2000；月光不变量。
- `fatigue.test.js`：累加→clamp→清零；家教份数档位；精力上限 −f/2 生效。
- `activities.test.js`：固定字段读取；时段类型/地点校验；income 进 money。
- `map.test.js`：可达性、耗时、当段开放、地点→行动清单。
- `main.test.js`：P0 的 504 段 runHeadless 仍绿（回归）+ 三人格段预算验收。

---

## 8. 与总纲的一致性检查清单（写实现计划前逐条核对）

- [ ] 1 段 = 半天块，一天四段（早/中/晚课/黄金），周 28 段，学期 504 段，黄金 126 段（总纲 §2）
- [ ] 黄金段不排课、纯社交（§2.1）→ schedule 对 golden 恒不占
- [ ] 课程成本按硬度非门数，0.5/1.0/1.5/2.0（§3.2）
- [ ] 学分窗口 15–30 → 每周上课 4–8 段、课程量差 ≤2 倍（§3.2）
- [ ] 绩点只来自自习投入非选课量（§3.2，P1a 存 gpaCap 不结算）
- [ ] 汇率锚 1 晚间时段 = 200 元（§1.2）
- [ ] 生活费 2000/月，第 1/5/9/13/17 周发放（§4.4）
- [ ] 自动扣费：餐饮30/天、杂费35/周、弹性217/周，合计≈462/周，结余≈0（§4.4）
- [ ] 疲劳按周结算，档位 0/5/12/30，恢复10，clamp 0–80（§4.2）
- [ ] 内容文件为 `.js` 非 `.json`；无 module/fetch/npm/TS（§12.1）
- [ ] 模块名对齐 §12.3（schedule/map/activities/economy/fatigue）
