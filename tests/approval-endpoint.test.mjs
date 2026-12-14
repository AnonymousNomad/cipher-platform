// An approval executes at most once per durable record, across processes,
// PROVEN THROUGH THE REAL ENDPOINT.
//
// Process A opens a record, approves it through /api/pending/decide and
// executes it through /api/harness/pending/execute. Process B - which never saw
// that execution - tries to execute the same record and is refused.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE = path.join(HERE, 'fixtures', 'approval-endpoint.mjs');

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-approval-endpoint-'));
process.env.CIPHER_HOME = home;
process.on('exit', () => { try { fs.rmSync(home, { recursive: true, force: true }); } catch { /* best effort */ } });

function runChild(args) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [FIXTURE, ...args], { windowsHide: true, env: { ...process.env, CIPHER_HOME: home } });
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { err += d; });
    child.on('error', reject);
    child.on('exit', (code) => {
      const line = out.trim().split('\n').filter(Boolean).pop();
      if (!line) return reject(new Error('no output, code ' + code + ': ' + err));
      try { resolve({ ...JSON.parse(line), exitCode: code }); } catch (e) { reject(new Error('unparseable: ' + out + ' ' + err)); }
    });
  });
}

test('a second process cannot execute a record another process already executed', async () => {
  const first = await runChild(['open']);
  assert.equal(first.decide, 200, 'the operator decided the record through the real route');
  assert.equal(first.execute, 200, 'the first process executed it through the real endpoint');
  assert.ok(first.id, 'the record has an id');

  const second = await runChild(['execute', first.id]);
  assert.equal(second.execute, 409, 'the second process is refused');
  assert.equal(second.execute_error, 'PENDING_ALREADY_EXECUTED');

  // The durable claim was made by the first process, and it is on disk.
  const ledgerFile = path.join(home, 'state', 'idempotency', 'idempotency.json');
  assert.equal(fs.existsSync(ledgerFile), true, 'the durable ledger exists');
  const ledger = JSON.parse(fs.readFileSync(ledgerFile, 'utf8'));
  assert.equal(ledger.entries.length, 1, 'exactly one claim for one record');
});
