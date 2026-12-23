// THE CLOUD TRANSPORT - the only module in the cloud tier that opens a socket.
//
// It speaks the OpenAI-compatible shape that MiniMax, NVIDIA NIM and AMD
// Token Lab all publish: GET /models for the live catalogue and
// POST /chat/completions for a turn. Nothing here decides whether a call is
// ALLOWED - that is the provider state and the ceiling - and nothing here
// interprets a model decision: it returns what the provider said.
//
// THE KEY LAW: a key can never leave this module. It is read from the
// environment at call time, it goes into one request header, and every
// string this module returns - text, tool arguments, refusal detail - is
// passed through the redactor first. A provider that echoes the key back,
// or a network error that quotes it, cannot put it in a receipt.

import http from 'node:http';
import https from 'node:https';
import { resolveBaseUrl, egressFor } from './providers.mjs';

export const CLOUD_TRANSPORT_SCHEMA = 'cipher-cloud-transport/1';

// THE DEFAULT REQUEST LAYER IS NATIVE HTTP(S), NOT globalThis.fetch.
// MEASURED 2026-12-22: a live NVIDIA qwen/qwen4-35b-a3b thinking mission with a
// 600 s declared deadline died at exactly 300.5 s with PROVIDER_TRANSPORT_FAILED
// ("fetch failed") - Node's built-in fetch (undici 8.5) enforces its own 300 s
// headers timeout below any AbortSignal deadline. The declared deadline is the
// contract, so the default path uses node:http(s), which has no hidden cap and
// stops on the same AbortController the transport already owns. Tests and
// callers that pass fetchImpl keep their seam unchanged.
function nativeFetch(urlString, init = {}) {
  return new Promise((resolve, reject) => {
    let target;
    try {
      target = new URL(urlString);
    } catch (error) {
      reject(error);
      return;
    }
    const lib = target.protocol === 'https:' ? https : (target.protocol === 'http:' ? http : null);
    if (!lib) {
      reject(new Error('unsupported protocol ' + target.protocol));
      return;
    }
    const headers = {};
    for (const [name, value] of Object.entries(init.headers || {})) headers[name] = value;
    let body = init.body;
    if (body !== undefined && body !== null && typeof body !== 'string' && !Buffer.isBuffer(body)) body = String(body);
    if (body !== undefined && body !== null) headers['content-length'] = Buffer.byteLength(body);
    const signal = init.signal;
    if (signal && signal.aborted) {
      reject(new Error('aborted'));
      return;
    }
    let settled = false;
    const done = (fn, value) => { if (settled) return; settled = true; if (signal) signal.removeEventListener('abort', onAbort); fn(value); };
    function onAbort() { req.destroy(new Error('aborted')); }
    // FRESH CONNECTION PER REQUEST (agent: false). MEASURED 2026-12-23: on this
    // machine the default global keep-alive agent reused a pooled socket that
    // NVIDIA's endpoint reset after ~39 s (read ECONNRESET, 0 tokens, for
    // qwen/qwen4-35b-a3b and nemotron-3.5-bolt-e4b alike); the same request
    // with agent:false answered HTTP 200. A long thinking call must not ride a
    // socket the server may recycle mid-response.
    const req = lib.request(target, { method: init.method || 'GET', headers, agent: false }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        done(resolve, {
          status: res.statusCode,
          headers: { get: (name) => { const value = res.headers[String(name).toLowerCase()]; return value === undefined ? null : (Array.isArray(value) ? value.join(', ') : value); } },
          text: async () => text,
        });
      });
      res.on('error', (error) => done(reject, error));
    });
    if (signal) signal.addEventListener('abort', onAbort, { once: true });
    req.on('error', (error) => done(reject, error));
    if (body !== undefined && body !== null) req.write(body);
    req.end();
  });
}

// ---- typed limit states -----------------------------------------------------
//
// A 429 IS AN ANSWER, NOT A MODEL FAILURE, and it is not always the same
// answer. The provider's own code or message decides which one it is, because
// the remedies differ: a rate limit clears by waiting, a usage limit clears
// when a window resets, and an empty balance does not clear by waiting at all.
// Reading them all as "the model failed" would mark a working model unqualified.
//
// The numeric codes are MiniMax's own error table (OPENED 2026-12-08,
// platform.minimax.io/docs/api-reference/errorcode.md). A provider that sends
// no numeric code is classified from its message text.
const PROVIDER_LIMIT_CODES = new Map([
  [1002, 'RATE_LIMITED'],
  [1045, 'RATE_LIMITED'],
  [2045, 'RATE_LIMITED'],
  [2062, 'RATE_LIMITED'],
  [2056, 'USAGE_LIMIT_REACHED'],
  [2067, 'USAGE_LIMIT_REACHED'],
  [1008, 'INSUFFICIENT_BALANCE'],
  [2053, 'INSUFFICIENT_BALANCE'],
  [2022, 'MODEL_UNAVAILABLE'],
  [2061, 'MODEL_UNAVAILABLE'],
  [2068, 'MODEL_UNAVAILABLE'],
  [2069, 'MODEL_UNAVAILABLE'],
]);

