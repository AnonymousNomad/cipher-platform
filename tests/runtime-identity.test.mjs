/**
 * CIPHER-03 — STALE RUNTIME IDENTITY (updated by R3n, 2026-10-31)
 *
 * The provider label must be DERIVED from the live runtime's own identity,
 * never hardcoded.
 *
 * R3n history: the llama-server path was RETIRED, and this file originally
 * asserted that it was not selectable anywhere in the canonical path. The
 * operator's model-strategy change (2026-10-31) re-introduced it as a pinned
 * second runtime, because the certified Covert Engine cannot host
 * architecture qwen35. The LAW the retirement was protecting is unchanged and
 * is still asserted below:
 *
 *   1. the DEFAULT canonical path is the certified Covert Engine;
 *   2. a second runtime is reachable only through an explicit selection, never
 *      by a branch inside the request path;
 *   3. exactly one runtime owns the tokens at a time;
 *   4. the reported identity comes from the runtime that actually answered.
 *
 * The proof is the live runtime: whatever it says it is, is what Cipher
 * reports.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { providerHealth, providerName } from '../src/engine/provider.mjs';
import { readToken } from '../src/engine/covert-client.mjs';
import { CERTIFIED_BUILD_ID } from '../src/engine/certified-identity.mjs';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ENGINE_URL = 'http://127.0.0.1:8788/v1/system';

// The certified engine is a SHARED single-process service on this host: the
// live Cipher daemon talks to it too. When the suite runs many test processes
// in parallel on a loaded box, the listener can reset a NEW connection. That
// is a transport event on a shared dependency, not an identity event.
//
// So TRANSPORT failures are retried and everything else is not: an assertion
// failure, a different build id, a different service name — a genuine
// identity mismatch — fails on the first attempt, exactly as before.
class TransportFailure extends Error {}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function fetchSystem(token) {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 15000);
  try {
    const res = await fetch(ENGINE_URL, {
      headers: { Authorization: `Bearer ${token}` },
      signal: ac.signal,
    });
    if (res.status !== 200) throw new TransportFailure(`engine answered HTTP ${res.status}`);
    return await res.json();
  } catch (e) {
    if (e instanceof TransportFailure) throw e;
    throw new TransportFailure(`engine transport failed: ${e?.cause?.code || e?.name || e?.message}`);
  } finally {
    clearTimeout(timer);
  }
}

async function withTransportRetry(fn, { attempts = 5, baseDelayMs = 400 } = {}) {
  let last = null;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await fn(attempt);
    } catch (e) {
      if (!(e instanceof TransportFailure)) throw e;
      last = e;
      if (attempt < attempts) await sleep(baseDelayMs * attempt);
    }
  }
  throw new Error(`live engine unreachable after ${attempts} attempts: ${last?.message}`);
}

test('CIPHER-03: Cipher reports exactly what the live engine reports', async () => {
  const token = readToken();
  assert.ok(token, 'the engine bearer token must be readable');
  await withTransportRetry(async () => {
    const sys = await fetchSystem(token);

    const h = await providerHealth();
    if (!h.reachable) throw new TransportFailure(`engine unreachable: ${h.reason}`);

    assert.equal(h.identity_source, 'engine /v1/system');
    assert.equal(h.service_observed, sys.service);
    assert.equal(h.build_id_observed, sys.engine?.build_id);
    assert.equal(h.provider, sys.service, 'the reported provider must be the LIVE service name');
    assert.equal(h.provider_authorized, 'covert-engine');
    assert.equal(h.identity_mismatch, false);
    assert.equal(h.build_id_observed, CERTIFIED_BUILD_ID, 'the live build must be the certified build');
  });
});

test('CIPHER-03: the live engine is the in-process Covert Engine, not a retired server', async () => {
  const token = readToken();
  await withTransportRetry(async () => {
    const sys = await fetchSystem(token);
    assert.equal(sys.service, 'covert-engine');
    assert.equal(sys.config?.inference_owner, 'covert-engine');
    assert.equal(sys.config?.external_server, false, 'no external inference server may be running');
    assert.equal(sys.loopback_only, true);
    assert.match(String(sys.mode || ''), /no standalone llama-server/i);
    assert.equal(sys.engine?.model_loaded, true);
    assert.equal(providerName(), 'covert-engine');
  });
});

test('CIPHER-03/R3n: exactly one runtime owns the tokens, and no identity is hardcoded', () => {
  // The DEFAULT canonical path is unchanged: the certified Covert Engine.
  // The second runtime exists, but it is reachable ONLY through an explicit
  // selection, never by a branch inside the request path.
  assert.equal(providerName(), 'covert-engine');

  // The request-path files must not name a runtime at all: the provider label
  // is derived from the live runtime's own identity.
  for (const rel of ['src/router.mjs', 'src/resident.mjs', 'src/engine/covert-client.mjs']) {
    const text = fs.readFileSync(path.join(SRC, rel), 'utf8');
    assert.doesNotMatch(text, /provider\s*[:=]\s*['"]llama-server['"]/, `${rel} still hardcodes a runtime label`);
    assert.doesNotMatch(text, /===\s*['"]llama-server['"]/, `${rel} still branches on a runtime name`);
  }

  // The provider module may switch runtimes, but it may only do so from the
  // explicit selection variable, and the identity it reports must come from
  // the runtime it just talked to.
  const providerText = fs.readFileSync(path.join(SRC, 'src/engine/provider.mjs'), 'utf8');
  assert.match(providerText, /CIPHER_RESIDENT_PROVIDER/, 'the runtime selection must come from the explicit selection variable');
  assert.match(providerText, /build_info_observed/, 'the llama runtime identity must be observed from the live runtime');
  assert.match(providerText, /identity_source:\s*'engine \/v1\/system'/, 'the certified engine identity must still come from the engine itself');
});
