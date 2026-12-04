// The RESOURCES surface classifies /api/engine with an inline expression. The
// route reports reachability directly and an aborted probe carries PROBE_TIMEOUT,
// which the transport regex does not match - so the expression must read
// reachable itself. This test evaluates the REAL expression taken from the
// shipped file against real route bodies, so it cannot pass against a copy.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const FILE = new URL('../src/ui/desktop/work.js', import.meta.url);
const source = fs.readFileSync(FILE, 'utf8');
const line = source.split(/\r?\n/).find((l) => l.includes('const engineAnswered ='));
assert.ok(line, 'the RESOURCES surface must classify the engine answer');
const expression = line.slice(line.indexOf('=') + 1).replace(/;\s*$/, '');
const classify = new Function('b', 'return (' + expression + ');');

const ANSWERED = { ok: true, reachable: true, reason: null };
const PROBE_TIMEOUT = { ok: true, reachable: false, reason: 'PROBE_TIMEOUT' };
const REFUSED = { ok: true, reachable: false, reason: 'fetch failed' };

test('an answered engine is answered', () => {
  assert.equal(classify(ANSWERED), true);
});

test('a probe that missed its deadline is NOT an answered engine', () => {
  assert.equal(classify(PROBE_TIMEOUT), false, 'PROBE_TIMEOUT must not read as an answered engine');
});

test('a refused engine is still not answered', () => {
  assert.equal(classify(REFUSED), false);
});
