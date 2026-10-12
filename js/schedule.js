// js/schedule.js
(function (root) {
  'use strict';
  function boot() {
    var G = root.Game;
    function courses() { return G.data.courses; }
    var courseIdx = null;
    G.content.register(function () { courseIdx = null; });
    function courseById(id) {
      if (!courseIdx) {
        courseIdx = {};
        courses().forEach(function (c) { courseIdx[c.id] = c; });
      }
      return courseIdx[id];
    }
    function enrolled(state) {
      return (state.courses || []).map(courseById).filter(Boolean);
    }
    function courseAt(state, day, slotName) {
      // P3d（2026-10-13 用户指令「周末不排课」）：总纲 §2.1「golden 不排课」口径作废——
      // 周末五门迁课（pe/ideolog/history/ds_l/dist）落工作日黄金段后，黄金段可为真课。
      // 引擎侧不加特判：courseAt 与 attendCourse 对四段一视同仁，出勤/精力/疲劳照常。
      var list = enrolled(state);
      for (var i = 0; i < list.length; i++) {
        var m = list[i].meets;
        for (var j = 0; j < m.length; j++)
          if (m[j].day === day && m[j].slot === slotName) return list[i];
      }
      return undefined;
    }
    function isOccupiedByCourse(state, day, slotName) {
      return courseAt(state, day, slotName) !== undefined;
    }
    function weeklyClassSlots(state) {
      return enrolled(state).reduce(function (n, c) { return n + c.meets.length; }, 0);
    }
    function weeklyClassLoad(state) {
      var H = G.data.config.HARDNESS_SLOTS;
      return enrolled(state).reduce(function (n, c) { return n + H[c.hardness]; }, 0);
    }
    function attendCourse(state, day, slotName) {
      var c = courseAt(state, day, slotName);
      if (!c) return null;
      state.resources.energy = Math.max(0, state.resources.energy - c.energyCost);
      state.weekFatigueAccum += c.fatigueWeek;
      state.attendance[c.id] = (state.attendance[c.id] || 0) + 1;
      return { category: 'class', courseId: c.id };
    }
    G.schedule = {
      enrolled: enrolled, courseAt: courseAt,
      isOccupiedByCourse: isOccupiedByCourse, weeklyClassSlots: weeklyClassSlots,
      weeklyClassLoad: weeklyClassLoad, attendCourse: attendCourse
    };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