const LIMIT_STATES = {
  RATE_LIMITED: { error: 'PROVIDER_RATE_LIMITED', retryable: true },
  USAGE_LIMIT_REACHED: { error: 'PROVIDER_USAGE_LIMIT_REACHED', retryable: false },
  INSUFFICIENT_BALANCE: { error: 'PROVIDER_INSUFFICIENT_BALANCE', retryable: false },
  MODEL_UNAVAILABLE: { error: 'PROVIDER_MODEL_UNAVAILABLE', retryable: false },
};

// Retry-After is either a number of seconds or an HTTP date. Anything else is
// not a retry-after, and absence is null - never a zero that reads as "now".
function retryAfterSeconds(headerValue, nowMs) {
  if (headerValue === null || headerValue === undefined) return null;
  const raw = String(headerValue).trim();
  if (!raw) return null;
  if (/^\d+$/.test(raw)) {
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  }
  const at = Date.parse(raw);
  if (!Number.isFinite(at)) return null;
  const delta = Math.ceil((at - nowMs) / 1000);
  return delta >= 0 ? delta : null;
}

// A provider can answer 200 with an error inside the body. That is an answer
// too, and it must never be read as an empty successful turn.
function providerErrorEnvelope(json) {
  if (!json || typeof json !== 'object') return null;
  const base = json.base_resp && typeof json.base_resp === 'object' ? json.base_resp : null;
  const baseCode = base && base.status_code !== undefined && base.status_code !== null ? Number(base.status_code) : null;
  if (baseCode !== null && Number.isFinite(baseCode) && baseCode !== 0) {
    return { code: baseCode, message: String(base.status_msg || base.message || ''), retry_after: base.retry_after ?? null };
  }
  const err = json.error && typeof json.error === 'object'
    ? json.error
    : (typeof json.error === 'string' ? { message: json.error } : null);
  if (err) {
    return { code: err.code ?? err.type ?? null, message: String(err.message || ''), retry_after: err.retry_after ?? json.retry_after ?? null };
  }
  return null;
}

function classifyLimit({ code, message, status, allowText = true }) {
  const numeric = code !== null && code !== undefined && /^\d+$/.test(String(code)) ? Number(code) : null;
  if (numeric !== null && PROVIDER_LIMIT_CODES.has(numeric)) return PROVIDER_LIMIT_CODES.get(numeric);
  // A provider that names its own numeric code is authoritative. Reading free
  // text is only allowed where the status itself says what kind of answer this
  // is, so a 500 whose body happens to contain the words "rate limit" is not
  // relabelled as a rate limit.
  if (!allowText) return null;
  const text = String(message || '').toLowerCase();
  if (/usage limit|quota exceeded|weekly limit|5-hour|window resets/.test(text)) return 'USAGE_LIMIT_REACHED';
  if (/insufficient (balance|credit)|no credit|balance is not enough/.test(text)) return 'INSUFFICIENT_BALANCE';
  if (/rate limit|too many requests|slow down|retry later/.test(text)) return 'RATE_LIMITED';
  if (/model .*(not exist|no longer available|not support)|does not support this model/.test(text)) return 'MODEL_UNAVAILABLE';
  if (status === 402) return 'INSUFFICIENT_BALANCE';
  if (status === 429) return 'RATE_LIMITED';
  return null;
}

function limitRefusal({ stateName, status, text, key, headerValue, envelope }) {
  const spec = LIMIT_STATES[stateName];
  const nowMs = Date.now();
  const fromHeader = retryAfterSeconds(headerValue, nowMs);
  const fromBody = envelope && envelope.retry_after !== null && envelope.retry_after !== undefined && Number.isFinite(Number(envelope.retry_after))
    ? Number(envelope.retry_after)
    : null;
  const retryAfter = fromHeader !== null ? fromHeader : (fromBody !== null && fromBody >= 0 ? fromBody : null);
  return {
    ok: false,
    error: spec.error,
    state: stateName,
    retryable: spec.retryable,
    status,
    retry_after_s: retryAfter,
    retry_at: retryAfter !== null ? new Date(nowMs + retryAfter * 1000).toISOString() : null,
    provider_code: envelope ? envelope.code : null,
    detail: redact(String(text || '').slice(0, 400), key),
  };
}

