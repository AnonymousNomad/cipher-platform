import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

// THE LOCAL MODEL RECEIVES THE MACHINE IT WAS GIVEN - BOUNDED, AND NEVER OFF THIS MACHINE.
//
// MEASURED 2026-12-05, immediately after the production own computer was wired:
//   * src/harness/kernel.mjs:177 projects the contract on EVERY step and hands the whole
//     projection to provider.next();
//   * src/harness/local-provider.mjs stripped the payload with contextSummary(), so the prompt
//     carried only { id, kind, granted, error } per source;
//   * the seam's own tools cannot answer either: context_observe returns the same shape and no
//     seam tool reads the machine directly.
// So a local mission read this machine through the real bus and then told the model NOTHING about
// it. The requirement is that the model RECEIVE and USE workspace, git, process, resource and task
// context.
//
// THE LAWS: the local model receives a bounded digest of the machine; a huge diff cannot blow the
// prompt and says so; a refused or failed source invents nothing; no file contents travel; the
// context block stays inside a stated budget; the projection itself bounds the diff it reads; and
// the CLOUD provider keeps the original law - the machine payload never leaves this machine.

const HERE = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const ROOT = path.resolve(HERE, '..');
const { createLocalModelProvider } = await import(pathToFileURL(path.join(ROOT, 'src', 'harness', 'local-provider.mjs')).href);
const { createHarnessService, SERVICE_TOOLS } = await import(pathToFileURL(path.join(ROOT, 'src', 'harness', 'service.mjs')).href);
const { buildOwnComputerFetchers } = await import(pathToFileURL(path.join(ROOT, 'src', 'harness', 'own-computer.mjs')).href);

const RESIDENT_FILE = 'gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf';
const MISSION = { goal: 'read the machine', acceptance: ['the model saw the machine'] };
// THE BUDGET IS THE TEST'S OWN NUMBER, NOT THE IMPLEMENTATION'S CONSTANT.
const CONTEXT_BLOCK_BUDGET = 6000;

function certifiedGate() {
  return async () => ({
    certified: true,
    reason: 'CERTIFIED',
    build_id_expected: 'CERTIFIED-BUILD',
    build_id_observed: 'CERTIFIED-BUILD',
    model_file_name: RESIDENT_FILE,
    model_sha256_observed: 'a'.repeat(64),
    model_tie: { tier_id: 'cipher', label: 'Cipher (resident)', via: 'CERTIFIED_RESIDENT_PIN' },
  });
}

function makeProvider(capture) {
  return createLocalModelProvider({
    chat: async (opts) => {
      capture.push(opts);
      return { available: true, reply: 'DONE', usage: { prompt_tokens: 10, completion_tokens: 4 }, engine_build_id: 'CERTIFIED-BUILD' };
    },
    gate: certifiedGate(),
    parse: () => ({ kind: 'answer', text: 'DONE' }),
    sanitize: (args) => args,
    tools: SERVICE_TOOLS,
    model: 'cipher',
    endpoint: { host: '127.0.0.1', port: 8791 },
    now: () => 'AT',
  });
}

// A BUS THAT ANSWERS THE SIX OWN-COMPUTER SOURCES WITH THE SHAPES THE REAL BUS RETURNS.
function machineBus(overrides = {}) {
  const calls = [];
  const wrap = (name, result) => ({ ok: true, name, result });
  const invoke = async (name, args) => {
    calls.push({ name, args });
    if (overrides[name]) return overrides[name](args);
    if (name === 'fs_read') {
      if (args.path === 'E:/proj') {
        return wrap(name, { ok: true, path: args.path, kind: 'directory', entries: [{ name: 'a.txt', type: 'file' }, { name: 'src', type: 'dir' }], truncated: false, note: 'directory listing' });
      }
      return wrap(name, { ok: true, path: args.path, text: 'FILE-CONTENT-MARKER', bytes: 19, sha256: 'b'.repeat(64) });
    }
    if (name === 'git_status') return wrap(name, { ok: true, repo: args.repo, head: 'abc123', branch: 'main', dirty: true, tracked_changes: 2, untracked: 1, changes: 3 });
    if (name === 'git_diff') return wrap(name, { ok: true, diff: 'diff --git a/a.txt b/a.txt\n+AFTER', code: 0, error: null });
    if (name === 'process_inspect') return wrap(name, { availability: 'ok', count: 2, top: [{ pid: 11, name: 'node.exe', working_set_bytes: 1024 }, { pid: 12, name: 'cipher.exe', working_set_bytes: 2048 }] });
    if (name === 'device_state') return wrap(name, { host: 'laptop', cpu: { load_percent: 7 }, mem: { used_bytes: 123 } });
    if (name === 'workstation_hardware') return wrap(name, { gpu: { name: 'GTX 1060' }, network: null });
    return { ok: false, name, error: 'UNSUPPORTED' };
  };
  return { invoke, invokeOperatorApproved: invoke, calls };
}

function ownComputer(bus) {
  return { bus, root: 'E:/proj', roots: ['E:/proj'], repo: 'E:/proj', paths: ['E:/proj/a.txt'], namedFiles: ['E:/proj/a.txt'] };
}

async function firstPrompt(bus) {
  const capture = [];
  const provider = makeProvider(capture);
  const service = createHarnessService({ ownComputer: ownComputer(bus) });
  const result = await service.runMission({
    objective: MISSION.goal,
    acceptance_criteria: MISSION.acceptance,
    model: { id: 'cipher', tier: 'local', execution: 'local' },
    tier: 'local',
    execution: 'local',
    provider,
    maxSteps: 2,
  });
  assert.equal(result.ok, true, JSON.stringify(result.error || null));
  assert.equal(capture.length >= 1, true, 'the provider must have been asked for a decision');
  const sent = JSON.stringify(capture[0].messages);
  const user = capture[0].messages.find((m) => m.role === 'user').content;
  return { sent, user, context: JSON.parse(user).context };
}

