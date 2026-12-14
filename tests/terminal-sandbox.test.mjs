// THE PRODUCT'S TERMINAL PATH, THROUGH THE KERNEL LAYER.
//
// src/workstation/v0/terminal.mjs is the ONE place Cipher runs shell commands, and
// the workstation bus exposes it as terminal_execute. These tests drive that
// entry point, not the sandbox module, so the wiring itself is what is proven:
// the same argv vector, the layer the result reports, the grants, and the
// boundary a sandboxed command cannot cross.
//
// The host path is asserted unchanged: the layer is opt-in, and every result
// says which layer ran.

import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import net from 'node:net';
import path from 'node:path';
import { execute } from '../src/workstation/v0/terminal.mjs';

const dirs = [];
const mk = (prefix) => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix)); dirs.push(dir); return dir; };
after(() => {
  for (const dir of dirs) { try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* best effort */ } }
});

test('the host path is unchanged, and the result says which layer ran', async () => {
  // THE CALL NAMES ITS OWN WORKING DIRECTORY. Without it the storage preflight
  // reads the process working directory, and inside the full suite - which runs
  // from the product root - it answered STORAGE_RESTRICTED and this test failed
  // while passing alone. (MEASURED 2026-12-08.)
  const cwd = mk('cipher-term-host-');
  const r = await execute({ env: 'windows', argv: ['cmd.exe', '/c', 'echo HOST-OK'], cwd, timeoutMs: 30000 });
  assert.equal(r.layer, 'host', JSON.stringify(r));
  assert.equal(r.code, 0, JSON.stringify(r));
  assert.match(String(r.stdout), /HOST-OK/);
});

test('a sandboxed command runs inside the container, reads its working directory, and reports the layer', async () => {
  const read = mk('cipher-term-read-');
  fs.writeFileSync(path.join(read, 'note.txt'), 'readable');
  const r = await execute({ env: 'windows', argv: ['cmd.exe', '/c', 'type note.txt'], cwd: read, sandbox: { read }, timeoutMs: 60000 });
  assert.equal(r.layer, 'appcontainer', JSON.stringify(r));
  assert.equal(r.error, null, JSON.stringify(r));
  assert.match(String(r.sandbox.sid), /^S-1-15-2-/, 'the result carries the container SID: ' + JSON.stringify(r));
  assert.equal(r.sandbox.capability_count, 0, 'no capability was granted');
  assert.match(String(r.stdout), /readable/, 'the working directory was read-granted: ' + JSON.stringify(r));
  assert.deepEqual(r.sandbox.revoke_failed ?? [], [], 'every grant was revoked: ' + JSON.stringify(r));
});

test('a sandboxed command cannot write where it was not granted', async () => {
  const read = mk('cipher-term-read2-');
  const outside = mk('cipher-term-outside-');
  const target = path.join(outside, 'leak.txt');
  const r = await execute({ env: 'windows', argv: ['cmd.exe', '/c', 'echo leak > "' + target + '"'], cwd: read, sandbox: { read }, timeoutMs: 60000 });
  assert.equal(r.layer, 'appcontainer', JSON.stringify(r));
  assert.equal(fs.existsSync(target), false, 'nothing may be written outside the grants: ' + JSON.stringify(r));
});

test('a sandboxed command has no network, and the host path proves the listener is reachable', async () => {
  const read = mk('cipher-term-read3-');
  // THE SOCKETS ARE TRACKED AND DESTROYED EXPLICITLY. Measured 2026-12-08:
  // closeAllConnections() left the host control's socket open and server.close()
  // never completed; destroying the tracked sockets ends it immediately.
  const sockets = new Set();
  const server = net.createServer((socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    socket.on('error', () => {});
    socket.end('HTTP/1.1 200 OK\r\nContent-Length: 2\r\nConnection: close\r\n\r\nok');
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = 'http://127.0.0.1:' + server.address().port + '/';
  try {
    const contained = await execute({ env: 'windows', argv: ['curl.exe', '-s', '-m', '5', url], cwd: read, sandbox: { read }, timeoutMs: 60000 });
    assert.equal(contained.layer, 'appcontainer', JSON.stringify(contained));
    assert.notEqual(contained.code, 0, 'a container with no capability must not reach even loopback: ' + JSON.stringify(contained));
    assert.equal(String(contained.stdout).includes('ok'), false, 'no response body may arrive');
    // THE CONTROL RUNS THROUGH THE SAME PRODUCT PATH, WITHOUT THE LAYER.
    const host = await execute({ env: 'windows', argv: ['curl.exe', '-s', '-m', '5', url], cwd: read, timeoutMs: 30000 });
    assert.equal(host.layer, 'host');
    assert.equal(host.code, 0, 'the host path reaches the listener: ' + JSON.stringify(host));
    assert.match(String(host.stdout), /ok/);
  } finally {
    for (const socket of sockets) { try { socket.destroy(); } catch { /* already gone */ } }
    await new Promise((resolve) => server.close(resolve));
  }
});

test('the WSL environment is refused by name inside the sandbox, never silently run on the host', async () => {
  const r = await execute({ env: 'wsl', argv: ['echo', 'hi'], sandbox: true, timeoutMs: 30000 });
  assert.equal(r.layer, 'appcontainer', JSON.stringify(r));
  assert.equal(r.error, 'SANDBOX_WSL_UNAVAILABLE', JSON.stringify(r));
  assert.equal(r.spawned, false, 'nothing may be spawned');
});
