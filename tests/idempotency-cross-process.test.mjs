// An approval executes at most once per durable record, ACROSS PROCESSES.
//
// The race test starts two real node processes on the same key at the same
// moment. Exactly one may win; a ledger that lets both through is not a
// ledger.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const { createIdempotencyLedger, idempotencyKey } = await import('../src/harness/idempotency.mjs');

// Resolved from THIS file, never from process.cwd(): the suite is run from
// outside the product repo, and a cwd-relative path silently points at nothing.
const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE = path.join(HERE, 'fixtures', 'idempotency-claim.mjs');
const dirs = [];
function tmp() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-idempotency-'));
  dirs.push(d);
  return d;
}
process.on('exit', () => { for (const d of dirs) { try { fs.rmSync(d, { recursive: true, force: true }); } catch { /* best effort */ } } });

function claimInChild(dir, key, label) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [FIXTURE, dir, key, label], { windowsHide: true });
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { err += d; });
    child.on('error', reject);
    child.on('exit', (code) => {
      if (code !== 0) return reject(new Error('child failed: ' + err));
      try { resolve(JSON.parse(out.trim())); } catch (e) { reject(new Error('unparseable child output: ' + out + ' ' + err)); }
    });
  });
}

test('two processes racing on one key produce exactly one winner', async () => {
  const dir = tmp();
  const key = idempotencyKey({ pendingId: 'pending-1', toolId: 'fs_write', argsSha256: 'a'.repeat(64) });

  const [a, b] = await Promise.all([
    claimInChild(dir, key, 'A'),
    claimInChild(dir, key, 'B'),
  ]);

  const winners = [a, b].filter((r) => r.ok === true);
  const losers = [a, b].filter((r) => r.ok === false);
  assert.equal(winners.length, 1, 'exactly one process may claim the key: ' + JSON.stringify([a, b]));
  assert.equal(losers.length, 1);
  assert.equal(losers[0].reason, 'ALREADY_CLAIMED');
  assert.notEqual(winners[0].pid, losers[0].pid, 'the two answers came from different processes');

  const ledger = createIdempotencyLedger({ dir });
  assert.equal(ledger.read().entries.filter((e) => e.key === key).length, 1, 'the ledger holds one entry, not two');
});

test('the key binds the pending record, the tool and the exact arguments', () => {
  const base = { pendingId: 'p1', toolId: 'fs_write', argsSha256: 'a'.repeat(64) };
  const k = idempotencyKey(base);
  assert.notEqual(k, idempotencyKey({ ...base, pendingId: 'p2' }));
  assert.notEqual(k, idempotencyKey({ ...base, toolId: 'terminal_execute' }));
  assert.notEqual(k, idempotencyKey({ ...base, argsSha256: 'b'.repeat(64) }));
  assert.equal(k, idempotencyKey({ ...base }), 'the same durable record yields the same key');
});

test('a second claim in one process is refused and says what already ran', () => {
  const ledger = createIdempotencyLedger({ dir: tmp() });
  const key = idempotencyKey({ pendingId: 'p', toolId: 't', argsSha256: 'c'.repeat(64) });
  const first = ledger.claim(key, { recordId: 'rec-1' });
  assert.equal(first.ok, true);

  const second = ledger.claim(key, { recordId: 'rec-1' });
  assert.equal(second.ok, false);
  assert.equal(second.reason, 'ALREADY_CLAIMED');
  assert.equal(second.entry.record_id, 'rec-1');
});

test('completion is recorded, and a released claim may be claimed again', () => {
  const ledger = createIdempotencyLedger({ dir: tmp() });
  const key = idempotencyKey({ pendingId: 'p', toolId: 't', argsSha256: 'd'.repeat(64) });
  ledger.claim(key, { recordId: 'rec-2' });
  const done = ledger.complete(key, { resultDigest: 'e'.repeat(64) });
  assert.equal(done.ok, true);
  assert.equal(done.entry.result_digest, 'e'.repeat(64));
  assert.ok(done.entry.completed_at > 0);

  assert.equal(ledger.release(key), true);
  assert.equal(ledger.has(key), false);
  assert.equal(ledger.claim(key, { recordId: 'rec-2' }).ok, true, 'a released preparation may be retried');
});

test('a claim refuses to run without a key', () => {
  const ledger = createIdempotencyLedger({ dir: tmp() });
  assert.throws(() => ledger.claim(''), /IDEMPOTENCY_KEY_REQUIRED/);
  assert.throws(() => createIdempotencyLedger({}), /IDEMPOTENCY_DIR_REQUIRED/);
});
