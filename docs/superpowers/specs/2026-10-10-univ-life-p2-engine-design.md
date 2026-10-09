# P2 引擎层设计文档（rules / effects / events / save / checker）

> 依据总纲 `2026-10-08-univ-life-text-adventure-design.md` §6/§12.3/§13.2/§14 P2 行。
> 自动执行授权下的自拍裁定见文末「口径变更记录」，用户回来可否决。
> 分支：`feat/p2-engine`（stacked，base = `feat/p1b-presentation`，PR 目标 #7）。

## 1. 目标与验收（总纲 §14 P2 行 + 计划 R-D）

交付 `js/rules.js`、`js/effects.js`、`js/events.js`、`js/save.js`、`js/checker.js` + `tools/checker.html`，并把 P1b 的 `scenes` 桩换成真引擎而 **UI 与 e2e 测试零改动**。

验收（全部机器可测）：
1. checker 对当前全部引用校验零错；对故意缺 `reply` 的 fixture 事件报「缺 reply」。
2. checker 能输出「事件 X 为什么没触发」逐条件解释。
3. save round-trip：save→load 后状态 deep-equal（测试侧 JSON 化比较）。
4. 10 条脚本事件在真引擎下仍走通：`tests/events-e2e.test.js` **断言面一字不改**，允许机械修改其 loadGame 载入清单（追加 rules/effects/events 等新模块；裁定 D-P2-13，同步适用于 scenes.test 与 ui-smoke 的载入清单）。
5. P0 504 段回归、personas、ui-smoke 全绿；全套 ≥137/0。
6. 同 seed 同操作序列两次跑出逐位一致的状态（种子 RNG 决定论扩展到事件抽取）。

## 2. 非目标（明确推到 P3）

- npcs/intel/social/romance/exam/endings/registration 七个引擎模块。
- `addAffection/revealNpc` 的 NPC 语义（阶段推进、出没表）——P2 只把它们落成 `npcRelations` 上的通用 JSON 写入。
- 三层事件中的 npc 层「好感门槛链推进」逻辑——P2 只实现 `when.npc` 条件求值与抽取通道，链内容属 P3。
- A 档主线与可攻略内容量产。W-事件草稿池（PR #4）保持 draft 不接入。

## 3. 模块契约

### 3.1 `js/rules.js` — when 条件求值（§6.2：不做表达式求值器）

`Game.rules.eval(when, state, slotName) → { ok, reasons: [string] }`
（reasons 逐条供 checker 解释「为什么没触发」）。
（终审勘注：实际实现名 `Game.rules.evalWhen`，历史文本以代码为准。）

支持的 `when` 字段（白名单，未知字段 → ok:false + reason，checker 报 warning）：

| 字段 | 形态 | 语义 |
|---|---|---|
| `week` | `[a,b]` | `a ≤ state.week ≤ b` |
| `slot` | `["golden",…]` | 当前 slotName ∈ 集合 |
| `location` | `"tea_street"` 或数组 | `state.location` ∈ 集合 |
| `attrs` | `{ stress: ">=3" }` | 读 `state.attrs`/`state.resources` 扁平并查（stress/fatigue/money/energy），仅支持 `>=` `<=` `<` `>` `==` 整数比较 |
| `flags` | `{ key: true }` / `{ "!key": true }` | 存在性；`!` 前缀=必须不存在 |
| `npc` | `{ id: { affection: ">=30" } }` | 读 `state.npcRelations[id].affection ?? 0` |
| `returnHour` | `">=2"` | 读 `state.lastReturnHour`（数值小时，0–4=凌晨段标记；缺省 −1） |
| `once` | true | 由 events 层处理消费，rules 忽略 |
| `weight` | 数值 | 由 events 层处理，rules 忽略 |

运算符解析只用一个 15 行的受控正则 `^(>=|<=|<|>|==)(-?\d+)$`，无 eval/Function。

### 3.2 `js/effects.js` — 原子效果（§6.2 全集）

`Game.effects.apply(state, atoms) → void`；原子与 P1b scenes 三原子向后兼容（addResource/addStress/flag 的既有语义逐字保持，含夹逼：money 下限 0、energy 夹 [0, energyCap]、fatigue 不设上限（口径同 P1a，见 D-P2-4）、stress 夹 [0,100]）。

新增原子（写入均为纯 JSON）：

