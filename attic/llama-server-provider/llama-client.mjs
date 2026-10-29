import fs from 'node:fs';
import path from 'node:path';
import {
  LLAMA_HOST,
  LLAMA_PORT,
  LLAMA_MODEL_PATH,
  LLAMA_API_KEY_FILE,
  LLAMA_RUNTIME_LABEL,
  llamaModelName,
} from './llama-identity.mjs';

// Client for the separately certified llama.cpp provider. It presents the same
// logical chat contract as the Covert Engine client:
//   chat({ messages, maxTokens, timeoutMs }) ->
//     { available, reply, run_id, engine, usage, timings, provider }
// The wire format is OpenAI-compatible; the rest of Cipher does not learn it.

const BASE = `http://${LLAMA_HOST}:${LLAMA_PORT}`;

export function readApiKey() {
  try {
    const lines = fs.readFileSync(LLAMA_API_KEY_FILE, 'utf8').split(/\r?\n/);
    for (const line of lines) {
      const t = line.trim();
      if (t && !t.startsWith('#')) return t;
    }
    return null;
  } catch {
    return null;
  }
}

async function request(pathname, { method = 'GET', body = null, timeoutMs = 5000 } = {}) {
  const key = readApiKey();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const started = Date.now();
  try {
    const res = await fetch(`${BASE}${pathname}`, {
      method,
      headers: {
        ...(key ? { Authorization: `Bearer ${key}` } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: ctrl.signal,
    });
    const text = await res.text();
    let parsed = null;
    try { parsed = JSON.parse(text); } catch { /* reported by callers */ }
    return { ok: res.ok, status: res.status, body: parsed, text, ms: Date.now() - started, error: null };
  } catch (err) {
    const reason = err?.name === 'AbortError' ? 'TIMEOUT' : 'UNREACHABLE';
    return { ok: false, status: 0, body: null, text: '', ms: Date.now() - started, error: reason, detail: String(err?.message || err) };
  } finally {
    clearTimeout(timer);
  }
}

export async function health({ timeoutMs = 3000 } = {}) {
  const r = await request('/health', { timeoutMs });
  const ready = r.ok && r.body?.status === 'ok';
  return {
    reachable: r.ok || r.status > 0,
    ready,
    status: r.status,
    reason: ready ? null : r.error || (r.body?.error?.message || (r.status ? `HTTP_${r.status}` : 'UNREACHABLE')),
    body: r.body,
    ms: r.ms,
  };
}

export async function props({ timeoutMs = 5000 } = {}) {
  return request('/props', { timeoutMs });
}

export async function models({ timeoutMs = 5000 } = {}) {
  return request('/v1/models', { timeoutMs });
}

export async function chat({
  message,
  messages,
  maxTokens = 256,
  max_tokens,
  timeoutMs = 150000,
  temperature = 0.1,
  topK = 50,
  repeatPenalty = 1.1,
} = {}) {
  const msgs = Array.isArray(messages) && messages.length
    ? messages
    : (typeof message === 'string' && message.length ? [{ role: 'user', content: message }] : null);
  if (!msgs) {
    return { available: false, reason: 'INVALID_MESSAGES', error: 'messages array or message string required', status: 0, provider: 'llama-server' };
  }
  const tokens = Number(max_tokens ?? maxTokens);
  const body = {
    model: LLAMA_MODEL_PATH,
    messages: msgs,
    max_tokens: tokens,
    temperature,
    top_k: topK,
    repeat_penalty: repeatPenalty,
    stream: false,
    chat_template_kwargs: { enable_thinking: false },
  };
  const r = await request('/v1/chat/completions', { method: 'POST', body, timeoutMs });
  if (!r.ok) {
    const code = r.status === 401 || r.status === 403
      ? 'UNAUTHORIZED'
      : r.status === 503
        ? 'BUSY_OR_LOADING'
        : (r.body?.error?.code || `HTTP_${r.status}`);
    return {
      available: false,
      reason: code,
      error: r.body?.error || r.text || r.error,
      status: r.status,
      provider: 'llama-server',
    };
  }
  const reply = r.body?.choices?.[0]?.message?.content;
  if (typeof reply !== 'string') {
    return { available: false, reason: 'MALFORMED_RESPONSE', error: 'no assistant content', status: r.status, raw: r.body, provider: 'llama-server' };
  }
  return {
    available: true,
    reply,
    raw: r.body,
    run_id: r.body?.id || `llama-${r.body?.created ?? Date.now()}`,
    engine: {
      provider: 'llama-server',
      build_id: LLAMA_RUNTIME_LABEL,
      model: {
        file_name: llamaModelName(),
        artifact_sha256: null, // authoritative hash is pinned and verified by the provider gate
      },
    },
    usage: r.body?.usage || null,
    timings: r.body?.timings || null,
    provider: 'llama-server',
    target: LLAMA_MODEL_PATH,
  };
}

export function endpoint() {
  return BASE;
}

export function modelBasename() {
  return path.basename(LLAMA_MODEL_PATH);
}
