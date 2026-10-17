// data/locations.js
(function (root) {
  'use strict';
  root.Game = root.Game || {};
  root.Game.data = root.Game.data || {};
  var ALL = ['morning','midday','evening_class','golden'];
  var DAY = ['morning','midday','evening_class'];
  function loc(id,name,region,campus,travel,open,acts){
    return {id:id,name:name,region:region,campus:campus,
            travelSegmentsFromDorm:travel,openSlots:open,unlockedActions:acts};
  }
  root.Game.data.locations = [
    loc('dorm','宿舍楼','宿舍区','in',0,ALL,['rest','call_home']),
    loc('canteen1','一食堂','生活区','in',1,ALL,['meal']),
    loc('canteen2','二食堂','生活区','in',1,ALL,['meal']),
    loc('canteen3','三食堂','生活区','in',1,ALL,['meal']),
    loc('store','楼下小卖部','生活区','in',0,ALL,['errand']),
    loc('water','水房','生活区','in',0,ALL,['errand']),
    loc('bath','澡堂','生活区','in',0,DAY,['shower']),
    loc('teach_old','老教学楼','教学区','in',1,DAY,['attend']),
    loc('teach_new','新教学楼','教学区','in',1,DAY,['attend']),
    loc('teach_lab','实验楼','教学区','in',2,DAY,['attend']),
    loc('lib','图书馆主馆','生活区','in',1,ALL,['study','review']),
    loc('lib24','24h自习区','生活区','in',1,ALL,['study','review']),
    loc('empty_room','空自习室','教学区','in',1,ALL,['study']),
    loc('field','操场','运动区','in',1,ALL,['run','rest','sport']),
    loc('gym','体育馆','运动区','in',2,ALL,['sport']),
    loc('court','篮球场','运动区','in',1,ALL,['sport']),
    loc('club','社团活动中心','生活区','in',2,['evening_class','golden'],['club']),
    loc('laboratory','实验室','教学区','in',2,DAY,['labassistant']),
    loc('print','打印店','生活区','in',0,ALL,['errand']),
    loc('express','快递点','生活区','in',1,ALL,['errand']),
    loc('clinic','校医院','生活区','in',1,DAY,['sick']),
    loc('counselor','辅导员办公室','教学区','in',1,DAY,['attend']),
    loc('aca_aff','教务处','教学区','in',1,DAY,['errand']),
    loc('hall','学生活动礼堂','生活区','in',1,['evening_class','golden'],['club']),
    loc('gate','校门口','校外商业','in',2,ALL,['move']),
    loc('lake','校内湖/草坪','校外自然','in',1,ALL,['rest','study']),
    loc('metro','地铁站','交通','out',3,ALL,['move']),
    loc('mall','商圈','校外商业','out',3,ALL,['leisure','social','meal','convenience']),
    loc('tea_street','奶茶街','校外商业','out',2,ALL,['bubbletea','social']),
    loc('restaurant','校外餐馆','校外商业','out',2,ALL,['meal','social']),
    loc('night_market','夜市','夜街','out',2,['golden'],['leisure','social']),
    loc('park','公园','校外自然','out',3,ALL,['rest','social']),
    loc('cinema','电影院','校外商业','out',3,['evening_class','golden'],['social','leisure']),
    loc('bookstore','书店','校外商业','out',2,ALL,['study','leisure']),
    loc('fitness','健身房','校外商业','out',2,ALL,['sport']),
    loc('netcafe','网吧','夜街','out',2,['golden'],['leisure']),
    loc('hotel','酒店','校外商业','out',3,['golden'],['sleep_out']),
    loc('fastfood24','24h快餐店','夜街','out',3,ALL,['sleep_fast']),
    loc('student_home','家教学生家','交通','out',4,['evening_class'],['tutor']),
    loc('station','火车站','交通','out',4,ALL,['move']),
    loc('hometown','老乡家/出租屋','校外自然','out',4,ALL,['rest','social'])
  ];
  // ---- §4 填表扩能位：新地点的视觉绑定写这张表，js/ui.js 零改动即可上屏 ----
  //   形如 root.Game.data.locAssets = {
  //     rooftop: { bg: 'bg-rooftop', x: 44, y: 66 }
  //   };
  //     bg  = assets/img/bg/<bg>.png 的文件名键（只写键，路径由呈现层统一拼，勿写 url/绝对路径）
  //     x/y = 大地图画布百分比坐标（'in'/'out' 两张底图各自定位）
  // 既有 41 地点的绑定仍留在 js/ui.js 的内置兜底表里（历史面，一字未动）；同名键以本表为准
  // ⇒ 想换老地点的美术资源也只需在这里补一行。bg 缺 ⇒ 兜底 'bg-campus-gate'；x/y 缺 ⇒ 兜底 {5,90}。
  root.Game.data.locAssets = root.Game.data.locAssets || {};
})(typeof globalThis !== 'undefined' ? globalThis : this);
