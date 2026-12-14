import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';

const HERE = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const ROOT = path.resolve(HERE, '..');
const HARNESS = path.join(ROOT, 'src', 'harness');

// Every case loads its module INSIDE the test so a missing module fails the
// case that needs it instead of aborting the whole file. A RED proof that
// cannot report a case count is not a RED proof.
async function loadModule(file) {
  const target = path.join(HARNESS, file);
  try { return await import(pathToFileURL(target).href); } catch (err) { return { __load_error: String(err && err.message ? err.message : err) }; }
}

function sha256(text) { return crypto.createHash('sha256').update(String(text), 'utf8').digest('hex'); }

// A FAKE BUS THAT MIRRORS THE REAL ENVELOPE SHAPE of src/workstation/index.mjs:
// invoke() returns { ok, name, result } on success and { ok:false, error } on
// failure, and the result key is absent on failure.
function makeBus(dir, { testExitCode = 0 } = {}) {
  const calls = [];
  const wrap = (name, result) => ({ ok: true, name, result });
  const invoke = async (name, args) => {
    calls.push({ name, args, approved: false });
    if (name === 'fs_read') {
      const p = args.path;
      if (!fs.existsSync(p)) return { ok: false, name, error: 'NOT_FOUND' };
      // The real fs_read returns a bounded listing for a directory
      // (src/workstation/v0/fs.mjs). The workspace projection asks the bus for
      // the declared root, so a fake bus that reads a directory as a file makes
      // the projection fail with a reason the product never produces.
      if (fs.statSync(p).isDirectory()) {
        const entries = fs.readdirSync(p, { withFileTypes: true })
          .slice(0, 100)
          .map((e) => ({ name: e.name, type: e.isDirectory() ? 'dir' : 'file' }));
        return wrap(name, {
          ok: true,
          path: p,
          kind: 'directory',
          entries,
          truncated: entries.length >= 100,
          note: 'directory listing; call fs_read with a file path to read contents',
        });
      }
      const text = fs.readFileSync(p, 'utf8');
      return wrap(name, { ok: true, path: p, text, bytes: text.length, sha256: sha256(text) });
    }
    if (name === 'fs_hash') {
      const p = args.path;
      if (!fs.existsSync(p)) return wrap(name, { ok: true, path: p, exists: false, sha256: null, bytes: 0 });
      const buf = fs.readFileSync(p);
      return wrap(name, { ok: true, path: p, exists: true, bytes: buf.length, sha256: sha256(buf) });
    }
    return { ok: false, name, error: 'UNSUPPORTED' };
  };
  const invokeOperatorApproved = async (name, args) => {
    calls.push({ name, args, approved: true });
    if (name === 'fs_write') {
      const p = args.path;
      fs.mkdirSync(path.dirname(p), { recursive: true });
      fs.writeFileSync(p, String(args.text), 'utf8');
      return wrap(name, { ok: true, path: p, bytes: Buffer.byteLength(String(args.text)), mode: 'replace', sha256: sha256(args.text) });
    }
    if (name === 'terminal_execute') {
      return wrap(name, { env: 'windows', kind: 'windows', argv: args.argv, code: testExitCode, stdout: testExitCode === 0 ? '# pass 1' : '# fail 1', stderr: '', timedOut: false, error: null, ms: 5 });
    }
    return { ok: false, name, error: 'UNSUPPORTED' };
  };
  return { invoke, invokeOperatorApproved, calls };
}

