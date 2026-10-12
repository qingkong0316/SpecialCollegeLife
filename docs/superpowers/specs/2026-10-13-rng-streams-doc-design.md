# RNG 流命名入档 mini-spec（规范五条 · #1 · 2026-10-13）

依据：`docs/DEEP_RESEARCH_同类游戏开发逻辑规范.md` §4（StS 单 seed 多命名流 + 独立 counter [20]）。
用户 2026-10-13 拍板采纳，边界=**低风险·只入档不改调用点**。

- **做什么**：新建 `docs/rng-streams.md`，把现状盘点成表——① 种子模型（单一 `state.seed` +
  单一共享 `state.rngCounter`，流=`create((seed+rngCounter)>>>0)`，即 seed+offset 语义）；
  ② 四个合法抽样入口逐条命名（enrollPoolRng/enrollSettleRng/examJitterRng/ambientPickRng），
  标 文件:行、每次调用 next() 次数、counter 增量、消费面；③ 非 counter 派生流（intel 出没表
  `derivedSeed`，零烧）与种子入口（ui `Date.now`、balance.js 独立 LCG）单列；④ 匿名裸用清单
  （`G.rng.create((state.seed + state.rngCounter) >>> 0)` 散落三处 vs `events.js:67 seedRng`
  唯一具名 helper）；⑤ 相关性风险注记（同 counter 不同消费者首值相同）。
- **不做什么**：不改任何调用点、不给 `js/rng.js` 加 API、不新增 counter、不接测试。
  命名流/独立 counter 的工程化属 P5（与 persistent 层拆分同波，见
  `2026-10-13-persistent-layer-design.md`）。
- 验收：文档在场且表内每行可回溯到源码行号；`node tests/run.js` 总数不减。
