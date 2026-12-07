// THE APPROVAL BUTTON - the contract.
//
// MEASURED 2026-12-05: the constellation pending panel's own header says "an
// approval can be executed", but its APPROVE button called /api/pending/execute
// on a record that was still OPEN. The route requires status === 'approved'
// (src/server.mjs:535) and answers 409 NOT_APPROVED; apiPost throws HTTP_409;
// and nothing ever called /api/pending/decide for a record that has a
// capability. The desktop approval card is read-only, so the operator had no
// working approval path anywhere in the product.
//
// THE FAKE SERVER BELOW MIRRORS THE REAL ROUTE, INCLUDING THE 409. A fake that
// always said yes would let the broken panel pass, which would prove nothing.
//
// THE LAWS
//  L1 approving a record that has a capability DECIDES it before it EXECUTES it
//  L2 the approved action actually runs - the button is not a dead end
//  L3 the panel never sends a capability or arguments to /execute, only the id
//  L4 a denied record is decided 'denied' and never executed
//  L5 an approval with no capability is decided and not executed
//  L6 the panel reports the real outcome of the approval
//  L7 a seam record is executed through the harness route and never the workstation route
//  L8 a workstation record still uses the workstation route (control)
//  L9 the harness execute call carries the id and nothing else
//  L10 a refused execution is reported by its own reason, never as a success

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const PANEL = path.join(REPO, 'src', 'ui', 'constellation', 'cipher-pending.js');
const SOURCE = fs.readFileSync(PANEL, 'utf8');

