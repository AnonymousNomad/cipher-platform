// Phase 4 refusals - a refusal is typed, and it is never a success.
//
// MEASURED 2026-12-05 against the product, before this contract existed:
//
//   /api/droid/action      - the route defaulted a missing action to the
//                            literal string 'unknown', recorded it, published
//                            it on the bus and answered 200 { ok: true }. The
//                            action vocabulary was unbounded.
//   /api/pending/decide    - decidePending() throws a TYPED error
//                            (PENDING_NOT_FOUND, PENDING_ALREADY_DECIDED,
//                            INVALID_DECISION) and the route had no catch, so
//                            the dispatch handler turned a client mistake into
//                            500 INTERNAL_ERROR and threw the typed code away.
//   /api/godot/presets     - listPresets() now refuses an unauthorised project
//                            by throwing; the route must answer a typed
//                            refusal, not a 500.
//   /api/droid/supervisor  - an unknown action answered HTTP 200 with
//                            { ok: false }, so the deck's jpost() treated a
//                            refusal as a success and re-rendered.
//
// The contract runs a SCRATCH daemon on a temporary CIPHER_HOME with an
// injected HttpAccess, so no credential is provisioned, no engine or model is
// started, and the operator's live state is never touched.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after } from 'node:test';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..');
const source = (rel) => fs.readFileSync(path.join(REPO, ...rel.split('/')), 'utf8');

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-http-refusal-'));
process.env.CIPHER_HOME = home;
process.env.CIPHER_MISSION_ROOT = path.join(home, 'missions');
process.env.COVERT_VISION_EXE = path.join(home, 'no-such-vision-cli.exe');
delete process.env.CIPHER_PRODUCTION;
delete process.env.CIPHER_ACTOR_WORKER;
delete process.env.CIPHER_DOC_ROOTS;

const PROJECT = path.join(home, 'registered-project');
// OUTSIDE must sit outside EVERY authorised root, and the Cipher home is one
// of them - so it cannot live under the scratch home.
const OUTSIDE = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-http-refusal-outside-'));
fs.mkdirSync(path.join(home, 'state'), { recursive: true });
fs.mkdirSync(PROJECT, { recursive: true });
fs.mkdirSync(OUTSIDE, { recursive: true });
fs.writeFileSync(path.join(home, 'state', 'projects.json'), JSON.stringify({ projects: [{ path: PROJECT, name: 'registered-project' }] }), 'utf8');
const PRESETS = '[preset.0]\nname="Linux"\nplatform="Linux"\nexport_path="builds/linux.x86_64"\n';
fs.writeFileSync(path.join(PROJECT, 'export_presets.cfg'), PRESETS, 'utf8');
fs.writeFileSync(path.join(OUTSIDE, 'export_presets.cfg'), PRESETS.replace('Linux', 'Stolen'), 'utf8');

const { HttpAccess } = await import('../src/http-access.mjs?http-refusal-test');
const { createServer } = await import('../src/server.mjs?http-refusal-test');
const { bus } = await import('../src/events.mjs');
const { openPending } = await import('../src/pending.mjs');
const { DROID_ACTIONS } = await import('../src/droid/bridge.mjs');

const access = new HttpAccess();
const server = createServer({ access, port: 0 });

const droidActions = [];
const onEvent = (event) => { if (event && event.type === 'droid_action') droidActions.push(event); };
bus.on('event', onEvent);

