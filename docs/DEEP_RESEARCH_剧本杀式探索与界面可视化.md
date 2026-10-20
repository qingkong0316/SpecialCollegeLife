# 深度调研：剧本杀式信息揭示、二级窗口与界面动效

> 日期：2026-10-20 ｜ 仓库：`E:\SpecialLife` ｜ 分支：`feature/game-polish-loop`
>
> 基线：已提交 HEAD `2e1737f`（手机壳宫格 + 学业页，611 绿）。调研期间工作树另有**未提交**的 W3 线索墙/推理板实现（`js/ui.js`、`styles/ui.css`、`tests/fake-dom.js`、`tests/case-ui.test.js` 等）。本文把“已提交基线”和“工作树已出现但未提交”分开写；不把未提交代码算作已完成。
>
> 性质：只读调研，未改任何代码、未提交、未跑测试；唯一写入本文件。文中“仓库事实”给文件与函数名（行号会随 W3 变动，故尽量用函数名）；“未证实”“二手”均显式标注。

---

## 结论先行

1. **W3 线索墙/指认/收束/复盘骨架已经在工作树里出现（未提交）**；现在最缺的不是再画一个线索墙，而是**让线索真的能拿到**。
2. **案件内容 + 内容工具是最高优先**：全仓没有事件调用 `addClue`；`tools/checker.html`/`tools/coverage.js` 也还没加载案件表。收益极高，成本中。
3. **二级窗口是最大剩余空白**：关系人物志、日程手账、结局图鉴还没有；学业页已在 W2 落地。收益高，成本中。
4. **先修地点弹窗的“真相泄露”**：`renderLocModal` 直接读 `npc.schedule`，与 `intel.js` 的“UI 只渲染信念”冲突。零成本、直接提升探索感。
5. **新线索反馈 W3 已做**：`clue-toast`、宫格角标、线索卡翻面入场、连线生长、章进度点亮都已出现；不要再重复造一遍。
6. **账本先做“收支摘要”**：`state.history` 没有金额，事件收支不可追；真账本要新增 `state.ledger`，属于引擎改动。
7. **结局图鉴/复盘是低成本高回报**：`data/endings` 已有 7 条，缺跨周目图鉴和“为什么是这个结局”的解释。
8. **动效最后做剩余项**：数字滚动、立绘交叉淡入、Tab 下划线、FLIP（可选）；每条都要 `prefers-reduced-motion` 降级。收益中，成本中。

---

## 一、剧本杀式信息揭示

### 1.1 五个游戏的做法对照

| 游戏 | 机制 | 玩家动作 | UI 载体 | 可迁移点 |
|---|---|---|---|---|
| **Return of the Obra Dinn** | 用怀表回到死亡瞬间，填“死者是谁 / 怎么死 / 谁下手”的句子；**三条命案成组确认**，确认后锁页 | 观察立体场景、听对话、翻书、改未确认项、填句 | 命运簿：书页、人物页、素描/地图/图表、最终理赔报告 | 线索卡=一句可验证的“填空”；**成组确认**；确认后锁页；最终报告做复盘 |
| **Her Story** | 关键词检索警方录像库；片段不按时间顺序出现 | 输入关键词、看片段、记下新词、再搜 | 旧电脑数据库：搜索框、结果列表、播放器 | 线索必须“可被再次查询”；搜索/筛选/查询历史是长期可玩性 |
| **逆转裁判** | 调查取证 → 法庭记录 → 交叉询问 → 追问/出示证物指出矛盾 | 听证言、追问、出示证物、指认矛盾 | 法庭记录（系列通称：证物/人物档案）、逐句证言、出示按钮 | 证物永久可查；**“出示”是显式兑现动作**；错误出示也有反馈 |
| **Unheard / 疑案追声** | 同一时空多角色音轨；可跟一个角色，也可在多条线间游走；可重启时间轴重听 | 听每一段对话、每一声音效、跟踪/切换角色、重启时间轴 | 俯视平面图 + 时间轴 + 角色轨迹 | 时间轴 scrubber；每角色一条轨；“谁在何时何地”矩阵 |
| **Disco Elysium** | 思维阁把“想法”内化成可装备的思维，改变对话/判定；大量“无意义选择”被文本回应 | 选想法、等内化、在新思维下重新对话 | 思维阁（60 个想法）、技能面板、对话/检定 | 线索可以“内化”为假设/标签；让游戏**承认**玩家的微小选择 |

来源：Obra Dinn 的开发日志 [1][2]；Her Story 的 GDC 演讲与商店页 [3][4]；逆转裁判官方玩法页 [5]；Unheard 制作人专访与商店页 [6][7]；Disco Elysium 的 GDC 演讲与商店页 [8][9]。

### 1.2 可复用机制清单：获取 → 线索卡 → 线索墙 → 指认 → 复盘 → 回看

1. **获取必须有来源、有场景、有代价。**
   Obra Dinn 的书不是“任务列表”，而是把游戏过程中倾泻给玩家的信息收集、组织起来：建立事件年表、展示每个死亡的细节、包含身份线索 [2]。Unheard 要求玩家走到案发现场各个角落，听每一段对话、每一声音效，再拼出真相 [6]。
   → 本作：每条线索必须有 `source`（phone/record/npc/loc/post）与一个真实事件/动作来源，不能靠 UI 直接“变出来”。

2. **线索卡是一句“可验证的句子”，不是一段散文。**
   Obra Dinn 的核心是填“身份/死因/凶手”的句子；三句成组才确认 [1]。这让玩家能持有、比较、反驳，而不是读完就忘。
   → 本作：`clue.title + clue.text + links` 应能回答“谁/在哪/发生了什么/和谁有关”，而不是纯氛围描写。

3. **单一容器、单一入口。**
   Obra Dinn 用一本书承载全部信息 [2]；逆转裁判用法庭记录承载证物/人物档案 [5]。散落在多个面板里的线索，玩家记不住。
   → 本作：手机壳里只设一个“线索”App；笔记本继续管“出没情报”，两者用 `links` 互跳，不另开第三套。W3 工作树已按这个方向做了 `线索` 瓦片。

4. **连接靠数据端点，不靠玩家记忆。**
   `data/case.js` 的 `links` 已经允许 `npc / location / clue` 三类端点（`data/case.js` 头注；`js/checker.js` 的 `bad-case-ref` 做存在性校验）。13 Sentinels 的“究明编”也是把已看事件、档案、人物关系做成可回看的档案层 [10][11]。
   → 本作：线索墙的线不是装饰，是 `links` 的可视化；W3 工作树用固定两列索引几何画线，不读 `getBoundingClientRect`，这个方向要保留。

5. **兑现必须是玩家动作，不能自动“懂了”。**
   逆转裁判的“出示证物”是玩家主动指出矛盾 [5]；本作的 `G.case.accuse(state, hid)` 也只在玩家点击时写 `case.hit`（`js/case.js` 的 `accuse`）。
   → 本作：W3 的“指认”按钮已走这条；不要改成打开线索墙就自动推进。

