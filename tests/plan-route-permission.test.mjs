import test from 'node:test';
import assert from 'node:assert/strict';

const { dispatchDevelopmentMission, implementationRoutePermission } = await import('../src/delegation/mission-dispatch.mjs');
const { DSH_ADAPTER_ID } = await import('../src/delegation/dsh-adapter.mjs');

test('only local or existing DSH-configured implementation routes are permitted', () => {
  assert.equal(implementationRoutePermission({ route: { kind: 'opencode' }, model: 'opencode/free' }).permitted, false);
  assert.equal(implementationRoutePermission({ route: { kind: DSH_ADAPTER_ID, specialist: 'ds-41', implementation: true }, model: 'DeepSeek-V4.1-Flash' }).permitted, true);
  assert.equal(implementationRoutePermission({ route: { kind: 'local' }, model: 'covert/certified' }).permitted, true);
});

test('an unpermitted external specialist is blocked before any child is created', async () => {
  let creates = 0;
  const result = await dispatchDevelopmentMission({
    objective: 'attempt an external implementation',
    acceptance: ['file exists: result.txt'],
    operatorAuthenticated: true,
    select: async () => ({
      ok: true,
      specialist: 'rogue-external',
      model: 'opencode/unapproved-route',
      route: { kind: 'opencode', specialist: 'rogue-external' },
    }),
    create: async () => { creates += 1; return { ok: true, task: { id: 'child-never' } }; },
  });
  assert.equal(result.ok, false);
  assert.equal(result.error, 'BLOCKED_ENDPOINT_NOT_PERMITTED');
  assert.equal(creates, 0);
});

test('a permitted local specialist can use the existing broker path', async () => {
  let creates = 0;
  const result = await dispatchDevelopmentMission({
    objective: 'run a local implementation',
    acceptance: ['file exists: result.txt'],
    operatorAuthenticated: true,
    select: async () => ({
      ok: true,
      specialist: 'local-implementer',
      model: 'covert/certified',
      route: { kind: 'local', specialist: 'local-implementer' },
    }),
    create: async () => { creates += 1; return { ok: true, task: { id: 'child-local', workspace: 'scratch' } }; },
    wait: async () => ({ id: 'child-local', status: 'COMPLETE', result_text: 'done' }),
  });
  assert.equal(result.ok, true);
  assert.equal(creates, 1);
  assert.equal(result.delegate.task_id, 'child-local');
});
