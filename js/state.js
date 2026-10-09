// js/state.js
(function (root) {
  'use strict';
  // 占位初始状态：字段名严格对齐 spec §12.2 状态清单，逻辑在后续阶段填充。
  function build(seed) {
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
      intel: [],
      appointments: []
    };
  }
  root.Game = root.Game || {};
  // 状态必须是纯 JSON 对象（可 JSON 往返且与 JSON.parse 结果 deepStrictEqual）。
  // 在 vm 沙箱测试里，本模块代码运行于独立 realm：直接用字面量创建的对象其
  // 原型来自沙箱 realm，宿主 realm 的 deepStrictEqual 会因原型不同而失败。
  // Game 命名空间对象由宿主（测试 harness / 浏览器页面）先创建，故可经由它的
  // constructor 链条取回宿主 realm 的 Function，再用宿主 JSON.parse 物化状态树，
  // 保证整棵树的 Object/Array 原型都属于宿主 realm。浏览器单 realm 下等价于普通 JSON.parse。
  var hostFunction = Object.getPrototypeOf(root.Game.constructor).constructor;
  var hostParse = hostFunction('return JSON.parse')();
  function createInitialState(seed) {
    return hostParse(JSON.stringify(build(seed)));
  }
  root.Game.state = { createInitialState: createInitialState };
})(typeof globalThis !== 'undefined' ? globalThis : this);
