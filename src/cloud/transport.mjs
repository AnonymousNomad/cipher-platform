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

import { resolveBaseUrl, egressFor } from './providers.mjs';

export const CLOUD_TRANSPORT_SCHEMA = 'cipher-cloud-transport/1';

function redact(text, secret) {
  let out = String(text === null || text === undefined ? '' : text);
  if (secret) out = out.split(secret).join('<redacted>');
  return out.replace(/Bearer\s+[A-Za-z0-9._-]{8,}/gi, 'Bearer <redacted>');
}

export function createCloudTransport({
  slot,
  env = process.env,
  fetchImpl = globalThis.fetch,
  timeoutMs = 60000,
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
    if (status === 429) return { ok: false, error: 'PROVIDER_RATE_LIMITED', status, detail: redact(text.slice(0, 400), key) };
    if (!(status >= 200 && status <= 299)) return { ok: false, error: 'PROVIDER_HTTP_ERROR', status, detail: redact(text.slice(0, 400), key) };
    let json;
    try {
      json = JSON.parse(text);
    } catch {
      return { ok: false, error: 'PROVIDER_RESPONSE_NOT_JSON', status, detail: redact(text.slice(0, 200), key) };
    }
    return { ok: true, status, json, key };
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
    discover,
    chat,
  };
}