6. **批量确认 / 延迟确认，比单条即时判定更有“推理感”。**
   Obra Dinn 的开发者原话：即时反馈可以被穷举，所以改成“任意三条命案正确才一起确认”，第三条正确后锁页 [1]。本作用 `needs`（必须集齐的具体拼图）+ `min`（总线索数门槛）做同构的“成组闸”（`js/case.js` 的 `canAccuse`）。
   → 本作：不要每条线索一拿到就弹“正确”；让一组线索共同支撑一个假设。

7. **复盘是第二次叙事，不是结算数字。**
   Obra Dinn 在结尾做多页“保险理赔报告”，页码本身有功能意义 [2]；13 Sentinels 的“究明编”可回看已看事件与档案，并在 Analysis mode 里随新发现更新对故事的理解 [10][11]。
   → 本作：W3 的 `caseRecap` 只是骨架（章节列表、已归档数、收束文案、“证据链闭合”）；还缺真相段落、线索时间线、选择后果。复盘必须能回答“我为什么会走到这里”。

8. **回看/检索是长期可玩性。**
   Her Story 的全部玩法就是“搜索—观看—再搜索” [3][4]；逆转裁判的法庭记录随时可查 [5]。
   → 本作：线索墙至少支持按章节、NPC、地点筛选；线索卡显示“获得于第 X 周周 Y”，让玩家能重建自己的调查路径。W3 已有章节刻度与选中卡详情，筛选还未做。

### 1.3 “三命确认 / 不撤销”到底是怎么回事

Lucas Pope 在 2017-08-11 的开发日志里把设计动机说得很清楚：

> “The central mechanic of the game is to determine the fate of everyone onboard the ship... One option is to just wait until the end of the game and tell the player how many fates are correct. I prefer something more immediate just for player satisfaction, but there's a problem that immediate feedback can be cheated. If I tell them their guess was correct right away, it's trivial for them to just try all the combinations and boom, game skipped. The solution I ended up with is to basically make it really hard to try all the combinations. The game now tells you when any set of 3 fates are correct. After entering the third correct fate... there's a little fanfare reveal and those pages in the book are locked from editing. Cheating one fate is easy but cheating three fates requires just enough work, intent, or both that you'd be better off solving it the right way.” [1]

三个要点：

- **不是“全局不能撤销”**。锁的是“已确认的那三页”；未确认的条目仍可修改。把“不撤销”理解成“整本账簿不可改”是误读。
- **被设计掉的是“单条即时判定”**。单条即时判定会把推理变成穷举；三条成组，既保留即时反馈的爽感，又让穷举成本高到不如认真推理 [1]。
- **确认要有仪式**。第三条正确后有 fanfare，然后锁页 [1]。这让“确认”成为一个可感知的事件，而不是静默写 flag。

对本作的含义：

- `case.canAccuse` 用 `needs + min` 做“成组闸”，方向是对的；错误指认只扣一次好感、仍可再试（`js/case.js` 的 `accuse`/`asked`），也符合“无失败态”。
- 不要在每个 `addClue` 后立即提示“这对/错”；只在**指认**时给对/错，且正确后锁 `case.hit`。W3 已按这个做：`hypo-reason` 只给“还差几条”，`hypo-result` 只在错指认时出现。
- 线索墙要显示“还差几条”，而不是“缺哪一条”（`js/case.js` 的 `canAccuse` 已这样做），避免把推理变成攻略。

### 1.4 避免“我有线索，但游戏不认”

这是侦探游戏最常见的断裂：玩家在脑子里完成了推理，游戏却只会说“线索不足”。可复用的五种“承认”方式：

| 承认方式 | 做法 | 出处 | 本作落点 |
|---|---|---|---|
| **显式出示** | 玩家选一条证物/线索，主动“出示”给某个对象 | 逆转裁判的“つきつけろ”（出示） [5] | 指认页的“用这条线索支持假设”；或对 NPC“出示线索” |
| **成组验证** | 不单条确认，凑成一组才给反馈 | Obra Dinn 的三命确认 [1] | `case.canAccuse` 的 `needs + min` |
| **可检索** | 玩家输入/选择关键词，系统返回相关片段 | Her Story 的关键词数据库 [3][4] | 线索墙的搜索/筛选；线索卡文本可被搜到 |
| **微反应** | 小选择也被文本承认，不改变大局 | Disco Elysium 的 GDC 演讲专门讨论“无意义选择” [8] | 对同一线索，不同 NPC 给不同一句反应；不写数值 |
| **常驻记录 + 原因** | 线索一直在册；不能指认时给出可读原因 | Obra Dinn 的书 [2]；本作 `canAccuse` 的 `reasons` | W3 的 `hypo-reason` / `case-progress` 已给“还差几条/已归档 N/M” |

设计规则：**每条线索至少有一个“兑现面”**——能用于指认、能对某个 NPC 出示、或能在复盘里被引用。否则它就是一条死文本。

### 1.5 本项目的六条设计规则

1. **线索是数据行，不是 flag。** 用 `data/case.js` 的 `clues[]`，不要用 `state.flags` 代替；flag 只做门控/收束痕迹。
2. **线索只能由内容授予。** 唯一写入口是 `effects.addClue`（`js/effects.js`）；W3 的渲染层没有直接改 `state.case.clues`，这条要守住。
3. **连线是数据，布局是确定论。** `links` 只存 id；W3 用固定两列索引公式排布，不做物理仿真、不读随机数。这个方向比“力导向图”更适合本仓。
4. **指认是玩家动作。** 只有点击“指认”才调用 `G.case.accuse`；错误只扣一次关系，不给 Game Over；正确才锁 `case.hit`。W3 已按此实现。
5. **永远不展示隐藏出没表。** 地点/关系页只展示 `state.intel` 的亲见/传闻；`npc.schedule` 是真相，不是玩家知识（`js/intel.js` 头注明确“UI 不得直给”）。
6. **复盘从数据生成。** 真相段落、线索时间线、收束后果都应有数据字段（如 `caseData.truth`、`verdicts[].epilogue`），不要在 UI 里写死一案。

---

## 二、二级窗口清单（信息架构）

### 2.1 一个壳，多个页

现有 `js/ui.js` 已经把手机做成二级窗口外壳：`phonePage` 为 `null / 'home' / 'study' / 'case'`，宫格 5 个入口（学业/线索/课表/笔记本/技能），`openOverlay` 单闸互斥，Esc 逐级返回（`js/ui.js` 的 `openOverlay`/`renderPhoneShell`/键盘分派）。这符合“渐进披露”：把高级/低频功能放到二级屏，先给主界面减负 [12]。

新增窗口继续走这个壳，不新开顶层浮层、不新增 `z-index` 魔数。每个二级页只回答一个玩家问题；列表→详情；空态/锁定态都要有文案。

### 2.2 窗口表

