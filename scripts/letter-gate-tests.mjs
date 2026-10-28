import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-letter-test-'));
const home = path.join(sandbox, 'home');
fs.mkdirSync(path.join(home, 'state'), { recursive: true });
const letterFile = path.join(sandbox, 'letter.md');
const letterText = 'Private approved fixture letter.\n\nExact wording remains exact.\n';
fs.writeFileSync(letterFile, letterText, 'utf8');
const hash = crypto.createHash('sha256').update(Buffer.from(letterText)).digest('hex');
const manifestFile = path.join(sandbox, 'manifest.json');
const manifest = {
  source: letterFile,
  sha256: hash,
  bytes: Buffer.byteLength(letterText),
  approved: true,
  release_status: 'OPERATOR_APPROVED',
  private: true,
};
fs.writeFileSync(manifestFile, JSON.stringify(manifest), 'utf8');

process.env.CIPHER_HOME = home;
process.env.CIPHER_EDITION = 'barry';
process.env.CIPHER_COLLABORATOR_ID = 'barry';
process.env.CIPHER_BARRY_LETTER_PATH = letterFile;
process.env.CIPHER_BARRY_LETTER_SHA256 = hash;
process.env.CIPHER_BARRY_LETTER_MANIFEST = manifestFile;

const { letterStatus, readLetter } = await import('../src/edition/letter.mjs');

let status = letterStatus();
assert.equal(status.edition, 'barry');
assert.equal(status.available, true);
assert.equal(status.eligible, false);
assert.equal(status.reason, 'ASSESSMENT_NOT_COMPLETE');
assert.equal(JSON.stringify(status).includes('Private approved fixture letter'), false);
assert.throws(() => readLetter(), /ASSESSMENT_NOT_COMPLETE/);

const assessment = {
  schema: 'cipher-collaborator-assessment/1',
  status: 'COMPLETE',
  subject: { kind: 'collaborator', id: 'barry', label: 'Barry', edition: 'barry' },
  generated_at: new Date().toISOString(),
  revision: 3,
  registry_generated_at: new Date().toISOString(),
  evidence_basis: { projects: 2, readable_git_repositories: 2 },
  summary: { items: 2, recommendations: 1, strengths: 1, risks: 1, habits: 0, by_color: { RED: 1, YELLOW: 0, GREEN: 1 } },
  items: [],
  corrections: [],
  policy: { work_evidence_only: true, personal_traits: false, execution_authorized: false },
};
fs.writeFileSync(path.join(home, 'state', 'collaborator-assessment.json'), JSON.stringify(assessment), 'utf8');
status = letterStatus();
assert.equal(status.eligible, true);
assert.equal(status.reason, null);
assert.equal(status.private, true);
assert.equal(status.wording_preserved, true);
assert.equal(JSON.stringify(status).includes('Private approved fixture letter'), false);
const read = readLetter();
assert.equal(read.content, letterText);
assert.equal(read.sha256, hash);

// Hash mismatch must fail closed before assessment/read.
fs.writeFileSync(letterFile, 'tampered wording', 'utf8');
status = letterStatus();
assert.equal(status.eligible, false);
assert.equal(status.reason, 'LETTER_HASH_MISMATCH');
assert.throws(() => readLetter(), /LETTER_HASH_MISMATCH/);

// Pending operator approval must fail closed even with matching bytes and a
// complete assessment. This is the real-letter release state until signoff.
fs.writeFileSync(letterFile, letterText, 'utf8');
fs.writeFileSync(manifestFile, JSON.stringify({ ...manifest, approved: false, release_status: 'PENDING_OPERATOR_APPROVAL' }), 'utf8');
status = letterStatus();
assert.equal(status.available, true);
assert.equal(status.eligible, false);
assert.equal(status.reason, 'LETTER_PENDING_OPERATOR_APPROVAL');
assert.equal(JSON.stringify(status).includes('Private approved fixture letter'), false);
assert.throws(() => readLetter(), /LETTER_PENDING_OPERATOR_APPROVAL/);

// An absent approval manifest is also not permission.
fs.rmSync(manifestFile, { force: true });
status = letterStatus();
assert.equal(status.eligible, false);
assert.equal(status.reason, 'LETTER_APPROVAL_MANIFEST_REQUIRED');
assert.throws(() => readLetter(), /LETTER_APPROVAL_MANIFEST_REQUIRED/);

console.log('letter gate tests: PASS');
console.log(JSON.stringify({ hash, bytes: Buffer.byteLength(letterText), gate: 'assessment-complete', content_logged: false }, null, 2));
