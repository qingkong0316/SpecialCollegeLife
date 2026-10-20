// tools/coverage.js — 内容覆盖率静态扫描（规范五条 · #2 · 2026-10-13）
// 依据：docs/DEEP_RESEARCH_同类游戏开发逻辑规范.md §8（Naninovel 逐文件覆盖率报告 [14]）
//       + §10（Ren'Py lint「即使本地触发不了也要修」/附带统计 [5]）；
//   mini-spec：docs/superpowers/specs/2026-10-13-content-coverage-tool-design.md
// 用法：node tools/coverage.js [--json]
// 纪律：只读静态扫描——零写盘、零 state 变更、零 rng、不改事件数据；不接 tests/run.js
//       （工具退出码仅供人工/CI 单独看，测试色不由它决定）。
// 判定源全部复用引擎真闸（events.eligible 的无 when 闸、rules.evalWhen 的 reason 面、
// map.isOpen 的移动闸、ambientPick 的加权循环），本文件不另立第二套口径。
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const H = require('../tests/harness');

// 装载链=index.html 的 data+引擎前缀（去 ui/main/save/tutorial/dialogue/scenes：本工具不渲染不落盘）
const FILES = [
  'data/config.js', 'data/courses.js', 'data/locations.js', 'data/activities.js', 'data/npcs.js',
  'data/case.js', 'data/events/scripted.js', 'data/events/social.js', 'data/events/main.js',
  'data/events/ambient.js', 'data/events/case.js',
  'js/state.js', 'js/rng.js', 'js/clock.js', 'js/content.js', 'js/schedule.js', 'js/map.js',
  'js/economy.js', 'js/fatigue.js', 'js/activities.js', 'js/exams.js',
  'js/rules.js', 'js/effects.js', 'js/events.js'
];

function loadGame() {
  const c = H.makeContext();
  FILES.forEach(f => H.load(c, f));
  return c;
}

function asList(v) { return Array.isArray(v) ? v : [v]; }
function bareFlag(k) { return k.charAt(0) === '!' ? k.slice(1) : k; }

// 引擎动态写入面的 flag 前缀（非 data 字面量，判定视作可写）：
//   keyevt_<npcId>_<stage>  ← js/social.js:40 读（命名空间闸）
//   broke_promise_<npc>     ← js/appointments.js:83 写（§10.4 摩擦挂钩位）
const ENGINE_FLAG_PREFIXES = ['keyevt_', 'broke_promise_'];
// pickFor 触及的 layer 全集（js/events.js firstTier(['main','scripted']) / ['case'] / ['npc'] / ambientPick）
const LIVE_LAYERS = ['main', 'scripted', 'case', 'npc', 'ambient'];

// flag 字面量写入集：事件 effects 的 flag/setFlag（与 js/checker.js:72-80 同口径）
function flagWritersOf(list) {
  const writers = {};
  list.forEach(ev => (ev.choices || []).forEach(ch => (ch.effects || []).forEach(a => {
    const k = a.flag || a.setFlag;
    if (k) (writers[k] = writers[k] || []).push(ev.id);
  })));
  return writers;
}
// npc 关系写入面：addAffection/revealNpc 的 id（unknown-npc 判定用）
function npcWritesOf(list) {
  const ids = new Set();
  list.forEach(ev => (ev.choices || []).forEach(ch => (ch.effects || []).forEach(a => {
    if (a.addAffection) ids.add(a.addAffection[0]);
    if (a.revealNpc) ids.add(a.revealNpc);
  })));
  return ids;
}
function flagWritable(k, writers, extra) {
  if (ENGINE_FLAG_PREFIXES.some(p => k.indexOf(p) === 0)) return true;
  if (extra && extra.has(k)) return true;         // 引擎显式写面（如 caseData.start.flag）
  return (writers[k] || []).length > 0;
}
// 案件线索发放面（W4）：start + eventsCase effects.addClue；返回每条线索的发放源，
// 用于「未发放线索 / 重复发放」报告与退出码。数据表缺席（旧用法）⇒ 空面零误报。
function caseCoverageOf(G) {
  const cd = G.data && G.data.caseData;
  const clues = cd && Array.isArray(cd.clues) ? cd.clues : [];
  const sources = {};
  function add(id, src) {
    if (typeof id !== 'string' || !id) return;
    (sources[id] = sources[id] || []).push(src);
  }
  if (cd && cd.start) add(cd.start.clue, 'start');
  (G.data.eventsCase || []).forEach(ev => (ev.choices || []).forEach(ch =>
    (ch.effects || []).forEach(a => { if (a.addClue) add(a.addClue, ev.id); })));
  const missing = clues.map(c => c.id).filter(id => !sources[id]);
  const multi = Object.keys(sources).filter(id => sources[id].length > 1);
  const released = clues.map(c => c.id).filter(id => sources[id]).length;
  return { total: clues.length, released, missing, multi, sources };
}

