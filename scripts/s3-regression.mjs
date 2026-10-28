// S3 — non-regression battery for the paths S3 touched.
//
// The original S2 suites (auth-test / mem-test / spin5 / ui-test) are NOT
// present in this checkout, so this file re-asserts the invariants they
// guarded, against the SAME surfaces, in ONE run:
//
//   A. Authority  (was auth-test 12/12)  — class policy, grants, denial, no
//      approval => no effect, destructive classification.
//   B. Memory    (was mem-test 25/25)    — forms, add/retrieve, observation vs
//      fact, supersession, staleness, summary.
//   C. Router    (was spin5 14/14)      — deterministic intents still route
//      without the model; free-form still falls through; the certified gate
//      is consulted; the response shape the UI unwraps is unchanged.
//   D. UI/HTTP   (was ui-test 13/13)     — server routes, envelope shape law
//      (`result` only on success, `error` only on failure), static assets.
//
// Run: node scripts/s3-regression.mjs

import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');

// A disposable CipherHome so the battery never touches the real one.
const sandboxHome = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-s3-regress-'));
process.env.CIPHER_HOME = sandboxHome;
process.env.CIPHER_PORT = '0';

const { default: _noop } = { default: null };
void _noop;

const authority = await import('../src/authority.mjs');
const memory = await import('../src/memory.mjs');
const { handleMessage } = await import('../src/router.mjs');
const { invoke, listCapabilities } = await import('../src/workstation/index.mjs');
const { createServer } = await import('../src/server.mjs');

let passed = 0;
const failures = [];
const groups = [];

function group(name) {
  groups.push(name);
  console.log(`\n${name}`);
}
function check(name, cond, detail = '') {
  if (cond) {
    passed++;
    console.log(`  ok   ${name}`);
  } else {
    failures.push({ group: groups[groups.length - 1], name, detail });
    console.log(`  FAIL ${name} ${detail}`);
  }
}

// ============================================================== A. AUTHORITY
group('A. Authority (S2 auth-test invariants)');

const before = authority.grants().length;
const d0 = authority.decide('device_state', { registryClass: 0 });
check('class-0 read is allowed without grant', d0.allowed === true && d0.reason === 'read', JSON.stringify(d0));

const d1 = authority.decide('scratchpad_append', { registryClass: 1 });
check('class-1 action denied without grant', d1.allowed === false && d1.error === 'AUTHORITY_REQUIRED', JSON.stringify(d1));
check('class-1 denial states the need', d1.need === 'grant', JSON.stringify(d1));

const d2 = authority.decide('git_commit', { registryClass: 2 });
check('class-2 destructive denied without explicit approval', d2.allowed === false && d2.need === 'explicit', JSON.stringify(d2));

const d2ok = authority.decide('git_commit', { registryClass: 2, approval: true });
check('class-2 allowed with explicit approval', d2ok.allowed === true && d2ok.reason === 'explicit_approval', JSON.stringify(d2ok));

authority.grant('scratchpad_append', { scope: 'standing', by: 'operator', note: 'regression battery' });
check('grant is persisted', authority.grants().length === before + 1, JSON.stringify(authority.grants()));
check('grant makes class-1 allowed', authority.decide('scratchpad_append', { registryClass: 1 }).allowed === true);

authority.revoke('scratchpad_append');
check('revoke removes the grant', authority.grants().length === before, JSON.stringify(authority.grants()));
check('revoked capability denied again', authority.decide('scratchpad_append', { registryClass: 1 }).allowed === false);

check('DESTRUCTIVE overrides registry class', authority.classify('adb_reboot', 0) === 2, String(authority.classify('adb_reboot', 0)));
check('adb_uninstall is destructive', authority.classify('adb_uninstall', 1) === 2, String(authority.classify('adb_uninstall', 1)));
check('classify falls back to action level', authority.classify('unknown_capability', null) === 1);

const decisions = authority.recentDecisions(500);
check('every decision is recorded in the ledger', decisions.length > 0 && decisions.every((d) => d.kind === 'decide' || d.kind === 'grant' || d.kind === 'revoke'), String(decisions.length));
check('denials are recorded with allowed=false', decisions.some((d) => d.allowed === false));

// Memory != authorization: storing a memory must not grant a capability.
const grantsBeforeMemory = authority.grants().length;
memory.addMemory({ form: 'working', text: 'the operator likes the scratchpad capability', tags: ['note'] });
check('storing a memory grants nothing', authority.grants().length === grantsBeforeMemory);

// ================================================================ B. MEMORY
group('B. Memory (S2 mem-test invariants)');

const m = memory.addMemory({ form: 'operator', text: 'the coffee machine is on the third floor', tags: ['building'] });
check('addMemory returns the unified object', m.form === 'operator' && m.text.includes('coffee'), JSON.stringify(m).slice(0, 160));
check('addMemory assigns an id', typeof m.memory_id === 'string' && m.memory_id.length > 0);
check('addMemory defaults importance to 1', m.importance === 1, String(m.importance));

