# 游戏打磨循环 · 基准锚定与缺口审计（Game Polish Loop）

> 分支 `feature/game-polish-loop`，安全底线 commit `61f4433`（含 P3e/P3f/P3g/P3h/P3i/P3j/P3k 全部已交付波）。本文件是目标工作流「环境与基准锚定」的交付物，逐条比对目标 Design Spec 与**当前代码事实**，标注 已做/部分/缺失，防止重复劳动，并排出后续 Phase 的真实增量。
> 证据出处均为仓库现状（`node tests/run.js` 基线 507 全绿）。

## 技术栈事实（勿臆改）
- 纯前端 ES5 IIFE 挂 `globalThis.Game`；无构建、无框架、无 DOM 库。
- 铁律：同种子逐字节复放；`rngCounter` 仅 4 合法入口；呈现层零写 state（例外 `flags.ui` 偏好）；测试基线只增；`js/` 禁 ES6/innerHTML；CSS `@keyframes` 只动 transform/opacity；`--energy-inv/--stress-inv` 对比 ≥4.5。
- 存档已具备 **MIGRATIONS 逐级迁移缝**（P3k-T4）+「加字段不 bump 版本」约定 ⇒ 新增 state 字段是安全的（走 sanitize 补默认）。这是后续扩养成系统的技术地基。
- 数据驱动现状：`data/config.js`、`data/courses.js`、`data/locations.js`（41 地点）、`data/activities.js`、`data/npcs.js`（4 NPC）、`data/events/scripted.js`+`data/events/ambient.js`（47+ 氛围）、`data/locNarration.js`、`data/endings.js`。加 NPC/地点=追加配置，核心渲染/逻辑不碰（目标 Phase 4 的主体已成立，唯数据是 JS 字典而非 JSON，语义等价）。

## 逐 Phase 对账

### §1 核心养成机制（参考中国式家长）
| 目标条目 | 现状 | 证据 | 结论 |
| --- | --- | --- | --- |
| 日程切片（清晨/上午/下午/晚/夜） | 4 段：morning/midday/evening_class/golden × 7 天 × 18 周 | `js/clock.js`、`data/config.js` | **已做**（命名不同，机制等价，勿重造） |
| 每段耗行动力/精力产属性 | 行动消耗 energy/fatigue、产出五维 + stress + 金钱 | `js/main.js` settle、`js/effects.js` | **已做** |
| 属性维度 | 五维 academic/network/experience/self/selfreliance（学业/关系/体验/自我/自立）+ stress | `js/effects.js:12`、`data/config.js DIM_KEYS` | **已做**，但与目标文案「智力/情商/体质/魅力」词汇不同 → 目标属性名**不落地改名**（会砸结局/事件 when 判定），保留五维 |
| 可解锁技能树（学习/代码/运动/艺术） | 无独立技能树；有 courseGrades 绩点 + 选课 + 五维 | 全仓无 skillTree | **缺失**（与五维+课程绩点部分重叠；需谨慎设计避免冗余） |
| 即时正/负面状态（突击期/恋爱脑/熬夜脱水） | 仅「突击期」是计算窗口(CRAM)，非可叠加状态栈；无 buff/debuff 原子 | `js/effects.js` 无 status 原子 | **缺失**（目标核心养成手感） |
| 压力值 | 有（0-100，addStress，peakStress 记账） | `js/effects.js:33`、`js/exams.js` | **已做** |
| 父母/导师期望度双向拉扯 + 期望过低断资源 | 无 expectation 状态；经济 allowance 固定周期发 | `data/config.js`、无 expectation | **缺失** |
| 压力爆表触发心理应激事件 | 无阈值事件 | events 无 stress-gate 应激 | **部分**（可经 status/event when 补） |

### §2 Galgame 交互手感（参考凛祢乌托邦）
| 目标条目 | 现状 | 结论 |
| --- | --- | --- |
| 平滑打字机 + 标点智能停顿 | 有（dialogue tick + PAUSE 句读停顿一拍） | **已做** |
| 点击即时跳过整句 | 有（tapLine→advance 补全整句） | **已做** |
| 长按 Ctrl/Tab 快进 | Ctrl 快进**刚交付**（P3k-T5，只跳已读、遇未读停） | **已做**（Tab 别名未加，可补） |
| Backlog 历史回顾 | 有（backlogBtn + dialogue.backlog，200 上限 shift） | **已做**（分页/滚动锚定 deferred→P3l） |
| Auto 自动播放 | **刚交付**（P3k-T6，独立 AUTOPLAY_MS，永不代点选项） | **已做** |
| 隐藏 UI 纯享 | **刚交付**（P3k-T2，H 键，隐外围留舞台） | **已做** |
| 单句配音/音效重播钩子 | audio.js 缝存在但 sfx 键全空、无重播钩子 | **部分**（依赖音频素材，deferred） |
| 即时存读档 Quick Save/Load | dev 抽屉有存/读档按钮（单键 autosave `ucls:save:v1`），无独立 quick 槽 | **部分**（缺「独立快存快读槽」） |
| 立绘说话呼吸微浮动/非发言压暗 | 舞台为**单立绘**（无多角色同台），说话者有名牌（P3k-T3），无多角色压暗 | **N/A→可做呼吸/推拉** |
| 场景切/立绘 EaseInOutCubic 0.25-0.35s | 有 transition + @keyframes（panel-fade/overlay-in/portrait-in/avatar-bob），缓动多为 ease/ease-out | **部分**（可统一 cubic-bezier） |
| 摄像机视差 / 立绘 zoom 推拉 | 无 | **缺失**（纯呈现，低风险） |

