// The operator's hand: granting and revoking a probe permission.

import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-permission-route-'));
process.env.CIPHER_HOME = home;

const { createServer } = await import('../src/server.mjs');
const { createPermissionStore, decideOnboarding, LADDER } = await import('../src/harness/onboarding.mjs');

const ARTIFACT = 'a'.repeat(64);
const ENV = 'b'.repeat(64);
const BATTERY = 'd'.repeat(64);
const PERMISSION_FILE = path.join(home, 'state', 'dossier-permissions.json');

const server = createServer();
await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
const base = 'http://127.0.0.1:' + server.address().port;
const token = fs.readFileSync(path.join(home, 'state', 'http-auth', 'operator.token'), 'utf8').trim();
const auth = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token };

// The server MUST be closed or the runner never exits: an open listener keeps
// the event loop alive. The first version of this test hung for exactly that
// reason and had to be killed.
after(async () => {
  await new Promise((resolve) => server.close(resolve));
  try { fs.rmSync(home, { recursive: true, force: true }); } catch { /* best effort */ }
});

const NOT_MEASURED = { status: 'NOT_MEASURED', reason: 'DOSSIER_BINARY_NOT_CONFIGURED', revision: null, eligible_roles: null };
const probe = {
  level: LADDER.L1,
  artifactProfileId: ARTIFACT,
  envKey: ENV,
  batteryDigest: BATTERY,
  context: { memoryNamespace: 'probe:test' },
};
const gate = () => decideOnboarding({
  dossier: NOT_MEASURED,
  modelId: 'm',
  probe,
  permissionStore: createPermissionStore({ file: PERMISSION_FILE }),
  now: Date.now(),
});

test('an unauthenticated caller can neither read nor grant', async () => {
  const r1 = await fetch(base + '/api/dossier/permissions');
  assert.equal(r1.status, 401);
  const r2 = await fetch(base + '/api/dossier/permission', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ artifact_profile_id: ARTIFACT, env_key: ENV, battery_digest: BATTERY }),
  });
  assert.equal(r2.status, 401);
});

test('before any grant, the gate asks instead of probing', () => {
  const d = gate();
  assert.equal(d.decision, 'ASK_PERMISSION');
  assert.equal(d.probe_allowed, false);
});

test('a malformed key is refused', async () => {
  const r = await fetch(base + '/api/dossier/permission', {
    method: 'POST',
    headers: auth,
    body: JSON.stringify({ artifact_profile_id: 'not-a-digest', env_key: ENV }),
  });
  assert.equal(r.status, 400);
  const body = await r.json();
  assert.match(body.error, /PERMISSION_KEY_INVALID/);
});

test('the operator grants, the gate allows, and the decision is remembered', async () => {
  const r = await fetch(base + '/api/dossier/permission', {
    method: 'POST',
    headers: auth,
    body: JSON.stringify({ artifact_profile_id: ARTIFACT, env_key: ENV, battery_digest: BATTERY, scope: 'probe' }),
  });
  assert.equal(r.status, 200);
  const body = await r.json();
  assert.equal(body.ok, true);
  assert.equal(body.entry.authority, 'operator');
  assert.equal(body.entry.battery_digest, BATTERY);

  const list = await (await fetch(base + '/api/dossier/permissions', { headers: auth })).json();
  assert.equal(list.permissions.length, 1);

  const d = gate();
  assert.equal(d.decision, 'PROBE_ALLOWED');
  assert.equal(d.probe_allowed, true);
});

test('the operator revokes, and the gate asks again', async () => {
  const list = await (await fetch(base + '/api/dossier/permissions', { headers: auth })).json();
  const key = list.permissions[0].key;

  const r = await fetch(base + '/api/dossier/permission/revoke', {
    method: 'POST',
    headers: auth,
    body: JSON.stringify({ key }),
  });
  assert.equal(r.status, 200);
  assert.equal((await r.json()).ok, true);

  const after = await (await fetch(base + '/api/dossier/permissions', { headers: auth })).json();
  assert.equal(after.permissions.length, 0);
  assert.equal(gate().decision, 'ASK_PERMISSION');
});
