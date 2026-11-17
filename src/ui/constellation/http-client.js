// Shared by the composer and control deck. Browser code never reads or stores
// the device identity key; paired Android requests are signed by the native bridge.
function deviceBridge() {
  return typeof window !== 'undefined' && window.CipherDeviceAuth
    && typeof window.CipherDeviceAuth.signRequest === 'function' ? window.CipherDeviceAuth : null;
}

function nonceHex() {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (x) => x.toString(16).padStart(2, '0')).join('');
}

async function authenticatedOptions(route, options = {}) {
  const bridge = deviceBridge();
  if (!bridge) return options;

  const method = String(options.method || 'GET').toUpperCase();
  const target = new URL(route, window.location.href);
  if (target.origin !== window.location.origin) throw new Error('DEVICE_ORIGIN');
  const requestPath = `${target.pathname}${target.search}`;
  if (!requestPath.startsWith('/api/')) return options;
  if (!(method === 'GET' || method === 'POST')) throw new Error('DEVICE_METHOD_UNSUPPORTED');

  let body = options.body == null ? '' : options.body;
  if (typeof body !== 'string') {
    if (body instanceof URLSearchParams) body = body.toString();
    else if (typeof body === 'object' && !(typeof FormData !== 'undefined' && body instanceof FormData)) body = JSON.stringify(body);
    else throw new Error('DEVICE_BODY_UNSUPPORTED');
  }
  const headers = new Headers(options.headers || {});
  const csrf = headers.get('X-Cipher-CSRF') || '';
  const timestamp = String(Date.now());
  const nonce = nonceHex();
  const origin = window.location.origin;
  const proof = bridge.signRequest(method, requestPath, origin, csrf, body, timestamp, nonce);
  if (proof === 'DEVICE_SCOPE') throw new Error('DEVICE_SCOPE');
  if (typeof proof !== 'string' || !proof) throw new Error('DEVICE_PROOF_FAILED');
  headers.set('X-Cipher-Device-Origin', origin);
  headers.set('X-Cipher-Device-Timestamp', timestamp);
  headers.set('X-Cipher-Device-Nonce', nonce);
  headers.set('X-Cipher-Device-Proof', proof);
  return { ...options, method, headers, body: body || undefined, credentials: 'same-origin' };
}

async function authenticatedFetch(route, options = {}) {
  return fetch(route, await authenticatedOptions(route, options));
}

export async function fetchJson(route, options = {}, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = timeoutMs > 0 ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const response = await authenticatedFetch(route, { ...options, signal: controller.signal });
    const data = await response.json();
    if (!response.ok) throw new Error(data?.error || 'Request failed');
    return data;
  } finally { if (timer) clearTimeout(timer); }
}

export function openEventStream(route, { onOpen, onMessage, onError } = {}) {
  const controller = new AbortController();
  let closed = false;
  let reader = null;
  const stream = {
    onopen: null,
    onmessage: null,
    onerror: null,
    close() {
      closed = true;
      controller.abort();
      if (reader) void reader.cancel().catch(() => {});
    },
  };
  const run = async () => {
    try {
      const response = await authenticatedFetch(route, {
        headers: { Accept: 'text/event-stream' },
        signal: controller.signal,
      });
      if (!response.ok || !response.body) throw new Error(`EVENT_STREAM_${response.status}`);
      onOpen?.();
      stream.onopen?.();
      reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      while (!closed) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        if (buffer.length > 1024 * 1024) throw new Error('EVENT_STREAM_MESSAGE_TOO_LARGE');
        const blocks = buffer.split(/\r?\n\r?\n/);
        buffer = blocks.pop() || '';
        for (const block of blocks) {
          const data = block.split(/\r?\n/).filter((line) => line.startsWith('data:'))
            .map((line) => line.slice(5).replace(/^ /, '')).join('\n');
          if (data) {
            const event = { data };
            onMessage?.(event);
            stream.onmessage?.(event);
          }
        }
      }
      if (!closed) throw new Error('EVENT_STREAM_CLOSED');
    } catch (error) {
      if (!closed && error?.name !== 'AbortError') {
        onError?.(error);
        stream.onerror?.(error);
      }
    }
  };
  void run();
  return stream;
}

export const jget = route => fetchJson(route);
export async function jpost(route, body, timeoutMs = 30000) {
  const session = await jget('/api/session');
  if (!session.authenticated || !session.csrf) throw new Error('ACCESS_REQUIRED');
  return fetchJson(route, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Cipher-CSRF': session.csrf },
    body: JSON.stringify(body || {}),
  }, timeoutMs);
}

// Scope-limited export for abortable authenticated live chat in the new UI.
export { authenticatedFetch };
