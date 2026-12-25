/**
 * R4a - the boot guard.
 *
 * The defect this pins is a real one that cost the operator a working
 * console. The guard that decided "is another daemon already serving this
 * home?" was a template literal that referenced HOST without importing it,
 * so every probe threw a ReferenceError, every answer was "nobody is
 * there", and a HEALTHY backend was judged dead. The lock was reclaimed, the
 * bind collided with EADDRINUSE, and the daemon exited 1 - which the desktop
 * app reports as "Cipher is not working".
 *
 * Two layers are measured here:
 *
 *   1. the decision itself, as a pure function (classifyProbeBody,
 *      probeBackend, decideBoot) - including the case that the old guard
 *      could not express at all: an occupant that is alive but SLOW;
 *   2. the real thing - two real daemons, a real port, a real lock file, and
 *      the actual exit codes and messages.
 *
 * The integration half runs REAL daemons from this tree. They are pointed at
 * an engine port that is deliberately held by a dummy listener, so the
 * supervisor refuses to spawn a second engine and the test stays light.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readHttpToken } from '../src/http-credential.mjs';

import {
  classifyProbeBody,
  probeBackend,
  decideBoot,
} from '../src/boot-guard.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ------------------------------------------------------------------ pure */

test('classifyProbeBody: the same home is an attach, a different home is not', () => {
  assert.deepEqual(classifyProbeBody({ home: 'D:\\fixture\\home' }, 'D:\\fixture\\home'), {
    kind: 'same-home',
    home: 'D:\\fixture\\home',
  });
  // Windows paths compare case-insensitively.
  assert.equal(classifyProbeBody({ home: 'd:\\fixture\\home' }, 'D:\\fixture\\home').kind, 'same-home');
  assert.deepEqual(classifyProbeBody({ home: 'E:\\Other' }, 'D:\\fixture\\home'), {
    kind: 'other',
    home: 'E:\\Other',
  });
  // An answer with no home is not Cipher answering at all.
  assert.deepEqual(classifyProbeBody({}, 'D:\\fixture\\home'), { kind: 'other', home: null });
  assert.deepEqual(classifyProbeBody({ home: '' }, 'D:\\fixture\\home'), { kind: 'other', home: null });
});

test('probeBackend: a refused connection means nothing is listening', async () => {
  const refused = Object.assign(new Error('fetch failed'), { cause: { code: 'ECONNREFUSED' } });
  const probe = await probeBackend({
    host: '127.0.0.1',
    port: 1,
    home: 'H',
    fetchImpl: async () => { throw refused; },
  });
  assert.equal(probe.kind, 'none');
});

test('probeBackend: an occupant that is alive but SLOW is unknown, not absent', async () => {
  // This is the case the old guard could not express: the daemon is there and
  // busy, so its answer arrives late. Treating that as "nobody is there" is
  // what produced the crash.
  let calls = 0;
  const slow = Object.assign(new Error('The operation was aborted due to timeout'), {
    code: 'ABORT_ERR',
  });
  const probe = await probeBackend({
    host: '127.0.0.1',
    port: 8741,
    home: 'H',
    attempts: 3,
    fetchImpl: async () => { calls++; throw slow; },
    sleep: async () => {},
  });
  assert.equal(calls, 3);
  assert.equal(probe.kind, 'unknown');
});

test('probeBackend: a healthy incumbent for this home is identified', async () => {
  const probe = await probeBackend({
    host: '127.0.0.1',
    port: 8741,
    home: 'D:\\fixture\\home',
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({ home: 'D:\\fixture\\home' }),
    }),
  });
  assert.equal(probe.kind, 'same-home');
});

