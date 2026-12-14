// COVERT WORKBENCH CLIENT - deterministic automatic-session/read-boundary tests.
// No proof, token, Authorization value, private path, or source text is logged.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';

async function startStub({ expiresInMs = 3_600_000, malformedRead = false } = {}) {
  const proofs = new Map();
  const tokens = new Map();
  const ledger = [];
  const server = http.createServer((request, response) => {
    const origin = request.headers.origin || '';
    let raw = '';
    request.on('data', (chunk) => { raw += chunk; });
    request.on('end', () => {
      const json = (status, body) => {
        response.writeHead(status, { 'Content-Type': 'application/json' });
        response.end(typeof body === 'string' ? body : JSON.stringify(body));
      };
      ledger.push({ method: request.method, path: request.url, origin: origin || null });
      if (request.method === 'GET' && request.url === '/api/health' && !origin) {
        return json(200, { ok: true, data: { status: 'HEALTHY' } });
      }
      if (request.method === 'POST' && request.url === '/api/pairing/offer') {
        if (!/^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(origin)) {
          return json(200, { ok: false, error: { code: 'FORBIDDEN', message: 'same-device session requires a loopback origin' } });
        }
        const proof = crypto.randomBytes(32).toString('base64url');
        proofs.set(proof, { used: false, origin });
        return json(200, { ok: true, data: { proof, origin } });
      }
      if (request.method === 'POST' && request.url === '/api/authority/pair') {
        const body = JSON.parse(raw || '{}');
        const record = proofs.get(body.proof);
        if (!record || record.used || record.origin !== origin) {
          return json(200, { ok: false, error: { code: 'FORBIDDEN', message: 'invalid session proof' } });
        }
        record.used = true;
        const token = crypto.randomBytes(32).toString('base64url');
        tokens.set(token, { origin });
        return json(200, { ok: true, data: { token, actor_id: crypto.randomUUID(), expires_at: Date.now() + expiresInMs } });
      }
      const auth = /^Bearer (.+)$/.exec(request.headers.authorization || '')?.[1];
      const actor = tokens.get(auth);
      if (!actor || actor.origin !== origin) {
        return json(200, { ok: false, error: { code: 'FORBIDDEN', message: 'authenticated actor required' } });
      }
      if (malformedRead && request.method === 'GET' && request.url === '/api/workspace') {
        return json(200, '{not json');
      }
      return json(200, { ok: true, data: { echoed: { method: request.method, path: request.url } } });
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  return {
    server,
    port,
    ledger,
    revoke: () => tokens.clear(),
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

async function withClient(stub, run) {
  process.env.COVERT_FACADE_URL = `http://127.0.0.1:${stub.port}`;
  delete process.env.COVERT_UI_URL;
  try {
    const client = await import('../src/covert/workbench-client.mjs');
    client.resetSession();
    await run(client);
  } finally {
    delete process.env.COVERT_FACADE_URL;
    delete process.env.COVERT_UI_URL;
    const client = await import('../src/covert/workbench-client.mjs');
    client.resetSession();
    await stub.close();
  }
}

test('client: detects availability, establishes an invisible session, and reuses it', async () => {
  const stub = await startStub();
  await withClient(stub, async (client) => {
    const availability = await client.isAvailable();
    assert.equal(availability.available, true);
    assert.equal(availability.facade, `http://127.0.0.1:${stub.port}`);
    const first = await client.call('GET', '/api/status');
    assert.equal(first.echoed.path, '/api/status');
    const second = await client.call('GET', '/api/workspace');
    assert.equal(second.echoed.path, '/api/workspace');
    client.resetSession();
    const third = await client.call('GET', '/api/git/status');
    assert.equal(third.echoed.path, '/api/git/status');
    assert.deepEqual(stub.ledger.map((entry) => `${entry.method} ${entry.path}`), [
      'GET /api/health',
      'POST /api/pairing/offer', 'POST /api/authority/pair', 'GET /api/status',
      'GET /api/workspace',
      'POST /api/pairing/offer', 'POST /api/authority/pair', 'GET /api/git/status',
    ]);
    for (const entry of stub.ledger.filter((entry) => entry.origin)) {
      assert.equal(entry.origin, `http://127.0.0.1:${stub.port}`);
    }
  });
});

test('client: read admits exactly four GET paths and derives Origin from the facade', async () => {
  const stub = await startStub();
  await withClient(stub, async (client) => {
    for (const route of ['/api/health', '/api/workspace', '/api/git/status', '/api/lsp/status']) {
      const result = await client.read(route);
      assert.equal(result.echoed.path, route);
    }
    assert.deepEqual(stub.ledger.map((entry) => `${entry.method} ${entry.path}`), [
      'POST /api/pairing/offer', 'POST /api/authority/pair',
      'GET /api/health', 'GET /api/workspace', 'GET /api/git/status', 'GET /api/lsp/status',
    ]);
    for (const entry of stub.ledger) assert.equal(entry.origin, `http://127.0.0.1:${stub.port}`);
  });
});

test('client: non-allowlisted reads and callApproved fail before any network request', async () => {
  const stub = await startStub();
  await withClient(stub, async (client) => {
    for (const route of ['/api/status', '/api/models', '/api/health?secret=1', '/api/health/', '/api/workspace/../secret', null]) {
      await assert.rejects(client.read(route), { code: 'COVERT_MUTATIONS_DISABLED' });
    }
    await assert.rejects(
      client.callApproved('POST', '/api/file/write', { path: 'forbidden', content: 'forbidden' }),
      { code: 'COVERT_MUTATIONS_DISABLED' },
    );
    assert.deepEqual(stub.ledger, []);
  });
});

test('client: invalid facade and UI configuration fails before network I/O', async () => {
  const client = await import('../src/covert/workbench-client.mjs');
  const originalFacade = process.env.COVERT_FACADE_URL;
  const originalUi = process.env.COVERT_UI_URL;
  try {
    for (const value of [
      'http://example.com:1', 'ftp://127.0.0.1:3210', 'http://user@127.0.0.1:3210',
      'http://127.0.0.1:3210/path', 'http://127.0.0.1:3210/?query=1',
      'http://127.0.0.1:3210/#fragment', 'not a URL',
    ]) {
      process.env.COVERT_FACADE_URL = value;
      assert.throws(() => client.configuredFacade(), { code: 'COVERT_CONFIG_INVALID' }, value);
    }
    process.env.COVERT_FACADE_URL = 'https://localhost:3210';
    assert.equal(client.configuredFacade(), 'https://localhost:3210');
    process.env.COVERT_UI_URL = 'http://example.com:1';
    assert.throws(() => client.configuredUi(), { code: 'COVERT_CONFIG_INVALID' });
  } finally {
    if (originalFacade === undefined) delete process.env.COVERT_FACADE_URL;
    else process.env.COVERT_FACADE_URL = originalFacade;
    if (originalUi === undefined) delete process.env.COVERT_UI_URL;
    else process.env.COVERT_UI_URL = originalUi;
  }
});

test('client: authentication refusal clears the session without an approval retry', async () => {
  const stub = await startStub();
  await withClient(stub, async (client) => {
    await client.read('/api/health');
    stub.revoke();
    await assert.rejects(client.read('/api/workspace'), { code: 'FORBIDDEN' });
    assert.deepEqual(stub.ledger.map((entry) => `${entry.method} ${entry.path}`), [
      'POST /api/pairing/offer', 'POST /api/authority/pair', 'GET /api/health', 'GET /api/workspace',
    ]);
    await client.read('/api/git/status');
    assert.deepEqual(stub.ledger.slice(4).map((entry) => `${entry.method} ${entry.path}`), [
      'POST /api/pairing/offer', 'POST /api/authority/pair', 'GET /api/git/status',
    ]);
  });
});

test('client: malformed envelopes and unavailability remain honest failures', async () => {
  const malformed = await startStub({ malformedRead: true });
  await withClient(malformed, async (client) => {
    await assert.rejects(client.read('/api/workspace'), { code: 'COVERT_ENVELOPE_INVALID' });
  });
  const stub = await startStub();
  const port = stub.port;
  await stub.close();
  process.env.COVERT_FACADE_URL = `http://127.0.0.1:${port}`;
  try {
    const client = await import('../src/covert/workbench-client.mjs');
    client.resetSession();
    const availability = await client.isAvailable();
    assert.equal(availability.available, false);
    assert.match(availability.reason, /not reachable/);
    await assert.rejects(client.read('/api/health'));
  } finally {
    delete process.env.COVERT_FACADE_URL;
  }
});

test('facade stub: non-loopback Origin cannot establish a session', async () => {
  const stub = await startStub();
  try {
    const response = await fetch(`http://127.0.0.1:${stub.port}/api/pairing/offer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://evil.example' },
      body: '{}',
    });
    const body = await response.json();
    assert.equal(body.ok, false);
    assert.equal(body.error.code, 'FORBIDDEN');
  } finally {
    await stub.close();
  }
});