test('L1 - a local mission hands the model the machine it was given: branch, head, workspace, processes, hardware', async () => {
  const { sent, context } = await firstPrompt(machineBus());
  assert.equal(sent.includes('abc123'), true, 'the git head the bus returned must reach the model');
  assert.equal(sent.includes('main'), true, 'the branch the bus returned must reach the model');
  assert.equal(sent.includes('a.txt'), true, 'the workspace listing the bus returned must reach the model');
  assert.equal(sent.includes('cipher.exe'), true, 'the process list the bus returned must reach the model');
  assert.equal(sent.includes('GTX 1060'), true, 'the hardware reading the bus returned must reach the model');
  assert.equal(sent.includes('+AFTER'), true, 'the diff the bus returned must reach the model');
  assert.equal(Array.isArray(context.sources), true);
  assert.deepEqual(context.sources.map((s) => s.id).sort(), ['git', 'process', 'resource', 'session', 'terminal', 'workspace']);
});

test('L2 - the digest is bounded: a half-megabyte diff cannot blow the prompt, and the reading says so', async () => {
  const huge = 'D'.repeat(500000) + 'END-OF-DIFF-MARKER';
  const bus = machineBus({ git_diff: () => ({ ok: true, name: 'git_diff', result: { ok: true, diff: huge, code: 0, error: null } }) });
  const { sent, context } = await firstPrompt(bus);
  assert.equal(sent.includes('END-OF-DIFF-MARKER'), false, 'the tail of an unbounded diff must not reach the model');
  assert.equal(sent.length < 60000, true, 'the whole prompt must stay small: ' + sent.length);
  assert.equal(JSON.stringify(context).length <= CONTEXT_BLOCK_BUDGET, true, 'the context block must stay inside the budget: ' + JSON.stringify(context).length);
  assert.equal(context.truncated, true, 'a clipped digest must say it was clipped');
  // The diff is 500,000 characters plus the 18-character tail marker. The first draft of this
  // law asserted '500000', which the reported length can never contain; it was corrected before
  // any implementation existed.
  assert.equal(sent.includes(String(huge.length)), true, 'the original size must be reported, not hidden');
});

test('L3 - a source the gate refused is reported as refused, and nothing is invented for it', async () => {
  const bus = machineBus({
    git_status: (args) => ({
      ok: false,
      name: 'git_status',
      error: 'PROJECT_NOT_ASSIGNED',
      assignment: { decision: 'DENIED', actor: 'cipher', project: 'pc-manager', live_owner: 'minimax', assignment_status: 'ACTIVE', tier: 'content-read', reason: 'PROJECT_NOT_ASSIGNED', detail: 'owned by minimax' },
    }),
  });
  const { sent, context } = await firstPrompt(bus);
  assert.equal(sent.includes('PROJECT_NOT_ASSIGNED'), true, 'the refusal code must reach the model');
  assert.equal(sent.includes('minimax'), true, 'the live owner the gate named must reach the model');
  const git = context.sources.find((s) => s.id === 'git');
  assert.equal(git.error, 'PROJECT_NOT_ASSIGNED');
  assert.equal(git.refusal && git.refusal.refused_by, 'assignment');
  assert.equal(sent.includes('abc123'), false, 'a refused source must not invent a head');
});

test('L4 - no file contents travel: the workspace reading is names, counts and hashes', async () => {
  const { sent } = await firstPrompt(machineBus());
  assert.equal(sent.includes('FILE-CONTENT-MARKER'), false, 'the text of a named file must never reach the model');
  assert.equal(sent.includes('b'.repeat(64)), true, 'the hash of a named file may travel');
});

test('L5 - the context block stays inside the stated budget with the real tool catalogue', async () => {
  const { context } = await firstPrompt(machineBus());
  const size = JSON.stringify(context).length;
  assert.equal(size <= CONTEXT_BLOCK_BUDGET, true, 'context block is ' + size + ' characters');
  assert.equal(context.schema, 'cipher-harness-context/1');
});

test('L6 - the own-computer git projection bounds the diff it reads from the bus', async () => {
  const huge = 'D'.repeat(500000) + 'END-OF-DIFF-MARKER';
  const bus = machineBus({ git_diff: () => ({ ok: true, name: 'git_diff', result: { ok: true, diff: huge, code: 0, error: null } }) });
  const fetchers = buildOwnComputerFetchers({ bus, roots: ['E:/proj'], repo: 'E:/proj' });
  const entry = await fetchers.git();
  const diff = entry.result.diff;
  assert.equal(diff.truncated, true, 'a diff over the cap must be truncated');
  assert.equal(diff.chars, huge.length, 'the original length must be reported');
  assert.equal(typeof diff.cap, 'number');
  assert.equal(diff.diff.length <= diff.cap, true, 'the kept text must be inside the cap');
  assert.equal(diff.diff.includes('END-OF-DIFF-MARKER'), false);
});

test('L7 - GUARD: the cloud provider still sends only the shape, so the machine never leaves this machine', async () => {
  const source = fs.readFileSync(path.join(ROOT, 'src', 'cloud', 'provider.mjs'), 'utf8');
  assert.equal(source.includes('context: contextSummary(projection)'), true, 'the cloud provider must still summarise the projection');
  const fn = source.slice(source.indexOf('function contextSummary'), source.indexOf('function contextSummary') + 700);
  assert.equal(fn.includes('payload'), false, 'the cloud summary must never read a payload');
});
