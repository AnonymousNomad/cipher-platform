// THE REASONING RECORD — pure functions shared by the desktop face (app.js)
// and the terminal (/history in src/tui/commands.mjs). No DOM, no fetch, no I/O.
//
// A recorded chat turn carries an execution_trace object whose events include
// model.reasoning_summary.completed { text } (and model.reasoning_summary.delta
// frames), plus execution_trace.reasoning { capability, userFacingSummary,
// privateReasoningObserved, disclosure }. What the trace proves is all this
// module states: a summary that was observed, a declared channel that carried
// no text, a suppressed private reasoning, or a turn with no trace at all.

export function shortModel(name) {
  const s = String(name == null ? '' : name).trim();
  if (!s) return '';
  if (/^cloud:/i.test(s)) return s;
  return s.replace(/^.*[\\/]/, '').replace(/\.gguf$/i, '');
}

// What the turn record proves about the model's reasoning for that turn.
//   text        the recorded user-facing reasoning summary ('' if none)
//   chars       its character count
//   model       the model that answered, when the turn recorded one
//   state       'recorded' | 'empty' | 'suppressed' | 'not-reported'
//   capability  the trace's own capability reading
//   thinking    'on' | 'suppressed' | 'not-reported' (the turn record carries
//               no thinking preference; 'on' is claimed only when reasoning
//               was actually observed on the turn)
export function reasoningFromTurn(turn) {
  const t = turn && typeof turn === 'object' ? turn : {};
  const trace = t.execution_trace;
  const traceObj = trace && typeof trace === 'object' && !Array.isArray(trace) ? trace : null;
  const events = Array.isArray(trace) ? trace : (traceObj && Array.isArray(traceObj.events) ? traceObj.events : []);
  let completed = null;
  let deltas = '';
  let capEvent = null;
  let cancelled = false;
  const failedKind = t.failure && typeof t.failure === 'object'
    ? String(t.failure.kind || t.failure.code || '').toUpperCase()
    : '';
  if (failedKind === 'CANCELLED') cancelled = true;
  for (const ev of events) {
    if (!ev || typeof ev !== 'object') continue;
    const kind = String(ev.kind || '');
    const data = ev.data && typeof ev.data === 'object' ? ev.data : {};
    if (kind === 'model.reasoning_summary.completed' && typeof data.text === 'string') completed = data.text;
    else if (kind === 'model.reasoning_summary.delta' && typeof data.text === 'string') deltas += data.text;
    else if (kind === 'model.reasoning_capability') capEvent = data;
    else if (kind === 'route.completed' && (data.cancelled === true || String(data.failureKind || '').toUpperCase() === 'CANCELLED')) cancelled = true;
  }
  const text = (completed !== null && completed.trim() ? completed : deltas).trim();
  const block = traceObj && traceObj.reasoning && typeof traceObj.reasoning === 'object' ? traceObj.reasoning : null;
  let capability = block && typeof block.capability === 'string' ? block.capability : '';
  if (!capability && capEvent) {
    capability = capEvent.summaryChannelDeclared === true
      ? (capEvent.summaryObserved === true ? 'declared-summary-channel-observed' : 'declared-summary-channel-empty')
      : (capEvent.privateReasoningObserved === true ? 'private-reasoning-suppressed' : 'no-summary-channel-declared');
  }
  const privateObserved = Boolean((block && block.privateReasoningObserved === true) || (capEvent && capEvent.privateReasoningObserved === true));
  const traceModel = traceObj && traceObj.model && typeof traceObj.model === 'object' ? traceObj.model.name : null;
  const markModel = t.mark && typeof t.mark === 'object' ? t.mark.model : null;
  const model = (typeof traceModel === 'string' && traceModel.trim()) ? traceModel.trim()
    : ((typeof markModel === 'string' && markModel.trim()) ? markModel.trim() : '');
  let state;
  if (cancelled) state = 'cancelled';
  else if (text) state = 'recorded';
  else if (capability === 'private-reasoning-suppressed') state = 'suppressed';
  else if (capability.indexOf('declared-summary-channel') === 0) state = 'empty';
  else state = 'not-reported';
  const thinking = text ? 'on' : (state === 'suppressed' ? 'suppressed' : (privateObserved ? 'on' : 'not-reported'));
  return { text, chars: text.length, model, state, capability, thinking, at: typeof t.ts === 'string' ? t.ts : null };
}

