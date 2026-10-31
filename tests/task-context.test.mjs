/**
 * R1 — TASK-SPECIFIC CONTEXT AND TOOL-SELECTION CONTRACT (offline)
 *
 * No model, no engine, no network. These tests define the contract the
 * resident must honour once the owner accepts it:
 *
 *   - the SELECTION SET is a strict subset of the AUTHORITY SET
 *   - the model is shown the task-relevant capabilities and not the rest
 *   - a capability the operator names explicitly is always shown
 *   - the core capabilities are always shown
 *   - the AUTHORITY SET IS NOT NARROWED: a legal capability that was not
 *     surfaced still validates and still executes through the same gate.
 *     The selection set is advisory; it is NOT an execution bypass and it is
 *     NOT a new permission boundary.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  classifyTask,
  selectCapabilities,
  renderToolBlock,
  buildTaskPlan,
  projectMentions,
  CORE_CAPABILITIES,
  TASK_PROFILES,
} from '../src/task-context.mjs';
import { normalizeToolIntent } from '../src/resident-projection.mjs';
import { listCapabilities } from '../src/workstation/index.mjs';
import { TASK_CASES } from './_fixtures/task-context-cases.mjs';

const AUTHORITY = listCapabilities().map((c) => ({ name: c.name, class: c.class }));
const AUTHORITY_NAMES = new Set(AUTHORITY.map((t) => t.name));

test('R1 CONTRACT: every labelled task classifies to its expected class', () => {
  for (const c of TASK_CASES) {
    const got = classifyTask(c.message);
    assert.equal(got.task_class, c.task_class, `${c.id}: "${c.message}" -> ${got.task_class}, expected ${c.task_class}`);
  }
});

test('R1 CONTRACT: the selection set is always a strict subset of the authority set', () => {
  for (const c of TASK_CASES) {
    const sel = selectCapabilities({ taskClass: c.task_class, legalTools: AUTHORITY, message: c.message });
    for (const name of sel.names) {
      assert.ok(AUTHORITY_NAMES.has(name), `${c.id}: surfaced "${name}" is not in the authority set`);
    }
    assert.ok(sel.names.length <= sel.authority_size, `${c.id}: selection set exceeds the authority set`);
  }
});

test('R1 CONTRACT: the task-relevant capabilities are shown and the rest are not', () => {
  for (const c of TASK_CASES) {
    const sel = selectCapabilities({ taskClass: c.task_class, legalTools: AUTHORITY, message: c.message });
    for (const name of c.expect_present) {
      assert.ok(sel.names.includes(name), `${c.id}: expected "${name}" to be surfaced, got [${sel.names.join(', ')}]`);
    }
    for (const name of c.expect_absent) {
      assert.ok(!sel.names.includes(name), `${c.id}: "${name}" must not be surfaced for this task`);
    }
  }
});

test('R1 CONTRACT: the core capabilities are always surfaced', () => {
  for (const c of TASK_CASES) {
    const sel = selectCapabilities({ taskClass: c.task_class, legalTools: AUTHORITY, message: c.message });
    for (const name of CORE_CAPABILITIES) {
      assert.ok(sel.names.includes(name), `${c.id}: core capability "${name}" must always be present`);
    }
  }
});

test('R1 CONTRACT: a capability the operator names explicitly is always surfaced', () => {
  const c = TASK_CASES.find((x) => x.id === 'explicit-tool-named');
  const sel = selectCapabilities({ taskClass: c.task_class, legalTools: AUTHORITY, message: c.message });
  assert.ok(sel.names.includes('fs_hash'), 'an explicitly named tool must be surfaced');
});

test('R1 CONTRACT: the selection set NEVER narrows Authority — no execution bypass, no new boundary', () => {
  // Pick a capability that is legal but NOT surfaced for a given task.
  const sel = selectCapabilities({
    taskClass: 'research',
    legalTools: AUTHORITY,
    message: 'write a report about the Voyager probes',
  });
  const notSurfaced = AUTHORITY.find((t) => !sel.names.includes(t.name));
  assert.ok(notSurfaced, 'the test needs at least one legal but unsurfaced capability');

  // It still validates against the complete authority set.
  const parsed = normalizeToolIntent({ tool: notSurfaced.name, args: {} }, AUTHORITY);
  assert.equal(parsed.ok, true, `legal capability "${notSurfaced.name}" must still validate against the authority set`);

  // And the selection set itself never introduces anything illegal.
  for (const name of sel.names) {
    assert.equal(normalizeToolIntent({ tool: name, args: {} }, AUTHORITY).ok, true);
  }
});

test('R1 CONTRACT: an unknown task class falls back to general without widening anything', () => {
  const sel = selectCapabilities({ taskClass: 'not-a-task-class', legalTools: AUTHORITY, message: 'hello' });
  assert.equal(sel.task_class, 'general');
  for (const name of sel.names) assert.ok(AUTHORITY_NAMES.has(name));
});

test('R1 CONTRACT: the task-scoped tool block is materially smaller than the complete universe', () => {
  const byClass = { 0: [], 1: [], 2: [] };
  for (const t of AUTHORITY) (byClass[t.class] ?? byClass[1]).push(t.name);
  const fullBlock = [
    '### LEGAL TOOLS (complete universe; unknown names DO NOT EXIST)',
    `READ (class 0, free): ${byClass[0].join(', ')}`,
    `ACTION (class 1, grant/approval): ${byClass[1].join(', ')}`,
    `DESTRUCTIVE (class 2, explicit): ${byClass[2].join(', ')}`,
  ].join('\n');

  let worstNameRatio = 0;
  let worstBlockRatio = 0;
  for (const c of TASK_CASES) {
    const plan = buildTaskPlan({ message: c.message, legalTools: AUTHORITY, live: {} });
    const nameRatio = plan.surfaced_capabilities / plan.authority_capabilities;
    const blockRatio = plan.tool_block.length / fullBlock.length;
    worstNameRatio = Math.max(worstNameRatio, nameRatio);
    worstBlockRatio = Math.max(worstBlockRatio, blockRatio);
    assert.ok(
      plan.surfaced_capabilities < plan.authority_capabilities,
      `${c.id}: the task-scoped set must be smaller than the authority set`,
    );
  }
  // The contract is about how many capability NAMES the model must choose
  // between, not about the constant prose around them.
  assert.ok(
    worstNameRatio <= 0.25,
    `the model must choose between at most a quarter of the universe (worst ${worstNameRatio.toFixed(2)})`,
  );
  assert.ok(
    worstBlockRatio < 0.6,
    `the task-scoped block must be materially smaller (worst ${worstBlockRatio.toFixed(2)})`,
  );
  assert.ok(
    fullBlock.length > 1200,
    'the complete-universe block must be big enough for the reduction to be meaningful',
  );
});

test('R1 CONTRACT: the tool block tells the truth about the boundary', () => {
  const plan = buildTaskPlan({
    message: 'write a report about the Voyager probes',
    legalTools: AUTHORITY,
    live: {},
  });
  assert.match(plan.tool_block, /task-scoped/i);
  assert.match(plan.tool_block, /complete Cipher capability universe/i);
  assert.doesNotMatch(plan.tool_block, /unknown names DO NOT EXIST/i, 'the model must never be told a capability does not exist');
});

test('R1 CONTRACT: every profile references only real capabilities', () => {
  for (const [name, profile] of Object.entries(TASK_PROFILES)) {
    for (const cap of profile.capabilities) {
      assert.ok(AUTHORITY_NAMES.has(cap), `profile "${name}" references unknown capability "${cap}"`);
    }
  }
});

test('R1 CONTRACT: the plan is pure and side-effect free', async () => {
  const before = listCapabilities().length;
  const plan = buildTaskPlan({
    message: 'find my tax document',
    legalTools: AUTHORITY,
    live: { device: 'win32' },
  });
  assert.equal(plan.task.task_class, 'files');
  assert.ok(plan.estimated_tokens > 0);
  assert.equal(listCapabilities().length, before);
});

test('R1 CONTRACT: the selection exposes the profile projection list', () => {
  const code = selectCapabilities({ taskClass: 'code', legalTools: AUTHORITY, message: 'fix the build' });
  assert.deepEqual(code.projection, ['registry']);
  const research = selectCapabilities({ taskClass: 'research', legalTools: AUTHORITY, message: 'write a report' });
  assert.deepEqual(research.projection, []);
  const general = selectCapabilities({ taskClass: 'general', legalTools: AUTHORITY, message: 'hello' });
  assert.deepEqual(general.projection, ['registry', 'assessment', 'model_profile']);
});

test('R1 CONTRACT: the project-mention safety net is narrow and deterministic', () => {
  assert.equal(projectMentions('summarise pc-manager', ['pc-manager']), true);
  assert.equal(projectMentions('summarise the news', ['pc-manager']), false);
  assert.equal(projectMentions('', ['pc-manager']), false);
  assert.equal(projectMentions('anything', []), false);
  assert.equal(projectMentions('anything', [null, '', '   ']), false);
});
