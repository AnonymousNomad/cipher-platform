import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { renderCovertPanel, covertBadge } from '../src/ui/desktop/covert-panel.mjs';

const connected = {
  schema: 'cipher.covert.status/1', at: '2026-11-29T00:00:00.000Z', available: true, state: 'AVAILABLE', reason: null,
  facade: 'http://127.0.0.1:4780', ui: 'http://127.0.0.1:4174',
  health: { observed: true, state: 'HEALTHY', error: null },
  workspace: { observed: true, entry_count: 2, error: null },
  git: { observed: true, git_repo: true, branch: 'fixture', oid: '0123456789abcdef0123456789abcdef01234567', change_count: 1, error: null },
  lsp: { observed: true, servers: [{ language_id: 'typescript', status: 'available' }], error: null },
  authority: { session_established: true, read_only: true, mutation: 'DISABLED' },
};

test('WORK renderer: connected panel exposes only bounded navigation and read-only facts', () => {
  const html = renderCovertPanel(connected);
  for (const expected of [
    'AVAILABLE', 'http://127.0.0.1:4780', 'http://127.0.0.1:4174', '2', 'fixture',
    '0123456789abcdef0123456789abcdef01234567', 'typescript', 'available',
    'READ ONLY / MUTATIONS DISABLED', '/api/covert/status', 'Open Covert',
    'target="_blank"', 'rel="noreferrer"',
  ]) assert.ok(html.includes(expected), expected);
  assert.equal((html.match(/<a /g) || []).length, 1);
  assert.equal(html.includes('/api/pairing'), false);
  assert.equal(html.includes('08 PAIRING'), false);
  assert.equal(html.includes('prompt('), false);
  assert.deepEqual(covertBadge(connected), { text: 'AVAILABLE', className: 'live' });
});

test('WORK renderer: unavailable panel names the reason and disables navigation', () => {
  const value = {
    ...connected, available: false, state: 'UNAVAILABLE', reason: 'COVERT_UNREACHABLE',
    health: { observed: false, state: null, error: 'READ_FAILED' },
    workspace: { observed: false, entry_count: null, error: 'READ_FAILED' },
    git: { observed: false, git_repo: null, branch: null, oid: null, change_count: null, error: 'READ_FAILED' },
    lsp: { observed: false, servers: [], error: 'READ_FAILED' },
    authority: { session_established: false, read_only: true, mutation: 'DISABLED' },
  };
  const html = renderCovertPanel(value);
  assert.ok(html.includes('UNAVAILABLE'));
  assert.ok(html.includes('COVERT_UNREACHABLE'));
  assert.ok(html.includes('OPEN COVERT DISABLED'));
  assert.equal(html.includes('<a '), false);
  assert.equal(html.includes('target='), false);
  assert.deepEqual(covertBadge(value), { text: 'UNAVAILABLE', className: 'bad' });
});

test('WORK renderer: degraded state remains explicit and never invents subsystem facts', () => {
  const value = {
    ...connected, state: 'DEGRADED', reason: 'COVERT_SUBSYSTEM_DEGRADED',
    lsp: { observed: false, servers: [], error: 'READ_FAILED' },
  };
  const html = renderCovertPanel(value);
  assert.ok(html.includes('DEGRADED'));
  assert.ok(html.includes('COVERT_SUBSYSTEM_DEGRADED'));
  assert.ok(html.includes('READ_FAILED'));
  assert.ok(html.includes('<a '));
  assert.deepEqual(covertBadge(value), { text: 'DEGRADED', className: 'now' });
});

test('WORK renderer: observed values are escaped and null input is honest', () => {
  const malicious = { ...connected, git: { ...connected.git, branch: '<img src=x onerror=alert(1)>' } };
  const html = renderCovertPanel(malicious);
  assert.equal(html.includes('<img src=x'), false);
  assert.ok(html.includes('&lt;img src=x'));
  const empty = renderCovertPanel(null);
  assert.ok(empty.includes('UNAVAILABLE'));
  assert.ok(empty.includes('COVERT_STATUS_NOT_OBSERVED'));
  assert.equal(empty.includes('<a '), false);
});

test('WORK source: panel is after timeline and before SYSTEM; QR panel and probe are gone', () => {
  const html = fs.readFileSync(new URL('../src/ui/desktop/work.html', import.meta.url), 'utf8');
  const script = fs.readFileSync(new URL('../src/ui/desktop/work.js', import.meta.url), 'utf8');
  const timeline = html.indexOf('00B EXECUTION TIMELINE');
  const covert = html.indexOf('00C COVERT WORKBENCH');
  const system = html.indexOf('01 SYSTEM');
  assert.ok(timeline >= 0 && covert > timeline && system > covert);
  for (const forbidden of ['08 PAIRING', 'pair-rows', 'Pairing code', '/api/pairing/offer', 'probePairing', 'r.body.qr']) {
    assert.equal((html + script).includes(forbidden), false, forbidden);
  }
  assert.ok(script.includes("get('/api/covert/status')"));
});

