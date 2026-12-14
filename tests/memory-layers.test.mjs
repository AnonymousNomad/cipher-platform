// The memory layers, declared as context sources.
//
// The live Cipher home is never touched: this builds a temporary home with the
// same shape.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const { ContextContract } = await import('../src/harness/context.mjs');
const {
  declareMemoryLayers,
  memoryLayerFetchers,
  DEFAULT_MEMORY_LAYERS,
  ABSENT_MEMORY_LAYERS,
} = await import('../src/harness/memory-layers.mjs');

const dirs = [];
function homeWith({ working = true, session = true, journal = true } = {}) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-memory-layers-'));
  dirs.push(home);
  if (working) {
    fs.mkdirSync(path.join(home, 'memory'), { recursive: true });
    fs.writeFileSync(path.join(home, 'memory', 'working.jsonl'),
      JSON.stringify({ at: '2026-12-01T10:00:00Z', text: 'the build is red on main' }) + '\n'
      + JSON.stringify({ at: '2026-12-02T10:00:00Z', text: 'the build is green again' }) + '\n', 'utf8');
  }
  if (session) {
    fs.mkdirSync(path.join(home, 'state'), { recursive: true });
    fs.writeFileSync(path.join(home, 'state', 'chat-session.jsonl'),
      JSON.stringify({ ts: '2026-12-03T09:00:00Z', text: 'operator asked about the gate' }) + '\n', 'utf8');
  }
  if (journal) {
    fs.mkdirSync(path.join(home, 'journal'), { recursive: true });
    fs.writeFileSync(path.join(home, 'journal', '2026-12-04.jsonl'),
      JSON.stringify({ at: '2026-12-04T08:00:00Z', text: 'a journal line' }) + '\n', 'utf8');
  }
  return home;
}
process.on('exit', () => { for (const d of dirs) { try { fs.rmSync(d, { recursive: true, force: true }); } catch { /* best effort */ } } });

const GRANT = { approved_by: 'operator', expires_at: null };

test('the layers that exist are declared, and each carries its grant', () => {
  const home = homeWith();
  const contract = new ContextContract();
  const result = declareMemoryLayers(contract, { home, grant: GRANT });

  assert.equal(result.declared.length, 3);
  assert.deepEqual(result.declared.map((d) => d.id), ['memory.working', 'memory.session', 'memory.episodic']);
  const source = contract.sources.get('memory.working');
  assert.equal(source.kind, 'memory-working');
  assert.equal(source.grant.approved_by, 'operator');
});

test('a layer with no source on this machine is reported absent, never declared as empty', () => {
  const home = homeWith({ journal: false });
  const contract = new ContextContract();
  const result = declareMemoryLayers(contract, { home, grant: GRANT });

  assert.equal(result.declared.length, 2);
  assert.equal(result.absent.length, 1);
  assert.equal(result.absent[0].id, 'memory.episodic');
  assert.equal(result.absent[0].reason, 'NO_SOURCE_ON_THIS_MACHINE');
  assert.equal(contract.sources.has('memory.episodic'), false);
});

test('the semantic layer is named as undeclared rather than invented', () => {
  const contract = new ContextContract();
  const result = declareMemoryLayers(contract, { home: homeWith(), grant: GRANT });
  assert.deepEqual(result.undeclared_by_design, ABSENT_MEMORY_LAYERS);
  assert.equal(contract.sources.has('memory.semantic'), false);
});

test('a layer without an approved grant is refused', () => {
  const contract = new ContextContract();
  assert.throws(() => declareMemoryLayers(contract, { home: homeWith(), grant: null }), /MEMORY_GRANT_REQUIRED/);
  assert.throws(() => declareMemoryLayers(contract, { home: homeWith(), grant: { expires_at: null } }), /MEMORY_GRANT_REQUIRED/);
  assert.equal(contract.sources.size, 0);
});

test('a recalled entry carries its date, its source and its evidence hash', async () => {
  const home = homeWith();
  const contract = new ContextContract();
  declareMemoryLayers(contract, { home, grant: GRANT });

  const projection = await contract.project({ fetchers: memoryLayerFetchers({ limit: 10 }) });
  const working = projection.sources.find((s) => s.id === 'memory.working');
  assert.ok(working.payload.ok);
  assert.equal(working.payload.entry_count, 2);

  const entry = working.payload.entries[0];
  assert.equal(entry.at, '2026-12-01T10:00:00Z');
  assert.equal(entry.source, path.join(home, 'memory', 'working.jsonl'));
  assert.match(entry.sha256, /^[a-f0-9]{64}$/);
  assert.equal(entry.text, 'the build is red on main');
});

test('a revoked layer leaves the next projection, and the removal is recorded', async () => {
  const home = homeWith();
  const contract = new ContextContract();
  declareMemoryLayers(contract, { home, grant: GRANT });
  contract.revoke('memory.working', { by: 'operator' });

  const projection = await contract.project({ fetchers: memoryLayerFetchers() });
  assert.equal(projection.sources.some((s) => s.id === 'memory.working'), false);
  assert.ok(projection.omitted.some((o) => o.id === 'memory.working' && o.reason === 'REVOKED'));
  assert.ok(contract.receipts().some((r) => r.kind === 'REVOKED' && r.id === 'memory.working'));
});

test('the projection is bounded, and says so', async () => {
  const home = homeWith();
  const contract = new ContextContract();
  declareMemoryLayers(contract, { home, grant: GRANT });
  const projection = await contract.project({ fetchers: memoryLayerFetchers({ limit: 1 }) });
  const working = projection.sources.find((s) => s.id === 'memory.working');
  assert.equal(working.payload.entry_count, 1);
  assert.equal(working.payload.truncated, true);
});
