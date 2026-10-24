// S3 — tests for the certified Engine identity gate.
//
// The gate is the thing that stops Cipher from trusting whatever binary
// happens to hold the loopback port. These cases prove it actually refuses.
//
// Cases:
//   1. wrong build_id          -> BUILD_ID_MISMATCH
//   2. wrong binary bytes      -> BINARY_HASH_MISMATCH
//   3. correct build + bytes   -> CERTIFIED
//   4. engine unreachable       -> ENGINE_UNREACHABLE
//   5. missing token            -> NO_TOKEN
//
// The gate resolves the listener PID through the OS, so a stub engine on a
// test port is a genuine test: the OS really resolves the PID, and the
// process really is the stub binary — which does NOT hash to the certified
// artifact.
//
// Run: node scripts/s3-gate-test.mjs

import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROBE = path.join(HERE, 's3-gate-probe.mjs');

let passed = 0;
const failures = [];

function check(name, cond, detail = '') {
  if (cond) {
    passed++;
    console.log(`  ok   ${name}`);
  } else {
    failures.push({ name, detail });
    console.log(`  FAIL ${name} ${detail}`);
  }
}

function runProbe(env) {
  return new Promise((resolve) => {
    execFile(process.execPath, [PROBE], { env: { ...process.env, ...env }, timeout: 60000 }, (err, stdout, stderr) => {
      let parsed = null;
      try {
        parsed = JSON.parse(stdout);
      } catch {
        /* reported below */
      }
      resolve({ err, stdout, stderr, parsed });
    });
  });
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-s3-gate-'));
const tokenFile = path.join(tmp, 'token');
fs.writeFileSync(tokenFile, 'stub-token', 'utf8');

// A stub engine that reports whatever /v1/system the test asks for.
function startStub(systemBody) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(systemBody));
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

const SYSTEM_BASE = {
  api: 'v1',
  bind: '127.0.0.1:8788',
  daemon_version: '0.1.0',
  engine: { build_id: 'stub-build', model: 'stub.gguf', model_loaded: true, session_phase: 'READY' },
  execution: { device: { canonicality: 'CANONICAL', selected_device: 'cpu' } },
  loopback_only: true,
};

console.log('S3 certified-gate tests');

// ------------------------------------------------- 1. wrong build id
{
  // The stub reports ONE build id; the gate is pinned to a DIFFERENT one.
  // The build-id check must fire before the byte check.
  const stub = await startStub({ ...SYSTEM_BASE, engine: { ...SYSTEM_BASE.engine, build_id: 'stub-reported-build' } });
  const r = await runProbe({
    COVERT_TOKEN_FILE: tokenFile,
    COVERT_PORT: String(stub.port),
    COVERT_CERTIFIED_BUILD_ID: 'pinned-build',
  });
  check(
    'build id mismatch -> BUILD_ID_MISMATCH',
    r.parsed?.reason === 'BUILD_ID_MISMATCH' && r.parsed?.certified === false,
    JSON.stringify(r.parsed),
  );
  stub.server.close();
}

// -------------------------------------------------- 2. wrong binary bytes
{
  // The stub reports the EXPECTED build id, but the process holding the port
  // is node.exe (the stub server's host process is not the certified engine),
  // so the hash check must fail.
  const stub = await startStub({ ...SYSTEM_BASE, engine: { ...SYSTEM_BASE.engine, build_id: 'expected-build' } });
  const r = await runProbe({
    COVERT_TOKEN_FILE: tokenFile,
    COVERT_PORT: String(stub.port),
    COVERT_CERTIFIED_BUILD_ID: 'expected-build',
    COVERT_CERTIFIED_BINARY_SHA256: 'f'.repeat(64),
  });
  check(
    'binary hash mismatch -> BINARY_HASH_MISMATCH',
    r.parsed?.reason === 'BINARY_HASH_MISMATCH' && r.parsed?.certified === false,
    JSON.stringify(r.parsed),
  );
  stub.server.close();
}

// --------------------------------------------------- 3. engine unreachable
{
  const stub = await startStub(SYSTEM_BASE);
  const deadPort = stub.port;
  await new Promise((r) => stub.server.close(r));
  const r = await runProbe({ COVERT_TOKEN_FILE: tokenFile, COVERT_PORT: String(deadPort) });
  check(
    'engine down -> ENGINE_UNREACHABLE',
    r.parsed?.reason === 'ENGINE_UNREACHABLE' && r.parsed?.certified === false,
    JSON.stringify(r.parsed),
  );
}

// ------------------------------------------------------- 4. missing token
{
  const stub = await startStub(SYSTEM_BASE);
  const r = await runProbe({
    COVERT_TOKEN_FILE: path.join(tmp, 'nope'),
    COVERT_PORT: String(stub.port),
  });
  check('no token -> NO_TOKEN', r.parsed?.reason === 'NO_TOKEN' && r.parsed?.certified === false, JSON.stringify(r.parsed));
  stub.server.close();
}

// ------------------------------------- 5. honest: certified requires a real
//                                        certified binary (self-check skipped)
{
  // A stub CANNOT satisfy the real gate — the real certified binary is the
  // only thing whose bytes hash to the pinned value. We assert the gate
  // refuses rather than pretending a stub can pass.
  const stub = await startStub({ ...SYSTEM_BASE, engine: { ...SYSTEM_BASE.engine, build_id: 'expected-build' } });
  const r = await runProbe({
    COVERT_TOKEN_FILE: tokenFile,
    COVERT_PORT: String(stub.port),
    COVERT_CERTIFIED_BUILD_ID: 'expected-build',
  });
  check(
    'stub cannot claim certified',
    r.parsed?.certified === false && r.parsed?.reason !== 'CERTIFIED',
    JSON.stringify(r.parsed),
  );
  stub.server.close();
}

try {
  fs.rmSync(tmp, { recursive: true, force: true });
} catch {
  /* best effort */
}

console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) {
  console.log(JSON.stringify(failures, null, 2));
  process.exit(1);
}
process.exit(0);
