# P1b 呈现层（galgame 手感）设计文档

日期：2026-10-09（自动执行期产物，见「裁定记录」——策划回来可逐项否决）
上游：总纲 `2026-10-08-univ-life-text-adventure-design.md` §2.1/§6.2/§12.5/§14；前置阶段 `2026-10-09-univ-life-p1a-world-economy-design.md`

## 0. 范围

P1b = 总纲 P1 行的另一半：**对话呈现层 + 玩家可操作的 去哪→做什么→结算 循环 + 10 条脚本事件走通「选择 → 反应文本 → 结算」**，并清掉 P1a 遗留小债（R-G）。

不在 P1b（各有归属）：save/规则/三层事件引擎（P2）、NPC 出没与情报侧栏（P3）、正式立绘与背景图（W-美术工作流，本阶段只留挂点）、翘课判定与移动耗时扣段（P2/stretch，见裁定 D2/D3）、周计划模式（stretch）。

验收（继承总纲 §14 P1 行）：
1. 双击 index.html 能用手机姿势点完一整周：选地点→选行动→事件弹出→逐字读→选择→演 reply→属性条动→推进。
2. 10 条脚本事件在 vm 沙箱自动化走通「选择→reply→结算」状态快照；其中至少 4 条含可感知差异的两个以上选项。
3. 数值静默成立：正常界面无任何飘字/数字表；明细只进 ui.dev 面板。
4. 快进已读：读过的事件重遇可点击快进，未读强制逐字（用 state.readNodes）。
5. backlog 可回看本会话全部已出文本。
6. `node tests/run.js` 全绿且不破坏 P0 504 回归与 P1a 人格验收；测试输出干净。

## 1. 分层原则（本阶段唯一架构命题）

**渲染薄、逻辑厚、逻辑全部可无 DOM 测试。**

- 新增纯逻辑模块（vm 可测，DOM-free，IIFE 挂 Game）：
  - `js/dialogue.js` — 台词机内核：`play(lines)` 出队、`tick()` 打字机分帧（按配置速度/可关）、`skip()` 整句出完、`advance()` 下一句、完成判定、`backlog` 环形缓冲（本会话）、已读快进判定（读 `state.readNodes` 标记）。挂 `Game.dialogue = {start, tick, advance, skip, current, done, backlog, markRead}`。
  - `js/scenes.js` — P1b 事件挂点（P2 由真 events 引擎替换）：`pick(state, slotName)` 按 `where`（location/slot/week 区间/未消费）匹配下一条脚本事件；`applyEffects(state, effects)` 仅三原子：`{addResource:[k,Δ]}`（money/energy 夹到 [0, energyCap]、fatigue 不夹由 fatigue 周结算管）、`{addStress:Δ}`（夹 0–100）、`{flag:"name"}`（置 state.flags）。消费后置 `consumedEvents`、`readNodes`。
- 渲染层（只读 Game.*，不产生规则）：`js/ui.js` 内部按总纲 §12.5 拆 `ui.dialogue / ui.choice / ui.stats / ui.map / ui.dev` 五段，仍一个 IIFE 挂 `Game.ui`，文件超 300 行则拆 `js/ui/` 多文件。
- 数据：`data/events/scripted.js` — 10 条事件，§6.2 schema 的 P1b 子集（见 §3）。
- 样式：`styles/base.css` + `styles/ui.css`（总纲 §12.4 目录树），移动端优先：单列、按钮 ≥44px 触控、背包/侧栏为滑出抽屉；桌面居中定宽。

## 2. 每段循环（P1b 版）

段面板三态（对应总纲三动词）：
1. **上课段**（`schedule.isOccupiedByCourse`）：一句 C 档自动旁白 + 「推进本段」按钮；无其它可选项（翘课按钮存在但禁用标注「P2 开放」，裁定 D2）。
2. **空闲段·安排**：地图面板（区域色块+图标+地点名，`map.isReachable` 当段高亮可达；点选写 `state.location`）→ 行动面板（`map.actionsAt` 当段清单；点选写 `state.pendingAction`）→ 「推进本段」。移动不扣段（裁定 D3），travelTime 只做「往返约 X 段」文字提示。
3. **事件插播**：推进前 `scenes.pick` 命中则先走对话流：`scene.lines` 逐字 → `ui.choice` 出选项 → 选定后 `reply.lines` 逐字 → reply 演完才 `scenes.applyEffects` → 属性条动画 → 才允许 `main.step`。玩家永远看不到"选完直接跳数字"。

