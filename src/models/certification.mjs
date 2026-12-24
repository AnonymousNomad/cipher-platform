// MODEL CERTIFICATION - the pin for each brain in the roster.
//
// THE POINT
// =========
// The certified gate refuses a brain it cannot verify. That refusal is the
// security property, and it must not be weakened to make a model swap work.
//
// So a brain becomes CERTIFIED the same way the resident did: its digest is
// PINNED in a written record, and the record is only written after the
// measurement battery has actually run against it. A digest that is merely
// "on disk" is not a certification.
//
// The certified gate accepts a model whose observed digest matches:
//   - the pinned resident digest, OR
//   - a digest in this certification record.
//
// Anything else is refused exactly as before. The roster widens WHICH brains
// may answer under Cipher's identity; it does not make the check looser.
//
// The record lives on disk, not in source, because it is EVIDENCE produced
// by a measurement - and a pin written after the fact, in code, would be a
// claim rather than a record.

import fs from 'node:fs';
import path from 'node:path';
import { homePath } from '../home.mjs';

export const CERTIFICATION_SCHEMA = 'cipher-model-certifications/1';

const RECORD_FILE = () => homePath('state', 'model-certifications.json');

function readRecord() {
  try {
    const raw = fs.readFileSync(RECORD_FILE(), 'utf8').replace(/^\uFEFF/, '');
    const j = JSON.parse(raw);
    if (!j || typeof j !== 'object' || !j.tiers || typeof j.tiers !== 'object') {
      return { schema: CERTIFICATION_SCHEMA, tiers: {} };
    }
    return j;
  } catch {
    return { schema: CERTIFICATION_SCHEMA, tiers: {} };
  }
}

function writeRecord(record) {
  fs.mkdirSync(path.dirname(RECORD_FILE()), { recursive: true });
  fs.writeFileSync(RECORD_FILE(), JSON.stringify(record, null, 2));
  return record;
}

/**
 * Pin a tier's certification. Called only by the certification flow, and
 * only after the battery has produced a verdict.
 */
export function recordCertification(entry) {
  if (!entry?.tier_id) throw new Error('TIER_ID_REQUIRED');
  if (!entry?.model_sha256) throw new Error('MODEL_SHA256_REQUIRED');
  // THE BAR IS 4/4, ENFORCED HERE. A pin is written only for an all-probes-pass
  // battery; a 3/4 (or any failed probe) is refused with a named error so no
  // caller can write a partial certification into the record.
  if (entry.verdict !== undefined && entry.verdict !== 'CERTIFIED') {
    const badVerdict = new Error(`CERTIFICATION_REFUSED: verdict "${entry.verdict}" is not CERTIFIED`);
    badVerdict.code = 'CERTIFICATION_REFUSED';
    throw badVerdict;
  }
  const probes = entry.probes;
  if (!Array.isArray(probes) || probes.length < 4) {
    const incomplete = new Error(`CERTIFICATION_REQUIRES_ALL_PROBES_PASS: the bar is 4/4, got ${Array.isArray(probes) ? probes.length : 0} probe(s)`);
    incomplete.code = 'CERTIFICATION_REQUIRES_ALL_PROBES_PASS';
    throw incomplete;
  }
  const failedProbes = probes.filter((probe) => probe?.pass !== true);
  if (failedProbes.length > 0) {
    const failedIds = failedProbes.map((probe) => probe?.id || 'UNNAMED').join(', ');
    const refused = new Error(`CERTIFICATION_REQUIRES_ALL_PROBES_PASS: failed probe(s): ${failedIds}`);
    refused.code = 'CERTIFICATION_REQUIRES_ALL_PROBES_PASS';
    throw refused;
  }
  const record = readRecord();
  record.tiers[entry.tier_id] = {
    tier_id: entry.tier_id,
    label: entry.label ?? entry.tier_id,
    model_sha256: String(entry.model_sha256).toLowerCase(),
    artifact_sha256: entry.artifact_sha256 ? String(entry.artifact_sha256).toLowerCase() : null,
    template_identity: entry.template_identity ?? null,
    arch_family: entry.arch_family ?? null,
    quantization: entry.quantization ?? null,
    file_name: entry.file_name ?? null,
    certified_at: entry.certified_at ?? new Date().toISOString(),
    verdict: entry.verdict ?? 'CERTIFIED',
    probes: entry.probes ?? null,
    notes: entry.notes ?? null,
  };
  writeRecord(record);
  return record.tiers[entry.tier_id];
}

/**
 * Every digest that is pinned as certified, mapped to the tier that owns it.
 * The gate consults this.
 */
export function certifiedDigests() {
  const record = readRecord();
  const out = new Map();
  for (const [id, t] of Object.entries(record.tiers || {})) {
    if (!t || t.verdict !== 'CERTIFIED' || !t.model_sha256) continue;
    out.set(String(t.model_sha256).toLowerCase(), {
      tier_id: id,
      label: t.label,
      arch_family: t.arch_family ?? null,
      certified_at: t.certified_at ?? null,
    });
  }
  return out;
}

/**
 * The raw record. The roster reads this so that a tier's VERIFICATION label
 * comes from the measurement that was actually recorded - never from a flag
 * written next to the file list.
 */
export function readCertificationRecord() {
  return readRecord();
}

// REMOVED 2026-12-23 (WS-3 item 9): certificationFor() and allCertifications()
// were exported and had zero callers. The per-tier lookup the roster needs is
// verificationFromRecord() in roster.mjs (which reads the record through
// readCertificationRecord), and the gate consumes certifiedDigests(). Keeping
// a second, unused way to read the record only invites drift.