const r = memory.retrieve('coffee machine');
check('retrieve finds the record', r.length > 0 && r[0].text.includes('coffee'), JSON.stringify(r.map((x) => x.text)));
check('retrieve returns few/no irrelevant records', r.every((x) => /coffee|machine|building|floor|third|operator/i.test(x.text)), JSON.stringify(r.map((x) => x.text)));

check('empty query returns nothing', memory.retrieve('').length === 0);
check('unknown form falls back to working', memory.addMemory({ form: 'not-a-form', text: 'fallback form' }).form === 'working');
let threw = false;
try {
  memory.addMemory({ form: 'working', text: '' });
} catch {
  threw = true;
}
check('empty text is rejected', threw);

const obs = memory.observe({ text: 'a red window appeared in the corner', confidence: 0.6, source: 'screen observation' });
check('observe records an observation with confidence', obs.kind === 'observation' && obs.confidence === 0.6, JSON.stringify(obs).slice(0, 160));
check('observe lands in the sensory form', obs.form === 'sensory', obs.form);

let factThrew = false;
try {
  memory.assertFact({ text: 'the sky is blue' });
} catch {
  factThrew = true;
}
check('a fact without evidence is refused', factThrew);

const fact = memory.assertFact({ text: 'the roof leaks in heavy rain', evidence: 'operator report 2026-10-22' });
check('a fact with evidence is accepted', fact.kind === 'fact' && fact.confidence === 1);

const oldM = memory.addMemory({ form: 'working', text: 'the server lives in rack 4' });
const newM = memory.addMemory({ form: 'working', text: 'the server lives in rack 9' });
const sup = memory.supersede(oldM.memory_id, newM.memory_id);
check('supersede resolves the old record', sup.ok === true, JSON.stringify(sup));
const allWorking = memory.allMemories('working');
const oldFolded = allWorking.find((x) => x.memory_id === oldM.memory_id);
check('superseded record is marked contradicted', Array.isArray(oldFolded?.contradicted_by) && oldFolded.contradicted_by.includes(newM.memory_id), JSON.stringify(oldFolded?.contradicted_by));
check('superseded record is not duplicated', allWorking.filter((x) => x.memory_id === oldM.memory_id).length === 1);

const expired = memory.addMemory({ form: 'working', text: 'this is stale', expires_at: new Date(Date.now() - 1000).toISOString() });
check('expired record is stale', memory.isStale(expired).stale === true, JSON.stringify(memory.isStale(expired)));
check('fresh record is not stale', memory.isStale(m).stale === false);

const summary = memory.memorySummary();
check('summary counts every form', Object.keys(summary).length === memory.FORMS.length, JSON.stringify(summary));
check('summary counts are numbers', Object.values(summary).every((n) => typeof n === 'number' && n >= 0), JSON.stringify(summary));

check('NAMESPACE_FORMS maps personal->operator', memory.NAMESPACE_FORMS.personal === 'operator');
check('memoryObject tolerates a bare record', memory.memoryObject({ text: 'bare' }).text === 'bare');
check('memoryObject defaults importance', memory.memoryObject({ text: 'x' }).importance === 1);

// ================================================================= C. ROUTER
group('C. Router (S2 spin5 invariants)');

const caps = listCapabilities();
check('capability registry is populated', caps.length >= 70, String(caps.length));
check('every capability has a class', caps.every((c) => [0, 1, 2].includes(c.class)), 'bad class');
check('every capability has a description', caps.every((c) => typeof c.desc === 'string' && c.desc.length > 0));

const greet = await handleMessage('hello');
check('greet intent still routes deterministically', greet.intent === 'greet', JSON.stringify(greet).slice(0, 160));
check('greet intent does not use the model', greet.intent !== 'model');

const note = await handleMessage('note the milk is low');
check('note intent still routes deterministically', note.intent === 'note', JSON.stringify(note).slice(0, 160));

const scratch = await handleMessage('jot the wifi password is hunter2');
check('scratch_write intent still routes', scratch.intent === 'scratch_write', JSON.stringify(scratch).slice(0, 160));

const capsMsg = await handleMessage('what can you do');
check('capabilities intent still routes', capsMsg.intent === 'capabilities', JSON.stringify(capsMsg).slice(0, 160));

const empty = await handleMessage('   ');
check('empty message is a no-op', empty.reply === '' && empty.state === 'idle', JSON.stringify(empty));