### §3 UI 视觉包装（参考勇者请别攻略队友）
| 目标条目 | 现状 | 结论 |
| --- | --- | --- |
| 扁平高对比日系 + 校园清爽 | P3g 改中性冷灰写实调；token 体系成熟 | **已做**（风格已定稿，用户多轮眼验，勿回炉重写） |
| 毛玻璃+1px 亮描边弹窗底板 | 有 backdrop-filter（hover 媒体查询内）+ inset 描边阴影 | **已做** |
| 按钮四态 Normal/Hover/Pressed/Disabled | 有（P3e-B1 focus-visible/hover/active/disabled） | **已做**（微悬停缩放可加，属润色） |
| 数值变动浮动飘字 + 跳动 | stat-num punch 跳动有；无「飘字」 | **部分**（Floating Text 缺失） |
| 状态包装成手机 APP/手账 | 睡前手机通知流(P3j-W3)+课表浮层+笔记本 | **已做** |

### §4 数据驱动
- 主体**已做**（见上）。缺口：目标要求 Mock 2 示范角色 / 3 示范地点 —— 现 4 NPC / 41 地点已远超，无需 mock，但应在 **FRAMEWORK_GUIDE.md** 里给「如何追加一条 NPC/地点/事件」的配置模板说明（**最终交付物，尚未生成**）。

## 真实增量清单（去重后，按 风险/价值/自包含 排序）
1. **状态效果系统（buff/debuff 卡）** — 缺失、命名核心、数据驱动、可复用现有 effects/when/HUD、经 MIGRATIONS 加字段安全。★首个垂直切片。
2. **数值浮动飘字（Floating Text）** — 缺失、纯呈现零 rng 零 state、低风险高手感。
3. **Quick Save/Load 独立槽** — 部分缺、自包含、save.js 就绪、无设计风险。
4. **立绘呼吸微浮动 + 场景切统一 cubic-bezier + 可选 zoom** — 纯呈现 @keyframes 合规、增强 game feel。
5. **期望度双向拉扯 + 压力爆表应激事件** — 缺失但**设计/平衡敏感**，先写 mini-spec 交口径再建（保护玩家能动性记忆）。
6. **技能树** — 缺失但与五维+绩点重叠度高，**冗余风险大**，建议并入期望/状态波统筹，勿单立。
7. **FRAMEWORK_GUIDE.md** — 目标点名最终交付物，收尾生成。

> 下一动作：实施清单 #1 状态效果系统（数据驱动垂直切片 + TDD）。

