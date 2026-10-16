// tests/events-e2e.test.js — 每条脚本事件:站位→pick→放 scene 台词→逐选项放 reply→结算→快照断言
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

function loadGame() {
  const c = H.makeContext();
  ['data/config.js','data/courses.js','data/locations.js','data/activities.js',
   'data/events/scripted.js','data/events/main.js','data/events/ambient.js',
   'js/state.js','js/rng.js','js/clock.js','js/content.js',
   'js/schedule.js','js/map.js','js/economy.js','js/fatigue.js','js/activities.js',
   'js/dialogue.js','js/rules.js','js/effects.js','js/events.js',
   'js/scenes.js','js/main.js'].forEach(f => H.load(c, f));
  return c;
}
function drainDialogue(c) {
  let guard = 0;
  while (!c.Game.dialogue.done() && guard++ < 500) c.Game.dialogue.advance();
  assert.ok(c.Game.dialogue.done(), '台词机应能被点击推进到放完');
}

loadGame().Game.data.scripted.forEach(function (proto) {
  proto.choices.forEach(function (ch, idx) {
    test('e2e ' + proto.id + ' 选项' + idx + ': 场景→reply→结算→消费', () => {
      const c = loadGame();
      c.Game.data.scripted = [proto];                 // 隔离该条
      c.Game.data.ambient = [];                       // P3i-B：隔离氛围桶——本测试只验单条 scripted 生命周期，
                                                       // 氛围池扩张后「消费后复抽」会落到 ambient，不应耦合进本钉
      const s = c.Game.state.createInitialState(1);
      s.location = proto.where.location;
      s.week = Math.max(proto.where.week[0], Math.min(proto.where.week[1], 3));
      s.resources.energy = 60;                        // 避开 energyCap 钳制干扰增量断言
      s.attrs.stress = 50;
      const ev = c.Game.scenes.pick(s, proto.where.slot[0]);
      assert.strictEqual(ev.id, proto.id);
      c.Game.dialogue.start(ev.scene.lines, { speed: 0 }); drainDialogue(c);
      const m0 = s.resources.money, e0 = s.resources.energy, f0 = s.resources.fatigue, r0 = s.attrs.stress;
      const cap0 = c.Game.fatigue.energyCap(s);       // 结算前上限(无 fatigue 原子时恒 100)
      c.Game.dialogue.start(ch.reply.lines, { read: true }); drainDialogue(c);   // reply 必须先演
      c.Game.scenes.applyChoice(s, ev, idx);
      const dm = s.resources.money - m0, de = s.resources.energy - e0,
            df = s.resources.fatigue - f0, ds = s.attrs.stress - r0;
      let wm = 0, we = 0, wf = 0, ws = 0;
      (ch.effects || []).forEach(a => {
        if (a.addResource) { const [k, v] = a.addResource;
          if (k === 'money') wm += v; if (k === 'energy') we += v; if (k === 'fatigue') wf += v; }
        if (a.addStress !== undefined) ws += a.addStress;
      });
      // 每选项至多一枚 money/energy 原子(实测 24 条均如此),故求和后一次性钳位与引擎逐原子钳位等价:
      // money 下限 0;energy 夹到 [0, energyCap](脚本事件无 fatigue 原子 → cap 恒定);stress 夹 [0,100]。
      assert.strictEqual(dm, Math.max(0, m0 + wm) - m0);
      assert.strictEqual(de, Math.max(0, Math.min(cap0, e0 + we)) - e0);
      assert.strictEqual(df, wf);
      assert.strictEqual(ds, Math.max(0, Math.min(100, r0 + ws)) - r0);
      assert.strictEqual(s.readNodes[proto.id], true);
      if (proto.where.once) {
        assert.ok(s.consumedEvents.indexOf(proto.id) >= 0);
        // Task11 A→B 内容改钉（D-P2-21 复验）：golden 段消费后复抽原钉 null
        // （彼时 main 桶仅 week1 的 mn-001）；mn-002（once:false、week[1,18] 宽窗
        // golden）入池后该位确定性终值变为 mn-002——"once 不复命中 proto 自身"语义
        // 不变、决定论不变；非 golden 段终值维持 null。
        const again = c.Game.scenes.pick(s, proto.where.slot[0]);
        assert.strictEqual(again ? again.id : null,
                           proto.where.slot[0] === 'golden' ? 'mn-002' : null,
                           proto.id + ' 消费后复抽应落新确定性终值且不命中自身');
      }
      c.Game.main.step(s, {});                                   // 事件后能正常推进本段
      JSON.parse(JSON.stringify(s));
    });
  });
});

test('e2e: headless 学期里事件只经空闲段触发,history 恒 504 条', () => {
  const c = loadGame(); const G = c.Game;
  let fired = 0;
  let init = false;
  const persona = function (st, day, slotName) {
    if (!init) { init = true;                       // runPersona 自建 state,故选课集在首个回调写入
      st.courses = ['math','phys','cs','eng','lab','elec','seminar','art']; }
    // 轮换站位,覆盖 dorm/lib/tea_street/hall/field 五类事件地点
    st.location = ['dorm', 'lib', 'tea_street', 'hall', 'field'][G.clock.index(st) % 5];
    if (!G.schedule.isOccupiedByCourse(st, day, slotName)) {
      const ev = G.scenes.pick(st, slotName);               // 空闲段先探事件
      if (ev) { fired++; G.scenes.applyChoice(st, ev, 0); }
    }
    return null;
  };
  const s = G.main.runPersona(1, persona);          // 返回态才是载体(外部自建态 history 恒空)
  assert.ok(fired >= 5, '整学期应至少触发 5 次脚本事件,实得 ' + fired);
  assert.strictEqual(s.history.length, 504);               // 事件不额外记段
});

module.exports = { cases };
