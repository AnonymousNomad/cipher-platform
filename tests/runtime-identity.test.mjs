/**
 * CIPHER-03 — STALE RUNTIME IDENTITY
 *
 * The provider label must be DERIVED from the live engine's own /v1/system,
 * never hardcoded, and the retired llama-server provider must not be
 * selectable anywhere in the canonical path. The proof is the live engine:
 * whatever the engine says it is, is what Cipher reports.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { providerHealth, providerName } from '../src/engine/provider.mjs';
import { readToken } from '../src/engine/covert-client.mjs';
import { CERTIFIED_BUILD_ID } from '../src/engine/certified-identity.mjs';
import { liveSkipReason } from './isolation.mjs';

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

test('CIPHER-03: Cipher reports exactly what the live engine reports', { skip: liveSkipReason() }, async () => {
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

test('CIPHER-03: the live engine is the in-process Covert Engine, not a retired server', { skip: liveSkipReason() }, async () => {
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

test('CIPHER-03: the retired llama-server provider is not selectable in the canonical path', () => {
  for (const rel of ['src/router.mjs', 'src/resident.mjs', 'src/engine/provider.mjs', 'src/engine/covert-client.mjs']) {
    const text = fs.readFileSync(path.join(SRC, rel), 'utf8');
    assert.doesNotMatch(text, /provider\s*[:=]\s*['"]llama-server['"]/, `${rel} still hardcodes a retired provider label`);
    assert.doesNotMatch(text, /===\s*['"]llama-server['"]/, `${rel} still branches on a retired provider`);
  }
});