## 进度（滚动更新）
- ✅ #1 状态效果系统 **已交付且接入演算**（commits `aacfe97`+`ee4b18b`）：effects addStatus/cureStatus 原子 + config.STATUSES 数据表 + 跨日 tickStatuses + HUD chips + energyCap 消费 mods + golden 自习挂「熬夜脱水」(次日 -10、dur1 自愈)；`tests/status.test.js` 8 钉；默认无人挂状态时复放逐字节不变。
- ✅ #2 数值浮动飘字 **已交付**（commit `1950330`）：statCard 数值差分→卡上飘 +/− 差额，极性判色(精力/金钱↑=good 绿；疲劳/压力↑=bad 红)，@keyframes 只 transform/opacity，reduced-motion 不飘，零 rng/零写 state。
- 真浏览器 console error-free + 新 CSS/DOM 规则在场已探针确认（`node tests/run.js` 516 全绿）。
- ✅ #3 Quick Save/Load 独立槽 **已交付**（commit 见 P3k 后波）：`ucls:save:v1:quick` 独立键 + 设置条 Quick Menu 快存/快读；快读换态走同引用灌入，零 rng。
- ✅ #4 立绘呼吸 + 场景 cubic-bezier 统一缓动 **已交付**：`--ease-cubic` 收口 `portrait-in/.35s`、`portrait-breathe`（1~2px，`translate` 合规属性）、reduced-motion 降级。
- ✅ #5 期望度双向拉扯 + 压力爆表应激 **已交付**（commits `db9c86d`）：`state.expectation` + `economy.expectMult` 发放周乘子 + 周末确定性漂移 + `st_burnout` 走状态（不注入事件队列 ⇒ 复放不破）；默认中性实证（20 组整局账目逐字不变）；可见面接进睡前手机。口径：`docs/superpowers/specs/2026-10-17-polish-expectation-skillspec.md`。
- ✅ #6 技能树 **裁定不建**（同上 spec §3）：五维 + `courseGrades` + `prep` 已承载成长/门槛面，另立平行树与既有语义重叠 ⇒ 冗余。未来要"节点式解锁"走 `data/` 追加能力卡，由既有 enrollment/activities 消费。
- ✅ #1 追加：状态效果**接线落地**（commit `e54dc7c`）：4 枚生产者（熬夜/考前冲刺/恋爱脑/倦怠应激）+ `effects.statusMods` 单源消费三张演算表（energyCap / 过夜恢复 / 出分 prepBonus）；新增 `st_love`。
- ✅ #7 **FRAMEWORK_GUIDE.md 已交付**（仓库根）：三层架构图 + 25 模块地图 + 加 NPC/立绘差分/专属剧情/地点/日常事件/状态卡的填表模板 + 测试↔数据表对照 + 提交前自检清单。
- ✅ §4 收尾：`locAssets` / `npcAssets` 两张数据表把"新地点背景+地图坐标""新 NPC 立绘差分"从 `js/ui.js` 内置表里抽出来（commit `7f89577`）——此前加地点必须改渲染层，现在不用；内置表退为兜底，既有 41 地点/3 NPC 零视觉变化。
- ✅ §2 演出缝落地（commit `f29140e`）：`scene.cams` 逐句镜头推拉（独立 `scale`，与 transform 让位/translate 呼吸正交）+ `scene.voices` 单句配音 + 设置条「重播本句」钮；素材路径登记 `config.AUDIO.voice`。**默认不填 ⇒ 观感逐字不变**（stage-cue 7 钉含默认中性钉）。
- ⏭ 仍缺（下轮候选）：配音**素材本身**（mp3 得你投，缝已就绪）、§6 回看分页（deferred→P3l，用户从未勾选）。
- 裁定：目标 §2 原文是「摄像机微弱视差**或**立绘镜头推拉」，按"或"取后一支（数据驱动的逐句推拉）。**鼠标视差不做**——它是无条件的全局视觉位移，属"凭审美改现网"，且本环境截图面 0×0 我无法自证；要做须你点头并配特效档位开关。
- 验证基线：`node tests/run.js` **554 passed / 0 failed**（波前 518 → 期望 533 → 状态接线 539 → 填表缝 546 → 演出缝 554）。真浏览器复核：console errors=0，`.scene-bg` 计算样式 `scale:none` + `transition: scale .3s cubic-bezier(.65,0,.35,1)`。
- ✅ **审后修复波**（独立评审：需修·0 Critical·3 Important，全采纳）：
  - 重要#1 `styles/ui.css`：`.scene-portrait` 的 transition 列表补 `scale`（此前 cam 推拉对立绘是**瞬跳**，0.25~0.35s 缓动根本没生效），缩放原点改 `bottom right`（立绘锚 right/bottom ⇒ 脚不离地、右边缘不出框）；reduced-motion 段的 `transition: none` **删掉**——它会连带灭掉既有让位/淡入过渡（非中性），只留 `scale:1` 归位。
  - 重要#2 `js/ui.js`：`resetCue` 此前零咬合（删掉调用 554 仍全绿）。现改成**演出态单源排干**：`render()` 里凡 `phase !== 'scene'` 一律复位 ⇒ 一切离开场景的路径（演完/读档/devJump/终局）共用一条闸；新增幽灵配音回归钉（场景中途快存→快读后：镜头类摘、重播钮回 off、点它不起音）。
  - 重要#3 `js/checker.js`：廿一码 → **廿三码**，新增 `bad-cam-value`（`cams` 只认 in/out）与 `unregistered-voice`（`voices` 键须在 `config.AUDIO.voice` 登记），scene 与 reply 两面同闸；`config.AUDIO` 缺席走 P3a 兼容裁定跳过（旧 vm 清单零破坏）。
  - 小修四条：`.scene-bg` 不再挂永不生效的 `cam-out` 哑类（全幅底图缩小会露角，`cam-out` 只推远人物）；`audio.test.js` 源面正则去掉早已删掉的 `replayVoice`；补「voice 键已登记但值为空串/null/非字符串」静默支路钉（填表占位常态）；文档写明抵达旁白不消费演出表。
  - **变异证据**（各删一处 → 恰 1 红，无连带）：删 render 的 `resetCue()` / 删 `.scene-portrait` transition 的 `scale` / 令 `unregistered-voice` 闸恒不命中 / 背景重新挂 `cam-out` ⇒ 均 564 passed 1 failed。
