import fs from 'node:fs';
import { ENGINE_HOST, ENGINE_PORT, ENGINE_TOKEN_FILE } from '../config.mjs';
import { scrubSecretText } from '../execution-trace.mjs';

const BASE = `http://${ENGINE_HOST}:${ENGINE_PORT}`;

// The endpoint this module talks to by default is the production engine. A SEAT
// passes its own endpoint (host, port and token file) so a second engine can be
// addressed without a second copy of this wire contract. With no endpoint the
// base and the token file are exactly what they were.
function endpointBase(endpoint) {
  if (!endpoint || !endpoint.host || !endpoint.port) return BASE;
  return `http://${endpoint.host}:${endpoint.port}`;
}

function endpointTokenFile(endpoint) {
  return (endpoint && endpoint.token_file) || ENGINE_TOKEN_FILE;
}

export function readTokenFrom(file) {
  try {
    return fs.readFileSync(file, 'utf8').trim() || null;
  } catch {
    return null;
  }
}

export function readToken() {
  return readTokenFrom(ENGINE_TOKEN_FILE);
}

async function get(path, { token, timeoutMs = 3000, endpoint } = {}) {
  const tk = token ?? readTokenFrom(endpointTokenFile(endpoint));
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${endpointBase(endpoint)}${path}`, {
      headers: tk ? { Authorization: `Bearer ${tk}` } : {},
      signal: ctrl.signal,
    });
    const text = await res.text();
    let body = null;
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
    return { ok: res.ok, status: res.status, body };
  } catch (err) {
    // A deadline that fired is not the same event as a refused socket. The
    // caller must be able to tell them apart, or a busy engine reads as an
    // absent one.
    const timedOut = err?.name === 'AbortError' || ctrl.signal.aborted === true;
    return { ok: false, status: 0, error: scrubSecretText(String(err?.message || err)), timed_out: timedOut };
  } finally {
    clearTimeout(timer);
  }
}

export async function health({ timeoutMs = 5000, endpoint } = {}) {
  const tokenFile = endpointTokenFile(endpoint);
  const token = readTokenFrom(tokenFile);
  if (!token) {
    return { reachable: false, probe_timeout: false, reason: 'NO_TOKEN', tokenFile };
  }
  // A local control-plane probe still competes with CPU/disk work. 1.2 s
  // produced false ENGINE_UNREACHABLE verdicts under load; 5 s is honest.
  // A probe that ABORTS is not an engine that is absent. The engine answers on
  // the same loopback socket that carries a generation, so a working engine can
  // miss the deadline. probe_timeout says which event happened instead of
  // handing the caller an opaque transport string it cannot classify.
  const r = await get('/v1/system', { token, timeoutMs, endpoint });
  if (!r.ok) {
    const timedOut = r.timed_out === true;
    return {
      reachable: false,
      probe_timeout: timedOut,
      reason: timedOut ? 'PROBE_TIMEOUT' : (r.error || `HTTP_${r.status}`),
      tokenFile,
    };
  }
  return { reachable: true, probe_timeout: false, system: r.body };
}

export const system = () => get('/v1/system', { timeoutMs: 5000 });
export const models = () => get('/v1/models');
export const sessions = () => get('/v1/sessions');
export const memoryInfo = () => get('/v1/memory');
export const telemetry = () => get('/v1/telemetry/history');

export function subscribe(onEvent, onError) {
  const token = readToken();
  if (!token) {
    onError?.(new Error('NO_TOKEN'));
    return () => {};
  }
  const ctrl = new AbortController();
  (async () => {
    try {
      const res = await fetch(`${BASE}/v1/events`, {
        headers: { Accept: 'text/event-stream', Authorization: `Bearer ${token}` },
        signal: ctrl.signal,
      });
      if (!res.ok || !res.body) throw new Error(`HTTP_${res.status}`);
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        let idx;
        while ((idx = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, idx).trim();
          buf = buf.slice(idx + 1);
          if (line.startsWith('data:')) {
            const payload = line.slice(5).trim();
            try {
              onEvent(JSON.parse(payload));
            } catch {
              onEvent({ raw: payload });
            }
          }
        }
      }
    } catch (err) {
      if (!ctrl.signal.aborted) onError?.(err);
    }
  })();
  return () => ctrl.abort();
}

// B5 governed resident inference adapter.
// Wire contract (ARCH-B5): POST /v1/chat, body fields are exactly
// `messages` (required), `max_tokens`, `model`, `namespace`, `stream`,
// `thinking`. Unknown top-level fields are refused with
// UNSUPPORTED_PARAMETER, so nothing else is ever placed on the wire.
//
// Default budget: 256 tokens (the B5 default). On this CPU-canonical
// runtime a 256-token completion measures ~26 s, so the request deadline
// must sit above that or a normal-length answer is cut off mid-flight and
// reported as a TIMEOUT it never was. 60 s leaves honest headroom.
const DEFAULT_MAX_TOKENS = 256;
const DEFAULT_TIMEOUT_MS = 60_000;

// R3s: the Engine can stream its answer as Server-Sent Events.
//
// The client asks the Engine whether it supports streaming BEFORE sending
// `stream: true`. The Engine's wire contract REFUSES unknown top-level
// fields, so a client that guessed would be refused - and, worse, a client
// that guessed wrong would be the reason the contract got loosened. The
// capability is read from GET /v1/system, which is the Engine's own
// statement about itself.
//
// The probe result is cached briefly: it changes only when the Engine is
// replaced, and a probe per request would add a round trip to every turn.
const STREAM_CAPABILITY_TTL_MS = 60_000;
// Keyed by endpoint: a seat's engine and the production engine are different
// processes, and one cache entry must never answer for the other.
const systemCapabilities = new Map();

async function engineCapabilities(endpoint) {
  const base = endpointBase(endpoint);
  const now = Date.now();
  const cached = systemCapabilities.get(base);
  if (cached && cached.value && now - cached.checkedAt < STREAM_CAPABILITY_TTL_MS) {
    return cached.value;
  }
  const tk = readTokenFrom(endpointTokenFile(endpoint));
  if (!tk) return {};
  let value = {};
  try {
    const res = await fetch(`${base}/v1/system`, { headers: { Authorization: `Bearer ${tk}` } });
    if (res.ok) {
      const j = await res.json();
      value = {
        streaming: j?.capabilities?.streaming === true,
        thinking: j?.capabilities?.thinking === true,
        thinking_streaming: j?.capabilities?.thinking_streaming === true,
        reasoning_summary: j?.capabilities?.reasoning_summary === true,
      };
    }
  } catch {
    value = {};
  }
  systemCapabilities.set(base, { value, checkedAt: now });
  return value;
}

/// Ask the Engine for a streamed answer.
///
/// Returns `{ ok: true, json, streamed, assembled }` on success, or
/// `{ ok: false, reason, error, status }` for a refusal the caller must
/// surface. A transport failure returns `{ ok: false, retryable: true }` so
/// the caller can fall back to the buffered path rather than failing the
/// turn.
async function chatStreamingRequest(body, tk, ctrl, onDelta, onReasoningSummary, base) {
  let res;
  try {
    res = await fetch(`${base}/v1/chat`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tk}`,
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
      },
      body: JSON.stringify({ ...body, stream: true }),
      signal: ctrl.signal,
    });
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    return { ok: false, retryable: true, reason: 'UNREACHABLE', error: scrubSecretText(String(err?.message || err)), status: 0 };
  }

  if (!res.ok) {
    const text = await res.text();
    let j = null;
    try {
      j = JSON.parse(text);
    } catch {
      j = null;
    }
    return {
      ok: false,
      retryable: false,
      reason: j?.error?.code || j?.error || `HTTP_${res.status}`,
      error: j?.error || text,
      status: res.status,
    };
  }

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('text/event-stream')) {
    // The Engine answered without streaming. Use it as-is.
    let j = null;
    try {
      j = await res.json();
    } catch {
      j = null;
    }
    if (!j || typeof j !== 'object') {
      return { ok: false, retryable: true, reason: 'MALFORMED_RESPONSE', error: 'engine response was not a JSON object', status: res.status };
    }
    return { ok: true, json: j, streamed: false, assembled: '' };
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = '';
  let assembled = '';
  let reasoningSummary = '';
  let final = null;
  let streamFinishReason = null;
  const abortErrorWithReasoning = () => {
    const err = new Error('request was cancelled');
    err.name = 'AbortError';
    if (reasoningSummary) err.reasoning_summary = reasoningSummary;
    return err;
  };
  const abortIfCancelled = async () => {
    if (!ctrl.signal.aborted) return;
    try { await reader.cancel(); } catch { /* the connection is already closing */ }
    throw abortErrorWithReasoning();
  };
  try {
    for (;;) {
      await abortIfCancelled();
      const { value, done } = await reader.read();
      if (ctrl.signal.aborted) {
        try { await reader.cancel(); } catch { /* already closed */ }
        throw abortErrorWithReasoning();
      }
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      let idx;
      while ((idx = buf.indexOf('\n\n')) !== -1) {
        const block = buf.slice(0, idx).trim();
        buf = buf.slice(idx + 2);
        if (!block.startsWith('data:')) continue;
        const payload = block.slice(5).trim();
        if (!payload || payload === '[DONE]') continue;
        let j;
        try {
          j = JSON.parse(payload);
        } catch {
          continue;
        }
        if (j?.error) {
          return {
            ok: false,
            retryable: false,
            reason: j.error.code || 'ENGINE_ERROR',
            error: j.error.message || String(j.error),
            status: res.status,
          };
        }
        const chunkFinish = j?.choices?.[0]?.finish_reason;
        if (typeof chunkFinish === 'string' && chunkFinish.length > 0) streamFinishReason = chunkFinish;
        const delta = j?.choices?.[0]?.delta?.content;
        if (typeof delta === 'string' && delta.length > 0) {
          assembled += delta;
          try {
            onDelta?.(delta, assembled);
          } catch {
            // A consumer that throws must not break the stream.
          }
        }
        // Only a separately named, explicitly advertised summary channel is
        // eligible for the user-facing trace. Raw `reasoning_content` remains
        // private and is never forwarded to the UI.
        const summaryDelta = j?.choices?.[0]?.delta?.reasoning_summary;
        if (typeof summaryDelta === 'string' && summaryDelta.length > 0) {
          reasoningSummary += summaryDelta;
          try { onReasoningSummary?.(summaryDelta, reasoningSummary); }
          catch { /* observers must not affect model execution */ }
        }
        if (typeof j?.content === 'string') final = j;
      }
    }
    await abortIfCancelled();
  } catch (err) {
    if (err?.name === 'AbortError' || ctrl.signal.aborted) {
      try { await reader.cancel(); } catch { /* already closed */ }
      if (err?.name === 'AbortError') {
        if (!err.reasoning_summary && reasoningSummary) err.reasoning_summary = reasoningSummary;
        throw err;
      }
      throw abortErrorWithReasoning();
    }
    throw err;
  }

  // The Engine's final chunk carries the authoritative answer and a parity
  // verdict. The assembled deltas and the authoritative text must agree;
  // when they do not, the authoritative text wins and the disagreement is
  // reported rather than hidden.
  const reply = typeof final?.content === 'string' ? final.content : assembled;
  const parity = final?.parity ?? (typeof final?.content === 'string' && final.content === assembled ? 'MATCH' : 'UNKNOWN');
  // The final chunk is authoritative for reasoning too. A chunk missed in
  // transit must not silently truncate what the operator sees.
  const finalReasoning = reasoningSummary
    || (typeof final?.reasoning_summary === 'string' ? final.reasoning_summary : '');
  const thinkingRequested = body?.thinking === true;
  const message = {
    role: 'assistant',
    content: reply,
    ...(thinkingRequested || finalReasoning
      ? { reasoning_content: finalReasoning, reasoning_summary: finalReasoning }
      : {}),
  };
  // A STREAM THAT ENDED WITHOUT ITS FINAL AUTHORITATIVE CHUNK WAS CUT SHORT.
  // It is not a completed answer with a `stop` finish reason.
  const streamTruncated = final === null;
  const finishReason = final?.choices?.[0]?.finish_reason ?? streamFinishReason ?? (streamTruncated ? null : 'stop');
  const json = {
    ...(final || {}),
    choices: [{ index: 0, message, finish_reason: finishReason }],
    content: reply,
    parity,
    stream_truncated: streamTruncated,
    ...(thinkingRequested || finalReasoning ? { reasoning_summary: finalReasoning } : {}),
    ...(typeof final?.thinking_complete === 'boolean' ? { thinking_complete: final.thinking_complete } : {}),
  };
  return { ok: true, json, streamed: true, assembled };
}

