// js/checker.js — 内容静态校验(逻辑全在引擎侧,tools/checker.html 只是壳)
// code 集:brief 固定八种(dup-id/bad-location/bad-slot/bad-source/missing-reply/
// unknown-when-field/missing-event-ref/manifest-gap) + ledger Task2/5/6/7/9 累加四种
// (bad-attr-key/bad-stress-value/bad-when-shape/bad-weight/missing-field)。
// reply 行数 2–5 按 brief 原样折进 missing-reply,不另立 bad-reply-len code。
// warnings(不算 error):once-mismatch(when/where once 镜像不一致)。
(function (root) {
  'use strict';
  function boot() {
    var G = root.Game;
    var SRC = { academic: 1, external: 1, none: 1, study: 1, leisure: 1 };
    // ATTR_KEYS 单源在 js/effects.js(随 G.effects 导出,Task10 附加式导出);
    // 兜底枚举仅在 effects.js 缺席时生效,须与 effects.js ATTR_KEYS 五键同步。
    var ATTR_FALLBACK = { academic: 1, network: 1, experience: 1, self: 1, selfreliance: 1 };
    function attrKeys() {
      return (G.effects && G.effects.ATTR_KEYS) ? G.effects.ATTR_KEYS : ATTR_FALLBACK;
    }
    // 白名单从 Game.clock.SLOTS 派生(pre-flight #6 移交清理:不再硬编码)。
    var SLOT_FALLBACK = ['morning', 'midday', 'evening_class', 'golden'];
    function knownSlots() {
      return (G.clock && G.clock.SLOTS) ? G.clock.SLOTS : SLOT_FALLBACK;
    }
    // brief ⚠ 裁定:伪 state 调 evalWhen 取 'unknown field' 前缀,已知字段的其他
    // reason(运行期数据差异)不计错。
    function pseudoState() {
      return { week: 0, slot: 0, location: '', resources: {}, attrs: {},
               flags: {}, npcRelations: {}, lastReturnHour: -1 };
    }
    function isNumArr2(a) {
      return Array.isArray(a) && a.length === 2 &&
             typeof a[0] === 'number' && isFinite(a[0]) &&
             typeof a[1] === 'number' && isFinite(a[1]);
    }
    // 形制先行闸(Task2 移交地雷):when.slot 为字符串时 rules.evalWhen 的
    // `when.slot.join(',')` reason 拼接会抛 TypeError——形制畸形的事件先记
    // bad-when-shape 并跳过 unknown-field 扫描,checker 自身永不抛。
    function shapeOk(w) {
      if (w.week !== undefined && !isNumArr2(w.week)) return false;
      if (w.slot !== undefined && !Array.isArray(w.slot)) return false;
      return true;
    }
    function asList(v) { return Array.isArray(v) ? v : [v]; }
    function has(map, k) {
      return Object.prototype.hasOwnProperty.call(map, k);
    }
    function checkAll(events, world) {
      var errors = [], warnings = [], ids = {};
      var slots = knownSlots();
      var attrs = attrKeys();
      var manifest = G.assets && G.assets.manifest ? G.assets.manifest : null;
      var locs = (world && world.locations) || {};
      events.forEach(function (ev) {
        function err(code, msg) { errors.push({ code: code, id: ev.id, msg: msg }); }
        // 跨池 id 唯一:checkAll 以 events.pool()(scripted+main+ambient 合集)为输入,
        // dup-id 的 id 表天然覆盖跨池撞号(Task7 移交,归入既有 dup-id)。
        if (has(ids, ev.id)) err('dup-id', '重复 id ' + ev.id);
        ids[ev.id] = 1;
        // 顶层必填(Task6 移交,fixture 面):when 全池必填(events.eligible 防御闸
        // 缺 when 直接不入选);weight 必填收敛 ambient 池——唯一消费面是
        // events.ambientPick,main 层不强制(brief manifest 测试钉死 main 层合成
        // 事件无 weight 仍须零 error,测试即契约)。
        if (!ev.when) err('missing-field', '缺顶层 when');
        if (ev.layer === 'ambient') {
          if (ev.weight === undefined) err('missing-field', '缺顶层 weight');
          else if (typeof ev.weight !== 'number' || !isFinite(ev.weight))
            err('bad-weight', 'weight 非有限数字: ' + ev.weight);
          else if (ev.weight < 0) err('bad-weight', 'weight < 0: ' + ev.weight);
        }
        var w = ev.when || {};
        // 形制统一(Task2/Task9 移交):week 二元数值数组、slot 统一数组。
        if (w.week !== undefined && !isNumArr2(w.week))
          err('bad-when-shape', 'when.week 必须是 [lo, hi] 二元数值数组');
        if (w.slot !== undefined && !Array.isArray(w.slot))
          err('bad-when-shape', 'when.slot 必须是数组');
        if (w.location) asList(w.location).forEach(function (lid) {
          if (!locs[lid]) err('bad-location', lid);
        });
        if (Array.isArray(w.slot)) w.slot.forEach(function (sn) {
          if (slots.indexOf(sn) < 0) err('bad-slot', sn);
        });
        if (ev.source && !SRC[ev.source]) err('bad-source', ev.source);
        if (shapeOk(w) && G.rules) {
          var reasons = G.rules.evalWhen(w, pseudoState(), 'golden').reasons;
          Object.keys(w).forEach(function (k) {
            if (reasons.some(function (r) { return r.indexOf('unknown field ' + k) === 0; }))
              err('unknown-when-field', k);
          });
        }
        // where 是 scripted 保留的 e2e 锚点字段(pre-flight #4),不作非法键报错;
        // 仅当 when/where 两位形并存且 once 不一致时记 warning(Task7 移交)。
        if (ev.when && ev.where && 'once' in ev.when && 'once' in ev.where &&
            ev.when.once !== ev.where.once)
          warnings.push({ code: 'once-mismatch', id: ev.id,
                          msg: 'when.once=' + ev.when.once + ' 与 where.once=' +
                               ev.where.once + ' 不一致' });
        (ev.choices || []).forEach(function (ch, i) {
          // brief 原样:missing-reply 内含 2–5 行数检查,不另立 bad-reply-len。
          if (!ch.reply || !Array.isArray(ch.reply.lines) ||
              ch.reply.lines.length < 2 || ch.reply.lines.length > 5)
            err('missing-reply', 'choice ' + i + ' 缺 reply 或行数越出 2–5');
          if (manifest && ch.reply && ch.reply.portrait && !manifest[ch.reply.portrait])
            err('manifest-gap', ch.reply.portrait);
          (ch.effects || []).forEach(function (a) {
            if (a.queueEvent && !events.some(function (e) { return e.id === a.queueEvent; }))
              err('missing-event-ref', a.queueEvent);
            // attr 键 ∈ ATTR_KEYS 五键(Task3/Task9 移交;stress 属压力域只走 addStress)
            if (a.addAttr && !has(attrs, a.addAttr[0]))
              err('bad-attr-key', 'addAttr:' + a.addAttr[0]);
            if (a.setAttr && !has(attrs, a.setAttr[0]))
              err('bad-attr-key', 'setAttr:' + a.setAttr[0]);
            // addStress 限有限数字(Task9 累单;effects 侧 clamp 依赖数字语义)
            if (a.addStress !== undefined &&
                (typeof a.addStress !== 'number' || !isFinite(a.addStress)))
              err('bad-stress-value', 'addStress 非有限数字: ' + a.addStress);
          });
        });
        if (manifest && ev.scene && ev.scene.bg && !manifest[ev.scene.bg])
          err('manifest-gap', ev.scene.bg);
      });
      // ambient 池内至少一正权重(Task5 移交):全零/全非正的池抽样必退化。
      // 池级错误无归属事件,id 记 'ambient-pool'。
      var amb = events.filter(function (e) { return e.layer === 'ambient'; });
      if (amb.length && !amb.some(function (e) {
        var x = (e.weight == null ? 1 : e.weight);
        return typeof x === 'number' && isFinite(x) && x > 0;
      }))
        errors.push({ code: 'bad-weight', id: 'ambient-pool',
                      msg: 'ambient 池内无任何正权重(有效 weight 全 ≤ 0)' });
      errors.warnings = warnings;   // warning 面:随数组属性输出,JSON 往返不污染 error 断言
      return errors;
    }
    function explain(ev, state, slotName) {
      return G.rules.evalWhen(ev.when, state, slotName).reasons;
    }
    G.checker = { checkAll: checkAll, explain: explain };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