- ✅ **Phase 4 收口：目标点名要的「Mock 2 个示范角色 + 3 个示范大学地点」已落成可验证真数据** `data/samples/ext-content-sample.js`（2 角色：沈语/周姨；3 地点：蔷薇园/天文台/老巷糖水铺；含 `locAssets`/`npcAssets` 视觉绑定、1 条带选项+逐句演出+配音键的专属剧情、1 条一次性里程碑、2 条氛围碎片、3×4 段抵达旁白、`install()` 一键并入）。它**不在 index.html 装载链**，但被 `tests/sample-content.test.js` 8 钉并进真引擎跑：不上线钉 / 自身形制 / checker 零 error 零 warning / `when` 真可满足 / 大地图长出 3 枚新药丸且贴图坐标全走表 / 新 NPC 名牌+立绘差分 / 同种子整局逐字节复放且末账 1684 不动 / 演出表写坏被两码拦下。理由：**文档里的伪代码会烂掉，被测试钉住的数据才不会**。
- 验证基线：`node tests/run.js` **565 passed / 0 failed**（+11：范例 8 + 缓动/幽灵配音 2 + audio 空串 1）。
- ✅ **§1 技能树补建**（commits `2728064`+`ba50fc3`+`fc73c46`；SDD 子代理实现、主控独立复核）——推翻本台账早先「#6 技能树裁定不建」：那条只看到它与五维/绩点重叠，没意识到目标把「可解锁技能树」列为**必备面**；按"不缩水交付"重做，实现口径是「解锁=行动与永久效应，不是第二套成长数值」，从而避开冗余。
  - 数据面 `data/skills.js`：学习/代码/运动/艺术四条线 × 12 节点（tier 递进、`prev` 指同线前置）；`req` 必须是 `rules.evalWhen` 认得的 when 子集（**门槛判定零自造**），`mods` 只允许既有三键，`unlockActions` 指向真实活动 id。
  - 引擎缝 `js/skills.js`：`award`（周结算按「本周有成长的属性维度数」发 0–5 点，纯确定性零 rng，`state.skills.anchor` 同 `expectAnchor` 口径）/ `mods(state,key)`（第三个 mods 生产者：状态卡会过期、技能不会）/ `canTake`·`take`（不满足 ⇒ 逐字节零写）/ `unlockedActions`。三消费口接线：`fatigue.energyCap`、`main` 过夜恢复、`exams.settleExam`；`map.actionsAt(loc, state?)` 加**可选第二参**（不传即逐字不变，旧 vm 清单零破坏）。
  - 呈现面：设置条「技能」钮 → 技能树浮层（**第五类可交互浮层入 `openOverlay` 单闸**，闸内冻结推进）；门槛不足钮 disabled 且把 reasons 中文化（「需学业≥2，现在 0」）——裁决在引擎，文案只换皮。
  - 存档：`state.skills={points,taken,anchor}` 加字段不 bump 版本，`sanitize` 给旧档补基线。
  - 22 条钉（`tests/skills.test.js` + `ui-smoke` 单闸扩钉）：零扰动 / 末账 1684 不破 / 同 seed 逐字节 / 装载对照（不载 skills.js 去掉 skills 键即同旧态）/ award 确定性 / 三门槛各自拦下且零写 / 三消费口各一钉 / `actionsAt` 前后差 / 跨节点去重 / 旧档补基线 / 浮层与「修习是唯一写点」/ 解锁行动并进地点栏 / 数据字段白名单 / **可达性**（顶格五维 + 充裕点数可修满全树，门槛落在 `ATTR_CAP=[0,10]` 真能到达的带上）/ index.html 装载链 / ES5 纪律。
  - **真浏览器实测**（Edge `file://`，非假 DOM）：技能浮层 4 线 12 卡、点数余额文案、0 点时 12 枚修习钮全 disabled、开它挤出课表/笔记本/地点弹窗/手机且自身入闸、关闭回 `off`；`.scene-portrait` 计算样式 `transitionProperty: max-height, opacity, transform, scale`（各 .3s）+ `transformOrigin: 100% 100%`，挂 `cam-in` 即 `scale:1.05`、摘掉即 `none`（**审后重要#1 的缓动在真浏览器里确实生效，不再是 CSS 文本钉**）；`.scene-bg` `transitionProperty: scale` + `cam-in ⇒ 1.04`；范例文件运行时 `install()` 后 locations 41→44、npcs 4→6、事件池含 `demo-poet-001`、`v-demo-poet-hello` 登记成功。**console 消息 0 条**。
- 验证基线：`node tests/run.js` **587 passed / 0 failed**（565 + 技能波 22）。

