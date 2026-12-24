import fs from 'node:fs';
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

// THE COMPACTION JOURNAL. A durable, append-only record of a compaction
// transaction: compaction/start -> compaction/summary -> compaction/end.
// Written synchronously so a crash mid-compaction leaves a detectable orphan
// (a start with no matching end) instead of a silently complete swap. An
// unmatched lock blocks every compaction entry point until it is resolved.
export const COMPACTION_JOURNAL_SCHEMA = 'cipher-compaction-journal/1';

export function compactionJournalFile() {
  return homePath('journal', 'compaction.jsonl');
}

/** Append one compaction journal event. Synchronous on purpose: durable claim. */
export function appendCompactionEvent(event = {}) {
  const entry = { schema: COMPACTION_JOURNAL_SCHEMA, at: new Date().toISOString(), ...event };
  const file = compactionJournalFile();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.appendFileSync(file, JSON.stringify(entry) + '\n', 'utf8');
  return entry;
}

export function readCompactionJournal() {
  try {
    return fs.readFileSync(compactionJournalFile(), 'utf8').split(/\r?\n/).filter(Boolean).map((line) => {
      try { return JSON.parse(line); } catch { return { unparsed: true, raw: line }; }
    });
  } catch {
    return [];
  }
}

/**
 * State of the compaction lock from the journal. A compaction id with a start
 * and no end is an unmatched lock, and blocks compaction.
 */
export function compactionLockState() {
  const events = readCompactionJournal().filter((e) => e && typeof e.compaction_id === 'string' && typeof e.event === 'string');
  const transactions = new Map();
  const order = [];
  for (const event of events) {
    const id = event.compaction_id;
    if (!transactions.has(id)) {
      transactions.set(id, { compaction_id: id, started_at: null, summary_at: null, ended_at: null });
      order.push(id);
    }
    const tx = transactions.get(id);
    if (event.event === 'compaction/start') tx.started_at = event.at || null;
    else if (event.event === 'compaction/summary') tx.summary_at = event.at || null;
    else if (event.event === 'compaction/end') tx.ended_at = event.at || null;
  }
  const unmatched = order.map((id) => transactions.get(id)).filter((tx) => tx.started_at && !tx.ended_at);
  const latest = unmatched.length ? unmatched[unmatched.length - 1] : null;
  const last = events.length ? events[events.length - 1] : null;
  return {
    locked: Boolean(latest),
    compaction_id: latest ? latest.compaction_id : null,
    started_at: latest ? latest.started_at : null,
    summary_recorded: Boolean(latest && latest.summary_at),
    unmatched: unmatched.map((tx) => tx.compaction_id),
    event_count: events.length,
    last_event: last ? { event: last.event, compaction_id: last.compaction_id, at: last.at || null } : null,
  };
}
