// THE LOCAL MODEL PROVIDER - a real local model driving the harness seam.
//
// WHY THIS FILE EXISTS
// --------------------
// The seam had exactly one real-model provider: the cloud one. Every local
// mission ran the deterministic fixture, so "my local models and my three cloud
// endpoints work the same project through one harness" could not be true. This
// module is the local half, built on the CERTIFIED Covert Engine and nothing
// else: the runtime is not reimplemented, the client is not reimplemented, and
// the tool-call parser is the one the Resident already hardened against
// measured model transcripts. A second parser would be a second opinion about
// what a reply means.
//
// WHAT IT REFUSES
//   * an engine that is not the certified build, or whose loaded model is not
//     the one the mission asked for - refused BEFORE any prompt is sent;
//   * an engine that is not on loopback: a "local" provider that reached the
//     network would be a cloud provider wearing a local label;
//   * any engine refusal, with the engine's own reason - never a quiet "done";
//   * a tool intent that is malformed, ambiguous, or names a capability that
//     does not exist - never executed, never treated as an answer;
//   * an approval. A model may propose arguments; it may never propose
//     permission.
//
// THE WIRE IS THE ENGINE'S, NOT OURS. The certified engine refuses unknown
// top-level fields, so no tools array can be sent: the legal tools are named in
// the prompt and the reply is read with the shipped parser. For the same
// reason only the fields the certified client accepts are ever passed.

import path from 'node:path';
import { registryEntry } from '../models/registry.mjs';
import { buildModelIdentity } from './model-identity.mjs';

export const LOCAL_MODEL_PROVIDER_SCHEMA = 'cipher-local-model-provider/1';
export const LOCAL_PROVIDER_ID = 'local:covert-engine';

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);

function isLoopback(host) {
  return LOOPBACK_HOSTS.has(String(host || '').trim().toLowerCase());
}

// THE SHAPE OF THE CONTEXT. Kept because the omission list and the granted flags are the
// contract's own vocabulary, and because the cloud provider's copy is still the whole rule
// there: off this machine the payload must never travel.
function contextSummary(projection) {
  if (!projection || typeof projection !== 'object') return { schema: null, sources: [], omitted: [] };
  return {
    schema: projection.schema || null,
    sources: (Array.isArray(projection.sources) ? projection.sources : []).map((source) => ({
      id: source.id,
      kind: source.kind,
      granted: Boolean(source.grant && source.grant.approved_by),
      error: source.error || null,
    })),
    omitted: Array.isArray(projection.omitted) ? projection.omitted : [],
  };
}

// THE MACHINE IS THIS MACHINE. MEASURED 2026-12-05, right after the production own computer
// was wired: the kernel hands the WHOLE projection to the provider on every step, and the code
// below summarised it to { id, kind, granted, error }. A local mission therefore read this
// machine through the real bus and then told the model nothing about it, and no seam tool could
// answer either - context_observe returns the same shape. The engine is loopback-only (a
// non-loopback endpoint is refused in next()), so a bounded reading cannot leave this machine,
// and the cloud provider keeps the shape-only rule.
//
// THE READING IS BOUNDED, because the resident context is 8192 tokens and the tool catalogue
// already fills a large part of it. Every clip says so, and a dropped reading names why.
export const MACHINE_DIGEST_CAP = 6000;
const DIGEST_DIFF_CHARS = 1200;
const DIGEST_ENTRIES = 25;
const DIGEST_PROCESS_ROWS = 10;

// MEASURED 2026-12-05: the first version reported the length of the text it was handed, so a
// diff the projection had already bounded at 8,000 characters was reported to the model as 8,000
// when the bus had returned 500,018. A reading that under-reports what the bus returned is a
// projection that lies. originalChars is what the bus actually returned.
function clip(text, cap, originalChars = null) {
  const s = typeof text === 'string' ? text : '';
  const chars = typeof originalChars === 'number' ? originalChars : s.length;
  const over = s.length > cap || chars > s.length;
  return { text: over ? s.slice(0, cap) : s, truncated: over, chars, cap };
}

