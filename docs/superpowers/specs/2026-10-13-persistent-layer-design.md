# persistent 层拆分 mini-spec（规范五条 · #5 · 2026-10-13）——**只设计不实现**

依据：`docs/DEEP_RESEARCH_同类游戏开发逻辑规范.md` §5 [3][6][15][17]（Ren'Py persistent 与存档分家、
字段级合并；SugarCube `Config.saves.version`；OpenTTD `version_from/to`）。
用户 2026-10-13 拍板：**本条只出设计稿，实现排期 P5**——理由：存档面变更必须配合真实 playtest
（读档兼容只有拿真旧档试才有效，夜间无人玩测）。

## 0. 与既有口径的对齐（先划死边界）

- **不复活「多周目叙事互文」**：`docs/2026-10-10-项目状态与待办.md:68` 记明用户 2026-10-12 明确否决
  「重开学期继承上一轮关系/信息」的叙事层互文。本设计的动机是**存档 schema 稳定性 + 成就/结局解锁面 +
  设置项解耦**，不是把被否决的互文从引擎侧偷渡回来。§2 拆分表因此对五个字段**逐个给结论**，
  其中三个判「留在局内域」，见该表「拍板项」列。
- 设计稿 §74 的公开口径支持 persistent：「第一次玩大概率拿不到想要的结局，这就是重开的理由」——
  重开动力需要一块**不随档作废**的解锁/成就面来承载（哪些结局见过、哪个 NPC 到过哪阶段）。
- 现成先例：`ucls:tutorial`（`data/tutorial.js:10` LS_KEY）已经证明「与存档解耦的独立 localStorage 键」
  在本项目可行且零冲突（B2 §2 契约）。

## 1. 现状（一层装全部）

| 面 | 现状 |
| --- | --- |
| 键 | `ucls:save:v1`（`config.SAVE_KEY`，键名带 v1 但 `SAVE_VERSION=2`——**已知命名债**，见 §5.4） |
| 结构 | `{version, state}` 包裹（`js/save.js:21`），state = `createInitialState` 全 40 字段 |
| 读档 | `sanitize`：版本不符/形状损坏整单拒；baseline 有而档无的字段按同 seed 初值**补默认**（A1 收口，`js/save.js:45-63`） |
| 契约 | byte-stable（零时钟零随机内嵌）、软失败（存储缺席 ⇒ false/null/noop，不抛） |
| 缺口 | 无 contentVersion 元数据（调研 §5 建议①）；无跨档面（成就/解锁/设置全挤在 state 里，如 `flags.ui`） |

## 2. 域拆分表（本次拍板点）

