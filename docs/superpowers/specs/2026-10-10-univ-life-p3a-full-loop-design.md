# P3a 全学期跑通 设计文档（2026-10-10）

> 状态：AI 起草，按 R-F「先裁定后审批」模式执行；§6 裁定表可被用户逐条否决。
> 上游口径：总纲 `2026-10-08-univ-life-text-adventure-design.md` §3.1/§3.2/§3.3/§8/§11/§14。
> 前置：P0/P1a/P1b/P2 已并入 main（e8f735c，242 测试全绿）。

## 0. 目标与边界

**目标**：把「双击开局 → 投豆抢课 → 504 段一学期 → 期中/期末 → 五维结局画面」的断点补齐，
成为一条**完整可重开的一学期**。人物相关一律占位（占位教师名/占位 NPC id），
恋爱社交机制、情报侧栏、预约、退课窗口**全部后推**（§7 后推清单）。

**不是**：内容量产（P4）、人物具名化（等用户审 `docs/content/npc-drafts-2026-10-10.md`）。

## 1. 全局约束（继承 P0–P2，逐条有效）

- `file://` 双击即玩；无 npm/构建/TS/CI/fetch；内容全 `.js` IIFE 挂 `Game.data`。
- 引擎/内容分离：本阶段新增可调数全部进 `Game.data.config`。
- 决定论：同 seed 同操作序列 ⇒ 逐字节同终态。随机一律走 seedRng 通道（`(seed + rngCounter) >>> 0`，每次独立抽样 rngCounter 恰 +1）。
- state 纯 JSON；新字段无 Date/Map/函数。
- 呈现 galgame 手感：新事件每个 choice 必填 reply（2-5 行，中文）；数值静默，明细进 dev 面板。
- 测试 `node tests/run.js`；P0 的 504 回归与 p2-integration 三闸永不破坏。

## 2. 模块设计

### 2.1 `js/enrollment.js`（投豆抢课，开局前置）

**时机**：新开局在**进入第 1 周之前**的独立界面完成，不占 504 段（§3.1「第 0 周」语义 = 前置仪式，不扩日历）。

**API**：
- `enrollment.pool(state) -> course[]`：从 `Game.data.courses` 用 seedRng 抽 `ENROLL_POOL_SIZE` 门（保证 ≥1 门 water/soft、≥2 门 star 热门在内——抽样规则见 D-P3a-2）；结果缓存进 `state.enrollPool`（纯 id 数组，决定论回放依赖它）。
- `enrollment.settle(state, bets) -> {ok, enrolled[], lost[], reasons{}}`：`bets = {courseId: 豆数}`。校验：总额 ≤ `BEANS_TOTAL`、单门 ≤ `BEAN_BET_MAX`、入选学分和 ∈ `CREDITS_WINDOW`（超限整单拒绝，不落 state）。每门课中签线 `L(c)` = popularity 档区间 + seedRng 噪声（D-P3a-3）；`bets[c] >= L(c)` 则中。**star 档 L 下界 > BEAN_BET_MAX ⇒ 必抢不到**，实现 §3.1「正常难度必失 1-2 门」。
- 成功后 `state.courses = enrolled`、`state.enrolled = true`；掉课者进结算文案。

**UI**（`ui.enroll` 段）：课程卡（课名/教师占位/学分/硬度/复习需求/热门度星标）+ 豆数 ±1/±5/全押钮 + 剩余豆与学分实时校验 + 确认 → 中签/掉课结果页 → 「开始这学期」。移动端按钮点选，无拖拽。

**headless**：人格测试直写 `state.courses`（现状兼容）或调 `settle`，两条路都有钉。

### 2.2 `js/exams.js`（复习进度 / 突击窗口 / 考试结算 / 出分）

**数据契约**：课程新增 `popularity: 'cold|normal|hot|star'`、`reviewNeed: {mid: n, final: n}`（水 0/1、普通 2/4、实验 2/5、硬 3/6，照总纲 §3.2 表）。

**state 新字段**：`prep: {courseId: 10 进制十分位整数}`（避免浮点，D-P3a-5）、`courseGrades: {courseId: {score, gpa, fail}}`、`pendingTarget: null|courseId`、`peakStress: 0`、`placesSeen: {locId: true}`、`enrollPool: []`、`enrolled: false`、`endingId: ''`。

