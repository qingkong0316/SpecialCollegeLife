// js/ui.js — 渲染层:薄渲染、只读 Game.*;五段 dialogue/choice/stats/map/dev(spec §1)
(function (root) {
  'use strict';
  // 呈现层汉化：引擎键(段名/速度键)保持英文契约，玩家可见文案全中文(galgame 铁律)。
  // 段名口径见总纲 §2：早段/中段/晚课段/黄金段。
  var SLOT_CN = { morning: '早段', midday: '中段', evening_class: '晚课段', golden: '黄金段' };
  var SPEED_CN = { slow: '慢', mid: '中', fast: '快', off: '立即' };
  var POP_CN = { cold: '冷门', normal: '普通', hot: '热门', star: '爆款' };
  var ROLL_CN = { high: '严', mid: '一般', low: '松' };   // P3b Task2：点名倾向汉化
  // P3b Task2 选课抽屉分组判据。Fix-Ring R1（裁定不可改）：category 归数据面
  // （data/courses.js 携带 major|lab|free），引擎/内容分离铁律——UI 层不留 id/hardness
  // 回退表。缺 category 属开发期数据错误：归 free 组不吞课，同时经 warn 打一条 dev
  // 面板可见告警（静默兜底会掩盖数据缺字段）。
  function categoryOf(co, warn) {
    if (co.category) return co.category;
    warn('课程 ' + co.id + ' 缺 category，已归公共任选');
    return 'free';
  }
  var DAY_CN = '一二三四五六七';
  var DIM_CN = { academic: '学业', network: '关系', experience: '体验',
                 self: '自我', selfreliance: '自立' };
  function mount(state, opts) {
    var doc = root.document;
    if (!doc) return;
    opts = opts || {};
    var G = root.Game;
    var cfg = G.data.config;
    // P3a：seed 时基（浏览器每局新种子；假 DOM/测试经 mountWith 注入定值 seed 或整份
    // state，决定论不破——Date.now 只作浏览器种子入口，非抽样路径零烧 rngCounter）。
    if (!state) {
      state = G.state.createInitialState(opts.seed != null ? opts.seed : Date.now());
      state.flags.ui = { speed: cfg.DEFAULT_TEXT_SPEED };
    }
    // 开局选课闸：enrollment 模块在场（index 接线在 Task 12）且未选课才挂 enroll 面。
    var phase = (!G.enrollment || state.enrolled) ? 'plan' : 'enroll';
    var bets = {};
    // P3b Task2 抽屉态（mount 闭包域，每局重挂自然重置）：组头默认全展开（undefined=开）；
    // expanded 记行内「详见」简介展开态（按课程 id）。
    var drawers = {}, expanded = {};
    var timer = null, afterPlay = null, devEntries = [], devOpen = false, backlogOpen = false, devMsg = '';
    var enrollErr = '';   // 终审修复波 #4：选课拒绝文案的 mount 域副本（enroll-err 带渲染只认它）
    // Fix-Ring R1：数据缺 category 的 dev 面板告警缓冲——render() 头部清空、renderEnroll
    // 分组时经 categoryOf 重新灌入（每轮全量渲染自净，不跨 phase 残留）。
    var devWarns = [];

    function el(tag, cls, text) {
      var n = doc.createElement(tag);
      if (cls) n.className = cls;
      if (text !== undefined) n.textContent = text;
      return n;
    }
    function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }
    function btn(cls, text, fn) {
      var b = el('button', cls, text); b.type = 'button';
      b.addEventListener('click', fn); return b;
    }

    // ---- 骨架 ----
    var app = doc.getElementById('app');
    clear(app);
    var statusbar = el('header', 'statusbar');
    var barStats = el('section', 'stats');
    var panelMap = el('section', 'map-grid');
    var panelActs = el('section', 'actions');
    var panelScene = el('section', 'scene');
    var boxLines = el('p', 'scene-lines');
    var boxChoices = el('div', 'choices');
    var btnAdvance = btn('advance', '推进本段', function () { onAdvance(); });
    var btnNextLine = btn('next-line', '下一句', function () { tapLine(); });
    boxLines.addEventListener('click', function () { tapLine(); });
    var devBox = el('section', 'dev');
    var backlogBox = el('section', 'backlog');
    var settingsBar = el('footer', 'settings');
    var speedBtn = btn('speed', '', function () { cycleSpeed(); });
    var devBtn = btn('toggle-dev', '结算明细', function () { devOpen = !devOpen; renderDev(); });
    var backlogBtn = btn('toggle-backlog', '回看', function () { backlogOpen = !backlogOpen; renderBacklog(); });
    panelScene.appendChild(boxLines); panelScene.appendChild(btnNextLine); panelScene.appendChild(boxChoices);
    settingsBar.appendChild(speedBtn); settingsBar.appendChild(devBtn); settingsBar.appendChild(backlogBtn);
    [statusbar, barStats, panelMap, panelActs, panelScene, btnAdvance, devBox, backlogBox, settingsBar]
      .forEach(function (n) { app.appendChild(n); });
    var bars = {};
    ['energy', 'stress', 'money'].forEach(function (k) {
      var wrap = el('div', 'bar bar-' + k);
      var fill = el('span', 'fill');
      wrap.appendChild(fill); barStats.appendChild(wrap); bars[k] = fill;
    });

    // ---- 打字机 ----
    function chars() { return cfg.TEXT_SPEED[state.flags.ui.speed || cfg.DEFAULT_TEXT_SPEED]; }
    function cycleSpeed() {
      var o = cfg.SPEED_ORDER, cur = state.flags.ui.speed || cfg.DEFAULT_TEXT_SPEED;
      state.flags.ui.speed = o[(o.indexOf(cur) + 1) % o.length];
      renderSettings();
    }
    function playNode(lines, read, then) {
      G.dialogue.start(lines, { speed: chars(), read: read });
      afterPlay = then;
      if (chars() > 0 && !read && root.setInterval && root.clearInterval) {
        stopTimer();
        timer = root.setInterval(function () { G.dialogue.tick(); paintLine(); }, cfg.TEXT_TICK_MS);
      }
      paintLine();
    }
    function stopTimer() {
      if (timer && root.clearInterval) root.clearInterval(timer);
      timer = null;
    }
    function paintLine() {
      var cur = G.dialogue.current();
      if (cur) {
        boxLines.textContent = cur.text.slice(0, cur.revealed);
        btnNextLine.textContent = cur.typing ? '补全整句' : '下一句';
      } else {
        stopTimer();
        var t = afterPlay; afterPlay = null;
        if (t) t();
      }
    }
    function tapLine() {
      if (phase !== 'scene') return;
      if (!G.dialogue.done()) { G.dialogue.advance(); paintLine(); }
    }

    // ---- 段循环 ----
    function slotName() { return G.clock.slotName(state); }
    function isClass() { return G.schedule.isOccupiedByCourse(state, state.day, slotName()); }
    function onAdvance() {
      if (state.ended || phase === 'scene' || phase === 'enroll') return;
      var ev = isClass() ? null : G.scenes.pick(state, slotName());
      if (!ev) { doStep(); return; }
      phase = 'scene';
      render();
      clear(boxChoices);
      playNode(ev.scene.lines, !!state.readNodes[ev.id], function () { renderChoices(ev); });
    }
    function renderChoices(ev) {
      clear(boxChoices);
      var ok = {};
      G.scenes.choiceWhen(state, ev, slotName()).forEach(function (x) { ok[x.idx] = 1; });
      ev.choices.forEach(function (ch, i) {
        var b = btn('choice', ch.text, function () { choose(ev, i); });
        if (!ok[i]) { b.disabled = true; b.textContent = ch.text + '（准备不足）'; }
        boxChoices.appendChild(b);
      });
    }
    function choose(ev, i) {
      var ch = ev.choices[i];
      clear(boxChoices);
      playNode(ch.reply.lines, !!state.readNodes[ev.id], function () {
        // applyChoice 在 main.settle 之外改账:手动补 diff,事件增量才进结算明细(策划审计面)
        var before = { money: state.resources.money, energy: state.resources.energy,
                       fatigue: state.resources.fatigue, stress: state.attrs.stress };
        G.scenes.applyChoice(state, ev, i);       // 先演完 reply 才结算(D5 顺序)
        var r = state.resources, a = state.attrs;
        devEntries.push({ week: state.week, day: state.day, slot: slotName(),
          category: 'scene', activityId: ev.id,
          deltas: { money: r.money - before.money, energy: r.energy - before.energy,
                    fatigue: r.fatigue - before.fatigue, stress: a.stress - before.stress } });
        doStep();
      });
    }
    function doStep() {
      var report = {};
      G.main.step(state, report);
      if (report.settleLog) devEntries.push(report.settleLog);
      phase = state.ended ? 'ended' : 'plan';
      render();
    }

    // ---- 五段渲染 ----
    function renderStatus() {
      statusbar.textContent = '第' + state.week + '周 · 第' + state.day + '天 · ' +
        (SLOT_CN[slotName()] || slotName()) + '（段 ' + G.clock.index(state) + '/' + G.clock.totalSlots() + '）';
    }
    function pct(v, max) { return Math.max(0, Math.min(100, (v / max) * 100)); }
    function renderStats() {
      bars.energy.style.width = pct(state.resources.energy, cfg.ENERGY_BASE) + '%';
      bars.stress.style.width = pct(state.attrs.stress, 100) + '%';
      bars.money.style.width = pct(state.resources.money, cfg.ALLOWANCE) + '%';
    }
    function renderMap() {
      clear(panelMap);
      var regions = {};
      G.data.locations.forEach(function (l) {
        (regions[l.region] = regions[l.region] || []).push(l);
      });
      Object.keys(regions).forEach(function (r) {
        panelMap.appendChild(el('div', 'region-label', r));
        var row = el('div', 'region-row');
        panelMap.appendChild(row);
        regions[r].forEach(function (l) {
          var reach = G.map.isReachable(state, l.id, slotName());
          var b = btn('loc' + (l.id === state.location ? ' here' : '') + (reach ? '' : ' far'),
                      l.name, function () {
            state.location = l.id; state.pendingAction = null; render();
          });
          if (!reach) b.disabled = true;
          row.appendChild(b);
        });
      });
    }
    function renderActs() {
      clear(panelActs);
      var loc = G.map.byId(state.location);
      var hint = '当前地点：' + (loc ? loc.name : state.location);
      if (loc && loc.travelSegmentsFromDorm) {
        hint += '（往返约 ' + loc.travelSegmentsFromDorm + ' 段，暂不扣）';
      }
      panelActs.appendChild(el('p', 'hint', hint));
      var ids = G.map.actionsAt(loc), any = false;
      ids.forEach(function (id) {
        var a = G.activities.byId(id);
        if (!a || !G.activities.canDo(state, id, state.day, slotName())) return;
        any = true;
        panelActs.appendChild(btn('act' + (state.pendingAction === id ? ' picked' : ''),
          a.name, function () {
            state.pendingAction = (state.pendingAction === id ? null : id);
            if (id !== 'study' && id !== 'review') state.pendingTarget = null;
            render();
          }));
      });
      if (!any) panelActs.appendChild(el('p', 'hint', '该地点此段暂无可用行动——可直接推进，空着也是活。'));
    }
    // P3b Task2：选课抽屉四组（教务已排/专业课/实验实践/公共任选）。分组判据 = 数据面
    // category（Fix-Ring R1 归位，UI 零回退表）；保底组行判据 required===true。投豆 =
    // 滑轨（0–BEAN_BET_MAX 连续、步进 1，落实 D-P3a-4）+ ±5 微调钮双用面（测试/无障碍），
    // 两路同写 bets；同组互斥班次「后到覆盖」（UI 防呆，裁决语义仍归 enrollment.settle）。
    // 假 DOM 无 range/input 事件面：滑轨赋值防护（type 回读不成即不写 value），测试全走 ±5。
    function renderEnroll() {
      clear(panelActs);
      var pool = G.enrollment.pool(state);
      // Fix-Ring R1 M-3：总额节点先建（后挂）——courseRow 闭包捕获引用，拖动 input 期
      // 就地改文案、不重建 DOM（旧实现 input 即 render() 整面重建，替换 range 节点、
      // Chrome pointer-capture 拖动被中断）。
      var totalNode = el('p', 'enroll-total');
      panelActs.appendChild(el('p', 'hint', '开局抢课：总额 ' + cfg.BEANS_TOTAL +
        ' 豆，单门上限 ' + cfg.BEAN_BET_MAX + '。爆款课线在 ' +
        cfg.POPULARITY_LINES.star[0] + ' 以上——抢不到也是剧情。'));
      function betOf(id) { return bets[id] || 0; }
      function applyBet(id, v) {
        v = Math.round(Number(v) || 0);
        v = Math.max(0, Math.min(cfg.BEAN_BET_MAX, v));
        if (v > 0) {                              // 同组后到覆盖：他条目清零退回豆池（豆不双花）
          var g = G.enrollment.courseById(id).group;
          if (g) pool.forEach(function (other) {
            if (other !== id && G.enrollment.courseById(other).group === g && bets[other])
              bets[other] = 0;
          });
        }
        bets[id] = v;                             // enrollErr 清空时机沿用现行（仅确认成功撤带）
      }
      function infoOf(co) {
        return co.name + '（' + co.credits + '学分·' + POP_CN[co.popularity] + '·复习' +
          co.reviewNeed.final + '段·给分上限' + co.gpaCap + '·点名' +
          (ROLL_CN[co.rollcallTendency] || co.rollcallTendency) + '）';
      }
      function descOf(co) {
        var box = el('div', 'enroll-desc');
        box.appendChild(el('p', 'enroll-desc-line', (co.subjectGag || []).join('、')));
        var meetsCn = (co.meets || []).map(function (m) {
          return '周' + DAY_CN.charAt(m.day - 1) + (SLOT_CN[m.slot] || m.slot);
        }).join('、');
        box.appendChild(el('p', 'enroll-desc-line',
          meetsCn ? '课次：' + meetsCn : '课次灵活·以考试为中心'));
        if (co.popularity === 'star')
          box.appendChild(el('p', 'enroll-desc-line', '重注才有一搏，投不满线档会落空'));
        return box;
      }
      function courseRow(id, locked) {
        var co = G.enrollment.courseById(id);
        var row = el('div', 'enroll-row');
        row.appendChild(el('span', 'enroll-info', infoOf(co)));
        row.appendChild(btn('enroll-detail', '详见', function () {
          expanded[id] = !expanded[id]; render();
        }));
        if (expanded[id]) row.appendChild(descOf(co));
        if (locked) {
          row.appendChild(el('span', 'enroll-locked', '教务代选·不可投'));
          return row;
        }
        var b = betOf(id);
        var r = el('input', 'enroll-slide');
        r.type = 'range'; r.min = '0'; r.max = String(cfg.BEAN_BET_MAX); r.step = '1';
        if (r.type === 'range') r.value = String(b);   // 假 DOM 赋值防护：无 range 面即不写
        var betSpan = el('span', 'enroll-bet', '投豆·' + co.name + '：' + b);
        // Fix-Ring R1 M-3 分工：input（拖动实时）只就地更新本行豆数文本 + 总额文案，
        // 闭包捕获节点引用、零 DOM 重建——旧实现双事件同走 applyBet+render()，拖动即
        // 断手势；change（松手释放）才走提交面 applyBet+render() 全量重建。±5 钮路径不变。
        r.addEventListener('input', function () {
          var v = Math.max(0, Math.min(cfg.BEAN_BET_MAX, Math.round(Number(r.value) || 0)));
          betSpan.textContent = '投豆·' + co.name + '：' + v;
          var live = 0;
          pool.forEach(function (other) { live += other === id ? v : betOf(other); });
          totalNode.textContent = '已投 ' + live + '/' + cfg.BEANS_TOTAL;
        });
        r.addEventListener('change', function () { applyBet(id, Number(r.value)); render(); });
        row.appendChild(r);
        row.appendChild(btn('enroll-minus', '-5', function () {
          applyBet(id, betOf(id) - 5); render();
        }));
        row.appendChild(btn('enroll-plus', '+5', function () {
          applyBet(id, betOf(id) + 5); render();
        }));
        row.appendChild(betSpan);
        return row;
      }
      var reqIds = G.enrollment.requiredCourses().map(function (c) { return c.id; });
      var byCat = { major: [], lab: [], free: [] };
      pool.forEach(function (id) {
        byCat[categoryOf(G.enrollment.courseById(id), function (msg) { devWarns.push(msg); })]
          .push(id);
      });
      [
        { name: '教务已排', items: reqIds, locked: true },
        { name: '专业课', items: byCat.major },
        { name: '实验实践', items: byCat.lab },
        { name: '公共任选', items: byCat.free }
      ].forEach(function (grp) {
        // 终审 Minor-2：锁定组（教务已排=保底 required）不可投豆，组头省略「已投 0 豆」
        // 小计——恒零属语义冗余；非锁定组形制不变。
        var headTxt;
        if (grp.locked) {
          headTxt = grp.name + '（' + grp.items.length + ' 条）';
        } else {
          var invested = grp.items.reduce(function (n, id) { return n + betOf(id); }, 0);
          headTxt = grp.name + '（' + grp.items.length + ' 条·已投 ' + invested + ' 豆）';
        }
        panelActs.appendChild(btn('enroll-group', headTxt, function () {
            drawers[grp.name] = drawers[grp.name] === false;  // undefined(默认开)→收；false→开
            render();
          }));
        if (drawers[grp.name] === false) return;
        grp.items.forEach(function (id) {
          panelActs.appendChild(courseRow(id, !!grp.locked));
        });
      });
      var sum = 0;
      pool.forEach(function (id) { sum += betOf(id); });
      totalNode.textContent = '已投 ' + sum + '/' + cfg.BEANS_TOTAL;
      panelActs.appendChild(totalNode);
      panelActs.appendChild(btn('enroll-confirm', '确认选课', function () {
        var r = G.enrollment.settle(state, bets);
        if (!r.ok) {
          // 终审修复波 #4：拒绝文案落 mount 域 enrollErr（enroll-err 带渲染面），
          // devMsg 同文喂 dev 抽屉——旧实现 enroll-err 直读 devMsg，靠"同一次 render
          // 里 renderEnroll 先于 renderDev"的脆弱时序幸存。
          enrollErr = '选课未生效：' + Object.keys(r.reasons).map(function (k) {
            return k === '__total' || k === '__credits' ? r.reasons[k] : k + '：' + r.reasons[k];
          }).join('；');
          devMsg = enrollErr;
          render();                            // 不落 phase——spec §3「报错停留，不动 state」
          return;
        }
        enrollErr = '';                        // 确认成功即撤错误带
        phase = 'plan'; render();
      }));
      // enroll-err：拒绝原因同屏给一份 class='enroll-err'（只认 enrollErr，非空即渲染）
      if (enrollErr) {
        panelActs.appendChild(el('p', 'enroll-err', enrollErr));
      }
    }
    // D-P3a-6：复习目标课 chip。文案英文键属"课程 id 即契约"豁免面——chip 以 id 定位，
    // 课程名已在选课/课表面汉化呈现。
    function renderTargets() {
      var a = state.pendingAction;
      if (a !== 'study' && a !== 'review') return;
      var row = el('div', 'targets');
      row.appendChild(el('span', 'hint', '目标课：'));
      (state.courses || []).forEach(function (id) {
        row.appendChild(btn('target-chip' + (state.pendingTarget === id ? ' picked' : ''),
          id, function () {
            state.pendingTarget = (state.pendingTarget === id ? null : id);
            render();
          }));
      });
      panelActs.appendChild(row);
    }
    function renderClass() {
      clear(panelActs);
      var co = G.schedule.courseAt(state, state.day, slotName());
      panelActs.appendChild(el('p', 'class-note',
        co ? ('这节是《' + co.name + '》，坐老位置。') : '上课段。'));
      var skipBtn = btn('skip-class', '翘课（P2 开放）', function () {});
      skipBtn.disabled = true;
      panelActs.appendChild(skipBtn);
    }
    function renderEnded() {
      clear(panelMap); clear(panelActs); clear(panelScene);
      var ed = null;
      if (state.endingId && G.endings && G.data.endings) {
        G.data.endings.forEach(function (e) { if (e.id === state.endingId) ed = e; });
        if (!ed && state.endingId === 'ed-nothing') ed = G.endings.builtinFallback();
      }
      if (!ed) {
        panelActs.appendChild(el('p', 'ended', '本学期结束（已结算 ' + state.settledCount + ' 段）'));
        btnAdvance.disabled = true;
        return;
      }
      panelActs.appendChild(el('p', 'end-title', ed.title));
      (ed.lines || []).forEach(function (t) { panelActs.appendChild(el('p', 'end-line', t)); });
      var dims = G.endings.dims(state);
      G.data.config.DIM_KEYS.forEach(function (k) {
        panelActs.appendChild(el('p', 'end-dim', (DIM_CN[k] || k) + ' ' + dims[k] + '/100'));
      });
      panelActs.appendChild(btn('restart', '重开一局', function () {
        if (root.location && root.location.reload) root.location.reload();
      }));
      btnAdvance.disabled = true;
    }
    function renderDev() {
      clear(devBox);
      if (!devOpen) return;
      if (devMsg) { devBox.appendChild(el('div', 'dev-msg', devMsg)); devMsg = ''; }
      devWarns.forEach(function (w) { devBox.appendChild(el('div', 'dev-msg', w)); });
      // Task 9: dev 抽屉存/读档。G.save 缺席或无 localStorage 均软失败;
      // 读档原地清空再灌入——保持 Game.ui.state 引用同一对象(main/ui 闭包共享)。
      devBox.appendChild(btn('toggle-save', '存档', function () { G.save && G.save.save(state); }));
      devBox.appendChild(btn('toggle-load', '读档', function () {
        var s = G.save && G.save.load();
        if (!s) {
          // D-P3a-15 不迁移：save.load 版本闸拒读即旧档；防御式直读原始 JSON 报文案。
          // save.js 零改动——版本判定只走 SAVE_VERSION 字段一条路。
          try {
            var raw = root.localStorage && root.localStorage.getItem(cfg.SAVE_KEY);
            if (raw && JSON.parse(raw).version !== cfg.SAVE_VERSION)
              devMsg = '旧档不兼容（存档版本≠当前版本），已忽略';
          } catch (e) { /* 解析失败视同无档 */ }
          return;
        }
        Object.keys(state).forEach(function (k) { delete state[k]; });
        Object.keys(s).forEach(function (k) { state[k] = s[k]; });
        // flags 兜底:旧档/外部档可能缺 flags 或 flags.ui——renderSettings/cycleSpeed/chars
        // 都直读 state.flags.ui.speed,缺席会抛;默认速度走 cfg.DEFAULT_TEXT_SPEED。
        state.flags = s.flags || {};
        state.flags.ui = state.flags.ui || { speed: cfg.DEFAULT_TEXT_SPEED };
        // 修复环 R1 读档补定局：盘上 ended 自动档 endingId 恒 ''（翻转步 G.save.auto
        // 先于 main 定局挂点落盘）——ended 态灌入后补一次 step，走 main.step 头部
        // 收口幂等补写 endingId，renderEnded 才见结局面板；ended 入 step 首行即返，
        // 不推段。非 ended 不补（补了会白推进一个段）。
        if (state.ended && G.main && G.main.step) G.main.step(state);
        // 呈现态重置(修复环:scene 演到一半读档,afterPlay/选项/timer 是旧场景 closure,
        // 不清会把已弃流程继续跑完造成双结算):停表、断回调、phase 回 plan、清选项、清明细。
        stopTimer();
        afterPlay = null;
        devEntries.length = 0;
        clear(boxChoices);
        phase = state.ended ? 'ended' : 'plan';
        render();
      }));
      devEntries.slice(-30).forEach(function (log) {
        function fmt(n) { return (n > 0 ? '+' : '') + n; }
        // dev 面板英文键豁免,但能汉化就汉化:段名走 SLOT_CN,scene 条目读作"事件".
        var slotCn = SLOT_CN[log.slot] || log.slot;
        var catCn = log.category === 'scene' ? '事件' : log.category;
        devBox.appendChild(el('div', 'dev-line',
          'W' + log.week + 'D' + log.day + ' ' + slotCn + ' · ' + catCn +
          (log.activityId ? '(' + log.activityId + ')' : '') +
          ' 钱' + fmt(log.deltas.money) + ' 精' + fmt(log.deltas.energy) +
          ' 疲' + fmt(log.deltas.fatigue) + ' 压' + fmt(log.deltas.stress)));
      });
    }
    function renderBacklog() {
      clear(backlogBox);
      if (!backlogOpen) return;
      G.dialogue.backlog().forEach(function (t) {
        backlogBox.appendChild(el('div', 'backlog-line', t));
      });
    }
    function renderSettings() {
      var sp = state.flags.ui.speed || cfg.DEFAULT_TEXT_SPEED;
      speedBtn.textContent = '速度：' + (SPEED_CN[sp] || sp);   // 仅显示汉化；state 仍存英文键
    }

    function render() {
      devWarns.length = 0;
      renderStatus(); renderStats(); renderSettings();
      if (phase === 'enroll') {
        panelMap.className = 'map-grid off'; panelActs.className = 'actions';
        panelScene.className = 'scene off'; btnNextLine.className = 'next-line off';
        btnAdvance.className = 'advance off';
        renderEnroll(); renderDev(); renderBacklog(); return;
      }
      var planning = !state.ended && phase === 'plan';
      panelMap.className = 'map-grid' + (planning ? '' : ' off');
      panelActs.className = 'actions' + (phase === 'scene' ? ' off' : '');
      panelScene.className = 'scene' + (phase === 'scene' ? '' : ' off');
      btnNextLine.className = 'next-line' + (phase === 'scene' ? '' : ' off');
      btnAdvance.className = 'advance' + (phase === 'scene' ? ' off' : '');
      if (phase !== 'scene') clear(boxChoices);
      if (state.ended) { renderEnded(); }
      else {
        renderMap();
        if (isClass()) renderClass(); else renderActs();
        renderTargets();
      }
      renderDev(); renderBacklog();
    }

    // 测试注入口（假 DOM 走查专用）：直落一个场景的选项渲染终态。
    G.ui.__test = { renderSceneFor: function (ev) {
      phase = 'scene'; render(); clear(boxChoices);
      // 假 DOM 无 setInterval：speed 0 直放全量台词，绕开打字机面，只验选项渲染终态
      G.dialogue.start(ev.scene.lines, { speed: 0 });
      while (!G.dialogue.done()) G.dialogue.advance();
      renderChoices(ev);
    } };

    G.ui.state = state;
    G.ui.render = render;
    render();
  }

  root.Game = root.Game || {};
  root.Game.ui = { mount: mount, mountWith: mount };   // mountWith=显式注入口，同函数别名

  if (root.document) {
    if (root.document.readyState === 'loading') {
      // 包一层：直接把 mount 交给 addEventListener 会把 Event 对象当 state 传入，
      // 破坏 Date.now 新局分支（file:// 双击即玩铁律）——空参调用才走 seed 时基面。
      root.document.addEventListener('DOMContentLoaded', function () { mount(); });
    } else {
      mount();
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
