// data/events/main.js — P2 主线事件 fixture（1 条占位 mn-001；A 档全量内容在 P3/P4）
// P3a Task11：追加选课指导 mn-002 + 考试模板工厂 28 条 + 出分仪式 2 条。
// P3b Task1：工厂 map 全表随 courses 位移 28→46（14→23 条目 ×2，保底课恒在 ⇒「全套参与」
// 由数据面自动达成，工厂代码零改动）；eventsMain 总数 32→50。
// 载入契约：本文件在 IIFE 顶层即消费 root.Game.data.courses（工厂展开发生于装载时），
// 所有装载本文件的上下文（index.html / tools/checker.html / 各测试清单）必须先载 data/courses.js。
(function (root) {
  'use strict';
  root.Game = root.Game || {};
  root.Game.data = root.Game.data || {};
  // ---- P3a 内容工厂（D-P3a-16：id=mn-exam-<phase>-<cid>；模板文本零具名 NPC，可整批换） ----
  function examEv(c, phase) {
    var win = phase === 'mid' ? [8, 8] : [18, 18];
    var gag = c.subjectGag[0] || '本学期内容';
    // 纯 ES5：计算属性名（ES2015）违本仓 IIFE-ES5 契约，改最小构建器等价语义。
    var hiWhen = {}; hiWhen.prep = {}; hiWhen.prep[c.id] = '>=90';
    // spec §2.2 知识点 flag 解锁 +6 档（终审 I-1）：形制同 rules.evalWhen flags 分支
    // （键即契约、值走存在性真值，checker.test §flags 钉用 true）；消费 sc-k-<cid>
    // 的 { flag: 'knowledge_<cid>' } 写入。仅此 flag 闸，无 prep 前置。
    var knWhen = {}; knWhen.flags = {}; knWhen.flags['knowledge_' + c.id] = true;
    var choices = [
      { text: '低配作答，写完就交',
        reply: { lines: ['题只做出来一半，剩下全靠编。', '交卷时笔芯刚好用完。'] },
        effects: [{ addStress: 2 }] },
      { text: '把会的全对上', when: hiWhen,
        reply: { lines: ['' + gag + '，恰好复习到过。', '笔走得太顺，不像运气。'] },
        effects: [{ addScore: [c.id, 3] }] },
      { text: '检查两遍再交',
        reply: { lines: ['第二遍真抓出一个符号错。', '交卷早了十分钟,走廊全是背书声。'] },
        effects: [{ addStress: 1 }] },
      { text: '把随堂那张清单掏出来', when: knWhen,
        reply: { lines: ['抽查那周的笔记正好派上用场。', '选择题几乎秒过,大题也手顺。'] },
        effects: [{ addScore: [c.id, 6] }] }
    ];
    return { id: 'mn-exam-' + phase + '-' + c.id, layer: 'main', source: 'academic',
      once: true, when: { week: win },
      examFor: c.id, examPhase: phase, gpaCap: c.gpaCap,
      scene: { bg: null, lines: ['《' + c.name + '》' +
        (phase === 'mid' ? '期中' : '期末') + '考试,' +
        (c.popularity === 'star' ? '考场挤到了走廊。' : '教室里只剩笔尖和翻卷子的声音。'),
        '题第一眼看的是' + gag + '。你默数三秒,开始动笔。'] },
      choices: choices };
  }
  function gradeEv(phase) {
    return { id: 'mn-grade-' + phase, layer: 'main', once: true,
      gradePhase: phase,
      when: { week: phase === 'mid' ? [8, 8] : [18, 18] },
      scene: { bg: null, lines: ['成绩公示页刷了三次才加载出来。',
        '有人欢呼,有人定格。你也点开了自己的。'] },
      choices: [ { text: '一行一行看过去',
        reply: { lines: ['有的数字对得起晚自习,有的对不起。', '你把页面关掉,去赶下一件事。'] } } ] };
  }
  var exams14 = [];
  root.Game.data.courses.forEach(function (c) {
    exams14.push(examEv(c, 'mid'));
    exams14.push(examEv(c, 'final'));
  });
  // mn-002 选课指导周。历史裁定：once:true 会经 seedMainline 抢注 golden 周窗、并永久
  // 改变 main 桶抽序，故保留 once:false。2026-10-29 内容波：原 week[1,18] + once:false
  // 让它在普通整局 golden 段重复 125 次；改为 week[1,4] + cooldownDays:9999（一局一次），
  // cooldown 由 events.js 消费，不改 once/桶序，既修重复又不碰 seedMainline 抽序钉。
  var mn002 = { id: 'mn-002', layer: 'main', source: 'academic', once: false,
    cooldownDays: 9999,
    when: { week: [1, 4], slot: ['golden'] },
    scene: { bg: null, lines: ['选课系统开放到最后一晚,教程帖被顶成了热帖。',
      '「热门课手慢无,冷门票别硬抢。」帖主ID你没见过。'] },
    choices: [
      { text: '按帖主清单排投注',
        reply: { lines: ['你把每门课的线猜了个数,存进备忘录。', '半信半疑,但比裸猜强。'] },
        effects: [{ flag: 'guide_followed' }] },
      { text: '关掉帖子,按自己感觉来',
        reply: { lines: ['感觉这种东西,抢课场上最不值钱。', '但你还是想信自己一次。'] },
        effects: [{ flag: 'guide_own' }] } ] };
  root.Game.data.eventsMain = [
    // 第 1 周周初必发、once:true 不可复抽。brief 原样 `when:{week:[1,1],day:null}` 的
    // day 键在生产 js/rules.js KNOWN 白名单外（rules.js:7-8 未知字段记 reason→拦），
    // 保留会永久挡死 mn-001；按"brief 与生产语义冲突以生产为准"收敛为仅 week。
    { id: 'mn-001', layer: 'main', source: 'academic', once: true, weight: 10,
      when: { week: [1, 1] },
      scene: { bg: 'bg-dorm', lines: [
        '开学第一周,辅导员的群发消息到了。',
        '「今晚班会,讲选课和防骗,不许翘。」'] },
      choices: [
        { text: '去班会',
          reply: { lines: ['礼堂挤得满满当当。', '学长把防骗 PPT 翻到了第 20 页。',
                          '你在下面打开了选课页面。'] },
          effects: [{ flag: 'attended_orientation' }] },
        { text: '翘了,先研究选课',
          reply: { lines: ['宿舍楼道里没人查。', '选课系统的倒计时还剩 47 分钟。',
                          '你安慰自己:班会回放会有链接的。'] },
          effects: [{ addStress: 5 }, { flag: 'skipped_orientation' }] } ] }
  ].concat(exams14).concat([gradeEv('mid'), gradeEv('final'), mn002]);
})(typeof globalThis !== 'undefined' ? globalThis : this);