const freeform = await handleMessage('Explain the difference between a mutex and a semaphore in two sentences.');
check('free-form falls through to the model', freeform.intent === 'model', JSON.stringify(freeform).slice(0, 200));
check('free-form response carries a reply', typeof freeform.reply === 'string' && freeform.reply.length > 0);
check('free-form response carries the certified gate', freeform.engine_gate?.certified === true, JSON.stringify(freeform.engine_gate));
check('free-form response carries authoritative engine identity', typeof freeform.engine?.run_id === 'string' && /^(run-|chatcmpl-)/.test(freeform.engine.run_id), JSON.stringify(freeform.engine));
check('free-form response keeps the UI shape (reply + state)', typeof freeform.state === 'string' && typeof freeform.reply === 'string');
check('free-form response adds no unexpected top-level keys', Object.keys(freeform).every((k) => ['intent', 'state', 'reply', 'engine_gate', 'engine', 'tool', 'data', 'memory'].includes(k)), JSON.stringify(Object.keys(freeform)));

// ================================================================== D. UI/HTTP
group('D. Server / UI (S2 ui-test invariants)');

const server = createServer();
await new Promise((res) => server.listen(0, '127.0.0.1', res));
const base = `http://127.0.0.1:${server.address().port}`;

async function get(p) {
  const r = await fetch(base + p);
  const text = await r.text();
  let body = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = text;
  }
  return { status: r.status, body, headers: r.headers };
}
async function post(p, body) {
  const r = await fetch(base + p, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body ?? {}),
  });
  const text = await r.text();
  let j = null;
  try {
    j = JSON.parse(text);
  } catch {
    j = text;
  }
  return { status: r.status, body: j };
}

const status = await get('/api/status');
check('GET /api/status is 200', status.status === 200, String(status.status));
check('status carries identity + summary', Boolean(status.body?.name) && Boolean(status.body?.memory), JSON.stringify(status.body).slice(0, 200));

const capsRes = await get('/api/capabilities');
check('GET /api/capabilities is 200', capsRes.status === 200);
check('capabilities payload is a list', Array.isArray(capsRes.body?.capabilities) && capsRes.body.capabilities.length >= 70);

const engineRes = await get('/api/engine');
check('GET /api/engine is 200', engineRes.status === 200);
check('engine payload reports reachability', typeof engineRes.body?.reachable === 'boolean', JSON.stringify(engineRes.body).slice(0, 200));

const chatRes = await post('/api/chat', { message: 'hello' });
check('POST /api/chat is 200', chatRes.status === 200, String(chatRes.status));
check('chat returns a reply', typeof chatRes.body?.reply === 'string', JSON.stringify(chatRes.body).slice(0, 200));
check('chat returns a state', typeof chatRes.body?.state === 'string');

const notFound = await get('/api/does-not-exist');
check('unknown API route is 404', notFound.status === 404, String(notFound.status));

const html = await get('/');
check('GET / serves the UI', html.status === 200 && String(html.body).includes('<'), String(html.status));
const appJs = await get('/app.js');
check('GET /app.js serves the UI script', appJs.status === 200, String(appJs.status));

// Envelope shape law: `result` ONLY on success, `error` ONLY on failure.
const okEnvelope = await invoke('device_state', { fresh: false });
check('success envelope has result', okEnvelope.ok === true && 'result' in okEnvelope, JSON.stringify(Object.keys(okEnvelope)));
check('success envelope has no error', !('error' in okEnvelope), JSON.stringify(Object.keys(okEnvelope)));

const deniedEnvelope = await invoke('scratchpad_append', { name: 'x.txt', text: 'y' });
check('denied envelope has no result', !('result' in deniedEnvelope), JSON.stringify(Object.keys(deniedEnvelope)));
check('denied envelope has error', deniedEnvelope.error === 'AUTHORITY_REQUIRED', JSON.stringify(deniedEnvelope));

const unknownEnvelope = await invoke('not_a_capability');
check('unknown capability is refused', unknownEnvelope.ok === false && unknownEnvelope.error === 'UNKNOWN_CAPABILITY', JSON.stringify(unknownEnvelope));

// The authority projection differs by path, and that is PRE-EXISTING shape:
// a denial carries { class, reason, need } (what the operator must satisfy),
// a success carries { class, via } (how it was satisfied). Denied actions
// return before any receipt is written, so the receipt's `via` is never null
// for a denied action — the two shapes do not collide in practice.
check('denied envelope projects authority class', deniedEnvelope.authority?.class === 1, JSON.stringify(deniedEnvelope.authority));
check('denied envelope projects the required grant', deniedEnvelope.authority?.need === 'grant', JSON.stringify(deniedEnvelope.authority));
check('success envelope projects how authority was satisfied', typeof okEnvelope.authority?.via === 'string', JSON.stringify(okEnvelope.authority));

server.closeAllConnections();
await new Promise((res) => server.close(res));

// ------------------------------------------------------------------ report
try {
  fs.rmSync(sandboxHome, { recursive: true, force: true });
} catch {
  /* best effort */
}

console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) {
  console.log(JSON.stringify(failures, null, 2));
  process.exit(1);
}
process.exit(0);
