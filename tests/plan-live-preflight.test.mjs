import test from 'node:test';
import assert from 'node:assert/strict';

const { assertScratchPath, assertLeaseGrant, assertLocalPlan, shouldReleaseLease, isTransientFetchError } = await import('../scripts/plan-live-contract.mjs');

test('scratch isolation rejects production and unapproved locations', () => {
  assert.throws(() => assertScratchPath('E:\\CipherHome'), (e) => e.code === 'LIVE_SCRATCH_REQUIRED');
  assert.throws(() => assertScratchPath('E:\\pc-manager'), (e) => e.code === 'LIVE_SCRATCH_REQUIRED');
  assert.throws(() => assertScratchPath('C:\\Temp\\other'), (e) => e.code === 'LIVE_SCRATCH_REQUIRED');
  assert.equal(assertScratchPath('E:\\CipherScratch\\plan-mode-live-test\\home'), true);
});

test('a lease must be explicitly granted for pc-manager MODEL and the expected id', () => {
  assert.throws(() => assertLeaseGrant(null, 'lease-1'), (e) => e.code === 'MODEL_LEASE_REQUIRED');
  assert.throws(() => assertLeaseGrant({ granted: false, lease_id: 'lease-1' }, 'lease-1'), (e) => e.code === 'MODEL_LEASE_REQUIRED');
  assert.throws(() => assertLeaseGrant({ granted: true, lease_id: 'lease-1', project: 'other', resource_class: 'MODEL' }, 'lease-1'), (e) => e.code === 'MODEL_LEASE_REQUIRED');
  assert.throws(() => assertLeaseGrant({ granted: true, lease_id: 'lease-2', project: 'pc-manager', resource_class: 'MODEL' }, 'lease-1'), (e) => e.code === 'MODEL_LEASE_REQUIRED');
  assert.equal(assertLeaseGrant({ granted: true, lease_id: 'lease-1', project: 'pc-manager', resource_class: 'MODEL' }, 'lease-1'), true);
});

test('the MODEL lease is retained when process cleanup is not proven', () => {
  assert.equal(shouldReleaseLease({ daemon_stopped: true, daemon_port_closed: true, engine_port_closed: true }), true);
  assert.equal(shouldReleaseLease({ daemon_stopped: true, daemon_port_closed: true, engine_port_closed: false }), false);
  assert.equal(shouldReleaseLease({ daemon_stopped: false, daemon_port_closed: true, engine_port_closed: true }), false);
});

test('only transient transport failures qualify for an idempotent-read retry', () => {
  const transient = new TypeError('fetch failed');
  transient.cause = { code: 'ECONNRESET' };
  assert.equal(isTransientFetchError(transient), true);
  const refused = new TypeError('fetch failed');
  refused.cause = { code: 'ECONNREFUSED' };
  assert.equal(isTransientFetchError(refused), true);
  assert.equal(isTransientFetchError(new Error('HTTP 500')), false);
  assert.equal(isTransientFetchError(new TypeError('fetch failed')), false);
});

test('the live plan must be two ordered local file-writing steps', () => {
  const valid = {
    steps: [
      { id: 'S1', depends_on: [], tools: [{ name: 'fs_write' }, { name: 'fs_read' }] },
      { id: 'S2', depends_on: ['S1'], tools: [{ name: 'fs_write' }] },
    ],
  };
  assert.equal(assertLocalPlan(valid), true);
  const external = structuredClone(valid);
  external.steps[0].tools.push({ name: 'delegate_create' });
  assert.throws(() => assertLocalPlan(external), (e) => e.code === 'PLAN_NOT_LOCAL');
  const reordered = structuredClone(valid);
  reordered.steps[1].depends_on = [];
  assert.throws(() => assertLocalPlan(reordered), (e) => e.code === 'PLAN_NOT_LOCAL');
  assert.throws(() => assertLocalPlan({ steps: [valid.steps[0]] }), (e) => e.code === 'PLAN_NOT_LOCAL');
});
