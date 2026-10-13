// data/courses.js
(function (root) {
  'use strict';
  root.Game = root.Game || {};
  root.Game.data = root.Game.data || {};
  // meets 为 {day:1..7, slot:morning|midday|evening_class|golden}。
  // P3a 三新字段（spec §2.2）：popularity 抢课档；reviewNeed{mid,final} 复习需求段数
  // （总纲 §3.2 硬度表：水0/1 普通2/4 实验2/5 硬3/6）；subjectGag 考试模板占位梗文本（可整批换）。
  // P3b 变更（用户 2026-10-10 拍板，R-P3b-1）：
  //  · required:true —— 教务保底必修池 6 条（math/phys/stats/ideolog/pe/mil，计 14 学分），
  //    不进抽样池，settle 成功后恒进课表并全程参与上课/复习/考试；
  //  · group:'<cid>' —— 同一门课的多老师班次条目，投豆互斥（同组只留一中签者，见 enrollment.js）；
  //  · star 改挂专业课（ds_w/comp/dist 三条恒定；econs/writing 降 hot）。
  //  · category 三值 major|lab|free，仅可抢条目携带（保底组判据是 required===true）；
  //    分组文案见 js/ui.js 的组名常量（引擎/内容分离，分类归数据面）。
  // P3d 变更（用户 2026-10-13 指令「周末不要给我安排课」）：周末零课，day6/day7 全迁出。
  // V2b 变更（用户 2026-10-13 指令「黄金段别给我排课 + 同一时段只能选一节课」）：
  //  · 黄金段恒空——总纲 §2.1「golden 不排课」口径恢复：golden 是玩家自由时间，任何课不占。
  //  · 5 门原黄金段课按类型归位：思政→1晚、体育→1中（必修独占格）；李班→4早、分布式→5中、
  //    历史→5晚（专业/公共选修，与并列课同段二选一）。
  //  · 并列择一（同段两门·玩家只能选一节）：4早 csadv|ds_l、2中 cs|ds_w、5中 eng|dist、
  //    2晚 econs|psycho、5晚 history|comp；lab/elec 拆单列于 3晚/4晚（不与必修撞格）。
  //  · 新模型「一时段一课」：同 (day,slot) 可并列多门选修，但玩家只能选其中一节——UI 投注
  //    互斥（applyBet）+ 引擎冲突闸（enrollment.settle / timeConflicts）双保险，零额外 rng。
  // 排课容量：工作日 5×3=15 格（早/中/晚），必修独占 8 格，12 门选修铺余 7 格（5 格各并列 2 门）；
  // meets:[] 6 门（seminar/art/writing/photo/ml/mil）。文件序即 requiredCourses() 输出序不变。
  root.Game.data.courses = [
    { id: 'math', room: '文史楼215',  name: '高等数学',   credits: 4, hardness: 'hard',   gpaCap: 96,
      meets: [{day:1,slot:'morning'},{day:3,slot:'morning'}],
      energyCost: 14, fatigueWeek: 3, teacher: '王立诚',     rollcallTendency: 'high',
      popularity: 'cold', reviewNeed: {mid:3, final:6}, subjectGag: ['级数敛散性', '中值定理'],
      required: true },
    { id: 'phys', room: '理科大楼A301',  name: '大学物理',   credits: 3, hardness: 'hard',   gpaCap: 96,
      meets: [{day:2,slot:'morning'},{day:4,slot:'midday'}],
      energyCost: 14, fatigueWeek: 3, teacher: '陈曜',       rollcallTendency: 'high',
      popularity: 'cold', reviewNeed: {mid:3, final:6}, subjectGag: ['转动惯量', '麦克斯韦方程组'],
      required: true },
    { id: 'cs', room: '田家炳B502',    name: '程序设计',   credits: 3, hardness: 'normal', gpaCap: 92,
      meets: [{day:2,slot:'midday'}],
      energyCost: 9, fatigueWeek: 1, teacher: '刘知远',     rollcallTendency: 'mid',
      popularity: 'normal', reviewNeed: {mid:2, final:4}, subjectGag: ['指针越界', '递归爆栈'],
      category: 'major', group: 'cs' },
    { id: 'eng', room: '文史楼108',   name: '大学英语',   credits: 2, hardness: 'normal', gpaCap: 92,
      meets: [{day:5,slot:'midday'}],
      energyCost: 9, fatigueWeek: 1, teacher: '张启文',     rollcallTendency: 'mid',
      popularity: 'normal', reviewNeed: {mid:2, final:4}, subjectGag: ['视译长难句', '单词拼写'],
      category: 'free' },
    { id: 'lab', room: '理科大楼实验1',   name: '物理实验',   credits: 1, hardness: 'lab',    gpaCap: 90,
      meets: [{day:3,slot:'evening_class'}],
      energyCost: 10, fatigueWeek: 2, teacher: '孙梦洁',     rollcallTendency: 'high',
      popularity: 'normal', reviewNeed: {mid:2, final:5}, subjectGag: ['示波器纹路', '数据处理'],
      category: 'lab' },
    { id: 'elec', room: '理科大楼实验3',  name: '电路实验',   credits: 1, hardness: 'lab',    gpaCap: 90,
      meets: [{day:4,slot:'evening_class'}],
      energyCost: 10, fatigueWeek: 2, teacher: '赵长林',     rollcallTendency: 'high',
      popularity: 'cold', reviewNeed: {mid:2, final:5}, subjectGag: ['基尔霍夫方程', '面包板接线'],
      category: 'lab' },
    { id: 'seminar', room: '思群堂', name: '通识讲座', credits: 1, hardness: 'soft',   gpaCap: 88,
      meets: [],                                              // P3b：无固定排段（水课改线上课形制，见文件头）
      energyCost: 5,  fatigueWeek: 0, teacher: '钱曾',      rollcallTendency: 'low',
      popularity: 'cold', reviewNeed: {mid:0, final:1}, subjectGag: ['听讲心得'],
      category: 'free' },
    { id: 'art', room: '俊秀楼音乐厅',   name: '艺术鉴赏',   credits: 1, hardness: 'soft',   gpaCap: 88,
      meets: [],                                              // P3b：5中让位 ds_w（简报冲突链裁定），改无固定排段
      energyCost: 5,  fatigueWeek: 0, teacher: '周雅雯',     rollcallTendency: 'low',
      popularity: 'cold', reviewNeed: {mid:0, final:1}, subjectGag: ['流派辨认'],
      category: 'free' },
    { id: 'stats', room: '文史楼215', name: '概率统计',   credits: 3, hardness: 'hard',   gpaCap: 96,
      meets: [{day:3,slot:'midday'},{day:5,slot:'morning'}],
      energyCost: 14, fatigueWeek: 3, teacher: '吴敏',       rollcallTendency: 'high',
      popularity: 'cold', reviewNeed: {mid:3, final:6}, subjectGag: ['中心极限定理', '假设检验'],
      required: true },
    { id: 'psycho', room: '文冯楼101', name: '普通心理学', credits: 2, hardness: 'normal', gpaCap: 92,
      meets: [{day:2,slot:'evening_class'}],
      energyCost: 9, fatigueWeek: 1, teacher: '林嘉懿',     rollcallTendency: 'mid',
      popularity: 'normal', reviewNeed: {mid:2, final:4}, subjectGag: ['巴甫洛夫的狗', '短期记忆容量'],
      category: 'free' },
    { id: 'econs', room: '文科大楼401', name: '经济学原理', credits: 2, hardness: 'normal', gpaCap: 92,
      meets: [{day:2,slot:'evening_class'}],
      energyCost: 9, fatigueWeek: 1, teacher: '何俊',       rollcallTendency: 'mid',
      popularity: 'hot', reviewNeed: {mid:2, final:4}, subjectGag: ['机会成本', '弹性曲线'],
      category: 'free' },
    { id: 'writing', room: '文史楼305', name: '大学写作', credits: 2, hardness: 'soft',   gpaCap: 88,
      meets: [],                                              // P3b：7晚课让位 dist，改无固定排段
      energyCost: 5,  fatigueWeek: 0, teacher: '罗文志',     rollcallTendency: 'low',
      popularity: 'hot', reviewNeed: {mid:0, final:1}, subjectGag: ['命题作文'],
      category: 'free' },
    { id: 'photo', room: '俊秀楼暗房', name: '摄影基础',   credits: 1, hardness: 'soft',   gpaCap: 88,
      meets: [],                                              // P3b：简报 4中 与保底 phys(4中) 撞段且 21 格无空位，改无固定排段
      energyCost: 5,  fatigueWeek: 0, teacher: '严晓彤',     rollcallTendency: 'low',
      popularity: 'cold', reviewNeed: {mid:0, final:1}, subjectGag: ['曝光三要素'],
      category: 'free' },
    { id: 'history', room: '文史楼301', name: '中国近代史', credits: 3, hardness: 'normal', gpaCap: 92,
      meets: [{day:5,slot:'evening_class'}],                          // V2b：历史归晚间（用户 2026-10-13「思政历史全安排在晚上」），黄金段腾空
      energyCost: 9, fatigueWeek: 1, teacher: '邓宁',       rollcallTendency: 'mid',
      popularity: 'cold', reviewNeed: {mid:2, final:4}, subjectGag: ['时间线默写'],
      category: 'free' },
    // ---- P3b 新增 9 条（保底 3 + 可抢 6），表序追加，不动既有条目位置 ----
    { id: 'ideolog', room: '文科大楼201', name: '思想政治', credits: 2, hardness: 'normal', gpaCap: 92,
      meets: [{day:1,slot:'evening_class'}],                          // V2b：思政归晚间独占格（econs 让至 2 晚）
      energyCost: 9, fatigueWeek: 1, teacher: '冯楠',       rollcallTendency: 'high',
      popularity: 'cold', reviewNeed: {mid:2, final:4}, subjectGag: ['名词解释默写'],
      required: true },
    { id: 'pe', room: '体育馆',    name: '体育',       credits: 1, hardness: 'soft',   gpaCap: 88,
      meets: [{day:1,slot:'midday'}],                          // V2b：体育归下午（用户「体育安排在下午」），cs 让至 2 中
      energyCost: 5,  fatigueWeek: 0, teacher: '郑国强',     rollcallTendency: 'high',
      popularity: 'cold', reviewNeed: {mid:0, final:1}, subjectGag: ['体能测试'],
      required: true },
    { id: 'mil', room: '网教中心',   name: '军事理论',   credits: 1, hardness: 'soft',   gpaCap: 88,
      meets: [],                                               // P3d：用户令周末不排课，军事理论转无固定排段网课形制
      energyCost: 5,  fatigueWeek: 0, teacher: '施远',       rollcallTendency: 'low',
      popularity: 'cold', reviewNeed: {mid:0, final:1}, subjectGag: ['轻武器常识'],
      required: true },
    { id: 'csadv', room: '田家炳B503', name: '程序设计（进阶）', credits: 3, hardness: 'normal', gpaCap: 92,
      meets: [{day:4,slot:'morning'}],
      energyCost: 9, fatigueWeek: 1, teacher: '高见',       rollcallTendency: 'mid',
      popularity: 'normal', reviewNeed: {mid:2, final:4}, subjectGag: ['内存泄漏定位', '模板元编程'],
      category: 'major', group: 'cs' },
    { id: 'ds_w', room: '理科大楼B201',  name: '数据结构（王教授班）', credits: 3, hardness: 'hard', gpaCap: 96,
      meets: [{day:2,slot:'midday'}],
      energyCost: 14, fatigueWeek: 3, teacher: '王厚霖',     rollcallTendency: 'high',
      popularity: 'star', reviewNeed: {mid:3, final:6}, subjectGag: ['红黑树旋转', '图的存储'],
      category: 'major', group: 'ds' },
    { id: 'ds_l', room: '理科大楼B205',  name: '数据结构（李副教授班）', credits: 3, hardness: 'hard', gpaCap: 92,
      meets: [{day:4,slot:'morning'}],                          // V2b：李班归上午（专业），与 csadv 同时段（一时段一课·二选一）
      energyCost: 14, fatigueWeek: 3, teacher: '李慕光',     rollcallTendency: 'mid',
      popularity: 'hot', reviewNeed: {mid:3, final:6}, subjectGag: ['红黑树旋转', '图的存储'],
      category: 'major', group: 'ds' },
    { id: 'comp', room: '田家炳A404',  name: '编译原理',   credits: 3, hardness: 'hard',   gpaCap: 96,
      meets: [{day:5,slot:'evening_class'}],                   // V2b：编译归 5 晚（与 history 并列·二选一）
      energyCost: 14, fatigueWeek: 3, teacher: '程一鸣',     rollcallTendency: 'high',
      popularity: 'star', reviewNeed: {mid:3, final:6}, subjectGag: ['语法分析表', '寄存器分配'],
      category: 'major' },
    { id: 'dist', room: '理科大楼B310',  name: '分布式系统', credits: 3, hardness: 'hard',   gpaCap: 96,
      meets: [{day:5,slot:'midday'}],                          // V2b：分布式归下午（专业），与 ds_w 同时段（一时段一课·二选一）
      energyCost: 14, fatigueWeek: 3, teacher: '唐浩',       rollcallTendency: 'mid',
      popularity: 'star', reviewNeed: {mid:3, final:6}, subjectGag: ['一致性哈希', '拜占庭将军'],
      category: 'major' },
    { id: 'ml', room: '田家炳A406',    name: '机器学习导论', credits: 2, hardness: 'normal', gpaCap: 92,
      meets: [],                                               // P3b：简报明示 21 格无空位、冲突排查义务交实现者 ⇒ 无固定排段
      energyCost: 9, fatigueWeek: 1, teacher: '梅文',       rollcallTendency: 'mid',
      popularity: 'hot', reviewNeed: {mid:2, final:4}, subjectGag: ['梯度下降直觉', '过拟合画像'],
      category: 'major' }
  ];
})(typeof globalThis !== 'undefined' ? globalThis : this);
