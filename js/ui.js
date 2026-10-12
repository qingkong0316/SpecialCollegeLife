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
  // P3c D3 §12.5 呈现层常量（纯显示译名，零判据作用；引擎键契约不变）。
  // E1 字形改造（2026-10-13 晨用户拍板）：时钟/档位图标/表情脸一律 **CSS 画形**
  // （.clock/.tier-glyph/.cell 规则在 styles/ui.css）——JS 侧零 emoji、零格符字面，
  // 根治旧环境豆腐块与读屏不可读；档位语义与 tierOf 口径不变。
  var HARDNESS_CN = { soft: '水课', normal: '普通', lab: '实践', hard: '硬课' };
  var CAT_CN = { major: '专业课', lab: '实验实践', free: '公共任选' };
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
    // P3c D1 三步向导态（B1 spec）：1 总览+过滤 → 2 逐门投豆 → 3 确认页。草稿态
    // （bets/drawers/expanded）跨步保留；引擎 settle 只在步骤三触发（唯一落账闸）。
    var enrollStep = 1, catFilter = null;
    // P3b Task2 抽屉态（mount 闭包域，每局重挂自然重置）：组头默认全展开（undefined=开）；
    // expanded 记行内「详见」简介展开态（按课程 id）。
    var drawers = {}, expanded = {};
    var timer = null, afterPlay = null, devEntries = [], devOpen = false, backlogOpen = false, devMsg = '';
    var enrollErr = '';   // 终审修复波 #4：选课拒绝文案的 mount 域副本（enroll-err 带渲染只认它）
    // Fix-Ring R1：数据缺 category 的 dev 面板告警缓冲——render() 头部清空、renderEnroll
    // 分组时经 categoryOf 重新灌入（每轮全量渲染自净，不跨 phase 残留）。
    var devWarns = [];
    // P3c D2 引导态（B2 §2）：mount 闭包缓存纯 localStorage 步号，与 state/存档零耦合。
    // 模块缺席（旧 vm 清单不载 tutorial.js）⇒ TUT 假值，呈现面全局静默。
    var TUT = (G.tutorial && G.data.tutorial) ? G.data.tutorial : null;
    var tutStep = null, tutHi = null;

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
    var tierBox = el('div', 'tiers');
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
    // D3 配色开关：null=跟段自动（夜间段深、日间浅）/ 'light' / 'dark'。落 mount 闭包，
    // 与引导态同理不入 state/存档（否则破 byte-stable 复放面）。
    var themeOverride = null;
    var themeBtn = btn('theme', '', function () {
      themeOverride = themeOverride === null ? 'light' : themeOverride === 'light' ? 'dark' : null;
      render();
    });
    var devBtn = btn('toggle-dev', '结算明细', function () { devOpen = !devOpen; renderDev(); });
    var backlogBtn = btn('toggle-backlog', '回看', function () { backlogOpen = !backlogOpen; renderBacklog(); });
    var tutBox = el('div', 'tutorial off');   // D2 引导 overlay 容器（fixed，零布局位移）
    panelScene.appendChild(boxLines); panelScene.appendChild(btnNextLine); panelScene.appendChild(boxChoices);
    settingsBar.appendChild(speedBtn); settingsBar.appendChild(themeBtn);
    settingsBar.appendChild(devBtn); settingsBar.appendChild(backlogBtn);
    [statusbar, barStats, tierBox, panelMap, panelActs, panelScene, btnAdvance, devBox, backlogBox, settingsBar, tutBox]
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
    // D3 时间头（§12.5「第X周 · 月日 · 段名 + 一排 4 个时钟图标」）：段名走 SLOT_CN，
    // 时钟用系统字体栈的表盘字符（零外链，file:// 离线不破）；已过灰/当前亮/未至淡。
    // 裸计数「段 n/504」保留在时间头尾（B3 冲突项，撤不撤待用户裁决，本波不擅自删）。
    function renderStatus() {
      clear(statusbar);
      statusbar.appendChild(el('span', 'time-date', '第' + state.week + '周 · 周' +
        DAY_CN.charAt(state.day - 1) + ' · ' + (SLOT_CN[slotName()] || slotName())));
      var row = el('span', 'clocks');
      var cur = state.slot;
      G.clock.SLOTS.forEach(function (s, i) {
        row.appendChild(el('span', 'clock clock-' + s +
          (i < cur ? ' past' : i === cur ? ' now' : ' next'), ''));
      });
      statusbar.appendChild(row);
      statusbar.appendChild(el('span', 'clock-count',
        '段 ' + G.clock.index(state) + '/' + G.clock.totalSlots()));
    }
    // D3 状态档位图标（§12.5「状态要可读、数值要藏」）：四常驻资源各一枚图标 + 四格档位。
    // 档位是显示层的四分位（≤25/50/75/100%），引擎字段与判定路径一律不动。
    function tierOf(v, max) {
      // D3 修复环：0 值给 0 格（审查 #6——原实现恒 ≥1，「耗尽」与「很低」不可分）。
      if (v <= 0) return 0;
      var r = max > 0 ? Math.max(0, Math.min(1, v / max)) : 0;
      return Math.max(1, Math.ceil(r * 4));
    }
    // E1 字形改造：档位=1 枚 CSS 画形 glyph + 4 个 .cell（填充位加 .on）。
    // 全程零文本字符（数值要藏 + 零字体依赖双达标），压力脸走 face-0..3 差分位。
    function tierNode(key, glyphCls, n, stateCls) {
      var t = el('span', 'tier tier-' + key + stateCls);
      t.appendChild(el('span', 'tier-glyph ' + glyphCls));
      for (var i = 1; i <= 4; i++) t.appendChild(el('span', 'cell' + (i <= n ? ' on' : '')));
      return t;
    }
    function renderTiers() {
      clear(tierBox);
      var e = tierOf(state.resources.energy, cfg.ENERGY_BASE);
      // D3 修复环（审查 #3）：金钱分母从 ALLOWANCE 改 ×2——原口径下计划收支余额
      // 1690–3700 恒 ≥3/4 格，「钱包鼓瘪」失去表意；×2 后全学期落 2–4 格、破防掉格。
      var m = tierOf(state.resources.money, cfg.ALLOWANCE * 2);
      var f = tierOf(state.resources.fatigue, cfg.FATIGUE_CAP);
      var s = tierOf(state.attrs.stress, 100);
      // 压力脸下标：1..4 档→face-0..3，0 档钳 face-0（审查 #6 连带，E1 后仍是差分位）。
      var faceIdx = Math.max(0, Math.min(3, s - 1));
      tierBox.appendChild(tierNode('energy', 'g-energy', e, e <= 1 ? ' low' : ''));
      tierBox.appendChild(tierNode('money', 'g-money', m, ''));
      tierBox.appendChild(tierNode('fatigue', 'g-fatigue', f, f >= 3 ? ' warn' : ''));
      tierBox.appendChild(tierNode('stress', 'g-face face-' + faceIdx, s, s >= 3 ? ' warn' : ''));
    }
    // D3 配色基调：奶油白底 + 墨青主色 + 金色强调（日间段），夜间段（晚课/黄金）自动切深；
    // themeBtn 三态循环 自动→浅→深。深浅走 body 上的 CSS 变量组，不写 state（复放铁律）。
    // D3 修复环（审查 #5）body.className 归本函数专有的整体覆写面：假 DOM 无 documentElement/
    // classList，后续波次要挂 body 的类（D2/P4）必须经本行拼接注册或改挂 #app，不得直写。
    function renderTheme() {
      var auto = state.slot >= 2;                       // evening_class / golden
      var mode = themeOverride || (auto ? 'dark' : 'light');
      if (doc.body) doc.body.className = 'theme-' + mode + ' seg-' + slotName();
      themeBtn.textContent = '配色：' + (themeOverride === null ? '自动' :
        themeOverride === 'light' ? '浅色' : '深色');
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
    // P3c D1 选课三步向导（B1 mini-spec，2026-10-12 用户授权）：步骤1 总览+过滤（教务
    // 保底预填周网格 + 学分窗/豆总览 + category 三档过滤）；步骤2 逐门决策（卡面默认
    // 只给课名/分类色/学分/热度四项，硬度/精力/疲劳/复习/给分上限/点名/教师全收进
    // 「详见」；投豆滑轨+±5 双用面、同组后到覆盖沿用现行）；步骤3 确认页（全量网格 +
    // 暂定学分窗校验行 + 豆余额逐门明细 + 唯一「确认选课」落账闸）。
    // 铁律不破：category 分组判据唯一来源 = data/courses.js 字段（Fix-Ring R1 零回退表）；
    // pool() 已由引擎缓存进 state.enrollPool，重渲染零额外抽样（四入口铁律）；裁决语义
    // 仍归 enrollment.settle——UI 校验行只给警示色不预禁用（B1「禁用按钮」的实现侧
    // 偏差：预禁用会掐死「改注重试收敛」活路径，勘注回写 B1 文档）。
    var CAT_COLOR = function (co) { return co.required ? 'req' : co.category; };
    function poolNow() { return G.enrollment.pool(state); }
    function betOf(id) { return bets[id] || 0; }
    function betSum() {
      return poolNow().reduce(function (n, id) { return n + betOf(id); }, 0);
    }
    function reqCreditSum() {
      return G.enrollment.requiredCourses().reduce(function (n, c) { return n + c.credits; }, 0);
    }
    function betCredits() {   // 确认页暂定学分 = 保底 + Σ(投注>0 条目学分)
      return poolNow().reduce(function (n, id) {
        return n + (betOf(id) > 0 ? G.enrollment.courseById(id).credits : 0);
      }, reqCreditSum());
    }
    function applyBet(id, v) {
      v = Math.round(Number(v) || 0);
      v = Math.max(0, Math.min(cfg.BEAN_BET_MAX, v));
      if (v > 0) {                              // 同组后到覆盖：他条目清零退回豆池（豆不双花）
        var g = G.enrollment.courseById(id).group;
        if (g) poolNow().forEach(function (other) {
          if (other !== id && G.enrollment.courseById(other).group === g && bets[other])
            bets[other] = 0;
        });
      }
      bets[id] = v;                             // enrollErr 清空时机沿用现行（仅确认成功撤带）
    }
    // 迷你周网格 7 列×4 行（§12.5 课程表语言，slot-major 行序）；extraIds=暂定投注课
    // 叠格标「·暂」；无固定排段课程（art 等）不画格，脚注如实说明。
    function buildWeekGrid(extraIds) {
      var g = el('div', 'weekgrid');
      var byCell = {}, betSet = {};
      G.enrollment.requiredCourses().forEach(function (c) {
        c.meets.forEach(function (m) { byCell[m.day + '-' + m.slot] = c; });
      });
      (extraIds || []).forEach(function (id) {
        var c = G.enrollment.courseById(id);
        betSet[id] = 1;
        c.meets.forEach(function (m) {
          var prev = byCell[m.day + '-' + m.slot];
          // 撞格如实告警（现数据 21 格无空位恰不触发；课程表演进时保底格不得静默消失）
          if (prev && prev.required && prev.id !== c.id)
            devWarns.push('周网格撞格：' + c.name + ' 覆盖保底课 ' + prev.name +
              '（' + m.day + '-' + m.slot + '）');
          byCell[m.day + '-' + m.slot] = c;
        });
      });
      G.clock.SLOTS.forEach(function (slot) {
        for (var day = 1; day <= 7; day++) {
          var co = byCell[day + '-' + slot];
          var cls = 'wg wg-' + slot;
          if (co) cls += ' cat-' + CAT_COLOR(co);
          if (slot === 'golden' && !co) cls += ' wg-golden';
          if (co && betSet[co.id]) cls += ' wg-bet';
          g.appendChild(el('div', cls, co ? co.name + (betSet[co.id] ? '·暂' : '') : ''));
        }
      });
      return g;
    }
    function doConfirm() {
      var r = G.enrollment.settle(state, bets);
      if (!r.ok) {
        // 终审修复波 #4：拒绝文案落 mount 域 enrollErr（enroll-err 带渲染面），
        // devMsg 同文喂 dev 抽屉。
        enrollErr = '选课未生效：' + Object.keys(r.reasons).map(function (k) {
          return k === '__total' || k === '__credits' ? r.reasons[k] : k + '：' + r.reasons[k];
        }).join('；');
        devMsg = enrollErr;
        render();                            // 不落 phase——spec §3「报错停留，不动 state」
        return;
      }
      enrollErr = '';                        // 确认成功即撤错误带
      phase = 'plan'; render();
    }
    function renderEnroll() {
      clear(panelActs);
      // 数据契约告警全步灌入（修复环 Minor：旧版只在步骤二渲染时告警，步一/三静默）
      poolNow().forEach(function (id) {
        categoryOf(G.enrollment.courseById(id), function (msg) { devWarns.push(msg); });
      });
      var nav = el('div', 'enroll-nav');
      [[1, '① 总览'], [2, '② 投豆'], [3, '③ 确认']].forEach(function (t) {
        nav.appendChild(btn('enroll-step' + (enrollStep === t[0] ? ' picked' : ''), t[1],
          function () { enrollStep = t[0]; render(); }));
      });
      panelActs.appendChild(nav);
      if (enrollStep === 1) renderEnrollStep1();
      else if (enrollStep === 2) renderEnrollStep2();
      else renderEnrollStep3();
      // enroll-err：拒绝原因同屏 class='enroll-err'（只认 enrollErr，非空即渲染）
      if (enrollErr) panelActs.appendChild(el('p', 'enroll-err', enrollErr));
    }
    function renderEnrollStep1() {
      panelActs.appendChild(el('p', 'hint', '先看全局：教务已排好保底课，学分窗 ' +
        cfg.CREDITS_WINDOW[0] + '–' + cfg.CREDITS_WINDOW[1] + '，保底占 ' + reqCreditSum() +
        ' 学分。一屏只回答一个问题——我缺哪类学分。'));
      panelActs.appendChild(buildWeekGrid(null));
      panelActs.appendChild(el('p', 'enroll-note', '无固定排段的课不画进网格，以考试为中心。'));
      var chips = el('div', 'enroll-filter');
      chips.appendChild(el('span', 'hint', '只看一类：'));
      [[null, '全部'], ['major', CAT_CN.major], ['lab', CAT_CN.lab], ['free', CAT_CN.free]]
        .forEach(function (t) {
          chips.appendChild(btn('filter' + (catFilter === t[0] ? ' picked' : ''), t[1],
            function () { catFilter = t[0]; render(); }));
        });
      panelActs.appendChild(chips);
      panelActs.appendChild(el('p', 'enroll-total', '已投 ' + betSum() + '/' + cfg.BEANS_TOTAL));
      panelActs.appendChild(btn('enroll-next', '下一步：挑课投豆', function () {
        enrollStep = 2; render();
      }));
    }
    function renderEnrollStep2() {
      panelActs.appendChild(el('p', 'hint', '开局抢课：总额 ' + cfg.BEANS_TOTAL +
        ' 豆，单门上限 ' + cfg.BEAN_BET_MAX + '。爆款课线在 ' +
        cfg.POPULARITY_LINES.star[0] + ' 以上——抢不到也是剧情。'));
      function infoOf(co) {   // 卡面默认四项：课名/分类色(样式类)/学分/热度
        return co.name + '（' + co.credits + '学分·' + POP_CN[co.popularity] + '）';
      }
      function descOf(co) {   // 收纳层：硬度/代价/复习/给分/点名/教师 + 梗词/课次/star 提示
        var box = el('div', 'enroll-desc');
        box.appendChild(el('p', 'enroll-desc-line', '硬度' + (HARDNESS_CN[co.hardness] || co.hardness) +
          '·每段精力' + co.energyCost + '·周疲劳' + co.fatigueWeek + '·复习' +
          co.reviewNeed.mid + '/' + co.reviewNeed.final + '段·给分上限' + co.gpaCap + '·点名' +
          (ROLL_CN[co.rollcallTendency] || co.rollcallTendency) + '·' + co.teacher));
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
        var row = el('div', 'enroll-row cat-' + CAT_COLOR(co));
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
        // 闭包捕获节点引用、零 DOM 重建；change（松手）才走提交面 applyBet+render()。
        r.addEventListener('input', function () {
          var v = Math.max(0, Math.min(cfg.BEAN_BET_MAX, Math.round(Number(r.value) || 0)));
          betSpan.textContent = '投豆·' + co.name + '：' + v;
          var live = 0;
          poolNow().forEach(function (other) { live += other === id ? v : betOf(other); });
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
      // 总额节点先建后挂（M-3 闭包捕获引用，拖动期不重建 DOM）——现行沿用。
      var totalNode = el('p', 'enroll-total');
      var reqIds = G.enrollment.requiredCourses().map(function (c) { return c.id; });
      var byCat = { major: [], lab: [], free: [] };
      poolNow().forEach(function (id) {
        byCat[categoryOf(G.enrollment.courseById(id), function (msg) { devWarns.push(msg); })]
          .push(id);
      });
      var groups = [{ name: '教务已排', items: reqIds, locked: true },
                    { cat: 'major', name: CAT_CN.major, items: byCat.major },
                    { cat: 'lab', name: CAT_CN.lab, items: byCat.lab },
                    { cat: 'free', name: CAT_CN.free, items: byCat.free }];
      // 过滤判据走 category 键（不用显示文案匹配——CAT_CN 改词即静默失效，终审 Minor-3）
      if (catFilter) groups = groups.filter(function (grp) {
        return grp.locked || grp.cat === catFilter;
      });
      groups.forEach(function (grp) {
        // 终审 Minor-2：锁定组（教务已排=保底）不可投豆，组头省略「已投 0 豆」小计。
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
      totalNode.textContent = '已投 ' + betSum() + '/' + cfg.BEANS_TOTAL;
      panelActs.appendChild(totalNode);
      panelActs.appendChild(btn('enroll-back', '上一步', function () {
        enrollStep = 1; render();
      }));
      panelActs.appendChild(btn('enroll-next', '下一步：确认课表', function () {
        enrollStep = 3; render();
      }));
    }
    function renderEnrollStep3() {
      panelActs.appendChild(el('p', 'hint', '确认页：这是你开学要面对的全课表（投注课按「暂」' +
        '显示——最终中签与否由教务抽签裁决）。'));
      var picked = poolNow().filter(function (id) { return betOf(id) > 0; });
      panelActs.appendChild(buildWeekGrid(picked));
      panelActs.appendChild(el('p', 'enroll-note', '无固定排段的课不画进网格，以考试为中心' +
        '（投注此类课只在下方明细行可指认）。'));
      var cr = betCredits(), lo = cfg.CREDITS_WINDOW[0], hi = cfg.CREDITS_WINDOW[1];
      var okC = cr >= lo && cr <= hi;
      // 文案口径（D1 修复环 Major-1）：暂定值是「全中签」上界，出窗警示只报风险不断死路
      // ——引擎抽签落选会收缩实际学分，同注面重复确认可收敛（enrollment.js 学分窗注释 +
      // ui-smoke 卸豆重试收敛钉），故亦不预禁用确认钮（B1 勘注①）。
      panelActs.appendChild(el('p', 'enroll-verify' + (okC ? ' ok' : ' bad'),
        '总学分（暂含投注 ' + picked.length + ' 门）' + cr + ' / 窗 ' + lo + '-' + hi +
        (okC ? ' · 在窗内' :
          ' · 按全中签估算出窗——落选可收缩学分，可改注或直接重试抽签')));
      panelActs.appendChild(el('p', 'enroll-total', '已投 ' + betSum() + '/' + cfg.BEANS_TOTAL));
      picked.forEach(function (id) {
        panelActs.appendChild(el('p', 'enroll-betline',
          G.enrollment.courseById(id).name + '：' + betOf(id) + '豆'));
      });
      panelActs.appendChild(btn('enroll-back', '上一步', function () {
        enrollStep = 2; render();
      }));
      panelActs.appendChild(btn('enroll-confirm', '确认选课', function () { doConfirm(); }));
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
    // D2 标题屏「继续存档」与 dev 读档共用：原 toggle-load 按钮内联体原样抽名函数，
    // 行为面一字未改，仅新增 mount 尾部 opts.loadFirst 调用位。
    function tryLoadSave() {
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
      // D2 修复环（审查重要-2）：读档后相别可能与首挂补位时的不同——从未看过引导的老档
      // 玩家走「继续存档」时，首挂以裸局 enroll 相为准写了步 1，入 plan 后永久潜伏不 done。
      // 读盘尾部按新 phase 再 syncPhase 一次，把该洞闭合（tutStep 空/off/done 均不触碰）。
      if (TUT && tutStep != null) {
        var sn = G.tutorial.syncPhase(tutStep, phase);
        if (typeof sn === 'number') { tutStep = sn; G.tutorial.write(sn); }
        else { tutStep = null; G.tutorial.write(TUT.LS_DONE); }
      }
      render();
    }
    function renderDev() {
      clear(devBox);
      if (!devOpen) return;
      if (devMsg) { devBox.appendChild(el('div', 'dev-msg', devMsg)); devMsg = ''; }
      devWarns.forEach(function (w) { devBox.appendChild(el('div', 'dev-msg', w)); });
      // Task 9: dev 抽屉存/读档。G.save 缺席或无 localStorage 均软失败;
      // 读档原地清空再灌入——保持 Game.ui.state 引用同一对象(main/ui 闭包共享)。
      devBox.appendChild(btn('toggle-save', '存档', function () { G.save && G.save.save(state); }));
      devBox.appendChild(btn('toggle-load', '读档', function () { tryLoadSave(); }));
      // D2 §4 重看引导：清记录回首启再按当前相补位起播（区别 off——玩家明确跳过不覆盖）
      if (TUT) devBox.appendChild(btn('tutorial-replay', '重看引导', function () {
        G.tutorial.reset();
        var rn = G.tutorial.syncPhase(1, phase);
        tutStep = (typeof rn === 'number') ? rn : null;
        if (typeof rn === 'number') G.tutorial.write(rn);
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

    // ---- P3c D2 引导呈现（B2 §3/§5）：遮罩挖孔（CSS 呼吸动画，不拦滚动、零布局位移）
    // + 对白式气泡 + 「点击任意处继续」；禁 <dialog>/alert 模态；一次制——看完/跳过永不再弹。
    // 步号只走 js/tutorial.js（localStorage 面），state/存档零接触。 ----
    function findByClass(node, cls) {
      if ((' ' + node.className + ' ').indexOf(' ' + cls + ' ') >= 0) return node;
      var kids = node.children || [];
      for (var i = 0; i < kids.length; i++) {
        var hit = findByClass(kids[i], cls);
        if (hit) return hit;
      }
      return null;
    }
    function tutGo() {
      var nx = G.tutorial.advance(tutStep);
      G.tutorial.write(nx);                       // 步号即点即落盘；末步写 done 哨兵
      tutStep = (typeof nx === 'number') ? nx : null;
      render();
    }
    function tutQuit() {                          // Esc/气泡跳过：一次即全局关（NN/g 教训面）
      G.tutorial.write(TUT.LS_OFF);
      tutStep = null;
      render();
    }
    function renderTutorial() {
      if (!TUT) return;
      if (tutHi) { tutHi.className = tutHi.className.replace(' tut-hi', ''); tutHi = null; }
      clear(tutBox);
      var t = tutStep != null ? G.tutorial.step(tutStep) : null;
      // 相别不符＝本步还没轮到（如 enroll 步 3 按完，步 4 等 plan 相开）：静默潜伏，不跳号。
      if (!t || t.phase !== phase) { tutBox.className = 'tutorial off'; return; }
      tutBox.className = 'tutorial';
      var target = findByClass(app, t.targetClass);
      if (target) { target.className += ' tut-hi'; tutHi = target; }
      var mask = el('div', 'tut-mask');
      mask.addEventListener('click', tutGo);
      tutBox.appendChild(mask);
      var bub = el('div', 'tut-bubble');
      if (t.speaker) bub.appendChild(el('span', 'tut-speaker', t.speaker));
      bub.appendChild(el('span', 'tut-line', t.line));
      bub.appendChild(el('span', 'tut-hint', '引导 ' + tutStep + '/' + G.tutorial.total() +
        ' · 点击任意处继续 · Esc 跳过'));
      bub.appendChild(btn('tut-next', '继续', tutGo));
      bub.appendChild(btn('tut-skip', '跳过引导', tutQuit));
      tutBox.appendChild(bub);
    }

    function render() {
      devWarns.length = 0;
      renderStatus(); renderStats(); renderTiers(); renderSettings(); renderTheme();
      // 地图随段换光（§12.5）：lit-<段> 类挂地图容器，CSS filter/遮罩实现，不重画底图
      var lit = ' lit-' + slotName();
      if (phase === 'enroll') {
        panelMap.className = 'map-grid off' + lit; panelActs.className = 'actions';
        panelScene.className = 'scene off'; btnNextLine.className = 'next-line off';
        btnAdvance.className = 'advance off';
        renderEnroll(); renderDev(); renderBacklog(); renderTutorial(); return;
      }
      var planning = !state.ended && phase === 'plan';
      panelMap.className = 'map-grid' + (planning ? '' : ' off') + lit;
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
      renderDev(); renderBacklog(); renderTutorial();
    }

    // 测试注入口（假 DOM 走查专用）：直落一个场景的选项渲染终态。
    G.ui.__test = { renderSceneFor: function (ev) {
      phase = 'scene'; render(); clear(boxChoices);
      // 假 DOM 无 setInterval：speed 0 直放全量台词，绕开打字机面，只验选项渲染终态
      G.dialogue.start(ev.scene.lines, { speed: 0 });
      while (!G.dialogue.done()) G.dialogue.advance();
      renderChoices(ev);
    }, enrollStep: function () { return enrollStep; },
      setEnrollStep: function (n) { if (n >= 1 && n <= 3) { enrollStep = n; render(); } } };

    G.ui.state = state;
    G.ui.render = render;
    // D2 首挂：查 ucls:tutorial 决定弹不弹（查询发生在渲染相，不碰 G.state——B2 §2 解耦
    // 铁约）。off/done⇒永久静默；null=首启从步 1 起；数字=老档续查并按当前相补位跳号。
    if (TUT) {
      var tv = G.tutorial.read();
      if (tv !== TUT.LS_OFF && tv !== TUT.LS_DONE) {
        var tn = G.tutorial.syncPhase(tv === null ? 1 : tv, phase);
        if (typeof tn === 'number') { tutStep = tn; G.tutorial.write(tn); }
        else {
          tutStep = null;
          if (tv === null || typeof tv === 'number') G.tutorial.write(TUT.LS_DONE);
        }
      }
    }
    // Esc 弃导（B2 §4）：唯一新增全局按键；tutStep 空时零动作，不影响任何其他键位面。
    if (TUT && doc.addEventListener) {
      doc.addEventListener('keydown', function (e) {
        if (tutStep != null && e && e.key === 'Escape') tutQuit();
      });
    }
    render();
    if (opts.loadFirst) tryLoadSave();   // D2 标题屏「继续存档」入口
  }

  root.Game = root.Game || {};
  root.Game.ui = { mount: mount, mountWith: mount };   // mountWith=显式注入口，同函数别名

  // ---- P3c D2 标题屏（B2 §1/§4）：只在浏览器裸启动且「从未看过引导」(read()===null)
  // 时插入。假 DOM 测试一律显式注 state 挂载，首屏语义零扰动；off/done 后即直进游戏。
  function renderTitle() {
    var d = root.document, G = root.Game;
    var app = d.getElementById('app');
    if (!app) return;
    while (app.firstChild) app.removeChild(app.firstChild);
    function tel(tag, cls, text) {
      var n = d.createElement(tag);
      if (cls) n.className = cls;
      if (text !== undefined) n.textContent = text;
      return n;
    }
    function mkBtn(cls, text, fn, dis) {
      var b = tel('button', cls, text); b.type = 'button';
      if (dis) b.disabled = true; else b.addEventListener('click', fn);
      return b;
    }
    app.appendChild(tel('h1', 'title-name', '大学生活模拟器'));
    app.appendChild(mkBtn('title-new', '开始新游戏（带引导）', function () { mount(); }));
    app.appendChild(mkBtn('title-skip', '跳过引导', function () {
      G.tutorial.write(G.data.tutorial.LS_OFF);
      mount();
    }));
    var raw = null;
    try { raw = root.localStorage && root.localStorage.getItem(G.data.config.SAVE_KEY); }
    catch (e) { raw = null; }
    app.appendChild(mkBtn('title-load', '继续存档',
      function () { mount(null, { loadFirst: true }); }, !raw));
  }
  function browserBoot() {
    var G = root.Game;
    if (G.tutorial && G.data.tutorial && G.tutorial.read() === null) { renderTitle(); return; }
    mount();
  }

  if (root.document) {
    if (root.document.readyState === 'loading') {
      // 包一层：直接把挂载函数交给 addEventListener 会把 Event 对象当 state 传入，
      // 破坏 Date.now 新局分支（file:// 双击即玩铁律）——空参调用才走 seed 时基面。
      root.document.addEventListener('DOMContentLoaded', browserBoot);
    } else {
      browserBoot();
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
