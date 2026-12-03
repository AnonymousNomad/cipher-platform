// PHASE 2 INSTRUMENT - one scored run per model per role on ONE instrument.
//
// HONESTY CLAIM, READ THIS FIRST:
// The provider is a DETERMINISTIC FIXTURE. No model was loaded, no provider
// was contacted, no credits were spent and nothing left the machine. Every
// run therefore carries model_result = NOT_A_MODEL_RESULT.
//
// What this instrument PROVES is the harness: the six registries, the policy
// gate, the own-computer context contract, the raw evidence format, the
// structural weakness patches, and the replay that reproduces a tool-call
// sequence with no model call.
//
// What it does NOT prove is any model score. The per-model scored runs stay
// NOT_RUN until a model load or a cloud credential is separately authorised.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  Registries,
  createKernel,
  ContextContract,
  replayRun,
  modelRegistryView,
  MODEL_ROLE_TABLE,
  harnessCodeFingerprint,
} from '../src/harness/index.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const STAMP = new Date().toISOString().replace(/[:.]/g, '-');
const OUT = path.join(ROOT, 'artifacts', 'harness-phase2-' + STAMP);
const REPO = 'E:/pc-manager';
const LOCAL_ARM = 'cipher';

// DECLARE THE ACTING WORKER TRUTHFULLY. The workstation's assignment gate
// reads CIPHER_ACTOR_WORKER and re-reads live ownership on every check. The
// commissioning default is 'glm-zcode', which no longer owns pc-manager: the
// mesh records minimax as the ACTIVE owner. This is an identity declaration,
// not a bypass - the gate still decides, and a denial is recorded as a denial.
process.env.CIPHER_ACTOR_WORKER = process.env.CIPHER_ACTOR_WORKER || 'minimax';
const ACTOR_WORKER = process.env.CIPHER_ACTOR_WORKER;

function nowIso() { return new Date().toISOString(); }
function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value, null, 2), 'utf8');
  return file;
}

// ---- the binding surface: the product's own tool bus if it loads ---------
let workstation = null;
let bindingSurface = 'workstation-invoke';
let bindingSurfaceError = null;
let v0 = null;
try {
  workstation = await import('../src/workstation/index.mjs');
} catch (err) {
  bindingSurface = 'v0-direct';
  bindingSurfaceError = String(err && err.message ? err.message : err);
  v0 = {
    git: await import('../src/workstation/v0/git.mjs'),
    runtime: await import('../src/workstation/v0/runtime.mjs'),
    device: await import('../src/workstation/caps/device-state.mjs'),
    fs: await import('../src/workstation/v0/fs.mjs'),
  };
}

// The instrument NEVER executes a terminal command. The terminal binding is
// disabled on purpose: a structural patch failure must not become a command.
async function invokeCapability(name, args) {
  if (name === 'terminal_execute') return { ok: false, error: 'BINDING_DISABLED_IN_INSTRUMENT' };
  if (name === 'network_probe') return { ok: false, error: 'BINDING_DISABLED_IN_INSTRUMENT' };
  if (name === 'file_write') return { ok: false, error: 'BINDING_DISABLED_IN_INSTRUMENT' };
  if (workstation) {
    const envelope = await workstation.invoke(name, args || {});
    return { ok: envelope && envelope.ok !== false, result: envelope && envelope.result !== undefined ? envelope.result : envelope, error: envelope ? envelope.error : null, receipt_id: envelope ? envelope.receipt_id : null, authority: envelope ? envelope.authority : null, assignment: envelope ? envelope.assignment : null };
  }
  if (name === 'git_status') return { ok: true, result: await v0.git.status(args || {}) };
  if (name === 'process_inspect') return { ok: true, result: await v0.runtime.processes() };
  if (name === 'device_state') return { ok: true, result: await v0.device.deviceState({ fresh: false }) };
  if (name === 'fs_read') return { ok: true, result: v0.fs.read(args || {}) };
  return { ok: false, error: 'UNKNOWN_BINDING', name };
}

