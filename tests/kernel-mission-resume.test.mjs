// The journal is wired into the harness's own mission loop.
//
// A second kernel and a second provider share one journal. The steps the first
// run receipted must be SKIPPED - no provider call and no second invocation -
// while the run's evidence still reads as one continuous mission.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const { Registries, createKernel, createMissionJournal } = await import('../src/harness/index.mjs');

const dirs = [];
function tmp() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-kernel-resume-'));
  dirs.push(d);
  return d;
}
process.on('exit', () => { for (const d of dirs) { try { fs.rmSync(d, { recursive: true, force: true }); } catch { /* best effort */ } } });

function build() {
  const regs = new Registries();
  regs.register('tool', { id: 'workspace_read', capability_class: 'read', execution: 'local', binding: { kind: 'internal', name: 'workspace_read' }, egress: 'none' });
  regs.register('mission', { id: 'm1', goal: 'inspect the workspace twice', acceptance: ['two reads'], steps: [] });

  const invocations = [];
  const kernel = createKernel({
    registries: regs,
    invoke: async ({ binding, args }) => {
      invocations.push({ tool: binding && binding.name, args });
      return { ok: true, read: 'contents' };
    },
  });

  let providerCalls = 0;
  const provider = {
    id: 'fixture-provider',
    model_result: 'MEASURED',
    next: async ({ step }) => {
      providerCalls += 1;
      if (step >= 2) return { done: true, text: 'finished' };
      return { tool: 'workspace_read', args: { path: 'file-' + step + '.txt' } };
    },
  };

  return { kernel, provider, invocations, providerCalls: () => providerCalls };
}

test('a resumed mission skips receipted steps and invokes nothing twice', async () => {
  const dir = tmp();
  const journal = createMissionJournal({ dir, missionId: 'm1' });

  const first = build();
  const run1 = await first.kernel.runMission('m1', { provider: first.provider, execution: 'local', journal });
  assert.equal(first.invocations.length, 2, 'the first run invoked the tool twice');
  assert.equal(first.providerCalls(), 3, 'two decisions and the done signal');
  assert.equal(journal.read().length, 2, 'two receipts, one per acted step');

  // A SECOND kernel and provider: it has no memory of the first run.
  const second = build();
  const run2 = await second.kernel.runMission('m1', { provider: second.provider, execution: 'local', journal });

  assert.equal(second.invocations.length, 0, 'a receipted step is never invoked again');
  assert.equal(second.providerCalls(), 1, 'the model was asked only for the step that had no receipt');
  assert.equal(journal.read().length, 2, 'no duplicate receipts');

  // The resumed run's evidence still contains the work that was already done.
  assert.equal(run2.calls.length, 2, 'the recorded calls enter the resumed run');
  assert.deepEqual(run2.calls.map((c) => c.tool_id), ['workspace_read', 'workspace_read']);
  assert.equal(run1.calls.length, 2);
});

test('with no journal bound the loop is exactly what it was', async () => {
  const s = build();
  const run = await s.kernel.runMission('m1', { provider: s.provider, execution: 'local' });
  assert.equal(s.invocations.length, 2);
  assert.equal(s.providerCalls(), 3);
  assert.equal(run.calls.length, 2);
});
