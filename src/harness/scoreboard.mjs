// THE SMALL-MODEL RELIABILITY SCOREBOARD (ranked change #10).
//
// It reads recorded turns and reports what the harness can prove: how many
// turns completed, how many failed and why, how many tool calls ran and how
// many were refused, how many recoveries fired. A field a turn does not carry
// is reported as UNKNOWN - never as zero - so an unmeasured number can never
// be read as a good one.

export const SCOREBOARD_SCHEMA = 'cipher-harness-scoreboard/1';
const UNKNOWN = 'UNKNOWN';

function countKind(events, kind) {
  let n = 0;
  for (const e of events) if (e && e.kind === kind) n += 1;
  return n;
}

function tokensOf(turn) {
  const candidates = [turn && turn.tokens, turn && turn.mark && turn.mark.tokens, turn && turn.usage];
  for (const c of candidates) {
    if (c && typeof c === 'object' && (Number.isFinite(Number(c.prompt)) || Number.isFinite(Number(c.completion)) || Number.isFinite(Number(c.total)))) {
      return {
        prompt: Number.isFinite(Number(c.prompt)) ? Number(c.prompt) : null,
        completion: Number.isFinite(Number(c.completion)) ? Number(c.completion) : null,
        total: Number.isFinite(Number(c.total)) ? Number(c.total) : null,
      };
    }
  }
  return null;
}

// Aggregate a list of turn records. Nothing is invented: a metric that no turn
// carries is UNKNOWN.
export function buildScoreboard(turns) {
  const list = Array.isArray(turns) ? turns : [];
  const out = {
    schema: SCOREBOARD_SCHEMA,
    turns: list.length,
    completed: 0,
    failed: 0,
    failure_kinds: {},
    tool_calls: { started: 0, completed: 0, ok: 0, failed: 0, blocked: 0, approved: 0 },
    recoveries: { empty_reply: 0, terminal_empty: 0 },
    tokens: { prompt: null, completion: null, total: null },
    tokens_per_success: null,
    per_model: {},
  };
  let tokensSeen = false;
  let tokenTotal = 0;
  let tokenTurns = 0;
  for (const turn of list) {
    if (!turn || typeof turn !== 'object') continue;
    const events = turn.execution_trace && Array.isArray(turn.execution_trace.events) ? turn.execution_trace.events : [];
    const failure = turn.failure || (turn.data && turn.data.failure) || null;
    const answered = typeof turn.reply === 'string' && turn.reply.trim().length > 0;
    if (failure) {
      out.failed += 1;
      const kind = String(failure.kind || 'UNNAMED_FAILURE');
      out.failure_kinds[kind] = (out.failure_kinds[kind] || 0) + 1;
    } else if (answered) {
      out.completed += 1;
    }
    out.tool_calls.started += countKind(events, 'tool.execution.started');
    out.tool_calls.completed += countKind(events, 'tool.execution.completed');
    out.tool_calls.blocked += countKind(events, 'tool.execution.blocked');
    out.tool_calls.approved += countKind(events, 'tool.execution.approved');
    for (const e of events) {
      if (e && e.kind === 'tool.execution.completed') {
        if (e.data && e.data.ok === true) out.tool_calls.ok += 1;
        else out.tool_calls.failed += 1;
      }
    }
    out.recoveries.empty_reply += countKind(events, 'model.empty_reply_recovery');
    out.recoveries.terminal_empty += countKind(events, 'model.terminal_empty');
    const model = turn.mark && turn.mark.model ? String(turn.mark.model) : null;
    if (model) {
      const slot = out.per_model[model] || { turns: 0, completed: 0, failed: 0 };
      slot.turns += 1;
      if (failure) slot.failed += 1; else if (answered) slot.completed += 1;
      out.per_model[model] = slot;
    }
    const tokens = tokensOf(turn);
    if (tokens) {
      tokensSeen = true;
      if (tokens.prompt !== null) out.tokens.prompt = (out.tokens.prompt || 0) + tokens.prompt;
      if (tokens.completion !== null) out.tokens.completion = (out.tokens.completion || 0) + tokens.completion;
      const total = tokens.total !== null ? tokens.total : (tokens.prompt !== null && tokens.completion !== null ? tokens.prompt + tokens.completion : null);
      if (total !== null) { tokenTotal += total; tokenTurns += 1; }
    }
  }
  // A metric no turn carried is UNKNOWN, never zero.
  if (!tokensSeen) {
    out.tokens = { prompt: UNKNOWN, completion: UNKNOWN, total: UNKNOWN };
    out.tokens_per_success = UNKNOWN;
  } else {
    if (out.tokens.prompt === null) out.tokens.prompt = UNKNOWN;
    if (out.tokens.completion === null) out.tokens.completion = UNKNOWN;
    if (out.tokens.total === null && tokenTurns === 0) out.tokens.total = UNKNOWN;
    else if (out.tokens.total === null) out.tokens.total = tokenTotal;
    out.tokens_per_success = out.completed > 0 && tokenTurns > 0 ? Math.round(tokenTotal / out.completed) : UNKNOWN;
  }
  out.tool_call_validity = out.tool_calls.completed > 0
    ? Number((out.tool_calls.ok / out.tool_calls.completed).toFixed(4))
    : UNKNOWN;
  out.malformed_call_rate = UNKNOWN; // no turn record names a malformed call yet; reported, never guessed
  return out;
}
