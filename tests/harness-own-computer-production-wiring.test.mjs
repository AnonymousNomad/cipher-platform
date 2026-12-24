import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';

// THE PRODUCTION OWN COMPUTER IS WIRED, SCOPED AND GATED.
//
// MEASURED 2026-12-05, and every line below is why a law exists:
//   * no production service bound an own computer, so an approved file_write
//     answered FILE_WRITE_NO_BUS;
//   * src/containment.mjs projectRoots() returns 31 roots on this machine and
//     every one is a DISCOVERY-SCAN entry (status DISCOVERED_UNASSIGNED) owned
//     by six different workers, so 'every registered project' is not a scope an
//     actor may act on and the first root would be arbitrary;
//   * the seam refuses any non-local execution once an own computer is bound
//     (OWN_COMPUTER_REQUIRES_LOCAL_EXECUTION), so binding one to the cloud seam
//     would refuse every cloud mission;
//   * the write path reported a gate refusal on its before-hash as
//     TARGET_NOT_FOUND, so a refusal could reach the operator as a missing file.
//
// THE LAWS: one operator-configured project; the real workstation bus; no own
// computer at all when nothing is configured; the local seam only; and an
// approved write either lands with a checkpoint, a named test and measured
// hashes, or is refused by the refusing gate's own code with nothing written.
//
// L12 IS A GUARD, NOT NEW BEHAVIOUR: it is green before the module exists,
// because the cloud seam must stay exactly as it is.

const HERE = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const ROOT = path.resolve(HERE, '..');
const HARNESS = path.join(ROOT, 'src', 'harness');
const SRC = path.join(ROOT, 'src');

// ISOLATED STATE. The Cipher home, the mission root and the Mesh root are all
// scratch, so nothing here is the operator's live ledger, live home or live
// project registry.
const SCRATCH = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-own-computer-wiring-'));
const HOME = path.join(SCRATCH, 'home');
const MISSIONS = path.join(SCRATCH, 'missions');
const MESH_ROOT = path.join(SCRATCH, 'harness');
const PROJECT = path.join(SCRATCH, 'wiring-proj');
const OTHER = path.join(SCRATCH, 'other-proj');
const OUTSIDE = path.join(SCRATCH, 'outside');
const GHOST = path.join(SCRATCH, 'not-a-project');
const CHECKPOINTS = path.join(HOME, 'state', 'write-checkpoints');

for (const dir of [path.join(HOME, 'state'), path.join(MESH_ROOT, 'mesh'), PROJECT, OTHER, OUTSIDE]) {
  fs.mkdirSync(dir, { recursive: true });
}
fs.writeFileSync(path.join(PROJECT, 'target.txt'), 'BEFORE', 'utf8');
fs.writeFileSync(path.join(OTHER, 'target.txt'), 'OTHER-BEFORE', 'utf8');
fs.writeFileSync(path.join(OUTSIDE, 'target.txt'), 'OUTSIDE-BEFORE', 'utf8');

// THE MESH LEDGER THE GATE READS. wiring-proj is this actor's; other-proj is
// another worker's.
fs.writeFileSync(path.join(MESH_ROOT, 'mesh', 'team-state.json'), JSON.stringify({
  policy: { defaultMutation: 'DENY_UNLESS_ASSIGNED' },
  assignments: [
    { project: 'wiring-proj', owner: 'minimax', status: 'ACTIVE' },
    { project: 'other-proj', owner: 'luna', status: 'ACTIVE' },
  ],
}), 'utf8');
fs.writeFileSync(path.join(MESH_ROOT, 'PROJECT_INDEX.json'), JSON.stringify({
  projects: [{ name: 'wiring-proj', path: PROJECT }, { name: 'other-proj', path: OTHER }],
}), 'utf8');
fs.writeFileSync(path.join(HOME, 'state', 'projects.json'), JSON.stringify({
  projects: [{ name: 'wiring-proj', path: PROJECT }, { name: 'other-proj', path: OTHER }],
}), 'utf8');
// THE STORAGE PROJECTION THE PRODUCT ITSELF PERSISTS. A scratch home has no
// probe history, so the fixture supplies the evidence the gate reads when the
// live probe cannot answer; the gate still decides.
fs.writeFileSync(path.join(HOME, 'state', 'storage-projection.json'), JSON.stringify({
  schema: 'cipher-storage-health/1',
  ts: new Date().toISOString(),
  disks: [],
  volumes: [{ letter: 'C:', classification: 'HEALTHY' }],
}), 'utf8');

