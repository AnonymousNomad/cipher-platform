// THE CIRCUIT ROUTE-HONESTY CONTRACT.
//
// A panel whose route could not be read must not look like a panel whose value
// is simply absent. The shipped circuit loader broke that law in one line:
//
//   const pick = (r) => (r.ok ? r.data : null);
//   S.note = denied ? 'AUTHORIZE TO READ' : 'LIVE · LOCAL API';
//
// Every failed route became null, the panel fell back to UNKNOWN, and the
// telemetry line still claimed the local API was live. The fault-injection
// walkthrough recorded 36 reviews on this surface for exactly that reason: a
// reader could not tell an absent value from an unreadable source.
//
// THE LAW, MEASURED AGAINST THE REAL LOADER
//   The loader is extracted from the shipped file and RUN with a stubbed api,
//   so this is behaviour and not a spelling check. A route that did not answer
//   must be recorded by name, the note must not claim the API is live, and the
//   note must name what it could not read. When every route answers, the note
//   must still say the API is live - a surface that always cries fault is as
//   dishonest as one that never does.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const CIRCUIT = fs.readFileSync(path.join(REPO, 'src', 'ui', 'circuit', 'app.js'), 'utf8');
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

function extractFunction(source, name) {
  const all = source.split(/\r?\n/);
  const start = all.findIndex((line) => line.startsWith('function ' + name + '(') || line.startsWith('async function ' + name + '('));
  if (start < 0) return '';
  let depth = 0;
  const taken = [];
  for (let i = start; i < all.length; i += 1) {
    taken.push(all[i]);
    for (const character of all[i]) {
      if (character === '{') depth += 1;
      else if (character === '}') depth -= 1;
    }
    if (depth === 0) break;
  }
  return taken.join('\n');
}

const LOAD = extractFunction(CIRCUIT, 'load');

async function runLoader(failing) {
  const S = { unauthorized: false };
  const api = async (route) => {
    if (failing.has(route)) return { ok: false, error: 'HTTP_500' };
    return { ok: true, data: { route } };
  };
  const factory = new AsyncFunction('api', 'S', 'render', LOAD + '\nreturn await load();');
  await factory(api, S, () => {});
  return S;
}

test('the shipped loader was found', () => {
  assert.ok(LOAD.includes('async function load('), 'the contract must run the real loader');
});

test('a route that did not answer is recorded by name', async () => {
  const S = await runLoader(new Set(['/api/memory']));
  assert.ok(Array.isArray(S.unreadable), 'the loader must keep the routes it could not read');
  assert.ok(S.unreadable.includes('/api/memory'), 'the unreadable route must be named');
});

test('the note never claims the API is live while a route is unreadable', async () => {
  const S = await runLoader(new Set(['/api/memory']));
  assert.notEqual(S.note, 'LIVE · LOCAL API');
  assert.ok(String(S.note).includes('/api/memory'), 'the note must name what it could not read');
});

test('every unreadable route is named, not just the first', async () => {
  const S = await runLoader(new Set(['/api/memory', '/api/evidence']));
  assert.ok(String(S.note).includes('/api/memory'));
  assert.ok(String(S.note).includes('/api/evidence'));
});

test('control: when every route answers the note still says the API is live', async () => {
  const S = await runLoader(new Set());
  assert.equal(S.note, 'LIVE · LOCAL API');
  assert.ok(!S.unreadable || S.unreadable.length === 0, 'nothing unreadable may be reported when nothing failed');
});

test('control: an unauthenticated read still says AUTHORIZE TO READ', async () => {
  const S = { unauthorized: false };
  const api = async (route) => (route === '/api/status' ? { ok: false, auth: true, error: 'ACCESS_REQUIRED' } : { ok: true, data: { route } });
  const factory = new AsyncFunction('api', 'S', 'render', LOAD + '\nreturn await load();');
  await factory(api, S, () => {});
  assert.equal(S.note, 'AUTHORIZE TO READ');
  assert.equal(S.unauthorized, true);
});
