// data/skills.js — polish-loop 技能树数据面：把课程学习与课外实践抽象成四条可解锁线
// （总纲「学习/代码/运动/艺术」技能树要求的首次落地）。
// 形制纪律：
//  · 本文件只登记数据，零逻辑、零 rng——引擎侧 js/skills.js 单源消费。
//  · node.req 是 js/rules.js `when` 认得的子集（attrs / flags / week），门槛判定
//    直接交给 G.rules.evalWhen，数据面不自造比较符；比较符左边值来自 state.attrs
//    （js/effects.js ATTR_KEYS 五维），钳位区间是 config.ATTR_CAP=[0,10]，
//    所以门槛一律落在 1–10 这个真能到达的带上（实证见 tests/skills.test.js 的可达性钉）。
//  · node.mods 只允许既有三键 energyCap / energy / prepBonus（与 config.STATUSES 的
//    mods 词汇表同集合，三处消费口见 js/fatigue.js / js/main.js / js/exams.js）；
//    新键必须先在引擎演算点接线，不在本表凭空发明。
//  · node.unlockActions 的行动 id 必须 ∈ data/activities.js；修习后该行动并入
//    G.map.actionsAt(loc, state) 的可选列表，即「不必非得去它的原生地点才能做」。
(function (root) {
  'use strict';
  root.Game = root.Game || {};
  root.Game.data = root.Game.data || {};

  root.Game.data.skills = {
    lines: [
      { id: 'study', name: '学习', note: '把课内功夫练成出分的能力' },
      { id: 'code',  name: '代码', note: '把技术活变成能接手的实践' },
      { id: 'sport', name: '运动', note: '把身体练成扛得住日程的本钱' },
      { id: 'art',   name: '艺术', note: '把审美与表达开成课外实践的门路' }
    ],
    nodes: [
      // ---- 学习线：唯一直接改进「出分」的线（prepBonus 吃 exams.settleExam）----
      { id: 'sk_study_1', line: 'study', tier: 1, name: '高效自习',
        note: '自习不再只是坐着：期末卷面按复习完成度折分的那一档，多给你一点。',
        req: { attrs: { academic: '>=2' } }, cost: 2, mods: { prepBonus: 4 } },
      { id: 'sk_study_2', line: 'study', tier: 2, name: '错题复盘',
        note: '把做过的题再过一遍：出分再往上抬一档，代价是要先把「高效自习」修下来。',
        req: { attrs: { academic: '>=4' } }, prev: 'sk_study_1', cost: 3, mods: { prepBonus: 6 } },
      { id: 'sk_study_3', line: 'study', tier: 3, name: '考前心法',
        note: '大考前不慌：卷面加成最高的一档，只给学业真正开了窍的人。',
        req: { attrs: { academic: '>=7' } }, prev: 'sk_study_2', cost: 4, mods: { prepBonus: 9 } },

      // ---- 代码线：解锁实践行动（家教 = 用知识换钱；便利店排班 = 第一次稳定接单）----
      { id: 'sk_code_1', line: 'code', tier: 1, name: '讲义吃透',
        note: '功课硬到能带人：家教会（tutor）从此在任何一个地点都能接。',
        req: { attrs: { academic: '>=3' } }, cost: 2, unlockActions: ['tutor'] },
      { id: 'sk_code_2', line: 'code', tier: 2, name: '项目实战',
        note: '做过真东西：便利店排班（convenience）随处可接，顺手把知识折成一点卷面分。',
        req: { attrs: { academic: '>=5' } }, prev: 'sk_code_1', cost: 3,
        mods: { prepBonus: 3 }, unlockActions: ['convenience'] },
      { id: 'sk_code_3', line: 'code', tier: 3, name: '竞赛打样',
        note: '拿过一次名次：卷面加成与兼职档位同时抬头，门槛是学业真见底。',
        req: { attrs: { academic: '>=8' } }, prev: 'sk_code_2', cost: 4, mods: { prepBonus: 5 } },

      // ---- 运动线：只改进「体能」两口径（上限 energyCap / 隔天恢复 energy）----
      { id: 'sk_sport_1', line: 'sport', tier: 1, name: '规律晨跑',
        note: '作息被身体接住：一天的精力上限往上抬一截。',
        req: { attrs: { selfreliance: '>=2' } }, cost: 2, mods: { energyCap: 8 } },
      { id: 'sk_sport_2', line: 'sport', tier: 2, name: '体能储备',
        note: '连轴转也不易见底：精力上限再抬一截，和晨跑叠算。',
        req: { attrs: { selfreliance: '>=4' } }, prev: 'sk_sport_1', cost: 3, mods: { energyCap: 12 } },
      { id: 'sk_sport_3', line: 'sport', tier: 3, name: '长跑心性',
        note: '一夜睡得更透：每晚过日界时的精力恢复量额外多给一点。',
        req: { attrs: { self: '>=5' } }, prev: 'sk_sport_2', cost: 4, mods: { energy: 6 } },

      // ---- 艺术线：解锁课外实践行动（社团 / 奶茶社交 / 校外闲逛取材）----
      { id: 'sk_art_1', line: 'art', tier: 1, name: '社团露面',
        note: '敢在人前把自己交出去：社团活动（club）随处可去。',
        req: { attrs: { experience: '>=2' } }, cost: 2, unlockActions: ['club'] },
      { id: 'sk_art_2', line: 'art', tier: 2, name: '奶茶社交',
        note: '会挑地方也会谈天：喝奶茶（bubbletea）随处可约，体力也因此松一点。',
        req: { attrs: { network: '>=3' } }, prev: 'sk_art_1', cost: 3,
        mods: { energy: 3 }, unlockActions: ['bubbletea'] },
      { id: 'sk_art_3', line: 'art', tier: 3, name: '校外写生',
        note: '出门就是取材：校外闲逛（leisure）随处可行，精力上限也跟着放宽。',
        req: { attrs: { experience: '>=5' } }, prev: 'sk_art_2', cost: 4,
        mods: { energyCap: 6 }, unlockActions: ['leisure'] }
    ]
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
