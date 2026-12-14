import assert from 'node:assert/strict';
import test from 'node:test';

import { toHelixEvent } from '../src/memory/helix-adapter.mjs';

test('confidence alone never upgrades an ordinary memory into a verified Helix event', () => {
  const result = toHelixEvent({
    type: 'note',
    content: 'A high-confidence note without evidence.',
    confidence: 1,
  });

  assert.equal(result.ok, true);
  assert.equal(result.event.verified, false);
  assert.notEqual(result.event.kind, 'verified_solution');
});

test('a fact without source evidence is not projected as a verified solution', () => {
  const result = toHelixEvent({
    type: 'fact',
    content: 'An unsupported fact claim.',
    confidence: 1,
    evidence: '',
  });

  assert.equal(result.ok, true);
  assert.equal(result.event.verified, false);
  assert.notEqual(result.event.kind, 'verified_solution');
});

test('an evidence-backed fact retains the verified-solution projection', () => {
  const result = toHelixEvent({
    type: 'fact',
    content: 'A fact with a source reference.',
    confidence: 1,
    evidence: { ref: 'evidence://fixture/fact-1', sha256: 'a'.repeat(64) },
  });

  assert.equal(result.ok, true);
  assert.equal(result.event.verified, true);
  assert.equal(result.event.kind, 'verified_solution');
});