process.env.CIPHER_HOME = HOME;
process.env.CIPHER_MISSION_ROOT = MISSIONS;
process.env.WORKER_HARNESS_ROOT = MESH_ROOT;
process.env.CIPHER_PRODUCTION = '0';
process.env.CIPHER_ACTOR_WORKER = 'minimax';
process.env.CIPHER_HARNESS_PROJECT = PROJECT;

const TEST_ARGV = [process.execPath, '-e', 'process.exit(0)'];

function sha256(text) { return crypto.createHash('sha256').update(String(text), 'utf8').digest('hex'); }

// Every case loads the module INSIDE the case, so a missing module fails the
// case that needs it instead of aborting the whole file. A RED proof that
// cannot report a case count is not a RED proof.
async function loadModule(file) {
  const target = path.join(HARNESS, file);
  try { return await import(pathToFileURL(target).href); } catch (err) { return { __load_error: String(err && err.message ? err.message : err) }; }
}

async function factory() {
  const mod = await loadModule('production-own-computer.mjs');
  assert.equal(mod.__load_error, undefined, 'production-own-computer.mjs must load: ' + String(mod.__load_error));
  return mod;
}

function withProject(value, fn) {
  const previous = process.env.CIPHER_HARNESS_PROJECT;
  if (value === null) delete process.env.CIPHER_HARNESS_PROJECT;
  else process.env.CIPHER_HARNESS_PROJECT = value;
  try { return fn(); } finally {
    if (previous === undefined) delete process.env.CIPHER_HARNESS_PROJECT;
    else process.env.CIPHER_HARNESS_PROJECT = previous;
  }
}

// ONE ASK, THE OPERATOR'S DECISION, THEN THE EXECUTION - the whole product path.
async function askThenApprove(service, pending, { objective, files, text, namedTest }) {
  const out = await service.runMission({
    objective,
    acceptance_criteria: ['the matrix asked and the operator decided'],
    model: { id: 'wiring-local', tier: 'local', execution: 'local' },
    plan: [{ tool: 'file_write', args: { files, text, test: namedTest } }],
  });
  const runId = out.run && out.run.run_id;
  const record = pending.listPending({ status: 'open', limit: 50 }).find((r) => r.run_id === runId);
  assert.ok(record, 'the ASK must open a pending record for this run: ' + JSON.stringify(out.error || null));
  pending.decidePending(record.id, { decision: 'approved', by: 'operator' });
  const executed = await service.executeApproved(record.id);
  return { out, record, executed };
}

test('L1 - the module exports the factory and names its schema', async () => {
  const mod = await factory();
  assert.equal(typeof mod.createProductionOwnComputer, 'function');
  assert.equal(typeof mod.PRODUCTION_OWN_COMPUTER_SCHEMA, 'string');
  assert.ok(mod.PRODUCTION_OWN_COMPUTER_SCHEMA.length > 0);
});

test('L2 - with no configured project there is no own computer at all', async () => {
  const mod = await factory();
  assert.equal(withProject(null, () => mod.createProductionOwnComputer()), null);
});

test('L3 - a blank or relative value is refused instead of resolved against the working directory', async () => {
  const mod = await factory();
  for (const value of ['', '   ', 'wiring-proj', 'sub/dir']) {
    assert.equal(withProject(value, () => mod.createProductionOwnComputer()), null, 'value ' + JSON.stringify(value) + ' must be refused');
  }
});

test('L4 - the operator exclusion never becomes a root', async () => {
  const mod = await factory();
  const gate = await import(pathToFileURL(path.join(SRC, 'workstation', 'v0', 'assignment.mjs')).href);
  const excluded = gate.EXCLUDED_PATHS[0];
  assert.equal(withProject(excluded, () => mod.createProductionOwnComputer()), null);
  assert.equal(withProject(path.join(excluded, 'nested'), () => mod.createProductionOwnComputer()), null);
});

