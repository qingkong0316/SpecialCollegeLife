// data/tutorial.js — P3c D2 引导层数据面（B2 mini-spec §3 步骤表）
// 铁律：本文件只放**呈现数据**（锚点/占位对白/顺序），零判定逻辑、零引擎依赖、零抽样。
// 文案全部占位（总纲人物内容占位铁律）：speaker 空串＝旁白；NPC 名等 NPC 卡批次再替换。
(function (root) {
  'use strict';
  root.Game = root.Game || {};
  root.Game.data = root.Game.data || {};
  root.Game.data.tutorial = {
    // localStorage 键（与 save v2 彻底解耦：存档读写/换档/清档一律不碰它）
    LS_KEY: 'ucls:tutorial',
    LS_DONE: 'done',               // 7 步看完的哨兵
    LS_OFF: 'off',                 // 主动跳过（一次即全局关，之后永不再触发）
    // targetClass＝spotlight 高亮定位用的既有 UI 类名（不新增布局节点，零位移）
    // phase＝该步唯一可能出现的呈现相；不符即「锚点已过」按序静默跳号（B2 §3 补位规则）
    STEPS: [
      { hook: 'enroll-req', phase: 'enroll', targetClass: 'weekgrid', speaker: '',
        line: '这些是教务已经替你排好的课。' },
      { hook: 'enroll-heat', phase: 'enroll', targetClass: 'enroll-info', speaker: '',
        line: '越火的课，要投的豆越多——豆只有 100。' },
      { hook: 'enroll-total', phase: 'enroll', targetClass: 'enroll-total', speaker: '',
        line: '确认前记得看学分窗。' },
      { hook: 'plan-clock', phase: 'plan', targetClass: 'clocks', speaker: '辅导员(占位)',
        line: '一天四段，先把今天想做什么定下来。' },
      { hook: 'plan-map', phase: 'plan', targetClass: 'map-grid', speaker: '',
        line: '校内慢，校外快——路上要花段数。' },
      { hook: 'plan-advance', phase: 'plan', targetClass: 'advance', speaker: '',
        line: '（其实点空格也能推进。）' },
      { hook: 'scene-choices', phase: 'scene', targetClass: 'choices', speaker: '',
        line: '选择会有后果。别怕，大多数后果是好戏。' }
    ]
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
