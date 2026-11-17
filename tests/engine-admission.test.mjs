import test from 'node:test';
import assert from 'node:assert/strict';
import { CERTIFIED_ENGINE_MODEL } from '../src/engine/supervisor.mjs';
import { organs, plan } from '../src/engine/admission.mjs';

test('resident brain inventory uses the configured Covert Engine model and does not infer readiness', () => {
  const brain = organs().brain;
  const configuredName = String(CERTIFIED_ENGINE_MODEL || '').split(/[\\/]/).pop() || null;

  assert.equal(brain.model, configuredName);
  assert.equal(brain.availability, configuredName ? 'ENGINE_MANAGED' : 'UNCONFIGURED');
  assert.equal(brain.admitted, null, 'a synchronous inventory cannot claim live engine admission');
  assert.equal(brain.reason, configuredName ? 'ENGINE_MANAGED_ADMISSION_NOT_EVALUATED' : 'ENGINE_MODEL_UNCONFIGURED');
  assert.doesNotMatch(JSON.stringify(brain), /lfm2\.5/i, 'the retired LFM-only probe must not label the resident brain');
});

test('the generic organ planner refuses to substitute for the Engine admission gate', () => {
  const result = plan('brain');
  assert.equal(result.ok, false);
  assert.equal(result.error, 'ENGINE_MANAGED_ADMISSION_REQUIRED');
  assert.equal(result.organ.availability, 'ENGINE_MANAGED');
});
