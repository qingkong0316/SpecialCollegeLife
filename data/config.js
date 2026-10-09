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
    FATIGUE_CAP: 80,
    ENERGY_BASE: 100,              // 精力上限基数（总纲 §4.1/§4.2）
    ENERGY_CAP_DIVISOR: 2,         // 精力上限 = ENERGY_BASE − 疲劳/ENERGY_CAP_DIVISOR
    AMBIENT_WEEK_CAP: 6,           // 每周 ambient 事件上限（D-P2 治理）
    SLOT_EVENT_MAX: 1,             // 每段事件上限（总纲 §6.1 一段最多一发；
                                   // =1 时 events.pickFor 同段幂等复返，D-P2-21）
    AMBIENT_COOLDOWN: 8,           // 同 id ambient 冷却时段数
    ATTR_CAP: [0, 10],             // 属性钳制区间
    AFFECTION_CAP: [0, 100],       // 好感钳制区间
    SAVE_KEY: 'ucls:save:v1',      // localStorage 存档键
    SAVE_VERSION: 1,               // 存档 schema 版本
    HARDNESS_SLOTS: { soft: 0.5, normal: 1.0, lab: 1.5, hard: 2.0 },
    TEXT_SPEED: { slow: 1, mid: 3, fast: 8, off: 0 },  // 每 tick 出字数；off=整句即出
    TEXT_TICK_MS: 33,                                  // 打字机帧间隔
    SPEED_ORDER: ['slow', 'mid', 'fast', 'off'],       // 设置按钮循环序
    DEFAULT_TEXT_SPEED: 'mid',
    BACKLOG_MAX: 200                                   // 会话回看缓冲上限（行）
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