function readingOf(source) {
  const payload = source && typeof source.payload === 'object' && source.payload ? source.payload : null;
  const result = payload && typeof payload.result === 'object' && payload.result ? payload.result : null;
  const base = {
    id: source.id,
    kind: source.kind,
    granted: Boolean(source.grant && source.grant.approved_by),
    error: source.error || (payload && payload.error) || null,
    refusal: payload && payload.refusal ? payload.refusal : null,
    reading: null,
  };
  if (!result) return base;
  if (source.kind === 'workspace') {
    const listing = result.listing && typeof result.listing === 'object' ? result.listing : null;
    const entries = listing && Array.isArray(listing.entries) ? listing.entries : [];
    return { ...base, reading: {
      root: result.root ?? null,
      entry_count: entries.length,
      entries: entries.slice(0, DIGEST_ENTRIES).map((e) => ({
        name: e && e.name != null ? String(e.name) : null,
        type: e && e.type != null ? String(e.type) : null,
      })),
      named_files: Array.isArray(result.files) ? result.files.map((f) => ({
        path: f && f.path != null ? String(f.path) : null,
        sha256: f && f.sha256 ? f.sha256 : null,
        bytes: f && typeof f.bytes === 'number' ? f.bytes : null,
        ok: Boolean(f && f.ok),
      })) : [],
      truncated: entries.length > DIGEST_ENTRIES,
    } };
  }
  if (source.kind === 'git') {
    const status = result.status && typeof result.status === 'object' ? result.status : null;
    const diff = result.diff && typeof result.diff === 'object' ? result.diff : null;
    const clipped = diff ? clip(diff.diff, DIGEST_DIFF_CHARS, typeof diff.chars === 'number' ? diff.chars : null) : null;
    return { ...base, reading: {
      branch: status ? status.branch ?? null : null,
      head: status ? status.head ?? null : null,
      dirty: status ? status.dirty ?? null : null,
      tracked_changes: status ? status.tracked_changes ?? null : null,
      untracked: status ? status.untracked ?? null : null,
      changes: status ? status.changes ?? null : null,
      diff: clipped,
      truncated: Boolean(clipped && clipped.truncated),
    } };
  }
  if (source.kind === 'process') {
    const top = Array.isArray(result.top) ? result.top : [];
    return { ...base, reading: {
      availability: result.availability ?? null,
      count: typeof result.count === 'number' ? result.count : top.length,
      top: top.slice(0, DIGEST_PROCESS_ROWS),
      truncated: top.length > DIGEST_PROCESS_ROWS,
    } };
  }
  if (source.kind === 'resource') {
    return { ...base, reading: { device: result.device ?? null, hardware: result.hardware ?? null, truncated: false } };
  }
  if (source.kind === 'session') {
    return { ...base, reading: { session: result, truncated: false } };
  }
  return base;
}

// THE WHOLE BLOCK HAS ONE BUDGET. When it is over, the largest reading is dropped by name -
// never silently shortened into something that reads like a complete answer.
function capDigest(digest) {
  const out = { ...digest, sources: digest.sources.map((s) => ({ ...s })) };
  let guard = 0;
  while (JSON.stringify(out).length > MACHINE_DIGEST_CAP && guard < 16) {
    guard += 1;
    let idx = -1;
    let biggest = 0;
    out.sources.forEach((s, i) => {
      const n = s && s.reading ? JSON.stringify(s.reading).length : 0;
      if (n > biggest) { biggest = n; idx = i; }
    });
    if (idx < 0) break;
    out.sources[idx] = { ...out.sources[idx], reading: null, reading_omitted: 'DIGEST_CAP' };
    out.truncated = true;
  }
  return out;
}

function machineDigest(projection) {
  const base = contextSummary(projection);
  if (!projection || !Array.isArray(projection.sources)) return base;
  const sources = projection.sources.map(readingOf);
  const observed = projection.sources.map((s) => (s && s.observed_at) || null).filter(Boolean);
  return capDigest({
    schema: base.schema,
    observed_at: observed.length ? observed[0] : null,
    sources,
    omitted: base.omitted,
    truncated: sources.some((s) => Boolean(s.reading && s.reading.truncated)),
  });
}

function toolCatalogue(tools) {
  return (Array.isArray(tools) ? tools : []).map((tool) => ({
    name: tool.id,
    capability_class: tool.capability_class,
    description: tool.description || (tool.capability_class + ' capability, ' + tool.execution + ' execution, egress ' + tool.egress),
    arguments: tool.parameters || { type: 'object', properties: {}, additionalProperties: true },
  }));
}

const SYSTEM_PREFIX = [
  'You are a local model driving the Cipher harness seam for one bounded mission.',
  'Call one tool per turn, or answer with final text when the mission is complete.',
  'To call a tool, reply with exactly one JSON object and nothing else: {"tool":"<name>","args":{...}}.',
  'Use only a tool named in the catalogue below. Never invent a tool, a result or a measurement.',
  'Never claim an action or a result you did not perform.',
  'End with the evidence you actually observed.',
].join(' ');

