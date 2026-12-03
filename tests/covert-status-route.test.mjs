import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createAuthenticatedServer } from '../src/http-server.mjs';
import { HttpAccess } from '../src/http-access.mjs';
import { createCovertOperatorApi } from '../src/server.mjs';
import { listCapabilities } from '../src/workstation/index.mjs';

const projection = {
  schema: 'cipher.covert.status/1', at: '2026-11-29T00:00:00.000Z', available: true, state: 'AVAILABLE', reason: null,
  facade: 'http://127.0.0.1:4780', ui: 'http://127.0.0.1:4174',
  health: { observed: true, state: 'HEALTHY', error: null },
  workspace: { observed: true, entry_count: 2, error: null },
  git: { observed: true, git_repo: true, branch: 'fixture', oid: '0123456789abcdef0123456789abcdef01234567', change_count: 0, error: null },
  lsp: { observed: true, servers: [{ language_id: 'typescript', status: 'available' }], error: null },
  authority: { session_established: true, read_only: true, mutation: 'DISABLED' },
};

function documentNavigation(url) {
  return new Promise((resolve, reject) => {
    const request = http.request(url, {
      method: 'GET',
      headers: { 'sec-fetch-dest': 'document', 'sec-fetch-mode': 'navigate', 'sec-fetch-site': 'same-origin' },
    }, (response) => {
      response.resume();
      resolve({ status: response.statusCode, cookie: response.headers['set-cookie']?.[0]?.split(';')[0] });
    });
    request.on('error', reject);
    request.end();
  });
}

test('daemon: bounded Covert status is operator-only with no generic proxy or model tool', async () => {
  const operatorToken = 'a'.repeat(64);
  const access = new HttpAccess({ operatorToken });
  let reads = 0;
  const operatorApi = createCovertOperatorApi({
    covertStatus: { getStatus: async () => { reads += 1; return structuredClone(projection); } },
  });
  const server = createAuthenticatedServer({
    host: '127.0.0.1', port: 0, access, operatorApi, sameDeviceBootstrap: true,
    serveStatic: (res) => { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end('<!doctype html>'); },
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const base = `http://127.0.0.1:${port}`;
  const auth = { Authorization: `Bearer ${operatorToken}` };
  try {
    const unauthenticated = await fetch(`${base}/api/covert/status`);
    assert.equal(unauthenticated.status, 401);
    assert.deepEqual(await unauthenticated.json(), { error: 'ACCESS_REQUIRED' });
    assert.equal(reads, 0);

    const native = await fetch(`${base}/api/covert/status`, { headers: auth });
    assert.equal(native.status, 200);
    assert.deepEqual(await native.json(), projection);
    assert.equal(reads, 1);

    const navigation = await documentNavigation(`${base}/desktop/work.html`);
    assert.equal(navigation.status, 200);
    const cookie = navigation.cookie;
    assert.ok(cookie);
    const sameDevice = await fetch(`${base}/api/covert/status`, { headers: { Cookie: cookie } });
    assert.equal(sameDevice.status, 200);
    assert.deepEqual(await sameDevice.json(), projection);
    assert.equal(reads, 2);

    for (const route of ['/api/covert', '/api/covert/proxy', '/api/covert/status/extra']) {
      const response = await fetch(`${base}${route}`, { headers: auth });
      assert.equal(response.status, 404, route);
    }
    assert.equal(reads, 2);

    const wrongMethod = await fetch(`${base}/api/covert/status`, {
      method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: '{}',
    });
    assert.equal(wrongMethod.status, 405);
    assert.equal(reads, 2);

    const capabilityNames = listCapabilities().map((entry) => entry.name);
    for (const forbidden of ['covert', 'covert_status', 'covert_call', 'covert_proxy', 'covert_read']) {
      assert.equal(capabilityNames.includes(forbidden), false, forbidden);
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('daemon: Covert unavailable projection remains an authenticated HTTP 200', async () => {
  const operatorToken = 'b'.repeat(64);
  const unavailable = {
    ...projection, available: false, state: 'UNAVAILABLE', reason: 'COVERT_UNREACHABLE',
    health: { observed: false, state: null, error: 'READ_FAILED' },
    workspace: { observed: false, entry_count: null, error: 'READ_FAILED' },
    git: { observed: false, git_repo: null, branch: null, oid: null, change_count: null, error: 'READ_FAILED' },
    lsp: { observed: false, servers: [], error: 'READ_FAILED' },
    authority: { session_established: false, read_only: true, mutation: 'DISABLED' },
  };
  const server = createAuthenticatedServer({
    host: '127.0.0.1', port: 0, access: new HttpAccess({ operatorToken }),
    operatorApi: createCovertOperatorApi({ covertStatus: { getStatus: async () => unavailable } }),
    serveStatic: (res) => { res.writeHead(404); res.end(); },
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/covert/status`, {
      headers: { Authorization: `Bearer ${operatorToken}` },
    });
    assert.equal(response.status, 200);
    const value = await response.json();
    assert.equal(value.available, false);
    assert.equal(value.state, 'UNAVAILABLE');
    assert.equal(value.authority.read_only, true);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
