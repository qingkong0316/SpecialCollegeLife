// data/events/main.js — P2 主线事件 fixture（1 条占位 mn-001；A 档全量内容在 P3/P4）
(function (root) {
  'use strict';
  root.Game = root.Game || {};
  root.Game.data = root.Game.data || {};
  root.Game.data.eventsMain = [
    // 第 1 周周初必发、once:true 不可复抽。brief 原样 `when:{week:[1,1],day:null}` 的
    // day 键在生产 js/rules.js KNOWN 白名单外（rules.js:7-8 未知字段记 reason→拦），
    // 保留会永久挡死 mn-001；按"brief 与生产语义冲突以生产为准"收敛为仅 week。
    { id: 'mn-001', layer: 'main', source: 'academic', once: true, weight: 10,
      when: { week: [1, 1] },
      scene: { bg: 'dorm', lines: [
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
  ];
})(typeof globalThis !== 'undefined' ? globalThis : this);
