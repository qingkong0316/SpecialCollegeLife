# SpecialLife（大学生活模拟器）项目审阅与 Agent 交接文档

> **交接日期**：2026-12-08 · **仓库**：`e:\SpecialLife` · **Git 基线**：`dc7a08f` + 本地未提交工作区改动（17 个代码/配置/测试文件 + 84 个压缩后 PNG 资源）

---

## 一、项目概览与当前状态

本项目是一个**零构建、纯前端 ES5 IIFE** 驱动的二次元校园生活模拟 + 轻推理文字游戏（双击 [index.html](file:///e:/SpecialLife/index.html) 在 `file://` 下即可运行）。

截至本次交接，已完成 **P0（核心阻塞 Bug）+ P1（数值与结局初调）+ P2（半成品 UI 接线）+ P3（资源压缩与代码维护性优化）+ 游戏感增强**，核心主循环已可从「标题屏 → 投豆选课/退课 → 日常行动/翘课/预约 → 剧情与校园案件推理 → 期中期末出分 → 多结局」完整跑通，全量自动化测试绿灯。

---

## 二、下任 Agent 必守的架构红线（踩坑必读）

本项目在测试套件中有极严格的**静态源码契约**与**确定性复放契约**，改动前务必遵守：

1. **确定性 `rngCounter` 四入口铁律**：只有 `enrollment.pool`、`enrollment.settle`、`exams.settleExam`、`events.ambientPick` 允许推进 `state.rngCounter`。`js/ui.js` 呈现层严禁隐式写 `state` 或烧 `rng`。需要随机性的新机制（如 `intel.whereAt`、翘课点名、日常小暴击）必须走无副作用的派生哈希种子。
2. **禁止 `innerHTML` 契约**（[tests/styles.test.js](file:///e:/SpecialLife/tests/styles.test.js)）：全站 DOM 必须通过 `createElement` / `textContent` 构建，`js/ui.js` 不得出现 `innerHTML`。
3. **禁止 Emoji 与 Dingbats 字面契约**（[tests/ui-smoke.test.js](file:///e:/SpecialLife/tests/ui-smoke.test.js) `E1`）：`js/ui.js` 与 `styles/ui.css` 源码中严禁出现任何 Emoji、方块符 `▮▯` 或 Dingbats 符号（如 `✓`、`✨`、`★` 等，需用纯中文/ASCII 或 CSS 绘制）。
4. **CSS Token 与 Reduced-Motion 切片契约**：[styles/ui.css](file:///e:/SpecialLife/styles/ui.css) 末尾各特性段之后禁止出现裸色值（`#hex`、`rgb()`、`rgba()`），必须全部使用 [styles/base.css](file:///e:/SpecialLife/styles/base.css) 的 `var(--token)`；`@keyframes` 只允许动画化 `transform` 和 `opacity`；不要随意在末尾追加 `@media (prefers-reduced-motion: reduce)`，以免破坏既有测试的切片断言。
5. **`js/ui.js` 单文件加载契约**：仓库内 18 个测试文件硬编码加载单一 `js/ui.js` 并直接读取其源码做静态扫描。若要拆分 `js/ui.js`（当前 3,975 行 / 188.8 KB），必须同步修改 [index.html](file:///e:/SpecialLife/index.html) 及全部测试文件。
6. **二进制图片契约**（[tests/ui-assets.test.js](file:///e:/SpecialLife/tests/ui-assets.test.js) & `ui-smoke.test.js`）：`assets/img/ui/icon-*.png` 须保持 `>= 256x256` 方形 PNG，`btn-paper.png` 须为 `>= 512x256` PNG；`bg-campus-gate`、`bg-library-read` 等 8 张旧图仍被测试显式校验存在，不可直接删除或改扩展名。
7. **音频守卫契约**（[tests/audio.test.js](file:///e:/SpecialLife/tests/audio.test.js)）：`js/ui.js` 中所有 `G.audio.*` 调用必须紧邻 `if (G.audio)` 守卫；`sfx()` 只能传入 `SFX` 白名单四键（`click`、`select`、`settle`、`page`）。

---

## 三、已完成的核心改动清单（相对 `dc7a08f`）

| 批次 | 关键改动与落点文件 |
|---|---|
| **P0 阻塞修复** | 1. **启动与读档**：[js/ui.js](file:///e:/SpecialLife/js/ui.js) `browserBoot` 在有存档或首次启动时均显标题屏；`tryLoadSave` 正确恢复 `enroll`/`plan` 相；[js/tutorial.js](file:///e:/SpecialLife/js/tutorial.js) 全量加 `try/catch`。<br>2. **资源硬约束**：[js/activities.js](file:///e:/SpecialLife/js/activities.js) 新增 `affordReason`；[js/ui.js](file:///e:/SpecialLife/js/ui.js) 在 `renderActs`/`showArrivalChoices`/`onAdvance` 拦截精力或余额不足；[js/effects.js](file:///e:/SpecialLife/js/effects.js) 保留已欠费负余额。<br>3. **写实翘课**：[js/state.js](file:///e:/SpecialLife/js/state.js) 增 `pendingSkip`；[js/main.js](file:///e:/SpecialLife/js/main.js) `settle` 按课程 `rollcallTendency` 判定点名惩罚（平时分 `-4`、压力 `+6`，未抓到 `+1`），并放行该段自选行动与事件；[js/ui.js](file:///e:/SpecialLife/js/ui.js) `renderClass` 提供翘课切换与反馈。<br>4. **交互修复**：`H` 键加入输入框焦点守卫；`renderTargets` 显示中文课名；`choose` 传入 `eventSnap` 修复同段“行动+事件”吞结算反馈。 |
| **P1 平衡初调** | 1. **结局分化**：[js/endings.js](file:///e:/SpecialLife/js/endings.js) 支持 `priority` 排序，[data/endings.js](file:///e:/SpecialLife/data/endings.js) 设为专精结局 `10`、`ed-balance` `5`、`ed-selfreliant` `3`，`ed-discipline` 门槛升至 `academic >= 84`。<br>2. **出分与恢复**：[data/config.js](file:///e:/SpecialLife/data/config.js) 调优 `NIGHT_ENERGY_RECOVER` (`14→24`)、`EXAM_BASE_WEIGHT` (`0.8→0.88`)、`ATTEND_BONUS_PER_SEG` (`0.1→0.25`)，并同步 [tests/state.test.js](file:///e:/SpecialLife/tests/state.test.js) 与 [tools/balance.js](file:///e:/SpecialLife/tools/balance.js)。<br>3. **事件可达**：[data/events/social.js](file:///e:/SpecialLife/data/events/social.js) 将 `arc-chen-07` / `arc-chen-08` 从闭店 `golden` 移至 `evening_class`。 |
| **P2 半成品接线** | 1. **退课入口**：[js/ui.js](file:///e:/SpecialLife/js/ui.js) `renderStudyPage` 在第 1–3 周退课窗口接入 `canDrop` / `dropCourse`。<br>2. **NPC 预约**：[js/ui.js](file:///e:/SpecialLife/js/ui.js) `renderRelationsPage` 接入 `appointments.book` / `cancel`（不泄露隐藏出没表）。<br>3. **状态/文案**：[js/activities.js](file:///e:/SpecialLife/js/activities.js) 喝奶茶触发 `st_coffee`；[data/skills.js](file:///e:/SpecialLife/data/skills.js) 修正 `sk_code_3` 描述与实际效应一致。 |
| **P3 瘦身与维护** | 1. **PNG 压缩**：[assets](file:///e:/SpecialLife/assets) 84 张 PNG 无损降采样，总体积 **160.4 MB → 71.7 MB**。<br>2. **局部刷新与防泄漏**：`renderEnroll` 改为常驻工具栏 + `renderEnrollBody` 局部刷新（实时搜索不失焦）；`mount` 接入 `_unmount` 清理重复监听与计时器；提取 `fmtDelta` 去重。<br>3. **仓库整理**：[.gitignore](file:///e:/SpecialLife/.gitignore) 忽略参考游戏、原图与压缩包。 |
| **游戏感增强** | 1. [js/audio.js](file:///e:/SpecialLife/js/audio.js) 新增零素材 WebAudio 合成音效兜底。<br>2. `buildDayRecap` 根据翘课、熬夜、欠费、高压动态生成睡前手机吐槽。<br>3. 新增期中/期末成绩单卡、NPC 关系升阶里程碑、每周动态小目标、`activities.js` 15% 概率确定性小暴击，以及 `body.high-stress` 警戒暗角。 |

---

## 四、最新实测验证基线（2026-12-08 实跑）

- **自动化测试（`node tests/run.js`）**：**734 passed, 0 failed**（运行于 Node `vm` + `fake-dom`）。
- **内容覆盖率（`node tools/coverage.js`）**：池内 285 条事件，**死事件 0 条，软风险 0 条**，12 条线索 0 遗漏；`appointments.book` 已在生产路径接通；flag 写入 212 键 / 读取 31 键。
- **200 局蒙特卡洛平衡（`node tools/balance.js 200`）**：

| 策略 | 中位 GPA | 中位挂科 | 中位压力峰值 | 200 局结局分布 |
|---|---:|---:|---:|---|
| `scholar` | 3.000 | 0 | 19 | `ed-discipline`: 200 |
| `grind` | 2.500 | 0 | 20 | `ed-discipline`: 181, `ed-balance`: 19 |
| `balanced` | 2.500 | 0 | 21 | `ed-discipline`: 181, `ed-balance`: 19 |
| `social` | 2.429 | 0 | 18 | `ed-discipline`: 156, `ed-balance`: 44 |
| `earner` | 1.500 | 3 | 21 | `ed-warning`: 200 |
| `slack` | 0.857 | 5 | 22 | `ed-warning`: 200 |

---

## 五、遗留问题与下任 Agent 优先交接事项

### 1. 真实浏览器 E2E 与移动端实机走查（P0 优先）
- **现状差距**：全量 734 项测试运行在 Node `vm` + `tests/fake-dom.js` 模拟环境下，**尚未在真实浏览器（桌面/移动端）完成整局实机视觉走查**。
- **建议动作**：启动本地静态服务后，使用浏览器工具走查标题屏、选课页实时搜索、上课/翘课切换、手机「学业退课」与「关系预约」下拉控件、深浅主题下的对比度与窄屏折行，以及 WebAudio 合成音效在首次点击解锁后的实际听感。

### 2. 数值与结局二次精调（从上表实测可见的失衡点）
- **`ed-discipline` 仍偏宽**：`balanced`（181/200）和 `social`（156/200）在正常复习下也会跨过 `academic >= 84`，压住了 `ed-balance` 与 `ed-compassion`。
- **`earner` 挂科偏高**：`earner` 策略中位挂科 3 门（200/200 落入 `ed-warning`），需结合 [js/endings.js](file:///e:/SpecialLife/js/endings.js) 中 `selfrelianceScore`（目前开局生活费 `money / 3` 就足以让几乎所有人拿到 `100`）重调兼职收益、精力消耗与打工结局触发条件。
- **压力系统存在感仍偏低**：所有策略 `peakStress_med` 仅 `18–22`，正常流程很少触及 `stress >= 70`（`high-stress` 暗角）或 `STRESS_BURNOUT = 90`（`st_burnout`），建议在高压课业/兼职/连续行动上增加适度压力传导。

### 3. 尚未接通或深度不足的模块（按需推进）
- **分支 Flag 回收**：当前事件写入 212 个 flag，仅读取 31 个（约 85% 未参与后续剧情或结局分支），建议为主线与 NPC 个人线选择补充跨周/结局呼应。
- **真实音频资产**：[js/audio.js](file:///e:/SpecialLife/js/audio.js) 的 `SFX` 与 `data/config.js` 的 `AUDIO.voice` 路径全为空串，`bgm()`/`bgs()` 目前仅记录意图不播音频；若接入 `.mp3`/`.ogg`，放入 `assets/audio/` 并填表即可。
- **边缘休眠机制**：`G.map.travelTime()`（通勤段数）未扣时间、`EARLY_CREDITS_ENDING`（提前修满学分结局）默认关闭、`intel` 中 `course`/`opportunity`/`gossip` 三类暂无内容产出、`cureStatus` 暂无内容调用。
- **移动端加载体积**：`assets/` 已从 160.4 MB 压至 71.7 MB，若要部署公网给手机端流畅访问，可进一步在同步更新 `ui-assets.test.js`/`ui-smoke.test.js` 的前提下转为 WebP。

### 4. Git 状态与发布准备
- 当前工作区有大量未提交修改（含 84 个压缩后 PNG 与 17 个源码/配置/测试文件）。交接后建议先征求用户同意再分批提交（如拆分资产提交与代码提交），避免混淆后续 diff。

---

## 六、交接验证命令速查（PowerShell / Node）

```powershell
# 1. 全量单元测试（含静态契约与 fake-dom 冒烟）
node tests/run.js

# 2. 事件覆盖率、死事件/软风险与 flag 读写统计
node tools/coverage.js

# 3. 200 局六策略蒙特卡洛数值模拟
node tools/balance.js 200
```
