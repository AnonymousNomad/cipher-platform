// PAIRING GRANTS - what a pairing code may carry.
//
// MEASURED 2026-12-05: the pairing offer drew the operator's STANDING
// credential into a QR code. A QR is a photographable artefact - a screen in a
// room, a screenshot, a camera roll - so a credential that never expires and is
// never rotated could be captured by anything that could see the picture.
//
// A grant is the replacement, and it is deliberately small:
//
//   single use   - redeeming it destroys it
//   short lived  - PAIRING_GRANT_TTL_MS, five minutes by default
//   digest only  - the daemon stores a SHA-256 of the value, never the value
//   same shape   - 64 lowercase hex, so the tablet's request is unchanged
//
// NO ORACLE: unknown, expired, spent and malformed all answer ONE code. A
// caller that could tell "this grant existed and was used" from "this grant
// never existed" would hold an oracle over the grant table.
//
// This module has NO access to the operator credential and must never gain
// one: that is what makes a captured picture cheap.

import crypto from 'node:crypto';

export const PAIRING_GRANT_SHAPE = /^[a-f0-9]{64}$/;
export const PAIRING_GRANT_TTL_MS = 5 * 60 * 1000;
export const PAIRING_GRANT_CAPACITY = 8;

export const PAIRING_REFUSALS = Object.freeze({
  INVALID: 'PAIRING_GRANT_INVALID',
  CAPACITY: 'PAIRING_GRANT_CAPACITY',
});

export class PairingError extends Error {
  constructor(code) { super(code); this.name = 'PairingError'; this.code = code; }
}

const digest = (value) => crypto.createHash('sha256').update(value).digest('hex');

export class PairingGrants {
  #live = new Map();
  #now;
  ttlMs;
  capacity;

  constructor({ now = Date.now, ttlMs = PAIRING_GRANT_TTL_MS, capacity = PAIRING_GRANT_CAPACITY } = {}) {
    if (typeof now !== 'function') throw new TypeError('INVALID_PAIRING_CLOCK');
    if (!Number.isInteger(ttlMs) || ttlMs <= 0) throw new TypeError('INVALID_PAIRING_TTL');
    if (!Number.isInteger(capacity) || capacity <= 0) throw new TypeError('INVALID_PAIRING_CAPACITY');
    this.#now = now;
    this.ttlMs = ttlMs;
    this.capacity = capacity;
  }

  #prune() {
    const now = this.#now();
    for (const [key, expires] of this.#live) if (now >= expires) this.#live.delete(key);
  }

  issue() {
    this.#prune();
    if (this.#live.size >= this.capacity) throw new PairingError(PAIRING_REFUSALS.CAPACITY);
    const grant = crypto.randomBytes(32).toString('hex');
    const expires = this.#now() + this.ttlMs;
    this.#live.set(digest(grant), expires);
    return { grant, expires };
  }

  redeem(value) {
    this.#prune();
    if (typeof value !== 'string' || !PAIRING_GRANT_SHAPE.test(value)) {
      throw new PairingError(PAIRING_REFUSALS.INVALID);
    }
    const key = digest(value);
    const expires = this.#live.get(key);
    // Spent, expired and unknown are one answer: the table is not an oracle.
    if (expires === undefined || this.#now() >= expires) throw new PairingError(PAIRING_REFUSALS.INVALID);
    this.#live.delete(key);
    return true;
  }

  outstanding() { this.#prune(); return this.#live.size; }
}

// The tablet app cannot be changed or tested from here, so its deep link keeps
// its exact shape: cipher-pair://v1?a=<base64url address>&t=<value>. Only the
// VALUE changes - from a standing credential to a grant.
export function pairingPayload({ address, grant }) {
  if (typeof address !== 'string' || !address) throw new TypeError('PAIRING_ADDRESS_REQUIRED');
  if (typeof grant !== 'string' || !PAIRING_GRANT_SHAPE.test(grant)) throw new TypeError('PAIRING_GRANT_REQUIRED');
  return 'cipher-pair://v1?a=' + Buffer.from(address).toString('base64url') + '&t=' + grant;
}
