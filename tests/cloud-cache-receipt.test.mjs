// D005 R3 — CACHE PARITY, RECEIPTED: what a metered cloud call can prove about
// prefix-cache reads, end to end.
//
// The meter (src/cloud/meter.mjs) already records the provider's
// usage.prompt_tokens_details.cached_tokens under tokens.cached with a named
// cached_state (MEASURED / NOT_REPORTED / PARTIAL, and NOT_APPLICABLE on the
// local tier). This file pins the D005 additive surfacing:
//
//   1. the meter state carries cached + cached_state with the three honest
//      states, and no cache reading is ever invented as a zero;
//   2. usageLine renders the reading only when cached_state travels, and a
//      NOT_REPORTED state renders as its name — never as 0;
//   3. local turn bodies gain NO usage keys, so the local evidence schema is
//      unchanged;
//   4. all three cloud slots normalise to one usage shape carrying both cache
//      keys together (slot parity);
//   5. the honesty projection derives the cache reading from the last mission
//      receipt, naming absence (NOT_RUN) instead of a zero;
//   6. receipt projection rows carry the same named reading.

import test from 'node:test';
import assert from 'node:assert/strict';

const { createMeter } = await import('../src/cloud/meter.mjs');
const { usageLine, normaliseTurnEvidence } = await import('../src/ui/desktop/reasoning.js');
const { deriveHonesty, projectReceipts } = await import('../src/cloud/projection.mjs');

const DETAILS = { prompt_tokens_details: { cached_tokens: 12 } };

test('the meter names its cache state: MEASURED, NOT_REPORTED, PARTIAL', () => {
  const measured = createMeter({ model: 'm' });
  measured.record({ prompt_tokens: 100, completion_tokens: 10, ...DETAILS });
  assert.equal(measured.state().tokens.cached, 12);
  assert.equal(measured.state().tokens.cached_state, 'MEASURED');

  const unreported = createMeter({ model: 'm' });
  unreported.record({ prompt_tokens: 100, completion_tokens: 10 });
  assert.equal(unreported.state().tokens.cached, 0);
  assert.equal(unreported.state().tokens.cached_state, 'NOT_REPORTED');

  const partial = createMeter({ model: 'm' });
  partial.record({ prompt_tokens: 100, completion_tokens: 10, ...DETAILS });
  partial.record({ prompt_tokens: 100, completion_tokens: 10 });
  assert.equal(partial.state().tokens.cached, 12);
  assert.equal(partial.state().tokens.cached_state, 'PARTIAL');
});

test('usageLine renders the cache reading only when cached_state travels', () => {
  // Local shape (no cache keys): byte-identical to the historical line.
  assert.equal(usageLine({ prompt_tokens: 20, completion_tokens: 4, total_tokens: 24 }), 'tokens 20→4 tok · total 24');
  assert.equal(usageLine({}), 'tokens NOT MEASURED');
  // Metered shape with a measured cache reading.
  assert.equal(
    usageLine({ prompt_tokens: 20, completion_tokens: 4, total_tokens: 24, cached_tokens: 12, cached_state: 'MEASURED' }),
    'tokens 20→4 tok · total 24 · cache 12 tok MEASURED',
  );
  // NOT_REPORTED is a name, never a zero.
  assert.equal(
    usageLine({ prompt_tokens: 20, completion_tokens: 4, total_tokens: 24, cached_state: 'NOT_REPORTED' }),
    'tokens 20→4 tok · total 24 · cache NOT_REPORTED',
  );
});

test('a local turn body gains no cache usage keys', () => {
  const norm = normaliseTurnEvidence({
    reply: 'Lisbon.',
    mark: { model: 'gemma.gguf', summary: '24.1 tok/s', usage: { prompt_tokens: 2246, completion_tokens: 130, total_tokens: 2376 } },
    evidence: { status: 'MEASURED', matches_serving_model: true, reason: null },
  });
  assert.equal(Object.prototype.hasOwnProperty.call(norm.usage, 'cached_tokens'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(norm.usage, 'cached_state'), false);
  assert.equal(usageLine(norm.usage), 'tokens 2246→130 tok · total 2376');
});

test('a metered mission body carries both cache keys through the normaliser', () => {
  const body = {
    run: { text: 'DONE', model_result: 'REAL_MODEL_RESULT', started_at: '2026-12-26T00:00:00.000Z', finished_at: '2026-12-26T00:00:02.000Z' },
    honesty: { provider: 'cloud:amd-token-plan', model_result: 'REAL_MODEL_RESULT', real_model_gate: 'RUN', network_egress: 'DECLARED', egress_host: 'token.enchanced.ai', credits_spent: 0, cost_state: 'NOT_REPORTED', usage: { prompt: 16, completion: 5, total: 21, cached_tokens: 8, cached_state: 'MEASURED' } },
  };
  const norm = normaliseTurnEvidence(body);
  assert.equal(norm.usage.cached_tokens, 8);
  assert.equal(norm.usage.cached_state, 'MEASURED');
  assert.equal(usageLine(norm.usage), 'tokens 16→5 tok · total 21 · cache 8 tok MEASURED');
  assert.ok(norm.evidence.honesty.usage.cached_tokens === 8, 'the honesty block travels whole');
});

test('the honesty projection derives the cache reading from the last mission receipt', () => {
  const measured = deriveHonesty([
    { kind: 'mission', provider: 'cloud:amd-token-plan', real_model_gate: 'RUN', credits_spent: 0, cost_state: 'NOT_REPORTED', usage: { prompt: 16, completion: 5, total: 21, cached_tokens: 8, cached_state: 'MEASURED' } },
  ]);
  assert.equal(measured.cached_tokens, 8);
  assert.equal(measured.cached_state, 'MEASURED');

  const unreported = deriveHonesty([
    { kind: 'mission', provider: 'cloud:amd-token-plan', real_model_gate: 'RUN', credits_spent: 0, cost_state: 'NOT_REPORTED', usage: { prompt: 16, completion: 5, total: 21 } },
  ]);
  assert.equal(unreported.cached_tokens, null);
  assert.equal(unreported.cached_state, 'NOT_REPORTED');

  const neverRan = deriveHonesty([]);
  assert.equal(neverRan.cached_tokens, null);
  assert.equal(neverRan.cached_state, 'NOT_RUN');
});

test('receipt projection rows carry the named cache reading', () => {
  const rows = projectReceipts([
    { kind: 'mission', model: 'Clef', tier: 'cloud', status: 'COMPLETE', policy_decision: 'ALLOW', evidence_sha256: 'sha', usage: { prompt: 16, completion: 5, total: 21, cached_tokens: 8, cached_state: 'MEASURED' } },
    { kind: 'mission', model: 'Clef', tier: 'cloud', status: 'COMPLETE', policy_decision: 'ALLOW', evidence_sha256: 'sha' },
  ]);
  assert.equal(rows[0].cached_tokens, 8);
  assert.equal(rows[0].cached_state, 'MEASURED');
  assert.equal(rows[1].cached_tokens, null);
  assert.equal(rows[1].cached_state, 'NOT_REPORTED');
});
