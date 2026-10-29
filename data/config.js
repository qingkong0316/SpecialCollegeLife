// data/config.js
(function (root) {
  'use strict';
  root.Game = root.Game || {};
  root.Game.data = root.Game.data || {};
  root.Game.data.config = {
    SLOT_PRICE: 200,               // 1 晚间时段 = 200 元（总纲 §1.2 汇率锚）
    ALLOWANCE: 2000,               // 生活费 / 月
    ALLOWANCE_WEEKS: [1, 5, 9, 13, 17],
    MEAL_PER_DAY: 30,
    MISC_PER_WEEK: 35,
    FLEX_PER_WEEK: 217,
    FATIGUE_RECOVERY: 10,
    NIGHT_ENERGY_RECOVER: 14,       // P3d 数值定稿：过夜睡眠回精力（钳 energyCap），rest 为补充面
    FATIGUE_CAP: 80,
    ENERGY_BASE: 100,              // 精力上限基数（总纲 §4.1/§4.2）
    ENERGY_CAP_DIVISOR: 2,         // 精力上限 = ENERGY_BASE − 疲劳/ENERGY_CAP_DIVISOR
    AMBIENT_WEEK_CAP: 12,          // 每周 ambient 事件上限（D-P2 治理；P3i-A 6→9；2026-10-29 内容波 9→12）
    SLOT_EVENT_MAX: 1,             // 每段事件上限（总纲 §6.1 一段最多一发；
                                   // =1 时 events.pickFor 同段幂等复返，D-P2-21）
    AMBIENT_COOLDOWN: 6,           // 同 id ambient 冷却时段数（P3i-A 8→6 更密）
    ATTR_CAP: [0, 10],             // 属性钳制区间
    AFFECTION_CAP: [0, 100],       // 好感钳制区间
    SAVE_KEY: 'ucls:save:v1',      // localStorage 存档键
    SAVE_VERSION: 2,               // 存档 schema 版本（D-P3a-15：1→2，旧档拒读不迁移）
                                   // 约定（P3k-T4）：加字段不 bump 版本——sanitize 会按档内 seed 深拷贝
                                   // 初值补默认；仅语义变更（改名/重构/删）才 bump 并补一条
                                   // MIGRATIONS[fromVersion]。
    SAVE_MIN_VERSION: 2,           // P3k-T4 可迁移下限：低于此整单拒读；[下限,当前) 走逐级 MIGRATIONS
    HARDNESS_SLOTS: { soft: 0.5, normal: 1.0, lab: 1.5, hard: 2.0 },
    TEXT_SPEED: { slow: 1, mid: 3, fast: 8, off: 0 },  // 每 tick 出字数；off=整句即出
    TEXT_TICK_MS: 33,                                  // 打字机帧间隔
    AUTOPLAY_MS: 900,                                  // P3k-T6 自动播放每段间隔（UI 计时，绝不喂 rng）
    SPEED_ORDER: ['slow', 'mid', 'fast', 'off'],       // 设置按钮循环序
    DEFAULT_TEXT_SPEED: 'mid',
    // ---- P3a 抢课/考试/结局常数（spec §2，全部引擎侧可调） ----
    BEANS_TOTAL: 100,              // 投豆总额（总纲 §3.1）
    BEAN_BET_MAX: 60,              // 单门投注上限（P3b star=ds_w/comp/dist；Task2 后
                                   // star 下界 45≤60 ⇒ 顶格重注可争取中签）
    ENROLL_POOL_SIZE: 10,          // 池 = 非 required 可抢条目抽 10（P3b：star 三条恒进 + soft≥1 保证）
    CREDITS_WINDOW: [10, 30],      // 入选学分和窗口（R-P3a-α 下限修正；R-P3b-1 全表口径：
                                   // 保底 14 学分前置计入 ⇒ 保底池兜窗，空投注合法），超限整单拒绝
    EARLY_CREDITS_ENDING: false,      // P3d 主线裁决：默认关——creditsOf 是选课即定常量，满学分玩家会在第 1 周被判定局毁掉整局；真「早定局」需跨学期学分持久层（W5a 第 5 条 spec），机制与钉保留待 P5 开闸    // P3c 早定局开关：学分修满（Σ已选课 ≥ 上面窗上限）且学期未走完
                                   // ⇒ main 跨周闸写 endReason 'credits_early'（ed-early-credits
                                   // 的 cond 串，js/endings.js appliesTo 型闸认领）。false＝整面关闸。
    POPULARITY_LINES: { cold: [5, 12], normal: [10, 18],
                        hot: [15, 25],
                        // R-P3b-γ（用户 2026-10-10 拍板「重注可争取」：star [61,100]→[45,65]，
                        // 60 豆上限下 P(中)=P(line≤60)=16/21≈76%，线档其余调平归 P4）
                        star: [45, 65] },  // 中签线档（R-P3a-α）
    STUDY_PREP_UNIT: 10,           // 1 段复习 = prep 十分位 +10（D-P3a-5）
    CRAM_FROM_WEEK: 16,            // 突击窗口起始周（总纲 §8.2）
    CRAM_GAP_RATIO: 0.5,           // 缺口 ≥ 50% 期末需求 ⇒ 突击成立
    CRAM_ENERGY_MULT: 0.5,         // 突击期 invest 行动精力消耗 ×0.5
    CRAM_PREP_CAP: 0.8,            // 突击期 prep 封顶 80% 需求
    CRAM_STRESS_PER_UNIT: 2,       // 突击期每次 prep 记账 stress+2（D-P3a-7）
    EXAM_BASE_WEIGHT: 0.8,         // P3d 定稿 0.7→0.8：满复习=80+出勤≤10 ⇒ 优等可达 A；0.7 下 prep 顶格也只 70+，全员贴死合格线（蒙特卡洛实证）
    ATTEND_BONUS_PER_SEG: 0.1,     // 出勤加成 = 出勤段数 ×0.1（≤ 上限）
    ATTEND_BONUS_MAX: 10,
    EXAM_JITTER: 3,                // seedRng 微扰 ±3
    FAIL_SCORE: 60,                // score < 60 ⇒ fail
    EXAM_WINDOWS: [[6, 8], [16, 18]],  // examWindow=1 的周区间（D-P3a-11）
    GPA_BANDS: [[90, 4.0], [80, 3.0], [70, 2.0], [60, 1.0]],  // 4.0 制映射（D-P3a-10）
    DIM_KEYS: ['academic', 'network', 'experience', 'self', 'selfreliance'],
    // ---- P3c A3 退课窗口（总纲 §3.1：仅第 1–3 周开放 + 绩点/出勤留痕） ----
    DROP_WINDOW: [1, 3],           // 退课窗口周区间（总纲 §3.1 明文，非调参面）
    // 豆退成率：spec 未写 → 具名常量钉 0=不退（档上无豆余额字段，退豆面与
    // 中签/掉课结果页一并归 P4 拍板；已投豆数由调用方 ledger 展示，不落 state）。
    DROP_BEAN_REFUND_RATIO: 0,     // 归 P4/待用户
    // ---- P3c A4 social/情报/预约 常数（总纲 §7.1/§7.3/§7.7/§10.4；数值皆占位归 P4） ----
    SOCIAL_STAGE_THRESHOLDS_DEFAULT: { 1: 8, 2: 25, 3: 48, 4: 72 },  // 归 P4/待用户
    APPT_KEPT_AFFECTION: 5,        // 赴约兑现好感增量（占位，归 P4）
    APPT_BROKE_AFFECTION: -15,     // 爽约关系代价（§10.4 摩擦的引擎最简面；占位归 P4）
    BACKLOG_MAX: 200,                                  // 会话回看缓冲上限（行）
    // ---- polish-loop 状态效果登记表（正/负面即时状态卡；数据驱动，加新状态=追加此表一项）----
    // kind: buff/debuff；dur: 施加后跨几个「日界」自动消退；mods: 预留数值修饰位（下一波接 energyCap 等）。
    STATUSES: {
      st_late:    { name: '熬夜脱水', kind: 'debuff', dur: 1, mods: { energyCap: -10 } },
      st_coffee:  { name: '咖啡因上头', kind: 'buff',   dur: 1, mods: { energy: 8 } },
      st_sprint:  { name: '考前冲刺', kind: 'buff',   dur: 3, mods: { prepBonus: 10 } },
      st_love:    { name: '恋爱脑', kind: 'buff',   dur: 3, mods: { energy: 6, prepBonus: -8 } },
      st_burnout: { name: '心理应激·倦怠', kind: 'debuff', dur: 2, mods: { energyCap: -8 } }
    },
    // 恋爱脑触发门槛：做社交行动时若任一 NPC 阶段 ≥ 此值（3=暧昧 / 4=在一起）即挂 st_love。
    // 阶段判定单源归 G.social.stageOf（好感阈值在 data/npcs.js stageThresholds，不在此重复）。
    LOVE_STAGE_GATE: 3,
    // ---- polish-loop §2 音频资产登记表（填表即用：配音键 → assets/audio/ 下仓库相对路径）----
    // 值留空或键缺席 = 该音全程静默（js/audio.js 软失败契约）；素材到位后只改本表，零改 js。
    AUDIO: { voice: {} },
    // ---- polish-loop 期望度双向拉扯（默认中性：基线落中性带 ⇒ 生活费乘子=1.0 ⇒ 经济/复放不破）----
    EXPECT_BASELINE: 60,           // 初始父母/导师期望（0–100）
    EXPECT_MID: 45, EXPECT_LOW: 30,   // 阈值带：<LOW 强削减 / [LOW,MID) 轻削减 / ≥MID 满供给
    EXPECT_MULT_LOW: 0.6, EXPECT_MULT_MID: 0.85,   // 发放周生活费乘子（config 可校）
    EXPECT_DELTA_FAIL: -6,                         // 每枚「本周新增」挂科
    EXPECT_DELTA_STRESS: -4,                       // 周结算时压力仍 >EXPECT_STRESS_GATE
    EXPECT_DELTA_PROGRESS: 5,                      // 本周学业维有增长
    EXPECT_STRESS_GATE: 70,
    STRESS_BURNOUT: 90             // stress≥此值跨日施加 st_burnout（压力爆表心理应激）
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
