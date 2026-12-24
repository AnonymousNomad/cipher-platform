// A cloud model has no artifact to hash: its identity is provider + model +
// endpoint + date. A local run's identity is the model and the digest the
// certified gate observed.

import test from 'node:test';
import assert from 'node:assert/strict';
import { cloudModelIdentity } from '../src/cloud/identity.mjs';
import { createCloudTransport } from '../src/cloud/transport.mjs';
import { createCloudModelProvider } from '../src/cloud/provider.mjs';
import { createMeter } from '../src/cloud/meter.mjs';
import { createLocalModelProvider } from '../src/harness/local-provider.mjs';
import { slotById } from '../src/cloud/providers.mjs';

test('a cloud identity is provider + model + endpoint + date', () => {
  const r = cloudModelIdentity({ provider: 'minimax', model: 'MiniMax-M4', endpoint: 'https://api.minimax.io/v1', at: '2026-12-08T10:00:00.000Z' });
  assert.equal(r.ok, true);
  assert.equal(r.identity.kind, 'cloud');
  assert.equal(r.identity.date, '2026-12-08');
  assert.match(r.identity.identity_sha256, /^[a-f0-9]{64}$/);
});

test('the same tuple on the same day is one identity; a new endpoint or day is not', () => {
  const a = cloudModelIdentity({ provider: 'nvidia', model: 'm', endpoint: 'https://integrate.api.nvidia.com/v1', at: '2026-12-08T01:00:00Z' });
  const b = cloudModelIdentity({ provider: 'nvidia', model: 'm', endpoint: 'https://integrate.api.nvidia.com/v1', at: '2026-12-08T23:00:00Z' });
  const c = cloudModelIdentity({ provider: 'nvidia', model: 'm', endpoint: 'http://127.0.0.1:17865/v1', at: '2026-12-08T01:00:00Z' });
  const d = cloudModelIdentity({ provider: 'nvidia', model: 'm', endpoint: 'https://integrate.api.nvidia.com/v1', at: '2026-12-09T01:00:00Z' });
  assert.equal(a.identity.identity_sha256, b.identity.identity_sha256);
  assert.notEqual(a.identity.identity_sha256, c.identity.identity_sha256);
  assert.notEqual(a.identity.identity_sha256, d.identity.identity_sha256);
});

test('a missing part refuses the identity and names it', () => {
  const r = cloudModelIdentity({ provider: 'minimax', model: '', endpoint: 'https://api.minimax.io/v1' });
  assert.equal(r.ok, false);
  assert.equal(r.error, 'MODEL_IDENTITY_INCOMPLETE');
  assert.deepEqual(r.detail.missing, ['model']);
});

test('the cloud provider reports the endpoint the transport actually resolved', () => {
  const slot = slotById('nvidia');
  const env = { [slot.key_env]: 'k', CIPHER_CLOUD_NVIDIA_BASE_URL: 'http://127.0.0.1:17865/v1' };
  const transport = createCloudTransport({ slot, env, fetchImpl: async () => ({ status: 200, text: async () => '{}' }) });
  const provider = createCloudModelProvider({ slot, model: 'local/model', transport, meter: createMeter({ model: 'local/model' }), tools: [] });
  assert.equal(provider.identity.endpoint, 'http://127.0.0.1:17865/v1');
  assert.equal(provider.identity.provider, 'nvidia');
  assert.equal(provider.identity.model, 'local/model');
});

const localProvider = (gate) => createLocalModelProvider({
  model: 'cipher',
  endpoint: { host: '127.0.0.1', port: 8788 },
  gate: async () => gate,
  chat: async () => ({ available: true, reply: 'DONE', usage: { prompt_tokens: 1, completion_tokens: 1 } }),
  parse: (reply) => ({ kind: 'text', text: reply }),
  sanitize: (args) => args,
});

test('a local identity carries the artifact digest the gate observed', async () => {
  const provider = localProvider({
    certified: true,
    model_tie: { tier_id: 'cipher', via: 'CERTIFIED_ROSTER' },
    model_file_name: 'gemma-4-E4B-it-ultra-uncensored-heretic-Q4_K_M.gguf',
    model_sha256_observed: 'f9dbbe3bdf396f65aec4e801516a1b868a510d96225417a8aa06763e3c5b97dc',
  });
  assert.equal(provider.identity, null, 'no identity before the gate has been read');
  await provider.next({ projection: { sources: [] }, step: 1, mission: { goal: 'x', acceptance: [] } });
  assert.equal(provider.identity.kind, 'local');
  assert.equal(provider.identity.model, 'cipher');
  assert.equal(provider.identity.artifact_sha256, 'f9dbbe3bdf396f65aec4e801516a1b868a510d96225417a8aa06763e3c5b97dc');
});

test('a gate with no observed digest yields no identity rather than one with a hole', async () => {
  const provider = localProvider({ certified: true, model_tie: { tier_id: 'cipher', via: 'CERTIFIED_ROSTER' }, model_file_name: 'x.gguf' });
  await provider.next({ projection: { sources: [] }, step: 1, mission: { goal: 'x', acceptance: [] } });
  assert.equal(provider.identity, null);
});