## 目标完成度终审（2026-10-17，逐项对账）
| 目标条目 | 现状 | 证据 |
|---|---|---|
| §1 日程切片/精力消耗/属性产出 | ✅ 既有（4 段 × 7 日 × 18 周，行动耗 `energy` 产五维） | `clock.js`/`activities.js`、`main.test.js` |
| §1 可解锁技能树（学习/代码/运动/艺术） | ✅ **本轮补建** | `data/skills.js` 12 节点 + `js/skills.js` + 22 钉 |
| §1 即时正负面状态（考前突击/恋爱脑/熬夜脱水） | ✅ 三枚同名状态卡 + 倦怠应激，数据表驱动 | `config.STATUSES`、`status-live.test.js` |
| §1 压力↔期望双向拉扯、爆表应激、期望过低减供给 | ✅ | `economy.expectMult` + 周漂移、`st_burnout`、`expectation.test.js` 13 钉 |
| §2 打字机/标点停顿/点跳整句/快进 | ✅（快进取 **Ctrl 已读快进**，Tab 见下方裁定） | `dialogue.js`、P3k-T5 钉 |
| §2 Quick Menu：Backlog/Auto/隐藏UI/单句配音重播/快存读 | ✅ 五件齐（配音重播为钩子面，素材待投） | P3k-T6、f29140e、Quick Menu 钉 |
| §2 立绘呼吸 + 非发言压暗 | 呼吸 ✅；压暗 **N/A**（舞台为单立绘，无同台多角色）| 本表 §37 行裁定 |
| §2 场景切与进出场 EaseInOutCubic 0.25–0.35s | ✅（`--ease-cubic` + `.3s`，本轮补 `scale` 才真正生效） | 浏览器 `getComputedStyle` 实测 |
| §2 视差**或**镜头推拉 | ✅ 取推拉一支（数据驱动 `cams`）；鼠标视差不做 | `stage-cue.test.js`、裁定见上 |
| §3 扁平高对比日系 / 毛玻璃+1px 亮描边 / 统一色 / 按钮四态+微悬停 | ✅ P3e Token 收口波 | `styles.test.js`（AA 对比、token、媒体查询钉） |
| §3 手机 APP / 日程手账形态 | ✅ 睡前手机 + 课表 + 笔记本 + **技能树浮层** | ui.js 四组浮层 + 单闸 |
| §3 数值变动浮动飘字 + 跳动 | ✅ | `.float-num`/`.punch` 钉 |
| §4 数据驱动解耦（好感/地点/事件/选课/技能表全部外置） | ✅ `locAssets`/`npcAssets`/`AUDIO.voice`/`STATUSES`/`EXPECT_*`/`data/skills.js` | `data-driven-visual.test.js`、范例 8 钉 |
| Phase4「Mock 2 角色 + 3 地点」 | ✅ 真数据 + 测试并进引擎 | `data/samples/ext-content-sample.js` |
| 交付物 FRAMEWORK_GUIDE.md | ✅ 架构/模块地图/加 NPC·立绘·剧情/加地点·日常事件/技能树/自检清单 | 仓库根 |
| 工作流：自审 + 测试 + Console Error-Free | ✅ 变异证据 4 处各恰 1 红；`node tests/run.js` **587 passed / 0 failed**；`tools/coverage.js` 零「有地点无内容」；浏览器 console **0 条消息** | 本台账 |

**Tab 裁定（待你可覆）**：目标原文「长按 Ctrl/Tab 快速快进」只实现了 Ctrl。理由：2026-10-16 我就该口径问过你，你选的是「Ctrl 只跳已读、遇未读停」+ 自动播放；而把 Tab 抢成快进会废掉键盘焦点导航（ADV 里选项钮只能靠 Tab 抵达），属无障碍回归。若你更看重原文字面，说一句我就在 scene 相绑 Tab（保留 Shift+Tab  traversing）并补钉。
**验收基线**：`node tests/run.js` 587 passed / 0 failed；分支 `feature/game-polish-loop` HEAD 见 `git log`；**未 push、未 merge、未开 PR、未碰 main**。

## 2026-10-20 · 剧本杀式信息揭示 × 二级窗口 × 动效波（661 绿）
用户口径：界面是最大问题——很多二级窗口没有、玩法不可视化；要剧本杀手感、逐步探索获得重要信息；要更多动画；这次出成品。
- 先调研后施工：`docs/DEEP_RESEARCH_剧本杀式探索与界面可视化.md`（436 行、带出处：Obra Dinn/Her Story/逆转裁判/疑案追声/极乐迪斯科、MDN/WAAPI/Material motion/NN-g）、`docs/superpowers/specs/2026-10-20-剧本杀式信息揭示与界面可视化.md`（口径与六波计划）。
- **W1 案件引擎**（`c6f6a9e`+`2a18c8a`）：`state.case` + `data/case.js` + `js/case.js`（start/add/list/chapterOf/canAccuse/accuse/verdict/progress，零 rng）+ `effects.addClue` + checker 两码 + sanitize 补基线；15 钉。
- **W2 手机壳 + 学业页**（`2e1737f`）：`phonePage` 二级窗口外壳 + 学业（GPA/学分/挂科/prep/出勤）；9 钉。
- **W3 线索墙/推理板**（`1c10ab5`）：线索卡（锁定卡不泄密）、索引几何 SVG 连线、章节刻度、线索详情与关联 chip、指认/收束/复盘、新线索 toast 与角标；12 钉。
- **W4 案件内容**（`d12f678`…`13e1074`）：12 线索（start + 11 条 `eventsCase`，全部 `case_started` 门控，`layer:'case'` 插在 main/scripted 与 npc 之间）、真相段与三收束 epilogue、checker/coverage 接入；14 钉。
- **W5 关系/日程/结局图鉴**（`3b26be0`…`f42f710`）：五阶段与友情线标签、只读 intel 出没、相关线索；7×4 周历 + 预约；localStorage 全局结局册 + 本局五维；12 钉。
- **W6 账本/帮助/动效**（`c32ba69`…`85a52ff`）：收支摘要（明示事件账未入账）、状态卡/技能/键位帮助、立绘表情交叉淡入、结局逐行入场、线索详情滑入、列表 stagger；10 钉。
- 走查修复：①地点弹窗曾遍历 `npc.schedule` 直接摊开真相（`6208ede` 改为只渲染 intel 信念）；②案件事件窗 [2,6] 会让第 8 周才启动的玩家永久缺章（`88b9fb1` 全部开到 17/18 周 + C15 钉）；③日程页把考试周逐格打「考」28 格（`6e30386` 改周级提示）；④账本时段名/下标两形兼容。
- 真浏览器（Edge `file://`）实测：手机 10 宫格；学业 GPA/学分/挂科；线索板 12 卡/12 连线/3 指认，正确指认→收束→真相与 epilogue 文本；关系页只显示已打听的出没；日程 28 格、0 个 has-exam、周级「本周是考试周」；账本时段中文；结局册写入 `ucls:gallery`；`.clue-thread` 过渡 `stroke-dashoffset .5s`；`app-tile-in .24s`；**console 消息 0 条**。
- 验证：`node tests/run.js` **661 passed / 0 failed**；`node tools/coverage.js` 未发放线索 0、死事件 0。
- 未验/留口：截图面仍 0×0（用户眼验）；案件在真实整局中的发放密度未做策略模拟（结构性可达 + coverage 已证）；配音素材仍等用户投；「复盘时间线」与案件结果对结局文案的差分未做（按调研冲突 #4 不承诺改结局判定）。

