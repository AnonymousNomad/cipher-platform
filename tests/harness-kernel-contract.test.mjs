import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HarnessSchemaError,
  REGISTRY_KINDS,
  Registries,
  createKernel,
  ContextContract,
  replayRun,
  modelRegistryView,
  enforceStructuralPatches,
  sha256Json,
} from '../src/harness/index.mjs';

const READ_TOOL = {
  id: 'workspace_read',
  capability_class: 'read',
  execution: 'local',
  binding: { kind: 'internal', name: 'workspace_read' },
  egress: 'none',
};

function kernelWith(regs, invoke) {
  return createKernel({ registries: regs, invoke });
}

test('the six registries are the only kinds that can be registered', () => {
  assert.deepEqual(REGISTRY_KINDS, ['model', 'context', 'tool', 'policy', 'mission', 'evidence']);
  const regs = new Registries();
  assert.throws(() => regs.register('plugin', { id: 'x' }), HarnessSchemaError);
  regs.register('tool', READ_TOOL);
  assert.equal(regs.get('tool', 'workspace_read').id, 'workspace_read');
});

test('a duplicate id inside one registry is refused', () => {
  const regs = new Registries();
  regs.register('tool', READ_TOOL);
  assert.throws(() => regs.register('tool', READ_TOOL), HarnessSchemaError);
});

test('an ungoverned network class is refused before the binding is reached', async () => {
  const regs = new Registries();
  let reached = 0;
  regs.register('tool', { id: 'net_call', capability_class: 'network', execution: 'remote', binding: { kind: 'internal', name: 'net_call' }, egress: 'declared' });
  const kernel = kernelWith(regs, async () => { reached += 1; return { ok: true }; });
  const res = await kernel.invokeTool('net_call', { url: 'https://example.invalid' }, {});
  assert.equal(res.ok, false);
  assert.equal(res.error, 'HARNESS_POLICY_DENIED');
  assert.equal(res.reason, 'DEFAULT_POLICY_DENY');
  assert.equal(reached, 0, 'the binding must never be reached for an ungoverned network class');
});

test('an ASK class refuses locally until a BOUND approval arrives', async () => {
  const regs = new Registries();
  let reached = 0;
  regs.register('tool', { id: 'file_write', capability_class: 'write-file', execution: 'local', binding: { kind: 'internal', name: 'file_write' }, egress: 'none' });
  regs.register('policy', { id: 'write-file', capability_class: 'write-file', decision: 'ASK', receipt_required: true });
  const kernel = kernelWith(regs, async () => { reached += 1; return { ok: true, written: true }; });
  const refused = await kernel.invokeTool('file_write', { path: 'a.txt' }, {});
  assert.equal(refused.ok, false);
  assert.equal(refused.error, 'APPROVAL_REQUIRED');
  assert.equal(reached, 0);
  // D1 (2026-12-05): an approval is BOUND to the tool and to the arguments it
  // authorises, so an unbound { by } no longer satisfies an ASK class. The laws
  // are in tests/harness-bound-approval-contract.test.mjs.
  const args = { path: 'a.txt' };
  const unbound = await kernel.invokeTool('file_write', args, { approval: { by: 'operator', scope: 'single-call' } });
  assert.equal(unbound.ok, false, 'an unbound approval must not authorise the write');
  assert.equal(unbound.error, 'APPROVAL_SCOPE_MISMATCH');
  assert.equal(reached, 0);
  const approved = await kernel.invokeTool('file_write', args, { approval: { by: 'operator', pending_id: 'p_1', tool_id: 'file_write', args_sha256: sha256Json(args) } });
  assert.equal(approved.ok, true);
  assert.equal(reached, 1);
});

test('a DENY policy cannot be overridden by a caller argument', async () => {
  const regs = new Registries();
  let reached = 0;
  regs.register('tool', { id: 'provider_change', capability_class: 'provider-change', execution: 'local', binding: { kind: 'internal', name: 'provider_change' }, egress: 'none' });
  regs.register('policy', { id: 'provider-change', capability_class: 'provider-change', decision: 'DENY', receipt_required: true });
  const kernel = kernelWith(regs, async () => { reached += 1; return { ok: true }; });
  const res = await kernel.invokeTool('provider_change', { provider: 'other' }, { approval: { by: 'model', scope: 'single-call' } });
  assert.equal(res.ok, false);
  assert.equal(res.error, 'HARNESS_POLICY_DENIED');
  assert.equal(reached, 0);
});

