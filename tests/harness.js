'use strict';
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');

function makeContext() {
  const ctx = { console, Game: {} };
  ctx.globalThis = ctx;            // 让 IIFE 里的 globalThis 指回沙箱本身
  return vm.createContext(ctx);
}

function load(ctx, relPath) {
  const abs = path.join(ROOT, relPath);
  const code = fs.readFileSync(abs, 'utf8');
  vm.runInContext(code, ctx, { filename: relPath });
}

module.exports = { makeContext, load, ROOT };
