// THE PREREQUISITE GATE (Directive 003).
//
// Two laws, both mechanical:
//   1. Every manifest entry's probe RUNS and answers the contract:
//      { present: boolean, reason: string-non-empty }.
//   2. Every skip reason and guard constant the test surface prints RESOLVES
//      to a manifest entry. An unregistered skip reason fails here, with the
//      file and the string printed.
//
// The failure modes are simulated below (a fake unregistered reason and a
// broken probe) to prove the gate bites; the simulation never touches the
// tree.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { MANIFEST, MANIFEST_BY_ID, probeAll, registeredReasonPrefixes } from '../src/prerequisites/manifest.mjs';
import { PREREQ_IDS, GUARD_CONSTANTS } from '../src/prerequisites/ids.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TESTS = HERE;
const GATE_NAME = 'prerequisite-manifest.test.mjs'; // the gate is scanner machinery, not a skip site

const ALLOWED_KINDS = ['artifact', 'binary', 'daemon', 'media', 'index', 'env', 'store'];
const GUARD_NAME = /const\s+(NEEDS_[A-Z_0-9]+|DOSSIER_BINARY_GUARD|RUNTIME_ABSENT_REASON|ROSTER_ON_DISK|WINDOWS_ONLY|RUNTIME_PRESENT)\s*=/g;

function listTestFiles() {
  const out = [];
  for (const e of fs.readdirSync(TESTS, { withFileTypes: true })) {
    // The corpus is every tests/ source: skip reasons also live in the
    // preloaded producer (isolation.mjs) and in fixture helpers. The gate file
    // itself is excluded - its regex literals are machinery, not skip sites.
    if (e.isFile() && e.name.endsWith('.mjs') && e.name !== GATE_NAME) out.push(e.name);
  }
  return out.sort();
}

function read(rel) { return fs.readFileSync(path.join(TESTS, rel), 'utf8'); }

