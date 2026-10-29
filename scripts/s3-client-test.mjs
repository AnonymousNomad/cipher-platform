// S3 — focused tests for the governed resident-inference client.
//
// These are the failure paths that must NEVER be silently degraded into a
// fake success. Each case runs the REAL client in a child process against a
// controlled loopback stub, so the assertions are about observable behaviour
// of the shipping code, not a re-implementation.
//
// Cases:
//   1. no token file            -> NO_TOKEN
//   2. wrong token (401)        -> UNAUTHORIZED (engine error code surfaced)
//   3. engine down              -> UNREACHABLE
//   4. happy path               -> available + reply + run_id + authoritative identity
//   5. timeout                  -> TIMEOUT
//   6. malformed body           -> MALFORMED_RESPONSE
//   7. empty/missing messages  -> INVALID_MESSAGES
//   8. request shape            -> POST /v1/chat, bearer auth, `messages`+`max_tokens`
//
// Run: node scripts/s3-client-test.mjs

import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROBE = path.join(HERE, 's3-client-probe.mjs');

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

function runProbe(opts, env) {
  return new Promise((resolve) => {
    execFile(
      process.execPath,
      [PROBE, JSON.stringify(opts)],
      { env: { ...process.env, ...env }, timeout: 30000 },
      (err, stdout, stderr) => {
        let parsed = null;
        try {
          parsed = JSON.parse(stdout);
        } catch {
          /* fall through to error report */
        }
        resolve({ err, stdout, stderr, parsed });
      },
    );
  });
}

// --------------------------------------------------------------- stub engine
function startStub(handler) {
  return new Promise((resolve) => {
    const server = http.createServer(handler);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, port });
    });
  });
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-s3-client-'));
const tokenFile = path.join(tmp, 'token');
const missingTokenFile = path.join(tmp, 'no-such-token');
fs.writeFileSync(tokenFile, 'stub-token-abc123', 'utf8');

const GOOD_BODY = {
  id: 'chat-stub-1',
  object: 'covert.chat',
  model: 'LFM2.5-1.2B-Instruct-Q8_0.gguf',
  choices: [{ index: 0, message: { role: 'assistant', content: 'stub reply' }, finish_reason: 'stop' }],
  usage: { prompt_tokens: 7, completion_tokens: 3, total_tokens: 10 },
  run_id: 'run-stub-1',
  engine: {
    service: 'covert-engine',
    api: 'v1',
    build_id: 'ea8080b575aafeb110bd99badad12a51147cdaac',
    model: {
      file_name: 'LFM2.5-1.2B-Instruct-Q8_0.gguf',
      artifact_sha256: 'f6b981dcb86917fa463f78a362320bd5e2dc45445df147287eedb85e5a30d26a',
      model_sha256: 'f6b981dcb86917fa463f78a362320bd5e2dc45445df147287eedb85e5a30d26a',
      tokenizer_sha256: 'df1d8d5ec5d091b460562ffd545e4a5e91d17d4a0db7ebe733be34ed374377bd',
      arch_family: 'lfm2',
      quantization: 'Q8_0',
      template_identity: 'f05bf4b967dc993bdc7a2fe6e43759ee218eb0eb340d68b063e1c4f8ad148176',
      ctx_len: 2048,
    },
    runtime: {
      backend_policy: 'cpu-canonical-v1',
      backend_revision: 'ggml-259f2e2a-cpu',
      device: 'cpu',
      device_name: 'cpu',
      canonicality: 'CANONICAL',
      fallback_status: 'NONE',
    },
    state: { enabled: false, namespace: 'chat', lookup: 'COLD_PATH', path: 'COLD_PATH', save: 'SKIPPED_DISABLED' },
  },
};

console.log('S3 client tests');

// ------------------------------------------------------- 1. no token file
{
  const r = await runProbe({ message: 'hi' }, { COVERT_TOKEN_FILE: missingTokenFile, COVERT_PORT: '1' });
  check('no token -> NO_TOKEN', r.parsed?.reason === 'NO_TOKEN' && r.parsed?.available === false, JSON.stringify(r.parsed));
}

// ---------------------------------------------------------- 2. 401 refused
{
  const stub = await startStub((req, res) => {
    res.writeHead(401, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: { code: 'UNAUTHORIZED', message: 'invalid bearer token', detail: null } }));
  });
  const r = await runProbe({ message: 'hi' }, { COVERT_TOKEN_FILE: tokenFile, COVERT_PORT: String(stub.port) });
  check('401 -> UNAUTHORIZED', r.parsed?.reason === 'UNAUTHORIZED' && r.parsed?.available === false, JSON.stringify(r.parsed));
  check('401 -> status 401 surfaced', r.parsed?.status === 401, JSON.stringify(r.parsed));
  stub.server.close();
}

// ------------------------------------------------------ 3. engine unreachable
{
  // Bind then immediately release a port so nothing is listening on it.
  const stub = await startStub(() => {});
  const deadPort = stub.port;
  await new Promise((r) => stub.server.close(r));
  const r = await runProbe({ message: 'hi' }, { COVERT_TOKEN_FILE: tokenFile, COVERT_PORT: String(deadPort) });
  check('down -> UNREACHABLE', r.parsed?.reason === 'UNREACHABLE' && r.parsed?.available === false, JSON.stringify(r.parsed));
}

