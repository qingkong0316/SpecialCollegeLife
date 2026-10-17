// tests/status-live.test.js — polish-loop 状态效果「活起来」：生产者 + mods 消费口
// 机制骨架在 tests/status.test.js；本文件守的是接线：谁挂的状态、挂上之后到底改变了哪张演算表。
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

function loadLive() {
  const c = H.makeContext();
  ['data/config.js','data/courses.js','data/locations.js','data/activities.js',
   'data/events/scripted.js','data/npcs.js','data/events/ambient.js',
   'js/state.js','js/rng.js','js/clock.js','js/content.js','js/schedule.js','js/map.js',
   'js/economy.js','js/fatigue.js','js/social.js','js/activities.js','js/dialogue.js',
   'js/rules.js','js/effects.js','js/events.js','js/scenes.js','js/enrollment.js',
   'js/exams.js','js/intel.js','js/save.js','js/main.js'].forEach(f => H.load(c, f));
  return c;
}

test('status-live: effects.statusMods 把激活状态的同一 mods 键求和（无激活 ⇒ 0）', () => {
  const c = loadLive(); const cfg = c.Game.data.config;
  const s = c.Game.state.createInitialState(1);
  assert.strictEqual(c.Game.effects.statusMods(s, 'energyCap'), 0, '空表恒 0（休眠安全）');
  c.Game.effects.apply(s, [{ addStatus: 'st_late' }]);                    // energyCap -10
  c.Game.effects.apply(s, [{ addStatus: 'st_burnout' }]);                 // energyCap -8
  assert.strictEqual(c.Game.effects.statusMods(s, 'energyCap'), -18, '两枚 debuff 同键叠加');
  assert.strictEqual(c.Game.effects.statusMods(s, 'prepBonus'), 0, '未挂 prepBonus 类状态 ⇒ 0');
  assert.strictEqual(typeof cfg.STATUSES.st_love.mods.prepBonus, 'number',
    'mods 键拼错＝效应静默失效，配置面须自证');
});

test('status-live: 突击窗口内对目标课自习 ⇒ 挂 st_sprint；窗口外不挂（生产者=既有 cramInfo 判定）', () => {
  const c = loadLive(); const cfg = c.Game.data.config;
  function runStudy(week) {
    const s = c.Game.state.createInitialState(2);
    s.courses = ['cs']; s.week = week; s.pendingTarget = 'cs';   // prep 0 ⇒ 缺口 100% ≥ CRAM_GAP_RATIO
    const r = c.Game.activities.resolve(s, 'study', s.day, 'midday');
    assert.strictEqual(r.ok, true, '前置：midday 自习应可达');
    return s;
  }
  assert.strictEqual(runStudy(cfg.CRAM_FROM_WEEK).statuses.st_sprint,
    cfg.STATUSES.st_sprint.dur, '突击窗口内自习应挂「考前冲刺」');
  assert.strictEqual(runStudy(cfg.CRAM_FROM_WEEK - 1).statuses.st_sprint, undefined,
    '窗口外不挂（否则 buff 变常态，代价面形同虚设）');
});

test('status-live: 社交行动 + 任一 NPC 阶段达门槛 ⇒ 挂 st_love；停在「熟络」不挂', () => {
  const c = loadLive(); const cfg = c.Game.data.config;
  function runSocial(stage) {
    const s = c.Game.state.createInitialState(3);
    s.npcRelations.npc_lin = { affection: 80, stage: stage };
    const r = c.Game.activities.resolve(s, 'club', s.day, 'evening_class');
    assert.strictEqual(r.ok, true, '前置：晚上段社团活动应可达');
    return s;
  }
  assert.strictEqual(runSocial(cfg.LOVE_STAGE_GATE).statuses.st_love,
    cfg.STATUSES.st_love.dur, '暧昧及以上一起参加活动会分心');
  assert.strictEqual(runSocial(cfg.LOVE_STAGE_GATE - 1).statuses.st_love, undefined,
    '未到门槛不挂（阶段判定单源 G.social.stageOf，不在引擎里另写好感数字）');
});

test('status-live: mods.energy 进过夜恢复，且仍被 energyCap 钳住', () => {
  const c = loadLive(); const cfg = c.Game.data.config;
  function crossDay(addId, energy) {
    const s = c.Game.state.createInitialState(4);
    s.courses = []; s.day = 1; s.slot = 3; s.resources.energy = energy;
    if (addId) c.Game.effects.apply(s, [{ addStatus: addId }]);
    const cap = c.Game.fatigue.energyCap(s);
    c.Game.main.step(s, {});                       // 夜间段 → 跨日 → 过夜恢复
    return { e: s.resources.energy, cap: cap };
  }
  const plain = crossDay(null, 0), coffee = crossDay('st_coffee', 0);
  assert.strictEqual(plain.e, Math.min(plain.cap, cfg.NIGHT_ENERGY_RECOVER), '无状态＝旧值');
  assert.strictEqual(coffee.e, Math.min(coffee.cap,
    cfg.NIGHT_ENERGY_RECOVER + cfg.STATUSES.st_coffee.mods.energy));
  assert.strictEqual(coffee.e - plain.e, cfg.STATUSES.st_coffee.mods.energy, '咖啡因应多回 8');
  const tightP = crossDay(null, 99), tightC = crossDay('st_coffee', 99);
  assert.strictEqual(tightC.e, tightP.cap, 'buff 不得越过精力上限（钳位仍由 cap 说话）');
});

test('status-live: mods.prepBonus 进出分（冲刺 +10 / 恋爱脑 −8），同种子 jitter 可比', () => {
  const cfg = H.makeContext();   // 只为读常量
  H.load(cfg, 'data/config.js');
  function scoreOf(addId) {
    const c = loadLive();
    const s = c.Game.state.createInitialState(5);
    s.courses = ['cs']; s.prep.cs = 15;            // cs mid 需求 20 ⇒ pct 75 ⇒ base 60（远离 0 与 gpaCap 钳位）
    if (addId) c.Game.effects.apply(s, [{ addStatus: addId }]);
    c.Game.exams.settleExam(s, { examFor: 'cs', examPhase: 'mid' });
    return s.courseGrades.cs.score;
  }
  const plain = scoreOf(null), sprint = scoreOf('st_sprint'), love = scoreOf('st_love');
  assert.ok(plain > 20 && plain < 80, '前置：样本回答须落在未钳位区，实得 ' + plain);
  assert.strictEqual(sprint - plain, cfg.Game.data.config.STATUSES.st_sprint.mods.prepBonus);
  assert.strictEqual(love - plain, cfg.Game.data.config.STATUSES.st_love.mods.prepBonus);
});

test('status-live: 全套生产者默认休眠 ⇒ 无人行动整局逐字节不变（状态接入不破复放铁律）', () => {
  function run() {
    const c = loadLive();
    const s = c.Game.main.runPersona(9, function () { return null; });
    return JSON.stringify(s);
  }
  const a = run();
  assert.strictEqual(a, run(), '同 seed 两次全等');
  assert.strictEqual(Object.keys(JSON.parse(a).statuses).length, 0, '空置整局不产出任何状态');
});

module.exports = { cases };
