// js/state.js
(function (root) {
  'use strict';
  function createInitialState(seed) {
    return {
      seed: seed >>> 0,
      week: 1, day: 1, slot: 0,
      ended: false,
      settledCount: 0,
      attrs: { stress: 0 },
      resources: { money: 2000, energy: 100, fatigue: 0 },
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
      appointments: []
    };
  }
  root.Game = root.Game || {};
  root.Game.state = { createInitialState: createInitialState };
})(typeof globalThis !== 'undefined' ? globalThis : this);
