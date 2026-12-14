// THE ENDURANCE INSTRUMENT CONTRACT.
//
// The endurance instrument decides whether the daemon survives load, an aborted
// request, a cancellation and a real restart, so its own rules are held here
// against the REAL shipped script - no copy and no re-implementation.
//
// THE LAWS PINNED BELOW MUST NOT MOVE
//   1. A case can never be PASS without an observation. A case that was not
//      measured is NOT_MEASURED with a reason and can never be hidden.
//   2. A server failure that carries no error code of the product's own is a
//      defect, and a request that never answers inside the cap is a defect.
//      Neither is a pass.
//   3. Any failed case, any surviving child process, any listener left on the
//      instrument's own ports, any external origin, any contact with a
//      production port, or any run failure fails the WHOLE run.
//   4. Memory pressure is OBSERVED. This instrument shares the machine with a
//      live walkthrough and with the operator, so it never allocates to make
//      the machine hurt.
//   5. Importing the instrument must have no side effect at all.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const SCRIPT = path.join(REPO, 'scripts', 'endurance-instrument.mjs');
const SOURCE = fs.readFileSync(SCRIPT, 'utf8');

const before = { home: process.env.CIPHER_HOME, port: process.env.CIPHER_PORT };
const mod = await import(pathToFileURL(SCRIPT).href);

test('the contract reads the shipped instrument, not a copy', () => {
  assert.ok(SOURCE.includes("'../src/server.mjs'"), 'the instrument must start the real daemon module, not a copy or a stub');
  assert.ok(SOURCE.includes('HttpAccess'), 'the instrument must inject its own access with a fixture token');
});

test('importing the instrument changes nothing', () => {
  assert.equal(process.env.CIPHER_HOME, before.home);
  assert.equal(process.env.CIPHER_PORT, before.port);
});

test('the instrument never names the operator profile or the operator token file', () => {
  assert.equal(SOURCE.includes('Grey_'), false, 'the instrument must not reach into the operator profile');
  assert.equal(SOURCE.includes('operator.token'), false, 'the instrument must never read the operator token file');
});

test('the instrument refuses production ports and records external origins', async () => {
  const nodeOrigins = [];
  const externalOrigins = [];
  const productionHits = [];
  const calls = [];
  const guard = mod.makeFetchGuard({
    productionPorts: [8741, 8788],
    realFetch: async (url) => { calls.push(String(url)); return { ok: true }; },
    nodeOrigins, externalOrigins, productionHits,
  });
  await assert.rejects(() => guard('http://127.0.0.1:8741/api/status'), /PRODUCTION_CONTACT_REFUSED/);
  assert.equal(productionHits.length, 1);
  assert.equal(calls.length, 0, 'a refused production call must never reach the network');
  await guard('http://127.0.0.1:8801/api/status');
  assert.equal(calls.length, 1);
  assert.equal(externalOrigins.length, 0);
  await guard('https://example.com/thing');
  assert.equal(externalOrigins.length, 1);
});

test('no case can pass without an observation', () => {
  const plan = mod.planCases();
  assert.ok(plan.length > 0);
  for (const def of plan) {
    const out = mod.classify(def, null);
    assert.equal(out.status, 'NOT_MEASURED', def.id);
    assert.ok(typeof out.reason === 'string' && out.reason.length > 0, def.id);
  }
});

test('a declared unmeasured case keeps its own reason', () => {
  const declared = mod.planCases().filter((d) => d.measured === false);
  assert.ok(declared.length >= 1, 'the plan must declare what it cannot measure');
  for (const def of declared) {
    const out = mod.classify(def, { status: 200, json: {}, text: '', ms: 1 });
    assert.equal(out.status, 'NOT_MEASURED', def.id);
    assert.equal(out.reason, def.reason, def.id);
  }
});

test('a request that never answered is a defect', () => {
  const def = { id: 'x', expect: { kind: 'answered' } };
  const out = mod.classify(def, { timedOut: true, ms: 20000 });
  assert.equal(out.status, 'FAIL');
  assert.match(out.reason, /NO_ANSWER/);
});

test('a server failure without the product error code is a defect', () => {
  const def = { id: 'x', expect: { kind: 'answered' } };
  const out = mod.classify(def, { status: 500, json: null, text: '<html>Internal Server Error</html>', ms: 5 });
  assert.equal(out.status, 'FAIL');
  assert.match(out.reason, /UNTYPED_SERVER_FAILURE/);
});

test('a refusal that carries no code is a defect', () => {
  const def = { id: 'x', expect: { kind: 'answered' } };
  const out = mod.classify(def, { status: 403, json: null, text: 'forbidden', ms: 5 });
  assert.equal(out.status, 'FAIL');
  assert.match(out.reason, /WITHOUT_A_CODE/);
});

test('a typed refusal is an answer', () => {
  const def = { id: 'x', expect: { kind: 'answered' } };
  const out = mod.classify(def, { status: 409, json: { error: 'TURN_LIVE' }, text: '{}', ms: 5 });
  assert.equal(out.status, 'PASS');
});

test('a transport error is a defect', () => {
  const def = { id: 'x', expect: { kind: 'answered' } };
  const out = mod.classify(def, { error: 'ECONNRESET', ms: 5 });
  assert.equal(out.status, 'FAIL');
});

test('an abort case passes only when the client really aborted', () => {
  const def = { id: 'x', expect: { kind: 'aborted' } };
  assert.equal(mod.classify(def, { aborted: true, ms: 30 }).status, 'PASS');
  assert.equal(mod.classify(def, { status: 200, json: {}, text: '', ms: 30 }).status, 'NOT_MEASURED',
    'an answer that beat the abort measured nothing: it is never a pass and never a defect');
  assert.equal(mod.classify(def, { error: 'ECONNRESET', ms: 30 }).status, 'FAIL');
});

