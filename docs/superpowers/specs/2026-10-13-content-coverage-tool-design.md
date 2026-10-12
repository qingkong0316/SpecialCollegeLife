# 内容覆盖率工具 mini-spec（规范五条 · #2 · 2026-10-13）

依据：`docs/DEEP_RESEARCH_同类游戏开发逻辑规范.md` §8（Naninovel 逐文件指令覆盖率 + 未测行报告 [14]）
与 §10（Ren'Py lint「即使本地触发不了也要修」+ 统计报表 [5]）。边界=**低风险·新建工具，不接测试**。

- **产物**：`tools/coverage.js`，`node tools/coverage.js` 直接跑（沿用 `tools/balance.js` 的
  `require('../tests/harness')` vm 装载惯例，零新依赖）；`--json` 出机器可读面。
- **输入面**：`data/events/*.js` 四桶经 `Game.events.pool()` 归一后的全部事件 id × 其 `when`
  （`where` 只作对照不判死，scripted 双位形现状）× `data/locations.js`（openSlots）×
  `Game.clock.SLOTS` × `Game.state.createInitialState()` 作 `rules.evalWhen` 的伪 state。
- **判定分级**：
  ① *硬死*（引擎闸证明永不可抽）——缺顶层 `when`（`events.eligible` R-P2-4b）、`layer` 不在
  `{main,scripted,npc,ambient}`、`when.location` 含未知地点 id、`when.slot` 含未知段名、
  空数组位形（`rules.inSet` 恒假）、`when.week` 与 `[1,18]` 无交集、`when` 含 `rules.KNOWN`
  白名单外字段（reason 非空即拦）、ambient `weight:0`（加权循环取不到）、`when.flags` 键全仓无写方、
  `when.npc` 指向既不在 `data/npcs.js` 又无任何 `addAffection/revealNpc` 写面的 id。
  ② *软风险*——`when.location × when.slot` 交叉全落在该地点 `openSlots` 之外（UI 移动闸
  `map.isReachable` 不可达，只能靠上一段滞留带过去）、flag 写方本身已判死（传递性，迭代到不动点）。
- **输出**：死事件清单（id + code + 证据）、地点×时段覆盖矩阵（可达格 / 空格 / 闭格三态）、
  从未被任何事件点名的地点清单、池统计（事件数/层分布/flag 读写面计数）。
- **不做什么**：不接 `tests/run.js`（工具失败不改测试色）、不改 checker.js（新增 code 会撞并行波）、
  不改任何事件数据。首跑发现的死条目由内容波次处置。
