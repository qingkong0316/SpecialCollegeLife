# RNG 流清单（rng streams）— 现状入档

> 出处：`docs/DEEP_RESEARCH_同类游戏开发逻辑规范.md` §4（Slay the Spire 单 seed → 多条**命名流** +
> 独立 counter [20]）；mini-spec `docs/superpowers/specs/2026-10-13-rng-streams-doc-design.md`。
> 本文件是**盘点文档**，不是规范强制面：不改调用点、不加 API、不接测试。
> 行号基准：分支 `feat/p3c-night`，2026-10-13。

## 1. 种子模型：单 seed + 单 counter 的 seed+offset 语义

- 唯一的 seed 载体：`state.seed`（`js/state.js:8`，`createInitialState(seed)` 做 `>>> 0`）。
- 唯一的抽样预算载体：`state.rngCounter`（`js/state.js:39`，随存档序列化，byte-stable 契约）。
- 流的构造式**全仓只有一种**：`G.rng.create((state.seed + state.rngCounter) >>> 0)` ——
  即「第 N 次抽样 = 以 seed+N 为种子的全新 mulberry32 序列」。每次抽样**新建**生成器，
  入口内多次 `next()` 共享该序列，出口 `rngCounter++` 恰一次（`js/enrollment.js:2` 明文纪律）。
- 底层生成器：`js/rng.js:4 mulberry32`；`js/rng.js:12 create(seed)` 暴露
  `{seed, next, int, chance, pick}` 四面。
  **消费实况**：引擎四入口只用 `next()`（`int/chance/pick` 面仅 `tests/rng.test.js` 消费，
  `js/` 内零调用点——若未来要用，须先在本表登记入口，不得就地裸用）。

与 StS 结构的差别（重要，勿误读为已达标）：StS 是**每条流独立 counter**；本项目是**全流共享一个
counter**。因此同一计数值被哪个消费者抽走，取决于历史抽样次序——这是 StS 逆向文所说的
「流间调用次数耦合」形态（[20] 相关性漏洞的工程对应物）。现状之所以安全：
① 每个入口抽完即 `rngCounter++`，任何两次抽样不会落在同一计数值（不会产生两条逐字节相同序列）；
② 同 seed 复放由 E2E 逐字节钉死。**残留风险**：计数器值 N 的首个 `next()` 输出与消费者身份无关，
所以「在 N 抽 ambient」与「在 N 抽考试微扰」会取到同一个 r——平衡分析时不可把两者当独立样本。

## 2. 四入口表（rngCounter 消费面，铁律 = 恰四个）

| # | 流名（本档命名） | 入口函数 | create 位 | counter++ 位 | 单次调用 next() 次数 | 消费面 / 语义 |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `enrollPoolRng` | `js/enrollment.js pool(state)` | `:28` 裸用 | `:47` | 变长：3 支 Fisher-Yates（star / soft / rest），≈ 2×(池切片长度) 次 | 抢课池抽样与池内排序；结果缓存进 `state.enrollPool`（`D-P3a-2` 复放依赖），二次调用命中缓存即**零抽** |
| 2 | `enrollSettleRng` | `js/enrollment.js settle(state, bets)` | `:64` 裸用 | `:73` | 变长：每门已投注课 1 次（`POPULARITY_LINES` 档内取线） | 中签线抽取——整单校验失败时**不进入**该支，故坏投注零烧 rng |
| 3 | `examJitterRng` | `js/exams.js settleExam(state, ev)` | `:83` 裸用 | `:84` | 恰 1 次（`jitter = round(r×2×EXAM_JITTER) − EXAM_JITTER`） | 出分微扰 ±3；phase 冻结（mid 盖 mid / final 覆盖）命中即 return，**零抽** |
| 4 | `ambientPickRng` | `js/events.js ambientPick(state, slot, list)` | 经唯一具名 helper `:67 seedRng` | `:99` | 恰 1 次（`r = seedRng(state)() * total`） | ambient 加权抽样；`main/scripted/npc` 三层走 `firstTier` 数组序，**不烧 rng** |

四入口之外的 `js/` 全量抽样点：无。零抽样纪律在源码注释里显式声明的模块——
`js/endings.js:2`（dims/resolve 零 seedRng 零 rngCounter）、`js/social.js:2`（阶段推进确定论）、
`js/enrollment.js:110`（窗口/学分判定零抽样）、`js/exams.js:98`（settleFromPhase 只是驱动器）。

## 3. 非 counter 流（派生种子，不落 state、不烧预算）

| 流名 | 位点 | 种子式 | next() 次数 | 语义 |
| --- | --- | --- | --- | --- |
| `npcScheduleRng` | `js/intel.js:100`（`whereAt`） | `derivedSeed(state.seed, week, day, slot, npcIndex)`（`js/intel.js:74`，整型混合派生） | 恰 1 次 | NPC 出没表加权选格。**同格同 seed 恒等** ⇒ 玩家可见的「世界真相」随日历确定，与抽事件解耦；刻意不占四入口名额（`js/intel.js:6` 明文） |

`intel.derivedSeed` 随面导出（`js/intel.js:119`），供测试复算，不作第 5 个 counter 入口。

## 4. 种子入口（seed 从哪来）

| 位点 | 表达式 | 说明 |
| --- | --- | --- |
| `js/ui.js:65` | `createInitialState(opts.seed != null ? opts.seed : Date.now())` | 浏览器新局默认时钟播种；`Date.now` 只作**种子入口**，不在抽样路径（`js/ui.js:63` 注释、`tests/main.test.js` 面） |
| `tools/balance.js:42` | `lcg(seed)`（工具域自建 LCG） | 蒙特卡洛在**工具域**选选项，不碰 `state.rngCounter`（`tools/balance.js:4`）；因此工具选路变化不影响引擎复放基线 |
| `tests/ui-smoke.test.js`（`mountUI({ seed: N })`） | 假 DOM 注入定值 seed | UI 面测试走显式 seed，`Date.now` 分支在 vm 下被绕开 |

`Math.random` 全仓零出现（`js/`、`data/`、`tools/`、`tests/` 皆 0；仅 `tests/save.test.js:117`、
`tests/tutorial.test.js:83` 作为**源码级禁令正则**出现）。

## 5. 匿名裸用清单（入档即可，本波不改调用点）

散落式 `G.rng.create((state.seed + state.rngCounter) >>> 0)`（无 helper、逐处重写表达式）：

- `js/enrollment.js:28`（`pool`）
- `js/enrollment.js:64`（`settle`）
- `js/exams.js:83`（`settleExam`）

具名 helper 仅一处：`js/events.js:67 seedRng(state)`，只有 `ambientPick`（`:98`）经它。

> P5 候选（**不在本波**）：把 `seedRng` 提为 `js/rng.js` 面上的 `stream(state, name)`，
> 让四处共用一个具名入口并把「流名 → 独立 counter」写进 save（与
> `2026-10-13-persistent-layer-design.md` 的 counter 面同波做）；届时 checker 应加静态规则
> 「`js/` 中出现 `Math.random` 或非注册抽样点即报错」（调研 §4 建议②，本项目等价物）。
