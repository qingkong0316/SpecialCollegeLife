(function (root) {
  'use strict';
  root.Game = root.Game || {};
  root.Game.data = root.Game.data || {};
  // 2026-10-29 内容原子构造器：micro-event（once:false + cooldownDays）与校园节点（once:true）。
  // 只吃既有 effects 原子（addAttr/addResource/addStress），不新增 flag，避免刷爆旗标注册表。
  function ac(text, lines, effects) {
    return { text: text, reply: { lines: lines, portrait: null }, effects: effects || [] };
  }
  function amb(id, loc, slot, week, weight, lines, choices, cooldownDays) {
    var o = { id: id, layer: 'ambient', source: 'external', once: false, weight: weight,
      when: {}, scene: { bg: null, portrait: null, lines: lines }, choices: choices };
    if (loc) o.when.location = loc;
    if (slot) o.when.slot = slot;
    if (week) o.when.week = week;
    if (cooldownDays) o.cooldownDays = cooldownDays;
    return o;
  }
  function fest(id, loc, slot, week, lines, choices) {
    var o = amb(id, loc, slot, week, 20, lines, choices, 0);
    o.once = true;
    return o;
  }
  // data/events/ambient.js — 氛围事件池（P3i-B 扩至 47 条）。
  // amb-001/002 为早期期末周校医院占位；其余 P3i-B 可重复（once:false）地点×时段氛围事件，
  // 由 events.onSettle 按 onceFlag 判定消费、recentEvents 冷却 + AMBIENT_WEEK_CAP 控节奏复触发。
  root.Game.data.ambient = [
    {"id":"amb-001","layer":"ambient","source":"external","once":true,"weight":3,"when":{"week":[17,18],"slot":["midday"],"location":"clinic"},"scene":{"bg":null,"portrait":null,"lines":["期末周,校医院输液室一排人,咳嗽声和翻书声混在一起。","邻床举着手机外放专业课录音,声音压不过点滴的滴答。"]},"choices":[{"text":"听完这一章再走","reply":{"lines":["你把椅子挪近了一点。","一章听完,重点顺手记在了病历背面。","护士过来看了一眼,没说话,把流速调慢了两格。"]},"effects":[{"addStress":-2},{"flag":"clinic_listen"}]},{"text":"拔掉针,回宿舍背书","reply":{"lines":["你按住棉球,签了提前离院。","走廊冷风一吹,人清醒了一半。","背到第三章时,困意又追了上来。"]},"effects":[{"addResource":["fatigue",5]},{"addStress":1},{"flag":"clinic_leave_early"}]}]},
    {"id":"amb-002","layer":"ambient","source":"leisure","once":true,"weight":2,"when":{"week":[17,18],"slot":["midday"],"location":"clinic"},"scene":{"bg":null,"portrait":null,"lines":["候诊队伍纹丝不动,墙上电子屏只剩半个字在闪。","桌上一本健康宣教册,你从口腔溃疡翻到了考前焦虑专页。"]},"choices":[{"text":"把宣教册看完","reply":{"lines":["考前焦虑那页写着:规律作息,适度运动,及时求助。","你默默撕下那一页,夹进随身单词书。","叫号声响起,你已经站到窗口前。"]},"effects":[{"addStress":-3},{"flag":"clinic_pamphlet"}]},{"text":"顺便去隔壁药房买盒润喉糖","reply":{"lines":["润喉糖两盒,结账时你多买了对熬夜的人不友好的那款。","糖化得比背书记忆快。","回自习室的路上,嗓子确实松了一点。"]},"effects":[{"addResource":["money",-9]},{"addStress":-1},{"flag":"clinic_throat_candy"}]}]},
    {"id":"amb-101","layer":"ambient","source":"leisure","once":false,"weight":2,"when":{"location":"dorm","slot":["midday"]},"scene":{"bg":null,"portrait":null,"lines":["午后的走廊静下来,对门的呼噜声隔着门板隐隐传来。","你端着刚接的热水回房,门缝里塞着一张忘取的快递单。"]},"choices":[{"text":"脱了鞋躺平半个钟","reply":{"lines":["闹钟拧到二十分钟,放在枕头够不着的地方。","被窝里有一下午晒过的暖味。","再睁眼时,窗光已经歪向西边。"],"portrait":null},"effects":[{"addResource":["energy",8]},{"addStress":-3}]},{"text":"先去楼道把那个快递搬回来","reply":{"lines":["箱子沉得压手,是家里寄来的那一箱。","拆开摊在桌上,一袋一袋都是叮嘱。","抱回宿舍的路上,脚步比平时轻。"],"portrait":null},"effects":[{"addResource":["fatigue",2]},{"addAttr":["self",1]},{"flag":"dorm_home_package"}]},{"text":"干脆把书桌理一理","reply":{"lines":["把堆了三天的书按高矮摞齐。","抹布擦过桌面,浮灰在光柱里飘了一阵。","坐下来,竟生出一点想看书的念头。"],"portrait":null},"effects":[{"addStress":-1},{"addAttr":["academic",1]},{"addResource":["fatigue",3]}]}]},
    {"id":"amb-102","layer":"ambient","source":"leisure","once":false,"weight":3,"when":{"location":"canteen1","slot":["midday","evening_class"]},"scene":{"bg":null,"portrait":null,"lines":["一食堂正挤在饭点最凶的时候,人声从打菜窗口堵到门口。","你端着餐盘,在过道里为一张空桌和一位同学对了个眼神。"]},"choices":[{"text":"把盘子放下,和那位同学拼桌","reply":{"lines":["「这儿还有位子。」她把凳子往里挪了挪。","几句下来,原来选了同一门通识课。","散饭时互加了联系方式,约好下回一道占座。"],"portrait":null},"effects":[{"addAttr":["network",1]},{"addStress":-2}]},{"text":"绕开人群,另找一张空桌","reply":{"lines":["你在角落寻到一张没人坐的桌子。","把书包往对面一搁,占下这方小天地。","低头扒饭,难得这一会儿清静。"],"portrait":null},"effects":[{"addStress":-3}]},{"text":"赶在高峰前撤,回宿舍慢慢吃","reply":{"lines":["你把餐盘往回收台一放,退了出去。","顺路在窗口捞了个茶叶蛋代步。","回到宿舍就着热水,也算对付了一顿。"],"portrait":null},"effects":[{"addResource":["money",-3]},{"addResource":["fatigue",2]},{"flag":"canteen1_dodge_rush"}]}]},
    {"id":"amb-103","layer":"ambient","source":"leisure","once":false,"weight":2,"when":{"location":"canteen2","slot":["morning","midday"]},"scene":{"bg":null,"portrait":null,"lines":["二食堂的早点摊冒着白气,豆浆机嗡嗡响成一片。","你摸出饭卡,排在两个赶早课的同学中间。"]},"choices":[{"text":"买份豆浆加油条,坐下慢慢吃","reply":{"lines":["餐盘往桌上一放,热气扑了满脸。","油条蘸豆浆,是这阵子最踏实的吃法。","抹嘴出门时,早课铃还没响。"],"portrait":null},"effects":[{"addResource":["energy",7]},{"addResource":["money",-5]},{"addStress":-2}]},{"text":"抓个茶叶蛋边走边吃,赶去上课","reply":{"lines":["蛋还烫手,你在两只手间倒了两下。","咬着蛋拐过教学楼转角,正好卡在铃响前。","省下的工夫,够把课本翻到今天讲的那页。"],"portrait":null},"effects":[{"addResource":["money",-2]},{"addAttr":["academic",1]},{"addResource":["fatigue",2]}]},{"text":"只接杯热水,先去自习室坐会儿","reply":{"lines":["你在保温桶前接了满满一杯。","空腹灌下热水,胃里暖一阵又空一阵。","想着等下了课,再好好补一顿。"],"portrait":null},"effects":[{"addResource":["fatigue",3]},{"addStress":1}]}]},
    {"id":"amb-104","layer":"ambient","source":"leisure","once":false,"weight":1,"when":{"location":"canteen3","slot":["evening_class"]},"scene":{"bg":null,"portrait":null,"lines":["晚课散了,三食堂只剩两扇窗口还亮着灯。","收档的阿姨抬头看你,把还剩的最后一份菜指了指。"]},"choices":[{"text":"要下那份剩菜,热热乎乎吃完","reply":{"lines":["菜有点凉,阿姨特意回锅给你热了热。","偌大的餐厅只有你一个人,勺子碰着盘沿。","吃完你顺手把桌子擦了,灯给你留着。"],"portrait":null},"effects":[{"addResource":["energy",6]},{"addResource":["money",-6]},{"addStress":-2}]},{"text":"谢过阿姨,回楼下小卖部垫一口","reply":{"lines":["你摆摆手,道了声谢。","转身去楼下拿了包饼干和一盒奶。","回到宿舍就着热水,慢慢把晚饭对付过去。"],"portrait":null},"effects":[{"addResource":["money",-4]},{"addResource":["fatigue",2]},{"flag":"canteen3_skip_late"}]}]},
    {"id":"amb-105","layer":"ambient","source":"leisure","once":false,"weight":2,"when":{"location":"store","slot":["midday","golden"]},"scene":{"bg":null,"portrait":null,"lines":["楼下小卖部的门铃一响,冷柜的白气跟着往外冒。","老板娘认得你,一边扫码一边问了句今天没课啊。"]},"choices":[{"text":"挑瓶酸奶加根火腿肠,当个加餐","reply":{"lines":["两样东西往台上一搁,老板娘找了零。","回宿舍的路上,先把酸奶给喝了。","肚子里有了垫底,人也不那么浮躁。"],"portrait":null},"effects":[{"addResource":["money",-4]},{"addResource":["energy",4]},{"addStress":-1}]},{"text":"补一补泡面和纸巾这些存货","reply":{"lines":["你把泡面、纸巾、垃圾袋一样样装进塑料袋。","结账时,袋子里已经堆了小半兜。","提着回楼,有种把日子过明白的踏实。"],"portrait":null},"effects":[{"addResource":["money",-12]},{"addAttr":["selfreliance",1]},{"flag":"store_restock"}]},{"text":"什么也不买,把手机插上充电宝","reply":{"lines":["你靠着店里那台旧充电宝,坐了会儿。","老板娘没催你,自顾自理着她的货架。","电量回到一半,你道了声谢出门。"],"portrait":null},"effects":[{"addStress":-2},{"flag":"store_charge_phone"}]}]},
    {"id":"amb-106","layer":"ambient","source":"none","once":false,"weight":1,"when":{"location":"water","slot":["morning","evening_class"]},"scene":{"bg":null,"portrait":null,"lines":["水房里贴着白瓷砖,水汽糊住了镜子,一排暖瓶在龙头下候着。","角落有人蹲着搓衣服,水声盖过了走廊的脚步。"]},"choices":[{"text":"排到了,把暖瓶灌得满满的","reply":{"lines":["水灌到八分满,提着沉,但走得稳。","回宿舍泡了杯茶,手心和杯子一起暖起来。","这一趟,不算白跑。"],"portrait":null},"effects":[{"addResource":["fatigue",2]},{"addStress":-1},{"addAttr":["selfreliance",1]}]},{"text":"帮前头拎不动的同学接上一瓶","reply":{"lines":["你伸手接过那位同学手里那只大暖瓶。","「谢谢你啊。」对方愣了一下才反应过来。","水房里人多,道谢声混在水汽里,听不真切。"],"portrait":null},"effects":[{"addAttr":["network",1]},{"addResource":["fatigue",3]},{"flag":"water_help_classmate"}]}]},
    {"id":"amb-111","layer":"ambient","source":"leisure","once":false,"weight":1,"when":{"location":"bath","slot":["evening_class"]},"scene":{"bg":null,"portrait":null,"lines":["晚课散场,澡堂玻璃门上一层白雾,拖鞋声在走廊里啪嗒啪嗒。","排队的人举着校园卡,水汽里谁都看不清谁的脸。"]},"choices":[{"text":"在靠里的隔间多冲一会儿","reply":{"lines":["你把水温调到刚好,蒸汽糊满了镜子。","晚课攒的那点闷,顺着水一点点被冲淡。","出来时头发半干,楼道风一吹,人是松的。"],"portrait":null},"effects":[{"addStress":-3},{"addResource":["energy",4]},{"flag":"amb_bath_linger"}]},{"text":"水偏烫,匆匆冲完就回宿舍","reply":{"lines":["你在最外侧的格子快速抹了一把。","出门后背还带着热气,反倒被夜风吹得清醒。"],"portrait":null},"effects":[{"addResource":["fatigue",1]},{"addStress":1}]},{"text":"和前后排队的人闲聊两句","reply":{"lines":["你认出隔壁班的男生,顺手帮他递了次洗发水。","两句话的工夫,队伍好像也没那么难熬。"],"portrait":null},"effects":[{"addAttr":["network",1]},{"addStress":-1},{"flag":"amb_bath_chat"}]}]},
    {"id":"amb-112","layer":"ambient","source":"study","once":false,"weight":3,"when":{"location":"lib","slot":["morning","midday"]},"scene":{"bg":null,"portrait":null,"lines":["开馆前门口排着小半圈人,保安一推门,大家默契地小跑起来。","你在三楼靠窗占了座,太阳把桌面晒得暖烘烘的。"]},"choices":[{"text":"把整个上午都泡在这扇窗前","reply":{"lines":["课本从第一页摊到中午,笔帽咬出了一排牙印。","窗外的光从桌这头挪到那头,你竟一句没走神。","合上书时脑子发沉,心里却踏实。"],"portrait":null},"effects":[{"addAttr":["academic",1]},{"addStress":-1},{"flag":"amb_lib_window_study"}]},{"text":"先绕书架转一圈,抽本闲书压压惊","reply":{"lines":["你从科普区一路摸到诗集,指尖蹭了层灰。","翻了两章,那点浮躁居然顺下来了。"],"portrait":null},"effects":[{"addStress":-2},{"flag":"amb_lib_browse"}]},{"text":"午间断电前趴桌上小睡一觉","reply":{"lines":["手臂压着卷子,你睡得没心没肺。","醒来脸上印出一道褶子,同桌憋着笑指给你看。","下午的课,眼皮倒是不打架了。"],"portrait":null},"effects":[{"addResource":["energy",6]},{"addResource":["fatigue",-3]},{"flag":"amb_lib_nap"}]}]},
    {"id":"amb-113","layer":"ambient","source":"study","once":false,"weight":2,"when":{"location":"lib24","slot":["evening_class","golden"]},"scene":{"bg":null,"portrait":null,"lines":["自习区的灯亮到深夜,插座位旁的小台灯连成一排暖黄。","越临近门禁人越安静,只剩笔尖和翻卷子的沙沙声。"]},"choices":[{"text":"挑个带插座的位子,把最难那章啃穿","reply":{"lines":["草稿纸用掉整整两面,卡住的例题终于拐了个弯。","合上笔盖那一刻,眼睛发酸,胸口却痛快。","你悄悄在这一章标了个星。"],"portrait":null},"effects":[{"addAttr":["academic",1]},{"addResource":["fatigue",4]},{"addStress":1},{"flag":"amb_lib24_grind"}]},{"text":"眼皮撑不住就收,回宿舍路上走两步","reply":{"lines":["你把没写完的卷子夹进书里,关了台灯。","夜里的风一激,反倒比硬撑着清醒。"],"portrait":null},"effects":[{"addResource":["energy",3]},{"addStress":-2},{"flag":"amb_lib24_early_end"}]},{"text":"把兜里剩的半块饼干分给同样熬夜的邻座","reply":{"lines":["对方愣了下,掰开又还了你一半。","谁也没说话,台灯下各自低头继续。","那点孤单,被半块饼干压了下去。"],"portrait":null},"effects":[{"addAttr":["network",1]},{"addStress":-1},{"flag":"amb_lib24_share"}]}]},
    {"id":"amb-114","layer":"ambient","source":"study","once":false,"weight":2,"when":{"location":"empty_room","slot":["midday"]},"scene":{"bg":null,"portrait":null,"lines":["中午的空自习室只你一人,吊扇慢慢摇,一盏日光灯在闪。","桌角留着上一届描了又描的四个字:「考研上岸」。"]},"choices":[{"text":"关灯拉帘,在最后一排踏实眯一觉","reply":{"lines":["窗帘缝漏进一线光,落在你对齐好的课本上。","梦里没梦到考试,醒来浑身松。","整层楼安静得只剩风扇声。"],"portrait":null},"effects":[{"addResource":["energy",8]},{"addResource":["fatigue",-4]},{"addStress":-2},{"flag":"amb_empty_nap"}]},{"text":"趁没人,把不敢出声的背诵放开读","reply":{"lines":["你站起来,声音从发抖到敢拖长音。","读完三遍,卡壳那段居然顺下来了。"],"portrait":null},"effects":[{"addAttr":["academic",1]},{"addResource":["energy",-2]},{"addStress":-1},{"flag":"amb_empty_recite"}]}]},
    {"id":"amb-115","layer":"ambient","source":"none","once":false,"weight":1,"when":{"location":"print","slot":["morning","midday"]},"scene":{"bg":null,"portrait":null,"lines":["打印店机器轰隆吐纸,老板照着名单念学号后两位。","轮到你时,屏幕上跳出一行小字:「今天打满五十页有优惠」。"]},"choices":[{"text":"咬牙把下周要用的全一次打好","reply":{"lines":["你临时拼了三份资料,纸堆了小半寸厚。","老板扫码时多塞给你一个塑料文件袋。","抱着热乎的纸出门,下周你决定不抢打印机了。"],"portrait":null},"effects":[{"addResource":["money",-7]},{"addAttr":["experience",1]},{"flag":"amb_print_batch"}]},{"text":"只打眼下急用的两页,别的再说","reply":{"lines":["你把多余的勾选掉,机器吐得飞快。","省下的钱,正好够路边加个蛋。"],"portrait":null},"effects":[{"addResource":["money",-2]},{"addStress":1},{"flag":"amb_print_minimal"}]},{"text":"翻翻店里贴的旧讲义,找找往年真题","reply":{"lines":["板报角落压着几张泛黄的复习提纲。","老板说随手拿,是历届学长留下的。","你如获至宝地拍进了手机相册。"],"portrait":null},"effects":[{"addAttr":["academic",1]},{"addStress":-1},{"flag":"amb_print_peek"}]}]},
    {"id":"amb-116","layer":"ambient","source":"none","once":false,"weight":2,"when":{"location":"express","slot":["midday","evening_class"]},"scene":{"bg":null,"portrait":null,"lines":["快递点货架堆到顶,取件码念到一半被后面插队的盖了过去。","你那小箱子压在货架最底层,标签被胶带蹭得只剩半个字。"]},"choices":[{"text":"排到底也把它取出来,拆箱验好再走","reply":{"lines":["你蹲在地上撕了三层胶带,东西完好。","拆开的纸箱顺手叠好,放回门边。","抱着盒子出门,晚课前的焦虑卸了一半。"],"portrait":null},"effects":[{"addResource":["energy",-2]},{"addStress":-2},{"flag":"amb_express_queued"}]},{"text":"人太挤,下单让跑腿小哥直接送上楼","reply":{"lines":["你在门口把取件码发给了穿马甲的跑腿。","回到宿舍不到十分钟,盒子就搁在了楼下架上。"],"portrait":null},"effects":[{"addResource":["money",-4]},{"addStress":-2},{"flag":"amb_express_runner"}]},{"text":"顺手把尺码不合适的那件原路退回","reply":{"lines":["你借着店里的台子重新封好箱,填了退货单。","老板嘀咕了句现在的衣服啊,还是帮你约了取件。","出门你想,该退的退掉也挺清爽。"],"portrait":null},"effects":[{"addResource":["money",-3]},{"addAttr":["experience",1]},{"flag":"amb_express_return"}]}]},
    {"id":"amb-301","layer":"ambient","source":"none","once":false,"weight":2,"when":{"location":"water","slot":["morning"]},"scene":{"bg":null,"portrait":null,"lines":["水房只有两只龙头出水,队伍从里间一直排到走廊拐角。","你拎着空壶站在末尾,壶嘴跟着前面人的桶盖轻轻磕了一下。"]},"choices":[{"text":"把位置让给赶着上课的人","reply":{"lines":["你侧身让开,那人连声道谢,壶盖晃出一小圈水花。","轮到自己时已经晚了半拍,你索性把壶搁在脚边等下一轮。","风从窗口灌进来,你忽然觉得这一大早也没那么赶。"],"portrait":null},"effects":[{"addAttr":["network",1]},{"addStress":-1}]},{"text":"守住位置,把水灌到最后一滴","reply":{"lines":["你弯腰等到水流变细,数着秒把壶口灌满。","提回宿舍的路上手臂发酸,但这算是今天办成的第一件小事。"],"portrait":null},"effects":[{"addAttr":["selfreliance",1]}]},{"text":"先走,水回来再接","reply":{"lines":["你把空壶靠墙一放,转身出了水房。","走廊的晨光很亮,你决定先去把该做的事做完。","壶在原地等你,像一件说好了不许赖账的小事。"],"portrait":null},"effects":[{"addStress":1}]}]},
    {"id":"amb-302","layer":"ambient","source":"leisure","once":false,"weight":2,"when":{"location":"bath","slot":["evening_class"]},"scene":{"bg":null,"portrait":null,"lines":["澡堂门口挂了限流的牌子,值班大爷拿着登记本数人头。","你摸摸袋子里的毛巾,才发现拖鞋忘在了宿舍门口。"]},"choices":[{"text":"登记排队,等里面的位置","reply":{"lines":["你在门外的长凳上坐下,把今天的计划从头到尾想了一遍。","白汽从门缝里涌出来,糊住了半张登记表。","轮到你的时候,大爷说:下回记得带鞋。"],"portrait":null},"effects":[{"addStress":-2},{"addResource":["energy",-3]}]},{"text":"借一双门口搁着的旧拖鞋","reply":{"lines":["伞下果然有几双无人认领的塑料拖,你挑了双还能穿的。","水声哗啦,雾气把灯沤成一团昏黄,整个人松下来了。","出来时你把那双鞋洗干净,放回原处。"],"portrait":null},"effects":[{"addAttr":["self",1]},{"addStress":-3}]},{"text":"算了,回宿舍擦擦就算洗过","reply":{"lines":["你把毛巾重新塞回袋子,转身往回走。","夜风一吹,汗贴在背上有点凉。","明天,明天一定来。"],"portrait":null},"effects":[{"addResource":["fatigue",3]}]}]},
    {"id":"amb-303","layer":"ambient","source":"none","once":false,"weight":2,"when":{"location":"express","slot":["golden"]},"scene":{"bg":null,"portrait":null,"lines":["夜里的快递点亮着棚下那盏灯,货架见了底,只剩一件超重的新书箱。","老板蹲在纸箱后头喂狗,抬头问你:一个人搬得动吗?"]},"choices":[{"text":"请老板搭把手,多加一句谢谢","reply":{"lines":["他把狗绳往桩上一绕,两人一前一后把箱子抬上小推车。","你说谢谢,他摆手:都这样,书这东西本来就沉。","推出去那一路,灯在你身后慢慢暗下去。"],"portrait":null},"effects":[{"addAttr":["network",1]},{"addResource":["energy",-4]}]},{"text":"自己拖回去,顺便练练臂力","reply":{"lines":["你咬牙把箱子挪上推车,轮子在砖缝里跳了一路。","上楼梯时箱角磕在扶手上,纸皮裂开一角,露出崭新的书口。","回到屋里你才发现手心磨红了一片,但书一页没折。"],"portrait":null},"effects":[{"addAttr":["selfreliance",1]},{"addResource":["fatigue",4]}]},{"text":"先把箱子寄在店里,明早再来取","reply":{"lines":["老板把箱子塞进最里层的货架,写了张取件码递给你。","你空着手往回走,脚步轻得像偷来的一段时间。"],"portrait":null},"effects":[{"addStress":-1}]}]},
    {"id":"amb-304","layer":"ambient","source":"leisure","once":false,"weight":2,"when":{"location":"store","slot":["morning"]},"scene":{"bg":null,"portrait":null,"lines":["小卖部的蒸包刚出锅,纱罩被热气顶得一颤一颤。","你摸出手机扫码,屏幕亮了一下又黑下去——没电了。"]},"choices":[{"text":"赊一次,记在门口那块小黑板上","reply":{"lines":["老板娘挥挥手:写上就行,跑不了你一个包子。","你在黑板角落写下日期和两个字的署名,米香还没散。","回宿舍的路上,你觉得这一天被谁悄悄信着。"],"portrait":null},"effects":[{"addAttr":["network",1]},{"addStress":-1}]},{"text":"翻翻口袋,看凑不凑得出两枚硬币","reply":{"lines":["外套内兜、书包夹层,你翻出三枚硬币和一撮纸巾。","多出来的一枚你压在柜台的糖罐边,拿走了最便宜的那颗。"],"portrait":null},"effects":[{"addResource":["money",-2]},{"addAttr":["experience",1]}]},{"text":"先不买,回去充电再来","reply":{"lines":["你放下捏着包子的手,退出了队伍。","上楼时还在想,那口热的怕是被别人端走了。"],"portrait":null},"effects":[{"addResource":["energy",-3]},{"addStress":1}]}]},
    {"id":"amb-305","layer":"ambient","source":"academic","once":false,"weight":3,"when":{"location":"teach_old","slot":["morning"]},"scene":{"bg":null,"portrait":null,"lines":["老教学楼最东那间的黑板上还留着上一届的字:「别熬夜,黑板常擦」。","粉笔灰在晨光里浮着,值日生还没来。"]},"choices":[{"text":"把黑板擦干净,留下一行小字","reply":{"lines":["你从左边擦到右边,擦到那行字时停了一下,还是让它留在板角。","在下面添了半句:「这一届也会常擦。」","上课铃响时,老师抬头看了一眼,什么也没说,笑了笑。"],"portrait":null},"effects":[{"addAttr":["academic",1]},{"addStress":-1}]},{"text":"留着旧板书,把笔记抄在旁边","reply":{"lines":["你翻到本子新的一页,抄下那行字,又抄了半板没擦的公式。","旧的字叠着新的字,像这层楼一贯的做法。"],"portrait":null},"effects":[{"addAttr":["academic",1]}]},{"text":"坐到最后一排,先睡十分钟","reply":{"lines":["你把外套叠成枕头,趴下去,木窗外的光慢慢挪过桌角。","十分钟醒来,脸颊上压了一道印,但人是真的松了。","铃响之前,你已经把书翻到了第一页。"],"portrait":null},"effects":[{"addStress":-2},{"addResource":["energy",4]}]}]},
    {"id":"amb-306","layer":"ambient","source":"none","once":false,"weight":2,"when":{"location":"teach_new","slot":["midday"]},"scene":{"bg":null,"portrait":null,"lines":["新教学楼的空调开得太足,412 的门牌却贴在 410 的位置上。","你在走廊里握着手机,群消息说教室临时改了。"]},"choices":[{"text":"挨层找过去,顺便摸清这栋楼","reply":{"lines":["你从四层走到三层,把每间的门牌都在心里排了一遍。","找到了,是一间朝北的小教室,风从消防栓柜门的缝里钻进来。","以后你再不会在这栋楼里迷路。"],"portrait":null},"effects":[{"addAttr":["selfreliance",1]},{"addResource":["energy",-3]}]},{"text":"在原地给同学发消息问位置","reply":{"lines":["三分钟后有人回:楼下公告栏,红纸,自己看。","你走下去,公告栏前已经围了四五个人,一片低声的抱怨。","有人把改后的教室号念出声,你记住了。"],"portrait":null},"effects":[{"addStress":1}]},{"text":"先在暖和一些的门口把这节预习完","reply":{"lines":["你靠着消防门坐下,把讲义的第一章啃完了。","走廊有人进出,每次开门都带进一股热风。","上课铃响时,你已经比原计划多走了一步。"],"portrait":null},"effects":[{"addAttr":["academic",1]},{"addResource":["fatigue",2]}]}]},
    {"id":"amb-307","layer":"ambient","source":"academic","once":false,"weight":2,"when":{"location":"laboratory","slot":["evening_class"]},"scene":{"bg":null,"portrait":null,"lines":["实验台上那台仪器还亮着上一组留下的读数,记录本摊在一旁。","助教说:九点半锁门,数据没存的不算。"]},"choices":[{"text":"照着记录本把参数复原一遍","reply":{"lines":["你顺着前面一行行的字迹把旋钮一格一格调回去,手指渐渐有数了。","屏幕跳出一条干净的曲线,助教探头看了两秒,点头。","你把它存成自己的第一份可用数据。"],"portrait":null},"effects":[{"addAttr":["academic",2]},{"addResource":["energy",-5]}]},{"text":"把上一组的人追回来问清楚","reply":{"lines":["你在楼梯口截住两个正要走的白大褂,问最后一步怎么做的。","他们折回来,四个人围着仪器讨论到八点四十。","临走时有人把记录本撕下一页给你:拿去,备注都在上头。"],"portrait":null},"effects":[{"addAttr":["network",1]},{"addStress":-1}]},{"text":"先记下现象,数据明天再来补","reply":{"lines":["你在本子上写满三页现象描述,把仪器开关复位。","出楼时夜风很清,你回头看了眼亮着的窗口。"],"portrait":null},"effects":[{"addStress":1},{"addAttr":["self",1]}]}]},
    {"id":"amb-308","layer":"ambient","source":"study","once":false,"weight":2,"when":{"location":"empty_room","slot":["midday"]},"scene":{"bg":null,"portrait":null,"lines":["空自习室的投影仪遥控器没电了,屏幕上是蓝天保护图。","下午预演的稿子在你手里,第一段还没念出口。"]},"choices":[{"text":"不靠投影,对着空座位讲完","reply":{"lines":["你把四十多把椅子当成观众,从第一页讲到最后一页。","回音帮你把话说得比自己想的更稳。","讲到第三遍时,你已经知道哪一句该停一停。"],"portrait":null},"effects":[{"addAttr":["self",1]},{"addStress":-2}]},{"text":"借走廊的插座给遥控器换电池","reply":{"lines":["你在储物柜最下层摸到两节备用电池,咔哒一声换上。","投影亮了,你的稿子一页一页投在白墙上,像有人替你把话说出来。"],"portrait":null},"effects":[{"addAttr":["academic",1]},{"addResource":["energy",-3]}]},{"text":"拉一个路过的人当听众","reply":{"lines":["你叫住门口路过同学,问他能不能听你讲十分钟。","他犹豫一下坐到了第三排,听完说:就一句,慢一点。","你把那三个字写在稿子的封面上。"],"portrait":null},"effects":[{"addAttr":["network",1]},{"addStress":-1}]}]},
    {"id":"amb-309","layer":"ambient","source":"external","once":false,"weight":1,"when":{"location":"counselor","slot":["midday"]},"scene":{"bg":null,"portrait":null,"lines":["辅导员办公室的门虚掩,里面有人在说家里的事,声音很低。","你手里捏着请假条,在门口的小凳上等着。"]},"choices":[{"text":"把要说的话在心里再顺一遍","reply":{"lines":["你在心里把日期、地点、谁签字,一句一句排好。","门开时,你先站起身,把纸条正面朝上递过去。","老师扫了一眼,签了,抬头只说了两个字:注意休息。"],"portrait":null},"effects":[{"addAttr":["selfreliance",1]}]},{"text":"假装看手机,把耳朵收起来","reply":{"lines":["你把屏幕亮度调低,盯着一个谁也没发的对话框。","里面说到一处,停了很久。你忽然知道自己运气还不错。","轮到你时,你的话说得比平时轻。"],"portrait":null},"effects":[{"addStress":1},{"addAttr":["self",1]}]},{"text":"给那位先出来的同学让一让路","reply":{"lines":["你侧身站到墙边,让他先出门。","他冲你点了下头,顺手把门替你带上了。","办公室里重新安静下来。"],"portrait":null},"effects":[{"addAttr":["network",1]},{"addStress":-1}]}]},
    {"id":"amb-310","layer":"ambient","source":"external","once":false,"weight":1,"when":{"location":"aca_aff","slot":["morning"]},"scene":{"bg":null,"portrait":null,"lines":["教务系统的状态还挂着「待审核」,窗口里的老师说章在里屋。","队伍从柜台前排到饮水机旁边,人人手里都有一张纸。"]},"choices":[{"text":"老老实实排完整队,一次办成","reply":{"lines":["你把材料按顺序理开,夹在最上面的那张压平了角。","轮到你的三分钟,红印落下,「已受理」三个字跳进系统。","出楼时你觉得早上这半小时花得值。"],"portrait":null},"effects":[{"addAttr":["selfreliance",1]},{"addStress":-1}]},{"text":"去问清流程,再回队首等","reply":{"lines":["你先退到边上,把该找谁、该签哪栏问明白了三条。","重新排队时,前面的人少了一半,而你一张纸也不用再跑。"],"portrait":null},"effects":[{"addAttr":["academic",1]},{"addResource":["energy",-3]}]},{"text":"先回去上课,托排着队的同学代排","reply":{"lines":["你把材料交给同班的同学,中午请他喝一瓶水。","他下午举着盖好章的纸在楼下晃,像晃一面小旗。","你说谢谢,他说下次也替我排一回。"],"portrait":null},"effects":[{"addAttr":["network",1]},{"addResource":["money",-3]}]}]},
    {"id":"amb-311","layer":"ambient","source":"external","once":false,"weight":2,"when":{"location":"metro","slot":["morning"]},"scene":{"bg":null,"portrait":null,"lines":["早高峰的门关到一半,把你的书包带夹在了外面。","车厢里没人抬头,站台上的广播在催最后一遍。"]},"choices":[{"text":"等人少一站,再从容上车","reply":{"lines":["你退到黄线后,把书包带抽出来,重新系紧。","下一节车门开着进站,有人给你让出半步的位置。","你靠着门框背完了半章单词。"],"portrait":null},"effects":[{"addStress":-1},{"addAttr":["academic",1]}]},{"text":"喊一声「等一下」,请里面的人搭手","reply":{"lines":["里面一个穿工装的大叔把包往里一提,门在你身前重新合上。","你连说了两声谢谢,他笑:每天早上都这样。","你被挤在门边,但心里松快。"],"portrait":null},"effects":[{"addAttr":["network",1]}]},{"text":"算了,出站换乘那趟慢一点的公交","reply":{"lines":["你上了公交,靠窗的位子正好接着没讲完的课。","多花的二十分钟,被你当成一天的第一段缓冲。"],"portrait":null},"effects":[{"addResource":["money",-2]},{"addStress":-2}]}]},
    {"id":"amb-312","layer":"ambient","source":"leisure","once":false,"weight":2,"when":{"location":"field","slot":["morning"]},"scene":{"bg":null,"portrait":null,"lines":["操场上传来口令声,国旗班的方阵在升旗台前一遍遍走步。","你今天的三圈,得从他们中间穿过去。"]},"choices":[{"text":"沿外圈慢跑,不打扰他们","reply":{"lines":["外圈的沙地软,脚步声被吞掉了一半。","口令一茬一茬地过来,你在心里跟着数拍子。","第三圈结束时,晨光刚好漫过球门架。"],"portrait":null},"effects":[{"addResource":["energy",5]},{"addStress":-2}]},{"text":"停下来看一会儿,看他们怎么练","reply":{"lines":["你把毛巾搭在肩上,站在跑道边看了十分钟。","有人的摆臂总差半拍,补了三次才齐,没人抱怨。","你忽然觉得自己那点不顺,也不算什么大事。"],"portrait":null},"effects":[{"addAttr":["self",1]},{"addStress":-1}]},{"text":"过去问能不能一起走两圈","reply":{"lines":["带队的人看了看表,让你排到队尾。","第一次你走快了,第二次他们提醒你:脚跟着地。","散开时有人说:明早还来吗。"],"portrait":null},"effects":[{"addAttr":["network",1]},{"addResource":["fatigue",3]}]}]},
    {"id":"amb-313","layer":"ambient","source":"external","once":false,"weight":2,"when":{"location":"court","slot":["evening_class"]},"scene":{"bg":null,"portrait":null,"lines":["球场上来了一群小学生,球滚到你脚边,压住了半场。","半场边等着的大三学长叹了口气:算了,我们让一让?"]},"choices":[{"text":"把球滚回去,和他们拼半场","reply":{"lines":["你把球从地上捞起来轻轻滚回去,示意一起用半场。","孩子们欢呼着扑上来,一会儿就自己划好了地盘、定下了规矩。","你出了一身汗,走的时候被喊「大哥哥再来」。"],"portrait":null},"effects":[{"addResource":["energy",-5]},{"addStress":-3}]},{"text":"让出场地,去旁边练投篮","reply":{"lines":["你抱着球走到最边上的旧筐下,一个人从底角投起。","孩子们的声音在背景里起伏,反倒像加油。","投进第二十个时,学长冲你比了个手势。"],"portrait":null},"effects":[{"addAttr":["self",1]},{"addResource":["fatigue",3]}]},{"text":"坐下等他们打完,顺便回消息","reply":{"lines":["你把水瓶当座位,掏出手机回积压的三条消息。","有人进球,你和不相干的人一起鼓掌。","等场地空出来时,天已经黑透了。"],"portrait":null},"effects":[{"addStress":1}]}]},
    {"id":"amb-314","layer":"ambient","source":"leisure","once":false,"weight":2,"when":{"location":"gym","slot":["golden"]},"scene":{"bg":null,"portrait":null,"lines":["体育馆夜场只剩两片场地,羽毛球那边缺一个人。","隔着网,有人朝你招手:来一局?输的人捡球。"]},"choices":[{"text":"上场,打满三局","reply":{"lines":["你脱下外套,第一局被连得分,第二局才找到手腕的松紧。","第三局打到十五平,球在网带上跳了两下,还是过去了。","捡球的人是你,但你笑得比谁都响。"],"portrait":null},"effects":[{"addStress":-3},{"addResource":["energy",-6]},{"addAttr":["experience",1]}]},{"text":"在旁边练发球,不打整场","reply":{"lines":["你把球一颗颗抛起,只练那一个动作,练到第三十七颗时顺了。","场上的人换了一轮,你还在原地,但不一样了。"],"portrait":null},"effects":[{"addAttr":["self",1]},{"addResource":["fatigue",3]}]},{"text":"去跑步机上走四十分钟","reply":{"lines":["你在跑步机上把速度调到最快能说话的那一档。","窗外的路灯一格一格往后退,今天的烦事也被甩在后面。","下来时浑身是汗,脑子却干净了。"],"portrait":null},"effects":[{"addStress":-2},{"addResource":["energy",-4]}]}]},
    {"id":"amb-315","layer":"ambient","source":"leisure","once":false,"weight":1,"when":{"location":"lake","slot":["golden"]},"scene":{"bg":null,"portrait":null,"lines":["湖边草坪上有把吉他在找和弦,唱到副歌时明显跑了调。","远处宿舍的窗一格一格亮着,没有人下去提醒他。"]},"choices":[{"text":"在几步远的草地上坐下,听完这一首","reply":{"lines":["你仰躺下去,风把水味推过来又拿走。","跑到第二段时他自己笑了,重来一遍,居然对了。","你没鼓掌,但心里说了声好。"],"portrait":null},"effects":[{"addStress":-3},{"addAttr":["experience",1]}]},{"text":"走过去,把跑调的那句告诉他","reply":{"lines":["你走近,哼了半句正确的音,他眼睛一亮。","他腾出琴盒边的一块地方给你坐,你们把这首磨了三遍。","散时他说明天还来,你说你路过。"],"portrait":null},"effects":[{"addAttr":["network",1]},{"addStress":-1}]},{"text":"绕湖走一圈,把声音留在身后","reply":{"lines":["你顺着湖岸走,琴声在背后一点点变轻。","走完一圈是一千多米,你想的事也想完了两遍。"],"portrait":null},"effects":[{"addResource":["energy",-3]},{"addStress":-1}]}]},
    {"id":"amb-316","layer":"ambient","source":"study","once":false,"weight":3,"when":{"location":"lib","slot":["morning"]},"scene":{"bg":null,"portrait":null,"lines":["开馆前二十分钟,门外的队伍已经排到台阶下面。","玻璃门上贴了张手写的条:今日三楼整修,请到四层自习。"]},"choices":[{"text":"门一开就上四层,占靠窗的位置","reply":{"lines":["你抱着书跟着人流上楼,抢到第三排靠窗那张桌子。","光线斜斜落在摊开的讲义上,灰在光里慢慢地浮。","一整个上午,你没有抬头看过一次窗外。"],"portrait":null},"effects":[{"addAttr":["academic",2]},{"addResource":["energy",-4]}]},{"text":"去书架间找那本一直借不到的书","reply":{"lines":["你在五层的哲学区绕了三圈,书脊从指尖一排排滑过去。","它果然在最后一排的下面一层,腰已经读软了。","你把它抱到前台,办了一张三个月的借书证。"],"portrait":null},"effects":[{"addAttr":["experience",1]},{"addStress":-2}]},{"text":"先在门厅背完二十个单词再进去","reply":{"lines":["你靠着门厅的柱子,把手机词典翻到昨天没背完的那页。","排在你后面的人陆续进去,你还站在原地念第七个词。","进馆时,你已经比队伍里任何人都稳。"],"portrait":null},"effects":[{"addAttr":["academic",1]}]}]},
    {"id":"amb-317","layer":"ambient","source":"study","once":false,"weight":2,"when":{"location":"lib24","slot":["evening_class"]},"scene":{"bg":null,"portrait":null,"lines":["24h 自习区只剩下笔尖声,空调的风把某页纸吹得哗啦一响。","对面的同学趴着睡着了,台灯照着他摊开的错题本。"]},"choices":[{"text":"把他的纸压好,继续自己的题","reply":{"lines":["你伸手把他要滑落的纸压在笔下面,动作很轻。","他醒来时愣了一下,你只指了指本子:第三题符号反了。","两个人各自低头,像一起扛着什么东西。"],"portrait":null},"effects":[{"addAttr":["network",1]},{"addStress":-1}]},{"text":"换个方向坐,免得自己分心","reply":{"lines":["你抱着书挪到靠墙的位子,把台灯拧暗了一格。","安静重新变成一层薄薄的、可以靠着的东西。"],"portrait":null},"effects":[{"addAttr":["academic",1]}]},{"text":"收摊,回去睡,反正脑子已经不转了","reply":{"lines":["你把三张写满的纸叠齐,夹进讲义,关灯时屋里只剩屏幕的蓝光。","走廊的风比屋里凉,你忽然想起那道题大概该怎么破。","明天再坐这个位子,来得及。"],"portrait":null},"effects":[{"addResource":["fatigue",-4]},{"addStress":-2}]}]},
    {"id":"amb-318","layer":"ambient","source":"none","once":false,"weight":2,"when":{"location":"canteen3","slot":["midday"]},"scene":{"bg":null,"portrait":null,"lines":["三食堂中午从不挤,只是慢慢坐满;砂锅的香气是文火煨出来的那种。","你端着盘子转身,只剩一桌对面坐着人,桌上摊着一本没合上的书。"]},"choices":[{"text":"问一句「这儿有人吗」,拼桌坐下","reply":{"lines":["她把书往自己那边挪了挪:没人,坐。","你们各自吃饭,只在一道菜太咸时共同沉默了一下。","分开时她说了句「明天还来」,你答了声好。"],"portrait":null},"effects":[{"addAttr":["network",1]},{"addStress":-1}]},{"text":"找个空桌独坐,把这一顿吃慢","reply":{"lines":["你挑了靠窗那张,阳光把筷筒照出影子。","汤喝到一半,你听见自己一天里第一口松弛的呼吸。"],"portrait":null},"effects":[{"addStress":-2},{"addResource":["energy",4]}]},{"text":"打包带走,回自习室边吃边看","reply":{"lines":["你让师傅多舀半勺汤,塑料袋系了两层。","走到楼梯口汤汁还是渗出来一点,你在风里把它喝完。","省下的一刻钟,刚好够看完两页。"],"portrait":null},"effects":[{"addAttr":["academic",1]},{"addResource":["money",-6]}]}]},
    {"id":"amb-319","layer":"ambient","source":"none","once":false,"weight":1,"when":{"location":"fastfood24","slot":["golden"]},"scene":{"bg":null,"portrait":null,"lines":["深夜的快餐店只剩一桌人:角落里一位姐姐面前摊着单词本和一杯续了三次的水。","店员擦桌子时把抹布放得很轻,像是怕打扰谁。"]},"choices":[{"text":"坐到对面,把自己的书也摊开","reply":{"lines":["你点了一杯最便宜的热饮,在对面向她摊开课本。","她抬头看了一眼,低头继续背,声音压得几乎听不见。","两个小时里你们没说一句话,散时各自说了声「加油」。"],"portrait":null},"effects":[{"addAttr":["academic",1]},{"addStress":-2}]},{"text":"只要一份热的,吃完就走","reply":{"lines":["热食端上来时碟子烫手,你捧着吃了很久。","出门那一步夜风扑面,身后灯还亮着,把影子拉得很长。"],"portrait":null},"effects":[{"addResource":["money",-12]},{"addResource":["energy",5]}]},{"text":"请她喝一瓶水,问她要不要一起回学校","reply":{"lines":["你把水放到她手边,说顺路,一起走。","她收拾东西时说了自己的专业,也说了今天已经重考第二次。","一路走回校门,灯把两个人的影子叠在同一格。"],"portrait":null},"effects":[{"addAttr":["network",1]},{"addAttr":["self",1]}]}]},
    {"id":"amb-401","layer":"ambient","source":"leisure","once":false,"weight":2,"when":{"location":"mall","slot":["midday","evening_class"]},"scene":{"bg":null,"portrait":null,"lines":["商圈的中庭挂着新开业的彩带,喷泉边排着一列等号的队伍。","你从地下通道上来,兜里揣着刚发的生活费,本想说只逛逛不买东西。"]},"choices":[{"text":"买杯冰柠檬茶,慢慢晃着逛","reply":{"lines":["杯壁上的水珠一路滴到手腕,凉得实在。","你没看什么具体的店,只是顺着人流一层一层地绕。","绕到第三圈,心里的毛躁不知什么时候被泡开了。"],"portrait":null},"effects":[{"addResource":["money",-6]},{"addStress":-3}]},{"text":"在共享按摩椅上坐六分钟","reply":{"lines":["投币口吞下硬币,椅背立刻咯噔一声顶住你的腰。","旁边大姐笑你:「小伙子挺会享受。」","六分钟到点,你起身时腿居然是松的。"],"portrait":null},"effects":[{"addResource":["money",-4]},{"addResource":["fatigue",-4]},{"addStress":-2}]},{"text":"什么也不买,吹够空调就撤","reply":{"lines":["你在每家橱窗前站一小会儿,看看就够了。","出口的太阳比进来时更低,晒得地砖发烫。","摸摸口袋,钱一分没少,莫名有点得意。"],"portrait":null},"effects":[{"addStress":-2},{"addAttr":["selfreliance",1]}]}]},
    {"id":"amb-402","layer":"ambient","source":"leisure","once":false,"weight":3,"when":{"location":"tea_street","slot":["evening_class","golden"]},"scene":{"bg":null,"portrait":null,"lines":["奶茶街的灯牌入夜后全亮了,封口机啪嗒啪嗒响成一条节奏。","老远就听见老板冲你喊:「三分糖去冰,今天还是它?」"]},"choices":[{"text":"就点老样子,站着等他做完","reply":{"lines":["「今天新到了芋圆,给你多舀了一勺。」他把杯子推过来。","第一口吸到芋圆,嗓子眼整个都顺了。","出这条街的时候,步子比进来得轻快。"],"portrait":null},"effects":[{"addResource":["money",-8]},{"addStress":-3}]},{"text":"换个新品,试一口再说","reply":{"lines":["新品是青提味的,甜里带一点涩。","喝到一半你开始后悔,但还是硬着头皮喝完了。","下次还是点老样子,你想,这也算一种收获。"],"portrait":null},"effects":[{"addResource":["money",-11]},{"addAttr":["experience",1]},{"flag":"amb_tea_tried_new"}]},{"text":"不点了,听老板讲讲街上新鲜事","reply":{"lines":["「街口那家打印店换人了,新来的小伙子规矩多。」老板压低嗓子。","你靠着冰柜听了一耳朵,顺便帮他把外卖单递过去。","白听了半小时热闹,临走说了句明天来照顾生意。"],"portrait":null},"effects":[{"addStress":-2},{"addAttr":["network",1]},{"flag":"amb_tea_street_gossip"}]}]},
    {"id":"amb-403","layer":"ambient","source":"leisure","once":false,"weight":2,"when":{"location":"restaurant","slot":["midday","evening_class"]},"scene":{"bg":null,"portrait":null,"lines":["校外小餐馆的油烟味飘出半条街,玻璃门上贴着「例汤免费」。","中午的饭点刚过,店里只剩你们两桌,老板娘正擦桌子。"]},"choices":[{"text":"点套餐,把那锅免费例汤打满","reply":{"lines":["排骨萝卜汤咕嘟着,你盛了整整三大碗。","老板娘路过笑骂:「慢点喝,又没人跟你抢。」","出门时胃里暖实,下午的课都不困了。"],"portrait":null},"effects":[{"addResource":["money",-14]},{"addResource":["energy",10]},{"addStress":-2}]},{"text":"拼个桌,喊同学一起点两个炒的","reply":{"lines":["「就点那个干锅花菜,再来个蛋。」他翻着菜单头也不抬。","菜上得急,你俩一人半盘吃得飞快,聊的全是课上的事。","AA完账出门,他拍你肩膀:「下回还找你。」"],"portrait":null},"effects":[{"addResource":["money",-12]},{"addResource":["energy",8]},{"addAttr":["network",1]}]},{"text":"只要二两米饭拌汤泡着吃","reply":{"lines":["汤泡饭端上来,米粒吸饱了汤汁,软乎。","你埋头吃完,连碗边都刮得干净。","花钱最少的一顿,反倒吃得最踏实。"],"portrait":null},"effects":[{"addResource":["money",-5]},{"addResource":["energy",6]},{"addAttr":["selfreliance",1]},{"flag":"amb_soup_rice_meal"}]}]},
    {"id":"amb-404","layer":"ambient","source":"leisure","once":false,"weight":2,"when":{"location":"cinema","slot":["evening_class","golden"]},"scene":{"bg":null,"portrait":null,"lines":["电影院大厅的灯调得很暗,海报灯箱一格一格亮到走廊深处。","排片表上只剩两场:一场刚开场,一场是打折的深夜场。"]},"choices":[{"text":"挑那部口碑最好的,从头看到尾","reply":{"lines":["灯一暗,整排座位只剩下屏幕的光打在脸上。","有两个镜头你后来想不起来细节,只记得全场都屏住了气。","散场时夜风一吹,耳朵里还在回响那句配乐。"],"portrait":null},"effects":[{"addResource":["money",-25]},{"addStress":-4},{"addResource":["fatigue",3]},{"flag":"amb_cinema_full_film"}]},{"text":"买深夜场,便宜,睡着了也不亏","reply":{"lines":["半场过后你的眼皮开始打架,剧情糊成一片暖光。","醒来时字幕正在往上滚,邻座也在伸懒腰。","花小钱睡了个有背景音的觉,倒也划算。"],"portrait":null},"effects":[{"addResource":["money",-12]},{"addStress":-2},{"addResource":["energy",5]}]},{"text":"不看了,买桶爆米花就当路过","reply":{"lines":["焦糖味从桶沿冒出来,甜得直冲鼻子。","你抱着爆米花在大厅沙发上坐了一会儿,看别人进进出出。","走出门时剩了半桶,打包的纸袋提在手里晃。"],"portrait":null},"effects":[{"addResource":["money",-8]},{"addStress":-3},{"addResource":["energy",3]}]}]},
    {"id":"amb-405","layer":"ambient","source":"study","once":false,"weight":1,"when":{"location":"bookstore","slot":["midday","evening_class"]},"scene":{"bg":null,"portrait":null,"lines":["书店的考研专区摞到了窗边,空调开得不狠,纸页晒得微微卷边。","你本来是进来躲太阳的,手指却不知不觉滑过一排排书脊。"]},"choices":[{"text":"站着把一本参考书的例题啃半章","reply":{"lines":["书店没有桌子,你把书摊在掌心,一笔一划在草稿纸上演。","有道卡住了,翻到附录才看见藏在角落的提示。","合上书时腿麻了,但那道题型算是真的弄懂了。"],"portrait":null},"effects":[{"addAttr":["academic",1]},{"addResource":["fatigue",3]},{"addStress":-1}]},{"text":"淘一本打折的旧教材带回去","reply":{"lines":["九五成新,封底贴着上一届学长的姓名条,已经被撕掉一半。","内页的铅笔批注比正文还好读,「此处必考」画了三个圈。","收银员扫码时嘀咕:「这本书在架子上躺了一学期。」"],"portrait":null},"effects":[{"addResource":["money",-18]},{"addAttr":["academic",1]},{"flag":"amb_used_textbook"}]},{"text":"只翻闲书,杂文漫画哪本顺眼抽哪本","reply":{"lines":["你在杂志架和漫画区之间来回三趟,最后抱了一摞坐进角落。","一篇写老街早点的小散文,看得肚子咕噜了一声。","放下书窗外都偏西了,老板收拾书架时看了你一眼,没赶人。"],"portrait":null},"effects":[{"addStress":-4},{"addResource":["fatigue",-2]},{"addAttr":["experience",1]}]}]},
    {"id":"amb-406","layer":"ambient","source":"none","once":false,"weight":1,"when":{"location":"gate","slot":["morning","golden"]},"scene":{"bg":null,"portrait":null,"lines":["校门口的早点摊支在马路牙子上,油锅滋啦作响,外卖电动车穿梭不停。","你从侧门出来,风把摊子的叫卖声吹得一阵一阵。"]},"choices":[{"text":"买份鸡蛋灌饼,边走边等上课铃","reply":{"lines":["「多刷酱,加根肠。」老板手一抬,面饼就翻进了锅里。","烫得你在两只手之间来回倒,酱差点滴到鞋上。","走到路口最后一口咬完,纸袋正好扔进垃圾桶,顺。"],"portrait":null},"effects":[{"addResource":["money",-5]},{"addResource":["energy",7]},{"addStress":-1}]},{"text":"帮摊主把被风掀跑的外卖袋捡回来","reply":{"lines":["两只塑料袋顺着风滚到了公交站,里头的面汤居然没洒。","你拎回去,摊主塞给你一袋豆浆:「拿着,天冷。」","豆浆捂在手心里一路回校,比暖水袋还管用。"],"portrait":null},"effects":[{"addAttr":["self",1]},{"addResource":["fatigue",2]},{"addStress":-2},{"flag":"amb_gate_helped_vendor"}]},{"text":"站马路牙子上看一会儿人流再回去","reply":{"lines":["上学的、摆摊的、取外卖的,人人都在赶自己那一趟。","你数着红绿灯发了会儿呆,脑子里的事不知怎的被熨平了。","绿灯一亮,你跟着人流过马路,脚步轻了不少。"],"portrait":null},"effects":[{"addStress":-3},{"addResource":["fatigue",-2]}]}]},
    {"id":"amb-501","layer":"ambient","source":"leisure","once":false,"weight":2,"when":{"location":"night_market","slot":["golden"]},"scene":{"bg":null,"portrait":null,"lines":["夜市这条路一到晚上就自己亮起来,油烟把路灯晕成一团一团的黄。","烧烤摊的铁盘哗啦一响,鸡公煲的砂锅在炉子上咕嘟,你从人缝里挤过来。"]},"choices":[{"text":"找个小板凳坐下,点两份串","reply":{"lines":["老板多塞了一串馒头片,说这个是送的。","辣椒面撒得重,辣得你直吸气,却停不下嘴。","吃完抹抹嘴,身上那股油烟味大概要留到宿舍。"],"portrait":null},"effects":[{"addResource":["money",-14]},{"addStress":-4}]},{"text":"只买一份炒凉粉,端着往回走","reply":{"lines":["塑料碗烫手,你把换零钱的那枚硬币攥在掌心。","走到路口正好吃完,把碗压在垃圾桶边上。","肚子里有点东西,夜风也没那么硬了。"],"portrait":null},"effects":[{"addResource":["money",-6]},{"addStress":-2},{"flag":"amb_night_market_standing_snack"}]},{"text":"在切果摊前挑半盒西瓜","reply":{"lines":["摊主拿刀比了比,把中间最沙的那块切给你。","回到宿舍用牙尖插着吃,汁水顺着手腕流。","一天的事到这儿就算翻篇了。"],"portrait":null},"effects":[{"addResource":["money",-8]},{"addResource":["energy",5]},{"addStress":-3}]}]},
    {"id":"amb-502","layer":"ambient","source":"leisure","once":false,"weight":1,"when":{"location":"netcafe","slot":["golden"]},"scene":{"bg":null,"portrait":null,"lines":["网吧里烟味和键盘声搅在一块,屏幕的蓝光把每个人的脸照得发青。","你在门口站了一会儿,里面没人认识你,外面也没人等你。"]},"choices":[{"text":"开个两小时的机,把这周的资料下载齐","reply":{"lines":["鼠标左键有点松,得连按两下才算数。","下载条慢慢爬,你把U盘拔了又插。","出门时眼睛发涩,但事情算是办完了。"],"portrait":null},"effects":[{"addResource":["money",-7]},{"addResource":["fatigue",3]},{"addAttr":["academic",1]}]},{"text":"打一局就走,不多坐","reply":{"lines":["旁边的老哥喊你组队,你犹豫了一下还是点了好。","赢了一把,输了一把,时间就过去了。","关掉页面的那一刻,心里有点空,也有点松。"],"portrait":null},"effects":[{"addResource":["money",-5]},{"addStress":-3},{"addResource":["fatigue",4]}]},{"text":"转身去旁边的快餐店坐着吹空调","reply":{"lines":["一份最便宜的套餐,可以坐很久,没人来赶。","玻璃门外是另一条街的吵闹。","你把手机扣在桌上,发了一会儿呆。"],"portrait":null},"effects":[{"addResource":["money",-9]},{"addStress":-2},{"flag":"amb_fastfood_window_seat"}]}]},
    {"id":"amb-503","layer":"ambient","source":"leisure","once":false,"weight":1,"when":{"location":"fitness","slot":["evening_class","golden"]},"scene":{"bg":null,"portrait":null,"lines":["晚自习后的健身房最满,跑步机前有人排队,哑铃架空了一半。","你换了衣服站在门口,一时不知道该先动哪一样。"]},"choices":[{"text":"上跑步机走四十分钟","reply":{"lines":["前面的电视在放没什么意思的球赛。","汗顺着下巴滴到扶手上,脚步反倒越来越稳。","下机时腿有点软,人是清醒的。"],"portrait":null},"effects":[{"addResource":["fatigue",5]},{"addStress":-4},{"addAttr":["self",1]}]},{"text":"请教旁边那位,把器械怎么用明白","reply":{"lines":["他把重量卸到最小,说你先照着这个次数做。","你试着推了两组,肩膀才知道劲儿该往哪儿使。","练完他摆摆手,说下回见。"],"portrait":null},"effects":[{"addAttr":["network",1]},{"addResource":["fatigue",4]},{"addStress":-2},{"flag":"amb_fitness_mentor_machine"}]},{"text":"就在拉伸区坐一会儿,不练了","reply":{"lines":["镜子里的人肩膀一直端着,你把它放下来。","呼吸慢了三口气,背就不那么紧了。","回去的路上,步子比来时松快。"],"portrait":null},"effects":[{"addStress":-3},{"addResource":["energy",4]}]}]},
    {"id":"amb-504","layer":"ambient","source":"external","once":false,"weight":1,"when":{"location":"hotel","slot":["golden"]},"scene":{"bg":null,"portrait":null,"lines":["酒店门口的旋转门不停,大堂里办酒席的、等人的、拖着箱子的混在一处。","你手里拎着一袋家里寄来的东西,是给在这边看病的姑姑送的。"]},"choices":[{"text":"上去坐二十分钟,陪姑姑说说话","reply":{"lines":["房间在十层,窗外的车流小得像玩具。","她给你剥了个橘子,问的来问的去还是那几句。","下楼时电梯里就你一个人,耳朵里还响着她的叮嘱。"],"portrait":null},"effects":[{"addStress":-3},{"addAttr":["self",1]},{"addResource":["energy",-4]},{"flag":"amb_hotel_aunt_room"}]},{"text":"东西放下就走,不多留","reply":{"lines":["在前台寄存处留了话,让她下来拿。","出门被夜风一吹,才发现自己一直攥着房卡条。","回程路上给家里发了句报平安的话。"],"portrait":null},"effects":[{"addResource":["fatigue",3]},{"addStress":-1}]},{"text":"在大堂等,顺便想想明天要办的事","reply":{"lines":["沙发边上有个小书架,塞满了过期的杂志。","你把明天的三件事在心里排了个顺序。","等到人出来,事情居然也就记清了一半。"],"portrait":null},"effects":[{"addAttr":["experience",1]},{"addStress":-2},{"addResource":["money",-4]}]}]},
    {"id":"amb-505","layer":"ambient","source":"external","once":false,"weight":1,"when":{"location":"station","slot":["morning","midday"]},"scene":{"bg":null,"portrait":null,"lines":["火车站广场上人人都在赶,拉杆轮子碾过地砖,声音一路跟到台阶上。","举牌接人的、拉客住店的、蹲在花坛边吃面包的,各占各的一块地方。"]},"choices":[{"text":"帮那位大姐把箱子提上台阶","reply":{"lines":["箱子沉,提手勒得指头发白。","她连声道谢,从袋子里摸出两个橘子硬塞给你。","你摆手没追上,她已经混进了出站的人流。"],"portrait":null},"effects":[{"addAttr":["self",1]},{"addStress":-2},{"addResource":["fatigue",2]},{"flag":"amb_station_help_luggage"}]},{"text":"低头穿过拉客的人群,办自己的事","reply":{"lines":["「住宿要不要?四十。」你只当没听见。","票从袋口取出来核对了一遍,时间还早。","在候车厅外的长椅上坐定,心才落下来。"],"portrait":null},"effects":[{"addResource":["fatigue",3]},{"addAttr":["experience",1]}]},{"text":"在台阶上把那袋面包吃完","reply":{"lines":["面包有点干,就着保温杯里的水咽下去。","看一辆出租车在门口绕了三圈才停下。","收拾干净,把塑料袋折成小方块塞进口袋。"],"portrait":null},"effects":[{"addResource":["energy",5]},{"addResource":["money",-3]},{"addStress":-1}]}]},
    {"id":"amb-506","layer":"ambient","source":"academic","once":false,"weight":2,"when":{"location":"student_home","slot":["evening_class"]},"scene":{"bg":null,"portrait":null,"lines":["学生家的小客厅灯很亮,茶几上摊着没写完的卷子和半袋饼干。","孩子咬着笔帽不肯下笔,他爸妈还在单位,说好九点回来。"]},"choices":[{"text":"把卡住的那道函数重新讲一遍","reply":{"lines":["你换了个说法,从图像上先给他看趋势。","他忽然「哦」了一声,笔就动了。","剩下两道题自己做,居然没再抬头。"],"portrait":null},"effects":[{"addAttr":["academic",1]},{"addResource":["energy",-6]},{"addStress":-1},{"flag":"amb_tutor_function_clicked"}]},{"text":"先让他歇十分钟,一道下楼买文具","reply":{"lines":["小区门口的文具店只亮着一盏灯。","他挑了支新笔,回来时背挺直了些。","剩下的时间反而比平时用得省。"],"portrait":null},"effects":[{"addStress":-3},{"addResource":["money",-5]},{"addAttr":["experience",1]}]},{"text":"按时间收尾,不留堂","reply":{"lines":["你把错题圈出来,让他明早只看这三处。","他妈妈在楼道里道了谢,顺手塞了瓶酸奶。","回宿舍的公交上,你在心里过了一遍今天的进度。"],"portrait":null},"effects":[{"addResource":["fatigue",4]},{"addAttr":["selfreliance",1]},{"addResource":["money",20]}]}]},
    {"id":"amb-507","layer":"ambient","source":"leisure","once":false,"weight":1,"when":{"location":"park","slot":["morning","midday"]},"scene":{"bg":null,"portrait":null,"lines":["公园里晨光还没散,打陀螺的、拉二胡的、绕湖快走的人都各练各的。","石径上有露水,柳枝擦着水面,水鸟叫了两声又安静了。"]},"choices":[{"text":"沿湖慢慢走两圈","reply":{"lines":["走到第二圈时呼吸就顺了,腿也不僵。","湖心的亭子倒在水里,被风揉成一片晃的光。","在长椅上坐下,后背出了一层薄汗。"],"portrait":null},"effects":[{"addResource":["fatigue",3]},{"addStress":-4},{"addResource":["energy",5]}]},{"text":"站在棋摊边看大爷们下完一局","reply":{"lines":["围观的比下的还急,时不时有人小声支招。","落子的声音很轻,气氛却绷着。","看完一局,自己的那点烦事反倒松动了。"],"portrait":null},"effects":[{"addStress":-3},{"addAttr":["experience",1]},{"flag":"amb_park_chess_uncles"}]},{"text":"找块干净的草地坐着背东西","reply":{"lines":["书包垫在身后,风把纸页吹得哗哗响。","背到第三遍,鸟叫也不吵了。","合上书时发现日头已经爬到树梢上。"],"portrait":null},"effects":[{"addAttr":["academic",1]},{"addStress":-2},{"addResource":["energy",-3]}]}]},
    {"id":"amb-508","layer":"ambient","source":"leisure","once":false,"weight":2,"when":{"location":"hometown","slot":["evening_class","golden"]},"scene":{"bg":null,"portrait":null,"lines":["老乡租的那间隔楼只有一个小窗,锅气从电磁炉上冒起来,糊在玻璃上。","他一边颠勺一边说家里的事,说得随意,你听着却有点想家。"]},"choices":[{"text":"搭手做两个菜,凑成一桌","reply":{"lines":["你负责洗菜摘葱,刀工被他嫌弃了两次。","菜端上桌时挤在那张折叠方桌边,膝盖顶着桌腿。","吃到最后,谁都没提明天要早起。"],"portrait":null},"effects":[{"addStress":-4},{"addAttr":["network",1]},{"addResource":["money",-6]},{"flag":"amb_hometown_fold_table"}]},{"text":"只带一袋橘子去,坐一会儿就回","reply":{"lines":["橘子是从水果摊挑的,皮薄,一瓣一瓣分着吃。","聊了没几句就散了,楼道里的声控灯要拍一下才亮。","走到街上,胃里还是那点油烟味。"],"portrait":null},"effects":[{"addResource":["money",-5]},{"addStress":-2}]},{"text":"帮他把那个不亮的灯管换上","reply":{"lines":["踩着他那张小板凳,手刚举起来人就晃。","换好了,屋里一下亮堂,他笑说像搬了个新家。","走的时候他硬塞给你两个茶叶蛋当夜宵。"],"portrait":null},"effects":[{"addAttr":["selfreliance",1]},{"addStress":-2},{"addResource":["energy",4]}]}]}
,
    // ── 2026-10-29 地点 micro-event（30 条；once:false + 6 天冷却，补 504 段的空白）──
    amb('amb-601', 'canteen2', ['morning'], null, 3,
      ['二食堂的早点摊刚出第一锅，豆浆机的声音把清晨撑开。', '你排在两个赶早课的人后面，饭卡已经捏在手里。'],
      [ac('豆浆油条慢慢吃', ['你坐下，把油条掰成小段泡进豆浆。', '早课铃响之前，胃里已经暖了。'], [{ addResource: ['energy', 7] }, { addResource: ['money', -5] }, { addStress: -2 }]),
       ac('抓个茶叶蛋就走', ['蛋还烫手，你在两只手之间倒了两下。', '拐过教学楼转角时，正好卡在铃响前。'], [{ addResource: ['money', -2] }, { addAttr: ['academic', 1] }])], 6),

    amb('amb-602', 'canteen3', ['evening_class'], null, 2,
      ['晚课散了，三食堂只剩两扇窗口亮着。', '收档的阿姨把最后一份菜指了指。'],
      [ac('要下那份剩菜', ['菜回锅热了一遍，餐厅只剩你一个人。', '吃完你把桌子擦了，阿姨给你留着灯。'], [{ addResource: ['energy', 6] }, { addResource: ['money', -6] }, { addStress: -2 }]),
       ac('去楼下小卖部垫一口', ['你拿了包饼干和一盒奶。', '回到宿舍就着热水，慢慢把晚饭对付过去。'], [{ addResource: ['money', -4] }, { addResource: ['fatigue', 2] }])], 6),

    amb('amb-603', 'store', ['golden'], null, 2,
      ['小卖部的门铃一响，冷柜的白气跟着往外冒。', '老板娘一边扫码一边问今天没课啊。'],
      [ac('补一补泡面和纸巾', ['袋子提在手里，沉甸甸的。', '回楼时有种把日子过明白的踏实。'], [{ addResource: ['money', -12] }, { addAttr: ['selfreliance', 1] }]),
       ac('只买一瓶水', ['你拧开瓶盖喝了一口。', '剩下的路，脚步比刚才轻。'], [{ addResource: ['money', -2] }, { addStress: -1 }])], 6),

    amb('amb-604', 'water', ['morning'], null, 2,
      ['水房的白瓷砖上全是水汽，一排暖瓶在龙头下候着。', '有人蹲在角落搓衣服，水声盖过走廊的脚步。'],
      [ac('把暖瓶灌满', ['水灌到八分满，提着沉，但走得稳。', '回宿舍泡了杯茶，手心也暖了。'], [{ addResource: ['fatigue', 2] }, { addStress: -1 }, { addAttr: ['selfreliance', 1] }]),
       ac('帮前面拎不动的人接一瓶', ['对方愣了一下才反应过来。', '水汽里一声道谢，听不真切。'], [{ addAttr: ['network', 1] }, { addResource: ['fatigue', 3] }])], 6),

    amb('amb-605', 'bath', ['evening_class'], null, 2,
      ['澡堂玻璃门上一层白雾，拖鞋声在走廊里啪嗒啪嗒。', '排队的人举着校园卡，水汽里谁都看不清谁的脸。'],
      [ac('在靠里的隔间多冲一会儿', ['水温调到刚好，镜子全糊了。', '出来时头发半干，楼道风一吹，人是松的。'], [{ addStress: -3 }, { addResource: ['energy', 4] }]),
       ac('匆匆冲完就回', ['你抹了一把就出来。', '夜风把背上的热气吹散，人反而清醒。'], [{ addResource: ['fatigue', 1] }, { addStress: 1 }])], 6),

    amb('amb-606', 'print', ['midday'], null, 2,
      ['打印店的机器一停一顿，纸从出纸口一张张吐出来。', '老板问你要单面还是双面，你盯着页数算了一下。'],
      [ac('双面，省一半纸', ['装订时纸叠得比想象中薄。', '你抱着它去上课，觉得这钱花得值。'], [{ addResource: ['money', -3] }, { addAttr: ['academic', 1] }]),
       ac('单面，方便做批注', ['页边留出的空白正好够写。', '第一页上，你写下了今天最想问的问题。'], [{ addResource: ['money', -6] }, { addAttr: ['academic', 1] }, { addStress: -1 }])], 6),

    amb('amb-607', 'express', ['midday'], null, 3,
      ['快递点的货架一直堆到门口，取件码在手机上亮着。', '你在一排纸箱里找自己的名字。'],
      [ac('顺手把同寝的也取了', ['两个箱子叠在一起，抱回宿舍时胳膊发酸。', '室友在群里发了一串感叹号。'], [{ addResource: ['fatigue', 3] }, { addAttr: ['network', 1] }]),
       ac('只取自己的，轻装回', ['箱子比想象中小。', '你把它夹在腋下，另一只手还在回消息。'], [{ addStress: -1 }])], 6),

    amb('amb-608', 'clinic', ['midday'], null, 1,
      ['校医院走廊的椅子冰凉，前面还有三个人。', '你捏着挂号单，想着一会儿怎么跟医生描述。'],
      [ac('把症状说清楚', ['医生听完，开了两盒药。', '出门时你才想起自己一上午没喝水。'], [{ addResource: ['money', -18] }, { addStress: -2 }]),
       ac('拿完药就走，不多问', ['药袋在手里沙沙响。', '你决定今晚早点睡。'], [{ addResource: ['money', -18] }, { addStress: 1 }])], 8),

    amb('amb-609', 'counselor', ['midday'], null, 1,
      ['辅导员办公室的门开着，桌上摊着一叠没签完的表。', '「有事？」她抬头，笔还停在半空。'],
      [ac('问问最近的通知', ['她把两张表推给你，讲得很快。', '你记下了截止日期，出门时她补了一句「别拖」。'], [{ addAttr: ['academic', 1] }, { addStress: 1 }]),
       ac('只是路过，打个招呼', ['她点点头，又低下头去。', '走廊里安静得能听见打印机的声音。'], [{ addStress: -1 }])], 8),

    amb('amb-610', 'aca_aff', ['midday'], null, 1,
      ['教务处的窗口只开了一个，队伍拐到楼梯口。', '你手里那张表还差一个章。'],
      [ac('排到底，把章盖完', ['轮到你时，窗口里的人看了一眼表，啪地盖下去。', '你拿着那张纸，像拿着一小张通行证。'], [{ addResource: ['energy', -4] }, { addStress: -2 }]),
       ac('先回去，下次再来', ['你把表折好放进书包。', '下楼时，队伍又长了一截。'], [{ addStress: 2 }])], 8),

    amb('amb-611', 'hall', ['evening_class'], null, 2,
      ['礼堂里在彩排，灯只开了一半，台上的人反复走同一个位置。', '你在最后一排坐下，没人问你票。'],
      [ac('看完这一段再走', ['台上的人终于走对了位置。', '灯全亮起来的那一下，你跟着鼓了掌。'], [{ addStress: -3 }, { addAttr: ['experience', 1] }]),
       ac('看十分钟就撤', ['你从侧门出去，走廊里还回荡着伴奏。', '回到宿舍，耳边还是那段旋律。'], [{ addStress: -1 }])], 6),

    amb('amb-612', 'gate', ['golden'], null, 2,
      ['校门口的车流亮起尾灯，保安在岗亭里看手机。', '你站在门内，忽然不确定要不要出去。'],
      [ac('出去走一小段', ['你沿着人行道走了一个路口。', '城市的灯比学校里亮，也比学校里吵。'], [{ addResource: ['energy', -4] }, { addStress: -2 }]),
       ac('转身回宿舍', ['门禁灯闪了一下，保安抬头看你。', '你刷卡进去，身后的车流声被门关在外面。'], [{ addStress: 1 }])], 6),

    amb('amb-613', 'metro', ['golden'], null, 2,
      ['地铁站的风从隧道口涌上来，带着一股铁锈味。', '你站在黄线后面，看站牌上的终点。'],
      [ac('坐两站，去没去过的地方', ['出站时天已经暗了。', '你在陌生的街口站了一会儿，又原路回去。'], [{ addResource: ['money', -4] }, { addStress: -2 }, { addAttr: ['experience', 1] }]),
       ac('看看线路图就走', ['你把换乘线路记在心里。', '回学校的路上，脚步比来时快。'], [{ addStress: -1 }])], 8),

    amb('amb-614', 'fitness', ['golden'], null, 2,
      ['健身房的跑步机排成一列，窗外的天正在暗。', '你挑了最靠里那台，把速度调慢。'],
      [ac('跑二十分钟', ['汗从下巴滴到扶手上。', '停下来时，脑子里的杂音少了一半。'], [{ addResource: ['energy', -8] }, { addStress: -3 }, { addAttr: ['selfreliance', 1] }]),
       ac('只拉伸一会儿', ['你把腿压到最舒服的角度。', '出门时，肩膀松了下来。'], [{ addStress: -2 }])], 6),

    amb('amb-615', 'netcafe', ['golden'], null, 1,
      ['网吧的键盘声和烟味混在一起，屏幕的蓝光照着每一张脸。', '前台问你要不要包夜。'],
      [ac('坐一小时就走', ['你打完一局，看了眼时间。', '出门时夜风一吹，眼睛有点涩。'], [{ addResource: ['money', -8] }, { addStress: -2 }, { addResource: ['fatigue', 3] }]),
       ac('转身回学校', ['你推开玻璃门，街上的车流声更清楚。', '宿舍的灯还亮着一盏。'], [{ addStress: 1 }])], 8),

    amb('amb-616', 'hotel', ['golden'], null, 1,
      ['酒店的走廊铺着厚地毯，脚步声被吸掉。', '你拿房卡开门，屋里有一股没住过人的味道。'],
      [ac('洗个热水澡，早点睡', ['床比宿舍的宽，枕头也比宿舍的软。', '你却在半夜醒了一次，听见空调的声音。'], [{ addResource: ['money', -120] }, { addResource: ['energy', 12] }, { addStress: -2 }]),
       ac('坐一会儿就退房', ['你把房卡放回前台。', '走回学校的那段路，比想象中长。'], [{ addResource: ['money', -60] }, { addStress: 1 }])], 10),

    amb('amb-617', 'fastfood24', ['golden'], null, 1,
      ['24h 快餐店的灯白得发冷，凌晨的客人只剩两桌。', '你点了一份最便宜的套餐。'],
      [ac('吃完趴在桌上睡一会儿', ['店员没赶你。', '醒来时天还没亮，薯条已经软了。'], [{ addResource: ['money', -18] }, { addResource: ['energy', 4] }, { addResource: ['fatigue', 4] }]),
       ac('吃完就回宿舍', ['夜风把困意吹散了一点。', '进门时，室友的呼吸声很均匀。'], [{ addResource: ['money', -18] }, { addStress: 1 }])], 10),

    amb('amb-618', 'student_home', ['evening_class'], null, 2,
      ['学生家的餐桌上摊着卷子，家长在厨房里压低了声音。', '孩子把笔帽咬出了一个印。'],
      [ac('先讲会的那一道', ['孩子的眼睛亮了一下。', '家长端出来的水果，你们都没顾上吃。'], [{ addStress: 1 }, { addAttr: ['academic', 1] }, { addResource: ['money', 200] }]),
       ac('按计划把卷子讲完', ['最后一题讲完，孩子已经走神。', '你收拾书包时，家长问了句下次还来吗。'], [{ addStress: 2 }, { addResource: ['money', 200] }])], 8),

    amb('amb-619', 'station', ['golden'], null, 1,
      ['火车站的候车厅永远亮着，广播一遍遍念着车次。', '你只是来送人，或者只是来看看。'],
      [ac('在候车厅坐一会儿', ['你看着一拨人进站，又一拨人出站。', '起身时，发现自己并不急着走。'], [{ addStress: -2 }, { addAttr: ['experience', 1] }]),
       ac('买张最近一班的车票', ['检票口就在前面。', '你最终没进去，把票退在了手机里。'], [{ addResource: ['money', -20] }, { addStress: 1 }])], 10),

    amb('amb-620', 'hometown', ['golden'], null, 1,
      ['老乡租的隔楼只有一扇小窗，锅气糊在玻璃上。', '他一边颠勺一边说家里的事。'],
      [ac('搭手做两个菜', ['菜挤在折叠桌上，膝盖顶着桌腿。', '吃到最后，谁都没提明天要早起。'], [{ addStress: -4 }, { addAttr: ['network', 1] }, { addResource: ['money', -6] }]),
       ac('坐一会儿就回', ['他塞给你两个茶叶蛋。', '楼道里的声控灯要拍一下才亮。'], [{ addStress: -2 }, { addResource: ['energy', 4] }])], 8),

    amb('amb-621', 'lake', ['midday'], null, 2,
      ['湖边的草坪上有人躺着晒太阳，书盖在脸上。', '风把水面吹出一层细碎的亮。'],
      [ac('坐下，什么也不做', ['你听着水声，过了很久才看手机。', '屏幕上的消息没有一条是急的。'], [{ addStress: -4 }, { addResource: ['energy', 3] }]),
       ac('绕湖走一圈', ['走到对岸时，你认出了一栋没见过的楼。', '回来路上，脚步比刚才轻。'], [{ addStress: -2 }, { addResource: ['energy', -4] }, { addAttr: ['experience', 1] }])], 6),

    amb('amb-622', 'park', ['golden'], null, 2,
      ['公园的长椅上落着几片叶子，遛狗的人从面前经过。', '你找了个背风的位置坐下。'],
      [ac('看一会儿别人遛狗', ['那只狗在你脚边闻了闻，又跑开了。', '主人朝你点点头，像认识很久。'], [{ addStress: -3 }]),
       ac('沿小路走到天黑', ['路灯一盏盏亮起来。', '你走出公园时，城市的夜已经开始了。'], [{ addStress: -2 }, { addAttr: ['experience', 1] }])], 6),

    amb('amb-623', 'cinema', ['evening_class'], null, 2,
      ['电影院的取票机前排着两队，爆米花的甜味飘得很远。', '你买的是最晚一场。'],
      [ac('看完再回', ['片尾字幕滚完，厅里只剩你一个人。', '走出影院时，夜风像另一场电影。'], [{ addResource: ['money', -35] }, { addStress: -4 }]),
       ac('开场前退票', ['你把票退在手机里。', '回家的路上，随便找了家店吃了碗面。'], [{ addStress: -1 }])], 8),

    amb('amb-624', 'bookstore', ['midday'], null, 2,
      ['书店的自习区坐满了人，书页翻动的声音很轻。', '你在新书台前站了一会儿。'],
      [ac('买一本，坐到窗边看', ['书比想象中好读。', '你看到第三十页，才想起没吃午饭。'], [{ addResource: ['money', -45] }, { addStress: -4 }, { addAttr: ['experience', 1] }]),
       ac('只记下书名', ['你把书名拍进手机。', '出门时，阳光正好落在台阶上。'], [{ addStress: -2 }])], 6),

    amb('amb-625', 'restaurant', ['midday'], null, 2,
      ['校外餐馆的菜单塑封得发亮，老板在门口招揽生意。', '你点了一份招牌。'],
      [ac('慢慢吃完', ['店里放着一首很旧的歌。', '你吃完最后一口，才想起下午还有课。'], [{ addResource: ['money', -28] }, { addStress: -3 }]),
       ac('打包带走', ['纸盒在手里烫。', '你边走边吃，赶在铃响前进了教室。'], [{ addResource: ['money', -22] }, { addStress: -1 }])], 6),

    amb('amb-626', 'night_market', ['golden'], null, 3,
      ['夜市刚出摊，铁板上的油花噼啪响。', '你从这头走到那头，手里多了一袋糖炒栗子。'],
      [ac('边逛边吃', ['栗子烫手，你剥得很慢。', '走到尽头时，袋子已经空了。'], [{ addResource: ['money', -15] }, { addStress: -3 }]),
       ac('只看看，不买', ['人群从身边挤过去。', '你站在灯下，忽然觉得一个人的夜也没那么难。'], [{ addStress: -1 }, { addAttr: ['experience', 1] }])], 6),

    amb('amb-627', 'tea_street', ['evening_class'], null, 2,
      ['奶茶街的灯一盏盏亮起来，店里放着一首听不清歌词的歌。', '你在门口犹豫了一下。'],
      [ac('点一杯，坐窗边', ['杯壁上的水汽慢慢滑下来。', '你看着街上的人，忽然不想那么早回去。'], [{ addResource: ['money', -15] }, { addStress: -2 }]),
       ac('买了就走', ['你拎着杯子往回走。', '吸管还没拆，杯子已经温了。'], [{ addResource: ['money', -15] }, { addStress: -1 }])], 5),

    amb('amb-628', 'field', ['morning'], null, 2,
      ['操场的跑道还带着露水，晨跑的人三三两两。', '你做了两组拉伸，鞋带系得很紧。'],
      [ac('跑三圈', ['第三圈时，呼吸终于顺了。', '停下来看表，比上次快了一点。'], [{ addResource: ['energy', -6] }, { addStress: -2 }, { addAttr: ['selfreliance', 1] }]),
       ac('走两圈就回', ['你沿着跑道慢慢走。', '太阳越过看台，照在肩上。'], [{ addStress: -2 }, { addResource: ['energy', 2] }])], 6),

    amb('amb-629', 'court', ['golden'], null, 2,
      ['篮球场的灯亮着，场边放着几瓶没喝完的水。', '有人朝你招手：「缺一个。」'],
      [ac('上场打一会儿', ['你投进第一个球时，队友拍了下你的肩。', '散场时，衣服已经湿透。'], [{ addResource: ['energy', -10] }, { addStress: -3 }, { addAttr: ['network', 1] }]),
       ac('在场边看', ['你坐在记分牌下面。', '球鞋摩擦地面的声音，听着很踏实。'], [{ addStress: -2 }])], 6),

    amb('amb-630', 'gym', ['midday'], null, 2,
      ['健身房的镜子擦得很亮，器械上还留着上一个人的温度。', '你挑了最轻的那组哑铃。'],
      [ac('练完再走', ['手臂发酸，但人很清醒。', '出门时，午饭的胃口比平时好。'], [{ addResource: ['energy', -8] }, { addStress: -2 }, { addAttr: ['selfreliance', 1] }]),
       ac('只做拉伸', ['你把肩膀绕了两圈。', '镜子里的自己，站得比刚才直。'], [{ addStress: -2 }])], 6),

    // ── 2026-10-29 校园节点（12 场；once:true，固定周次/地点，权重拉高）──
    fest('fst-01', 'hall', ['evening_class'], [1, 1],
      ['迎新晚会在礼堂开场，灯一暗，台下的人声就低下去。', '主持人念到你们学院时，前排有人站起来挥旗。'],
      [ac('看完再走', ['最后一个节目结束时，全场亮灯。', '你跟着人群往外走，心里有一点新学期的热。'], [{ addStress: -4 }, { addAttr: ['network', 1] }]),
       ac('提前离场，去后门透气', ['后门的夜风很凉。', '你听见礼堂里传出一阵掌声，像隔着一层水。'], [{ addStress: -2 }]),
       ac('留下来帮收椅子', ['收完最后一排，工作人员道了声谢。', '你回宿舍时，校园已经安静了。'], [{ addAttr: ['selfreliance', 1] }, { addResource: ['energy', -5] }])]),

    fest('fst-02', 'club', ['evening_class'], [2, 2],
      ['社团招新的横幅从活动中心一直挂到路口。', '每个摊位前都有人喊你的名字，或者喊「同学看一下」。'],
      [ac('认真填一张表', ['你写下名字和班级，笔尖在纸上停了一下。', '「周三例会。」对方把表收进文件夹。'], [{ addAttr: ['network', 1] }, { addStress: 1 }]),
       ac('只加两个群', ['手机震了两下。', '你走出人群，觉得世界安静了一点。'], [{ addStress: -1 }]),
       ac('绕开摊子去图书馆', ['你从人群边上穿过去。', '图书馆的座位比平时空。'], [{ addAttr: ['academic', 1] }, { addStress: -2 }])]),

    fest('fst-03', 'field', ['morning'], [4, 4],
      ['运动会开幕，操场上各学院的旗子被风吹得猎猎响。', '广播里在念检录通知，你被同学拉去凑人数。'],
      [ac('上场跑一棒', ['枪响时你脑子里一片空白。', '交棒那一刻，听见有人在喊你的名字。'], [{ addResource: ['energy', -10] }, { addStress: -2 }, { addAttr: ['selfreliance', 1] }]),
       ac('在看台负责加油', ['你把嗓子喊哑了。', '最后一场结束时，大家都站起来鼓掌。'], [{ addStress: -3 }, { addAttr: ['network', 1] }]),
       ac('去后勤搬水', ['一箱水从仓库搬到看台。', '没人记得是谁搬的，但每个人都喝到了。'], [{ addResource: ['energy', -6] }, { addAttr: ['selfreliance', 1] }])]),

    fest('fst-04', 'lib', ['evening_class'], [6, 6],
      ['期中周的图书馆像一间安静的工厂，每个人都在自己的工位上。', '你找到最后一个空位，坐下时听见自己的心跳。'],
      [ac('按计划复习到闭馆', ['闭馆音乐响起来时，你才发现脖子僵了。', '走出图书馆，夜风把脑子吹得很清。'], [{ addStress: 2 }, { addAttr: ['academic', 2] }, { addResource: ['energy', -8] }]),
       ac('只看错题', ['你把错题本翻了一遍。', '合上时，心里比刚才有底。'], [{ addAttr: ['academic', 1] }, { addStress: 1 }]),
       ac('早点回去睡', ['你收拾书包时，旁边的人还在写。', '回宿舍的路上，你决定明天早起。'], [{ addResource: ['energy', 8] }, { addStress: -2 }])]),

    fest('fst-05', 'park', ['midday'], [8, 8],
      ['班级秋游选在公园，草地上铺开几张野餐垫。', '有人带了音箱，有人带了牌，还有人什么都没带。'],
      [ac('坐下来一起吃东西', ['你被塞了一手零食。', '吃到一半，有人开始讲高中的事。'], [{ addStress: -4 }, { addAttr: ['network', 1] }]),
       ac('沿着湖走一圈', ['你回来时，牌局已经换了两轮。', '有人朝你招手，给你留了位置。'], [{ addStress: -2 }, { addAttr: ['experience', 1] }]),
       ac('提前回学校', ['你跟班长说了一声。', '公交车上，窗外的树一棵棵往后退。'], [{ addStress: -1 }])]),

    fest('fst-06', 'hall', ['evening_class'], [10, 10],
      ['校园歌手决赛，礼堂门口排着长队。', '你进场时，第一首歌已经开始了。'],
      [ac('站到最后，投票', ['你把票投给了那个唱跑调的人。', '散场时，他朝台下鞠了一躬。'], [{ addStress: -4 }, { addAttr: ['experience', 1] }]),
       ac('听到一半就走', ['你从侧门出去。', '走廊里还能听见副歌。'], [{ addStress: -1 }]),
       ac('在门口等朋友', ['朋友出来时嗓子已经喊哑。', '你们一路唱着回去。'], [{ addStress: -3 }, { addAttr: ['network', 1] }])]),

    fest('fst-07', 'canteen1', ['midday'], [12, 12],
      ['冬至，食堂窗口前排起长队，玻璃上全是白气。', '阿姨问你要不要加一份汤圆。'],
      [ac('要一碗汤圆', ['汤圆很烫，你吹了很久。', '吃完时，手指终于暖了。'], [{ addResource: ['money', -8] }, { addStress: -3 }]),
       ac('吃碗面就行', ['面汤冒着热气。', '你想起家里的冬至，没敢多想。'], [{ addResource: ['money', -12] }, { addStress: -1 }]),
       ac('给家里打个电话', ['电话接通时，背景里很吵。', '你说吃了汤圆，其实还没有。'], [{ addStress: -2 }, { addAttr: ['network', 1] }])]),

    fest('fst-08', 'lib24', ['golden'], [14, 14],
      ['期末冲刺周，24h 自习区的灯没有一盏是暗的。', '你找到一个靠墙的位置，把书摊开。'],
      [ac('按科目排一张表', ['表贴在桌角，每划掉一行，心里就轻一点。', '凌晨一点，你合上书，发现自己还撑得住。'], [{ addAttr: ['academic', 2] }, { addStress: 2 }, { addResource: ['energy', -10] }]),
       ac('只复习最没底的那门', ['你把那门课的目录抄了一遍。', '抄完才发现，真正不会的只有三章。'], [{ addAttr: ['academic', 1] }, { addStress: 1 }]),
       ac('回去睡，明天早起', ['你走出自习区，走廊的灯还亮着。', '这一觉睡得很沉。'], [{ addResource: ['energy', 10] }, { addStress: -2 }])]),

    fest('fst-09', 'dorm', ['golden'], [15, 15],
      ['跨年前一晚，宿舍楼里有人放着歌，走廊上飘着泡面味。', '室友问你要不要一起守到十二点。'],
      [ac('一起守岁', ['你们把零食摊在床上。', '十二点一到，整栋楼都响了一声。'], [{ addStress: -4 }, { addAttr: ['network', 1] }]),
       ac('戴上耳机，自己待着', ['你听完了一整张专辑。', '窗外有人喊新年快乐，你跟着小声说了一句。'], [{ addStress: -2 }]),
       ac('早点睡，明天还有事', ['你把闹钟调到平时的时间。', '走廊的歌声隔着一层门，慢慢远了。'], [{ addResource: ['energy', 6] }, { addStress: -1 }])]),

    fest('fst-10', 'hall', ['evening_class'], [16, 16],
      ['招聘会摆进礼堂，展位从门口排到舞台。', '你夹着简历，在人群里一家家看过去。'],
      [ac('投出第一份简历', ['对方翻了两页，问了一个你没准备的问题。', '你答完，手心全是汗。'], [{ addAttr: ['experience', 1] }, { addStress: 2 }]),
       ac('先看一圈，不急着投', ['你记下几家感兴趣的公司。', '走出礼堂时，心里有了一个模糊的方向。'], [{ addAttr: ['experience', 1] }, { addStress: -1 }]),
       ac('帮同学看展位', ['你们分头跑，最后在门口对了一遍信息。', '那天晚上，群里多了一整页笔记。'], [{ addAttr: ['network', 1] }, { addResource: ['energy', -5] }])]),

    fest('fst-11', 'lib', ['morning'], [17, 17],
      ['考试周第一天，图书馆门口排队的人比平时早了一小时。', '你翻着笔记，最后一页还没背完。'],
      [ac('再看一遍错题', ['进考场前，你把错题本合上。', '第一道题正是刚看过的那一类。'], [{ addAttr: ['academic', 2] }, { addStress: 1 }]),
       ac('不看了，先进考场', ['你把笔记塞进书包。', '坐下时，心跳反而慢下来。'], [{ addStress: -1 }]),
       ac('去走廊透口气', ['走廊里全是背书的人。', '你站在窗边，把呼吸放慢。'], [{ addStress: -2 }])]),

    fest('fst-12', 'gate', ['golden'], [18, 18],
      ['毕业季的校门口摆着花和相机，穿学士服的人一批批经过。', '你站在门内，看着他们往外走。'],
      [ac('帮陌生人拍一张合影', ['他们站成一排，喊了三二一。', '照片里，每个人都笑得很用力。'], [{ addStress: -3 }, { addAttr: ['network', 1] }]),
       ac('在校门口站一会儿', ['风把横幅吹得哗哗响。', '你想，明年这个时候，站在这里的人会是谁。'], [{ addStress: -2 }, { addAttr: ['experience', 1] }]),
       ac('转身回图书馆', ['你还有没看完的书。', '身后的笑声被门慢慢隔开。'], [{ addAttr: ['academic', 1] }, { addStress: 1 }])]),

    // ── 核心日常路线补密（25 条；普通作息实际会走到的地点×时段）──
    amb('amb-631', 'lib', ["morning","midday","evening_class","golden"], null, 3,
      ['图书馆的闭馆音乐还没响，靠窗那排已经空了一半。', '你把书往中间挪了挪，给晚来的人留出位置。'],
      [ac('再看完这一章', ['最后一页翻过去时，柜台已经在收书。', '你合上书，觉得今天至少抓住了一点。'], [{ addAttr: ['academic', 1] }, { addStress: -1 }]),
       ac('收拾东西，去操场走一圈', ['夜风把图书馆里的闷气吹散。', '你走到看台下，听见自己的脚步声。'], [{ addStress: -2 }, { addResource: ['energy', -3] }])], 5),

    amb('amb-632', 'lib', ["morning","midday","evening_class","golden"], null, 2,
      ['书架间有人在低声讨论，声音压得很轻，还是传到了你这排。', '你听出那是明天要交的小组作业。'],
      [ac('过去问一句', ['他们给你挪出半张桌子。', '讨论到闭馆，分工终于定下来。'], [{ addAttr: ['network', 1] }, { addStress: -1 }]),
       ac('戴上耳机，继续自己的', ['音乐盖住了人声。', '你写完最后一页，抬头时那一组已经走了。'], [{ addAttr: ['academic', 1] }, { addStress: 1 }])], 5),

    amb('amb-633', 'lib', ["morning","midday","evening_class","golden"], null, 2,
      ['开馆不久，窗边的光还没挪到桌子中间。', '你摊开书，先把今天最不想看的那门放在最上面。'],
      [ac('先啃最难的', ['看了半小时，第一道题终于有了思路。', '后面的内容，忽然没那么吓人。'], [{ addAttr: ['academic', 2] }, { addStress: 1 }]),
       ac('从简单的开始热身', ['两页笔记很快过完。', '你有了点信心，才翻到那门难的。'], [{ addAttr: ['academic', 1] }, { addStress: -1 }])], 5),

    amb('amb-634', 'lib24', ["morning","midday","evening_class","golden"], null, 3,
      ['24h 自习区的开水机前排着两个人，泡面的味道从角落飘过来。', '你摸了摸自己的肚子。'],
      [ac('也泡一碗', ['热气把眼镜蒙住。', '吃完继续写，手是暖的。'], [{ addResource: ['money', -5] }, { addResource: ['energy', 5] }, { addStress: -1 }]),
       ac('忍一忍，先把这页写完', ['胃叫了两声，你装作没听见。', '写完时，泡面味已经散了。'], [{ addAttr: ['academic', 1] }, { addResource: ['fatigue', 2] }])], 5),

    amb('amb-635', 'lib24', ["morning","midday","evening_class","golden"], null, 2,
      ['白板上有人写了倒计时，数字每天都被擦掉重写。', '今天那一格还没人填。'],
      [ac('把今天的数字补上', ['你写完，旁边有人抬头看了一眼。', '倒计时继续走，但没那么吓人了。'], [{ addStress: -2 }, { addAttr: ['academic', 1] }]),
       ac('不碰白板，回座位', ['你绕开那面白板。', '坐下时，还是忍不住算了一下还剩几天。'], [{ addStress: 1 }])], 5),

    amb('amb-636', 'canteen1', ["morning","midday","evening_class","golden"], null, 2,
      ['晚课前的食堂最空，打菜窗口只开了两个。', '阿姨把最后一勺汤盛给你。'],
      [ac('坐下来慢慢吃', ['餐厅里没什么人，勺子碰盘子的声音很清楚。', '吃完你还有时间走回教学楼。'], [{ addResource: ['money', -12] }, { addStress: -2 }]),
       ac('打包，边走边吃', ['纸盒烫手，你走得很慢。', '到教室时，刚好赶上上课。'], [{ addResource: ['money', -12] }, { addStress: 1 }])], 5),

    amb('amb-637', 'canteen1', ["morning","midday","evening_class","golden"], null, 2,
      ['清晨的食堂刚开门，蒸笼的白气把窗口糊住了。', '你买了一个包子和一杯豆浆。'],
      [ac('坐下吃完', ['包子很烫，你吹了很久。', '出门时，校园还没有完全醒。'], [{ addResource: ['money', -5] }, { addResource: ['energy', 6] }, { addStress: -1 }]),
       ac('边走边吃', ['豆浆洒了一点在手上。', '你到教室时，刚好占到最后排。'], [{ addResource: ['money', -5] }, { addAttr: ['academic', 1] }])], 5),

    amb('amb-638', 'field', ["morning","midday","evening_class","golden"], null, 3,
      ['操场的灯刚亮，跑道上的人不多。', '你沿着最外道走，鞋底蹭着红色的塑胶。'],
      [ac('走三圈再回', ['第三圈时，天完全暗了。', '你走出操场，觉得身上的力气被重新排过。'], [{ addStress: -3 }, { addResource: ['energy', -4] }]),
       ac('在草坪边坐一会儿', ['有人在不远处练球。', '你看着看着，忘了看手机。'], [{ addStress: -2 }])], 5),

    amb('amb-639', 'field', ["morning","midday","evening_class","golden"], null, 2,
      ['球场上有人缺人，朝你喊了一声。', '你把书包放在看台下。'],
      [ac('上场踢一会儿', ['你跑得不多，但传了两脚好球。', '散场时，有人拍了拍你的肩。'], [{ addResource: ['energy', -8] }, { addStress: -3 }, { addAttr: ['network', 1] }]),
       ac('摆摆手，在看台坐着', ['他们继续踢。', '你听着球鞋和草地的摩擦声，慢慢把气喘匀。'], [{ addStress: -2 }])], 5),

    amb('amb-640', 'mall', ["morning","midday","evening_class","golden"], null, 2,
      ['商圈的橱窗亮得刺眼，你从一家店走到另一家。', '没有一样东西是非买不可的。'],
      [ac('只逛不买', ['你在镜子前试了一件外套，又挂回去。', '出门时，店员还是说了声慢走。'], [{ addStress: -2 }, { addAttr: ['experience', 1] }]),
       ac('买一杯饮料，坐在中庭', ['中庭的喷泉声盖过了人声。', '你坐了一会儿，才想起来看时间。'], [{ addResource: ['money', -18] }, { addStress: -1 }])], 5),

    amb('amb-641', 'mall', ["morning","midday","evening_class","golden"], null, 1,
      ['电玩城的音效从门口涌出来，兑换柜里摆着一排毛绒玩具。', '你换了几个币。'],
      [ac('玩两局就走', ['第一局输得很快，第二局撑到了最后。', '你把赢来的票塞进口袋，没去兑换。'], [{ addResource: ['money', -20] }, { addStress: -2 }]),
       ac('把币送给旁边的小孩', ['小孩愣了一下，接过去说了声谢谢。', '你站在旁边看他把币一个个投完。'], [{ addStress: -3 }, { addAttr: ['network', 1] }])], 8),

    amb('amb-642', 'club', ["evening_class","golden"], null, 3,
      ['活动中心的灯只开了一半，桌上摊着上次活动没收拾的海报。', '你一个人把椅子摆回原位。'],
      [ac('把海报叠好收起来', ['柜子里已经有一摞旧海报。', '你关灯时，走廊里传来隔壁社团的笑声。'], [{ addAttr: ['selfreliance', 1] }, { addStress: -2 }]),
       ac('坐在窗边等例会开始', ['窗外的操场亮着灯。', '人陆陆续续来了，有人给你带了杯水。'], [{ addAttr: ['network', 1] }, { addStress: -1 }])], 5),

    amb('amb-643', 'club', ["evening_class","golden"], null, 2,
      ['公告栏上贴着一张没署名的招募启事，字写得很用力。', '下面留了一行空白的联系方式。'],
      [ac('把联系方式补上', ['你写了自己的名字和班级。', '第二天，启事下面多了一行「收到」。'], [{ addAttr: ['network', 1] }, { addStress: 1 }]),
       ac('看完就走', ['你记住了一个时间。', '例会那天，你没有去。'], [{ addStress: -1 }])], 6),

    amb('amb-644', 'teach_new', ["morning","midday"], null, 3,
      ['教室还没开灯，前排的窗帘被风掀起一角。', '你把书放在桌上，听见走廊里有人跑过去。'],
      [ac('提前十分钟预习', ['老师在铃响前进来，看见你翻了书。', '那一节课，你听得很顺。'], [{ addAttr: ['academic', 1] }, { addStress: -1 }]),
       ac('趴在桌上补一会儿觉', ['铃响时你惊醒。', '老师已经讲到第二页，你花了半节课才追上。'], [{ addResource: ['energy', 4] }, { addStress: 1 }])], 5),

    amb('amb-645', 'teach_new', ["morning","midday"], null, 2,
      ['外面下起小雨，教学楼门口堆着一排没带伞的人。', '你手里也只有一把。'],
      [ac('和陌生人共一把伞去食堂', ['对方把伞往你这边偏了偏。', '到食堂时，他半边肩膀都湿了。'], [{ addAttr: ['network', 1] }, { addStress: -1 }]),
       ac('等雨小一点再走', ['你靠在门边，看雨落在台阶上。', '十分钟后，雨真的小了。'], [{ addStress: -2 }, { addResource: ['energy', 2] }])], 5),

    amb('amb-646', 'tea_street', ["evening_class","golden"], null, 2,
      ['奶茶街的店陆续打烊，只有一家还亮着灯。', '你推门进去，铃铛响了一声。'],
      [ac('点最后一杯', ['店员开始收东西，做得很慢。', '你坐在窗边，看街上的灯一盏盏灭。'], [{ addResource: ['money', -15] }, { addStress: -2 }]),
       ac('问一句还有多久打烊', ['「还有十分钟。」店员笑了笑。', '你买了杯热的，站在门口喝完。'], [{ addResource: ['money', -15] }, { addStress: -1 }])], 5),

    amb('amb-647', 'tea_street', ["evening_class","golden"], null, 2,
      ['奶茶街的霓虹灯忽明忽暗，几个学生蹲在路边分一袋炸串。', '你从他们旁边走过去。'],
      [ac('也买一份，蹲在路边吃', ['油纸袋很快透了。', '你站起来时，腿有点麻。'], [{ addResource: ['money', -12] }, { addStress: -2 }]),
       ac('快步走回学校', ['身后的笑声越来越远。', '校门口的风比街上干净。'], [{ addStress: -1 }])], 5),

    amb('amb-648', 'dorm', ["morning","midday","evening_class","golden"], null, 3,
      ['宿舍楼的水房亮着灯，洗衣机转到最后一遍。', '你把衣服晾在阳台上，风把衣架吹得叮当响。'],
      [ac('把衣服一件件挂好', ['阳台的灯不太亮，你看不清领口有没有洗干净。', '回屋时，手上有一股洗衣粉的味道。'], [{ addAttr: ['selfreliance', 1] }, { addStress: -2 }]),
       ac('先堆着，明天再说', ['你把盆往角落一放。', '第二天早上，衣服已经有点味了。'], [{ addStress: 1 }])], 5),

    amb('amb-649', 'dorm', ["morning","midday","evening_class","golden"], null, 2,
      ['室友在打游戏，耳机漏出来的声音一闪一闪。', '桌上放着他给你带的夜宵。'],
      [ac('坐下一起吃', ['你们聊了几句游戏，又聊到明天的课。', '夜宵吃完，谁也没提睡觉。'], [{ addStress: -2 }, { addAttr: ['network', 1] }, { addResource: ['fatigue', 2] }]),
       ac('拿了夜宵，回自己桌前', ['你边吃边翻书。', '室友把音量调小了一格。'], [{ addStress: -1 }, { addAttr: ['academic', 1] }])], 5),

    amb('amb-650', 'empty_room', ["morning","midday","evening_class","golden"], null, 2,
      ['空自习室只有你一个人，窗帘没拉开，屋里还是灰的。', '你把台灯打开，光圈只够照住一本书。'],
      [ac('关掉手机，看到中午', ['抬起头时，走廊里已经有饭盒的味道。', '你写完了一整节，脑子很静。'], [{ addAttr: ['academic', 2] }, { addStress: -1 }]),
       ac('拉开窗帘，让光进来', ['屋里一下亮了。', '你重新坐下，觉得书上的字也清楚了。'], [{ addStress: -2 }, { addAttr: ['academic', 1] }])], 5),

    amb('amb-651', 'empty_room', ["morning","midday","evening_class","golden"], null, 2,
      ['晚上没课的空教室只剩一排灯，黑板还留着上一节课的板书。', '你在最后一排坐下。'],
      [ac('把板书抄下来', ['写到一半，你发现有一处老师写错了。', '你把它改过来，心里有点得意。'], [{ addAttr: ['academic', 1] }, { addStress: -1 }]),
       ac('擦掉黑板，重新写自己的计划', ['粉笔灰落在袖子上。', '写完时，你知道了今晚要做什么。'], [{ addAttr: ['selfreliance', 1] }, { addStress: -2 }])], 5),

    amb('amb-652', 'laboratory', ["evening_class","golden"], null, 2,
      ['实验室的走廊很安静，仪器待机的指示灯一闪一闪。', '你路过门口，看见里面还亮着一盏台灯。'],
      [ac('敲门进去看看', ['是隔壁组的人在收数据。', '你帮他把一箱器材搬回柜子。'], [{ addAttr: ['network', 1] }, { addResource: ['energy', -4] }]),
       ac('不打扰，继续走', ['走廊尽头的窗户开着。', '你站了一会儿，听见仪器低低地响。'], [{ addStress: -1 }])], 6),

    amb('amb-653', 'laboratory', ["evening_class","golden"], null, 2,
      ['实验楼的自习角堆着几本翻旧的手册，页角都卷了。', '你抽出一本，里面夹着一张前人的便签。'],
      [ac('把便签读完', ['上面写着某个仪器的常见故障。', '你把它拍下来，放回原处。'], [{ addAttr: ['academic', 1] }, { addStress: -1 }]),
       ac('合上手册，回宿舍', ['你走到楼下，实验楼的灯还亮着。', '你忽然想，以后会不会也有一盏是你的。'], [{ addStress: -2 }])], 6),

    amb('amb-654', 'canteen1', ["morning","midday","evening_class","golden"], null, 2,
      ['食堂的汤锅还温着，阿姨问你要不要加一勺。', '你点了点头。'],
      [ac('端着汤找个角落坐下', ['汤有点咸，但很暖。', '你喝完最后一口，才起身。'], [{ addResource: ['money', -4] }, { addStress: -2 }]),
       ac('打包带走', ['塑料袋在手里晃。', '你走到教学楼门口，汤还是热的。'], [{ addResource: ['money', -4] }, { addStress: -1 }])], 5),

    amb('amb-655', 'mall', ["morning","midday","evening_class","golden"], null, 2,
      ['商圈的广场上有人在弹唱，围了一小圈人。', '你站在圈外听了一会儿。'],
      [ac('听完这一首', ['唱歌的人忘了一句词，自己先笑了。', '人群散开时，你往学校的方向走。'], [{ addStress: -3 }, { addAttr: ['experience', 1] }]),
       ac('扫码打赏，转身离开', ['他朝你点了点头。', '你走进地铁口，歌声被风截断。'], [{ addResource: ['money', -10] }, { addStress: -2 }])], 5)
  ];
})(typeof globalThis !== 'undefined' ? globalThis : this);
