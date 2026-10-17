// js/save.js — localStorage 存档:版本键 ucls:save:v1 + {version, state} 包裹(D-P2-10)
// byte-stable 契约:序列化不写任何时钟字段(savedAt 等),同 state 两次 stringify 逐字节一致。
// 软失败契约:存储缺席(vm/隐私模式)→ save/auto 返回 false、load 返回 null、clear/has noop,均不抛;
// 存储在场但抛错(配额满/SecurityError)同样整体兜底:save→false、load→null、has→false、clear→noop。
// 读档面(P3c A1 收口,取代 D-P3a 的 M-4「原样返回 obj.state」通面):load 经 sanitize——
// 拒绝路径(整单 null):JSON 损坏 / 版本高于当前(version-future)或低于下限·非整数(version) / state 非纯对象 /
// seed 非整数 / 任一 baseline 字段或 resources/attrs 子键形状损坏(修形状=替玩家改人生,不可静默)/
// 迁移函数抛错或返回真值非对象(bad-migration,链上 try 包整段循环体,一律不逸出 load);
// 补默认路径:baseline 有而档无的字段,以同 seed createInitialState 的初值深拷贝补上
// (在档字段原位保留、只尾追缺键 ⇒ 完好档 stringify 逐字节不变,同 seed 复放语义不动)。
// 迁移缝(P3k-T4,取代 D-P3a-15「版本全等否则丢进度」):版本走区间 [SAVE_MIN_VERSION, SAVE_VERSION],
// 落在 (下限,当前) 的档先按 G.save.MIGRATIONS[fromVersion] 逐级升到当前,再进 seed/形状/补默认。
// 约定:**加字段不 bump 版本**——上面的补默认已按 seed 深拷贝初值兜住缺键,内容更新不丢玩家进度;
// 只有语义变更(改名/重构/删)才 bump SAVE_VERSION 并在 MIGRATIONS 登记一条纯函数(零时钟零 rng)。
// endReason 仅 endGame 后置,消费方仍不得假定键存在;load 永不抛(抛错面全转拒绝)。
(function (root) {
  'use strict';
  function boot() {
    var G = root.Game;
    function key() { return G.data.config.SAVE_KEY; }
    function quickKey() { return G.data.config.SAVE_KEY + ':quick'; }   // polish-loop 即时存读档独立槽
    function store() { return root.localStorage || null; }
    function saveTo(k, state) {
      try {
        var s = store();
        if (!s) return false;
        s.setItem(k, JSON.stringify({ version: G.data.config.SAVE_VERSION,
                                     state: state }));
        return true;
      } catch (e) { return false; }
    }
    function save(state) { return saveTo(key(), state); }
    function shapeOf(v) {
      if (Array.isArray(v)) return 'array';
      if (v === null) return 'null';
      return typeof v;
    }
    function clonePlain(v) { return JSON.parse(JSON.stringify(v)); }
    // 子键面:compound 字段(resources/attrs)逐子键判形状。只判 baseline 声明的子键:
    // 缺则补初值(深拷贝)、形状不符即拒。不递归更深(契约字段均两级)。
    function sanitizeSub(st, base, parent, out) {
      var keys = Object.keys(base);
      for (var i = 0; i < keys.length; i++) {
        var k = keys[i];
        if (!(k in st)) { st[k] = clonePlain(base[k]); continue; }
        if (shapeOf(st[k]) !== shapeOf(base[k])) { out.reason = 'bad-shape:' + parent + '.' + k; return false; }
      }
      return true;
    }
    // sanitize:merge 防御唯一裁决点。返回 {ok, state} 或 {ok:false, reason}(dev 审计面)。
    // 纯函数纪律:零 rng、零时钟;createInitialState 走档内 seed ⇒ 补默认不引入新状态分叉。
    function sanitize(obj) {
      var out = { ok: false, reason: '' };
      if (!obj || typeof obj !== 'object' || Array.isArray(obj)) { out.reason = 'corrupt'; return out; }
      // 版本区间闸门(P3k-T4,取代 D-P3a-15 的全等拒绝):高于当前=未来档,单列 version-future
      // 便于审计;低于 SAVE_MIN_VERSION=超出可迁移范围,仍整单拒读 reason=version
      // (旧 v1 档的「拒读不迁移」既有钉与裁决不受影响)。
      var cfg = G.data.config;
      if (typeof obj.version !== 'number' || !Number.isInteger(obj.version)) { out.reason = 'version'; return out; }
      if (obj.version > cfg.SAVE_VERSION) { out.reason = 'version-future'; return out; }
      // 下限兜成 || SAVE_VERSION:config.js 缺席该键(旧缓存)时 fail-closed,退化为改动前的严格全等。
      if (obj.version < (cfg.SAVE_MIN_VERSION || cfg.SAVE_VERSION)) { out.reason = 'version'; return out; }
      var st = obj.state;
      if (!st || typeof st !== 'object' || Array.isArray(st)) { out.reason = 'no-state'; return out; }
      if (!G.state) { out.reason = 'no-state-module'; return out; }
      // 逐级升版:v→v+1,缺 upgrader 视作恒等(加字段不 bump 的约定 ⇒ 中间可无步骤)。
      // 迁移必须早于 seed 判定/形状校验/补默认——upgrader 拿到的是旧形状档,由它改名/重构
      // 成当前形状;纯函数纪律同上:零时钟零 rng,只在 obj 自身进出。
      var M = (G.save && G.save.MIGRATIONS) || {};
      for (var v = obj.version; v < cfg.SAVE_VERSION; v++) {
        // P3k 终检 C(复审 Imp#3):try 包**整段循环体**而非只包 upgrader 调用。旧形制把
        // 「obj.version = v + 1」留在 try 外,upgrader 返回真值非对象(字符串/数字等奇形)时
        // 该赋值即抛 TypeError 并直逸出 sanitize → load 抛穿,破本文件头条「load 永不抛」契约。
        try {
          if (M[v]) { obj = M[v](obj) || obj; }
          obj.version = v + 1;
        } catch (e) { out.reason = 'bad-migration'; return out; }
      }
      // 链尾防御性复核:逐级升版理论上恒到当前,upgrader 若乱改落点也整单拒读(复用既有 reason)。
      if (obj.version !== cfg.SAVE_VERSION) { out.reason = 'version'; return out; }
      // 迁移可整体替换 obj ⇒ 重取 state 引用;同一 no-state 判定复跑一次,兜住写坏的 upgrader
      // (load 永不抛:宁可拒读,不可让后面的 st.seed 抛穿 loadWithStatus)。
      st = obj.state;
      if (!st || typeof st !== 'object' || Array.isArray(st)) { out.reason = 'no-state'; return out; }
      if (typeof st.seed !== 'number' || !Number.isInteger(st.seed)) { out.reason = 'bad-seed'; return out; }
      var base = G.state.createInitialState(st.seed >>> 0);
      var keys = Object.keys(base);
      for (var i = 0; i < keys.length; i++) {
        var k = keys[i];
        if (!(k in st)) { st[k] = clonePlain(base[k]); continue; }
        if (shapeOf(st[k]) !== shapeOf(base[k])) { out.reason = 'bad-shape:' + k; return out; }
      }
      if (!sanitizeSub(st.resources, base.resources, 'resources', out)) return out;
      if (!sanitizeSub(st.attrs, base.attrs, 'attrs', out)) return out;
      return { ok: true, state: st, reason: '' };
    }
    // loadWithStatus:拒绝原因的可审计面(测试/dev 面板用;load 是其 null 投影)。
    function readFrom(k) {
      var raw;
      try {
        var s = store();
        if (!s) return { ok: false, reason: 'no-store', state: null };
        raw = s.getItem(k);
      } catch (e) { return { ok: false, reason: 'read-error', state: null }; }
      if (!raw) return { ok: false, reason: 'empty', state: null };
      var obj;
      try { obj = JSON.parse(raw); } catch (e) { return { ok: false, reason: 'corrupt', state: null }; }
      var r = sanitize(obj);
      if (r.ok) return { ok: true, reason: '', state: r.state };
      return { ok: false, reason: r.reason, state: null };
    }
    function loadWithStatus() { return readFrom(key()); }
    function load() { return loadWithStatus().state; }
    function has() {
      try { var s = store(); return !!(s && s.getItem(key())); } catch (e) { return false; }
    }
    function clear() {
      try { var s = store(); if (s) s.removeItem(key()); } catch (e) { /* noop */ }
    }
    // polish-loop 即时存读档:独立 quickKey 槽,复用同一 {version,state} 信封 + sanitize 读档防御。
    // 与主存档(autoSave)互不覆写;byte-stable 契约同守(不写时钟)。全软失败,永不抛。
    function quickSave(state) { return saveTo(quickKey(), state); }
    function quickLoad() { return readFrom(quickKey()).state; }
    function quickLoadWithStatus() { return readFrom(quickKey()); }
    function quickHas() {
      try { var s = store(); return !!(s && s.getItem(quickKey())); } catch (e) { return false; }
    }
    function quickClear() {
      try { var s = store(); if (s) s.removeItem(quickKey()); } catch (e) { /* noop */ }
    }
    // MIGRATIONS:逐级升版扩展表 {fromVersion: 迁移函数(obj) 返回升级后的 obj}
    // (sanitize 里在 seed/形状/补默认之前跑)。当前空=没有语义变更;登记时机只在 bump
    // SAVE_VERSION 时,一条管 fromVersion→fromVersion+1。纯函数:零时钟零 rng;可整体替换
    // obj,但须留 obj.state 为纯对象(否则拒读 reason=no-state);upgrader 抛错**或返回真值非对象**
    // 都不逸出 load——链上 try 包整段循环体(P3k 终检 C),整单拒读 reason=bad-migration。
    G.save = { save: save, load: load, loadWithStatus: loadWithStatus,
               has: has, clear: clear, auto: save, MIGRATIONS: {},
               quickSave: quickSave, quickLoad: quickLoad,
               quickLoadWithStatus: quickLoadWithStatus, quickHas: quickHas, quickClear: quickClear };
  }
  root.Game = root.Game || {};
  boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