test('probeBackend: something that is not Cipher on the port is other, not absent', async () => {
  const notCipher = await probeBackend({
    host: '127.0.0.1',
    port: 8741,
    home: 'D:\\fixture\\home',
    fetchImpl: async () => ({ ok: true, json: async () => { throw new Error('not json'); } }),
  });
  assert.equal(notCipher.kind, 'other');
  assert.equal(notCipher.home, null);

  const notOk = await probeBackend({
    host: '127.0.0.1',
    port: 8741,
    home: 'D:\\fixture\\home',
    fetchImpl: async () => ({ ok: false, json: async () => ({}) }),
  });
  assert.equal(notOk.kind, 'other');
});

test('decideBoot: same-home attaches, none retries, other refuses', () => {
  const base = { host: '127.0.0.1', port: 8741, home: 'D:\\fixture\\home' };

  const attach = decideBoot({ ...base, probe: { kind: 'same-home', home: 'D:\\fixture\\home' } });
  assert.equal(attach.action, 'attach');
  assert.match(attach.message, /already serves this home/);

  const retry = decideBoot({ ...base, probe: { kind: 'none', home: null }, attempt: 1, maxAttempts: 3 });
  assert.equal(retry.action, 'retry');

  const exhausted = decideBoot({ ...base, probe: { kind: 'none', home: null }, attempt: 3, maxAttempts: 3 });
  assert.equal(exhausted.action, 'refuse');

  const otherHome = decideBoot({ ...base, probe: { kind: 'other', home: 'E:\\Other' } });
  assert.equal(otherHome.action, 'refuse');
  assert.match(otherHome.message, /E:\\Other/);

  const otherProgram = decideBoot({ ...base, probe: { kind: 'other', home: null } });
  assert.equal(otherProgram.action, 'refuse');
  assert.match(otherProgram.message, /another program/);

  const unknown = decideBoot({ ...base, probe: { kind: 'unknown', home: null } });
  assert.equal(unknown.action, 'refuse');
  assert.match(unknown.message, /Refusing to reclaim a busy port/);
});

/* ------------------------------------------------------------ integration */

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

/** A listener that holds a port so the supervisor refuses to spawn an engine. */
function holdPort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer((s) => s.destroy());
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => resolve({ srv, port: srv.address().port }));
  });
}