## 2026-10-23 · 仪表盘排程 × 设置收口 × 按钮贴图 × NPC 故事线（686 绿）
用户口径：进化出「中国式家长」式回合制仪表盘资源管理 + 排程养成操作页；每个按钮要有贴图；设置类按钮收进设置界面；调研 NPC 性格并写人物简介/故事简介（要有波澜，尤其可攻略角色）。
- **仪表盘/排程**（`46bf436`）：手机 11 格新增「计划」；8 张资源卡（钱包/精力/疲劳/压力/期望×乘子/加权 GPA/已修学分/本周已走）、7×4 排程网格、页内行动选择器、预计推演（精力/钱包/疲劳 + 关门/时段/真见底警告）；执行本段/今天/到事件只写既有的 `location`+`pendingAction` 再走 `onAdvance`，遇事件必停、选项不代点；计划只活 mount 闭包（`planSlot`），不入存档。
- **真 bug 修复**（`26ec803`）：预计推演旧实现任何净消耗都喊「精力可能见底」；改为 `当前精力 + 计划净额 < 0` 才报，并补两向钉。
- **设置收口**（`46bf436`）：底栏 13 控件→手机/计划/设置三钮；速度/快存/快读/自动/重播/backlog/课表/笔记本/技能/引导/dev 进常驻设置页（存档/阅读/面板/引导/开发者五组，原按钮实例原 handler，单闸互斥）。
- **按钮贴图**（`c6992d7`+`15edb55`+`97a9409`）：ImageGen 生成、System.Drawing 裁掉边框/水印，入库 `assets/img/ui/btn-paper.png` + 13 枚 840×840 图标；裸 `button` 与 `button[class]` 双档接纸纹（class 规则会盖掉裸选择器，故提权）；地点照片药丸用内联背景，保持照片不被覆盖；真浏览器实测 tile/bar 按钮 `background-image=...btn-paper.png`、11/11 图标 `naturalWidth>0`、照片药丸仍是 `bg-*.png`。
- **NPC 人物/故事**（`bb9fec7`+`33f18fa`）：`docs/NPC人物与故事线-2026-10-23.md`（调研出处 + 四人总表 + 性格解剖 + 故事简介各含反转 + 三幕场景 + 案件关系 + 台词/细节 + 既有文本对账）；`data/npcs.js` 增 `bio`/`story`；关系页常显简介，档案按钮展开故事，阶段≥2 或 `keyevt_3` 才解锁；5 条 `npc-bio` 钉守「简介不泄剧透 / 未解锁不进 DOM / 零写 state」。
- 验证：`node tests/run.js` **686 passed / 0 failed**；`tools/coverage.js` 未发放线索 0/死事件 0；真浏览器 console **0 条**；设置页/计划页/关系档案/图标/贴图计算样式均实测。
- 留口：排程不入存档（方案明确只活本局，刷新即清）；NPC 三幕场景是写作稿，尚未逐场接事件（人物简介/故事简介已进游戏）；贴图是「一套纸纹 + 13 枚入口图标」，不是为每个行动/选项单独出图。

## 2026-10-23 追加 · 地图标签悬停命中性（692 绿）
用户反馈：鼠标一放到地点标签上，标签跳得太厉害，点都点不到。
- **根因**：`.loc`/`.map-gate` 靠 `transform: translate(-50%,-50%)` 居中；全站 hover 的 `transform: scale(1.03)`（以及 reduced-motion 的 `transform: none`）把整条 transform 覆盖掉 ⇒ translate 丢失，悬停瞬间标签向右下跳半格；旧的 `.loc:hover scale(1.16)` / `.loc.selected scale(1.12)` 又在鼠标下扩大目标，抖动叠加。
- **修法**（`98cc59b`+`55795a3`）：全局 hover 位移规则排除 `.loc`/`.map-gate`；地图控件 hover/selected/active 一律保留 `translate(-50%,-50%)`，只用描边/金环/亮度反馈；selected 用 accent 环与 hover 金环区分；命中区 30→34px 高、64→72px 宽，校门钮 34px；补 `focus-visible`；`index.html` 的 base/ui.css 加 `?v=20261023`（file:// 下浏览器缓存旧 CSS 的问题在排查中实锤：旧表只加载 45 条规则，连 inline 样式都不刷新）。
- **验证**：`node tests/run.js` **692 passed**；真浏览器 hover 前后 `getBoundingClientRect` 与 `transform` 完全一致（45×34，translate -22.5/-17，`matchedHover=true`），不再跳；6 条 `map-hover` 钉锁「不含 scale / 全局 hover 排除 / reduced-motion 不 transform:none / 命中区 / selected / 缓存串」。
- 环境备注：该自动化页面的 `:hover` 声明不生效（连临时 injected `!important` 与 inline style 都不刷新 computed style），故「悬停的描边/亮度反馈」以 CSS 级联与静态钉为准；用户真机刷新（带版本串）即可看到。

