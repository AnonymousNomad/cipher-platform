import crypto from 'node:crypto';
import { AsyncLocalStorage } from 'node:async_hooks';

export const EXECUTION_TRACE_SCHEMA = 'cipher.execution-trace/1';

const MAX_EVENTS = 64;
const MAX_EVENT_BYTES = 6000;
const MAX_TRACE_BYTES = 48_000;
const MAX_DEPTH = 5;
const MAX_STRING = 1200;
const MAX_COLLECTION = 32;
const SECRET_KEY = /(?:api[_-]?key|access[_-]?token|auth[_-]?token|token|password|passwd|secret|authorization|cookie|credential|private[_-]?key|refresh[_-]?token|client[_-]?secret)/i;
const SECRET_TEXT = [
  /(?:api[_-]?key|access[_-]?token|auth[_-]?token|token|password|passwd|secret|authorization)\s*[:=]\s*['"]?[^\s,'";]{4,}['"]?/gi,
  /\bBearer\s+[A-Za-z0-9._~+\/-]{12,}={0,2}/gi,
  /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g,
  /sk-[A-Za-z0-9_-]{12,}/g,
  /gh[pousr]_[A-Za-z0-9]{20,}/g,
  /xox[baprs]-[A-Za-z0-9-]{10,}/g,
  /AKIA[0-9A-Z]{16}/g,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
];
// A credential word followed by a value, in prose as well as in a header:
// "the operator token is <hex>", "the bearer is <hex>". A bare digest in
// ordinary prose ("the model digest is <hex>") is evidence, not a credential,
// so the discriminator is the WORD and never the hex.
const SECRET_NEAR = /\b(?:token|secret|password|passwd|credential|credentials|api[_-]?key|access[_-]?token|auth[_-]?token|refresh[_-]?token|client[_-]?secret|private[_-]?key|authorization|bearer)\b[\s:=,"'-]{0,8}(?:is|was|are|of|to)?[\s:="'-]{0,8}([A-Za-z0-9._~+\/_-]{16,})/gi;
// A pairing URL carries its grant in the query string.
const SECRET_PAIR = /([?&]t=)[A-Za-z0-9]{16,}/g;
const activeExecutionTrace = new AsyncLocalStorage();

// THE ONE REDACTION POLICY OF THIS CODEBASE. Callers that already bound their
// own lengths use this; the trace sanitiser below adds its own bound.
export function scrubSecretText(value) {
  let text = String(value == null ? '' : value);
  for (const pattern of SECRET_TEXT) text = text.replace(pattern, '<redacted>');
  text = text.replace(SECRET_NEAR, (match, found) => match.slice(0, match.length - found.length) + '<redacted>');
  text = text.replace(SECRET_PAIR, '$1<redacted>');
  // Keep useful paths while avoiding publication of the Windows account name.
  text = text.replace(/([A-Z]:\\Users\\)[^\\\s]+/gi, '$1<user>');
  return text;
}

export function isSecretKey(key) {
  return SECRET_KEY.test(String(key));
}

export function withExecutionTraceContext(trace, operation) {
  if (!trace) return operation();
  return activeExecutionTrace.run(trace, operation);
}

export function currentExecutionTrace() {
  return activeExecutionTrace.getStore() || null;
}

export async function executeTracedTool(trace, tool, args, execute) {
  if (!trace) return execute();
  const startedAt = Date.now();
  trace.progress(`Requesting ${tool} through Cipher's existing authorization and resource checks.`, {
    stage: 'tool-execution', status: 'running',
  });
  trace.add('tool.execution.started', {
    tool,
    args,
    status: 'awaiting-authority-and-execution',
  });
  try {
    const result = await execute();
    trace.progress(result?.ok === true
      ? `${tool} returned. Cipher is reviewing the observed result.`
      : `${tool} was denied or returned an error. No retry or permission change was made.`, {
      stage: 'tool-execution', status: result?.ok === true ? 'completed' : 'blocked',
    });
    trace.add('tool.execution.completed', {
      tool,
      args,
      ok: result?.ok === true,
      error: result?.error ?? null,
      authority: result?.authority ?? null,
      assignment: result?.assignment ?? null,
      receipt_id: result?.receipt_id ?? null,
      timing_ms: result?.timing_ms ?? Date.now() - startedAt,
      result: result?.result ?? null,
      detail: result?.detail ?? null,
      admission: result?.admission ?? null,
      verification: result?.verification ?? null,
    });
    return result;
  } catch (error) {
    trace.progress(`${tool} raised an execution error. Cipher is preserving the failure without retrying.`, {
      stage: 'tool-execution', status: 'failed',
    });
    trace.add('tool.execution.completed', {
      tool,
      args,
      ok: false,
      error: error?.code || error?.message || 'TOOL_EXECUTION_FAILED',
      timing_ms: Date.now() - startedAt,
      verification: 'failed',
    });
    throw error;
  }
}

function cleanString(value) {
  let text = scrubSecretText(value);
  if (text.length > MAX_STRING) text = `${text.slice(0, MAX_STRING)}…[truncated]`;
  return text;
}

export function sanitizeTraceValue(value, { maxDepth = MAX_DEPTH, maxCollection = MAX_COLLECTION } = {}) {
  const seen = new WeakSet();
  const visit = (item, key = '', depth = 0) => {
    // Usage counts are measurements, not credentials. Keep this allowlist
    // exact and numeric so a token-shaped string can never escape redaction.
    if (['prompt_tokens', 'completion_tokens', 'total_tokens', 'reused_tokens'].includes(key)
      && typeof item === 'number' && Number.isSafeInteger(item) && item >= 0) return item;
    if (SECRET_KEY.test(key)) return '<redacted>';
    if (item === null || typeof item === 'boolean' || typeof item === 'number') return item;
    if (typeof item === 'string') return cleanString(item);
    if (typeof item === 'bigint') return String(item);
    if (typeof item === 'undefined' || typeof item === 'function' || typeof item === 'symbol') return undefined;
    if (depth >= maxDepth) return '[depth limited]';
    if (Buffer.isBuffer(item)) return `[binary omitted: ${item.length} bytes]`;
    if (seen.has(item)) return '[circular reference omitted]';
    seen.add(item);
    if (Array.isArray(item)) {
      const values = item.slice(0, maxCollection).map((child) => visit(child, key, depth + 1));
      if (item.length > maxCollection) values.push(`[${item.length - maxCollection} more omitted]`);
      return values;
    }
    if (typeof item === 'object') {
      const out = {};
      const entries = Object.entries(item).slice(0, maxCollection);
      for (const [childKey, child] of entries) {
        const clean = visit(child, childKey, depth + 1);
        if (clean !== undefined) out[childKey] = clean;
      }
      if (Object.keys(item).length > maxCollection) out._omitted_fields = Object.keys(item).length - maxCollection;
      return out;
    }
    return String(item);
  };
  try { return visit(value); }
  catch { return '[unavailable: trace value could not be serialized]'; }
}

// A bounded, local execution trace. It records observed events and explicitly
// labeled summaries; it never accepts or stores private model chain-of-thought.
export class ExecutionTrace {
  constructor({ id = crypto.randomUUID(), publish = () => {}, now = () => new Date().toISOString(), planStep = null } = {}) {
    this.id = id;
    this.createdAt = now();
    this.status = 'active';
    this.planStep = planStep ? {
      plan_id: planStep.plan_id ?? null,
      plan_version: planStep.plan_version ?? null,
      step_id: planStep.step_id ?? null,
    } : null;
    this.model = { provider: null, name: null, build: null };
    this.reasoning = {
      capability: 'unknown',
      userFacingSummary: false,
      privateReasoningObserved: false,
      disclosure: 'summary-only',
    };
    this.decisionSummary = 'No execution decision has been observed yet.';
    this.events = [];
    this.droppedEventCount = 0;
    this.publish = publish;
    this.now = now;
  }

  setPlanStep(planStep) {
    this.planStep = planStep ? {
      plan_id: planStep.plan_id ?? null,
      plan_version: planStep.plan_version ?? null,
      step_id: planStep.step_id ?? null,
    } : null;
  }

  add(kind, data = {}) {
    if (this.status !== 'active') return null;
    if (this.events.length >= MAX_EVENTS) {
      // A FLOOD OF DELTAS MUST NEVER EVICT A STRUCTURAL EVENT. MEASURED
      // 2026-12-24: a turn with 400+ reasoning deltas kept only its last 64
      // events, so its tool.execution.* and model.call.started events were
      // gone and the decision summary said no tool result was recorded. The
      // oldest delta is dropped first; a structural event is dropped only when
      // no delta is left.
      const deltaIndex = this.events.findIndex((e) => String(e.kind).endsWith('.delta'));
      if (deltaIndex >= 0) this.events.splice(deltaIndex, 1);
      else this.events.shift();
      this.droppedEventCount += 1;
    }
    const binding = this.planStep || (String(kind).startsWith('tool.execution') ? { step_id: 'UNPLANNED' } : {});
    let safeData = sanitizeTraceValue({ ...data, ...binding });
    const encodedData = JSON.stringify(safeData);
    if (Buffer.byteLength(encodedData, 'utf8') > MAX_EVENT_BYTES) {
      const preview = Buffer.from(encodedData, 'utf8')
        .subarray(0, MAX_EVENT_BYTES - 80)
        .toString('utf8');
      safeData = { detail_preview: `${preview}…[event details truncated]`, truncated: true };
    }
    const event = {
      id: crypto.randomUUID(),
      at: this.now(),
      kind: cleanString(kind).slice(0, 80),
      data: safeData,
    };
    this.events.push(event);
    try { this.publish({ type: 'execution.trace', traceId: this.id, event }); }
    catch { /* observers must never affect governed execution */ }
    return event;
  }

  progress(message, { stage = 'work', status = 'running' } = {}) {
    const allowed = new Set(['running', 'completed', 'blocked', 'failed']);
    const safeStatus = allowed.has(status) ? status : 'running';
    return this.add('progress.update', {
      message: cleanString(message || 'Activity update unavailable.'),
      stage: cleanString(stage || 'work').slice(0, 80),
      status: safeStatus,
    });
  }

  setModel(model = {}) {
    this.model = sanitizeTraceValue({ ...this.model, ...model });
  }

  setReasoning(reasoning = {}) {
    this.reasoning = sanitizeTraceValue({ ...this.reasoning, ...reasoning });
  }

  setDecisionSummary(summary) {
    this.decisionSummary = cleanString(summary || 'No decision summary was produced.');
  }

  complete({ status = 'completed', summary } = {}) {
    if (this.status === 'active') {
      this.add('turn.completed', { status });
      this.status = status;
      if (summary) this.setDecisionSummary(summary);
    }
    return this.snapshot();
  }

  snapshot() {
    let events = this.events.slice();
    let dropped = this.droppedEventCount;
    const build = () => sanitizeTraceValue({
      schema: EXECUTION_TRACE_SCHEMA,
      id: this.id,
      createdAt: this.createdAt,
      status: this.status,
      planStep: this.planStep,
      model: this.model,
      reasoning: this.reasoning,
      decisionSummary: this.decisionSummary,
      droppedEventCount: dropped,
      events,
    }, { maxDepth: MAX_DEPTH + 4, maxCollection: MAX_EVENTS });
    let snapshot = build();
    while (Buffer.byteLength(JSON.stringify(snapshot), 'utf8') > MAX_TRACE_BYTES && events.length > 4) {
      // The same rule as add(): a delta goes before a structural event.
      const deltaIndex = events.findIndex((e, i) => i > 0 && String(e.kind).endsWith('.delta'));
      if (deltaIndex > 0) events.splice(deltaIndex, 1);
      else events.splice(1, 1);
      dropped += 1;
      snapshot = build();
    }
    return snapshot;
  }
}

export function observedDecisionSummary({ intent = 'unknown', events = [] } = {}) {
  const completed = events.filter((event) => event.kind === 'tool.execution.completed');
  const started = events.filter((event) => event.kind === 'tool.execution.started');
  if (!started.length && !completed.length) {
    return intent === 'model'
      ? 'Evidence-based explanation: no workstation inspection or tool result was recorded for this answer. Any explanation of the workstation still needs direct verification.'
      : `Evidence-based explanation: Cipher selected the ${cleanString(intent)} route. No tool result was recorded; this route alone does not establish that a workstation action was completed.`;
  }
  // Explain the purpose of an observed operation, without attributing an
  // internal motive to the model or treating tool success as verification.
  const purposes = {
    application_inspect: 'check application installation, process and error evidence',
    cli_inspect: 'check the registered command-line application and its version',
    git_status: 'check repository changes before making claims about its state',
    fs_read: 'read the source evidence',
    fs_list: 'locate files within the authorized scope',
    process_inspect: 'measure running processes',
    why_is_this_running: 'explain why a process or port is running',
    memory_status: 'check available memory',
    disk_status: 'check storage availability',
    test_execute: 'test the requested behavior',
    build_execute: 'check whether the project builds',
    delegate_create: 'request an authorized specialist task',
    delegate_wait: 'observe the delegated task result',
  };
  const actions = completed.slice(-6).map((event) => {
    const data = sanitizeTraceValue(event.data || {});
    const tool = data.tool || 'tool';
    const purpose = purposes[tool];
    const outcome = data.ok === true ? 'returned successfully' : `did not complete (${data.error || 'status unavailable'})`;
    const receipt = typeof data.receipt_id === 'string' ? ` Receipt: ${data.receipt_id}.` : '';
    const facts = [];
    if (tool === 'cli_inspect' && data.ok === true) {
      if (typeof data.result?.version === 'string') facts.push(`reported version: ${data.result.version.slice(0,100)}`);
      if (typeof data.result?.probe_exit_code === 'number') facts.push(`version probe exit code: ${data.result.probe_exit_code}`);
    }
    return `${tool}${purpose ? ` was used to ${purpose}` : ''}: ${outcome}.${facts.length ? ` Observed ${facts.join('; ')}.` : ''}${receipt}`;
  });
  const pending = Math.max(0, started.length - completed.length);
  if (pending > 0) actions.push(`${pending} operation(s) have no completion event`);
  if (completed.length > 6) actions.unshift(`${completed.length - 6} earlier tool results remain in execution details.`);
  const detail = cleanString(`Evidence-based explanation\n\n${actions.join('\n\n')}`);
  // Retention must never cut off the qualification after a long receipt/error.
  const bounded = detail.length > 850 ? `${detail.slice(0,820)}…[details in execution record]` : detail;
  return `${bounded}\n\nVerification boundary: a successful tool return is evidence of that operation only. It does not by itself establish a diagnosis, repair, or independent verification.`;
}
