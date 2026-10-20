// data/case.js — 剧本杀案件表（校园匿名帖）：W1 骨架 + W4 内容扩写（12 线索 / 3 假设 / 3 收束）。
// 形制纪律：
//  · 本文件只登记数据，零逻辑、零 rng——判定/索引全在 js/case.js，引擎不写死任何一条本案内容。
//  · clues[].links 只是推理板连线端点（npc / location / clue 三类 id），引擎只做存在性校验，
//    排布归 W3 呈现层；weight 是推理权重（W1 判定不用它，留给呈现层与后续“还差多少”的口径）。
//  · chapters[].unlockAt = 进入该章所需「已获线索数」；chapterOf 取最后一个 unlockAt ≤ 已获数的章，
//    所以首章必须 unlockAt:0（否则新局无章可显示）。chapters[].week 只作呈现提示（UI 显示“第X–Y周”），
//    与 chapterOf 的线索数口径分离——两套口径各管一头，勿混用。
//  · hypotheses[].rightFlag 非空 = 该假设是真相（引擎以真值判 correct；空串＝红鲱鱼）。
//    不发明 case_wrong_* 旗标：指认错只走 wrongCost 好感扣减 + asked 记账。
//  · min = 可指认所需的总线索数（不是 needs 的长度）；needs 是必须集齐的具体拼图。
//  · start = 案件启动入口：js/case.js start() 置 flag + 发放 clue（手机线索页「查看匿名帖」按钮）。
//    start.clue 是 cl-post 的**唯一**发放源；其余 11 条各由 data/events/case.js 的一条事件发放，
//    每条线索恰好一个来源（tests/case-content.test.js 对账）。
//  · truth / verdicts[].epilogue 是复盘文案：JS 不判定，UI 在收束后直接读；不写“正确收束”，
//    三种收束各有代价与回报，玩家能动性优先。
(function (root) {
  'use strict';
  root.Game = root.Game || {};
  root.Game.data = root.Game.data || {};

  root.Game.data.caseData = {
    id: 'case-attendance',
    title: '匿名帖',
    start: { flag: 'case_started', clue: 'cl-post' },
    chapters: [
      { id: 'ch1', name: '一条没有署名的帖子', week: [2, 6], unlockAt: 0,
        intro: '手机在桌上震了一下。一条没有署名的帖子，十分钟后就消失了。' },
      { id: 'ch2', name: '出勤表上的空格', week: [6, 11], unlockAt: 4,
        intro: '林知遥把出勤表拍在你面前：空格不是漏填，是有人替它填过。' },
      { id: 'ch3', name: '走廊里的半句话', week: [11, 16], unlockAt: 8,
        intro: '实验楼的走廊里，赵一鸣压低声音说：这是最后一次。' }
    ],
    clues: [
      // ── 第一章（4 条：cl-post 由 start 发放，其余 3 条由 cs-01..03 发放）──
      { id: 'cl-post', chapter: 'ch1', title: '被删的帖子',
        text: '「有人一学期没上过课，绩点却比谁都高。」帖子挂了十分钟就被删了，只剩一张截图。',
        source: 'phone', links: ['npc_lin'], weight: 1 },
      { id: 'cl-board', chapter: 'ch1', title: '出勤表上的空格',
        text: '陈屿的名字后面有六次「到」，可实验课那几栏是空的——笔迹和别处不一样。',
        source: 'record', links: ['npc_chen', 'teach_new', 'cl-post'], weight: 2 },
      { id: 'cl-rumor', chapter: 'ch1', title: '替课群的传闻',
        text: '小满说，最近常有人来店里聊「替课群」：一节课几十块，代答到、代签到都接。',
        source: 'npc', links: ['npc_xiaoman', 'tea_street'], weight: 1 },
      { id: 'cl-key', chapter: 'ch1', title: '活动中心的钥匙',
        text: '林知遥的钥匙串上挂着一把小钥匙，标签写着「校刊后台」：发帖时间与登录地址都查得到，删了的也能翻出来。',
        source: 'record', links: ['npc_lin', 'club', 'cl-post'], weight: 1 },
      // ── 第二章（4 条：cs-04..07）──
      { id: 'cl-gate', chapter: 'ch2', title: '实验楼门禁记录',
        text: '实验课那几天，陈屿的卡一次都没刷过；倒是赵一鸣的卡，在同一台机器上刷了两次。',
        source: 'loc', links: ['teach_lab', 'npc_zhao', 'cl-board'], weight: 2 },
      { id: 'cl-schedule', chapter: 'ch2', title: '竞赛集训日程',
        text: '陈屿那几周在竞赛集训队，日程表和实验课撞得严丝合缝——他的「出勤」是拿集训换的。',
        source: 'record', links: ['npc_chen', 'laboratory', 'cl-board'], weight: 2 },
      { id: 'cl-call', chapter: 'ch2', title: '走廊里的半句话',
        text: '你在实验楼走廊听见赵一鸣压着嗓子说：「这是最后一次，以后我不替你签了。」',
        source: 'npc', links: ['npc_zhao', 'teach_lab', 'cl-gate'], weight: 1 },
      { id: 'cl-logs', chapter: 'ch2', title: '实验记录本',
        text: '同一组数据有两种笔迹：陈屿的写法停在五月，后面几页是赵一鸣替他补的，日期都写在同一晚。',
        source: 'record', links: ['npc_chen', 'laboratory', 'cl-board', 'cl-schedule'], weight: 2 },
      // ── 第三章（4 条：cs-08..11）──
      { id: 'cl-ip', chapter: 'ch3', title: '发帖的校园网',
        text: '林知遥从校刊后台翻出发布记录：帖子发自校园网，发布时间是晚上十点——那会儿赵一鸣正在宿舍。',
        source: 'post', links: ['cl-post', 'dorm', 'npc_zhao'], weight: 3 },
      { id: 'cl-draft', chapter: 'ch3', title: '垃圾桶里的草稿',
        text: '宿舍垃圾桶里压着几张写废的纸：同一句话改了四个版本，最后一版边上写着「发不发」。笔迹是赵一鸣的。',
        source: 'loc', links: ['npc_zhao', 'dorm', 'cl-post'], weight: 2 },
      { id: 'cl-shift', chapter: 'ch3', title: '排班表背面',
        text: '小满把排班表翻过来：背面空白处记着一串课名和时间，不是她的字。那几格正好和出勤表上的空格对得上。',
        source: 'npc', links: ['npc_xiaoman', 'tea_street', 'cl-board'], weight: 1 },
      { id: 'cl-group', chapter: 'ch3', title: '替课群的价目表',
        text: '小满听到的报价：代答到三十，代签到二十，实验报告另算。群里最活跃的人从不接自己班的单。',
        source: 'npc', links: ['npc_xiaoman', 'cl-rumor', 'cl-gate'], weight: 1 }
    ],
    hypotheses: [
      // 真相：needs 是三条决定性拼图（门禁 + 走廊半句 + 后台发布时间），min 8 = 章三开门后的总线索门槛。
      { id: 'h-zhao', text: '赵一鸣替人答到，也替人背锅',
        needs: ['cl-gate', 'cl-call', 'cl-ip'], min: 8,
        wrongCost: { npc: 'npc_zhao', aff: -6 }, rightFlag: 'case_hit_zhao' },
      // 红鲱鱼：陈屿的“出勤”确实是换来的，但帖子不是他发的——needs 只够把人引到半路。
      { id: 'h-chen', text: '陈屿用竞赛换出勤，帖子是他自己发的',
        needs: ['cl-board', 'cl-schedule'], min: 6,
        wrongCost: { npc: 'npc_chen', aff: -6 }, rightFlag: '' },
      // 红鲱鱼：替课群真实存在，但与这条帖子无关——把外部传闻当答案就会走偏。
      { id: 'h-outsider', text: '帖子是外面的人写的，和班上无关',
        needs: ['cl-rumor'], min: 5,
        wrongCost: { npc: 'npc_lin', aff: -4 }, rightFlag: '' }
    ],
    verdicts: [
      { id: 'v-open', text: '把证据交给校刊', flag: 'case_open',
        epilogue: '校刊发了稿，学院把出勤核查重新做了一遍。林知遥把打印稿递给你，说下期还缺一篇；赵一鸣在宿舍见到你，只点了一下头，那声「谢了」始终没出口。' },
      { id: 'v-quiet', text: '私下让他自己停', flag: 'case_quiet',
        epilogue: '你和赵一鸣在楼梯间把话说完，他答应停手，陈屿也把集训的事跟辅导员报备了。两个人的关系都稳住了，只是那条帖子始终没有署名，成了你们之间一个没拆的结。' },
      { id: 'v-drop', text: '不追了', flag: 'case_drop',
        epilogue: '你把截图留在相册最下面，没再打开过。学期照常过完，关系没有掉；只是很多年以后再想起，你仍然会记得自己把它留在了那学期。' }
    ],
    truth: '赵一鸣替陈屿答了一学期的到。陈屿把那些时间换给了竞赛集训，两个人都没觉得这是大事，只是每次开口都说「最后一次」。压力攒到顶的那晚，赵一鸣自己写了那条匿名帖——他想让帖子逼自己停手，又不敢署名。帖子的发布时间和校园网地址都指向他，林知遥从校刊后台翻出的发布记录只是把这件事钉死。小满听到的「替课群」价目表是另一码事：那个群里确实有人接单，但不是这条帖子。'
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
