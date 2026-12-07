// THE TIER EXCLUSION - the contract.
//
// DECIDED 2026-12-05 (docs/design/2026-12-05-tier-overlap-policy.md): a mission of one tier may
// not start while a mission of the OTHER tier is inside its kernel run. The egress guard is
// process-wide, so an overlap would let one run's egress record carry the other's attempts.
//
// THE LAWS
//  L1 a mission of the other tier is refused while one is inside its kernel run
//  L2 the refusal is typed and names the tier in flight, the requested tier and that mission
//  L3 two missions of the SAME tier may overlap and both complete
//  L4 once a mission completes, the other tier may start
//  L5 a mission that THROWS releases the registry, so it cannot lock the other tier out
//  L6 the registry is PROCESS-WIDE: a second service instance sees the first one's mission

import test from 'node:test';
import assert from 'node:assert/strict';
import { createHarnessService } from '../src/harness/service.mjs';

function plainProvider(plan = []) {
  let index = 0;
  return {
    id: 'PLAIN',
    model_result: 'NOT_A_MODEL_RESULT',
    real_model: false,
    egress: { state: 'NONE', host: null },
    spend: () => ({ credits_spent: 0, state: 'MEASURED', unit: 'NONE', reason: null, tokens: null, calls: 0 }),
    executing_identity: () => 'plain/fixture',
    async next() {
      if (index >= plan.length) return { done: true, text: 'plain plan complete' };
      const step = plan[index];
      index += 1;
      return { tool: step.tool, args: step.args || {} };
    },
  };
}

// A provider that holds its mission INSIDE the kernel run until it is released.
function heldProvider() {
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  const provider = plainProvider();
  provider.id = 'HELD';
  provider.next = async () => { await held; return { done: true, text: 'held plan complete' }; };
  return { provider, release };
}

function throwingProvider() {
  const provider = plainProvider();
  provider.id = 'THROWING';
  provider.next = async () => { throw new Error('PROVIDER_FAILED_ON_PURPOSE'); };
  return provider;
}

function makeService() {
  return createHarnessService({
    invoke: async ({ binding, args }) => ({ ok: true, result: { echo: args || null } }),
  });
}

const tick = () => new Promise((resolve) => { setTimeout(resolve, 25); });

const localMission = (provider) => ({ objective: 'hold the local tier', acceptance_criteria: ['a run record exists'], model: 'cipher', tier: 'local', execution: 'local', provider });
const cloudMission = (provider) => ({ objective: 'reach the cloud tier', acceptance_criteria: ['a run record exists'], model: 'minimax-m3.1-flash', tier: 'cloud', execution: 'remote', provider });

test('L1 - a mission of the other tier is refused while one is inside its kernel run', async () => {
  const service = makeService();
  const held = heldProvider();
  const first = service.runMission(localMission(held.provider));
  await tick();
  const second = await service.runMission(cloudMission(plainProvider()));
  assert.equal(second.ok, false, 'the cloud mission must not start while a local one is in flight');
  assert.equal(second.error, 'MISSION_TIER_OVERLAP_REFUSED');
  held.release();
  const done = await first;
  assert.equal(done.ok, true, JSON.stringify(done.error || null));
});

test('L2 - the refusal is typed and names the tier in flight, the requested tier and that mission', async () => {
  const service = makeService();
  const held = heldProvider();
  const first = service.runMission(localMission(held.provider));
  await tick();
  const second = await service.runMission(cloudMission(plainProvider()));
  assert.equal(second.error, 'MISSION_TIER_OVERLAP_REFUSED');
  assert.equal(second.detail.tier_in_flight, 'local');
  assert.equal(second.detail.requested_tier, 'cloud');
  assert.ok(typeof second.detail.mission_id === 'string' && second.detail.mission_id.length > 0, 'the refusal must name the mission that is in flight');
  held.release();
  await first;
});

test('L3 - two missions of the SAME tier may overlap and both complete', async () => {
  const service = makeService();
  const a = heldProvider();
  const b = heldProvider();
  const first = service.runMission(localMission(a.provider));
  await tick();
  const second = service.runMission(localMission(b.provider));
  await tick();
  a.release();
  b.release();
  const results = await Promise.all([first, second]);
  assert.equal(results[0].ok, true, JSON.stringify(results[0].error || null));
  assert.equal(results[1].ok, true, 'a second local mission must not be refused');
});

test('L4 - once a mission completes, the other tier may start', async () => {
  const service = makeService();
  const held = heldProvider();
  const first = service.runMission(localMission(held.provider));
  await tick();
  held.release();
  await first;
  const second = await service.runMission(cloudMission(plainProvider()));
  assert.equal(second.ok, true, JSON.stringify(second.error || null));
});

test('L5 - a mission that THROWS releases the registry', async () => {
  const service = makeService();
  try {
    await service.runMission(localMission(throwingProvider()));
  } catch {
    // the mission may propagate; what matters is that the registry is released
  }
  const second = await service.runMission(cloudMission(plainProvider()));
  assert.equal(second.ok, true, 'a mission that threw must not lock the other tier out for the life of the process');
});

test('L6 - the registry is PROCESS-WIDE across service instances', async () => {
  const first = makeService();
  const second = makeService();
  const held = heldProvider();
  const running = first.runMission(localMission(held.provider));
  await tick();
  const refused = await second.runMission(cloudMission(plainProvider()));
  assert.equal(refused.ok, false);
  assert.equal(refused.error, 'MISSION_TIER_OVERLAP_REFUSED');
  held.release();
  await running;
});
