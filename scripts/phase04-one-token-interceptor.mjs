// TEST-ONLY loopback interceptor for the phase-4 cold prompt-count measurement.
// Installed with node --import by the evidence probe; production never imports it.
// It records metadata only: no message text, authorization value or response text.
import fs from 'node:fs';
import { createHash } from 'node:crypto';

const eventFile = process.env.CIPHER_COUNT_PROBE_FILE || '';
const enginePort = String(process.env.CIPHER_COUNT_PROBE_ENGINE_PORT || '');
const originalFetch = globalThis.fetch;

function writeEvent(event) {
  if (!eventFile) return;
  fs.appendFileSync(eventFile, JSON.stringify(event) + '\n', 'utf8');
}

function promptMetadata(body) {
  const messages = Array.isArray(body?.messages) ? body.messages : [];
  const fingerprintSource = JSON.stringify({
    messages,
    thinking: body?.thinking ?? null,
    model: body?.model ?? null,
    namespace: body?.namespace ?? null,
  });
  return {
    message_count: messages.length,
    message_roles: messages.map((m) => String(m?.role || 'UNKNOWN')),
    message_content_chars: messages.map((m) => String(m?.content || '').length),
    thinking: body?.thinking === true,
    prompt_sha256: createHash('sha256').update(fingerprintSource, 'utf8').digest('hex'),
  };
}

async function countBeforeReal(input, init, body) {
  const started = Date.now();
  const event = {
    schema: 'cipher-phase04-one-token-interceptor/1',
    at: new Date().toISOString(),
    pid: process.pid,
    ...promptMetadata(body),
    extra_generation: { max_tokens: 1, stream: false, shown_to_operator: false },
    count: { status: 0, prompt_tokens: null, completion_tokens: null, error_code: null },
    real_status: null,
  };
  try {
    const countResponse = await originalFetch(input, {
      ...init,
      body: JSON.stringify({ ...body, max_tokens: 1, stream: false }),
    });
    event.count.status = countResponse.status;
    event.count.latency_ms = Date.now() - started;
    const text = await countResponse.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* metadata-only refusal */ }
    const usage = json?.usage && typeof json.usage === 'object' ? json.usage : {};
    event.count.prompt_tokens = Number.isFinite(usage.prompt_tokens) ? usage.prompt_tokens : null;
    event.count.completion_tokens = Number.isFinite(usage.completion_tokens) ? usage.completion_tokens : null;
    event.count.error_code = typeof json?.error?.code === 'string' ? json.error.code : null;
    event.count.finish_reason = json?.choices?.[0]?.finish_reason ?? null;
    event.count.content_chars = typeof json?.choices?.[0]?.message?.content === 'string'
      ? json.choices[0].message.content.length
      : null;
    event.count.reasoning_chars = typeof json?.choices?.[0]?.message?.reasoning_content === 'string'
      ? json.choices[0].message.reasoning_content.length
      : null;
  } catch (error) {
    event.count.latency_ms = Date.now() - started;
    event.count.error_code = 'COUNT_TRANSPORT_' + String(error?.name || 'ERROR');
  }

  try {
    const realResponse = await originalFetch(input, init);
    event.real_status = realResponse.status;
    writeEvent(event);
    return realResponse;
  } catch (error) {
    event.real_error = String(error?.name || 'ERROR');
    writeEvent(event);
    throw error;
  }
}

if (eventFile && enginePort && originalFetch && !globalThis.__cipherOneTokenProbeInstalled) {
  globalThis.__cipherOneTokenProbeInstalled = true;
  globalThis.fetch = async function countProbeFetch(input, init = undefined) {
    try {
      const url = typeof input === 'string' ? new URL(input) : null;
      const method = String(init?.method || 'GET').toUpperCase();
      if (!url || url.protocol !== 'http:' || url.hostname !== '127.0.0.1'
        || url.port !== enginePort || url.pathname !== '/v1/chat' || method !== 'POST'
        || typeof init?.body !== 'string') {
        return originalFetch(input, init);
      }
      const body = JSON.parse(init.body);
      if (!Array.isArray(body?.messages)) return originalFetch(input, init);
      return await countBeforeReal(input, init, body);
    } catch (error) {
      if (error?.syntax === true || error instanceof SyntaxError) return originalFetch(input, init);
      throw error;
    }
  };
}