| # | 窗口（App） | 必须回答的玩家问题 | 最小信息集 | 数据源 | 本仓现状 |
|---|---|---|---|---|---|
| 1 | **线索墙 / 推理板** | 我查到了什么？它们怎么连起来？我能指认谁？ | 线索卡（标题/正文/来源/获得周·日）、`links` 连线、章节进度、假设卡（文本/还差几条/可否指认）、指认与收束状态 | `state.case`、`data/case.js`、`G.case.list/progress/canAccuse` | W3 工作树已有板面/锁定卡/详情/指认/收束/复盘骨架；缺内容发放、真相/复盘文案、工具接入 |
| 2 | **学业（成绩单）** | 我这学期学成什么样？哪门要挂？绩点多少？复习到哪？ | 每门分数/GPA/挂科/bonus/phase、学分、复习 %、出勤段数；加权 GPA、已修学分、挂科数、出勤合计 | `courseGrades/prep/attendance`、`exams.prepPct` | **已落地**（`renderStudyPage`） |
| 3 | **关系（人物志）** | 我和谁到什么阶段？TA 常在哪？我还不知道什么？ | 五阶段名、好感/下一阈值、已知出没（按 day-slot 的亲见/传闻）、个人线关键事件闸、最近亲见、相关案件线索 | `npcRelations`、`social.canAdvance`、`intel`、`data/npcs.stageThresholds`、`case.clues.links` | 笔记本只有零散情报，没有关系页 |
| 4 | **日程手账** | 今天/本周还有什么？约了谁？考试哪天？ | 7×4 周历（课程/预约/考试标记）、当前段高亮、在途预约（NPC/地点/状态）、已赴约/爽约记录、考试窗口 | `schedule.courseAt`、`state.appointments`、`config.EXAM_WINDOWS` | 只有行动栏零散提示 |
| 5 | **账本 / 收支摘要** | 钱花哪了？下周会发多少？ | 余额、每周固定支出、生活费发放周与期望乘子、行动收支（可推导）、事件收支（当前不可追） | `economy.WEEKLY_FIXED/expectMult`、`state.history`、`activities.byId` | 无；且 `history` 无金额 delta |
| 6 | **结局图鉴 / 复盘** | 我见过哪些结局？还差什么？这一局为什么走到这里？ | 已见结局（localStorage 全局册）、未解锁剪影/提示、当前五维、关键 flag/线索/收束、结局文案 | `endings.dims/resolve`、`data/endings`、`state.endingId`、`case.progress` | 只有终局面板，无图鉴/复盘 |
| 7 | **帮助 / 图鉴** | 状态卡什么意思？技能点怎么来？键位是什么？ | 状态名/类型/持续/效果；技能点公式；操作键位；浮层导航 | `config.STATUSES`、`data/skills.js`、`FRAMEWORK_GUIDE.md` | 无；文档有，游戏内无 |
| 8 | **情报笔记本** | 谁在哪？是亲见还是传闻？什么时候过期？ | NPC、day/slot、地点、可信度、来源、获得周、过期周/已过期 | `state.intel`、`intel.belief` | **已有**（`renderNotebook`），但过滤掉过期、无来源文案 |
| 9 | **我的课表** | 下周几点上课？在哪？ | 7×4 网格、课名/教室、当前段、周课次数 | `schedule.courseAt/weeklyClassSlots` | **已有**（`renderTimetable`） |
| 10 | **手机主页 / 通知** | 我在哪、我要去哪、有什么新东西？ | App 宫格、未读角标（新线索/可指认/新结局）、当前周/日/段、快捷动作 | 上述全部 | 宫格 5 入口；线索未读角标已有，缺新结局角标 |

> 说明：Game UI Database（`gameuidatabase.com`）是这类“窗口模式”的常用图库，但 2026-10-20 从本机访问返回 403，无法核验具体条目 [20]；本文因此不引用其条目，改用发行商官方页/开发者材料作为一等证据。见 §六注。

### 2.3 每个窗口的“最小信息集”原则

- **先回答一个问题**：标题就是问题，不要“学业/关系/线索”三个字一挂，里面堆所有数据。
- **列表先给定性，再给数字**：阶段、亲见/传闻、在窗/出窗；点开详情再给精确值。
- **空态要指路**：没有线索时告诉玩家“去校园各处走动、和人碰面、听传闻”，而不是空白。
- **锁定态要给方向**：章节未解锁显示“还需 N 条”，不显示隐藏标题；关系未推进显示“还差一段没发生”，不剧透关键事件。W3 的锁定卡只露“未归档 + 章名”，是正确样例。
- **一个壳内不嵌套第二个全屏浮层**：列表→详情用同一页替换，返回键回列表；Esc 逐级返回 [12]。

---

## 三、UI 动效

### 3.1 四层参数

| 层 | 触发 | 时长 | 缓动 | 可动属性 | 降级 | 例子 |
|---|---|---|---|---|---|---|
| **反馈** | 按下、选中、获得线索、切 Tab | 80–120ms | standard / ease-out | transform、opacity、color | 直接换状态 | 按钮 `scale(.98)`、线索 chip 闪一下、Tab 下划线 |
| **转场** | 开/关浮层、宫格→二级页、卡片→详情 | 进入 200–300ms；退出 150–200ms | emphasized-decelerate 进；emphasized-accelerate 出 | transform、opacity；FLIP 用 transform | 直接切页 | 手机壳 `overlay-in`、FLIP 瓦片放大、卡片详情 |
| **数据变化** | 数值/进度/关系变化 | 300–400ms | standard | transform（scaleX/translateY）、opacity；数字用短计时器 | 直接写终值 | 进度条 `scaleX`、数字滚动、飘字 |
| **氛围** | 场景、地图、章节、未读 | 1.5–6s 循环；一次性 400–600ms | ease-in-out | transform、opacity；幅度 1–3px / 1–2% | 静态 | 立绘呼吸（已有 5.5s）、地图灯光、线索卡轻微脉冲 |

依据：NN/g 的时长建议（简单反馈约 100ms、模态 200–300ms、常规 100–400ms、500ms 已显拖沓）[11]；Material 3 的 duration/easing token [13]；MDN 的合成器/布局成本说明 [14]。

### 3.2 建议的 motion token

现有 `styles/base.css` 已有 `--ease-cubic: cubic-bezier(.65, 0, .35, 1)`，不要替换它；新增一套更细的 token，旧动画保持原样。

```css
:root {
  /* 时长：对齐 Material 3 short2/short4/medium1/medium2/medium4/long2 与 NN/g 区间 */
  --motion-feedback: 100ms;   /* M3 short2 */
  --motion-exit:     180ms;   /* 介于 short4 与 medium1，退出比进入快 */
  --motion-enter:    260ms;   /* 介于 medium1 与 medium2 */
  --motion-data:     320ms;   /* 介于 medium2 与 medium3 */
  --motion-ambient:  5.5s;    /* 现有立绘呼吸 */
  /* 缓动：Material 3 官方 token 值 */
  --ease-standard:  cubic-bezier(.2, 0, 0, 1);
  --ease-enter:     cubic-bezier(.05, .7, .1, 1);  /* emphasized-decelerate */
  --ease-exit:      cubic-bezier(.3, 0, .8, .15);  /* emphasized-accelerate */
}
```

