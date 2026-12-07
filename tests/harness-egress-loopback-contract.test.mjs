// THE HARNESS EGRESS GUARD: loopback is the machine, not egress.
//
// MEASURED 2026-12-05. withEgressGuard is never called anywhere in src/, and it
// blocks loopback as well as everything else - so it cannot be wrapped around a
// mission without breaking the certified local engine on 127.0.0.1. Two
// obstacles, both named and both driven here.
//
// OBSTACLE 1 - loopback. A local-first mission MUST be able to reach its own
// engine. The machine is the boundary; leaving it is egress.
//
// OBSTACLE 2 - re-entrancy. The guard patches globals and restores them in a
// finally. Two OVERLAPPING calls restore each other's wrappers: the outer
// restores the real fetch while the inner is still running, and the inner then
// restores the outer's blocking wrapper as if it were the original - leaving
// globalThis.fetch patched forever. A mission runner that wraps each step is
// exactly that shape, so this must be fixed BEFORE the guard is wired.
//
// THE DEFAULT IS UNCHANGED. Without options, loopback is still refused, so the
// existing contract (cases 13 and 14) keeps passing untouched.

import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

const { withEgressGuard } = await import('../src/harness/egress-guard.mjs');

// A real loopback server, listening BEFORE any guard is installed.
const server = http.createServer((req, res) => { res.writeHead(200, { 'Content-Type': 'text/plain' }); res.end('LOCAL'); });
await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
const LOCAL = 'http://127.0.0.1:' + server.address().port + '/';

after(async () => {
  if (!server.listening) return;
  server.closeAllConnections?.();
  await new Promise((resolve) => server.close(resolve));
});

const tick = () => new Promise((resolve) => setImmediate(resolve));
// A host that must never be reached. The guard refuses BEFORE any socket or DNS
// call, so no packet leaves this machine and nothing is spent.
const EXTERNAL = 'http://egress-probe.invalid/';

/* ------------------------------------------- the default is unchanged */

test('the default guard still refuses a loopback call', async () => {
  const before = globalThis.fetch;
  const result = await withEgressGuard(async () => {
    try { await globalThis.fetch(LOCAL); } catch { /* refused */ }
    return 'done';
  });
  assert.equal(result.result, 'done');
  assert.equal(result.attempts_count, 1, 'the default must still refuse loopback');
  assert.equal(result.attempts[0].permitted, false);
  assert.equal(globalThis.fetch, before, 'the original fetch is restored');
});

test('a mission that reaches nothing records zero attempts', async () => {
  const result = await withEgressGuard(async () => 42);
  assert.equal(result.result, 42);
  assert.equal(result.attempts_count, 0);
  assert.deepEqual(result.attempts, []);
});

/* ------------------------------------------- loopback is the machine */

test('with allowLoopback a real loopback call succeeds and is recorded as permitted', async () => {
  const result = await withEgressGuard(async () => {
    const res = await globalThis.fetch(LOCAL);
    return await res.text();
  }, { allowLoopback: true });
  assert.equal(result.result, 'LOCAL', 'the guard must let the mission reach its own engine');
  // MEASURED: one permitted fetch records MORE THAN ONE attempt, because the
  // guard records per outbound API touch - the outer fetch, then undici's own
  // net.connect. A blocked call records one, because it never proceeds. The
  // first version of this law asserted a count of 1 and failed a correct
  // product; the law is about CONTENT, not about a guessed count.
  assert.ok(result.attempts.length >= 1,
    'a permitted call is still RECORDED, got ' + JSON.stringify(result.attempts));
  assert.ok(result.attempts.every((a) => a.permitted === true),
    'every record for a loopback call is permitted: ' + JSON.stringify(result.attempts));
  assert.ok(result.attempts.some((a) => a.api === 'fetch'), 'the fetch itself is recorded');
  assert.equal(result.blocked_count, 0);
});

test('with allowLoopback an external origin is still refused and recorded as blocked', async () => {
  const result = await withEgressGuard(async () => {
    try { await globalThis.fetch(EXTERNAL); } catch { /* refused */ }
    return 'done';
  }, { allowLoopback: true });
  assert.equal(result.result, 'done');
  assert.equal(result.blocked_count, 1, 'leaving the machine is still egress');
  assert.equal(result.attempts[0].permitted, false);
});

test('a permitted record is distinguishable from a blocked record', async () => {
  const result = await withEgressGuard(async () => {
    await globalThis.fetch(LOCAL);
    try { await globalThis.fetch(EXTERNAL); } catch { /* refused */ }
    return 'done';
  }, { allowLoopback: true });
  assert.equal(result.blocked_count, 1, 'the summary names what was refused');
  const blocked = result.attempts.filter((a) => a.permitted !== true);
  assert.equal(blocked.length, 1, 'exactly one record was refused: ' + JSON.stringify(result.attempts));
  assert.match(blocked[0].target, /egress-probe\.invalid/, 'the blocked record names the host that was refused');
  assert.ok(result.attempts.some((a) => a.permitted === true),
    'the loopback call is still recorded as permitted');
});

/* ------------------------------------------------- re-entrancy */

test('nested guards restore the original exactly once and leave no wrapper', async () => {
  const before = globalThis.fetch;
  const outer = await withEgressGuard(async () => {
    const inner = await withEgressGuard(async () => 'inner');
    return 'outer:' + inner.result;
  });
  assert.equal(outer.result, 'outer:inner');
  assert.equal(globalThis.fetch, before, 'nesting must still restore the original');
});

test('two overlapping guards do not clobber each other', async () => {
  const before = globalThis.fetch;
  await Promise.all([
    withEgressGuard(async () => { await tick(); return 'a'; }),
    withEgressGuard(async () => { await tick(); return 'b'; }),
  ]);
  assert.equal(globalThis.fetch, before,
    'an overlapping guard left globalThis.fetch patched - the inner restore wrote the outer wrapper back');
});

test('an overlapping guard still protects the call that is still running', async () => {
  const before = globalThis.fetch;
  const results = await Promise.all([
    withEgressGuard(async () => { await tick(); try { await globalThis.fetch(EXTERNAL); return 'reached'; } catch { return 'refused'; } }),
    withEgressGuard(async () => { await tick(); return 'b'; }),
  ]);
  assert.equal(results[0].result, 'refused', 'the first mission was unprotected while the second ran');
  assert.equal(globalThis.fetch, before);
});