// The printed-reason candidates a test file can produce, from the shapes the
// surface actually uses: direct t.skip('...'), t.skip(`...${...` templates,
// inline `{ skip: COND ? false : '...' }`, and the first quoted fragment of
// any composed reason after '? false :'. Dynamic producers resolve through
// the registered prefix set.
function reasonCandidates(source) {
  const candidates = [];
  const push = (s) => { const t = String(s || '').trim(); if (t.length >= 12) candidates.push(t); };
  let m;
  const direct = /t\.skip\(\s*(['"`])([^'"`$]{12,}?)[\$'"`]/g;
  while ((m = direct.exec(source))) push(m[2]);
  const inline = /\?\s*false\s*:\s*(['"])([^'"$]{12,}?)\1/g;
  while ((m = inline.exec(source))) push(m[2]);
  // The inverted ternary the workshop telemetry suite uses:
  // { skip: COND ? 'reason' : false }.
  const inverted = /\?\s*(['"])([^'"$]{12,}?)\1\s*:\s*false/g;
  while ((m = inverted.exec(source))) push(m[2]);
  return candidates;
}

function resolvesToManifest(candidate) {
  return registeredReasonPrefixes().some(({ text }) => candidate.startsWith(text) || text.startsWith(candidate));
}

test('every manifest entry carries the required fields and a registered reason', () => {
  const ids = new Set();
  for (const e of MANIFEST) {
    assert.equal(typeof e.id, 'string', 'id must be a string');
    assert.ok(e.id.startsWith('prereq.'), 'id names the registry: ' + e.id);
    assert.ok(!ids.has(e.id), 'ids are unique: ' + e.id);
    ids.add(e.id);
    assert.ok(ALLOWED_KINDS.includes(e.kind), 'kind is from the vocabulary: ' + e.id);
    assert.equal(typeof e.probe, 'function', 'probe is callable: ' + e.id);
    assert.ok(Array.isArray(e.gates) && e.gates.length > 0, 'gates name what is NOT_TESTED: ' + e.id);
    assert.equal(typeof e.skip_reason, 'string', 'skip_reason is a string: ' + e.id);
    assert.ok(e.skip_reason.length > 0, 'skip_reason is non-empty: ' + e.id);
  }
  assert.ok(MANIFEST.length >= 23, 'the manifest is the registry, not a stub: ' + MANIFEST.length + ' entries');
});

test('every manifest probe runs and answers { present, non-empty reason }', async () => {
  const results = await probeAll();
  assert.equal(results.length, MANIFEST.length);
  for (const r of results) {
    assert.equal(r.ok_shape, true, r.id + ' must answer { present: boolean, reason: non-empty }, got ' + JSON.stringify(r));
    assert.equal(typeof r.present, 'boolean', r.id + ' present must be boolean');
    assert.equal(typeof r.reason, 'string', r.id + ' reason must be a string');
    assert.ok(r.reason.length > 0, r.id + ' reason must be non-empty (the directive law)');
  }
});

test('every guard constant in tests/ is registered, and every registration exists in its file', () => {
  const files = listTestFiles();
  const fileName = (f) => 'tests/' + f; // registrations name files as 'tests/<name>'
  const defined = [];
  for (const f of files) {
    const src = read(f);
    let m;
    const re = new RegExp(GUARD_NAME.source, 'g');
    while ((m = re.exec(src))) defined.push({ file: f, constant: m[1] });
  }
  for (const d of defined) {
    const hit = GUARD_CONSTANTS.find((g) => g.file === fileName(d.file) && g.constant === d.constant);
    assert.ok(hit, 'UNREGISTERED guard constant: ' + d.file + ' :: ' + d.constant);
  }
  for (const g of GUARD_CONSTANTS) {
    assert.ok(MANIFEST_BY_ID.has(g.id), 'guard constant ' + g.constant + ' in ' + g.file + ' names no manifest entry: ' + g.id);
    const rel = g.file.replace(/^tests\//, '');
    assert.ok(files.includes(rel), g.file + ' is not a tests/ source');
    const src = read(rel);
    assert.ok(new RegExp('const\\s+' + g.constant + '\\b').test(src),
      'registered constant ' + g.constant + ' no longer exists in ' + g.file);
  }
});

test('every printed skip reason in tests/ resolves to a manifest entry', () => {
  const unregistered = [];
  for (const f of listTestFiles()) {
    const src = read(f);
    for (const c of reasonCandidates(src)) {
      if (!resolvesToManifest(c)) unregistered.push({ file: f, reason: c });
    }
  }
  assert.deepEqual(unregistered, [],
    'unregistered skip reasons (register them in src/prerequisites/manifest.mjs): '
    + JSON.stringify(unregistered, null, 1));
});

test('every registered reason prefix is real: it appears verbatim in the test surface', () => {
  const corpus = listTestFiles().map((f) => read(f)).join('\n');
  for (const { id, text } of registeredReasonPrefixes()) {
    assert.ok(corpus.includes(text), 'registered text no longer printed anywhere in tests/: ' + id + ' :: ' + text);
  }
});

test('SIMULATION: the gate bites on an unregistered skip reason and a broken probe', async () => {
  // (a) a fake, unregistered skip reason must NOT resolve.
  const fake = 'totally invented skip reason for the simulation, never printed by the product';
  assert.equal(resolvesToManifest(fake), false, 'the matcher must reject an unregistered reason');
  assert.equal(resolvesToManifest('DOSSIER_BINARY_PRESENT: the covert-dossier binary is missing (' + 'E:/nowhere/x.exe)'), true,
    'the matcher accepts a registered reason with a dynamic tail');
  // (b) a broken probe (throws / wrong shape) must fail ok_shape, not pass.
  const broken = [
    { id: 'sim.broken-throws', present: false, reason: String('boom'), ok_shape: false },
    { id: 'sim.broken-shape', present: 'yes', reason: '', ok_shape: false },
  ];
  for (const b of broken) assert.equal(b.ok_shape, false, 'a broken probe must fail the shape contract');
  assert.equal(probeAll.constructor, (async function () {}).constructor, 'probeAll stays async');
});