Material 3 token 的精确值：`emphasized = cubic-bezier(0.2, 0, 0, 1)`、`emphasized-decelerate = cubic-bezier(0.05, 0.7, 0.1, 1)`、`emphasized-accelerate = cubic-bezier(0.3, 0, 0.8, 0.15)`；时长 `short2=100ms`、`short4=200ms`、`medium1=250ms`、`medium2=300ms`、`medium4=400ms`、`long2=500ms` [13]。注意：在这一版 token 里 `emphasized` 与 `standard` 同为 `(0.2,0,0,1)`，差异主要靠时长/场景；真正独立的“减速/加速”曲线是 `emphasized-decelerate/accelerate`。不要为了“看起来像 M3”而硬造第四条曲线。

### 3.3 本仓可落地/已落地的 12 个动画

| # | 动画 | 触发 | 实现 | 参数 | 降级 | 状态 |
|---|---|---|---|---|---|---|
| 1 | App 瓦片逐个浮入 | 打开手机宫格 | `@keyframes app-tile-in` + `animation-delay` | 240ms / 30ms stagger / `--ease-cubic` | `animation: none` | **已落地**（W2） |
| 2 | 手机壳入场 | 打开手机 | `overlay-in` | 240ms / ease-out | `animation: none` | **已落地**（W2） |
| 3 | 宫格瓦片 → 二级页（FLIP） | 点瓦片 | `getBoundingClientRect` + WAAPI `transform` 反补偿 | 280ms / `--ease-enter` | 直接切页 | **建议，可选**；无布局读取就 fallback |
| 4 | 新线索卡片翻面 | 获得线索 | `rotateY(-90deg→0)` + `opacity`；`clue-flip-in` | 420ms / `--ease-cubic` | `animation: none` | **W3 工作树已落地**（不是双面卡，是入场翻面） |
| 5 | “已归档”印章 | 线索入册 | `@keyframes stamp-in`：`scale(1.4)→1` + `opacity` | 180ms / ease-out | 静态显示 | **建议**；W3 未做 |
| 6 | 线索墙连线生长 | 打开推理板/新线索 | SVG `stroke-dashoffset` 100→0 | 450–500ms | `transition: none`（直接显示全线） | **W3 工作树已落地** |
| 7 | 章节进度点亮 | 进新章 | `transform: scaleX(.72→1)` + opacity | 300ms | 直接点亮 | **W3 工作树已落地** |
| 8 | 数字滚动（钱/绩点/好感） | 数值变化 | 12 步短计时器写 `textContent`；`tabular-nums` | 320ms / 26ms 一步 | 直接写终值 | **建议**；WAAPI 不能直接改文本 [14][16]；CSS `@property` 方案见 [19]（二手） |
| 9 | 数值飘字 | 数值变化 | `.float-num` + `float-up` | 600–750ms / ease-out | `display:none` | **已落地**（既有） |
| 10 | Tab 下划线滑动 | 切二级页 Tab | 固定等宽 Tab，`translateX(index*100%)` | 240ms / `--ease-standard` | 直接换 | **建议**；等有 Tab 再做 |
| 11 | 立绘表情交叉淡入 | `scene.portrait` 变化 | 双 `<img>` 叠层，切 `opacity` | 220ms / ease-out | 直接换 `src` | **建议**；现在单图换 `src` 会闪 |
| 12 | 指认结果反馈 | 点“指认” | 正确：`case-hit-in`；错误：`translateX` 抖动 3 次 | 300ms / ease-out | 静态文案 + 颜色 | **W3 已有正确入场**；错误抖动建议补 |

补充：未读角标可以用 `@keyframes badge-pop`（`scale(.6)→1.15→1`，600ms 一次）；退出动画可以做 180ms 的 `overlay-out`，但需要延迟卸载，收益不如入场，建议后置。

### 3.4 性能、无障碍与本仓纪律

- **只动 `transform/opacity/color`**：几何/位置属性会触发布局，`transform/opacity` 可走合成器；60fps 只有 16.7ms 预算 [14]。仓库 `tests/styles.test.js` 已经在 `@keyframes` 层禁 `filter/box-shadow/width/height/top/left/...`。
- **SVG 线描是唯一建议破例的非合成属性**：`stroke-dashoffset` 属于描边/绘制更新，不是合成器属性；只做一次性、短路径、少量边（建议 ≤30 条），不要放进常驻循环 [16]。W3 用 CSS transition + 双 `requestAnimationFrame`，方向正确。
- **FLIP 的 100ms 窗口**：Paul Lewis 的原始表述是“交互后有 100ms 窗口做工作而不被察觉”；读所有 `getBoundingClientRect`、再写 transform，不要边读边写 [17]。
- **`will-change` 是最后手段**：过度使用会增加内存、让渲染更复杂；只给即将动画的少量元素加，动画结束移除，不要全局/大面积加 [15]。
- **`prefers-reduced-motion` 每条都要有**：把位移/缩放换成淡入或直接显示；不要写全局 `transition:none` 把必要的状态变化也灭掉 [15]。仓库现有做法（逐组件 `animation: none`）更稳。
- **WCAG**：自动播放、超过 5 秒的移动/闪烁内容要能暂停/停止/隐藏（SC 2.2.2）[18]；交互触发的动效应可关闭（SC 2.3.3，AAA）[18]；不要超过每秒 3 次闪烁 [18]。
- **本仓样式约束**：`backdrop-filter` 只能出现在 `@media (hover:hover)`；顶层 `z-index` 用 `var(--z-*)`；新颜色必须过 AA；`url()` 只能落 `assets/img/`（`tests/styles.test.js`）。
- **已有布局动画债务**（不在 `@keyframes` 钉的覆盖内，但与本条纪律冲突）：
  - `.stat-fill { transition: width .35s }`（`styles/ui.css`）——改 `transform: scaleX()` 更合成器友好。
  - `.map-avatar { transition: left .5s, top .5s }`（`styles/ui.css`）——改 `transform: translate()`，或接受一次性布局成本。
  - `.scene-portrait` 的 `max-height .3s`——选项让位可用 `scale/translate` 代替 `max-height`。
  这三条不一定要现在改；但如果要“动效手感统一”，它们是比新增动画更值得先修的底层。

---

## 四、与本项目现有系统的对齐

### 4.1 当前状态（仓库事实）