test('the evidence record keeps the raw call list and the code content hash', async () => {
  const regs = new Registries();
  regs.register('tool', READ_TOOL);
  const kernel = kernelWith(regs, async () => ({ ok: true, bytes: 12 }));
  await kernel.invokeTool('workspace_read', { path: 'README.md' }, {});
  const run = kernel.evidence();
  assert.ok(Array.isArray(run.calls));
  assert.equal(run.calls.length, 1);
  assert.equal(run.calls[0].tool_id, 'workspace_read');
  assert.deepEqual(run.calls[0].args, { path: 'README.md' });
  assert.equal(run.calls[0].ok, true);
  assert.match(run.code_sha256, /^[0-9a-f]{64}$/);
  assert.match(run.calls[0].result_sha256, /^[0-9a-f]{64}$/);
});

test('a mission records raw evidence and replays with no model call', async () => {
  const regs = new Registries();
  regs.register('tool', READ_TOOL);
  regs.register('policy', { id: 'read', capability_class: 'read', decision: 'ALLOW', receipt_required: false });
  regs.register('mission', { id: 'm1', goal: 'inspect the workspace', acceptance: ['two reads'], steps: [] });
  const plan = ['workspace_read', 'workspace_read'];
  let providerCalls = 0;
  let index = 0;
  const provider = {
    id: 'fixture',
    model_result: 'NOT_A_MODEL_RESULT',
    async next() {
      providerCalls += 1;
      if (index < plan.length) {
        const tool = plan[index];
        index += 1;
        return { tool, args: { path: 'file-' + index + '.md' } };
      }
      return { done: true, text: 'fixture run complete' };
    },
  };
  let invoked = 0;
  const kernel = kernelWith(regs, async ({ args }) => { invoked += 1; return { ok: true, value: 'read:' + args.path }; });
  const run = await kernel.runMission('m1', { provider, model: 'cipher', role: 'resident', maxSteps: 6 });
  assert.equal(run.ok, true);
  assert.equal(run.model_result, 'NOT_A_MODEL_RESULT');
  assert.equal(providerCalls, 3);
  assert.equal(invoked, 2);
  assert.equal(run.calls.length, 2);
  const callsBefore = providerCalls;
  const replay = await replayRun(run, { invoke: async ({ args }) => ({ ok: true, value: 'read:' + args.path }) });
  assert.equal(replay.ok, true);
  assert.equal(replay.model_calls, 0);
  assert.equal(providerCalls, callsBefore, 'replay must never call the model');
  assert.deepEqual(replay.sequence, run.calls.map((c) => c.tool_id));
});

test('the context projection carries only declared, granted, unrevoked sources', async () => {
  const contract = new ContextContract();
  contract.declare({ id: 'workspace', kind: 'workspace', scope: { root: 'E:/pc-manager' }, read_class: 'read', write_class: null, grant: { approved_by: 'operator', at: '2026-12-02T00:00:00.000Z', mission: 'phase-2' } });
  contract.declare({ id: 'ungranted', kind: 'workspace', scope: { root: 'C:/other' }, read_class: 'read', write_class: null, grant: null });
  const fetchers = { workspace: async () => ({ files: ['a.txt'] }) };
  const projection = await contract.project({ fetchers });
  assert.equal(projection.sources.length, 1);
  assert.equal(projection.sources[0].id, 'workspace');
  assert.ok(projection.omitted.some((o) => o.id === 'ungranted' && o.reason === 'NO_GRANT'));
});

test('an undeclared path is refused with UNKNOWN and the refusal is receipted', async () => {
  const contract = new ContextContract();
  contract.declare({ id: 'workspace', kind: 'workspace', scope: { root: 'E:/pc-manager' }, read_class: 'read', write_class: null, grant: { approved_by: 'operator', at: '2026-12-02T00:00:00.000Z', mission: 'phase-2' } });
  const res = await contract.request('C:/other/secret.txt', { fetchers: {} });
  assert.equal(res.ok, false);
  assert.equal(res.answer, 'UNKNOWN');
  assert.equal(res.reason, 'UNDECLARED_SCOPE');
  assert.ok(res.receipt);
  assert.equal(contract.receipts().length, 1);
});

