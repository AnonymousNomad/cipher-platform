// Route refusals answer REAL HTTP statuses, never 200 with ok:false.
//
// WS-1 item 3 (2026-12-23): the cloud, local and asset3d route wrappers used
// to answer 200 for every payload, so an HTTP-status-only client read a
// refusal as a success. A refusal now maps its error code to 400 (validation),
// 403 (disabled / authority / ceiling), 404 (missing) or 503 (unavailable),
// keeps its body, and an unmapped code answers 500 with the code named.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after } from 'node:test';
import { REFUSAL_STATUS, refusalStatusFor, routeReplyFor } from '../src/route-refusals.mjs';

// INDEPENDENT EXPECTATION OF THE TABLE. Every code below is returned by a
// handler reachable through one of the three route tables (enumerated from
// src/cloud/routes.mjs, src/cloud/transport.mjs, src/cloud/state.mjs,
// src/cloud/meter.mjs, src/cloud/provider.mjs, src/harness/local-routes.mjs,
// src/harness/local-provider.mjs, src/harness/service.mjs,
// src/engine/certified-gate.mjs, src/engine/covert-client.mjs and
// src/assets3d/routes.mjs).
const EXPECTED = {
  // ---- 400 validation ----
  SLOT_REQUIRED: 400,
  NOTHING_TO_CHANGE: 400,
  OBJECTIVE_REQUIRED: 400,
  ACCEPTANCE_CRITERIA_REQUIRED: 400,
  MODEL_REQUIRED: 400,
  PROVIDER_REQUIRED: 400,
  MODEL_ID_REQUIRED: 400,
  CEILING_REQUIRED: 400,
  MESSAGES_REQUIRED: 400,
  LOCAL_TIER_MODEL_REQUIRED: 400,
  MISSION_APPROVAL_NOT_ACCEPTED: 400,
  IMAGE_REQUIRED: 400,
  MC_RESOLUTION_VRAM_INSUFFICIENT: 400,
  // ---- 403 disabled / authority / ceiling ----
  PROVIDER_DISABLED: 403,
  OPERATOR_ONLY: 403,
  CEILING_EXCEEDED: 403,
  OWN_COMPUTER_REQUIRES_LOCAL_EXECUTION: 403,
  // ---- 404 missing ----
  UNKNOWN_PROVIDER_SLOT: 404,
  MODEL_NOT_REGISTERED: 404,
  UNKNOWN_ASSET_MODEL: 404,
  IMAGE_NOT_FOUND: 404,
  LOCAL_MODEL_NOT_REGISTERED: 404,
  // ---- 503 unavailable ----
  PROVIDER_CREDENTIAL_ABSENT: 503,
  MODEL_NOT_DISCOVERED: 503,
  PROVIDER_BASE_URL_INVALID: 503,
  PROVIDER_TIMEOUT: 503,
  PROVIDER_TRANSPORT_FAILED: 503,
  PROVIDER_RESPONSE_UNREADABLE: 503,
  PROVIDER_UNAUTHORIZED: 503,
  PROVIDER_HTTP_ERROR: 503,
  PROVIDER_RESPONSE_NOT_JSON: 503,
  PROVIDER_ERROR_ENVELOPE: 503,
  PROVIDER_RATE_LIMITED: 503,
  PROVIDER_USAGE_LIMIT_REACHED: 503,
  PROVIDER_INSUFFICIENT_BALANCE: 503,
  PROVIDER_MODEL_UNAVAILABLE: 503,
  PROVIDER_NO_CHOICES: 503,
  CEILING_NOT_EVALUABLE: 503,
  MISSION_FAILED: 503,
  MISSION_TIER_OVERLAP_REFUSED: 503,
  MISSION_REGISTRATION_FAILED: 503,
  MISSION_CONTEXT_UNAVAILABLE: 503,
  MISSION_CONTEXT_MISMATCH: 503,
  STATE_WRITE_NOT_VERIFIED: 503,
  LOCAL_ENGINE_NOT_LOOPBACK: 503,
  LOCAL_ENGINE_NOT_CERTIFIED: 503,
  LOCAL_ENGINE_REFUSED: 503,
  LOCAL_MODEL_MISMATCH: 503,
  ENGINE_GATE_REFUSED: 503,
  NO_TOKEN: 503,
  UNAUTHORIZED: 503,
  PROBE_TIMEOUT: 503,
  ENGINE_UNREACHABLE: 503,
  BUILD_ID_MISMATCH: 503,
  MODEL_IDENTITY_UNAVAILABLE: 503,
  MODEL_HASH_MISMATCH: 503,
  LISTENER_LOOKUP_INCOMPLETE: 503,
  LISTENER_UNRESOLVED: 503,
  BINARY_HASH_MISMATCH: 503,
  MALFORMED_RESPONSE: 503,
  CANCELLED: 503,
  ENGINE_ERROR: 503,
  INVALID_THINKING_PARAMETER: 503,
  THINKING_RUNTIME_UNAVAILABLE: 503,
  INVALID_MESSAGES: 503,
  THINKING_INCOMPLETE: 503,
  EMPTY_MODEL_REPLY: 503,
  TIMEOUT: 503,
  UNREACHABLE: 503,
  INTENT_MALFORMED: 503,
  INTENT_INCOMPLETE: 503,
  MULTIPLE_TOOL_INTENTS: 503,
  TOOL_ARGUMENTS_NOT_JSON: 503,
  TOOL_CALL_WITHOUT_NAME: 503,
  REPO_MISSING: 503,
  WEIGHTS_MISSING: 503,
  PYTHON_MISSING: 503,
  SPAWN_FAILED: 503,
  RUN_FAILED: 503,
  OUTPUT_MISSING: 503,
};

