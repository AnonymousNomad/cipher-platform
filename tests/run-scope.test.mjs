// RUN SCOPE — the reclamation contract, proven.
//
// The promise this file makes is the one the user actually asked for:
// "build it, launch it, check it, delete it" must leave NOTHING behind - not
// an orphaned listener, not a stray process, not a half-written tree - and
// it must be able to PROVE it, not merely claim it.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const SANDBOX = 'C:\\Users\\Grey_\\AppData\\Local\\Temp\\opencode';
const tmp = fs.mkdtempSync(path.join(SANDBOX, 'cipher-runscope-'));
// Redirect Cipher's durable roots BEFORE importing the module under test:
// config.mjs reads these at import time.
process.env.CIPHER_HOME = path.join(tmp, 'home');
process.env.CIPHER_MISSION_ROOT = path.join(tmp, 'missions');

const {
  createRunScope, trackProcess, trackPort, trackPid,
  teardownRunScope, reclaimStaleScopes, portIsFree,
} = await import('../src/continuity/run-scope.mjs');

function alive(pid) {
  try { process.kill(pid, 0); return true; } catch (e) { return e?.code === 'EPERM'; }
}

test('a run scope tracks a live server and reclaims all of it', async () => {
  const scope = createRunScope({ label: 'acceptance-demo', purpose: 'build-check-delete' });
  assert.ok(fs.existsSync(scope.root), 'scope directory must exist');
  assert.ok(fs.existsSync(path.join(scope.root, 'scope.json')), 'manifest must be on disk');

  // A child that binds an ephemeral port and reports it.
  const child = spawn(process.execPath, ['-e', `
    const http = require('node:http');
    const s = http.createServer((_q, r) => r.end('ok'));
    s.listen(0, '127.0.0.1', () => console.log('PORT:' + s.address().port));
  `], { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });

  const port = await new Promise((resolve, reject) => {
    let buf = '';
    child.stdout.on('data', (d) => {
      buf += d.toString();
      const m = buf.match(/PORT:(\d+)/);
      if (m) resolve(Number(m[1]));
    });
    child.on('error', reject);
    setTimeout(() => reject(new Error('child never reported a port')), 15000);
  });

  trackProcess(scope, child);
  trackPort(scope, port);

  assert.equal(await portIsFree(port), false, 'the port must be occupied while the scope is live');

  const receipt = await teardownRunScope(scope, { reason: 'test' });

  assert.equal(receipt.ok, true, `teardown must leave nothing behind: ${JSON.stringify(receipt.residual)}`);
  assert.deepEqual(receipt.residual, []);
  assert.equal(receipt.processes[0].state, 'killed');
  assert.equal(receipt.ports[0].released, true);
  assert.equal(receipt.directory_gone, true);
  assert.equal(fs.existsSync(scope.root), false, 'the scope directory must be gone');
  assert.equal(alive(child.pid), false, 'the tracked process must be dead');
  assert.equal(await portIsFree(port), true, 'the port must be free again');
});

test('teardown refuses to kill a process whose identity no longer matches', async () => {
  const scope = createRunScope({ label: 'identity-guard' });
  // A PID that is alive but is NOT the process we tracked. The fragment will
  // not match, so the scope must leave it alone and report the mismatch.
  trackPid(scope, process.pid, { label: 'not-mine', commandLineFragment: 'this-fragment-cannot-match-9f2a' });

  const receipt = await teardownRunScope(scope, { reason: 'identity-test' });
  assert.equal(receipt.ok, false, 'an unresolved process must be reported, not hidden');
  const residual = receipt.residual.find((r) => r.kind === 'process');
  assert.ok(residual, 'the residual must be reported');
  assert.equal(residual.state, 'identity-mismatch');
  assert.equal(alive(process.pid), true, 'the unrelated process must survive');
});

test('a scope whose owner died is reclaimed later', async () => {
  const scope = createRunScope({ label: 'orphan' });
  scope.owner_pid = 999999;            // a pid that cannot be alive
  scope.created_at = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();
  fs.writeFileSync(path.join(scope.root, 'scope.json'), JSON.stringify(scope, null, 2), 'utf8');

  const reclaimed = await reclaimStaleScopes({ olderThanMs: 60 * 60 * 1000 });
  const mine = reclaimed.find((r) => r.id === scope.id);
  assert.ok(mine, 'the orphaned scope must be reclaimed');
  assert.equal(mine.reason, 'owner-dead');
  assert.equal(fs.existsSync(scope.root), false, 'the orphaned directory must be removed');
});
