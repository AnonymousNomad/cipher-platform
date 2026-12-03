// RED-FIRST CONTRACT - the cloud live verifier's console-error scopes.
//
// WHY THIS FILE EXISTS
//   The live verifier's gate was 'no_console_or_page_errors: errors.length === 0'.
//   Chromium logs EVERY non-2xx resource response as a console error, so the
//   verifier's OWN deliberate CSRF refusal (403) was counted as a product
//   defect. The product was correct; the MEASUREMENT was wrong.
//
// THE LAW THIS LOCKS
//   1. The PRODUCT scope has ZERO tolerance. No page exception, no script
//      error, no resource echo, no non-2xx response is excused there.
//   2. The NEGATIVE-CONTROL scope runs in its OWN page, after the product
//      scope. A resource echo is excused ONLY when it matches a declared
//      refusal on EXACT URL + EXACT status, within the declared cardinality.
//   3. There is NO status-only fallback. An echo without a URL, or with a
//      URL that does not match, stays a defect. A status code alone never
//      excuses anything.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..');
const MODULE = path.join(REPO, 'scripts', 'lib', 'console-scope.mjs');
const VERIFIER = path.join(REPO, 'scripts', 'verify-cloud-ui-live.mjs');

const BASE = 'http://127.0.0.1:8799';
const MISSION = BASE + '/api/cloud/mission';
const OTHER = BASE + '/api/other';

const load = () => import(pathToFileURL(MODULE).href);

const echo = (target, status, reason) => ({
  kind: 'console',
  type: 'error',
  text: 'Failed to load resource: the server responded with a status of ' + status + ' (' + reason + ')',
  url: target,
});

const scriptError = (text) => ({ kind: 'console', type: 'error', text, url: null });
const pageError = (text) => ({ kind: 'pageerror', type: 'error', text, url: null });

test('a page exception is always a defect', async () => {
  const { evaluateScope } = await load();
  const result = evaluateScope({ entries: [pageError('TypeError: x is not a function')], expectations: [] });
  assert.equal(result.ok, false);
  assert.equal(result.unexpected.length, 1);
  assert.equal(result.unexpected[0].reason, 'PAGE_ERROR');
});

test('a script console error is always a defect', async () => {
  const { evaluateScope } = await load();
  const result = evaluateScope({ entries: [scriptError('Uncaught TypeError: x is not a function')], expectations: [] });
  assert.equal(result.ok, false);
  assert.equal(result.unexpected.length, 1);
  assert.equal(result.unexpected[0].reason, 'SCRIPT_ERROR');
});

test('a resource echo with no declared expectation is a defect', async () => {
  const { evaluateScope } = await load();
  const result = evaluateScope({ entries: [echo(MISSION, 403, 'Forbidden')], expectations: [] });
  assert.equal(result.ok, false);
  assert.equal(result.unexpected.length, 1);
  assert.equal(result.unexpected[0].category, 'resource_echo');
});

test('a resource echo matching the declared URL and status is expected', async () => {
  const { evaluateScope } = await load();
  const result = evaluateScope({
    entries: [echo(MISSION, 403, 'Forbidden')],
    expectations: [{ label: 'csrf_negative', url: MISSION, status: 403, count: 1 }],
  });
  assert.equal(result.ok, true);
  assert.equal(result.unexpected.length, 0);
  assert.equal(result.expected_echoes.length, 1);
  assert.equal(result.expected_echoes[0].expectation, 'csrf_negative');
});

test('a second echo beyond the declared cardinality is a defect', async () => {
  const { evaluateScope } = await load();
  const result = evaluateScope({
    entries: [echo(MISSION, 403, 'Forbidden'), echo(MISSION, 403, 'Forbidden')],
    expectations: [{ label: 'csrf_negative', url: MISSION, status: 403, count: 1 }],
  });
  assert.equal(result.ok, false);
  assert.equal(result.expected_echoes.length, 1);
  assert.equal(result.unexpected.length, 1);
  assert.equal(result.unexpected[0].reason, 'CARDINALITY_EXCEEDED');
});