after(async () => {
  bus.off('event', onEvent);
  if (server.listening) await new Promise((resolve) => server.close(resolve));
  fs.rmSync(home, { recursive: true, force: true });
  fs.rmSync(OUTSIDE, { recursive: true, force: true });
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

// ------------------------------------------------------------- droid action
test('an unknown droid action is refused with a typed code and nothing is recorded', async () => {
  const base = await listen();
  droidActions.length = 0;
  const response = await post(base, '/api/droid/action?action=launch-everything', {});
  assert.equal(response.status, 400);
  const body = await response.json();
  assert.equal(body.ok, false);
  assert.equal(body.error, 'DROID_ACTION_UNKNOWN');
  assert.deepEqual(droidActions, [], 'a refused action must not be published as a droid action');
});

test('a missing droid action is refused instead of being recorded as the string unknown', async () => {
  const base = await listen();
  droidActions.length = 0;
  const response = await post(base, '/api/droid/action', {});
  assert.equal(response.status, 400);
  const body = await response.json();
  assert.equal(body.error, 'DROID_ACTION_REQUIRED');
  assert.deepEqual(droidActions, [], 'the route used to record the literal string unknown');
});

test('every declared droid action is still accepted', async () => {
  const base = await listen();
  for (const action of DROID_ACTIONS) {
    const response = await post(base, '/api/droid/action?action=' + action, {});
    assert.equal(response.status, 200, action + ' must be accepted');
    const body = await response.json();
    assert.equal(body.ok, true);
    assert.equal(body.action, action);
  }
});

test('every action the overlay really sends is in the declared vocabulary', () => {
  const overlay = source('src/droid/overlay/CipherDroid.cs');
  const direct = [...overlay.matchAll(/action=([a-z_]+)/g)].map((m) => m[1]);
  const micLine = overlay.split(/\r?\n/).find((l) => l.includes('action=') && l.includes('?') && l.includes(':'));
  const mic = micLine ? [...micLine.matchAll(/"(mic_[a-z]+)"/g)].map((m) => m[1]) : [];
  const sent = [...new Set([...direct, ...mic])];
  assert.ok(sent.length >= 5, 'the overlay must send at least five actions, read: ' + sent.join(','));
  for (const action of sent) {
    assert.ok(DROID_ACTIONS.includes(action), 'the overlay sends an action the daemon does not declare: ' + action);
  }
});

test('the droid action route no longer invents an action name', () => {
  assert.ok(
    !source('src/server.mjs').includes("q.get('action') || 'unknown'"),
    'the route must not default a missing action to the string unknown',
  );
});

// ---------------------------------------------------------- pending decide
test('deciding an unknown pending id answers a typed 404, not a 500', async () => {
  const base = await listen();
  const response = await post(base, '/api/pending/decide', { id: 'p_does_not_exist', decision: 'approved' });
  assert.equal(response.status, 404);
  assert.equal((await response.json()).error, 'PENDING_NOT_FOUND');
});

test('an invalid decision value answers a typed 400, not a 500', async () => {
  const base = await listen();
  const record = openPending({ kind: 'question', question: 'refusal contract fixture' });
  const response = await post(base, '/api/pending/decide', { id: record.id, decision: 'maybe' });
  assert.equal(response.status, 400);
  assert.equal((await response.json()).error, 'INVALID_DECISION');
});

test('a valid decision on an open record still answers 200 with the projection', async () => {
  const base = await listen();
  const record = openPending({ kind: 'question', question: 'refusal contract fixture' });
  const response = await post(base, '/api/pending/decide', { id: record.id, decision: 'denied', reason: 'fixture' });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.pending.id, record.id);
  assert.equal(body.pending.status, 'denied');
});

// ----------------------------------------------------------- godot presets
test('the presets route answers a typed refusal for an unauthorised project', async () => {
  const base = await listen();
  const response = await get(base, '/api/godot/presets?project=' + encodeURIComponent(OUTSIDE));
  assert.equal(response.status, 403);
  assert.equal((await response.json()).error, 'PATH_ESCAPE');
});

test('the presets route still answers the presets of an authorised project', async () => {
  const base = await listen();
  const response = await get(base, '/api/godot/presets?project=' + encodeURIComponent(PROJECT));
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.presets.length, 1);
  assert.equal(body.presets[0].name, 'Linux');
});

// ------------------------------------------------------- droid supervisor
test('an unknown droid supervisor action is a refusal, not a 200', async () => {
  const base = await listen();
  const response = await post(base, '/api/droid/supervisor', { action: 'launch-everything' });
  assert.equal(response.status, 400);
  const body = await response.json();
  assert.equal(body.ok, false);
  assert.equal(body.error, 'UNKNOWN_ACTION');
});