test('a revoked grant removes the source from the next projection and is recorded', async () => {
  const contract = new ContextContract();
  contract.declare({ id: 'workspace', kind: 'workspace', scope: { root: 'E:/pc-manager' }, read_class: 'read', write_class: null, grant: { approved_by: 'operator', at: '2026-12-02T00:00:00.000Z', mission: 'phase-2' } });
  const fetchers = { workspace: async () => ({ files: ['a.txt'] }) };
  assert.equal((await contract.project({ fetchers })).sources.length, 1);
  contract.revoke('workspace', { by: 'operator', at: '2026-12-02T01:00:00.000Z' });
  const after = await contract.project({ fetchers });
  assert.equal(after.sources.length, 0);
  assert.ok(after.omitted.some((o) => o.id === 'workspace' && o.reason === 'REVOKED'));
  assert.ok(contract.receipts().some((r) => r.kind === 'REVOKED'));
});

test('the model registry is one registry with a local tier and a cloud tier', () => {
  const view = modelRegistryView();
  const flash = view.find((m) => m.id === 'minimax-m3.1-flash');
  const kimi = view.find((m) => m.id === 'kimi-k3.1-pro');
  assert.ok(flash, 'the cloud tier must live in the same registry');
  assert.ok(kimi, 'the cloud tier must live in the same registry');
  assert.equal(flash.tier, 'cloud');
  assert.equal(flash.execution, 'remote');
  assert.equal(flash.hosted_api_id, 'UNVERIFIED');
  assert.equal(kimi.tier, 'cloud');
  assert.equal(kimi.execution, 'remote');
  const local = view.find((m) => m.id === 'cipher');
  assert.equal(local.tier, 'local');
  assert.equal(local.execution, 'local');
});

test('the M3.1 Flash terminal patch is structural, not a prompt sentence', () => {
  const noPlan = enforceStructuralPatches('minimax-m3.1-flash', { tool: 'terminal_execute', args: { argv: ['git', 'status'] }, mission: {} });
  assert.equal(noPlan.ok, false);
  assert.equal(noPlan.error, 'STRUCTURAL_PATCH_REFUSED');
  assert.match(noPlan.reason, /NO_DECLARED_COMMAND_PLAN/);
  const tooMany = enforceStructuralPatches('minimax-m3.1-flash', { tool: 'terminal_execute', args: { argv: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'] }, mission: { command_plan: ['x'] } });
  assert.equal(tooMany.ok, false);
  assert.match(tooMany.reason, /COMMAND_BUDGET/);
  const noExitCheck = enforceStructuralPatches('minimax-m3.1-flash', { tool: 'terminal_execute', args: { argv: ['git', 'status'] }, mission: { command_plan: ['git status'] } });
  assert.equal(noExitCheck.ok, false);
  assert.match(noExitCheck.reason, /NO_EXIT_CODE_CHECK/);
  const allowed = enforceStructuralPatches('minimax-m3.1-flash', { tool: 'terminal_execute', args: { argv: ['git', 'status'] }, mission: { command_plan: ['git status'] }, expect_exit_code_check: true });
  assert.equal(allowed.ok, true);
});

test('the M3.1 Flash refactor patch demands a named file list and a named test', () => {
  const res = enforceStructuralPatches('minimax-m3.1-flash', { tool: 'file_write', args: { path: 'src/a.mjs' }, mission: {} });
  assert.equal(res.ok, false);
  assert.match(res.reason, /NO_NAMED_FILE_LIST/);
  const ok = enforceStructuralPatches('minimax-m3.1-flash', { tool: 'file_write', args: { files: ['src/a.mjs'], test_command: 'node --test tests/a.test.mjs' }, mission: {} });
  assert.equal(ok.ok, true);
});

test('K3.1 Pro is never the sole author of a program from a one-line spec', () => {
  const res = enforceStructuralPatches('kimi-k3.1-pro', { tool: 'write_program', args: { artifact: 'program', sole_author: true }, mission: {} });
  assert.equal(res.ok, false);
  assert.match(res.reason, /SOLE_AUTHORSHIP/);
  const ok = enforceStructuralPatches('kimi-k3.1-pro', { tool: 'write_program', args: { artifact: 'program', sole_author: true, recompute_gate: 'execute and compare outputs' }, mission: {} });
  assert.equal(ok.ok, true);
});
