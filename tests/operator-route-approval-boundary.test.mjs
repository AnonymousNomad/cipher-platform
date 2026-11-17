import test from 'node:test';
import { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-operator-route-boundary-'));
process.env.CIPHER_HOME = home;
process.env.CIPHER_MISSION_ROOT = path.join(home, 'missions');

const { HttpAccess } = await import('../src/http-access.mjs?operator-route-boundary-test');
const { createServer } = await import('../src/server.mjs?operator-route-boundary-test');
const access = new HttpAccess();
const server = createServer({ access, port: 0 });

async function listen() {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  return `http://127.0.0.1:${address.port}`;
}

async function post(base, route, body, headers = {}) {
  return fetch(`${base}${route}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: base, ...headers },
    body: JSON.stringify(body),
  });
}

after(async () => {
  if (server.listening) await new Promise((resolve) => server.close(resolve));
  fs.rmSync(home, { recursive: true, force: true });
});

test('request payload approval cannot authorize protected routes; operator session can', async () => {
  const base = await listen();
  const notePath = path.join(home, 'scratchpad', 'route-boundary.md');

  const anonymous = await post(base, '/api/scratchpad/write', {
    name: 'route-boundary.md',
    text: 'must not be written by request payload approval',
    approval: true,
  });
  assert.equal(anonymous.status, 401);
  assert.equal((await anonymous.json()).error, 'ACCESS_REQUIRED');
  assert.equal(fs.existsSync(notePath), false);

  const guest = access.issueGuestSession('route-boundary-guest');
  const guestResponse = await post(base, '/api/scratchpad/write', {
    name: 'route-boundary.md',
    text: 'must not be written by guest payload approval',
    approval: true,
  }, { cookie: guest.cookie.split(';')[0], 'x-cipher-csrf': guest.csrf });
  assert.equal(guestResponse.status, 403);
  assert.equal((await guestResponse.json()).error, 'GUEST_ROUTE_DENIED');
  assert.equal(fs.existsSync(notePath), false);

  const operator = access.issueOperatorSession();
  const operatorHeaders = { cookie: operator.cookie.split(';')[0], 'x-cipher-csrf': operator.csrf };
  const helperWithoutConfirmation = await post(base, '/api/delegation/local', {
    role: 'cipher-local-reviewer',
    objective: 'must not start without explicit confirmation',
    acceptance_criteria: ['must be denied before inference'],
  }, operatorHeaders);
  assert.equal(helperWithoutConfirmation.status, 403);
  assert.equal((await helperWithoutConfirmation.json()).error, 'OPERATOR_CONFIRMATION_REQUIRED');
  const helperHistory = await fetch(`${base}/api/delegation/local`, {
    headers: { cookie: operator.cookie.split(';')[0] },
  }).then((response) => response.json());
  assert.equal(helperHistory.tasks.length, 0);

  const authorized = await post(base, '/api/scratchpad/write', {
    name: 'route-boundary.md',
    text: 'authorized operator action',
  }, operatorHeaders);
  assert.equal(authorized.status, 200);
  const envelope = await authorized.json();
  assert.equal(envelope.ok, true);
  assert.equal(fs.readFileSync(notePath, 'utf8'), 'authorized operator action');
});
