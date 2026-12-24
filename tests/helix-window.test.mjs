// MEMORY HELIX WORKING WINDOW - 30-day recall, honest status, declared semantic layer.
//
// Uses a temporary CIPHER_HOME set before any Cipher module is imported, so the
// live operator home (and its sidecar) is never read or written by this test.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const TMP_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-helix-window-'));
process.env.CIPHER_HOME = TMP_HOME;

const helix = await import('../src/memory/helix-adapter.mjs');
const layers = await import('../src/harness/memory-layers.mjs');
const { ContextContract } = await import('../src/harness/context.mjs');

const DAY = 86400000;
const HELIX_DIR = path.join(TMP_HOME, 'memory', 'helix');
const EVENTS = path.join(HELIX_DIR, 'events.jsonl');
const dirs = [TMP_HOME];

process.on('exit', () => {
  delete process.env.CIPHER_HELIX_WINDOW_DAYS;
  for (const d of dirs) {
    try { fs.rmSync(d, { recursive: true, force: true }); } catch { /* best effort */ }
  }
});

function helixEvent({ id, ts, subject, payload, kind = 'decision', namespace = 'project', verified = false }) {
  return {
    format: 'covert-helix-event/1',
    id,
    memory_id: `mem-${id}`,
    timestamp_ms: ts,
    namespace,
    session_id: '',
    project_id: '',
    task_id: '',
    subject,
    kind,
    payload,
    provenance: { source: 'test', timestamp_ms: ts, revision: '', evidence: '', verified },
    confidence: 0.5,
    verified,
  };
}

const NOW = Date.now();
const INSIDE_TS = NOW - 2 * DAY;
const OUTSIDE_TS = NOW - 45 * DAY;
fs.mkdirSync(HELIX_DIR, { recursive: true });
fs.writeFileSync(EVENTS, [
  helixEvent({ id: 1, ts: OUTSIDE_TS, subject: 'older-gate-note', payload: 'stalewindowtoken the gate was red a long time ago' }),
  helixEvent({ id: 2, ts: INSIDE_TS, subject: 'recent-gate-note', payload: 'freshwindowtoken the gate is green this week' }),
].map((e) => JSON.stringify(e)).join('\n') + '\n', 'utf8');

test('an event inside the 30-day window is recalled by default', () => {
  const result = helix.recall('freshwindowtoken', { k: 10, now: NOW });
  assert.equal(result.window.days, 30);
  assert.equal(result.window.include_expired, false);
  assert.equal(result.selected.length, 1);
  assert.ok(result.selected[0].text.includes('freshwindowtoken'));
  assert.equal(result.selected[0].id, 2);
});

test('an event outside the window is withheld from default recall, not deleted', () => {
  const before = fs.readFileSync(EVENTS, 'utf8').split('\n').filter(Boolean).length;
  const result = helix.recall('stalewindowtoken', { k: 10, now: NOW });
  assert.equal(result.hits, 0);
  assert.equal(result.selected.length, 0);
  const after = fs.readFileSync(EVENTS, 'utf8').split('\n').filter(Boolean).length;
  assert.equal(after, before, 'recall must never delete events from events.jsonl');
});

test('includeExpired and windowDays let a caller ask for older material explicitly', () => {
  const expired = helix.recall('stalewindowtoken', { k: 10, now: NOW, includeExpired: true });
  assert.equal(expired.window.include_expired, true);
  assert.equal(expired.selected.length, 1);
  assert.ok(expired.selected[0].text.includes('stalewindowtoken'));

  const wider = helix.recall('stalewindowtoken', { k: 10, now: NOW, windowDays: 60 });
  assert.equal(wider.window.days, 60);
  assert.equal(wider.window.source, 'explicit');
  assert.equal(wider.selected.length, 1);

  const narrower = helix.recall('freshwindowtoken', { k: 10, now: NOW, windowDays: 1 });
  assert.equal(narrower.window.days, 1);
  assert.equal(narrower.selected.length, 0);
});

test('CIPHER_HELIX_WINDOW_DAYS overrides the default window', () => {
  const previous = process.env.CIPHER_HELIX_WINDOW_DAYS;
  process.env.CIPHER_HELIX_WINDOW_DAYS = '1';
  try {
    const result = helix.recall('freshwindowtoken', { k: 10, now: NOW });
    assert.equal(result.window.days, 1);
    assert.equal(result.window.source, 'env');
    assert.equal(result.selected.length, 0);
  } finally {
    if (previous === undefined) delete process.env.CIPHER_HELIX_WINDOW_DAYS;
    else process.env.CIPHER_HELIX_WINDOW_DAYS = previous;
  }
});

