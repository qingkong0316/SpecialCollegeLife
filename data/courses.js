// data/courses.js
(function (root) {
  'use strict';
  root.Game = root.Game || {};
  root.Game.data = root.Game.data || {};
  // golden 绝不出现（总纲 §2.1）。meets 为 {day:1..7, slot:morning|midday|evening_class}。
  root.Game.data.courses = [
    { id: 'math',  name: '高等数学',   credits: 4, hardness: 'hard',   gpaCap: 96,
      meets: [{day:1,slot:'morning'},{day:3,slot:'morning'}],
      energyCost: 20, fatigueWeek: 3, teacher: 't_wang',  rollcallTendency: 'high' },
    { id: 'phys',  name: '大学物理',   credits: 3, hardness: 'hard',   gpaCap: 96,
      meets: [{day:2,slot:'morning'},{day:4,slot:'midday'}],
      energyCost: 20, fatigueWeek: 3, teacher: 't_chen',  rollcallTendency: 'high' },
    { id: 'cs',    name: '程序设计',   credits: 3, hardness: 'normal', gpaCap: 92,
      meets: [{day:1,slot:'midday'}],
      energyCost: 12, fatigueWeek: 1, teacher: 't_liu',   rollcallTendency: 'mid' },
    { id: 'eng',   name: '大学英语',   credits: 2, hardness: 'normal', gpaCap: 92,
      meets: [{day:2,slot:'midday'}],
      energyCost: 12, fatigueWeek: 1, teacher: 't_zhang', rollcallTendency: 'mid' },
    { id: 'lab',   name: '物理实验',   credits: 1, hardness: 'lab',    gpaCap: 90,
      meets: [{day:5,slot:'evening_class'}],
      energyCost: 15, fatigueWeek: 2, teacher: 't_sun',   rollcallTendency: 'high' },
    { id: 'elec',  name: '电路实验',   credits: 1, hardness: 'lab',    gpaCap: 90,
      meets: [{day:3,slot:'evening_class'}],
      energyCost: 15, fatigueWeek: 2, teacher: 't_zhao',  rollcallTendency: 'high' },
    { id: 'seminar', name: '通识讲座', credits: 1, hardness: 'soft',   gpaCap: 88,
      meets: [{day:4,slot:'evening_class'}],
      energyCost: 6,  fatigueWeek: 0, teacher: 't_qian',  rollcallTendency: 'low' },
    { id: 'art',   name: '艺术鉴赏',   credits: 1, hardness: 'soft',   gpaCap: 88,
      meets: [{day:5,slot:'midday'}],
      energyCost: 6,  fatigueWeek: 0, teacher: 't_zhou',  rollcallTendency: 'low' }
  ];
})(typeof globalThis !== 'undefined' ? globalThis : this);
