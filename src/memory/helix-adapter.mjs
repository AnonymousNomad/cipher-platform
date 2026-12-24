import path from 'node:path';
import fs from 'node:fs';
import { allMemories, memoryObject } from '../memory.mjs';
import { homePath } from '../home.mjs';
import { readJson, writeJsonAtomic, appendJsonl, readJsonl } from '../store.mjs';

// Tier-A (Cipher JSONL memory) <-> Tier-B (Covert Helix event schema) adapter.
//
// This adapter does NOT replace Cipher's working memory and does not call the
// Covert Engine process. It mirrors Cipher's normalized memory into the
// `covert-helix-event/1` shape in a local sidecar, and provides deterministic,
// bounded recall with provenance, confidence, recency, and supersession. The
// existing memory module remains the source of truth until the Helix primary
// path is separately qualified.

export const HELIX_SCHEMA = 'cipher-helix-adapter/1';
export const HELIX_EVENT_FORMAT = 'covert-helix-event/1';

const DIR = () => homePath('memory', 'helix');
const EVENTS = () => path.join(DIR(), 'events.jsonl');

const STATE = () => path.join(DIR(), 'state.json');

// THE WORKING WINDOW. Memory Helix gives the models a bounded working memory:
// recall() sees only events inside the last 30 days by default. The window is
// overridable with CIPHER_HELIX_WINDOW_DAYS or a per-call windowDays, and a
// caller that needs older material can pass includeExpired: true. Events
// outside the window are never dropped from events.jsonl - status() reports
// them as outside.
export const HELIX_DEFAULT_WINDOW_DAYS = 30;
const DAY_MS = 86400000;

export function helixWindow({ now = Date.now(), windowDays } = {}) {
  let days = windowDays;
  let source = 'explicit';
  if (days === undefined || days === null) {
    const raw = process.env.CIPHER_HELIX_WINDOW_DAYS;
    const parsed = raw === undefined || raw === '' ? NaN : Number(raw);
    if (Number.isFinite(parsed) && parsed > 0) { days = parsed; source = 'env'; }
    else { days = HELIX_DEFAULT_WINDOW_DAYS; source = 'default'; }
  }
  days = Number(days);
  if (!Number.isFinite(days) || days <= 0) { days = HELIX_DEFAULT_WINDOW_DAYS; source = 'default'; }
  const at = Number(now);
  const reference = Number.isFinite(at) ? at : Date.now();
  return { days, source, now: reference, cutoff_ms: reference - days * DAY_MS };
}

function timestampOf(event) {
  const raw = event?.timestamp_ms;
  if (raw === null || raw === undefined || raw === '') return null;
  const ts = Number(raw);
  return Number.isFinite(ts) ? ts : null;
}

function withinWindow(event, cutoffMs) {
  const ts = timestampOf(event);
  return ts !== null && ts >= cutoffMs;
}

const NAMESPACE = {
  self: 'user',
  operator: 'user',
  relationship: 'user',
  device: 'runtime',
  sensory: 'runtime',
  working: 'project',
};

const KIND = {
  observation: 'observation',
  fact: 'verified_solution',
  preference: 'preference',
  note: 'decision',
  task: 'task_state',
  task_state: 'task_state',
  tool_result: 'tool_result',
  failure: 'failed_attempt',
  failed_attempt: 'failed_attempt',
  correction: 'user_correction',
  user_correction: 'user_correction',
  model_selection: 'model_selection',
  runtime: 'runtime_event',
};