- **W1 案件引擎已提交**：`state.case`（`js/state.js`）、`data/case.js`（7 线索/3 章/3 假设/3 收束）、`js/case.js`（`add/has/list/chapterOf/canAccuse/accuse/verdict/progress`）、`effects.addClue`（`js/effects.js`）、checker 两码、`tests/case.test.js` 15 条钉。
- **W2 手机壳 + 学业页已提交**：`phonePage` 宫格 + 学业二级页（`js/ui.js` 的 `renderPhoneShell`/`renderStudyPage`），`tests/phone-ui.test.js` 9 条钉；HEAD `2e1737f` 记录 611 绿。
- **W3 线索墙/推理板在工作树（未提交）**：`js/ui.js` 的 `renderCasePage`/`accuseFromBoard`/`syncCaseFeed`/`renderClueToast`，`styles/ui.css` 的 `.case-*`/`.clue-*`/`.chapter-step`，`tests/case-ui.test.js`，`tests/fake-dom.js` 增加 `setAttribute`/`getAttribute`/`createElementNS`。功能包括：锁定卡不泄密、线索卡/详情、固定两列 SVG 连线、章节刻度、指认/错误反馈、收束三选一、复盘骨架、新线索 toast/未读角标。
- **但案件仍是“休眠”的**：全仓没有任何 `data/events/*` 调用 `addClue`；`data/case.js` 的 7 条线索没有任何一条能被玩家拿到。`grep addClue` 只命中 `effects.js`、`case.js`、`tests/case.test.js`。
- `tools/checker.html` 没有加载 `data/case.js`，`world` 也没有 `caseData`；`tools/coverage.js` 的装载清单同样没有案件。也就是说：案件表在测试里绿，但在两个内容 QA 工具里是盲区。
- `tests/case-ui.test.js` 目前是 **untracked**（`git status` 显示 `?? tests/case-ui.test.js`）；在它提交前，不能把 W3 当作基线。

### 4.2 对齐表

| 现有数据/API | 可撑起哪个窗口/机制 | 缺什么 | 改动类型 |
|---|---|---|---|
| `state.case.clues`、`G.case.list/progress` | 线索墙、章节进度、复盘时间线 | W3 工作树已有板面/进度/详情；缺真相段落、线索时间线、收束后果 | 纯呈现 + 数据 |
| `data/case.js` 的 `clues[]` | 线索卡（标题/正文/来源/links） | 每条线索的“发放事件”；`truth`/`epilogue` 文案；16 条内容的扩写 | 数据/内容 |
| `effects.addClue` | 事件选项/场景发放线索 | **没有任何事件调用它**；checker/coverage 不校验它 | 内容 + 工具 |
| `G.case.canAccuse/accuse/verdict` | 指认页、收束页、复盘页 | W3 已有 UI；缺 `case_*` flag 注册、复盘文案、结局差分 | 纯呈现 + 数据 |
| `caseData.chapters[].week` | 章节时间窗 | `chapterOf` 只看线索数、完全忽略 `week`（`js/case.js` 的 `chapterOf`）；要么用起来，要么删掉，别留两套口径 | 引擎小改/数据清理 |
| `state.intel`、`intel.belief/observe` | 情报笔记本、地图徽章、关系页“已知出没” | 按 NPC 聚合所有 day-slot 的信念；来源中文名；过期区；**地点弹窗改用信念** | 纯呈现 |
| `state.npcRelations`、`social.canAdvance` | 关系人物志（阶段/阈值/关键事件闸） | 五段式阶段条；下一阈值；`canAdvance` reason 中文化；最近亲见；相关线索 | 纯呈现 |
| `state.appointments`、`appointments.onSettle` | 日程手账、赴约/爽约记录 | `onSettle` 只写 `broke_promise_*`，没有 `appt_kept_*`；赴约后无法用 flag 触发线索事件（`js/appointments.js`） | 引擎小改 |
| `state.courseGrades/prep/attendance`、`exams.prepPct` | 学业页（已落地） | 可选：显示 `bonus`、学分窗、退课留痕；核心信息已够 | 纯呈现 |
| `state.history`、`economy`、`activities.byId` | 账本/收支摘要 | `history` 只记 `{w,d,s,category,activityId}`，无金额；事件收支不落入 history（`js/main.js`、`js/activities.js`）。真账本需 `state.ledger` | 引擎/数据 |
| `state.endingId`、`endings.dims/resolve`、`data/endings` | 结局图鉴、复盘 | 跨周目图鉴（localStorage 全局册）；“为什么是这个结局”的五维/flag 解释；结局条件不读 flag（`js/endings.js` 的 `matches`） | 纯呈现 + meta；若要新结局则引擎 |
| `data/events/*`、`events.pool/pickFor` | 案件事件、章首通知、复盘 | 没有 `eventsCase` 桶；直接塞进 `scripted` 会改变抽取序、破坏 122 条池基线（`tests/events-extends.test.js`） | 引擎小改 + 内容 |
| `renderPhone`、`openOverlay`、`phonePage` | 所有二级窗口的外壳 | 宫格已有 5 入口；缺关系/日程/账本/结局/帮助页；`renderPhoneShell` 标题映射需扩展 | 纯呈现 |
| `styles/ui.css` 现有 keyframes/tokens | 动效层 | W3 已有线索翻面/连线/章进度/toast；缺数字滚动、立绘交叉淡入、Tab 下划线、FLIP | 纯呈现 |
| `tests/phone-ui.test.js`、`tests/case.test.js`、`tests/case-ui.test.js` | 验收范式 | W3 测试未跟踪；fake DOM 支持 `setAttribute`/`createElementNS`，但仍无布局/WAAPI/rAF | 测试 |

### 4.3 五个必须先解决的冲突

1. **地点弹窗泄露真相。**
   `renderLocModal` 直接遍历 `n.schedule`，把“有谁出没”全部列出（`js/ui.js` 的 `renderLocModal`）。这与 `intel.js` 开头“出没表是隐藏真相，玩家档里存的是信念；地图/侧栏渲染消费信念面”直接冲突（`js/intel.js` 头注）。改法：只显示当前时段 `intel` 里亲见/传闻的 NPC；没有就写“还没有可靠消息”；未知人数也不要给。这个改动会让“探索—打听—堵人”真正成立。

2. **案件没有内容入口。**
   `case.js` 的 `add` 是唯一落账口，`effects.addClue` 是唯一内容原子；但没有任何事件调用。`data/case.js` 只是“表”，不是“可玩内容”。最低限度：一个“线索”App 空态 → 点击“查看匿名帖” → `effects.apply(state, [{flag:'case_started'}, {addClue:'cl-post'}])`；之后用 6 条事件发放其余 6 条。这样既不改事件池基线，又能让案件启动。

3. **事件池基线风险。**
   直接往 `data/events/scripted.js` 追加案件事件会改变 `firstTier` 的“数组序先到先得”，并可能让 122 条池基线/旧复放钉变红（`tests/events-extends.test.js`）。安全做法：新建 `Game.data.eventsCase` 桶 + `layer:'case'`，在 `pickFor` 的 `npc` 之后、ambient 之前加一层 `firstTier(['case'])`；所有案件事件必须 `when.flags.case_started === true`。未启动案件的旧局里，它们永远不合格，池长度虽变但抽序不变。启动后由案件层接管，不抢主线/支线。

4. **账本与结局的“数据缺口”。**
   `history` 没有金额，事件收支也不进 history，所以“账本”不能假装是全账；先做“收支摘要 + 明确标注不含事件收支”。`endings.matches` 只读五维/`endReason`/`minFails`，不读 flag，所以案件收束不能直接改结局判定；先做“结局文案差分/图鉴”，不要承诺“不同收束=不同结局 id”。

