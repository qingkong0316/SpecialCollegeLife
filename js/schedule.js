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
      if (slotName === 'golden') return undefined;         // 黄金段不排课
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
