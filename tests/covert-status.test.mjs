import test from 'node:test';
import assert from 'node:assert/strict';
import { createCovertStatusService } from '../src/covert/status.mjs';

const OID = '0123456789abcdef0123456789abcdef01234567';
function fixture() {
  return {
    '/api/health': {
      version: 'fixture', uptimeMs: 1, workspace: 'L:\\private\\fixture', freeMemoryMB: 1,
      state: 'HEALTHY', components: [{ component: 'backend', state: 'HEALTHY', detail: 'private detail', evidence: { token: 'secret' }, checked_at: '2026-11-29T00:00:00.000Z' }], checked_at: '2026-11-29T00:00:00.000Z',
    },
    '/api/workspace': { workspace: 'L:\\private\\fixture', entries: [{ name: 'private.txt', kind: 'file' }, { name: 'src', kind: 'directory' }] },
    '/api/git/status': { git_repo: true, branch: 'fixture', oid: OID, upstream: 'private/upstream', ahead: 0, behind: 0, detached: false, changes: [{ path: 'private.txt', x: ' ', y: 'M', staged: false, untracked: false, conflict: false }] },
    '/api/lsp/status': { servers: [{ languageId: 'typescript', name: 'TypeScript', status: 'available', command: 'private-command', args: ['private-argument'] }] },
  };
}

function harness(overrides = {}, options = {}) {
  const values = { ...fixture(), ...overrides };
  const calls = [];
  let resets = 0;
  let now = options.now ?? 1_000;
  const service = createCovertStatusService({
    read: async (route) => {
      calls.push(route);
      const value = values[route];
      if (value instanceof Error) throw value;
      return structuredClone(value);
    },
    configuredFacade: () => 'http://127.0.0.1:4780',
    configuredUi: () => 'http://127.0.0.1:4174',
    resetSession: () => { resets += 1; },
    now: () => now,
    ttlMs: options.ttlMs ?? 2_000,
  });
  return { service, calls, resets: () => resets, setNow: (value) => { now = value; } };
}

test('status: healthy four-read projection is bounded and drops all private fields', async () => {
  const h = harness();
  const value = await h.service.getStatus();
  assert.deepEqual(h.calls.sort(), ['/api/git/status', '/api/health', '/api/lsp/status', '/api/workspace']);
  assert.equal(value.schema, 'cipher.covert.status/1');
  assert.equal(value.at, '1970-01-01T00:00:01.000Z');
  assert.equal(value.available, true);
  assert.equal(value.state, 'AVAILABLE');
  assert.equal(value.reason, null);
  assert.equal(value.facade, 'http://127.0.0.1:4780');
  assert.equal(value.ui, 'http://127.0.0.1:4174');
  assert.deepEqual(value.health, { observed: true, state: 'HEALTHY', error: null });
  assert.deepEqual(value.workspace, { observed: true, entry_count: 2, error: null });
  assert.deepEqual(value.git, { observed: true, git_repo: true, branch: 'fixture', oid: OID, change_count: 1, error: null });
  assert.deepEqual(value.lsp, { observed: true, servers: [{ language_id: 'typescript', status: 'available' }], error: null });
  assert.deepEqual(value.authority, { session_established: true, read_only: true, mutation: 'DISABLED' });
  const serialized = JSON.stringify(value);
  for (const forbidden of ['private', 'secret', 'Authorization', 'proof', 'token', 'command', 'argument', 'components', 'upstream']) {
    assert.equal(serialized.includes(forbidden), false, forbidden);
  }
  assert.ok(Buffer.byteLength(serialized) <= 16_384);
});

test('status: healthy facade with failed subsystem is DEGRADED, not unavailable or ready', async () => {
  const h = harness({ '/api/lsp/status': new Error('socket private path') });
  const value = await h.service.getStatus();
  assert.equal(value.available, true);
  assert.equal(value.state, 'DEGRADED');
  assert.equal(value.health.observed, true);
  assert.equal(value.lsp.observed, false);
  assert.deepEqual(value.lsp.servers, []);
  assert.equal(value.lsp.error, 'READ_FAILED');
  assert.equal(value.reason, 'COVERT_SUBSYSTEM_DEGRADED');
  assert.equal(value.authority.session_established, true);
  assert.equal(JSON.stringify(value).includes('private'), false);
});

test('status: unhealthy or unreachable facade is UNAVAILABLE with unobserved reads preserved', async () => {
  const unhealthy = await harness({ '/api/health': { ...fixture()['/api/health'], state: 'UNHEALTHY' } }).service.getStatus();
  assert.equal(unhealthy.available, false);
  assert.equal(unhealthy.state, 'UNAVAILABLE');
  assert.equal(unhealthy.reason, 'COVERT_HEALTH_UNHEALTHY');
  assert.equal(unhealthy.workspace.observed, true);
  const offline = await harness({
    '/api/health': new Error('offline'), '/api/workspace': new Error('offline'),
    '/api/git/status': new Error('offline'), '/api/lsp/status': new Error('offline'),
  }).service.getStatus();
  assert.equal(offline.available, false);
  assert.equal(offline.state, 'UNAVAILABLE');
  assert.equal(offline.health.observed, false);
  assert.equal(offline.workspace.observed, false);
  assert.equal(offline.git.observed, false);
  assert.equal(offline.lsp.observed, false);
  assert.equal(offline.authority.session_established, false);
});