function redact(text, secret) {
  let out = String(text === null || text === undefined ? '' : text);
  if (secret) out = out.split(secret).join('<redacted>');
  return out.replace(/Bearer\s+[A-Za-z0-9._-]{8,}/gi, 'Bearer <redacted>');
}

// THE WHOLE BODY, NOT THE FIELDS SOMEONE REMEMBERED. A provider can echo the
// key anywhere: in a model id, a response id, a tool-call id, a finish reason,
// a usage field, or a field nobody has written a reader for yet. Redacting at
// the one exit covers every one of them, including the ones added tomorrow.
//
// MEASURED 2026-12-08: the key test failed on the discovery model list. The
// field-by-field redaction this replaces covered the reply text and the tool
// arguments and missed the rest.
function redactDeep(value, secret, depth = 0) {
  if (typeof value === 'string') return redact(value, secret);
  if (depth >= 12) return redact(JSON.stringify(value), secret);
  if (Array.isArray(value)) return value.map((item) => redactDeep(item, secret, depth + 1));
  if (value && typeof value === 'object') {
    const out = {};
    for (const [name, item] of Object.entries(value)) out[name] = redactDeep(item, secret, depth + 1);
    return out;
  }
  return value;
}

export function createCloudTransport({
  slot,
  env = process.env,
  fetchImpl = nativeFetch,
  // THE MISSION-GRADE DEADLINE IS DECLARED, NOT HARDCODED. MEASURED 2026-12-19:
  // a 60 s abort killed a live cloud mission mid-flight (PROVIDER_TIMEOUT at
  // exactly 60 s). The default stays 60 s for compatibility; a deployment sets
  // CIPHER_CLOUD_TRANSPORT_TIMEOUT_MS for reasoning models that think longer.
  timeoutMs = Number(env && env.CIPHER_CLOUD_TRANSPORT_TIMEOUT_MS) || 60000,
  now = () => new Date().toISOString(),
} = {}) {
  if (!slot || !slot.id) throw new Error('CLOUD_SLOT_REQUIRED');

  const baseUrl = () => resolveBaseUrl(slot, env);
  const egress = () => egressFor(baseUrl());
  function secret() {
    const raw = env && env[slot.key_env];
    return typeof raw === 'string' && raw.trim() ? raw.trim() : null;
  }

  async function request(method, suffix, payload) {
    const key = secret();
    // NO CREDENTIAL, NO CALL. The fetch is not reached at all.
    if (!key) return { ok: false, error: 'PROVIDER_CREDENTIAL_ABSENT', detail: slot.key_env };
    let url;
    try {
      url = new URL(baseUrl().replace(/\/+$/, '') + suffix);
    } catch {
      return { ok: false, error: 'PROVIDER_BASE_URL_INVALID', detail: redact(baseUrl(), key) };
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error('CLOUD_TRANSPORT_TIMEOUT')), timeoutMs);
    let response;
    try {
      response = await fetchImpl(url.toString(), {
        method,
        headers: {
          'content-type': 'application/json',
          accept: 'application/json',
          authorization: 'Bearer ' + key,
        },
        body: payload === undefined ? undefined : JSON.stringify(payload),
        signal: controller.signal,
      });
    } catch (error) {
      clearTimeout(timer);
      const aborted = controller.signal.aborted;
      return {
        ok: false,
        error: aborted ? 'PROVIDER_TIMEOUT' : 'PROVIDER_TRANSPORT_FAILED',
        detail: redact(error && error.message ? error.message : error, key),
      };
    }
    clearTimeout(timer);
    const status = Number(response && response.status);
    let text = '';
    try {
      text = await response.text();
    } catch (error) {
      return { ok: false, error: 'PROVIDER_RESPONSE_UNREADABLE', status, detail: redact(error && error.message ? error.message : error, key) };
    }
    if (status === 401 || status === 403) return { ok: false, error: 'PROVIDER_UNAUTHORIZED', status, detail: redact(text.slice(0, 400), key) };
    const headerValue = response && response.headers && typeof response.headers.get === 'function'
      ? response.headers.get('retry-after')
      : null;
    // A refusal body is read for the provider's own code and message when it is
    // JSON. The excerpt stays redacted either way.
    let parsedBody = null;
    try {
      parsedBody = text ? JSON.parse(text) : null;
    } catch {
      parsedBody = null;
    }
    const envelope = providerErrorEnvelope(parsedBody);
    const stateName = classifyLimit({
      code: envelope ? envelope.code : null,
      message: envelope ? envelope.message : text,
      status,
      allowText: status === 429 || status === 402,
    });
    if (stateName) {
      return limitRefusal({ stateName, status, text, key, headerValue, envelope });
    }
    if (!(status >= 200 && status <= 299)) {
      return { ok: false, error: 'PROVIDER_HTTP_ERROR', status, provider_code: envelope ? envelope.code : null, detail: redact(text.slice(0, 400), key) };
    }
    if (!parsedBody) {
      return { ok: false, error: 'PROVIDER_RESPONSE_NOT_JSON', status, detail: redact(text.slice(0, 200), key) };
    }
    // A 200 that carries an error envelope is a refusal, not an empty answer.
    if (envelope) {
      const envelopeState = classifyLimit({ code: envelope.code, message: envelope.message, status: 200 });
      if (envelopeState) return limitRefusal({ stateName: envelopeState, status, text, key, headerValue, envelope });
      // An error the platform cannot classify is named as itself. It is never
      // filed under a state whose remedy would be wrong.
      return { ok: false, error: 'PROVIDER_ERROR_ENVELOPE', status, provider_code: envelope.code ?? null, detail: redact(text.slice(0, 400), key) };
    }
    return { ok: true, status, json: redactDeep(parsedBody, key), key };
  }

  // LIVE DISCOVERY. The catalogue is read from the provider at call time: a
  // hardcoded hosted list is a drift waiting to be discovered, and the drift
  // is already measured on this machine.
  async function discover() {
    const result = await request('GET', slot.discovery_path);
    if (!result.ok) return result;
    const data = result.json && Array.isArray(result.json.data) ? result.json.data : [];
    const models = data.map((entry) => String(entry && entry.id ? entry.id : '').trim()).filter(Boolean);
    return {
      ok: true,
      kind: 'discovery',
      provider: slot.id,
      models,
      count: models.length,
      state: models.length ? 'CATALOGUE_READ' : 'EMPTY',
      status: result.status,
      at: now(),
      egress: egress(),
    };
  }

  async function chat({ model, messages, tools = null, max_tokens = null, temperature = null } = {}) {
    if (!model) return { ok: false, error: 'MODEL_REQUIRED' };
    if (!Array.isArray(messages) || !messages.length) return { ok: false, error: 'MESSAGES_REQUIRED' };
    const payload = { model, messages };
    if (Array.isArray(tools) && tools.length) payload.tools = tools;
    if (typeof max_tokens === 'number' && Number.isFinite(max_tokens)) payload.max_tokens = max_tokens;
    if (typeof temperature === 'number' && Number.isFinite(temperature)) payload.temperature = temperature;
    const result = await request('POST', slot.chat_path, payload);
    if (!result.ok) return result;
    const key = result.key;
    const choices = result.json && Array.isArray(result.json.choices) ? result.json.choices : [];
    // NO CHOICES IS NOT AN EMPTY ANSWER. A 200 with nothing in it used to be
    // recorded as a successful turn with empty text.
    if (choices.length === 0) {
      return {
        ok: false,
        error: 'PROVIDER_NO_CHOICES',
        status: result.status,
        detail: redact(JSON.stringify(result.json).slice(0, 400), key),
      };
    }
    const choice = choices[0] || {};
    const message = choice.message && typeof choice.message === 'object' ? choice.message : {};
    const rawCalls = Array.isArray(message.tool_calls) ? message.tool_calls : [];
    const tool_calls = rawCalls.map((call) => {
      const fn = call && call.function && typeof call.function === 'object' ? call.function : {};
      const raw = redact(typeof fn.arguments === 'string' ? fn.arguments : '', key);
      let parsed = null;
      let parseError = null;
      try {
        parsed = raw ? JSON.parse(raw) : null;
      } catch {
        parseError = 'TOOL_ARGUMENTS_NOT_JSON';
      }
      return {
        id: call && call.id ? String(call.id) : null,
        name: fn.name ? String(fn.name) : null,
        arguments: parsed,
        arguments_raw: raw,
        arguments_error: parseError,
      };
    });
    const usage = result.json && result.json.usage && typeof result.json.usage === 'object' ? result.json.usage : null;
    return {
      ok: true,
      kind: 'chat',
      provider: slot.id,
      model,
      text: redact(typeof message.content === 'string' ? message.content : '', key),
      tool_calls,
      finish_reason: choice.finish_reason === undefined ? null : choice.finish_reason,
      usage,
      response_id: result.json && result.json.id ? String(result.json.id) : null,
      status: result.status,
      at: now(),
      egress: egress(),
    };
  }

  return {
    schema: CLOUD_TRANSPORT_SCHEMA,
    slot: { ...slot },
    egress,
    // The RESOLVED base URL, so a caller names the endpoint the call actually
    // went to rather than re-resolving the slot's default.
    base_url: baseUrl,
    discover,
    chat,
  };
}
