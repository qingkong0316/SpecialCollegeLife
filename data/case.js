// data/case.js — W1 案件骨架（剧本杀式信息揭示：校园匿名帖）。
// 形制纪律：
//  · 本文件只登记数据，零逻辑、零 rng——判定/索引全在 js/case.js，引擎不写死任何一条本案内容。
//  · clues[].links 只是推理板连线端点（npc / location / clue 三类 id），引擎只做存在性校验，
//    排布归 W3 呈现层；weight 是推理权重（W1 判定不用它，留给呈现层与后续“还差多少”的口径）。
//  · chapters[].unlockAt = 进入该章所需「已获线索数」；chapterOf 取最后一个 unlockAt ≤ 已获数的章，
//    所以首章必须 unlockAt:0（否则新局无章可显示）。
//  · hypotheses[].rightFlag 非空 = 该假设是真相（引擎以真值判 correct；空串＝红鲱鱼）。
//    W1 不发明 case_wrong_* 旗标：指认错只走 wrongCost 好感扣减 + asked 记账。
//  · min = 可指认所需的总线索数（不是 needs 的长度）；needs 是必须集齐的具体拼图。
//  · 本波是 7 条骨架线索（spec §2.4 的引子/一二章拼图），W4 再补到 16 条与四章事件；
//    但每条 needs 都必须指向现存 clue id，保证骨架期也能走到指认。
(function (root) {
  'use strict';
  root.Game = root.Game || {};
  root.Game.data = root.Game.data || {};

  root.Game.data.caseData = {
    id: 'case-attendance',
    title: '匿名帖',
    chapters: [
      { id: 'ch1', name: '一条没有署名的帖子', week: [2, 6], unlockAt: 0,
        intro: '手机在桌上震了一下。一条没有署名的帖子，十分钟后就消失了。' },
      { id: 'ch2', name: '出勤表上的空格', week: [6, 10], unlockAt: 3,
        intro: '林知遥把出勤表拍在你面前：空格不是漏填，是有人替它填过。' },
      { id: 'ch3', name: '走廊里的半句话', week: [10, 14], unlockAt: 6,
        intro: '实验楼的走廊里，赵一鸣压低声音说：这是最后一次。' }
    ],
    clues: [
      { id: 'cl-post', chapter: 'ch1', title: '被删的帖子',
        text: '「有人一学期没上过课，绩点却比谁都高。」帖子挂了十分钟就被删了，只剩一张截图。',
        source: 'phone', links: ['npc_lin'], weight: 1 },
      { id: 'cl-board', chapter: 'ch1', title: '出勤表上的空格',
        text: '陈屿的名字后面有六次「到」，可实验课那几栏是空的——笔迹和别处不一样。',
        source: 'record', links: ['npc_chen', 'teach_new', 'cl-post'], weight: 2 },
      { id: 'cl-rumor', chapter: 'ch1', title: '替课群的传闻',
        text: '小满说，最近常有人来店里聊「替课群」：一节课几十块，代答到、代签到都接。',
        source: 'npc', links: ['npc_xiaoman', 'tea_street'], weight: 1 },
      { id: 'cl-gate', chapter: 'ch2', title: '实验楼门禁记录',
        text: '实验课那几天，陈屿的卡一次都没刷过；倒是赵一鸣的卡，在同一台机器上刷了两次。',
        source: 'loc', links: ['teach_lab', 'npc_zhao', 'cl-board'], weight: 2 },
      { id: 'cl-schedule', chapter: 'ch2', title: '竞赛集训日程',
        text: '陈屿那几周在竞赛集训队，日程表和实验课撞得严丝合缝——他的「出勤」是拿集训换的。',
        source: 'record', links: ['npc_chen', 'laboratory', 'cl-board'], weight: 2 },
      { id: 'cl-call', chapter: 'ch2', title: '走廊里的半句话',
        text: '你在实验楼走廊听见赵一鸣压着嗓子说：「这是最后一次，以后我不替你签了。」',
        source: 'npc', links: ['npc_zhao', 'teach_lab', 'cl-gate'], weight: 1 },
      { id: 'cl-ip', chapter: 'ch3', title: '发帖的校园网',
        text: '林知遥从校刊后台翻出发布记录：帖子发自校园网，发布时间是晚上十点——那会儿赵一鸣正在宿舍。',
        source: 'post', links: ['cl-post', 'dorm', 'npc_zhao'], weight: 3 }
    ],
    hypotheses: [
      { id: 'h-zhao', text: '赵一鸣替人答到，也替人背锅',
        needs: ['cl-gate', 'cl-call', 'cl-ip'], min: 5,
        wrongCost: { npc: 'npc_zhao', aff: -6 }, rightFlag: 'case_hit_zhao' },
      { id: 'h-chen', text: '陈屿用竞赛换出勤，帖子是他自己发的',
        needs: ['cl-board', 'cl-schedule'], min: 4,
        wrongCost: { npc: 'npc_chen', aff: -6 }, rightFlag: '' },
      { id: 'h-outsider', text: '帖子是外面的人写的，和班上无关',
        needs: ['cl-rumor'], min: 3,
        wrongCost: { npc: 'npc_lin', aff: -4 }, rightFlag: '' }
    ],
    verdicts: [
      { id: 'v-open', text: '把证据交给校刊', flag: 'case_open' },
      { id: 'v-quiet', text: '私下让他自己停', flag: 'case_quiet' },
      { id: 'v-drop', text: '不追了', flag: 'case_drop' }
    ]
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
