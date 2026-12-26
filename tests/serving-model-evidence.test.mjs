// Is the model that is ACTUALLY serving described by measured evidence?
//
// Unmeasured is a legal state. It must never be a silent one.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-serving-evidence-'));
process.env.CIPHER_HOME = home;

import { buildQualifiedStore } from './fixtures/qualification.mjs';

const BINARY = process.env.CIPHER_DOSSIER_BIN || 'E:/covert-engine/target/debug/covert-dossier.exe';

  // NAMED PREREQUISITE GUARD - operator decision 2026-12-26 (DIRECTIVE 001 closure).
// This suite used to THROW when the covert-dossier binary was absent: fail-closed
// by design. The operator replaced that stance for CI with a named skip - the
// tests are NOT weakened: with the binary present everything runs exactly as
// before; without it, every test below skips and prints this reason. The
// build-in-CI decision (publish / vendor / prebuilt artifact) is parked.
const DOSSIER_BINARY_PRESENT = fs.existsSync(BINARY);
const DOSSIER_BINARY_GUARD = DOSSIER_BINARY_PRESENT
  ? false
  : 'DOSSIER_BINARY_PRESENT: the covert-dossier binary is missing (' + BINARY + '); build crates/covert-dossier or set CIPHER_DOSSIER_BIN. The dossier read-path suite is NOT_TESTED without it';

const { describeServingModel, DOSSIER_STATUS } = await import('../src/harness/dossier.mjs');
const { createServer } = await import('../src/server.mjs');

// The fixture report's model_sha256, which becomes the revision's artifact digest.
const ARTIFACT_SHA = 'a'.repeat(64);

const dirs = [];
function tmp() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-serving-store-'));
  dirs.push(d);
  return d;
}
process.on('exit', () => {
  for (const d of dirs) { try { fs.rmSync(d, { recursive: true, force: true }); } catch { /* best effort */ } }
  try { fs.rmSync(home, { recursive: true, force: true }); } catch { /* best effort */ }
});

test('with no dossier configured the serving model is unmeasured, and says so', { skip: DOSSIER_BINARY_GUARD }, async () => {
  const d = await describeServingModel({ observedModelSha256: ARTIFACT_SHA });
  assert.equal(d.status, DOSSIER_STATUS.NOT_MEASURED);
  assert.equal(d.matches_serving_model, false);
});

test('the serving model IS the one the dossier describes', { skip: DOSSIER_BINARY_GUARD }, async () => {
  const q = buildQualifiedStore({ binary: BINARY, dir: tmp() });
  const d = await describeServingModel({ binary: BINARY, store: q.store, observedModelSha256: ARTIFACT_SHA, observedEnvKey: q.envKey });
  assert.equal(d.status, DOSSIER_STATUS.MEASURED);
  assert.equal(d.matches_serving_model, true);
  assert.equal(d.reason, null);
  assert.equal(d.revision.artifact_sha256, ARTIFACT_SHA);
});

test('a dossier describing a DIFFERENT artifact does not vouch for the serving model', { skip: DOSSIER_BINARY_GUARD }, async () => {
  const q = buildQualifiedStore({ binary: BINARY, dir: tmp() });
  const d = await describeServingModel({ binary: BINARY, store: q.store, observedModelSha256: 'f'.repeat(64) });
  assert.equal(d.status, DOSSIER_STATUS.MEASURED);
  assert.equal(d.matches_serving_model, false, 'evidence about another model is not evidence about this one');
  assert.equal(d.reason, 'DOSSIER_DESCRIBES_A_DIFFERENT_ARTIFACT');
});

test('an unobserved serving digest is never read as a match', { skip: DOSSIER_BINARY_GUARD }, async () => {
  const q = buildQualifiedStore({ binary: BINARY, dir: tmp() });
  const d = await describeServingModel({ binary: BINARY, store: q.store, observedModelSha256: null });
  assert.equal(d.matches_serving_model, false);
  assert.equal(d.reason, 'SERVING_MODEL_DIGEST_NOT_OBSERVED');
});

test('the same artifact at a different environment does not match', { skip: DOSSIER_BINARY_GUARD }, async () => {
  const q = buildQualifiedStore({ binary: BINARY, dir: tmp() });
  const d = await describeServingModel({
    binary: BINARY, store: q.store, observedModelSha256: ARTIFACT_SHA, observedEnvKey: 'c'.repeat(64),
  });
  assert.equal(d.status, DOSSIER_STATUS.MEASURED);
  assert.equal(d.matches_serving_model, false);
  assert.equal(d.reason, 'DOSSIER_DESCRIBES_A_DIFFERENT_ENVIRONMENT');
});

