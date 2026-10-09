# 大学生活模拟器

纯前端、零安装的「过完自己大学一学期」文字冒险：一学期 = 18 周 = 504 个半天段（早/中/晚课/黄金），玩家每一拍只做三个动词——**去哪 → 做什么 → 结算**，四年人生算术里最稀缺的是那 126 个黄金段。

- 引擎与内容彻底分离，内容是人能直接读的 `.js` 数据文件
- 权威设计口径：[`docs/superpowers/specs/2026-10-08-univ-life-text-adventure-design.md`](docs/superpowers/specs/2026-10-08-univ-life-text-adventure-design.md)（下称**总纲**；§16 是口径变更记录表，改任何数字前先查它）
- 玩家自主性红线（总纲 §1.3）：**约束可违反、代价必须真实**（翘课/夜不归宿/双线都不禁止，只递账单）；**成功 = 五维结局匹配，不按绩点定档**

---

## 怎么玩（不需要任何工具）

双击 [`index.html`](index.html)，浏览器直接打开即可，`file://` 下就能跑：不联网、不起服务器、不装 Node、不跑构建。

当前阶段你看到的是**引擎骨架 + 真实资源账**，不是成品游戏：

- 「下一段」按钮逐段推进 504 段，状态行显示 周/天/段、已结算段数、**钱 / 精力 / 疲劳**
- 每日/每周自动扣费已生效：餐饮 30/天，跨周扣杂费 35 + 弹性日常 217，第 5/9/13/17 周各发生活费 2000（第 1 周的份额作为初始资金），疲劳按周结算并 clamp 到 0–80
- **还不好玩，两处原因**：① 初始状态 `courses` 是空集——「选课 → 占段」引擎已就位，但还没有给玩家选课的入口；② 没有行动菜单（属 P1b）。所以现在 504 段全是「空置」：精力与疲劳一动不动，只有自动扣费在走
- 空跑一学期的账目是**可核对的**：生活费共 10000 − 固定与弹性支出 462/周 × 18 周 = **期末 money 1684**（PR #1 记录）
- 这是预期状态，不是 bug。真正的「每段账」目前靠三种人格 headless 跑出来看，见 [`tests/personas.test.js`](tests/personas.test.js)

## 怎么跑测试（仅开发，需要 Node）

```
node tests/run.js
```

- 用 Node 内置 `vm` 沙箱加载全局风格文件 + `node:assert`，**无测试框架、无 npm 依赖**
- 逐条打印 `ok - <文件> > <用例>`，末尾输出 `N passed, M failed`；有失败则退出码非 0
- 测试文件位于 [`tests/`](tests/)（12 个 `*.test.js`，沙箱装载器是 [`tests/harness.js`](tests/harness.js)）
- P1a 交付时的记录是 `66 passed, 0 failed`（含 P0 全量回归「点满 504 段并结算」），见 PR #1
- Node 只用于开发期验证；玩家侧永远不需要它

---

## 当前状态

| 阶段 | 内容 | 状态 | 对应文档 |
|---|---|---|---|
| **P0** | 引擎骨架：四段制日历、纯 JSON 状态、种子 RNG、最小 UI 循环（无内容） | ✅ 已交付 | 计划 [`docs/superpowers/plans/2026-10-09-univ-life-p0-engine.md`](docs/superpowers/plans/2026-10-09-univ-life-p0-engine.md)；依据总纲 §14 |
| **P1a** | 世界与经济**逻辑**：课表占段、地图可达、固定字段行动、每日/每周自动扣费、按周疲劳 + 三种人格段预算验收 | ✅ 已交付（PR #1 已并入 `main`，终审 4 项修复见提交 `6c20bb0`） | 设计 [`docs/superpowers/specs/2026-10-09-univ-life-p1a-world-economy-design.md`](docs/superpowers/specs/2026-10-09-univ-life-p1a-world-economy-design.md)；计划 [`docs/superpowers/plans/2026-10-09-univ-life-p1a-world-economy.md`](docs/superpowers/plans/2026-10-09-univ-life-p1a-world-economy.md) |
| **P1b** | galgame 呈现层：打字机、`reply` 播放、立绘表情差分、backlog、快进已读、行动/地点菜单 + 10 条脚本事件 | 🚧 进行中（设计文档已写，落在分支 `feat/p1b-presentation`，**尚未并入 `main`**；实现提交还没有） | 设计 [`docs/superpowers/specs/2026-10-09-univ-life-p1b-presentation-design.md`](docs/superpowers/specs/2026-10-09-univ-life-p1b-presentation-design.md)（**当前只在 `feat/p1b-presentation` 分支上**，`main` 里还读不到）；实现计划尚未出 |
| **P2** | 引擎层：`rules` 条件求值、`effects` 原子效果、三层事件抽取、`save` 存档、`tools/checker.html` | 📋 未开工 | 总纲 §12、§13、§14（无独立 spec/plan） |
| **P3** | 关系网 + 情报侧栏与预约 + 1 个可攻略对象打通 + 考试周 + 五维结局 + 抢课真实胜负 | 📋 未开工 | 总纲 §7、§8、§10、§11、§14 |
| **P4** | 内容量产（450–560 条事件 / 25–40 万字）+ 3 个可攻略对象 + 双线 + 插图 manifest | 📋 未开工 | 总纲 §14 |

