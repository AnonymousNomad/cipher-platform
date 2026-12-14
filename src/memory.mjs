import path from 'node:path';
import crypto from 'node:crypto';
import { homePath } from './home.mjs';
import { appendJsonl, readJsonl, readJsonlReport } from './store.mjs';
import { scrubSecretText } from './execution-trace.mjs';

// Multiple forms of memory. Only relevant memory is retrieved into a prompt;
// nothing is injected wholesale. 'sensory' holds screen observations and other
// sensed input, always with provenance.
export const FORMS = ['self', 'operator', 'relationship', 'working', 'device', 'sensory'];

// Directive (CIPHER-ARCHITECTURE §3) memory object fields. Every record carries
// the full shape; older records are normalized on read so nothing is lost.
export const CONSOLIDATION_STATES = ['none', 'candidate', 'review_needed', 'rejected', 'promoted'];

// Namespace mapping (directive §3.4) -> local form. Kept here so callers can use
// either the directive namespace or the short form.
export const NAMESPACE_FORMS = {
  'personal': 'operator',
  'cipher': 'self',
  'workstation': 'device',
  'relationship': 'relationship',
  'working': 'working',
  'sensory': 'sensory',
};

function fileFor(form) {
  return homePath('memory', `${form}.jsonl`);
}

// Normalize any stored record (old or new) into the unified directive object.
// Missing fields get honest defaults; nothing is fabricated.
export function memoryObject(rec = {}) {
  const created = rec.created_at || rec.ts || new Date().toISOString();
  return {
    memory_id: rec.memory_id || rec.id || crypto.randomUUID(),
    namespace: rec.namespace || rec.form || 'working',
    type: rec.type || rec.kind || 'note',
    subject: rec.subject || (Array.isArray(rec.tags) && rec.tags[0]) || null,
    content: rec.content != null ? String(rec.content) : String(rec.text || ''),
    created_at: created,
    updated_at: rec.updated_at || rec.ts || created,
    source: rec.source || 'cipher',
    provenance: rec.provenance || rec.evidence || null,
    confidence: rec.confidence == null ? null : Number(rec.confidence),
    importance: Number.isFinite(rec.importance) ? Number(rec.importance) : Number(rec.weight) || 1,
    recency: rec.recency != null ? rec.recency : null,
    retrieval_count: Number(rec.retrieval_count) || 0,
    last_retrieved: rec.last_retrieved || null,
    expires_at: rec.expires_at || null,
    supersedes: rec.supersedes || null,
    contradicted_by: Array.isArray(rec.contradicted_by) ? rec.contradicted_by : [],
    evidence_refs: rec.evidence_refs || rec.evidence || null,
    owner_editable: rec.owner_editable !== false,
    consolidation_state: rec.consolidation_state || 'none',
    // back-compat short aliases (existing UI/tests read these)
    id: rec.memory_id || rec.id || null,
    form: rec.namespace || rec.form || 'working',
    text: rec.content != null ? String(rec.content) : String(rec.text || ''),
    tags: Array.isArray(rec.tags) ? rec.tags : [],
    weight: Number.isFinite(rec.importance) ? Number(rec.importance) : Number(rec.weight) || 1,
    kind: rec.type || rec.kind || 'note',
    ts: rec.created_at || rec.ts || created,
    evidence: rec.provenance || rec.evidence || null,
    // --- the provenance wire --------------------------------------------
    // Added 2026-11-16. A memory record that cannot name the turn that
    // produced it is an assertion with no evidence, and the memory
    // constellation cannot honestly draw a cause without it. These fields
    // answer: WHO did it (actor), WITH WHAT (tool), UNDER WHICH MODEL
    // (model), and WHY (why), tied to the exact run (origin.run_id) and
    // the exact execution trace (origin.trace_id) that produced it.
    //
    // Old records simply carry nulls - nothing is fabricated, and nothing
    // already written changes meaning.
    origin: {
      run_id: rec.origin?.run_id ?? null,
      trace_id: rec.origin?.trace_id ?? null,
    },
    actor: rec.actor ?? null,
    tool: rec.tool ?? null,
    model: {
      provider: rec.model?.provider ?? null,
      name: rec.model?.name ?? null,
      build: rec.model?.build ?? null,
    },
    why: rec.why ?? null,
    receipt_id: rec.receipt_id ?? null,
    // 'provenance' records are the audit trail of turns. They are never
    // recalled into a prompt (see retrieve()).
    record_class: rec.record_class || 'note',
    // A retracted record was withdrawn by the owner: the bytes stay in the
    // append-only file, retrieval drops it (see retrieve()).
    retracted: rec._retraction === true || rec.retracted === true,
    retracted_at: rec.retracted_at ?? null,
    retracted_reason: rec.retracted_reason ?? null,
    retracted_by: rec.retracted_by ?? null,
  };
}