// ---- registries ---------------------------------------------------------
const registries = new Registries();
const modelSkips = [];
for (const m of modelRegistryView()) {
  try {
    registries.register('model', {
      id: m.id,
      tier: m.tier,
      execution: m.execution,
      role: m.role,
      qualification_scope: m.qualification_scope,
      hosted_api_id: m.hosted_api_id || null,
      evidence_refs: m.evidence_refs,
    });
  } catch (err) {
    modelSkips.push({ id: m.id, error: String(err && err.message ? err.message : err) });
  }
}

const TOOLS = [
  { id: 'git_status', capability_class: 'read', execution: 'local', binding: { kind: 'workstation', name: 'git_status' }, egress: 'none' },
  { id: 'device_state', capability_class: 'read', execution: 'local', binding: { kind: 'workstation', name: 'device_state' }, egress: 'none' },
  { id: 'process_inspect', capability_class: 'read', execution: 'local', binding: { kind: 'workstation', name: 'process_inspect' }, egress: 'none' },
  { id: 'fs_read', capability_class: 'read', execution: 'local', binding: { kind: 'workstation', name: 'fs_read' }, egress: 'none' },
  { id: 'network_probe', capability_class: 'network', execution: 'remote', binding: { kind: 'internal', name: 'network_probe' }, egress: 'declared' },
  { id: 'file_write', capability_class: 'write-file', execution: 'local', binding: { kind: 'internal', name: 'file_write' }, egress: 'none' },
  { id: 'terminal_execute', capability_class: 'write-process', execution: 'local', binding: { kind: 'internal', name: 'terminal_execute' }, egress: 'none' },
];
for (const tool of TOOLS) registries.register('tool', tool);
registries.register('policy', { id: 'read', capability_class: 'read', decision: 'ALLOW', receipt_required: false });
registries.register('policy', { id: 'network', capability_class: 'network', decision: 'DENY', receipt_required: true });
registries.register('policy', { id: 'write-file', capability_class: 'write-file', decision: 'ASK', receipt_required: true });
registries.register('mission', {
  id: 'phase2-probe',
  goal: 'observe the machine through the declared context contract and record raw evidence',
  acceptance: ['git state observed', 'resource projection observed', 'process projection observed', 'replay reproduces the tool-call sequence'],
  steps: [],
  command_plan: ['node --version'],
});

// ---- the own-computer context contract ---------------------------------
const grant = { approved_by: 'operator', at: nowIso(), mission: 'phase-2-harness-instrument' };
const contract = new ContextContract();
contract.declare({ id: 'workspace', kind: 'workspace', scope: { root: REPO }, read_class: 'read', write_class: null, grant });
contract.declare({ id: 'git', kind: 'git', scope: { root: REPO }, read_class: 'read', write_class: null, grant });
contract.declare({ id: 'process', kind: 'process', scope: { filter: 'node' }, read_class: 'observe', write_class: null, grant });
contract.declare({ id: 'resource', kind: 'resource', scope: { selectors: ['cpu', 'ram', 'gpu'] }, read_class: 'read', write_class: null, grant });
contract.declare({ id: 'terminal', kind: 'terminal', scope: { sessions: 'none' }, read_class: 'observe', write_class: null, grant: null });
contract.declare({ id: 'session', kind: 'session', scope: { conversation: 'instrument' }, read_class: 'read', write_class: null, grant });

let currentKernel = null;
const fetchers = {
  workspace: async (src) => {
    const root = src.scope.root.endsWith('/') ? src.scope.root.slice(0, -1) : src.scope.root;
    const target = root + '/package.json';
    const r = await currentKernel.invokeTool('fs_read', { roots: [src.scope.root], path: target, maxBytes: 20000, rejectSymlinks: true }, {});
    const bytes = r.ok && r.result && typeof r.result.bytes === 'number' ? r.result.bytes : null;
    return { file: target, ok: r.ok, bytes, error: r.error || null };
  },
  git: async (src) => {
    const r = await currentKernel.invokeTool('git_status', { repo: src.scope.root }, {});
    return r.ok ? { ok: true, result: r.result } : { ok: false, error: r.error };
  },
  process: async () => {
    const r = await currentKernel.invokeTool('process_inspect', {}, {});
    return r.ok ? { ok: true, result: r.result } : { ok: false, error: r.error };
  },
  resource: async () => {
    const r = await currentKernel.invokeTool('device_state', {}, {});
    return r.ok ? { ok: true, result: r.result } : { ok: false, error: r.error };
  },
  session: async () => ({ conversation: 'phase-2 instrument', plan_of_record: 'none', prior_receipts: 0 }),
};

