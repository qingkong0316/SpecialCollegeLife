// data/events/case.js — W4 案件内容：11 条事件，一条线索一条（cs-01…cs-11）。
// 装载契约：注册 **独立桶** Game.data.eventsCase，不并入 scripted/eventsSocial——
//   消费面 = js/events.js 的 pool() 末位追加 + pickFor 的 case 层（main/scripted 之后、npc 之前）；
//   全部条目 when.flags.case_started:true，未启动案件的局永远不合格 ⇒ 抽序/复放逐字节不变。
// 来源对账（每条线索恰好一个发放源，12/12 全覆盖）：
//   cl-post ← caseData.start（手机线索页「查看匿名帖」，非事件）
//   cl-board ← cs-01 · cl-rumor ← cs-02 · cl-key ← cs-03        （第一章，周 2–6）
//   cl-gate ← cs-04 · cl-schedule ← cs-05 · cl-call ← cs-06 · cl-logs ← cs-07（第二章，周 6–11）
//   cl-ip ← cs-08 · cl-draft ← cs-09 · cl-shift ← cs-10 · cl-group ← cs-11（第三章，周 11–16）
// 10 条事件 + start 只能覆盖 11 条线索，故本波写 **11 条事件**（cs-11 补上第三章缺的
//   cl-group）；若合并发放会破坏“每条事件恰好一条线索”的对账口径，故不做双发。
// 文本纪律（同 social.js）：零数值泄露（无「好感/压力值/阈值/进度/解锁」字样）；无道德说教；
//   约束可违反、代价与回报配对；scene.npc 一律 null（narration）——出没表按 day-slot 排，
//   事件窗口是周×时段×地点，具名 NPC 无法保证每天都在同一格，写 null 是唯一无矛盾解；
//   人物只以引语出现，语汇按人设卡：林知遥=通知体/短句/「收到回一下」；赵一鸣=损友体/反问，
//   越认真句子越短，全文禁「暧昧」「在一起」；陈屿=陈述句/操作步骤式关心；小满=快/带梗/报价比喻。
// effects 只用 addClue + 至多一个 addStress/addAffection（人设契合处），零金钱/学业改动。
(function (root) {
  'use strict';
  root.Game = root.Game || {};
  root.Game.data = root.Game.data || {};

  // mk：唯一构造器。when/where 由同一批实参生成（once 位形逐字一致 ⇒ checker 零 warning）；
  // flags 恒为 case_started:true（案件内容的总闸，也是“未开局零扰动”的唯一保证）。
  function mk(o) {
    return {
      id: o.id,
      layer: 'case',
      source: 'none',
      once: true,
      when: { week: o.week, slot: o.slot, location: o.loc, once: true,
              flags: { case_started: true } },
      where: { location: o.loc, slot: o.slot, week: o.week, once: true },
      scene: { bg: null, npc: null, portrait: null, lines: o.lines },
      choices: [{ text: o.choice,
                  reply: { lines: o.reply, portrait: null },
                  effects: o.effects }]
    };
  }

  var caseEvents = [
    // ══════════════ 第一章：一条没有署名的帖子（周 2–6，3 条）══════════════
    mk({ id: 'cs-01', week: [2, 17],
         loc: ['teach_new', 'teach_old', 'lib24'],
         slot: ['morning', 'midday', 'evening_class'],
         lines: ['课间有人把一叠出勤表落在讲台上，最上面那张写着你们班。',
                 '陈屿那一列全是「到」，可实验课那几格是空的，填「到」的笔迹比旁边的字重。',
                 '你把那张纸折起来，折痕正好压在空格上。'],
         choice: '把出勤表收进包里',
         reply: ['你没打算拿它做什么，只是不想让它继续躺在讲台上。',
                 '回宿舍路上你对着灯看了一遍：六次「到」，一次实验课都没有。',
                 '纸角有半个指印，按得很用力。'],
         effects: [{ addClue: 'cl-board' }, { addStress: 1 }] }),
    mk({ id: 'cs-02', week: [3, 17],
         loc: ['tea_street', 'canteen1', 'canteen2'],
         slot: ['midday', 'golden'],
         lines: ['奶茶街的队伍排到路口，小满一边封杯一边跟熟客聊天。',
                 '「替课群？有啊，一节课几十块，代答到、代签到都接。」她把吸管往杯盖上一按。',
                 '「你要是想找人替，别找我，我排班排不开。」'],
         choice: '顺着问一句群里都接什么',
         reply: ['「什么都有，实验报告另算。」她报了三个价，像背菜单。',
                 '「不过最近单少了，群里有人被辅导员叫去喝茶。」',
                 '她把下一杯的杯号写在杯壁上，没再抬头。'],
         effects: [{ addClue: 'cl-rumor' }, { addAffection: ['npc_xiaoman', 1] },
                   { addStress: -1 }] }),
    mk({ id: 'cs-03', week: [2, 17],
         loc: ['club'],
         slot: ['evening_class', 'golden'],
         lines: ['活动中心的灯只剩门口那一盏，林知遥把钥匙串从包里摸出来。',
                 '「校刊后台的钥匙，挂在这把上。」她捏着一把磨得发亮的小钥匙给你看，',
                 '「以后要找发布记录，别翻我桌子。收到回一下。」'],
         choice: '问她后台能查到什么',
         reply: ['「发帖时间、登录地址，删了的也能翻出来。」她把钥匙串收回口袋。',
                 '「不过只到这一步，剩下的归你自己查。」',
                 '她关灯前看了一眼走廊那头，像在确认有没有人。'],
         effects: [{ addClue: 'cl-key' }, { addAffection: ['npc_lin', 2] }] }),

    // ══════════════ 第二章：出勤表上的空格（周 6–11，4 条）══════════════
    mk({ id: 'cs-04', week: [6, 18],
         loc: ['teach_lab', 'laboratory'],
         slot: ['morning', 'midday', 'evening_class'],
         lines: ['实验楼的门禁记录贴在保安室窗口边，纸边被人翻得起了毛。',
                 '实验课那几天，陈屿的卡一次都没刷过；同一台机器上，赵一鸣的卡刷了两次。',
                 '保安说记录只留一个月，再晚就查不到了。'],
         choice: '把日期和卡号抄下来',
         reply: ['你抄得很慢，抄到第二行时手停了一下。',
                 '两次刷卡的间隔正好是一节课。',
                 '记录纸最下面一行是空的，像专门留给迟到的人。'],
         effects: [{ addClue: 'cl-gate' }, { addStress: 2 }] }),
    mk({ id: 'cs-05', week: [6, 18],
         loc: ['laboratory', 'teach_lab', 'lib', 'lib24'],
         slot: ['morning', 'midday', 'evening_class'],
         lines: ['实验室的白板上贴着竞赛集训日程，最上面一行写着陈屿的名字。',
                 '集训那几周和实验课撞得严丝合缝，连路上来回的时间都对得上。',
                 '有人用铅笔在角落补了四个字：「别告诉他」。'],
         choice: '把日程拍下来',
         reply: ['手机举起来的时候，白板灯正好反光，你换了三个角度。',
                 '照片里能看清每一格，除了补的那四个字。',
                 '你把照片存进一个没有名字的相册。'],
         effects: [{ addClue: 'cl-schedule' }, { addStress: 2 }] }),
    mk({ id: 'cs-06', week: [7, 18],
         loc: ['teach_lab', 'laboratory', 'teach_new'],
         slot: ['evening_class'],
         lines: ['实验楼的走廊只开了半排灯，拐角有人在打电话。',
                 '赵一鸣压着嗓子：「这是最后一次，以后我不替你签了。」',
                 '对面说了什么，你没听清；他先挂了，站了很久才往回走。'],
         choice: '在拐角后面站到灯灭',
         reply: ['灯灭以后他才动，脚步比来的时候慢。',
                 '经过你身边时他停了半秒，没有揭穿。',
                 '「还没走？」他问，像在问自己。'],
         effects: [{ addClue: 'cl-call' }, { addAffection: ['npc_zhao', 1] },
                   { addStress: 2 }] }),
    mk({ id: 'cs-07', week: [7, 18],
         loc: ['laboratory', 'teach_lab', 'lib'],
         slot: ['morning', 'midday', 'evening_class'],
         lines: ['实验记录本摊在桌上，同一组数据有两种笔迹。',
                 '陈屿的写法停在五月，后面几页是赵一鸣替他补的，日期都写在同一晚。',
                 '最后一页夹着一张便签：「下次自己来。」'],
         choice: '把记录本合上，记住了日期',
         reply: ['你把便签放回原处，位置对得很准。',
                 '那几页的数据没有错，连涂改都按同一套规矩。',
                 '补记录的人显然不是第一次做这件事。'],
         effects: [{ addClue: 'cl-logs' }, { addStress: 1 }] }),

    // ══════════════ 第三章：走廊里的半句话（周 11–16，4 条）══════════════
    mk({ id: 'cs-08', week: [11, 18],
         loc: ['lib', 'lib24', 'club'],
         slot: ['midday', 'evening_class', 'golden'],
         lines: ['林知遥把笔记本转过来，屏幕上是校刊后台的发布记录。',
                 '「发帖时间晚上十点，地址是校园网。」她用笔尖点了点用户名那一栏。',
                 '「那会儿赵一鸣在宿舍。记录我只留到这一步，你别让我难做。」'],
         choice: '把发布记录抄进自己的本子',
         reply: ['她看着你抄完，才把电脑合上。',
                 '「你查到这个，说明你要么快查完了，要么该停了。」',
                 '「收到回一下。」她说的是查完之后。'],
         effects: [{ addClue: 'cl-ip' }, { addAffection: ['npc_lin', 3] },
                   { addStress: 2 }] }),
    mk({ id: 'cs-09', week: [12, 18],
         loc: ['dorm'],
         slot: ['morning', 'midday', 'evening_class', 'golden'],
         lines: ['宿舍的垃圾桶里压着几张写废的纸，最上面那张被撕成了两半。',
                 '同一句话改了四个版本，最后一版边上写着「发不发」，笔迹是赵一鸣的。',
                 '纸背面印着打印店的价目表，最便宜的那种。'],
         choice: '把纸片捡起来拼好',
         reply: ['你拼了三次才拼对顺序，胶带是借隔壁宿舍的。',
                 '四个版本里，最早那版写了名字，后来被划掉了。',
                 '门外有钥匙声，你把纸片塞进了抽屉。'],
         effects: [{ addClue: 'cl-draft' }, { addStress: 3 }] }),
    mk({ id: 'cs-10', week: [11, 18],
         loc: ['tea_street', 'mall'],
         slot: ['midday', 'evening_class', 'golden'],
         lines: ['小满把排班表翻过来给你看，背面空白处记着一串课名和时间。',
                 '「不是我的字。」她说，「有人拿这张纸垫着记东西，忘了擦。」',
                 '课名后面画着勾，和出勤表上空的那几格对得上。'],
         choice: '问她还记不记得是谁',
         reply: ['「上周这个点，坐窗边，点了最便宜的那杯。」她回答得很快。',
                 '「别问我脸，我记单不记人。」',
                 '她把排班表翻回去，压在一摞杯盖下面。'],
         effects: [{ addClue: 'cl-shift' }, { addAffection: ['npc_xiaoman', 1] },
                   { addStress: 1 }] }),
    mk({ id: 'cs-11', week: [12, 18],
         loc: ['tea_street', 'night_market', 'mall'],
         slot: ['evening_class', 'golden'],
         lines: ['夜市收摊前，小满把手机扣在筐上，压低了声音。',
                 '「替课群的价目表我抄了一份：代答到三十，代签到二十，实验报告另算。」',
                 '「群里最活跃的那个从不接自己班的单，你说怪不怪？」'],
         choice: '把价目表拍下来，不追问',
         reply: ['她伸手挡住镜头，又放下：「别拍到我的排班表。」',
                 '照片里只有价目表，最后一行写着「月底涨价」。',
                 '你把手机收起来，她已经开始数签子了。'],
         effects: [{ addClue: 'cl-group' }, { addAffection: ['npc_xiaoman', 2] },
                   { addStress: -1 }] })
  ];

  // 独立桶：与 scripted/eventsMain/ambient/eventsSocial 并列，由 js/events.js pool() 末位并入。
  root.Game.data.eventsCase = caseEvents;
})(typeof globalThis !== 'undefined' ? globalThis : this);