test('L5 - building it creates the checkpoint root and nothing else under Cipher home state', async () => {
  const mod = await factory();
  fs.rmSync(CHECKPOINTS, { recursive: true, force: true });
  const before = fs.readdirSync(path.join(HOME, 'state')).sort();
  assert.equal(before.includes('write-checkpoints'), false, 'the checkpoint root must not exist before the factory runs');
  withProject(null, () => mod.createProductionOwnComputer());
  assert.deepEqual(fs.readdirSync(path.join(HOME, 'state')).sort(), before, 'no own computer means no directory');
  const built = withProject(PROJECT, () => mod.createProductionOwnComputer());
  assert.ok(built);
  assert.deepEqual(fs.readdirSync(path.join(HOME, 'state')).sort(), before.concat(['write-checkpoints']).sort());
  assert.equal(fs.statSync(CHECKPOINTS).isDirectory(), true);
});

test('L6 - the scope is exactly the configured project, and the checkpoint root is Cipher home state', async () => {
  const mod = await factory();
  const built = mod.createProductionOwnComputer();
  assert.ok(built, 'a configured project must build an own computer');
  assert.equal(built.root, path.resolve(PROJECT));
  assert.deepEqual(built.roots, [path.resolve(PROJECT)]);
  assert.equal(built.repo, path.resolve(PROJECT));
  assert.deepEqual(built.paths, []);
  assert.deepEqual(built.namedFiles, []);
  assert.equal(built.checkpointRoot, CHECKPOINTS);
});

test('L7 - the environment is read when the factory is called, not when the module loads', async () => {
  const mod = await factory();
  const other = withProject(OTHER, () => mod.createProductionOwnComputer());
  assert.equal(other.root, path.resolve(OTHER));
  const back = mod.createProductionOwnComputer();
  assert.equal(back.root, path.resolve(PROJECT));
});

test('L8 - the bus is the real workstation and the assignment verdict travels on the envelope', async () => {
  const mod = await factory();
  const built = mod.createProductionOwnComputer();
  const envelope = await built.bus.invoke('fs_read', { roots: built.roots, path: built.root });
  assert.equal(envelope.ok, true, JSON.stringify(envelope.error || null));
  assert.equal(envelope.name, 'fs_read');
  assert.equal(envelope.result.kind, 'directory');
  assert.ok(envelope.assignment, 'the assignment verdict must travel on the envelope');
  assert.equal(envelope.assignment.decision, 'ALLOWED');
  assert.equal(envelope.assignment.reason, 'ACTIVE_ASSIGNMENT_MATCH');
  assert.equal(envelope.assignment.actor, 'minimax');
  assert.equal(envelope.assignment.tier, 'content-read');
  const approved = await built.bus.invokeOperatorApproved('fs_hash', { roots: built.roots, path: path.join(PROJECT, 'target.txt') });
  assert.equal(approved.ok, true, JSON.stringify(approved.error || null));
  assert.equal(approved.result.sha256, sha256('BEFORE'));
});

test('L9 - a project another worker owns is refused by the gate, by name, with the owner named', async () => {
  const mod = await factory();
  const built = withProject(OTHER, () => mod.createProductionOwnComputer());
  assert.ok(built, 'the module does not second-guess the gate');
  const envelope = await built.bus.invoke('fs_read', { roots: built.roots, path: built.root });
  assert.equal(envelope.ok, false);
  assert.equal(envelope.error, 'PROJECT_NOT_ASSIGNED');
  assert.equal(envelope.assignment.decision, 'DENIED');
  assert.equal(envelope.assignment.live_owner, 'luna');
  assert.equal(envelope.assignment.actor, 'minimax');
});

test('L10 - a configured path that is no registered project still builds, and the bus refuses it by name', async () => {
  const mod = await factory();
  const built = withProject(GHOST, () => mod.createProductionOwnComputer());
  assert.ok(built, 'the module must not probe the filesystem to decide');
  assert.equal(built.root, path.resolve(GHOST));
  const envelope = await built.bus.invoke('fs_read', { roots: built.roots, path: built.root });
  assert.equal(envelope.ok, false);
  assert.equal(envelope.error, 'PATH_OUTSIDE_ASSIGNED_SCOPE');
});