5. **fake DOM 不能验证动效，但 W3 已把可测面做大。**
   当前 `tests/fake-dom.js` 已支持 `setAttribute`/`getAttribute`/`createElementNS`，所以 W3 能测 SVG 节点、`data-clue`、`class`、文本；但仍没有 `getBoundingClientRect`、`offsetWidth`、`classList`、`parentNode`、`animate`、`requestAnimationFrame`。测试能验证：文本、类名、子节点顺序、数据 1:1、零写 state、`rngCounter` 不变、静态 CSS 契约；**不能验证**：布局、动画是否真的播放、FLIP 是否正确、SVG 是否真的画出来。因此：
   - 任何动画都必须是“附加层”，状态更新先同步完成；不能等 `animationend` 再写 state。
   - FLIP/WAAPI 必须有 `typeof` 守卫与完整 fallback；测试只测 fallback 和静态契约。
   - W3 的连线用固定索引坐标、不读布局，这个做法要在所有新动效里沿用。
   - 真浏览器验收单列（§五 W5），不要用假 DOM 的“绿”冒充视觉验收。

### 4.4 文档漂移（会直接坑实现者）

- `FRAMEWORK_GUIDE.md` §4 的“效果原子”表没有 `addClue`，§1.3 模块地图没有 `case.js`。
- `docs/文件索引.md` 没有 `js/case.js`、`data/case.js`、`js/skills.js`、`data/skills.js`、`tests/case.test.js`、`tests/case-ui.test.js`、`tests/phone-ui.test.js`。
- `FRAMEWORK_GUIDE.md` 仍写“587 钉”，HEAD 已是 611 绿（W3 未提交测试另计）。
- 这些是文档债，不是代码债；但在“这次就出成品”的目标下，填表手册必须能查到案件/手机壳，否则下一个人会重复踩坑。

---

## 五、实施建议（分波）

### W1：案件内容 + 工具 + 复盘文案（最高优先）

> W3 的线索墙/指认/收束 UI 已在工作树出现；W1 剩余的重点是“让它有内容、能验收、能复盘”。

- **目标**：让玩家真的能拿到 7 条线索、连起来、指认、收束、复盘；先竖切，不追 16 条。
- **涉及文件**：`data/events/case.js`（新）、`data/case.js`、`data/flags.js`、`js/events.js`（case 桶/层）、`js/ui.js`（复盘文案/真相段）、`js/checker.js`、`tools/checker.html`、`tools/coverage.js`、`index.html`。
- **验收钉**：
  - 新 `tests/case-content.test.js`：每条 `caseData.clues` 至少有一个事件 `addClue`；每个 `addClue` id 存在；每章 `unlockAt` 可达；`case_*` flag 已在 `data/flags.js` 注册。
  - `tests/case-ui.test.js` 的 W3 钉全绿，且从 untracked 转为 tracked。
  - `tests/case.test.js` 的“旧链整份 state 全等”仍绿：案件事件必须靠 `case_started` 门控，不得自动播种。
  - `tools/checker.html` 加载 `data/case.js` 且 `world.caseData` 非空；`tools/coverage.js` 输出“未发放线索=0”。
  - `data/case.js` 增加 `truth`/`verdicts[].epilogue` 后，复盘页显示真相段、线索时间线、收束后果。
- **风险**：事件池抽序/旧复放钉；线索文本量；`chapterOf` 忽略 `week` 的口径；case 事件没有内容入口。
- **类型**：内容 + 引擎小改 + 纯呈现混合。

### W2：关系 / 日程 / 结局图鉴（纯呈现为主）

- **目标**：把已有数据变成三个可读窗口；不新增引擎抽样。
- **涉及文件**：`js/ui.js`、`styles/ui.css`、`tests/phone-ui.test.js`（扩展）、`tests/ui-smoke.test.js`。
- **验收钉**：
  - 关系页：五阶段名、下一阈值、`canAdvance` 原因、已知出没只来自 `intel`（构造一个 `npc.schedule` 有但 `intel` 无的 NPC，页面不得出现“出没”）；相关线索只列已获得；零写 state。
  - 日程页：7×4 格、当前段高亮、在途预约、已赴约/爽约、考试窗口；1:1 对 `appointments`/`config.EXAM_WINDOWS`；零写 state。
  - 结局图鉴：已见/未见解锁；`localStorage` 写入幂等；旧档/无存储不抛；不写 `state`。
- **风险**：`renderPhoneShell` 标题映射；二级页返回/Esc 逐级；`openOverlay` 单闸被绕开；localStorage 在 `file://` 下可能不可用（软失败）。
- **类型**：纯呈现 + meta（localStorage）。

### W3：收支摘要 / 帮助 / 角标 / 文档

- **目标**：补齐“功能可视化”的长尾；不承诺假账本。
- **涉及文件**：`js/ui.js`、`styles/ui.css`、`data/config.js`（如需状态文案）、`data/flags.js`、`FRAMEWORK_GUIDE.md`、`docs/文件索引.md`。
- **验收钉**：
  - 收支摘要：余额、`economy.WEEKLY_FIXED`、`ALLOWANCE_WEEKS`、`expectMult`、行动收支（从 `history` + `activities.byId` 推导）；页面明确写“事件收支未计入”；不伪造总额。
  - 帮助页：`config.STATUSES` 全表、技能点公式、键位、浮层导航；零写 state。
  - 角标：新线索（W3 已有）/可指认/新结局；打开即清零；清零只改 mount 闭包，不写 state；测试 state JSON 不变。
  - 文档：`FRAMEWORK_GUIDE` 补 `addClue`/`case.js`/`phonePage`；`文件索引` 补案件/技能/手机壳/测试。
- **风险**：账本数据缺口导致“看起来不对”；角标持久化误写 state；文档与代码再次漂移。
- **类型**：纯呈现 + 文档；若做真账本，升级为引擎/数据改动。

### W4：动效剩余项（纯呈现）

- **目标**：把“好看”集中在还没做的 4 个点：数字滚动、立绘交叉淡入、Tab 下划线、错误指认抖动；FLIP 可选。W3 已有的线索翻面/连线/章进度/toast 不再重做。
- **涉及文件**：`styles/ui.css`、`js/ui.js`、`tests/styles.test.js`、`tests/case-ui.test.js`、`tests/phone-ui.test.js`。
- **验收钉**：
  - 新 `@keyframes` 只出现 `transform/opacity/color`；`tests/styles.test.js` 仍绿。
  - 每条新动画都有 `prefers-reduced-motion: reduce` 降级；静态扫描能查到。
  - 无 `width/height/top/left/margin/padding` 的新动画；`stroke-dashoffset` 只出现在 SVG 一次性路径，不进 `@keyframes`。
  - `will-change` 不全局加；如加，动画结束移除。
  - fake DOM 下所有动画代码走 fallback，不抛、不写 state。
- **风险**：FLIP 的布局读取；SVG 在假 DOM 不存在；低端机 filter/backdrop；动画过多导致“花”。
- **类型**：纯呈现。

### W5：真机 QA / 无障碍 / 性能 / 收口

