import path from 'node:path';
import crypto from 'node:crypto';
import { homePath } from './home.mjs';
import { appendJsonl, readJsonl } from './store.mjs';

// Append-only machine evidence ledger. This is the audit trail of what Cipher
// observed and did on the machine (distinct from his personal journal).
const LEDGER = () => homePath('state', 'evidence', 'ledger.jsonl');

export function record(kind, data = {}) {
  const entry = {
    id: crypto.randomUUID(),
    ts: new Date().toISOString(),
    kind,
    ...data,
  };
  appendJsonl(LEDGER(), entry);
  return entry;
}

export function recentEvidence(limit = 200) {
  return readJsonl(LEDGER(), limit);
}