test('a status case demands the status, the code and the keys it named', () => {
  const def = { id: 'x', expect: { kind: 'status', status: 403, errorCode: 'OPERATOR_CONFIRMATION_REQUIRED' } };
  assert.equal(mod.classify(def, { status: 403, json: { error: 'OPERATOR_CONFIRMATION_REQUIRED' }, ms: 1 }).status, 'PASS');
  assert.equal(mod.classify(def, { status: 403, json: { error: 'OTHER' }, ms: 1 }).status, 'FAIL');
  assert.equal(mod.classify(def, { status: 200, json: {}, ms: 1 }).status, 'FAIL');
  const keyed = { id: 'y', expect: { kind: 'status', status: 200, jsonKeys: ['live'], jsonEquals: { live: false } } };
  assert.equal(mod.classify(keyed, { status: 200, json: { live: false }, ms: 1 }).status, 'PASS');
  assert.equal(mod.classify(keyed, { status: 200, json: { live: true }, ms: 1 }).status, 'FAIL');
  assert.equal(mod.classify(keyed, { status: 200, json: {}, ms: 1 }).status, 'FAIL');
});

test('a contains case demands the text it named', () => {
  const def = { id: 'x', expect: { kind: 'contains', status: 200, text: 'endurance-marker' } };
  assert.equal(mod.classify(def, { status: 200, json: {}, text: 'a endurance-marker b', ms: 1 }).status, 'PASS');
  assert.equal(mod.classify(def, { status: 200, json: {}, text: 'nothing here', ms: 1 }).status, 'FAIL');
  assert.equal(mod.classify(def, { status: 500, json: null, text: 'endurance-marker', ms: 1 }).status, 'FAIL');
});

test('a recorded case passes only when every number was really taken', () => {
  const def = { id: 'memory', expect: { kind: 'recorded' } };
  assert.equal(mod.classify(def, { recorded: true, free_before_mb: 1, free_after_mb: 2, rss_before_mb: 3, rss_after_mb: 4 }).status, 'PASS');
  assert.equal(mod.classify(def, { recorded: true, free_before_mb: 1 }).status, 'FAIL');
  assert.equal(mod.classify(def, {}).status, 'FAIL');
});

test('a clean case passes only when the machine was left clean', () => {
  const def = { id: 'hygiene', expect: { kind: 'clean' } };
  assert.equal(mod.classify(def, { clean: true, detail: 'no survivors' }).status, 'PASS');
  assert.equal(mod.classify(def, { clean: false, detail: 'listener on 8801' }).status, 'FAIL');
});

test('an aggregate can never be better than its worst request', () => {
  const good = { status: 200, json: {}, text: '', ms: 5 };
  const bad = { status: 500, json: null, text: 'boom', ms: 5 };
  assert.equal(mod.aggregate([good, good]).status, 200);
  const out = mod.aggregate([good, bad]);
  assert.equal(out.status, 500);
  assert.equal(out.json, null);
  assert.equal(mod.aggregate([good, { timedOut: true, ms: 20000 }]).timedOut, true);
  assert.equal(mod.aggregate([good, { error: 'ECONNRESET', ms: 3 }]).error, 'ECONNRESET');
  assert.equal(mod.aggregate([]).recorded, false, 'an empty aggregate measured nothing');
});

test('the verdict fails on any failure and never hides a review', () => {
  assert.equal(mod.verdictFor([{ status: 'PASS' }, { status: 'PASS' }]).verdict, 'PASS');
  assert.equal(mod.verdictFor([{ status: 'PASS' }, { status: 'REVIEW' }]).verdict, 'PASS_WITH_REVIEWS');
  assert.equal(mod.verdictFor([{ status: 'PASS' }, { status: 'NOT_MEASURED' }]).verdict, 'PASS_WITH_REVIEWS');
  assert.equal(mod.verdictFor([{ status: 'PASS' }, { status: 'FAIL' }]).verdict, 'FAIL');
  assert.equal(mod.verdictFor([]).verdict, 'FAIL', 'a run that measured nothing is not a pass');
});

test('the verdict fails when the machine was not left clean, when an external origin was seen, when production was contacted or when the run failed', () => {
  assert.equal(mod.verdictFor([{ status: 'PASS' }], { hygieneOk: false, hygieneDetail: 'listener left' }).verdict, 'FAIL');
  assert.equal(mod.verdictFor([{ status: 'PASS' }], { externalOrigins: ['https://example.com'] }).verdict, 'FAIL');
  assert.equal(mod.verdictFor([{ status: 'PASS' }], { productionContacted: true }).verdict, 'FAIL');
  assert.equal(mod.verdictFor([{ status: 'PASS' }], { runFailure: 'the daemon never started' }).verdict, 'FAIL');
});

test('memory pressure is observed and never manufactured', () => {
  const policy = mod.pressurePolicy(4096);
  assert.equal(policy.measure, true);
  assert.equal(policy.manufacture, false);
  assert.equal(mod.pressurePolicy(0).manufacture, false);
});

test('the plan covers the Phase 3 questions and declares what it cannot measure', () => {
  const plan = mod.planCases();
  const groups = new Set(plan.map((d) => d.group));
  for (const group of ['concurrency', 'abort', 'cancellation', 'restart', 'memory', 'hygiene']) {
    assert.ok(groups.has(group), 'missing group ' + group);
  }
  const ids = new Set(plan.map((d) => d.id));
  assert.equal(ids.size, plan.length, 'every case id must be unique');
  for (const def of plan) {
    assert.ok(def.expect && typeof def.expect.kind === 'string', def.id + ' must state what it expects');
  }
});