**复习记账**：`activities.resolve` 中若行动为 study/review 且 `pendingTarget` 是已选课程 ⇒ `prep[target] += STUDY_PREP_UNIT(=10)`（1 段）；无 target ⇒ 白过（不默认分配，责任在玩家，D-P3a-6）。`pendingTarget` 在 settle 尾清空（同 pendingAction）。UI：选中 study/review 后出现课程 chip 行（只列未考完的课）。

**突击窗口**（总纲 §8.2）：`week >= CRAM_FROM_WEEK(16)` 且某课缺口 = (final×10 − prep) ≥ 50%×(final×10) ⇒ 对该课的 invest 行动精力消耗 ×0.5；`prep` 封顶 80%×需求；每次记账 stress +2（非突击期 review +1、study +0——现值沿用，D-P3a-7）。

**考试周**（第 8/18 周）：`seedMainline` 注入 `mn-exam-mid-*`/`mn-exam-final-*`（每门已选课一条，queued 层按课序排入），事件 reply 用**通用模板 + 学科梗**（梗文本来自课程 `subjectGag` 字段，占位可换）。做题选项质量由 `when` 分档：prep ≥ 80% 解锁全三档选项；≥50% 两档；否则只有低档（rules.evalWhen 已有数值比较，扩展 `prep` 字段进 KNOWN 白名单，D-P3a-8）。**知识点 flag**：上课出勤/答疑事件给 `k_<courseId>` flag，持有时解锁 +6 加分选项（P3a 发放点 = 每门课 1 条复习前摇 ambient/主线事件）。
选项调整值 `±: {+8, 0, −5}` 由 choice.effects addStress/addScore 原子承载（新增 `addScore` 原子或并入 effects，D-P3a-9）。

**成绩结算**（考试事件 consumed 时）：`score = clamp(round(prepPct×EXAM_BASE_WEIGHT(0.7)×100 + attendanceBonus(≤ATTEND_BONUS_MAX=10) + choiceQuality + seedRng 微扰 ±3), 0, gpaCap)`；`score < FAIL_SCORE(60) ⇒ fail`。`gpa = score`（绩点换算见 D-P3a-10：GPA 点数 = score 映射 4.0 制，仅世界内展示）。出分仪式：第 9/18 周末一条主线短事件。

**examWindow 接线**：第 6 周初置 1、第 8 周末清 0；第 16 周初置 1、第 18 周末清 0（events.js 已消费该字段调 tilt，此处只补数据侧，D-P3a-11）。

### 2.3 `js/endings.js`（五维统计 + 特征匹配）

**五维（0-100，纯确定函数，不吃 RNG、不新增抽样烧 counter）**，口径照总纲 §11：

| 维 | 计算（归一细节 D-P3a-12） |
|---|---|
| 学业 | `Σ(score × HARDNESS_WEIGHTS[硬度])` ÷ 理论满分 × 100；GPA/奖学金另算（§3.3 两套尺子） |
| 关系 | 深度 = stage ≥ 3 的 npcRelations 数；广度 = stage 1-2 人数。`min(100, 深度×25 + 广度×5)` |
| 体验 | `placesSeen` 中异质地点数×10 + 旅行 flag 20 + 夜猫子 flag 15，clamp |
| 自我 | 50 + `ident_*/candid_*` flag 数×10 − max(0, peakStress−70)×0.5，clamp |
| 自立 | 结余÷3 + 兼职类型数×15 + 收入门数×10（history category 统计），clamp |

**匹配**：`data/endings.js` 每结局 = `{id, cond:{dim:{min,max}…}, require:{flags/fails/depth…}, title, lines}`。
`endings.resolve(state)`：按 cond 条目数降序（具体优先）取**第一个全满足者**；恒真兜底最后。唯一硬性负面：`挂科数 ≥ 2` ⇒ 覆盖为「学籍警告」结局（也写成有尊严的版本，不羞辱）。

**代表结局 6+兜底**（文案 A 档起草，**不引用具名 NPC**，与人物设计解耦——见 D-P3a-13）：
自律之路（学业型）/ 有人同行（关系型）/ 走过半个城市（体验型）/ 钱包与精神都满（自立型）/ 走钢丝的人（均衡型）/ 什么都没发生的一学期（兜底）/ 警告在读（学业下限变体）。

