// memory-lessons.mjs -- the lesson ledger.
//
// WHY THIS EXISTS
// ---------------
// Cipher already has a memory store (memory.mjs) and a journal and an evidence
// trail. What it did NOT have is the one thing that makes a crew get better
// instead of merely busier: a place where a finished piece of work states what it
// TAUGHT. Without that, every dispatch starts from the same blank template, and
// a platform that repeats its own mistakes is not "continuous", it is
// circular.
//
// THE LAW (non-negotiable)
//   1. A lesson MUST CITE. `cite` names a memory record id, a journal/audit line Boden
//      or a file path + sha. An uncited lesson is REFUSED at the store boundary
//      (`LESSON_UNCITED`) -- it is not stored as a private hunch.
//   2. A lesson is APPEND-ONLY. Nothing edits or deletes a prior lesson; a wrong
//      lesson is superseded by a new one, and the old one keeps its history.
//   3. A lesson is NOT a model instruction. It is text retrieved into a packet,
//      and the packet labels its provenance. We never inject it as a hidden
//      system preference -- that would be the silent-preference failure mode
//      this file exists to prevent.
//   4. Retrieval is BOUNDED and SCOPED (lane-scoped, newest-first, cap). A crew
//      that reminds itself of everything remembers nothing.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const LESSON_SCHEMA = 'cipher-lesson/1';
const MAX_LESSON_BYTES = Number(process.env.CIPHER_LESSON_MAX_BYTES || 700);
const DEFAULT_CAP = Number(process.env.CIPHER_LESSON_RETRIEVAL_CAP || 8);

export function lessonsDir(home) {
  return path.join(home || 'E:/CipherHome', 'state', 'lessons');
}

function laneFile(home, lane) {
  const safe = String(lane || 'default').toLowerCase().replace(/[^a-z0-9._-]+/g, '-').slice(0, 80);
  fs.mkdirSync(lessonsDir(home), { recursive: true });
  return path.join(lessonsDir(home), safe + '.jsonl');
}

// What counts as a citation. Deliberately strict: a word alone is not a cite.
const CITATION_SHAPES = [
  /^(m|mem)_[a-z0-9_-]{8,}$/i,          // a memory record id (Cipher uses m_<rand>_<rand>)
  /^[a-z]+_[a-z0-9]{8,}$/i,             // any typed record id (les_, dsp_, clw_ ...)
  /^(audit|journal|evidence):[A-Za-z0-9._:\/-]{4,}$/, // a ledger line locator
  /^[A-Za-z]:[\\/].*[\\/][^\\/]*\.(mjs|js|md|json|jsonl|txt|png|log)$/i, // a file path
  /^(dsp|dsp_|DISK)-[A-Za-z0-9-]{6,}$/,  // a dispatch / run id
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/,  // a timestamp of a known event
];

export function isCitation(value) {
  const v = String(value || '').trim();
  if (v.length < 6) return false;
  return CITATION_SHAPES.some((re) => re.test(v));
}

/**
 * Record one lesson. Returns the stored record, or a refusal.
 *
 * Refusals are structured and audited -- a refused lesson is not silence, it is a
 * recorded answer that the caller has to deal with.
 */
export function recordLesson({ home, lane, text, cite, dispatchId = null, workerId = null, now = () => new Date() } = {}) {
  const t = String(text || '').trim();
  if (!t) return { ok: false, error: 'LESSON_TEXT_REQUIRED' };
  if (Buffer.byteLength(t, 'utf8') > MAX_LESSON_BYTES) {
    return { ok: false, error: 'LESSON_TOO_LONG', maxBytes: MAX_LESSON_BYTES, bytes: Buffer.byteLength(t, 'utf8') };
  }
  if (!isCitation(cite)) return { ok: false, error: 'LESSON_UNCITED', cite: cite == null ? null : String(cite).slice(0, 160) };

  const rec = {
    schema: LESSON_SCHEMA,
    id: 'les_' + crypto.randomBytes(6).toString('hex'),
    at: now().toISOString(),
    lane: lane || 'default',
    worker_id: workerId || null,
    dispatch_id: dispatchId || null,
    text: t,
    cite: String(cite),
  };
  const f = laneFile(home, lane);
  fs.appendFileSync(f, JSON.stringify(rec) + '\n', 'utf8');
  return { ok: true, schema: LESSON_SCHEMA, lesson: rec, stored_in: f };
}

/**
 * Retrieve the newest lessons for a lane. Bounded, newest-first, honest.
 *
 * An empty lane returns an explicit "none recorded" -- never a fabricated line
 * and never a silent blank that a packet could render as "nothing to know".
 */
export function lessonsFor({ home, lane, limit = DEFAULT_CAP } = {}) {
  const cap = Math.max(0, Math.min(Number(limit) || 0, 50));
  let raw = '';
  try { raw = fs.readFileSync(laneFile(home, lane), 'utf8'); } catch { return []; }
  const out = [];
  var lines = raw.split(/\r?\n/);
  for (var i = lines.length - 1; i >= 0 && out.length < cap; i--) {
    var line = lines[i].trim();
    if (!line) continue;
    try { out.push(JSON.parse(line)); } catch { /* a torn line is skipped, not guessed */ }
  }
  return out;
}

/** A compact markdown block for the Context Packet. Empty is stated, not implied. */
export function renderLessons({ home, lane, limit = DEFAULT_CAP } = {}) {
  var rows = lessonsFor({ home: home, lane: lane, limit: limit });
  if (!rows.length) return '## LESSONS\n- none recorded for this lane yet (honest empty -- not "none exist")';
  var md = ['## LESSONS (newest first, cited)'];
  for (var i = 0; i < rows.length; i++) {
    md.push('- ' + rows[i].text + '\n  cite: ' + rows[i].cite + (rows[i].dispatch_id ? '\n  from: ' + rows[i].dispatch_id : ''));
  }
  return md.join('\n');
}