test('every enumerated refusal code maps to its intended status', () => {
  for (const [code, status] of Object.entries(EXPECTED)) {
    assert.equal(refusalStatusFor(code), status, code + ' must map to ' + status);
    assert.equal(REFUSAL_STATUS[code], status, code + ' must be in the exported table');
  }
  assert.deepEqual(Object.keys(REFUSAL_STATUS).sort(), Object.keys(EXPECTED).sort(),
    'the table must carry exactly the enumerated route refusal codes');
  assert.equal(refusalStatusFor('HTTP_502'), 503, 'an engine HTTP_<status> refusal is an unavailable engine');
});

test('an unmapped refusal code answers 500 with the code named and the body kept', () => {
  const payload = { ok: false, error: 'SOME_FUTURE_CODE', detail: 'handler says why', extra: 7 };
  const reply = routeReplyFor(payload);
  assert.equal(reply.status, 500);
  assert.equal(reply.body.ok, false);
  assert.equal(reply.body.error, 'SOME_FUTURE_CODE');
  assert.equal(reply.body.extra, 7);
  assert.match(String(reply.body.detail), /SOME_FUTURE_CODE/, 'the detail must name the unmapped code');
  assert.equal(refusalStatusFor('SOME_FUTURE_CODE'), null);
});

test('a success payload stays 200 with the body exactly as the handler returned it', () => {
  for (const payload of [{ ok: true, run: { text: 'x' } }, { schema: 'cipher-cloud-state/1' }, null]) {
    const reply = routeReplyFor(payload);
    assert.equal(reply.status, 200);
    assert.equal(reply.body, payload);
  }
});

// ------------------------------------------------------------ real server
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-route-refusal-'));
process.env.CIPHER_HOME = home;
process.env.CIPHER_ASSET3D_ROOT = path.join(home, 'no-asset3d-runtime');
delete process.env.CIPHER_CLOUD_MINIMAX_KEY;
delete process.env.CIPHER_CLOUD_NVIDIA_KEY;
delete process.env.CIPHER_CLOUD_AMD_PLAN_KEY;

const { HttpAccess } = await import('../src/http-access.mjs');
const { createServer } = await import('../src/server.mjs');
const { cloudRouteHandlers } = await import('../src/cloud/routes.mjs');
const localRoutes = await import('../src/harness/local-routes.mjs');
const { createLocalModelProvider } = await import('../src/harness/local-provider.mjs');
const { parseToolMessage, sanitizeToolArgs } = await import('../src/resident.mjs');

const access = new HttpAccess();
const server = createServer({ access, port: 0 });
after(async () => {
  if (server.listening) await new Promise((resolve) => server.close(resolve));
});

let baseUrl = null;
async function listen() {
  if (baseUrl) return baseUrl;
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  baseUrl = 'http://127.0.0.1:' + server.address().port;
  return baseUrl;
}
const operator = access.issueOperatorSession();
const headers = () => ({
  cookie: operator.cookie.split(';')[0],
  'x-cipher-csrf': operator.csrf,
  'content-type': 'application/json',
});
const post = (base, route, body) => fetch(base + route, { method: 'POST', headers: headers(), body: JSON.stringify(body || {}) });
const get = (base, route) => fetch(base + route, { headers: { cookie: operator.cookie.split(';')[0], 'x-cipher-csrf': operator.csrf } });