**触发与呈现**：末段（第 18 周 golden 结算完、`ended=true`）step 尾挂 `endings.resolve`（模块缺席零副作用，同 events 守卫风格）→ `state.endingId` → `ui.ending` 全屏面板（标题 + 数行文案 + 五维条 + 「重开一局」= `location.reload()`，D-P3a-14）。中途事件 `endGame` 原子已存在，允许提前触发结局（P3a 数据不用，机制留通）。

### 2.4 checker 扩展（引用对账）

新增 code errors：endings 引用的 course/flag/npcId 存在；考试事件 `when.prep` 的 courseId 合法；课程缺 `popularity/reviewNeed/subjectGag` 字段。工具壳不加逻辑。

### 2.5 数据与内容增量

- `data/courses.js`：8 → 14 门（补 6 门含 2 门 star 热门课；全部补新字段；教师占位名）。
- `data/endings.js`：新文件，6+1 结局文案 + cond（用户已授权 AI 起草，A 档）。
- `data/events/main.js`：+选课指导、期中/期末模板事件工厂展开、出分仪式（reply 全配）。
- **草稿池修复**（`.superpowers/sdd/draft-screening-report.md` 点名 27 条 + 删 10 张复读墙卡 + 全池 `{TA}` → `{she|he}`/`pron(npc)`）：在 `night/w-events` 分支（PR #4）修复更新，不阻塞 P3a 主干。

## 3. 错误处理与兼容

- 存档：`SAVE_VERSION 1 → 2`；load 检 version < 2 ⇒ 拒绝并 dev 面板提示「旧档不兼容」，不崩、不自动迁移（迁移防御在 P3b 账单，D-P3a-15）。
- 无课可上（pool 抽样失败/校验拒单）：UI 停在选课页报错，不落 state。
- endings 数据缺失 → 兜底结局恒在，resolve 不抛。
- 事件引用的课程中途被退（P3a 无退课，字段留位）：checker 报错优先，运行时防御性跳过。

## 4. 测试与验收

1. 单测三模块：star 必失钉（任意合法投注组合下 star 课不中签）/豆守恒/学分窗强制；prep 记账与无 target 白过；突击三参数各一钉；「Σ复习需求 > 考试期可用段数」算术钉（满负荷选课 ⇒ 放弃 1 门是必然，总纲 §8.1）；分档解锁边界（79%/80%）；五维纯函数性（同 state 同输出、不烧 rngCounter）；匹配优先级与兜底恒达；挂科≥2 ⇒ 警告变体。
2. `p3a-integration` E2E：seedX 开局 → `settle` 合法投豆 → persona（含自动复习分配）跑满 504 → 每门课有成绩 → `endingId` 非空且 ∈ 已知集 → 假 DOM 渲染结局面板文本非空；同 seed 重放逐字节同（含 pool 抽样）。
3. 回归：242 基线只增不减；P0 504、p2-integration、checker 引用零错。

## 5. 文件清单

新增：`js/{enrollment,exams,endings}.js`、`data/endings.js`、`tests/{enrollment,exams,endings}.test.js`、`tests/p3a-integration.test.js`。
修改：`data/{courses,config}.js`、`data/events/main.js`、`js/{state,activities,main,events,checker,ui,scenes}.js`、`index.html`（3+1 个 script 行）。

## 6. 口径裁定表（D-P3a，全部可被用户否决）

