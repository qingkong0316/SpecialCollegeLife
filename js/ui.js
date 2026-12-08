// js/ui.js — 渲染层:薄渲染、只读 Game.*;五段 dialogue/choice/stats/map/dev(spec §1)
(function (root) {
  'use strict';
  // 呈现层汉化：引擎键(段名/速度键)保持英文契约，玩家可见文案全中文(galgame 铁律)。
  // 段名口径（V2c 用户 2026-10-13 指令）：一天四段用日常语序 上午/下午/晚上/夜间，
  // 引擎键 morning/midday/evening_class/golden 不变（总纲 §2 段序），只换显示译名。
  var SLOT_CN = { morning: '上午', midday: '下午', evening_class: '晚上', golden: '夜间' };
  var SPEED_CN = { slow: '慢', mid: '中', fast: '快', off: '立即' };
  var POP_CN = { cold: '冷门', normal: '普通', hot: '热门', star: '爆款' };
  // W3 线索来源译名：data/case.js 的 source 是引擎契约键，玩家只看到中文标签。
  var CLUE_SRC_CN = { phone: '手机', post: '校刊后台', loc: '现场记录',
                      npc: '证词', record: '教务记录' };
  // W5 结局图鉴全局册（跨档收集；与 state/存档零耦合，缺席/抛错一律软失败）。
  var GALLERY_KEY = 'ucls:gallery';
  // UX 波（二）：计划留存 / 地图最近去过——只写本机 localStorage，绝不入 state/存档。
  // 形状 'ucls:plan'  = { "<seed>": { "<week>": { "<day>-<slot>": { activity, loc } } } }
  //      'ucls:recent'= [locId, ...]（最新在前，至多 5）
  var PLAN_KEY = 'ucls:plan';
  var RECENT_KEY = 'ucls:recent';
  // W5 关系页去向/状态译名（纯呈现；引擎键仍是 clock.SLOTS 与 appointment.status）。
  var APPT_STATUS_CN = { pending: '待赴约', kept: '已赴约',
                         broke: '爽约', cancelled: '已取消' };
  // W5 结局方向提示：只按 cond/require 的键给方向，绝不带阈值数字。
  var ENDING_DIR_CN = { academic: '学业方向', network: '关系方向',
                        experience: '探索方向', self: '自我方向',
                        selfreliance: '自立方向' };
  // P3d：HARDNESS_CN/ROLL_CN 两表随「详见」收纳层一并撤除（硬度/点名不再上面——用户指令信息瘦身）。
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
  // 星期中文表：周日规范（V2 对齐 真实课表app 参考；顺带修 statusbar 旧把 day7 显示成「周七」）。
  function dayCn(d) { return d === 7 ? '周日' : '周' + DAY_CN.charAt(d - 1); }
  // P3c D3 §12.5 呈现层常量（纯显示译名，零判据作用；引擎键契约不变）。
  // E1 字形改造（2026-10-13 晨用户拍板）：时钟/档位图标/表情脸一律 **CSS 画形**
  // （.clock/.tier-glyph/.cell 规则在 styles/ui.css）——JS 侧零 emoji、零格符字面，
  // 根治旧环境豆腐块与读屏不可读；档位语义与 tierOf 口径不变。
  var CAT_CN = { major: '专业课', lab: '实验实践', free: '公共任选' };
  // ---- P3d ADV 呈现映射表（纯显示层，零判据作用；地点/NPC 键跟数据面走）----
  // P3f-W1：41 地点 → 各自专属暖米调图 assets/img/bg/bg-<id>.png（一地点一图）。
  // 旧 16 张共享图仍在库中作兜底；未知地点回退 'bg-campus-gate'。scene.bg 事件侧覆写优先。
  var LOC_BG = {
    dorm: 'bg-dorm', canteen1: 'bg-canteen1', canteen2: 'bg-canteen2', canteen3: 'bg-canteen3',
    store: 'bg-store', water: 'bg-water', bath: 'bg-bath', teach_old: 'bg-teach_old',
    teach_new: 'bg-teach_new', teach_lab: 'bg-teach_lab', lib: 'bg-lib', lib24: 'bg-lib24',
    empty_room: 'bg-empty_room', field: 'bg-field', gym: 'bg-gym', court: 'bg-court',
    club: 'bg-club', laboratory: 'bg-laboratory', print: 'bg-print', express: 'bg-express',
    clinic: 'bg-clinic', counselor: 'bg-counselor', aca_aff: 'bg-aca_aff', hall: 'bg-hall',
    gate: 'bg-gate', lake: 'bg-lake', metro: 'bg-metro', mall: 'bg-mall',
    tea_street: 'bg-tea_street', restaurant: 'bg-restaurant', night_market: 'bg-night_market',
    park: 'bg-park', cinema: 'bg-cinema', bookstore: 'bg-bookstore', fitness: 'bg-fitness',
    netcafe: 'bg-netcafe', hotel: 'bg-hotel', fastfood24: 'bg-fastfood24',
    student_home: 'bg-student_home', station: 'bg-station', hometown: 'bg-hometown'
  };
  // NPC → 占位立绘角色（正式立绘用户后补，届时只换本表+文件）；表情差分集合按现有素材。
  var NPC_PORTRAIT = { npc_lin: 'p-senior', npc_zhao: 'p-roommate', npc_chen: 'p-lab',
                       npc_xiaoman: 'p-xiaoman' };
  // P3k-T3 说话者名牌：NPC id → 显示名。装载序保证 data/npcs.js 先于本文件（index.html 与
  // tests/ui-smoke.test.js 的 UI_FILES 同口径），故模块作用域即建好；纯查表零 rng、零写 state。
  // 清单里没有 data/npcs.js 的旧 vm 装载面（audio/p3a-integration/ui-main-inject 三处）⇒ 表空、
  // 名牌走 off 分支静默，绝不抛错（存在性守卫）。
  var NPC_NAME = {};   // id → 显示名（mount 前从 data/npcs 建，纯查表零 rng）
  (function () {
    var npcs = root.Game && root.Game.data && root.Game.data.npcs;
    if (npcs) npcs.forEach(function (n) { NPC_NAME[n.id] = n.name; });
  })();
  var NPC_MOODS = {
    npc_lin:  { neutral: 'neutral', happy: 'happy', worried: 'worried', angry: 'worried' },
    npc_zhao: { neutral: 'neutral', happy: 'happy', worried: 'angry', angry: 'angry' },
    npc_chen: { neutral: 'neutral', happy: 'neutral', worried: 'worried', angry: 'angry' },
    npc_xiaoman: { neutral: 'neutral', happy: 'happy', worried: 'worried', angry: 'worried' }
  };
  // 既有事件 → 具名说话人（docs/人物设定.md §3.5 映射表；W4b 文本波将改由 scene.npc 直标）。
  var EVENT_SPEAKER = { 'sc-010': 'npc_lin', 'sc-006': 'npc_lin', 'sc-003': 'npc_lin',
    'sc-002': 'npc_zhao', 'sc-009': 'npc_chen' };
  var DIM_CN = { academic: '学业', network: '关系', experience: '体验',
                 self: '自我', selfreliance: '自立' };
  // W6 帮助页：状态卡/技能 mods 白名单键 → 玩家可见中文（引擎键契约不变）。
  var MOD_CN = { energyCap: '精力上限', energy: '过夜恢复', prepBonus: '卷面加成' };
  function mount(state, opts) {
    var doc = root.document;
    if (!doc) return;
    if (root.Game && root.Game.ui && root.Game.ui._unmount) root.Game.ui._unmount();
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
    // P3d 单页选课（用户 2026-10-13 指令 #5，三步向导废止）：一屏=网格+过滤+课程行+
    // 总额/校验行+确认闸。草稿态 bets/drawers 留在 mount 闭包域（不落 state）。
    var catFilter = null, enrollSearch = '';   // V1 教务表格：类别筛选 + 课程名搜索框
    // V2 独立课表视图（用户 2026-10-13 指令 #6 + 真实课表app 参考）：全屏浮层开关，
    // 纯呈现态落 mount 闭包（同 catFilter/enrollSearch），零写 state/存档，不破 byte-stable 复放。
    var tableOpen = false;
    // W-A 地点详情弹窗（用户 2026-10-13 审计批指令：点地图地点→弹场景图+可干什么+谁出没）。
    // locModalId=当前查看的地点 id（纯呈现态，零写 state；null=关）。
    var locModalId = null;
    // W-E 笔记本（用户 2026-10-13 审计批指令：收集到的有用信息归纳到一个新窗口）。纯呈现态开关。
    var noteOpen = false;
    // polish-loop 技能树浮层（总纲「课程学习与课外实践抽象为可解锁技能树」的呈现面）：
    // 纯呈现态开关，零写 state；唯一写点是用户显式点「修习」→ G.skills.take（那是玩家动作，不是渲染）。
    var skillOpen = false;
    // P3e-D1 三浮层互斥缝（表现层大重构任务 D）：同时只开一个浮层——开课表即关笔记本/弹窗，
    // 反之亦然。kind:'table'|'note'|'loc'|'skill'|null(关全部)；只翻呈现类 mount 闭包变量，
    // 绝不写 state/碰 rngCounter（复放逐位一致不破）。可见性仍由 renderTimetable/renderLocModal/
    // renderNotebook/renderSkills 依变量决定，class 契约一字不改。
    // W2：手机壳（phonePage）同吃这把单闸——开任何别的浮层即收壳（openPhone 随后再置页）。
    // P1 设置收口：设置页（settingsOpen）是第五类阻塞面，同吃单闸——开手机/浮层即收设置。
    var settingsOpen = false;
    function openOverlay(kind, id) {
      tableOpen = (kind === 'table');
      noteOpen = (kind === 'note');
      skillOpen = (kind === 'skill');
      locModalId = (kind === 'loc') ? id : null;
      phonePage = null;
      settingsOpen = false;
      planPickKey = null;   // 设置/浮层/手机一开，页内选择器随页收起（纯呈现态）
    }
    // P3k-T1 浮层互斥单闸：可交互浮层（课表/笔记本/地点弹窗/睡前手机/技能树）收敛成一把闸；
    // 开任一即冻结推进/键盘（见 Task2）。settleFlash 是一次性差分浮条（下一 render 即清），
    // 不拦推进，故不入闸——这解决了 P3j W2/W3 结算卡与手机浮层可与彼此、与地点弹窗叠加的口径缺陷。
    // W2：手机壳宫格/二级页与睡前手机同属阻塞式浮层，一并入闸。P1 设置页同入闸。
    function isOverlayOpen() {
      return tableOpen || noteOpen || locModalId !== null || phoneRecap !== null || skillOpen ||
        phonePage !== null || settingsOpen;
    }
    function closeAllOverlays() {
      openOverlay(null);          // 清 tableOpen/noteOpen/skillOpen/locModalId/phonePage/settingsOpen
      phoneRecap = null;          // 睡前手机也在闸内（它是全屏阻塞式结算）
    }
    // P3b Task2 抽屉态（mount 闭包域，每局重挂自然重置）：组头默认全展开（undefined=开）。
    var drawers = {};
    var timer = null, afterPlay = null, devEntries = [], devOpen = false, backlogOpen = false, devMsg = '';
    var autoOn = false, skipHeld = false, sceneEv = null;   // P3k-T5/T6 推进节律态（纯呈现，不入 state）
    var pacerTimer = null;                                  // P3k-T5 修复：共享 pacer 计时器句柄（mount 闭包，零写 state；起停见 startPacer/stopPacer）
    var autoTimer = null;                                   // P3k-T6 自动播放计时器句柄：**独立于** pacerTimer——自动走 cfg.AUTOPLAY_MS 可读节拍，快进走 33ms 帧（起停见 startAutoTimer/stopAutoTimer）
    var enrollErr = '';   // 终审修复波 #4：选课拒绝文案的 mount 域副本（enroll-err 带渲染只认它）
    var conflictMsg = ''; // V2c 撞时段显式提示（applyBet 每次重算：点名哪两门、同一时段）
    var settleFlash = null;   // P3d W3：段结算差分浮条（一次性，plan 相渲染即清）
    var settleTitle = null;   // P3j-W2：结算卡标题（如「在图书馆主馆 · 自习」）；null=无标题行
    var phoneRecap = null;    // P3j-W3：日终「睡前手机」结算浮层数据 {week,day,notifs:[{app,title,body,time}],summary}；null=关
    // W2 手机壳页路由：null=收壳 / 'home'=App 宫格 / 'study'=学业二级页 / 'case'=线索墙 /
    // 'relations'=人物志 / 'week'=日程手账 / 'plan'=仪表盘排程 / 'gallery'=结局图鉴 /
    // 'ledger'=账本 / 'help'=帮助（P2 起十一宫格）。纯呈现态，绝不入 state；recap（跨日
    // 睡前结算）优先级高于本变量——两者都空才是整机 off。
    var phonePage = null;
    // P2/P3 排程（仪表盘）：纯 mount 闭包操作辅助，**绝不入 state/存档**——
    // planSlot 键 '<week>-<day>-<slot>'，值 { activity:id, loc:id }；换周后旧键自然失配。
    // planPickKey=页内选择器当前对准的槽（纯呈现态，null=未开）。
    // UX 波（二）：挂载时只从 'ucls:plan' 回灌「当前 seed + 当前周」；每次计划变更只落
    // 当前周（别的周/别的 seed 原样保留，单 seed 至多留最近 4 周）。存储缺席/坏档软失败。
    var planSlot = {}, planPickKey = null, planHint = '';
    // 地图搜索/最近去过（纯呈现态，零写 state/零 rng）：mapQuery=输入框过滤词；
    // recentLocs=最近抵达的地点 id（最新在前，至多 5；挂载时从 'ucls:recent' 回灌）。
    var mapQuery = '', recentLocs = [];
    // W5 结局红点（mount 闭包，绝不入档）：galleryUnreadId=本次 mount 新记入册的结局；
    // lastEndingId=上次打开图鉴时的本局结局。二者不等才在宫格点红点。
    var galleryUnreadId = '';
    var lastEndingId = state.endingId || '';
    // W3 线索墙呈现态（全部 mount 闭包，零写 state、零 rng）：
    //   caseClueId   当前选中的线索（详情/高亮/关联卡的唯一来源）
    //   caseUnread   自上次打开线索页以来的新线索数（宫格角标；不入档）
    //   caseWrong    最近一次错误指认的内联反馈 {hid,text}，只活在闭包
    //   caseAnimated 已播过翻面动画的线索 id（只给「新出现」的卡挂 stagger）
    //   clueToast    主线线索归档 toast {title}；null=无
    //   toastTimer   4s 自动收起句柄（仅浏览器 setTimeout 面；假 DOM 无表走下一轮 render 清理）
    //   lastClueCount 上一次 render 的已获线索数（toast 差分的基线；首挂按当前档初始化）
    //   lastDetailClueId 上一次渲染的详情选中线索（W6：选中变化才挂 .enter 滑入，重渲不重播）
    var caseClueId = null, caseUnread = 0, caseWrong = null, caseAnimated = {};
    // W-NPC（2026-10-23）：人物志档案展开态（mount 闭包；档案文本来自 data/npcs 的 bio/story）。
    var relProfileId = null;    var lastDetailClueId = null;
    var relApptNpcId = null, relApptMsg = '', studyMsg = '';
    function snapGradePhases() {
      var out = {}, g = state.courseGrades || {};
      Object.keys(g).forEach(function (cid) { if (g[cid] && g[cid].phase) out[cid] = g[cid].phase; });
      return out;
    }
    function snapNpcStages() {
      var out = {}, rels = state.npcRelations || {};
      Object.keys(rels).forEach(function (nid) { out[nid] = (rels[nid] && rels[nid].stage) || 0; });
      return out;
    }
    var lastGradePhases = snapGradePhases(), lastNpcStages = snapNpcStages();
    var milestoneReport = null, milestoneNotes = [];
    var clueToast = null, toastTimer = null;
    // 已见线索 id（toast 标题取「这一拍新到账」那条；差分仍以条数为闸，见 syncCaseFeed）。
    var caseSeen = caseOwnedNow();
    // 首挂即按当前档（含从标题屏读入的存档）对齐基线——装载既成线索绝不弹 toast。
    var lastClueCount = caseCountNow();
    // P3k-T2 隐藏 UI 截图模式（H 键）：纯 mount 闭包呈现态，零写 state/存档、零碰 rngCounter
    // （复放铁律）。可见性只经 renderTheme 那一行拼接挂 body.ui-hidden，别处不得直写 body.className。
    var uiHidden = false;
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
      // P3e-C2 音频钩子（Issue 01）：假 DOM/复放测试的装载清单不含 js/audio.js，
      // 那里头 Game.audio 恒为 undefined——故一律走存在性守卫，audio 不在场即完全
      // no-op（复放面零扰动）。仍只注册单个 click 监听、点击时调用一次 fn（单击语义不变）。
      b.addEventListener('click', function (e) {
        if (G.audio) G.audio.sfx('click');
        fn(e);
      }); return b;
    }

    // ---- UX 波（二）本机小存储：计划留存 / 最近去过（全部软失败，绝不抛）----
    // 隐私模式/无 localStorage/写满配额一律静默：读回 null、写回 false，游戏照常可玩。
    function storeGet(key) {
      var store = root.localStorage;
      if (!store || !store.getItem) return null;
      try { return store.getItem(key); } catch (e) { return null; }
    }
    function storeSet(key, val) {
      var store = root.localStorage;
      if (!store || !store.setItem) return false;
      try { store.setItem(key, val); return true; } catch (e) { return false; }
    }
    function plainObj(o) { return !!o && typeof o === 'object' && !Array.isArray(o); }
    // 'ucls:plan' 整册读取：坏 JSON/非对象一律当空册（轻校验，不猜不改）。
    function planReadAll() {
      var raw = storeGet(PLAN_KEY);
      if (!raw) return {};
      try {
        var obj = JSON.parse(raw);
        return plainObj(obj) ? obj : {};
      } catch (e) { return {}; }
    }
    function planSeedBucket(all, seed) {
      var b = all[String(seed)];
      return plainObj(b) ? b : null;
    }
    function planWeekBucket(bucket, week) {
      var w = bucket && bucket[String(week)];
      return plainObj(w) ? w : null;
    }
    // 段条目轻校验：只认 { activity:string, loc:string }；其余一律忽略，绝不抛。
    function planEntryOk(e) {
      return plainObj(e) && typeof e.activity === 'string' && e.activity &&
        typeof e.loc === 'string' && e.loc;
    }
    // 存储键（<day>-<slot>）→ 合法天数/段名；非法键不导入。
    function planStoredSlot(key) {
      var m = /^(\d+)-([a-z_]+)$/.exec(key);
      if (!m) return null;
      var day = Number(m[1]);
      if (!(day >= 1 && day <= G.clock.DAYS)) return null;
      if (G.clock.SLOTS.indexOf(m[2]) < 0) return null;
      return { day: day, slot: m[2] };
    }
    // 挂载回灌：只把当前 seed + 当前周装进 planSlot（键恢复成 '<week>-<day>-<slot>'）。
    function loadPlanForWeek() {
      var bucket = planSeedBucket(planReadAll(), state.seed);
      var week = planWeekBucket(bucket, state.week);
      if (!week) return;
      Object.keys(week).forEach(function (key) {
        var s = planStoredSlot(key);
        if (!s) return;
        var e = week[key];
        if (!planEntryOk(e)) return;
        planSlot[state.week + '-' + s.day + '-' + s.slot] =
          { activity: e.activity, loc: e.loc };
      });
    }
    // 当前周导出（键去掉周前缀，落成 <day>-<slot>）。
    function planCurrentEntries() {
      var out = {};
      Object.keys(planSlot).forEach(function (key) {
        var parts = key.split('-');
        if (parts.length !== 3) return;
        if (Number(parts[0]) !== state.week) return;
        var p = planSlot[key];
        if (!planEntryOk(p)) return;
        out[parts[1] + '-' + parts[2]] = { activity: p.activity, loc: p.loc };
      });
      return out;
    }
    // 落盘：只重写当前 seed 的当前周；别的 seed/周原样保留，单 seed 只留最近 4 周。
    // 当前周清空后删键（不留空壳）；seed 桶空了连桶一起删。
    function persistPlan() {
      var all = planReadAll();
      var seed = String(state.seed);
      var bucket = planSeedBucket(all, seed) || {};
      var entries = planCurrentEntries();
      if (Object.keys(entries).length) bucket[String(state.week)] = entries;
      else delete bucket[String(state.week)];
      var weeks = Object.keys(bucket).filter(function (k) {
        return /^\d+$/.test(k);
      }).map(Number).sort(function (a, b) { return a - b; });
      while (weeks.length > 4) delete bucket[String(weeks.shift())];
      if (Object.keys(bucket).length) all[seed] = bucket;
      else delete all[seed];
      storeSet(PLAN_KEY, JSON.stringify(all));
    }
    function planClearCurrentWeek() {
      Object.keys(planSlot).forEach(function (key) {
        if (Number(key.split('-')[0]) === state.week) delete planSlot[key];
      });
    }
    // 套用上周：从存储读 state.week-1；无上一周/没有条目 ⇒ 页内 hint，不改当前周。
    // 有 ⇒ 先清空当前周再整份拷贝（不是合并），立即落盘并回显「第N周 · X 段」。
    function planApplyLastWeek() {
      var prev = state.week - 1;
      var bucket = planSeedBucket(planReadAll(), state.seed);
      var week = prev >= 1 ? planWeekBucket(bucket, prev) : null;
      var entries = [];
      if (week) Object.keys(week).forEach(function (key) {
        var s = planStoredSlot(key);
        var e = week[key];
        if (s && planEntryOk(e)) entries.push({ day: s.day, slot: s.slot, e: e });
      });
      if (!entries.length) { planHint = '还没有上周的计划'; render(); return; }
      planClearCurrentWeek();
      entries.forEach(function (x) {
        planSlot[state.week + '-' + x.day + '-' + x.slot] =
          { activity: x.e.activity, loc: x.e.loc };
      });
      planPickKey = null;
      persistPlan();
      planHint = '已套用第' + prev + '周 · ' + entries.length + ' 段';
      render();
    }
    function planClearWeek() {
      planClearCurrentWeek();
      planPickKey = null;
      planHint = '';
      persistPlan();
      render();
    }
    // 'ucls:recent'：只认已知地点 id 的字符串，去重、至多 5；坏档当空表。
    function recentRead() {
      var raw = storeGet(RECENT_KEY);
      if (!raw) return [];
      try {
        var arr = JSON.parse(raw);
        if (!Array.isArray(arr)) return [];
        var out = [];
        arr.forEach(function (id) {
          if (typeof id !== 'string' || !id) return;
          if (!G.map.byId(id) || out.indexOf(id) >= 0 || out.length >= 5) return;
          out.push(id);
        });
        return out;
      } catch (e) { return []; }
    }
    function recentWrite() {
      storeSet(RECENT_KEY, JSON.stringify(recentLocs.slice(0, 5)));
    }
    // 抵达即记一笔（玩家移动的既有路径，零新增 state）：去重置顶、封顶 5、软失败落盘。
    function rememberLoc(id) {
      if (!id || !G.map.byId(id)) return;
      var at = recentLocs.indexOf(id);
      if (at >= 0) recentLocs.splice(at, 1);
      recentLocs.unshift(id);
      if (recentLocs.length > 5) recentLocs.length = 5;
      recentWrite();
    }
    // 挂载回灌（骨架装配前）：计划只装当前周；最近去过整表。两者都绝不抛。
    loadPlanForWeek();
    recentLocs = recentRead();

    // ---- 骨架 ----
    var app = doc.getElementById('app');
    clear(app);
    var statusbar = el('header', 'statusbar');
    var tierBox = el('div', 'tiers');
    var statusBox = el('div', 'status-chips off');   // polish-loop 状态效果 chips（buff/debuff 卡；空表 off 自隐）
    var panelMap = el('section', 'map-grid');
    // UX 波（二）地图工具条：搜索 + 最近去过。**必须挂在 panelMap 之外**（它是常驻节点，
    // renderMap 只重画 .map-locs，输入框节点/value/焦点在过滤时不重建）。纯呈现，零写 state。
    var mapTools = el('div', 'map-tools off');
    var mapSearchRow = el('div', 'map-search-row');
    var mapSearch = el('input', 'map-search');
    mapSearch.type = 'search';
    mapSearch.setAttribute('placeholder', '搜地点 / 区域');
    mapSearch.setAttribute('aria-label', '搜地点 / 区域');
    mapSearch.addEventListener('input', function () {
      mapQuery = String(mapSearch.value || '');
      renderMap();   // 只重画地图：工具条不在重画区，输入焦点/输入法状态不被打断
    });
    var mapRecent = el('div', 'map-recent');
    var mapSearchClear = btn('map-search-clear', '清空', function () {
      mapQuery = '';
      mapSearch.value = '';
      if (mapSearch.focus) mapSearch.focus();
      renderMap();
    });
    mapSearchRow.appendChild(mapSearch);
    mapSearchRow.appendChild(mapSearchClear);
    mapTools.appendChild(mapSearchRow);
    mapTools.appendChild(mapRecent);
    var panelActs = el('section', 'actions');
    var panelScene = el('section', 'scene');
    // P3d ADV 三层舞台：背景图/暗色遮罩/立绘槽（台词与选项在 z 上层，CSS 分层）
    // P3e-D2（Issue 02）：夹入 .stage-vignette 暗角层（Overlay Lighting）——压在 bg/veil 之上、
    // 台词/立绘之下；纯呈现节点，随 phase 显隐，不落 state、不入存档、不烧 rng（复放面零扰动）。
    var sceneBg = el('div', 'scene-bg');
    var sceneVeil = el('div', 'scene-veil');
    var sceneVignette = el('div', 'stage-vignette off');
    var scenePortrait = el('img', 'scene-portrait off');
    // W6 立绘表情交叉淡入：ghost 是「上一帧」的旧图，压在新立绘之上淡出；
    // 只在 scenePortrait 的 src 真变化时登场，pointer-events:none 不吃点击。
    // 计时器句柄只在浏览器 setTimeout 面存在；假 DOM 无表，改由下一次 paintStage 清 on。
    var scenePortraitGhost = el('img', 'scene-portrait-ghost');
    var portraitGhostTimer = null;
    var sceneName = el('p', 'scene-name off');   // P3k-T3 说话者名牌（台词上方胶囊，按 npc 着色）
    var boxLines = el('p', 'scene-lines');
    var boxChoices = el('div', 'choices');
    var btnAdvance = btn('advance', '推进本段', function () { onAdvance(); });
    // UX 波主屏批量推进：保留「推进本段」原钮原类原 handler，旁边再挂一行副钮。
    // 两钮都只是「反复调用既有 onAdvance」的驱动壳：不代点选项、不写新 state、零 rng。
    var advanceFast = el('div', 'advance-fast');
    advanceFast.appendChild(btn('advance-day', '推进一天', function () { fastAdvanceDay(); }));
    advanceFast.appendChild(btn('advance-event', '推进到事件', function () { fastAdvanceToEvent(); }));
    var advanceWrap = el('div', 'advance-wrap');
    advanceWrap.appendChild(btnAdvance);
    advanceWrap.appendChild(advanceFast);
    var btnNextLine = btn('next-line', '下一句', function () { tapLine(); });
    boxLines.addEventListener('click', function () { tapLine(); });
    var devBox = el('section', 'dev');
    var backlogBox = el('section', 'backlog');
    var settingsBar = el('footer', 'settings');
    var speedBtn = btn('speed', '', function () { cycleSpeed(); });
    // W-C（用户 2026-10-13 指令）：删除手动「改配色」钮——配色改由时段自动驱动（见 renderTheme），
    // 玩家不再需要手动切浅/深；themeOverride 随之移除（复放面本就不入 state）。
    var devBtn = btn('toggle-dev', '结算明细', function () { devOpen = !devOpen; renderDev(); });
    var backlogBtn = btn('toggle-backlog', '历史回顾', function () { backlogOpen = !backlogOpen; renderBacklog(); });
    var tutBox = el('div', 'tutorial off');   // D2 引导 overlay 容器（fixed，零布局位移）
    var tableOverlay = el('div', 'timetable off');   // V2 独立课表浮层（fixed，同 tutBox 形制）
    var locModal = el('div', 'loc-modal off');       // W-A 地点详情弹窗（fixed 遮罩+卡片）
    var noteOverlay = el('div', 'notebook off');     // W-E 笔记本浮层（fixed，同课表形制）
    var skillOverlay = el('div', 'skill-tree off');  // polish-loop 技能树浮层（fixed，同笔记本形制）
    var phoneBox = el('div', 'phone off');           // P3j-W3 睡前手机日结算浮层（fixed 全屏，仿锁屏通知）
    // W3 线索归档 toast：常驻 #app 的 fixed 节点，renderClueToast 挂/摘内容；z 走 --z-toast。
    var clueToastBox = el('div', 'clue-toast off');
    // P3k-T6 快进/自动提示条（T5 deferred 一并落地）：常驻 mount 闭包节点，依 skipHeld||autoOn
    // 挂/摘进设置条（renderKfHint）。纯呈现，零写 state、零碰 rngCounter（复放面零扰动）。
    var kfHint = el('p', 'kf-hint', '快进/自动中·遇选项或未读会停');
    // P3e-final I-7：舞台装配抽成 mount 域幂等函数 ensureStage()。
    // 缺陷面：renderEnded() 的 clear(panelScene) 把舞台子节点整批摘走（假 DOM 里
    // 置 child.parent=null，真 DOM 里同 removeChild），而 devJump 只把 state.ended 置回
    // false、从不回挂 ⇒ ended 之后再进 scene 相演的是一台空舞台。首挂与 render() 的非
    // ended 分支共用本函数，按**同一 append 顺序**幂等回挂（D2 层叠契约：bg→veil→
    // vignette→name→lines→next-line→portrait→ghost→choices，同 z 层内 DOM 序即层叠序；
    // P3k-T3 名牌插在台词之前，故舞台子节点 7→8；W6 ghost 紧跟立绘之后（旧帧淡出层）⇒ 9，
    // tests/ui-smoke.test.js 的 I-7 钉同步抬档）。
    // 在位判据同时读 parentNode 与 parent：真浏览器元素上只有 parentNode（无 parent），
    // tests/fake-dom.js 的节点只有 parent（无 parentNode）——任一已指向 panelScene 即
    // 视为在位、不再 appendChild（真 DOM 里重复 append 同节点=移动，会重放一次性动画）。
    // 零写 state、零碰 rngCounter、零新抽样：纯 DOM 装配面，复放逐字节不变。
    function stageAttached(n) { return n.parentNode === panelScene || n.parent === panelScene; }
    function ensureStage() {
      if (!stageAttached(sceneBg)) panelScene.appendChild(sceneBg);
      if (!stageAttached(sceneVeil)) panelScene.appendChild(sceneVeil);
      // P3e-D2（Issue 02）：暗角层紧随 bg/veil 之后、台词/立绘/选项之前。
      if (!stageAttached(sceneVignette)) panelScene.appendChild(sceneVignette);
      // P3k-T3：名牌压在台词之前（DOM 序即 flex 序 ⇒ 胶囊永远在台词框上方）。
      if (!stageAttached(sceneName)) panelScene.appendChild(sceneName);
      if (!stageAttached(boxLines)) panelScene.appendChild(boxLines);
      if (!stageAttached(btnNextLine)) panelScene.appendChild(btnNextLine);
      if (!stageAttached(scenePortrait)) panelScene.appendChild(scenePortrait);
      // W6：ghost 在立绘之后入树 ⇒ 同 z 层内压在新立绘上做旧帧淡出（台词 z3 仍在上）。
      if (!stageAttached(scenePortraitGhost)) panelScene.appendChild(scenePortraitGhost);
      if (!stageAttached(boxChoices)) panelScene.appendChild(boxChoices);
    }
    ensureStage();   // 首挂装配（旧形制是一串 panelScene.appendChild(...)，语义逐位等价）
    // ---- P1 设置收口（2026-10-23 方案 §4）----
    // 常驻设置页：底栏只留 手机/计划/设置 三钮，其余控件**原按钮实例原 handler** 整体搬进
    // 本页分组（旧钉 findButton 仍能在 DOM 里找到），显隐只翻 mount 闭包 settingsOpen。
    // 关闭钮是「设置」的唯一退出；开手机/开浮层/执行计划时 openOverlay 会同时收本页。
    var settingsSheet = el('div', 'settings-sheet off');
    var settingsSheetHead = el('div', 'settings-sheet-head');
    settingsSheetHead.appendChild(el('h2', 'settings-sheet-title', '设置'));
    settingsSheetHead.appendChild(btn('close', '关闭', function () { closeSettings(); }));
    settingsSheet.appendChild(settingsSheetHead);
    function settingsGroup(title) {
      var box = el('div', 'settings-group');
      box.appendChild(el('h3', 'settings-title', title));
      settingsSheet.appendChild(box);
      return box;
    }
    var grpSave = settingsGroup('存档');
    var grpRead = settingsGroup('阅读');
    var grpPanels = settingsGroup('面板');
    var grpGuide = settingsGroup('引导');
    var grpDev = settingsGroup('开发者');
    grpRead.appendChild(speedBtn);
    grpDev.appendChild(devBtn);
    grpRead.appendChild(backlogBtn);
    grpRead.appendChild(backlogBox);   // 历史回顾展开面跟着控件走（设置页内滚动）
    // polish-loop Quick Menu：即时存读档走独立 quick 槽，与 autoSave 互不覆写；软失败不抛。
    grpSave.appendChild(btn('quick-save', '快存', function () {
      if (!G.save || !G.save.quickSave) return;
      devMsg = G.save.quickSave(state) ? '已快存' : '快存失败（存储不可用）';
      render();
    }));
    grpSave.appendChild(btn('quick-load', '快读', function () {
      if (!G.save || !G.save.quickLoad) return;
      if (G.save.quickHas && !G.save.quickHas()) { devMsg = '暂无快存'; render(); return; }
      tryLoadSave(G.save.quickLoad);   // 复用主读档的引用保持换态（同一 state 对象，P2 集成不变）
      render();
    }));
    // polish-loop §2 Quick Menu 单句配音/音效重播钩子：钮常驻但默认 off（当前句无配音键就不可见、
    // 不可点，现网观感逐字不变）；重播对象是 applyCue 记下的「屏幕上这一句」的键，不是模块尾音。
    var btnVoice = btn('voice-replay off', '重播本句', function () {
      if (cueVoice) { if (G.audio) G.audio.voice(cueVoice); }
    });
    // P3k-T6 自动播放开关：文案/激活类由 renderSettings 回显（autoOn 是 mount 闭包态，不入 state）。
    // toggleAuto 是 mount 域函数声明（提升），装配处可前向引用，同 tutReplay 形制。
    var autoBtn = btn('auto', '自动：关', function () { toggleAuto(); });
    grpSave.appendChild(autoBtn);
    grpSave.appendChild(btnVoice);   // 存档组顺序：快存/快读/自动/重播本句（方案 §4）
    // V2：独立「我的课表」浮层开关（选课后有内容；enroll 相 renderTimetable 自动隐藏）
    grpPanels.appendChild(btn('toggle-timetable', '我的课表', function () {
      openOverlay(tableOpen ? null : 'table'); render();
    }));
    // W-E：笔记本浮层开关（归纳已收集情报；空态引导去探索）
    grpPanels.appendChild(btn('toggle-notebook', '笔记本', function () {
      openOverlay(noteOpen ? null : 'note'); render();
    }));
    // polish-loop：技能树浮层开关（第五类可交互浮层，走同一把 openOverlay 互斥单闸）
    grpPanels.appendChild(btn('toggle-skills', '技能', function () {
      openOverlay(skillOpen ? null : 'skill'); render();
    }));
    // P3d W5b（用户指令 #2·D2 收尾）：引导管理升为正式设置面入口（dev 抽屉按钮保留并
    // 改名让位）。「不再看引导」写 off=永久静默；「重看引导」reset 回首启按当前相补位。
    if (TUT) {
      grpGuide.appendChild(btn('tutorial-replay', '重看引导', function () { tutReplay(); }));
      grpGuide.appendChild(btn('tutorial-off', '不再看引导', function () {
        G.tutorial.write(TUT.LS_OFF); tutStep = null; render();
      }));
    }
    grpDev.appendChild(devBox);   // 调试抽屉展开面在设置页内（按钮仍叫「结算明细」，旧钉不变）
    // P2 底栏三钮：手机（原 phone-open）/ 计划（仪表盘）/ 设置（本页）。顺序即 DOM 序。
    settingsBar.appendChild(btn('phone-open', '手机', function () { openPhone('home'); }));
    settingsBar.appendChild(btn('plan-open', '计划', function () {
      openPhone('plan');   // 与宫格瓦片同一入口；睡前 recap 在场时让位
    }));
    settingsBar.appendChild(btn('settings-open', '设置', function () { openSettings(); }));
    // U1 重叠修复：statusbar + 档位条合并进单个 .hud sticky 容器（旧 .tiers sticky top:56px
    // 是宽屏魔数，窄屏时间头换行即压脸）——外层一次 sticky，内层随流，永不互叠。
    var hud = el('div', 'hud');
    hud.appendChild(statusbar); hud.appendChild(tierBox); hud.appendChild(statusBox);   // P3j-W1：去冗余 .stats 三条 bar，状态统一由 .tiers 卡片承载；polish-loop 状态 chips 紧随其后
    [hud, mapTools, panelMap, panelActs, panelScene, advanceWrap, settingsBar, tutBox, tableOverlay, locModal, noteOverlay, skillOverlay, phoneBox, clueToastBox, settingsSheet]
      .forEach(function (n) { app.appendChild(n); });

    // ---- 打字机 ----
    function chars() { return cfg.TEXT_SPEED[state.flags.ui.speed || cfg.DEFAULT_TEXT_SPEED]; }
    function cycleSpeed() {
      var o = cfg.SPEED_ORDER, cur = state.flags.ui.speed || cfg.DEFAULT_TEXT_SPEED;
      state.flags.ui.speed = o[(o.indexOf(cur) + 1) % o.length];
      renderSettings();
    }
    // P3d 舞台着色：开场一次性写背景/立绘（纯呈现态，零写 state、零抽样）。
    // 路径=文档相对（内联 style/img src 按 index.html 基址解析，不带 ../——审后严重#1；
    // styles/ui.css 里的 ../assets 按样式表位置解析，两处基址不同，勿混）。
    function paintStage(ev) {
      var bg = (ev && ev.scene && ev.scene.bg) || locVisual(state.location).bg;
      sceneBg.style.backgroundImage = "url('assets/img/bg/" + bg + ".png')";
      // P3e-C2：换景即换 BGM（同 bg 键口径）。存在性守卫——假 DOM/复放测试无 audio 模块，no-op。
      if (G.audio) G.audio.bgm(bg);
      // W6：上一帧 ghost 先落回基态。浏览器另有 220ms 表（on→基态即触发 CSS opacity 过渡）；
      // 假 DOM/复放面没有 setTimeout，靠「下一次 paintStage」清 on——不抛、不留计时器。
      if (portraitGhostTimer && root.clearTimeout) root.clearTimeout(portraitGhostTimer);
      portraitGhostTimer = null;
      if (scenePortraitGhost.className !== 'scene-portrait-ghost')
        scenePortraitGhost.className = 'scene-portrait-ghost';
      var npc = (ev && ev.scene && ev.scene.npc) || (ev && EVENT_SPEAKER[ev.id]) || null;
      // P3k-T3 名牌：具名说话者上胶囊，旁白/无具名隐藏。纯呈现，零写 state/零 rng。
      if (npc && NPC_NAME[npc]) {
        sceneName.textContent = NPC_NAME[npc];
        sceneName.className = 'scene-name spk-' + npc;
      } else {
        sceneName.textContent = '';
        sceneName.className = 'scene-name off';
      }
      var mood = (ev && ev.scene && ev.scene.portrait) || 'neutral';
      var vis = npc ? npcVisual(npc) : {};
      if (vis.stem && vis.moods) {
        var nextSrc = 'assets/img/portrait/' +
          vis.stem + '-' + (vis.moods[mood] || 'neutral') + '.png';
        var oldSrc = scenePortrait.src || '';
        var oldVisible = !/(^|\s)off(\s|$)/.test(scenePortrait.className);
        // 表情/立绘真变化：旧帧交给 ghost 垫在新图之上淡出（220ms）；同图重绘不重播。
        if (oldSrc && oldSrc !== nextSrc && oldVisible) {
          scenePortraitGhost.src = oldSrc;
          scenePortraitGhost.alt = scenePortrait.alt || '';
          scenePortraitGhost.className = 'scene-portrait-ghost on';
          if (root.setTimeout) {
            portraitGhostTimer = root.setTimeout(function () {
              scenePortraitGhost.className = 'scene-portrait-ghost';
              portraitGhostTimer = null;
            }, 220);
          }
        }
        scenePortrait.src = nextSrc;
        scenePortrait.alt = npc;
        scenePortrait.className = 'scene-portrait';
      } else {
        scenePortrait.className = 'scene-portrait off';
      }
    }
    // polish-loop §2 逐句演出与配音钩子：scene.cams / scene.voices 与 scene.lines 同下标
    // （数据面填表；缺项=不推拉/无配音 ⇒ 现网既有事件画面与音频行为逐字不变）。
    // 四者都是 mount 闭包态：纯呈现，零写 state、零碰 rngCounter（复放面零扰动）。
    var cueCams = null, cueVoices = null, cueIdx = -1, cueVoice = null;
    function playNode(lines, read, then, cue) {
      cueCams = (cue && cue.cams) || null;
      cueVoices = (cue && cue.voices) || null;
      cueIdx = -1;                       // 新节点：首句必须过一次 applyCue（哪怕无演出）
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
    // 镜头推拉（cam-in/cam-out）与单句配音的逐句挂载点。CSS 走独立 scale 属性，与立绘
    // 呼吸动画（translate）和选项让位（transform）三者正交叠加，互不覆写。
    // 同句打字重绘不重复起音（cueIdx 判等），故配音只在「换句」那一刻响一次。
    function applyCue(cur) {
      if (!cur || cur.lineIndex === cueIdx) return;
      cueIdx = cur.lineIndex;
      var cam = cueCams ? cueCams[cur.lineIndex] : null;
      var camCls = (cam === 'in' || cam === 'out') ? ' cam-' + cam : '';
      // 背景只接 cam-in：全幅底图缩了会露四角，故 cam-out 不挂（CSS 侧亦无 .scene-bg.cam-out
      // 规则——不写死类，免得留一条永不生效的哑类迷惑下一个读代码的人）。
      sceneBg.className = 'scene-bg' + (cam === 'in' ? ' cam-in' : '');
      if (!/(^|\s)off(\s|$)/.test(scenePortrait.className)) {
        scenePortrait.className = 'scene-portrait' + camCls;   // 立绘不在场就不挂（避免 off 复位被破坏）
      }
      var vk = cueVoices ? cueVoices[cur.lineIndex] : null;
      cueVoice = vk || null;                         // 重播钮的对象永远是「屏幕上这一句」
      if (vk) { if (G.audio) G.audio.voice(vk); }   // 守卫形制与 audio.test.js 的源面钉一致
      btnVoice.className = 'voice-replay' + (vk ? '' : ' off');
    }
    function resetCue() {
      cueVoice = null;
      sceneBg.className = 'scene-bg';
      if (!/(^|\s)off(\s|$)/.test(scenePortrait.className)) scenePortrait.className = 'scene-portrait';
      btnVoice.className = 'voice-replay off';
    }
    function paintLine() {
      var cur = G.dialogue.current();
      if (cur) {
        boxLines.textContent = cur.text.slice(0, cur.revealed);
        btnNextLine.textContent = cur.typing ? '补全整句' : '下一句';
        applyCue(cur);
      } else {
        stopTimer();
        resetCue();
        var t = afterPlay; afterPlay = null;
        if (t) t();
      }
    }
    function tapLine() {
      if (phase !== 'scene') return;
      if (!G.dialogue.done()) { G.dialogue.advance(); paintLine(); }
    }
    function currentNodeRead() {
      return !!(sceneEv && state.readNodes[sceneEv.id]);
    }
    // P3k-T5/T6 推进节律单拍（浏览器 setInterval 调；测试经 __test.tick 直调绕开假 DOM 无计时器）。
    // 纪律：每拍至多做一个小动作；选项永不由机器点（守玩家能动性）；遇未读在快进下停。零 rng。
    // 冻结闸口径与键盘调度器一致（isOverlayOpen/ended/enroll）：闸内 tick 一律 no-op。
    // P3k 终检 B（复审 Imp#2）：引导遮罩同闸（与下面键盘调度器同一套判据）——旧形制下快进/
    // 自动会隔着引导遮罩把底层段/场景翻掉，气泡讲的是上一屏的事。
    // 二修（窄化）：判据是 tutVisible()（气泡真在场，与 renderTutorial 同源），**不是** tutStep
    // 非空——潜伏步（步相≠当前相、气泡 off）没有任何可见提示，此时冻结＝隐形死键。
    // 快进只在 skipHeld（Ctrl 按住）时介入场景相；未读 ⇒ 停，绝不代替玩家补打字。
    function tick() {
      if (isOverlayOpen() || state.ended || phase === 'enroll' || tutVisible()) return;
      if (!autoOn && !skipHeld) return;                        // P3k-T5 修复：空转守卫——非快进非自动 ⇒ tick 完全 no-op（消除 scene 打字中 fall-through 到 tapLine 的隐性自动放行）
      if (phase === 'scene') {
        if (boxChoices.children.length) return;                 // 有选项：等人点
        if (!G.dialogue.done()) {
          if (skipHeld && currentNodeRead()) G.dialogue.skip(); // 已读：整句瞬时出
          else if (!autoOn && skipHeld) return;                 // 快进遇未读：停
          tapLine();
          return;
        }
        return;                                                  // done 且无选项：afterPlay 已回 plan
      }
      if (phase === 'plan') { if (autoOn || skipHeld) onAdvance(); }
    }
    function setSkip(on) { skipHeld = !!on; }
    // P3k-T5 修复（审查关键项：真浏览器里 tick 从未被任何计时器调用 ⇒ Ctrl 快进空转）。
    // 一把快进 pacer，起于 Ctrl keydown（T6 起自动另有自己的表，见 startAutoTimer，不再共用本表）。
    // 双起安全靠 `if (pacerTimer) return`；游离拍的隐患由 tick 头部空转守卫（#1）消解。
    function startPacer() { if (pacerTimer || !root.setInterval) return; pacerTimer = root.setInterval(tick, cfg.TEXT_TICK_MS); }
    function stopPacer() { if (pacerTimer && root.clearInterval) root.clearInterval(pacerTimer); pacerTimer = null; }
    // P3k-T6 自动播放：自有节拍器，间隔取 cfg.AUTOPLAY_MS（~900ms 可读 cadence），
    // **绝不复用**上面那把 33ms 快进表——33ms 一拍没人读得完。判定核心全在 tick 内
    // （冻结闸/选项墙/未读停），本处只负责「谁去点这根节拍器」，与 T5 快进接线同形制。
    // 两把表句柄互不相干（stopPacer 只清 pacerTimer）：Ctrl 松开时自动表照跑，无须停。
    function toggleAuto() {
      autoOn = !autoOn;
      if (autoOn) startAutoTimer(); else stopAutoTimer();
      renderSettings();
      renderKfHint();   // 点下即回显提示条（不等下一拍 render；纯呈现）
    }
    function startAutoTimer() {
      if (autoTimer || !root.setInterval) return;            // 双起幂等 + 无计时器面（假 DOM/复放 vm）no-op
      autoTimer = root.setInterval(tick, cfg.AUTOPLAY_MS);
    }
    function stopAutoTimer() {
      if (autoTimer && root.clearInterval) root.clearInterval(autoTimer);
      autoTimer = null;
    }
    // P3k-T6 提示条挂/摘（幂等：常驻节点只一把判据，重复 render 不堆积）。
    function hintInBar() { return kfHint.parent === settingsBar || kfHint.parentNode === settingsBar; }
    function renderKfHint() {
      var on = skipHeld || autoOn;
      if (on && !hintInBar()) settingsBar.appendChild(kfHint);
      else if (!on && hintInBar()) settingsBar.removeChild(kfHint);
    }

    // ---- 段循环 ----
    function slotName() { return G.clock.slotName(state); }
    function isClass() { return G.schedule.isOccupiedByCourse(state, state.day, slotName()); }
    function onAdvance() {
      if (state.ended || phase === 'scene' || phase === 'enroll') return;
      if (state.pendingAction && G.activities.affordReason &&
          G.activities.affordReason(state, G.activities.byId(state.pendingAction))) {
        state.pendingAction = null;
        state.pendingTarget = null;
      }
      var ev = (isClass() && !state.pendingSkip) ? null : G.scenes.pick(state, slotName());
      if (!ev) { doStep(true); return; }   // 无事件段：行动/上课 → 带地点结算卡
      sceneEv = ev;                        // P3k-T5：记下当前场景事件（currentNodeRead 的读源锚）
      phase = 'scene';
      render();
      clear(boxChoices);
      paintStage(ev);
      playNode(ev.scene.lines, !!state.readNodes[ev.id], function () { renderChoices(ev); }, ev.scene);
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
      if (boxChoices.children.length &&
          (' ' + panelScene.className + ' ').indexOf(' has-choices ') < 0)
        panelScene.className += ' has-choices';   // U1 立绘让位（假 DOM 无 classList，走 className）
    }
    function choose(ev, i) {
      // P3e-C2 音频钩子（Issue 01）：选项按下即发声。存在性守卫——假 DOM/复放测试的
      // 装载清单不含 audio 模块，此处 no-op；零写 state、零碰 rngCounter。
      if (G.audio) G.audio.sfx('select');
      var ch = ev.choices[i];
      clear(boxChoices);
      panelScene.className = 'scene';   // U1：reply 播放期立绘回 full（去 has-choices）
      // P3d W3 结算浮条基线快照（含好感与情报数；数值藏原则下只做定性差分）
      var snap = { money: state.resources.money, energy: state.resources.energy,
                   fatigue: state.resources.fatigue, stress: state.attrs.stress,
                   intel: (state.intel || []).length, aff: {} };
      (G.data.npcs || []).forEach(function (n) {
        snap.aff[n.id] = ((state.npcRelations[n.id] || {}).affection) || 0; });
      playNode(ch.reply.lines, !!state.readNodes[ev.id], function () {
        // applyChoice 在 main.settle 之外改账:手动补 diff,事件增量才进结算明细(策划审计面)
        var before = { money: state.resources.money, energy: state.resources.energy,
                       fatigue: state.resources.fatigue, stress: state.attrs.stress };
        G.scenes.applyChoice(state, ev, i);       // 先演完 reply 才结算(D5 顺序)
        // P3d W3 修复环（审后严重#4）：见面即亲见闭环——具名事件在场 NPC 走
        // intel.observe（真相面裁决，写 confirmed 信念；该段此人不在场则自然失败零写）。
        var sp = (ev.scene && ev.scene.npc) || EVENT_SPEAKER[ev.id];
        if (sp && G.intel && G.intel.observe) G.intel.observe(state, sp, state.week, state.day, slotName());
        var r = state.resources, a = state.attrs;
        devEntries.push({ week: state.week, day: state.day, slot: slotName(),
          category: 'scene', activityId: ev.id,
          deltas: { money: r.money - before.money, energy: r.energy - before.energy,
                    fatigue: r.fatigue - before.fatigue, stress: a.stress - before.stress } });
        doStep(false, snap);
      }, ch.reply);
    }
    function fmtDelta(n) { return (n > 0 ? '+' : '−') + Math.abs(Math.round(n)); }
    function buildFlash(snap) {
      var r = state.resources, a = state.attrs, lines = [];
      // U4 数值可见：差分带确切数字（+/-），用户要能在界面看清体力/金钱具体变化。
      if (r.energy !== snap.energy) lines.push('精力 ' + fmtDelta(r.energy - snap.energy));
      if (r.fatigue !== snap.fatigue) lines.push('疲劳 ' + fmtDelta(r.fatigue - snap.fatigue));
      if (a.stress !== snap.stress) lines.push('压力 ' + fmtDelta(a.stress - snap.stress));
      if (r.money !== snap.money) lines.push('金钱 ' + fmtDelta(r.money - snap.money));
      var dn = (state.intel || []).length - snap.intel;
      if (dn > 0) lines.push('新情报 +' + dn + ' 条');
      (G.data.npcs || []).forEach(function (n) {
        var now = ((state.npcRelations[n.id] || {}).affection) || 0;
        if (now !== snap.aff[n.id]) lines.push(n.name + ' 好感 ' + fmtDelta(now - snap.aff[n.id]));
      });
      settleFlash = lines.length ? lines : null;
      settleTitle = null;   // 事件结算无「地点行动」标题（走 buildLocSettle 才有）
      // P3e-C2 音频钩子（Issue 01）：结算差分算完的同一拍报「settle」；纯呈现，零写 state。
      if (G.audio) G.audio.sfx('settle');
    }
    // P3j-W2 地点行动结算卡：由 main.step 的 settleLog（category/activityId/deltas）造一张
    // 「在<地点> · <行动> + 差分」小卡。只在「真有行动或有数值变化」时弹（纯路过/零变化不弹）。
    // 事件路径 choose() 先 buildFlash 填 settleFlash，再 doStep→buildLocSettle；事件那一步
    // settleLog 是空段（0 差分、无 activityId）→ 此处提前 return，不覆写事件结算。零写 state/rng。
    function buildLocSettle(log) {
      if (!log) return;
      var d = log.deltas || {};
      var lines = [];
      if (d.energy) lines.push('精力 ' + fmtDelta(d.energy));
      if (d.money) lines.push('金钱 ' + fmtDelta(d.money));
      if (d.fatigue) lines.push('疲劳 ' + fmtDelta(d.fatigue));
      if (d.stress) lines.push('压力 ' + fmtDelta(d.stress));
      var actName = log.activityId ? ((G.activities.byId(log.activityId) || {}).name || null) : null;
      var hasDelta = d.energy || d.money || d.fatigue || d.stress;
      if (!actName && !hasDelta && log.category !== 'class' && !log.skipped) return;   // 纯路过/零变化 → 不弹
      var locName = ((G.map.byId(state.location) || {}).name) || '';
      var what = actName ? actName : (log.category === 'class' ? '上课' : (log.skipped ? '翘课' : '这段'));
      if (log.skipped) {
        what = '翘课《' + log.skipped.courseName + '》（' +
          (log.skipped.caught ? '被点名：平时分−4' : '未点名') + '）' +
          (actName ? ' · ' + actName : '');
      }
      if (log.lucky) lines.unshift('偶遇小确幸：' + log.lucky);
      settleTitle = (locName ? '在' + locName : '本段') + ' · ' + what;
      settleFlash = lines.length ? lines : null;
      if (G.audio) G.audio.sfx('settle');
    }
    function syncMilestones() {
      var nowG = snapGradePhases(), graded = [];
      Object.keys(nowG).forEach(function (cid) {
        if (lastGradePhases[cid] !== nowG[cid]) {
          var gr = (state.courseGrades || {})[cid];
          var co = G.enrollment && G.enrollment.courseById ? G.enrollment.courseById(cid) : null;
          if (gr) graded.push({ id: cid, name: (co && co.name) || cid, score: gr.score,
                                gpa: gr.gpa, fail: !!gr.fail, phase: nowG[cid] });
        }
      });
      if (graded.length) milestoneReport = { phase: graded[0].phase, items: graded };
      lastGradePhases = nowG;
      var nowS = snapNpcStages();
      Object.keys(nowS).forEach(function (nid) {
        if (nowS[nid] > (lastNpcStages[nid] || 0)) {
          var nd = npcData(nid);
          var snames = stageNamesOf(nd);
          milestoneNotes.push('与 ' + npcLabel(nid) + ' 的关系进入「' + (snames[nowS[nid]] || nowS[nid]) + '」');
        }
      });
      lastNpcStages = nowS;
    }
    function doStep(withLocCard, eventSnap) {
      var report = {};
      var wBefore = state.week, dBefore = state.day;
      G.main.step(state, report);
      // P3j-W2：仅「无事件的行动/上课段」造地点结算卡；事件段由 choose() 传入 eventSnap，
      // 在 main.step 结算之后统一算完整差分，避免事件前的行动消耗被吞掉。
      if (report.settleLog) {
        devEntries.push(report.settleLog);
        if (eventSnap) buildFlash(eventSnap);
        else if (withLocCard) buildLocSettle(report.settleLog);
      } else if (eventSnap) {
        buildFlash(eventSnap);
      }
      syncMilestones();
      // P3j-W3：一天四段走完（day/week 游标跨界）→ 弹「睡前手机」日结算浮层（只读 history，零 rng/state 写）。
      // P3k-T1：开手机即先 openOverlay(null) 挤掉其它浮层（课表/笔记本/地点弹窗），维持单闸互斥。
      if (state.week !== wBefore || state.day !== dBefore) { openOverlay(null); phoneRecap = buildDayRecap(wBefore, dBefore); }
      lastGradePhases = snapGradePhases(); lastNpcStages = snapNpcStages();
      milestoneReport = null; milestoneNotes = [];
      phase = state.ended ? 'ended' : ((state.enrolled || !G.enrollment) ? 'plan' : 'enroll');
      render();
    }

    // ---- UX 波：主屏批量推进（推进一天 / 推进到事件）----
    // 两钮都只是把既有 onAdvance() 连点若干次：
    //   · 未选行动时照旧空过/上课；已选 pendingAction 由第一段消费，后续段自然没有行动。
    //   · 永不调用 G.scenes.applyChoice——遇事件一律停在 scene 相，选项等玩家自己点。
    //   · 零新 rng、零新 state 写点（state 只经 onAdvance→main.step 既有路径变化）；
    //     手机/设置/课表/笔记本/地点弹窗/技能树任一开着时整体 no-op。
    function fastAdvanceAllowed() {
      return !isOverlayOpen() && !state.ended && phase === 'plan';
    }
    // 推进一天：到日界（通常 4 段）/事件/终局/睡前手机/8 段上限，先到先停。
    function fastAdvanceDay() {
      if (!fastAdvanceAllowed()) return;
      var w0 = state.week, d0 = state.day, n = 0;
      while (n < 8 && !state.ended && phase === 'plan' && !phoneRecap &&
             state.week === w0 && state.day === d0) {
        onAdvance();
        n++;
        if (phase === 'scene' || state.ended || phoneRecap) break;
        if (state.week !== w0 || state.day !== d0) break;
      }
    }
    // 推进到事件：跨日不停，周内睡前手机按计划页同款口径收起继续；周界即停且保留
    // doStep 刚生成的周/日结算面（刻意的快进行为：跨日通知不逐条拦路，只停周界）。
    function fastAdvanceToEvent() {
      if (!fastAdvanceAllowed()) return;
      var w0 = state.week, n = 0;
      while (n < 40 && !state.ended && phase === 'plan' && !phoneRecap &&
             state.week === w0) {
        onAdvance();
        n++;
        if (phase === 'scene' || state.ended) break;
        if (state.week !== w0) break;
        if (phoneRecap) phoneRecap = null;
      }
    }

    // ---- P3j-W3 睡前手机日结算（通知流）----
    // 只读 state.history 当天记录 + 当前资源，确定性生成（氛围通知按 周×日 取模，绝不走 rng）；
    // 零写 state、零碰 rngCounter → 同种子复放逐字节不变。day/week 跨界时由 doStep 置 phoneRecap。
    var FLAVOR = [
      { app: '表白墙', title: '今日墙贴', body: '有人捡到你的校园卡,放学速领。' },
      { app: '社团群', title: '社长 @你', body: '这周的活动,谁来搭把手?' },
      { app: '天气', title: '明日天气', body: '夜里降温,记得添件外套。' },
      { app: '家里', title: '妈妈发来消息', body: '钱够花吗?别老熬夜。' },
      { app: '校园卡', title: '消费提醒', body: '今天在三食堂刷了两次卡。' },
      { app: '教务', title: '通知', body: '下周有课调整,留意课表。' },
      { app: '室友', title: '带份夜宵回来', body: '求求了,你最好。' }
    ];
    function dayFlavor(week, day) {
      var idx = (week * 7 + day) % FLAVOR.length, out = [];
      for (var i = 0; i < 3; i++) {
        var f = FLAVOR[(idx + i) % FLAVOR.length];
        out.push({ app: f.app, title: f.title, body: f.body, time: '夜间' });
      }
      return out;
    }
    function buildDayRecap(week, day) {
      var notifs = [], acts = 0, classes = 0, skipped = 0;
      state.history.forEach(function (h) {
        if (h.w !== week || h.d !== day) return;
        var slotCn = SLOT_CN[h.s] || '';
        if (h.category === 'class') {
          classes++;
          notifs.push({ app: '课程表', title: '去上了课', body: slotCn + '的课,按时出勤了。', time: slotCn });
        } else if (h.category === 'skip') {
          skipped++;
          notifs.push({ app: '课程表', title: '翘了一节课', body: slotCn + '的课没去上，自己另作了安排。', time: slotCn });
        } else if (h.activityId) {
          var a = G.activities.byId(h.activityId); acts++;
          notifs.push({ app: '日程', title: a ? a.name : '做了件事', body: slotCn + ' · 完成了一项安排。', time: slotCn });
        }
      });
      if (skipped > 0) {
        notifs.unshift({ app: '室友', title: '差点被点到',
          body: '今天点名时我替你捏了把汗，下次要翘提前跟我打声招呼。', time: '夜间' });
      }
      if (state.statuses && state.statuses.st_late) {
        notifs.unshift({ app: '家里', title: '妈妈发来语音',
          body: '「这么晚还亮着灯？明天早八别又起不来，注意休息。」', time: '夜间' });
      }
      if (state.resources.money < 0) {
        notifs.unshift({ app: '校园卡', title: '余额已透支',
          body: '当前已欠费 ¥' + Math.abs(Math.round(state.resources.money)) + '，抽空做点兼职把账补上吧。', time: '夜间' });
      }
      if (state.attrs.stress >= 70) {
        notifs.unshift({ app: '健康手环', title: '今日压力偏高',
          body: '心率比平时快了不少，明天去操场跑两圈或回宿舍睡一觉吧。', time: '夜间' });
      }
      dayFlavor(week, day).forEach(function (f) { notifs.push(f); });
      var r = state.resources;
      // polish-loop §1 期望度可见面：只读 state + economy 纯查询，零 rng 零写 state（同睡前手机契约）。
      // 供给被削减时加一条家庭通知，把「期望过低→断供给」的因果演成戏，而不是只藏在小结里。
      var supply = (G.economy && G.economy.expectMult) ? G.economy.expectMult(state) : 1;
      var expect = (typeof state.expectation === 'number') ? state.expectation : cfg.EXPECT_BASELINE;
      if (supply < 1) {
        notifs.unshift({ app: '家庭群', title: '妈把生活费转来了',
          body: '「这个月省着点花，别老熬到那么晚。」到账打了折。', time: '夜间' });
      }
      var summary = '今天上了 ' + classes + ' 节课、做了 ' + acts + ' 件事 · 睡前精力 ' +
        Math.round(r.energy) + ' / 钱包 ¥' + Math.round(r.money) +
        ' · 家里期望 ' + Math.round(expect) +
        (supply < 1 ? '（生活费 ×' + (supply * 10).toFixed(1).replace(/\.0$/, '') + '折）' : '');
      return { week: week, day: day, notifs: notifs, summary: summary };
    }
    function renderPhone() {
      clear(phoneBox);
      // W2：手机从「睡前日结算」升级为二级窗口外壳——recap（跨日）最优先，其次 phonePage 宫格/
      // 二级页，两者皆空才整机 off。recap 分支的 DOM/类名/文案一字未动（P3j-W3 钉逐字可查）。
      if (phoneRecap) {
        phoneBox.className = 'phone';
        var scr = el('div', 'phone-screen');
        scr.appendChild(el('div', 'phone-status', '第' + phoneRecap.week + '周 · ' + dayCn(phoneRecap.day) + ' · 23:30'));
        scr.appendChild(el('div', 'phone-title', '睡前刷手机'));
        var list = el('div', 'phone-notifs');
        phoneRecap.notifs.forEach(function (n) {
          var card = el('div', 'notif-card');
          card.appendChild(el('span', 'notif-app', n.app));
          card.appendChild(el('span', 'notif-time', n.time || ''));
          card.appendChild(el('p', 'notif-title', n.title));
          card.appendChild(el('p', 'notif-body', n.body));
          list.appendChild(card);
        });
        scr.appendChild(list);
        scr.appendChild(el('p', 'phone-summary', phoneRecap.summary));
        scr.appendChild(btn('phone-close', '睡了,晚安', function () { phoneRecap = null; render(); }));
        phoneBox.appendChild(scr);
        return;
      }
      if (!phonePage) { phoneBox.className = 'phone off'; return; }
      renderPhoneShell();
    }

    // ---- W2 手机壳 + W3 线索墙（§1 口径 1「一个手机壳装所有二级窗口」）----
    // 纯呈现：phonePage 只在 mount 闭包。宫格放已实现的五页（学业/线索/课表/笔记本/技能）——
    // 未实现的 App 不画死钮。学业页只读 state/data 与 G.exams.prepPct 纯查询；线索墙只读
    // state/data 与 G.case 纯查询：零写 state、零 rng（玩家点指认/收束除外，见 accuseFromBoard）。
    function navPhone(page) {
      if (phoneRecap) return;             // 日结算优先级最高：app 导航一律让位
      phonePage = page || 'home';
      if (phonePage !== 'plan') planPickKey = null;   // 离开计划页即收页内选择器
      if (phonePage === 'case') {         // 打开线索页＝清未读角标、从板面重新开始
        caseUnread = 0; caseClueId = null; caseWrong = null;
      }
      if (phonePage === 'gallery') lastEndingId = state.endingId || '';   // 打开图鉴＝已读红点
      render();
    }
    function openPhone(page) {
      if (phoneRecap) return;             // 同上：睡前 recap 未关时点「手机」不换页
      openOverlay(null);                  // 先挤掉课表/笔记本/技能/地点弹窗/设置页（单闸互斥）
      phonePage = page || 'home';
      if (phonePage !== 'plan') planPickKey = null;
      if (phonePage === 'case') { caseUnread = 0; caseClueId = null; caseWrong = null; }
      if (phonePage === 'gallery') lastEndingId = state.endingId || '';
      render();
    }
    // P1 设置页开关（纯呈现态，零写 state、零碰 rngCounter）：recap 未关时让位（同 openPhone）。
    function openSettings() {
      if (phoneRecap) return;
      openOverlay(null);                  // 收手机/全部浮层，再亮设置页
      settingsOpen = true;
      render();
    }
    function closeSettings() {
      settingsOpen = false;
      render();
    }
    function renderSettingsSheet() {
      settingsSheet.className = settingsOpen ? 'settings-sheet' : 'settings-sheet off';
    }
    function phonePageTitle() {
      if (phonePage === 'home') return '手机';
      if (phonePage === 'case') return caseTitle();
      if (phonePage === 'relations') return '人物志';
      if (phonePage === 'week') return '日程手账';
      if (phonePage === 'plan') return '计划';
      if (phonePage === 'gallery') return '结局图鉴';
      if (phonePage === 'ledger') return '账本';
      if (phonePage === 'help') return '帮助';
      return '学业';
    }
    function renderPhoneShell() {
      phoneBox.className = 'phone app';
      var scr = el('div', 'phone-screen');
      var home = phonePage === 'home';
      var head = el('div', 'phone-head');
      head.appendChild(btn('phone-back', home ? '关闭' : (phonePage === 'case' ? '回宫格' : '返回'), function () {
        if (home) { phonePage = null; render(); } else navPhone('home');
      }));
      head.appendChild(el('h2', 'phone-head-title', phonePageTitle()));
      scr.appendChild(head);
      var body;
      if (home) body = renderPhoneHome();
      else if (phonePage === 'case') body = renderCasePage();
      else if (phonePage === 'relations') body = renderRelationsPage();
      else if (phonePage === 'week') body = renderWeekPage();
      else if (phonePage === 'plan') body = renderPlanPage();
      else if (phonePage === 'gallery') body = renderGalleryPage();
      else if (phonePage === 'ledger') body = renderLedgerPage();
      else if (phonePage === 'help') body = renderHelpPage();
      else body = renderStudyPage();
      scr.appendChild(body);
      phoneBox.appendChild(scr);
    }
    // 宫格：十个可用入口（学业/线索/课表/笔记本/技能/关系/日程/结局 + W6 账本/帮助）。
    // 课表/笔记本/技能直接委托既有浮层——openOverlay(kind) 会顺带收壳，等效「App 打开即
    // 全屏浮层」；其余七页是本壳内的二级页。Esc 逐级返回由全局键盘分派统一处理。
    function caseCanAccuseNow() {
      if (!G.case || !G.case.progress) return false;
      var prog = G.case.progress(state);
      return !!(prog.canAccuse && prog.canAccuse.length) && !prog.verdict;
    }
    function renderPhoneHome() {
      var grid = el('div', 'phone-home');
      // P4 图标钩子（贴图后续波次生成）：瓦片 = icon-<page>.png + 标签文字；
      // 图缺失软失败（onerror 隐藏），标签文字一字不动（旧钉按文本找钮）。
      // 11 格：计划插在日程之后（P2 仪表盘），其余次序沿用 W6 十宫格。
      [
        ['学业', 'study', function () { navPhone('study'); }],
        ['线索', 'clue', function () { navPhone('case'); }],
        ['课表', 'timetable', function () { openOverlay('table'); render(); }],
        ['笔记本', 'notebook', function () { openOverlay('note'); render(); }],
        ['技能', 'skills', function () { openOverlay('skill'); render(); }],
        ['关系', 'relations', function () { navPhone('relations'); }],
        ['日程', 'week', function () { navPhone('week'); }],
        ['计划', 'plan', function () { navPhone('plan'); }],
        ['结局', 'gallery', function () { navPhone('gallery'); }],
        ['账本', 'ledger', function () { navPhone('ledger'); }],
        ['帮助', 'help', function () { navPhone('help'); }]
      ].forEach(function (t, i) {
        var b = btn('app-tile', t[0], t[2]);
        var icon = el('img', 'app-icon');
        icon.src = 'assets/img/ui/icon-' + t[1] + '.png';
        icon.alt = '';
        icon.onerror = function () { this.style.display = 'none'; };   // 软失败：缺图只留文字
        // 真 DOM：插在文字节点之前（图标在上、标签在下）；假 DOM 无 insertBefore ⇒ 追加即可。
        if (b.insertBefore) b.insertBefore(icon, b.firstChild);
        else b.appendChild(icon);
        b.style.animationDelay = (i * 30) + 'ms';   // 逐个浮入（关键帧只动 transform/opacity）
        // 选课相课表浮层自隐（renderTimetable 既有口径），此处禁入免得「点了什么都不出」的死路。
        if (t[0] === '课表' && phase === 'enroll') b.disabled = true;
        if (t[0] === '线索' && caseUnread > 0)
          b.appendChild(el('span', 'app-badge', String(caseUnread)));
        // W5 红点（纯 mount 闭包）：线索＝可指认且未收束；结局＝本 mount 新记入图鉴的一局。
        if (t[0] === '线索' && caseCanAccuseNow())
          b.appendChild(el('span', 'app-dot'));
        if (t[0] === '结局' && galleryUnreadId && galleryUnreadId !== lastEndingId)
          b.appendChild(el('span', 'app-dot'));
        grid.appendChild(b);
      });
      return grid;
    }

    // ---- W3 线索墙 / 推理板（spec §3 窗口 #1）----
    // 线索卡、SVG 连线、详情、指认、收束全部只读 state/data 与 G.case 纯查询；唯二写点是
    // 玩家显式点「指认」→ G.case.accuse、点「收束」→ G.case.verdict。连线几何按数据索引算，
    // 绝不读 getBoundingClientRect（假 DOM/真浏览器同一套坐标，零布局依赖）。
    function caseCountNow() {
      return (G.case && G.case.list) ? G.case.list(state).length : 0;
    }
    function caseOwnedNow() {
      var map = {};
      if (G.case && G.case.list) G.case.list(state).forEach(function (c) {
        map[c.id] = true;
      });
      return map;
    }
    function caseDataNow() { return (G.data && G.data.caseData) || null; }
    function caseFindById(list, id) {
      var out = null;
      (list || []).forEach(function (x) { if (x && x.id === id) out = x; });
      return out;
    }
    function caseTitle() { var cd = caseDataNow(); return (cd && cd.title) || '案件'; }
    function caseChapterName(id) {
      var cd = caseDataNow(), ch = caseFindById(cd && cd.chapters, id);
      return ch ? (ch.name || '') : '';
    }
    function caseClueById(id) {
      var cd = caseDataNow();
      return caseFindById(cd && cd.clues, id);
    }
    function caseHypoById(id) {
      var cd = caseDataNow();
      return caseFindById(cd && cd.hypotheses, id);
    }
    function caseNpcName(id) {
      var n = caseFindById(G.data && G.data.npcs, id);
      return n ? (n.name || '') : '';
    }
    function caseLocName(id) {
      var l = caseFindById(G.data && G.data.locations, id);
      return l ? (l.name || '') : '';
    }
    function caseClueOwned(id) {
      return !!(G.case && G.case.has && G.case.has(state, id));
    }
    function caseSourceLabel(src) { return CLUE_SRC_CN[src] || '记录'; }
    // 读档/首挂基线复位：装载既成线索绝不弹 toast，未读角标按新档归零。
    function resetCaseUi() {
      caseSeen = caseOwnedNow(); lastClueCount = caseCountNow();
      caseUnread = 0; caseClueId = null; caseWrong = null;
      caseAnimated = {}; clueToast = null;
      if (toastTimer && root.clearTimeout) root.clearTimeout(toastTimer);
      toastTimer = null;
    }
    // 线索到账差分：条数涨了才算新到账（首挂/读档基线已对齐，不会误弹）。标题取这一拍
    // 新出现的最后一条（数据序）；同周同日连加多条也不会把旧线索标题再报一遍。
    // 手机（壳或睡前 recap）开着时仍记未读，但 toast 只落主线；角标在开线索页时清零。
    function syncCaseFeed() {
      var list = (G.case && G.case.list) ? G.case.list(state) : [];
      var found = list.length;
      if (found > lastClueCount) {
        var fresh = null;
        list.forEach(function (c) { if (!caseSeen[c.id]) fresh = c; });
        if (phonePage !== 'case') caseUnread += found - lastClueCount;
        if (!isOverlayOpen()) {
          clueToast = { title: (fresh && fresh.title) || '新线索' };
          if (root.setTimeout) {
            if (toastTimer && root.clearTimeout) root.clearTimeout(toastTimer);
            toastTimer = root.setTimeout(function () {
              toastTimer = null; clueToast = null; render();
            }, 4000);
          }
        }
      }
      list.forEach(function (c) { caseSeen[c.id] = true; });
      lastClueCount = found;
    }
    function renderClueToast() {
      clear(clueToastBox);
      if (!clueToast) {
        clueToastBox.className = 'clue-toast off';
        clueToastBox.textContent = '';       // 收起即清文，隐藏节点不残留旧标题
        return;
      }
      clueToastBox.className = 'clue-toast';
      clueToastBox.textContent = '线索归档 · 《' + clueToast.title + '》';
      // 无 setTimeout 的装载面（假 DOM/旧 vm）：本轮先显示，下一轮 render 即清。
      if (!root.setTimeout) clueToast = null;
    }
    function svgEl(tag) {
      return doc.createElementNS ? doc.createElementNS('http://www.w3.org/2000/svg', tag) : null;
    }
    // 关联 chip 文案：NPC 名 > 地点名 > 线索标题（未获则「未归档线索」）；未知端点回退原 id。
    function caseLinkLabel(lid, owned) {
      if (caseNpcName(lid)) return caseNpcName(lid);
      if (caseLocName(lid)) return caseLocName(lid);
      var cl = caseClueById(lid);
      if (cl) return owned[lid] ? (cl.title || '') : '未归档线索';
      return lid;
    }
    function caseRecap(prog, chapters, verdicts) {
      var box = el('div', 'case-recap');
      box.appendChild(el('h3', 'recap-title', '复盘'));
      var list = el('ol', 'recap-chapters');
      chapters.forEach(function (ch, idx) {
        var last = idx === chapters.length - 1;
        var li = el('li', 'recap-chapter' + (last ? ' final' : ''));
        li.appendChild(el('span', 'recap-chapter-name', ch.name || ''));
        if (last) li.appendChild(el('span', 'recap-final', '终章'));
        list.appendChild(li);
      });
      box.appendChild(list);
      box.appendChild(el('p', 'recap-clues', '已归档 ' + prog.found + ' / ' + prog.total));
      var v = caseFindById(verdicts, prog.verdict);
      box.appendChild(el('p', 'recap-verdict', v ? (v.text || '') : ''));
      box.appendChild(el('p', 'recap-chain', '证据链闭合'));
      // W4 复盘文案：真相段 + 本次收束的后果。真值全在 data/case.js（引擎不判“哪种收束正确”）；
      // 旧表缺 truth/epilogue 时逐段跳过（优雅降级，不抛也不留空标签）。
      var cd = caseDataNow();
      if (cd && cd.truth) box.appendChild(el('p', 'recap-truth', cd.truth));
      if (v && v.epilogue) box.appendChild(el('p', 'recap-epilogue', v.epilogue));
      return box;
    }
    // 指认点击：唯一写 state 的入口之一（引擎负责对/错与扣好感只扣一次）；本函数只把
    // 引擎给的结果转成一段闭包内联反馈，绝不自行改关系/旗标。
    function accuseFromBoard(hid) {
      if (!G.case || !G.case.accuse) return;
      var res = G.case.accuse(state, hid);
      if (res && res.ok && res.correct) {
        caseWrong = null;
      } else if (res && res.ok) {
        var h = caseHypoById(hid), wc = (h && h.wrongCost) || {};
        var name = caseNpcName(wc.npc) || '对方';
        caseWrong = { hid: hid,
          text: '指认不成立 · ' + name + ' 好感 −' + Math.abs(wc.aff || 0) };
      }
      render();
    }
    function renderCasePage() {
      var cd = caseDataNow();
      var chapters = (cd && cd.chapters) || [];
      var clues = (cd && cd.clues) || [];
      var hyps = (cd && cd.hypotheses) || [];
      var verdicts = (cd && cd.verdicts) || [];
      var prog = (G.case && G.case.progress) ? G.case.progress(state)
        : { started: false, found: 0, total: clues.length, chapter: '', hit: '', verdict: '' };
      var owned = {}, ownedMeta = {};
      if (G.case && G.case.list) G.case.list(state).forEach(function (c) {
        owned[c.id] = true; ownedMeta[c.id] = { week: c.week, day: c.day };
      });
      var wrap = el('div', 'case-page');
      // 0) W4 未启动空态：章一引子 + 主按钮「查看匿名帖」→ G.case.start（唯一写点=玩家点击）。
      //    刻意保留下方板面（锁定卡不泄密），W3 的零线索走查契约不变；启动后本块整段消失。
      if (!prog.started && cd) {
        var introBox = el('div', 'case-intro');
        var ch0 = chapters[0];
        if (ch0 && ch0.intro) introBox.appendChild(el('p', 'case-intro-text', ch0.intro));
        introBox.appendChild(btn('case-start', '查看匿名帖', function () {
          if (G.case && G.case.start) G.case.start(state);
          render();                       // toast/角标差分由 syncCaseFeed 在 render 尾处理
        }));
        wrap.appendChild(introBox);
      }
      // 1) 案件头：章名（+ W4 时间窗提示）+ 已归档 N / M + 章节刻度
      var head = el('div', 'case-head');
      var meta = el('div', 'case-meta');
      var chLine = el('span', 'case-chapter-line');
      chLine.appendChild(el('span', 'case-chapter', caseChapterName(prog.chapter) || '未分章'));
      var curCh = caseFindById(chapters, prog.chapter);
      if (prog.started && curCh && Array.isArray(curCh.week) && curCh.week.length === 2)
        chLine.appendChild(el('span', 'case-weeks',
          '第' + curCh.week[0] + '–' + curCh.week[1] + '周'));
      meta.appendChild(chLine);
      meta.appendChild(el('span', 'case-progress',
        '已归档 ' + prog.found + ' / ' + prog.total));
      head.appendChild(meta);
      var steps = el('div', 'chapter-steps');
      chapters.forEach(function (ch) {
        var reached = typeof ch.unlockAt === 'number' && prog.found >= ch.unlockAt;
        var seg = el('span', 'chapter-step' + (reached ? ' on' : '') +
          (ch.id === prog.chapter ? ' cur' : ''));
        seg.setAttribute('title', ch.name || '');
        seg.setAttribute('aria-label', ch.name || '');
        steps.appendChild(seg);
      });
      head.appendChild(steps);
      wrap.appendChild(head);
      // 2) 板面：SVG 连线层在下、卡片在上；卡片序固定=data 序（索引几何的前提）
      var board = el('div', 'case-board');
      var svg = svgEl('svg');
      if (svg) {
        svg.setAttribute('viewBox', '0 0 100 100');
        svg.setAttribute('preserveAspectRatio', 'none');
        svg.setAttribute('class', 'case-threads');
        svg.setAttribute('aria-hidden', 'true');
        svg.setAttribute('pointer-events', 'none');
        if (typeof svg.className === 'string') svg.className = 'case-threads';
        board.appendChild(svg);
      }
      // 3) 选中态：active 卡 + 它直接 links 指向的线索卡（出向；入向只画线不点亮）
      var activeId = (caseClueId && owned[caseClueId]) ? caseClueId : null;
      var activeClue = activeId ? caseClueById(activeId) : null;
      var linkedByActive = {};
      if (activeClue) (activeClue.links || []).forEach(function (lid) {
        if (lid !== activeId) linkedByActive[lid] = true;
      });
      var stagger = 0;
      clues.forEach(function (cl) {
        if (!cl || !cl.id) return;
        var got = !!owned[cl.id];
        var cls = 'clue-card' + (got ? '' : ' locked') +
          (cl.id === activeId ? ' active' : '') +
          (linkedByActive[cl.id] ? ' linked' : '');
        var card = btn(cls, '', function () {
          if (!got) return;
          caseClueId = cl.id; caseWrong = null; render();
        });
        card.setAttribute('data-clue', cl.id);
        if (!got) {
          card.disabled = true;
          card.setAttribute('aria-label', '未归档 · ' + (caseChapterName(cl.chapter) || ''));
          card.appendChild(el('span', 'clue-locked', '未归档'));
          card.appendChild(el('span', 'clue-chapter', caseChapterName(cl.chapter) || '未分章'));
        } else {
          // 翻面入场只给「本 mount 首次出现」的卡挂；stagger 最多 8 档（9 张起同拍）。
          if (!caseAnimated[cl.id]) {
            card.className += ' clue-in';
            card.style.animationDelay = (Math.min(stagger, 8) * 40) + 'ms';
            caseAnimated[cl.id] = true; stagger++;
          }
          card.appendChild(el('span', 'clue-title', cl.title || ''));
          card.appendChild(el('span', 'clue-source', caseSourceLabel(cl.source)));
          card.appendChild(el('p', 'clue-text', cl.text || ''));
          var when = ownedMeta[cl.id] || { week: state.week, day: state.day };
          card.appendChild(el('span', 'clue-time',
            '第' + when.week + '周·' + dayCn(when.day)));
        }
        board.appendChild(card);
      });
      // 4) 连线：双向去重、只连两张都已归档的卡；坐标纯索引公式（列 2 固定）。
      if (svg && clues.length) {
        var rows = Math.ceil(clues.length / 2) || 1;
        var lines = [];
        for (var i = 0; i < clues.length; i++) {
          for (var j = i + 1; j < clues.length; j++) {
            var a = clues[i], b = clues[j];
            if (!a || !b || !owned[a.id] || !owned[b.id]) continue;
            var ab = (a.links || []).indexOf(b.id) >= 0;
            var ba = (b.links || []).indexOf(a.id) >= 0;
            if (!ab && !ba) continue;
            var ln = svgEl('line');
            if (!ln) continue;
            ln.setAttribute('x1', String((i % 2) * 50 + 25));
            ln.setAttribute('y1', String((Math.floor(i / 2) + 0.5) / rows * 100));
            ln.setAttribute('x2', String((j % 2) * 50 + 25));
            ln.setAttribute('y2', String((Math.floor(j / 2) + 0.5) / rows * 100));
            ln.setAttribute('class', 'clue-thread');
            ln.setAttribute('stroke-dasharray', '4 3');
            ln.setAttribute('stroke-dashoffset', '100');
            if (typeof ln.className === 'string') ln.className = 'clue-thread';
            svg.appendChild(ln); lines.push(ln);
          }
        }
        // 生长动画：等首帧把 dashoffset=100 画出来，再下一帧归 0（CSS transition 补间；
        // 一次性的双 rAF，非常驻循环）。reduced-motion 由 CSS 关过渡，直接显示终态。
        if (lines.length && root.requestAnimationFrame) {
          root.requestAnimationFrame(function () {
            root.requestAnimationFrame(function () {
              lines.forEach(function (ln) {
                ln.setAttribute('class', 'clue-thread drawn');
                if (typeof ln.className === 'string') ln.className = 'clue-thread drawn';
              });
            });
          });
        }
      }
      wrap.appendChild(board);
      // 5) 线索详情：全文/来源/获得时间/关联 chips（chips 只读，不设点击）
      if (activeClue) {
        // W6：选中线索变化时挂一次性 .enter 滑入；同一选择重渲不重播（lastDetailClueId 判等）。
        var det = el('div', 'clue-detail' + (activeId !== lastDetailClueId ? ' enter' : ''));
        det.appendChild(el('h3', 'clue-detail-title', activeClue.title || ''));
        var dmeta = el('div', 'clue-detail-meta');
        dmeta.appendChild(el('span', 'clue-source', caseSourceLabel(activeClue.source)));
        var aw = ownedMeta[activeId] || { week: state.week, day: state.day };
        dmeta.appendChild(el('span', 'clue-detail-time',
          '第' + aw.week + '周·' + dayCn(aw.day)));
        det.appendChild(dmeta);
        det.appendChild(el('p', 'clue-detail-text', activeClue.text || ''));
        var chips = el('div', 'link-chips');
        (activeClue.links || []).forEach(function (lid) {
          chips.appendChild(el('span', 'link-chip', caseLinkLabel(lid, owned)));
        });
        det.appendChild(chips);
        wrap.appendChild(det);
      }
      lastDetailClueId = activeId;   // W6：记录本帧选中态（null=无详情），供下一次判 .enter
      // 6) 指认：三行假设，只露「拼图 x/y」与引擎首条拒绝原因；按钮闸=canAccuse。
      var ded = el('div', 'deduction');
      ded.appendChild(el('h3', 'deduction-title', '指认'));
      hyps.forEach(function (h) {
        var row = el('div', 'hypo-row');
        var main = el('div', 'hypo-main');
        main.appendChild(el('p', 'hypo-text', h.text || ''));
        var needs = h.needs || [], have = 0;
        needs.forEach(function (cid) { if (caseClueOwned(cid)) have++; });
        main.appendChild(el('span', 'hypo-needs', '拼图 ' + have + '/' + needs.length));
        row.appendChild(main);
        var gate = (G.case && G.case.canAccuse) ? G.case.canAccuse(state, h.id)
          : { ok: false, reasons: ['案件资料未装载'] };
        var b = btn('hypo-accuse', '指认', function () { accuseFromBoard(h.id); });
        b.disabled = !gate.ok;
        b.setAttribute('data-hypo', h.id);
        row.appendChild(b);
        if (!gate.ok && gate.reasons && gate.reasons.length)
          row.appendChild(el('p', 'hypo-reason', gate.reasons[0]));
        if (caseWrong && caseWrong.hid === h.id)
          row.appendChild(el('p', 'hypo-result', caseWrong.text));
        ded.appendChild(row);
      });
      wrap.appendChild(ded);
      // 7) 指认成立 → 揭晓条 + 收束三选一；收束后转只读复盘。
      if (prog.hit) {
        var hitH = caseHypoById(prog.hit);
        var hit = el('div', 'case-hit');
        hit.setAttribute('role', 'status');
        hit.appendChild(el('p', 'case-hit-title', '指认成立'));
        if (hitH) hit.appendChild(el('p', 'case-hit-line', hitH.text || ''));
        wrap.appendChild(hit);
        var vs = el('div', 'verdict');
        vs.appendChild(el('h3', 'verdict-title', '收束'));
        verdicts.forEach(function (v) {
          var vb = btn('verdict-row' + (prog.verdict === v.id ? ' chosen' : ''),
            v.text || v.id, function () {
              if (!G.case || !G.case.verdict) return;
              var r = G.case.verdict(state, v.id);
              if (r && r.ok) render();
            });
          vb.disabled = !!prog.verdict;
          vb.setAttribute('data-verdict', v.id);
          vs.appendChild(vb);
        });
        wrap.appendChild(vs);
        if (prog.verdict) wrap.appendChild(caseRecap(prog, chapters, verdicts));
      }
      if (!cd) wrap.appendChild(el('p', 'case-empty', '案件资料未装载'));
      return wrap;
    }
    // 学业页（只读成绩单）：表头四统计（按学分加权 GPA / 已修学分 / 挂科数 / 出勤合计）+
    // 每门一行（课名/学分/分数/GPA/复习%/出勤/挂科徽章）+ 口径说明。退课留痕行
    // （courseGrades[cid].dropped）不进成绩单；分数未出或为 0 一律显示「—」（不误报 0 分）。
    function studyCourse(cid) {
      var out = null;
      (G.data.courses || []).forEach(function (c) { if (c.id === cid) out = c; });
      return out;
    }
    // 学业快照：成绩单表头四统计与计划页资源卡共用同一份计算（加权 GPA / 已修学分 /
    // 挂科数 / 出勤），杜绝两处口径漂移。纯只读 state/data，零 rng。
    function studySnapshot() {
      var rows = [];
      var creditDone = 0, wSum = 0, wCredit = 0, failN = 0, attendN = 0;
      (state.courses || []).forEach(function (cid) {
        var g = (state.courseGrades || {})[cid] || null;
        if (g && g.dropped) return;                    // 退课留痕：分数原样保留但不进成绩单
        var co = studyCourse(cid) || { id: cid, name: cid, credits: 0 };
        var credits = co.credits || 0;
        var att = (state.attendance || {})[cid] || 0;
        var scored = !!(g && g.phase);                 // 已出分（mid/final）
        var shown = scored && !!g.score;               // 可显示分数（0 与未出分都走「—」）
        attendN += att;
        if (scored) { wSum += (g.gpa || 0) * credits; wCredit += credits; }
        if (g && g.phase === 'final' && !g.fail) creditDone += credits;
        if (g && g.fail) failN++;
        rows.push({ co: co, g: g, credits: credits, att: att, scored: scored, shown: shown,
          prep: (G.exams && G.exams.prepPct) ? G.exams.prepPct(state, cid) : 0 });
      });
      return { rows: rows, gpaText: wCredit ? (wSum / wCredit).toFixed(2) : '—',
               creditDone: creditDone, failN: failN, attendN: attendN };
    }
    function renderStudyPage() {
      var wrap = el('div', 'study-page');
      var snap = studySnapshot();
      var head = el('div', 'study-head');
      function stat(label, value) {
        var d = el('div', 'study-stat');
        d.appendChild(el('span', 'study-stat-label', label));
        d.appendChild(el('span', 'study-stat-num', value));
        return d;
      }
      head.appendChild(stat('加权 GPA', snap.gpaText));
      head.appendChild(stat('已修学分', String(snap.creditDone)));
      head.appendChild(stat('挂科数', String(snap.failN)));
      head.appendChild(stat('出勤', snap.attendN + ' 段'));
      wrap.appendChild(head);
      var inDrop = G.enrollment && G.enrollment.inDropWindow && G.enrollment.inDropWindow(state);
      if (inDrop) {
        wrap.appendChild(el('p', 'study-drop-banner',
          '退课窗口开放中（第 ' + cfg.DROP_WINDOW[0] + '–' + cfg.DROP_WINDOW[1] + ' 周）：必修课不可退，退课不退豆。'));
      }
      if (studyMsg) wrap.appendChild(el('p', 'study-msg', studyMsg));
      if (!(state.courses || []).length) wrap.appendChild(el('p', 'study-empty', '这学期还没选课'));
      snap.rows.forEach(function (r) {
        var row = el('div', 'study-row' + (r.g && r.g.fail ? ' failed' : ''));
        var main = el('div', 'study-main');
        main.appendChild(el('span', 'study-name', r.co.name));
        main.appendChild(el('span', 'study-score', r.shown ? String(r.g.score) : '—'));
        if (inDrop && !r.co.required && G.enrollment && G.enrollment.canDrop) {
          var dv = G.enrollment.canDrop(state, r.co.id);
          var db = btn('study-drop', dv.ok ? '退课' : '不可退', function () {
            var res = G.enrollment.dropCourse(state, r.co.id);
            if (res.ok) {
              if (state.pendingTarget === r.co.id) state.pendingTarget = null;
              studyMsg = '已退掉《' + r.co.name + '》';
            } else {
              studyMsg = (res.reasons && (res.reasons[r.co.id] || res.reasons.__window || res.reasons.__phase)) || '当前不可退课';
            }
            render();
          });
          if (!dv.ok) { db.disabled = true; db.title = dv.reason || ''; }
          main.appendChild(db);
        }
        row.appendChild(main);
        var sub = el('div', 'study-sub');
        sub.appendChild(el('span', 'study-meta', r.credits + ' 学分'));
        sub.appendChild(el('span', 'study-gpa',
          'GPA ' + (r.scored ? Number(r.g.gpa || 0).toFixed(1) : '—')));
        sub.appendChild(el('span', 'study-prep', '复习 ' + r.prep + '%'));
        sub.appendChild(el('span', 'study-attend', '出勤 ' + r.att + ' 段'));
        if (r.g && r.g.fail) sub.appendChild(el('span', 'study-badge-fail', '挂'));
        row.appendChild(sub);
        wrap.appendChild(row);
      });
      if ((state.droppedCourses || []).length) {
        var dNames = state.droppedCourses.map(function (cid) {
          var co = G.enrollment && G.enrollment.courseById ? G.enrollment.courseById(cid) : null;
          return (co && co.name) || cid;
        });
        wrap.appendChild(el('p', 'study-dropped', '已退课程：' + dNames.join('、')));
      }
      wrap.appendChild(el('p', 'study-hint', '分数与出勤来自教务系统；复习进度按目标课程累计。'));
      return wrap;
    }

    // ---- W5 关系 / 日程 / 结局图鉴（三页纯只读；零写 state、零 rng）----
    // 关系页只读 npcRelations / intel / case.list / flags；出没消息**绝不**读 n.schedule
    // （出没表是隐藏真相，intel 才是玩家信念面）。日程页只读 schedule.courseAt /
    // appointments / exams.inWindow；图鉴只读 data.endings + endings.dims，唯一写点是
    // localStorage 全局册（软失败、幂等，且与 state/存档零接触）。
    function npcData(id) {
      var out = null;
      (G.data.npcs || []).forEach(function (n) { if (n && n.id === id) out = n; });
      return out;
    }
    function npcLabel(id) {
      var n = npcData(id);
      return (n && n.name) || NPC_NAME[id] || id;
    }
    function locLabel(id) {
      var out = null;
      (G.data.locations || []).forEach(function (l) { if (l && l.id === id) out = l; });
      return out ? (out.name || id) : id;
    }
    function shortArchetype(n) {
      var s = String((n && n.archetype) || '');
      var cut = s.indexOf('（');
      return cut > 0 ? s.slice(0, cut) : s;
    }
    function stageNamesOf(n) {
      if (n && n.stageNames) return n.stageNames;
      return (G.social && G.social.STAGE_NAMES) ||
        ['陌生', '认识', '熟络', '暧昧', '在一起'];
    }
    function relThresholdsOf(n) {
      if (G.social && G.social.thresholdsFor) return G.social.thresholdsFor(n.id);
      return n.stageThresholds || cfg.SOCIAL_STAGE_THRESHOLDS_DEFAULT;
    }
    // 已知出没：只扫 state.intel（kind=npc_loc、未过期）；按 day/slot 稳定排序。
    function relWhereOf(id) {
      var out = [];
      (state.intel || []).forEach(function (e) {
        if (!e || e.kind !== 'npc_loc' || e.npc !== id || e.expired) return;
        out.push({ day: e.day, slot: e.slot, si: G.clock.SLOTS.indexOf(e.slot),
                   loc: locLabel(e.loc), certainty: e.certainty });
      });
      out.sort(function (a, b) { return a.day - b.day || a.si - b.si; });
      return out;
    }
    // canAdvance 的 reason 是引擎中文串（好感 N < 阈值 M / 阶段 N 需个人线关键事件…）。
    // 本层只换皮不裁决：好感差换成「还差 N」；关键事件闸只说「还差一段没发生」，
    // 不把 keyevt flag id 或阶段门槛数字甩到玩家脸上。
    function relGateText(gate) {
      if (!gate || gate.ok) return '';
      var r = gate.reason || (gate.reasons && gate.reasons[0]) || '';
      if (/^已到顶/.test(r)) return '已到顶';
      var m = /^好感\s+(\d+)\s*<\s*阈值\s*(\d+)/.exec(r);
      if (m) {
        var d = Number(m[2]) - Number(m[1]);
        return '还差一段没发生 · 好感还差 ' + (d > 0 ? d : 0);
      }
      return '还差一段没发生';
    }
    function renderRelationsPage() {
      var wrap = el('div', 'rel-page');
      var head = el('div', 'rel-head');
      head.appendChild(el('h3', 'rel-title', '人物志'));
      head.appendChild(el('p', 'rel-hint', '出没消息只来自你亲眼见到或打听来的'));
      wrap.appendChild(head);
      var list = el('div', 'rel-list');
      var relIdx = 0;
      (G.data.npcs || []).forEach(function (n) {
        if (!n || !n.id) return;
        var r = (state.npcRelations || {})[n.id] || null;
        var met = !!(r && r.met);
        var card = el('div', 'rel-card' + (met ? '' : ' unmet'));
        // W6：与宫格同形制的一次性 stagger（30ms/档，9 张起同拍；只动 transform/opacity）。
        card.style.animationDelay = (Math.min(relIdx, 8) * 30) + 'ms';
        relIdx++;
        var cardHead = el('div', 'rel-card-head');
        cardHead.appendChild(el('span', 'rel-name', n.name || n.id));
        cardHead.appendChild(el('span', 'rel-arch', shortArchetype(n)));
        card.appendChild(cardHead);
        if (!met) {
          // 未见过：不露阶段/好感/出没（连「陌生」也不说，只指路）。
          card.appendChild(el('p', 'rel-empty', '还没见过 · 去校园里走走'));
          list.appendChild(card);
          return;
        }
        var stage = r.stage || 0;
        var names = stageNamesOf(n);
        var aff = r.affection || 0;
        var thr = relThresholdsOf(n) || {};
        var nextThr = thr[stage + 1];
        // 无剧透简介：见到人就能读（data/npcs.bio 由 docs/NPC人物与故事线 提供）。
        if (n.bio) card.appendChild(el('p', 'rel-bio', n.bio));
        var meta = el('div', 'rel-meta');
        meta.appendChild(el('span', 'rel-stage', names[stage] || '陌生'));
        meta.appendChild(el('span', 'rel-aff', stage >= 4 ? ('好感 ' + aff + ' · 已到顶')
          : (typeof nextThr === 'number' ? ('好感 ' + aff + ' / ' + nextThr) : ('好感 ' + aff))));
        card.appendChild(meta);
        var track = el('div', 'rel-track');
        var bar = el('span', 'rel-bar');
        var pct = stage >= 4 ? 100
          : (typeof nextThr === 'number' && nextThr > 0
            ? Math.min(100, Math.round(aff * 100 / nextThr)) : 0);
        bar.style.width = pct + '%';
        track.appendChild(bar);
        card.appendChild(track);
        var gate = (G.social && G.social.canAdvance) ? G.social.canAdvance(state, n.id) : null;
        var gateText = relGateText(gate);
        if (gateText) card.appendChild(el('p', 'rel-gate', gateText));
        var where = relWhereOf(n.id);
        if (where.length) {
          where.forEach(function (w) {
            card.appendChild(el('p', 'rel-where', dayCn(w.day) + ' · ' +
              (SLOT_CN[w.slot] || w.slot) + ' · ' + w.loc + ' · ' +
              (w.certainty === 'confirmed' ? '确定' : '传闻')));
          });
        } else {
          card.appendChild(el('p', 'rel-empty', '还没打听到 TA 的出没'));
        }
        var clues = (G.case && G.case.list) ? G.case.list(state).filter(function (cl) {
          return cl && (cl.links || []).indexOf(n.id) >= 0;
        }) : [];
        if (clues.length) {
          var cbox = el('div', 'rel-clues');
          cbox.appendChild(el('p', 'rel-sub', '相关线索'));
          var ul = el('ul', 'rel-clue-list');
          clues.forEach(function (cl) { ul.appendChild(el('li', 'rel-clue', cl.title || '')); });
          cbox.appendChild(ul);
          card.appendChild(cbox);
        }
        var evts = [];
        if (state.flags['keyevt_' + n.id + '_3']) evts.push('3');
        if (state.flags['keyevt_' + n.id + '_4']) evts.push('4');
        if (evts.length)
          card.appendChild(el('p', 'rel-keyevt', '个人线关键事件 ' + evts.join('/') + ' 已发生'));
        if (G.appointments && G.appointments.book) {
          var myAppts = (state.appointments || []).filter(function (ap) {
            return ap && ap.npc === n.id && ap.status === 'pending';
          });
          if (myAppts.length) {
            var apList = el('div', 'rel-appt-list');
            myAppts.forEach(function (ap) {
              var apRow = el('div', 'rel-appt-row');
              apRow.appendChild(el('span', 'rel-appt-info',
                '已约：第' + ap.week + '周 ' + dayCn(ap.day) + ' ' +
                (SLOT_CN[ap.slot] || ap.slot) + ' @ ' + locLabel(ap.loc)));
              apRow.appendChild(btn('rel-appt-cancel', '取消', function () {
                G.appointments.cancel(state, ap.id);
                relApptMsg = '已取消与 ' + (n.name || n.id) + ' 的预约';
                render();
              }));
              apList.appendChild(apRow);
            });
            card.appendChild(apList);
          }
          var apptOpen = relApptNpcId === n.id;
          card.appendChild(btn('rel-appt-btn', apptOpen ? '收起预约' : '约 TA 见面', function () {
            relApptNpcId = apptOpen ? null : n.id;
            relApptMsg = '';
            render();
          }));
          if (apptOpen) {
            var box = el('div', 'rel-appt-box');
            if (relApptMsg) box.appendChild(el('p', 'rel-appt-msg', relApptMsg));
            var choices = [];
            var w = state.week, d = state.day, si = G.clock.SLOTS.indexOf(slotName());
            for (var stepN = 1; stepN <= 16 && choices.length < 4; stepN++) {
              var nsi = si + stepN;
              var wd = w + Math.floor((d - 1 + Math.floor(nsi / 4)) / 7);
              var dd = ((d - 1 + Math.floor(nsi / 4)) % 7) + 1;
              var ss = G.clock.SLOTS[nsi % 4];
              if (wd > G.clock.WEEKS) break;
              if (G.schedule && G.schedule.isOccupiedByCourse(state, dd, ss)) continue;
              choices.push({ week: wd, day: dd, slot: ss });
            }
            var locOpts = ['canteen1', 'tea_street', 'lib', 'park', 'mall'];
            if (where.length) {
              (state.intel || []).forEach(function (e) {
                if (e && e.kind === 'npc_loc' && e.npc === n.id && !e.expired &&
                    locOpts.indexOf(e.loc) < 0) locOpts.unshift(e.loc);
              });
            }
            if (!choices.length) {
              box.appendChild(el('p', 'rel-empty', '本学期剩余时段已满'));
            } else {
              var slotSel = el('select', 'rel-appt-select');
              choices.forEach(function (c, idx) {
                var opt = el('option', '', '第' + c.week + '周 ' + dayCn(c.day) + ' ' + (SLOT_CN[c.slot] || c.slot));
                opt.value = String(idx);
                slotSel.appendChild(opt);
              });
              var locSel = el('select', 'rel-appt-select');
              locOpts.forEach(function (lid) {
                var opt = el('option', '', locLabel(lid));
                opt.value = lid;
                locSel.appendChild(opt);
              });
              box.appendChild(slotSel);
              box.appendChild(locSel);
              box.appendChild(btn('rel-appt-confirm', '确认预约', function () {
                var pick = choices[Number(slotSel.value) || 0];
                var lid = locSel.value || locOpts[0];
                var br = G.appointments.book(state, {
                  npc: n.id, week: pick.week, day: pick.day, slot: pick.slot,
                  loc: lid, source: 'phone'
                });
                if (br.ok) {
                  relApptMsg = '预约成功：记得按时赴约，爽约会掉好感！';
                } else {
                  var rs = br.reasons || {};
                  relApptMsg = rs.__slot || rs.when || rs.npc || '该时段不可预约';
                }
                render();
              }));
            }
            card.appendChild(box);
          }
        }
        // 档案：简介随时可读；故事简介按阶段/关键事件放行（防开局剧透）。
        if (n.story) {
          var openProfile = relProfileId === n.id;
          card.appendChild(btn('rel-profile-btn', openProfile ? '收起档案' : '档案', function () {
            relProfileId = openProfile ? null : n.id;
            render();
          }));
          if (openProfile) {
            var storyUnlocked = stage >= 2 || !!state.flags['keyevt_' + n.id + '_3'];
            if (storyUnlocked) card.appendChild(el('p', 'rel-story', n.story));
            else card.appendChild(el('p', 'rel-story-locked', '继续相处，才能听到 TA 的故事'));
          }
        }
        list.appendChild(card);
      });
      wrap.appendChild(list);
      return wrap;
    }

    function apptSlotIdx(a) {
      var i = G.clock.SLOTS.indexOf(a.slot);
      return i < 0 ? 0 : i;
    }
    function apptSort(a, b) {
      return (a.week || 0) - (b.week || 0) || (a.day || 0) - (b.day || 0) ||
        apptSlotIdx(a) - apptSlotIdx(b);
    }
    function apptRow(a) {
      var row = el('div', 'appt-row');
      row.appendChild(el('span', 'appt-name', npcLabel(a.npc)));
      row.appendChild(el('span', 'appt-status', APPT_STATUS_CN[a.status] || a.status));
      row.appendChild(el('span', 'appt-loc', locLabel(a.loc)));
      row.appendChild(el('span', 'appt-time', '第' + a.week + '周 ' + dayCn(a.day) + ' ' +
        (SLOT_CN[a.slot] || a.slot)));
      return row;
    }
    function renderWeekPage() {
      var wrap = el('div', 'week-page');
      var head = el('div', 'week-head');
      head.appendChild(el('h3', 'week-title', '日程手账'));
      head.appendChild(el('p', 'week-hint', '第' + state.week + '周 · 今天 ' +
        dayCn(state.day) + ' ' + (SLOT_CN[slotName()] || '')));
      wrap.appendChild(head);
      // 考试窗单源：G.exams.inWindow 在场就用它；旧装载面缺席时按 config 同式重算。
      var exam = (G.exams && G.exams.inWindow) ? G.exams.inWindow(state.week)
        : (cfg.EXAM_WINDOWS || []).some(function (w) {
            return state.week >= w[0] && state.week <= w[1];
          });
      // 考试窗是「周级」信息，不是每格都有考试：只给周级提示，绝不把 28 格全打上「考」
      // （逐格打＝玩家以为每节课都考试，且会盖掉课程/预约的读法）。
      if (exam) head.appendChild(el('p', 'week-exam-hint', '本周是考试周 · 具体考试照常进事件'));
      var grid = el('div', 'week-grid');
      grid.appendChild(el('span', 'week-corner', ''));
      G.clock.SLOTS.forEach(function (sl) {
        grid.appendChild(el('span', 'week-slot-head', SLOT_CN[sl] || sl));
      });
      var curIdx = (state.day - 1) * G.clock.SPP + state.slot;
      for (var day = 1; day <= G.clock.DAYS; day++) {
        grid.appendChild(el('span', 'week-day-head', dayCn(day)));
        G.clock.SLOTS.forEach(function (sl, si) {
          var idx = (day - 1) * G.clock.SPP + si;
          var co = G.schedule.courseAt(state, day, sl);
          var ap = null;
          (state.appointments || []).forEach(function (a) {
            if (!ap && a.status === 'pending' && a.week === state.week &&
                a.day === day && a.slot === sl) ap = a;
          });
          var cls = 'week-cell' + (co ? ' has-course' : '') + (ap ? ' has-appt' : '') +
            (idx === curIdx ? ' now' : (idx < curIdx ? ' past' : ''));
          var cell = el('div', cls);
          cell.setAttribute('data-day', String(day));
          cell.setAttribute('data-slot', sl);
          if (co) cell.appendChild(el('span', 'week-course', co.name || co.id));
          if (ap) cell.appendChild(el('span', 'week-appt', npcLabel(ap.npc)));
          grid.appendChild(cell);
        });
      }
      wrap.appendChild(grid);
      var legend = el('div', 'week-legend');
      legend.appendChild(el('span', 'week-key week-key-course', '课'));
      legend.appendChild(el('span', 'week-key week-key-appt', '约'));
      wrap.appendChild(legend);
      var all = state.appointments || [];
      var pending = all.filter(function (a) { return a.status === 'pending'; }).sort(apptSort);
      var ended = all.filter(function (a) {
        return a.status === 'kept' || a.status === 'broke' || a.status === 'cancelled';
      }).sort(apptSort);
      var secP = el('section', 'week-appts');
      secP.appendChild(el('h4', 'appt-title', '在途预约'));
      var listP = el('div', 'appt-list');
      if (pending.length) pending.forEach(function (a) { listP.appendChild(apptRow(a)); });
      else listP.appendChild(el('p', 'appt-empty', '还没有在途预约'));
      secP.appendChild(listP);
      wrap.appendChild(secP);
      var secE = el('section', 'week-appts');
      secE.appendChild(el('h4', 'appt-title', '已结束的预约'));
      var listE = el('div', 'appt-list');
      if (ended.length) ended.forEach(function (a) { listE.appendChild(apptRow(a)); });
      else listE.appendChild(el('p', 'appt-empty', '还没有已结束的预约'));
      secE.appendChild(listE);
      wrap.appendChild(secE);
      return wrap;
    }

    // ---- P2 计划页 / P3 排程（仪表盘资源管理 + 排程推演；方案 2026-10-23 §1–§3）----
    // 纯呈现页：资源卡/网格/预计推演只读 state/data 与纯查询。计划槽只活在 mount 闭包
    // （planSlot），绝不写 state.plan、不入存档：它是操作辅助，不是游戏事实。唯一写 state 的
    // 路径是玩家点「执行本段/今天/到事件」→ 既有玩家动作（移动 + pendingAction + onAdvance）。
    function planKeyOf(week, day, slot) { return week + '-' + day + '-' + slot; }
    function planSigned(n) {
      n = Math.round(n);
      return (n > 0 ? '+' : (n < 0 ? '−' : '±')) + Math.abs(n);
    }
    function planCard(label, value, sub) {
      var card = el('div', 'plan-card');
      card.appendChild(el('span', 'plan-card-label', label));
      card.appendChild(el('span', 'plan-card-num', value));
      if (sub) card.appendChild(el('span', 'plan-card-sub', sub));
      return card;
    }
    function planLocName(id) {
      var l = G.map.byId(id);
      return l ? (l.name || id) : id;
    }
    // 本周计划合计：负 cost.energy = 回精力，故精力增量取 −cost.energy；钱包增量 = 收入 − 支出。
    // 同时收集地点在对应时段不开门/行动与时段不合的风险（只读判定，不改计划）。
    function planTotals() {
      var out = { count: 0, energy: 0, money: 0, fatigue: 0, badLoc: [], badSlot: [] };
      Object.keys(planSlot).forEach(function (key) {
        var p = planSlot[key];
        if (!p) return;
        var parts = key.split('-');
        if (Number(parts[0]) !== state.week) return;   // 旧周计划自然失配，不参与本周推演
        var a = G.activities.byId(p.activity);
        if (!a) return;
        var day = Number(parts[1]), slot = parts[2];
        out.count++;
        out.energy -= a.cost.energy;
        out.money += (a.income || 0) - (a.cost.money || 0);
        out.fatigue += a.fatigueWeek || 0;
        var loc = G.map.byId(p.loc || a.location);
        if (!G.map.isOpen(loc, slot))
          out.badLoc.push({ day: day, slot: slot, act: a.name, loc: planLocName(p.loc || a.location) });
        if ((a.slotType || []).indexOf(slot) < 0)
          out.badSlot.push({ day: day, slot: slot, act: a.name });
      });
      return out;
    }
    // 执行入口的共用写点：当前槽有计划且不是课段 ⇒ 玩家「自己移动到计划地点并做计划行动」。
    // 与手动玩法同一对既有字段（state.location / state.pendingAction），零新 state 字段。
    function applyPlanAtCurrent() {
      if (state.ended || phase !== 'plan' || isClass()) return;
      var p = planSlot[planKeyOf(state.week, state.day, slotName())];
      if (!p) return;
      var a = G.activities.byId(p.activity);
      if (!a) return;
      state.location = p.loc;
      state.pendingAction = a.id;
    }
    function openPlanPicker(key) { planPickKey = key; render(); }
    function executePlanSegment() {
      applyPlanAtCurrent();
      phonePage = null;          // 执行＝收手机（计划页不再挡着段推进）
      planPickKey = null;        // 页内选择器不跨执行残留（旧周旧槽的闭包键一律作废）
      render();                  // 先收壳：即使 onAdvance 在终局/场景相 no-op 也不留半开手机
      onAdvance();
    }
    // 执行今天：至少走一段，遇事件/终局/跨日/睡前手机即停；至多 8 段防死循环。
    // 选项永不由机器点：phase==='scene' 一律停（玩家自己选）。
    function executePlanToday() {
      phonePage = null;
      planPickKey = null;
      render();
      var w0 = state.week, d0 = state.day, n = 0;
      while (n < 8 && !state.ended && phase === 'plan' && !phoneRecap &&
             state.week === w0 && state.day === d0) {
        applyPlanAtCurrent();
        onAdvance();
        n++;
        if (phase === 'scene' || state.ended) break;
        if (phoneRecap || state.week !== w0 || state.day !== d0) break;
      }
      render();
    }
    // 执行到事件：跨日不停（周内日结算顺手收起，纯闭包数据不落盘），直到事件/终局/本周结束，
    // 至多 40 段。遇事件仍停在 scene 相，选项等玩家点。
    function executePlanToEvent() {
      phonePage = null;
      planPickKey = null;
      render();
      var w0 = state.week, n = 0;
      while (n < 40 && !state.ended && phase === 'plan' && !phoneRecap &&
             state.week === w0) {
        applyPlanAtCurrent();
        onAdvance();
        n++;
        if (phase === 'scene' || state.ended) break;
        if (state.week !== w0) break;      // 周界：保持 doStep 刚生成的周/日结算面
        if (phoneRecap) phoneRecap = null; // 周内跨日：收起日结算继续（跨日不停）
      }
      render();
    }
    function renderPlanPage() {
      var wrap = el('div', 'plan-page');
      var head = el('div', 'plan-head');
      head.appendChild(el('h3', 'plan-title', '计划'));
      head.appendChild(el('p', 'plan-sub', '排好这一周，再按回合推进'));
      wrap.appendChild(head);
      // 资源卡（只读 state）：每张与 state 同值；预计值只出现在下方排程推演，绝不混写。
      var cap = (G.fatigue && G.fatigue.energyCap) ? G.fatigue.energyCap(state) : cfg.ENERGY_BASE;
      var mult = (G.economy && G.economy.expectMult) ? G.economy.expectMult(state) : 1;
      var expect = (typeof state.expectation === 'number') ? state.expectation : cfg.EXPECT_BASELINE;
      var snap = studySnapshot();
      var walked = (state.history || []).filter(function (h) { return h && h.w === state.week; }).length;
      var cards = el('div', 'plan-cards');
      cards.appendChild(planCard('钱包', '¥' + Math.round(state.resources.money)));
      cards.appendChild(planCard('精力', Math.round(state.resources.energy) +
        ' / ' + Math.round(cap)));
      cards.appendChild(planCard('疲劳', Math.round(state.resources.fatigue) +
        ' / ' + cfg.FATIGUE_CAP));
      cards.appendChild(planCard('压力', Math.round(state.attrs.stress) + ' / 100'));
      cards.appendChild(planCard('家里期望', String(Math.round(expect)), '发放 ×' + mult));
      cards.appendChild(planCard('加权 GPA', snap.gpaText));
      cards.appendChild(planCard('已修学分', String(snap.creditDone)));
      cards.appendChild(planCard('本周已走', walked + ' 段'));
      wrap.appendChild(cards);
      wrap.appendChild(el('p', 'plan-note', '数值来自当前存档；预计值见下方排程'));
      if (!state.enrolled) {
        wrap.appendChild(el('p', 'plan-empty', '选完课再来排程'));
        wrap.appendChild(el('p', 'plan-hint', '选课结束后，这里才会出现这一周的行动格。'));
        return wrap;
      }
      // UX 波（二）计划工具行：套用上周 / 清空本周 + 本机留存说明 + 一次性反馈。
      // 只动 planSlot 与 'ucls:plan'，零写 state、零 rng。
      var tools = el('div', 'plan-tools');
      tools.appendChild(btn('plan-apply-last', '套用上周', function () { planApplyLastWeek(); }));
      tools.appendChild(btn('plan-clear-week', '清空本周', function () { planClearWeek(); }));
      wrap.appendChild(tools);
      wrap.appendChild(el('p', 'plan-tool-note', '计划会自动留存（本机）'));
      if (planHint) wrap.appendChild(el('p', 'plan-tool-hint', planHint));
      // 7 天 × 4 段网格：沿用 .week-grid 视觉语言（课程/预约同源），每格多一个计划槽。
      // 课格是 div（不可聚焦/不可排）；非课格是 button（≥44px、键盘可达）。
      var grid = el('div', 'plan-grid');
      grid.appendChild(el('span', 'week-corner', ''));
      G.clock.SLOTS.forEach(function (sl) {
        grid.appendChild(el('span', 'week-slot-head', SLOT_CN[sl] || sl));
      });
      var curIdx = (state.day - 1) * G.clock.SPP + state.slot;
      // 每格一个独立激活记录（ES5 var 无块作用域）：点击闭包必须捕获自己的 key，
      // 否则所有格的 openPlanPicker 都指向循环末格（本波实现期踩过的坑）。
      function planCellAt(day, sl, key, co, ap, plan, idx) {
        var cls = 'plan-cell week-cell' + (co ? ' is-class' : '') +
          (ap ? ' has-appt' : '') + (plan && !co ? ' has-plan' : '') +
          (planPickKey === key ? ' picking' : '') +
          (idx === curIdx ? ' now' : (idx < curIdx ? ' past' : ''));
        var cell;
        if (co) {
          cell = el('div', cls);
          cell.setAttribute('title', '本周有课');
          cell.setAttribute('aria-label', (co.name || co.id) + ' · 本周有课');
        } else {
          cell = btn(cls, '', function () { openPlanPicker(key); });
          cell.setAttribute('aria-label', '排程 ' + dayCn(day) + ' ' + (SLOT_CN[sl] || sl));
        }
        cell.setAttribute('data-day', String(day));
        cell.setAttribute('data-slot', sl);
        cell.setAttribute('data-key', key);
        if (co) {
          cell.appendChild(el('span', 'week-course', co.name || co.id));
        } else if (plan) {
          var pa = G.activities.byId(plan.activity);
          cell.appendChild(el('span', 'plan-act', pa ? pa.name : '计划'));
          cell.appendChild(el('span', 'plan-loc', planLocName(plan.loc)));
        } else {
          cell.appendChild(el('span', 'plan-empty', '＋'));
        }
        if (ap) cell.appendChild(el('span', 'week-appt', npcLabel(ap.npc)));
        return cell;
      }
      for (var day = 1; day <= G.clock.DAYS; day++) {
        grid.appendChild(el('span', 'week-day-head', dayCn(day)));
        for (var si = 0; si < G.clock.SLOTS.length; si++) {
          var sl = G.clock.SLOTS[si];
          var idx = (day - 1) * G.clock.SPP + si;
          var key = planKeyOf(state.week, day, sl);
          var co = G.schedule.courseAt(state, day, sl);
          var ap = null;
          (state.appointments || []).forEach(function (a) {
            if (!ap && a.status === 'pending' && a.week === state.week &&
                a.day === day && a.slot === sl) ap = a;
          });
          grid.appendChild(planCellAt(day, sl, key, co, ap, planSlot[key] || null, idx));
        }
      }
      wrap.appendChild(grid);
      // 页内行动选择器（不是新浮层）：列出 data/activities 全部行动 + 原生地点；
      // 已排槽给「清除」。选项是按钮，长表在 .plan-picker 内滚动。
      if (planPickKey) {
        var pickKey = planPickKey;
        var curPlan = planSlot[pickKey] || null;
        var picker = el('div', 'plan-picker');
        picker.appendChild(el('h4', 'plan-picker-title', '这段做什么'));
        var opts = el('div', 'plan-options');
        (G.data.activities || []).forEach(function (a) {
          var b = btn('plan-option', a.name, function () {
            planSlot[pickKey] = { activity: a.id, loc: a.location };
            planPickKey = null;
            planHint = '';
            persistPlan();   // UX 波（二）：每次计划变更只落当前周（软失败）
            render();
          });
          // 行动名做按钮文字（旧钉 findButtonExact 仍可按名点选），地点作副标单独上屏。
          b.appendChild(el('span', 'plan-option-loc', ' · ' + planLocName(a.location)));
          b.setAttribute('data-activity', a.id);
          opts.appendChild(b);
        });
        picker.appendChild(opts);
        if (curPlan) {
          picker.appendChild(btn('plan-clear', '清除', function () {
            delete planSlot[pickKey]; planPickKey = null;
            planHint = '';
            persistPlan();   // UX 波（二）：清除也落盘（当前周条目可能清空）
            render();
          }));
        }
        picker.appendChild(btn('plan-picker-close', '收起', function () {
          planPickKey = null; render();
        }));
        wrap.appendChild(picker);
      }
      // 预计推演（只读闭包计划）：明确与当前值分开，标「不含事件与状态修正」。
      var t = planTotals();
      var proj = el('section', 'plan-projection');
      proj.appendChild(el('h4', 'plan-projection-title', '预计推演'));
      proj.appendChild(el('p', 'plan-projection-line',
        '预计精力 ' + planSigned(t.energy) + ' / 钱包 ' + planSigned(t.money) +
        ' / 疲劳 ' + planSigned(t.fatigue)));
      proj.appendChild(el('p', 'plan-projection-note', '预计不含事件与状态修正，实际以结算为准'));
      if (!t.count) proj.appendChild(el('p', 'plan-projection-empty', '还没有排任何行动'));
      if (state.resources.energy + t.energy < 0)
        proj.appendChild(el('p', 'plan-warn', '照此排程，精力会见底'));
      t.badLoc.forEach(function (w) {
        proj.appendChild(el('p', 'plan-warn',
          dayCn(w.day) + ' ' + (SLOT_CN[w.slot] || w.slot) + '：' + w.loc +
          ' 此时段不开门（计划《' + w.act + '》去不了）'));
      });
      t.badSlot.forEach(function (w) {
        proj.appendChild(el('p', 'plan-warn',
          dayCn(w.day) + ' ' + (SLOT_CN[w.slot] || w.slot) + '：《' + w.act +
          '》不在此时段'));
      });
      wrap.appendChild(proj);
      var actions = el('div', 'plan-actions');
      actions.appendChild(btn('plan-exec-one', '执行本段', function () { executePlanSegment(); }));
      actions.appendChild(btn('plan-exec-day', '执行今天', function () { executePlanToday(); }));
      actions.appendChild(btn('plan-exec-event', '执行到事件', function () { executePlanToEvent(); }));
      wrap.appendChild(actions);
      wrap.appendChild(el('p', 'plan-hint',
        '只有点上面的执行按钮才会按计划自动移动；普通游玩仍要自己在地图上走。'));
      return wrap;
    }

    // 图鉴全局册读取：坏 JSON/无 localStorage 一律返回空册（软失败，绝不抛）。
    function galleryRead() {
      var store = root.localStorage;
      if (!store || !store.getItem) return { seen: {} };
      var raw;
      try { raw = store.getItem(GALLERY_KEY); } catch (e) { return { seen: {} }; }
      if (!raw) return { seen: {} };
      try {
        var obj = JSON.parse(raw);
        if (obj && typeof obj === 'object' && obj.seen && typeof obj.seen === 'object')
          return { seen: obj.seen };
      } catch (e) { /* 坏档视同未收集 */ }
      return { seen: {} };
    }
    function endingDataById(id) {
      var out = null;
      (G.data.endings || []).forEach(function (ed) { if (ed && ed.id === id) out = ed; });
      return out;
    }
    function endingTitleOf(id) {
      var ed = endingDataById(id);
      if (ed && ed.title) return ed.title;
      if (id === 'ed-nothing' && G.endings && G.endings.builtinFallback)
        return G.endings.builtinFallback().title;
      return '结局';
    }
    // 当前局结局入册：仅在 endingId 非空且未记录时写一次；写的是 localStorage 全局册，
    // 与 state/存档零接触。at 不写（重复渲染逐字节幂等）。
    function recordGalleryEnding() {
      var id = state.endingId;
      if (!id) return;
      var store = root.localStorage;
      if (!store || !store.getItem || !store.setItem) return;
      var raw;
      try { raw = store.getItem(GALLERY_KEY); } catch (e) { return; }   // 隐私模式：软失败
      var seen = {};
      if (raw) {
        try {
          var obj = JSON.parse(raw);
          if (obj && typeof obj === 'object' && obj.seen && typeof obj.seen === 'object')
            seen = obj.seen;
        } catch (e) { seen = {}; }
      }
      if (Object.prototype.hasOwnProperty.call(seen, id)) return;
      seen[id] = { title: endingTitleOf(id), week: state.week };
      try { store.setItem(GALLERY_KEY, JSON.stringify({ seen: seen })); }
      catch (e) { return; }
      galleryUnreadId = id;
    }
    function endingDirHint(ed) {
      var out = [];
      var cond = (ed && ed.cond) || {};
      var req = (ed && ed.require) || {};
      if (req.minFails !== undefined) out.push('挂科警告');
      if (cond.endReason) out.push('提前结束');
      Object.keys(cond).forEach(function (k) {
        if (k === 'endReason') return;
        out.push(ENDING_DIR_CN[k] || '其他方向');
      });
      return out.length ? out.join(' · ') : '什么都没发生';
    }
    function shortLine(s, n) {
      s = String(s || '');
      return s.length > n ? s.slice(0, n) + '…' : s;
    }
    function renderGalleryPage() {
      var seen = galleryRead().seen;
      var wrap = el('div', 'gallery-page');
      var head = el('div', 'gallery-head');
      var endings = G.data.endings || [];
      var got = 0;
      endings.forEach(function (ed) {
        if (ed && Object.prototype.hasOwnProperty.call(seen, ed.id)) got += 1;
      });
      head.appendChild(el('h3', 'gallery-title', '结局图鉴'));
      head.appendChild(el('p', 'gallery-hint', '已收集 ' + got + ' / ' + endings.length +
        ' · 还没走到的结局只给方向'));
      wrap.appendChild(head);
      var grid = el('div', 'gallery-grid');
      var endIdx = 0;
      endings.forEach(function (ed) {
        if (!ed || !ed.id) return;
        var rec = Object.prototype.hasOwnProperty.call(seen, ed.id) ? seen[ed.id] : null;
        var card = el('div', 'ending-card' + (rec ? '' : ' locked'));
        // W6：图鉴卡与宫格同形制的一次性 stagger（30ms/档，9 张起同拍）。
        card.style.animationDelay = (Math.min(endIdx, 8) * 30) + 'ms';
        endIdx++;
        if (rec) {
          card.appendChild(el('h4', 'ending-name', rec.title || ed.title || '结局'));
          card.appendChild(el('p', 'ending-hint',
            shortLine((ed.lines || [])[0], 26)));
          card.appendChild(el('span', 'ending-week', '第' + (rec.week || '?') + '周'));
        } else {
          card.appendChild(el('h4', 'ending-name', '？？？'));
          card.appendChild(el('p', 'ending-hint', endingDirHint(ed)));
        }
        grid.appendChild(card);
      });
      wrap.appendChild(grid);
      var run = el('div', 'ending-run card');
      if (state.ended) {
        run.appendChild(el('p', 'ending-run-title', '本局：' + endingTitleOf(state.endingId)));
      } else {
        run.appendChild(el('p', 'ending-run-title', '本局尚未定局'));
        if (G.endings && G.endings.dims) {
          var dims = G.endings.dims(state);
          var mini = el('div', 'dims-mini');
          cfg.DIM_KEYS.forEach(function (k) {
            var row = el('div', 'dim-row');
            row.appendChild(el('span', 'dim-label', DIM_CN[k] || k));
            var track = el('div', 'dim-track');
            var bar = el('span', 'dim-bar');
            bar.style.width = dims[k] + '%';
            track.appendChild(bar);
            row.appendChild(track);
            row.appendChild(el('span', 'dim-num', dims[k] + '/100'));
            mini.appendChild(row);
          });
          run.appendChild(mini);
        }
      }
      wrap.appendChild(run);
      return wrap;
    }

    // ---- W6 账本 / 帮助（spec §3 窗口 #5/#7）----
    // 两页都是纯只读呈现：只读 state/data 与 G.economy/G.activities 纯查询，
    // 零写 state、零碰 rngCounter。账本只统计「行动」可追溯的收支——history 不记金额，
    // 金额一律回到 data/activities 的 cost.money/income 现值推导；事件里的进出账不入账。
    function ledgerMoney(n) { return '¥' + Math.round(n); }
    function ledgerSigned(n) {
      if (!n) return '¥0';
      return (n > 0 ? '+' : '−') + '¥' + Math.abs(Math.round(n));
    }
    function ledgerDeltaText(n) {
      if (n === null || n === undefined || !n) return '—';
      return (n > 0 ? '+' : '−') + Math.abs(Math.round(n));
    }
    function renderLedgerPage() {
      var wrap = el('div', 'ledger-page');
      var head = el('div', 'ledger-head');
      head.appendChild(el('h3', 'ledger-title', '账本'));
      head.appendChild(el('p', 'ledger-sub', '只统计可追溯的收支；事件里的进出账暂未入账'));
      wrap.appendChild(head);
      var income = 0, spend = 0, classCount = 0, rows = [];
      (state.history || []).forEach(function (h) {
        if (!h) return;
        if (h.category === 'class') {
          classCount++;
          rows.push({ h: h, name: '上课', delta: null });
          return;
        }
        var a = (h.activityId && G.activities && G.activities.byId)
          ? G.activities.byId(h.activityId) : null;
        if (!a) {
          rows.push({ h: h, name: h.activityId ? '未知行动' : '其他', delta: null });
          return;
        }
        var inc = a.income || 0;
        var out = (a.cost && a.cost.money) || 0;
        income += inc;
        spend += out;
        rows.push({ h: h, name: a.name || a.id, delta: inc - out });
      });
      // 概览四格：余额 / 周固定支出 / 下次发放周 / 生活费乘子
      var stats = el('div', 'ledger-stats');
      function stat(label, value) {
        var box = el('div', 'ledger-stat');
        box.appendChild(el('span', 'ledger-stat-label', label));
        box.appendChild(el('span', 'ledger-stat-num', value));
        stats.appendChild(box);
      }
      stat('当前余额', ledgerMoney(state.resources.money));
      var weekly = (G.economy && G.economy.WEEKLY_FIXED) ? G.economy.WEEKLY_FIXED(state) : 0;
      stat('每周固定支出', ledgerMoney(weekly));
      var nextWeek = null;
      (cfg.ALLOWANCE_WEEKS || []).forEach(function (w) {
        if (nextWeek === null && w >= state.week) nextWeek = w;
      });
      stat('下次生活费发放周', nextWeek === null ? '本学期已发完' : '第' + nextWeek + '周');
      var mult = (G.economy && G.economy.expectMult) ? G.economy.expectMult(state) : 1;
      stat('发放乘子', mult === 1 ? '全额' : '×' + mult);
      wrap.appendChild(stats);
      if (mult < 1) wrap.appendChild(el('p', 'ledger-warn',
        '家里期望偏低：发放周生活费只按 ' + '×' + mult + ' 发放。'));
      // 行动收支：收入/支出/净额三行（0 显示 ¥0，不造总额）
      var flows = el('div', 'ledger-flows');
      function flow(label, text, cls) {
        var row = el('div', 'ledger-flow');
        row.appendChild(el('span', 'ledger-flow-label', label));
        row.appendChild(el('span', 'ledger-flow-num ' + cls, text));
        flows.appendChild(row);
      }
      flow('行动收入', ledgerSigned(income), income > 0 ? 'ledger-pos' : 'ledger-zero');
      flow('行动支出', spend > 0 ? '−' + ledgerMoney(spend) : '¥0',
        spend > 0 ? 'ledger-neg' : 'ledger-zero');
      var net = income - spend;
      flow('行动净额', ledgerSigned(net),
        net > 0 ? 'ledger-pos' : (net < 0 ? 'ledger-neg' : 'ledger-zero'));
      wrap.appendChild(flows);
      if (classCount) wrap.appendChild(el('p', 'ledger-class-note',
        '上课 ' + classCount + ' 段 · 只计次数，不入账'));
      // 最近 12 条：history 本身按时间追加，slice(-12) 即保留时间序
      if (!rows.length) {
        wrap.appendChild(el('p', 'ledger-empty', '还没有可追溯的账目'));
        return wrap;
      }
      wrap.appendChild(el('h4', 'ledger-list-title', '最近记录'));
      var list = el('div', 'ledger-list');
      rows.slice(-12).forEach(function (r) {
        var row = el('div', 'ledger-row');
        // history.s 生产面是段名（'morning'）；手搓/旧测试可能给下标 —— 两形都认。
        var slotKey = (typeof r.h.s === 'number') ? G.clock.SLOTS[r.h.s] : r.h.s;
        row.appendChild(el('span', 'ledger-when',
          '第' + r.h.w + '周 ' + dayCn(r.h.d) + ' ' + (SLOT_CN[slotKey] || slotKey || '')));
        row.appendChild(el('span', 'ledger-name', r.name));
        var cls = (r.delta === null || !r.delta) ? 'ledger-zero'
          : (r.delta > 0 ? 'ledger-pos' : 'ledger-neg');
        row.appendChild(el('span', 'ledger-delta ' + cls, ledgerDeltaText(r.delta)));
        list.appendChild(row);
      });
      wrap.appendChild(list);
      return wrap;
    }
    function helpModText(key, v) {
      var cn = MOD_CN[key] || key;
      var n = Number(v);
      if (isNaN(n)) return cn + ' ' + v;
      return cn + ' ' + (n > 0 ? '+' : (n < 0 ? '−' : '')) + Math.abs(n);
    }
    function renderHelpPage() {
      var wrap = el('div', 'help-page');
      var head = el('div', 'help-head');
      head.appendChild(el('h3', 'help-title', '帮助'));
      head.appendChild(el('p', 'help-hint', '只解释机制，不改动进度：状态卡、技能点与键位都在这里。'));
      wrap.appendChild(head);
      // 1) 状态卡全表：名称 / 正负面 / 日界 / 效果（mods 三键译中文）
      var secStatus = el('section', 'help-section');
      secStatus.appendChild(el('h4', 'help-sec-title', '状态卡'));
      secStatus.appendChild(el('p', 'help-line',
        '状态按「日界」自动消退；数值为正=有利，为负=不利，同类可叠加。'));
      var table = el('div', 'help-status-table');
      var headRow = el('div', 'help-status-head');
      ['名称', '正负', '剩余日界', '效果'].forEach(function (t) {
        headRow.appendChild(el('span', 'help-status-th', t));
      });
      table.appendChild(headRow);
      var statuses = cfg.STATUSES || {};
      Object.keys(statuses).forEach(function (id) {
        var d = statuses[id];
        if (!d) return;
        var row = el('div', 'help-status-row');
        row.appendChild(el('span', 'help-status-name', d.name || id));
        var buff = d.kind === 'buff';
        row.appendChild(el('span', 'help-status-kind ' + (buff ? 'buff' : 'debuff'),
          buff ? '正面' : '负面'));
        row.appendChild(el('span', 'help-status-dur',
          typeof d.dur === 'number' ? d.dur + ' 个日界' : '—'));
        var mods = [];
        Object.keys(d.mods || {}).forEach(function (k) { mods.push(helpModText(k, d.mods[k])); });
        row.appendChild(el('span', 'help-status-mods', mods.length ? mods.join('、') : '无数值效果'));
        table.appendChild(row);
      });
      secStatus.appendChild(table);
      wrap.appendChild(secStatus);
      // 2) 技能树：点数公式（单源见 js/skills.js 注释）、节点数与入口
      var secSkill = el('section', 'help-section');
      secSkill.appendChild(el('h4', 'help-sec-title', '技能点'));
      secSkill.appendChild(el('p', 'help-line',
        '每周结算按「本周有成长的属性维度数」发放 0–5 点技能点（五维各算一维，涨了才发）。'));
      var nodes = (G.data.skills && G.data.skills.nodes) || [];
      secSkill.appendChild(el('p', 'help-line',
        '技能树共 ' + nodes.length + ' 个节点，分学习 / 代码 / 运动 / 艺术四线。'));
      secSkill.appendChild(el('p', 'help-line',
        '入口：手机 → 技能（或设置条「技能」）。'));
      wrap.appendChild(secSkill);
      // 3) 键位（Tab 未绑定，不写）
      var secKeys = el('section', 'help-section');
      secKeys.appendChild(el('h4', 'help-sec-title', '键位'));
      var keys = el('ul', 'help-keys');
      [
        ['Space/Enter', '推进对话与业务段'],
        ['Ctrl（长按）', '已读快进；遇未读或选项自动停'],
        ['H', '隐藏界面（截图模式）'],
        ['Esc', '关闭浮层；手机内逐级返回']
      ].forEach(function (k) {
        var li = el('li', 'help-key');
        li.appendChild(el('span', 'help-key-name', k[0]));
        li.appendChild(el('span', 'help-key-desc', k[1]));
        keys.appendChild(li);
      });
      secKeys.appendChild(keys);
      wrap.appendChild(secKeys);
      // 4) 浮层导航：手机每页一句话
      var secNav = el('section', 'help-section');
      secNav.appendChild(el('h4', 'help-sec-title', '手机各页'));
      var nav = el('ul', 'help-nav');
      [
        ['学业', '成绩、绩点、复习与出勤。'],
        ['线索', '案件线索墙、连线与指认。'],
        ['课表', '本周课表浮层，一格一课。'],
        ['笔记本', '已收集情报的归纳页。'],
        ['技能', '技能树与修习入口。'],
        ['关系', '人物志：阶段、好感与出没。'],
        ['日程', '周历、预约与考试窗。'],
        ['结局', '结局图鉴与本局五维。'],
        ['账本', '可追溯的行动收支摘要。'],
        ['帮助', '状态卡、技能点与键位说明。']
      ].forEach(function (p) {
        var li = el('li', 'help-nav-item');
        li.appendChild(el('span', 'help-nav-name', p[0]));
        li.appendChild(el('span', 'help-nav-desc', p[1]));
        nav.appendChild(li);
      });
      secNav.appendChild(nav);
      wrap.appendChild(secNav);
      return wrap;
    }

    // ---- P3f-W3 抵达旁白 ----
    // 移动到某地点即全屏播放该地点「当前时段」的氛围描述（复用 scene 相 + paintStage(null)
    // + playNode 对白机，零新建机制）。确定性按 (locId, slot) 取，绝不走 rng；唯一 state 写
    // 是既有的玩家移动本身（state.location），故同种子状态流逐字节不变、复放不破。无旁白则退回裸移动。
    function arrivalLines(locId, slot) {
      var t = G.data.locNarration && G.data.locNarration[locId];
      return (t && t[slot]) || null;
    }
    function arrivalCostText(a) {
      var bits = [];
      var e = -(a.cost && typeof a.cost.energy === 'number' ? a.cost.energy : 0);
      if (e) bits.push('精力' + planSigned(e));
      var m = (a.income || 0) - (a.cost && a.cost.money ? a.cost.money : 0);
      if (m) bits.push('¥' + planSigned(m));
      var f = a.fatigueWeek || 0;
      if (f) bits.push('疲劳' + planSigned(f));
      return bits.length ? '（' + bits.join(' · ') + '）' : '';
    }
    // 抵达旁白播完 → 直接给「这一段做什么」的选项，选完即结算本段（不再要求手动点推进）。
    // 纯呈现 + 玩家动作：展示时零写 state、零 rng；只有选中行动才写 pendingAction，再走既有 onAdvance。
    // 课段没有「行动选择」，给「去上课 / 先不行动」；无可用行动则回计划相（旧行为）。
    function showArrivalChoices() {
      clear(boxChoices);
      if (state.ended || phase !== 'scene') return;
      var cls = isClass();
      var acts = [];
      if (!cls) {
        G.map.actionsAt(G.map.byId(state.location), state).forEach(function (id) {
          var a = G.activities.byId(id);
          if (!a) return;
          if (!G.activities.canDo(state, id, state.day, slotName())) return;
          if (G.activities.affordReason && G.activities.affordReason(state, a)) return;
          acts.push(a);
        });
      }
      if (!cls && !acts.length) { phase = 'plan'; render(); return; }
      boxChoices.appendChild(el('p', 'arrival-pick-hint', '这一段做什么？选完直接结算本段'));
      if (cls) {
        boxChoices.appendChild(btn('choice', '去上课', function () {
          phase = 'plan'; onAdvance();
        }));
      }
      acts.forEach(function (a) {
        boxChoices.appendChild(btn('choice', a.name + arrivalCostText(a), function () {
          state.pendingAction = a.id;
          phase = 'plan';
          onAdvance();
        }));
      });
      boxChoices.appendChild(btn('choice choice-quiet', '先不行动', function () {
        phase = 'plan'; render();
      }));
      if ((' ' + panelScene.className + ' ').indexOf(' has-choices ') < 0)
        panelScene.className += ' has-choices';
    }
    function arriveAt(locId) {
      state.location = locId; state.pendingAction = null; locModalId = null;
      rememberLoc(locId);   // UX 波（二）：最近去过（纯本机 localStorage，软失败）
      // P3h：移动后地图视图自动切到目的地所属（校外→城市图 / 校内→校园图）。纯呈现态。
      mapView = locView(G.map.byId(locId));
      var lines = arrivalLines(locId, slotName());
      if (!lines || !lines.length) { render(); return; }
      sceneEv = null;                        // P3k-T5 修复：抵达旁白是非事件段——复位，免 currentNodeRead 读到陈旧事件的已读态而误放行
      phase = 'scene'; render(); clear(boxChoices);
      paintStage(null);
      playNode(lines, false, function () { showArrivalChoices(); });
    }

    // ---- 五段渲染 ----
    // D3 时间头（§12.5「第X周 · 月日 · 段名 + 一排 4 个时钟图标」）：段名走 SLOT_CN，
    // 时钟用系统字体栈的表盘字符（零外链，file:// 离线不破）；已过灰/当前亮/未至淡。
    // 裸计数「段 n/504」保留在时间头尾（B3 冲突项，撤不撤待用户裁决，本波不擅自删）。
    function renderStatus() {
      clear(statusbar);
      statusbar.appendChild(el('span', 'time-date', '第' + state.week + '周 · ' +
        dayCn(state.day) + ' · ' + (SLOT_CN[slotName()] || slotName())));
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
    // U4 数值可见（用户 2026-10-13 口径反转，总纲 §12.5「数值要藏」作废）：
    // 追加 .tier-num 读数（等宽数字），glyph+cell 视觉位保留，数字精确等于 state 值。
    // P3e-B3 到账弹跳（Issue 04）：prevTier 只活在 mount 闭包域，记上一轮的读数文本。
    // 呈现类不落 state、不入存档、不烧 rngCounter（复放面零扰动，同 B2 lastPhase 形制）；
    // 初始为空 ⇒ 首挂 prevTier[key]===undefined 不误弹，只有「值真的变了」那一轮挂 punch。
    var prevTier = {};
    var prevNum = {};   // polish-loop 浮动飘字：记上一轮数值原值，本轮变了就飘 +/− 差额（纯呈现、零 rng）
    // P3j-W1：HUD 状态由「3 条 bar + 4 格档位」两套合并为一排渐变进度条卡片。
    // 每卡 = 图标 + 名称 + 渐变填充条（宽=值/上限，CSS .35s 补间）+ 精确读数；
    // 值变了才挂 punch（沿用 prevTier 差分，纯呈现态、零写 state、零碰 rng）。
    // valNum/higherIsGood 供浮动飘字：变了就在读数上方飘一个带符号差额，涨是好(绿)还是坏(红)由极性定。
    function statCard(key, glyphCls, label, ratio, valText, stateCls, valNum, higherIsGood) {
      var card = el('div', 'stat-card stat-' + key + stateCls);
      var top = el('div', 'stat-top');
      top.appendChild(el('span', 'stat-glyph ' + glyphCls));
      top.appendChild(el('span', 'stat-label', label));
      var changed = (prevTier[key] !== undefined && prevTier[key] !== valText);
      var pNum = prevNum[key];
      prevTier[key] = valText;
      prevNum[key] = valNum;
      top.appendChild(el('span', 'stat-num' + (changed ? ' punch' : ''), valText));
      if (pNum !== undefined && valNum !== pNum) {
        var delta = valNum - pNum;
        var good = higherIsGood ? delta > 0 : delta < 0;
        top.appendChild(el('span', 'float-num ' + (good ? 'good' : 'bad'),
          (delta > 0 ? '+' : '−') + Math.abs(Math.round(delta))));
      }
      card.appendChild(top);
      var bar = el('div', 'stat-bar');
      var fill = el('span', 'stat-fill');
      fill.style.width = Math.max(0, Math.min(100, ratio * 100)) + '%';
      bar.appendChild(fill);
      card.appendChild(bar);
      return card;
    }
    function renderStatuses() {
      // polish-loop 状态效果 chips：读 state.statuses + config.STATUSES 渲染 buff/debuff 卡。
      // 纯呈现，零写 state、零碰 rngCounter；空表自隐（复放/呈现层铁律）。
      clear(statusBox);
      var ids = Object.keys(state.statuses || {});
      if (!ids.length) { statusBox.className = 'status-chips off'; return; }
      statusBox.className = 'status-chips';
      ids.forEach(function (id) {
        var d = (cfg.STATUSES || {})[id];
        if (!d) return;
        statusBox.appendChild(el('span', 'chip status-' + d.kind,
          d.name + ' ×' + state.statuses[id]));
      });
    }
    function renderTiers() {
      clear(tierBox);
      var E = state.resources.energy, M = state.resources.money,
          F = state.resources.fatigue, S = state.attrs.stress;
      var eR = E / cfg.ENERGY_BASE, fR = F / cfg.FATIGUE_CAP, sR = S / 100;
      var mR = M / (cfg.ALLOWANCE * 2);   // 金钱分母 ×2（沿用 D3 口径，钱包鼓瘪有表意）
      var faceIdx = Math.max(0, Math.min(3, Math.ceil(sR * 4) - 1));
      tierBox.appendChild(statCard('energy', 'g-energy', '精力', eR,
        Math.round(E) + '/' + cfg.ENERGY_BASE, eR <= 0.25 ? ' low' : '', E, true));
      tierBox.appendChild(statCard('money', 'g-money', '金钱', mR, '¥' + Math.round(M), '', M, true));
      tierBox.appendChild(statCard('fatigue', 'g-fatigue', '疲劳', fR,
        Math.round(F) + '/' + cfg.FATIGUE_CAP, fR >= 0.75 ? ' warn' : '', F, false));
      tierBox.appendChild(statCard('stress', 'g-face face-' + faceIdx, '压力', sR,
        Math.round(S) + '/100', sR >= 0.75 ? ' warn' : '', S, false));
    }
    // D3 配色基调：奶油白底 + 墨青主色 + 金色强调（日间段），夜间段（晚上/夜间）自动切深。
    // W-C：删手动配色钮后，深浅纯由时段驱动（slot>=2 → 深色），不写 state（复放铁律）。
    // D3 修复环（审查 #5）body.className 归本函数专有的整体覆写面：假 DOM 无 documentElement/
    // classList，后续波次要挂 body 的类（D2/P4）必须经本行拼接注册或改挂 #app，不得直写。
    function renderTheme() {
      var mode = state.slot >= 2 ? 'dark' : 'light';     // evening_class / golden → 深色
      var hs = (state.attrs.stress >= 70 || (state.statuses && state.statuses.st_burnout)) ? ' high-stress' : '';
      // P3k-T2：ui-hidden 只能在本行拼接挂出（body.className 由本函数专有整体覆写，D3 铁约）。
      if (doc.body) doc.body.className = 'theme-' + mode + ' seg-' + slotName() + hs + (uiHidden ? ' ui-hidden' : '');
    }
    function pct(v, max) { return Math.max(0, Math.min(100, (v / max) * 100)); }

    // P3d W3 大地图（修复环后形制）：.map-grid 作滚动壳，.map-canvas 常驻内壳
    // （min-width 660 保节点间距，小屏横滚不重叠——审后严重#3）；装饰/分区/头像一次
    // 装配，loc 节点每轮重建。头像=同一 DOM 节点改 left/top ⇒ transition 真移动
    // （审后严重#2：旧版每轮重建节点=瞬移）。徽章=信念面（intel §5 渲染信念不是
    // 真相），预约环带人姓氏首字（审后次要）。假 DOM 无 setAttribute ⇒ 弃 SVG 用 div。
    // P3h：校内/校外两张写实鸟瞰底图，按 locations.campus('in'/'out') 拆两视图。
    // P3h2：标签改「每地点单独定位」散放全图（旧按分区网格打包太挤）。坐标为画布百分比，
    // 已按两张底图实际片区人工散布、彼此留 ≥8% 横距 / ≥7% 纵距防重叠。
    var LOC_POS = {
      // —— 校园视图（in，26 点）——
      dorm: { x: 10, y: 12 }, store: { x: 22, y: 13 }, canteen1: { x: 31, y: 9 },
      canteen2: { x: 41, y: 8 }, canteen3: { x: 50, y: 13 }, water: { x: 6, y: 24 },
      bath: { x: 15, y: 27 }, lib: { x: 38, y: 30 }, lib24: { x: 29, y: 40 },
      empty_room: { x: 47, y: 39 }, lake: { x: 63, y: 17 }, gym: { x: 88, y: 11 },
      field: { x: 91, y: 34 }, court: { x: 96, y: 47 }, teach_old: { x: 11, y: 44 },
      teach_new: { x: 20, y: 55 }, teach_lab: { x: 7, y: 61 }, laboratory: { x: 17, y: 69 },
      counselor: { x: 30, y: 55 }, aca_aff: { x: 41, y: 51 }, club: { x: 60, y: 44 },
      hall: { x: 69, y: 54 }, print: { x: 52, y: 61 }, express: { x: 60, y: 69 },
      clinic: { x: 71, y: 66 }, gate: { x: 16, y: 84 },
      // —— 城市视图（out，15 点）——
      hometown: { x: 8, y: 12 }, park: { x: 26, y: 20 }, mall: { x: 12, y: 42 },
      bookstore: { x: 22, y: 56 }, cinema: { x: 34, y: 63 }, tea_street: { x: 52, y: 36 },
      restaurant: { x: 43, y: 45 }, night_market: { x: 58, y: 54 }, metro: { x: 46, y: 72 },
      netcafe: { x: 66, y: 60 }, fitness: { x: 75, y: 50 }, student_home: { x: 91, y: 43 },
      hotel: { x: 83, y: 65 }, fastfood24: { x: 85, y: 81 }, station: { x: 78, y: 12 }
    };
    var MAP_BG = { 'in': 'assets/img/map/map-campus.png', 'out': 'assets/img/map/map-city.png' };
    // ---- §4 填表扩能缝：新地点/新 NPC 的视觉绑定写在数据面，不必回本文件加行 ----
    //   data/locations.js → Game.data.locAssets[locId] = { bg:'bg-xxx', x:12, y:44 }
    //   data/npcs.js      → Game.data.npcAssets[npcId] = { stem:'p-newbie',
    //                        moods:{ neutral:'neutral', happy:'happy', worried:'worried', angry:'angry' } }
    // 上面的内置表只作历史兜底（既有 41 地点/3 NPC 一字不动 ⇒ 现网与测试面零行为变化）；
    // 表缺席（旧 vm 清单不含 data/locations.js）同样走兜底分支，不抛。
    function locVisual(id) {
      var a = ((G.data && G.data.locAssets) || {})[id] || {};
      var legacy = LOC_POS[id] || {};
      return { bg: a.bg || LOC_BG[id] || 'bg-campus-gate',
               x: typeof a.x === 'number' ? a.x : legacy.x,
               y: typeof a.y === 'number' ? a.y : legacy.y };
    }
    function npcVisual(id) {
      var a = ((G.data && G.data.npcAssets) || {})[id] || {};
      return { stem: a.stem || NPC_PORTRAIT[id], moods: a.moods || NPC_MOODS[id] };
    }
    var mapCanvas = null, mapAvatar = null, mapLocRow = null, mapGateBtn = null;
    function locView(l) { return (l && l.campus === 'out') ? 'out' : 'in'; }
    // mapView：'in' 校内 / 'out' 校外，纯呈现态（不落 state、不碰 rng；同 tableOpen 形制）。
    // 初始随当前所在地点所属视图；「出校门/返回校园」钮手动切；arriveAt 按目的地自动切。
    var mapView = locView(G.map.byId(state.location));
    function locPos(id) {
      var v = locVisual(id);
      return { x: typeof v.x === 'number' ? v.x : 5, y: typeof v.y === 'number' ? v.y : 90 };
    }
    function npcBadgesAt(locId) {
      var out = [];
      if (!G.intel) return out;   // 模块缺席守卫（旧 vm 清单不载 intel.js）
      (G.data.npcs || []).forEach(function (n) {
        var b = G.intel.belief(state, n.id, state.day, slotName());
        if (b && b.loc === locId) out.push({ ch: n.name.charAt(0), conf: b.certainty === 'confirmed' });
      });
      return out;
    }
    function apptsAt(locId) {
      var slot = slotName();
      return (state.appointments || []).filter(function (a) {
        return a.status === 'pending' && a.loc === locId &&
          a.week === state.week && a.day === state.day && a.slot === slot;
      });
    }
    function buildMapShell() {
      if (mapCanvas) return;
      // P3g/P3h：底图（写实鸟瞰）由 .map-canvas 背景承担，按 mapView 在 renderMap 内联切换；
      // 删旧 CSS 示意层（河/路/虚线分区/区名）。
      mapCanvas = el('div', 'map-canvas');
      mapLocRow = el('div', 'map-locs');
      mapCanvas.appendChild(mapLocRow);
      mapAvatar = el('div', 'map-avatar', '我');
      mapCanvas.appendChild(mapAvatar);
      // P3h：出校门/返回校园 切换钮（贴校门位置，底图左下牌坊一带）。纯呈现态，零写 state。
      mapGateBtn = btn('map-gate', '', function () {
        mapView = (mapView === 'in') ? 'out' : 'in'; render();
      });
      mapCanvas.appendChild(mapGateBtn);
    }
    // 最近去过：常驻工具条里的第二行（最新在前，最多 5 枚 .recent-pill）。点 pill = 玩家
    // 手动移动（复用 arriveAt，抵达旁白/行动选择行为原样）；空表给一句引导，不藏整行。
    function renderMapTools() {
      clear(mapRecent);
      mapRecent.appendChild(el('span', 'map-recent-label', '最近去过'));
      if (!recentLocs.length) {
        mapRecent.appendChild(el('span', 'map-recent-empty', '还没有去过别处'));
        return;
      }
      recentLocs.forEach(function (id) {
        var l = G.map.byId(id);
        if (!l) return;
        mapRecent.appendChild(btn('recent-pill', l.name || id, function () {
          arriveAt(id);
        }));
      });
    }
    function renderMap() {
      if (!mapCanvas) buildMapShell();
      clear(mapLocRow);
      if (mapCanvas.parent !== panelMap) panelMap.appendChild(mapCanvas);  // 假 DOM append 不去重
      mapCanvas.style.backgroundImage = "url('" + MAP_BG[mapView] + "')";
      // UX 波（二）：搜索只筛当前视图的 pill（名称 + 区域）；空结果给可行动提示。
      var q = mapQuery, shown = 0;
      G.data.locations.forEach(function (l) {
        if (locView(l) !== mapView) return;   // 只画当前视图（校内/校外）的地点
        if (q && (l.name + ' ' + (l.region || '')).indexOf(q) < 0) return;
        shown++;
        var p = locPos(l.id);
        var reach = G.map.isReachable(state, l.id, slotName());
        // W-A/W-B：点地点=开详情弹窗（场景图+可干什么+谁出没），移动在弹窗内「前往」。
        var b = btn('loc' + (l.id === state.location ? ' here' : '') + (reach ? '' : ' far') +
                    (l.id === locModalId ? ' selected' : ''), l.name, function () {
          openOverlay('loc', l.id); render();
        });
        b.style.left = p.x + '%'; b.style.top = p.y + '%';
        // P3h：回退为上一版照片贴片药丸——本地点专属图作背景 + 白字名字（名字仍是按钮自身文本）。
        b.style.backgroundImage = "url('assets/img/bg/" + locVisual(l.id).bg + ".png')";
        apptsAt(l.id).forEach(function (a) {
          var nm = null;
          (G.data.npcs || []).forEach(function (n) { if (n.id === a.npc) nm = n; });
          b.appendChild(el('span', 'appt-mark', nm ? nm.name.charAt(0) : ''));
        });
        npcBadgesAt(l.id).forEach(function (bd) {
          b.appendChild(el('span', 'npc-badge' + (bd.conf ? ' conf' : ''), bd.ch));
        });
        mapLocRow.appendChild(b);
      });
      if (q && !shown) {
        mapLocRow.appendChild(el('p', 'map-empty',
          '没有匹配的地点（试试切换视图或清空）'));
      }
      // 出校门/返回校园 钮文案随视图切换。
      mapGateBtn.textContent = (mapView === 'in') ? '出校门 →' : '← 返回校园';
      mapGateBtn.style.left = '20%'; mapGateBtn.style.top = '93%';
      // 头像：仅当所在地点属当前视图才显示（否则它在另一张图上，本图隐藏）。
      var me = locPos(state.location);
      if (locView(G.map.byId(state.location)) !== mapView) {
        mapAvatar.className = 'map-avatar off';
      } else {
        // P3f-W4 头像移动：位置变化时挂 .moving 触发一次行走起伏（transform 关键帧），520ms 后摘除。
        var ax = me.x + '%', ay = (me.y - 6) + '%';
        if (mapAvatar.style.left !== ax || mapAvatar.style.top !== ay) {
          mapAvatar.className = 'map-avatar moving';
          if (root.setTimeout) root.setTimeout(function () { mapAvatar.className = 'map-avatar'; }, 520);
        }
        mapAvatar.style.left = ax; mapAvatar.style.top = ay;
      }
    }
    // W-A 地点详情弹窗：场景图(LOC_BG)+分区+可干什么(actionsAt)+有谁出没(npc 出没表含此地的名字)。
    // 只读现成数据，零写 state、零抽样；「前往」钮才改 state.location（等价玩家自己移动）。
    function renderLocModal() {
      clear(locModal);
      if (!locModalId || phase !== 'plan') { locModal.className = 'loc-modal off'; return; }
      var loc = G.map.byId(locModalId);
      if (!loc) { locModalId = null; locModal.className = 'loc-modal off'; return; }
      locModal.className = 'loc-modal';
      var card = el('div', 'loc-card');
      var scene = el('div', 'loc-card-scene');
      scene.style.backgroundImage = "url('assets/img/bg/" + locVisual(locModalId).bg + ".png')";
      scene.appendChild(el('span', 'loc-card-name', loc.name));
      card.appendChild(scene);
      var body = el('div', 'loc-card-body');
      body.appendChild(el('p', 'loc-card-region',
        (loc.region || '校内') + ' · ' + (loc.campus === 'out' ? '校外' : '校内') +
        (loc.travelSegmentsFromDorm ? ' · 距宿舍往返约 ' + loc.travelSegmentsFromDorm + ' 段' : '')));
      var acts = G.map.actionsAt(loc, state).map(function (id) {
        var a = G.activities.byId(id); return a ? a.name : null;
      }).filter(Boolean);
      body.appendChild(el('p', 'loc-card-sec', '可以干什么'));
      body.appendChild(el('p', 'loc-card-list', acts.length ? acts.join('、') : '暂无专属活动（可路过歇脚）'));
      // intel 渲染契约（js/intel.js 头注）：出没表是隐藏真相，弹窗只许摊开「玩家已获得的信念」。
      // 旧实现遍历 npc.schedule 把真相全列出 ⇒ 「打听/堵人」失去意义（DEEP_RESEARCH 4.3 冲突#1）。
      // 现在只列 state.intel 里亲见(确定)/打听(传闻)过的条目；没有就给「还没有可靠消息」。
      var who = [], seenWho = {};
      (G.data.npcs || []).forEach(function (n) {
        (state.intel || []).forEach(function (e) {
          if (!e || e.kind !== 'npc_loc' || e.npc !== n.id || e.loc !== locModalId || e.expired) return;
          var key = n.id + '|' + e.day + '|' + e.slot + '|' + e.certainty;
          if (seenWho[key]) return;
          seenWho[key] = 1;
          who.push(n.name + ' · 周' + e.day + ' ' + (SLOT_CN[e.slot] || e.slot) +
            (e.certainty === 'confirmed' ? '（确定）' : '（传闻）'));
        });
      });
      body.appendChild(el('p', 'loc-card-sec', '有谁出没（只显示已知消息）'));
      body.appendChild(el('p', 'loc-card-list',
        who.length ? who.join('、') : '还没有可靠消息——多打听，或者亲自去碰碰运气'));
      var foot = el('div', 'loc-card-foot');
      var here = state.location === locModalId;
      if (here) foot.appendChild(el('span', 'loc-card-here', '你已在此'));
      else {
        var reach = G.map.isReachable(state, locModalId, slotName());
        var go = btn('loc-card-go', reach ? '前往这里' : '此时段去不了', function () {
          arriveAt(locModalId);
        });
        if (!reach) go.disabled = true;
        foot.appendChild(go);
      }
      foot.appendChild(btn('loc-card-close', '关闭', function () { openOverlay(null); render(); }));
      body.appendChild(foot);
      card.appendChild(body);
      locModal.appendChild(card);
    }
    // V2c 下一步建议（用户 2026-10-13 指令：有固定事→推荐去干，没安排→推荐探索，别当无头苍蝇）。
    // 纯呈现层：只读 schedule/appointments/state 现成数据，零写 state、零抽样；建议是「提示 +
    // 可选一键动作」，玩家仍可自由行动（护玩家自主）。动作钮等价于玩家自己点地图/选行动。
    // P3j-W0：课程→教室地点 id（确定性派生，非 rng）。room 是自由文本、非地图 id，
    // 故按硬度/类别/体育特判落到 teach_lab/teach_old/teach_new/field，让「去教室」有个去处。
    function courseLoc(co) {
      if (!co) return 'teach_new';
      if (co.category === 'lab' || co.hardness === 'lab') return 'teach_lab';
      if (co.id === 'pe') return 'field';
      if (co.category === 'free' || co.hardness === 'soft') return 'teach_old';
      return 'teach_new';
    }
    function adviceNode() {
      var slot = slotName();
      var co = G.schedule.courseAt(state, state.day, slot);
      var appt = null;
      (state.appointments || []).forEach(function (a) {
        if (a.status === 'pending' && a.week === state.week && a.day === state.day && a.slot === slot) appt = a;
      });
      var wrap = el('div', 'advice'), tag, text, go = null;
      if (co) {
        // P3j-W0：上课改手动出勤——给「去教室」钮（与赴约一致），推进不再自动移动（留翘课自主）。
        var cl = courseLoc(co), lc = G.map.byId(cl);
        tag = '去上课';
        text = '现在《' + co.name + '》@' + (co.room || (lc ? lc.name : '教室')) +
          ' · 点「去教室」出勤；直接推进＝留在原地（翘课）';
        go = { label: '去教室', loc: cl };
      } else if (appt) {
        var nm = null; (G.data.npcs || []).forEach(function (n) { if (n.id === appt.npc) nm = n; });
        var lc = G.map.byId(appt.loc);
        tag = '去赴约';
        text = (nm ? nm.name : '有人') + ' 约你在' + (lc ? lc.name : appt.loc) + ' · 这段别空过';
        go = { label: '去' + (lc ? lc.name : '赴约地点'), loc: appt.loc };
      } else if (slot === 'evening_class') {
        tag = '晚上活动';
        text = '晚上正是活动高峰 · 去社团、找朋友聊聊，或找个地方自习';
      } else if (slot === 'golden') {
        tag = '回寝休息';
        text = '夜深了 · 回宿舍休息能恢复精力';
        go = { label: '回宿舍', loc: 'dorm' };
      } else {
        tag = '自由安排';
        text = '这节没课 · 去地图找地点看看情报、自习/打工/找人聊聊，或直接推进';
      }
      wrap.appendChild(el('span', 'advice-tag', tag));
      wrap.appendChild(el('span', 'advice-text', text));
      if (go) wrap.appendChild(btn('advice-go', go.label, function () {
        arriveAt(go.loc);
      }));
      return wrap;
    }
    // ---- UX 波：今日提醒卡（主屏只读摘要）----
    // 信息源全是现成纯查询：courseAt / state.appointments / exams.inWindow / case.progress。
    // 零写 state、零 rng；旧 vm 装载面缺 exams/case 时走存在性守卫（缺什么就少一行）。
    // 当前段是课时 render() 走 renderClass（不调 renderActs），故两张 plan 面都挂本卡，
    // 「本节有课」分支才有可见落点。
    function todayRow(tag, text) {
      var row = el('div', 'today-row');
      if (tag) row.appendChild(el('span', 'today-tag', tag));
      row.appendChild(el('span', 'today-text', text));
      return row;
    }
    function todayCardNode() {
      var card = el('div', 'today-card');
      card.appendChild(el('h3', 'today-title', '今日提醒'));
      var rows = [];
      // 1) 今天剩余课次：当前段若就是课，单独点名；之后最多列 3 条（超出补 …）。
      var upcoming = [];
      if (G.schedule && G.schedule.courseAt) {
        G.clock.SLOTS.forEach(function (sl, i) {
          if (i < state.slot) return;                  // 已过的段不再预告
          var co = G.schedule.courseAt(state, state.day, sl);
          if (co) upcoming.push({ slot: sl, name: co.name });
        });
      }
      if (upcoming.length && upcoming[0].slot === slotName()) {
        rows.push({ tag: '本节有课：', text: upcoming[0].name });
        upcoming = upcoming.slice(1);
      }
      for (var i = 0; i < upcoming.length && i < 3; i++) {
        rows.push({ tag: '课：',
          text: upcoming[i].name + ' · ' + (SLOT_CN[upcoming[i].slot] || upcoming[i].slot) +
            (i === 2 && upcoming.length > 3 ? ' …' : '') });
      }
      // 2) 今天的待赴约（data 序，最多 2 条）。
      (state.appointments || []).filter(function (a) {
        return a && a.status === 'pending' && a.week === state.week && a.day === state.day;
      }).slice(0, 2).forEach(function (a) {
        var lc = (G.map && G.map.byId) ? G.map.byId(a.loc) : null;
        rows.push({ tag: '约：',
          text: (NPC_NAME[a.npc] || a.npc) + ' · ' + (lc ? lc.name : a.loc) + ' · ' +
            (SLOT_CN[a.slot] || a.slot) });
      });
      // 3) 考试周。4) 案件证据已够且尚未收束（指认入口在手机线索页）。
      if (G.exams && G.exams.inWindow && G.exams.inWindow(state.week))
        rows.push({ tag: '考：', text: '本周是考试周，注意复习' });
      if (G.case && G.case.progress) {
        var prog = G.case.progress(state);
        if (prog && prog.canAccuse && prog.canAccuse.length && !prog.verdict)
          rows.push({ tag: '线索：', text: '证据够了，可以去手机线索页指认' });
      }
      if (!rows.length) card.appendChild(el('p', 'today-empty', '今天没有硬安排'));
      else rows.forEach(function (r) { card.appendChild(todayRow(r.tag, r.text)); });
      // 每周动态小目标（纯只读、零 rng）：提供中短期达成感
      var wkHist = (state.history || []).filter(function (h) { return h.w === state.week; });
      var studyCnt = wkHist.filter(function (h) { return h.category === 'class' || h.category === 'study'; }).length;
      var actCnt = wkHist.filter(function (h) { return !!h.activityId; }).length;
      var placesCnt = Object.keys(state.placesSeen || {}).length;
      var placeGoal = Math.min(20, 2 + state.week);
      var maxPrep = 0;
      (state.courses || []).forEach(function (cid) {
        var p = (G.exams && G.exams.prepPct) ? G.exams.prepPct(state, cid) : 0;
        if (p > maxPrep) maxPrep = p;
      });
      var goalPool = [
        { label: '本周学习/上课', cur: Math.min(4, studyCnt), target: 4 },
        { label: '本周校园行动', cur: Math.min(3, actCnt), target: 3 },
        { label: '探索校园地点', cur: Math.min(placeGoal, placesCnt), target: placeGoal },
        { label: '任一课复习达标', cur: Math.min(60, maxPrep), target: 60 }
      ];
      var gi = ((state.week || 1) + ((state.seed || 0) % 4)) % 4;
      var picks = [goalPool[gi], goalPool[(gi + 1) % 4]];
      var gBox = el('div', 'today-goals');
      picks.forEach(function (g) {
        var done = g.cur >= g.target;
        gBox.appendChild(el('span', 'today-goal' + (done ? ' done' : ''),
          g.label + ' ' + g.cur + '/' + g.target + (done ? ' [达成]' : '')));
      });
      card.appendChild(gBox);
      return card;
    }
    function renderActs(appendMode) {
      if (!appendMode) {
        clear(panelActs);
        panelActs.appendChild(todayCardNode());
        panelActs.appendChild(adviceNode());
      }
      var loc = G.map.byId(state.location);
      var hint = '当前地点：' + (loc ? loc.name : state.location);
      if (loc && loc.travelSegmentsFromDorm) {
        hint += '（往返约 ' + loc.travelSegmentsFromDorm + ' 段，暂不扣）';
      }
      panelActs.appendChild(el('p', 'hint', hint));
      var ids = G.map.actionsAt(loc, state), any = false;
      ids.forEach(function (id) {
        var a = G.activities.byId(id);
        if (!a || a.slotType.indexOf(slotName()) < 0 ||
            !G.map.isReachable(state, a.location, slotName())) return;
        var affErr = G.activities.affordReason ? G.activities.affordReason(state, a) : '';
        if (state.pendingAction === id && affErr) {
          state.pendingAction = null;
          if (id !== 'study' && id !== 'review') state.pendingTarget = null;
        }
        any = true;
        var b = btn('act' + (state.pendingAction === id ? ' picked' : ''),
          a.name, function () {
            state.pendingAction = (state.pendingAction === id ? null : id);
            if (id !== 'study' && id !== 'review') state.pendingTarget = null;
            render();
          });
        if (affErr) b.disabled = true;
        // U4 数值可见：行动钮副标消耗/收益（读 activities.js 现成 cost/income 字段，零新数据）
        // UX 波：疲劳徽标补位——fatigueWeek 正值=积累（+N疲劳），负值=恢复（−N疲劳），
        // 与 energy/money 同一符号口径；三者皆零则整串不挂。
        var parts = [];
        if (a.cost && a.cost.energy) parts.push((a.cost.energy < 0 ? '+' : '−') + Math.abs(a.cost.energy) + '精力');
        var netMoney = (a.income || 0) - ((a.cost && a.cost.money) || 0);
        if (netMoney) parts.push((netMoney > 0 ? '+' : '−') + Math.abs(netMoney) + '元');
        if (a.fatigueWeek) parts.push((a.fatigueWeek > 0 ? '+' : '−') + Math.abs(a.fatigueWeek) + '疲劳');
        if (affErr === 'energy') parts.push('精力不足');
        else if (affErr === 'money') parts.push('余额不足');
        if (parts.length) b.appendChild(el('span', 'act-cost', '（' + parts.join(' ') + '）'));
        panelActs.appendChild(b);
      });
      if (!any) panelActs.appendChild(el('p', 'hint', '该地点此段暂无可用行动——可直接推进，空着也是活。'));
    }
    // V2 独立课表视图（仿手机课表 app：星期列 × 时段行 × 彩色块 课名@教室）。只读
    // G.schedule.courseAt + state.day/slotName，零写 state、零抽样；周末恒空列如实呈现
    // 「周末不排课」，当前段高亮。浮层开关 tableOpen 落 mount 域（同 catFilter/enrollSearch）。
    function renderTimetable() {
      clear(tableOverlay);
      if (!tableOpen || phase === 'enroll') { tableOverlay.className = 'timetable off'; return; }
      tableOverlay.className = 'timetable';
      var head = el('div', 'tt-head');
      head.appendChild(el('h2', 'tt-title', '我的课表'));
      head.appendChild(btn('tt-close', '关闭', function () { openOverlay(null); render(); }));
      tableOverlay.appendChild(head);
      var grid = el('div', 'tt-grid');
      grid.appendChild(el('div', 'tt-corner', '节次'));
      for (var d = 1; d <= 7; d++)
        grid.appendChild(el('div', 'tt-day' + (d === state.day ? ' today' : ''), dayCn(d)));
      G.clock.SLOTS.forEach(function (slot) {
        grid.appendChild(el('div', 'tt-slot', SLOT_CN[slot] || slot));
        for (var day = 1; day <= 7; day++) {
          var cell = el('div', 'tt-cell' + (day === state.day && slot === slotName() ? ' now' : ''));
          var co = G.schedule.courseAt(state, day, slot);
          if (co) cell.appendChild(el('div', 'tt-block cat-' + CAT_COLOR(co),
            co.name + '@' + (co.room || '待定')));
          grid.appendChild(cell);
        }
      });
      tableOverlay.appendChild(grid);
      var n = G.schedule.weeklyClassSlots(state);
      tableOverlay.appendChild(el('p', 'tt-note', n ?
        '共 ' + n + ' 节固定课次 · 周末不排课。' :
        '本学期暂无固定课次（多为以考试为中心的线上课）。'));
    }
    // W-E 笔记本：把收集到的情报（state.intel 信念条目）按人物归纳成可读笔记。只读，零写 state。
    // 空态引导玩家去探索；「亲见/传闻」对应 confirmed/suspected（§7.7 可信度两档）。
    function renderNotebook() {
      clear(noteOverlay);
      if (!noteOpen) { noteOverlay.className = 'notebook off'; return; }
      noteOverlay.className = 'notebook';
      var head = el('div', 'nb-head');
      head.appendChild(el('h2', 'nb-title', '笔记本'));
      head.appendChild(btn('nb-close', '关闭', function () { openOverlay(null); render(); }));
      noteOverlay.appendChild(head);
      var live = (state.intel || []).filter(function (e) { return !e.expired; });
      if (!live.length) {
        noteOverlay.appendChild(el('p', 'nb-empty',
          '还没有记录。去校园各处走动、和人碰面、听传闻，打听到的情报会自动记在这里。'));
        return;
      }
      function npcName(id) { var out = id; (G.data.npcs || []).forEach(function (n) { if (n.id === id) out = n.name; }); return out; }
      var byNpc = {};
      live.forEach(function (e) { var k = e.npc || '_'; (byNpc[k] = byNpc[k] || []).push(e); });
      Object.keys(byNpc).forEach(function (npcId) {
        var sec = el('div', 'nb-sec');
        sec.appendChild(el('h3', 'nb-npc', npcId === '_' ? '杂记' : npcName(npcId)));
        byNpc[npcId].sort(function (a, b) {
          return (a.day - b.day) || (G.clock.SLOTS.indexOf(a.slot) - G.clock.SLOTS.indexOf(b.slot));
        }).forEach(function (e) {
          var loc = G.map.byId(e.loc);
          sec.appendChild(el('p', 'nb-line', dayCn(e.day) + ' · ' + (SLOT_CN[e.slot] || e.slot) +
            ' · ' + (loc ? loc.name : e.loc) + ' · ' + (e.certainty === 'confirmed' ? '亲见' : '传闻')));
        });
        noteOverlay.appendChild(sec);
      });
    }
    // polish-loop 技能树浮层（仿手机 App 的「成长/天赋」页）：四条线分组 × 节点卡。
    // 只读 G.data.skills + G.skills.canTake；唯一的写点是玩家显式点「修习」→ G.skills.take
    // （那是玩家动作，同「前往这里」arriveAt 写 state.location 一个量级），渲染本身零写 state、
    // 零碰 rngCounter ⇒ 同种子复放逐字节不变。
    // 门槛**判定**单源归 G.skills.canTake（其内走 G.rules.evalWhen）；本层只把 req 的比较符
    // 字符串与不满足的 reason 换成中文文案，不参与任何裁决。data/skills.js 的 req 只允许
    // rules.evalWhen 认得的 when 子集，由 tests/skills.test.js 的字段白名单钉守。
    var SK_MOD_CN = { energyCap: '精力上限', energy: '过夜恢复', prepBonus: '卷面加成' };
    // js/rules.js 的 attrs 不满足 reason 形如 'attrs.academic=2 !>=5'；技能浮层是给玩家看的，
    // 故就地把它译回中文（判据仍归引擎，本函数只做文案换皮，认不得的一律原样透出——
    // 同 P3e-D4 结算浮条「就地读 t 字符串上色」的既有形制，不参与任何裁决）。
    function skWhyCn(r) {
      var m = /^attrs\.(\w+)=(-?[\d.]+) !(>=|<=|<|>|==)(-?[\d.]+)$/.exec(r);
      if (!m) return r;
      var op = m[3].replace('>=', '≥').replace('<=', '≤');
      return '需' + (DIM_CN[m[1]] || m[1]) + op + m[4] + '，现在 ' + m[2];
    }
    function skReqCn(req) {
      var out = [];
      if (req && req.attrs) Object.keys(req.attrs).forEach(function (k) {
        var m = /^(>=|<=|<|>|==)(-?\d+)$/.exec(req.attrs[k]);
        out.push((DIM_CN[k] || k) + (m ? m[1].replace('>=', '≥').replace('<=', '≤') : '') +
          (m ? m[2] : req.attrs[k]));
      });
      return out.length ? out.join(' · ') : '无门槛';
    }
    function renderSkills() {
      clear(skillOverlay);
      if (!skillOpen) { skillOverlay.className = 'skill-tree off'; return; }
      skillOverlay.className = 'skill-tree';
      var data = G.data.skills || { lines: [], nodes: [] };
      var sk = state.skills || { points: 0, taken: {} };
      var head = el('div', 'sk-head');
      head.appendChild(el('h2', 'sk-title', '技能树'));
      head.appendChild(el('p', 'sk-points', '技能点 ' + sk.points +
        '（每周结算按「本周有成长的属性维度数」发放，最多 5 点）'));
      head.appendChild(btn('sk-close', '关闭', function () { openOverlay(null); render(); }));
      skillOverlay.appendChild(head);
      data.lines.forEach(function (line) {
        var sec = el('div', 'sk-line');
        sec.appendChild(el('h3', 'sk-line-name', line.name));
        sec.appendChild(el('p', 'sk-line-note', line.note));
        data.nodes.filter(function (n) { return n.line === line.id; })
          .sort(function (a, b) { return a.tier - b.tier; })
          .forEach(function (n) { sec.appendChild(skNodeCard(n, sk)); });
        skillOverlay.appendChild(sec);
      });
    }
    function skNodeCard(n, sk) {
      var card = el('div', 'sk-node card' + (sk.taken[n.id] ? ' taken' : ''));
      card.appendChild(el('h4', 'sk-node-name', n.name));
      card.appendChild(el('p', 'sk-node-note', n.note));
      card.appendChild(el('p', 'sk-node-cost', '花费 ' + n.cost + ' 点 · ' + skReqCn(n.req)));
      var gain = [];
      if (n.mods) Object.keys(n.mods).forEach(function (k) {
        if (typeof n.mods[k] !== 'number') return;
        gain.push((SK_MOD_CN[k] || k) + ' +' + n.mods[k]);
      });
      (n.unlockActions || []).forEach(function (id) {
        var a = G.activities.byId(id);
        gain.push('随处可做「' + (a ? a.name : id) + '」');
      });
      if (gain.length) card.appendChild(el('p', 'sk-node-gain', gain.join(' · ')));
      if (sk.taken[n.id]) { card.appendChild(el('p', 'sk-node-done', '已修习')); return card; }
      var gate = G.skills ? G.skills.canTake(state, n.id) : { ok: false, reasons: ['技能系统未就绪'] };
      if (!gate.ok) {
        card.appendChild(el('p', 'sk-node-why',
          gate.reasons.map(skWhyCn).join(' · ') || '暂不可修习'));
      }
      var b = btn('sk-take', '修习', function () {
        if (!G.skills || !G.skills.take(state, n.id)) return;
        render();
      });
      b.disabled = !gate.ok;          // 不满足即禁用（假 DOM 点 disabled 钮会抛，tests 有钉）
      card.appendChild(b);
      return card;
    }
    // P3d 单页选课（用户 2026-10-13 指令 #5：D1 三步向导废止）——一屏=周网格（周一~周
    // 五）+类别过滤+课程行（课名/学分/热度/课次+投豆输入框）+总额与学分窗校验行+唯一
    // 确认闸。保底课不进列表只进网格；投豆**硬上限=事前钳制**（单门 BEAN_BET_MAX 与总额
    // BEANS_TOTAL 取小，超出直接截到可投余量，不再走「先超再整单拒」）；学分窗出窗仍只
    // 警示不断路（B1 勘注①：抽签落选可收缩学分，重试收敛是活路径，确认钮不预禁用）。
    // 铁律不破：category 分组判据唯一来源 = data/courses.js 字段；pool() 引擎缓存进
    // state.enrollPool 重渲染零额外抽样；裁决语义仍归 enrollment.settle。
    var CAT_COLOR = function (co) { return co.required ? 'req' : co.category; };
    function poolNow() { return G.enrollment.pool(state); }
    function betOf(id) { return bets[id] || 0; }
    function betSum() {
      return poolNow().reduce(function (n, id) { return n + betOf(id); }, 0);
    }
    function reqCreditSum() {
      return G.enrollment.requiredCourses().reduce(function (n, c) { return n + c.credits; }, 0);
    }
    function betCredits() {   // 暂定学分 = 保底 + Σ(投注>0 条目学分)
      return poolNow().reduce(function (n, id) {
        return n + (betOf(id) > 0 ? G.enrollment.courseById(id).credits : 0);
      }, reqCreditSum());
    }
    function betCap(id) {   // 硬上限：min(单门上限, 总额 − 他门已投)
      return Math.max(0, Math.min(cfg.BEAN_BET_MAX, cfg.BEANS_TOTAL - (betSum() - betOf(id))));
    }
    function applyBet(id, v) {
      // W1 修复环（审后核对点 1）：同组清零移到钳制**之前**——换投互斥班次（cs↔csadv、
      // ds_w↔ds_l）时他门豆先回池，本门按新余量钳，不再「60 换 60 只得 40」。
      v = Math.round(Number(v) || 0);
      conflictMsg = '';   // V2c：每次投注重算撞时段提示
      var g = G.enrollment.courseById(id).group;
      if (v > 0 && g) poolNow().forEach(function (other) {
        if (other !== id && G.enrollment.courseById(other).group === g && bets[other])
          bets[other] = 0;
      });
      // V2b/V2c 一时段一课（用户 2026-10-13 指令）：清除与之同 (day,slot) 的他课投注，
      // 并显式点名哪两门撞在同一时段（不再纯静默退豆）；settle 冲突闸为引擎侧防御。
      if (v > 0) {
        var displaced = null;
        poolNow().forEach(function (other) {
          if (other !== id && bets[other] && G.enrollment.timeConflicts(id, other)) {
            if (!displaced) displaced = other;
            bets[other] = 0;
          }
        });
        if (displaced) conflictMsg = '《' + G.enrollment.courseById(id).name + '》和《' +
          G.enrollment.courseById(displaced).name + '》' + sharedTimeCn(id, displaced) +
          '，一时段只能选一门——已退回《' + G.enrollment.courseById(displaced).name + '》的豆';
      }
      v = Math.max(0, Math.min(betCap(id), v));
      bets[id] = v;                             // enrollErr 清空时机沿用现行（仅确认成功撤带）
    }
    // 两门课共同 (day,slot) 的中文段名（撞时段提示用；slot 键无连字符，末个 '-' 即分隔）。
    function sharedTimeCn(a, b) {
      var kb = {}; G.enrollment.meetsKeys(b).forEach(function (k) { kb[k] = 1; });
      var hit = null;
      G.enrollment.meetsKeys(a).forEach(function (k) { if (!hit && kb[k]) hit = k; });
      if (!hit) return '同一时段';
      var i = hit.lastIndexOf('-');
      return '都在' + dayCn(+hit.slice(0, i)) + (SLOT_CN[hit.slice(i + 1)] || hit.slice(i + 1));
    }
    // 周网格 5 列×4 段（P3d：周末不排课，周一~周五；slot-major 行序）；extraIds=暂定
    // 投注课叠格标「·暂」；无固定排段课程（water/mil 等）不画格，脚注如实说明。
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
          // 撞格如实告警（现数据全占满恰不触发；课程表演进时保底格不得静默消失）
          if (prev && prev.required && prev.id !== c.id)
            devWarns.push('周网格撞格：' + c.name + ' 覆盖保底课 ' + prev.name +
              '（' + m.day + '-' + m.slot + '）');
          byCell[m.day + '-' + m.slot] = c;
        });
      });
      G.clock.SLOTS.forEach(function (slot) {
        for (var day = 1; day <= 5; day++) {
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
    function meetsCnOf(co) {   // 卡面课次中文表（P3d：周末迁课后恒周一~周五）
      var ms = (co.meets || []).map(function (m) {
        return dayCn(m.day) + (SLOT_CN[m.slot] || m.slot);
      });
      return ms.length ? ms.join('、') : '课次灵活';
    }
    var enrollHead = null, enrollSearchInp = null, enrollFilterBtns = [], enrollBody = null;
    function ensureEnrollShell() {
      if (enrollHead) return;
      enrollHead = el('div', 'enroll-head');
      enrollHead.appendChild(el('p', 'hint', '开局抢课：总额 ' + cfg.BEANS_TOTAL +
        ' 豆、单门上限 ' + cfg.BEAN_BET_MAX + '，学分窗 ' + cfg.CREDITS_WINDOW[0] + '–' +
        cfg.CREDITS_WINDOW[1] + '。周末不排课。'));
      // V1 教务式工具栏：课程名搜索框 + 类别筛选（常驻头部，过滤时局部更新 enrollBody 不失焦）
      var bar = el('div', 'enroll-toolbar');
      enrollSearchInp = el('input', 'enroll-search');
      enrollSearchInp.type = 'text'; enrollSearchInp.placeholder = '搜索课程名';
      enrollSearchInp.addEventListener('input', function () { enrollSearch = enrollSearchInp.value || ''; renderEnrollBody(); });
      enrollSearchInp.addEventListener('change', function () { enrollSearch = enrollSearchInp.value || ''; renderEnrollBody(); });
      bar.appendChild(enrollSearchInp);
      enrollFilterBtns = [];
      [['', '全部'], ['major', CAT_CN.major], ['lab', CAT_CN.lab], ['free', CAT_CN.free]]
        .forEach(function (t) {
          var fb = btn('filter', t[1], function () { catFilter = t[0] || null; renderEnroll(); });
          enrollFilterBtns.push({ key: t[0] || null, node: fb });
          bar.appendChild(fb);
        });
      enrollHead.appendChild(bar);
      enrollBody = el('div', 'enroll-body');
    }
    function renderEnrollBody() {
      if (!enrollBody) return;
      clear(enrollBody);
      if (conflictMsg) enrollBody.appendChild(el('p', 'enroll-conflict', conflictMsg));
      var pickedIds = poolNow().filter(function (id) { return betOf(id) > 0; });
      enrollBody.appendChild(buildWeekGrid(pickedIds));
      enrollBody.appendChild(el('p', 'enroll-note', '无固定排段的课以考试为中心；' +
        '教务保底课只进网格不进列表。'));
      function cell(cls, text) { return el('span', 'enroll-cell ' + cls, text); }
      function courseRow(id) {
        var co = G.enrollment.courseById(id);
        var row = el('div', 'enroll-row cat-' + CAT_COLOR(co));
        row.appendChild(cell('c-name', co.name));
        row.appendChild(cell('c-credit', co.credits));
        row.appendChild(cell('c-pop', POP_CN[co.popularity]));
        row.appendChild(cell('c-teacher', co.teacher || '—'));
        row.appendChild(cell('c-time', meetsCnOf(co)));
        row.appendChild(cell('c-room', co.room || '—'));
        var inp = el('input', 'enroll-bet-input');
        inp.type = 'number'; inp.min = '0'; inp.max = String(betCap(id));
        inp.value = String(betOf(id));
        var betSpan = el('span', 'enroll-bet', '投豆·' + co.name + '：' + betOf(id));
        inp.addEventListener('input', function () {
          var v = Math.max(0, Math.min(betCap(id), Math.round(Number(inp.value) || 0)));
          betSpan.textContent = '投豆·' + co.name + '：' + v;
          var live = 0;
          poolNow().forEach(function (other) { live += other === id ? v : betOf(other); });
          totalNode.textContent = '已投 ' + live + '/' + cfg.BEANS_TOTAL +
            '（余 ' + (cfg.BEANS_TOTAL - live) + '）';
        });
        inp.addEventListener('change', function () { applyBet(id, Number(inp.value)); render(); });
        row.appendChild(inp);
        row.appendChild(betSpan);
        return row;
      }
      // 表头（教务列序）
      var thead = el('div', 'enroll-thead');
      [['c-name', '课程'], ['c-credit', '学分'], ['c-pop', '热度'], ['c-teacher', '教师'],
       ['c-time', '上课时间'], ['c-room', '教室'], ['c-bet', '意愿值']]
        .forEach(function (h) { thead.appendChild(cell(h[0], h[1])); });
      enrollBody.appendChild(thead);
      var totalNode = el('p', 'enroll-total');
      var verifyNode = el('p', 'enroll-verify');
      var kw = enrollSearch.trim();
      var byCat = { major: [], lab: [], free: [] };
      poolNow().forEach(function (id) {
        var co = G.enrollment.courseById(id);
        byCat[categoryOf(co, function (msg) { devWarns.push(msg); })].push(id);
      });
      var groups = [{ cat: 'major', name: CAT_CN.major, items: byCat.major },
                    { cat: 'lab', name: CAT_CN.lab, items: byCat.lab },
                    { cat: 'free', name: CAT_CN.free, items: byCat.free }];
      if (catFilter) groups = groups.filter(function (grp) { return grp.cat === catFilter; });
      if (kw) groups.forEach(function (grp) {
        grp.items = grp.items.filter(function (id) {
          return G.enrollment.courseById(id).name.indexOf(kw) >= 0; });
      });
      groups.forEach(function (grp) {
        if (!grp.items.length) return;
        var invested = grp.items.reduce(function (n, id) { return n + betOf(id); }, 0);
        enrollBody.appendChild(btn('enroll-group',
          grp.name + '（' + grp.items.length + ' 条·已投 ' + invested + ' 豆）', function () {
            drawers[grp.name] = drawers[grp.name] === false;
            renderEnrollBody();
          }));
        if (drawers[grp.name] === false) return;
        grp.items.forEach(function (id) { enrollBody.appendChild(courseRow(id)); });
      });
      var cr = betCredits(), lo = cfg.CREDITS_WINDOW[0], hi = cfg.CREDITS_WINDOW[1];
      var okC = cr >= lo && cr <= hi;
      // 文案口径（D1 修复环 Major-1 沿袭）：暂定值是「全中签」上界，出窗只报风险不断死路
      // ——引擎抽签落选可收缩学分，确认钮不预禁用（B1 勘注①）。
      verifyNode.className = 'enroll-verify' + (okC ? ' ok' : ' bad');
      verifyNode.textContent = '总学分（暂含投注 ' + pickedIds.length + ' 门）' + cr +
        ' / 窗 ' + lo + '-' + hi +
        (okC ? ' · 在窗内' : ' · 按全中签估算出窗——落选可收缩学分，可改注或直接重试抽签');
      totalNode.textContent = '已投 ' + betSum() + '/' + cfg.BEANS_TOTAL +
        '（余 ' + (cfg.BEANS_TOTAL - betSum()) + '）';
      enrollBody.appendChild(verifyNode);
      enrollBody.appendChild(totalNode);
      enrollBody.appendChild(btn('enroll-confirm', '确认选课', function () { doConfirm(); }));
      // enroll-err：拒绝原因同屏 class='enroll-err'（只认 enrollErr，非空即渲染）
      if (enrollErr) enrollBody.appendChild(el('p', 'enroll-err', enrollErr));
    }
    function renderEnroll() {
      ensureEnrollShell();
      if (enrollHead.parent !== panelActs && enrollHead.parentNode !== panelActs) {
        clear(panelActs);
        panelActs.appendChild(enrollHead);
        panelActs.appendChild(enrollBody);
      }
      if (enrollSearchInp.value !== enrollSearch) enrollSearchInp.value = enrollSearch;
      enrollFilterBtns.forEach(function (fb) {
        fb.node.className = 'filter' + (catFilter === fb.key ? ' picked' : '');
      });
      // 数据契约告警全量自净（D1 修复环口径沿袭：每轮 render 头清空、此处重灌）
      poolNow().forEach(function (id) {
        categoryOf(G.enrollment.courseById(id), function (msg) { devWarns.push(msg); });
      });
      renderEnrollBody();
    }
    // D-P3a-6：复习目标课 chip。文案英文键属"课程 id 即契约"豁免面——chip 以 id 定位，
    // 课程名已在选课/课表面汉化呈现。
    function renderTargets() {
      var a = state.pendingAction;
      if (a !== 'study' && a !== 'review') return;
      var row = el('div', 'targets');
      row.appendChild(el('span', 'hint', '目标课：'));
      (state.courses || []).forEach(function (id) {
        var co = G.enrollment && G.enrollment.courseById ? G.enrollment.courseById(id) : null;
        var label = (co && co.name) || id;
        row.appendChild(btn('target-chip' + (state.pendingTarget === id ? ' picked' : ''),
          label, function () {
            state.pendingTarget = (state.pendingTarget === id ? null : id);
            render();
          }));
      });
      panelActs.appendChild(row);
    }
    function renderClass() {
      clear(panelActs);
      panelActs.appendChild(todayCardNode());
      panelActs.appendChild(adviceNode());
      var co = G.schedule.courseAt(state, state.day, slotName());
      var rcText = co ? ({ high: '高', mid: '中', low: '低' }[co.rollcallTendency] || '中') : '';
      panelActs.appendChild(el('p', 'class-note',
        co ? (state.pendingSkip
          ? '已决定翘掉《' + co.name + '》（点名风险：' + rcText + '）——可自选下方行动或直接推进。'
          : '本段有课：《' + co.name + '》@' + (co.room || '教室') + '（点名风险：' + rcText + '）。')
        : '上课段。'));
      var skipBtn = btn('skip-class' + (state.pendingSkip ? ' picked' : ''),
        state.pendingSkip ? '取消翘课（回去上课）' : '翘课（自由活动）',
        function () {
          state.pendingSkip = !state.pendingSkip;
          if (!state.pendingSkip) { state.pendingAction = null; state.pendingTarget = null; }
          render();
        });
      panelActs.appendChild(skipBtn);
      if (state.pendingSkip) renderActs(true);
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
      // W6 结局逐行入场：每行 60ms 阶梯（最多 8 档，第 9 行起同拍）；关键帧只动 opacity/transform。
      (ed.lines || []).forEach(function (t, i) {
        var ln = el('p', 'end-line ending-line', t);
        ln.style.animationDelay = (Math.min(i, 8) * 60) + 'ms';
        panelActs.appendChild(ln);
      });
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
    function tryLoadSave(loadFn) {
      var s = loadFn ? loadFn() : (G.save && G.save.load());
      if (!s) {
        if (loadFn) return;   // 快读无快存：静默（按钮侧已禁用，兜底不报主档文案）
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
      sceneEv = null;                        // P3k-T5 修复：读档复位当前事件引用，currentNodeRead 不读上一场景遗留节点的已读态
      // P3k 终检 F（复审小修）：快进/自动的 mount 闭包态同栏复位——读档前按着的 Ctrl、
      // 挂着的 33ms 表与 900ms 自动表都不该跨读档边界续命（否则新档一进门就被拉飞/偷跑）。
      // 只清闭包变量与计时器句柄，零写 state；「自动」按钮文案由紧随的 render()→renderSettings 重新同步。
      skipHeld = false; autoOn = false; stopPacer(); stopAutoTimer();
      devEntries.length = 0;
      clear(boxChoices);
      resetCaseUi();   // W3：读档基线复位——装载既成线索不弹 toast、角标归零
      lastGradePhases = snapGradePhases(); lastNpcStages = snapNpcStages();
      milestoneReport = null; milestoneNotes = [];
      phase = state.ended ? 'ended' : ((state.enrolled || !G.enrollment) ? 'plan' : 'enroll');
      // D2 修复环（审查重要-2）：读档后相别可能与首挂补位时的不同——从未看过引导的老档
      // 玩家走「继续存档」时，首挂以裸局 enroll 相为准写了步 1，入 plan 后永久潜伏不 done。
      // 读盘尾部按新 phase 再 syncPhase 一次，把该洞闭合（tutStep 空/off/done 均不触碰）。
      if (TUT && tutStep != null) {
        var sn = G.tutorial.syncPhase(tutStep, phase);
        if (typeof sn === 'number') { tutStep = sn; G.tutorial.write(sn); }
        else { tutStep = null; G.tutorial.write(TUT.LS_DONE); }
      }
      // UX 波（二）：读档可能换 seed/周——计划闭包按新档重新回灌（只读本机存储），
      // 防上一局/上一 seed 的排程串到新档；选择器与提示同栏作废。
      planSlot = {}; planPickKey = null; planHint = '';
      loadPlanForWeek();
      render();
    }
    // W-F 测试跳转：直接改时钟游标（仅测流程用；跳过段不补算 history，是 dev 工具非玩法）。
    function devJump(w, d, s) {
      state.week = Math.max(1, Math.min(G.clock.WEEKS, Math.round(Number(w) || 1)));
      state.day = Math.max(1, Math.min(G.clock.DAYS, Math.round(Number(d) || 1)));
      state.slot = Math.max(0, Math.min(G.clock.SPP - 1, Math.round(Number(s) || 0)));
      state.ended = false; state.pendingAction = null; state.pendingTarget = null;
      if (phase === 'ended') phase = 'plan';
      render();
    }
    function renderDev() {
      clear(devBox);
      if (!devOpen) return;
      if (devMsg) { devBox.appendChild(el('div', 'dev-msg', devMsg)); devMsg = ''; }
      devWarns.forEach(function (w) { devBox.appendChild(el('div', 'dev-msg', w)); });
      // Task 9: dev 抽屉存/读档。G.save 缺席或无 localStorage 均软失败;
      // 读档原地清空再灌入——保持 Game.ui.state 引用同一对象(main/ui 闭包共享)。
      var saveRow = el('div', 'dev-row');
      saveRow.appendChild(btn('toggle-save', '存档', function () { G.save && G.save.save(state); }));
      saveRow.appendChild(btn('toggle-load', '读档', function () { tryLoadSave(); }));
      if (TUT) saveRow.appendChild(btn('tutorial-replay', 'dev 重看引导', function () { tutReplay(); }));
      devBox.appendChild(saveRow);
      // W-F 快速转跳进度通道（用户 2026-10-13 审计批指令：方便全流程测试）
      devBox.appendChild(el('div', 'dev-h', '测试跳转（直接改游标·跳过段不补算）'));
      var jumpRow = el('div', 'dev-row dev-jump');
      function numInput(cls, min, max, val) {
        var i = el('input', cls); i.type = 'number'; i.min = String(min); i.max = String(max);
        i.value = String(val); return i;
      }
      var jw = numInput('dev-jump-w', 1, G.clock.WEEKS, state.week);
      var jd = numInput('dev-jump-d', 1, G.clock.DAYS, state.day);
      var jslot = numInput('dev-jump-s', 0, G.clock.SPP - 1, state.slot);
      jumpRow.appendChild(el('span', 'dev-jump-lab', '周')); jumpRow.appendChild(jw);
      jumpRow.appendChild(el('span', 'dev-jump-lab', '日')); jumpRow.appendChild(jd);
      jumpRow.appendChild(el('span', 'dev-jump-lab', '段0-3')); jumpRow.appendChild(jslot);
      jumpRow.appendChild(btn('dev-jump-go', '跳转', function () { devJump(jw.value, jd.value, jslot.value); }));
      devBox.appendChild(jumpRow);
      var quickRow = el('div', 'dev-row dev-quick');
      quickRow.appendChild(btn('dev-jump-open', '开学', function () { devJump(1, 1, 0); }));
      quickRow.appendChild(btn('dev-jump-mid', '期中(第9周)', function () { devJump(9, 1, 0); }));
      quickRow.appendChild(btn('dev-jump-final', '期末(第18周)', function () { devJump(18, 1, 0); }));
      quickRow.appendChild(btn('dev-jump-end', '结课定局', function () { devJump(G.clock.WEEKS, G.clock.DAYS, G.clock.SPP - 1); }));
      devBox.appendChild(quickRow);
      // W-D 结算明细：分类汉化 + 类别类名上色 + 对齐（保持单行 _text，不破既有明细钉）
      devBox.appendChild(el('div', 'dev-h', '结算明细（最近 30 段）'));
      var CAT_DEV = { class: '上课', study: '自习', work: '打工', rest: '休息',
                      vacant: '空过', scene: '事件', ambient: '环境' };
      devEntries.slice(-30).reverse().forEach(function (log) {
        function fmt(n) { return (n > 0 ? '+' : '') + n; }
        var slotCn = SLOT_CN[log.slot] || log.slot;
        var catCn = CAT_DEV[log.category] || log.category;
        var line = el('div', 'dev-line cat-' + log.category,
          'W' + log.week + '·D' + log.day + '·' + slotCn + ' · ' + catCn +
          (log.activityId ? '(' + log.activityId + ')' : '') +
          ' · 钱' + fmt(log.deltas.money) + ' 精' + fmt(log.deltas.energy) +
          ' 疲' + fmt(log.deltas.fatigue) + ' 压' + fmt(log.deltas.stress));
        devBox.appendChild(line);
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
      // P3k-T6 自动钮回显：文案 + 激活类（styles/ui.css button.auto.on）。纯呈现，零写 state。
      // 「倍速」沿用上面的速度档（slow/mid/fast/off 决定逐字节奏），本钮只切「是否自动推进」。
      autoBtn.textContent = '自动：' + (autoOn ? '开' : '关');
      autoBtn.className = 'auto' + (autoOn ? ' on' : '');
    }

    // ---- P3c D2 引导呈现（B2 §3/§5）：遮罩挖孔（CSS 呼吸动画，不拦滚动、零布局位移）
    // + 对白式气泡 + 「点击任意处继续」；禁 <dialog>/alert 模态；一次制——看完/跳过永不再弹。
    // 步号只走 js/tutorial.js（localStorage 面），state/存档零接触。 ----
    // P3d W5b：重看引导=清记录回首启再按当前相补位（区别 off——玩家明确跳过不覆盖）。
    // mount 域函数声明提升，设置条装配处可前向引用。
    function tutReplay() {
      G.tutorial.reset();
      var rn = G.tutorial.syncPhase(1, phase);
      tutStep = (typeof rn === 'number') ? rn : null;
      if (typeof rn === 'number') G.tutorial.write(rn);
      render();
    }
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
    // P3k 终检二修（窄化 B）：「引导气泡真在场」的唯一判据——步存在且步相＝当前呈现相。
    // 这正是 renderTutorial 自己走显示分支的那个条件，抽成一个函数供三处共用（呈现 + tick
    // 顶闸 + 键盘调度器闸），杜绝「渲染与冻结各说各话」。为什么不能只看 tutStep 非空：
    // 相别不符＝潜伏步（如 plan 相按完步 6 落步 7 的 scene 锚点），renderTutorial 此时写
    // 'tutorial off'——玩家看不见气泡，也就没有「Esc 跳过」这条可见出口；若照旧冻结，
    // Space/skip/auto 全静默死掉，正是本 feature set 不许有的「按了没反应」缺陷面。
    // 纯读取：零写 state、零碰 rng；步号仍在 tutStep（不跳号、不落盘）。
    function tutVisible() {
      if (!TUT || tutStep == null) return false;
      var t = G.tutorial.step(tutStep);
      return !!(t && t.phase === phase);
    }
    function renderTutorial() {
      if (!TUT) return;
      if (tutHi) { tutHi.className = tutHi.className.replace(' tut-hi', ''); tutHi = null; }
      clear(tutBox);
      // 相别不符＝本步还没轮到（如 enroll 步 3 按完，步 4 等 plan 相开）：静默潜伏，不跳号。
      if (!tutVisible()) { tutBox.className = 'tutorial off'; return; }
      var t = G.tutorial.step(tutStep);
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

    // P3e-B2 相位差分（Issue 03 去 display:none 硬切）：lastPhase 只活在 mount 闭包域——
    // 呈现类不落 state、不入存档、不烧 rngCounter（复放面零扰动）。首挂 lastPhase===phase
    // 故不挂类；render() 头部每轮重设 panelScene/panelActs.className，x-fade 天然不跨轮残留。
    var lastPhase = phase;

    function render() {
      devWarns.length = 0;
      recordGalleryEnding();   // W5：本局结局入全局图鉴（幂等 localStorage，软失败、零写 state）
      syncCaseFeed();       // W3：线索到账差分（角标/ toast），纯呈现零写 state
      renderClueToast();    // 无 setTimeout 面此处挂一轮、下一轮 render 自清
      renderStatus(); renderTiers(); renderStatuses(); renderSettings(); renderTheme();
      renderKfHint();   // P3k-T6 快进/自动提示条挂/摘（排在 enroll 早退分支之前 ⇒ 各相一致）
      renderTimetable();   // V2 独立课表浮层（tableOpen 关或 enroll 相即自隐，零布局位移）
      renderLocModal();    // W-A 地点详情弹窗（locModalId 空或非 plan 相即自隐）
      renderNotebook();    // W-E 笔记本浮层（noteOpen 关即自隐）
      renderSkills();      // polish-loop 技能树浮层（skillOpen 关即自隐）
      renderSettingsSheet();   // P1 常驻设置页（settingsOpen 关即自隐）
      renderPhone();       // P3j-W3 睡前手机日结算浮层（phoneRecap 为 null 即自隐）
      // 地图随段换光（§12.5）：lit-<段> 类挂地图容器，CSS filter/遮罩实现，不重画底图
      var lit = ' lit-' + slotName();
      // P3e-D2（Issue 02）：暗角层只在 scene 相点亮，其余相（enroll/plan/ended）一律 off。
      // 必须落在 enroll 早退分支「之前」——该分支自带 return，放它后面 enroll 相就会残留
      // 上一屏的可见态。纯呈现类：不落 state、不入存档、不烧 rngCounter（复放面零扰动），
      // 与 B2 x-fade 的相位差分同形制。
      sceneVignette.className = 'stage-vignette' + (phase === 'scene' ? '' : ' off');
      // ---- 相位显隐区（整串 className 重设，五容器一次排干）----
      // P3e-final I-3（Issue 03 补全）：本区连同下面的相位差分一并**上移到 enroll 早退分支
      // 之前**——早退分支自此只灌内容、不再自设 className（旧形制把差分排在早退 return 之后，
      // 于是「切进 enroll 相」永远拿不到淡入类）。下面五条赋值与旧「enroll 分支 5 行 +
      // 非 enroll 5 行」逐字等价：enroll 相 planning=false ⇒ 地图 off、actions 不带 off、
      // scene/next-line 带 off，btnAdvance 旧早退支亦 off（故其 off 条件并集出 enroll）。
      // 纯呈现类：零写 state、零碰 rngCounter、零新抽样（复放面逐字节不变）。
      var planning = !state.ended && phase === 'plan';
      panelMap.className = 'map-grid' + (planning ? '' : ' off') + lit;
      // UX 波（二）：地图工具条只随地图出现在 plan 相；搜索/最近列表每轮随 mount 闭包重画。
      mapTools.className = 'map-tools' + (planning ? '' : ' off');
      renderMapTools();
      panelActs.className = 'actions' + (phase === 'scene' ? ' off' : '');
      panelScene.className = 'scene' + (phase === 'scene' ? '' : ' off');
      btnNextLine.className = 'next-line' + (phase === 'scene' ? '' : ' off');
      btnAdvance.className = 'advance' + (phase === 'scene' || phase === 'enroll' ? ' off' : '');
      // UX 波：批量推进行跟主推进钮同相显隐，并把终局也算进 off（ended 时主钮只剩禁用态，
      // 副钮没有理由留在屏上）。纯呈现类，零写 state、零 rng。
      advanceFast.className = 'advance-fast' +
        (phase === 'scene' || phase === 'enroll' || state.ended ? ' off' : '');
      if (phase !== 'scene') { clear(boxChoices); resetCue(); }   // render 头已重建 panelScene.className（丢 has-choices）
      // 审后重要#2：演出态单源复位——镜头类与「重播本句」钮的配音键都是场景内一次性态，
      // 一切离开 scene 相的路径（演完/读档/devJump/终局）都要过 render，故闸口只在此一处：
      // 跨相残留会出现「计划相点重播复出上一场景的音」这种幽灵配音。
      // P3e-B2（Issue 03）：相位「变化」的那一次给当相可见容器挂一次性淡入类。
      // 必须在上面整串 className 重设之后、任何内容渲染（含 enroll 早退分支）之前追加，
      // 否则会被重设洗掉；同相位（lastPhase 与 phase 相同）不加，故类只活一屏。
      if (phase !== lastPhase) {
        var host = (phase === 'scene') ? panelScene : panelActs;
        host.className = host.className.replace(' x-fade', '') + ' x-fade';
        // P3e-final I-3：host 集合补 .map-grid——地图只在 plan 相可见（故以 planning 为闸），
        // plan↔scene 来回切时它同样该淡入，Issue 03 不再留最后一块 display 硬切面。
        if (planning) panelMap.className = panelMap.className.replace(' x-fade', '') + ' x-fade';
        lastPhase = phase;
      }
      // P3e-final I-1（本波 D1 引入的回归修复）：上面相位显隐区把 panelScene.className 整串
      // 重设成 'scene'，renderChoices 挂的 has-choices 就此被洗掉——场景相里点 footer 常驻浮层钮
      // （笔记本/我的课表）走全量 render() 即触发，立绘不再让位、压回选项（styles/ui.css 的
      // 「.scene.has-choices .scene-portrait」契约失效）。此处按 renderChoices 同一判据复位：
      // 场景相 + 选项非空 ⇒ 补回该类。纯呈现类差分：零写 state、零碰 rngCounter、零新抽样，
      // 同种子复放逐字节不变；假 DOM 无 classList，仍走 className 字符串拼接。
      if (phase === 'scene' && boxChoices.children.length &&
          (' ' + panelScene.className + ' ').indexOf(' has-choices ') < 0)
        panelScene.className += ' has-choices';
      if (phase === 'enroll') {
        renderEnroll(); renderDev(); renderBacklog(); renderTutorial(); return;
      }
      if (state.ended) { renderEnded(); }
      else {
        // P3e-final I-7：ended 相的 renderEnded() 用 clear(panelScene) 摘走了 8 个舞台
        // 子节点；devJump/读档把 ended 置回 false 后，进 scene 渲染之前必须按首挂同一
        // 装配函数幂等回补，否则演空舞台（背景/台词层/名牌/「下一句」/立绘/选项槽全缺席）。
        ensureStage();
        renderMap();
        if (isClass()) renderClass(); else renderActs();
        renderTargets();
        if (settleFlash || settleTitle) {   // P3d/P3j-W2 结算卡：只活一屏（用户指令 #6「最后显示结算信息」）
          var fl = el('div', 'settle-flash');
          if (settleTitle) fl.appendChild(el('p', 'settle-title', settleTitle));   // P3j-W2「在<地点> · <行动>」
          // P3e-D4（Issue 12）：差分按符号上色——正差分（'+'）绿、负差分（'−'，
          // sgn 用的是 U+2212 数学减号）红；无符号行（如理论上的 0 差）不着色。
          // 判定就地读 t 字符串，settleFlash 数组的内容/长度/时序一律不动，
          // 零写 state、零碰 rng（复放面逐字节不变）。
          (settleFlash || []).forEach(function (t) {
            var sign = t.indexOf('+') >= 0 ? ' flash-pos'
                     : (t.indexOf('−') >= 0 ? ' flash-neg' : '');
            fl.appendChild(el('p', 'flash-line' + sign, t));
          });
          panelActs.appendChild(fl);
          settleFlash = null; settleTitle = null;
        }
        if (milestoneReport && milestoneReport.items && milestoneReport.items.length) {
          var mr = el('div', 'milestone-card');
          mr.appendChild(el('p', 'milestone-title',
            (milestoneReport.phase === 'mid' ? '期中成绩单出炉' : '期末成绩单出炉')));
          milestoneReport.items.forEach(function (it) {
            var badge = it.fail ? '挂科' : (it.score >= 90 ? '优' : '过');
            mr.appendChild(el('p', 'milestone-row' + (it.fail ? ' fail' : (it.score >= 90 ? ' top' : '')),
              it.name + ' · ' + it.score + ' 分（GPA ' + Number(it.gpa || 0).toFixed(1) + ' · ' + badge + '）'));
          });
          panelActs.appendChild(mr);
          milestoneReport = null;
        }
        if (milestoneNotes.length) {
          var mn = el('div', 'milestone-notes');
          milestoneNotes.forEach(function (txt) { mn.appendChild(el('p', 'milestone-note', '里程碑：' + txt)); });
          panelActs.appendChild(mn);
          milestoneNotes = [];
        }
      }
      renderDev(); renderBacklog(); renderTutorial();
    }

    // 测试注入口（假 DOM 走查专用）：直落一个场景的选项渲染终态。
    // （P3d：D1 时代的 enrollStep/setEnrollStep 步序注口随三步向导一并废止。）
    G.ui.__test = { getPhase: function () { return phase; },
      getPhone: function () { return phoneRecap; },
      isOverlayOpen: isOverlayOpen, closeAllOverlays: closeAllOverlays,
      isUiHidden: function () { return uiHidden; },
      tick: tick, setSkip: setSkip,
      // P3k-T6：测试只翻 autoOn 再直调 tick（假 DOM 无 setInterval ⇒ startAutoTimer 走守卫 no-op，
      // 浏览器接线面另有源码级钉守着 AUTOPLAY_MS，见 ui-smoke 的 T6 接线钉）。
      setAuto: function (on) { autoOn = !!on; },
      arriveAt: function (id) { arriveAt(id); },
      renderSceneFor: function (ev) {
      phase = 'scene'; render(); clear(boxChoices);
      paintStage(ev);
      // 假 DOM 无 setInterval：speed 0 直放全量台词，绕开打字机面，只验选项渲染终态
      G.dialogue.start(ev.scene.lines, { speed: 0 });
      while (!G.dialogue.done()) G.dialogue.advance();
      renderChoices(ev);
    } };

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
    // P3k-T2 全局键盘分派（拆解报告 §6 行1/3、§7 P0-1）：Space/Enter 推进、H 隐 UI、
    // Esc 先关浮层再弃导。闸内（isOverlayOpen）冻结推进键——杜绝「点了没反应还偷偷翻页」。
    // 纯呈现：handler 只调既有 tapLine/onAdvance/render 与切 uiHidden，零写 state、零碰 rngCounter。
    // 终审 I1（裁定原文照办）：H 的上闸只挡「浮层/选课」，**不挡终局**，且排在 ended 冻结闸之前。
    // 缺陷面：结局正文与「重开一局」都 append 进 .actions（renderEnded，ui.js:1095/1105），
    // 而 body.ui-hidden .actions 是 visibility:hidden —— 旧形制把 H 也一并冻在 ended 之后，
    // 于是「先按 H 再活到第 18 周」= 不可逆空白屏（既看不见结局也点不到重开，H 又按不动）。
    // 终局仍冻结 Space/Enter（onAdvance 在 ended 本就 no-op，见 ui.js:278），只放 H 这条呈现开关。
    // 终审 I2：e.repeat 早退，挡掉系统长按连发（held Space 会一口气偷烧好几个时段）。
    // 注：现有测试喂的事件对象没有 repeat 属性 → falsy → 行为不变。
    var onKeyDown = null, onKeyUp = null, onBlur = null;
    if (doc.addEventListener) {
      onKeyDown = function (e) {
        if (!e || !e.key) return;
        if (e.repeat) return;                                  // I2：自动重复一律不吃
        var k = e.key;
        if (k === 'Escape') {
          // W2：手机壳逐级返回——二级页先回宫格；宫格/其余浮层仍一按全关（recap 也照旧全关）。
          if (phonePage && phonePage !== 'home') { navPhone('home'); return; }
          if (isOverlayOpen()) { closeAllOverlays(); render(); }
          else if (tutStep != null) tutQuit();
          return;
        }
        var tg = e.target;
        var inInput = tg && tg.tagName && /^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName);
        if (k === 'h' || k === 'H') {                          // I1：H 自有早闸，终局亦可摘 ui-hidden；输入框内不触发
          if (inInput || isOverlayOpen() || phase === 'enroll') return;
          uiHidden = !uiHidden; render();
          return;
        }
        if (k === 'Control') { skipHeld = true; startPacer(); return; }   // P3k-T5：Ctrl 按下上快进并起共享 pacer（闸内亦可挂/摘，
        // 但 tick 与推进键同被闸冻结，快进只在 plan/scene 生效——松开走下面 keyup；重复按下由 startPacer 的 pacerTimer 判据幂等挡下）。
        // P3k 终检 B（复审 Imp#2）：引导遮罩一并纳入本闸。遮罩只挡鼠标，旧形制漏了它 ⇒
        // Space/Enter 会在气泡底下把段/场景偷偷翻掉。Escape/H/Control 分支仍在上面早退，
        // 「Esc 弃导」那两条 D2 钉口径不受影响（故引导态绝不写进 isOverlayOpen/closeAllOverlays）。
        // 二修（窄化）：判据 tutVisible() 而非 tutStep 非空——潜伏步（renderTutorial 写 'tutorial off'
        // 的那种）玩家看不见任何东西也没有可见的 Esc 出口，冻结它就等于「按了没反应」。
        if (isOverlayOpen() || phase === 'enroll' || state.ended || tutVisible()) return;   // 模态/选课/终局/可见引导气泡冻结推进键
        if (k === ' ' || k === 'Enter') {
          // P3k-T5 二修（裁定收口）：e.target 守卫只作用于 Space/Enter 这两条推进键——
          // 防「焦点按钮 + Space：原生 click 与调度器 onAdvance 双发」。
          // Esc/H/Ctrl 是全局命令，不得被守卫吞掉：本局是点击驱动游戏，玩家一点「推进本段」
          // 焦点即停在 BUTTON，若沿用函数顶部 blanket 守卫，鼠标党按住 Ctrl 快进永远空转。
          // 既有测试（含 D2 Esc 钉）喂的事件无 target ⇒ 守卫恒假、行为不变。
          if (tg && tg.tagName && /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(tg.tagName)) return;
          if (e.preventDefault) e.preventDefault();
          if (phase === 'scene') tapLine(); else onAdvance();
        }
      };
      doc.addEventListener('keydown', onKeyDown);
      onKeyUp = function (e) {
        if (e && e.key === 'Control') { skipHeld = false; stopPacer(); }
      };
      doc.addEventListener('keyup', onKeyUp);
      if (root.addEventListener) {
        onBlur = function () { skipHeld = false; stopPacer(); };
        root.addEventListener('blur', onBlur);
      }
    }
    G.ui._unmount = function () {
      stopTimer(); stopPacer(); stopAutoTimer();
      if (toastTimer && root.clearTimeout) { root.clearTimeout(toastTimer); toastTimer = null; }
      if (portraitGhostTimer && root.clearTimeout) { root.clearTimeout(portraitGhostTimer); portraitGhostTimer = null; }
      if (doc.removeEventListener) {
        if (onKeyDown) doc.removeEventListener('keydown', onKeyDown);
        if (onKeyUp) doc.removeEventListener('keyup', onKeyUp);
      }
      if (root.removeEventListener && onBlur) root.removeEventListener('blur', onBlur);
    };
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
    // P3d 美工波：三层结构=全屏校园背景(.title-bg 走 CSS 相对路径素材)+暗色遮罩+玻璃
    // 卡片。三键的类名/文案/行为原样保留（B2 §4 与 D2 钉契约不变）。
    var wrap = tel('div', 'title-screen');
    wrap.appendChild(tel('div', 'title-bg'));
    wrap.appendChild(tel('div', 'title-veil'));
    var card = tel('div', 'title-card');
    card.appendChild(tel('h1', 'title-name', '大学生活模拟器'));
    card.appendChild(tel('p', 'title-sub', '你的大学新学期，从这扇门开始'));
    var btns = tel('div', 'title-btns');
    btns.appendChild(mkBtn('title-new', '开始新游戏（带引导）', function () { mount(); }));
    btns.appendChild(mkBtn('title-skip', '跳过引导', function () {
      G.tutorial.write(G.data.tutorial.LS_OFF);
      mount();
    }));
    var raw = null;
    try { raw = root.localStorage && root.localStorage.getItem(G.data.config.SAVE_KEY); }
    catch (e) { raw = null; }
    btns.appendChild(mkBtn('title-load', '继续存档',
      function () { mount(null, { loadFirst: true }); }, !raw));
    card.appendChild(btns);
    wrap.appendChild(card);
    app.appendChild(wrap);
  }
  function browserBoot() {
    var G = root.Game;
    var hasSave = G.save && G.save.has && G.save.has();
    if ((G.tutorial && G.data.tutorial && G.tutorial.read() === null) || hasSave) { renderTitle(); return; }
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
