// js/state.js
(function (root) {
  'use strict';
  function createInitialState(seed) {
    // 引擎/内容分离：初始资金与精力取自 data/config.js（载入顺序保证 config 先于 state）
    var cfg = root.Game.data.config;
    return {
      seed: seed >>> 0,
      week: 1, day: 1, slot: 0,
      ended: false,
      settledCount: 0,
      attrs: { stress: 0 },
      resources: { money: cfg.ALLOWANCE, energy: cfg.ENERGY_BASE, fatigue: 0 },
      courses: [],
      npcRelations: {},
      flags: {},
      consumedEvents: [],
      readNodes: {},
      location: 'dorm',
      pendingAction: null,
      pendingSkip: false,
      weekFatigueAccum: 0,
      history: [],
      attendance: {},
      intel: [],
      eventQueue: [],
      recentEvents: [],
      // 2026-10-29 内容调度：{eventId: 上次被抽中的绝对段号}。只服务 cooldownDays；
      // 默认空 ⇒ 旧档补 {}；纯 JSON、确定性，不烧 rng（加字段不 bump 版本）。
      eventCooldowns: {},
      weekAmbientCount: 0,
      weekAcademicLoad: 0,
      examWindow: 0,
      // ---- P3a 八字段（spec §2.2；全部纯 JSON） ----
      prep: {},                    // {courseId: 十分位整数}（D-P3a-5）
      courseGrades: {},            // {courseId: {score,gpa,fail,bonus,phase}}
      pendingTarget: null,         // study/review 目标课程 id（D-P3a-6 无目标白过）
      peakStress: 0,               // 压力峰值（自我维扣分项）
      placesSeen: {},              // {locId: true}（体验维）
      enrollPool: [],              // 池抽样结果缓存（决定论回放依赖，D-P3a-2）
      enrolled: false,             // 走过 enrollment.settle 成功路径
      endingId: '',                // 结局 id（Task9 main 挂点调用 endings.resolve 后写入）
      rngCounter: 0,
      lastReturnHour: -1,
      lastEventSeg: '',            // 同段闸纯 JSON 标记 'w-d-slot|id'（D-P2-21，终审 I4）
      appointments: [],
      droppedCourses: [],          // P3c A3 退课清单（窗口内退掉的课程 id，如实可查）
      statuses: {},                // polish-loop 状态效果：{statusId: 剩余段数}；默认空 ⇒ 复放逐字节不变（加字段不 bump 版本，走 sanitize 补默认）
      expectation: cfg.EXPECT_BASELINE,        // polish-loop 父母/导师期望水位 0–100（§1 双向拉扯）
      expectAnchor: { fails: 0, academic: 0 },  // 期望漂移内部锚点（上周结算时的挂科数/学业维），只用于算「本周新增」，非呈现面
      // polish-loop 技能树（data/skills.js 四条线）：points=可花费技能点，taken={节点id:true}，
      // anchor=上次周结算时五维属性快照（G.skills.award 只用来算「本周哪几维涨了」，非呈现面）。
      // 默认三点皆空 ⇒ 新局零 mods、零解锁行动 ⇒ 同种子复放逐字节不变（加字段不 bump 版本，走 sanitize 补默认）。
      skills: { points: 0, taken: {}, anchor: {} },
      // 剧本杀案件（data/case.js + js/case.js）：clues={clueId:{week,day}} 只由内容原子 addClue 写入，
      // hit/verdict 只由玩家显式 accuse/verdict 写入，asked 拦同一错误指认重复扣好感。
      // 默认全空 ⇒ 新局零线索、零旗标、同种子复放逐字节不变（加字段不 bump 版本，
      // 旧档由 save.sanitize 按同 seed createInitialState 深拷贝补默认）。
      case: { clues: {}, hit: '', verdict: '', asked: {} }
    };
  }
  root.Game = root.Game || {};
  root.Game.state = { createInitialState: createInitialState };
})(typeof globalThis !== 'undefined' ? globalThis : this);
