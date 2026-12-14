import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

test('stale local helper records fail closed after restart and are never replayed', () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-delegation-recovery-'));
  const id = `child-${randomUUID()}`;
  const taskDir = path.join(temp, 'state', 'delegations');
  fs.mkdirSync(taskDir, { recursive: true });
  const taskPath = path.join(taskDir, `${id}.json`);
  fs.writeFileSync(taskPath, JSON.stringify({
    schema: 'cipher-delegation/1',
    id,
    status: 'RUNNING',
    dispatch_status: 'LOCAL_RESIDENT_CONTEXT_RUNNING',
    specialist: { id: 'cipher-local-reviewer' },
    context_bytes: 94,
    context_sha256: 'a'.repeat(64),
    history: [],
  }), 'utf8');

  const brokerUrl = pathToFileURL(path.resolve('src/delegation/broker.mjs')).href;
  const script = `
    const { status } = await import(${JSON.stringify(brokerUrl)});
    const task = await status(${JSON.stringify(id)});
    process.stdout.write(JSON.stringify({ status: task.status, error: task.error, dispatch_status: task.dispatch_status, context_present: Object.hasOwn(task, 'context'), history: task.history.map(x => x.event) }));
  `;

  try {
    const child = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
      encoding: 'utf8',
      timeout: 5000,
      env: {
        PATH: process.env.PATH || '',
        SystemRoot: process.env.SystemRoot || '',
        USERPROFILE: process.env.USERPROFILE || '',
        CIPHER_HOME: temp,
        CIPHER_MISSION_ROOT: path.join(temp, 'missions'),
      },
    });
    assert.equal(child.status, 0, child.stderr || child.error?.message);
    assert.deepEqual(JSON.parse(child.stdout), {
      status: 'FAILED',
      error: 'LOCAL_HELPER_INTERRUPTED',
      dispatch_status: 'LOCAL_CONTEXT_NOT_REPLAYED',
      context_present: false,
      history: ['LOCAL_CONTEXT_NOT_REPLAYED'],
    });
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});