等策划拍板的事项集中在 [`docs/open-decisions.md`](docs/open-decisions.md)。

---

## 目录结构（当前实际）

```
index.html              # 唯一入口：普通 <script> 按依赖顺序载入
styles/base.css         # 样式（总纲目标树里的 styles/ui.css 尚未出现）
data/                   # 内容 = 可替换的 .js 数据文件（不是 .json）
  config.js             #   经济/疲劳常数：SLOT_PRICE=200、生活费、餐饮杂费弹性、疲劳档位
  courses.js            #   8 门代表课（四档硬度各 2 门），meets 绝不落 golden
  locations.js          #   41 个地点（校内 26 / 校外 15），region 8 组
  activities.js         #   12 个固定字段行动（自习/复习/休息/吃饭/奶茶/社团/聚会/跑步/家教/便利店/闲逛/上课）
js/                     # 引擎（逻辑层全部无 DOM）
  state.js rng.js clock.js schedule.js map.js economy.js fatigue.js activities.js main.js ui.js
tests/                  # run.js + harness.js + 12 个 *.test.js
docs/superpowers/specs/ # 总纲 + P1a 设计（P1b 设计文档目前只在 feat/p1b-presentation 分支上）
docs/superpowers/plans/ # P0 / P1a 实现计划
大学生活模拟器-设计稿.md / .txt   # 早期分享稿，已过期，仅作沟通材料，不作为实现依据
```

尚未出现、但属于总纲 §12.4 目标结构的目录：`assets/img/`、`assets/manifest.js`、`data/npcs/`、`data/events/`、`data/endings.js`、`tools/checker.html`。

---

## 硬约束摘要（违反任何一条即视为方案错误，总纲 §0 / §12.1）

| 约束 | 落地方式 |
|---|---|
| 双击即玩 | 零命令行、零 Node/npm、零本地服务器、零构建工具 |
| 不用 npm / 依赖 / TypeScript / CI | 纯原生 JS + IIFE；测试只用 Node 内置 `vm` 与 `node:assert` |
| 不用 `fetch()` 读本地 JSON | `file://` 下被 CORS 拦，所以**内容全部是 `.js` 数据文件** |
| 不用 `<script type="module">` | `file://` 下被拦，全部普通 `<script>` + 全局注册到 `globalThis.Game` |
| 不联网、不调模型 | 运行期零网络请求、零 LLM 调用；所有文本内容预置为数据文件 |
| 引擎与内容分离 | `js/` 只读固定字段；策划换真实课表/地点/行动时**只改 `data/*.js` 数组内容，不动引擎** |
| 状态纯 JSON 可序列化 | `Game.state.createInitialState(seed)` 产出纯对象；测试 = 注入状态 + 固定种子 + 断言快照 |
| 带种子 RNG | `js/rng.js` 用 mulberry32，同种子同选择序列 → 结果可复现 |
| 手机浏览器适配 | 触控优先、单手可操作、竖屏可读 |
| 逻辑层不碰 DOM | 除 `js/ui.js` 外全部可在 Node 沙箱里测 |
| 对话要演、数值要藏 | 每个选项的 `reply` 必填（先演 2–5 行再结算）；不写效果飘字（P1b 落地） |

> 一处已知口径待统一：总纲 §12.2 写 `rngSeed`，而 P0/P1a 代码与测试用的是 `seed`（`js/state.js`）。
> P1a 明确不读该字段名，改名与 `save` 模块一起在 **P2** 做（见 P1a 设计 §6）。