test('L11 - the local service binds it: a local mission projects the six own-computer sources through the real bus', async () => {
  const routes = await import(pathToFileURL(path.join(HARNESS, 'local-routes.mjs')).href);
  const result = await routes.localService.runMission({
    objective: 'prove the production own computer is bound on the local seam',
    acceptance_criteria: ['the context projection carries the machine'],
    model: { id: 'wiring-local', tier: 'local', execution: 'local' },
    plan: [{ tool: 'context_observe', args: {} }],
  });
  assert.equal(result.ok, true, JSON.stringify(result.error || null));
  const observe = result.run.calls.find((call) => call.tool_id === 'context_observe');
  assert.deepEqual(observe.result.sources.map((s) => s.id).sort(), ['git', 'process', 'resource', 'session', 'terminal', 'workspace']);
  const workspace = observe.result.sources.find((s) => s.id === 'workspace');
  assert.equal(workspace.error, null, 'the workspace source must read the configured project through the real bus');
  assert.equal(workspace.granted, true);
});

test('L12 - GUARD: the cloud seam is unchanged - a remote mission still runs and is handed no machine', async () => {
  // 2026-12-23 (WS-5 item 6): a provider-less remote mission is now refused
  // PROVIDER_REQUIRED by name. The no-machine guarantee is still proved through
  // the same cloudService on the explicit fixture lane (input.fixture), and the
  // refusal must not be the own-computer guard.
  const cloud = await import(pathToFileURL(path.join(SRC, 'cloud', 'routes.mjs')).href);
  const refused = await cloud.cloudService.runMission({
    objective: 'prove the cloud tier still refuses a provider-less mission',
    acceptance_criteria: ['the mission is refused by name'],
    model: { id: 'wiring-cloud', tier: 'cloud', execution: 'remote' },
    plan: [{ tool: 'context_observe', args: {} }],
  });
  assert.equal(refused.ok, false);
  assert.equal(refused.error, 'PROVIDER_REQUIRED');
  assert.notEqual(refused.error, 'OWN_COMPUTER_REQUIRES_LOCAL_EXECUTION');
  const result = await cloud.cloudService.runMission({
    objective: 'prove the cloud tier still runs after the local wiring',
    acceptance_criteria: ['the mission runs and the context carries no machine'],
    model: { id: 'wiring-cloud', tier: 'cloud', execution: 'remote' },
    plan: [{ tool: 'context_observe', args: {} }],
    fixture: true,
  });
  assert.notEqual(result.error, 'OWN_COMPUTER_REQUIRES_LOCAL_EXECUTION');
  assert.equal(result.ok, true, JSON.stringify(result.error || null));
  assert.equal(result.honesty.model_result, 'NOT_A_MODEL_RESULT');
  const observe = result.run.calls.find((call) => call.tool_id === 'context_observe');
  assert.deepEqual(observe.result.sources.map((s) => s.id), ['session']);
});