// THE REQUESTED MODEL MUST BE THE LOADED MODEL. The engine loads one artifact
// and the provider cannot choose it, so a mission that asked for a different
// model is refused rather than answered by whatever happens to be resident.
function modelTie(requested, verdict) {
  const observedFile = verdict.model_file_name || verdict.model || null;
  const observedTier = verdict.model_tie && verdict.model_tie.tier_id ? verdict.model_tie.tier_id : null;
  const observed = observedTier || observedFile || 'UNKNOWN';
  if (!requested) return { ok: true, observed };
  const entry = registryEntry(requested);
  if (!entry) return { ok: false, error: 'LOCAL_MODEL_NOT_REGISTERED', detail: { requested } };
  const fileMatch = Boolean(entry.file) && Boolean(observedFile)
    && path.basename(String(entry.file)) === path.basename(String(observedFile));
  const tierMatch = observedTier === requested;
  const residentPin = requested === 'cipher' && verdict.model_tie && verdict.model_tie.via === 'CERTIFIED_RESIDENT_PIN';
  if (fileMatch || tierMatch || residentPin) return { ok: true, observed };
  return { ok: false, error: 'LOCAL_MODEL_MISMATCH', detail: { requested, observed_file: observedFile, observed_tier: observedTier } };
}

export function createLocalModelProvider({
  chat = null,
  gate = null,
  parse = null,
  sanitize = null,
  tools = [],
  model = null,
  endpoint = null,
  now = () => new Date().toISOString(),
  maxTokens = 256,
  timeoutMs = 60_000,
} = {}) {
  const legalNames = (Array.isArray(tools) ? tools : []).map((tool) => tool.id);
  const catalogue = toolCatalogue(tools);
  const system = [SYSTEM_PREFIX, '', 'TOOL CATALOGUE (JSON):', JSON.stringify(catalogue)].join('\n');
  const transcript = [];
  let pending = null;
  let calls = 0;
  let answered = 0;
  let reported = 0;
  let unreported = 0;
  let prompt = 0;
  let completion = 0;
  const state = { refusal: null, identity: null };

  let chatImpl = chat;
  let gateImpl = gate;
  let parseImpl = parse;
  let sanitizeImpl = sanitize;
  let endpointResolved = endpoint;

  // THE DEFAULTS ARE THE PRODUCT'S OWN MODULES, RESOLVED LAZILY. A contract
  // injects stubs, so the heavy modules are only loaded when a real local
  // mission runs.
  async function ensure() {
    if (!chatImpl) {
      const engine = await import('../engine/provider.mjs');
      chatImpl = engine.providerChat;
    }
    if (!gateImpl) {
      const certified = await import('../engine/certified-gate.mjs');
      gateImpl = certified.certifiedEngineGate;
    }
    if (!parseImpl || !sanitizeImpl) {
      const resident = await import('../resident.mjs');
      parseImpl = parseImpl || resident.parseToolMessage;
      sanitizeImpl = sanitizeImpl || resident.sanitizeToolArgs;
    }
    if (!endpointResolved) {
      const config = await import('../config.mjs');
      endpointResolved = { host: config.ENGINE_HOST, port: config.ENGINE_PORT };
    }
  }

  function refuse(error, detail = null) {
    state.refusal = { error, detail, at: now() };
    return { done: true, text: null };
  }

  function recordUsage(usage) {
    const source = usage && typeof usage === 'object' ? usage : null;
    const p = source && typeof source.prompt_tokens === 'number' && Number.isFinite(source.prompt_tokens) ? source.prompt_tokens : null;
    const c = source && typeof source.completion_tokens === 'number' && Number.isFinite(source.completion_tokens) ? source.completion_tokens : null;
    if (p === null && c === null) {
      unreported += 1;
      return;
    }
    reported += 1;
    prompt += p === null ? 0 : p;
    completion += c === null ? 0 : c;
  }

  async function next({ projection, step, mission, last } = {}) {
    if (state.refusal) return { done: true, text: null };
    await ensure();
    if (!isLoopback(endpointResolved && endpointResolved.host)) {
      return refuse('LOCAL_ENGINE_NOT_LOOPBACK', { host: endpointResolved ? endpointResolved.host : null });
    }
    const verdict = await gateImpl();
    if (!verdict || verdict.certified !== true) {
      return refuse(verdict && verdict.reason ? verdict.reason : 'LOCAL_ENGINE_NOT_CERTIFIED', {
        identity_check_incomplete: Boolean(verdict && verdict.identity_check_incomplete),
        build_id_expected: verdict ? verdict.build_id_expected ?? null : null,
        build_id_observed: verdict ? verdict.build_id_observed ?? null : null,
      });
    }
    const tie = modelTie(model, verdict);
    if (!tie.ok) return refuse(tie.error, tie.detail);
    // THE IDENTITY THIS RUN ANSWERS UNDER: the model that was asked for and the
    // digest the certified gate observed for the artifact that is loaded, on the
    // day it ran. A verdict with no digest yields NO identity rather than one
    // with a hole in it.
    const built = buildModelIdentity({
      kind: 'local',
      parts: { model: model || tie.observed, artifact_sha256: verdict.model_sha256_observed ?? null },
      at: now(),
    });
    state.identity = built.ok ? built.identity : null;

    // THE TOOL RESULT THE MODEL ASKED FOR. Without this the next round would be
    // blind and the final text ungrounded. It is carried as a USER message
    // because the engine's chat template is not asked to know a tool role.
    if (pending && last) {
      transcript.push({ role: 'assistant', content: pending.text || '' });
      transcript.push({
        role: 'user',
        content: 'TOOL RESULT for ' + pending.name + ': ' + JSON.stringify(last.ok ? last.result : { error: last.error || 'TOOL_FAILED' }),
      });
      pending = null;
    }

    const user = JSON.stringify({
      objective: mission && mission.goal ? mission.goal : null,
      acceptance_criteria: mission && Array.isArray(mission.acceptance) ? mission.acceptance : [],
      step,
      context: machineDigest(projection),
    });

    // ONLY THE FIELDS THE CERTIFIED CLIENT ACCEPTS. No tools array, no model
    // name: the loaded artifact is the gate's observed one, not a request.
    const options = {
      messages: [{ role: 'system', content: system }, { role: 'user', content: user }, ...transcript],
      maxTokens,
      timeoutMs,
    };
    if (endpointResolved) options.endpoint = { host: endpointResolved.host, port: endpointResolved.port };

    calls += 1;
    const result = await chatImpl(options);
    if (!result || result.available !== true) {
      return refuse(result && result.reason ? result.reason : 'LOCAL_ENGINE_REFUSED', { status: result ? result.status ?? null : null });
    }
    answered += 1;
    recordUsage(result.usage);
    const reply = typeof result.reply === 'string' ? result.reply : '';

    const parsed = parseImpl(reply, legalNames);
    if (parsed && parsed.kind === 'tool') {
      const normalized = parsed.normalized;
      if (!normalized || normalized.ok !== true) {
        return refuse(normalized && normalized.reason ? normalized.reason : 'INTENT_MALFORMED', {
          detail: normalized && normalized.detail ? normalized.detail : null,
        });
      }
      const args = sanitizeImpl(normalized.args);
      pending = { id: 'call-' + step, name: normalized.tool, args: JSON.stringify(args), text: reply };
      // NO APPROVAL IS EVER RETURNED. The kernel reads an approval from the
      // provider's decision, so a provider that set one would let a model
      // approve its own write.
      return { tool: normalized.tool, args };
    }
    return { done: true, text: parsed && typeof parsed.text === 'string' ? parsed.text : reply };
  }

  function spend() {
    const tokenState = calls === 0 ? 'MEASURED' : (reported === 0 ? 'NOT_REPORTED' : (unreported === 0 ? 'MEASURED' : 'PARTIAL'));
    return {
      // A ZERO IS ONLY HONEST WITH ITS REASON. No metered provider was called:
      // the request went to a loopback engine, so the zero is derived from a
      // fact rather than from an absent reading.
      credits_spent: 0,
      state: 'MEASURED',
      unit: 'NONE',
      reason: 'LOCAL_INFERENCE_NO_METERED_PROVIDER',
      // The cache keys exist on both tiers so one receipt schema serves both.
      // A loopback engine has no billed prefix cache, so this is NOT_APPLICABLE
      // - which is a fact, not a zero standing in for an absent reading.
      tokens: { prompt, completion, total: prompt + completion, state: tokenState, cached: 0, cached_state: 'NOT_APPLICABLE' },
      calls,
    };
  }

  return {
    schema: LOCAL_MODEL_PROVIDER_SCHEMA,
    id: LOCAL_PROVIDER_ID,
    // THESE ARE READ, NOT DECLARED. A provider that claimed a real model
    // before the engine answered would put RUN in a receipt for a run that
    // never reached a model.
    get real_model() { return answered > 0; },
    get model_result() { return answered > 0 ? 'REAL_MODEL_RESULT' : 'NOT_A_MODEL_RESULT'; },
    // Loopback only, and the loopback check above refuses anything else.
    egress: { state: 'NONE', host: null },
    // The requested model is the executing identity BECAUSE a mismatch is
    // refused before any prompt is sent.
    executing_identity: (requested) => model || (requested && requested.id) || null,
    get identity() { return state.identity; },
    spend,
    get refusal() { return state.refusal; },
    next,
  };
}