## 2026-10-23 追加 · 抵达旁白后直接选行动结算（693 绿）
用户反馈：到了地点、滚动文本放完还要手动点「推进本段」，多一步。
- **改法**（`6e47df0`）：`showArrivalChoices()` 在旁白播完后直接在本段舞台列出该地点当前可用行动（带 `精力/¥/疲劳` 角标）+「先不行动」；选中行动写入 `pendingAction` 后立即走 `onAdvance()` 结算本段；事件仍优先、选项仍由玩家点；课段给「去上课/先不行动」；无可用行动或无旁白地点保持旧行为（直接回 plan）。
- **边界**：选择器只是展示，零写 state、零 rng；「先不行动」回 plan 且 state 逐字节不变；`actionsAt` 传的是地点对象（传 id 会在 `.slice` 处炸，测试已抓住）。
- **验证**：`node tests/run.js` **693 passed**；真浏览器实测一食堂抵达旁白后出现「食堂吃饭（¥−12）/ 先不行动」，选吃饭后 slot 1→2、钱 2000→1988、history 记 `meal`、scene 收起；console 0。

## 2026-10-23 追加 · 五条 UX 建议全落地（719 绿）
用户「全都安排上」：
- **主屏推进一天 / 推进到事件**（`0e179a4`）：主钮旁两枚副钮，只反复调既有 `onAdvance()`；事件即停、选项不代点；一天停日界/睡前手机，到事件跨日（周内日结算收起续推、周界保留）；浮层/终局/场景/选课相 no-op；一天 8 段/到事件 40 段上限。
- **行动成本补疲劳**（`45df683`）：主屏 `.act-cost` 在精力/金钱后追加 `±N疲劳`，零新数据。
- **今日提醒卡**（`0e179a4`）：主屏 `.today-card` 列今天剩余课、今日待赴约、考试周、线索可指认；只读 state、零 rng；课段走 renderClass 也挂。
- **计划留存 + 套用上周**（`a5a27c1`）：计划仍只活 mount 闭包；`ucls:plan` 按 seed+周留最近 4 周，挂载/读档回灌当前周；计划页「套用上周（整周替换）/清空本周」，坏档/无存储软失败。
- **地图搜索 + 最近去过**（`a5a27c1`）：`.map-tools` 常驻地图外，按名称/区域过滤当前视图药丸、清空恢复；`ucls:recent` 最近 5 个地点，点 pill 复用 `arriveAt` 手动前往；输入只重画地图、不重建输入框。
- **验证**：`node tests/run.js` **719 passed**；真浏览器实测推进一天 day2→day3（4 段+睡前手机）、搜索「图」26→1→清空 26、最近去过写入 `["lib"]` 并显示图书馆主馆、计划落盘/重挂回灌/套用第7周 1 段；console 0。新增 `play-bar`/`plan-persist`/`map-tools` 三套钉。