| # | 裁定 | 理由 | 错了的代价 |
|---|---|---|---|
| D-P3a-1 | 抢课 = 开局前置界面，不扩日历、不占段 | §3.1「第 0 周」语义；504 段制是定案 | 若要"第 0 周真占段"要动 clock，回归全跑 |
| D-P3a-2 | 池 = 14 门抽 10，恒含 ≥1 soft、≥2 star | 「每局重抽池」+ 必失门数的双要求 | 抽样面变了要重跑决定论钉 |
| D-P3a-3 | 中签线分档 cold[10,20]/normal[18,32]/hot[35,55]/star[61,100]，单门投注上限 60 | star 数学必失 = "必抢不到 1-2 门" 的最小实现 | 难度手感需再校 |
| D-P3a-4 | 投豆步长 1（UI 提供 ±1/±5/全押） | 豆总量 100 的粒度感 | 纯 UI 事 |
| D-P3a-5 | prep 存十分位整数（1 段 = 10） | 浮点会进 state/存档，威胁 byte-stable | 无 |
| D-P3a-6 | study/review 不指定目标即白过 | 「选课不给绩点」的反向护栏：复习是有决策的动作 | 若嫌苛刻，默认"最大缺口课"是一行改动 |
| D-P3a-7 | 突击期记账 stress +2、非突击 review +1/study 0；两者 prep 均 +10/段 | §8.2 三参数照搬；study/review 差异化已体现在疲劳（review +1 现值） | 手感再调 |
| D-P3a-8 | rules KNOWN 白名单 +`prep`（`prep:<courseId>` 形态） | 分档解锁必须走统一 when 求值面 | 白名单扩散需 checker 同步 |
| D-P3a-9 | effects 新增 `addScore:[delta]` 原子（考试事件选项用） | 原子全集风格延续，原子不突变 | 无 |
| D-P3a-10 | 成绩 0-100 存 `score`；GPA 点数 = `score` 的 4.0 制映射函数（`endings`/世界内展示用） | §3.3 两套尺子：原始分进五维加权，映射分进奖学金 | 映射表可调 |
| D-P3a-11 | `examWindow` 第 6-8、16-18 周为 1 | events.js 已消费它；复习期+考试期都算压力窗口 | tilt 手感 |
| D-P3a-12 | 五维公式如上表，全部纯函数+config 归一常数 | 可测、可解释、可在 dev 面板展示 | 数值平衡是 P4 模拟器的活 |
| D-P3a-13 | 结局文案不引用具名 NPC，只用"你"与群像 | 人物设计后置是他今日明令；解耦才可整批替换 | 少了点名时刻的情感浓度 |
| D-P3a-14 | 重开 = `location.reload()`；结局面板不吃事件 schema | file:// 无路由，reload 最干净 | 保留当前局回看需另做，P3b+ |
| D-P3a-15 | SAVE_VERSION→2，旧档拒绝不迁移 | D-P2-22 已把 merge 防御立项 P3b | 用户旧档作废（P3a 前无正式玩家，代价≈0） |
| D-P3a-16 | 考试每门课一条 queued 事件（周初注入） | 复用 P2 seedMainline/冷却机制，不新增挂点 | 段数消耗 = 选课门数，8 门课占 8 段 |
| D-P3a-17 | 草稿池修复在 PR #4 分支，不并入 P3a | 各分支职责单一 | 审合顺序：#4 可与 P3a 并行 |

### 6.1 执行期裁定（P3a 终审回填，「以代码为准」勘注；R-* 同表可否决）

| # | 对 §2/§6 原行的勘正/收敛 | 内容与影响 |
|---|---|---|
| R-P3a-α | 修正 D-P3a-3 数值（结构不变） | 草案线档 cold[10,20]/normal[18,32]/hot[35,55] × CREDITS_WINDOW[15,30] × BEANS_TOTAL 100 合算不可行（star 必失挂 7 学分课上，100 豆稳不过窗，E2E 选课步死锁）。落地值：`POPULARITY_LINES = {cold:[5,12], normal:[10,18], hot:[15,25], star:[61,100]}`、`CREDITS_WINDOW:[10,30]`、star 两门改挂 econs/writing（2 学分通识热门，必失代价 7→4 学分，口径转「必抢不到 1-2 门」课程数）。代价=抢课手感偏松，数值平衡归 P4 模拟器。**（已被 §6.2 R-P3b-α 叠写）** |
| R-P3a-β | 修正 §5「step 尾 endings.resolve → state.endingId」的写法面 | `G.endings.resolve` 为纯查询零写 state；`state.endingId` 全项目唯一写入方 = `main.step` 内 `settleEnding` **双位**：尾挂点只在翻 `ended` 的那一步执行一次（实机路），首行短路前的头挂点对已进入 ended 态（如读档）幂等补写。终局步 `save.auto` 先于尾挂点 ⇒ 盘上 ended 档 `endingId:''` 系设计，ui 读档路对 ended 态补调一次 step 补偿。endGame/endReason 通面仍留 P3b。 |
| R-P3a-γ | §2.2 注入闸扩为双面对称 | 考试 28 条与出分仪式 2 条在 **seed 注入面（seedMainline）与直取抽面（eligible()）** 各带同一条闸：`(examFor||gradePhase) 只认 enrolled===true` 且 `examFor 必在 state.courses`。原因：firstTier 直取面曾为未选课出 fail 成绩劫持结局（seed2026 实录 14 门全入 grades）。settleExam 信任调用方不重复设闸；队列兑现面继承注入闸不复校。 |
| R-P3a-δ | 收敛 D-P3a-4 投豆 UI + §2.1 流程 | 实现为「点一次 +10、到 `BEAN_BET_MAX` 归零循环」单钮投豆，确认后成功直落 plan、失败报错停留（无 ±1/±5/全押步进、无中签/掉课结果页）。属计划 baked 偏差，连同结果页一并移交玩测波（Task #55 真人手感）裁定。**（已被 §6.2 R-P3b-δ 叠写）** |
| R-P3a-ε | 收敛 §2.2「做题选项 when 分档 80/50 三档」 | 落地为单档 `prep>=90`（+3）+ 知识 flag 解锁档（`knowledge_<cid>`，+6，终审波补消费面与 checker `ch.when.flags` 校验面）。90/80 数值差归 P4 调参；flag 生产（sc-k 14 条）与消费（考试第 4 选项）已对账钉死。 |
| R-P3a-ζ | §2.2 出分时序措辞以实现为准 | 期中事件窗=第 8 周（`EXAM_WINDOWS[0][1]`）、期末=第 18 周（`G.clock.WEEKS`），非「第 9 周」；数据窗与 config 同锁已由契约钉（tests/exams.test.js）锁死，改窗只改常数。 |
| R-P3a-η | §2.3 experience 维deferred 行 | 实现仅 `placesSeen×10`；「旅行 flag +20 / 夜猫子 +15」未做，随人物内容批次（P3b+）补。另：期中作答 addScore bonus 带入期末不清零——机制锁死，数值去留判归 P4。 |

