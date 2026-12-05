import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { homePath } from '../../home.mjs';
import { record, recentEvidence } from '../../evidence.mjs';
import { scrubSecretText, isSecretKey } from '../../execution-trace.mjs';

// Mission Receipts. Every class-1/2 action leaves a receipt in the machine
// evidence ledger (the "no claim without a receipt" law). A Mission Receipt is
// the summary record of a completed mission: what was inspected, what changed,
// what was verified, and the pre/post hashes that prove clean state.

// Auto-receipt for a single governed action (written by invoke()).
export function writeReceipt({ name, args = {}, envelope }) {
  const id = crypto.randomUUID();
  const summary = summarize(args);
  record('action_receipt', {
    receipt_id: id,
    capability: name,
    class: envelope?.authority?.class ?? null,
    ok: envelope?.ok ?? null,
    via: envelope?.authority?.via ?? null,
    timing_ms: envelope?.timing_ms ?? null,
    // Stage 3: the assignment verdict travels on every project-scoped receipt
    // (actor / project / live owner / status / decision). No file content.
    assignment: envelope?.assignment ?? null,
    plan: envelope?.plan ?? null,
    args_summary: summary,
  });
  return id;
}

// A full Mission Receipt written at the end of a mission (harmless or mutation).
//   { mission, project, head, build, test, verification, mutations[], notes }
export function missionReceipt({
  mission = 'unnamed',
  project = null,
  head = null,
  branch = null,
  build = null,
  test = null,
  verification = null,
  mutations = [],
  notes = null,
} = {}) {
  const id = crypto.randomUUID();
  const entry = record('mission_receipt', {
    receipt_id: id,
    mission,
    project,
    head,
    branch,
    build,
    test,
    verification,
    mutations,
    notes,
    ts: new Date().toISOString(),
  });
  // Also persist a human-readable copy under CipherHome for the operator.
  try {
    const dir = path.join(homePath('state'), 'receipts');
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `${id}.json`);
    const tmp = `${file}.tmp-${process.pid}-${Date.now()}`;
    fs.writeFileSync(tmp, JSON.stringify(entry, null, 2), 'utf8');
    fs.renameSync(tmp, file);
  } catch {
    /* the ledger entry is the source of truth; the file copy is convenience */
  }
  return entry;
}

export function recentReceipts(limit = 50) {
  return recentEvidence(limit).filter((e) => e.kind === 'mission_receipt' || e.kind === 'action_receipt');
}

// Reduce args to a safe, small, secret-free summary for the ledger.
function summarize(args) {
  if (!args || typeof args !== 'object') return null;
  const out = {};
  for (const [k, v] of Object.entries(args)) {
    if (k === 'approval' || isSecretKey(k)) continue;
    if (typeof v === 'string') { const clean = scrubSecretText(v); out[k] = clean.length > 200 ? `${clean.slice(0, 200)}…` : clean; }
    else if (typeof v === 'number' || typeof v === 'boolean' || v == null) out[k] = v;
    else if (Array.isArray(v)) out[k] = `array(${v.length})`;
    else out[k] = typeof v;
  }
  return out;
}