| state 字段 | 域 | 消费面（实测 grep） | 结论与理由 | 拍板项 |
| --- | --- | --- | --- | --- |
| `npcRelations` | **跨周目候选** | `rules.evalWhen(when.npc)`、`effects.rel/addAffection`、`social.stageOf/canAdvance/advance`、`endings` 关系维、`ui` 关系面板 | 只镜像 **`{affection, stage, met}` 摘要**，且**默认关闭**（互文否决口径）。开启后语义=「见过的人不会归零」，不等于剧情互文（个人线事件仍从 `consumedEvents` 归零的重开语义走） | 用户：要不要继承好感/阶段。默认 `off` |
| `intel` | **局内域** | `intel.add/belief/whereAt/observe/onWeekEnd`、`ui` 情报面、`main` | 条目形如 `{npc, loc, day, slot, expiresWeek, expired}`——`day/slot` 是本学期日历位，跨周目继承即语义腐败（上周的信念没有下周的时钟坐标） | 不拆 |
| `appointments` | **局内域** | `appointments.book/cancel/pendingFor/pendingAtCursor/onSettle`、`intel.whereAt`、`ui` 地图标记 | 占段对象绑定具体 week/day/slot；且现网 `book` 生产调用点为零（`tools/coverage.js` 首跑已记录），先接线再谈持久化 | 不拆 |
| `droppedCourses` | **局内域**（但有**档案**价值） | `enrollment.drop` 三重闸（窗口/学分/重复） | 它是「本学期退过哪些课」的**留痕**，跨学期继承会直接改变下一局的可选课池边界——属世界规则而非玩家知识。若要留档，应进 **战绩摘要**（`records.terms[]`）而非可回写状态 | 摘要形态待用户 |
| `attendance` | **局内域** | `schedule.settle` 累加、`exams.settleExam` 出勤加成 | 出勤是绩点公式的输入项。持久化=上一学期的出勤给下一学期加成分数，数值面直接崩（`ATTEND_BONUS_MAX` 语境是本学期段数） | 不拆 |
| `flags.ui`（`{speed}`） | **设置域** | `ui.chars/cycleSpeed/renderSettings`（点号面直读） | 真正的 persistent 天然成员（打字速度不该随重开复位）。**注意**：它在 `state.flags` 里，拆它=改 `js/ui.js`，本波禁碰 | 排 P5，连带 ui.js |
| `endingId` / 结局解锁集 | **跨周目（新字段）** | `endings.resolve` 写 `state.endingId`；`ui` 结局面板 | persistent 的核心价值面：`unlockedEndings: {id: 首次达成周次摘要}`，承载「重开理由」；不进 state，不改判定 | 建议实现 |
| `consumedEvents` / `recentEvents` / `eventQueue` / `lastEventSeg` / `enrollPool` | **局内域（严格）** | `events.consumed/cooling/pickFor/gated`、`enrollment.pool` | 这些是抽序与复放的地基，跨档持久会直接击穿「同 seed 逐字节复放」E2E 契约 | 永不拆 |
| `seed` / `rngCounter` | **局内域（严格）** | 四入口抽样（`docs/rng-streams.md`） | persistent 层**零 rng**：新开局仍独立 seed，merge 发生在 `createInitialState` 之后、不参与任何抽样输入 | 永不拆 |

一句话结论：**本设计真正要落 persistent 的只有「成就/结局解锁面 + 设置面 + （可选、默认关）关系摘要」**，
题面点名的五字段里 intel/appointments/attendance/droppedCourses 应留在局内域，`npcRelations` 是唯一
可辩论的候选——辩论点是玩法，不是工程。

## 3. persistent 层契约（阶段一：镜像，state 不动）

- 键：`ucls:persistent:v1`；结构 `{version: 1, contentVersion, writtenAtGameTime: {week,day,slot}, data: {...}}`。
- 新模块 `js/persistent.js`（与 `js/save.js` 平行，**不复用 sanitize**，因其 baseline 来自
  `createInitialState` 而本层 baseline 是独立的 `PERSIST_BASELINE` 常量表）。
- 零时钟铁律不破：`writtenAtGameTime` 用**游戏内日历**（week/day/slot）而非 `Date.now`——
  与 `save.js` 的 byte-stable 同源考虑，同时给 §4 的冲突裁决提供确定序。
- `contentVersion`：`data/` 聚合指纹（调研 §5 建议①）。取 `data/config.js` 新增
  `CONTENT_VERSION` 常数手工升，比 hash 更符合本仓「纯前端、无构建」形态。
- 读面时机：`main`/`ui` 建档后 `persistent.mergeInto(state)`（阶段一只 merge **参与判定的子集**，
  默认空 ⇒ 行为逐字节等于现状）；写面时机：`main.step` 的周界钩子（与 `events.onWeekEnd` 同位，
  不在段内高频写）。
- 软失败契约与 save.js 逐字同形：无 localStorage ⇒ 读写全 no-op、绝不抛（`tests/ui-smoke.test.js`
  的 D2 无存储面已确立该风险真实存在）。

## 4. 冲突合并策略（Ren'Py persistent 等价物 [6]）

多标签页/多档并存时（本项目只有单键单档，冲突面=「同键被两个 tab 写过」）：

1. **字段级**比较（不整块覆盖）：每个 key 带自己的 `writtenAtGameTime`。
2. 裁决=**游戏时序较新者胜**；同一 (week,day,slot) 内以「字段字典序」定序，保证确定性与可复放。
3. 只允许可 JSON 序列化的原生形（string/number/boolean/纯对象/纯数组）——与 Ren'Py「只允许可 pickle
   原生类型」同纪律，挡掉函数/Date/循环引用。
4. 禁止合并语义：数组只整体替换或做**并集去重**（`unlockedEndings` 取并集），不做数值累加
   （累加会让刷档变成数值 exploit）。

