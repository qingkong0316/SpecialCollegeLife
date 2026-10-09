'use strict';
const fs = require('node:fs');
const path = require('node:path');

const dir = __dirname;
const files = fs.readdirSync(dir).filter(f => f.endsWith('.test.js')).sort();

let pass = 0, fail = 0;
for (const f of files) {
  const { cases } = require(path.join(dir, f));
  for (const [name, fn] of cases) {
    try { fn(); pass++; console.log('  ok  -', f, '>', name); }
    catch (e) { fail++; console.log('  FAIL-', f, '>', name, '\n       ', e.message); }
  }
}
console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exitCode = 1;
