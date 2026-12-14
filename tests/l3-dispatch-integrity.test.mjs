// L3 - MISSION DISPATCH INTEGRITY UNDER INJECTED OBSTACLES.
//
// The L3 gate (HANDOFF-2026-11-18): "autonomy under injected obstacles
// (watcher kills, daemon restart + resilient fetch, real icacls deny w/
// denialVerified)". S1/S2/S4/S7 were measured live on 2026-11-18; the
// remaining scenarios are PINNED HERE as repeatable tests, because a
// scenario that only ran once in an ad-hoc session is not a gate.
//
// S3 re-verify : a watcher kill mid-task must release the Resource Admission
//                slot AND record the failure on the REAL task record.
// S5           : daemon restart + resilient fetch - persisted records
//                survive a restart, stale local-helper records fail closed,
//                and a stale RUNNING external record is never presented as
//                actually running (runtime.active is false).
// S6           : a REAL icacls deny, verified effective by observation
//                (denialVerified), honestly reportable, and reversible.
//                The earlier L3 run's ACL denial "was never effective" -
//                this test makes that class impossible to fake again.
//
// S8 (goal-level bounded recovery through the attempt hook) is NOT here: it
// drives goals.mjs and lands with that scenario's own harness.
//
// Every broker scenario runs in a CHILD PROCESS with its own CIPHER_HOME, so
// the assertions are about the shipping code's observable behaviour, not a
// re-implementation of it.

import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL, fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BROKER_URL = pathToFileURL(path.join(ROOT, 'src', 'delegation', 'broker.mjs')).href;
const ADAPTER_URL = pathToFileURL(path.join(ROOT, 'src', 'delegation', 'specialist-adapter.mjs')).href;

function runIsolated(script, extraEnv = {}) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-l3-'));
  try {
    const child = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
      encoding: 'utf8',
      timeout: 30000,
      env: {
        PATH: process.env.PATH || '',
        SystemRoot: process.env.SystemRoot || '',
        USERPROFILE: process.env.USERPROFILE || '',
        TEMP: process.env.TEMP || '',
        TMP: process.env.TMP || '',
        CIPHER_HOME: temp,
        CIPHER_MISSION_ROOT: path.join(temp, 'missions'),
        ...extraEnv,
      },
    });
    return { temp, child, taskDir: path.join(temp, 'state', 'delegations') };
  } catch (e) {
    fs.rmSync(temp, { recursive: true, force: true });
    throw e;
  }
}

function writeTaskFile(taskDir, task) {
  fs.mkdirSync(taskDir, { recursive: true });
  fs.writeFileSync(path.join(taskDir, `${task.id}.json`), JSON.stringify(task, null, 2), 'utf8');
}

