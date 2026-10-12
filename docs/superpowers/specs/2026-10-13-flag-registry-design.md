# flag 注册表 mini-spec（规范五条 · #3 · 2026-10-13）

依据：`docs/DEEP_RESEARCH_同类游戏开发逻辑规范.md` §2/§6（Yarn `<<declare>>` 类型锁定 + 声明表 [9]；
§6 建议①「建 flag 注册表」、②「谁 set 谁消费 / 只读不写、只写不读」对账）。
边界=**中风险·只声明不强制**：本波**不做运行时强制**，写方校验留 P5。

- **产物**：`data/flags.js` → `Game.data.flagRegistry = { entries:[{key,writer,reader,note}…],
  patterns:[{prefix,writer,reader,note}…] }`。每条一行注释（写方=哪个事件/引擎文件置位；
  读方=哪个 `when.flags`/引擎闸消费；语义=这个痕迹代表什么）。
- **收录口径**：`state.flags` 的**布尔痕迹键**全量。含 data 侧 176 个 `flag`/`setFlag` 字面量写入键
  + 30 个 `when.flags` 读取键（读集 ⊆ 写集，checker `missing-flag-ref` 已保证）；
  动态命名族走 `patterns`（`keyevt_<npcId>_<stage>` 见 `js/social.js:40`、
  `broke_promise_<npc>` 见 `js/appointments.js:83`、`ident_*`/`candid_*` 见 `js/endings.js:44`）。
  **不收录**：`state.consumedEvents`/`recentEvents`（事件消费表，不是 flag）。
  `state.flags.ui`（`js/ui.js:66` 的设置面）**收录为一条 entry**，note 显式标注其值形是
  `{speed}` 对象而非布尔痕迹——它是注册表里唯一的异质键，P5 写方校验须按值形分支处理。
- **命名**：挂 `flagRegistry` 而非 `flags`，避开与 `state.flags` 撞名（`Game.data` 是内容命名空间）。
- **测试** `tests/flags-registry.test.js`：① 全部事件数据装载后，`when.flags`（ev 面 + choice 面，
  含 `!` 取反剥前缀）读到的每个键 ∈ `entries` ∪ `patterns` 前缀；② 注册表键零重复（entries 内、
  patterns 内、两者交叉前缀冲突）；③ 每条 entry 四字段齐备且 note 非空（注册表自身不沦为空壳）；
  ④ 引擎源码正则：`js/` 里 `state.flags['…']` 字面量写点、`indexOf('ident_')`/`'candid_'`/
  `KEYEVT_PREFIX` 动态族前缀全部在 patterns 内有对应声明。**只读断言，不改引擎行为**。
- **index.html 不接线**：注册表本波无运行期消费方，加 `<script>` 只会与并行美工/UI 波撞文件；
  装载面由测试与工具直取（P5 若要运行时强制再一次性接线）。
