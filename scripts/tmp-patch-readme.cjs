const fs = require('node:fs');
const path = require('node:path');
function countTests(dir) {
  let n = 0;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) n += countTests(p).n; else if (e.name.endsWith('.test.mjs')) n += 1;
  }
  return { n };
}
const all = countTests('E:/pc-manager/tests');
const log = fs.readFileSync('E:/cipher-platform/evidence/full-suite-20261222-post-r8-assets3d.log', 'utf8');
const m = log.match(/^.*tests\s+(\d+)/m);
console.log(JSON.stringify({ test_files: all.n, suite_tests: m ? Number(m[1]) : null }));
const rp = 'E:/pc-manager/README.md';
let s = fs.readFileSync(rp, 'utf8');
const before = s;
s = s.split('(1,718 tests)').join('(1,727 tests)');
s = s.split('1,718 node:test tests (243 test files)').join('1,727 node:test tests (' + all.n + ' test files)');
s = s.split('**1,718 tests, 1,718 passing, 0 failing, 0 skipped**').join('**1,727 tests, 1,767 passing, 0 failing, 0 skipped**'.replace('1,767', '1,727'));
s = s.split('(Node 26, Windows; 243 test files)').join('(Node 26, Windows; ' + all.n + ' test files)');
s = s.split('60 of the 243 test files').join('60 of the ' + all.n + ' test files');
s = s.split('(1,692 after the cloud transport change, +26\nfrom `tests/terminal-client.test.mjs`.)').join('(1,692 after the cloud transport change; +26 from `tests/terminal-client.test.mjs`; +9 from `tests/assets3d-bridge.test.mjs`.)');
s = s.split('| `COVERT_ENGINE_EXE` | `E:\\covert-engine-r7\\covert-engine.exe` | Engine executable |').join('| `COVERT_ENGINE_EXE` | `E:\\covert-engine-r8\\covert-engine.exe` | Engine executable |');
if (s !== before) { fs.writeFileSync(rp, s); console.log('README patched'); } else console.log('README unchanged');