// The fallback lane: the POST /api/chat body may carry reasoning_summary or the
// execution trace directly. Used only when history has not (yet) answered.
export function reasoningFromBody(body) {
  const b = body && typeof body === 'object' ? body : {};
  const failedKind = b.failure && typeof b.failure === 'object'
    ? String(b.failure.kind || b.failure.code || '').toUpperCase()
    : '';
  const cancelled = failedKind === 'CANCELLED';
  if (typeof b.reasoning_summary === 'string' && b.reasoning_summary.trim()) {
    const text = b.reasoning_summary.trim();
    const carried = reasoningFromTurn({ execution_trace: b.execution_trace, mark: b.mark, ts: b.ts, failure: b.failure });
    return { text, chars: text.length, model: carried.model, state: cancelled ? 'cancelled' : 'recorded', capability: 'body.reasoning_summary', thinking: 'on', at: carried.at, source: 'body.reasoning_summary' };
  }
  const carried = reasoningFromTurn({ execution_trace: b.execution_trace, mark: b.mark, ts: b.ts, failure: b.failure });
  // A body that carried an execution trace at all is a record, even when it
  // holds no reasoning event: state 'not-reported' is then a fact about it.
  if (cancelled) carried.state = 'cancelled';
  if (b.execution_trace && !carried.capability) carried.capability = 'execution_trace';
  return { ...carried, source: 'body.execution_trace' };
}

// A cloud mission has no reasoning channel at all. That is a state, not a lie.
export function cloudReasoning(provider, model) {
  return { text: '', chars: 0, model: 'cloud:' + String(provider || 'provider') + '/' + String(model || 'model'), state: 'no-channel', capability: 'cloud-mission', thinking: 'not-reported', at: null };
}