test('status() reports the window, in/out counts and oldest/newest timestamps', () => {
  const s = helix.status({ now: NOW });
  assert.equal(s.window.days, 30);
  assert.equal(s.window.in_window, 1);
  assert.equal(s.window.outside_window, 1);
  assert.equal(s.window.oldest_timestamp_ms, OUTSIDE_TS);
  assert.equal(s.window.newest_timestamp_ms, INSIDE_TS);
  assert.equal(s.window.oldest_at, new Date(OUTSIDE_TS).toISOString());
  assert.equal(s.window.newest_at, new Date(INSIDE_TS).toISOString());
  assert.equal(s.window.in_window_oldest_timestamp_ms, INSIDE_TS);
  assert.equal(s.window.in_window_newest_timestamp_ms, INSIDE_TS);
  assert.equal(s.events, 2);
  assert.equal(s.mode, 'SIDECAR_MIRROR_NOT_PRIMARY');
  assert.equal(s.path, EVENTS);
});

function tempHome({ withHelix = false, events = [] } = {}) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-helix-layers-'));
  dirs.push(home);
  if (withHelix) {
    const dir = path.join(home, 'memory', 'helix');
    fs.mkdirSync(dir, { recursive: true });
    const body = events.map((e) => JSON.stringify(e)).join('\n');
    fs.writeFileSync(path.join(dir, 'events.jsonl'), body ? body + '\n' : '', 'utf8');
  }
  return home;
}

const GRANT = { approved_by: 'operator', expires_at: null };

test('a missing sidecar leaves the semantic layer absent, never declared empty', () => {
  const home = tempHome();
  const contract = new ContextContract();
  const result = layers.declareMemoryLayers(contract, { home, grant: GRANT });
  assert.equal(result.semantic.declared, false);
  assert.equal(result.semantic.reason, 'NO_SOURCE_ON_THIS_MACHINE');
  assert.ok(result.undeclared_by_design.includes('memory.semantic'));
  assert.equal(contract.sources.has('memory.semantic'), false);
  assert.equal(result.declared.some((d) => d.id === 'memory.semantic'), false);
});

test('an empty or fully out-of-window sidecar leaves the semantic layer absent', () => {
  const emptyHome = tempHome({ withHelix: true, events: [] });
  const emptyContract = new ContextContract();
  const emptyResult = layers.declareMemoryLayers(emptyContract, { home: emptyHome, grant: GRANT });
  assert.equal(emptyResult.semantic.declared, false);
  assert.equal(emptyResult.semantic.reason, 'NO_IN_WINDOW_EVENTS');
  assert.equal(emptyContract.sources.has('memory.semantic'), false);

  const oldHome = tempHome({
    withHelix: true,
    events: [helixEvent({ id: 1, ts: Date.now() - 60 * DAY, subject: 'old', payload: 'expired-token' })],
  });
  const oldContract = new ContextContract();
  const oldResult = layers.declareMemoryLayers(oldContract, { home: oldHome, grant: GRANT });
  assert.equal(oldResult.semantic.declared, false);
  assert.equal(oldResult.semantic.reason, 'NO_IN_WINDOW_EVENTS');
  assert.ok(oldResult.undeclared_by_design.includes('memory.semantic'));
  assert.equal(oldContract.sources.has('memory.semantic'), false);
});

test('a sidecar with in-window events declares the semantic layer with bounded scope', async () => {
  const now = Date.now();
  const events = [1, 2, 3].map((i) => helixEvent({
    id: i,
    ts: now - i * DAY,
    subject: `recent-${i}`,
    payload: `semantic-token-${i}`,
  }));
  const home = tempHome({ withHelix: true, events });
  const contract = new ContextContract();
  const result = layers.declareMemoryLayers(contract, { home, grant: GRANT });

  assert.equal(result.semantic.declared, true);
  assert.equal(result.semantic.events_read, 3);
  assert.equal(result.semantic.max_events, layers.SEMANTIC_SIDECAR_MAX_EVENTS);
  assert.equal(result.semantic.reason, null);
  assert.deepEqual(result.undeclared_by_design, []);
  assert.ok(result.declared.some((d) => d.id === 'memory.semantic'));

  const source = contract.sources.get('memory.semantic');
  assert.ok(source);
  assert.equal(source.kind, 'memory-semantic');
  assert.equal(source.scope.max_events, layers.SEMANTIC_SIDECAR_MAX_EVENTS);
  assert.equal(source.scope.window_days, 30);
  assert.equal(source.grant.approved_by, 'operator');

  const projection = await contract.project({ fetchers: layers.memoryLayerFetchers({ limit: 2 }) });
  const semantic = projection.sources.find((s) => s.id === 'memory.semantic');
  assert.ok(semantic);
  assert.ok(semantic.payload.ok);
  assert.equal(semantic.payload.entry_count, 2);
  assert.equal(semantic.payload.truncated, true);
  const entry = semantic.payload.entries[0];
  assert.match(entry.sha256, /^[a-f0-9]{64}$/);
  assert.equal(entry.source, path.join(home, 'memory', 'helix', 'events.jsonl'));
  assert.ok(entry.at);
  assert.ok(typeof entry.text === 'string' && entry.text.includes('semantic-token-'));
});