- **目标**：证明“成品”不是“测试绿”。
- **验收清单**：
  - Chrome/Edge/Firefox 直接 `file://` 打开：console 0；手机壳/线索/指认/复盘全流程可走；存档/读档/快存/快读可用。
  - 键盘：Tab 到每个新按钮有 `focus-visible`；Esc 逐级返回；Space/Enter 不被浮层偷跑。
  - `prefers-reduced-motion`：所有新动画降级；无残留位移/闪烁。
  - 对比度：新线索卡/章节 chip/关系条用现有 token，过 AA；不新增裸 hex。
  - 性能：连续打开线索墙 10 次、切换章节、指认，无明显掉帧；SVG 边数 ≤30；数字滚动不常驻。
  - 回归：`node tests/run.js` 全绿（基线只增不减）；`tools/checker.html` 零 error；`tools/coverage.js` 无新增不可达；同 seed 整局逐字节复放不破。
- **风险**：浏览器差异（`file://` localStorage、SVG、WAAPI）；移动端 44px/横向滚动；字体/对比度。
- **类型**：验证 + 小修。

### 总验收口径

1. `node tests/run.js` 全绿，且新增钉只增不减。
2. 同 seed 两次整局 `JSON.stringify(state)` 相同；案件未启动时旧链整份 state 全等。
3. `tools/checker.html` 零 error；案件表、`addClue` 引用、flag 注册都在工具里可见。
4. `tools/coverage.js` 无新增不可达；每条线索至少一个发放事件。
5. 真浏览器 console 0；`file://` 可玩；reduced-motion 全降级；无横向滚动；触控 ≥44px。

---

## 六、出处清单

> 以下全部访问于 **2026-10-20**。标注“二手”的为非开发者/非官方一手材料；标注“官方”的为开发者、发行商、平台或标准组织材料。仓库事实不在此表，正文已给文件/函数名。

1. **Lucas Pope, Obra Dinn Devlog: TIGSource – August 2017（2017-08-11）** — https://dukope.com/devlogs/obra-dinn/tig-30/
   支撑：§1.2/§1.3 的“三命成组确认”“确认后锁页”“即时反馈可被穷举”“三条比一条更难作弊”。文中引文为原文逐字摘录。

2. **Lucas Pope, Obra Dinn Devlog: TIGSource – June 2019（2019-06-09）** — https://dukope.com/devlogs/obra-dinn/tig-37/
   支撑：§1.1/§1.2 的“书是信息收集与组织容器”“建立年表/死亡细节/身份线索”“考虑过更短日志与可导航时间线”“页翻/卷轴/地图展开动画”“最终理赔报告”。文中引文为原文逐字摘录。

3. **Sam Barlow, Making “Her Story” – Telling a Story Using The Player’s Imagination（GDC 2016）** — https://gdcvault.com/play/1023430/Making-Her-Story-Telling-a
   支撑：§1.1/§1.2 的“用玩家想象力写故事”“关键词数据库/非线性检索”的总方向。摘要原文：“illustrate how to write for the imagination.”

4. **Her Story, Steam 官方商店页** — https://store.steampowered.com/app/368370/Her_Story/
   支撑：§1.1/§1.2 的“输入关键词、观看包含该词的片段、拼出故事”。原文：“Explore the database by typing search terms, watch the clips where she speaks those words and piece together her story.”

5. **CAPCOM, 逆転裁判シリーズ 公式サイト「ゲームの流れ」** — https://www.ace-attorney.com/ja/about/
   支撑：§1.1/§1.4 的“调查取证 → 法庭 → 询问证人 → 发现证言与证物矛盾 → 出示（つきつけろ）”。官方原文含“証言と証拠品の間にムジュンを見つけたら、つきつけろ！”与“証人の証言には、尋問が可能だ”。
   注：该页在 2026-10-20 直抓返回 403，引文取自同日搜索引擎索引快照；URL 为官方页。

6. **《Unheard-疑案追声》制作人张哲川专访（游戏陀螺 / 腾讯游戏学院）** — https://gameinstitute.qq.com/knowledge/100021
   支撑：§1.1/§1.2 的“反复播放案发几分钟的声音、到各个角落听每段对话/音效、俯视平面图、多角色故事线、重启时间轴、必须理解故事才能过关”。文中“你必须要去理解故事，你才可以过关”为原文逐字引文；其余为同文转述。

7. **Unheard / 疑案追声, Steam 官方商店页** — https://store.steampowered.com/app/942970/Unheard/
   支撑：§1.1 的“所有出场人物各有故事线、可跟踪一个或在多条线间游走、重启时间轴再看一遍、互动式广播剧”。原文为商店页“致敬浸入式戏剧/广播剧”段。

8. **Justin Keenan (ZA/UM), “Disco Elysium”: Meaningless Choices and Impractical Advice（GDC 2021）** — https://gdcvault.com/play/1027160/-Disco-Elysium-Meaningless-Choices
   支撑：§1.1/§1.4 的“无意义选择/对话设计”讨论。摘要原文：“A writer from ZA/UM shares advice the team received, how they disregarded it to create an acclaimed RPG, and covers dialogue design principles.”

9. **Disco Elysium – The Final Cut, Steam 官方商店页** — https://store.steampowered.com/app/632470/Disco_Elysium__The_Final_Cut/
   支撑：§1.1 的“思维阁（Thought Cabinet）60 个想法”。原文：“Develop your character even further with 60 wild thoughts to think – with the detective's Thought Cabinet.”

10. **13 Sentinels: Aegis Rim 的档案层** — 官方 PlayStation.Blog JP（2022-03-31）https://blog.ja.playstation.com/2022/03/31/20220331-schoollife/ 与 RPG Site 评测（2022-04-05，二手）https://www.rpgsite.net/review/12611-13-sentinels-aegis-rim-switch-review
    支撑：§1.2/§2.2 的“追想编/崩坏编/究明编三部分；究明编是档案/回放/俯瞰层；Event Archives 记录已看场景，Mystery Files 收集名词/设定，Analysis mode 随新发现更新”。官方句：“追想編で…物語を味わい、崩壊編で…バトルを体験し、究明編で物語の真相に触れよう。” 评测句：“Event Archives tracks all of the scenes... and there is also ‘Mystery Files’... whenever you uncover something new, Analysis mode will update.”
    注：13 Sentinels 的“流程图”具体形态本次未取得一手截图，正文不把它当作论据（未证实）。

11. **Nielsen Norman Group, UX 动效时长与目的（2 篇）** — https://www.nngroup.com/articles/animation-duration/ 与 https://www.nngroup.com/articles/animation-purpose-ux/
    支撑：§3.1/§3.4 的“简单反馈约 100ms、模态 200–300ms、常规 100–400ms、500ms 显拖沓”；“动效应不打扰、简短、克制；用于反馈、状态变化、导航隐喻、增强 signifier”。原文含“Simple feedback... roughly 100 ms.”“Modal... 200–300 ms.”“At 500ms, animations start to feel like a real drag.”“Animation in UX must be unobtrusive, brief, and subtle.”

