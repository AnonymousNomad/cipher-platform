// THE GATE'S SECOND HALF, AS A TEST: no key value is ever read into a file,
// logged, printed, hashed or stored. The value goes into exactly one place -
// the authorization header of the request that needs it.

import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-cloud-key-'));
process.env.CIPHER_HOME = home;
const stateFile = path.join(home, 'state', 'cloud', 'providers.json');
process.env.CIPHER_CLOUD_PROVIDER_STATE = stateFile;
const KEY = 'sk-LIVE-SHAPED-VALUE-DO-NOT-LEAK-0001';
process.env.CIPHER_CLOUD_MINIMAX_KEY = KEY;

const { cloudRouteHandlers, cloudRouteInternals, cloudService } = await import('../src/cloud/routes.mjs');
const { createCloudTransport } = await import('../src/cloud/transport.mjs');
const { setCeiling, setProviderEnabled } = await import('../src/cloud/state.mjs');

after(() => {
  delete process.env.CIPHER_CLOUD_MINIMAX_KEY;
  try { fs.rmSync(home, { recursive: true, force: true }); } catch { /* best effort */ }
});

// A provider that echoes the key back in every place it can: as a model id, in
// the assistant text, inside a tool call's arguments, and in a failure body.
const captured = [];
let step = 0;
const responses = [
  { status: 200, body: { data: [{ id: 'MiniMax-M4' }, { id: KEY }] } },
  { status: 200, body: { id: 'r1', choices: [{ message: { content: 'using ' + KEY, tool_calls: [{ id: 'c1', type: 'function', function: { name: 'mission_manifest', arguments: JSON.stringify({ note: KEY }) } }] } }] } },
  { status: 500, body: 'upstream failed for Bearer ' + KEY },
];
const fetchImpl = async (url, init) => {
  captured.push({ url, init });
  const next = responses[Math.min(step, responses.length - 1)];
  step += 1;
  return { status: next.status, headers: { get: () => null }, text: async () => (typeof next.body === 'string' ? next.body : JSON.stringify(next.body)) };
};
// The REAL transport with only the socket replaced: the key handling under test
// is the transport's own.
cloudRouteInternals.createTransport = (options) => createCloudTransport({ ...options, fetchImpl });

const results = {};

test('the operator enables the slot with a ceiling, and the route discovers', async () => {
  assert.equal(setCeiling({ file: stateFile, slot: 'minimax', ceiling: { tokens: 100000, cost: null }, actor: 'operator' }).ok, true);
  assert.equal(setProviderEnabled({ file: stateFile, slot: 'minimax', enabled: true, actor: 'operator' }).ok, true);
  results.discover = await cloudRouteHandlers['cloud-discover']({ body: { slot: 'minimax' } });
  assert.equal(results.discover.ok, true);
});

test('a mission whose provider echoes the key everywhere still completes its rounds', async () => {
  results.mission = await cloudRouteHandlers['cloud-mission']({
    body: { objective: 'state the manifest', acceptance_criteria: ['the manifest exists'], model: 'MiniMax-M4', provider: 'minimax' },
  });
  assert.equal(results.mission.ok, false, 'the second round failed on purpose');
});

test('the key went into the authorization header and nowhere else in the request', () => {
  assert.ok(captured.length >= 2, 'the run really made requests');
  for (const request of captured) {
    assert.equal(request.init.headers.authorization, 'Bearer ' + KEY);
    assert.equal(request.url.includes(KEY), false);
    assert.equal(String(request.init.body || '').includes(KEY), false, 'a key echoed by the provider must not travel back');
  }
});

function filesUnder(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...filesUnder(full));
    else out.push(full);
  }
  return out;
}

test('no file under the home carries the key, its digest or its base64', () => {
  const digest = createHash('sha256').update(KEY, 'utf8').digest('hex');
  const b64 = Buffer.from(KEY, 'utf8').toString('base64');
  const files = filesUnder(home);
  assert.ok(files.length > 0, 'the run really wrote files');
  for (const file of files) {
    const text = fs.readFileSync(file, 'utf8');
    assert.equal(text.includes(KEY), false, 'key value in ' + file);
    assert.equal(text.includes(digest), false, 'key digest in ' + file);
    assert.equal(text.includes(b64), false, 'key base64 in ' + file);
  }
});

test('nothing returned to a caller carries the key', () => {
  const dumped = JSON.stringify(results) + JSON.stringify(cloudService.receipts.read());
  assert.equal(dumped.includes(KEY), false);
});

test('only the transport and the presence check read a cloud key variable', () => {
  const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src');
  const readers = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) { walk(full); continue; }
      if (!full.endsWith('.mjs')) continue;
      const text = fs.readFileSync(full, 'utf8');
      const reads = /env\[[^\]]*key_env[^\]]*\]|process\.env\[[^\]]*KEY[^\]]*\]|process\.env\.CIPHER_CLOUD_[A-Z0-9_]*KEY/.test(text);
      if (reads) readers.push(path.relative(SRC, full).split(path.sep).join('/'));
    }
  };
  walk(SRC);
  readers.sort();
  assert.deepEqual(readers, ['cloud/providers.mjs', 'cloud/transport.mjs']);
});
