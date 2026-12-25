import test from 'node:test';
import assert from 'node:assert/strict';

import { whyIsThisRunning, redact } from '../src/capabilities/why-running.mjs';

const PROCESSES = {
  availability: 'AVAILABLE',
  count: 2,
  top: [
    { pid: 4242, name: 'covert-engine', ws_mb: 170.0, cpu_s: 12.3, path: 'E:/covert-engine-r8/covert-engine.exe' },
    { pid: 777, name: 'node', ws_mb: 91.0, cpu_s: 1.0, path: 'C:/node.exe' },
  ],
};
const PORTS = {
  availability: 'AVAILABLE',
  count: 2,
  ports: [
    { port: 8788, address: '127.0.0.1', pid: 4242 },
    { port: 8741, address: '127.0.0.1', pid: 777 },
  ],
};
const DETAIL = {
  4242: { pid: 4242, name: 'covert-engine.exe', command_line: 'covert-engine.exe serve --token-file E:/x/token.txt', created: '2026-12-24T16:30:00', parent_pid: 777, parent_name: 'node.exe', ws_mb: 170.0 },
  777: { pid: 777, name: 'node.exe', command_line: 'node src/main.mjs', created: '2026-12-24T16:29:00', parent_pid: 4, parent_name: 'System', ws_mb: 91.0 },
};
const deps = (records) => ({
  processes: async () => PROCESSES,
  ports: async () => PORTS,
  processDetail: async (pid) => DETAIL[pid] || null,
  ownerRecords: async () => records,
});
const RESIDENT = { pid: 4242, role: 'the resident engine (production)', seat: null, source: 'state/engine-owner.json', exe: 'covert-engine.exe', model: 'gemma-4-E4B.gguf', started_at: '2026-12-24T16:30:00' };

test('a port resolves to its process and the platform record says Cipher started it', async () => {
  const out = await whyIsThisRunning({ port: 8788 }, deps([RESIDENT]));
  assert.equal(out.ok, true);
  assert.equal(out.pid, 4242);
  assert.equal(out.resolved_by, 'port 8788');
  assert.equal(out.started_by_cipher, true);
  assert.deepEqual(out.listening_ports.map((p) => p.port), [8788]);
  assert.match(out.why, /Cipher started it/);
  assert.match(out.why, /resident engine/);
});

test('a process with no record is never claimed by Cipher', async () => {
  const out = await whyIsThisRunning({ pid: 777 }, deps([]));
  assert.equal(out.ok, true);
  assert.equal(out.started_by_cipher, false);
  assert.equal(out.cipher_record, null);
  assert.match(out.why, /Cipher did not start it/);
  assert.match(out.why, /by System \(pid 4\)/, 'the answer names the parent that started it');
});

test('a record that names the pid but not the image is stale (pid reuse)', async () => {
  const out = await whyIsThisRunning({ pid: 777 }, deps([{ ...RESIDENT, pid: 777 }]));
  assert.equal(out.started_by_cipher, false);
  assert.match(out.why, /stale ownership record/);
});

test('a name resolves to the process it names', async () => {
  const out = await whyIsThisRunning({ name: 'covert-engine' }, deps([RESIDENT]));
  assert.equal(out.ok, true);
  assert.equal(out.pid, 4242);
  assert.equal(out.resolved_by, 'name covert-engine');
});

test('an unknown target is TARGET_NOT_FOUND and a dead pid is PROCESS_NOT_RUNNING', async () => {
  const missing = await whyIsThisRunning({ port: 9999 }, deps([]));
  assert.equal(missing.ok, false);
  assert.equal(missing.error, 'TARGET_NOT_FOUND');
  const dead = await whyIsThisRunning({ pid: 31337 }, deps([]));
  assert.equal(dead.ok, false);
  assert.equal(dead.error, 'PROCESS_NOT_RUNNING');
});

test('a secret in a command line is redacted', () => {
  const s = redact('covert-engine.exe serve --token-file E:/x/token.txt --api-key abc123secret --digest ' + 'a'.repeat(64));
  assert.doesNotMatch(s, /abc123secret/);
  assert.doesNotMatch(s, /a{64}/);
  assert.match(s, /--api-key <redacted>/);
  assert.match(s, /--token-file E:\/x\/token\.txt/, 'a token PATH is not a secret and stays readable');
});