test('an echo whose status differs from the declared status is a defect', async () => {
  const { evaluateScope } = await load();
  const result = evaluateScope({
    entries: [echo(MISSION, 500, 'Internal Server Error')],
    expectations: [{ label: 'csrf_negative', url: MISSION, status: 403, count: 1 }],
  });
  assert.equal(result.ok, false);
  assert.equal(result.unexpected.length, 1);
  assert.equal(result.unexpected[0].reason, 'NO_MATCHING_EXPECTATION');
});

test('an echo whose URL differs from the declared URL is a defect even at the same status', async () => {
  const { evaluateScope } = await load();
  const result = evaluateScope({
    entries: [echo(OTHER, 403, 'Forbidden')],
    expectations: [{ label: 'csrf_negative', url: MISSION, status: 403, count: 1 }],
  });
  assert.equal(result.ok, false);
  assert.equal(result.unexpected.length, 1);
  assert.equal(result.unexpected[0].reason, 'NO_MATCHING_EXPECTATION');
});

test('an echo with no URL is not excused by status alone', async () => {
  const { evaluateScope } = await load();
  const result = evaluateScope({
    entries: [echo(null, 403, 'Forbidden')],
    expectations: [{ label: 'csrf_negative', url: MISSION, status: 403, count: 1 }],
  });
  assert.equal(result.ok, false);
  assert.equal(result.unexpected.length, 1);
  assert.equal(result.unexpected[0].reason, 'RESOURCE_ECHO_URL_MISSING');
});

test('a non-error console type is not an error', async () => {
  const { evaluateScope } = await load();
  const result = evaluateScope({
    entries: [{ kind: 'console', type: 'log', text: 'polling', url: null }],
    expectations: [],
  });
  assert.equal(result.ok, true);
  assert.equal(result.counts.non_error, 1);
  assert.equal(result.counts.unexpected, 0);
});

test('the product scope declares no expectations and excuses nothing', async () => {
  const { evaluateScope } = await load();
  const result = evaluateScope({ entries: [echo(MISSION, 403, 'Forbidden')], expectations: [] });
  assert.equal(result.ok, false);
  assert.equal(result.counts.expected_echoes, 0);
  assert.equal(result.counts.unexpected, 1);
});

test('every defect carries a reason', async () => {
  const { evaluateScope } = await load();
  const result = evaluateScope({
    entries: [pageError('boom'), scriptError('boom'), echo(OTHER, 500, 'Internal Server Error')],
    expectations: [],
  });
  assert.equal(result.unexpected.length, 3);
  for (const defect of result.unexpected) {
    assert.equal(typeof defect.reason, 'string');
    assert.ok(defect.reason.length > 0);
  }
});

test('the scope report counts what it saw', async () => {
  const { evaluateScope } = await load();
  const result = evaluateScope({
    entries: [echo(MISSION, 403, 'Forbidden'), scriptError('boom')],
    expectations: [{ label: 'csrf_negative', url: MISSION, status: 403, count: 1 }],
  });
  assert.equal(result.counts.entries, 2);
  assert.equal(result.counts.resource_echoes, 1);
  assert.equal(result.counts.expected_echoes, 1);
  assert.equal(result.counts.script_errors, 1);
  assert.equal(result.counts.unexpected, 1);
});

test('the live verifier isolates the negative controls into their own console scope', async () => {
  const source = fs.readFileSync(VERIFIER, 'utf8');
  assert.ok(source.includes('lib/console-scope.mjs'), 'the verifier must import the console-scope module');
  assert.ok(source.includes('productConsoleEntries'), 'the product scope must have its own console bucket');
  assert.ok(source.includes('negativeConsoleEntries'), 'the negative controls must have their own console bucket');
  assert.ok(source.includes('expectations: []'), 'the product scope must declare no expectations');
  assert.ok(source.includes('no_product_console_or_page_errors'), 'the product scope must have its own zero-tolerance gate');
  assert.ok(!source.includes('no_console_or_page_errors: errors.length === 0'), 'the blanket console gate must be gone');
});