test('cloud wrapper: a refusal answers its mapped status with the body intact; a success stays 200', async () => {
  const base = await listen();
  const missing = await post(base, '/api/cloud/mission', {});
  assert.equal(missing.status, 400);
  const missingBody = await missing.json();
  assert.equal(missingBody.ok, false);
  assert.equal(missingBody.error, 'OBJECTIVE_REQUIRED');

  const unknown = await post(base, '/api/cloud/provider', { slot: 'not-a-provider' });
  assert.equal(unknown.status, 404);
  assert.equal((await unknown.json()).error, 'UNKNOWN_PROVIDER_SLOT');

  const disabled = await post(base, '/api/cloud/discover', { slot: 'minimax' });
  assert.equal(disabled.status, 403);
  assert.equal((await disabled.json()).error, 'PROVIDER_DISABLED');

  const ceiling = await post(base, '/api/cloud/provider', { slot: 'minimax', ceiling: { tokens: 1000, cost: null } });
  assert.equal(ceiling.status, 200);
  assert.equal((await ceiling.json()).ok, true);
  const enabled = await post(base, '/api/cloud/provider', { slot: 'minimax', enabled: true });
  assert.equal(enabled.status, 200);
  assert.equal((await enabled.json()).ok, true);

  const noKey = await post(base, '/api/cloud/discover', { slot: 'minimax' });
  assert.equal(noKey.status, 503);
  const noKeyBody = await noKey.json();
  assert.equal(noKeyBody.ok, false);
  assert.equal(noKeyBody.error, 'PROVIDER_CREDENTIAL_ABSENT');

  const state = await get(base, '/api/cloud/state');
  assert.equal(state.status, 200);
  assert.equal((await state.json()).schema, 'cipher-cloud-state/1');
});

test('local wrapper: a refusal answers its mapped status with the body intact; a success stays 200', async () => {
  const base = await listen();
  const refused = await post(base, '/api/local/mission', {});
  assert.equal(refused.status, 400);
  const refusedBody = await refused.json();
  assert.equal(refusedBody.ok, false);
  assert.equal(refusedBody.error, 'OBJECTIVE_REQUIRED');

  const original = localRoutes.localRouteInternals.createProvider;
  localRoutes.localRouteInternals.createProvider = (options = {}) => createLocalModelProvider({
    ...options,
    chat: async () => ({ available: true, reply: 'the local wrapper answered.', usage: { prompt_tokens: 4, completion_tokens: 3 } }),
    gate: async () => ({ certified: true, reason: 'CERTIFIED', model_file_name: 'gemma.gguf', model_tie: { tier_id: 'cipher', via: 'CERTIFIED_RESIDENT_PIN' } }),
    parse: parseToolMessage,
    sanitize: sanitizeToolArgs,
    endpoint: { host: '127.0.0.1', port: 8791 },
  });
  try {
    const ok = await post(base, '/api/local/mission', { objective: 'say hello', acceptance_criteria: ['a reply'], model: 'cipher' });
    const okBody = await ok.json();
    assert.equal(ok.status, 200, JSON.stringify(okBody.error || null));
    assert.equal(okBody.ok, true);
    assert.equal(okBody.run.text, 'the local wrapper answered.');
  } finally {
    localRoutes.localRouteInternals.createProvider = original;
  }
});

test('assets3d wrapper: a refusal answers its mapped status with the body intact; a success stays 200', async () => {
  const base = await listen();
  const unknown = await post(base, '/api/assets3d/generate', { model: 'not-a-model' });
  assert.equal(unknown.status, 404);
  const unknownBody = await unknown.json();
  assert.equal(unknownBody.ok, false);
  assert.equal(unknownBody.error, 'UNKNOWN_ASSET_MODEL');

  const missingImage = await post(base, '/api/assets3d/generate', {});
  assert.equal(missingImage.status, 400);
  assert.equal((await missingImage.json()).error, 'IMAGE_REQUIRED');

  const notFound = await post(base, '/api/assets3d/generate', { image: path.join(home, 'no-image.png') });
  assert.equal(notFound.status, 404);
  assert.equal((await notFound.json()).error, 'IMAGE_NOT_FOUND');

  const state = await get(base, '/api/assets3d/state');
  assert.equal(state.status, 200);
  assert.equal((await state.json()).schema, 'cipher-assets3d-routes/1');
});

test('an unmapped code through a GET wrapper answers 500 naming the code, body kept', async () => {
  const base = await listen();
  const original = cloudRouteHandlers['cloud-state'];
  cloudRouteHandlers['cloud-state'] = async () => ({ ok: false, error: 'NOT_MAPPED_YET', marker: 42 });
  try {
    const response = await get(base, '/api/cloud/state');
    assert.equal(response.status, 500);
    const body = await response.json();
    assert.equal(body.ok, false);
    assert.equal(body.error, 'NOT_MAPPED_YET');
    assert.equal(body.marker, 42);
    assert.match(String(body.detail), /NOT_MAPPED_YET/);
  } finally {
    cloudRouteHandlers['cloud-state'] = original;
  }
});