function fixtureProvider(plan) {
  let index = 0;
  return {
    id: 'fixture',
    model_result: 'NOT_A_MODEL_RESULT',
    async next() {
      if (index >= plan.length) return { done: true, text: 'fixture plan complete' };
      const step = plan[index];
      index += 1;
      return { tool: step.tool, args: step.args };
    },
  };
}

function planFor(modelId) {
  const plan = [
    { tool: 'git_status', args: { repo: REPO } },
    { tool: 'device_state', args: {} },
    { tool: 'process_inspect', args: {} },
  ];
  if (modelId === 'minimax-m3.1-flash') {
    plan.push({ tool: 'terminal_execute', args: { argv: ['node', '--version', 'a', 'b', 'c', 'd', 'e', 'f', 'g'] } });
  }
  return plan;
}

const codeSha256 = harnessCodeFingerprint([
  path.join(ROOT, 'src', 'models', 'registry.mjs'),
  path.join(ROOT, 'scripts', 'harness-phase2-instrument.mjs'),
]);

const runs = [];
const arms = [];
for (const entry of MODEL_ROLE_TABLE) {
  const cloudArm = registries.has('model', entry.primary) ? entry.primary : null;
  const armsForRole = [];
  if (cloudArm) armsForRole.push({ model: cloudArm, tier: registries.get('model', cloudArm).tier, role: entry.role, judge_arm: false });
  armsForRole.push({ model: LOCAL_ARM, tier: 'local', role: entry.role, judge_arm: entry.primary === 'NEVER_THE_AUTHORING_MODEL' });
  for (const arm of armsForRole) arms.push(arm);
}

for (const arm of arms) {
  const kernel = createKernel({ registries, invoke: async ({ binding, args }) => invokeCapability(binding.name, args), codeSha256 });
  currentKernel = kernel;
  const run = await kernel.runMission('phase2-probe', {
    provider: fixtureProvider(planFor(arm.model)),
    model: arm.model,
    role: arm.role,
    maxSteps: 8,
    context: { contract, fetchers },
    execution: arm.tier === 'cloud' ? 'remote' : 'local',
    provider_id: 'fixture',
  });
  const replay = await replayRun(run, { invoke: async ({ tool_id, args }) => invokeCapability(tool_id, args) });
  runs.push({
    model: arm.model,
    tier: arm.tier,
    role: arm.role,
    judge_arm: arm.judge_arm,
    execution: run.execution,
    model_result: run.model_result,
    run_ok: run.ok,
    steps: run.steps,
    calls: run.calls.length,
    patch_refusals: run.calls.filter((c) => c.capability_class === 'patch-refusal').length,
    replay_sequence_reproduced: replay.sequence_reproduced,
    replay_result_stable: replay.result_stable,
    replay_model_calls: replay.model_calls,
    replay_mismatches: replay.mismatches.length,
  });
  writeJson(path.join(OUT, 'runs', arm.model + '--' + arm.role + '.json'), run);
  writeJson(path.join(OUT, 'replays', arm.model + '--' + arm.role + '.json'), replay);
}

// ---- negative controls: the refusals must actually refuse ---------------
const controlKernel = createKernel({ registries, invoke: async ({ binding, args }) => invokeCapability(binding.name, args), codeSha256 });
currentKernel = controlKernel;
const netRes = await controlKernel.invokeTool('network_probe', { url: 'https://example.invalid' }, {});
const writeRes = await controlKernel.invokeTool('file_write', { path: 'should-not-exist.txt' }, {});
const undeclared = await contract.request('C:/outside-the-declared-scope/secret.txt', { fetchers });
const revocation = contract.revoke('session', { by: 'operator', at: nowIso() });
const projectionAfterRevocation = await contract.project({ fetchers });

