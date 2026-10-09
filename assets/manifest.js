// assets/manifest.js — 显式资源注册表:file:// 无目录列举,一切资源按逻辑键查表取显式路径。
// 纯前端约定:IIFE 挂 Game.assets;图片仅为占位可替换(设计稿 §15 可攻略角色原型未定)。
(function (root) {
  'use strict';
  root.Game = root.Game || {};

  // 逻辑键 → {path, kind, w?, h?, label}。键名 kebab-case;path 相对 index.html,file:// 直读。
  // bg-* 对应 data/locations.js 的地点 id(下划线转连字符);portrait-* 为占位 NPC 三表情立绘。
  var manifest = {
    'bg-dorm':          { path: 'assets/img/bg/bg-dorm.png',          kind: 'image', w: 1024, h: 768,  label: '宿舍' },
    'bg-lib':           { path: 'assets/img/bg/bg-lib.png',           kind: 'image', w: 1024, h: 768,  label: '图书馆' },
    'bg-teach-new':     { path: 'assets/img/bg/bg-teach-new.png',     kind: 'image', w: 1024, h: 768,  label: '新教学楼' },
    'bg-field':         { path: 'assets/img/bg/bg-field.png',         kind: 'image', w: 1024, h: 768,  label: '操场' },
    'bg-tea-street':    { path: 'assets/img/bg/bg-tea-street.png',    kind: 'image', w: 1024, h: 768,  label: '奶茶街' },
    'bg-mall':          { path: 'assets/img/bg/bg-mall.png',          kind: 'image', w: 1024, h: 768,  label: '商圈' },
    'bg-night-market':  { path: 'assets/img/bg/bg-night-market.png',  kind: 'image', w: 1024, h: 768,  label: '夜市' },
    'bg-hall':          { path: 'assets/img/bg/bg-hall.png',          kind: 'image', w: 1024, h: 768,  label: '礼堂' },

    // 占位 NPC(依据 data/events/scripted.js 实出现的身份,原型未定,不代表攻略角色定装):
    // 室友(sc-002)、社团社长/学姐(sc-010)、实验搭档(sc-009)。各 3 表情。
    'portrait-roommate-neutral':     { path: 'assets/img/portrait/portrait-roommate-neutral.png',     kind: 'image', w: 768, h: 1024, label: '室友·中性' },
    'portrait-roommate-happy':       { path: 'assets/img/portrait/portrait-roommate-happy.png',       kind: 'image', w: 768, h: 1024, label: '室友·喜' },
    'portrait-roommate-angry':       { path: 'assets/img/portrait/portrait-roommate-angry.png',       kind: 'image', w: 768, h: 1024, label: '室友·怒' },
    'portrait-club-senior-neutral':  { path: 'assets/img/portrait/portrait-club-senior-neutral.png',  kind: 'image', w: 768, h: 1024, label: '社长学姐·中性' },
    'portrait-club-senior-happy':    { path: 'assets/img/portrait/portrait-club-senior-happy.png',    kind: 'image', w: 768, h: 1024, label: '社长学姐·喜' },
    'portrait-club-senior-worried':  { path: 'assets/img/portrait/portrait-club-senior-worried.png',  kind: 'image', w: 768, h: 1024, label: '社长学姐·忧' },
    'portrait-lab-partner-neutral':  { path: 'assets/img/portrait/portrait-lab-partner-neutral.png',  kind: 'image', w: 768, h: 1024, label: '实验搭档·中性' },
    'portrait-lab-partner-worried':  { path: 'assets/img/portrait/portrait-lab-partner-worried.png',  kind: 'image', w: 768, h: 1024, label: '实验搭档·忧' },
    'portrait-lab-partner-angry':    { path: 'assets/img/portrait/portrait-lab-partner-angry.png',    kind: 'image', w: 768, h: 1024, label: '实验搭档·怒' }
  };

  function has(key) {
    return Object.prototype.hasOwnProperty.call(manifest, key);
  }

  // 取显式路径(file:// 可作 <img src> 或背景 url 用);未知键返回 null。
  function url(key) {
    var e = manifest[key];
    return e ? e.path : null;
  }

  // 按需加载:有文档环境时返回节点,否则退化为 URL 字符串(或 null)。
  // 用 div+background-image 而非 <img>:文件缺失时浏览器不弹裂图图标,天然安全。
  // 任何未登记/非图片键 → 占位色块节点(asset asset-missing),永不阻断游玩。
  function load(key) {
    var doc = root.document;
    var e = has(key) ? manifest[key] : null;
    if (!doc || !doc.createElement) return e ? e.path : null;
    var n = doc.createElement('div');
    if (e && e.kind === 'image') {
      n.className = 'asset asset-image';
      n.style.backgroundImage = 'url("' + e.path + '")';
    } else {
      n.className = 'asset asset-missing';
    }
    n.setAttribute && n.setAttribute('data-asset', key);
    return n;
  }

  // ui.js 场景背景用:地点 id → 背景键(下划线转连字符)。
  function bgKeyForLocation(locationId) {
    return locationId ? 'bg-' + String(locationId).replace(/_/g, '-') : null;
  }

  root.Game.assets = {
    manifest: manifest,
    has: has,
    url: url,
    load: load,
    bgKeyForLocation: bgKeyForLocation
  };
})(typeof window !== 'undefined' ? window : globalThis);