## 5. SAVE_VERSION 升级路径（三阶段，每阶段都可单独止损）

1. **阶段 0（本夜，已完成）**：文档 + 域拆分表落档。零代码。
2. **阶段 1（P5 首波）：镜像写入，版本号不动。** 新增 `ucls:persistent:v1`，`SAVE_VERSION` 保持 **2**。
   局内字段一律不删（`state` 仍是唯一判定源），persistent 只**多写一份摘要**。
   好处：旧档零迁移、`sanitize` 补默认面零改动；playtest 只需验「删掉 persistent 键游戏照常跑」。
   回滚 = 删模块 + 删键，存档面无痕。
3. **阶段 2（P5 末，仅在阶段 1 playtest 通过且玩法拍板「继承」后）**：把 `flags.ui` 从 state 摘出，
   ⇒ `createInitialState` 基线变化 ⇒ `SAVE_VERSION` **2 → 3**，并同步：
   - `sanitize` 的版本闸（`js/save.js:48`）仍**拒读 v2**（与 D-P3a-15「1→2 拒读不迁移」同立场，
     符合 Ren'Py「兼容不保证」[3]）；
   - UI 层给 v2 旧档一句人话提示（沿用既有拒绝路径的展示面，`loadWithStatus().reason==='version'`）；
   - 若要保旧档：**一次性搬迁**脚本走 `js/persistent.js` 的 `migrateV2ToV3(raw)` 纯函数
     （输入档对象、输出新档，零 rng 零时钟、可单测），**不**引入 OpenTTD 式字段级版本窗口 [17]
     ——本项目存档寿命以「一学期」计，不值得那套机器。
4. **命名债处理**：`SAVE_KEY='ucls:save:v1'` 与 `SAVE_VERSION=2` 不一致是 D-P2-10 的历史命名。
   阶段 2 若动键名会二次丢档，**建议只补注释不改键**，把版本语义完全交给 payload 的 `version` 字段
   （SugarCube 也是把版本号放在 save 对象内而非存储键 [15]）。

## 6. 读档兼容策略（A1 merge 面已有，本层怎么接）

| 场景 | 行为（阶段 1） | 依据 |
| --- | --- | --- |
| 旧 v2 档 + 新版本 + persistent 键不存在 | 照常读；`mergeInto` 见缺席即整体空值 ⇒ 等价首周目语义，零判定漂移 | `js/save.js` A1 补默认面 + `save.test.js` byte-stable 钉 |
| 旧 v2 档缺新增 baseline 字段 | 既有补默认路径尾追缺键，在档字段原位不动（档内容 stringify 逐字节不变） | `js/save.js:38-39` |
| persistent 键存在但 `version` 不符 | **拒绝整块**，回空 baseline（不猜、不迁移；与存档同立场） | §5.3 |
| persistent 形状局部损坏（某字段类型不符） | 逐字段丢弃该字段、其余保留（字段级隔离，与 §4.1 一致），`loadWithStatus` 风格记 reason 供 dev 面板 | 新增面 |
| 无 localStorage（隐私模式/file:// 部分环境） | 读写 no-op，游戏照常 | `save.js` 软失败契约先例 |

## 7. 实现排期与验收（P5）

- 排期：**P5**（阶段 1 一个波次、阶段 2 与 `js/ui.js` 设置面同波）。阻塞前提：
  ① 真实 playtest 到位（读档兼容必须拿旧档手测，夜间无人）；② 玩法侧对「关系是否继承」出结论；
  ③ `js/ui.js`/`data/endings.js` 等并行波文件解冻。
- 验收钉（届时）：persistent 缺席 ⇒ 新局/读档/同 seed 复放**逐字节不变**（现网 E2E 基线不得改写）；
  `ucls:persistent:v1` 连写两次 byte-stable；零新增抽样入口（`docs/rng-streams.md` 四入口表不动）；
  `tools/coverage.js` 死事件数不因阶段 1 变化（本层不参与 when 判定）。
- 明确**不做**：字段级 version_from/to（OpenTTD [17]）、版本链 rewrite rule（DFU [18]）、
  多槽位存档、云档同步。总纲 §161 原文即「二周目继承放最后，优先级低」。