// THE TURN RECEIPT — the fields the daemon sends with a turn, rendered the same
// way by the desktop face and the terminal. Nothing is invented for a field the
// body does not carry.
function plainObject(v) { return Boolean(v) && typeof v === 'object' && !Array.isArray(v); }
function finiteOrNull(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

// The serving evidence line. A local turn carries the daemon's serving evidence
// (status, match, reason). A cloud mission has no local serving model, so its
// evidence is an explicit NOT APPLICABLE plus the provider honesty block — never
// a fabricated local match. A body with no evidence at all stays unmeasured and
// says so at the point of use.
export function evidenceLine(evidence) {
  const ev = evidence && typeof evidence === 'object' ? evidence : null;
  if (!ev) return 'serving evidence NOT MEASURED';
  if (ev.status === 'NOT_APPLICABLE') {
    const h = plainObject(ev.honesty) ? ev.honesty : {};
    const bits = ['serving evidence NOT APPLICABLE', 'cloud mission'];
    if (h.provider) bits.push('provider ' + String(h.provider));
    if (h.model_result) bits.push(String(h.model_result));
    if (h.real_model_gate) bits.push('gate ' + String(h.real_model_gate));
    if (h.network_egress) bits.push('egress ' + String(h.network_egress));
    if (h.credits_spent !== null && h.credits_spent !== undefined) bits.push('credits ' + String(h.credits_spent));
    else if (h.cost_state) bits.push('cost ' + String(h.cost_state));
    if (h.provider_refusal && h.provider_refusal.error) bits.push('refusal ' + String(h.provider_refusal.error));
    return bits.join(' · ');
  }
  if (ev.matches_serving_model === true) return 'serving evidence MATCHES';
  return 'serving evidence ' + String(ev.status || 'UNREAD') + (ev.reason ? ' · ' + String(ev.reason) : '');
}

// The token receipt. Local usage is { prompt_tokens, completion_tokens,
// total_tokens }; a cloud meter reports { prompt, completion, total }. A value
// the turn did not measure stays null and is printed NOT MEASURED here.
export function usageLine(usage) {
  const u = plainObject(usage) ? usage : null;
  const p = u ? finiteOrNull(u.prompt_tokens) : null;
  const c = u ? finiteOrNull(u.completion_tokens) : null;
  const t = u ? finiteOrNull(u.total_tokens) : null;
  // D005 R3: the provider's prefix-cache reading rides with the metered
  // usage. A turn that carries no cached_state (local turns) renders exactly
  // the lines it always did; a metered turn names its cache state, and only a
  // measured reading shows a number — NOT_REPORTED is never rendered as 0.
  const cachedState = u && typeof u.cached_state === 'string' && u.cached_state ? u.cached_state : null;
  const cached = u ? finiteOrNull(u.cached_tokens) : null;
  const cacheBit = cachedState ? ' · cache ' + (cached === null ? cachedState : cached + ' tok ' + cachedState) : '';
  if (p === null && c === null && t === null) return 'tokens NOT MEASURED' + cacheBit;
  if (p === null && c === null) return 'tokens total ' + t + cacheBit;
  const pair = (p === null ? '?' : p) + '→' + (c === null ? '?' : c) + ' tok';
  if (t === null) return 'tokens ' + pair + ' · total NOT MEASURED' + cacheBit;
  return 'tokens ' + pair + ' · total ' + t + cacheBit;
}

export function delegationLine(delegation) {
  const d = plainObject(delegation) ? delegation : null;
  if (!d) return '';
  if (d.mode) {
    const reviews = Array.isArray(d.reviews) ? d.reviews.length : 0;
    return 'delegation ' + String(d.mode) + ' · ' + reviews + ' review' + (reviews === 1 ? '' : 's') + (d.reviewer ? ' · reviewer ' + String(d.reviewer) : '');
  }
  if (Array.isArray(d.receipts)) {
    const n = d.receipts.length;
    return 'delegation ' + n + ' receipt' + (n === 1 ? '' : 's');
  }
  return '';
}

// A local turn ran the guard and recorded its refusals (an empty array is a
// measured zero). A cloud mission runs no guard, so it carries null and no line
// is invented for it.
export function guardRefusalsLine(guard_refusals) {
  if (guard_refusals === null || guard_refusals === undefined) return '';
  const list = Array.isArray(guard_refusals) ? guard_refusals : [];
  if (!list.length) return 'guard refusals none';
  const parts = list.map((r) => {
    if (r && typeof r === 'object') return String(r.reason || r.kind || r.code || 'REFUSED') + (r.tool ? ' ' + String(r.tool) : '');
    return String(r);
  });
  return 'guard refusals ' + parts.join(', ');
}

export function failureLine(failure) {
  const f = failure && typeof failure === 'object' ? failure : null;
  if (!f) return '';
  const kind = String(f.kind || f.code || 'FAILED');
  const headline = f.headline ? String(f.headline) : '';
  return 'failure: ' + kind + (headline ? ' — ' + headline : '');
}

// The reasoning-volume receipt (turn-budget accountTurn): how much of the
// output ceiling went to thinking and how much to the answer. A missing or
// partial receipt is NOT MEASURED - a number is never guessed.
export function volumeLine(receipt) {
  const r = receipt && typeof receipt === 'object' ? receipt : null;
  const thinking = r ? Number(r.thinking_tokens) : NaN;
  const ceiling = r ? Number(r.ceiling_tokens) : NaN;
  const output = r ? Number(r.output_tokens) : NaN;
  if (!r || !Number.isFinite(thinking) || !Number.isFinite(ceiling) || !Number.isFinite(output)) return 'thinking NOT MEASURED';
  return 'thinking ' + Math.max(0, Math.floor(thinking)) + ' tok of ceiling ' + Math.max(0, Math.floor(ceiling)) + ' (output ' + Math.max(0, Math.floor(output)) + ')';
}

// H3 CONTEXT METER: one compact reading for the composer strip, e.g.
// 'CTX 4.1k/4.6k · 89% · FITS'. A meter that is missing or unavailable says
// NOT MEASURED - never a zero and never an invented number.
export function contextMeterLine(meter) {
  if (!meter || meter.available !== true) return 'CTX NOT MEASURED';
  const k = (n) => (typeof n !== 'number' || !Number.isFinite(n) ? '?' : (Math.abs(n) >= 1000 ? (n / 1000).toFixed(1) + 'k' : String(n)));
  const parts = ['CTX ' + k(meter.used_tokens) + '/' + k(meter.usable_tokens)];
  if (typeof meter.percent_used === 'number' && Number.isFinite(meter.percent_used)) parts.push(meter.percent_used + '%');
  if (meter.fit) parts.push(String(meter.fit));
  return parts.join(' · ');
}

export function deliveryLines(delivery) {
  const d = delivery && typeof delivery === 'object' ? delivery : null;
  const out = [];
  if (!d) return out;
  for (const qt of (Array.isArray(d.queued_turns) ? d.queued_turns : [])) {
    out.push('queued → ' + String((qt && (qt.reply || qt.state)) || ''));
  }
  if (!out.length && Number(d.queued_delivered) > 0) out.push('queued → ' + Number(d.queued_delivered) + ' delivered after the turn');
  return out;
}

// ONE TURN-EVIDENCE OBJECT FOR BOTH TIERS.
//
// A local turn body from /api/chat and a cloud mission body from
// /api/cloud/mission carry different fields, but both clients must show the
// same evidence schema. This is the one normaliser: it returns exactly
//   { reply, mark, evidence, usage, failure, delegation, guard_refusals }
// for either body. Nothing is filled in: an unmeasured value stays null and
// the renderer marks it NOT MEASURED at the point of use. The only explicit
// constructed evidence is the cloud equivalent — NOT APPLICABLE plus the
// provider honesty block — because a cloud mission has no local serving model.
function usageShape(raw) {
  const u = plainObject(raw) ? raw : null;
  const out = {
    prompt_tokens: u ? finiteOrNull(u.prompt_tokens !== undefined ? u.prompt_tokens : u.prompt) : null,
    completion_tokens: u ? finiteOrNull(u.completion_tokens !== undefined ? u.completion_tokens : u.completion) : null,
    total_tokens: u ? finiteOrNull(u.total_tokens !== undefined ? u.total_tokens : u.total) : null,
  };
  // D005 R3 cache reads (additive): a metered usage carries cached_tokens and
  // a named cached_state. A usage without them (local chat turns) gains no
  // keys, so the local evidence schema is unchanged. A metered turn always
  // carries BOTH keys together so every cloud slot normalises to one shape,
  // and a provider that reported no cache reads shows cached_tokens null with
  // cached_state NOT_REPORTED — never a zero standing in for an absent reading.
  const cachedState = u && typeof u.cached_state === 'string' && u.cached_state ? u.cached_state : null;
  if (cachedState) {
    out.cached_tokens = u ? finiteOrNull(u.cached_tokens !== undefined ? u.cached_tokens : u.cached) : null;
    out.cached_state = cachedState;
  }
  return out;
}

function isCloudMissionBody(d) {
  if (!plainObject(d)) return false;
  // A turn body that already names its reply/mark/evidence is a turn, not a
  // raw mission envelope. The raw mission envelope has no reply and carries
  // the harness run/honesty block.
  if (d.reply !== undefined || d.text !== undefined) return false;
  if (plainObject(d.evidence) || plainObject(d.mark)) return false;
  if (!plainObject(d.honesty) && !plainObject(d.run)) return false;
  const provider = plainObject(d.honesty) ? d.honesty.provider
    : (plainObject(d.run) ? d.run.provider : null);
  if (typeof provider === 'string' && provider.toLowerCase().startsWith('local:')) return false;
  return true;
}

function normaliseLocalTurn(d) {
  const data = plainObject(d.data) ? d.data : {};
  const run = plainObject(d.run) ? d.run : {};
  const reply = typeof d.reply === 'string' ? d.reply
    : (typeof d.assistant === 'string' ? d.assistant
      : (typeof d.text === 'string' ? d.text
        : (typeof run.text === 'string' ? run.text : '')));
  const mark = plainObject(d.mark) ? d.mark : null;
  const evidence = plainObject(d.evidence) ? d.evidence : null;
  const rawUsage = plainObject(d.usage) ? d.usage
    : (mark && plainObject(mark.usage) ? mark.usage
      : (plainObject(d.honesty) && plainObject(d.honesty.usage) ? d.honesty.usage : null));
  const failure = plainObject(d.failure) ? d.failure : null;
  const delegation = plainObject(d.delegation) ? d.delegation : null;
  const guard_refusals = Array.isArray(d.guard_refusals)
    ? d.guard_refusals
    : (Array.isArray(data.guard_refusals) ? data.guard_refusals : null);
  return { reply, mark, evidence, usage: usageShape(rawUsage), failure, delegation, guard_refusals };
}

function normaliseCloudMission(d, options = {}) {
  const run = plainObject(d.run) ? d.run : {};
  const honesty = plainObject(d.honesty) ? d.honesty : {};
  const mission = plainObject(d.mission) ? d.mission : {};
  const pick = plainObject(options.pick) ? options.pick : {};
  const transport = plainObject(options.transport) ? options.transport : {};
  const honestyProvider = typeof honesty.provider === 'string' ? honesty.provider : '';
  const provider = String(pick.provider || honestyProvider.replace(/^cloud:/i, '') || 'provider');
  const model = String(pick.model || honesty.executing_identity || honesty.requested_model || mission.model || 'model');
  const label = 'cloud:' + provider + '/' + model;
  const text = typeof run.text === 'string' && run.text.trim() ? run.text.trim() : '';
  const answered = run.model_result === 'REAL_MODEL_RESULT' && text.length > 0;
  const elapsedMs = run.started_at && run.finished_at ? Math.max(0, new Date(run.finished_at) - new Date(run.started_at)) : null;
  const usage = usageShape(plainObject(honesty.usage) ? honesty.usage : run.usage);
  const refusal = (mission.error) || (plainObject(honesty.provider_refusal) && honesty.provider_refusal.error) || null;
  const refusalDetail = (plainObject(honesty.provider_refusal) && honesty.provider_refusal.detail) || '';
  const detail = refusalDetail || d.error || transport.error || '';
  const mark = {
    model: label,
    summary: answered
      ? [label, elapsedMs !== null ? (Math.round(elapsedMs / 100) / 10) + 's' : null, usage.total_tokens !== null ? usage.total_tokens + ' tok' : null].filter(Boolean).join(' · ')
      : (label + ' · NOT A MODEL RESULT'),
  };
  const failure = answered ? null : {
    kind: String(refusal || 'CLOUD_MISSION_FAILED'),
    headline: String(detail || ''),
  };
  const evidence = {
    status: 'NOT_APPLICABLE',
    matches_serving_model: false,
    reason: 'CLOUD_MISSION_NO_LOCAL_SERVING_MODEL',
    honesty,
  };
  const delegation = Array.isArray(d.receipts) && d.receipts.length ? { receipts: d.receipts } : null;
  return {
    reply: answered ? text : ('NO MODEL ANSWER — ' + String(refusal || d.error || transport.error || 'unknown refusal') + ' · ' + String(refusalDetail)),
    mark,
    evidence,
    usage,
    failure,
    delegation,
    guard_refusals: null,
  };
}

// Takes a local turn body or a cloud mission body and returns the one shape.
// A cloud mission body is detected by its harness run/honesty envelope; an
// already-derived cloud turn carries reply/evidence and passes through the
// local path unchanged, so calling this twice is idempotent.
export function normaliseTurnEvidence(input, options = {}) {
  const d = plainObject(input) ? input : {};
  if (isCloudMissionBody(d)) return normaliseCloudMission(d, options);
  return normaliseLocalTurn(d);
}

// A cloud mission body mapped to the turn shape both clients render. Honest
// fields only: a reply needs a REAL_MODEL_RESULT and non-empty text; an empty
// or non-real answer is a failure, never an empty success. The normalised
// evidence/usage/delegation fields ride along; failure is omitted when absent
// so the terminal's existing "no failure" contract stays exact.
export function cloudTurnFromMission(body, pick = {}, transport = {}) {
  const d = body && typeof body === 'object' ? body : {};
  const run = plainObject(d.run) ? d.run : {};
  const honesty = plainObject(d.honesty) ? d.honesty : {};
  const honestyProvider = typeof honesty.provider === 'string' ? honesty.provider : '';
  const provider = String((pick && pick.provider) || honestyProvider.replace(/^cloud:/i, '') || 'provider');
  const model = String((pick && pick.model) || honesty.executing_identity || honesty.requested_model || 'model');
  const norm = normaliseCloudMission(d, { pick: { provider, model }, transport });
  const answered = run.model_result === 'REAL_MODEL_RESULT' && typeof run.text === 'string' && run.text.trim().length > 0;
  const out = {
    intent: 'model',
    state: answered ? 'idle' : 'concerned',
    reply: norm.reply,
    mark: norm.mark,
    evidence: norm.evidence,
    usage: norm.usage,
    delegation: norm.delegation,
    guard_refusals: norm.guard_refusals,
    cloud: { provider, model, run_id: run.run_id || null, model_result: run.model_result || null, honesty },
  };
  if (norm.failure) out.failure = norm.failure;
  return out;
}

// The header: model, character count, thinking state. Always all three.
export function thinkingText(thinking) {
  switch (thinking) {
    case 'on': return 'thinking on';
    case 'off': return 'thinking off · instant';
    case 'suppressed': return 'thinking on · summary suppressed';
    case 'unavailable': return 'thinking UNAVAILABLE';
    case 'not-read': return 'thinking NOT READ';
    default: return 'thinking NOT REPORTED';
  }
}

export function headerInfo({ model = '', chars = 0, thinking = 'not-reported' } = {}) {
  const name = shortModel(model) || 'model NOT REPORTED';
  const n = Number(chars);
  return name + ' · ' + (Number.isFinite(n) && n > 0 ? Math.floor(n) : 0) + ' ch · ' + thinkingText(thinking);
}

export function stateText(state) {
  switch (state) {
    case 'recorded': return 'complete';
    case 'empty': return 'no summary';
    case 'suppressed': return 'summary suppressed';
    case 'no-channel': return 'no reasoning channel';
    case 'cancelled': return 'cancelled';
    case 'not-read': return 'NOT READ';
    default: return 'NOT REPORTED';
  }
}

// One honest line when the turn carries no reasoning summary. The state names
// why: the channel was declared and carried no text, the model reasoned in
// private and summaries are suppressed, a cloud mission has no channel, the
// turn has no trace, or the turn record could not be read.
export function noSummaryLine(state) {
  switch (state) {
    case 'empty': return 'No reasoning summary recorded for this turn — the summary channel was declared and carried no text.';
    case 'suppressed': return 'No reasoning summary recorded for this turn — the model reasoned privately; summaries are suppressed (summary-only disclosure).';
    case 'no-channel': return 'No reasoning channel — cloud missions carry no reasoning summary (NOT REPORTED).';
    case 'cancelled': return 'No reasoning summary recorded for this turn — the turn was cancelled before completion.';
    case 'not-read': return 'No reasoning summary read yet — the turn record could not be read back (NOT READ).';
    default: return 'No reasoning summary recorded for this turn — the turn carries no reasoning trace (NOT REPORTED).';
  }
}

// A finished turn KEEPS ITS REASONING READABLE. The card folds to its header
// only when there is nothing to read (no summary text) and the operator never
// touched it; a card the operator opened, closed or expanded is left exactly
// as they left it. (Owner, 2026-12-24: "after the model replied the reasoning
// traces went away. That's not right.")
export function foldOnFinish({ operatorOpened = false, expanded = false, hasText = false } = {}) {
  if (operatorOpened === true || expanded === true) return false;
  return hasText !== true;
}

// The transcript follows new output only when it is already at the end; an
// operator reading further up is never yanked back down.
export function logAtEnd(metrics, slack = 24) {
  if (!metrics || typeof metrics !== 'object') return true;
  const top = Number(metrics.scrollTop);
  const height = Number(metrics.scrollHeight);
  const client = Number(metrics.clientHeight);
  if (!Number.isFinite(top) || !Number.isFinite(height) || !Number.isFinite(client) || height <= 0 || client <= 0) return true;
  return (height - top - client) <= (Number.isFinite(slack) ? slack : 24);
}
