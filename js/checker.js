// js/checker.js — 内容静态校验(逻辑全在引擎侧,tools/checker.html 只是壳)
// TODO(P3): 结局分布模拟器（D-P2-11）在此扩展
// code 集共十四种：brief 固定八种(dup-id/bad-location/bad-slot/bad-source/missing-reply/
// unknown-when-field/missing-event-ref/manifest-gap) + ledger Task2/5/6/7/9 累加五种
// (bad-attr-key/bad-stress-value/bad-when-shape/bad-weight/missing-field) + 整枝终审
// 修复波新增一种(missing-flag-ref)。终审 I2 口径并注：
//  · scene.portrait 与 choice.reply.portrait 走 scene.bg 同款 manifest 键存在性检查，
//    裁定并入 manifest-gap（不另立 bad-portrait）；
//  · when.attrs 键白名单 {stress}∪ATTR_KEYS，拼错键=运行期永不可用的静默失效，
//    违例复用既有 bad-attr-key code；
//  · spec §3.6"引用型 flag 的 id 存在"裁定为：when.flags（含 ! 取反）引用的 flag 名
//    必须 ∈ 传入池全部事件 effects 原子的 flag/setFlag 写入名集合，违例 missing-flag-ref。
// reply 行数 2–5 按 brief 原样折进 missing-reply,不另立 bad-reply-len code。
// warnings(不算 error):once-mismatch(when/where once 镜像不一致)。
// 装载链契约（终审 Minor 裁定：ATTR_FALLBACK/SLOT_FALLBACK 兜底枚举已删，fail-loud）：
// data/config.js → data/*.js → js/clock.js → js/rules.js → js/effects.js → js/events.js
// → 本文件；缺任一前置依赖，checkAll 调用即抛，不再静默走第二套白名单。
(function (root) {
  'use strict';
  function boot() {
    var G = root.Game;
    var SRC = { academic: 1, external: 1, none: 1, study: 1, leisure: 1 };
    function attrKeys() {
      if (!G.effects || !G.effects.ATTR_KEYS)
        throw new Error('checker: Game.effects.ATTR_KEYS 未装载（装载链必先行，兜底枚举已删）');
      return G.effects.ATTR_KEYS;
    }
    // 白名单从 Game.clock.SLOTS 派生(pre-flight #6 移交清理:不再硬编码)。
    function knownSlots() {
      if (!G.clock || !G.clock.SLOTS)
        throw new Error('checker: Game.clock.SLOTS 未装载（装载链必先行，兜底枚举已删）');
      return G.clock.SLOTS;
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
    // 形制先行闸(Task2 移交):when.slot 为字符串时旧 rules.evalWhen 的 reason 拼接
    // 曾抛 TypeError（终审 Minor 已在 rules 侧 String() 化排雷）；本闸保留——畸形
    // 形制仍须记 bad-when-shape 并跳过 unknown-field 扫描，checker 自身永不抛。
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
      // 引用型 flag 对账集（终审 I2c，spec §3.6"引用型 flag 的 id 存在"）：
      // 传入池全部事件 effects 原子里 flag/setFlag 的写入名集合——when.flags 的
      // 引用必须能在池内找到写入方，池=对账全域（跨文件引用由壳侧 pool() 保证）。
      var flagDefs = {};
      events.forEach(function (ev) {
        (ev.choices || []).forEach(function (ch) {
          (ch.effects || []).forEach(function (a) {
            if (a.setFlag) flagDefs[a.setFlag] = 1;
            if (a.flag) flagDefs[a.flag] = 1;
          });
        });
      });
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
        // when.attrs 键白名单（终审 I2b）：拼错/资源键在运行期走 numOf→undefined，
        // 条件永不满足且零报错——静默失效必须静态拦。合法集 = {stress}∪ATTR_KEYS 五维。
        if (w.attrs && typeof w.attrs === 'object') Object.keys(w.attrs).forEach(function (ak) {
          if (ak !== 'stress' && !has(attrs, ak)) err('bad-attr-key', 'when.attrs:' + ak);
        });
        // 引用型 flag 对账（终审 I2c）：含 ! 取反按裸名剥 prefix 后查写入集。
        if (w.flags && typeof w.flags === 'object') Object.keys(w.flags).forEach(function (fk) {
          var bare = fk.charAt(0) === '!' ? fk.slice(1) : fk;
          if (!has(flagDefs, bare)) err('missing-flag-ref', 'when.flags:' + fk);
        });
        if (ev.source && !SRC[ev.source]) err('bad-source', ev.source);
        if (shapeOk(w) && G.rules) {
          var reasons = G.rules.evalWhen(w, pseudoState(), 'golden').reasons;
          Object.keys(w).forEach(function (k) {
            // 全等比对（终审 Minor：原前缀匹配会让 'unknown field abc' 误伤键 'ab'
            // 这类共前缀组合；evalWhen 的 reason 恰为 'unknown field '+k 全文）。
            if (reasons.some(function (r) { return r === 'unknown field ' + k; }))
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
        // scene.portrait 与 scene.bg/reply.portrait 同款 manifest 键存在性（终审 I2a，
        // 裁定并入 manifest-gap）；null/缺席走真值闸跳过。
        if (manifest && ev.scene && ev.scene.portrait && !manifest[ev.scene.portrait])
          err('manifest-gap', ev.scene.portrait);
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
      // 终审 Minor6 错位修正：旧实现对缺顶层 when 的事件调 evalWhen(undefined) 恒
      // {ok:true}，reasons 为空——看似"条件全满足"，实则 events.eligible 的 R-P2-4b
      // 防御闸根本不让它入选。头部补一条中文 reason 与抽取闸对齐。
      if (!ev.when) return ['该事件缺顶层 when，引擎不抽（events.eligible R-P2-4b 防御闸）'];
      return G.rules.evalWhen(ev.when, state, slotName).reasons;
    }
    // reason 英文原文 → 中文头 + 原文回显（条件名与实际值走原文，§5 brief 口径）。
    function zhReason(r) {
      if (r.indexOf('unknown field ') === 0) return 'when 含引擎未知字段：' + r;
      if (r.indexOf('week=') === 0) return '周数不符：' + r;
      if (r.indexOf('slot=') === 0) return '时段不符：' + r;
      if (r.indexOf('location=') === 0) return '地点不符：' + r;
      if (r.indexOf('attrs.') === 0) return '属性条件不满足：' + r;
      if (/^flag .* unset$/.test(r)) return '前置 flag 未置位：' + r;
      if (/^flag .* set$/.test(r)) return '前置 flag 已置位（与 !取反 条件冲突）：' + r;
      if (r.indexOf('npc ') === 0) return 'NPC 关系条件不满足：' + r;
      if (r.indexOf('returnHour=') === 0) return '夜归时刻不满足：' + r;
      return r;
    }
    // 终审 I1（spec §3.6 三项结果之渲染面）：逐事件对给定 state 跑 explain 出中文
    // reason 行——翻译全在引擎侧，tools/checker.html 壳只 map+渲染、零判断逻辑。
    function explainAll(events, state, slotName) {
      return events.map(function (ev) {
        var rs = explain(ev, state, slotName);
        return { id: ev.id,
                 reasons: rs.length ? rs.map(zhReason) : ['条件全满足：该段可触发'] };
      });
    }
    G.checker = { checkAll: checkAll, explain: explain, explainAll: explainAll };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