function startDaemon({ home, port, enginePort }) {
  const child = spawn(process.execPath, [path.join(REPO, 'src', 'main.mjs')], {
    cwd: REPO,
    env: {
      ...process.env,
      CIPHER_HOME: home,
      CIPHER_PORT: String(port),
      CIPHER_HOST: '127.0.0.1',
      COVERT_PORT: String(enginePort),
      CIPHER_ACTOR_WORKER: 'boot-guard-test',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const out = [];
  child.stdout.on('data', (d) => out.push(String(d)));
  child.stderr.on('data', (d) => out.push(String(d)));
  const exited = new Promise((resolve) => {
    child.on('exit', (code) => resolve({ code, output: out.join('') }));
  });
  return { child, exited, output: () => out.join('') };
}

async function statusOf(port, token, timeoutMs = 8000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/status`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(1500),
      });
      if (res.ok) return await res.json();
    } catch {
      /* not up yet */
    }
    await sleep(150);
  }
  return null;
}

test('R4a: a second daemon for the same home attaches instead of colliding', async (t) => {
  const port = await freePort();
  const engine = await holdPort();
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-boot-home-'));
  const otherHome = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-boot-other-'));
  const lockPath = path.join(home, 'state', 'cipher.lock');

  let first = null;
  let second = null;
  let third = null;

  t.after(async () => {
    for (const d of [first, second, third]) {
      if (d && d.child.exitCode === null) {
        try { d.child.kill('SIGTERM'); } catch { /* already gone */ }
      }
    }
    await sleep(500);
    engine.srv.close();
    try { fs.rmSync(home, { recursive: true, force: true }); } catch { /* best effort */ }
    try { fs.rmSync(otherHome, { recursive: true, force: true }); } catch { /* best effort */ }
  });

  // 1. The first daemon owns the port.
  first = startDaemon({ home, port, enginePort: engine.port });
  // The token appears only after the daemon has hardened its auth directory,
  // and that hardening is a PowerShell start. MEASURED 2026-12-04: under a
  // loaded machine it took 10.4 s, so a fixed 8 s wait expired while the
  // daemon was still working and the test failed on the machine, not on the
  // product. The property is "the daemon provisions its token before it
  // serves" - not how fast a loaded machine starts PowerShell - so the wait is
  // bounded by an explicit budget and says what it waited for.
  const tokenWaitMs = 120000;
  const tokenStarted = Date.now();
  let token = null;
  while (!token && Date.now() - tokenStarted < tokenWaitMs) {
    token = readHttpToken(home);
    if (!token) await sleep(50);
  }
  const tokenElapsedMs = Date.now() - tokenStarted;
  t.diagnostic(`the first daemon provisioned its HTTP token after ${tokenElapsedMs} ms (budget ${tokenWaitMs} ms)`);
  assert.ok(token, `the first daemon must provision its protected HTTP token within ${tokenWaitMs} ms (waited ${tokenElapsedMs} ms); daemon output:\n${first.output()}`);
  const status = await statusOf(port, token, 30000);
  assert.ok(status, `the first daemon must serve /api/status; daemon output:\n${first.output()}`);
  assert.equal(String(status.home).toLowerCase(), home.toLowerCase());

  await sleep(400);
  assert.ok(fs.existsSync(lockPath), 'the owner writes the lock');
  const ownerPid = fs.readFileSync(lockPath, 'utf8').trim();
  assert.equal(ownerPid, String(first.child.pid));

  // The test daemons point at a port held by this process, so the supervisor
  // must REFUSE to spawn an engine. The supervisor writes engine.log in the
  // daemon's home immediately before it spawns, so the absence of that file
  // is the proof that no second brain was started and that the measurement
  // did not disturb the running stack.
  const engineLog = path.join(home, 'state', 'engine.log');
  assert.equal(fs.existsSync(engineLog), false, 'the test must not cause an engine to be spawned');

  // 2. A second daemon for the SAME home must attach, not crash.
  second = startDaemon({ home, port, enginePort: engine.port });
  const secondResult = await second.exited;
  assert.equal(secondResult.code, 0, `the duplicate must exit 0, got:\n${secondResult.output}`);
  assert.match(secondResult.output, /already serves this home/);

  // The incumbent is untouched and still owns the lock.
  const stillServing = await statusOf(port, token);
  assert.ok(stillServing, 'the incumbent must still be serving');
  assert.equal(fs.readFileSync(lockPath, 'utf8').trim(), ownerPid, 'the duplicate must not take the lock');

  // 3. A daemon for a DIFFERENT home on the same port must refuse, name the
  //    occupant, and leave the incumbent's lock alone.
  third = startDaemon({ home: otherHome, port, enginePort: engine.port });
  const thirdResult = await third.exited;
  assert.equal(thirdResult.code, 1, `a foreign home must exit 1, got:\n${thirdResult.output}`);
  assert.match(thirdResult.output, /already in use by another program/);
  assert.doesNotMatch(thirdResult.output, new RegExp(otherHome.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assert.equal(fs.readFileSync(lockPath, 'utf8').trim(), ownerPid, 'a refusing daemon must not remove the lock');

  // 4. The owner's graceful shutdown removes its own lock.
  await fetch(`http://127.0.0.1:${port}/api/shutdown`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: '{}',
  }).catch(() => {});
  // MEASURED 2026-12-24: under the full suite on this host (a spinning data
  // disk, other sessions running) the owner's shutdown had not removed the lock
  // after 4 s and the test failed on the machine, not on the product; alone it
  // passes. The property is "the owner removes its own lock", not how fast a
  // loaded disk lets it finish, so the wait is bounded by a budget.
  for (let i = 0; i < 300 && fs.existsSync(lockPath); i++) await sleep(100);
  assert.equal(fs.existsSync(lockPath), false, 'the owner removes the lock it owns');
});