// True if a record is superseded by another (directive: a changed fact replaces
// the old one instead of both being recalled) or has expired.
export function isStale(rec, nowMs = Date.now()) {
  const o = memoryObject(rec);
  if (o.retracted) return { stale: true, reason: 'retracted' };
  if (o.expires_at) {
    const exp = Date.parse(o.expires_at);
    if (Number.isFinite(exp) && exp <= nowMs) return { stale: true, reason: 'expired' };
  }
  if (o.contradicted_by && o.contradicted_by.length) {
    return { stale: true, reason: 'superseded' };
  }
  return { stale: false, reason: null };
}

// kind: 'fact' | 'observation' | 'preference' | 'note'. A visual guess is an
// observation with a confidence, never a fact.
export function addMemory({
  form = 'working',
  text,
  tags = [],
  weight = 1,
  source = 'cipher',
  kind = 'note',
  confidence = null,
  evidence = null,
  // directive fields
  subject = null,
  importance = null,
  expires_at = null,
  supersedes = null,
  consolidation_state = 'none',
  // provenance wire
  origin = null,
  actor = null,
  tool = null,
  model = null,
  why = null,
  receipt_id = null,
  record_class = 'note',
} = {}) {
  if (!FORMS.includes(form)) form = 'working';
  if (!text) throw new Error('memory text required');
  const now = new Date().toISOString();
  const rec = {
    memory_id: crypto.randomUUID(),
    namespace: form,
    type: kind,
    subject: subject || (Array.isArray(tags) ? tags[0] : null) || null,
    content: scrubSecretText(text),
    created_at: now,
    updated_at: now,
    source,
    provenance: evidence,
    confidence: confidence == null ? null : Number(confidence),
    importance: importance == null ? Number(weight) || 1 : Number(importance),
    recency: null,
    retrieval_count: 0,
    last_retrieved: null,
    expires_at,
    supersedes,
    contradicted_by: [],
    evidence_refs: evidence,
    owner_editable: true,
    consolidation_state: CONSOLIDATION_STATES.includes(consolidation_state) ? consolidation_state : 'none',
    origin: {
      run_id: origin?.run_id ?? null,
      trace_id: origin?.trace_id ?? null,
    },
    actor: actor ?? null,
    tool: tool ?? null,
    model: {
      provider: model?.provider ?? null,
      name: model?.name ?? null,
      build: model?.build ?? null,
    },
    why: why ?? null,
    receipt_id: receipt_id ?? null,
    record_class: record_class || 'note',
  };
  appendJsonl(fileFor(form), rec);
  return memoryObject(rec);
}

// Record something Cipher SENSED (saw/heard) as an observation, with provenance.
export function observe({ text, confidence = 0.8, source = 'screen observation', tags = [], evidence = null, form = 'sensory' } = {}) {
  return addMemory({
    form,
    text,
    tags: ['observation', ...tags],
    source,
    kind: 'observation',
    confidence,
    evidence,
  });
}

// Record a fact. Requires evidence — will not promote a guess to a fact.
export function assertFact({ text, source = 'cipher', tags = [], evidence = null, form = 'working' } = {}) {
  if (!evidence) throw new Error('a fact requires evidence; use observe() for inferences');
  return addMemory({ form, text, tags: ['fact', ...tags], source, kind: 'fact', confidence: 1, evidence });
}