test('L3 S3: a watcher kill releases the slot AND records the failure on the real task record', () => {
  const id = `child-${randomUUID()}`;
  const script = `
    import fs from 'node:fs';
    import path from 'node:path';
    import { spawn } from 'node:child_process';
    import { randomUUID } from 'node:crypto';

    const id = ${JSON.stringify(id)};
    const BROKER_URL = ${JSON.stringify(BROKER_URL)};
    const ADAPTER_URL = ${JSON.stringify(ADAPTER_URL)};

    const { l3ObstacleSeam, status } = await import(BROKER_URL);
    const adapter = await import(ADAPTER_URL);

    // The task file as the dispatcher wrote it at SESSION_ACKNOWLEDGED.
    const taskPath = path.join(process.env.CIPHER_HOME, 'state', 'delegations', id + '.json');
    fs.mkdirSync(path.dirname(taskPath), { recursive: true });
    fs.writeFileSync(taskPath, JSON.stringify({
      schema: 'cipher-delegation/1',
      id,
      status: 'RUNNING',
      dispatch_status: 'SESSION_ACKNOWLEDGED',
      specialist: { id: 'deepseek' },
      history: [{ ts: '0', event: 'SESSION_ACKNOWLEDGED', detail: {} }],
    }), 'utf8');

    // A REAL specialist process, then the dispatch's own registration.
    const sleeper = spawn(process.execPath, ['-e', 'setInterval(()=>{},1000)'], { stdio: 'ignore' });
    await new Promise((r) => setTimeout(r, 400));
    const seam = l3ObstacleSeam();
    seam.registerActive(id, sleeper.pid);

    // THE WATCHER KILL, then wait until the pid is observably dead.
    sleeper.kill();
    let dead = false;
    for (let i = 0; i < 50 && !dead; i++) {
      await new Promise((r) => setTimeout(r, 100));
      try { process.kill(sleeper.pid, 0); } catch { dead = true; }
    }
    if (!dead) throw new Error('the sleeper refused to die - test is invalid');

    // The next dispatch admission runs exactly this:
    const released = seam.reconcile();

    // The REAL record must carry the failure, not a run handle.
    const task = await status(id);
    const onDisk = JSON.parse(fs.readFileSync(taskPath, 'utf8'));
    const dirFiles = fs.readdirSync(path.dirname(taskPath));

    const admission = adapter.admission({ activeSessions: seam.activeCount() });

    process.stdout.write(JSON.stringify({
      released,
      taskStatus: task.status,
      dispatchStatus: task.dispatch_status,
      error: task.error,
      onDiskStatus: onDisk.status,
      onDiskDispatch: onDisk.dispatch_status,
      junkFiles: dirFiles.filter((f) => !/^child-[a-f0-9-]{36}\\.json$/i.test(f)),
      activeCount: seam.activeCount(),
      admissionAllowed: admission.allowed,
    }));
  `;
  const { temp, child } = runIsolated(script);
  try {
    assert.equal(child.status, 0, child.stderr || child.error?.message);
    const out = JSON.parse(child.stdout);

    // The original wedge defect (9ced0b7): the slot must be released.
    assert.equal(out.activeCount, 0, 'the interrupted specialist must release its Resource Admission slot');
    assert.equal(out.admissionAllowed, true, 'the next dispatch must be admitted after the release');
    assert.equal(out.released.length, 1);
    assert.ok(out.released[0].id === id, 'the released entry must identify the interrupted task');

    // THE DEFECT THIS RE-VERIFY FOUND: 9ced0b7 wrote the interrupted state to
    // the run handle (no id, no task fields), so the failure landed in
    // DIR/undefined.json while the REAL record kept looking RUNNING.
    assert.deepEqual(out.junkFiles, [], 'no junk files may be written for an interrupted task');
    assert.equal(out.taskStatus, 'FAILED');
    assert.equal(out.dispatchStatus, 'SPECIALIST_INTERRUPTED');
    assert.equal(out.error, 'SPECIALIST_TERMINATED');
    assert.equal(out.onDiskStatus, 'FAILED', 'the real task FILE must record the failure');
    assert.equal(out.onDiskDispatch, 'SPECIALIST_INTERRUPTED');
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

test('L3 S5: after a daemon restart the records are fetched resiliently and stale state is honest', () => {
  const externalId = `child-${randomUUID()}`;
  const helperId = `child-${randomUUID()}`;
  const script = `
    const BROKER_URL = ${JSON.stringify(BROKER_URL)};
    // A fresh module instance IS the restarted daemon: empty in-memory state.
    const { status, list } = await import(BROKER_URL);

    const external = await status(${JSON.stringify(externalId)});
    const helper = await status(${JSON.stringify(helperId)});
    const listed = await list();

    process.stdout.write(JSON.stringify({
      externalFound: Boolean(external && external.id),
      externalStoredStatus: external?.status,
      externalRuntimeActive: external?.runtime?.active === true,
      helperStatus: helper?.status,
      helperError: helper?.error,
      helperDispatch: helper?.dispatch_status,
      listedCount: listed.count,
    }));
  `;
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-l3-'));
  const taskDir = path.join(temp, 'state', 'delegations');
  try {
    // A stale RUNNING external record, exactly as an interrupted session left it.
    writeTaskFile(taskDir, {
      schema: 'cipher-delegation/1',
      id: externalId,
      status: 'RUNNING',
      dispatch_status: 'SESSION_ACKNOWLEDGED',
      specialist: { id: 'deepseek' },
      history: [],
    });
    // A stale RUNNING local-helper record (helper context is never persisted).
    writeTaskFile(taskDir, {
      schema: 'cipher-delegation/1',
      id: helperId,
      status: 'RUNNING',
      dispatch_status: 'LOCAL_RESIDENT_CONTEXT_RUNNING',
      specialist: { id: 'cipher-local-reviewer' },
      context_bytes: 94,
      context_sha256: 'a'.repeat(64),
      history: [],
    });

    // NOW start the "restarted daemon" (the child) against those files.
    const prepared = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
      encoding: 'utf8',
      timeout: 30000,
      env: {
        PATH: process.env.PATH || '',
        SystemRoot: process.env.SystemRoot || '',
        USERPROFILE: process.env.USERPROFILE || '',
        TEMP: process.env.TEMP || '',
        TMP: process.env.TMP || '',
        CIPHER_HOME: temp,
        CIPHER_MISSION_ROOT: path.join(temp, 'missions'),
      },
    });
    assert.equal(prepared.status, 0, prepared.stderr || prepared.error?.message);
    const out = JSON.parse(prepared.stdout);

    // Resilient fetch: the record survived the restart and is readable.
    assert.equal(out.externalFound, true, 'the persisted record must survive a restart');
    assert.equal(out.listedCount, 2, 'both persisted records must be listed after restart');
    // A stale RUNNING external record must never look like it is running.
    assert.equal(out.externalRuntimeActive, false, 'runtime truth: no live session after restart');
    assert.equal(out.externalStoredStatus, 'RUNNING', 'the stored record is surfaced as stored (the next dispatch reconciles it)');
    // Stale local-helper records fail closed and are never replayed.
    assert.equal(out.helperStatus, 'FAILED');
    assert.equal(out.helperError, 'LOCAL_HELPER_INTERRUPTED');
    assert.equal(out.helperDispatch, 'LOCAL_CONTEXT_NOT_REPLAYED');
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

test('L3 S6: a REAL icacls deny is verified effective by observation and honestly reportable', (t) => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-l3-acl-'));
  const target = path.join(temp, 'guarded.txt');
  const user = process.env.USERNAME || process.env.USER || '';
  assert.ok(user, 'a username is required to express the deny');
  const icacls = (args) => {
    const r = spawnSync('icacls', args, { encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`icacls ${args.join(' ')} failed: ${(r.stderr || r.stdout || '').slice(0, 200)}`);
    return r.stdout;
  };
  // The read OBSERVER is a fresh child process, not this test's own fs. The
  // harness token can bypass NTFS DACLs (measured 2026-11-20: a file with no
  // allow ACEs at all was still readable in-process), so an in-process read
  // proves nothing. A normal cmd.exe child sees what a real process sees.
  const childRead = (file) => {
    const r = spawnSync('cmd', ['/c', 'type', file], { encoding: 'utf8' });
    return { exit: r.status, out: String(r.stdout || ''), err: String(r.stderr || '') };
  };
  try {
    fs.writeFileSync(target, 'guarded content', 'utf8');

    // NEGATIVE CONTROL - the environment calibration. A file with NO allow
    // ACEs at all must be unreadable by a normal token. If a fresh child can
    // still read it, no deny scenario can be observed in this context, and
    // that is reported honestly as a skip - never as a pass.
    icacls([target, '/inheritance:r']);
    const control = childRead(target);
    if (control.exit === 0) {
      t.skip('this execution context bypasses NTFS DACLs (a fresh child read a file with no allow ACEs) - the deny scenario is NOT observable here');
      return;
    }

    // The working state: an explicit allow, so there is something to deny
    // and something to return to when the deny is removed.
    icacls([target, '/grant', `${user}:(R,W)`]);
    const allowed = childRead(target);
    assert.equal(allowed.exit, 0, 'the explicit allow must be readable by a fresh process');

    // The real deny. Deny overrides allow. Observed, not assumed: a fresh
    // process must actually be denied.
    icacls([target, '/deny', `${user}:(R,W)`]);
    const denial = childRead(target);
    assert.notEqual(denial.exit, 0, 'the deny must actually deny: a fresh process read must fail (denialVerified)');
    assert.match(denial.err, /access is denied|denied|permission/i, `the failure must be an access denial, got: ${denial.err.slice(0, 120)}`);

    // The denial is honestly REPORTABLE: the failure carries its reason on
    // stderr - never a silent empty read.
    assert.ok(denial.err.trim().length > 0, 'the denial must be reportable, not silent');

    // Recovery. MEASURED on this machine: icacls /deny on a principal that
    // holds an allow ACE REPLACES it, so removing the deny alone leaves an
    // empty ACL - the honest recovery is removing the deny AND re-granting,
    // exactly what an operator does.
    icacls([target, '/remove:d', `${user}`]);
    icacls([target, '/grant', `${user}:(R,W)`]);
    const restored = childRead(target);
    assert.equal(restored.exit, 0, 're-granting after removing the deny must restore access');
    assert.equal(restored.out.trim(), 'guarded content');
  } finally {
    try { icacls([target, '/remove:d', `${user}`]); } catch { /* already removed */ }
    fs.rmSync(temp, { recursive: true, force: true });
  }
});
