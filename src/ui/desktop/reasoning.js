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
export function evidenceLine(evidence) {
  const ev = evidence && typeof evidence === 'object' ? evidence : null;
  if (!ev) return '';
  if (ev.matches_serving_model === true) return 'serving evidence MATCHES';
  return 'serving evidence ' + String(ev.status || 'UNREAD') + (ev.reason ? ' · ' + String(ev.reason) : '');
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

// A cloud mission body mapped to the one turn shape both clients render.
// Honest fields only: a reply needs a REAL_MODEL_RESULT and non-empty text;
// an empty or non-real answer is a failure, never an empty success.
export function cloudTurnFromMission(body, pick = {}, transport = {}) {
  const d = body && typeof body === 'object' ? body : {};
  const run = d.run && typeof d.run === 'object' ? d.run : {};
  const honesty = d.honesty && typeof d.honesty === 'object' ? d.honesty : {};
  const provider = String((pick && pick.provider) || 'provider');
  const model = String((pick && pick.model) || 'model');
  const label = 'cloud:' + provider + '/' + model;
  const text = typeof run.text === 'string' && run.text.trim() ? run.text.trim() : '';
  const answered = run.model_result === 'REAL_MODEL_RESULT' && text.length > 0;
  const elapsedMs = run.started_at && run.finished_at ? Math.max(0, new Date(run.finished_at) - new Date(run.started_at)) : null;
  const usage = (honesty.usage && typeof honesty.usage === 'object') ? honesty.usage : (run.usage || null);
  const refusal = (d.mission && d.mission.error) || (honesty.provider_refusal && honesty.provider_refusal.error) || null;
  const detail = (honesty.provider_refusal && honesty.provider_refusal.detail) || d.error || transport.error || '';
  const out = {
    intent: 'model',
    state: answered ? 'idle' : 'concerned',
    reply: answered ? text : ('NO MODEL ANSWER — ' + String(refusal || d.error || transport.error || 'unknown refusal') + ' · ' + String((honesty.provider_refusal && honesty.provider_refusal.detail) || '')),
    mark: {
      model: label,
      summary: answered
        ? [label, elapsedMs !== null ? (Math.round(elapsedMs / 100) / 10) + 's' : null, usage && usage.total != null ? usage.total + ' tok' : null].filter(Boolean).join(' · ')
        : (label + ' · NOT A MODEL RESULT'),
    },
    cloud: { provider, model, run_id: run.run_id || null, model_result: run.model_result || null, honesty },
  };
  if (!answered) {
    out.failure = {
      kind: String(refusal || 'CLOUD_MISSION_FAILED'),
      headline: String((honesty.provider_refusal && honesty.provider_refusal.detail) || d.error || transport.error || ''),
    };
  }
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

// A finished turn folds its card to the header UNLESS the operator opened it or
// chose the expanded reader: what the operator opened stays open.
export function foldOnFinish({ operatorOpened = false, expanded = false } = {}) {
  return !(operatorOpened === true || expanded === true);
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