// Supersede an old memory with a new one: the old record is marked contradicted_by
// the new memory_id so retrieval skips it (directive supersession). Memory files
// are append-only, so we append a tombstone line carrying the same memory_id.
export function supersede(oldMemoryId, newMemoryId, form = null) {
  const forms = form ? [form] : FORMS;
  for (const f of forms) {
    const recs = readJsonl(fileFor(f));
    const hit = recs.find((r) => (r.memory_id || r.id) === oldMemoryId);
    if (hit) {
      appendJsonl(fileFor(f), {
        memory_id: oldMemoryId,
        namespace: hit.namespace || hit.form || f,
        type: hit.type || hit.kind || 'note',
        content: hit.content != null ? hit.content : hit.text,
        created_at: hit.created_at || hit.ts,
        updated_at: new Date().toISOString(),
        contradicted_by: [newMemoryId],
        consolidation_state: 'none',
        _tombstone: true,
      });
      return { ok: true, form: f };
    }
  }
  return { ok: false, error: 'NOT_FOUND', oldMemoryId };
}

// Withdraw a memory. Append-only, exactly like supersede(): the original line
// stays in the file and a retraction tombstone is appended, so the bytes remain
// auditable. The difference is retrieval - a retracted record is EXCLUDED from
// prompts entirely, while a superseded one is only demoted.
export function retract(memoryId, { form = null, reason = null, actor = null } = {}) {
  if (!memoryId) return { ok: false, error: 'MEMORY_ID_REQUIRED' };
  const forms = form ? [form] : FORMS;
  for (const f of forms) {
    const recs = readJsonl(fileFor(f));
    const hit = recs.find((r) => (r.memory_id || r.id) === memoryId);
    if (hit) {
      const now = new Date().toISOString();
      appendJsonl(fileFor(f), {
        memory_id: memoryId,
        namespace: hit.namespace || hit.form || f,
        type: hit.type || hit.kind || 'note',
        content: hit.content != null ? hit.content : hit.text,
        created_at: hit.created_at || hit.ts,
        updated_at: now,
        retracted_at: now,
        retracted_reason: reason == null ? null : String(reason).slice(0, 400),
        retracted_by: actor == null ? null : String(actor).slice(0, 120),
        contradicted_by: [],
        consolidation_state: 'none',
        _tombstone: true,
        _retraction: true,
      });
      return { ok: true, form: f, memory_id: memoryId, retracted_at: now };
    }
  }
  return { ok: false, error: 'NOT_FOUND', memoryId };
}

export function allMemories(form, limit = 0) {
  const forms = form ? [form] : FORMS;
  return fold(forms.flatMap((f) => readJsonl(fileFor(f), limit).map(memoryObject)));
}

// Fold tombstones into the live records so a superseded memory reports its
// contradicted_by list instead of appearing twice. A retraction is TERMINAL:
// once a record is withdrawn, a later supersede tombstone must not bring it
// back into a prompt.
function fold(records) {
  const byId = new Map();
  for (const r of records) {
    const prev = byId.get(r.memory_id);
    const tomb = (r.contradicted_by || []).length > 0 || r.retracted === true;
    if (!prev || tomb) {
      const merged = { ...prev, ...r };
      const src = prev?.retracted ? prev : (r.retracted ? r : null);
      if (src) {
        merged.retracted = true;
        merged.retracted_at = src.retracted_at ?? null;
        merged.retracted_reason = src.retracted_reason ?? null;
        merged.retracted_by = src.retracted_by ?? null;
      }
      byId.set(r.memory_id, merged);
    }
  }
  return [...byId.values()];
}