function isSecretLike(value) {
  const s = String(value || '');
  const prefixes = ['sk-', 'AKIA', 'ghp_', 'github_pat_', 'xoxb-', 'Bearer '];
  if (prefixes.some((p) => s.includes(p))) return true;
  for (const word of s.split(/[\s"',;]+/)) {
    if (word.length >= 48 && /^[A-Za-z0-9_+/=-]+$/.test(word)) return true;
  }
  const lower = s.toLowerCase();
  return ['password=', 'passwd=', 'api_key=', 'apikey=', 'secret=', 'token='].some((p) => lower.includes(p));
}

function hasSourceEvidence(value) {
  if (typeof value === 'string') return value.trim().length > 0;
  if (Array.isArray(value)) return value.length > 0;
  return value !== null && typeof value === 'object' && Object.keys(value).length > 0;
}

function isEvidenceBackedFact(rec) {
  const type = rec?.type || rec?.kind;
  const evidence = rec?.provenance ?? rec?.evidence;
  return type === 'fact' && Number(rec?.confidence) === 1 && hasSourceEvidence(evidence);
}

function provenanceFor(rec) {
  const evidence = rec.provenance || rec.evidence || null;
  const isProvenance = rec?.record_class === 'provenance';
  // A provenance record names its actor in the source, because "who acted" is
  // part of the claim, not metadata about it.
  const source = isProvenance
    ? `${String(rec.source || 'cipher')}/actor=${rec.actor || 'unknown'}`
    : String(rec.source || 'cipher');
  return {
    source: source.slice(0, 120),
    timestamp_ms: Date.parse(rec.created_at || rec.ts || 0) || Date.now(),
    revision: '',
    evidence: evidence == null ? '' : (typeof evidence === 'string' ? evidence : JSON.stringify(evidence)).slice(0, 1000),
    // A provenance record is a factual record of a turn that happened. It is
    // verified by the existence of its run id, not by a claim it makes.
    verified: isProvenance ? Boolean(rec.origin?.run_id) : isEvidenceBackedFact(rec),
  };
}

export function toHelixEvent(rec) {
  const o = memoryObject(rec);
  const rawKind = o.type || o.kind;
  const verifiedFact = isEvidenceBackedFact(o);
  // A provenance record is a turn, not a fact. It belongs in the
  // model_session namespace and carries the run/trace identity in the
  // session_id / task_id fields that were previously always empty.
  const isProvenance = o.record_class === 'provenance';
  const kind = isProvenance
    ? 'model_selection'
    : rawKind === 'fact' && !verifiedFact
      ? 'observation'
      : KIND[o.type] || KIND[o.kind] || 'decision';
  const namespace = isProvenance
    ? 'model_session'
    : NAMESPACE[o.namespace] || NAMESPACE[o.form] || 'project';
  if (isSecretLike(o.content)) return { ok: false, error: 'HELIX_SECRET_REJECTED', memory_id: o.memory_id };
  const provenance = provenanceFor(o);
  return {
    ok: true,
    event: {
      format: HELIX_EVENT_FORMAT,
      memory_id: o.memory_id,
      timestamp_ms: Date.parse(o.created_at) || Date.now(),
      namespace,
      session_id: isProvenance ? String(o.origin?.trace_id || '') : '',
      project_id: String(o.tags?.find((t) => /^project:/i.test(t)) || '').replace(/^project:/i, ''),
      task_id: isProvenance ? String(o.origin?.run_id || '') : '',
      subject: String((isProvenance ? (o.tool || o.subject) : null) || o.subject || o.tags?.[0] || o.memory_id),
      kind,
      payload: String(o.content || ''),
      provenance,
      confidence: Number.isFinite(Number(o.confidence)) ? Math.max(0, Math.min(1, Number(o.confidence))) : (kind === 'verified_solution' ? 1 : 0.5),
      verified: provenance.verified,
    },
  };
}

function loadState() {
  return readJson(STATE(), { schema: HELIX_SCHEMA, next_id: 1, mirrored: {}, last_sync: null }) || {
    schema: HELIX_SCHEMA, next_id: 1, mirrored: {}, last_sync: null,
  };
}

export function sync({ full = false } = {}) {
  const state = loadState();
  if (full) {
    // Explicit rebuild: keep the old file out of the active path.
    try { fs.unlinkSync(EVENTS()); } catch { /* no file */ }
    state.mirrored = {};
    state.next_id = 1;
  }
  const records = allMemories();
  let appended = 0;
  let rejected = 0;
  let skipped_retracted = 0;
  const rejections = [];
  for (const rec of records) {
    const o = memoryObject(rec);
    // A withdrawn record is never mirrored, so a full sync drops its event
    // from the sidecar as well.
    if (o.retracted) { skipped_retracted += 1; continue; }
    if (state.mirrored[o.memory_id]) continue;
    const mapped = toHelixEvent(o);
    if (!mapped.ok) {
      rejected += 1;
      rejections.push({ memory_id: o.memory_id, error: mapped.error });
      continue;
    }
    const event = { ...mapped.event, id: state.next_id };
    appendJsonl(EVENTS(), event);
    state.mirrored[o.memory_id] = state.next_id;
    state.next_id += 1;
    appended += 1;
  }
  state.last_sync = new Date().toISOString();
  writeJsonAtomic(STATE(), state);
  return { ok: true, schema: HELIX_SCHEMA, mode: 'SIDECAR_MIRROR', appended, rejected, skipped_retracted, rejections, mirrored_total: Object.keys(state.mirrored).length };
}

function foldEvents(events) {
  // A newer event for the same subject key supersedes older *fact-like*
  // events. Observations and runtime events remain independently auditable.
  const supersedable = new Set(['verified_solution', 'preference', 'decision', 'task_state', 'user_correction']);
  const latestByKey = new Map();
  for (const e of events) {
    if (!supersedable.has(e.kind)) continue;
    const key = `${e.namespace}|${e.subject}`;
    const prev = latestByKey.get(key);
    if (!prev || Number(e.timestamp_ms) >= Number(prev.timestamp_ms)) latestByKey.set(key, e);
  }
  return events.map((e) => {
    const key = `${e.namespace}|${e.subject}`;
    const latest = supersedable.has(e.kind) ? latestByKey.get(key) : null;
    const superseded = latest && latest.id !== e.id;
    const expired = e.valid_until_ms && Number(e.valid_until_ms) <= Date.now();
    return { ...e, _superseded: !!superseded || !!expired, _stale_reason: expired ? 'expired' : superseded ? 'superseded' : null };
  });
}

function tokenize(s) {
  return String(s || '').toLowerCase().match(/[a-z0-9']+/g) || [];
}

// Events derived from a memory the owner retracted must never come back through
// recall. Events mirrored after memory_id existed carry it; older ones are
// matched on the exact payload they copied from the record.
function retractedMatcher() {
  const retracted = allMemories().filter((r) => r.retracted);
  const ids = new Set(retracted.map((r) => r.memory_id).filter(Boolean));
  const payloads = new Set(retracted.map((r) => String(r.content ?? r.text ?? '')));
  return (e) => (e.memory_id && ids.has(e.memory_id)) || payloads.has(String(e.payload ?? ''));
}

export function recall(query, { k = 6, budgetTokens = 600, scope = null, now = Date.now(), windowDays, includeExpired = false } = {}) {
  const window = helixWindow({ now, windowDays });
  const windowMeta = { days: window.days, source: window.source, cutoff_ms: window.cutoff_ms, include_expired: Boolean(includeExpired) };
  const terms = tokenize(query);
  if (!terms.length) return { schema: HELIX_SCHEMA, query, hits: [], selected: [], rejected: [], tokens_est: 0, budget_tokens: budgetTokens, window: windowMeta, note: 'empty query' };
  const folded = foldEvents(readJsonl(EVENTS(), 5000));
  // Supersession is folded over the whole record, then the working window
  // decides what is eligible. The file itself is never rewritten.
  const events = includeExpired ? folded : folded.filter((e) => withinWindow(e, window.cutoff_ms));
  const isRetracted = retractedMatcher();
  const scoped = (scope ? events.filter((e) => scope.includes(e.namespace)) : events)
    .filter((e) => !isRetracted(e));
  const scored = [];
  for (const e of scoped) {
    const hay = `${e.subject} ${e.payload}`.toLowerCase();
    let hits = 0;
    for (const t of terms) if (hay.includes(t)) hits += 1;
    if (!hits) continue;
    const age = Math.max(0, now - Number(e.timestamp_ms || 0));
    const recency = 1 / (1 + age / (30 * 86400000));
    let score = (hits / Math.sqrt(terms.length)) * (0.5 + 0.5 * recency) + (e.verified ? 0.25 : 0);
    if (e._superseded) score *= 0.25;
    scored.push({ ...e, score: Number(score.toFixed(4)), age_ms: age });
  }
  scored.sort((a, b) => b.score - a.score);
  const selected = [];
  const rejected = [];
  let tokens = 0;
  for (const hit of scored.slice(0, Math.max(1, k))) {
    const est = Math.max(1, Math.ceil(String(hit.payload).length / 4));
    if (tokens + est > budgetTokens) {
      rejected.push({ id: hit.id, subject: hit.subject, why: `budget ${budgetTokens} tokens exceeded` });
      continue;
    }
    tokens += est;
    selected.push({ id: hit.id, namespace: hit.namespace, subject: hit.subject, kind: hit.kind, text: hit.payload, score: hit.score, confidence: hit.confidence, verified: hit.verified, source: hit.provenance?.source || null, age_ms: hit.age_ms, superseded: hit._superseded, why: `keyword overlap + recency${hit.verified ? ' + verified' : ''}${hit._superseded ? ' (demoted: stale)' : ''}` });
  }
  return { schema: HELIX_SCHEMA, query, hits: scored.length, selected, rejected, tokens_est: tokens, budget_tokens: budgetTokens, window: windowMeta, sidecar: EVENTS() };
}

export function status({ now = Date.now(), windowDays } = {}) {
  const state = loadState();
  const events = readJsonl(EVENTS(), 5000);
  const folded = foldEvents(events);
  const active = folded.filter((e) => !e._superseded);
  const hidden = folded.filter((e) => retractedMatcher()(e)).length;
  const window = helixWindow({ now, windowDays });
  const inside = events.filter((e) => withinWindow(e, window.cutoff_ms));
  const stamps = events.map(timestampOf).filter((t) => t !== null);
  const insideStamps = inside.map(timestampOf).filter((t) => t !== null);
  const oldest = stamps.length ? stamps.reduce((a, b) => Math.min(a, b)) : null;
  const newest = stamps.length ? stamps.reduce((a, b) => Math.max(a, b)) : null;
  const inWindowOldest = insideStamps.length ? insideStamps.reduce((a, b) => Math.min(a, b)) : null;
  const inWindowNewest = insideStamps.length ? insideStamps.reduce((a, b) => Math.max(a, b)) : null;
  return {
    schema: HELIX_SCHEMA,
    mode: 'SIDECAR_MIRROR_NOT_PRIMARY',
    source_of_truth: 'Cipher Tier-A JSONL memory',
    events: events.length,
    active: active.length,
    superseded: folded.length - active.length,
    hidden_retracted: hidden,
    mirrored_memories: Object.keys(state.mirrored || {}).length,
    last_sync: state.last_sync || null,
    window: {
      days: window.days,
      source: window.source,
      cutoff_ms: window.cutoff_ms,
      in_window: inside.length,
      outside_window: events.length - inside.length,
      oldest_timestamp_ms: oldest,
      newest_timestamp_ms: newest,
      oldest_at: oldest === null ? null : new Date(oldest).toISOString(),
      newest_at: newest === null ? null : new Date(newest).toISOString(),
      in_window_oldest_timestamp_ms: inWindowOldest,
      in_window_newest_timestamp_ms: inWindowNewest,
    },
    path: EVENTS(),
    note: 'This adapter mirrors Cipher memory into the Helix event shape and provides bounded recall. It does not replace the working memory path and does not call the Covert Engine. recall() applies the working window; status() reports events inside and outside it.',
  };
}

export function eventFilePath() {
  return EVENTS();
}