| 原子 | 语义 |
|---|---|
| `addAttr: [key, d]` / `setAttr: [key, v]` | `state.attrs[key]`，夹 [0,10]（五维基数，D-P2-5） |
| `addAffection: [npcId, d]` | `npcRelations[npcId] = {affection: clamp(0,100, old+d), stage: old.stage ?? 0}`，不动 stage（P3 归 npcs） |
| `setFlag: key` | `flags[key]=true`（同旧 `flag` 原子，旧名保留为别名） |
| `queueEvent: id` | `state.eventQueue.push(id)`（跨事件跳转唯一通道，§6.2） |
| `revealNpc: id` | `npcRelations[id].met = true` |
| `endGame: reason` | `state.ended = true; state.endReason = reason`（P2 只置位；结局计算归 P3） |
| `jumpTo` | **不实现**为引擎原子——它是事件内部节点图指针，由 events.pick 返回的 scene 结构消化（D-P2-6） |

未知原子名 → throw（同 P1b 语义，checker 也会提前报出）。

### 3.3 `js/events.js` — 三层抽取（§6.1）

`Game.events`：
- `pool()` → 全事件数组（合并 `Game.data.scripted` 与 `Game.data.eventsMain`、`Game.data.ambient`，读法同 scenes 的惰性 getter，向后兼容热替换测试）。
- `pickFor(state, slotName) → ev | null`，优先级 **main > npc > ambient（加权随机）**：
  1. `state.eventQueue` 头部若有且 rules 过 → 直接返回（queueEvent 兑现）。
  2. main 层：`when` 过 + 未消费 → 返回（周节点强制由数据 `when.week` 精确区间表达，「到周必发」= content 侧写法，引擎不特殊处理）。
  3. npc 层：`when.npc` 由 rules 求值，通道存在即绿。
  4. ambient 层：对全部 rules 通过的候选做**加权抽样**：权重 = `weight × 倾斜因子`；倾斜因子（D-P2-7）：`state.examWindow`（P2 恒 0，字段与读路径先立，exam 模块 P3 接线）下 study 源 ×2、leisure 源 ×0.5；`source` 双池分路：读 `state.weekAcademicLoad`（events 在 `tickWeek` 时按上周 history 的 class/study 占比置 0..1），同质池（source:"academic"）权重 ×(1+load)、异质池 ×(1−0.5·load)——课多事件变**同质**不变多（§6.1/§7.2）。
- ambient 治理（§6.1 硬数字进 `config`）：`AMBIENT_WEEK_CAP: 6`、`SLOT_EVENT_MAX: 1`（本段已有任何事件即不再抽 ambient——pickFor 每段只被调一次天然满足，测试钉住）、`AMBIENT_COOLDOWN: 8`（`state.recentEvents` 环形 ≤8，冷却期内同 id 不再抽）、不重复 = ambient 一律 once 语义消费（进 `consumedEvents`）。
  （终审勘注：常数已随修复波进 `data/config.js`；"每段只被调一次"从调用方约定升格为引擎闸——`SLOT_EVENT_MAX=1` 时 pickFor 同段幂等复返，见 D-P2-21。）
- `onSettle(state, log)` / `onWeekEnd(state)`：维护 `recentEvents`、`weekAmbientCount`、`weekAcademicLoad`；由 main.step 在结算后调用（新增挂点，P0 回归不许坏：无事件数据时行为恒等）。
  （终审勘注：实际签名 `onSettle(state, log, ev)`——第三参为待治理事件对象，非 ambient 层首行直接返回；`onSettle(state, log)` 为历史文本，以代码为准。）
- 抽取必须走 `Game.rng` 种子序列：`state.rngCounter` 持久进 state（D-P2-8），load 后续接可复现。

### 3.4 `js/scenes.js` — 改造为薄委托（UI 零改动）

保留四个导出名与既有语义，内部委托：`pick` → `events.pickFor`（脚本事件的 where 匹配并入 rules：给 scripted 每条补 `layer:"scripted"` 与其 where 原样兼容，或 events 内置识别旧 `where` 字段——**裁定 D-P2-9：给 10 条数据补 `when` 字段（等价改写），events 只认新 schema**，旧 `where` 字段随 checker warning 清除）；`applyChoice` → reply 校验 + `effects.apply` + consume（once→consumedEvents；always→dialogue.markRead）。`applyEffects`/`consume` 导出保留（e2e 之外无引用则删多余，从简）。