// ----------------------------------------------------------- 4. happy path
let seenRequest = null;
{
  const stub = await startStub((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      seenRequest = {
        method: req.method,
        url: req.url,
        auth: req.headers.authorization ?? null,
        contentType: req.headers['content-type'] ?? null,
        body: body ? JSON.parse(body) : null,
      };
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(GOOD_BODY));
    });
  });
  const r = await runProbe({ message: 'hi there', maxTokens: 64 }, { COVERT_TOKEN_FILE: tokenFile, COVERT_PORT: String(stub.port) });
  check('happy -> available', r.parsed?.available === true, JSON.stringify(r.parsed));
  check('happy -> reply extracted', r.parsed?.reply === 'stub reply', JSON.stringify(r.parsed));
  check('happy -> run_id surfaced', r.parsed?.run_id === 'run-stub-1', JSON.stringify(r.parsed));
  check('happy -> authoritative build_id surfaced', r.parsed?.engine?.build_id === GOOD_BODY.engine.build_id, JSON.stringify(r.parsed?.engine));
  check('happy -> usage surfaced', r.parsed?.usage?.total_tokens === 10, JSON.stringify(r.parsed?.usage));

  // request shape
  check('wire -> POST /v1/chat', seenRequest?.method === 'POST' && seenRequest?.url === '/v1/chat', JSON.stringify(seenRequest));
  check('wire -> bearer auth from token file', seenRequest?.auth === 'Bearer stub-token-abc123', JSON.stringify(seenRequest?.auth));
  check('wire -> content-type json', String(seenRequest?.contentType).includes('application/json'), String(seenRequest?.contentType));
  check('wire -> messages array (not `message`)', Array.isArray(seenRequest?.body?.messages) && seenRequest.body.messages.length >= 1, JSON.stringify(seenRequest?.body));
  check('wire -> final message promoted to user role', seenRequest?.body?.messages?.at(-1)?.role === 'user' && seenRequest?.body?.messages?.at(-1)?.content === 'hi there', JSON.stringify(seenRequest?.body));
  check('wire -> max_tokens (not maxTokens)', seenRequest?.body?.max_tokens === 64 && seenRequest?.body?.maxTokens === undefined, JSON.stringify(seenRequest?.body));
  check('wire -> no unknown top-level fields', Object.keys(seenRequest?.body || {}).every((k) => ['messages', 'max_tokens', 'model', 'namespace'].includes(k)), JSON.stringify(Object.keys(seenRequest?.body || {})));
  stub.server.close();
}

// -------------------------------------------------------------- 5. timeout
{
  const stub = await startStub(() => {
    /* never respond */
  });
  const r = await runProbe({ message: 'hi', timeoutMs: 900 }, { COVERT_TOKEN_FILE: tokenFile, COVERT_PORT: String(stub.port) });
  check('hang -> TIMEOUT', r.parsed?.reason === 'TIMEOUT' && r.parsed?.available === false, JSON.stringify(r.parsed));
  stub.server.close();
}

// ------------------------------------------------------ 6. malformed body
{
  const stub = await startStub((req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end('this is not json');
  });
  const r = await runProbe({ message: 'hi' }, { COVERT_TOKEN_FILE: tokenFile, COVERT_PORT: String(stub.port) });
  check('non-json -> MALFORMED_RESPONSE', r.parsed?.reason === 'MALFORMED_RESPONSE' && r.parsed?.available === false, JSON.stringify(r.parsed));
  stub.server.close();
}
{
  const stub = await startStub((req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ id: 'x', run_id: 'run-x' })); // no choices
  });
  const r = await runProbe({ message: 'hi' }, { COVERT_TOKEN_FILE: tokenFile, COVERT_PORT: String(stub.port) });
  check('no content -> MALFORMED_RESPONSE', r.parsed?.reason === 'MALFORMED_RESPONSE' && r.parsed?.available === false, JSON.stringify(r.parsed));
  stub.server.close();
}

// ---------------------------------------------------- 7. empty messages
{
  const r = await runProbe({ kind: 'no_messages' }, { COVERT_TOKEN_FILE: tokenFile, COVERT_PORT: '1' });
  check('no messages -> INVALID_MESSAGES', r.parsed?.reason === 'INVALID_MESSAGES' && r.parsed?.available === false, JSON.stringify(r.parsed));
}

// ------------------------------------------------- 8. engine error is code
{
  const stub = await startStub((req, res) => {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: { code: 'UNSUPPORTED_PARAMETER', message: 'unknown top-level field', detail: null } }));
  });
  const r = await runProbe({ message: 'hi' }, { COVERT_TOKEN_FILE: tokenFile, COVERT_PORT: String(stub.port) });
  check('engine code surfaced verbatim', r.parsed?.reason === 'UNSUPPORTED_PARAMETER', JSON.stringify(r.parsed));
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