### 6.2 P3b 口径叠写（2026-10-10 选课改版，用户逐条拍板；覆盖本节旧行处以本节为准）

| 编号 | 叠写内容 |
|---|---|
| R-P3b-α | 覆盖 R-P3a-α 线档与 star 挂载：`POPULARITY_LINES.star` 由 [61,100] 改 **[45,65]**「重注可争取」（60 豆中签面 16/21≈76%，seed0..59 实测 53/7）；star 三课由 econs/writing 改挂专业课 **ds_w/comp/dist**，econs/writing 降 hot，math/phys/stats hot→cold。 |
| R-P3b-β | 新增教务保底必修池：math/phys/stats/ideolog/pe/mil 六条 `required:true`（合计 14 学分）开局自动入课，**空投注合法可开局**；旧「0 中签整单拒绝」支降为防御保留。保底课全套参与上课/复习/考试出分（CREDITS_WINDOW 下限由保底池兜住）。 |
| R-P3b-γ | 同课多老师班次：课程条目化 23 条（可抢 17+保底 6），`group` 互斥（cs{cs,csadv}、ds{ds_w,ds_l}）；settle 裁决=同组留投豆最大、同票留 pool 序前、落选移 lost，**零额外 rng**（rngCounter 合法增量点仍恰 4 处）。 |
| R-P3b-δ | 关闭 R-P3a-δ 移交项：选课 UI 落地抽屉四分类（教务已排/专业课/实验实践/公共任选，`category` 字段在 data/courses.js，引擎零内容映射）+滑轨拖拉投豆（input 就地预览/change 提交，±5 双用面）+「详见」简介面板；结果页与手感归玩测（Task #55）。 |
| R-P3b-ε | 5 水课（seminar/art/writing/photo/ml）`meets:[]` 无固定排段（21 格位鸽笼容量所限）；人格模拟器 seminar→elec 位移重钉（R-P3b-9）；事件计数位移 exams 28→46、sc-k 14→23、eventsMain 32→50、scripted 24→33 均有 ledger 裁定支撑。 |

## 7. 后推清单（P3b+ 账单，原样保留）

退课窗口（1-3 周）；多槽存档；读档 merge 防御；情报侧栏 + 预约 + 出没表；social.js 阶段推进/维护衰减；恋爱双线内容与摩擦事件；结局分布模拟器完整版（D-P2-11）；题库学科定制（P4）；人物具名化替换（等用户审 NPC 卡）。

## 8. 验收线（用户视角）

双击 `index.html`：看到选课界面 → 投豆抢一学期课表（热门课会掉，池子每局不同）→ 五段制日常 + 事件照常 → 第 8 周考试做题、第 16-17 周突击有代价 → 第 18 周末出结局画面 + 五维条 + 重开钮；同种子重开逐字节一致；`tools/checker.html` 零引用错。