function makeNode(tag) {
  return {
    tagName: tag,
    className: '',
    textContent: '',
    hidden: false,
    disabled: false,
    children: [],
    handlers: {},
    parent: null,
    setAttribute() {},
    appendChild(child) { child.parent = this; this.children.push(child); return child; },
    append(...kids) { for (const kid of kids) this.appendChild(kid); },
    replaceChildren() { this.children = []; },
    addEventListener(type, fn) { (this.handlers[type] = this.handlers[type] || []).push(fn); },
    click() { for (const fn of this.handlers.click || []) fn(); },
    closest(sel) {
      const want = String(sel).replace(/^[.#]/, '');
      let node = this;
      while (node) {
        if (String(node.className || '').split(/\s+/).includes(want)) return node;
        node = node.parent;
      }
      return null;
    },
    querySelector() { return null; },
    querySelectorAll() { return []; },
  };
}

function walk(node, out = []) {
  out.push(node);
  for (const child of node.children) walk(child, out);
  return out;
}

// A fake server that behaves like src/server.mjs:530-547, including the
// refusals. The capability and the arguments come from the RECORD.
function harness(records) {
  const calls = [];
  const executed = [];
  const store = new Map(records.map((r) => [r.id, { ...r }]));
  const host = makeNode('div');
  const bySelector = {
    '#pending-list': host,
    '#pending-count': makeNode('div'),
    '#perm-approve': makeNode('button'),
    '#perm-deny': makeNode('button'),
    '.perm-head': makeNode('div'),
  };
  const document = {
    createElement: (tag) => makeNode(tag),
    querySelector: (sel) => bySelector[sel] || null,
    querySelectorAll: () => [],
    addEventListener() {},
  };
  const ok = (value) => ({ ok: true, status: 200, json: async () => value });
  const fail = (status, error) => ({ ok: false, status, json: async () => ({ ok: false, error }) });
  const fetchImpl = async (url, init = {}) => {
    const body = init.body ? JSON.parse(init.body) : null;
    calls.push({ url, body });
    if (url === '/api/pending/decide') {
      const rec = store.get(body && body.id);
      if (!rec) return fail(404, 'PENDING_NOT_FOUND');
      if (rec.status !== 'open') return fail(409, 'PENDING_ALREADY_DECIDED');
      rec.status = body.decision;
      return ok({ pending: { ...rec, args_withheld: true } });
    }
    if (url === '/api/pending/execute') {
      const rec = store.get(body && body.id);
      if (!rec) return fail(404, 'PENDING_NOT_FOUND');
      if (rec.kind !== 'approval' || !rec.capability) return fail(400, 'NOT_AN_APPROVAL');
      if (rec.status !== 'approved') return fail(409, 'NOT_APPROVED');
      executed.push({ capability: rec.capability, args: rec.args });
      return ok({ pending: { ...rec }, result: { ok: true } });
    }
    // THE SEAM'S OWN EXECUTE ROUTE, mirroring src/server.mjs: a record that does not
    // carry the seam's surface marker is refused BY NAME, and a call the seam refused
    // answers 200 with the reason - an action that ran and was refused is not a
    // transport failure.
    if (url === '/api/harness/pending/execute') {
      const rec = store.get(body && body.id);
      if (!rec) return fail(404, 'PENDING_NOT_FOUND');
      const ctx = rec.context && typeof rec.context === 'object' ? rec.context : {};
      if (ctx.surface !== 'harness-seam') return fail(400, 'NOT_A_HARNESS_APPROVAL');
      if (rec.status !== 'approved') return fail(409, 'NOT_APPROVED');
      executed.push({ capability: rec.capability, args: rec.args, seam: true });
      if (ctx.outcome === 'refused') {
        return ok({ ok: false, executed_by: ctx.tier === 'cloud' ? 'cloud' : 'local', error: 'FILE_WRITE_NO_BUS', pending: { ...rec }, result: { ok: false, error: 'FILE_WRITE_NO_BUS' } });
      }
      return ok({ ok: true, executed_by: ctx.tier === 'cloud' ? 'cloud' : 'local', pending: { ...rec }, result: { ok: true, tool_id: rec.capability } });
    }
    if (url === '/api/pending') {
      return ok({ pending: [...store.values()].map((r) => ({ ...r, args_withheld: true })) });
    }
    return fail(404, 'UNKNOWN_ROUTE');
  };
  const windowObj = {
    document,
    fetch: fetchImpl,
    location: { href: 'http://127.0.0.1/' },
    addEventListener() {},
    querySelector: (sel) => bySelector[sel] || null,
    querySelectorAll: () => [],
  };
  const ctx = { document, window: windowObj, fetch: fetchImpl, console, setTimeout, clearTimeout, location: windowObj.location };
  vm.createContext(ctx);
  vm.runInContext(SOURCE, ctx);
  return { ctx, calls, executed, store, host };
}

const settle = () => new Promise((resolve) => { setTimeout(resolve, 25); });

const RECORD = {
  id: 'p_1',
  kind: 'approval',
  capability: 'file_write',
  args: { paths: ['E:/pc-manager/docs/x.md'], text: 'hello' },
  args_summary: 'one file, one named test',
  reason: 'AUTHORITY_REQUIRED',
  status: 'open',
};
const PROJECTED = {
  id: 'p_1',
  kind: 'approval',
  capability: 'file_write',
  args_summary: 'one file, one named test',
  reason: 'AUTHORITY_REQUIRED',
  status: 'open',
};

function renderAndFind(h, projected, cls) {
  h.ctx.renderPending([projected], undefined);
  const button = walk(h.host).find((node) => node.className === cls);
  assert.ok(button, 'the panel must render a ' + cls + ' button for an approval record');
  return button;
}

test('L1 - approving a record that has a capability DECIDES it before it EXECUTES it', async () => {
  const h = harness([RECORD]);
  renderAndFind(h, PROJECTED, 'pending-yes').click();
  await settle();
  const order = h.calls.map((call) => call.url);
  const decidedAt = order.indexOf('/api/pending/decide');
  const executedAt = order.indexOf('/api/pending/execute');
  assert.notEqual(decidedAt, -1, 'the approval must be DECIDED: ' + JSON.stringify(order));
  assert.notEqual(executedAt, -1, 'the approved action must be EXECUTED: ' + JSON.stringify(order));
  assert.ok(decidedAt < executedAt, 'decide must come before execute: ' + JSON.stringify(order));
});

test('L2 - the approved action actually runs, with the RECORD arguments', async () => {
  const h = harness([RECORD]);
  renderAndFind(h, PROJECTED, 'pending-yes').click();
  await settle();
  assert.equal(h.executed.length, 1, 'the operator approval must run the action exactly once');
  assert.equal(h.executed[0].capability, 'file_write');
  assert.deepEqual(h.executed[0].args, RECORD.args, 'the arguments must come from the record');
  assert.equal(h.store.get('p_1').status, 'approved');
});

test('L3 - the panel never sends a capability or arguments to /execute, only the id', async () => {
  const h = harness([RECORD]);
  renderAndFind(h, PROJECTED, 'pending-yes').click();
  await settle();
  const executeCall = h.calls.find((call) => call.url === '/api/pending/execute');
  assert.ok(executeCall, 'the execute call must have been made');
  assert.deepEqual(executeCall.body, { id: 'p_1' }, 'execute must carry the id and nothing else');
  for (const call of h.calls) {
    const body = call.body || {};
    assert.equal(body.capability, undefined, 'no call may carry a capability');
    assert.equal(body.args, undefined, 'no call may carry arguments');
  }
});

test('L4 - a denied record is decided denied and never executed', async () => {
  const h = harness([RECORD]);
  renderAndFind(h, PROJECTED, 'pending-no').click();
  await settle();
  assert.equal(h.store.get('p_1').status, 'denied');
  assert.equal(h.executed.length, 0, 'a denial must never run the action');
  assert.equal(h.calls.some((call) => call.url === '/api/pending/execute'), false);
});

test('L5 - an approval with no capability is decided and not executed', async () => {
  const bare = { id: 'p_2', kind: 'approval', capability: null, args_summary: 'none', reason: 'AUTHORITY_REQUIRED', status: 'open' };
  const h = harness([bare]);
  renderAndFind(h, { ...bare }, 'pending-yes').click();
  await settle();
  assert.equal(h.store.get('p_2').status, 'approved');
  assert.equal(h.executed.length, 0, 'there is nothing to execute without a capability');
  assert.equal(h.calls.some((call) => call.url === '/api/pending/execute'), false);
});

test('L6 - the panel reports the real outcome of the approval', async () => {
  const h = harness([RECORD]);
  const button = renderAndFind(h, PROJECTED, 'pending-yes');
  button.click();
  await settle();
  const item = button.closest('.pending-item');
  assert.ok(item, 'the button must live inside a pending item');
  const note = walk(item).find((node) => String(node.className || '').startsWith('pending-note'));
  assert.ok(note, 'the panel must tell the operator what happened');
  assert.equal(note.textContent, 'RESULT: EXECUTED');
});

const SEAM_RECORD = {
  id: 'p_seam',
  kind: 'approval',
  capability: 'file_write',
  args: { paths: ['E:/pc-manager/docs/x.md'], text: 'hello' },
  args_summary: 'one file, one named test',
  reason: 'APPROVAL_REQUIRED',
  status: 'open',
  context: { surface: 'harness-seam', mission_id: 'mission-1', tool_id: 'file_write', tier: 'local' },
};
const SEAM_PROJECTED = { ...SEAM_RECORD, args_withheld: true };
delete SEAM_PROJECTED.args;

test('L7 - a seam record is executed through the harness route and never the workstation route', async () => {
  const h = harness([SEAM_RECORD]);
  renderAndFind(h, SEAM_PROJECTED, 'pending-yes').click();
  await settle();
  const urls = h.calls.map((call) => call.url);
  assert.equal(urls.includes('/api/harness/pending/execute'), true, 'the seam record must reach the seam route: ' + JSON.stringify(urls));
  assert.equal(urls.includes('/api/pending/execute'), false, 'a seam record must never reach the workstation route');
  assert.equal(h.executed.length, 1, 'the approved call must run exactly once');
  assert.equal(h.executed[0].seam, true, 'the seam route is the one that ran it');
});

test('L8 - a workstation record still uses the workstation route', async () => {
  const h = harness([RECORD]);
  renderAndFind(h, PROJECTED, 'pending-yes').click();
  await settle();
  const urls = h.calls.map((call) => call.url);
  assert.equal(urls.includes('/api/pending/execute'), true, 'the workstation record must keep its own route: ' + JSON.stringify(urls));
  assert.equal(urls.includes('/api/harness/pending/execute'), false, 'a workstation record must never reach the seam route');
});

test('L9 - the harness execute call carries the id and nothing else', async () => {
  const h = harness([SEAM_RECORD]);
  renderAndFind(h, SEAM_PROJECTED, 'pending-yes').click();
  await settle();
  const call = h.calls.find((entry) => entry.url === '/api/harness/pending/execute');
  assert.ok(call, 'the seam route must have been called');
  assert.deepEqual(call.body, { id: 'p_seam' }, 'the seam route must carry the id and nothing else');
  for (const entry of h.calls) {
    const body = entry.body || {};
    assert.equal(body.capability, undefined, 'no call may carry a capability');
    assert.equal(body.args, undefined, 'no call may carry arguments');
  }
});

test('L10 - a refused execution is reported by its own reason, never as a success', async () => {
  // The seam answered 200 and refused the call: the operator must read WHY.
  const record = { ...SEAM_RECORD, context: { ...SEAM_RECORD.context, outcome: 'refused' } };
  const h = harness([record]);
  const button = renderAndFind(h, { ...SEAM_PROJECTED, context: record.context }, 'pending-yes');
  button.click();
  await settle();
  const item = button.closest('.pending-item');
  assert.ok(item, 'the button must live inside a pending item');
  const note = walk(item).find((node) => String(node.className || '').startsWith('pending-note'));
  assert.ok(note, 'the panel must tell the operator what happened');
  assert.equal(note.textContent, 'RESULT: FILE_WRITE_NO_BUS');
});