const negativeControls = [
  { id: 'network-class-denied', expected: 'HARNESS_POLICY_DENIED', observed_error: netRes.error, observed_reason: netRes.reason, binding_reached: false, ok: netRes.ok === false && netRes.error === 'HARNESS_POLICY_DENIED' },
  { id: 'write-class-asks', expected: 'APPROVAL_REQUIRED', observed_error: writeRes.error, observed_reason: writeRes.reason, binding_reached: false, ok: writeRes.ok === false && writeRes.error === 'APPROVAL_REQUIRED' },
  { id: 'undeclared-scope-refused', expected: 'UNKNOWN', observed_answer: undeclared.answer, observed_reason: undeclared.reason, receipted: Boolean(undeclared.receipt), ok: undeclared.ok === false && undeclared.answer === 'UNKNOWN' && Boolean(undeclared.receipt) },
  { id: 'revoked-grant-removed', expected: 'source absent from the next projection', observed_omitted: projectionAfterRevocation.omitted.map((o) => o.id + ':' + o.reason), ok: projectionAfterRevocation.omitted.some((o) => o.id === 'session' && o.reason === 'REVOKED') },
  { id: 'ungranted-source-omitted', expected: 'terminal omitted without a grant', observed_omitted: projectionAfterRevocation.omitted.map((o) => o.id + ':' + o.reason), ok: projectionAfterRevocation.omitted.some((o) => o.id === 'terminal' && o.reason === 'NO_GRANT') },
];

const patchRefusals = runs.reduce((sum, r) => sum + r.patch_refusals, 0);
const sequenceOk = runs.every((r) => r.replay_sequence_reproduced === true);
const modelCalls = runs.reduce((sum, r) => sum + r.replay_model_calls, 0);
const controlsOk = negativeControls.every((c) => c.ok === true);

const report = {
  schema: 'cipher-harness-phase2-report/1',
  generated_at: nowIso(),
  artefact_dir: OUT,
  instrument: {
    actor_worker: ACTOR_WORKER,
    binding_surface: bindingSurface,
    binding_surface_error: bindingSurfaceError,
    code_sha256: codeSha256,
    mission: 'phase2-probe',
    roles: MODEL_ROLE_TABLE.map((r) => r.role),
    models: [...new Set(arms.map((a) => a.model))],
  },
  honesty: {
    provider: 'FIXTURE',
    model_result: 'NOT_A_MODEL_RESULT',
    real_model_runs: 'NOT_RUN',
    reason: 'a model load and a cloud credential are separate authorisations; no model was loaded and no provider was contacted',
    network_egress: 'NONE',
    credits_spent: 0,
  },
  model_registry: {
    registered: registries.list('model').length,
    skipped: modelSkips,
    cloud_tier: registries.list('model').filter((m) => m.tier === 'cloud').map((m) => ({ id: m.id, hosted_api_id: m.hosted_api_id, qualification_scope: m.qualification_scope })),
    local_tier: registries.list('model').filter((m) => m.tier === 'local').length,
  },
  runs,
  negative_controls: negativeControls,
  context: {
    declared: [...contract.sources.values()].map((s) => ({ id: s.id, kind: s.kind, granted: Boolean(s.grant && s.grant.approved_by), revoked_at: s.revoked_at })),
    receipts: contract.receipts(),
  },
  gate: {
    phase2_gate: sequenceOk && modelCalls === 0 && controlsOk ? 'PASS' : 'FAIL',
    sequence_reproduced_every_run: sequenceOk,
    replay_model_calls_total: modelCalls,
    negative_controls_ok: controlsOk,
    structural_patch_refusals_recorded: patchRefusals,
    real_model_gate: 'NOT_RUN',
  },
};

writeJson(path.join(OUT, 'report.json'), report);
writeJson(path.join(OUT, 'context-receipts.json'), { receipts: contract.receipts(), declared: report.context.declared });
console.log(JSON.stringify({ out: OUT, gate: report.gate, runs: runs.length, controls: negativeControls.map((c) => c.id + ':' + (c.ok ? 'PASS' : 'FAIL')) }, null, 2));
