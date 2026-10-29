// js/events.js
(function (root) {
  'use strict';
  function boot() {
    var G = root.Game;
    function cfg() { return G.data.config; }
    function bucket(name) { return G.data[name] || []; }
    // ── 规范五条 · #4：事件继承（CDDA copy-from 同型，调研 §9 [19]）───────────────────
    // 事件带 `extends:'<parentId>'` ⇒ 以父条目为基底深合并：子覆盖同名键、纯对象递归合
    // （when/scene/where 可只写差异位）、数组与 choices 整组覆盖不拼接、归一产物删 extends 键。
    // 纪律：零 rng、零共享数据改写（子事件产出**新对象**，父条目与原桶逐字节不动）；
    // 无 extends 者**返回原引用** ⇒ 现网（零 extends 使用者）抽序与身份面旧行为不变。
    // 悬空父 id / 链成环 ⇒ extends 视为无操作、原样返回（装配期抛错会炸掉整局抽事件）。
    // memo 只在单次 pool() 调用内生效：测试会就地 data.eventsMain.push(...)，跨调用缓存读脏快照。
    // 覆盖面＝pool() 的全部读者（firstTier/ambientPick/gated/checker/coverage）；
    // **seedMainline 读原桶不读 pool**（它判 onceFlag/when.week，继承子若改这两位在注入面暂不生效）——
    // 现网无 extends 使用者，改读面会动 seedMainline 既有钉测，故该接线与内容批次同归 P5。
    function isPlainObj(o) { return !!o && typeof o === 'object' && !Array.isArray(o); }
    function mergeInto(base, over) {
      var out = {}, i;
      for (i in base) if (Object.prototype.hasOwnProperty.call(base, i)) out[i] = base[i];
      for (i in over) if (Object.prototype.hasOwnProperty.call(over, i)) {
        var b = base[i], o = over[i];
        out[i] = (isPlainObj(b) && isPlainObj(o)) ? mergeInto(b, o) : o;
      }
      delete out.extends;                       // 归一形态：再解析一次结果不变（幂等）
      return out;
    }
    function resolveExtends(list) {
      var own = Object.prototype.hasOwnProperty;
      var byId = {}, i, e;
      for (i = 0; i < list.length; i++) {
        e = list[i];
        if (e && typeof e.id === 'string' && !own.call(byId, e.id)) byId[e.id] = e;
      }
      // 环检测：沿 extends 链走，重复访问即成环 ⇒ 环及其下游一律把 extends 当无操作（原样返回）。
      // 悬空父 id（byId 查无）同样无操作——装配期抛错会炸掉整局抽事件，故只容忍不报错。
      function cyclic(entry) {
        var chain = [], cur = entry, guard = 0;
        while (cur && typeof cur.extends === 'string' && cur.extends) {
          if (chain.indexOf(cur) >= 0) return true;
          chain.push(cur);
          cur = byId[cur.extends];
          if (++guard > list.length) return true;     // 双保险：绝不无限循环
        }
        return false;
      }
      // memo 按**对象身份**记忆（不用 id 键：重复 id 的条目在 dup-id 违例下仍须各自解析）；
      // 只在单次 pool() 调用内有效，不跨调用缓存（测试会就地 data.eventsMain.push(...)）。
      var memoSrc = [], memoOut = [];
      function resolve(entry) {
        if (!entry || typeof entry.extends !== 'string' || !entry.extends) return entry;
        var at = memoSrc.indexOf(entry);
        if (at >= 0) return memoOut[at];
        var out = entry;
        if (!cyclic(entry)) {
          var parent = byId[entry.extends];
          if (parent) {
            var p = resolve(parent);
            out = isPlainObj(p) ? mergeInto(p, entry) : entry;
          }
        }
        memoSrc.push(entry); memoOut.push(out);
        return out;
      }
      var resolved = list.slice();
      for (i = 0; i < list.length; i++) resolved[i] = resolve(list[i]);
      return resolved;
    }
    function pool() {
      // P3c W4 文本波：eventsSocial（data/events/social.js，社交个人线 + 通用校园事件）
      // 追加在**末位**——抽序纪律：firstTier(['main','scripted']) 按数组序先到先得，
      // 本桶内 layer:'ambient' 的通用条目只经 ambientPick、layer:'npc' 的个人线条目只走
      // npc 层（main/scripted 之后、ambient 之前），故末位并入不抢任何既有事件的段位，
      // 现网抽序逐字节不变（桶缺席时 bucket() 回 []，旧 vm 清单零副作用）。
      // W4 案件桶（data/events/case.js）同样追加在末位：layer:'case' 只走 pickFor 的
      // case 层（main/scripted 之后、npc 之前），且全部条目 when.flags.case_started ⇒
      // 未启动案件的局永远不合格；桶长变化不碰既有事件的身份与数组序，复放逐字节不变。
      // 继承归一（#4）在 concat 之后、任何消费面之前一次完成：桶序与段位语义不变。
      return resolveExtends(bucket('scripted').concat(bucket('eventsMain'), bucket('ambient'),
                                       bucket('eventsSocial'), bucket('eventsCase')));
    }
    function consumed(state, ev) {
      // R-P2-6a 闭环(Task 7,处方 (a) 收敛式):门只认 consumedEvents 成员资格,
      // 不再按顶层 ev.once 位形猜"该不该算消费"——迁移后 scripted 的 once 在
      // when.once、main 层 fixture 在顶层,位形两种并存,按单一位形读必漏一边
      // (原实现读顶层 ev.once:scripted 消费后仍复抽,e2e 25 条 once 断言实测红)。
      // 成员资格写入侧恰有三处且各自已完成 once 判定:scenes.applyChoice/consume
      // (onceFlag 兼容顶层/when/where 三位形)、onSettle(ambient 亦按 onceFlag 判定，
      // P3i-A 起 once:false 的 ambient 不消费、改由 recentEvents 冷却控复触发)。
      // 顶层位形钉测(events.test.js 'once 消费后不再抽' 用 ev.once+when:{})仍绿:
      // 其手工 push 的 id 走成员资格门拦截。
      return state.consumedEvents.indexOf(ev.id) >= 0;
    }
    function cooling(state, ev) {
      return ev.layer === 'ambient' && state.recentEvents.indexOf(ev.id) >= 0;
    }
    // 2026-10-29 内容冷却：cooldownDays 以「天」计（1 天 = 4 段），用绝对段号做差；
    // 只读 state.eventCooldowns，零 rng。没有 cooldownDays 的事件行为逐字节不变。
    function slotIdx(state) {
      return ((state.week - 1) * 7 + (state.day - 1)) * 4 + state.slot;
    }
    function cooldownOk(state, ev) {
      if (typeof ev.cooldownDays !== 'number' || ev.cooldownDays <= 0) return true;
      var mem = state.eventCooldowns || {};
      var last = mem[ev.id];
      if (typeof last !== 'number') return true;
      return slotIdx(state) - last >= ev.cooldownDays * 4;
    }
    // once 位形判定单源（终审 I3）：顶层 || when || where 三位形，与 scenes.js 迁移前
    // 自持口径逐字一致——scenes.consume 与本文件 seedMainline 都改调此函数，不留第二套码路。
    function onceFlag(ev) {
      return !!(ev.once || (ev.when && ev.when.once) || (ev.where && ev.where.once));
    }
    function eligible(ev, state, slotName) {
      if (consumed(state, ev) || cooling(state, ev) || !cooldownOk(state, ev)) return false;
      // R-P3a-γ（Task12 修复波）：直取面选课闸——与 seedMainline 同款两行镜像、同约束
      // （headless 兼容：考试事件（examFor，考试 28 条）与出分仪式（gradePhase 键）
      // 只认 enrollment.settle 成功路径 + 在选课）。seedMainline 闸只堵队注入侧，
      // 而 enrolled=false 的旧 headless 路（persona 直写 courses）经 G.scenes.pick →
      // pickFor firstTier 直取仍可抽中 mn-exam-*，applyChoice 钩子为未选课程写 FAIL
      // 成绩、劫持结局——本闸堵抽面。本函数是 pickFor 非队列支唯一的资格缝：
      // firstTier（main+scripted / npc）与 ambientPick 候选过滤全经此判定，一处加闸
      // 全抽面守；队列兑现支（R-P2-4a 跳 eligible）入口只认 seedMainline/settlePending
      // 注入、二者已有同款 enrolled 闸，不在此重复闸（避免冗余双码路）。
      if ((ev.examFor || ev.gradePhase) && state.enrolled !== true) return false;
      if (ev.examFor && (state.courses || []).indexOf(ev.examFor) < 0) return false;
      // R-P2-4b 防御闸（审查修复环 R1-I1）：若无顶层 when 字段，
      // 不得落入 evalWhen(undefined)——rules.js:26 对 falsy when 恒 {ok:true}，
      // 而现网 data/events/scripted.js 带 layer:'scripted' 但缺 when（条件藏在
      // where），无闸时每段恒合格并堵死 main/scripted 通道。Task 6 补 when 后自然放行。
      // 审查建议(上轮遗留 Minor)：'queued' 短路死支已删——queue 兑现路径在
      // pickFor 内直接返回事件对象，从不经过 eligible；Task 5 抽样也不用该分支。
      if (!ev.when) return false;
      return G.rules.evalWhen(ev.when, state, slotName).ok;
    }
    function firstTier(state, slotName, list, layers) {
      for (var i = 0; i < list.length; i++) {
        var ev = list[i];
        if (layers.indexOf(ev.layer) >= 0 && eligible(ev, state, slotName)) return ev;
      }
      return null;
    }
    // Task 5：决定论种子——每次 ambient 抽样用 (seed + rngCounter) >>> 0 新建 rng，
    // 只消费一次 next()；rngCounter 进 state（随存档走）。非 ambient 通道不烧 rng。
    function seedRng(state) {
      return G.rng.create((state.seed + state.rngCounter) >>> 0).next;
    }
    // tilt：学业/考前权重倾斜。weekAcademicLoad 由 onWeekEnd 依上周 history 置入（Task 4
    // 已实现，挂 step 在 Task 8）；examWindow 恒 0 字段先立（state.js），数据接线在 Task 6/8。
    // 无 source 字段的事件因子恒 1（与 weight 单调兼容）。
    function tilt(state, e) {
      var x = 1, load = state.weekAcademicLoad || 0, ex = state.examWindow || 0;
      if (e.source === 'academic') x *= (1 + load);
      else if (e.source === 'external') x *= (1 - 0.5 * load);
      if (e.source === 'study') x *= (1 + ex);
      else if (e.source === 'leisure') x *= (1 - 0.5 * ex);
      return x;
    }
    // ambient 加权随机抽样（替换"数组序第一个合格者"）。
    // 偏离 brief 原文处：`var r = seedRng(state)();` 未乘 total——next() 值域 [0,1)，
    // 对 total≥1 的权重表恒先减后返 cand[0]（100% 命中首位），与 brief 自身
    // "weight 9:1 期望约 90% 命中"测试断言矛盾。按"公式服务测试契约"收敛为
    // r = seedRng(state)() * total，其余逐字沿用 brief。
    function ambientPick(state, slotName, list) {
      var cand = [];
      for (var j = 0; j < list.length; j++) {
        var ev = list[j];
        if (ev.layer === 'ambient' && eligible(ev, state, slotName)) cand.push(ev);
      }
      if (!cand.length) return null;
      var total = 0;
      var w = cand.map(function (e) {
        var x = (e.weight == null ? 1 : e.weight) * tilt(state, e);
        total += x; return x;
      });
      var r = seedRng(state)() * total;
      state.rngCounter++;
      for (var k = 0; k < cand.length; k++) {
        r -= w[k];
        if (r < 0) return cand[k];
      }
      return cand[cand.length - 1];
    }
    // 同段闸（终审 I4，D-P2-21，总纲 §6.1"一段最多一发"= config SLOT_EVENT_MAX:1）：
    // state 记纯 JSON 字符串标记 lastEventSeg='w-d-slot|id'（week/day/slot 全同即同段）。
    // 同段重复调 pickFor → 幂等复返首抽事件、不二次烧 rng、不再出队；破闸两路——
    // ①clock 推进使段标识自然变化（无需 clock 侧改动），②标记内 id 已进
    // consumedEvents（既有"结算后即时复抽"测试面/语义保留，闸释放重抽）。
    // 闸在引擎 pickFor 侧，ui.js 自动抽事件呈现路径零改动（D-P2-21 注记）。
    // SLOT_EVENT_MAX>1 的泛化"段内第 n 发"语义属 P3+；P2 常数钉死 1，非 1 时闸停用。
    function segMark(state, slotName) {
      return state.week + '-' + state.day + '-' + slotName;
    }
    function gated(state, slotName, list) {
      if (cfg().SLOT_EVENT_MAX !== 1) return null;
      var m = state.lastEventSeg;
      if (!m || typeof m !== 'string') return null;
      var sep = m.indexOf('|');
      if (sep < 0 || m.slice(0, sep) !== segMark(state, slotName)) return null;
      var id = m.slice(sep + 1);
      if (state.consumedEvents.indexOf(id) >= 0) { state.lastEventSeg = ''; return null; }
      for (var i = 0; i < list.length; i++)
        if (list[i].id === id) return list[i];
      state.lastEventSeg = '';   // 池已变/悬空标记：同样破闸，不静默复放
      return null;
    }
    function pickFor(state, slotName) {
      var list = pool();
      var held = gated(state, slotName, list);
      if (held) return held;
      var mark = function (ev) {
        if (ev) {
          state.lastEventSeg = segMark(state, slotName) + '|' + ev.id;
          if (typeof ev.cooldownDays === 'number' && ev.cooldownDays > 0) {
            if (!state.eventCooldowns) state.eventCooldowns = {};
            state.eventCooldowns[ev.id] = slotIdx(state);
          }
        }
        return ev;
      };
      if (state.eventQueue.length) {
        var id = state.eventQueue.shift();
        for (var i = 0; i < list.length; i++)
          if (list[i].id === id) {
            // R-P2-4a：队列兑现=已解锁(D-P2)，直接返回事件对象、跳过 when 判定；
            // 严禁原地改写共享数据对象的 layer（Game.data.* 跨局共享），故不做
            // list[i].layer='queued' 突变。
            return mark(list[i]);
          }
        // 悬空 id 容忍（见 effects.js queueEvent 注）：查无此事件即静默出队，
        // 继续走分层抽取（既有运行期语义，静态拦截归 checker missing-event-ref）。
      }
      var top = firstTier(state, slotName, list, ['main', 'scripted']);
      if (top) return mark(top);
      // W4 案件层：位置在 main/scripted 之后、npc 之前。理由：案件事件全部由
      // case_started 旗标门控，未开局时它们永远不合格 ⇒ 旧局抽序逐字节不变；一旦开局，
      // 案件进度优先于个人线闲聊（否则 11 条一次性案件内容可能被 npc 层长期挤掉），
      // 但绝不抢主线/支线——主线与 scripted 的段位语义一字未动。
      var cs = firstTier(state, slotName, list, ['case']);
      if (cs) return mark(cs);
      var npc = firstTier(state, slotName, list, ['npc']);
      if (npc) return mark(npc);
      if (state.weekAmbientCount >= cfg().AMBIENT_WEEK_CAP) return null;
      return mark(ambientPick(state, slotName, list));
    }
    function onSettle(state, log, ev) {
      if (!ev || ev.layer !== 'ambient') return;
      if (state.recentEvents.indexOf(ev.id) < 0) {
        state.recentEvents.push(ev.id);
        while (state.recentEvents.length > cfg().AMBIENT_COOLDOWN)
          state.recentEvents.shift();
      }
      // P3i-A：氛围消费改按 onceFlag 判定——once:false 的 ambient 不写 consumedEvents，
      // 改由上方 recentEvents 冷却 + 每周上限控节奏，从而冷却过后可复触发（激活原空转的
      // cooling 路径）；once:true 仍一次即消费。与 scenes.consume 的 once 判定口径一致。
      if (onceFlag(ev) && state.consumedEvents.indexOf(ev.id) < 0) state.consumedEvents.push(ev.id);
      state.weekAmbientCount++;
    }
    function onWeekEnd(state) {
      state.weekAmbientCount = 0;
      var h = state.history.slice(-28);
      var studyish = h.filter(function (x) {
        return x.category === 'class' || x.category === 'study';
      }).length;
      state.weekAcademicLoad = h.length ? studyish / h.length : 0;
    }
    // R-P2-8a(ledger Task6/7 裁定):"周初必发"用 eventQueue 注入兑现——pickFor 队列支
    // 无条件兑现(D-P2 "queue=已解锁必发"语义,R-P2-4a),不靠数组序:pool() 中 scripted
    // 在 eventsMain 之前,同层先到先得,mn-001 在 week1 dorm/field golden 被 sc-007/005
    // (once:false/宽窗可复抽)永久抢占。
    // 挂点偏离 brief 注记(移交条款:"若冲突以生产语义为准收敛并注明"):onWeekEnd 只在
    // 跨周时触发(state.week≥2),无法在 week1 首个 pick 前注入,而 mn-001 的 when 与
    // 文案锁死 week1——必发只能落在 step 尾每步调用的独立 seed。语义守恒:seed 只排队、
    // 不抽取、不烧 rng(step 不自动抽事件,pre-flight#7);events 缺席/空池零副作用。
    // 数据驱动不硬编码 id:扫 eventsMain 的 main 层 once 事件(once 位形走本文件
    // onceFlag 单源,顶层||when||where 三位形,终审 I3 收口——旧"同 scenes.onceFlag
    // 口径"的第二套判定式已删)。when.week 覆盖当前周即候补。
    // 防重双闸:consumedEvents 成员资格(兑现后经 Task7 消费链闭合,不再复注)
    //          + eventQueue 成员资格(未兑现前不重复入队)。
    function seedMainline(state) {
      var list = bucket('eventsMain');
      for (var i = 0; i < list.length; i++) {
        var ev = list[i];
        if (ev.layer !== 'main') continue;
        if (!onceFlag(ev)) continue;
        // P3a Global Constraint「headless 兼容」：persona 直写 courses（enrolled=false）
        // 的旧 headless 路不得被考试事件改写终态——含 examFor 的事件（考试 28 条）与
        // 出分仪式（gradePhase 键，grade 依赖考试语义）只认 enrollment.settle 成功路径。
        if ((ev.examFor || ev.gradePhase) && state.enrolled !== true) continue;
        if (ev.examFor && (state.courses || []).indexOf(ev.examFor) < 0) continue;
        if (state.consumedEvents.indexOf(ev.id) >= 0) continue;
        if (state.eventQueue.indexOf(ev.id) >= 0) continue;
        var wk = ev.when && ev.when.week;
        if (wk && (state.week < wk[0] || state.week > wk[1])) continue;
        state.eventQueue.push(ev.id);
      }
    }
    G.events = { pool: pool, pickFor: pickFor, onSettle: onSettle,
                 onWeekEnd: onWeekEnd, eligible: eligible, seedMainline: seedMainline,
                 onceFlag: onceFlag,   // 终审 I3：once 位形判定单源，scenes.consume 改调
                 // brief Produces 面：供测试直接注入候选的 ambient 抽样入口
                 __ambientPick: ambientPick,
                 // 规范五条 #4 面：继承解析器（pool() 内部同一函数，供钉测直取装配语义）
                 __resolveExtends: resolveExtends };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
