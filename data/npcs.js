// data/npcs.js — P3c 人物建档（2026-10-13 定稿：docs/人物设定.md §2 四人卡 + §3.2 方案 A 出没表）。
// 旧版是 A4 骨架的占位表（名字「占位林/占位赵」，用户明令等 NPC 卡审）；NPC 卡已定稿，
// 本波按文档转正——总纲 §7.1 出没表 / §7.3 关系阶段。
// 出没表口径（文档 §0 纠偏三条，全部以仓库为准）：
//   · 键形制 'day-slot'，day∈1..7，slot∈morning|midday|evening_class|golden（js/clock.js 每天 4 段）；
//   · loc 必须是 data/locations.js 的 41 个 id 之一（下划线形制；带连字符的 night-market/
//     tea-street 是资源键 bg-*，不是 loc id）——写错即 intel.add 直拒（locExists），情报全线失效；
//   · 权重档 3–7，每行 ≥2 候选：单 loc=100% 确定，会让 §7.1「靠推断堵人」失效。
// 排表纪律（文档 §1.3 引擎硬约束，逐格核过）：X-golden 行禁放 openSlots 无 golden 的楼
//   （teach_*/laboratory/bath/clinic/counselor/aca_aff）；club/hall/cinema 只走 evening_class|golden；
//   night_market/netcafe/hotel 只走 golden；玩家保底必修占死的 9 格里文档 §1.3 只授权
//   npc_lin 的 '3-morning' 一行（想见就得翘课，是张力不是主渠道）；本表另多出一格
//   npc_zhao 的 '2-golden' 系既有测试钉所迫（见该条目行内具名登记），余行全在 19 个自由格。
// 测试锚（改动前必读）：tests/intel-appoint.test.js:36/82 钉 npc_lin **不得**有 '2-morning'/
//   '4-morning' 行；:38 钉 '1-evening_class' 行不含 gym；:74-90 钉该行候选集 = {lib, tea_street}；
//   :104 钉 '3-morning' 行必存在；tests/ui-smoke.test.js:704 钉 npc_lin '5-golden' 行含 field、
//   :711 钉 npc_zhao '2-golden' 行含 court（徽章/虚实线两条渲染路各占一行）。
// 方案取舍：本波落文档 §3.2 **方案 A**（零测试改动，仅 §3.1 T1 名字钉具名替换）。文档 §3.3
//   方案 B 的 npc_lin 四行扩行标注「需同步改 T2 相关断言」，本波不做（留口给主线统一裁决）。
// 阈值纪律（具名登记）：npc_lin/npc_zhao 的 stageThresholds 保留 A4 骨架原值 **不动**——
//   tests/social.test.js:46-67 硬钉 npc_lin 阈值 48/72 与 stoppedReason 原文（改文档 §3.2 建议值
//   就得动既有断言，属弱化面）；文档 §5.2 亦自陈「数值未定稿，调参归 P4/待用户」。
//   两名新增人物（chen/xiaoman）无既有钉，取文档 §3.2 建议值。
// 纯数据位（文档 §3.4，引擎零消费不报错，等 UI/曝光波消费）：
//   source:'academic'|'external'（总纲 §7.2 双池位，与事件 source 同名不同物）；
//   romance:true|false（赵一鸣 false＝这条线不恋爱）；portraits 逻辑键→立绘键（小满 2026-10-29 已补齐 3 表情）。
(function (root) {
  'use strict';
  root.Game = root.Game || {};
  root.Game.data = root.Game.data || {};
  root.Game.data.npcs = [
    {
      // §2.1 学姐·校学生通讯社社长：情报枢纽＋社团线入口＋可攻略（型 A 低频高成本）。
      // 四行是 intel-appoint.test.js 的锚点（T2/T3），扩行请走文档 §3.3 方案 B 并同步测试。
      id: 'npc_lin', name: '林知遥',
      archetype: '学姐·社团社长（信息枢纽／异质池型A：低频高成本，一次给一整段）',
      bio: '汉语言文学大三，校学生通讯社深度报道栏目社长。低丸子头、白衬衫、胸前挂着从不摘的工牌；说话像发通知，短句，句尾常跟一句「收到回一下」。她记得全社每个人的课表，排班、截稿、关灯都算得清楚，轮到自己就说「再说」。',
      story: '招新摊前她把你排进摄影栏。换届前你替她整理抽屉，翻出一份盖着「撤版」的旧稿《一个名额》：两年前她写的贫困生认定稿点名了一个学生，稿子是真的，学生退学了，上一任社长替她担责辞职。她从那以后不再署自己的名，也不再让任何一篇稿子走到「点名」那一步。',
      source: 'external', romance: true,
      portraits: { neutral: 'portrait-club-senior-neutral',
                   happy: 'portrait-club-senior-happy',
                   worried: 'portrait-club-senior-worried' },
      schedule: {
        '1-evening_class': [{ loc: 'lib', w: 5 }, { loc: 'tea_street', w: 5 }],  // 赶稿→收工坐一会
        '3-morning':       [{ loc: 'teach_new', w: 4 }, { loc: 'lib', w: 6 }],   // 玩家此格有高数：想见就得翘
        '5-golden':        [{ loc: 'club', w: 7 }, { loc: 'field', w: 3 }],      // 例会主场
        '6-midday':        [{ loc: 'canteen1', w: 4 }, { loc: 'lib24', w: 6 }]   // 周六中午最易撞见
      },
      // 好感阶段阈值（§7.3 陌生→认识→熟络→暧昧→在一起；阶段 0 无阈值）。
      // 阶段 ≥3 另需个人线关键事件 flag `keyevt_npc_lin_3/4`（闸在 js/social.js；
      // 写入方 = data/events/social.js 的 so-keyevt_npc_lin_3/4）。
      stageThresholds: { 1: 8, 2: 25, 3: 48, 4: 72 }
    },
    {
      // §2.2 室友·同班：友情线（romance:false）——dormVibe 载体／压力出口／信息差渠道。
      // 七行全落玩家自由段：舍友线刻意「便宜、容易撞见」（文档明文刻意不给 2-golden——
      // 周二黄金段玩家必上思想政治课，同班的他也该在教室里，§7.2 曝光与投入分账）。
      id: 'npc_zhao', name: '赵一鸣',
      archetype: '室友·同班（友情线，非恋爱向：dormVibe 载体／压力出口／信息差渠道）',
      bio: '数据科学与大数据技术大一，同班同寝，上海本地人，周末回家。黑色短发，刘海剪得不齐，灰色圆领卫衣穿一整个秋天，表情常年停在「还行」那一档。随叫随到，从不主动；替人答到成了习惯，自己的事一律说成玩笑。',
      story: '匿名帖出来那天，门禁、发布时间、垃圾桶里的草稿都指向他。你在他床头翻到一本只写「欠」的账：谁替他带过饭，谁借过他笔记，谁在他家摊子缺人的那周替他值过班。他没拿过一分钱；帖子是他自己写的——写到「有人一学期没上过课」时，他把矛头指向了陈屿，那是他能想到的、唯一能让这件事停下来的办法。他不是在揭发陈屿，他是在向一个会行动的渠道自首，只是把名字写成了别人的。',
      source: 'academic', romance: false,
      // W5 关系页阶段译名：友情线不用「暧昧/在一起」措辞（人物设定 §2.2 romance:false）。
      // 只覆盖呈现文案，阶段数值与阈值仍走 social.STAGE_NAMES / stageThresholds，不动任何判定。
      stageNames: ['陌生', '认识', '熟络', '自己人', '不用解释'],
      portraits: { neutral: 'portrait-roommate-neutral',
                   happy: 'portrait-roommate-happy',
                   angry: 'portrait-roommate-angry' },
      schedule: {
        '1-midday':        [{ loc: 'canteen1', w: 6 }, { loc: 'express', w: 4 }],
        // 既有钉先行（具名登记，优先级高于文档 §2.2「刻意不给 2-golden」的口径说明）：
        // tests/ui-smoke.test.js:711-717（HEAD 2343c75 W3 修复环，424 基线在场）钉
        // npc_zhao 须有 '2-golden' 行且含 court——suspected 虚线徽章那条断言要用。
        // 文档 §2.2 反对的理由（周二黄金段双方都在上思想政治课）成立，但删既有断言
        // 换口径不在本波授权面内；裁决权交主线，此处保数据兼容，权重沿用 A4 骨架原值。
        '2-golden':        [{ loc: 'court', w: 6 }, { loc: 'gym', w: 4 }],
        '4-morning':       [{ loc: 'teach_new', w: 6 }, { loc: 'empty_room', w: 4 }],
        '4-golden':        [{ loc: 'court', w: 6 }, { loc: 'gym', w: 4 }],
        '3-golden':        [{ loc: 'dorm', w: 5 }, { loc: 'field', w: 5 }],
        '5-evening_class': [{ loc: 'lib24', w: 5 }, { loc: 'store', w: 5 }],
        '6-midday':        [{ loc: 'canteen2', w: 4 }, { loc: 'court', w: 3 }, { loc: 'dorm', w: 3 }],
        '7-evening_class': [{ loc: 'dorm', w: 7 }, { loc: 'field', w: 3 }]
      },
      // 同班被动曝光量大 ⇒ 阈值抬高本应「躺着刷满」（文档 §3.2 建议 6/26/52/78），但
      // 既有钉先占（见文件头「阈值纪律」）——保留 A4 原值，调参归 P4。
      stageThresholds: { 1: 8, 2: 25, 3: 48, 4: 72 }
    },
    {
      // §2.3 实验搭档·同班：同质池窄门——上课自动曝光只送到阶段 2，暧昧起必须专门给段。
      // 与小满共享 '6-midday' 的 bookstore（共同熟人数→suspicion 涨速的可写内容位，非巧合）。
      id: 'npc_chen', name: '陈屿',
      archetype: '实验搭档·同班（同质池窄门：上课只送到阶段2，暧昧起要专门给段）',
      bio: '数据科学与大数据技术大一，同班，物理实验课搭档。外省生源，高中竞赛上来。深灰短发蓬得没有规律，细金属框眼镜，白大褂里一件灰 T，胸袋别两支笔——一支写数据，一支划掉自己写错的东西。说话以陈述句为主，关心你的时候给的是操作步骤。',
      story: '你陪他在实验室熬到十一点四十，他说「顺手」。省赛报名表贴出来那天，你在白板上看见他不在正式队员那一栏，在「替补」那一列，被一张实验报告压住。他一直是替补，集训只是他留在名单上的方式；他删掉的那两格，是替补唯一一次被叫去选拔的机会。他不说，是因为一旦说了，赵一鸣替他签的那一学期就变成一场没有理由的冒险。',
      source: 'academic', romance: true,
      portraits: { neutral: 'portrait-lab-partner-neutral',
                   worried: 'portrait-lab-partner-worried',
                   angry: 'portrait-lab-partner-angry' },
      schedule: {
        '1-midday':        [{ loc: 'teach_lab', w: 5 }, { loc: 'empty_room', w: 5 }],
        '3-evening_class': [{ loc: 'teach_new', w: 4 }, { loc: 'lib', w: 6 }],   // 实验课段=强曝光
        '4-morning':       [{ loc: 'laboratory', w: 6 }, { loc: 'teach_lab', w: 4 }],
        '5-evening_class': [{ loc: 'laboratory', w: 7 }, { loc: 'lib24', w: 3 }],
        '6-midday':        [{ loc: 'lib', w: 5 }, { loc: 'bookstore', w: 5 }],   // 与小满共享格子
        '7-golden':        [{ loc: 'field', w: 6 }, { loc: 'lib24', w: 4 }]      // 夜跑：唯一非学业格子
      },
      stageThresholds: { 1: 8, 2: 25, 3: 50, 4: 75 }
    },
    {
      // §2.4 奶茶店兼职生：异质池型 B——高频低成本，钱买场合买不到好感（摆阔负收益挂这条线）。
      // 出没全在 golden/evening_class 为主的校外段（她的时间被课和班切碎）；night_market 只走
      // golden（js/map.js openSlots 闸），配夜归 24:00 前口径。
      id: 'npc_xiaoman', name: '小满',
      archetype: '奶茶店兼职生·外校系（异质池型B：高频低成本，钱买场合买不到好感）',
      bio: '应用心理学大三，奶茶街那家十五块一杯的店的兼职生。头发随手扎起来，袖套上有茶渍；她说小满是艺名，真名「不说，说了像广告」。她记得你的单，不记得你的脸；把时间说得比钱清楚，先替你算成本，再替你省。',
      story: '某个不排班的早上，你在书店看见她——不是来自习，是把一本考研英语压在小说下面。她看见你，先把书往包里塞了一半，又拿出来，说「帮别人抄的」。她报过班，去过两次，就没再去；那张课表是收据，不是计划。她说毕业回家考编，是因为「我读不下去」这句话说不出口。她不是不想留下，她是不能承认自己想留下。',
      source: 'external', romance: true,
      // 2026-10-29：p-xiaoman-{neutral,happy,worried}.png 已入库；舞台绑定仍走
      // js/ui.js 的 NPC_PORTRAIT/NPC_MOODS（与三名老 NPC 同一兜底形制），此位留作档案页后续消费。
      portraits: { neutral: 'portrait-xiaoman-neutral',
                   happy: 'portrait-xiaoman-happy',
                   worried: 'portrait-xiaoman-worried' },
      schedule: {
        '2-evening_class': [{ loc: 'tea_street', w: 7 }, { loc: 'mall', w: 3 }],
        '4-golden':        [{ loc: 'tea_street', w: 6 }, { loc: 'night_market', w: 4 }],
        '5-golden':        [{ loc: 'night_market', w: 7 }, { loc: 'fastfood24', w: 3 }],
        '6-midday':        [{ loc: 'mall', w: 5 }, { loc: 'bookstore', w: 5 }],
        '6-golden':        [{ loc: 'tea_street', w: 6 }, { loc: 'restaurant', w: 4 }],
        '7-morning':       [{ loc: 'bookstore', w: 6 }, { loc: 'gate', w: 4 }]   // 唯一不排班的早上
      },
      // 高频低成本 ⇒ 1 阶阈值最高（常客≠熟），后段与其他线拉平。
      stageThresholds: { 1: 10, 2: 28, 3: 50, 4: 74 }
    }
  ];
  // ---- §4 填表扩能位：新 NPC 的立绘绑定写这张表，js/ui.js 零改动即可上台 ----
  //   形如 root.Game.data.npcAssets = {
  //     npc_rookie: { stem: 'p-rookie',
  //                   moods: { neutral:'neutral', happy:'happy', worried:'worried', angry:'angry' } }
  //   };
  //     拼出的文件 = assets/img/portrait/<stem>-<moods[表情]>.png；表情名由事件 scene.portrait 指定，
  //     moods 把「剧情表情」映射到实际差分文件（没有 angry 差分就让它指到 worried，缺项自动落 neutral）。
  // 本表缺该 NPC ⇒ 舞台走 .scene-portrait off 分支（无立绘，名牌与台词照旧），不抛。
  // 名牌配色 class 为 spk-<npcId>：CSS 未为它单独写色时，自动落 .scene-name 的旁白底色兜底。
  root.Game.data.npcAssets = root.Game.data.npcAssets || {};
})(typeof globalThis !== 'undefined' ? globalThis : this);
