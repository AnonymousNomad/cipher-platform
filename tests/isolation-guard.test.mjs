// ISOLATION GUARD - the suite's live-state safety net.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TESTS_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(TESTS_DIR, '..');

// Built at runtime so this guard file does not itself contain a literal
// live path that its own scan would report.
const LIVE_PATH = new RegExp('(?:E:[\\\\/]+CipherHome|L:[\\\\/]+CipherScratch)', 'i');

// Narrow, documented exceptions to the live-path scan. Every entry names one
// file and why its literal is not live-state access. The guard prints each
// entry in test output so the exception stays visible.
const ALLOW_LIST = new Map([
  ['plan-live-preflight.test.mjs', 'an assertion value for a refusal, no write'],
]);

function scanFile(file) {
  const text = fs.readFileSync(path.join(TESTS_DIR, file), 'utf8');
  const hits = [];
  text.split(/\r?\n/).forEach((line, i) => {
    const trimmed = line.trim();
    if (trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*')) return;
    if (LIVE_PATH.test(line)) hits.push(file + ':' + (i + 1) + ': ' + trimmed.slice(0, 140));
  });
  return hits;
}

test('isolation guard: no top-level test file hard-codes a live path', (t) => {
  const files = fs.readdirSync(TESTS_DIR, { withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith('.test.mjs'))
    .map((e) => e.name)
    .sort();
  assert.ok(files.length > 0, 'expected top-level test files under tests/');
  for (const [file, reason] of ALLOW_LIST) {
    t.diagnostic(`isolation guard allow-list: ${file} - ${reason}`);
    assert.ok(files.includes(file), 'allow-listed file must exist under tests/: ' + file);
  }
  const offenders = files.filter((file) => !ALLOW_LIST.has(file)).flatMap(scanFile);
  if (offenders.length) {
    const names = [...new Set(offenders.map((h) => h.split(':')[0]))];
    assert.fail('live path hard-coded in ' + names.length + ' test file(s): ' + names.join(', ') + '\n' + offenders.join('\n'));
  }
});

test('isolation guard: npm test carries the suite isolation mechanism', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8'));
  const testScript = String(pkg.scripts && pkg.scripts.test || '');
  assert.match(testScript, /^node --test/, 'scripts.test must run node --test: ' + testScript);
  assert.ok(testScript.includes('--import ./tests/isolation.mjs'),
    'scripts.test must preload the isolation module with --import ./tests/isolation.mjs: ' + testScript);
  const offline = String(pkg.scripts && pkg.scripts['test:offline'] || '');
  assert.ok(offline.includes('tests/isolation.mjs'),
    'scripts.test:offline must run through tests/isolation.mjs: ' + offline);
});
