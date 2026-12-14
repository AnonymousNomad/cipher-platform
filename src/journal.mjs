import path from 'node:path';
import { homePath } from './home.mjs';
import { appendJsonl, readJsonl } from './store.mjs';

// Cipher's personal journal (his own continuity), separate from the machine
// evidence ledger in state/evidence.
function journalFile(d = new Date()) {
  const day = d.toISOString().slice(0, 10);
  return homePath('journal', `${day}.jsonl`);
}

export function writeJournal(text, meta = {}) {
  const entry = { ts: new Date().toISOString(), text: String(text), ...meta };
  appendJsonl(journalFile(), entry);
  return entry;
}

export function recentJournal(days = 7, limit = 100) {
  const out = [];
  const now = new Date();
  for (let i = 0; i < days; i += 1) {
    const day = new Date(now.getTime() - i * 86400000);
    out.push(...readJsonl(journalFile(day)));
  }
  return out.slice(-limit);
}
