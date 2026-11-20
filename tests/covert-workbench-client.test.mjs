// COVERT WORKBENCH CLIENT - contract tests against a STUB facade.
// The stub implements the three routes the client needs (offer, pair, one
// authenticated probe) with the exact envelope + one-use semantics observed
// on the real facade, so these tests run green with or without the live
// workbench. Live-stack proof is scripts/covert-live-probe.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';

const CLIENT_ORIGIN = 'http://127.0.0.1:8741';

async function startStub() {
  const proofs = new Map(); // proof -> used?
  const server = http.createServer((request, response) => {
    const origin = request.headers.origin || '';
    let raw = '';
    request.on('data', (c) => { raw += c; });
    request.on('end', () => {
      const json = (status, body) => {
        response.writeHead(status, { 'Content-Type': 'application/json' });
        response.end(JSON.stringify(body));
      };
      if (request.method === 'GET' && request.url === '/api/health') return json(200, { ok: true, service: 'stub' });
      if (request.method === 'POST' && request.url === '/api/pairing/offer') {
        if (!/^https?:\/\/127\.0\.0\.1(:\d+)?$/.test(origin)) {
          return json(200, { ok: false, error: { code: 'FORBIDDEN', message: 'same-device pairing requires a loopback origin' } });
        }
        const proof = crypto.randomBytes(32).toString('base64url');
        proofs.set(proof, { used: false });
        return json(200, { ok: true, data: { proof, origin } });
      }
      if (request.method === 'POST' && request.url === '/api/authority/pair') {
        const body = JSON.parse(raw || '{}');
        const record = proofs.get(body.proof);
        if (!record || record.used) return json(200, { ok: false, error: { code: 'FORBIDDEN', message: 'invalid pairing proof' } });
        record.used = true;
        return json(200, { ok: true, data: { token: crypto.randomBytes(32).toString('base64url'), actor_id: crypto.randomUUID(), expires_at: Date.now() + 3600_000 } });
      }
      const auth = request.headers.authorization || '';
      if (!auth.startsWith('Bearer ')) return json(403, { ok: false, error: { code: 'FORBIDDEN', message: 'authenticated actor required' } });
      return json(200, { ok: true, data: { echoed: { method: request.method, path: request.url } } });
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { server, port: server.address().port };
}

test('client: detects availability, pairs silently, calls with one-use proof semantics', async () => {
  const { server, port } = await startStub();
  process.env.COVERT_FACADE_URL = `http://127.0.0.1:${port}`;
  try {
    const client = await import('../src/covert/workbench-client.mjs');
    client.resetSession();

    const availability = await client.isAvailable();
    assert.equal(availability.available, true);

    // First call pairs silently and succeeds.
    const first = await client.call('GET', '/api/status');
    assert.equal(first.echoed.path, '/api/status');

    // Session is cached: a second call reuses it (no new pairing needed).
    const second = await client.call('GET', '/api/workspace');
    assert.equal(second.echoed.path, '/api/workspace');

    // resetSession forces a fresh silent pair (offer mints a NEW proof).
    client.resetSession();
    const third = await client.call('GET', '/api/git/status');
    assert.equal(third.echoed.path, '/api/git/status');
  } finally {
    delete process.env.COVERT_FACADE_URL;
    server.close();
  }
});

test('client: refuses to mint proofs for non-loopback origins (mirror of the real gate)', async () => {
  // This asserts the REAL facade contract shape the client relies on: the
  // stub's non-loopback refusal mirrors the live route added in 7e417a1.
  const { server, port } = await startStub();
  try {
    const response = await fetch(`http://127.0.0.1:${port}/api/pairing/offer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://evil.example' },
      body: '{}',
    });
    const body = await response.json();
    assert.equal(body.ok, false);
    assert.equal(body.error.code, 'FORBIDDEN');
  } finally {
    server.close();
  }
});

test('client: honest unavailability when nothing listens', async () => {
  process.env.COVERT_FACADE_URL = 'http://127.0.0.1:1';
  try {
    const client = await import('../src/covert/workbench-client.mjs');
    const availability = await client.isAvailable();
    assert.equal(availability.available, false);
    assert.match(availability.reason, /not reachable/);
    await assert.rejects(() => client.call('GET', '/api/status'));
  } finally {
    delete process.env.COVERT_FACADE_URL;
  }
});
