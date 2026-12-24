// THE PRE-PUSH GATE (plan WS-6 item 6). Zero-dependency.
//   1. node --check over every file in src/ and tests/
//   2. the full suite with the daemon READY (node --test with the isolation
//      preload, the same command package.json test runs)
// Any failure refuses the push. A skipped live test is never counted as passed:
// the suite itself requires the stack, and test:offline is not used here.
// CIPHER_PRE_PUSH_SYNTAX_ONLY=1 runs step 1 alone (used to self-test the gate).
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const NODE = process.execPath;

function walk(dir, out = []) {
  let items;
  try { items = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const it of items) {
    const p = path.join(dir, it.name);
    if (it.isDirectory()) walk(p, out);
    else if (/\.(mjs|js)$/.test(it.name)) out.push(p);
  }
  return out;
}

// PRUNE THE TEST SCRATCH EARLIER RUNS LEFT BEHIND. The script always exits 0,
// so hygiene can never refuse a push.
spawnSync(NODE, [path.join(ROOT, 'scripts', 'prune-test-scratch.mjs')], { cwd: ROOT, stdio: 'inherit' });

const files = [...walk(path.join(ROOT, 'src')), ...walk(path.join(ROOT, 'tests'))];
let bad = 0;
for (const file of files) {
  const r = spawnSync(NODE, ['--check', file], { encoding: 'utf8' });
  if (r.status !== 0) {
    bad += 1;
    console.error('SYNTAX ' + path.relative(ROOT, file) + '\n' + String(r.stderr || '').slice(0, 400));
  }
}
console.log(`node --check: ${files.length - bad}/${files.length} files parse`);
if (bad) {
  console.error('PRE-PUSH REFUSED: syntax errors');
  process.exit(1);
}
if (process.env.CIPHER_PRE_PUSH_SYNTAX_ONLY === '1') {
  console.log('PRE-PUSH SYNTAX OK (syntax-only run)');
  process.exit(0);
}

const suite = spawnSync(NODE, ['--test', '--import', './tests/isolation.mjs', 'tests/**/*.test.mjs'], { cwd: ROOT, stdio: 'inherit' });
if (suite.status !== 0) {
  console.error('PRE-PUSH REFUSED: the suite is not green (the daemon must be READY for the four live-stack tests)');
  process.exit(1);
}
console.log('PRE-PUSH OK');
