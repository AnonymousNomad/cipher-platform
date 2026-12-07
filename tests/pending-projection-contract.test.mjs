import test from 'node:test';
import { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// THE PENDING PROJECTION CONTRACT
//
// The law: the arguments a blocked tool call will run with may exist in the
// LEDGER - the record the executor reads - and nowhere else. Not in a response
// body, not in the browser. And no TEXT the ledger stores may carry a
// credential, except the arguments themselves, which must stay byte-exact: an
// approved action that runs something other than what was approved is worse
// than a leaked string.
//
// Every case is measured against a REAL server answering REAL HTTP, or against
// the real ledger file on disk. Three cases are controls and must pass both
// before and after the fix, so a red measurement cannot be a broken fixture.

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-pending-projection-'));
process.env.CIPHER_HOME = home;
process.env.CIPHER_MISSION_ROOT = path.join(home, 'missions');

const { HttpAccess } = await import('../src/http-access.mjs?pending-projection-test');
const { createServer } = await import('../src/server.mjs?pending-projection-test');
const pending = await import('../src/pending.mjs?pending-projection-test');

const HEX = 'a1b2c3d4'.repeat(8);
const ARG_CANARY = 'PENDING-ARG-CANARY-' + 'c0ffee'.repeat(4);
const SECRET_IN_ARGS = 'token=' + HEX;
const NOTE = 'pending-projection.txt';
const LEDGER = path.join(home, 'state', 'pending.jsonl');

const access = new HttpAccess();
const server = createServer({ access, port: 0 });
const operator = access.issueOperatorSession();
const HEADERS = {
  cookie: operator.cookie.split(';')[0],
  'x-cipher-csrf': operator.csrf,
  'content-type': 'application/json',
};

async function listen() {
  if (!server.listening) {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
  }
  return 'http://127.0.0.1:' + server.address().port;
}

async function call(base, method, route, body) {
  const r = await fetch(base + route, {
    method,
    headers: HEADERS,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await r.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* not json */ }
  return { status: r.status, text, json };
}

function ledgerLines(id) {
  if (!fs.existsSync(LEDGER)) return [];
  return fs.readFileSync(LEDGER, 'utf8')
    .split('\n')
    .filter((l) => l.trim().length > 0)
    .map((l) => JSON.parse(l))
    .filter((r) => r.id === id);
}

function openApproval(extra = {}) {
  return pending.openPending({
    kind: 'approval',
    question: 'Approve scratchpad_write?',
    capability: 'scratchpad_write',
    args: { name: NOTE, text: ARG_CANARY + ' ' + SECRET_IN_ARGS },
    args_summary: 'write one scratchpad note',
    reason: 'AUTHORITY_REQUIRED',
    run_id: 'run-projection',
    context: { tool: 'scratchpad_write', error: 'AUTHORITY_REQUIRED' },
    ...extra,
  });
}

after(async () => {
  if (server.listening) await new Promise((resolve) => server.close(resolve));
  fs.rmSync(home, { recursive: true, force: true });
});

test('the arguments of a blocked action are never in the pending list', async () => {
  const base = await listen();
  const rec = openApproval();
  const listed = await call(base, 'GET', '/api/pending');
  assert.equal(listed.status, 200);
  const item = listed.json.pending.find((p) => p.id === rec.id);
  assert.ok(item, 'the record must still be listed');
  assert.equal(Object.prototype.hasOwnProperty.call(item, 'args'), false,
    'no record may carry args, got fields: ' + Object.keys(item).join(','));
  assert.equal(item.args_withheld, true, 'the projection must say the arguments are held back');
  assert.equal(listed.text.includes(ARG_CANARY), false, 'the response body must not carry the argument text');
  assert.equal(listed.text.includes(SECRET_IN_ARGS), false, 'the response body must not carry a credential from the arguments');
});

test('the projection still carries everything an approval panel reads', async () => {
  const base = await listen();
  const rec = openApproval();
  const listed = await call(base, 'GET', '/api/pending');
  const item = listed.json.pending.find((p) => p.id === rec.id);
  assert.ok(item, 'the record must be listed');
  assert.equal(item.id, rec.id);
  assert.equal(item.kind, 'approval');
  assert.equal(item.status, 'open');
  assert.equal(item.capability, 'scratchpad_write');
  assert.equal(item.args_summary, 'write one scratchpad note');
  assert.equal(item.question, 'Approve scratchpad_write?');
  assert.equal(item.reason, 'AUTHORITY_REQUIRED');
  assert.equal(item.run_id, 'run-projection');
  assert.ok(item.created_at, 'the record must still say when it was opened');
});

test('the ledger still holds the arguments the action runs with', () => {
  const rec = openApproval();
  const lines = ledgerLines(rec.id);
  assert.equal(lines.length, 1);
  assert.equal(lines[0].args.name, NOTE);
  assert.equal(lines[0].args.text, ARG_CANARY + ' ' + SECRET_IN_ARGS, 'the ledger copy must stay byte-exact');
});

test('approving runs the recorded arguments and neither response carries them', async () => {
  const base = await listen();
  const rec = openApproval();

  const decided = await call(base, 'POST', '/api/pending/decide', { id: rec.id, decision: 'approved', by: 'operator' });
  assert.equal(decided.status, 200);
  assert.equal(decided.json.pending.status, 'approved');
  assert.equal(Object.prototype.hasOwnProperty.call(decided.json.pending, 'args'), false,
    'the decide response must not carry args, got fields: ' + Object.keys(decided.json.pending).join(','));
  assert.equal(decided.text.includes(ARG_CANARY), false, 'the decide response must not carry the argument text');

  const executed = await call(base, 'POST', '/api/pending/execute', { id: rec.id });
  assert.equal(executed.status, 200);
  assert.equal(executed.json.result.ok, true,
    'the approved action must have run: ' + JSON.stringify(executed.json.result));
  assert.equal(Object.prototype.hasOwnProperty.call(executed.json.pending, 'args'), false,
    'the execute response must not carry args, got fields: ' + Object.keys(executed.json.pending).join(','));
  assert.equal(executed.text.includes(ARG_CANARY), false, 'the execute response must not carry the argument text');
  assert.equal(executed.text.includes(SECRET_IN_ARGS), false, 'the execute response must not carry a credential from the arguments');

  const onDisk = fs.readFileSync(path.join(home, 'scratchpad', NOTE), 'utf8');
  assert.equal(onDisk, ARG_CANARY + ' ' + SECRET_IN_ARGS,
    'the action must have run with the recorded arguments, byte for byte');
});

test('the ledger stores no credential in its text fields', () => {
  const rec = openApproval({
    args: { name: NOTE, text: 'plain body' },
    question: 'Approve scratchpad_write? the operator token is ' + HEX,
    reason: 'token=' + HEX,
    context: { tool: 'scratchpad_write', error: 'AUTHORITY_REQUIRED token=' + HEX },
  });
  const stored = ledgerLines(rec.id)[0];
  assert.equal(stored.question.includes(HEX), false, 'the question must not keep a credential');
  assert.equal(stored.reason.includes(HEX), false, 'the reason must not keep a credential');
  assert.equal(stored.context.error.includes(HEX), false, 'the context error must not keep a credential');
  assert.equal(stored.args.text, 'plain body', 'the arguments must stay exactly as they were');
});

test('a bare content digest in the ledger text survives', () => {
  const rec = openApproval({
    args: { name: NOTE, text: 'plain body' },
    question: 'the model digest is ' + HEX,
    reason: 'digest ' + HEX,
  });
  const stored = ledgerLines(rec.id)[0];
  assert.equal(stored.question.includes(HEX), true, 'a bare digest is evidence, not a credential');
  assert.equal(stored.reason.includes(HEX), true, 'a bare digest is evidence, not a credential');
});

test('a result stored on the ledger is scrubbed and its bare digest survives', () => {
  const rec = openApproval({ args: { name: NOTE, text: 'plain body' } });
  pending.decidePending(rec.id, { decision: 'approved', by: 'operator' });
  pending.recordResult(rec.id, { note: 'token=' + HEX, digest: HEX });
  const stored = ledgerLines(rec.id).pop();
  assert.equal(stored.result.note.includes(HEX), false, 'a credential in a result must not be stored');
  assert.equal(stored.result.digest, HEX, 'a bare digest in a result must survive');
});

test('the approval-chain proof reads the arguments from the ledger, not from a response', () => {
  // Structural, and deliberately so: the proof script needs a live daemon and
  // the operator's own token, so it cannot run inside a contract. The pair is
  // positive AND negative - it must read the ledger record and must not read
  // the withheld field from a response - so it cannot pass by the script
  // simply losing the line.
  const src = fs.readFileSync(path.join(ROOT, 'scripts', 'approval-chain-proof.mjs'), 'utf8');
  assert.equal(/\brec\.args\b/.test(src), false, 'the proof must not read the withheld field from a response');
  assert.equal(/pending\.jsonl/.test(src), true, 'the proof must read the record from the ledger');
});

test('the arguments withheld from a record are withheld from its stored result too', () => {
  // MEASURED 2026-12-05: the seam records the whole outcome of an approved call, and
  // the kernel's evidence row keeps the ARGUMENTS of the call it ran. Withholding only
  // the top-level field handed the browser a second copy of the very thing the
  // projection exists to withhold - measured at .result.call.args.
  const rec = openApproval();
  pending.decidePending(rec.id, { decision: 'approved', by: 'operator' });
  pending.recordResult(rec.id, {
    ok: false,
    tool_id: 'scratchpad_write',
    error: 'REFUSED',
    call: {
      tool_id: 'scratchpad_write',
      args: { name: NOTE, text: ARG_CANARY + ' ' + SECRET_IN_ARGS },
      policy_decision: 'ALLOW',
      result_sha256: HEX,
    },
  });
  const projected = pending.projectPending(pending.getPending(rec.id));
  const text = JSON.stringify(projected);
  assert.equal(text.includes(ARG_CANARY), false, 'a stored result must not carry the arguments to a browser');
  assert.equal(text.includes(SECRET_IN_ARGS), false, 'and no credential from them');
  assert.equal(projected.args_withheld, true, 'the projection must still say the arguments are held back');
  assert.ok(projected.result, 'the outcome itself must still be visible');
  assert.equal(projected.result.error, 'REFUSED', 'the outcome must survive');
  assert.equal(projected.result.call.tool_id, 'scratchpad_write', 'only the arguments are withheld');
  assert.equal(projected.result.call.result_sha256, HEX, 'the rest of the evidence row must survive');
  assert.equal(Object.prototype.hasOwnProperty.call(projected.result.call, 'args'), false,
    'the row must not carry args, got fields: ' + Object.keys(projected.result.call).join(','));
});
