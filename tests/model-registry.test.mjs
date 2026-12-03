import test from 'node:test';
import assert from 'node:assert/strict';
import { MODEL_REGISTRY, registryEntry } from '../src/models/registry.mjs';

test('registry preserves distinct models, qualification scopes, and engine boundaries', () => {
  assert.equal(registryEntry('cipher').qualification_scope, 'R7_CERTIFIED');
  assert.equal(
    registryEntry('cipher-forge').sha256,
    '13c16f426047e2de38cd075bdade4a7bcbc8c774384876f677740cda65f8a983',
  );
  assert.equal(registryEntry('cipher-forge').qualification_scope, 'MODEL_LEVEL_HISTORICAL_ENGINE');
  assert.equal(registryEntry('cipher-omni').qualification_scope, 'R7_TEXT_CERTIFIED');
  assert.equal(registryEntry('qwen25-coder-3b').qualification_scope, 'HISTORICAL_QUALIFIED');
  assert.equal(registryEntry('lfm3-1.7b').qualification_scope, 'HISTORICAL_QUALIFIED');
  assert.equal(registryEntry('north-mini-code').qualification_scope, 'PHASE_A_REAL_BLOCK_ONLY');
  assert.equal(registryEntry('deepseek-coder-v2-lite').qualification_scope, 'NOT_TESTED');
});

test('legacy deep-tier names remain distinct artifacts', () => {
  assert.equal(registryEntry('cipher-deep').arch, 'gemma4');
  assert.equal(registryEntry('glm4-9b-0414').arch, 'glm4');
  assert.notEqual(registryEntry('cipher-deep').file, registryEntry('glm4-9b-0414').file);
});

test('InternVL is an evidence-bound vision organ, not a general brain certificate', () => {
  const model = registryEntry('internvl3-2b');
  assert.equal(model.role, 'vision_organ');
  assert.equal(model.sha256, 'dc36eddc05ff1db5e11e0aa38efe7a5063b045aa5350c3b1a2510f3ff9107179');
  assert.equal(model.projector_sha256, 'a91c525291f65b0469f82544e82f202c4df1c093268f0ce27deec10664078a0c');
  assert.match(model.qualification_scope, /V1_PASS/);
  assert.match(model.qualification_scope, /V3_FAIL/);
});

test('registry IDs are unique and every record cites evidence', () => {
  const ids = MODEL_REGISTRY.map((record) => record.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const record of MODEL_REGISTRY) {
    assert.ok(record.role, `${record.id} has no role`);
    assert.ok(record.qualification_scope, `${record.id} has no qualification scope`);
    assert.ok(Array.isArray(record.evidence_refs) && record.evidence_refs.length > 0, `${record.id} has no evidence`);
  }
});