test('status: stopped and non-Git responses are observed rather than fabricated errors', async () => {
  const h = harness({
    '/api/health': { ...fixture()['/api/health'], state: 'STOPPED' },
    '/api/git/status': { ...fixture()['/api/git/status'], git_repo: false, branch: null, oid: null, changes: [] },
    '/api/lsp/status': { servers: [{ languageId: 'javascript', name: 'JavaScript', status: 'stopped' }] },
  });
  const value = await h.service.getStatus();
  assert.equal(value.state, 'DEGRADED');
  assert.equal(value.health.state, 'STOPPED');
  assert.equal(value.git.observed, true);
  assert.equal(value.git.git_repo, false);
  assert.equal(value.git.change_count, 0);
  assert.deepEqual(value.lsp.servers, [{ language_id: 'javascript', status: 'stopped' }]);
});

test('status: malformed subsystem fields degrade only that observation', async () => {
  const h = harness({
    '/api/workspace': { workspace: 'hidden', entries: 'not-an-array' },
    '/api/git/status': { ...fixture()['/api/git/status'], oid: 'NOT-AN-OID' },
    '/api/lsp/status': { servers: [{ languageId: 'typescript', name: 'TypeScript', status: 'invented' }] },
  });
  const value = await h.service.getStatus();
  assert.equal(value.available, true);
  assert.equal(value.state, 'DEGRADED');
  assert.equal(value.workspace.observed, false);
  assert.equal(value.workspace.entry_count, null);
  assert.equal(value.workspace.error, 'INVALID_WORKSPACE');
  assert.equal(value.git.observed, false);
  assert.equal(value.git.error, 'INVALID_GIT');
  assert.equal(value.lsp.observed, false);
  assert.equal(value.lsp.error, 'INVALID_LSP');
  assert.equal(JSON.stringify(value).includes('hidden'), false);
});

test('status: branch, LSP, error and serialized response bounds hold', async () => {
  const servers = Array.from({ length: 12 }, (_, index) => ({ languageId: `language-${index}`, name: 'hidden', status: 'available' }));
  const h = harness({
    '/api/health': { ...fixture()['/api/health'], state: 'DEGRADED' },
    '/api/git/status': { ...fixture()['/api/git/status'], branch: 'b'.repeat(200) },
    '/api/lsp/status': { servers },
  });
  const value = await h.service.getStatus();
  assert.equal(value.git.branch.length, 128);
  assert.equal(value.lsp.servers.length, 8);
  assert.deepEqual(value.lsp.servers[0], { language_id: 'language-0', status: 'available' });
  assert.ok(value.reason.length <= 240);
  assert.ok(Buffer.byteLength(JSON.stringify(value)) <= 16_384);
});

test('status: one in-flight refresh, 2000 ms TTL, then exactly one expiry refresh', async () => {
  const values = fixture();
  const pending = new Map();
  const calls = [];
  let now = 0;
  const service = createCovertStatusService({
    read: (route) => {
      calls.push(route);
      return new Promise((resolve) => pending.set(route, () => resolve(values[route])));
    },
    configuredFacade: () => 'http://127.0.0.1:4780', configuredUi: () => 'http://127.0.0.1:4174',
    resetSession: () => {}, now: () => now,
  });
  const first = service.getStatus();
  const shared = service.getStatus();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(calls.length, 4);
  for (const resolve of pending.values()) resolve();
  const expected = await first;
  assert.deepEqual(await shared, expected);
  now = 1_999;
  assert.deepEqual(await service.getStatus(), expected);
  assert.equal(calls.length, 4);
  now = 2_000;
  const expired = service.getStatus();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(calls.length, 8);
  for (const resolve of pending.values()) resolve();
  await expired;
});

test('status: authentication refusal clears the session and never retries approval', async () => {
  const denied = Object.assign(new Error('private authorization value'), { code: 'FORBIDDEN' });
  const h = harness({ '/api/health': denied, '/api/workspace': denied, '/api/git/status': denied, '/api/lsp/status': denied });
  const value = await h.service.getStatus();
  assert.equal(value.available, false);
  assert.equal(value.reason, 'COVERT_AUTHENTICATION_REFUSED');
  assert.equal(h.resets(), 1);
  assert.equal(h.calls.length, 4);
  assert.equal(JSON.stringify(value).includes('private'), false);
});

test('status: invalid configuration is an honest bounded UNAVAILABLE result', async () => {
  let reads = 0;
  const service = createCovertStatusService({
    read: async () => { reads += 1; },
    configuredFacade: () => { throw Object.assign(new Error('secret configuration'), { code: 'COVERT_CONFIG_INVALID' }); },
    configuredUi: () => 'http://127.0.0.1:4174', resetSession: () => {}, now: () => 0,
  });
  const value = await service.getStatus();
  assert.equal(reads, 0);
  assert.equal(value.available, false);
  assert.equal(value.reason, 'COVERT_CONFIG_INVALID');
  assert.equal(value.facade, null);
  assert.equal(value.ui, null);
  assert.equal(JSON.stringify(value).includes('secret'), false);
});