### 3.5 `js/save.js`

- 键：`'ucls:save:v1'`（版本进键名 + JSON 内 `version` 双保险）。
- `save(state)`：`JSON.stringify({version:1, savedAt:Date.now?…})`——**D-P2-10：不写时钟**（可测试性>元数据，测试要求 byte-stable），localStorage 缺席（vm）时抛 `Game.save.unavailable` 标记的软失败返回 false。
- `load()` → state | null；`has()`；`clear()`。校验 `version` 不符 → null（未来迁移钩子位）。
- 接线：main.step 在 `crossedWeek` 后自动 `save(state)`（浏览器侧）；测试注入 fake localStorage 对象断言 round-trip + 版本拒绝 + 决定论（save→load→继续跑 20 段与不中断跑逐位一致）。
- UI（P2 不加新屏）：仅 ui.dev 抽屉里加两枚按钮 存档/读档（最小接入，读档后 `render()`）。

### 3.6 `js/checker.js` + `tools/checker.html`

引擎侧可测核心（vm 跑）：
- `checkRefs(dataBundles, world) → errors[]`：事件 id 唯一；`when.location` ∈ locations；`scene.bg/portrait/reply.portrait` 走 `assets/manifest.js` 键存在性（manifest 缺席则跳过——本分支没有 W-美术时仍可跑）；`queueEvent`/引用型 flag 的 id 存在；`source` ∈ {academic, external, none}；`when.slot` ∈ SLOTS 命名。
  （终审勘注：实际实现名/签名 `Game.checker.checkAll(events, world) → errors[]`，reply 硬约束折进同函数 missing-reply code，历史文本以代码为准。终审 I2 落地口径：scene.portrait 与 bg/reply.portrait 同款 manifest 检查，裁定并入 manifest-gap；`when.attrs` 键白名单 = {stress}∪ATTR_KEYS 五维，违例复用 bad-attr-key（拼错键运行期走 numOf→undefined 永不满足且零报错的静默失效）；"引用型 flag 的 id 存在"裁定为——when.flags（含 `!` 取反按裸名）引用必须 ∈ 传入池全部事件 effects 原子的 flag/setFlag 写入名集合，违例新增 code `missing-flag-ref`。error code 集共十四种，见 checker.js 头注释。）
- `checkReply(ev) → errors[]`：每 choice 必有 `reply.lines` 2–5 行（硬约束 §6.2）。
- `explain(ev, state, slotName) → reasons[]`：rules.eval 的 reasons 直出（「为什么没触发」）。
  （终审 Minor6/I1 增注：缺顶层 when 的事件在头部补一条"该事件缺顶层 when，引擎不抽"，与 events.eligible R-P2-4b 抽取闸对齐，消除空 reasons 错位；另交付 `explainAll(events, state, slotName) → [{id, reasons[]}]`，逐条 reason 翻译为"中文头 + 原文回显"——中文翻译全在引擎侧，tools/checker.html 壳只 map+渲染，spec §3.6 三项结果自此齐面。）
- 结局分布模拟器（§13.2-3）**推 P3/P4**（需要五维与结局引擎；P2 只留 TODO 注释在 checker.js 顶部，记入 D-P2-11）。
- `tools/checker.html`：纯静态壳——载入全部 data+js，把三项结果渲染成中文列表；无逻辑（逻辑全在 js/checker.js，保证可测）。file:// 双击可用。

## 4. 数据与接线变更

- `data/config.js` += `AMBIENT_WEEK_CAP/SLOT_EVENT_MAX/AMBIENT_COOLDOWN/ATTR_CAP:[0,10]/AFFECTION_CAP:[0,100]`。
  （终审 I4 补注：SLOT_EVENT_MAX:1 已随唯一修复波落地并被 events.pickFor 同段闸消费；`js/state.js` 初始态另补纯 JSON 字符串标记 `lastEventSeg`（'w-d-slot|id'，D-P2-21）。）
- `data/events/scripted.js`：10 条补 `layer:"scripted"` + `when`（等价现 `where`）；checker 全绿是验收 1 的一部分。
- `data/events/main.js`、`data/events/ambient.js`：P2 只放**测试 fixture 级**各 1–2 条占位（A 档内容属 P3/P4），文件进 index.html 载入链。
- `index.html`：rules/effects/events/save/checker 按依赖插队（rules→effects→events→scenes 之后、main 之前）；`js/state.js` 初始态 += `eventQueue, recentEvents, weekAmbientCount, weekAcademicLoad, rngCounter, lastReturnHour`（全纯 JSON；老测试 JSON round-trip 断言自动兼容）。
- `js/activities.js.resolve`：置 `state.lastReturnHour = activity.returnHour`（§9 夜归钩子最小化，D-P2-12）。

