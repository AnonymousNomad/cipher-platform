import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';

// THE SEAM BINDS THE OWN-COMPUTER CONTEXT.
//
// The audit of 2026-12-03 recorded that the product declared exactly one hardcoded
// session source, so a mission's context projection never carried the machine. These
// cases lock the binding and the two refusals around it: a remote-execution mission must
// never receive this machine, and an own-computer option without a bus must fail at
// construction rather than silently project nothing.

// ISOLATED STATE. The seam and the kernel may read the Cipher home; the scratch home
// keeps the production CipherHome untouched.
const SCRATCH = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-own-computer-binding-'));
process.env.CIPHER_HOME = path.join(SCRATCH, 'home');
process.env.CIPHER_ACTOR_WORKER = process.env.CIPHER_ACTOR_WORKER || 'minimax';

const HERE = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const ROOT = path.resolve(HERE, '..');
const { createHarnessService } = await import(pathToFileURL(path.join(ROOT, 'src', 'harness', 'service.mjs')).href);

function sha256(text) { return crypto.createHash('sha256').update(String(text), 'utf8').digest('hex'); }

// A DETERMINISTIC STAND-IN FOR THE WORKSTATION BUS. It answers exactly the capabilities
// the own-computer plan declares and nothing else.
function fakeBus() {
  const calls = [];
  const wrap = (name, result) => ({ ok: true, name, result });
  const invoke = async (name, args) => {
    calls.push({ name, args });
    if (name === 'fs_read') {
      if (args.path === 'E:/proj') {
        return wrap(name, { ok: true, path: args.path, kind: 'directory', entries: [{ name: 'a.txt', type: 'file' }], truncated: false, note: 'directory listing; call fs_read with a file path to read contents' });
      }
      return wrap(name, { ok: true, path: args.path, text: 'HELLO', bytes: 5, sha256: sha256('HELLO') });
    }
    if (name === 'git_status') return wrap(name, { ok: true, repo: args.repo, head: 'abc123', branch: 'main', dirty: false });
    if (name === 'git_diff') return wrap(name, { ok: true, diff: '', code: 0, error: null });
    if (name === 'process_inspect') return wrap(name, { availability: 'ok', count: 1, top: [{ pid: 1 }] });
    if (name === 'device_state') return wrap(name, { host: 'test', cpu: {}, mem: {} });
    if (name === 'workstation_hardware') return wrap(name, { gpu: null, network: null });
    return { ok: false, name, error: 'UNSUPPORTED' };
  };
  return { invoke, invokeOperatorApproved: invoke, calls };
}

const LOCAL = { id: 'test-local', tier: 'local', execution: 'local' };

test('a local mission binds the six own-computer sources and reads them through the supplied bus', async () => {
  const bus = fakeBus();
  const service = createHarnessService({ ownComputer: { bus, root: 'E:/proj', paths: ['E:/proj/a.txt'], namedFiles: ['E:/proj/a.txt'] } });
  const result = await service.runMission({ objective: 'prove the seam binds the own-computer context', acceptance_criteria: ['a run record exists'], model: LOCAL });
  assert.equal(result.ok, true, JSON.stringify(result.error || null));
  const observe = result.run.calls.find((call) => call.tool_id === 'context_observe');
  assert.ok(observe, 'the default plan must call context_observe');
  assert.deepEqual(observe.result.sources.map((s) => s.id).sort(), ['git', 'process', 'resource', 'session', 'terminal', 'workspace']);
  for (const source of observe.result.sources) assert.equal(source.error, null, source.id + ' must project without an error');
  assert.ok(bus.calls.some((c) => c.name === 'fs_read'), 'the workspace source must read through the bus');
  assert.ok(bus.calls.some((c) => c.name === 'git_status'), 'the git source must read through the bus');
  assert.ok(bus.calls.some((c) => c.name === 'process_inspect'), 'the process source must read through the bus');
  assert.ok(bus.calls.some((c) => c.name === 'device_state'), 'the resource source must read through the bus');
  assert.equal(bus.calls.some((c) => c.name === 'terminal_execute'), false, 'no own-computer source may execute anything');
});

test('without the own-computer option the seam still declares only the session source', async () => {
  const service = createHarnessService({});
  const result = await service.runMission({ objective: 'prove the seam is unchanged without a bus', acceptance_criteria: ['a run record exists'], model: LOCAL });
  assert.equal(result.ok, true, JSON.stringify(result.error || null));
  const observe = result.run.calls.find((call) => call.tool_id === 'context_observe');
  assert.deepEqual(observe.result.sources.map((s) => s.id), ['session']);
});

test('a remote-execution mission is refused before any bus call when the own-computer context is configured', async () => {
  const bus = fakeBus();
  const service = createHarnessService({ ownComputer: { bus, root: 'E:/proj' } });
  const result = await service.runMission({ objective: 'prove a remote mission never receives this machine', acceptance_criteria: ['a run record exists'], model: { id: 'test-cloud', tier: 'cloud', execution: 'remote' } });
  assert.equal(result.ok, false);
  assert.equal(result.error, 'OWN_COMPUTER_REQUIRES_LOCAL_EXECUTION');
  assert.equal(result.detail, 'remote');
  assert.equal(bus.calls.length, 0, 'a refused mission must not read the machine');
});

test('an own-computer option without a bus fails at construction', () => {
  assert.throws(() => createHarnessService({ ownComputer: { root: 'E:/proj' } }), /OWN_COMPUTER_BUS_REQUIRED/);
});
