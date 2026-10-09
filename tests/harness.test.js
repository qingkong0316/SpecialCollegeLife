'use strict';
const assert = require('node:assert');
const path = require('node:path');
const fs = require('node:fs');
const H = require('./harness');

const cases = [];
function test(name, fn){ cases.push([name, fn]); }

test('harness: vm context exposes Game and can run a global-attaching IIFE', () => {
  // 写一个临时脚本，模拟引擎模块的注册写法
  const tmp = path.join(__dirname, '_tmp_probe.js');
  fs.writeFileSync(tmp, "(function(root){ root.Game=root.Game||{}; root.Game.probe={ok:true}; })(typeof globalThis!=='undefined'?globalThis:this);");
  try {
    const ctx = H.makeContext();
    H.load(ctx, path.relative(path.join(__dirname, '..'), tmp).replace(/\\/g,'/'));
    assert.strictEqual(ctx.Game.probe.ok, true, 'probe 应挂到 Game 上');
  } finally {
    fs.unlinkSync(tmp);
  }
});

module.exports = { cases };
