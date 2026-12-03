import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const EVIDENCE_SCHEMA = 'cipher-harness-evidence/1';
const HERE = path.dirname(fileURLToPath(import.meta.url));

export function sha256Json(value) {
  const text = JSON.stringify(value === undefined ? null : value);
  return crypto.createHash('sha256').update(text === null ? 'null' : text).digest('hex');
}

// The content hash of the code the measurement ran against. A path cannot
// distinguish two versions of one directory, so the bytes are hashed.
export function harnessCodeFingerprint(extraFiles = []) {
  const files = [];
  try {
    for (const name of fs.readdirSync(HERE)) if (name.endsWith('.mjs')) files.push(path.join(HERE, name));
  } catch {
    throw new Error('HARNESS_CODE_DIR_UNREADABLE');
  }
  for (const extra of extraFiles) files.push(extra);
  const hash = crypto.createHash('sha256');
  for (const file of files.sort()) {
    hash.update(path.basename(file));
    hash.update(fs.readFileSync(file));
  }
  return hash.digest('hex');
}

// RAW evidence: the full call list with arguments and outcomes, never a
// count. The summary is derived and is never the authoritative record.
export function buildRunEvidence({ runId, missionId, model, requestedModel, role, provider, execution, codeSha256, calls, startedAt, finishedAt, modelResult } = {}) {
  const list = Array.isArray(calls) ? calls : [];
  return {
    schema: EVIDENCE_SCHEMA,
    run_id: runId || null,
    mission_id: missionId || null,
    model_id: model || null,
    // THE REQUESTED MODEL IS NOT THE MODEL THAT RAN. The record carries both,
    // so a reader can never mistake a request for a result.
    requested_model_id: requestedModel || null,
    role: role || null,
    provider: provider || null,
    execution: execution || 'local',
    model_result: modelResult || 'MEASURED',
    code_sha256: codeSha256 || null,
    started_at: startedAt || null,
    finished_at: finishedAt || null,
    calls: list.map((call, index) => ({ seq: index + 1, ...call })),
    summary: {
      calls: list.length,
      ok: list.filter((c) => c && c.ok === true).length,
      failed: list.filter((c) => c && c.ok !== true).length,
    },
  };
}

export class EvidenceWriter {
  constructor(filePath) { this.filePath = filePath; }
  write(record) {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    fs.appendFileSync(this.filePath, JSON.stringify(record) + String.fromCharCode(10), 'utf8');
    return record;
  }
  read() {
    if (!fs.existsSync(this.filePath)) return [];
    return fs.readFileSync(this.filePath, 'utf8').split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line));
  }
}
