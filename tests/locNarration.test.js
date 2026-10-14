// tests/locNarration.test.js — P3f-W2 抵达旁白数据形状钉
// 钉死：每个地点 id 都在表内、四时段键齐全、每段为 4~6 句非空单行中文字符串。
// 目的：抵达全屏 ADV 播放依赖 locNarration[loc][slot]；缺键/空段会让 arriveAt 静默退回裸移动，
//       即「去地点没文本」回归。本钉守住 41×4 全覆盖。
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

const SLOTS = ['morning', 'midday', 'evening_class', 'golden'];

test('locNarration: 每个地点 × 四时段均为 4~6 句非空单行字符串（去文本回归防线）', () => {
  const c = H.makeContext();
  H.load(c, 'data/locations.js');
  H.load(c, 'data/locNarration.js');
  const locs = c.Game.data.locations;
  const d = c.Game.data.locNarration;
  assert.ok(d && typeof d === 'object', 'Game.data.locNarration 须存在');
  assert.strictEqual(Object.keys(d).length, locs.length,
    '旁白表地点数应等于 locations 数（' + Object.keys(d).length + ' vs ' + locs.length + '）');
  locs.forEach(function (l) {
    const t = d[l.id];
    assert.ok(t, '地点缺旁白: ' + l.id);
    SLOTS.forEach(function (s) {
      const a = t[s];
      assert.ok(Array.isArray(a), l.id + '.' + s + ' 应为数组');
      assert.ok(a.length >= 4 && a.length <= 6, l.id + '.' + s + ' 句数应 4~6，实为 ' + a.length);
      a.forEach(function (x, i) {
        assert.strictEqual(typeof x, 'string', l.id + '.' + s + '[' + i + '] 应为字符串');
        assert.ok(x.trim().length > 0, l.id + '.' + s + '[' + i + '] 不应为空');
        assert.ok(x.indexOf('\n') < 0, l.id + '.' + s + '[' + i + '] 应单行');
      });
    });
  });
});

test('locNarration: 表内不应混入 locations 之外的野 id（键面守恒）', () => {
  const c = H.makeContext();
  H.load(c, 'data/locations.js');
  H.load(c, 'data/locNarration.js');
  const ids = {};
  c.Game.data.locations.forEach(function (l) { ids[l.id] = 1; });
  Object.keys(c.Game.data.locNarration).forEach(function (k) {
    assert.ok(ids[k], '旁白表出现未知地点 id: ' + k);
  });
});

module.exports = { cases };