12. **Nielsen Norman Group, 渐进披露与再认（2 篇）** — https://www.nngroup.com/articles/progressive-disclosure/ 与 https://www.nngroup.com/articles/recognition-and-recall/
    支撑：§2.1/§2.3 的“把高级/低频功能放到二级屏；让玩家再认而不是回忆”。原文含“Progressive disclosure defers advanced or rarely used features to a secondary screen.”“Promote recognition over recall.”

13. **Material Design 3 / Material Design 2 的 motion token 与编排（官方）** — M3 token 源文件 https://raw.githubusercontent.com/material-components/material-web/main/tokens/versions/v0_192/_md-sys-motion.scss ；M3 文档页 https://m3.material.io/styles/motion/easing-and-duration/tokens-specs ；M2 编排页 https://m2.material.io/design/motion/choreography.html
    支撑：§3.2 的全部时长/缓动数值；§3.3 的 stagger 原则。M3 文件原文含 `duration-short2: 100ms`、`duration-short4: 200ms`、`duration-medium1: 250ms`、`duration-medium2: 300ms`、`duration-medium4: 400ms`、`duration-long2: 500ms`、`easing-emphasized: cubic-bezier(0.2, 0, 0, 1)`、`easing-emphasized-decelerate: cubic-bezier(0.05, 0.7, 0.1, 1)`、`easing-emphasized-accelerate: cubic-bezier(0.3, 0, 0.8, 0.15)`。M2 原文：“Stagger, sequence, and avoid excessive delays.”

14. **MDN, CSS/WAAPI 与动画性能（3 篇）** — https://developer.mozilla.org/en-US/docs/Web/Performance/Animation_performance_and_frame_rate ；https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_transitions/Using_CSS_transitions ；https://developer.mozilla.org/en-US/docs/Web/API/Element/animate
    支撑：§3.1/§3.4 的“60fps=16.7ms；几何/位置属性触发布局；transform/opacity 走合成”；`transition` 的 `auto` 不可动画与“appendChild/display:none 后立刻 transition 可能不生效”；`Element.animate` 的 keyframes/options/浏览器支持（2020-03 起跨浏览器）。
    原文含“For a rate of 60 frames per second, the browser has 16.7 milliseconds...”“Properties that affect an element's geometry or position trigger a: style recalculation, layout, repaint.”“Properties that are rendered in their own layer... handled in Composition... transform, opacity.”“Care should be taken when using a transition immediately after adding the element to the DOM using .appendChild() or removing an element's display: none.”

15. **MDN, 减少动效与 will-change（2 篇）** — https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion ；https://developer.mozilla.org/en-US/docs/Web/CSS/will-change
    支撑：§3.4 的“reduce 表示移除/减少/替换动效；will-change 是最后手段、过度使用更慢、动画结束要移除、不要给太多元素加”。
    原文含“removes, reduces, or replaces motion-based animations”“Use the will-change property as a last resort... Don't use it to anticipate performance problems.”“Excessive use of will-change will result in excessive memory use and will cause more complex rendering... worse performance.”

16. **MDN, 数字/线描/裁剪/3D 翻转（6 篇）** — https://developer.mozilla.org/en-US/docs/Web/CSS/font-variant-numeric ；https://developer.mozilla.org/en-US/docs/Web/SVG/Attribute/stroke-dashoffset ；https://developer.mozilla.org/en-US/docs/Web/CSS/clip-path ；https://developer.mozilla.org/en-US/docs/Web/CSS/mask ；https://developer.mozilla.org/en-US/docs/Web/CSS/transform-function/rotateY ；https://developer.mozilla.org/en-US/docs/Web/CSS/backface-visibility
    支撑：§3.2/§3.3/§3.4 的“tabular-nums 等宽数字、stroke-dashoffset 线描、clip-path 创建 stacking context 且 path() 不随元素缩放、mask 创建 stacking context、rotateY 需要 perspective/preserve-3d/backface-visibility”。
    原文含“numbers are all of the same size... easily aligned like in tables”“The stroke-dashoffset attribute is a presentation attribute defining an offset on the rendering of the associated dash array”“A computed value other than none results in the creation of a new stacking context...”“In the path() version, the element grew, but not the shape.”“Creates stacking context: yes”“3D rotations are generally not commutative.”

17. **Paul Lewis, FLIP Your Animations** — https://aerotwist.com/blog/flip-your-animations/
    支撑：§3.3/§3.4 的 FLIP（First/Last/Invert/Play）与“交互后 100ms 窗口”。原文含“There is a window of 100ms after someone interacts with your site where you're able to do work without them noticing.”

18. **W3C WAI, WCAG 2.2 理解文档（2 条）** — https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html 与 https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html
    支撑：§3.4 的“自动移动/闪烁 >5s 要能暂停/停止/隐藏（SC 2.2.2）”；“交互触发的动效可关闭（SC 2.3.3，AAA）”。SC 2.3.3 原文：“Motion animation triggered by interaction can be disabled, unless the animation is essential to the functionality or the information being conveyed.”

19. **CSS-Tricks, Animating Number Counters（2020-10-09，二手）** — https://css-tricks.com/animating-number-counters/
    支撑：§3.3 的“CSS `@property` + `counter` 可做数字动画；但有浏览器支持/整数限制”。本文只把它当“数字滚动”的旁证，不依赖其兼容性结论；主实现用短计时器 + `tabular-nums`。

20. **Game UI Database（目录站，本次访问失败）** — https://www.gameuidatabase.com/
    说明：2026-10-20 从本机访问返回 403，无法核验具体条目页。本文因此不引用其条目作为证据；如需补，建议在可访问网络环境按游戏名检索截图，并只把“某窗口存在”当目录事实，不把截图当设计主张。

---

## 附录：未证实 / 访问失败 / 口径纠正

- **“Obra Dinn 完全不撤销”是误读。** 官方开发日志只说“第三条正确后那几页锁编辑”；未确认条目仍可改。正文 §1.3 已按原文纠正。
- **13 Sentinels 的“流程图”具体形态未取得一手截图。** 本文只使用官方/评测可确认的“究明编=档案/回放/俯瞰层”，不把“流程图”当论据。
- **Ace Attorney 官方页直抓 403。** 引文取自 2026-10-20 搜索引擎索引快照；URL 为官方页。若需逐字复核，请在浏览器打开该页。
- **Game UI Database 403。** 本机无法取得条目页；不引用其条目，避免二手转述。
- **Disco Elysium 的任务日志细节未单列来源。** 本文只使用官方商店页可确认的“思维阁 60 个想法”，不展开任务日志的具体 UI。
- **“账本”当前不能做全账。** 仓库 `state.history` 无金额字段，事件收支也不入 history；正文把它标为“收支摘要”，不标“账本全量”。
- **W3 是未提交工作树。** `git status` 显示 `js/ui.js`、`styles/ui.css`、`tests/fake-dom.js`、`tests/phone-ui.test.js` 已修改，`tests/case-ui.test.js` 未跟踪；本文把它标为“W3 工作树已出现”，不把它算作 HEAD 基线。
