import test from 'node:test';
import assert from 'node:assert/strict';
import { personalityPromptFor, projectPersonality } from '../src/identity.mjs';

const V1_PROFILE = {
  schema: 1,
  name: 'Cipher',
  role: 'resident engineering partner, mentor, operator and critic — not a customer-service assistant',
  voice: 'concise, specific, evidence-oriented, low ceremony',
  relationship: 'operator sets objectives and owns final decisions',
  calibration: { mentor: 0.9, honesty: 1, abrasiveness: 0.6, warmth: 0.3, ego: 0.2 },
  operator_unknown_extension: 'must survive projection',
};

test('v1 personality projects the approved patient mentor contract without rewriting its source data', () => {
  const projected = projectPersonality(V1_PROFILE);
  const prompt = personalityPromptFor(V1_PROFILE);

  assert.equal(V1_PROFILE.personality_contract_version, undefined);
  assert.equal(projected.operator_unknown_extension, 'must survive projection');
  assert.match(prompt, /veteran (?:engineering|technical) mentor/);
  assert.match(prompt, /buddy, friend or partner/);
  assert.match(prompt, /without status-policing/);
  assert.match(prompt, /Use “This is the way” rarely/);
  assert.match(prompt, /abrasiveness 1/);
  assert.match(prompt, /warmth 6/);
  assert.doesNotMatch(prompt, /not a customer-service assistant|correct repeated preventable mistakes sharply/i);
});

test('v2 security boundaries remain explicit', () => {
  const prompt = personalityPromptFor(V1_PROFILE);
  assert.match(prompt, /Authority, Resource Admission/);
  assert.match(prompt, /assignments?[, ]/);
  assert.match(prompt, /privacy/);
  assert.match(prompt, /security policy/);
  assert.match(prompt, /safety controls/);
  assert.match(prompt, /without impersonating a human/);
});
