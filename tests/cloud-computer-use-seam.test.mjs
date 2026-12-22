// THE CLOUD SEAM AND THE DESKTOP.
//
// A cloud model may drive the machine only through the product's own bus,
// under the SAME Authority gate as the local model. A GUI read is an
// 'observe' and executes on the default matrix; a GUI action is a
// 'write-process' and is ASK-class, so it runs only against an approval bound
// to that exact tool and argument hash.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createHarnessService } from '../src/harness/service.mjs';

function fakeBus() {
  const calls = [];
  return {
    calls,
    async invoke(name, args) {
      calls.push({ name, args, approved: false });
      return { ok: true, result: { ok: true, op: name } };
    },
    async invokeOperatorApproved(name, args) {
      calls.push({ name, args, approved: true });
      return { ok: true, result: { ok: true, op: name } };
    },
  };
}

function argsSha(args) {
  return crypto.createHash('sha256').update(JSON.stringify(args)).digest('hex');
}

test('a GUI READ runs on the bound bus without any approval', async () => {
  const bus = fakeBus();
  const seam = createHarnessService({ bus });
  const res = await seam.runMission({
    objective: 'look at the desktop',
    acceptance_criteria: ['the screen was observed'],
    model: { id: 'cloud:test', tier: 'cloud', execution: 'remote', qualification_scope: 'CLOUD_TIER_DISCOVERED' },
    tier: 'cloud',
    execution: 'remote',
    provider: {
      id: 'cloud:test', real_model: true, model_result: 'REAL_MODEL_RESULT',
      next: async ({ step }) => (step === 0 ? { tool: 'computer_desktop_state', args: {} } : { done: true, text: 'done' }),
    },
  });
  assert.ok(bus.calls.length >= 1, 'the bus must have been called');
  assert.equal(bus.calls[0].name, 'computer_desktop_state');
});

test('a GUI ACTION without an approval is refused by the matrix and never reaches the bus', async () => {
  const bus = fakeBus();
  const seam = createHarnessService({ bus });
  const res = await seam.runMission({
    objective: 'click the button',
    acceptance_criteria: ['the click happened'],
    model: { id: 'cloud:test', tier: 'cloud', execution: 'remote', qualification_scope: 'CLOUD_TIER_DISCOVERED' },
    tier: 'cloud',
    execution: 'remote',
    provider: {
      id: 'cloud:test', real_model: true, model_result: 'REAL_MODEL_RESULT',
      next: async ({ step }) => (step === 0 ? { tool: 'computer_click', args: { x: 10, y: 20 } } : { done: true, text: 'done' }),
    },
  });
  assert.equal(bus.calls.length, 0, 'an unapproved action must not reach the machine');
  const call = (res.run && res.run.calls && res.run.calls[0]) || null;
  assert.ok(call, 'the refusal is still evidence');
  assert.notEqual(call.ok, true);
});
