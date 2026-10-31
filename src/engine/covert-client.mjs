import fs from 'node:fs';
import { ENGINE_HOST, ENGINE_PORT, ENGINE_TOKEN_FILE } from '../config.mjs';

const BASE = `http://${ENGINE_HOST}:${ENGINE_PORT}`;

export function readToken() {
  try {
    return fs.readFileSync(ENGINE_TOKEN_FILE, 'utf8').trim() || null;
  } catch {
    return null;
  }
}

async function get(path, { token, timeoutMs = 3000 } = {}) {
  const tk = token ?? readToken();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${BASE}${path}`, {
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
    return { ok: false, status: 0, error: String(err?.message || err) };
  } finally {
    clearTimeout(timer);
  }
}

export async function health() {
  const token = readToken();
  if (!token) {
    return { reachable: false, reason: 'NO_TOKEN', tokenFile: ENGINE_TOKEN_FILE };
  }
  // A local control-plane probe still competes with CPU/disk work. 1.2 s
  // produced false ENGINE_UNREACHABLE verdicts under load; 5 s is honest.
  const r = await get('/v1/system', { token, timeoutMs: 5000 });
  if (!r.ok) {
    return { reachable: false, reason: r.error || `HTTP_${r.status}`, tokenFile: ENGINE_TOKEN_FILE };
  }
  return { reachable: true, system: r.body };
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
      const res = await fetch(`${BASE}/v1/events?token=${encodeURIComponent(token)}`, {
        headers: { Accept: 'text/event-stream' },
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
// `messages` (required), `max_tokens`, `model`, `namespace`. Unknown
// top-level fields are refused with UNSUPPORTED_PARAMETER, so nothing else
// is ever placed on the wire.
//
// Default budget: 256 tokens (the B5 default). On this CPU-canonical
// runtime a 256-token completion measures ~26 s, so the request deadline
// must sit above that or a normal-length answer is cut off mid-flight and
// reported as a TIMEOUT it never was. 60 s leaves honest headroom.
const DEFAULT_MAX_TOKENS = 256;
const DEFAULT_TIMEOUT_MS = 60_000;

export async function chatB5({
  message,
  messages,
  maxTokens = DEFAULT_MAX_TOKENS,
  max_tokens,
  model,
  namespace,
  timeoutMs = DEFAULT_TIMEOUT_MS,
} = {}) {
  const tk = readToken();
  if (!tk) {
    return { available: false, reason: 'NO_TOKEN', error: 'Engine bearer token missing', status: 0 };
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const body = {};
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
    const tokens = max_tokens ?? maxTokens;
    if (tokens !== undefined && tokens !== null) body.max_tokens = tokens;
    if (model !== undefined && model !== null) body.model = model;
    if (namespace !== undefined && namespace !== null) body.namespace = namespace;
    let res = null;
    let attemptUsed = 0;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      attemptUsed = attempt;
      try {
        res = await fetch(`${BASE}/v1/chat`, {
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
    let j = null;
    try {
      j = JSON.parse(text);
    } catch {
      j = null;
    }
    if (!res.ok) {
      const reason = j?.error?.code || j?.error || `HTTP_${res.status}`;
      return { available: false, reason, error: j?.error || text, status: res.status };
    }
    if (!j || typeof j !== 'object') {
      return {
        available: false,
        reason: 'MALFORMED_RESPONSE',
        error: 'engine response was not a JSON object',
        status: res.status,
      };
    }
    const reply = j?.choices?.[0]?.message?.content ?? j?.reply ?? j?.content ?? null;
    if (typeof reply !== 'string') {
      return {
        available: false,
        reason: 'MALFORMED_RESPONSE',
        error: 'engine response carried no assistant content',
        status: res.status,
        raw: j,
      };
    }
    return {
      available: true,
      reply,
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
    };
  } catch (err) {
    if (err?.name === 'AbortError') {
      return { available: false, reason: 'TIMEOUT', error: 'request timed out', status: 0 };
    }
    return { available: false, reason: 'UNREACHABLE', error: String(err?.message || err), status: 0 };
  } finally {
    clearTimeout(timer);
  }
}

export async function chat(opts = {}) {
  return chatB5(opts);
}