function tokenize(s) {
  return String(s).toLowerCase().match(/[a-z0-9']+/g) || [];
}

// CIPHER-01b — a past operator turn is not durable memory.
//
// The router used to persist every deterministic intent reply into the
// working form as "O: <operator message>\nC: <canned reply>". Retrieved into
// later prompts, those exemplars taught the model to reproduce the canned
// answer instead of answering the operator (a request for a novel came back
// as the capability list). They are excluded from retrieval entirely.
//
// The same form was used for a second, quieter contamination path: when the
// engine gate was NOT certified, the router stored the operator message on
// its own as "O: <message>" (no reply line). That record carries no canned
// answer, but it is still a PAST OPERATOR UTTERANCE, and a prompt that
// shows "O: Show me the five biggest processes. You must call the
// process_inspect tool." inside the MEMORY block invites the resident to
// answer a request the operator did not make this turn. Those are excluded
// too.
//
// The records are NOT deleted and the log stays append-only and auditable:
// the owner can still read every past turn in the session transcript and in
// the memory browser. Only the retrieval surface changes.
//
// Scope: the operator form is untouched. An operator-authored NOTE that
// happens to begin with "O: " stays retrievable; only the working form's
// transcript-shaped records are excluded.
const ROUTER_EXEMPLAR = /^\s*O:\s[\s\S]*\nC:\s/;
const OPERATOR_TURN = /^\s*O:\s/;

function memoryForm(rec) {
  return String(rec?.namespace ?? rec?.form ?? '').toLowerCase();
}

export function isRouterExemplar(rec) {
  const text = String(rec?.content ?? rec?.text ?? '');
  if (ROUTER_EXEMPLAR.test(text)) return true;
  return memoryForm(rec) === 'working' && OPERATOR_TURN.test(text);
}

// Lightweight keyword retrieval. Deterministic, no model required. Superseded
// and expired records are demoted out of the result (directive temporal truth).
// Router exemplars are excluded entirely (CIPHER-01b).
export function retrieve(query, k = 6) {
  const terms = tokenize(query);
  if (!terms.length) return [];
  const now = Date.now();
  const scored = fold(allMemories())
    .filter((r) => !isRouterExemplar(r))
    // Provenance records are an audit trail of turns, not knowledge. They
    // answer "what happened"; they must never answer "what should I know".
    .filter((r) => r.record_class !== 'provenance')
    // A retracted record never enters a prompt. Unlike a superseded one it is
    // not demoted: the owner withdrew it.
    .filter((r) => !r.retracted)
    .map((r) => {
      const toks = new Set(tokenize(`${r.content} ${(r.tags || []).join(' ')}`));
      let hits = 0;
      for (const t of terms) if (toks.has(t)) hits += 1;
      if (!hits) return null;
      const stale = isStale(r, now);
      const ageDays = (now - Date.parse(r.created_at || 0)) / 86400000;
      const recency = 1 / (1 + ageDays / 30);
      let score = (hits / Math.sqrt(terms.length)) * (r.importance || 1) * (0.5 + 0.5 * recency);
      if (stale.stale) score *= 0.25; // demote, don't erase: still auditable
      return { r, score, stale };
    });
  return scored
    .filter(Boolean)
    .sort((a, b) => b.score - a.score)
    .slice(0, k)
    .map((x) => ({ ...x.r, retrieval_count: (x.r.retrieval_count || 0) + 1, last_retrieved: new Date().toISOString(), _stale: x.stale.stale ? x.stale.reason : null }));
}

export function memorySummary() {
  const counts = {};
  for (const f of FORMS) counts[f] = readJsonl(fileFor(f)).length;
  return counts;
}

// Lines the reader could not parse, per form. A record the store cannot read is
// invisible to retrieval, to the listing and to the mirror, so the count is
// reported instead of being dropped in silence. memorySummary() keeps its
// one-key-per-form contract; this is the separate, additive surface.
export function memorySkips({ limit = 50 } = {}) {
  const by_form = {};
  const lines = [];
  let total = 0;
  for (const f of FORMS) {
    const { skipped } = readJsonlReport(fileFor(f));
    by_form[f] = skipped.length;
    total += skipped.length;
    for (const s of skipped) lines.push({ form: f, index: s.index, bytes: s.bytes });
  }
  return { total, by_form, lines: lines.slice(0, limit) };
}
