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
    // 资源白名单收紧（Task4）：三键显式表，未知键在 addResource 入口即抛，
    // 不再依赖「落到 fatigue 之外的 else 抛」的链尾兜底。
    var RES_KEYS = { money: 1, energy: 1, fatigue: 1 };
    function rel(state, id) {
      if (!state.npcRelations[id]) state.npcRelations[id] = { affection: 0, stage: 0 };
      return state.npcRelations[id];
    }
    function apply(state, atoms) {
      (atoms || []).forEach(function (a) {
        if (a.addResource) {
          var k = a.addResource[0], d = a.addResource[1];
          // I-1 收紧（Task4）：RES_KEYS own-property 白名单先行拦截，
          // 闭死 'constructor'/'__proto__' 与第四键（原链尾 else 死支已删）。
          if (!Object.prototype.hasOwnProperty.call(RES_KEYS, k))
            throw new Error('unknown resource: ' + k);
          var v = state.resources[k] + d;
          if (k === 'money') state.resources.money = state.resources.money < 0 ? v : Math.max(0, v);  // 已欠费时保留负余额不被清零
          else if (k === 'energy')
            state.resources.energy = clamp(v, 0, G.fatigue.energyCap(state));
          else if (k === 'fatigue') state.resources.fatigue = v;  // D-P2-4 不设上限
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
          // P3d W5a 覆盖率波：好感变动后顺势推阶（social.advance 幂等零抽样，同
          // appointments.onSettle 挂点口径）——此前推阶只由预约兑现触发，事件面
          // addAffection 攒的好感永不升段 ⇒ 18 条 npcGate 个人线事件不可达（tools/coverage.js 实证）。
          if (G.social && G.social.advance) G.social.advance(state, a.addAffection[0]);
        } else if (a.addScore) {
          // P3a D-P3a-9：{addScore:[courseId, delta]} → courseGrades[cid].bonus 累加。
          // 出分前只攒 bonus；exams.settleExam 消费后置终值。坏课程 id 必抛（原子全集纪律）。
          var scid = a.addScore[0], sd = a.addScore[1];
          var known = G.data.courses.some(function (c) { return c.id === scid; });
          if (!known || !Number.isInteger(sd)) throw new Error('bad addScore: ' + scid);
          var grade = state.courseGrades[scid] || { score: 0, gpa: 0, fail: false, bonus: 0 };
          grade.bonus = (grade.bonus || 0) + sd;
          state.courseGrades[scid] = grade;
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
        } else if (a.addStatus) {
          // polish-loop 状态效果：施加一个带剩余段数的 buff/debuff（正/负面状态卡）。
          // 数据驱动——id 须在 config.STATUSES 注册，缺则抛（与 addScore 坏课程 id 同纪律）。
          // 默认事件面不产出 status ⇒ state.statuses 恒空 ⇒ 同种子复放逐字节不变。
          var sid = a.addStatus;
          var def = cfg().STATUSES[sid];
          if (!def) throw new Error('unknown status: ' + sid);
          state.statuses[sid] = def.dur;
        } else if (a.cureStatus) {
          delete state.statuses[a.cureStatus];
        } else if (a.addClue) {
          // 剧本杀案件线索（W1）：唯一落账口在 Game.case（数据表驱动），本原子只做委托。
          // 坏 clue id 必抛（与 addScore/addStatus 同纪律：内容写错在测试/checker 面就炸）。
          // 旧 vm 清单不载 js/case.js 时只在实际调用此原子才抛——现网无 addClue 内容，
          // 故旧清单的 587 基线逐字节零扰动。
          if (!G.case || !G.case.add)
            throw new Error('case engine missing: addClue ' + a.addClue);
          var clueRes = G.case.add(state, a.addClue);
          if (!clueRes.ok) throw new Error(clueRes.reason);
        } else {
          throw new Error('unknown effect atom');
        }
      });
    }
    // polish-loop：每过一个「日界」把所有状态剩余段数 -1，归零即移除。纯确定性（零 rng、
    // 零时钟），空表恒等 ⇒ 默认复放面零扰动。由 main.step 跨界块挂载调用。
    function tickStatuses(state) {
      var st = state.statuses || {};
      var ids = Object.keys(st);
      for (var i = 0; i < ids.length; i++) {
        var left = st[ids[i]] - 1;
        if (left <= 0) delete st[ids[i]]; else st[ids[i]] = left;
      }
    }
    // polish-loop：mods 词汇表唯一消费口。把当前激活状态的 `mods[key]` 求和。
    // 新状态想要新效应＝在 config.STATUSES 的 mods 里写键 + 在对应演算点取键值，
    // 核心逻辑不再为单个状态写特判（数据驱动扩展面）。无激活状态 ⇒ 恒 0（休眠安全）。
    function statusMods(state, key) {
      var st = (state && state.statuses) || {}, defs = cfg().STATUSES || {}, sum = 0;
      Object.keys(st).forEach(function (id) {
        var m = defs[id] && defs[id].mods;
        if (m && typeof m[key] === 'number') sum += m[key];
      });
      return sum;
    }
    // ATTR_KEYS 随面导出(Task10 附加式,值不动):checker.js 单源消费,避免白名单二次复制
    G.effects = { apply: apply, ATTR_KEYS: ATTR_KEYS, RES_KEYS: RES_KEYS,
                  tickStatuses: tickStatuses, statusMods: statusMods };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
