// A cloud mission without a provider must be refused by name; the deterministic
// fixture stays a test instrument.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-cloud-provider-required-'));
process.env.CIPHER_HOME = path.join(DIR, 'home');
fs.mkdirSync(process.env.CIPHER_HOME, { recursive: true });
process.env.CIPHER_CLOUD_PROVIDER_STATE = path.join(DIR, 'providers.json');
process.env.CIPHER_CLOUD_RECEIPTS = path.join(DIR, 'receipts.jsonl');
process.env.CIPHER_CLOUD_RATES = path.join(DIR, 'rates.json');
delete process.env.CIPHER_DELEGATION_FIXTURE;
delete process.env.CIPHER_HARNESS_FIXTURE;

const { cloudRouteHandlers } = await import('../src/cloud/routes.mjs');
const { createHarnessService } = await import('../src/harness/service.mjs');

test('/api/cloud/mission refuses a provider-less mission by name', async () => {
  const r = await cloudRouteHandlers['cloud-mission']({
    body: { objective: 'say one short sentence', acceptance_criteria: ['a sentence'], model: 'MiniMax-M4' },
  });
  assert.equal(r.ok, false);
  assert.equal(r.error, 'PROVIDER_REQUIRED');
  assert.equal(r.run ?? null, null, 'no run record may be produced for a provider-less mission');
  assert.equal(r.honesty ?? null, null);
});

test('runMission refuses a provider-less cloud mission; the fixture stays behind the explicit test switch', async () => {
  const service = createHarnessService({});
  const refused = await service.runMission({
    objective: 'say one short sentence',
    acceptance_criteria: ['a run record exists'],
    model: 'minimax-m3.1-flash',
    tier: 'cloud',
    execution: 'remote',
  });
  assert.equal(refused.ok, false);
  assert.equal(refused.error, 'PROVIDER_REQUIRED');
  const saved = process.env.CIPHER_DELEGATION_FIXTURE;
  process.env.CIPHER_DELEGATION_FIXTURE = '1';
  try {
    const allowed = await service.runMission({
      objective: 'prove the test fixture lane still runs',
      acceptance_criteria: ['a run record exists'],
      model: 'minimax-m3.1-flash',
      tier: 'cloud',
      execution: 'remote',
    });
    assert.equal(allowed.ok, true, JSON.stringify(allowed.error || null));
    assert.equal(allowed.honesty.model_result, 'NOT_A_MODEL_RESULT');
  } finally {
    if (saved === undefined) delete process.env.CIPHER_DELEGATION_FIXTURE; else process.env.CIPHER_DELEGATION_FIXTURE = saved;
  }
});