test('an unobserved environment cannot be inferred from the dossier', { skip: DOSSIER_BINARY_GUARD }, async () => {
  const q = buildQualifiedStore({ binary: BINARY, dir: tmp() });
  const d = await describeServingModel({ binary: BINARY, store: q.store, observedModelSha256: ARTIFACT_SHA });
  assert.equal(d.matches_serving_model, false);
  assert.equal(d.reason, 'SERVING_MODEL_ENVIRONMENT_NOT_OBSERVED');
});

test('serving-cache entries cannot cross an environment boundary', { skip: DOSSIER_BINARY_GUARD }, async () => {
  const q = buildQualifiedStore({ binary: BINARY, dir: tmp() });
  const options = { binary: BINARY, store: q.store, observedModelSha256: ARTIFACT_SHA };
  const first = await describeServingModel({ ...options, observedEnvKey: q.envKey, now: 1000 });
  const second = await describeServingModel({ ...options, observedEnvKey: 'c'.repeat(64), now: 2000 });
  assert.equal(first.matches_serving_model, true);
  assert.equal(second.matches_serving_model, false);
  assert.equal(second.reason, 'DOSSIER_DESCRIBES_A_DIFFERENT_ENVIRONMENT');
});

test('a tampered dossier refuses to vouch for anything', { skip: DOSSIER_BINARY_GUARD }, async () => {
  const q = buildQualifiedStore({ binary: BINARY, dir: tmp() });
  const revisions = path.join(q.store, 'revisions');
  const files = fs.readdirSync(revisions).filter((f) => f.endsWith('.json'));
  const target = path.join(revisions, files[0]);
  const rev = JSON.parse(fs.readFileSync(target, 'utf8'));
  rev.env_key = 'c'.repeat(64);
  fs.writeFileSync(target, JSON.stringify(rev, null, 2));

  const d = await describeServingModel({ binary: BINARY, store: q.store, observedModelSha256: ARTIFACT_SHA });
  assert.equal(d.status, DOSSIER_STATUS.REFUSED);
  assert.equal(d.matches_serving_model, false);
});

function rawGet(base, route, headers = {}) {
  const url = new URL(route, base);
  return new Promise((resolve, reject) => {
    const req = http.request({ host: url.hostname, port: url.port, path: url.pathname + url.search, method: 'GET', headers }, (res) => {
      res.resume();
      resolve({ status: res.statusCode, headers: { ...res.headers } });
    });
    req.on('error', reject);
    req.end();
  });
}

test('a chat turn states whether the model that answered has evidence', { skip: DOSSIER_BINARY_GUARD }, async () => {
  // A bearer principal is used deliberately: a cookie principal would need a
  // CSRF token on a POST, and this test is about the evidence marker.
  const server = createServer();
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  try {
    const base = 'http://127.0.0.1:' + server.address().port;
    const token = fs.readFileSync(path.join(home, 'state', 'http-auth', 'operator.token'), 'utf8').trim();
    const r = await fetch(base + '/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ message: 'Say one word.' }),
    });
    assert.equal(r.status, 200);
    const body = await r.json();
    assert.ok(body.evidence, 'the turn carries the evidence verdict of the model that answered');
    assert.equal(body.evidence.status, 'NOT_MEASURED');
    assert.equal(body.evidence.matches_serving_model, false);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('/api/engine carries the dossier verdict for the model that is serving', { skip: DOSSIER_BINARY_GUARD }, async () => {
  const access = new (await import('../src/http-access.mjs')).HttpAccess();
  const server = createServer({ access });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  try {
    const base = 'http://127.0.0.1:' + server.address().port;
    const doc = await rawGet(base, '/desktop/index.html', {
      'sec-fetch-dest': 'document',
      'sec-fetch-mode': 'navigate',
      'sec-fetch-site': 'same-origin',
    });
    const cookie = String(doc.headers['set-cookie']).split(';')[0];
    const r = await fetch(base + '/api/engine', { headers: { cookie } });
    assert.equal(r.status, 200);
    const body = await r.json();
    assert.ok(body.dossier, 'the engine route states whether its model has evidence behind it');
    assert.equal(body.dossier.status, 'NOT_MEASURED');
    assert.equal(body.dossier.matches_serving_model, false);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
