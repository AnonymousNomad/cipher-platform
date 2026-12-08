/**
 * Authenticated client for the certified r7 runtime.
 *
 * The install token is read from disk on first use and never leaves this module:
 * it is not logged, not returned, not serialised and not written anywhere. The
 * only place it ever appears is the Authorization header of a loopback request
 * to 127.0.0.1:8788.
 */

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';

export const DEFAULT_BASE = 'http://127.0.0.1:8788';

export function defaultTokenFile() {
  const base = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  return path.join(base, 'covert-engine', 'token');
}

export class R7Error extends Error {
  constructor(message, detail = {}) {
    super(message);
    this.name = 'R7Error';
    this.status = detail.status ?? null;
    this.code = detail.code ?? null;
    this.body = detail.body ?? null;
  }
}

export class R7Client {
  #token = null;
  #tokenFile;

  constructor({ base = DEFAULT_BASE, tokenFile = defaultTokenFile(), timeoutMs = 120000 } = {}) {
    this.base = base.endsWith('/') ? base.slice(0, -1) : base;
    this.#tokenFile = tokenFile;
    this.timeoutMs = timeoutMs;
  }

  async #loadToken() {
    if (this.#token === null) {
      const raw = await readFile(this.#tokenFile, 'utf8');
      const token = raw.trim();
      if (token.length < 16) {
        throw new R7Error('R7_TOKEN_INVALID: the install token is shorter than 16 characters');
      }
      this.#token = token;
    }
    return this.#token;
  }

  async #headers() {
    const token = await this.#loadToken();
    return { authorization: 'Bearer ' + token, 'content-type': 'application/json' };
  }

  /** Redacted on purpose, so a caller cannot accidentally print the token. */
  toString() {
    return 'R7Client(base=' + this.base + ', token=<redacted>)';
  }

  toJSON() {
    return { base: this.base, token: '<redacted>' };
  }

  async get(pathname, { signal } = {}) {
    const res = await fetch(this.base + pathname, {
      method: 'GET',
      headers: await this.#headers(),
      signal: signal ?? AbortSignal.timeout(this.timeoutMs)
    });
    return { status: res.status, ok: res.ok, body: await readJson(res) };
  }

  system(opts) { return this.get('/v1/system', opts); }
  models(opts) { return this.get('/v1/models', opts); }

  /**
   * One chat turn against r7.
   *
   * Buffered: returns { status, ok, body, wallMs }.
   * Streamed: returns { status, ok, events, firstChunkMs, wallMs } where events
   * is the parsed SSE sequence, each entry { type: 'chunk' | 'done' | 'unparsed' }.
   */
  async chat(messages, { maxTokens, stream = false, thinking = false, signal } = {}) {
    const payload = { messages, stream };
    if (maxTokens !== undefined) payload.max_tokens = maxTokens;
    if (thinking) payload.thinking = true;

    const started = performance.now();
    const res = await fetch(this.base + '/v1/chat', {
      method: 'POST',
      headers: await this.#headers(),
      body: JSON.stringify(payload),
      signal: signal ?? AbortSignal.timeout(this.timeoutMs)
    });

    if (!stream || !res.ok) {
      const body = await readJson(res);
      return { status: res.status, ok: res.ok, body, wallMs: performance.now() - started };
    }

    const events = [];
    let firstChunkMs = null;
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if (firstChunkMs === null) firstChunkMs = performance.now() - started;
      buffer += decoder.decode(value, { stream: true });
      let cut;
      while ((cut = buffer.indexOf('\n\n')) !== -1) {
        const frame = buffer.slice(0, cut);
        buffer = buffer.slice(cut + 2);
        for (const line of frame.split('\n')) {
          if (!line.startsWith('data: ')) continue;
          const data = line.slice(6);
          if (data === '[DONE]') { events.push({ type: 'done' }); continue; }
          try { events.push({ type: 'chunk', json: JSON.parse(data) }); }
          catch { events.push({ type: 'unparsed', raw: data }); }
        }
      }
    }

    return { status: res.status, ok: res.ok, events, firstChunkMs, wallMs: performance.now() - started };
  }
}

async function readJson(res) {
  const text = await res.text();
  try { return JSON.parse(text); } catch { return { raw: text }; }
}
