// data/endings.js — P3a 代表结局 6+兜底（spec §2.3；D-P3a-13：不引用具名 NPC，只用「你」与群像）。
// cond 维度区间按 js/endings.js 五维公式（Task7 钉值域）；挂科警告走 require.minFails 硬闸；
// 恒真兜底=无 cond 无 require 的 ed-nothing（与引擎内置兜底同 id，数据缺席语义一致）。
(function (root) {
  'use strict';
  root.Game = root.Game || {};
  root.Game.data = root.Game.data || {};
  root.Game.data.endings = [
    { id: 'ed-warning', require: { minFails: 2 },
      title: '学籍警告',
      lines: ['两门课的红灯亮在成绩页上。', '辅导员把你叫到办公室，谈话不长，但很具体。',
              '下学期从补考表开始排。你没有被判负，只是被要求重新出示证据。',
              '把这一页记下——它是这本日历里最贵的一页。'] },
    { id: 'ed-discipline', title: '自律之路', priority: 10,
      cond: { academic: { min: 84 } },
      lines: ['图书馆的闭馆音乐成了你的固定节目。', '课表上的每一个格子都被人认真填过。',
              '成绩单不是你的全部，但它确实是你一部分生活的收据。',
              '你把这学期过成了一条笔直的线。'] },
    { id: 'ed-selfreliant', title: '钱包与精神都满', priority: 3,
      cond: { selfreliance: { min: 70 }, academic: { max: 83 } },
      lines: ['工资到账的提示音和早八的闹钟，你全都设过。',
              '账本上的结余比月初厚，快递盒里有给自己买的第一把伞。',
              '花自己挣的钱那天，食堂的菜都更有滋味。',
              '你把日子往自立的方向推了一格。'] },
    { id: 'ed-experience', title: '走过半个城市', priority: 10,
      cond: { experience: { min: 70 } },
      lines: ['地图上的图钉比学期初密。', '你在陌生的站台换过末班车，也在小馆子里当过熟客。',
              '这座城市从你的背景板，变成了你的场景。'] },
    { id: 'ed-compassion', title: '有人同行', priority: 10,
      cond: { network: { min: 40 } },
      lines: ['有人记得你不吃香菜，有人替你占过座。',
              '深夜的对话框亮过，第二天照旧一起走那条路。',
              '这学期最难的部分，你没有一个人扛。'] },
    { id: 'ed-balance', title: '走钢丝的人', priority: 5,
      cond: { academic: { min: 50, max: 83 }, self: { min: 45 }, selfreliance: { min: 40 } },
      lines: ['没有哪一维在为你鼓掌，也没有哪一维在为你拉警报。',
              '你在课业、社团和夜宵摊之间来回摆渡，一次都没掉下去。',
              '走钢丝的人不问风往哪吹，只问下一步落脚在哪。'] },
    { id: 'ed-nothing', title: '什么都没发生的一学期',
      lines: ['一学期翻页，没有大事发生。', '没有掌声，也没有事故，日历安安静静走完了。',
              '你把这段日子原样收进抽屉——它也是你活过的一季。'] },
    // P3c W4 文本波：早定局专属结局（js/endings.js appliesTo 的 endReason 型；
    // docs/2026-10-12-夜间自主工作记录.md §「留 P4」项销账——A2 收口时 data 侧无 endReason
    // 条目，中途定局只能领内置兜底）。
    // 条件串 = 'credits_early'，**写入方在本波不存在**：state 无学分聚合字段、
    // rules.evalWhen 无 credits 面、effects 也无从判定「提前修满」——触发归引擎
    // （选课结算侧或 content 事件 { endGame: 'credits_early' }），本条只把结局文本补齐。
    // lines 钉 5 行（js/checker.js missing-ending-lines 上限 5，与简报 5~8 行取交集）。
    // 口径：不暗贬（不写「你错过了什么」），也不钦定成功（不写「你赢了」）——
    // 只把「格子先填完、段却还没花掉」这件事实摆出来。
    { id: 'ed-early-credits', cond: { endReason: { eq: 'credits_early' } },
      title: '提前翻完的日历',
      lines: ['教务系统里那一行字亮得比校历早。',
              '课表上的格子先被填完，剩下的段没人替你安排。',
              '你连着三天不知道该把它们给谁——六楼的灯还开着，活动中心的钥匙还在原处。',
              '钱没花完，话没说完，排班表背面还留着空白天。',
              '日历在这一格合上：不是被判定结束，是被你提前过完了。'] }
  ];
})(typeof globalThis !== 'undefined' ? globalThis : this);
