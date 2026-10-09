// data/events/ambient.js — P2 氛围事件 B 档模板占位 2 条（期末周·校医院焦虑题材；A 档内容在 P3/P4）
// 抽样条件与 10 条 scripted 无交集：location 'clinic' 不在任何 scripted 的 where.location 中
// （最接近的 sc-008 为 counselor/midday/[5,15]，地点不同即互斥）；id 前缀 amb- 不与 sc-/mn- 撞。
// effects 只用旧三原子（addResource/addStress/flag），attr 键零出现；examWindow 数据侧不出现。
(function (root) {
  'use strict';
  root.Game = root.Game || {};
  root.Game.data = root.Game.data || {};
  root.Game.data.ambient = [
    { id: 'amb-001', layer: 'ambient', source: 'external', once: true, weight: 3,
      when: { week: [17, 18], slot: ['midday'], location: 'clinic' },
      scene: { bg: null, portrait: null, lines: [
        '期末周,校医院输液室一排人,咳嗽声和翻书声混在一起。',
        '邻床举着手机外放专业课录音,声音压不过点滴的滴答。'] },
      choices: [
        { text: '听完这一章再走',
          reply: { lines: ['你把椅子挪近了一点。', '一章听完,重点顺手记在了病历背面。',
                          '护士过来看了一眼,没说话,把流速调慢了两格。'] },
          effects: [{ addStress: -2 }, { flag: 'clinic_listen' }] },
        { text: '拔掉针,回宿舍背书',
          reply: { lines: ['你按住棉球,签了提前离院。', '走廊冷风一吹,人清醒了一半。',
                          '背到第三章时,困意又追了上来。'] },
          effects: [{ addResource: ['fatigue', 5] }, { addStress: 1 }, { flag: 'clinic_leave_early' }] } ] },
    { id: 'amb-002', layer: 'ambient', source: 'leisure', once: true, weight: 2,
      when: { week: [17, 18], slot: ['midday'], location: 'clinic' },
      scene: { bg: null, portrait: null, lines: [
        '候诊队伍纹丝不动,墙上电子屏只剩半个字在闪。',
        '桌上一本健康宣教册,你从口腔溃疡翻到了考前焦虑专页。'] },
      choices: [
        { text: '把宣教册看完',
          reply: { lines: ['考前焦虑那页写着:规律作息,适度运动,及时求助。',
                          '你默默撕下那一页,夹进随身单词书。', '叫号声响起,你已经站到窗口前。'] },
          effects: [{ addStress: -3 }, { flag: 'clinic_pamphlet' }] },
        { text: '顺便去隔壁药房买盒润喉糖',
          reply: { lines: ['润喉糖两盒,结账时你多买了对熬夜的人不友好的那款。',
                          '糖化得比背书记忆快。', '回自习室的路上,嗓子确实松了一点。'] },
          effects: [{ addResource: ['money', -9] }, { addStress: -1 }, { flag: 'clinic_throat_candy' }] } ] }
  ];
})(typeof globalThis !== 'undefined' ? globalThis : this);
