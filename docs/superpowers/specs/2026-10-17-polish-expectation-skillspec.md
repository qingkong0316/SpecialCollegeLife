# polish-loop mini-spec：期望度双向拉扯 + 压力应激 +（技能树裁定）

> 目标 Design Spec §1「压力与期望动态平衡 / 脑力·技能树」的口径与落地方案。默认**加法式、中性接入**：不重开 P3d 蒙特卡洛调好的经济，仅新增一层可被配置调的拉扯。

## 1. 期望度 expectation（0–100，新 state 字段，基线 60）
- 语义：**父母/导师对你的期望水位**。高=信任你、正常供给生活费；持续摆烂→期望下滑→**削减关键资源供给**（生活费乘子<1）→更缺钱→更焦虑→压力↑→表现↓→期望再降（负向螺旋）；反过来考好→期望回升→供给稳。
- **默认中性**：基线 60 落在中性带（≥45）→生活费乘子 =1.0 ⇒ 现有 `economy.test` 发放周仍 2000、personas 断言的是日程**类别计数**（非金钱）不变、同种子逐字节复放不破。只有跌破阈值才生效。
- 乘子（config 可调）：`e≥45 → 1.0`；`30≤e<45 → 0.85`；`e<30 → 0.6`。
- 漂移（tickWeek 末，纯确定性、零 rng、零时钟）：`Δ = -6×本周新增挂科数 - (stress>70 ? 4 : 0) + (本周学业维增长>0 ? +5 : 0)`，钳 0–100。无考试/无学业增长的早期周 Δ=0 ⇒ 保持基线。

## 2. 压力爆表 → 心理应激（走状态，不走事件队列）
- stress≥90 时施加一个确定性 debuff 状态 `st_burnout`（burnout，dur 2，mods.energyCap -8）。
- **为何用状态而非 queueEvent**：注入事件队列会改变 pickFor 抽取序 ⇒ 破同种子逐字节复放与既有 events 钉；状态是 `state.statuses` 追加，默认 persona 高压段才触发、且只压 energyCap（不碰 rng/事件流）⇒ 复放安全。
- 触发点在 `main.step` 跨日块 `tickStatuses` 之后（守卫：无 rng）。

## 3. 技能树裁定（避免与既有五维冗余）
- **决策：不新建平行"技能树"系统**。当前 `attrs` 五维（academic/network/experience/self/selfreliance）+ `courseGrades`（每课绩点/gpa/出勤）+ `prep`（复习进度十分位）已构成"可成长、可解锁（选课/社团门槛）"的能力面。再叠一棵独立技能树会与五维/绩点语义重叠、增加认知与维护成本，违反 DRY/无冗余。
- 目标的"技能树（学习/代码/运动/艺术）"由 **五维 + 课程类别（major/lab/free/soft）+ 活动 category（study/work/social/leisure/rest）** 承载；`config.STATUSES`/活动表即"填表扩能"的入口。
- 若后续确有"节点式解锁"需求，应在 `data/` 以配置追加"能力卡"，由既有 `enrollment`/`activities` 消费，不改核心逻辑——即符合验收"只需填表扩充"。

## 4. 落地边界（本轮）
- 实现 §1 期望度（state 字段 + config + economy 乘子/漂移 + 复放安全）与 §2 burnout 状态触发；§3 仅出裁定不写码。
- HUD/睡前手机显示期望一行；不新增第 5 张 stat-card（避免既有 HUD 计数钉churn）。
- 全量测试须绿、economy/personas/replay 既有钉不动（默认中性验证）。

## 5. 交付对账（已落地）
- 落点：`js/state.js`（`expectation` + `expectAnchor` 锚点）、`js/economy.js`（`expectMult` / `tickExpectation` / 发放周乘子）、`js/main.js`（跨日 `st_burnout` 触发）、`js/ui.js`（睡前手机小结 + 「家庭群」打折通知）、`data/config.js`（`EXPECT_*` / `STRESS_BURNOUT` 全可校）。
- 漂移两处口径补充：
  - 挂科数**下降**（final 覆盖 mid 且及格）按同额回升 ⇒ 「补考过了，家里看法缓过来」，与只罚不奖相反，符合惩罚配对回报。
  - 供给按**结算前**水位发放，之后才漂移 ⇒ 本周表现影响下周，不追溯已到账的钱。
- 默认中性实证：一次性对照探针（20 组 headless/persona 整局）改动前后 money/energy/fatigue/attrs/statuses 逐字相同，`expectation` 恒 60；`.superpowers/` 属工作区不入交付。
- 测试：新增 `tests/expectation.test.js` 13 钉 + `tests/ui-smoke.test.js` 2 钉 ⇒ 533 passed / 0 failed（原 518）。