test('L13 - an approved write lands through the production own computer with a checkpoint, a named test and measured hashes', async () => {
  const routes = await import(pathToFileURL(path.join(HARNESS, 'local-routes.mjs')).href);
  const pending = await import(pathToFileURL(path.join(SRC, 'pending.mjs')).href);
  const target = path.join(PROJECT, 'target.txt');
  const { record, executed } = await askThenApprove(routes.localService, pending, {
    objective: 'write one scoped file through the production own computer',
    files: [target],
    text: 'AFTER',
    namedTest: { argv: TEST_ARGV, cwd: PROJECT },
  });
  const failure = executed.result && executed.result.error ? executed.result.error : (executed.error || null);
  assert.equal(executed.ok, true, JSON.stringify(failure) + ' ' + JSON.stringify(executed.result && executed.result.result ? executed.result.result.test : null));
  assert.equal(fs.readFileSync(target, 'utf8'), 'AFTER', 'the approved write must land');
  const receipt = executed.result.result;
  assert.equal(receipt.state, 'COMPLETE');
  assert.equal(receipt.before.sha256, sha256('BEFORE'));
  assert.equal(receipt.after.sha256, sha256('AFTER'));
  assert.deepEqual(receipt.files_written, [path.resolve(target)]);
  assert.equal(receipt.test.exit_code, 0, 'the named test must have run and passed: ' + String(receipt.test.output_tail || ''));
  assert.deepEqual(receipt.test.argv, TEST_ARGV);
  assert.equal(fs.existsSync(receipt.checkpoint.path), true, 'the checkpoint must exist on disk');
  assert.equal(fs.readFileSync(receipt.checkpoint.path, 'utf8'), 'BEFORE', 'the checkpoint must hold the prior bytes');
  assert.equal(executed.approval.by, 'operator');
  assert.equal(executed.approval.pending_id, record.id);
  assert.equal(executed.approval.tool_id, 'file_write');
  assert.equal(pending.getPending(record.id).result_at !== undefined, true, 'the outcome must be recorded on the record');
});

test('L14 - a write outside the configured project is refused by the product containment code and nothing is written', async () => {
  const routes = await import(pathToFileURL(path.join(HARNESS, 'local-routes.mjs')).href);
  const pending = await import(pathToFileURL(path.join(SRC, 'pending.mjs')).href);
  const target = path.join(OUTSIDE, 'target.txt');
  const { executed } = await askThenApprove(routes.localService, pending, {
    objective: 'propose a write outside the configured project',
    files: [target],
    text: 'SHOULD-NOT-LAND',
    namedTest: { argv: TEST_ARGV, cwd: PROJECT },
  });
  assert.equal(executed.ok, false);
  assert.equal(executed.result.error, 'PATH_ESCAPE');
  assert.equal(fs.readFileSync(target, 'utf8'), 'OUTSIDE-BEFORE');
});

test('L15 - an approved write into a project another worker owns is refused by the gate code, not as a missing target', async () => {
  const mod = await factory();
  const { createHarnessService } = await import(pathToFileURL(path.join(HARNESS, 'service.mjs')).href);
  const pending = await import(pathToFileURL(path.join(SRC, 'pending.mjs')).href);
  const bridgeMod = await import(pathToFileURL(path.join(HARNESS, 'pending-approval.mjs')).href);
  const ownComputer = withProject(OTHER, () => mod.createProductionOwnComputer());
  // Approval execution resolves its context only from the durable store, as the
  // production seams do (local-routes binds CIPHER_HOME/state/missions).
  const service = createHarnessService({ ownComputer, pending, missionJournalDir: path.join(HOME, 'state', 'missions') });
  const target = path.join(OTHER, 'target.txt');
  const { executed } = await askThenApprove(service, pending, {
    objective: 'propose a write into a project another worker owns',
    files: [target],
    text: 'SHOULD-NOT-LAND',
    namedTest: { argv: TEST_ARGV, cwd: OTHER },
  });
  assert.equal(executed.ok, false);
  assert.equal(executed.result.error, 'PROJECT_NOT_ASSIGNED', 'the gate refusal must not be flattened into TARGET_NOT_FOUND');
  const projected = bridgeMod.projectExecution(executed.result);
  assert.ok(projected.gate, 'the gate verdict must reach the operator: ' + JSON.stringify(projected));
  assert.equal(projected.gate.refused_by, 'assignment');
  assert.equal(projected.gate.assignment.live_owner, 'luna');
  assert.equal(fs.readFileSync(target, 'utf8'), 'OTHER-BEFORE');
});

test('L16 - the local route builds its own computer through the shared factory, so an unconfigured machine has none', async () => {
  const routes = await import(pathToFileURL(path.join(HARNESS, 'local-routes.mjs')).href);
  assert.equal(typeof routes.localRouteInternals.createOwnComputer, 'function');
  assert.equal(withProject(null, () => routes.localRouteInternals.createOwnComputer()), null);
  const built = routes.localRouteInternals.createOwnComputer();
  assert.equal(built.root, path.resolve(PROJECT));
});
