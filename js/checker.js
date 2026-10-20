// js/checker.js — 内容静态校验(逻辑全在引擎侧,tools/checker.html 只是壳)
// TODO(P3): 结局分布模拟器（D-P2-11）在此扩展
// code 集共廿五种（W1 案件骨架追加两码 bad-case-ref=案件表悬空引用（章/needs/wrongCost.npc/
// links/verdict flag）/bad-case-shape=案件表形制（缺 id·title·text、跨表撞号、weight/min/needs
// 形制非法；world.caseData 缺席整段跳过＝P3a 在场制同款裁定，旧 vm 清单零破坏）；P3c 人物建档
// 追加一码 bad-schedule-row=出没表行候选<2；polish-loop §2
// 演出缝追加两码 bad-cam-value/unregistered-voice=镜头取值非法/配音键未登记；原二十种：
// P3a 六码：missing-course-field/bad-course-ref/bad-prep-expr/
// bad-choice-when-field/bad-ending-cond/missing-ending-lines）：brief 固定八种(dup-id/bad-location/bad-slot/bad-source/missing-reply/
// unknown-when-field/missing-event-ref/manifest-gap) + ledger Task2/5/6/7/9 累加五种
// (bad-attr-key/bad-stress-value/bad-when-shape/bad-weight/missing-field) + 整枝终审
// 修复波新增一种(missing-flag-ref)。终审 I2 口径并注：
//  · scene.portrait 与 choice.reply.portrait 走 scene.bg 同款 manifest 键存在性检查，
//    裁定并入 manifest-gap（不另立 bad-portrait）；
//  · when.attrs 键白名单 {stress}∪ATTR_KEYS，拼错键=运行期永不可用的静默失效，
//    违例复用既有 bad-attr-key code；
//  · spec §3.6"引用型 flag 的 id 存在"裁定为：when.flags 与 choice when.flags
//    （均含 ! 取反）引用的 flag 名必须 ∈ 传入池全部事件 effects 原子的
//    flag/setFlag 写入名集合，违例 missing-flag-ref（终审 I-1 扩 choice 面）。
// reply 行数 2–5 按 brief 原样折进 missing-reply,不另立 bad-reply-len code。
// warnings(不算 error):once-mismatch(when/where once 镜像不一致)。
// 装载链契约（终审 Minor 裁定：ATTR_FALLBACK/SLOT_FALLBACK 兜底枚举已删，fail-loud）：
// data/config.js → data/*.js → js/clock.js → js/rules.js → js/effects.js → js/events.js
// → 本文件；缺任一前置依赖，checkAll 调用即抛，不再静默走第二套白名单。
// P3a world 兼容侧裁定：world.courses/world.endings 在场才校验对应六码，缺席跳过（守 vm 旧清单零破坏）。
// P3c 人物建档追加同一条裁定：world.npcs 在场才校验出没表两条（loc ∈ locations 复用
// bad-location、行候选 ≥2 走新码 bad-schedule-row），缺席跳过——不另开特例。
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
      // Task11 形制补齐：P3a 起 when.prep 经 rules.evalWhen→Game.exams.prepPct 读
      // state.prep——伪 state 缺 prep 键时全装载 ctx（endings.test 同时载 exams+checker）
      // 必抛 TypeError。prep:{} 后 pct=0，prep 条件只落 reason 不报错（零判定语义不变）。
      return { week: 0, slot: 0, location: '', resources: {}, attrs: {},
               flags: {}, npcRelations: {}, lastReturnHour: -1, prep: {} };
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
      // W4 案件启动旗标不是事件 effect 写的，而是 js/case.js start()（玩家点「查看匿名帖」）
      // 写的引擎动作——静态面在事件池里找不到写方，会把全部案件事件的 when.flags.case_started
      // 误报成 missing-flag-ref。此处把 caseData.start.flag 当作等价的已声明写方（仅当
      // world.caseData 在场；缺席走 P3a 在场制跳过，旧 vm 清单零破坏）。
      var caseStart = world && world.caseData && world.caseData.start;
      if (caseStart && typeof caseStart.flag === 'string') flagDefs[caseStart.flag] = 1;
      // 终审 I-1 修复波：flag 引用扫描从 ev.when 扩到 ch.when——两面同一闸、同一
      // code（missing-flag-ref），调用面加宽、判定逻辑零重写。
      function scanFlagRefs(flagMap, label, push) {
        if (flagMap && typeof flagMap === 'object') Object.keys(flagMap).forEach(function (fk) {
          var bare = fk.charAt(0) === '!' ? fk.slice(1) : fk;
          if (!has(flagDefs, bare)) push('missing-flag-ref', label + fk);
        });
      }
      // ---- polish-loop §2 演出表对账（审后重要#3）----
      // cams/voices 与 scene.lines 同下标，写错了运行期是「静默不推拉/静默丢声」——
      // 与 when.attrs 白名单同一类静默洞，必须静态拦。voice 表缺席（未载 data/config.js
      // 的 vm 旧清单）走 P3a 兼容裁定跳过，零破坏既有钉。空串/null 位=「这一句不配音」，合法。
      var CAMS = { in: 1, out: 1 };
      function voiceReg() {
        var cfg = G.data && G.data.config;
        return cfg && cfg.AUDIO && cfg.AUDIO.voice ? cfg.AUDIO.voice : null;
      }
      function checkCue(cue, label, push) {
        if (!cue || typeof cue !== 'object') return;
        if (cue.cams !== undefined && !Array.isArray(cue.cams))
          push('bad-cam-value', label + '.cams 必须是数组');
        else (cue.cams || []).forEach(function (cv) {
          if (cv === null || cv === undefined || CAMS[cv]) return;
          push('bad-cam-value', label + '.cams:' + cv);
        });
        var reg = voiceReg();
        if (!reg) return;
        if (cue.voices !== undefined && !Array.isArray(cue.voices))
          push('unregistered-voice', label + '.voices 必须是数组');
        else (cue.voices || []).forEach(function (vk) {
          if (!vk) return;
          if (!has(reg, vk)) push('unregistered-voice', label + '.voices:' + vk);
        });
      }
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
        // 终审 I-1：扫描体提为 scanFlagRefs，ev/ch 两面共用（见上）。
        scanFlagRefs(w.flags, 'when.flags:', err);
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
          checkCue(ch.reply, 'ch.reply', err);   // polish-loop §2：reply 面同款演出表对账
          // 终审 I-1：choice 侧 when.flags 引用对账（与 ev 面同闸同 code）。
          scanFlagRefs(ch.when && ch.when.flags, 'ch.when.flags:', err);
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
        checkCue(ev.scene, 'scene', err);        // polish-loop §2：scene 面演出表对账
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
      // ---- P3a 引用对账（spec §2.4；工具壳零逻辑，判定全在引擎侧） ----
      var courses = world && world.courses ? world.courses : null;
      var courseIds = {};
      if (courses) courses.forEach(function (c) { courseIds[c.id] = 1; });
      var CMPRE = /^(>=|<=|<|>|==)(-?\d+)$/;      // 与 rules.CMP 同式（checker 不依赖 rules 内部）
      function checkPrepMap(prepMap, ev, err) {
        Object.keys(prepMap).forEach(function (cid) {
          if (!has(courseIds, cid)) err('bad-course-ref', 'when.prep:' + cid);
          if (!CMPRE.exec(String(prepMap[cid]))) err('bad-prep-expr', 'prep.' + cid + ':' + prepMap[cid]);
        });
      }
      if (courses) events.forEach(function (ev) {
        function err3(code, msg) { errors.push({ code: code, id: ev.id, msg: msg }); }
        if (ev.course && !has(courseIds, ev.course)) err3('bad-course-ref', 'course:' + ev.course);
        if (ev.examFor && !has(courseIds, ev.examFor)) err3('bad-course-ref', 'examFor:' + ev.examFor);
        var w2 = ev.when || {};
        if (w2.prep) checkPrepMap(w2.prep, ev, err3);
        (ev.choices || []).forEach(function (ch, i) {
          if (ch.when) {
            if (G.rules && shapeOk(ch.when)) {
              var rs = G.rules.evalWhen(ch.when, pseudoState(), 'golden').reasons;
              Object.keys(ch.when).forEach(function (k) {
                if (rs.some(function (r) { return r === 'unknown field ' + k; }))
                  err3('bad-choice-when-field', k);
              });
            }
            if (ch.when.prep) checkPrepMap(ch.when.prep, ev, err3);
          }
          (ch.effects || []).forEach(function (a) {
            if (a.addScore && !has(courseIds, a.addScore[0]))
              err3('bad-course-ref', 'addScore:' + a.addScore[0]);
          });
        });
      });
      if (courses) courses.forEach(function (c) {
        var miss = !c.popularity || !Array.isArray(c.subjectGag) || !c.subjectGag.length ||
          !c.reviewNeed || typeof c.reviewNeed.mid !== 'number' ||
          typeof c.reviewNeed.final !== 'number';
        if (miss) errors.push({ code: 'missing-course-field', id: c.id,
                               msg: '课程 P3a 字段缺失（popularity/reviewNeed/subjectGag）' });
      });
      var endingList = world && world.endings ? world.endings : null;
      var dimKeys = G.endings && G.endings.DIM_KEYS ? G.endings.DIM_KEYS : null;
      if (endingList) endingList.forEach(function (ed) {
        Object.keys(ed.cond || {}).forEach(function (dim) {
          // P3c A2：endReason 是收口后的合法显式条件维（中途定局专用），
          // 形制闸：必须带字符串 eq；min/max 区间语义不适用，跳过数值检查。
          if (dim === 'endReason') {
            if (typeof (ed.cond[dim] || {}).eq !== 'string')
              errors.push({ code: 'bad-ending-cond', id: ed.id,
                            msg: 'endReason 条件缺字符串 eq' });
            return;
          }
          if (dimKeys && dimKeys.indexOf(dim) < 0)
            errors.push({ code: 'bad-ending-cond', id: ed.id, msg: '未知维度 ' + dim });
          var r = ed.cond[dim] || {};
          if (r.min !== undefined && r.max !== undefined && r.min > r.max)
            errors.push({ code: 'bad-ending-cond', id: ed.id, msg: 'min>max ' + dim });
        });
        if (!Array.isArray(ed.lines) || ed.lines.length < 2 || ed.lines.length > 5)
          errors.push({ code: 'missing-ending-lines', id: ed.id,
                        msg: '结局 lines 行数越出 2-5' });
      });
      // ---- P3c 人物建档（docs/人物设定.md §3.4 提醒的硬校验，world.npcs 在场才校验，
      // 同 courses/endings 的「在场制」口径——vm 旧清单零破坏）----
      // 此前 js/checker.js 不校验 data/npcs.js，表错了要到运行期才炸，且两种破法都是
      // 静默失效：坏 loc 走 intel.add 的 locExists 直拒（情报事件全线不出）、
      // 单候选行让 whereAt 100% 必出（总纲 §7.1「靠推断堵人」的整条机制失效）。
      // code 面（沿用 bad-attr-key「违例复用既有 code」先例，不无限增殖）：
      //   · loc ∉ locations → 复用既有 bad-location（与 when.location 同一判据）；
      //   · 行候选 <2 → 新增 bad-schedule-row（第二十一码，登记见文件头）。
      // 未做第三判据（文档另建议的「X-golden 行 loc 须 openSlots 含 golden」）：该闸要
      // 读 locations.openSlots 语义、与 js/map.js 的可达性判定同源，本波不另立第二真理源。
      var npcList = world && world.npcs ? world.npcs : null;
      if (npcList) npcList.forEach(function (npc) {
        var sched = npc.schedule || {};
        Object.keys(sched).forEach(function (k) {
          var row = sched[k];
          function nerr(code, msg) { errors.push({ code: code, id: npc.id, msg: msg }); }
          if (!Array.isArray(row) || row.length < 2)
            nerr('bad-schedule-row', '出没表 ' + k + ' 行候选不足 2（单 loc=必出，§7.1 推断面失效）');
          if (Array.isArray(row)) row.forEach(function (e) {
            if (!locs[e.loc]) nerr('bad-location', '出没表 ' + k + ' 引用不存在地点 ' + e.loc);
          });
        });
      });
      // ---- W1 剧本杀案件表（world.caseData 在场制；同 courses/endings/npcs 的兼容裁定：
      // 旧 vm 清单不传 caseData ⇒ 整段跳过，既有 587 钉零破坏）----
      // 两类洞都是运行期静默：坏 chapter/needs 让线索永远不进章、假设永不可指认；
      // verdict.flag 为空则收束不留痕（结局差分失效）。故静态拦，红样见 tests/case.test.js。
      // links 端点只有在 world.npcs 同时在场时才全量判（npc 全集不可知时不误杀 NPC 端点）。
      var caseData = world && world.caseData ? world.caseData : null;
      if (caseData) {
        var caseClues = Array.isArray(caseData.clues) ? caseData.clues : [];
        var caseHyps = Array.isArray(caseData.hypotheses) ? caseData.hypotheses : [];
        var caseVerdicts = Array.isArray(caseData.verdicts) ? caseData.verdicts : [];
        var chapterIds = {}, clueIds = {}, seenCaseIds = {};
        (Array.isArray(caseData.chapters) ? caseData.chapters : []).forEach(function (ch) {
          if (ch && ch.id) chapterIds[ch.id] = 1;
        });
        caseClues.forEach(function (c) { if (c && c.id) clueIds[c.id] = 1; });
        var npcIds = {};
        if (npcList) npcList.forEach(function (n) { if (n && n.id) npcIds[n.id] = 1; });
        var caseErr = function (code, id, msg) {
          errors.push({ code: code, id: id || caseData.id || 'case', msg: msg });
        };
        // 形制检查 + 跨 clues/hypotheses/verdicts 的 id 撞号（chapters 另属章节轴，不入此表）。
        var caseShape = function (kind, item, hasTitle) {
          if (!item || typeof item !== 'object') {
            caseErr('bad-case-shape', caseData.id, kind + ' 不是对象');
            return;
          }
          if (!item.id || typeof item.id !== 'string')
            caseErr('bad-case-shape', item.id, kind + ' 缺字符串 id');
          if (hasTitle) {
            if (!item.title || typeof item.title !== 'string')
              caseErr('bad-case-shape', item.id, kind + ' 缺字符串 title');
          } else if (!item.text || typeof item.text !== 'string') {
            caseErr('bad-case-shape', item.id, kind + ' 缺字符串 text');
          }
          if (item.id) {
            if (has(seenCaseIds, item.id))
              caseErr('bad-case-shape', item.id, '案件表 id 撞号：' + item.id);
            seenCaseIds[item.id] = 1;
          }
        };
        caseClues.forEach(function (c) {
          caseShape('clue', c, true);
          if (!c || typeof c !== 'object') return;
          if (!has(chapterIds, c.chapter))
            caseErr('bad-case-ref', c.id, 'clue.chapter 不存在：' + c.chapter);
          if (typeof c.weight !== 'number' || !isFinite(c.weight) || c.weight <= 0)
            caseErr('bad-case-shape', c.id, 'clue.weight 须为正有限数：' + c.weight);
          if (npcList && Array.isArray(c.links)) c.links.forEach(function (lid) {
            if (!has(npcIds, lid) && !has(locs, lid) && !has(clueIds, lid))
              caseErr('bad-case-ref', c.id, 'clue.links 悬空端点：' + lid);
          });
        });
        caseHyps.forEach(function (h) {
          caseShape('hypothesis', h, false);
          if (!h || typeof h !== 'object') return;
          if (!Array.isArray(h.needs)) {
            caseErr('bad-case-shape', h.id, 'hypothesis.needs 必须是数组');
          } else h.needs.forEach(function (cid) {
            if (!has(clueIds, cid))
              caseErr('bad-case-ref', h.id, 'hypothesis.needs 引用不存在线索：' + cid);
          });
          if (typeof h.min !== 'number' || !isFinite(h.min) ||
              !Number.isInteger(h.min) || h.min <= 0)
            caseErr('bad-case-shape', h.id, 'hypothesis.min 须为正整数：' + h.min);
          // wrongCost.npc 只在 world.npcs 在场时判（缺席＝npc 全集不可知，跳过不误杀）。
          if (npcList && h.wrongCost && h.wrongCost.npc && !has(npcIds, h.wrongCost.npc))
            caseErr('bad-case-ref', h.id, 'wrongCost.npc 不存在：' + h.wrongCost.npc);
        });
        caseVerdicts.forEach(function (v) {
          caseShape('verdict', v, false);
          if (!v || typeof v !== 'object') return;
          // 空 flag ＝ 收束不留痕（W4 结局差分读不到），按悬空引用记（与 missing-flag-ref 同义）。
          if (!v.flag || typeof v.flag !== 'string')
            caseErr('bad-case-ref', v.id, 'verdict.flag 须为非空字符串');
        });
      }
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
