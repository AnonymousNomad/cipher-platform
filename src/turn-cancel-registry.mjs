// THE IN-FLIGHT TURN REGISTRY — one record per live operator turn.
//
// The server registers an AbortController keyed by the turn token when a turn
// begins; POST /api/chat/cancel aborts the named turn (or the single live
// operator turn when no token is named); the turn unregisters in its finally
// block. A finished turn is gone from the registry and can never be cancelled.

export const TURN_CANCEL_SCHEMA = 'cipher-turn-cancel-registry/1';

export function createTurnCancelRegistry() {
  const live = new Map();

  const noLive = (detail, count = live.size) => ({
    ok: false,
    status: 409,
    error: 'NO_LIVE_TURN',
    detail,
    live: count,
  });

  const abortEntry = (entry) => {
    live.delete(entry.token);
    try { entry.controller.abort(); } catch { /* abort must never throw into a route */ }
    return { ok: true, cancelled: true, token: entry.token, remaining: live.size };
  };

  return {
    schema: TURN_CANCEL_SCHEMA,

    register(token, controller, meta = {}) {
      const key = String(token || '');
      if (!key) throw new TypeError('TURN_TOKEN_REQUIRED');
      if (!controller || typeof controller.abort !== 'function') throw new TypeError('TURN_ABORT_CONTROLLER_REQUIRED');
      const entry = {
        token: key,
        controller,
        operator: meta.operator !== false,
        started_at: Date.now(),
      };
      live.set(key, entry);
      return entry;
    },

    /** The turn ended (normally, with failure, or cancelled): it is no longer live. */
    finish(token) {
      const key = String(token || '');
      if (!key) return false;
      return live.delete(key);
    },

    cancel({ token = null } = {}) {
      const name = token === undefined || token === null ? '' : String(token).trim();
      if (name) {
        const entry = live.get(name);
        if (!entry) return noLive('the named turn is not live');
        return abortEntry(entry);
      }
      if (live.size === 0) return noLive('no turn is live');
      const candidates = [...live.values()].filter((entry) => entry.operator === true);
      if (candidates.length === 0) return noLive('no operator turn is live');
      if (candidates.length > 1) {
        return {
          ok: false,
          status: 409,
          error: 'TURN_TOKEN_REQUIRED',
          detail: 'more than one operator turn is live; name the turn token',
          live: live.size,
        };
      }
      return abortEntry(candidates[0]);
    },

    has(token) {
      return live.has(String(token || ''));
    },

    size() {
      return live.size;
    },

    tokens() {
      return [...live.keys()];
    },
  };
}