引擎侧唯一补丁（小、显式记录）：`main.step(state)` 返回值附带本段 `settleLog`（本段各类增减明细对象），**只作返回值不进 state**（存档体积与状态纯度不变），供 `ui.dev` 与自动化测试断言。

## 3. 脚本事件数据（10 条）

schema 子集（P2 将全量兼容扩展）：
```js
{ id:"sc-001", layer:"scripted",
  where:{ location:"cafeteria", slot:["midday"], week:[2,6], once:true },
  scene:{ bg:null, portrait:null, lines:["…","…"] },
  choices:[ { text:"…", reply:{ lines:["…","…","…"], portrait:null },
              effects:[ {addResource:["money",-15]}, {addStress:3} ] } ] }
```
- `reply.lines` 必填 2–5 行（总纲硬约束）；单「确认」选项的事件也必须走 reply。
- NPC 用**占位身份**（室友/实验搭档/社长/食堂阿姨/辅导员），不编真人素材（总纲 §15）；文本 B/C 档写法，性别代词回避或用 `{她}` 待替换标记。
- 题材对齐 P1a 行动：翘课后的愧疚、奶茶局、图书馆占座、家教第一次上课、夜跑撞见门禁、周中表白墙短卡一张。至少 4 条有 2–3 个效果方向不同的选项。

## 4. 设置与状态

- 设置（存 `state.flags.ui.*`，纯 JSON 合规）：打字机速度（慢/中/快/关）、自动播放开/关。
- `readNodes`：P1a 已有字段，P1b 首次真用——key=`eventId`；已读事件再触发（once=false 的短卡类）时可一键快进全部台词。
- backlog 不进 state（会话内渲染层内存即可，刷新清空是可接受行为，裁定 D6）。

## 5. 清债任务（R-G，P1b 首批小任务）

1. deterministic 测试标题措辞改实（同种子重复性）。
2. golden 侵占率实测：新增黄金偏好人格（study 优先投 golden），从 history 实测侵占率落在 §3.6.1 三档口径方向内（学业>平衡>社交）。
3. `map/activities` 索引缓存策略与 `schedule` 统一：三者都改为惰性构建 + `Game.invalidateContent()` 广播（P2 hot-swap 前置）。
4. `js/ui.js` 无 document 载入的提交化测试（假 DOM 冒烟进 tests）。

## 6. 测试策略

- 逻辑层（vm、无 DOM）：dialogue 分帧/跳过/已读快进/backlog 上限；scenes pick 匹配边界（week 区间/once/位置/时段）、applyEffects 三原子夹逼与 consumed/read 写入；「10 事件走通」参数化测试：逐事件注入状态→pick→选各选项→断 reply 存在、effects 生效、无 reply 即抛错。
- step settleLog：类课/行动/空置三路径的明细正确。
- 渲染层：假 DOM（自定义最小 document stub 进测试）验证挂载、按钮触发、textStatus 更新；不测 CSS。
- 人工浏览器验收清单写进 PR body，等策划回来勾（打字机手感、触控区、快进）。

## 7. 裁定记录（自动执行期自拍，可否决）

- **D1** 事件引擎用 `scenes.pick` 最简桩，P2 换 `events.js` 三层抽取；桩不实现权重/冷却（10 条脚本事件用顺序+where 匹配足够）。
- **D2** 翘课按钮 P1b 禁用：翘课=出勤率/点名 rng 的成套规则属 P2，半开按钮会污染验收。
- **D3** 移动不扣段：travelTime 仅提示。真扣段与「带打断批量执行」耦合，放 stretch 周计划一起做；P1a 人格预算测试也基于不扣段口径。
- **D4** effects 仅 addResource/addStress/flag 三原子；affection/intel/queueEvent 留 P2/P3。
- **D5** settleLog 走 step 返回值不进 state：状态纯度与存档体积优先。
- **D6** backlog 只存内存：跨会话 backlog 属 P3+ 的存档议题。
- **D7** 立绘/背景挂点：`scene.portrait/bg` 字段保留但渲染层在 W-美术交付前显示色块+首字占位；manifest 机制归 W-美术，P1b 不建 assets 目录。
