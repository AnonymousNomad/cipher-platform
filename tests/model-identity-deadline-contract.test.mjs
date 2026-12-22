// THE MODEL-IDENTITY DEADLINE CONTRACT - retargeted 2026-12-21 (D168 class, D199).
//
// ORIGINAL LAW (2026-12-05, old src/ui/app.js): the identity gate's deadline is
// size-aware and lives in src/models/artifact-identity.mjs. A client-side
// deadline shorter than it turns a verification that is still completing into
// a reported failure, while the server goes on to finish and cache the digest.
// The two calls (/api/model/verify and /api/model/select) must impose no client
// deadline of their own: a duplicated bound is how the two drift apart.
//
// WHY IT CHANGED: src/ui/app.js was deleted with the old face (commit 556ca38,
// "remove the UI face and desktop shell"). The shipped face (src/ui/desktop/)
// never calls /api/model/verify or /api/model/select - both routes still exist
// in src/server.mjs, but no client code in src/ calls them. A regex over a
// file that no longer exists fails at module load (whole-file ENOENT).
//
// WHAT SURVIVES AND IS TESTED HERE: the SIZE-AWARE DEADLINE SINGLE SOURCE OF
// TRUTH in src/models/artifact-identity.mjs. It is still the contract that
// matters: the routes that call the identity gate must use identityTimeoutMs
// and never a hard-coded client deadline.
//
// FLAGGED GAP (D199, V1): when a shipped face calls /api/model/verify or
// /api/model/select again, its call must pass timeout 0 (no client abort),
// exactly as the old app.js was required to - and a new contract over the
// shipped caller is the thing that will enforce it. This file does NOT claim
// that coverage today.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('the old UI subject is absent: a re-introduction must bring its own contract', () => {
  assert.equal(fs.existsSync(new URL('../src/ui/app.js', import.meta.url)), false,
    'src/ui/app.js must not return without an owner decision and a live contract');
});

test('the identity deadline is a single source of truth (size-aware)', async () => {
  const { identityTimeoutMs } = await import('../src/models/artifact-identity.mjs');
  const source = fs.readFileSync(new URL('../src/models/artifact-identity.mjs', import.meta.url), 'utf8');
  assert.equal(identityTimeoutMs(0), 120000, 'a 0-byte artifact gets the 120 s floor');
  assert.ok(identityTimeoutMs(5335289696) > 799300, 'a 5.3 GB artifact gets a size-scaled deadline');
  assert.ok(identityTimeoutMs(1e15) <= 3600000, 'the deadline is capped at the 1 h ceiling');
  // A hard-coded 120 s deadline must not reappear at the call site.
  assert.match(source, /options\.timeoutMs \|\| identityTimeoutMs\(stat\.size\)/,
    'the call site must derive its deadline from identityTimeoutMs(stat.size)');
});

test('the routes that use the identity gate still exist in the server', () => {
  const server = fs.readFileSync(new URL('../src/server.mjs', import.meta.url), 'utf8');
  assert.match(server, /'\/api\/model\/verify'/, '/api/model/verify route must remain');
  assert.match(server, /'\/api\/model\/select'/, '/api/model/select route must remain');
});
