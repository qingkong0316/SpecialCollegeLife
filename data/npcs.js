// data/npcs.js — P3c A4 人物数据骨架（总纲 §7.1 出没表 / §7.3 关系阶段）。
// 人物内容全部占位（用户明令，等 NPC 卡审）：名字「占位X」形制同 data/courses.js
// 教师占位；出没表权重与好感阈值均为占位参数——阈值调参归 P4，人格/剧情内容归
// 人物批次。出没表是隐藏面（§7.1 修正记录：不直接给玩家，靠推断与预约两条路）。
(function (root) {
  'use strict';
  root.Game = root.Game || {};
  root.Game.data = root.Game.data || {};
  root.Game.data.npcs = [
    {
      id: 'npc_lin', name: '占位林', archetype: '占位人设（待用户 NPC 卡）',
      // 周网格出没表（隐藏）：键 'day-slot' → [{loc, w}] 权重档（引擎按权重抽样，
      // 被已确认情报/预约钉死时改为必出，见 js/intel.js）。
      schedule: {
        '1-evening_class': [{ loc: 'lib', w: 6 }, { loc: 'tea_street', w: 4 }],
        '3-morning':       [{ loc: 'teach_new', w: 5 }, { loc: 'lib', w: 5 }],
        '5-golden':        [{ loc: 'field', w: 7 }, { loc: 'club', w: 3 }],
        '6-midday':        [{ loc: 'canteen1', w: 5 }, { loc: 'lib24', w: 5 }]
      },
      // 好感阶段阈值（§7.3 陌生→认识→熟络→暧昧→在一起；阶段 0 无阈值）。
      // 阶段 ≥3 另需个人线关键事件 flag `keyevt_<id>_<stage>`（引擎闸在 js/social.js，
      // flag 写入归内容批次）。数值为占位，调参归 P4/待用户。
      stageThresholds: { 1: 8, 2: 25, 3: 48, 4: 72 }
    },
    {
      id: 'npc_zhao', name: '占位赵', archetype: '占位人设（待用户 NPC 卡）',
      schedule: {
        '2-golden':        [{ loc: 'court', w: 6 }, { loc: 'gym', w: 4 }],
        '4-evening_class': [{ loc: 'club', w: 5 }, { loc: 'hall', w: 5 }],
        '7-midday':        [{ loc: 'mall', w: 4 }, { loc: 'bookstore', w: 6 }]
      },
      stageThresholds: { 1: 8, 2: 25, 3: 48, 4: 72 }
    }
  ];
})(typeof globalThis !== 'undefined' ? globalThis : this);
