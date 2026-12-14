import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { verifyArtifactIdentity, identityTimeoutMs } from '../src/models/artifact-identity.mjs';

function fixture(t, contents = 'actual') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-identity-'));
  const file = path.join(dir, 'model.gguf');
  fs.writeFileSync(file, contents);
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return file;
}

test('size mismatch fails before a hash is attempted', async (t) => {
  const file = fixture(t, 'bad');
  let hashed = false;
  const result = await verifyArtifactIdentity(
    { file, bytes: 99, sha256: 'abc' },
    { hashFile: async () => { hashed = true; return 'abc'; } },
  );
  assert.equal(result.ok, false);
  assert.equal(result.error, 'MODEL_SIZE_MISMATCH');
  assert.equal(hashed, false);
});

test('exact bytes and digest pass, and a successful process cache avoids duplicate work', async (t) => {
  const file = fixture(t);
  let calls = 0;
  const options = {
    cache: new Map(),
    hashFile: async () => { calls += 1; return 'EXPECTED'; },
  };
  const first = await verifyArtifactIdentity({ file, bytes: 6, sha256: 'expected' }, options);
  const second = await verifyArtifactIdentity({ file, bytes: 6, sha256: 'expected' }, options);
  assert.equal(first.ok, true);
  assert.equal(first.identity_state, 'VERIFIED');
  assert.equal(first.sha256, 'expected');
  assert.equal(second.ok, true);
  assert.equal(calls, 1);
});

test('digest mismatch fails closed', async (t) => {
  const file = fixture(t);
  const result = await verifyArtifactIdentity(
    { file, bytes: 6, sha256: 'expected' },
    { cache: new Map(), hashFile: async () => 'different' },
  );
  assert.equal(result.ok, false);
  assert.equal(result.error, 'MODEL_HASH_MISMATCH');
});

test('a hash failure is IDENTITY_UNVERIFIED, never a pass', async (t) => {
  const file = fixture(t);
  const result = await verifyArtifactIdentity(
    { file, bytes: 6, sha256: 'expected' },
    { cache: new Map(), hashFile: async () => { throw new Error('IO_BLOCKED'); } },
  );
  assert.equal(result.ok, false);
  assert.equal(result.error, 'IDENTITY_UNVERIFIED');
  assert.match(result.detail, /IO_BLOCKED/);
});

test('a missing artifact is refused before hashing', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-identity-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  let hashed = false;
  const result = await verifyArtifactIdentity(
    { file: path.join(dir, 'missing.gguf'), bytes: 6, sha256: 'expected' },
    { hashFile: async () => { hashed = true; return 'expected'; } },
  );
  assert.equal(result.ok, false);
  assert.equal(result.error, 'MODEL_FILE_MISSING');
  assert.equal(hashed, false);
});

test('Cipher-owned identity cache survives a process reset and rejects changed bytes', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-identity-cache-'));
  const file = path.join(dir, 'model.gguf');
  const cacheFile = path.join(dir, 'identity-cache.json');
  fs.writeFileSync(file, 'actual');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  const first = await verifyArtifactIdentity(
    { file, bytes: 6, sha256: 'expected' },
    { cache: new Map(), cacheFile, persist: true, hashFile: async () => 'expected' },
  );
  assert.equal(first.ok, true);
  assert.ok(fs.existsSync(cacheFile));

  const restarted = await verifyArtifactIdentity(
    { file, bytes: 6, sha256: 'expected' },
    { cache: new Map(), cacheFile, cachedOnly: true, hashFile: async () => { throw new Error('must not hash'); } },
  );
  assert.equal(restarted.ok, true);
  assert.equal(restarted.cache, 'persistent');

  const stat = fs.statSync(file);
  fs.writeFileSync(file, 'tamper');
  fs.utimesSync(file, stat.atime, stat.mtime);
  const stale = await verifyArtifactIdentity(
    { file, bytes: 6, sha256: 'expected' },
    { cache: new Map(), cacheFile, cachedOnly: true, hashFile: async () => { throw new Error('must not hash'); } },
  );
  assert.equal(stale.ok, false);
  assert.equal(stale.error, 'IDENTITY_VERIFICATION_REQUIRED');
});

test('a deadline expiry is its own state and grants nothing', async (t) => {
  const file = fixture(t);
  const result = await verifyArtifactIdentity(
    { file, bytes: 6, sha256: 'expected' },
    {
      cache: new Map(),
      hashFile: async () => {
        const error = new Error('HASH_TIMEOUT after 120000ms');
        error.code = 'HASH_TIMEOUT';
        throw error;
      },
    },
  );
  assert.equal(result.ok, false);
  assert.equal(result.error, 'IDENTITY_UNVERIFIED_TIMEOUT');
  assert.equal(result.transient, true);
  assert.equal(result.timeout_ms, 120000);
});

test('the deadline scales with the artifact and an explicit deadline still wins', async (t) => {
  const file = fixture(t);
  let seen = null;
  await verifyArtifactIdentity(
    { file, bytes: 6, sha256: null },
    { cache: new Map(), hashFile: async (_file, options) => { seen = options.timeoutMs; return 'recorded'; } },
  );
  assert.equal(seen, 120000);

  // The resident artifact measured 799.3 s on this machine. The deadline must
  // be able to accommodate it, or the identity gate can never complete.
  const resident = identityTimeoutMs(5335289696);
  assert.ok(resident > 799300, `resident deadline ${resident} ms must exceed the 799.3 s measured digest`);
  assert.equal(identityTimeoutMs(0), 120000);
  assert.ok(identityTimeoutMs(600 * 1024 * 1024) > 120000);

  let explicit = null;
  await verifyArtifactIdentity(
    { file, bytes: 6, sha256: null },
    { cache: new Map(), timeoutMs: 4321, hashFile: async (_file, options) => { explicit = options.timeoutMs; return 'recorded'; } },
  );
  assert.equal(explicit, 4321);
});
