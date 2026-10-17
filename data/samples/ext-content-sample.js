// data/samples/ext-content-sample.js — §4「填表扩能」的**可抄可验证**范例
// 目标口径点名要「Mock 2 个示范角色 + 3 个示范大学地点」。这份文件就是那份 mock：
// 它是真数据（不是文档里的伪代码），且被 tests/sample-content.test.js 并进引擎跑
// checker + 假 DOM 挂载 + 同种子复放 ⇒ 范例本身受回归保护，写坏了会红，不会烂成假模板。
//
// 三种用法：
//  1) 抄：把下面各段整条搬进对应 data/ 文件（注释里写了落点），这是正式扩充的姿势；
//  2) 玩：在 index.html 的 data 段末尾加一行
//     <script src="data/samples/ext-content-sample.js"></script>，再在 js/ui.js 之前
//     加一行 <script>Game.data.contentSample.install()</script>，即可在浏览器里看到
//     新地点/新人物/新事件直接生效（零改 js）；
//  3) 测：node tests/run.js（本文件不在 index.html 里，装完即还原，不污染现网数据）。
//
// 落点一览：locations → data/locations.js 数组尾；locAssets → 同文件 locAssets 表；
// npcs / npcAssets → data/npcs.js 两处；scripted → data/events/scripted.js；
// ambient → data/events/ambient.js；抵达旁白 → data/locNarration.js。
(function (root) {
  'use strict';
  root.Game = root.Game || {};
  root.Game.data = root.Game.data || {};

  // ---- ① 3 个示范大学地点（结构与 data/locations.js 的 loc() 工厂产出逐字同形）----
  // campus: 'in' 校园鸟瞰图 / 'out' 城市鸟瞰图（决定地图视图与「出校门」切换归属）
  // travelSegmentsFromDorm: 从宿舍走过去要占几段（0 = 宿舍本楼）
  // openSlots: 允许抵达的时段（上午/下午/晚上/夜间）；unlockedActions: 该地可做的行动 id
  var locations = [
    { id: 'demo_garden', name: '蔷薇园', region: '校内自然', campus: 'in',
      travelSegmentsFromDorm: 1, openSlots: ['morning', 'midday', 'evening_class', 'golden'],
      unlockedActions: ['rest', 'social', 'study'] },
    { id: 'demo_observation', name: '天文台', region: '教学区', campus: 'in',
      travelSegmentsFromDorm: 2, openSlots: ['evening_class', 'golden'],
      unlockedActions: ['social', 'leisure'] },
    { id: 'demo_sweets', name: '老巷糖水铺', region: '校外商业', campus: 'out',
      travelSegmentsFromDorm: 2, openSlots: ['midday', 'evening_class', 'golden'],
      unlockedActions: ['meal', 'social', 'leisure'] }
  ];

  // ---- ② 上面 3 地的视觉绑定（bg 只写图名键，路径由呈现层统一拼）----
  // 范例故意复用仓库里已有的图（bg-park / bg-classroom / bg-river-night）——
  // 你自己的新地点请把键改成新图名并把 png 放进 assets/img/bg/。
  var locAssets = {
    demo_garden: { bg: 'bg-park', x: 56, y: 26 },
    demo_observation: { bg: 'bg-classroom', x: 80, y: 44 },
    demo_sweets: { bg: 'bg-river-night', x: 64, y: 26 }
  };

  // ---- ③ 2 个示范角色 ----
  // schedule 键 = '<day 1-7>-<slot>'，值必须 ≥2 个候选地点（单候选=必出，「靠推断堵人」失效，
  // checker 记 bad-schedule-row）；引用的 loc 必须真实存在（含本范例自己的新地点）。
  var npcs = [
    { id: 'npc_poet', name: '沈语', archetype: '文学社社长', source: 'academic',
      romance: true,
      portraits: { neutral: 'demo-poet-neutral', happy: 'demo-poet-happy' },
      schedule: {
        '2-midday': [{ loc: 'demo_garden', w: 6 }, { loc: 'lib', w: 4 }],
        '5-golden': [{ loc: 'demo_observation', w: 5 }, { loc: 'lake', w: 5 }]
      },
      stageThresholds: { 1: 8, 2: 24, 3: 46, 4: 70 } },
    { id: 'npc_aunt', name: '周姨', archetype: '糖水铺老板娘', source: 'external',
      romance: false,
      portraits: { neutral: 'demo-aunt-neutral' },
      schedule: {
        '3-evening_class': [{ loc: 'demo_sweets', w: 6 }, { loc: 'store', w: 4 }],
        '7-midday': [{ loc: 'demo_sweets', w: 5 }, { loc: 'canteen1', w: 5 }]
      },
      stageThresholds: { 1: 6, 2: 20, 3: 40, 4: 66 } }
  ];

  // ---- ④ 2 人的立绘差分绑定（stem + 表情→实际文件）----
  // 素材未到位时可以先借现有立绘（下面就是这个做法）；只有 angry 差分缺失时把 angry 指到 worried。
  var npcAssets = {
    npc_poet: { stem: 'p-senior',
      moods: { neutral: 'neutral', happy: 'happy', worried: 'worried', angry: 'worried' } },
    npc_aunt: { stem: 'p-lab',
      moods: { neutral: 'neutral', happy: 'neutral', worried: 'worried', angry: 'angry' } }
  };

  // ---- ⑤ 专属剧情：1 条人物线小剧场（带选项 + 逐句演出 + 配音键 + 效果原子）----
  var scripted = [
    { id: 'demo-poet-001', layer: 'scripted', source: 'academic', once: false, weight: 3,
      when: { week: [2, 14], slot: ['midday', 'golden'],
              location: ['demo_garden', 'demo_observation'],
              npc: { npc_poet: { affection: '>=6' } } },
      scene: {
        bg: 'bg-park', npc: 'npc_poet', portrait: 'happy',
        lines: ['她把稿纸压在石子底下，怕风把句子吹散。',
                '「你也是来抄诗的，还是来看云的？」',
                '园子里的蔷薇掉了一地，她一朵都没捡。'],
        cams: ['in', null, 'out'],
        voices: ['v-demo-poet-hello', '', '']
      },
      choices: [
        { text: '帮她按住稿纸',
          reply: { lines: ['她笑了一下，把最旧那张纸抽出来塞给你。',
                           '「拿着吧，写着玩的东西。」'], portrait: 'happy' },
          effects: [{ addAffection: ['npc_poet', 6] }, { addAttr: ['network', 1] },
                    { addStatus: 'st_coffee' }] },
        { text: '只看不搭话',
          reply: { lines: ['她也没抬头，风把两个人的沉默吹得很轻。',
                           '稿纸的边缘还是被石子压住了。'], portrait: 'worried' },
          effects: [{ addAttr: ['self', 1] }] }
      ] },
    // 一次性事件：once:true ⇒ 演过即从池里消失（consumedEvents 记账），示范「小里程碑」写法。
    { id: 'demo-aunt-001', layer: 'scripted', source: 'external', once: true, weight: 2,
      when: { week: [1, 18], slot: ['golden'], location: ['demo_sweets'] },
      scene: { lines: ['周姨把多出来的一碗糖水推过来，没收钱。',
                       '「念书的娃儿，别熬太晚。」'], bg: 'bg-river-night' },
      choices: [{ text: '道谢并付钱',
        reply: { lines: ['她只收了本金，另塞给你两颗陈皮糖。', '巷口的灯一直亮到你走远。'] },
        effects: [{ addResource: ['money', -8] }, { addStress: -4 },
                  { addAffection: ['npc_aunt', 4] }] }] }
  ];

  // ---- ⑥ 日常事件（氛围碎片）：地点 × 时段，无选项，演完即回计划相 ----
  var ambient = [
    { id: 'demo-amb-garden-golden', layer: 'ambient', source: 'none', once: false, weight: 2,
      when: { location: ['demo_garden'], slot: ['golden'] },
      scene: { bg: 'bg-park', lines: ['夜里蔷薇的气味比白天重。',
                                       '有人把没写完的句子留在长椅上。'] } },
    { id: 'demo-amb-sweets-midday', layer: 'ambient', source: 'leisure', once: false, weight: 1,
      when: { location: ['demo_sweets'], slot: ['midday', 'evening_class'] },
      scene: { bg: 'bg-river-night', lines: ['糖水的甜气顺着巷子飘出来。',
                                             '老板娘边算账边听收音机。'] } }
  ];

  // ---- ⑦ 抵达旁白：新地点也要配满 4 段（缺段则该段抵达是「裸移动」，不报错但没戏）----
  var locNarration = {
    demo_garden: {
      morning: ['清晨的园子只有鸟，石凳上还留着夜里的凉。'],
      midday: ['日头把蔷薇照得发白，蜂子嗡嗡地赶场。'],
      evening_class: ['放学的人流绕开这里，园子忽然安静下来。'],
      golden: ['夜里的蔷薇气味更冲，路灯把影子拉得很长。']
    },
    demo_observation: {
      morning: ['铁门半掩，楼梯间堆着没人认领的旧星图。'],
      midday: ['白天的望远镜只能看云，云也不给面子。'],
      evening_class: ['圆顶转开一条缝，有人在调赤经。'],
      golden: ['城市的灯光太亮，她还是把星表摊开了。']
    },
    demo_sweets: {
      morning: ['铺子还没开，门口的煤炉子先醒了。'],
      midday: ['午后的糖水最甜，老板帮你多舀了一勺。'],
      evening_class: ['巷子里亮起一排灯，糖水的味道飘到路口。'],
      golden: ['夜深了，只剩这一盏灯和一碗没喝完的糖水。']
    }
  };

  // 配音键 → 素材路径登记位（示范用；键未登记时 audio.js 全程静默不抛，见 js/audio.js）
  var voiceAssets = { 'v-demo-poet-hello': '' };

  root.Game.data.contentSample = {
    locations: locations, locAssets: locAssets,
    npcs: npcs, npcAssets: npcAssets,
    scripted: scripted, ambient: ambient,
    locNarration: locNarration, voiceAssets: voiceAssets,
    // 把上面各段并进运行中的 Game.data（幂等）；正式扩充请把内容抄进各 data 文件，
    // 那时本函数就不再需要了。
    install: function () {
      var D = root.Game.data, S = D.contentSample;
      if (S._installed) return false;
      S._installed = true;
      locations.forEach(function (l) { D.locations.push(l); });
      npcs.forEach(function (n) { D.npcs.push(n); });
      scripted.forEach(function (e) { D.scripted.push(e); });
      ambient.forEach(function (e) { D.ambient.push(e); });
      Object.keys(locAssets).forEach(function (k) { if (D.locAssets) D.locAssets[k] = locAssets[k]; });
      Object.keys(npcAssets).forEach(function (k) { if (D.npcAssets) D.npcAssets[k] = npcAssets[k]; });
      if (D.locNarration) Object.keys(locNarration).forEach(function (k) {
        D.locNarration[k] = locNarration[k];
      });
      if (D.config.AUDIO) Object.keys(voiceAssets).forEach(function (k) {
        D.config.AUDIO.voice[k] = voiceAssets[k];
      });
      if (D.content && D.content.invalidate) D.content.invalidate();   // 各模块索引重建
      return true;
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