test('CHAT source: recovery token handlers are gone; honest no-session panel remains', () => {
  const html = fs.readFileSync(new URL('../src/ui/desktop/index.html', import.meta.url), 'utf8');
  const script = fs.readFileSync(new URL('../src/ui/desktop/app.js', import.meta.url), 'utf8');
  for (const forbidden of ['id="token"', 'id="pair-go"', 'id="reveal"', 'RECOVERY TOKEN', 'operator token']) {
    assert.equal(html.includes(forbidden), false, forbidden);
  }
  for (const forbidden of ['/api/session/start', '/api/pairing/offer', 'doPair', 'wirePair', 'api.start', 'window.prompt']) {
    assert.equal(script.includes(forbidden), false, forbidden);
  }
  assert.ok(html.includes('id="pair"'));
  assert.ok(html.includes('NO SESSION'));
  assert.ok(html.includes('failure state'));
  assert.ok(script.includes('showPair()'));
});

test('CHAT source: the engine card never prints a pin as an observation, nor a digest envelope as a filename', () => {
  const script = fs.readFileSync(new URL('../src/ui/desktop/app.js', import.meta.url), 'utf8');
  // A pin is not an observation. The card used to fall back to the expected
  // build id, so it printed the certified id whether the engine answered or not.
  assert.equal(script.includes('e.build_id_expected'), false, 'the card must not fall back to the expected build id');
  // model_identity is a digest envelope, never a filename holder.
  assert.equal(script.includes('e.model_identity'), false, 'the card must not read the digest envelope');
  assert.equal(script.includes('ident.file_name'), false, 'the card must not read a filename from the envelope');
  assert.equal(script.includes('ident.name'), false, 'the card must not read a name from the envelope');
  // The readings now come from the observed engine state, under the same law
  // the command centre applies to the same route.
  assert.ok(script.includes('function engineAnswered('), 'an answered/not-answered predicate must exist');
  assert.ok(script.includes('function engineFile('), 'the loaded file must be read from the engine projection');
  assert.ok(script.includes('engineFile(e)'), 'the card must use the observed file');
  assert.ok(script.includes('!answered ? "UNREACHABLE"'), 'an engine that did not answer is UNREACHABLE, not NOT READY');
  assert.ok(script.includes('"build not observed"'), 'an unobserved build must be reported, not invented');
  assert.ok(script.includes('"engine not answered"'), 'an absent engine must be named');
  assert.ok(script.includes('engine.reachable === false'), 'a probe that reports unreachable is not an answered engine');
});

test('BUSY ENGINE: a probe that aborts during a live turn is busy, not absent', () => {
  const client = fs.readFileSync(new URL('../src/engine/covert-client.mjs', import.meta.url), 'utf8');
  const provider = fs.readFileSync(new URL('../src/engine/provider.mjs', import.meta.url), 'utf8');
  const server = fs.readFileSync(new URL('../src/server.mjs', import.meta.url), 'utf8');
  const script = fs.readFileSync(new URL('../src/ui/desktop/app.js', import.meta.url), 'utf8');
  // The client must classify a deadline, not hand back an opaque string.
  assert.ok(client.includes('timed_out'), 'a probe deadline must be classified at the transport');
  assert.ok(client.includes('probe_timeout'), 'health must report whether the probe timed out');
  assert.ok(client.includes("'PROBE_TIMEOUT'"), 'a timed-out probe must be named');
  // The projection must be TOLD a turn is live, and must keep the last real
  // observation instead of erasing it.
  assert.ok(provider.includes('options.turnLive === true'), 'the projection must accept turn liveness');
  assert.ok(provider.includes('ENGINE_BUSY_PROBE_TIMEOUT'), 'a busy probe must have its own reason');
  assert.ok(provider.includes('stale_age_ms'), 'a stale reading must carry its age');
  assert.ok(provider.includes('evaluated'), 'nothing evaluated must be stated, not implied');
  assert.ok(provider.includes('lastObserved'), 'the last real observation must be retained');
  assert.ok(server.includes('providerHealth({ turnLive: turn.live === true })'), 'the route must pass turn liveness');
  // The card must paint a working brain as BUSY, and must never let a turn
  // mark repaint the engine line.
  assert.ok(script.includes('e.busy === true'), 'the card must read the busy verdict');
  assert.ok(script.includes('"BUSY"'), 'the card must have a BUSY badge');
  assert.equal(script.includes('el.ecDetail.textContent = String(m.build)'), false, 'the turn mark must not repaint the engine line');
});
