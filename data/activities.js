// data/activities.js
(function (root) {
  'use strict';
  root.Game = root.Game || {};
  root.Game.data = root.Game.data || {};
  function act(id,name,category,slotType,location,cost,income,fatigue,ret,pool){
    var o = {id:id,name:name,category:category,slotType:slotType,location:location,
             cost:cost,fatigueWeek:fatigue,returnHour:ret,givesPool:pool};
    if (income) o.income = income;
    return o;
  }
  var FREE = ['morning','midday','evening_class','golden'];
  root.Game.data.activities = [
    act('study','自习','study',FREE,'lib',{money:0,energy:15},0,0,21,'academic'),
    act('review','刷题复习','study',FREE,'lib24',{money:0,energy:18},0,1,21,'academic'),
    act('rest','宿舍休息','rest',FREE,'dorm',{money:0,energy:-20},0,-5,23,'none'),
    act('meal','食堂吃饭','errand',FREE,'canteen1',{money:12,energy:0},0,0,21,'none'),
    act('bubbletea','喝奶茶','leisure',['golden','evening_class'],'tea_street',{money:15,energy:0},0,0,22,'external'),
    act('club','社团活动','social',['evening_class','golden'],'club',{money:0,energy:12},0,1,22,'external'),
    act('social','朋友聚会','social',['golden'],'mall',{money:70,energy:10},0,1,23,'external'),
    act('sport','跑步体能','rest',FREE,'field',{money:0,energy:-10},0,-3,21,'external'),
    act('tutor','家教(1份)','work',['evening_class'],'student_home',{money:0,energy:20},200,5,22,'academic'),
    act('convenience','便利店排班','work',['midday','evening_class'],'mall',{money:0,energy:15},90,2,22,'external'),
    act('leisure','校外闲逛','leisure',['golden'],'night_market',{money:30,energy:8},0,0,23,'external'),
    act('attend','去上课','study',[],'teach_new',{money:0,energy:0},0,0,21,'academic')
  ];
})(typeof globalThis !== 'undefined' ? globalThis : this);
