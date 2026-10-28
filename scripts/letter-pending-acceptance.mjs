// Real private letter release-state acceptance. The letter is byte-checked but
// PENDING_OPERATOR_APPROVAL; even a complete Barry assessment must not make it
// displayable. No letter text is read into this test or written to evidence.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-letter-pending-'));
fs.mkdirSync(path.join(home, 'state'), { recursive: true });
const letterPath = 'C:\\NomadicLabs\\control-plane\\private\\barry\\LETTER_FROM_NOMAD_APPROVED.md';
const manifestPath = 'C:\\NomadicLabs\\control-plane\\private\\barry\\letter-manifest.json';
const expectedSha = 'b4570345c98626b3cef592c5567aa0d7a849a851e190487fec51d5484f233f9a';

process.env.CIPHER_HOME = home;
process.env.CIPHER_EDITION = 'barry';
process.env.CIPHER_COLLABORATOR_ID = 'barry';
process.env.CIPHER_BARRY_LETTER_PATH = letterPath;
process.env.CIPHER_BARRY_LETTER_MANIFEST = manifestPath;
process.env.CIPHER_BARRY_LETTER_SHA256 = expectedSha;

const { letterStatus, readLetter } = await import('../src/edition/letter.mjs');

// A complete, valid Barry assessment is present. Approval is still separate.
fs.writeFileSync(path.join(home, 'state', 'collaborator-assessment.json'), JSON.stringify({
  schema: 'cipher-collaborator-assessment/1',
  status: 'COMPLETE',
  subject: { kind: 'collaborator', id: 'barry', label: 'Barry', edition: 'barry' },
  generated_at: new Date().toISOString(),
  revision: 4,
  registry_generated_at: new Date().toISOString(),
  evidence_basis: { projects: 3, readable_git_repositories: 3 },
  summary: { items: 6, recommendations: 2, strengths: 2, risks: 2, habits: 1, by_color: { RED: 2, YELLOW: 1, GREEN: 3 } },
  items: [],
  corrections: [],
  policy: { work_evidence_only: true, personal_traits: false, execution_authorized: false },
}), 'utf8');

const status = letterStatus();
assert.equal(status.edition, 'barry');
assert.equal(status.available, true);
assert.equal(status.eligible, false);
assert.equal(status.reason, 'LETTER_PENDING_OPERATOR_APPROVAL');
assert.equal(status.approval_status, 'PENDING_OPERATOR_APPROVAL');
assert.equal(status.sha256_matches, true);
assert.equal(status.bytes, 2895);
assert.equal(status.assessment?.complete, true);
assert.equal(JSON.stringify(status).includes('content'), false);
assert.throws(() => readLetter(), /LETTER_PENDING_OPERATOR_APPROVAL/);

const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8').replace(/^\uFEFF/, ''));
assert.equal(manifest.approved, false);
assert.equal(manifest.release_status, 'PENDING_OPERATOR_APPROVAL');
assert.equal(manifest.sha256, expectedSha);
assert.equal(manifest.bytes, 2895);

fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
console.log('real letter pending-approval gate: PASS');
console.log(JSON.stringify({ eligible: status.eligible, reason: status.reason, approval_status: status.approval_status, sha256_matches: status.sha256_matches, bytes: status.bytes, content_read: false }, null, 2));
