import test from 'node:test';
import assert from 'node:assert/strict';
import {
  loadEvidence,
  evaluateEvidence,
  buildCheckpoint,
  renderMarkdown,
} from './phase04-role-coding-v2-checkpoint.mjs';

const ROOT = 'E:/pc-manager/artifacts/role-coding-v2-20261216T015826Z';
const input = await loadEvidence(ROOT);
const research = {
  sources: [{ title: 'Opened test source', id: 'test-1', claim: 'Format and semantics remain separate.', url: 'https://example.test/opened', implication: 'Measure the contract before changing the model.', opened: true }],
  confirms: ['A complete answer can still violate its executable contract.'],
  constrains: ['Use a pre-registered format control next.'],
  architecture: ['Keep the existing runtime and oracle.'],
  silent: ['One case cannot select a model.'],
  snippet_level: [],
};

test('real E4B evidence passes independent verification and staged-ID recomputation', () => {
  const result = evaluateEvidence(input);
  assert.equal(result.ok, true, result.errors.join(', '));
  assert.ok(result.checks.length >= 50);
  assert.equal(result.metrics.correct, 0);
  assert.equal(result.metrics.unparsed, 1);
  assert.equal(result.metrics.completion_tokens, 58);
  assert.equal(result.metrics.staged_revision_id, '94aef24bc9c592a76376613297485739c276654840edf13528947b53946af306');
});

test('promotion tampering fails closed', () => {
  const changed = structuredClone(input);
  changed.staged.role_qualification[0].status = 'ACCEPTED';
  changed.staged.role_qualification[0].verification = 'VERIFIED';
  const result = evaluateEvidence(changed);
  assert.equal(result.ok, false);
  assert.ok(result.errors.includes('STAGED_QUAL_STATUS'));
  assert.ok(result.errors.includes('STAGED_QUAL_VERIFICATION'));
  assert.ok(result.errors.includes('STAGED_REVISION_ID_MISMATCH'));
});

test('accepted-base tampering fails closed in both isolated and source stores', () => {
  const isolated = structuredClone(input);
  isolated.current.revision_id = 'tampered';
  assert.ok(evaluateEvidence(isolated).errors.includes('ISOLATED_CURRENT_BASE_CHANGED'));
  const source = structuredClone(input);
  source.acceptedSourceCurrent.revision_id = 'tampered';
  assert.ok(evaluateEvidence(source).errors.includes('SOURCE_CURRENT_BASE_CHANGED'));
});

test('checkpoint output is deterministic and preserves the honest outcome', () => {
  const checkpoint = buildCheckpoint(input, research);
  assert.deepEqual(buildCheckpoint(input, research), checkpoint);
  const markdown = renderMarkdown(checkpoint);
  assert.equal(markdown, renderMarkdown(checkpoint));
  assert.ok(markdown.includes('UNPARSED / PATCH_INVALID'));
  assert.ok(markdown.includes('MEASURED/PENDING'));
  assert.ok(markdown.includes('not role-qualified'));
  assert.ok(markdown.includes('SEARCH:'));
  assert.ok(markdown.includes('Opened test source'));
});
