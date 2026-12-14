import test from 'node:test';
import assert from 'node:assert/strict';
import { listCapabilities } from '../src/workstation/index.mjs';
import { buildTaskPlan } from '../src/task-context.mjs';

test('subagent requests surface the narrow local helper before external delegation', () => {
  const capabilities = listCapabilities();
  const plan = buildTaskPlan({
    message: 'Use a subagent to review this supplied code diff.',
    legalTools: capabilities,
  });
  const local = capabilities.find((item) => item.name === 'local_helper_create');
  const external = capabilities.find((item) => item.name === 'delegate_create');
  assert.equal(plan.task.task_class, 'workers');
  assert.ok(plan.selection.names.includes('local_helper_create'));
  assert.ok(plan.selection.names.indexOf('local_helper_create') < plan.selection.names.indexOf('delegate_create'));
  assert.equal(local.class, 1);
  assert.match(local.desc, /same-model advisory helper/i);
  assert.match(external.desc, /explicitly selected external specialist/i);
});