## 2026-10-23 追加 · 对话框毛玻璃 × 细节美化（725 绿）
用户口径：把很多对话框改成透明毛玻璃质感，显得更高级；同时优化其他能变美观的细节。
- **先调研后施工**：`docs/DEEP_RESEARCH_毛玻璃质感与界面精致度-2026-10-23.md`（NN/g 玻璃定义与误用、MDN `backdrop-filter`/`prefers-contrast`/`prefers-reduced-transparency`、WCAG 1.4.3/1.4.11、Safari 前缀 BCD issue；含 alpha 反推、最坏背景对比度表、性能边界与降级矩阵）。
- **Token**（`styles/base.css`）：`--glass-tint`（浅 .82/深 .84，只给 `--fg` 正文面）、`--glass-tint-strong`（两主题 .90，给带 `--muted` 小字/大面积阅读面）、`--glass-line`、`--glass-edge`、`--glass-shadow`、`--glass-filter: blur(12px) saturate(1.18)`、`--glass-sheen`；高对比/降透明偏好统一回退 `--panel` 实底并关 blur/sheen。
- **表面**（`styles/ui.css`）：`.scene-lines`/`.scene .choices button` 换 tint + sheen + 发丝边 + 顶部高光；选项不再吃纸纹（`background-blend-mode: normal`，纸纹不透明会杀死玻璃），hover 升 strong + 金边；`.loc-card` strong + sheen（`.loc-modal` 已虚化背后，不再叠第二层 blur）；`.settings-sheet`/`.tut-bubble`/`.clue-toast` strong + blur；`.notebook`/`.timetable`/`.skill-tree` strong + sheen 但不 blur（全屏大面积高斯拖帧）；`.arrival-pick-hint` 改小玻璃胶囊，避免浅字直接压场景图。
- **细节**：`::selection` 走 accent/on-accent；滚动条 `scrollbar-color`/`::-webkit-scrollbar-thumb` 走 token；浮层与地图加 `overscroll-behavior: contain`；今日卡/地图工具条/资源卡补同一套 sheen + 顶部高光（流内不 blur）。
- **测试**：新增 `tests/glass.test.js` 6 钉——token alpha 下限、blur 8–14px、最坏纯黑/纯白合成后 `--fg`/`--muted` 过 AA 4.5、降级媒体查询、9 个表面 token、blur 只给局部浮层、选区/滚动条/滚动链。`node tests/run.js` **725 passed / 0 failed**。
- **真浏览器**（Edge `file://` + `?v=20261023d` 强制刷新）：`hoverFine=true`；浅主题 `.scene-lines` bg `rgba(246,248,249,.82)` + blur `12px` + 发丝边 + `--sh-2` + 内高光；`.scene .choices button` bg `.82` + `blend normal` + blur；`.settings-sheet` bg `.90` + blur + overscroll contain + scrollbar token；`.loc-card`/`.notebook`/`.timetable`/`.skill-tree` bg `.90` 且 `blur:none`；`.today-card`/`.map-tools` 有 sheen + 顶部高光、`blur:none`。深主题 `body` tint `.84`、对白 `rgba(24,32,42,.84)` + blur、文字 `rgb(236,230,216)`；设置/浮层 `.90`。console **0 条**。
- **留口**：自动化页 `visibilityState=hidden` 且截图面仍 0×0，故最终观感仍需你刷新眼验；本页曾出现 `:hover` computed 不刷新的旧问题，选项 hover 的 strong/金边以 CSS 级联与静态钉为准。

## 2026-10-29 · 内容密度波 · 四层落地（731 绿）
用户口径：单周目目标随意、看能做出多少；该修的都修；四个层次全做；现有四人深挖；一次做完。
- **P0 调度**（`22789ee`）：`js/events.js` 新增 `cooldownDays`（按天、绝对段号差）与 `state.eventCooldowns`（纯 JSON、零 rng、旧档 sanitize 补 `{}`）；`eligible` 读冷却。`mn-002` 从 `week[1,18]` 改 `week[1,4]` + `cooldownDays:9999`，`sc-007` 加 `cooldownDays:9999`；不改 once/桶序，避开 seedMainline 抽序钉。`AMBIENT_WEEK_CAP` 9→12。
- **NPC 三幕卡**：`data/events/social.js` 新增 `arc()` 构造器 + 40 张卡（林/赵/陈/小满各 10），每卡 3 选项、阶段闸、地点/时段/周窗、可选事件 CG；`eventsSocial` 37→77。
- **内容原子**：`data/events/ambient.js` 新增 `amb()`/`fest()` 工厂 + 55 条地点 micro-event（30 条通用 + 25 条核心路线补密，`cooldownDays` 5–6）+ 12 个校园节点（迎新/社团招新/运动会/期中/秋游/歌手/冬至/冲刺/跨年/招聘/考试/毕业，once + 周窗）；ambient 47→114。
- **视觉**：ImageGen 生成小满 neutral/happy/worried 三立绘（768×1024）与 4 张关键 CG（林礼堂/赵早点摊/陈实验室/小满打烊，1792×1024），入库 `assets/img/portrait/p-xiaoman-*.png`、`assets/img/bg/cg-*.png`；`js/ui.js` 补 `NPC_PORTRAIT/NPC_MOODS npc_xiaoman`；四条关键卡接 `scene.bg`。
- **修掉的旧口**：`mn-001` 的 `scene.bg:'dorm'` 指向不存在的 `assets/img/bg/dorm.png`，改为 `bg-dorm`（现所有 scene.bg 均可解析）。
- **验证**：事件池 178→**285**（scripted 33/main 50/ambient 114/social 77/case 11）；事件正文 31,393→**44,469 字**；全库叙事约 **65,530 字**；`node tests/run.js` **731 passed / 0 failed**（新增 `content-density.test.js` 6 钉）；coverage 未发放线索 0/死事件 0；真浏览器 `eventsSocial=77/ambient=114/arcs=40/fests=12`，7 张新图 naturalWidth>0（立绘 768×1024 / CG 1792×1024），Xiaoman 立绘与 cg-xm-shop 背景探针 src 正确，**console 0 条**。
- **曝光对比（普通作息 504 段）**：事件遭遇 143→**230**；独特事件 19→**38**；无事件段 361→**274**；最高重复 125（mn-002）→**28**。内容密度测试把该口径钉成 ≥180 次/≥35 独特/≤35 重复/≤330 空段。
- **留口（诚实）**：本轮做的是四层的最小可交付，不包含新社团/兼职/收集/心愿系统、音频、全量资产矩阵；40 张 NPC 卡是“每场 3 选项的精简版”，不是 2,000 字长场；小满/BGM 等都还没有语音；新 CG/立绘的 AI 水印与审美仍需用户眼验；事件池总量 285，距离调研的 350–450 仍有空间。