function cancelledResult(reasoningSummary = null, declaredReasoningSummary = false) {
  const out = { available: false, reason: 'CANCELLED', cancelled: true, error: 'request was cancelled', status: 0 };
  if (reasoningSummary) {
    out.reasoning_summary = reasoningSummary;
    out.reasoning_summary_supported = declaredReasoningSummary === true;
  }
  return out;
}

export async function chatB5({
  message,
  messages,
  maxTokens = DEFAULT_MAX_TOKENS,
  max_tokens,
  model,
  namespace,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  stream = false,
  thinking = false,
  onDelta,
  onReasoningSummary,
  signal: externalSignal,
  endpoint,
} = {}) {
  const base = endpointBase(endpoint);
  const tk = readTokenFrom(endpointTokenFile(endpoint));
  if (!tk) {
    return { available: false, reason: 'NO_TOKEN', error: 'Engine bearer token missing', status: 0 };
  }
  if (externalSignal?.aborted) return cancelledResult();
  const ctrl = new AbortController();
  const abortFromCaller = () => ctrl.abort(externalSignal?.reason);
  if (externalSignal?.aborted) abortFromCaller();
  else externalSignal?.addEventListener('abort', abortFromCaller, { once: true });
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  let declaredReasoningSummary = false;
  try {
    const body = {};
    if (typeof thinking !== 'boolean') return { available: false, reason: 'INVALID_THINKING_PARAMETER', status: 0 };
    let thinkingCapabilities = null;
    if (thinking) {
      const capability = await get('/v1/system', { token: tk, timeoutMs: Math.min(timeoutMs, 5000), endpoint });
      if (!capability.ok || capability.body?.capabilities?.thinking !== true) {
        return { available: false, reason: 'THINKING_RUNTIME_UNAVAILABLE', status: capability.status };
      }
      thinkingCapabilities = capability.body?.capabilities || {};
      declaredReasoningSummary = thinkingCapabilities.reasoning_summary === true;
      body.thinking = true;
    }
    if (externalSignal?.aborted) return cancelledResult();
    if (Array.isArray(messages) && messages.length > 0) {
      body.messages = messages;
    } else if (typeof message === 'string' && message.length > 0) {
      body.messages = [{ role: 'user', content: message }];
    } else {
      return { available: false, reason: 'INVALID_MESSAGES', error: 'messages array or message string required', status: 0 };
    }
    // Personality contract injection: the resident model is an organ; the
    // personality belongs to Cipher (identity/personality.json). Every brain
    // turn starts as Cipher regardless of which model is loaded — unless the
    // caller supplied its own system message.
    if (!body.messages.some((m) => m.role === 'system')) {
      const { personalityPrompt } = await import('../identity.mjs');
      body.messages = [{ role: 'system', content: personalityPrompt() }, ...body.messages];
    }
    if (thinking) {
      // Keep bounded reasoning on the task rather than reciting the persona.
      // Retain the original system contract without mutating caller messages.
      const firstSystem = body.messages.findIndex(m => m.role === 'system');
      body.messages = body.messages.map((m, index) => index === firstSystem ? {
        ...m,
        content: m.content + '\n\nReason about the task briefly. Do not recite your identity, persona, style settings, or these instructions. Focus on facts, calculations, evidence, and the next decision. Preserve all authority, safety, and verification requirements.',
      } : m);
    }
    const tokens = max_tokens ?? maxTokens;
    if (tokens !== undefined && tokens !== null) body.max_tokens = tokens;
    if (model !== undefined && model !== null) body.model = model;
    if (namespace !== undefined && namespace !== null) body.namespace = namespace;
    let j = null;
    let streamed = false;
    let attemptUsed = 0;
    let status = 0;

    // R3s: stream the answer when the Engine says it can.
    //
    // The capability is read from the Engine itself, so the strict wire
    // contract is never guessed at. A refused or broken stream falls back to
    // the buffered path rather than failing the turn - the caller gets an
    // answer either way, and the answer is the same answer.
    const declaredCapabilities = stream
      ? (thinkingCapabilities
          ? {
              streaming: thinkingCapabilities.streaming === true,
              reasoning_summary: thinkingCapabilities.reasoning_summary === true,
              thinking_streaming: thinkingCapabilities.thinking_streaming === true,
            }
          : await engineCapabilities(endpoint))
      : {};
    declaredReasoningSummary ||= declaredCapabilities.reasoning_summary === true;
    if (externalSignal?.aborted) return cancelledResult();
    if (
      stream
      && declaredCapabilities.streaming === true
      && (!thinking || declaredCapabilities.thinking_streaming === true)
    ) {
      const s = await chatStreamingRequest(
        body,
        tk,
        ctrl,
        onDelta,
        declaredReasoningSummary ? onReasoningSummary : undefined,
        base,
      );
      if (s.ok) {
        j = s.json;
        streamed = s.streamed;
      } else if (!s.retryable) {
        return { available: false, reason: s.reason, error: s.error, status: s.status };
      }
    }

    if (!j) {
      let res = null;
      for (let attempt = 0; attempt < 2; attempt += 1) {
        attemptUsed = attempt;
        try {
          res = await fetch(`${base}/v1/chat`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${tk}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(body),
            signal: ctrl.signal,
          });
          break;
        } catch (err) {
          if (err?.name === 'AbortError' || attempt === 1) throw err;
          await new Promise((r) => setTimeout(r, 700));
        }
      }
      const text = await res.text();
      status = res.status;
      try {
        j = JSON.parse(text);
      } catch {
        j = null;
      }
      if (!res.ok) {
        const reason = j?.error?.code || j?.error || `HTTP_${res.status}`;
        return { available: false, reason, error: j?.error || text, status: res.status };
      }
    }
    if (!j || typeof j !== 'object') {
      return {
        available: false,
        reason: 'MALFORMED_RESPONSE',
        error: 'engine response was not a JSON object',
        status,
      };
    }
    const reply = j?.choices?.[0]?.message?.content ?? j?.reply ?? j?.content ?? null;
    const thought = thinking ? j?.choices?.[0]?.message?.reasoning_content : null;
    const reasoningSummary = declaredReasoningSummary
      ? (j?.reasoning_summary ?? j?.choices?.[0]?.message?.reasoning_summary)
      : null;
    if (thinking && (typeof thought !== 'string' || j?.thinking_complete !== true || typeof reply !== 'string' || !reply.trim())) {
      return {
        available: false,
        reason: 'THINKING_INCOMPLETE',
        thinking: typeof thought === 'string' ? thought : null,
        status,
        // A one-token thinking probe can be incomplete as an ANSWER while its
        // prompt usage is still the engine's exact measurement.
        usage: j?.usage ?? null,
        timings: j?.timings ?? null,
      };
    }
    if (typeof reply !== 'string') {
      return {
        available: false,
        reason: 'MALFORMED_RESPONSE',
        error: 'engine response carried no assistant content',
        status,
        raw: j,
      };
    }
    // An empty answer is not an answer. The engine can return HTTP 200 with a
    // well-formed envelope and no assistant text at all - measured on this
    // machine, a system prompt combined with a reply-with-code-only instruction
    // makes Qwen2.5-Coder-3B emit an immediate stop. Reporting that as a
    // completed answer tells the operator a turn succeeded when nothing was
    // produced, so it is reported as what it is: the model returned nothing.
    //
    // The receipt still carries what the engine itself reported, so the failure
    // can be measured rather than guessed at.
    if (reply.trim().length === 0) {
      return {
        available: false,
        reason: 'EMPTY_MODEL_REPLY',
        error: 'the model returned no answer text',
        status,
        usage: j?.usage ?? null,
        timings: j?.timings ?? null,
        engine: j?.engine ?? j?.identity ?? null,
        provider: j?.engine?.service || j?.engine?.provider || 'covert-engine',
        engine_build_id: j?.engine?.build_id || null,
        streamed,
        parity: j?.parity ?? null,
        raw: j,
      };
    }
    return {
      available: true,
      reply,
      thinking: typeof thought === 'string' ? thought : null,
      reasoning_summary: typeof reasoningSummary === 'string' ? reasoningSummary : null,
      reasoning_summary_supported: declaredReasoningSummary,
      raw: j,
      run_id: j?.run_id || j?.id || j?.runId || null,
      engine: j?.engine || j?.identity || null,
      usage: j?.usage || null,
      timings: j?.timings || null,
      // CIPHER-03: the provider label comes from the engine's own identity
      // block, not from a hardcoded string. A replaced backend cannot answer
      // as "covert-engine" unless the engine itself says so.
      provider: j?.engine?.service || j?.engine?.provider || 'covert-engine',
      engine_build_id: j?.engine?.build_id || null,
      retried: attemptUsed > 0,
      // R3s: whether the answer arrived as a stream, and the Engine's own
      // parity verdict between the deltas and the buffered answer.
      streamed,
      parity: j?.parity ?? null,
      reasoning_parity: j?.reasoning_parity ?? null,
      thinking_complete: typeof j?.thinking_complete === 'boolean' ? j.thinking_complete : null,
      // THE OUTPUT LIMIT WAS HIT: a `length` finish reason or a stream that
      // ended before its final answer chunk is a fragment, not an answer.
      finish_reason: j?.choices?.[0]?.finish_reason ?? null,
      stream_truncated: j?.stream_truncated === true,
      truncated: (j?.choices?.[0]?.finish_reason ?? null) === 'length' || j?.stream_truncated === true,
    };
  } catch (err) {
    if (err?.name === 'AbortError') {
      if (externalSignal?.aborted) {
        return cancelledResult(
          typeof err?.reasoning_summary === 'string' ? err.reasoning_summary : null,
          declaredReasoningSummary,
        );
      }
      return { available: false, reason: 'TIMEOUT', error: 'request timed out', status: 0 };
    }
    return { available: false, reason: 'UNREACHABLE', error: scrubSecretText(String(err?.message || err)), status: 0 };
  } finally {
    clearTimeout(timer);
    externalSignal?.removeEventListener('abort', abortFromCaller);
  }
}

export async function chat(opts = {}) {
  return chatB5(opts);
}