function scratch() { return fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-phase4-')); }

test('case 1 - the own-computer module exports the plan, the contract builder and the fetcher builder', async () => {
  const mod = await loadModule('own-computer.mjs');
  assert.equal(mod.__load_error, undefined, 'own-computer.mjs must load: ' + String(mod.__load_error));
  assert.equal(typeof mod.OWN_COMPUTER_SOURCE_PLAN, 'object');
  assert.equal(typeof mod.buildOwnComputerContract, 'function');
  assert.equal(typeof mod.buildOwnComputerFetchers, 'function');
});

test('case 2 - the source plan covers the six minimum source kinds exactly once', async () => {
  const mod = await loadModule('own-computer.mjs');
  assert.equal(mod.__load_error, undefined);
  const kinds = mod.OWN_COMPUTER_SOURCE_PLAN.map((s) => s.kind).sort();
  assert.deepEqual(kinds, ['git', 'process', 'resource', 'session', 'terminal', 'workspace']);
});

test('case 3 - the terminal source is declared UNAVAILABLE with a reason and names no bus capability', async () => {
  const mod = await loadModule('own-computer.mjs');
  assert.equal(mod.__load_error, undefined);
  const terminal = mod.OWN_COMPUTER_SOURCE_PLAN.find((s) => s.kind === 'terminal');
  assert.ok(terminal, 'the terminal source must be declared');
  assert.equal(terminal.bus_capability, null, 'the terminal source must not name a capability that does not exist');
  assert.equal(typeof terminal.unavailable_reason, 'string');
  assert.ok(terminal.unavailable_reason.length > 0, 'the unavailable terminal source must say why');
});

test('case 4 - the contract builder declares all six sources with a scope and a grant', async () => {
  const mod = await loadModule('own-computer.mjs');
  assert.equal(mod.__load_error, undefined);
  const contract = mod.buildOwnComputerContract({ scope: { root: 'E:/pc-manager', paths: ['E:/pc-manager/AGENT_NOTES.md'] }, grant: { approved_by: 'operator', at: '2026-12-03T00:00:00.000Z', mission: 'phase4' } });
  const declared = contract.sources ? [...contract.sources.keys()] : [];
  assert.equal(declared.length, 6);
  for (const source of contract.sources.values()) {
    assert.ok(source.scope && typeof source.scope === 'object', source.id + ' must declare a scope');
    assert.ok(source.grant && source.grant.approved_by, source.id + ' must carry a grant');
  }
});

test('case 5 - every projected source names the bus capability, its arguments and the observation time', async () => {
  const mod = await loadModule('own-computer.mjs');
  assert.equal(mod.__load_error, undefined);
  const dir = scratch();
  const bus = makeBus(dir);
  const contract = mod.buildOwnComputerContract({ scope: { root: dir, paths: [path.join(dir, 'note.txt')] }, grant: { approved_by: 'operator', at: '2026-12-03T00:00:00.000Z', mission: 'phase4' } });
  const fetchers = mod.buildOwnComputerFetchers({ bus, roots: [dir], repo: dir, session: () => ({ conversation: 'phase4' }) });
  const projection = await contract.project({ fetchers });
  const workspace = projection.sources.find((s) => s.id === 'workspace');
  assert.ok(workspace, 'the workspace source must be projected');
  assert.equal(workspace.error, null, 'the workspace source must project without an error: ' + String(workspace.error));
  assert.equal(typeof workspace.payload.capability, 'string');
  assert.ok(workspace.payload.args && typeof workspace.payload.args === 'object');
  assert.equal(typeof workspace.payload.observed_at, 'string');
  const terminal = projection.sources.find((s) => s.id === 'terminal');
  assert.equal(terminal.payload.unavailable_reason !== null, true, 'the terminal projection must carry its unavailable reason');
});

test('case 6 - a targeted request reads ONE source and does not fetch the others', async () => {
  const mod = await loadModule('context.mjs');
  assert.equal(mod.__load_error, undefined);
  const calls = [];
  const contract = new mod.ContextContract();
  contract.declare({ id: 'workspace', kind: 'workspace', scope: { root: 'E:/proj' }, read_class: 'read', grant: { approved_by: 'operator', at: 'now' } });
  contract.declare({ id: 'git', kind: 'git', scope: { root: 'E:/proj' }, read_class: 'read', grant: { approved_by: 'operator', at: 'now' } });
  const fetchers = {
    workspace: async () => { calls.push('workspace'); return { answer: 'w' }; },
    git: async () => { calls.push('git'); return { answer: 'g' }; },
  };
  const answer = await contract.request('E:/proj/file.txt', { fetchers });
  assert.equal(answer.ok, true);
  assert.equal(answer.source, 'workspace');
  assert.deepEqual(calls, ['workspace'], 'a request must not fetch any source other than the one that answers it');
});

test('case 7 - the write-path module exports createScopedWritePath', async () => {
  const mod = await loadModule('write-path.mjs');
  assert.equal(mod.__load_error, undefined, 'write-path.mjs must load: ' + String(mod.__load_error));
  assert.equal(typeof mod.createScopedWritePath, 'function');
});

test('case 8 - a scope with two target files is refused', async () => {
  const mod = await loadModule('write-path.mjs');
  assert.equal(mod.__load_error, undefined);
  const dir = scratch();
  const wp = mod.createScopedWritePath({ bus: makeBus(dir), roots: [dir], checkpointRoot: path.join(dir, 'checkpoints') });
  const scope = wp.scope({ paths: [path.join(dir, 'a.txt'), path.join(dir, 'b.txt')], test: { argv: ['node', '--test', 'x.mjs'], cwd: dir } });
  assert.equal(scope.ok, false);
  assert.equal(scope.error, 'SCOPE_MULTIPLE_FILES');
});

test('case 9 - a scope without a named test is refused', async () => {
  const mod = await loadModule('write-path.mjs');
  assert.equal(mod.__load_error, undefined);
  const dir = scratch();
  const wp = mod.createScopedWritePath({ bus: makeBus(dir), roots: [dir], checkpointRoot: path.join(dir, 'checkpoints') });
  const scope = wp.scope({ paths: [path.join(dir, 'a.txt')] });
  assert.equal(scope.ok, false);
  assert.equal(scope.error, 'SCOPE_TEST_REQUIRED');
});

test('case 10 - the scoped write writes one file, checkpoints the prior bytes and receipts the hashes', async () => {
  const mod = await loadModule('write-path.mjs');
  assert.equal(mod.__load_error, undefined);
  const dir = scratch();
  const target = path.join(dir, 'target.txt');
  fs.writeFileSync(target, 'ORIGINAL', 'utf8');
  const bus = makeBus(dir);
  const wp = mod.createScopedWritePath({ bus, roots: [dir], checkpointRoot: path.join(dir, 'checkpoints') });
  const scope = wp.scope({ paths: [target], test: { argv: ['node', '--test', 'named.test.mjs'], cwd: dir } });
  assert.equal(scope.ok, true, String(scope.error));
  const receipt = await wp.execute({ scope: scope.scope, text: 'PATCHED', approval: { by: 'operator' } });
  assert.equal(receipt.state, 'COMPLETE', JSON.stringify(receipt));
  assert.deepEqual(receipt.files_written, [target]);
  assert.equal(receipt.before.sha256, sha256('ORIGINAL'));
  assert.equal(receipt.after.sha256, sha256('PATCHED'));
  assert.notEqual(receipt.before.sha256, receipt.after.sha256);
  assert.equal(receipt.test.exit_code, 0);
  assert.ok(receipt.checkpoint.path, 'the receipt must name the checkpoint');
  assert.equal(fs.readFileSync(receipt.checkpoint.path, 'utf8'), 'ORIGINAL', 'the checkpoint must hold the prior bytes');
});

test('case 11 - a failing named test does NOT silently revert and the checkpoint is kept', async () => {
  const mod = await loadModule('write-path.mjs');
  assert.equal(mod.__load_error, undefined);
  const dir = scratch();
  const target = path.join(dir, 'target.txt');
  fs.writeFileSync(target, 'ORIGINAL', 'utf8');
  const bus = makeBus(dir, { testExitCode: 1 });
  const wp = mod.createScopedWritePath({ bus, roots: [dir], checkpointRoot: path.join(dir, 'checkpoints') });
  const scope = wp.scope({ paths: [target], test: { argv: ['node', '--test', 'named.test.mjs'], cwd: dir } });
  const receipt = await wp.execute({ scope: scope.scope, text: 'PATCHED', approval: { by: 'operator' } });
  assert.equal(receipt.state, 'FAILED_TEST');
  assert.equal(receipt.test.exit_code, 1);
  assert.equal(fs.readFileSync(target, 'utf8'), 'PATCHED', 'a failed test must not auto-revert the file');
  assert.ok(fs.existsSync(receipt.checkpoint.path), 'the checkpoint must survive a failed test');
});

test('case 12 - restore returns the file to its before hash', async () => {
  const mod = await loadModule('write-path.mjs');
  assert.equal(mod.__load_error, undefined);
  const dir = scratch();
  const target = path.join(dir, 'target.txt');
  fs.writeFileSync(target, 'ORIGINAL', 'utf8');
  const bus = makeBus(dir);
  const wp = mod.createScopedWritePath({ bus, roots: [dir], checkpointRoot: path.join(dir, 'checkpoints') });
  const scope = wp.scope({ paths: [target], test: { argv: ['node', '--test', 'named.test.mjs'], cwd: dir } });
  const receipt = await wp.execute({ scope: scope.scope, text: 'PATCHED', approval: { by: 'operator' } });
  const restored = await wp.restore({ receipt, approval: { by: 'operator' } });
  assert.equal(restored.ok, true, JSON.stringify(restored));
  assert.equal(restored.after.sha256, receipt.before.sha256);
  assert.equal(fs.readFileSync(target, 'utf8'), 'ORIGINAL');
});

test('case 13 - the egress guard records a blocked outbound attempt and restores fetch afterwards', async () => {
  const mod = await loadModule('egress-guard.mjs');
  assert.equal(mod.__load_error, undefined, 'egress-guard.mjs must load: ' + String(mod.__load_error));
  assert.equal(typeof mod.withEgressGuard, 'function');
  const before = globalThis.fetch;
  let caught = null;
  const result = await mod.withEgressGuard(async () => {
    try { await globalThis.fetch('http://127.0.0.1:9/'); } catch (err) { caught = String(err && err.message ? err.message : err); }
    return 'done';
  });
  assert.equal(result.result, 'done');
  assert.equal(result.attempts_count, 1, 'the guard must record the blocked attempt');
  assert.equal(typeof result.attempts[0].api, 'string');
  assert.ok(caught && caught.length > 0, 'the blocked attempt must surface as an error');
  assert.equal(globalThis.fetch, before, 'the guard must restore the original fetch');
});

test('case 14 - a mission that reaches nothing records zero egress attempts', async () => {
  const mod = await loadModule('egress-guard.mjs');
  assert.equal(mod.__load_error, undefined);
  const result = await mod.withEgressGuard(async () => 42);
  assert.equal(result.result, 42);
  assert.equal(result.attempts_count, 0);
  assert.deepEqual(result.attempts, []);
});

// A FAKE BUS THAT REFUSES AT THE ASSIGNMENT GATE, shaped exactly like
// invokeCapability() in src/workstation/index.mjs: the denial envelope carries
// the whole gate decision beside `error` and has NO `result` key.
function refusingBus() {
  const denial = {
    ok: false,
    name: 'fs_read',
    error: 'PROJECT_NOT_ASSIGNED',
    assignment: {
      gated: true,
      tier: 'content-read',
      capability: 'fs_read',
      actor: 'unassigned',
      project: { name: 'pc-manager', path: 'E:\\pc-manager' },
      decision: 'DENIED',
      reason: 'PROJECT_NOT_ASSIGNED',
      detail: 'owned by minimax',
      live_owner: 'minimax',
      assignment_status: 'ACTIVE',
      checked_at: '2026-12-03T00:00:00.000Z',
    },
    authority: { class: 0, via: 'assignment-gate', assignment: 'DENIED' },
  };
  return { invoke: async () => denial, invokeOperatorApproved: async () => denial };
}

test('case 15 - a gate refusal projects the gate verdict, not only the error code', async () => {
  const mod = await loadModule('own-computer.mjs');
  assert.equal(mod.__load_error, undefined);
  assert.equal(typeof mod.gateRefusal, 'function', 'own-computer.mjs must export gateRefusal');
  const contract = mod.buildOwnComputerContract({ scope: { root: 'E:/pc-manager', paths: ['E:/pc-manager/AGENT_NOTES.md'] }, grant: { approved_by: 'operator', at: '2026-12-03T00:00:00.000Z', mission: 'phase4' } });
  const fetchers = mod.buildOwnComputerFetchers({ bus: refusingBus(), roots: ['E:/pc-manager'], repo: 'E:/pc-manager', namedFiles: ['E:/pc-manager/AGENT_NOTES.md'], session: () => ({ conversation: 'phase4' }) });
  const projection = await contract.project({ fetchers });
  const workspace = projection.sources.find((s) => s.id === 'workspace');
  assert.ok(workspace, 'the workspace source must be projected');
  assert.equal(workspace.payload.error, 'PROJECT_NOT_ASSIGNED');
  const refusal = workspace.payload.refusal;
  assert.ok(refusal, 'a refused source must carry the gate verdict, not only the code');
  assert.equal(refusal.refused_by, 'assignment');
  assert.equal(refusal.assignment.actor, 'unassigned', 'the projection must name the acting identity');
  assert.equal(refusal.assignment.live_owner, 'minimax', 'the projection must name the live owner');
  assert.equal(refusal.assignment.assignment_status, 'ACTIVE');
  assert.equal(refusal.assignment.tier, 'content-read');
  assert.equal(refusal.assignment.detail, 'owned by minimax', 'the projection must carry the gate detail');
  assert.equal(workspace.payload.calls[0].gate.assignment.reason, 'PROJECT_NOT_ASSIGNED');
});

test('case 16 - a projection nothing refused carries no refusal anywhere', async () => {
  const mod = await loadModule('own-computer.mjs');
  assert.equal(mod.__load_error, undefined);
  const dir = scratch();
  fs.writeFileSync(path.join(dir, 'note.txt'), 'hello', 'utf8');
  const contract = mod.buildOwnComputerContract({ scope: { root: dir, paths: [path.join(dir, 'note.txt')] }, grant: { approved_by: 'operator', at: '2026-12-03T00:00:00.000Z', mission: 'phase4' } });
  const fetchers = mod.buildOwnComputerFetchers({ bus: makeBus(dir), roots: [dir], repo: dir, namedFiles: [path.join(dir, 'note.txt')], session: () => ({ conversation: 'phase4' }) });
  const projection = await contract.project({ fetchers });
  for (const source of projection.sources) {
    assert.equal(source.payload.refusal, null, source.id + ' must carry no refusal when the bus refused nothing');
    for (const call of source.payload.calls) {
      assert.equal(call.gate, null, source.id + ' call ' + call.capability + ' must carry no gate verdict');
    }
  }
});
