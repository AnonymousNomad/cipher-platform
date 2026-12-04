// THE SEAT CLIENT - address one seat's engine endpoint, and never another.
//
// It reuses the product's own engine client, so there is exactly one wire
// contract. The only thing a seat adds is WHERE the request goes and WHICH token
// it presents, plus one refusal that matters:
//
//   a seat whose engine cannot prove which model bytes are answering does not
//   get to answer. The expected digest comes from the canonical registry through
//   the seat table; the observed digest comes from the engine's own /v1/system.
//   A mismatch is refused rather than served under the seat's name.

import { health, chatB5 } from './covert-client.mjs';
import { seatEndpoint } from '../models/seats.mjs';

export const SEAT_CLIENT_SCHEMA = 'cipher-seat-client/1';

function observedDigest(system) {
  return system?.engine?.model_sha256 || system?.engine?.model?.model_sha256 || null;
}

export async function seatHealth(seat, { timeoutMs = 5000 } = {}) {
  const endpoint = seatEndpoint(seat);
  if (!endpoint.configured) {
    return {
      ok: false,
      schema: SEAT_CLIENT_SCHEMA,
      seat: seat?.id ?? null,
      reachable: false,
      probe_timeout: false,
      reason: endpoint.reason,
      detail: endpoint.detail,
      endpoint: null,
      identity: null,
    };
  }
  const h = await health({ timeoutMs, endpoint });
  const system = h?.system || null;
  const expected = seat.identity?.sha256 ?? null;
  const observed = observedDigest(system);
  return {
    ok: h.reachable === true,
    schema: SEAT_CLIENT_SCHEMA,
    seat: seat.id,
    lane: seat.lane,
    reachable: h.reachable === true,
    probe_timeout: h.probe_timeout === true,
    reason: h.reason ?? null,
    endpoint: { host: endpoint.host, port: endpoint.port, source: endpoint.source },
    system,
    identity: {
      registry_id: seat.registry_id,
      expected_sha256: expected,
      observed_sha256: observed,
      // null means UNKNOWN, never MATCH: an engine that did not report a digest
      // has not proven which bytes answered.
      matches: expected && observed ? expected === observed : null,
      model_loaded: system?.engine?.model_loaded === true,
      session_phase: system?.engine?.session_phase ?? null,
    },
  };
}

export async function seatChat(seat, opts = {}) {
  const endpoint = seatEndpoint(seat);
  if (!endpoint.configured) {
    return {
      available: false,
      reason: endpoint.reason,
      error: endpoint.detail,
      status: 0,
      seat: seat?.id ?? null,
    };
  }
  if (opts.verifyIdentity !== false) {
    const h = await seatHealth(seat, { timeoutMs: 5000 });
    if (h.ok !== true) {
      return {
        available: false,
        reason: h.reason || 'SEAT_UNREACHABLE',
        error: 'the seat engine did not answer',
        status: 0,
        seat: seat.id,
      };
    }
    if (h.identity.matches === false) {
      return {
        available: false,
        reason: 'SEAT_MODEL_IDENTITY_MISMATCH',
        error: 'the bytes answering this seat are not the pinned model',
        status: 0,
        seat: seat.id,
        identity: h.identity,
      };
    }
    // A digest the engine did not report is UNKNOWN, never MATCH. A SIDECAR seat
    // that cannot name the bytes answering it does not get to answer - the
    // launcher already refuses to start one, and a client that served it anyway
    // would make the two disagree. The production seat deliberately keeps its
    // own path: this gate is about seats beside the resident, and nothing here
    // changes what production does.
    if (seat.lane === 'sidecar' && h.identity?.matches !== true) {
      return {
        available: false,
        reason: 'SEAT_MODEL_IDENTITY_UNPROVEN',
        error: 'the engine reported no model digest, so which bytes answered is unknown',
        status: 0,
        seat: seat.id,
        identity: h.identity,
      };
    }
  }
  const r = await chatB5({ ...opts, endpoint });
  return { ...r, seat: seat.id, seat_lane: seat.lane };
}
