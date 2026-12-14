import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { CIPHER_HOME, CIPHER_EDITION } from '../config.mjs';
import { assessmentStatus, assessmentBriefing } from '../assessment/assessment.mjs';
import { record } from '../evidence.mjs';

// Private Barry letter gate.
//
// The approved letter is a private, byte-checked asset outside this repository.
// It is never copied into the source tree, logged, sent to the model, or shown
// before a completed assessment generated from the collaborator's own
// authorized workspace. This module exposes eligibility and an explicit read
// operation only; presence in the edition is not authority to display early.

const EDITION = CIPHER_EDITION;
const LETTER_PATH = process.env.CIPHER_BARRY_LETTER_PATH || '';
const EXPECTED_SHA = (process.env.CIPHER_BARRY_LETTER_SHA256 || '').toLowerCase();
const MANIFEST_PATH = process.env.CIPHER_BARRY_LETTER_MANIFEST || '';

function readManifest() {
  if (!MANIFEST_PATH) return null;
  try {
    const j = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8').replace(/^\uFEFF/, ''));
    return {
      source: j.source || null,
      sha256: String(j.sha256 || '').toLowerCase() || null,
      bytes: Number(j.bytes) || null,
      approved: j.approved === true,
      release_status: j.release_status ? String(j.release_status).toUpperCase() : null,
      private: j.private === true,
    };
  } catch { return null; }
}

function hashFile(file) {
  try {
    const buf = fs.readFileSync(file);
    return { bytes: buf.length, sha256: crypto.createHash('sha256').update(buf).digest('hex') };
  } catch (e) {
    return { error: String(e?.code || e?.message || e) };
  }
}

function assessmentGate() {
  const a = assessmentStatus();
  const b = assessmentBriefing(a);
  const evidence = a?.evidence_basis || {};
  const gate = {
    assessment_status: a?.status || 'NOT_READY',
    assessment_edition: a?.subject?.edition || null,
    projects: evidence.projects ?? 0,
    readable_git_repositories: evidence.readable_git_repositories ?? 0,
    recommendations: a?.summary?.recommendations ?? 0,
    complete: false,
    reason: null,
  };
  if (a?.status !== 'COMPLETE') { gate.reason = 'ASSESSMENT_NOT_COMPLETE'; return gate; }
  if (a?.subject?.edition !== 'barry') { gate.reason = 'ASSESSMENT_NOT_BARRY_WORKSPACE'; return gate; }
  if (gate.projects < 1) { gate.reason = 'NO_PROJECTS_ASSESSED'; return gate; }
  if (gate.readable_git_repositories < 1) { gate.reason = 'NO_READABLE_GIT_REPOSITORIES'; return gate; }
  if (gate.recommendations < 1) { gate.reason = 'NO_RECOMMENDATIONS_YET'; return gate; }
  gate.complete = true;
  return gate;
}

export function letterStatus() {
  const gate = assessmentGate();
  if (EDITION !== 'barry') {
    return {
      available: false,
      eligible: false,
      edition: EDITION,
      reason: 'NOT_BARRY_EDITION',
      assessment: gate,
      private: true,
      wording_preserved: true,
    };
  }
  const manifest = readManifest();
  const source = LETTER_PATH || manifest?.source || '';
  const expected = EXPECTED_SHA || manifest?.sha256 || '';
  if (!source) {
    return { available: false, eligible: false, edition: EDITION, reason: 'LETTER_NOT_CONFIGURED', assessment: gate, private: true, wording_preserved: true };
  }
  if (!manifest) {
    return { available: false, eligible: false, edition: EDITION, reason: 'LETTER_APPROVAL_MANIFEST_REQUIRED', assessment: gate, private: true, wording_preserved: true };
  }
  if (!manifest.private) {
    return { available: false, eligible: false, edition: EDITION, reason: 'LETTER_MANIFEST_NOT_PRIVATE', assessment: gate, private: true, wording_preserved: true };
  }
  const actual = hashFile(source);
  if (actual.error) {
    return { available: false, eligible: false, edition: EDITION, reason: 'LETTER_MISSING', detail: actual.error, assessment: gate, private: true, wording_preserved: true };
  }
  if (!expected || actual.sha256 !== expected) {
    return { available: false, eligible: false, edition: EDITION, reason: 'LETTER_HASH_MISMATCH', bytes: actual.bytes, assessment: gate, private: true, wording_preserved: true };
  }
  if (manifest.release_status !== 'OPERATOR_APPROVED' || !manifest.approved) {
    return {
      available: true,
      eligible: false,
      edition: EDITION,
      reason: 'LETTER_PENDING_OPERATOR_APPROVAL',
      approval_status: manifest.release_status || 'PENDING_OPERATOR_APPROVAL',
      bytes: actual.bytes,
      sha256_matches: true,
      assessment: gate,
      private: true,
      wording_preserved: true,
    };
  }
  if (!gate.complete) {
    return { available: true, eligible: false, edition: EDITION, reason: gate.reason, bytes: actual.bytes, sha256_matches: true, assessment: gate, private: true, wording_preserved: true };
  }
  return {
    available: true,
    eligible: true,
    edition: EDITION,
    reason: null,
    approval_status: 'OPERATOR_APPROVED',
    bytes: actual.bytes,
    sha256_matches: true,
    assessment: gate,
    private: true,
    wording_preserved: true,
    note: 'Operator-approved private letter is eligible only after a completed assessment from this Barry workspace.',
  };
}

export function readLetter() {
  const status = letterStatus();
  if (!status.eligible) {
    const err = new Error(status.reason || 'LETTER_NOT_ELIGIBLE');
    err.code = status.reason || 'LETTER_NOT_ELIGIBLE';
    err.status = status;
    throw err;
  }
  const source = LETTER_PATH || readManifest()?.source;
  const expected = EXPECTED_SHA || readManifest()?.sha256;
  const buf = fs.readFileSync(source);
  const actual = crypto.createHash('sha256').update(buf).digest('hex');
  if (actual !== expected) {
    const err = new Error('LETTER_HASH_MISMATCH');
    err.code = 'LETTER_HASH_MISMATCH';
    throw err;
  }
  // Record only eligibility/hash/size, never the private text.
  record('letter_read', {
    edition: 'barry',
    sha256: actual,
    bytes: buf.length,
    source: 'private-asset',
    assessment_revision: assessmentStatus()?.revision ?? null,
  });
  return { content: buf.toString('utf8'), sha256: actual, bytes: buf.length };
}

export function letterIsPrivateEdition() {
  return EDITION === 'barry';
}
