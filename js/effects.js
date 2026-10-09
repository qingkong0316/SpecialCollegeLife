// js/effects.js
(function (root) {
  'use strict';
  function boot() {
    var G = root.Game;
    function cfg() { return G.data.config; }
    // D-P2-4 逐字兼容 scenes 旧桩(4e64276)的三元钳：lo>hi 退化区间时返回 hi，
    // 不用 Math.max/Math.min（其在 lo>hi 时返回 lo，与旧桩分叉）
    function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
    // 五维属性白名单（总纲 §11：学业/关系/体验/自我/自立）；
    // stress 属 0–100 压力域，只走 addStress，不在 addAttr/setAttr 允许集内
    var ATTR_KEYS = { academic: 1, network: 1, experience: 1, self: 1, selfreliance: 1 };
    function rel(state, id) {
      if (!state.npcRelations[id]) state.npcRelations[id] = { affection: 0, stage: 0 };
      return state.npcRelations[id];
    }
    function apply(state, atoms) {
      (atoms || []).forEach(function (a) {
        if (a.addResource) {
          var k = a.addResource[0], d = a.addResource[1];
          // I-1：own-property 校验，闭死 'constructor' in {} 这类原型链键
          if (!Object.prototype.hasOwnProperty.call(state.resources, k))
            throw new Error('unknown resource: ' + k);
          var v = state.resources[k] + d;
          if (k === 'money') state.resources.money = Math.max(0, v);
          else if (k === 'energy')
            state.resources.energy = clamp(v, 0, G.fatigue.energyCap(state));
          else if (k === 'fatigue') state.resources.fatigue = v;  // D-P2-4 不设上限
          else throw new Error('unknown resource: ' + k);          // 第四资源不再静默走 fatigue
        } else if (a.addStress !== undefined) {
          state.attrs.stress = clamp(state.attrs.stress + a.addStress, 0, 100);
        } else if (a.flag) {
          state.flags[a.flag] = true;
        } else if (a.setFlag) {
          state.flags[a.setFlag] = true;
        } else if (a.addAttr) {
          var cap = cfg().ATTR_CAP;
          var ak = a.addAttr[0];
          if (!Object.prototype.hasOwnProperty.call(ATTR_KEYS, ak))
            throw new Error('unknown attr: ' + ak);
          state.attrs[ak] = clamp((state.attrs[ak] || 0) + a.addAttr[1], cap[0], cap[1]);
        } else if (a.setAttr) {
          var cap2 = cfg().ATTR_CAP;
          var sk = a.setAttr[0];
          if (!Object.prototype.hasOwnProperty.call(ATTR_KEYS, sk))
            throw new Error('unknown attr: ' + sk);
          state.attrs[sk] = clamp(a.setAttr[1], cap2[0], cap2[1]);
        } else if (a.addAffection) {
          var fc = cfg().AFFECTION_CAP;
          var r = rel(state, a.addAffection[0]);
          r.affection = clamp(r.affection + a.addAffection[1], fc[0], fc[1]);
        } else if (a.queueEvent) {
          // 悬空 queueEvent id 运行期容忍（终审 Minor，拦截职责在 checker 静态面
          // missing-event-ref）：只入队不校验；pickFor 队列兑现查无此 id 时静默
          // 出队、照常走分层抽取，运行期永不因坏引用抛。
          state.eventQueue.push(a.queueEvent);
        } else if (a.revealNpc) {
          rel(state, a.revealNpc).met = true;
        } else if (a.endGame) {
          state.ended = true;
          state.endReason = a.endGame;
        } else {
          throw new Error('unknown effect atom');
        }
      });
    }
    // ATTR_KEYS 随面导出(Task10 附加式,值不动):checker.js 单源消费,避免白名单二次复制
    G.effects = { apply: apply, ATTR_KEYS: ATTR_KEYS };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