// ── 引擎接线扫描（源码正则面，非事件面）：数据侧条件依赖的推进面在生产代码里有没有调用点 ──
// 现状事实（2026-10-13 核）：NPC 关系 stage 的唯一推进入口是 `G.social.advance`，其调用点只有
// js/appointments.js:85（onSettle 支）；onSettle 支要有 `state.appointments` 才做事，而写入面
// 是 `G.appointments.book` —— 若 book 的生产调用点为零（只活在 tests/），主循环永不落预约
// ⇒ stage 恒 0 ⇒ 一切 `when.npc.*.stage` 阈值为正的事件在现接线下一段都不可抽。
// 本检只报「接线依赖」软风险：book/advance 接线补上后自动消解，不作硬死判（when 面本身可满足）。
function scanStageDrivers() {
  const dir = path.join(H.ROOT, 'js');
  const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  const drivers = { advance: [], book: [] };
  fs.readdirSync(dir).filter(f => f.endsWith('.js')).forEach(f => {
    const src = strip(fs.readFileSync(path.join(dir, f), 'utf8'));
    if (/G\.social\s*\.\s*advance\s*\(/.test(src) && f !== 'social.js') drivers.advance.push(f);
    if (/appointments\s*\.\s*book\s*\(/.test(src) && f !== 'appointments.js') drivers.book.push(f);
  });
  return {
    // stage 推进链「接通」判据：book 有生产调用点（预约得先存在），
    // 或 advance 有 appointments.js 之外的调用点（例如 effects 原子/scenes 结算顺势推阶）。
    stageDriverLive: drivers.book.length > 0 ||
      drivers.advance.some(f => f !== 'appointments.js'),
    advance: drivers.advance, book: drivers.book
  };
}

function analyze(c) {
  const G = c.Game;
  const SLOTS = G.clock.SLOTS;
  const WEEKS = G.clock.WEEKS;
  const pool = G.events.pool();
  const locById = {};
  G.data.locations.forEach(l => { locById[l.id] = l; });
  const npcIds = new Set((G.data.npcs || []).map(n => n.id));
  const npcWritten = npcWritesOf(pool);
  const allWriters = flagWritersOf(pool);
  // 伪 state：走 state.js 单源取初值形状（rules.evalWhen 需 resources/attrs/flags/prep/npcRelations
  // 齐面），与 js/checker.js pseudoState 同定位，但不复制字段表。
  const base = G.state.createInitialState(1);
  // 引擎显式写面：案件启动旗标由 js/case.js start() 写（不是事件 effect），
  // 静态对账必须视作可写，否则全部 case 事件会被误判 flag-never-written。
  const engineFlags = new Set();
  if (G.data.caseData && G.data.caseData.start && G.data.caseData.start.flag)
    engineFlags.add(G.data.caseData.start.flag);
  const caseCoverage = caseCoverageOf(G);

  function hardCodes(ev, writers) {
    const out = [];
    const w = ev.when;
    if (!w) return ['no-when'];                       // events.eligible R-P2-4b：缺 when 恒不入选
    if (LIVE_LAYERS.indexOf(ev.layer) < 0) out.push('bad-layer');
    if (ev.layer === 'ambient' && ev.weight === 0) out.push('zero-weight');
    if (w.week !== undefined) {
      const bad = !Array.isArray(w.week) || w.week.length !== 2 ||
        typeof w.week[0] !== 'number' || typeof w.week[1] !== 'number';
      if (bad) out.push('bad-week-shape');
      else if (w.week[1] < 1 || w.week[0] > WEEKS) out.push('week-disjoint');
    }
    if (w.location !== undefined) {
      const l = asList(w.location);
      if (!l.length) out.push('empty-location');
      const unknown = l.filter(id => !locById[id]);
      if (unknown.length) out.push('unknown-location:' + unknown.join('/'));
    }
    if (w.slot !== undefined) {
      const s = asList(w.slot);
      if (!s.length) out.push('empty-slot');
      const unknown = s.filter(n => SLOTS.indexOf(n) < 0);
      if (unknown.length) out.push('unknown-slot:' + unknown.join('/'));
    }
    // rules.KNOWN 白名单不外露 ⇒ 走 evalWhen 的 'unknown field X' reason。
    // reason 只由 when 的键形制决定、与段名无关 ⇒ 取任一段判一次即够（这里用 SLOTS[0]）。
    const reasons = G.rules.evalWhen(w, base, SLOTS[0]).reasons;
    reasons.forEach(r => {
      if (r.indexOf('unknown field ') === 0)
        out.push('unknown-when-field:' + r.slice('unknown field '.length));
    });
    Object.keys(w.flags || {}).forEach(k => {
      if (!flagWritable(bareFlag(k), writers, engineFlags)) out.push('flag-never-written:' + bareFlag(k));
    });
    Object.keys(w.npc || {}).forEach(id => {
      if (!npcIds.has(id) && !npcWritten.has(id)) out.push('unknown-npc:' + id);
    });
    return out;
  }

  // 死集迭代到不动点：某 flag 的写方全判死 ⇒ 该 flag 视为不可写（传递性死链）
  let deadMap = new Map();
  const deadSig = m => [...m.keys()].sort().join(',');
  let prevSig = null;
  for (let guard = 0; guard < pool.length + 1; guard++) {
    const writers = flagWritersOf(pool.filter(ev => !deadMap.has(ev.id)));
    const next = new Map();
    pool.forEach(ev => {
      const codes = hardCodes(ev, writers);
      if (codes.length) next.set(ev.id, codes);
    });
    const sig = deadSig(next);
    deadMap = next;
    if (sig === prevSig) break;                   // 死集不再变化 ⇒ 收敛
    prevSig = sig;
  }

  // 软风险：① 闭段格（when.location×when.slot 交叉全在该地点 openSlots 之外 ⇒ UI 移动闸
  // 不可达，只有上一段滞留同地点才可能踩中）；② 选项级死条件（事件仍活，选项永不可点）；
  // ③ npc stage 阈值条件的接线依赖（见 scanStageDrivers 头注）
  const stageWiring = scanStageDrivers();
  const soft = [];
  pool.forEach(ev => {
    if (deadMap.has(ev.id)) return;
    const w = ev.when || {};
    Object.keys(w.npc || {}).forEach(id => {
      Object.keys(w.npc[id]).forEach(field => {
        if (field !== 'stage' || stageWiring.stageDriverLive) return;
        const expr = String(w.npc[id][field]);
        const m = /^(>=|<=|<|>|==)(-?\d+)$/.exec(expr);
        const needsPositive = m && ((m[1] === '>=' || m[1] === '>') ? +m[2] >= 1
                                     : m[1] === '==' ? +m[2] >= 1 : false);
        if (needsPositive)
          soft.push({ id: ev.id, code: 'npc-stage-wiring-pending',
                      msg: 'when.npc.' + id + '.' + field + '=' + expr + ' 依赖 stage 推进，' +
                           '而推进链未接通（book 生产调用点=' + (stageWiring.book.length || 0) +
                           '，advance 调用点=' + stageWiring.advance.join('/') +
                           '）⇒ 现接线下一段都不可抽；接线补上自动消解' });
      });
    });
  });
  pool.forEach(ev => {
    if (deadMap.has(ev.id)) return;
    const w = ev.when || {};
    if (!w.location || !w.slot) return;
    const locs = asList(w.location).filter(id => locById[id]);
    const slots = asList(w.slot).filter(n => SLOTS.indexOf(n) >= 0);
    if (!locs.length || !slots.length) return;
    const open = [];
    locs.forEach(id => slots.forEach(sn => { if (G.map.isOpen(locById[id], sn)) open.push(sn); }));
    if (!open.length)
      soft.push({ id: ev.id, code: 'closed-slot',
                  msg: 'location×slot 交叉全在 openSlots 之外（' + locs.join('/') + ' × ' +
                       slots.join('/') + '）：map.isReachable 恒假，仅靠上一段滞留同地点可踩中' });
  });
  pool.forEach(ev => {
    if (deadMap.has(ev.id)) return;
    (ev.choices || []).forEach((ch, i) => {
      Object.keys(((ch.when || {}).flags) || {}).forEach(k => {
        if (!flagWritable(bareFlag(k), allWriters, engineFlags))
          soft.push({ id: ev.id, code: 'choice-flag-never-written',
                      msg: 'choice[' + i + '].when.flags:' + bareFlag(k) + ' 全仓无写方 ⇒ 该选项永不可点' });
      });
      const cw = (ch.when || {}).week;
      if (Array.isArray(cw) && cw.length === 2 && (cw[1] < 1 || cw[0] > WEEKS))
        soft.push({ id: ev.id, code: 'choice-week-disjoint',
                    msg: 'choice[' + i + '].when.week=' + JSON.stringify(cw) +
                         ' 与 1-' + WEEKS + ' 周无交集 ⇒ 该选项永不可点' });
    });
  });

  // 地点 × 时段矩阵：只算活事件；when.location/when.slot 缺席=通配（该行列全覆盖）。
  // 每格两层计数：bespoke=同时点名该地点与该段的内容；any=含通配位形的全部可触发数。
  // 「bespoke 全 0 的地点」= 只有通用事件路过、没有任何专属内容的地点（量产缺口位）。
  const closed = new Set();
  G.data.locations.forEach(l => SLOTS.forEach(sn => {
    if (!G.map.isOpen(l, sn)) closed.add(l.id + '@' + sn);
  }));
  const matrix = {};
  G.data.locations.forEach(l => SLOTS.forEach(sn => {
    matrix[l.id + '@' + sn] = { bespoke: [], any: [] };
  }));
  const active = pool.filter(e => !deadMap.has(e.id));
  active.forEach(ev => {
    const w = ev.when || {};
    const locExplicit = w.location !== undefined;
    const slotExplicit = w.slot !== undefined;
    const locs = locExplicit ? asList(w.location).filter(id => locById[id])
                             : G.data.locations.map(l => l.id);
    const slots = slotExplicit ? asList(w.slot).filter(sn => SLOTS.indexOf(sn) >= 0)
                               : SLOTS.slice();
    locs.forEach(id => slots.forEach(sn => {
      const cell = matrix[id + '@' + sn];
      if (!cell) return;
      cell.any.push(ev.id);
      if (locExplicit && slotExplicit) cell.bespoke.push(ev.id);
    }));
  });
  const reachableEmpty = [], closedEmpty = [];
  Object.keys(matrix).forEach(key => {
    if (matrix[key].any.length) return;
    (closed.has(key) ? closedEmpty : reachableEmpty).push(key);
  });
  const bespokeByLoc = {};
  G.data.locations.forEach(l => {
    bespokeByLoc[l.id] = SLOTS.reduce((n, sn) => n + matrix[l.id + '@' + sn].bespoke.length, 0);
  });
  const locNamed = new Set();
  active.forEach(ev => asList((ev.when || {}).location).forEach(id => locNamed.add(id)));
  const locNoEvent = G.data.locations.filter(l => !locNamed.has(l.id)).map(l => l.id);
  const locNoBespoke = G.data.locations.filter(l => bespokeByLoc[l.id] === 0 &&
                                                    locNamed.has(l.id)).map(l => l.id);

  const layerDist = {};
  pool.forEach(e => { const k = String(e.layer); layerDist[k] = (layerDist[k] || 0) + 1; });
  const flagReads = new Set();
  pool.forEach(ev => {
    Object.keys((ev.when || {}).flags || {}).forEach(k => flagReads.add(bareFlag(k)));
    (ev.choices || []).forEach(ch =>
      Object.keys(((ch.when || {}).flags) || {}).forEach(k => flagReads.add(bareFlag(k))));
  });

  return {
    totals: {
      pool: pool.length,
      buckets: ['scripted', 'eventsMain', 'ambient', 'eventsSocial', 'eventsCase']
        .reduce((o, b) => { o[b] = (G.data[b] || []).length; return o; }, {}),
      layerDist, locations: G.data.locations.length, slots: SLOTS, weeks: WEEKS,
      dead: deadMap.size, soft: soft.length,
      flagWrites: Object.keys(allWriters).length, flagReads: flagReads.size,
      matrixCells: Object.keys(matrix).length,
      reachableEmptyCells: reachableEmpty.length,
      caseClues: caseCoverage.total, unreleasedClues: caseCoverage.missing.length,
      duplicateClueSources: caseCoverage.multi.length
    },
    caseCoverage,
    dead: [...deadMap.entries()].sort((a, b) => a[0] < b[0] ? -1 : 1)
      .map(([id, codes]) => ({ id, codes, layer: (pool.filter(e => e.id === id)[0] || {}).layer })),
    soft: soft.sort((a, b) => a.id < b.id ? -1 : 1),
    matrix, closedCells: [...closed], reachableEmpty, closedEmpty,
    bespokeByLoc, locNoBespoke, locNoEvent, stageWiring
  };
}

function wrapLines(arr, per) {
  const out = [];
  for (let i = 0; i < arr.length; i += per) out.push('    ' + arr.slice(i, i + per).join(', '));
  return out.length ? out.join('\n') : '    （无）';
}

function report(r) {
  const t = r.totals;
  const closedSet = new Set(r.closedCells);
  const L = [];
  L.push('内容覆盖率扫描（tools/coverage.js · 静态只读 · 判定源=引擎真闸）');
  L.push('池 ' + t.pool + ' 条 = scripted ' + t.buckets.scripted + ' / eventsMain ' +
         t.buckets.eventsMain + ' / ambient ' + t.buckets.ambient + ' / eventsSocial ' +
         t.buckets.eventsSocial + ' / eventsCase ' + t.buckets.eventsCase);
  L.push('层分布：' + Object.keys(t.layerDist).sort().map(k => k + '=' + t.layerDist[k]).join('  '));
  L.push('flag 面：写入 ' + t.flagWrites + ' 键 · 读取 ' + t.flagReads + ' 键');
  L.push('未发放线索: ' + t.unreleasedClues + (r.caseCoverage.missing.length
    ? '（' + r.caseCoverage.missing.join(', ') + '）'
    : '（案件表 ' + t.caseClues + ' 条，start+eventsCase 全覆盖）'));
  if (t.duplicateClueSources)
    L.push('重复发放线索: ' + t.duplicateClueSources + '（' +
           r.caseCoverage.multi.join(', ') + '）');
  L.push('地点 ' + t.locations + ' × 段 [' + t.slots.join(',') + '] · 周 1-' + t.weeks +
         ' · 格 ' + t.matrixCells + '（可达空格 ' + t.reachableEmptyCells + '）');
  L.push('');
  L.push('══ 死事件（硬：引擎闸证明永不可抽） ' + t.dead + ' 条 ══');
  L.push(r.dead.length
    ? r.dead.map(d => '  ' + d.id + ' [' + d.layer + '] → ' + d.codes.join(' | ')).join('\n')
    : '  （无）');
  L.push('');
  L.push('══ 软风险（可达性可疑，不判死） ' + t.soft + ' 条 ══');
  L.push(r.soft.length
    ? r.soft.map(s => '  ' + s.id + ' [' + s.code + '] ' + s.msg).join('\n')
    : '  （无）');
  L.push('  stage 接线面实况：advance 调用点=' + (r.stageWiring.advance.join('/') || '（无）') +
         ' · book 生产调用点=' + (r.stageWiring.book.join('/') || '（无，仅 tests/）') +
         ' · 判定=' + (r.stageWiring.stageDriverLive ? '已接通' : '未接通（P3c A4 后续/UI 预约面）'));
  L.push('');
  L.push('══ 地点×时段矩阵（格值=专属点名数 + 含通配的可触发总数；✕=该段该地点闭店） ══');
  L.push('  ' + pad('地点', 16) + t.slots.map(s => pad(s, 16)).join(''));
  const seenLoc = new Set();
  Object.keys(r.matrix).forEach(key => {
    const id = key.split('@')[0];
    if (seenLoc.has(id)) return;
    seenLoc.add(id);
    L.push('  ' + pad(id, 16) + t.slots.map(sn => {
      const cell = r.matrix[id + '@' + sn];
      return pad(closedSet.has(id + '@' + sn) ? '✕'
               : cell.bespoke.length + '+' + cell.any.length, 16);
    }).join(''));
  });
  L.push('  注：`a+b` 中 a=同时点名该地点与该段的专属事件数，b=含 when.location/when.slot');
  L.push('      通配位形（未点地点/未点段）的全部可触发事件数。b 大 a 小 ⇒ 该格只靠通用事件路过。');
  L.push('');
  L.push('可达但零事件的格（' + r.reachableEmpty.length + '/' + t.matrixCells + '）：');
  L.push(wrapLines(r.reachableEmpty, 8));
  L.push('闭店格（不可开店段，不计覆盖率缺口，' + r.closedCells.length + '）：见 --json closedCells');
  L.push('从未被任何活事件点名的地点（' + r.locNoEvent.length + '/' + t.locations + '）：');
  L.push(wrapLines(r.locNoEvent, 8));
  L.push('点名了地点但专属内容=0 的地点（' + r.locNoBespoke.length + '/' + t.locations + '）：');
  L.push(wrapLines(r.locNoBespoke, 8));
  const ranked = Object.keys(r.bespokeByLoc).sort((x, y) => r.bespokeByLoc[y] - r.bespokeByLoc[x]);
  L.push('专属内容 Top/Bottom（点名×点名格求和）：');
  L.push('  最多：' + ranked.slice(0, 5).map(k => k + '=' + r.bespokeByLoc[k]).join('  '));
  L.push('  最少：' + ranked.slice(-5).map(k => k + '=' + r.bespokeByLoc[k]).join('  '));
  return L.join('\n');
}
function pad(s, n) { return String(s) + ' '.repeat(Math.max(0, n - String(s).length)); }

function main() {
  const c = loadGame();
  const r = analyze(c);
  if (process.argv.indexOf('--json') >= 0) {
    const slim = Object.assign({}, r, {
      matrix: Object.keys(r.matrix).reduce((o, k) => {
        o[k] = { bespoke: r.matrix[k].bespoke.length, any: r.matrix[k].any.length,
                 ids: r.matrix[k].bespoke };
        return o;
      }, {})
    });
    process.stdout.write(JSON.stringify(slim, null, 2) + '\n');
  } else {
    process.stdout.write(report(r) + '\n');
  }
  process.exitCode = (r.dead.length || r.caseCoverage.missing.length) ? 2 : 0;
  // 有死事件 / 有未发放案件线索 = 2（后者让「内容写全了没有」成为 CI 可断言的退出码）。
}

if (require.main === module) main();
module.exports = { loadGame, analyze };
