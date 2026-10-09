// tests/events-ambient.test.js
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

function loadEA() {
  const c = H.makeContext();
  ['data/config.js', 'js/state.js', 'js/rules.js', 'js/rng.js', 'js/events.js']
    .forEach(f => H.load(c, f));
  c.Game.data.scripted = [];
  c.Game.data.eventsMain = [];
  c.Game.data.ambient = [];
  return c;
}

// brief 规范测试体（第二段为准；brief 第一段循环写法仅示意）
function run(c, s, pool, n) {
  const hits = {};
  for (var i = 0; i < n; i++) {
    s.consumedEvents = []; s.recentEvents = []; s.weekAmbientCount = 0;
    s.lastEventSeg = '';   // 同段闸(D-P2-21)破闸：单 state 连抽 n 段需手动等效 clock 推进（终审 I4 测试适配）
    c.Game.data.ambient = pool();
    const ev = c.Game.events.pickFor(s, 'golden');
    hits[ev.id] = (hits[ev.id] || 0) + 1;
  }
  return hits;
}

test('ambient: weight 9:1 → 命中比约 9:1', () => {
  const c = loadEA(); const s = c.Game.state.createInitialState(42);
  const mk = (id, w) => ({ id:id, layer:'ambient', when:{}, weight:w,
                           scene:{lines:['a']}, choices:[] });
  const hits = run(c, s, () => [mk('heavy',9), mk('light',1)], 400);
  assert.ok(hits.heavy / hits.light > 4, '期望>4:1, 实得 ' + (hits.heavy / hits.light).toFixed(2));
});
test('ambient: 双池分路——weekAcademicLoad=1 时 academic 源权重×2、external ×0.5(单调断言)', () => {
  const mk = () => [
    { id:'acad', layer:'ambient', when:{}, weight:1, source:'academic',
      scene:{lines:['a']}, choices:[] },
    { id:'ext', layer:'ambient', when:{}, weight:1, source:'external',
      scene:{lines:['a']}, choices:[] }];
  // 按 loads 顺序逐档 400 抽，返回 academic 占比序列（同一 state 续用，rngCounter 递增）
  function series(loads) {
    const c = loadEA(); const s = c.Game.state.createInitialState(7);
    return loads.map(function (load) {
      s.weekAcademicLoad = load;
      const h = run(c, s, mk, 400);
      return h.acad / (h.acad + h.ext);
    });
  }
  const up = series([0, 0.5, 1]);       // load 升方向取样
  const down = series([1, 0.5, 0]);     // load 降方向取样（各自独立 ctx/state，rng 流不同）
  // 偏离 brief 原文处（ledger R-P2-5a 裁定②）：原断言 ratioLo<0.4 与 brief 自身 tilt 公式矛盾——
  // load=0 时 academic/external 因子恒 1，期望占比 0.5，<0.4 落在 ≈4σ 外数学上不可满足。
  // 按测试标题"单调断言"本意收敛：load=0 中性带 (0.4,0.6)；load=1 academic 占比 >0.6；
  // 并随 load 单调升——升序与降序两个取样方向都断言。
  assert.ok(up[0] > 0.4 && up[0] < 0.6, 'load=0 应落中性带(0.4,0.6), 实得 ' + up[0]);
  assert.ok(up[2] > 0.6, 'load=1 学术占比应 >0.6, 实得 ' + up[2]);
  assert.ok(down[0] > 0.6, 'load=1(降序首档)学术占比应 >0.6, 实得 ' + down[0]);
  assert.ok(down[2] > 0.4 && down[2] < 0.6, 'load=0(降序末档)应回落到中性带, 实得 ' + down[2]);
  assert.ok(up[0] < up[1] && up[1] < up[2], 'load 0→0.5→1 academic 占比单调升, 得 ' + up);
  assert.ok(down[0] > down[1] && down[1] > down[2], 'load 1→0.5→0 academic 占比单调降, 得 ' + down);
});
test('ambient: examWindow=1 时 study 源再 ×2、leisure 源 ×0.5(倾斜叠加,字段 P3 接线)', () => {
  const c = loadEA(); const s = c.Game.state.createInitialState(9);
  const mk = (id, src) => ({ id:id, layer:'ambient', when:{}, weight:1, source:src,
                             scene:{lines:['a']}, choices:[] });
  s.weekAcademicLoad = 0; s.examWindow = 1;
  const hits = run(c, s, () => [mk('stu','study'), mk('lea','leisure')], 400);
  assert.ok(hits.stu > hits.lea * 2, '考前 study 占比应过半,得 ' + hits.stu + ':' + hits.lea);
});
test('ambient: 同 seed 同序列两次抽 → id 序列逐位一致,且每次抽样消耗 rngCounter+1', () => {
  const c1 = loadEA(), c2 = loadEA();
  const mk = () => ['a','b','c','d'].map(id => ({ id:id, layer:'ambient',
    when:{}, weight:(id==='d'?4:1), scene:{lines:['x']}, choices:[] }));
  function seq(c) {
    const s = c.Game.state.createInitialState(2026);
    const out = [];
    for (var i = 0; i < 30; i++) {
      s.consumedEvents = []; s.recentEvents = []; s.weekAmbientCount = 0;
      s.lastEventSeg = '';   // 同段闸破闸（D-P2-21，run() 同款适配）
      c.Game.data.ambient = mk();
      out.push(c.Game.events.pickFor(s, 'golden').id);
    }
    return [out.join(','), s.rngCounter];
  }
  const a = seq(c1), b = seq(c2);
  assert.strictEqual(a[0], b[0]);
  assert.strictEqual(a[1], 30);
});
test('ambient: 非 ambient 层命中不消耗 rng(挂点空转不烧随机)', () => {
  const c = loadEA(); const s = c.Game.state.createInitialState(5);
  c.Game.data.scripted = [{id:'sc-r', layer:'scripted', when:{}, once:true,
                           scene:{lines:['a']}, choices:[]}];
  c.Game.data.ambient = [];
  c.Game.events.pickFor(s, 'golden');
  assert.strictEqual(s.rngCounter, 0);
});
// brief Produces 面：__ambientPick(state, slotName, list) 供测试直接注入候选，
// 与 pickFor 走同一实现（无第二套码路），此处钉其自身契约：同 seed 决定论 +
// rngCounter 每次抽样恰 +1 + 空候选返 null 且不烧随机。
test('ambient: __ambientPick 直注候选——同 seed 逐位一致，每次抽样 rngCounter+1，空池不烧 rng', () => {
  const mk = () => ['a','b','c'].map(id => ({ id:id, layer:'ambient', when:{},
    weight:(id==='c'?3:1), scene:{lines:['x']}, choices:[]}));
  function seq(c) {
    const s = c.Game.state.createInitialState(314);
    const out = [];
    for (var i = 0; i < 20; i++) out.push(c.Game.events.__ambientPick(s, 'golden', mk()).id);
    return [out.join(','), s.rngCounter];
  }
  const c1 = loadEA(), c2 = loadEA();
  const a = seq(c1), b = seq(c2);
  assert.strictEqual(a[0], b[0], '同 seed 两次 20 抽 id 序列逐位一致');
  assert.strictEqual(a[1], 20, '每次抽样恰消耗 rngCounter+1');
  const c3 = loadEA(); const s3 = c3.Game.state.createInitialState(314);
  assert.strictEqual(c3.Game.events.__ambientPick(s3, 'golden', []), null);
  assert.strictEqual(s3.rngCounter, 0, '空候选集直接返 null，不消耗 rng');
});

module.exports = { cases };
