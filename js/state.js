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
      weekFatigueAccum: 0,
      history: [],
      attendance: {},
      intel: [],
      eventQueue: [],
      recentEvents: [],
      weekAmbientCount: 0,
      weekAcademicLoad: 0,
      examWindow: 0,
      rngCounter: 0,
      lastReturnHour: -1,
      lastEventSeg: '',            // 同段闸纯 JSON 标记 'w-d-slot|id'（D-P2-21，终审 I4）
      appointments: []
    };
  }
  root.Game = root.Game || {};
  root.Game.state = { createInitialState: createInitialState };
})(typeof globalThis !== 'undefined' ? globalThis : this);
