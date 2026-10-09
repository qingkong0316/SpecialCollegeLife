// data/events/wall-cards.draft.js — W-事件草稿池 表白墙/公告栏短卡（约 30 张, status:draft, 待人工审改）
// 用途: 轻量短卡, 可轮换贴进事件/旁白。tag ∈ 告白 | 寻物 | 猫 | 吐槽 | 通知。
// NPC 全占位身份（§15）, 无真人姓名, 不涉恋线关键节点与 A 档大事件。
(function (root) {
  'use strict';
  root.Game = root.Game || {};
  root.Game.data = root.Game.data || {};
  root.Game.data.wallCards = [
    { id: 'wall-001', status: 'draft', tag: '告白', card: '周二中午,三食堂门口把伞借给穿灰外套同学的路人:伞上有个二维码,扫出来是表白墙二维码,你这弯绕得比伞还长。' },
    { id: 'wall-002', status: 'draft', tag: '寻物', card: '寻丢失的耳机一只,白色,右耳。它大概率在某个洗衣机内仓里,独自听着水声。' },
    { id: 'wall-003', status: 'draft', tag: '猫', card: '操场那只橘猫今晚上了看台,坐第一排,看跑步的人像看一场不太精彩的演出。' },
    { id: 'wall-004', status: 'draft', tag: '吐槽', card: '打印店的「最终v3真的最终.docx」,是谁的杰作?出来,我们聊聊文件命名哲学。' },
    { id: 'wall-005', status: 'draft', tag: '通知', card: '水房本周末检修,请提前储水。提示:暖壶也是壶,桶也是桶,心态是最好的容器。' },
    { id: 'wall-006', status: 'draft', tag: '告白', card: '致每周一早八都坐在教五第三排靠窗、把笔记写得像印刷体的同学:你的字,比我的人生规划清楚。' },
    { id: 'wall-007', status: 'draft', tag: '寻物', card: '丢了一张饭卡,名字很陌生,照片很青涩。捡到请联系,卡里的三块八分你两块。' },
    { id: 'wall-008', status: 'draft', tag: '猫', card: '图书馆二楼的窗台已被猫正式登记为私有领地,进出请自带小鱼干,概不赊账。' },
    { id: 'wall-009', status: 'draft', tag: '吐槽', card: '澡堂的吹风机,风力全看心情,今天它心情是微风。建议:出门前看黄历。' },
    { id: 'wall-010', status: 'draft', tag: '通知', card: '快递点双十二期间营业时间调整为早八晚十一,取件码请截屏,雨天眼镜起雾不是你的错,是伞的错。' },
    { id: 'wall-011', status: 'draft', tag: '告白', card: '奶茶街排队时帮我带过位、穿藏蓝卫衣的同学:你的耐心,比那杯少冰的更让人记到第二天。' },
    { id: 'wall-012', status: 'draft', tag: '寻物', card: '寻一把黑色长柄伞,伞柄有咬痕。它不是被偷的,是被雨天顺走的,我理解,回来就好。' },
    { id: 'wall-013', status: 'draft', tag: '猫', card: '社团楼的猫学会开半掩的门了,社长宣布:门锁采购预算,本周从猫粮费里扣。' },
    { id: 'wall-014', status: 'draft', tag: '吐槽', card: '食堂的空气炒包菜,建议改名叫「回忆杀」,每次打都要先回忆一下刚才还有什么菜。' },
    { id: 'wall-015', status: 'draft', tag: '通知', card: '图书馆自习区「占座三日清」规定将于下周执行,桌上的书会收到认领台,像迟到的信终于被退信。' },
    { id: 'wall-016', status: 'draft', tag: '告白', card: '湖边傍晚练吉他、弹错同一个地方三次的那位:第三次的时候,风都替你不好意思了,但还在听。' },
    { id: 'wall-017', status: 'draft', tag: '寻物', card: '丢了一只手套,左手的。右手那只已在抽屉里绝食两天,请捡到的同学让它们团聚。' },
    { id: 'wall-018', status: 'draft', tag: '吐槽', card: '地铁口的共享单车堆,昨天是山,今天是海,骑出来的那一刻我学会了游泳。' },
    { id: 'wall-019', status: 'draft', tag: '猫', card: '水房的猫今天破例洗漱:它蹲在干燥的那格地砖上,看我们洗,眼神像查寝。' },
    { id: 'wall-020', status: 'draft', tag: '通知', card: '降温预警:请同学们自行添衣。校门口门帘已放下三分之二,剩下的三分之一留给勇气。' },
    { id: 'wall-021', status: 'draft', tag: '告白', card: '实验课上替我把仪器调平、连说明书都没翻就上手的那位搭档:你拧螺丝的样子,像在给世界校准。' },
    { id: 'wall-022', status: 'draft', tag: '寻物', card: '寻一个透明笔袋,内有铅笔一支、橡皮两角、勇气半块。拿走的人应该也用得着,还我就能行。' },
    { id: 'wall-023', status: 'draft', tag: '吐槽', card: '电梯早高峰,我到了三轮都没上去,现在和楼梯的关系,像极了我和选课系统。' },
    { id: 'wall-024', status: 'draft', tag: '猫', card: '夜市的猫跟摊主混熟了,现在蹲在卤味摊前,像一位微服私访的质检员。' },
    { id: 'wall-025', status: 'draft', tag: '通知', card: '24h 自习区空调进入轮值制,每人一天定温度。附:怕冷组今晚投票已通过,毯子自备。' },
    { id: 'wall-026', status: 'draft', tag: '告白', card: '雨夜把伞让给陌生同学、自己在屋檐下抖的那位:你的湿肩膀,是我这周看过最帅的姿势。' },
    { id: 'wall-027', status: 'draft', tag: '寻物', card: '寻找昨天落在长椅上的半包饼干,以及和我一起坐在那儿的另一位:饼干可以不要,人下次别等。' },
    { id: 'wall-028', status: 'draft', tag: '吐槽', card: '小卖部最后一份关东煮被我和同学同时伸手那晚,店员建议我们猜拳——他说这话时,眼里有光。' },
    { id: 'wall-029', status: 'draft', tag: '通知', card: '礼堂本周末演出后台缺两名志愿者,包一瓶水、一句谢谢,和一段「今天白干但很轻松」的体验。' },
    { id: 'wall-030', status: 'draft', tag: '猫', card: '操场球门下的猫胖到新轮廓:保安说像充电器,我说像暖手宝,它说像它自己的。' },
    { id: 'wall-031', status: 'draft', tag: '告白', card: '给把「早八别睡」写在白板公共目标后面的同学:太阳画得歪,但那行字让我直了一周。' },
    { id: 'wall-032', status: 'draft', tag: '吐槽', card: '断网那晚全楼举手机找信号,走廊像一片倒着长的草。网好了,草散了,牌桌还在。' },
    { id: 'wall-033', status: 'draft', tag: '寻物', card: '一本高数下册丢在某个座位,第 37 页折了角,那是我的进度,也是我的下限。捡到者,可抄走。' },
    { id: 'wall-034', status: 'draft', tag: '通知', card: '宿舍区灭蟑周末行动,请收好食物、人走门开。提示:零食柜不是你家的保险箱,这次它真的会被查。' }
  ];
})(typeof globalThis !== 'undefined' ? globalThis : this);