## 5. 测试策略（新增 ≈35–45 条）

rules：每字段各 1 正反例 + 未知字段 warning + 运算符拒绝注入（`">= 2 || eval"` → 不 ok）。
effects：新原子各 1 + 夹逼 + 旧三原子回归（从 scenes.test 迁移不删）。
events：优先级链（queue>main>npc>ambient）、ambient 上限/冷却/不重复、倾斜因子单调性（load↑ → academic 源权重占比↑）、双池分路单调、同 seed 决定论。
scenes 委托：e2e 28 条一字不改全绿（验收 4 的强断言面）。
save：round-trip/版本/fake 存储/续跑决定论/软失败。
checker：缺 reply fixture 报错、坏引用 fixture 逐类报错、explain 文本含条件名与实际值、当前 10 事件零错。
回归：P0 504、headless 1684、personas、ui-smoke、无事件数据时恒等（engine 挂点空转不烧 rng）。

## 6. 口径变更记录（P2，自拍裁定，可被用户否决）

- **D-P2-1** rules 白名单求值不做表达式引擎（总纲明文），未知字段 fail-safe 不触发 + checker warning。
- **D-P2-2** queueEvent 是唯一跨事件跳转；jumpTo 不作引擎原子（scene 内部指针由 events 消化）。
- **D-P2-3** events 只认新 `when` schema；scripted 10 条等价改写补 `when`，旧 `where` 删除。
- **D-P2-4** fatigue 不设上限沿用 P1a 口径（FATIGUE_CAP 只在恢复/展示侧）；如用户要 0–80 硬夹，改动面=effects 一行+测试两处。
- **D-P2-5** 五维 attrs 值域 [0,10]：总纲 §11 只定五维名字未定刻度，取最窄可用占位，P3 结局计算前可再裁。
- **D-P2-6** endGame 只置位不算结局；五维/特征匹配明确属 P3（§14 表 P2 行不含结局）。
- **D-P2-7** 权重倾斜的 examWindow 因子字段先立、恒 0，P3 exam 模块接数据源——避免 P2 依赖 exam。
- **D-P2-8** rngCounter 进 state：决定论跨 save/load 成立（验收 6 的前提）。
- **D-P2-9** 10 条 scripted 补 `layer+when` 改写（`where` 字段暂留作 e2e 数据锚点，P3 清）；schema 测试同步改；e2e/ui 断言面零改动。
- **D-P2-10** 存档不写时钟，byte-stable 可测优先。
- **D-P2-11** 结局分布模拟器推后（§13.2 第 3 项），P2 的 checker 只交付前两项 + W-模拟器已交付的批量人格雏形并存。
- **D-P2-12** lastReturnHour 只做记录+条件求值通道；锁门/外宿结算链属 P3。
- **D-P2-13** scenes 委托不设旧路 fallback：旧 where 匹配器删除，测试载入清单机械追加新模块（断言不动），保证"真引擎下走通"是硬事实。
- **D-P2-14**（Task 4 注记，修复环 I1）events.eligible 加防御闸 R-P2-4b：缺顶层 `when` 的事件一律不入选——rules.evalWhen 对 falsy when 恒 ok，现网 scripted（条件藏 `where`）接线后会每段恒合格并堵死 main/scripted 通道；pickFor 队列兑现不经 eligible（D-P2 队列=已解锁语义不变），死 'queued' 分支删除（归因订正：该删除由 Task 5 R-P2-5a ④ 落地，非 Task 4 本环）。
- **D-P2-15**（Task 5 收敛）ambient 抽样公式 `r = seedRng(state)() * total`（计划样板未乘 total 与自身"weight 9:1 期望约 90% 命中"测试断言矛盾，按"公式服务测试契约"收敛）；seedRng=`create((seed+rngCounter)>>>0)` 单次抽样后 rngCounter++，非 ambient 通道零烧 rng。
- **D-P2-16**（Task 8 收敛）R-P2-8a 周初必发的注入挂点=step 尾每步调 `events.seedMainline`（非 onWeekEnd——week1 开局不经 crossedWeek，onWeekEnd 挂点在时序上覆盖不了 mn-001 的 week1 窗）；seed 只排队、不抽取、不烧 rng（step 不自动抽事件，兑任由调用方 pickFor 队列支驱动）；防重=consumedEvents+eventQueue 成员资格双闸，数据驱动不硬编码 id。集成面钉测见 `tests/p2-integration.test.js` 第 1 条。
- **D-P2-17**（Task 10 清理/扩容）checker error code 集由固定八种扩为 13 种 + `once-mismatch` warning（历次审查移交硬验收的授权累加）；knownSlots 从 `G.clock.SLOTS` 派生（硬编码表降级为 clock 缺席兜底）、ATTR_KEYS 单源 `G.effects.ATTR_KEYS`；checker.js 不进 index.html 引擎清单，由 `tools/checker.html` 壳侧装载（主游戏零 checker 依赖）。
- **D-P2-18**（Task 11 修复环 L1）manifest-gap 的 bg 键命名对齐留 P3：mn-001 `scene.bg:'dorm'`（裸地点 id）与 W-美术分支 manifest 的 `bg-` 前缀键（`bg-dorm` 系）命名不一，W-美术合流时统一命名；届时的先红落在 checker.test，属既有账（数据面命名遗留，task-11-report §6 已预记），不属引擎面，不为对齐预改 checker/事件数据。
- **D-P2-19**（Task 11 修复环 L2）checker 返回值裁定：`checkAll` 返回的 errors 数组上挂 `warnings` 属性（`errors.warnings = [...]`）是 P2 同时满足 brief Produces 契约（消费面 `.map(e=>e.code)`、JSON 往返后 `deepStrictEqual []`——数组的非索引属性在 JSON 序列化中自然脱落，不污染 error 判定面）与 warning 面（once-mismatch 需可见）的唯一解；出现 warning 需序列化传输的需求时再迁 `{errors, warnings}` 出参式，不在 P2 预迁。
- **D-P2-20**（Task 11 修复环 L3）missing-field 的 weight 必填限 ambient 池：weight 的唯一运行期消费面是 `events.ambientPick` 加权抽样；main/scripted 顶层 weight 无运行期消费（firstTier 通道不抽样），必填项跟消费面走——无消费面不立账，否则 checker 对现网 main/scripted 报出引擎自身不使用的字段缺口。
- **D-P2-21**（整枝终审 I4）同段闸语义 = pickFor 同段幂等复返：总纲 §6.1"一段最多一发"落为引擎闸——config `SLOT_EVENT_MAX: 1`；state 记纯 JSON 字符串标记 `lastEventSeg = 'w-d-slot|id'`（week/day/slot 全同即同段）；同段重复调 pickFor **幂等复返首抽事件**，不二次烧 rng、不再出队（闸在队列兑现之前）；破闸两路：① clock 推进使段标识自然变化（比较标记即可，无需 clock 侧改动），② 标记内 id 已进 `consumedEvents`（"结算后同段即时复抽"的既有消费链语义保留）。闸在引擎 `events.pickFor` 侧，不进 UI 自动抽事件呈现路径（ui.js 零改动）；`SLOT_EVENT_MAX` 非 1 时闸停用（段内第 n 发的泛化属 P3+）。既有测试适配：events.test 两条单 state 连验通道的用例与 events-ambient run() 连抽循环各加一行 `s.lastEventSeg=''` 破闸（手动等效 clock 推进，断言面不动）；冻结面（scenes.test/events-e2e）实测零改全绿。新钉三条见 events.test（同段幂等+rngCounter 不变、跨段复抽、消费释放）。
- **D-P2-22**（整枝终审遗留）读档 merge 的 `createInitialState` 缺省面防御留 P3：ui 读档现为"清空活体 + 原样灌入存档键"，手造/残档若缺 `eventQueue`、`attrs.stress`、`lastEventSeg` 等引擎字段，运行期依赖各处守卫（flags 已有兜底，其余没有）；P3 把 load 收敛为"createInitialState 缺省面 merge + 存档覆盖"的事务式灌入，不在 P2 预做。
- PR 编号：P2 = GitHub **#7**（base=feat/p1b-presentation，stacked；#5 P1b、#6 W-美术、#4 W-事件、#2/#1 已占用）。合并一律等人。
