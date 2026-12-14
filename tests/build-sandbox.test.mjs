// BUILD AND TEST EXECUTION, THROUGH THE KERNEL LAYER.
//
// build_execute and test_execute now take the same opt-in layer as the terminal
// path, and these tests drive the product's own build() and test() entry points.
//
// MEASURED 2026-12-08, not assumed: a toolchain binary under the user profile
// STARTS inside the container, and the toolchain then cannot create its home
// directory there. A sandboxed build with only the repository granted therefore
// does not report success, and its failure is visible in the run's own tail.

import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build, test as runTests } from '../src/workstation/v0/build.mjs';

const dirs = [];
const mk = (prefix) => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix)); dirs.push(dir); return dir; };
after(() => {
  for (const dir of dirs) { try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* best effort */ } }
});

test('the host path is unchanged and names its layer', async () => {
  const repo = mk('cipher-build-host-');
  const r = await build({ repo, system: 'cargo', args: ['--version'], timeoutMs: 120000 });
  assert.equal(r.layer, 'host', JSON.stringify(r));
  assert.equal(r.exit_code, 0, JSON.stringify(r));
  assert.match(String(r.tail), /cargo/i);
});

test('a sandboxed build runs the same command inside the container and reports the layer and the grants', async () => {
  const repo = mk('cipher-build-sandbox-');
  const r = await build({ repo, system: 'cargo', args: ['--version'], sandbox: { write: repo }, timeoutMs: 120000 });
  assert.equal(r.layer, 'appcontainer', JSON.stringify(r));
  assert.equal(r.command, 'cargo --version', 'the same command ran: ' + JSON.stringify(r));
  assert.match(String(r.sandbox.sid), /^S-1-15-2-/, 'the result carries the container SID: ' + JSON.stringify(r));
  assert.equal(r.sandbox.capability_count, 0, 'no capability was granted');
  assert.equal(Array.isArray(r.sandbox.granted_write) ? r.sandbox.granted_write.length : 0, 1, 'the repository was write-granted: ' + JSON.stringify(r.sandbox.granted_write));
  assert.deepEqual(r.sandbox.revoke_failed ?? [], [], 'every grant was revoked: ' + JSON.stringify(r));
  // THE TOOLCHAIN'S HOME IS NOT GRANTED, AND THE RUN SAYS SO INSTEAD OF PASSING.
  assert.equal(r.ok, false, 'a sandboxed build whose toolchain home is not granted must not report success: ' + JSON.stringify(r));
  assert.ok(String(r.tail).length > 0, 'the failure must be visible in the run tail: ' + JSON.stringify(r));
});

test('a build system whose binary is a shell shim is refused by name inside the sandbox', async () => {
  const repo = mk('cipher-build-shim-');
  const r = await build({ repo, system: 'npm', args: ['--version'], sandbox: { write: repo }, timeoutMs: 120000 });
  assert.equal(r.layer, 'appcontainer', JSON.stringify(r));
  assert.equal(r.ok, false, JSON.stringify(r));
  assert.equal(r.error, 'ARGV_EXECUTABLE_NOT_FOUND', 'a .cmd shim needs a shell, and the sandbox argv mode has none: ' + JSON.stringify(r));
});

test('test execution takes the same layer and reports it', async () => {
  const repo = mk('cipher-test-sandbox-');
  const r = await runTests({ repo, system: 'cargo', args: ['--version'], sandbox: { write: repo }, timeoutMs: 120000 });
  assert.equal(r.layer, 'appcontainer', JSON.stringify(r));
  assert.equal(r.command, 'cargo --version', JSON.stringify(r));
  assert.match(String(r.sandbox.sid), /^S-1-15-2-/, 'the result carries the container SID');
});
